import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import assert from "node:assert/strict";

function run(app, expected = 0, apply = true) {
  const args = [fileURLToPath(new URL("../scripts/connect-app.mjs", import.meta.url)), app];
  if (apply) args.push("--apply");
  const r = spawnSync(process.execPath, args, { encoding: "utf8" });
  assert.equal(r.status, expected, r.stdout + r.stderr);
  return JSON.parse(r.stdout);
}
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dk-connect-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const system = path.join(dir, "design-system");
  fs.cpSync(fileURLToPath(new URL("../assets/design-systems/default", import.meta.url)), system, {
    recursive: true,
    filter: (p) => !["node_modules", "test-results"].includes(path.basename(p)),
  });
  fs.writeFileSync(
    path.join(system, "project.json"),
    JSON.stringify({ source: { name: "default", version: "1.0.0" } }),
  );
  return dir;
}

test("scaffold previews first, preserves instructions and is idempotent after app edits", (t) => {
  const app = fixture(t);
  fs.writeFileSync(path.join(app, "AGENTS.md"), "project rules");
  assert.equal(run(app, 0, false).status, "preview");
  assert.deepEqual(fs.readdirSync(app).sort(), ["AGENTS.md", "design-system"]);
  assert.equal(run(app).components, 19);
  const file = path.join(app, "src/App.tsx");
  fs.writeFileSync(file, "project edits");
  assert.equal(run(app).status, "already_scaffolded");
  assert.equal(fs.readFileSync(file, "utf8"), "project edits");
  assert.equal(fs.readFileSync(path.join(app, "AGENTS.md"), "utf8"), "project rules");
});
test("existing engineering files and symlinks are not overwritten", (t) => {
  const app = fixture(t);
  fs.symlinkSync(path.join(app, "design-system"), path.join(app, "src"), "dir");
  fs.writeFileSync(path.join(app, "package.json"), "{}");
  assert.equal(run(app, 2).status, "existing_project");
  assert.equal(fs.readFileSync(path.join(app, "package.json"), "utf8"), "{}");
  assert.ok(!fs.existsSync(path.join(app, "design-system/App.tsx")));
});
test("modified defaults require tailored integration", (t) => {
  const app = fixture(t);
  fs.appendFileSync(path.join(app, "design-system/theme/globals.css"), "/* local change */");
  assert.equal(run(app, 1).status, "error");
  assert.ok(!fs.existsSync(path.join(app, "src")));
});
