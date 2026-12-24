import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";

const kit = fileURLToPath(new URL("../", import.meta.url));
const cli = join(kit, "scripts/browser-review.mjs");

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "dk-multi-review-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "src/components/ui"), { recursive: true });
  cpSync(join(kit, "assets/design-systems/default"), join(root, "design-system"), {
    recursive: true,
    filter: (f) => !f.endsWith("node_modules"),
  });
  writeFileSync(join(root, "src/styles.css"), ".title{color:var(--primary)}");
  writeFileSync(join(root, "index.html"), "<main>Ready</main>");
  writeFileSync(join(root, "package.json"), '{"name":"fixture","version":"1.0.0"}');
  return root;
}

function run(root, out, config, url, code) {
  const configFile = join(root, `config-${out}.json`);
  writeFileSync(configFile, JSON.stringify(config));
  const child = spawnSync(
    process.execPath,
    [
      cli,
      url,
      "--project",
      root,
      "--out",
      join(root, out),
      "--config",
      configFile,
    ],
    { encoding: "utf8" },
  );
  assert.equal(child.status, code, child.stderr || child.stdout);
  if (code === 1) return child.stderr;
  return JSON.parse(readFileSync(join(root, out, "report.json"), "utf8"));
}

const sel = (id) => ({
  trigger: `#open-${id}`,
  input: `#in-${id}`,
  submit: `#save-${id}`,
  error: `#err-${id}`,
});

test("multi create config validation and import safety without a browser", async (t) => {
  const root = fixture(t);
  const url = pathToFileURL(join(root, "index.html")).href;
  run(root, "empty-arr", { create: [] }, url + "#/issues", 1);
  run(root, "bad-arr", { create: [sel("a"), { trigger: "#x" }] }, url + "#/issues", 1);

  const issues = run(
    root,
    "issues",
    { viewports: [[390, 844]], create: [sel("a"), { ...sel("b"), name: "second" }] },
    url + "#/issues",
    3,
  );
  const board = run(root, "board", { create: false, reason: "Read-only board" }, url + "#/board", 3);
  assert.ok(issues.route.endsWith("#/issues"));
  assert.ok(board.route.endsWith("#/board"));
  assert.notEqual(issues.route, board.route);
  const unverified = issues.checks.filter((c) => c.ruleId === "INT-002");
  assert.deepEqual(unverified.map((c) => c.scenario), [1, "second"]);
  assert.ok(unverified.every((c) => c.status === "not_verified"));

  const imported = spawnSync(
    process.execPath,
    ["-e", `await import(${JSON.stringify(pathToFileURL(cli).href)}); process.stdout.write("ok");`],
    { encoding: "utf8" },
  );
  assert.equal(imported.status, 0, imported.stderr);
  assert.equal(imported.stdout, "ok");
  const mod = await import("../scripts/browser-review.mjs");
  assert.equal(mod.safeHashRoute("#/issues"), "#/issues");
  assert.equal(mod.safeHashRoute("#/issues?token=abc"), "#/issues");
  assert.equal(mod.safeHashRoute("#access_token=secret"), "");
});

test(
  "multi create checks all scenarios, records diagnostics and rechecks by scenario",
  { skip: !process.env.DK_REVIEW_NODE_MODULES },
  (t) => {
    const root = fixture(t);
    symlinkSync(process.env.DK_REVIEW_NODE_MODULES, join(root, "node_modules"), "dir");
    const page = (alphaOk) => `<!doctype html><meta charset="utf-8"><main>App
 <button id="open-a">New A</button><section id="panel-a" role="dialog" aria-label="Dialog A" hidden><input id="in-a"><button id="save-a">Save</button><div id="err-a" hidden>Required</div></section>
 <button id="open-b">New B</button><section id="panel-b" role="dialog" aria-label="Dialog B" hidden><input id="in-b"><button id="save-b">Save</button><div id="err-b" hidden>Required</div></section></main>
 <script>
 for (const id of ['a','b']) {
   const panel = document.getElementById('panel-'+id), trigger = document.getElementById('open-'+id);
   trigger.onclick = () => { panel.hidden = false; document.getElementById('in-'+id).focus(); };
   document.getElementById('save-'+id).onclick = () => document.getElementById('err-'+id).hidden = false;
   document.addEventListener('keydown', e => {
     if (e.key !== 'Escape' || panel.hidden) return;
     if (id === 'a' && ${!alphaOk}) return;
     panel.hidden = true; trigger.focus();
   });
 }
 </script>`;
    writeFileSync(join(root, "index.html"), page(false));
    const config = {
      ready: "main",
      viewports: [[390, 844]],
      create: [{ ...sel("a"), name: "alpha" }, { ...sel("b"), name: "beta" }],
    };
    const url = pathToFileURL(join(root, "index.html")).href + "#/issues";
    const first = run(root, "multi-initial", config, url, 2);
    const interactions = first.checks.filter((c) => c.ruleId === "INT-002");
    assert.equal(interactions.length, 2);
    assert.equal(interactions[0].status, "failed");
    assert.equal(interactions[0].scenario, "alpha");
    assert.equal(interactions[0].actual.closed, false);
    assert.equal(interactions[0].actual.activeElement.id, "save-a");
    assert.equal(interactions[0].actual.openDialogs.length, 1);
    assert.equal(interactions[1].status, "passed");
    assert.equal(interactions[1].scenario, "beta");

    writeFileSync(join(root, "index.html"), page(true));
    const configFile = join(root, "config-multi-recheck.json");
    writeFileSync(configFile, JSON.stringify(config));
    const recheckOut = join(root, "multi-recheck");
    const r = spawnSync(
      process.execPath,
      [
        cli,
        url,
        "--project",
        root,
        "--out",
        recheckOut,
        "--config",
        configFile,
        "--previous",
        join(root, "multi-initial/report.json"),
      ],
      { encoding: "utf8" },
    );
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const second = JSON.parse(readFileSync(join(recheckOut, "report.json"), "utf8"));
    assert.deepEqual(second.recheck, [
      { ruleId: "INT-002", scenario: "alpha", viewport: "390x844", theme: "light", before: "failed", after: "passed" },
    ]);
  },
);
