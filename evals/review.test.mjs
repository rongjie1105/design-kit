import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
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
import {
  scanColors,
  focusResult,
  layoutResult,
  compare,
  verdict,
} from "../scripts/review-checks.mjs";

const kit = fileURLToPath(new URL("../", import.meta.url));
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "dk-review-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "src/components/ui"), { recursive: true });
  cpSync(join(kit, "assets/design-systems/default"), join(root, "design-system"), {
    recursive: true,
    filter: (f) => !f.endsWith("node_modules"),
  });
  writeFileSync(join(root, "src/components/ui/button.tsx"), 'const fallback="#222"');
  writeFileSync(join(root, "src/styles.css"), "/* #eee */\n.title{color:var(--primary)}");
  writeFileSync(join(root, "index.html"), "<main>Ready</main>");
  writeFileSync(join(root, "package.json"), '{"name":"fixture","version":"1.0.0"}');
  return root;
}

function run(root, out, args = [], code = 3) {
  const child = spawnSync(
    process.execPath,
    [
      join(kit, "scripts/browser-review.mjs"),
      pathToFileURL(join(root, "index.html")).href,
      "--project",
      root,
      "--out",
      join(root, out),
      ...args,
    ],
    { encoding: "utf8", env: { ...process.env, NODE_PATH: "" } },
  );
  assert.equal(child.status, code, child.stderr || child.stdout);
  if (code !== 1) return JSON.parse(readFileSync(join(root, out, "report.json")));
}

test("E07 TOK-002 finds application file, line and column, excluding copied library", (t) => {
  const root = fixture(t);
  assert.equal(scanColors(root).status, "passed");
  writeFileSync(join(root, "src/page.tsx"), '// #fff\nconst style={color:"#Ffaacc88"}');
  const { actual, status } = scanColors(root);
  assert.equal(status, "failed");
  assert.deepEqual(actual.matches, [
    { file: "src/page.tsx", line: 2, column: 21, value: "#Ffaacc88" },
  ]);
});

test("E07 overflow tolerance and interaction state determine findings", () => {
  const sample = (n) => layoutResult([{ element: "html", scrollWidth: 390 + n, clientWidth: 390 }]);
  assert.equal(sample(1).status, "passed");
  assert.equal(sample(2).status, "failed");
  assert.equal(layoutResult([]).status, "not_verified");
  const ok = { rejected: true, closed: true, restored: true };
  assert.equal(focusResult(ok).status, "passed");
  for (const key of Object.keys(ok))
    assert.equal(focusResult({ ...ok, [key]: false }).status, "failed");
});

test("E08 no browser keeps honest status, missing create config remains unverified", (t) => {
  const root = fixture(t);
  const report = run(root, "initial");
  assert.equal(report.status, "not_verified");
  assert.equal(report.engine, null);
  assert.equal(report.checks.find((c) => c.ruleId === "INT-002").status, "not_verified");
  const layouts = report.checks.filter((c) => c.ruleId === "LAY-001");
  assert.equal(layouts.length, 3);
  assert.ok(layouts.every((c) => c.status === "not_verified" && !c.evidence.length));
  run(root, "initial", [], 1);
});

test("E07 recheck keeps initial evidence, does not infer visual success", (t) => {
  const root = fixture(t);
  writeFileSync(join(root, "src/styles.css"), ".title{color:#f00}");
  const file = join(root, "config.json");
  writeFileSync(
    file,
    JSON.stringify({ create: false, reason: "No creation on the read-only page" }),
  );
  const previous = run(root, "initial", ["--config", file], 2);
  assert.equal(previous.checks.find((c) => c.ruleId === "INT-002").status, "not_applicable");
  writeFileSync(join(root, "src/styles.css"), ".title{color:var(--primary)}");
  const prior = join(root, "initial/report.json");
  const report = run(root, "recheck", ["--config", file, "--previous", prior]);
  assert.deepEqual(report.recheck, [{ ruleId: "TOK-002", before: "failed", after: "passed" }]);
  assert.deepEqual(JSON.parse(readFileSync(prior)), previous);
  assert.equal(compare([], previous)[0].after, "not_verified");
  assert.equal(
    verdict([
      { severity: "warning", status: "failed" },
      { severity: "error", status: "passed" },
    ]),
    "passed",
  );
});

test(
  "real Playwright E07 against isolated offline application",
  { skip: !process.env.DK_REVIEW_NODE_MODULES },
  (t) => {
    const root = fixture(t);
    symlinkSync(resolve(process.env.DK_REVIEW_NODE_MODULES), join(root, "node_modules"), "dir");
    const config = join(root, "config.json");
    writeFileSync(
      config,
      JSON.stringify({
        ready: "main",
        create: { trigger: "#open", input: "#name", error: "#error", submit: "#save" },
        viewports: [[390, 844]],
      }),
    );
    const page = (
      bad,
    ) => `<!doctype html><meta charset="utf-8"><main style="width:${bad ? "800px" : "auto"}">
 <button id="open">New</button><section hidden><input id="name"><button id="save">Save</button><div id="error" hidden>Required</div></section></main>
 <script>
 const panel=document.querySelector('section')
 const trigger=document.querySelector('#open')
 trigger.onclick=()=>{panel.hidden=false;document.querySelector('#name').focus()}
 document.querySelector('#save').onclick=()=>document.querySelector('#error').hidden=false
 document.onkeydown=e=>{if(e.key==='Escape'){panel.hidden=true;${bad ? "" : "trigger.focus()"}}}
 </script>`;
    writeFileSync(join(root, "index.html"), page(true));
    writeFileSync(join(root, "src/styles.css"), ".title{color:#123}");
    const first = run(root, "initial", ["--config", config], 2);
    assert.ok(first.engine);
    assert.deepEqual(
      first.checks.map((c) => c.status),
      ["failed", "failed", "failed"],
    );
    writeFileSync(join(root, "index.html"), page(false));
    writeFileSync(join(root, "src/styles.css"), ".title{color:var(--primary)}");
    const final = run(
      root,
      "recheck",
      ["--config", config, "--previous", join(root, "initial/report.json")],
      0,
    );
    assert.equal(final.recheck.length, 3);
    assert.ok(final.recheck.every((c) => c.after === "passed"));
    assert.ok(readFileSync(join(root, "recheck/390x844-light.png")).length > 0);
  },
);
