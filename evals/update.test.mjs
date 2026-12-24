import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { compareVersion } from "../scripts/check-update.mjs";

const kit = fileURLToPath(new URL("../", import.meta.url));
const cli = path.join(kit, "scripts/check-update.mjs");
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "dk-update-base-")));
fs.mkdirSync(path.join(base, ".git"));
const init = spawnSync(process.execPath, [path.join(kit, "scripts/init-project.mjs"), base, "--apply"], {
  encoding: "utf8",
});
assert.equal(init.status, 0, init.stdout + init.stderr);
after(() => fs.rmSync(base, { recursive: true, force: true }));

function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "dk update ")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const app = path.join(root, "app");
  fs.cpSync(base, app, { recursive: true });
  return { root, app, system: path.join(app, "design-system") };
}

function candidate(fixture) {
  const dir = path.join(fixture.root, "candidate");
  fs.cpSync(fixture.system, dir, { recursive: true });
  return dir;
}

function put(root, name, text) {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

function record(system, update) {
  const file = path.join(system, "project.json");
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  update(value);
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
}

function manifest(system, update) {
  const file = path.join(system, "manifest.json");
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  update(value);
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
}

function run(app, args = [], code = 0) {
  const child = spawnSync(process.execPath, [cli, app, ...args], { encoding: "utf8" });
  assert.equal(child.status, code, child.stdout + child.stderr);
  return JSON.parse(child.stdout);
}

function snapshot(root) {
  return fs
    .readdirSync(root, { recursive: true, withFileTypes: true })
    .map((entry) => {
      const file = path.join(entry.parentPath, entry.name);
      const relative = path.relative(root, file);
      if (entry.isDirectory()) return [relative, "directory"];
      if (entry.isSymbolicLink()) return [relative, "symlink", fs.readlinkSync(file)];
      return [relative, fs.readFileSync(file).toString("base64")];
    })
    .sort(([a], [b]) => a.localeCompare(b));
}

function byPath(report, name) {
  return report.comparison.files.find((file) => file.path === name);
}

test("real M2 initialization compares with the bundled candidate without writes", (t) => {
  const { root, app } = fixture(t);
  const before = snapshot(root);
  const report = run(app);
  assert.equal(report.status, "unchanged");
  assert.equal(report.versions.relation, "same");
  assert.equal(report.candidate.explicit, false);
  assert.equal(report.comparison.summary.total, 72);
  assert.equal(report.comparison.summary.unchanged, 72);
  assert.equal(report.remote.queried, false);
  assert.equal(report.remote.latestKnown, false);
  assert.equal(report.writes, 0);
  assert.deepEqual(snapshot(root), before);
});

test("three-way union distinguishes additions, deletions, identical edits and conflicts", (t) => {
  const f = fixture(t);
  const c = candidate(f);
  put(f.system, "foundations/layout.md", "local only");
  put(f.system, "theme/globals.css", "local theme");
  put(f.system, "local-note.md", "local addition");
  fs.rmSync(path.join(f.system, "DESIGN.md"));
  fs.rmSync(path.join(f.system, "references/screenshots/04-detail.png"));
  put(c, "DESIGN.md", "candidate only");
  fs.rmSync(path.join(c, "references/screenshots/01-patterns.png"));
  put(c, "candidate-note.md", "candidate addition");
  put(f.system, "foundations/typography.md", "same edit");
  put(c, "foundations/typography.md", "same edit");
  put(f.system, "shared-note.md", "same addition");
  put(c, "shared-note.md", "same addition");
  fs.rmSync(path.join(f.system, "showcase/LICENSE-Inter.txt"));
  fs.rmSync(path.join(c, "showcase/LICENSE-Inter.txt"));
  put(f.system, "components/guidelines.md", "local guidelines");
  put(c, "components/guidelines.md", "candidate guidelines");
  put(f.system, "different-note.md", "local addition");
  put(c, "different-note.md", "candidate addition");
  put(f.system, "references/screenshots/02-projects.png", "local image");
  fs.rmSync(path.join(c, "references/screenshots/02-projects.png"));
  put(f.system, "overrides/project.md", "local exception");
  put(c, "overrides/project.md", "upstream template");
  manifest(c, (value) => (value.version = "1.1.0"));
  const before = snapshot(f.root);
  const report = run(f.app, ["--candidate", c], 2);
  assert.equal(report.status, "conflicts");
  assert.equal(report.versions.relation, "newer");
  const expected = {
    "foundations/layout.md": "local_only",
    "theme/globals.css": "local_only",
    "local-note.md": "local_only",
    "DESIGN.md": "conflict",
    "references/screenshots/04-detail.png": "local_only",
    "references/screenshots/01-patterns.png": "candidate_only",
    "candidate-note.md": "candidate_only",
    "foundations/typography.md": "identical_change",
    "shared-note.md": "identical_change",
    "showcase/LICENSE-Inter.txt": "identical_change",
    "components/guidelines.md": "conflict",
    "different-note.md": "conflict",
    "references/screenshots/02-projects.png": "conflict",
    "overrides/project.md": "conflict",
  };
  for (const [file, classification] of Object.entries(expected)) {
    assert.equal(byPath(report, file).classification, classification, file);
  }
  assert.equal(byPath(report, "DESIGN.md").localChange, "deleted");
  assert.equal(byPath(report, "references/screenshots/04-detail.png").localChange, "deleted");
  assert.equal(byPath(report, "references/screenshots/01-patterns.png").candidateChange, "deleted");
  assert.equal(byPath(report, "shared-note.md").localChange, "added");
  assert.equal(byPath(report, "references/screenshots/02-projects.png").candidateChange, "deleted");
  assert.ok(report.comparison.localChanges.added.includes("local-note.md"));
  assert.ok(report.comparison.candidateChanges.added.includes("candidate-note.md"));
  assert.ok(report.manualReview.some((item) => item.path === "overrides/project.md"));
  assert.ok(report.affectedScopes.includes("theme"));
  assert.ok(report.verification.some((item) => item.scope === "components"));
  assert.deepEqual(snapshot(f.root), before);
});

test("missing baseline and self-built systems report evidence gaps, not no change", (t) => {
  const missing = fixture(t);
  fs.rmSync(path.join(missing.system, "project.json"));
  const before = snapshot(missing.root);
  const absent = run(missing.app, [], 3);
  assert.equal(absent.reason, "missing_baseline");
  assert.equal(absent.comparison.status, "unavailable");
  assert.equal(absent.comparison.files, undefined);
  assert.deepEqual(snapshot(missing.root), before);

  const custom = fixture(t);
  record(custom.system, (value) => {
    value.source = { name: "self-built", version: "2.0.0" };
  });
  put(custom.system, "local.md", "current state");
  const report = run(custom.app, [], 3);
  assert.equal(report.reason, "candidate_required_for_custom_system");
  assert.equal(report.current.fileCount, 73);
  assert.ok(report.current.changesFromBaseline.added.includes("local.md"));
  assert.equal(report.candidate, null);
});

test("identity mismatch and an older candidate remain explicit and read-only", (t) => {
  const mismatch = fixture(t);
  const other = candidate(mismatch);
  manifest(other, (value) => (value.name = "another-system"));
  const rejected = run(mismatch.app, ["--candidate", other], 3);
  assert.equal(rejected.reason, "candidate_identity_mismatch");
  assert.equal(rejected.versions.candidate, "1.0.0");

  const older = fixture(t);
  const previous = candidate(older);
  manifest(previous, (value) => (value.version = "0.9.0"));
  put(previous, "references/screenshots/03-create.png", "old candidate content");
  const report = run(older.app, ["--candidate", previous]);
  assert.equal(report.versions.relation, "older");
  assert.equal(byPath(report, "references/screenshots/03-create.png").classification, "candidate_only");
  assert.equal(report.status, "compared");
});

test("unsafe baseline paths, invalid digests and symlinks are rejected without outside reads", (t) => {
  for (const [name, key, value] of [
    ["traversal", "../outside.txt", "0".repeat(64)],
    ["absolute", "/tmp/outside.txt", "0".repeat(64)],
    ["backslash", "..\\outside.txt", "0".repeat(64)],
    ["self record", "project.json", "0".repeat(64)],
    ["invalid digest", "DESIGN.md", "not-a-digest"],
  ]) {
    const f = fixture(t);
    put(f.root, "outside.txt", "must not be read");
    record(f.system, (data) => {
      if (name === "invalid digest") data.files[key] = value;
      else {
        delete data.files["DESIGN.md"];
        data.files[key] = value;
      }
    });
    const before = snapshot(f.root);
    const report = run(f.app, [], 1);
    assert.equal(report.status, "error", name);
    assert.equal(report.writes, 0);
    assert.deepEqual(snapshot(f.root), before, name);
  }

  const linked = fixture(t);
  put(linked.root, "secret.txt", "secret");
  fs.symlinkSync(path.join(linked.root, "secret.txt"), path.join(linked.system, "linked-secret"));
  assert.match(run(linked.app, [], 1).error, /symlink/i);

  const linkedCandidate = fixture(t);
  const c = candidate(linkedCandidate);
  fs.symlinkSync(path.join(linkedCandidate.root, "secret.txt"), path.join(c, "linked-secret"));
  assert.match(run(linkedCandidate.app, ["--candidate", c], 1).error, /symlink/i);
});

test("candidate validation is static and malformed arguments are errors", (t) => {
  const f = fixture(t);
  const c = candidate(f);
  const marker = path.join(f.root, "script-executed");
  manifest(c, (value) => {
    value.showcase.install = `node -e "require('fs').writeFileSync('${marker}', 'bad')"`;
  });
  const before = snapshot(f.root);
  const staticReport = run(f.app, ["--candidate", c]);
  assert.equal(staticReport.status, "compared");
  assert.equal(byPath(staticReport, "manifest.json").classification, "candidate_only");
  assert.equal(fs.existsSync(marker), false);
  assert.deepEqual(snapshot(f.root), before);
  assert.equal(run(f.app, ["--candidate", path.join(f.root, "absent")], 1).status, "error");
  const extra = spawnSync(process.execPath, [cli, f.app, "extra"], { encoding: "utf8" });
  assert.equal(extra.status, 1);
});

test("SemVer precedence never uses lexicographic version ordering", () => {
  assert.equal(compareVersion("1.0.0", "1.0.10"), "newer");
  assert.equal(compareVersion("1.0.0", "1.0.0-alpha"), "older");
  assert.equal(compareVersion("1.0.0-alpha.9", "1.0.0-alpha.10"), "newer");
  assert.equal(compareVersion("1.0.0+local", "1.0.0+upstream"), "same");
  assert.equal(compareVersion("1.0", "2.0.0"), "unknown");
  assert.equal(compareVersion("1.0.0", "2.0.0"), "newer");
});

test("missing or empty inventory cannot turn a local deletion into a candidate addition", (t) => {
  const { app, system, root } = fixture(t);
  fs.unlinkSync(path.join(system, "DESIGN.md"));
  for (const files of [undefined, {}, { "DESIGN.md": "0".repeat(64) }]) {
    record(system, (data) => (data.files = files));
    const before = snapshot(root);
    const report = run(app, [], 3);
    assert.equal(report.reason, "missing_baseline");
    assert.equal(report.current.changesFromBaseline, null);
    assert.equal(report.comparison.status, "unavailable");
    assert.equal(report.comparison.files, undefined);
    assert.deepEqual(snapshot(root), before);
  }
});

test("Update honors independent non-Git apps and inherited workspace systems", (t) => {
  const { app, system } = fixture(t);
  fs.rmdirSync(path.join(app, ".git"));
  const child = path.join(app, "apps/web");
  put(child, "package.json", '{"dependencies":{"react":"19"}}');
  assert.equal(run(child, [], 3).reason, "missing_design_system");
  put(app, "package.json", '{"workspaces":["apps/*"]}');
  assert.equal(run(child).designSystem, system);
  fs.mkdirSync(path.join(child, ".git"));
  assert.equal(run(child, [], 3).reason, "missing_design_system");
});

test("explicit candidate root symlink is rejected before resolving the directory", (t) => {
  const f = fixture(t);
  const alias = path.join(f.root, "alias");
  fs.symlinkSync(candidate(f), alias, "dir");
  const before = snapshot(f.root);
  for (const name of [alias, alias + path.sep]) {
    assert.match(run(f.app, ["--candidate", name], 1).error, /unsafe|symlink/i);
  }
  assert.deepEqual(snapshot(f.root), before);
});
