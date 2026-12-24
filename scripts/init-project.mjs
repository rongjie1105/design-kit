#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";
import { planInstructions } from "./configure-agent.mjs";
import { planConnect, applyConnect } from "./connect-app.mjs";
import {
  defaultAssets,
  validateAssets,
  differences,
  managedFiles,
  mutableAssets,
} from "./validate-assets.mjs";
import { readObject, exists, within } from "./design-system.mjs";

function applyPlan(root, target, record, changes) {
  const temp = fs.mkdtempSync(path.join(root, ".design-kit-"));
  const stage = path.join(temp, "design-system");
  const undo = [];
  try {
    if (record) {
      for (const key of [...new Set([...Object.keys(record.files), ...mutableAssets])]) {
        const file = path.join(stage, key);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.copyFileSync(path.join(defaultAssets, key), file, fs.constants.COPYFILE_EXCL);
      }
      if (differences(record.files, managedFiles(validateAssets(stage).files)).length)
        throw Error("Staged asset mismatch");
      fs.writeFileSync(path.join(stage, "project.json"), JSON.stringify(record, null, 2) + "\n", {
        flag: "wx",
      });
    }
    for (const c of changes)
      fs.writeFileSync(path.join(temp, c.name), c.next, { mode: c.mode, flag: "wx" });
    for (const c of changes) {
      if (c.before) {
        if (!fs.lstatSync(c.file).isFile() || !fs.readFileSync(c.file).equals(c.before))
          throw Error("Instruction changed: " + c.name);
        const backup = path.join(temp, c.name + ".original");
        fs.renameSync(c.file, backup);
        undo.push(() => fs.renameSync(backup, c.file));
      }
      fs.copyFileSync(path.join(temp, c.name), c.file, fs.constants.COPYFILE_EXCL);
      undo.push(() => fs.unlinkSync(c.file));
    }
    if (record) {
      if (exists(target)) throw Error("Design system appeared during initialization");
      fs.renameSync(stage, target);
    }
  } catch (error) {
    try {
      for (const restore of undo.reverse()) restore();
    } catch (recovery) {
      throw Error(error.message + "; restore files from " + temp + " (" + recovery.message + ")");
    }
    fs.rmSync(temp, { recursive: true, force: true });
    throw error;
  }
  fs.rmSync(temp, { recursive: true, force: true });
}
export function init(root, agent = "both", apply = false, withApp = false) {
  const kit = fs.realpathSync(fileURLToPath(new URL("../", import.meta.url)));
  if (
    within(kit, root) ||
    root === path.dirname(root) ||
    root
      .split(path.sep)
      .some((p) => ["node_modules", "design-system", "design-systems", ".git", "dist"].includes(p))
  )
    throw Error("Select a business application directory");
  const target = path.join(root, "design-system");
  const probe = spawnSync(
    process.execPath,
    [path.join(kit, "scripts/detect-project.mjs"), root, "--stage", "init"],
    { encoding: "utf8" },
  );
  if (probe.error) throw probe.error;
  const state = JSON.parse(probe.stdout);
  if (state.status === "error") throw Error(state.error);
  if (
    !state.application ||
    state.application !== root ||
    state.designSystem.status === "invalid" ||
    (state.designSystem.status === "resolved" && state.designSystem.root !== target)
  ) {
    return {
      status: "conflict",
      reason: "Resolve the target application or inherited design system first",
      target: root,
      resolvedApplication: state.application ?? null,
      remediation:
        state.application && state.application !== root
          ? `Target resolved to another directory (${state.application}); run inside the app root or pass the app subdirectory explicitly.`
          : state.designSystem?.status === "invalid"
            ? `Fix invalid design system at ${state.designSystem.root}: ${state.designSystem.error}`
            : "Target inherits an upper-level design system; run Init at that system owner or pass --system explicitly.",
      discovery: state,
    };
  }
  const source = validateAssets(defaultAssets);
  const prior = exists(target);
  if (prior) {
    const record = path.join(target, "project.json");
    if (!fs.lstatSync(target).isDirectory() || !exists(record) || !fs.lstatSync(record).isFile())
      return { status: "conflict", reason: "Existing or unmanaged design system" };
    const baseline = readObject(record);
    const current = validateAssets(target);
    const baselineManaged = managedFiles(baseline.files);
    const changed = differences(baselineManaged, managedFiles(current.files));
    if (
      changed.length ||
      baseline.source?.name !== source.name ||
      baseline.source.version !== source.version ||
      differences(baselineManaged, managedFiles(source.files)).length
    )
      return {
        status: "conflict",
        reason: "Review local and source differences before updating",
        changed,
      };
  }
  const instructions = planInstructions(root, agent);
  const changes = instructions.filter((c) => c.action !== "unchanged");
  const record = prior
    ? null
    : {
        schemaVersion: "1.0.0",
        source: {
          name: source.name,
          version: source.version,
          designKitVersion: source.designKitVersion,
        },
        files: managedFiles(source.files),
        application: ".",
        theme: null,
        components: {},
      };
  const pending = !!record || changes.length > 0;
  if (apply && pending) applyPlan(root, target, record, changes);
  const result = {
    status: !pending ? "unchanged" : apply ? "applied" : "preview",
    root,
    assets: prior ? "unchanged" : "create",
    version: source.version,
    count: Object.keys(source.files).length,
    instructions: instructions.map(({ name, action }) => ({ name, action })),
    application: "not_verified",
  };
  if (withApp) {
    result.scaffold =
      apply && (result.status === "applied" || result.status === "unchanged")
        ? applyConnect(root)
        : prior || apply
          ? planConnect(root)
          : {
              status: "pending_init",
              note: "Scaffold preview runs after Init creates design-system/project.json (apply first or run connect-app.mjs preview).",
            };
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        agent: { type: "string", default: "both" },
        apply: { type: "boolean" },
        "with-app": { type: "boolean" },
      },
    });
    if (positionals.length !== 1)
      throw Error(
        "Usage: node init-project.mjs TARGET [--agent codex|claude|both] [--with-app] [--apply]",
      );
    const root = fs.realpathSync(positionals[0]);
    if (!fs.statSync(root).isDirectory()) throw Error("Expected a directory");
    const result = init(root, values.agent, values.apply, values["with-app"]);
    console.log(JSON.stringify(result, null, 2));
    if (result.status === "conflict" || result.scaffold?.status === "existing_project")
      process.exitCode = 2;
  } catch (e) {
    console.log(JSON.stringify({ status: "error", error: e.message }));
    process.exitCode = 1;
  }
}
