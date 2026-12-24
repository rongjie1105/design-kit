import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const kit = fileURLToPath(new URL("../", import.meta.url));
const cli = (name, args, code = 0) => {
  const r = spawnSync(process.execPath, [path.join(kit, "scripts", name), ...args], {
    encoding: "utf8",
  });
  assert.equal(r.status, code, r.stderr + r.stdout);
  return JSON.parse(r.stdout);
};

function initApp(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dk-hash-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, ".git"));
  fs.writeFileSync(path.join(root, "package.json"), '{"dependencies":{"react":"^19.3.1"}}');
  cli("init-project.mjs", [root, "--apply"]);
  return { root, ds: path.join(root, "design-system") };
}

test("official overrides stay valid across validate, init rerun, scaffold and update", (t) => {
  const { root, ds } = initApp(t);
  const recordFile = path.join(ds, "project.json");
  const record = JSON.parse(fs.readFileSync(recordFile, "utf8"));
  assert.equal(record.files["overrides/project.md"], undefined);
  assert.ok(record.files["components/registry.json"]);

  const overrideFile = path.join(ds, "overrides/project.md");
  fs.writeFileSync(overrideFile, fs.readFileSync(overrideFile, "utf8") + "\n批准覆盖：移动端表格改卡片。\n");

  const checked = cli("validate-assets.mjs", [ds]);
  assert.equal(checked.status, "valid");
  assert.deepEqual(checked.changed, []);
  assert.equal(checked.projectOverrides.customized, true);
  assert.equal(checked.count, Object.keys(record.files).length);

  assert.equal(cli("init-project.mjs", [root, "--apply"]).status, "unchanged");
  assert.equal(cli("connect-app.mjs", [root, "--apply"]).status, "scaffolded");

  const update = cli("check-update.mjs", [root]);
  assert.equal(update.status, "compared");
  assert.deepEqual(update.comparison.localChanges.modified, ["overrides/project.md"]);
  assert.ok(update.manualReview.some((m) => m.path === "overrides/project.md"));

  // Legacy records that still pinned overrides/project.md must also not report false drift.
  record.files["overrides/project.md"] = "0".repeat(64);
  fs.writeFileSync(recordFile, JSON.stringify(record, null, 2) + "\n");
  assert.equal(cli("validate-assets.mjs", [ds]).status, "valid");
  assert.equal(cli("init-project.mjs", [root]).status, "unchanged");
});

test("protected source edits and registry edits are still reported as drift", (t) => {
  const { root, ds } = initApp(t);
  fs.appendFileSync(path.join(ds, "components/registry.json"), "\n");
  const checked = cli("validate-assets.mjs", [ds], 2);
  assert.equal(checked.status, "changed");
  assert.deepEqual(checked.changed, ["components/registry.json"]);
  assert.equal(checked.projectOverrides.customized, false);
  assert.equal(cli("init-project.mjs", [root], 2).status, "conflict");
  assert.equal(cli("connect-app.mjs", [root], 1).status, "error");
});
