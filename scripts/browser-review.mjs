#!/usr/bin/env node
import { parseArgs } from "node:util";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { resolve, join, relative, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readObject, discoverSystem, exists, within } from "./design-system.mjs";
import {
  scanColors,
  layoutResult,
  measure,
  focusResult,
  verdict,
  compare,
} from "./review-checks.mjs";

const usage =
  "node scripts/browser-review.mjs URL --project TARGET --out DIR [--config FILE] [--system DIR] [--previous DIR/report.json]";
const methods = {
  "TOK-002": "source-analysis",
  "LAY-001": "browser-dom",
  "INT-002": "browser-interaction",
};
function rulesFor(project, explicit) {
  const dirs = [project];
  while (!exists(join(dirs.at(-1), ".git")) && dirname(dirs.at(-1)) !== dirs.at(-1)) {
    dirs.push(dirname(dirs.at(-1)));
  }
  if (!exists(join(dirs.at(-1), ".git"))) dirs.splice(1);
  const system = discoverSystem(dirs, "review", explicit);
  if (system.status !== "resolved")
    throw new Error(
      system.error ?? "No project design system. Inspect project constraints before reviewing.",
    );
  const manifest = readObject(system.manifest);
  const file = realpathSync(join(system.root, manifest.assets.review));
  if (!system.files.includes(file)) throw new Error("Review rules must be in load.review");
  const { rules } = readObject(file);
  const scope = Object.keys(methods).map((id) => {
    const matches = rules.filter((r) => r.id === id);
    if (
      matches.length !== 1 ||
      matches[0].method !== methods[id] ||
      !["error", "warning"].includes(matches[0].severity)
    )
      throw new Error("Unsupported rule: " + id);
    return matches[0];
  });
  return { designSystem: { name: system.name, version: system.version }, scope };
}

// Keep hash-route paths readable (e.g. #/issues) while dropping hash query strings and token-like fragments.
export function safeHashRoute(hash) {
  if (typeof hash !== "string" || !hash.startsWith("#/")) return "";
  const pathPart = hash.split("?")[0];
  return /^#\/[A-Za-z0-9/_~.@-]*$/.test(pathPart) ? pathPart : "";
}

function validCreate(item) {
  return (
    !!item &&
    typeof item === "object" &&
    !Array.isArray(item) &&
    ["trigger", "input", "submit", "error"].every(
      (k) => typeof item[k] === "string" && item[k].trim(),
    ) &&
    (item.name === undefined || (typeof item.name === "string" && !!item.name.trim()))
  );
}

function options(args = process.argv.slice(2)) {
  const { values: v, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      project: { type: "string" },
      out: { type: "string" },
      system: { type: "string" },
      config: { type: "string" },
      previous: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (v.help) return { help: true };
  if (positionals.length !== 1 || !v.project || !v.out) throw new Error(usage);
  const project = realpathSync(v.project),
    out = resolve(v.out),
    url = new URL(positionals[0]);
  if (!["file:", "http:", "https:"].includes(url.protocol) || url.username || url.password)
    throw new Error("Expected file, http or https URL without credentials");
  const local = url.protocol === "file:";
  const localPath = local ? relative(project, realpathSync(fileURLToPath(url))) : null;
  const route = (local ? localPath : url.origin + url.pathname) + safeHashRoute(url.hash);
  if (
    local &&
    (!within(project, resolve(project, localPath)) ||
      localPath.split(/[\\/]/).includes("design-system"))
  )
    throw new Error("Expected an application page in the target project");
  const config = v.config ? readObject(v.config) : {};
  const {
    ready = "body",
    create,
    reason,
    viewports = [
      [1470, 835],
      [768, 800],
      [390, 844],
    ],
    themes = ["light"],
  } = config;
  const text = (v) => typeof v === "string" && v.trim();
  if (
    !text(ready) ||
    !Array.isArray(viewports) ||
    !viewports.length ||
    !viewports.every(
      (pair) =>
        Array.isArray(pair) &&
        pair.length === 2 &&
        pair.every((n) => Number.isInteger(n) && n > 0 && n <= 4096),
    ) ||
    !Array.isArray(themes) ||
    !themes.length ||
    !themes.every((t) => ["light", "dark"].includes(t))
  )
    throw new Error("Invalid ready, viewports or themes");
  if (create === false && !text(reason)) throw new Error("Provide reason for non-applicability");
  if (
    create !== undefined &&
    create !== false &&
    !(
      validCreate(create) ||
      (Array.isArray(create) && create.length > 0 && create.every(validCreate))
    )
  )
    throw new Error("Missing create selectors");
  const normalizedCreate = Array.isArray(create) ? create : create ? [create] : create;
  // Match query and hash routes without writing their potentially sensitive values.
  const routeFingerprint = createHash("sha256")
    .update(JSON.stringify([project, url.href]))
    .digest("hex");
  const previous = v.previous ? readObject(v.previous) : null;
  if (
    previous &&
    (!Array.isArray(previous.checks) ||
      previous.route !== route ||
      previous.routeFingerprint !== routeFingerprint)
  )
    throw new Error("Previous report must cover the same route and project; rerun older reports");
  const rules = rulesFor(project, v.system);
  mkdirSync(out, { recursive: true });
  if (readdirSync(out).length)
    throw new Error("Choose a new, empty output directory to preserve prior evidence");
  return {
    project,
    out,
    url,
    route,
    routeFingerprint,
    ready,
    create: normalizedCreate,
    reason,
    viewports,
    themes,
    previous,
    priorFile: v.previous,
    ...rules,
  };
}

const missing = (reason) => ({
  status: "not_verified",
  actual: reason,
  recommendation: "检查工具、页面就绪条件和测试数据后复验。",
});
function reasonFor(error) {
  const message = error.message;
  if (error.code === "MODULE_NOT_FOUND") return "Playwright unavailable in target project";
  if (message.includes("Executable doesn")) return "Playwright browser missing";
  if (message.includes("Permission denied") || message.includes("Operation not permitted"))
    return "Browser permission denied";
  return message.split("\n")[0].slice(0, 180).replace(/\?\S+/g, "");
}
async function createCheck(page, selectors, path) {
  const { trigger, input, submit, error } = Object.fromEntries(
    ["trigger", "input", "submit", "error"].map((key) => [key, page.locator(selectors[key])]),
  );
  await trigger.click();
  await input.fill("   ");
  await submit.click();
  await error.waitFor({ state: "visible", timeout: 1500 }).catch(() => {});
  const rejected = (await error.isVisible()) && (await input.isVisible());
  await page.screenshot({ path, animations: "disabled" });
  const dialog = await page.evaluate(measure);
  await page.keyboard.press("Escape");
  await input.waitFor({ state: "hidden", timeout: 1500 }).catch(() => {});
  const closed = await input.isHidden();
  const restored =
    closed &&
    (await trigger.evaluate(async (el) => {
      for (let i = 0; i < 20 && el !== document.activeElement; i++)
        await new Promise((r) => setTimeout(r, 25));
      return el === document.activeElement;
    }));
  const result = focusResult({ rejected, closed, restored });
  if (result.status !== "passed") {
    const diagnostics = await page
      .evaluate(() => {
        const describe = (el) => ({
          tag: el.localName,
          ...(el.id ? { id: el.id } : {}),
          ...(el.getAttribute("aria-label") ? { ariaLabel: el.getAttribute("aria-label") } : {}),
        });
        const active = document.activeElement;
        return {
          activeElement: active ? describe(active) : null,
          openDialogs: [...document.querySelectorAll('[role="dialog"], dialog[open], [role="alertdialog"]')]
            .filter((el) => el.clientWidth > 0 || el.clientHeight > 0)
            .map((el) => ({
              ...describe(el),
              role: el.getAttribute("role") || "dialog",
              text: (el.textContent || "").trim().slice(0, 120),
            })),
        };
      })
      .catch(() => ({}));
    result.actual = { ...result.actual, ...diagnostics };
  }
  return { dialog, result };
}

export async function runBrowserReview(args = process.argv.slice(2)) {
  const opts = options(args);
  if (opts.help) return { help: true, output: usage, exitCode: 0 };
  const {
    project,
    out,
    url,
    route,
    routeFingerprint,
    ready,
    create,
    reason,
    viewports,
    themes,
    previous,
    priorFile,
    scope,
    designSystem,
  } = opts;
  const checks = [];
  function record(ruleId, result, context = {}) {
    const { severity, method, requirement, procedure } = scope.find((r) => r.id === ruleId);
    checks.push({
      ruleId,
      severity,
      method,
      expected: requirement,
      steps: procedure,
      ...context,
      ...result,
    });
  }
  try {
    record("TOK-002", scanColors(project), { source: "src" });
  } catch (e) {
    record("TOK-002", missing(reasonFor(e)));
  }
  const createList = Array.isArray(create) ? create : null;
  const multi =
    !!createList &&
    (createList.length > 1 || createList.some((scenario) => scenario.name !== undefined));
  if (!createList)
    record(
      "INT-002",
      create === false
        ? { status: "not_applicable", actual: reason }
        : missing("Missing create configuration"),
    );
  let browser,
    unavailable,
    engine = null;
  try {
    const require = createRequire(join(project, "package.json"));
    const { chromium } = require("playwright");
    browser = await chromium.launch();
    engine = "chromium " + browser.version();
  } catch (e) {
    unavailable = missing(reasonFor(e));
  }
  try {
    for (const [width, height] of viewports)
      for (const theme of themes) {
        const viewport = width + "x" + height;
        const context = { viewport, theme, evidence: [] };
        let page,
          layout = unavailable,
          interactionResults = null;
        if (browser) {
          try {
            page = await browser.newPage({
              viewport: { width, height },
              colorScheme: theme,
              reducedMotion: "reduce",
            });
            page.setDefaultTimeout(4000);
            const response = await page.goto(url.href, { waitUntil: "load", timeout: 15000 });
            if (response && !response.ok()) throw new Error("HTTP " + response.status());
            if (page.url() !== url.href) throw new Error("Unexpected navigation");
            await page.locator(ready).waitFor({ state: "visible" });
            await page.evaluate(() => document.fonts.ready.then(() => true));
            if (
              !(await page.evaluate(
                () =>
                  !!document.body.innerText.trim() ||
                  !!document.querySelector("canvas, img, video, input"),
              ))
            )
              throw new Error("Empty document");
            if (themes.includes("dark"))
              await page.evaluate(
                (dark) => document.documentElement.classList.toggle("dark", dark),
                theme === "dark",
              );
            const img = viewport + "-" + theme + ".png";
            await page.screenshot({ path: join(out, img), animations: "disabled" });
            context.evidence.push(img);
            const measurements = await page.evaluate(measure);
            layout = layoutResult(measurements);
            if (createList) {
              interactionResults = [];
              const dialogs = [];
              for (let i = 0; i < createList.length; i++) {
                const scenario = createList[i];
                const tag = multi
                  ? String(scenario.name ?? i + 1)
                      .replace(/[^A-Za-z0-9_-]+/g, "-")
                      .slice(0, 40)
                  : "";
                const dialogImg = "create-" + (multi ? tag + "-" : "") + img;
                let result;
                try {
                  const checked = await createCheck(page, scenario, join(out, dialogImg));
                  dialogs.push(...checked.dialog);
                  result = checked.result;
                  context.evidence.push(dialogImg);
                } catch (error) {
                  result = missing(reasonFor(error));
                }
                interactionResults.push(result);
                // Ensure a leftover open dialog from a failed scenario does not block the next trigger.
                await page.keyboard.press("Escape").catch(() => {});
              }
              if (dialogs.length) layout = layoutResult([...measurements, ...dialogs]);
            }
          } catch (error) {
            layout ??= missing(reasonFor(error));
            if (createList) {
              interactionResults ??= [];
              for (let i = interactionResults.length; i < createList.length; i++)
                interactionResults.push(missing(reasonFor(error)));
            }
          } finally {
            await page?.close().catch(() => {});
          }
        }
        record("LAY-001", layout, context);
        if (createList) {
          const results =
            interactionResults ?? createList.map(() => unavailable ?? missing("Not run"));
          for (let i = 0; i < results.length; i++)
            record(
              "INT-002",
              multi ? { ...results[i], scenario: createList[i].name ?? i + 1 } : results[i],
              context,
            );
        }
      }
  } finally {
    await browser?.close();
  }
  const pkg = join(project, "package.json");
  const report = {
    at: new Date().toISOString(),
    route,
    routeFingerprint,
    version: exists(pkg) ? (readObject(pkg).version ?? null) : null,
    designSystem,
    engine,
    scope: Object.keys(methods),
    checks,
    status: verdict(checks),
  };
  if (previous) {
    report.previous = relative(out, resolve(priorFile));
    report.recheck = compare(checks, previous);
    if (report.status === "passed" && report.recheck.some((item) => item.after !== "passed"))
      report.status = "not_verified";
  }
  const file = join(out, "report.json");
  writeFileSync(file, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  const summary = {
    file,
    status: report.status,
    engine,
    checks: checks.map(({ ruleId, viewport, theme, scenario, status }) => ({
      ruleId,
      viewport,
      theme,
      ...(scenario !== undefined ? { scenario } : {}),
      status,
    })),
  };
  return {
    report,
    output: JSON.stringify(summary, null, 2),
    exitCode: { passed: 0, failed: 2, not_verified: 3 }[report.status],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runBrowserReview()
    .then((result) => {
      console.log(result.output);
      process.exitCode = result.exitCode;
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
