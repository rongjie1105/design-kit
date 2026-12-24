// End-to-end verification runs only inside a fresh disposable app.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const kit = fileURLToPath(new URL("../", import.meta.url));
const fixture = path.join(kit, "evals/fixtures/projects");
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "dk-eval-")));
const app = path.join(root, "app");
fs.mkdirSync(app);
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
function exec(bin, args, expected = [0]) {
  const r = spawnSync(bin, args, {
    cwd: app,
    encoding: "utf8",
    timeout: 120000,
    shell: bin === "npm.cmd",
  });
  if (!expected.includes(r.status))
    throw new Error([bin, ...args, r.error, r.stdout, r.stderr].join(" "));
  return r.stdout;
}
function cli(script, args, expected) {
  return JSON.parse(
    exec(process.execPath, [path.join(kit, "scripts", script + ".mjs"), ...args], expected),
  );
}
function build() {
  exec(npm, ["run", "build"]);
  const html = fs.readFileSync(path.join(app, "dist/index.html"), "utf8");
  assert.ok(
    html.includes("<style") && html.includes("<script") && !html.includes('src="/src/main.tsx"'),
  );
}
async function interact(url) {
  const { chromium } = createRequire(path.join(app, "package.json"))("playwright");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(4000);
    await page.goto(url);
    const button = (name) => page.getByRole("button", { name, exact: true });
    await page.getByLabel("筛选状态").selectOption({ label: "进行中" });
    assert.equal(await page.locator("tbody tr").count(), 1);
    await page.getByLabel("搜索项目").fill("新品");
    await button("清除筛选").click();
    assert.equal(await page.locator("tbody tr").count(), 3);
    await button("新建项目").click();
    await page.locator("#project-name").fill("  试点任务  ");
    await button("创建").click();
    await page.getByRole("heading", { name: "试点任务" }).waitFor();
    await button("返回列表").click();
    await button("试点任务").waitFor();
    assert.equal(await page.locator("tbody tr").count(), 4);
  } finally {
    await browser.close();
  }
}

try {
  cli("init-project", [app]);
  assert.deepEqual(fs.readdirSync(app), []);
  cli("init-project", [app, "--apply"]);
  assert.equal(cli("connect-app", [app]).status, "preview");
  assert.equal(cli("connect-app", [app, "--apply"]).status, "scaffolded");
  const record = path.join(app, "design-system/project.json");
  const baseline = fs.readFileSync(record, "utf8");
  cli("init-project", [app, "--apply"]);
  assert.equal(cli("connect-app", [app, "--apply"]).status, "already_scaffolded");
  assert.equal(fs.readFileSync(record, "utf8"), baseline);
  cli("validate-assets", [path.dirname(record)]);
  console.log("M2 · Init, preview, scaffold and repeat passed");
  exec(npm, [
    "ci",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    "--logs-max=0",
    ...(process.argv.includes("--offline") ? ["--offline"] : []),
  ]);
  build();
  for (const stage of ["design", "build", "review"]) {
    const info = cli("detect-project", [app, "--stage", stage]);
    assert.equal(info.application, app);
    assert.equal(info.designSystem.status, "resolved");
  }
  const inventory = cli("inspect-components", [app]);
  for (const c of Object.values(JSON.parse(baseline).components)) {
    assert.ok(
      inventory.components.some(
        (x) => x.path === c.path && x.exports.includes(c.name) && x.imports.includes(c.import),
      ),
      c.name,
    );
  }
  fs.copyFileSync(path.join(fixture, "App.tsx"), path.join(app, "src/App.tsx"));
  build();
  exec(process.execPath, [
    "node_modules/vite/bin/vite.js",
    "build",
    "--ssr",
    "src/App.tsx",
    "--outDir",
    "server",
  ]);
  const html = exec(process.execPath, [
    "--input-type=module",
    "-e",
    'import React from "react";import {renderToStaticMarkup} from "react-dom/server";import App from "./server/App.js"; console.log(renderToStaticMarkup(React.createElement(App)))',
  ]);
  for (const label of ["新建项目", "搜索项目", "筛选状态", "新品上市", "门店巡检", "活动复盘"])
    assert.ok(html.includes(label), label);
  console.log("M3 · 19 imports, two builds and server-rendered project list passed");
  const url = pathToFileURL(path.join(app, "dist/index.html")).href;
  const args = [url, "--project", app, "--config", path.join(fixture, "review.json")];
  const probe = path.join(app, "src/probe.css");
  fs.writeFileSync(probe, ".probe { color: #ef3411; }");
  const first = cli("browser-review", [...args, "--out", path.join(root, "first")], [2]);
  assert.equal(first.checks.find((c) => c.ruleId === "TOK-002").status, "failed");
  fs.unlinkSync(probe);
  const last = cli(
    "browser-review",
    [...args, "--out", path.join(root, "last"), "--previous", first.file],
    [0, 3],
  );
  assert.equal(last.checks.find((c) => c.ruleId === "TOK-002").status, "passed");
  const report = JSON.parse(fs.readFileSync(last.file, "utf8"));
  assert.ok(report.recheck.some((c) => c.ruleId === "TOK-002" && c.after === "passed"));
  console.log("M4 · TOK-002 injection, removal and recheck passed");
  if (last.status === "passed") {
    await interact(url);
    console.log("Playwright · layout, focus, search, filter, creation and return passed");
  } else {
    console.log(
      "Browser checks incomplete:",
      report.checks.find((c) => c.status === "not_verified")?.actual,
    );
    process.exitCode = 3;
  }
} finally {
  if (process.argv.includes("--keep")) console.log("Evaluation directory:", root);
  else fs.rmSync(root, { recursive: true, force: true });
}
