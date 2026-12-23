import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const kit = fileURLToPath(new URL("../", import.meta.url));
const cli = join(kit, "scripts/detect-project.mjs");
const source = join(kit, "assets/design-systems/default");
const pkg = { dependencies: { react: "^19", antd: "^5" }, devDependencies: { vite: "^7" } };

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "design kit ")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, ".git"));
  return root;
}

function put(root, name, data = "") {
  const file = join(root, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, typeof data === "string" ? data : JSON.stringify(data));
  return file;
}

function run(target, args = [], code = 0) {
  const child = spawnSync(process.execPath, [cli, target, ...args], { encoding: "utf8" });
  assert.equal(child.status, code, child.stderr || child.stdout);
  return JSON.parse(child.stdout);
}

function system(root, sub = "design-system") {
  const dir = join(root, sub);
  const manifest = {
    schemaVersion: "1.0.0",
    name: sub,
    version: "1.0.0",
    assets: { entry: "main.md", overrides: "local.md", patterns: "index.md" },
    load: { always: ["entry", "overrides"], design: ["patterns", "entry"] },
  };
  for (const filename of Object.values(manifest.assets)) put(dir, filename);
  put(dir, "manifest.json", manifest);
  return { dir, manifest };
}

function snapshot(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true }).map((item) => {
    const file = join(item.parentPath, item.name);
    return [relative(dir, file), item.isFile() ? readFileSync(file) : null];
  });
}

test("E01 empty target stays empty, even when inspecting init twice", (t) => {
  const dir = fixture(t);
  const before = snapshot(dir);
  for (let i = 0; i < 2; i++) {
    const data = run(dir, ["--stage", "init"]);
    assert.equal(data.status, "empty");
    assert.equal(data.designSystem.status, "missing");
  }
  assert.deepEqual(snapshot(dir), before);
});

test("E02 source file selects app and inherits package manager, preserving project instructions", (t) => {
  const dir = fixture(t);
  put(dir, "pnpm-lock.yaml");
  put(dir, "apps/main/package.json", pkg);
  put(dir, "apps/main/AGENTS.md", "Keep me");
  put(dir, "apps/main/components.json", { $schema: "https://ui.shadcn.com/schema.json" });
  const file = put(dir, "apps/main/src/app.tsx");
  const before = snapshot(dir);
  const report = run(file);
  assert.equal(report.status, "application");
  assert.equal(report.application, join(dir, "apps/main"));
  assert.deepEqual(report.frameworks, ["react"]);
  assert.deepEqual(report.libraries, ["antd", "shadcn/ui"]);
  assert.deepEqual(report.tooling, ["vite"]);
  assert.ok(report.hints.includes("AGENTS.md"));
  assert.equal(report.packageManager.name, "pnpm");
  assert.equal(report.designSystem.status, "missing");
  assert.deepEqual(snapshot(dir), before);
});

test("E03 multiple apps require disambiguation, without scanning examples or dependencies", (t) => {
  const dir = fixture(t);
  for (const app of [
    "apps/a",
    "apps/b",
    "design-system/showcase",
    "node_modules/x",
    "assets/design-systems/default/showcase",
    "dist",
    "nested",
  ])
    put(dir, app + "/package.json", pkg);
  put(dir, "nested/.git");
  system(dir);
  put(dir, "package.json", { workspaces: ["apps/*"] });
  const report = run(dir, [], 2);
  assert.equal(report.status, "ambiguous");
  assert.deepEqual(
    report.candidates,
    ["apps/a", "apps/b"].map((d) => join(dir, d)),
  );
  assert.equal(run(join(dir, "apps/b")).application, join(dir, "apps/b"));
  assert.equal(run(join(dir, "design-system/showcase"), [], 2).status, "excluded");
  assert.equal(run(join(source, "showcase"), [], 2).status, "excluded");
});

test("single app in a non-Git workspace, with an unresolved package manager conflict", (t) => {
  const dir = fixture(t);
  rmSync(join(dir, ".git"), { recursive: true });
  put(dir, "package.json", { workspaces: ["clients/*"] });
  put(dir, "clients/app/package.json", pkg);
  put(dir, "yarn.lock");
  put(dir, "package-lock.json");
  const report = run(dir);
  assert.equal(report.application, join(dir, "clients/app"));
  assert.equal(report.packageManager.name, null);
  assert.deepEqual(report.packageManager.candidates.sort(), ["npm", "yarn"]);
});

test("nearest system wins, explicit path overrides it, and always entries are deduplicated", (t) => {
  const dir = fixture(t);
  system(dir);
  const app = join(dir, "apps/web");
  put(app, "package.json", pkg);
  const local = system(app);
  const custom = system(dir, "brand");
  const record = put(local.dir, "project.json", {});
  const nearest = run(app).designSystem;
  assert.equal(nearest.root, local.dir);
  assert.equal(nearest.projectRecord, record);
  assert.deepEqual(
    nearest.files,
    ["main.md", "local.md", "index.md"].map((f) => join(local.dir, f)),
  );
  const selected = run(app, ["--system", custom.dir]).designSystem;
  assert.equal(selected.root, custom.dir);
  assert.equal(selected.name, "brand");
});

test("all stages use the real default manifest, without modifying the project", (t) => {
  const dir = fixture(t);
  put(dir, "package.json", pkg);
  const root = join(dir, "design-system");
  cpSync(source, root, {
    recursive: true,
    filter: (p) => !["node_modules", "test-results"].includes(p.split(/[\\/]/).at(-1)),
  });
  const before = snapshot(dir);
  const manifest = JSON.parse(readFileSync(join(root, "manifest.json")));
  for (const stage of ["init", "design", "build", "review", "update"]) {
    const result = run(dir, ["--stage", stage]).designSystem;
    const keys = [...manifest.load.always, ...(manifest.load[stage] ?? [])];
    assert.equal(result.status, "resolved");
    assert.deepEqual(
      result.files,
      keys.map((k) => join(root, manifest.assets[k])),
    );
  }
  assert.deepEqual(snapshot(dir), before);
});

for (const [problem, change] of [
  ["missing manifest", null],
  ["missing file", (m, dir) => rmSync(join(dir, "index.md"))],
  ["unknown key", (m) => m.load.design.push("unknown")],
  ["unsupported schema", (m) => (m.schemaVersion = "2.0.0")],
  ["incomplete always", (m) => m.load.always.pop()],
  ["traversal", (m) => (m.assets.entry = "../package.json")],
  ["absolute path", (m, dir) => (m.assets.patterns = join(dir, "index.md"))],
  [
    "symlink escape",
    (m, dir) => {
      symlinkSync(join(dirname(dir), "package.json"), join(dir, "link"));
      m.assets.entry = "link";
    },
  ],
]) {
  test("E04 invalid nearest system never falls back: " + problem, (t) => {
    const dir = fixture(t);
    system(dir);
    const app = join(dir, "app");
    put(app, "package.json", pkg);
    const local = system(app);
    if (change) {
      change(local.manifest, local.dir);
      put(local.dir, "manifest.json", local.manifest);
    } else {
      rmSync(join(local.dir, "manifest.json"));
    }
    const result = run(app, [], 2).designSystem;
    assert.equal(result.root, local.dir);
    assert.equal(result.status, "invalid");
    assert.ok(result.error);
    assert.equal(result.files, undefined);
  });
}

test("broken JSON, explicit external system and invalid stage are reported", (t) => {
  const dir = fixture(t);
  const outside = fixture(t);
  put(dir, "design-system/manifest.json", "{");
  assert.equal(run(dir, [], 2).designSystem.status, "invalid");
  const custom = system(outside);
  assert.equal(run(dir, ["--system", custom.dir], 2).designSystem.status, "invalid");
  assert.equal(run(dir, ["--stage", "unknown"], 1).status, "error");
  put(dir, "package.json", "{");
  assert.equal(run(dir, [], 1).status, "error");
});

test("an app's public entry and reference HTML are not competing apps", (t) => {
  const dir = fixture(t);
  put(dir, "package.json", pkg);
  put(dir, "public/index.html");
  put(dir, "docs/site/index.html");
  assert.equal(run(dir).application, dir);
});

test("an explicit system path through a directory alias resolves inside the workspace", (t) => {
  const dir = fixture(t);
  const alias = join(fixture(t), "linked-project");
  symlinkSync(dir, alias, "dir");
  put(dir, "package.json", pkg);
  const brand = system(dir, "custom");
  assert.equal(run(alias, ["--system", join(alias, "custom")]).designSystem.root, brand.dir);
});

test("an unrecognized package stays distinct from an empty project", (t) => {
  const dir = fixture(t);
  put(dir, "package.json", { dependencies: { express: "*" } });
  put(dir, "DESIGN.md");
  const data = run(dir);
  assert.equal(data.status, "unrecognized");
  assert.ok(data.hints.includes("DESIGN.md"));
  assert.equal(data.designSystem.status, "missing");
});
