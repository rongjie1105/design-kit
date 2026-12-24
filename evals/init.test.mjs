import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "init-dk-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, ".git"));
  return root;
}
function run(root, args = [], code = 0) {
  const cmd = fileURLToPath(new URL("../scripts/init-project.mjs", import.meta.url));
  const r = spawnSync(process.execPath, [cmd, root, ...args], { encoding: "utf8" });
  assert.equal(r.status, code, r.stderr + r.stdout);
  return JSON.parse(r.stdout);
}
test("E01 preview, scoped apply, idempotent rerun and agent addition", (t) => {
  const root = fixture(t);
  const file = path.join(root, "AGENTS.md");
  const before = "Preserve this\r\n";
  fs.writeFileSync(file, before);
  assert.equal(run(root).status, "preview");
  assert.deepEqual(fs.readdirSync(root).sort(), [".git", "AGENTS.md"]);
  const args = ["--apply", "--agent", "codex"];
  assert.equal(run(root, args).status, "applied");
  assert.equal(fs.existsSync(path.join(root, "CLAUDE.md")), false);
  assert.ok(fs.readFileSync(file, "utf8").startsWith(before));
  assert.equal(run(root, args).status, "unchanged");
  assert.equal(run(root, ["--apply"]).status, "applied");
  assert.equal(run(root, ["--apply"]).status, "unchanged");
  assert.equal(fs.readFileSync(file, "utf8").split("<!-- design-kit:start -->").length, 2);
});
test("E02 allows project overrides and rejects modifying protected package files", (t) => {
  const root = fixture(t);
  const pkg = path.join(root, "package.json");
  fs.writeFileSync(pkg, '{"dependencies":{"react":"19"}}');
  run(root, ["--apply"]);
  const custom = path.join(root, "design-system/overrides/project.md");
  fs.writeFileSync(custom, "project override");
  assert.equal(run(root, ["--apply"]).status, "unchanged");
  assert.equal(fs.readFileSync(custom, "utf8"), "project override");
  assert.equal(fs.readFileSync(pkg, "utf8"), '{"dependencies":{"react":"19"}}');

  const protectedFile = path.join(root, "design-system/components/registry.json");
  const before = fs.readFileSync(protectedFile, "utf8");
  fs.appendFileSync(protectedFile, "\n");
  assert.equal(run(root, ["--apply"], 2).status, "conflict");
  assert.ok(fs.readFileSync(protectedFile, "utf8").endsWith("\n\n"));
  assert.ok(before.length > 0);
});
test("E03 multiple applications and inherited systems never gain a new default copy", (t) => {
  const root = fixture(t);
  for (const name of ["admin", "web"]) {
    fs.mkdirSync(path.join(root, name));
    fs.writeFileSync(path.join(root, name, "index.html"), "");
  }
  run(root, ["--apply"], 2);
  assert.equal(fs.existsSync(path.join(root, "design-system")), false);
  const other = fixture(t);
  run(other, ["--apply"]);
  const app = path.join(other, "web");
  fs.mkdirSync(app);
  fs.writeFileSync(path.join(app, "index.html"), "");
  run(app, ["--apply"], 2);
  assert.deepEqual(fs.readdirSync(app), ["index.html"]);
});
test("E04 malformed instruction marker prevents all writes", (t) => {
  const root = fixture(t);
  fs.writeFileSync(path.join(root, "CLAUDE.md"), "<!-- design-kit:start -->");
  run(root, ["--apply"], 1);
  assert.deepEqual(fs.readdirSync(root).sort(), [".git", "CLAUDE.md"]);
});
