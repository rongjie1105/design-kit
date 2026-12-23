#!/usr/bin/env node
// Scaffold a new business app only. Existing projects keep their own build and dependency graph.
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { defaultAssets, validateAssets } from "./validate-assets.mjs";
import { readObject } from "./design-system.mjs";

const template = fileURLToPath(new URL("../assets/templates/react", import.meta.url));
const json = (data) => JSON.stringify(data, null, 2) + "\n";

function connect(root, apply) {
  const ds = path.join(root, "design-system");
  const record = path.join(ds, "project.json");
  if (!fs.lstatSync(ds).isDirectory() || !fs.lstatSync(record).isFile()) {
    throw new Error("Expected a local design-system/project.json from Init");
  }
  const before = fs.readFileSync(record, "utf8");
  const info = JSON.parse(before);
  if (info.scaffold === "design-kit-react-v1") {
    return {
      status: "already_scaffolded",
      check: "Verify installed dependencies, build and render separately.",
    };
  }
  const allow = new Set([
    "design-system",
    ".git",
    ".gitignore",
    "README.md",
    "LICENSE",
    "AGENTS.md",
    "CLAUDE.md",
    ".DS_Store",
  ]);
  const conflicts = fs.readdirSync(root).filter((f) => !allow.has(f));
  if (conflicts.length)
    return {
      status: "existing_project",
      conflicts,
      action: "Inspect and adapt in place, without scaffolding.",
    };
  const source = validateAssets(defaultAssets);
  const current = validateAssets(ds);
  if (
    info.source?.name !== source.name ||
    info.source.version !== source.version ||
    Object.keys(source.files).some((f) => source.files[f] !== current.files[f])
  ) {
    throw new Error(
      "Expected unchanged default assets. Inspect project differences before integrating.",
    );
  }
  const demo = path.join(defaultAssets, "showcase");
  const pkg = readObject(path.join(demo, "package.json"));
  const lock = readObject(path.join(demo, "package-lock.json"));
  pkg.name = lock.name = lock.packages[""].name = "design-kit-app";
  pkg.scripts = {
    dev: "vite --host 127.0.0.1",
    check: "tsc --noEmit",
    build: "npm run check && vite build",
  };
  const components = {};
  for (const c of readObject(path.join(defaultAssets, "components/registry.json")).components) {
    components[c.id] = { path: c.path.replace(/^showcase\//, ""), import: c.import, name: c.name };
  }
  const files = new Map([
    ["package.json", json(pkg)],
    ["package-lock.json", json(lock)],
  ]);
  const copy = (dir, f) => files.set(f, fs.readFileSync(path.join(dir, f)));
  for (const f of ["index.html", "vite.config.ts", "src/main.tsx", "src/App.tsx", "src/styles.css"])
    copy(template, f);
  for (const f of [
    "tsconfig.json",
    "components.json",
    "src/lib/utils.ts",
    "LICENSE-shadcn.txt",
    "LICENSE-Inter.txt",
    ...Object.values(components).map((c) => c.path),
  ])
    copy(demo, f);
  if (!fs.existsSync(path.join(root, ".gitignore")))
    files.set(".gitignore", "node_modules/\ndist/\nartifacts/design-kit/\n");
  const plan = {
    files: [...files.keys()],
    components: Object.keys(components).length,
    next: ["npm ci", "npm run build", "Review dist/index.html"],
  };
  if (!apply) return { status: "preview", ...plan };
  const created = [];
  const dirs = [];
  const tmp = record + "." + process.pid + ".tmp";
  try {
    for (const [file, data] of files) {
      const dest = path.join(root, file);
      const dir = path.dirname(dest);
      if (dir !== root && !dirs.includes(dir)) {
        const parent = path.dirname(dir);
        if (parent !== root && !dirs.includes(parent)) {
          fs.mkdirSync(parent);
          dirs.push(parent);
        }
        fs.mkdirSync(dir);
        dirs.push(dir);
      }
      fs.writeFileSync(dest, data, { flag: "wx" });
      created.push(dest);
    }
    if (fs.readFileSync(record, "utf8") !== before)
      throw new Error("Project record changed during setup");
    fs.writeFileSync(
      tmp,
      json({ ...info, scaffold: "design-kit-react-v1", theme: "src/styles.css", components }),
      { flag: "wx" },
    );
    created.push(tmp);
    fs.renameSync(tmp, record);
    return { status: "scaffolded", ...plan };
  } catch (error) {
    for (const f of created.reverse()) fs.rmSync(f, { force: true });
    for (const d of dirs.reverse())
      try {
        fs.rmdirSync(d);
      } catch {
        /* keep nonempty directories */
      }
    throw error;
  }
}

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { apply: { type: "boolean" } },
  });
  if (positionals.length !== 1) throw new Error("Usage: node connect-app.mjs TARGET [--apply]");
  const result = connect(fs.realpathSync(positionals[0]), values.apply);
  console.log(JSON.stringify(result, null, 2));
  if (result.status === "existing_project") process.exitCode = 2;
} catch (error) {
  console.log(JSON.stringify({ status: "error", error: error.message }));
  process.exitCode = 1;
}
