import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const kit = fileURLToPath(new URL("../", import.meta.url));
const script = (name) => path.join(kit, "scripts", name);
const cli = (name, args, code = 0) => {
  const r = spawnSync(process.execPath, [script(name), ...args], { encoding: "utf8" });
  assert.equal(r.status, code, r.stderr + r.stdout);
  return JSON.parse(r.stdout);
};

function nonGitParent(t) {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), "dk-cold-"));
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  fs.writeFileSync(
    path.join(parent, "package.json"),
    JSON.stringify({ name: "parent-tool", devDependencies: { typescript: "^5" } }),
  );
  const app = path.join(parent, "app");
  fs.mkdirSync(app);
  return { parent, app };
}

test("non-git target with skill dir, zip and upper package.json runs init + connect without deadlock", (t) => {
  const { app } = nonGitParent(t);
  fs.mkdirSync(path.join(app, ".claude/skills/design-kit"), { recursive: true });
  fs.writeFileSync(path.join(app, "design-kit.zip"), "zip-bytes");

  const discovery = cli("detect-project.mjs", [app, "--stage", "init"]);
  assert.equal(discovery.status, "empty");
  assert.equal(discovery.application, fs.realpathSync(app));

  const preview = cli("init-project.mjs", [app, "--agent", "claude", "--with-app"]);
  assert.equal(preview.status, "preview");
  assert.equal(preview.scaffold.status, "pending_init");

  const applied = cli("init-project.mjs", [app, "--agent", "claude", "--with-app", "--apply"]);
  assert.equal(applied.status, "applied");
  assert.equal(applied.scaffold.status, "scaffolded");
  assert.equal(fs.existsSync(path.join(app, "AGENTS.md")), false);
  assert.equal(fs.existsSync(path.join(app, "CLAUDE.md")), true);

  const pkg = JSON.parse(fs.readFileSync(path.join(app, "package.json"), "utf8"));
  assert.equal(pkg.scripts.preview, "vite preview --host 127.0.0.1");
  assert.equal(pkg.scripts.test, undefined);
  assert.equal(pkg.scripts.dev, "vite --host 127.0.0.1");
  const record = JSON.parse(
    fs.readFileSync(path.join(app, "design-system/project.json"), "utf8"),
  );
  assert.equal(
    record.source.designKitVersion,
    fs.readFileSync(path.join(kit, "VERSION"), "utf8").trim(),
  );

  const rerun = cli("init-project.mjs", [app, "--agent", "claude", "--with-app", "--apply"]);
  assert.equal(rerun.status, "unchanged");
  assert.equal(rerun.scaffold.status, "already_scaffolded");
});

test("compatible package.json merges scripts while incompatible package.json still conflicts", (t) => {
  const { app } = nonGitParent(t);
  fs.writeFileSync(path.join(app, "package.json"), JSON.stringify({ dependencies: { react: "^19.3.1" } }));
  assert.equal(cli("init-project.mjs", [app, "--apply"]).status, "applied");
  const merged = cli("connect-app.mjs", [app]);
  assert.equal(merged.status, "preview");
  assert.equal(merged.packageJsonMerged, true);
  const custom = {
    ...JSON.parse(fs.readFileSync(path.join(app, "package.json"), "utf8")),
    scripts: { lint: "eslint .", build: "custom-build" },
  };
  // Overriding a scaffold script or lockfile version is rejected.
  fs.writeFileSync(path.join(app, "package.json"), JSON.stringify(custom));
  const rejected = cli("connect-app.mjs", [app], 2);
  assert.equal(rejected.status, "existing_project");
  assert.ok(rejected.packageJsonConflicts.some((s) => s.includes("scripts.build")));
  assert.ok(rejected.remediation.includes("package.json"));

  fs.writeFileSync(
    path.join(app, "package.json"),
    JSON.stringify({
      dependencies: { react: "^19.3.1" },
      scripts: { lint: "eslint ." },
    }),
  );
  assert.equal(cli("connect-app.mjs", [app, "--apply"]).status, "scaffolded");
  const resultPkg = JSON.parse(fs.readFileSync(path.join(app, "package.json"), "utf8"));
  assert.equal(resultPkg.scripts.lint, "eslint .");
  assert.equal(resultPkg.scripts.preview, "vite preview --host 127.0.0.1");
});

test("scripts can be imported without running their CLI", async (t) => {
  const r = spawnSync(
    process.execPath,
    [
      "-e",
      `await import(${JSON.stringify(pathToFileURL(script("detect-project.mjs")).href)});
       await import(${JSON.stringify(pathToFileURL(script("connect-app.mjs")).href)});
       await import(${JSON.stringify(pathToFileURL(script("init-project.mjs")).href)});
       process.stdout.write("clean");`,
    ],
    { encoding: "utf8" },
  );
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "clean");

  const { detect } = await import(script("detect-project.mjs"));
  const { app } = nonGitParent(t);
  assert.equal(detect(app, "init").application, fs.realpathSync(app));
});

test("CLI entry points work through a linked Skill directory", (t) => {
  const { parent, app } = nonGitParent(t);
  const linked = path.join(parent, "linked kit");
  fs.symlinkSync(kit, linked, "junction");
  function run(name, ...args) {
    const r = spawnSync(process.execPath, [path.join(linked, "scripts", name + ".mjs"), ...args], {
      encoding: "utf8",
    });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.ok(r.stdout.trim(), name + " silently exited");
    return r.stdout;
  }
  assert.equal(JSON.parse(run("detect-project", app, "--stage", "init")).status, "empty");
  assert.equal(JSON.parse(run("init-project", app)).status, "preview");
  assert.equal(JSON.parse(run("init-project", app, "--apply")).status, "applied");
  assert.equal(JSON.parse(run("connect-app", app)).status, "preview");
  assert.ok(Array.isArray(JSON.parse(run("inspect-components", app)).components));
  assert.match(run("browser-review", "--help"), /browser-review/);
});
