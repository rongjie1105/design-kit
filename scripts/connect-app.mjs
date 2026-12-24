#!/usr/bin/env node
// Scaffold a new business app only. Existing projects keep their own build and dependency graph.
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";
import { defaultAssets, validateAssets, managedFiles, differences } from "./validate-assets.mjs";
import { readObject } from "./design-system.mjs";

const template = fileURLToPath(new URL("../assets/templates/react", import.meta.url));
const json = (data) => JSON.stringify(data, null, 2) + "\n";

// A pre-existing package.json is only compatible when every dependency version matches the
// showcase lockfile and scaffold scripts are not overridden. Unrelated fields and custom scripts survive.
function packageMergeIssues(existing, target) {
  const issues = [];
  for (const section of ["dependencies", "devDependencies"]) {
    for (const [name, version] of Object.entries(existing[section] ?? {})) {
      if (target[section]?.[name] === version) continue;
      issues.push(
        target[section]?.[name] === undefined
          ? `${section}.${name}: "${version}" is not in the scaffold lockfile`
          : `${section}.${name}: version "${version}" differs from scaffold "${target[section][name]}"`,
      );
    }
  }
  const scripts = existing.scripts ?? {};
  for (const key of ["dev", "check", "build", "preview"]) {
    if (scripts[key] !== undefined && scripts[key] !== target.scripts[key])
      issues.push(`scripts.${key}: "${scripts[key]}" overrides scaffold "${target.scripts[key]}"`);
  }
  return issues;
}

export function connect(root, apply = false) {
  const ds = path.join(root, "design-system");
  const record = path.join(ds, "project.json");
  if (
    !fs.lstatSync(ds, { throwIfNoEntry: false })?.isDirectory() ||
    !fs.lstatSync(record, { throwIfNoEntry: false })?.isFile()
  ) {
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
  const source = validateAssets(defaultAssets);
  const current = validateAssets(ds);
  if (
    info.source?.name !== source.name ||
    info.source.version !== source.version ||
    differences(managedFiles(source.files), managedFiles(current.files)).length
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
    preview: "vite preview --host 127.0.0.1",
  };

  const allow = new Set([
    "design-system",
    ".git",
    ".gitignore",
    ".claude",
    ".agents",
    ".codex",
    ".vscode",
    "README.md",
    "LICENSE",
    "AGENTS.md",
    "CLAUDE.md",
    ".DS_Store",
  ]);
  const pkgFile = path.join(root, "package.json");
  let packageBefore = null;
  let mergedPkg = pkg;
  let packageIssues = [];
  if (fs.lstatSync(pkgFile, { throwIfNoEntry: false })) {
    const stat = fs.lstatSync(pkgFile);
    let existing = null;
    let parseable = stat.isFile() && !stat.isSymbolicLink();
    try {
      if (parseable) existing = readObject(pkgFile);
    } catch {
      parseable = false;
    }
    packageIssues = parseable
      ? packageMergeIssues(existing, pkg)
      : [
          "package.json must be a regular, non-symlink file containing a valid JSON object",
        ];
    if (!packageIssues.length) {
      packageBefore = fs.readFileSync(pkgFile, "utf8");
      mergedPkg = { ...pkg, scripts: { ...(existing.scripts ?? {}), ...pkg.scripts } };
    }
  }
  const conflicts = fs.readdirSync(root).filter((f) => {
    if (f === "package.json") return packageBefore === null;
    return !allow.has(f) && !f.endsWith(".zip");
  });
  if (conflicts.length)
    return {
      status: "existing_project",
      conflicts,
      ...(packageIssues.length ? { packageJsonConflicts: packageIssues } : {}),
      remediation: packageIssues.length
        ? "Align the listed package.json fields with the scaffold lockfile/scripts and retry, or run init-project.mjs TARGET --with-app --apply in a clean directory without a conflicting package.json."
        : "Move or adapt the conflicting entries listed in conflicts before scaffolding; connect-app never overwrites existing engineering files.",
      action: "Inspect and adapt in place, without scaffolding.",
    };

  const components = {};
  for (const c of readObject(path.join(defaultAssets, "components/registry.json")).components) {
    components[c.id] = { path: c.path.replace(/^showcase\//, ""), import: c.import, name: c.name };
  }
  const files = new Map([
    ["package.json", json(mergedPkg)],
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
    packageJsonMerged: packageBefore !== null,
    next: ["npm ci", "npm run build", "npm run preview"],
  };
  if (!apply) return { status: "preview", ...plan };

  const created = [];
  const dirs = [];
  const tmp = record + "." + process.pid + ".tmp";
  try {
    for (const [file, data] of files) {
      const dest = path.join(root, file);
      if (file === "package.json" && packageBefore !== null) continue;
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
    if (packageBefore !== null) {
      if (fs.readFileSync(pkgFile, "utf8") !== packageBefore)
        throw new Error("package.json changed during setup");
      fs.writeFileSync(pkgFile, json(mergedPkg));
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
    if (packageBefore !== null && fs.existsSync(pkgFile)) {
      try {
        fs.writeFileSync(pkgFile, packageBefore);
      } catch {
        /* preserve original error */
      }
    }
    for (const d of dirs.reverse())
      try {
        fs.rmdirSync(d);
      } catch {
        /* keep nonempty directories */
      }
    throw error;
  }
}

export const planConnect = (root) => connect(root, false);
export const applyConnect = (root) => connect(root, true);

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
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
}
