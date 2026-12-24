import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const kit = fileURLToPath(new URL("../", import.meta.url));
const assets = join(kit, "assets/design-systems/default");

test("StatusBadge supports optional label while keeping English stage default", () => {
  const source = readFileSync(
    join(assets, "showcase/src/components/common/status-badge.tsx"),
    "utf8",
  );
  assert.match(source, /label\?: string/);
  assert.match(source, /\{label \?\? stage\}/);
  assert.match(source, /export const stages = \["Planned", "In progress", "Completed"\] as const/);

  const guidelines = readFileSync(join(assets, "components/guidelines.md"), "utf8");
  assert.match(guidelines, /label="进行中"/);
  assert.match(guidelines, /src\/components\/domain\//);
});

test("COMP-001 and inspect-components follow subset semantics with business components present", (t) => {
  const rules = JSON.parse(readFileSync(join(assets, "review/rules.json"), "utf8")).rules;
  const comp = rules.find((r) => r.id === "COMP-001");
  assert.match(comp.procedure, /子集核对/);
  assert.match(comp.procedure, /不作为 error 判失败/);
  assert.doesNotMatch(comp.procedure, /^比对 TSX 文件集合/);

  const app = mkdtempSync(join(tmpdir(), "dk-comp-subset-"));
  t.after(() => rmSync(app, { recursive: true, force: true }));
  const put = (rel, content) => {
    mkdirSync(dirname(join(app, rel)), { recursive: true });
    writeFileSync(join(app, rel), content);
  };
  put("src/components/common/status-tag.tsx", "export function StatusTag() {}");
  put("src/components/domain/issue-badge.tsx", "export function IssueBadge() {}");
  const declared = [{ path: "src/components/common/status-tag.tsx", name: "StatusTag" }];

  const r = spawnSync(process.execPath, [join(kit, "scripts/inspect-components.mjs"), app], {
    encoding: "utf8",
  });
  assert.equal(r.status, 0, r.stderr);
  const found = JSON.parse(r.stdout).components;
  // Both the declared component and an extra business component are discovered,
  // and the subset check succeeds even though full file sets are no longer equal.
  assert.equal(found.length, 2);
  for (const item of declared) {
    assert.ok(found.some((c) => c.path === item.path && c.exports.includes(item.name)));
  }

  const imported = spawnSync(
    process.execPath,
    [
      "-e",
      `const m = await import(${JSON.stringify("file://" + join(kit, "scripts/inspect-components.mjs"))});
       if (typeof m.inspectComponents !== "function") process.exit(1);
       const r = m.inspectComponents(${JSON.stringify(app)});
       process.stdout.write(JSON.stringify({ count: r.components.length }));`,
    ],
    { encoding: "utf8" },
  );
  assert.equal(imported.status, 0, imported.stderr);
  assert.deepEqual(JSON.parse(imported.stdout), { count: 2 });
});
