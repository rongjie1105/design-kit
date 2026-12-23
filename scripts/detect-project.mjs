#!/usr/bin/env node
import { readdirSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { discoverSystem, exists, readObject, stages, within } from "./design-system.mjs";

const skillRoot = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const excluded = new Set([
  "node_modules",
  "dist",
  "build",
  "coverage",
  "out",
  "vendor",
  "target",
  "design-system",
  "design-systems",
  "test-results",
  "playwright-report",
]);
const has = (dir, file) => exists(path.join(dir, file));
const markers = ["package.json", "index.html", "components.json"];
const looksLikeSystem = (dir) =>
  has(dir, "manifest.json") && has(dir, "DESIGN.md") && has(dir, "showcase");
const workspace = ["pnpm-workspace.yaml", "lerna.json", "nx.json", "turbo.json"];
const locks = {
  "pnpm-lock.yaml": "pnpm",
  "yarn.lock": "yarn",
  "package-lock.json": "npm",
  "npm-shrinkwrap.json": "npm",
  "bun.lock": "bun",
  "bun.lockb": "bun",
};

function parents(dir) {
  const result = [];
  for (;;) {
    result.push(dir);
    if (has(dir, ".git")) break;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return result;
}

function boundary(dirs) {
  if (has(dirs.at(-1), ".git")) return dirs.at(-1);
  // Outside Git, do not use the filesystem root as a search scope.
  const group = dirs.find(
    (dir) =>
      workspace.some((f) => has(dir, f)) ||
      (has(dir, "package.json") && !!packageInfo(dir).workspaces),
  );
  return (
    group ??
    dirs.find(
      (dir) =>
        markers.some((f) => has(dir, f)) || has(dir, "design-system") || has(dir, "DESIGN.md"),
    ) ??
    dirs[0]
  );
}

function packageInfo(dir) {
  const file = path.join(dir, "package.json");
  if (!exists(file)) return {};
  if (!within(dir, realpathSync(file)) || !statSync(file).isFile()) {
    throw new Error(`Invalid package file: ${file}`);
  }
  try {
    return readObject(file);
  } catch {
    throw new Error(`Cannot parse ${file}`);
  }
}

function inspect(dir) {
  const pkg = packageInfo(dir);
  const deps = { ...pkg.devDependencies, ...pkg.dependencies };
  const installed = (list) => list.filter((name) => Object.hasOwn(deps, name));
  const frameworks = installed([
    "next",
    "react",
    "vue",
    "nuxt",
    "svelte",
    "@sveltejs/kit",
    "@angular/core",
    "solid-js",
    "astro",
    "react-dom",
    "@remix-run/react",
  ]);
  const libraries = installed([
    "antd",
    "@mui/material",
    "element-plus",
    "@chakra-ui/react",
    "@mantine/core",
    "radix-ui",
    "shadcn",
  ]);
  const config = path.join(dir, "components.json");
  if (exists(config) && within(dir, realpathSync(config)) && statSync(config).isFile()) {
    try {
      const data = readObject(config);
      if (
        data.$schema === "https://ui.shadcn.com/schema.json" ||
        (data.aliases?.ui && data.style && data.tailwind)
      )
        libraries.push("shadcn/ui");
    } catch {
      // A non-standard config is still reported as a hint.
    }
  }
  const tooling = installed([
    "vite",
    "typescript",
    "tailwindcss",
    "playwright",
    "@playwright/test",
  ]);
  const hints = [
    "components.json",
    "tsconfig.json",
    "DESIGN.md",
    "AGENTS.md",
    "CLAUDE.md",
    "src/components/ui",
    "components/ui",
    "src/styles.css",
    "src/index.css",
    "src/app/globals.css",
    "app/globals.css",
    "index.html",
  ].filter((f) => has(dir, f));
  const isApp = !!(
    frameworks.length ||
    has(dir, "index.html") ||
    has(dir, "components.json") ||
    (tooling.includes("vite") && has(dir, "src"))
  );
  return { isApp, frameworks, libraries, tooling, hints };
}

function manager(dirs) {
  for (const dir of dirs) {
    const declared = packageInfo(dir).packageManager;
    const found = new Set(
      Object.entries(locks)
        .filter(([f]) => has(dir, f))
        .map(([, v]) => v),
    );
    if (typeof declared === "string" && declared) found.add(declared.split("@")[0]);
    if (found.size)
      return {
        name: found.size === 1 ? [...found][0] : null,
        candidates: [...found],
        root: dir,
      };
  }
  return { name: null, candidates: [], root: null };
}

// Do not guess a winner if the scan is incomplete.
function scan(root, skip) {
  const candidates = [];
  const staticSites = [];
  const queue = [root];
  let truncated = false;
  for (let i = 0; i < queue.length; i++) {
    const dir = queue[i];
    if (has(dir, "package.json") || has(dir, "components.json")) {
      if (inspect(dir).isApp) candidates.push(dir);
    } else if (has(dir, "index.html")) {
      staticSites.push(dir);
    }
    for (const child of readdirSync(dir, { withFileTypes: true })) {
      if (!child.isDirectory() || child.name.startsWith(".") || excluded.has(child.name)) continue;
      const sub = path.join(dir, child.name);
      if (sub === skip || sub === skillRoot || has(sub, ".git") || looksLikeSystem(sub)) continue;
      if (queue.length >= 1500) {
        truncated = true;
        break;
      }
      queue.push(sub);
    }
  }
  // A public/index.html or a documentation build inside an app is not a second app.
  const standalone = staticSites.filter((site) => !candidates.some((app) => within(app, site)));
  return { candidates: [...candidates, ...standalone].sort(), truncated };
}

function detect(target, stage, system) {
  const real = realpathSync(target);
  const start = statSync(real).isDirectory() ? real : path.dirname(real);
  const dirs = parents(start);
  const explicit = system && exists(system) ? realpathSync(system) : system;
  const repo = boundary(dirs);
  const chain = dirs.slice(0, dirs.indexOf(repo) + 1);
  const base = { stage, repository: repo, target: real };
  if (
    within(skillRoot, start) ||
    (explicit && within(explicit, start)) ||
    dirs.some(looksLikeSystem) ||
    chain.some(
      (dir) =>
        excluded.has(path.basename(dir)) ||
        [".agents", ".claude", ".codex", ".git", ".next"].includes(path.basename(dir)),
    )
  ) {
    return { ...base, status: "excluded" };
  }

  // A changed source file takes precedence over sibling apps.
  const anchor = chain.find((dir) => markers.some((f) => has(dir, f)));
  let app = anchor && anchor !== start && inspect(anchor).isApp ? anchor : null;
  if (!app) {
    const { candidates, truncated } = scan(start, explicit);
    if (truncated || candidates.length > 1)
      return { ...base, status: "ambiguous", candidates, truncated };
    app = candidates[0] ?? anchor ?? start;
  }
  const appDirs = parents(app);
  const scope = appDirs.slice(0, appDirs.indexOf(repo) + 1);
  const { isApp, ...stack } = inspect(app);
  const designSystem = discoverSystem(scope, stage, system);
  const status = isApp
    ? "application"
    : readdirSync(app).every((f) => [".git", ".DS_Store"].includes(f))
      ? "empty"
      : "unrecognized";
  return {
    ...base,
    status,
    application: app,
    ...stack,
    packageManager: manager(scope),
    designSystem,
  };
}

const usage = `node detect-project.mjs [target] [--stage ${stages.join("|")}] [--system directory]`;
try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      stage: { type: "string", default: "design" },
      system: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    console.log(usage);
  } else {
    if (!stages.includes(values.stage) || positionals.length > 1 || values.system === "") {
      throw new Error(usage);
    }
    const result = detect(positionals[0] ?? ".", values.stage, values.system);
    console.log(JSON.stringify(result, null, 2));
    if (
      result.designSystem?.status === "invalid" ||
      ["ambiguous", "excluded"].includes(result.status)
    ) {
      process.exitCode = 2;
    }
  }
} catch (error) {
  console.log(JSON.stringify({ status: "error", error: error.message }));
  process.exitCode = 1;
}
