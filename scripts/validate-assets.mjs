#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { discoverSystem, readObject, stages } from "./design-system.mjs";

export const defaultAssets = fs.realpathSync(
  fileURLToPath(new URL("../assets/design-systems/default", import.meta.url)),
);
const ignored = new Set([
  "node_modules",
  "test-results",
  "playwright-report",
  "coverage",
  "blob-report",
]);

// Preserve the offline dist bundle. Do not distribute local installations, logs or dotenv files.
export function inventory(dir, prefix = "", files = Object.create(null)) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name.startsWith(".") ||
      ignored.has(entry.name) ||
      /\.(log|tsbuildinfo)$/.test(entry.name)
    )
      continue;
    const file = path.join(dir, entry.name);
    const key = prefix + entry.name;
    if (entry.isDirectory()) inventory(file, key + "/", files);
    else if (!entry.isFile()) throw new Error("Unsupported asset or symlink: " + file);
    else if (key !== "project.json") {
      files[key] = createHash("sha256").update(fs.readFileSync(file)).digest("hex");
    }
  }
  return files;
}

export function validateAssets(directory, { runBundledValidator = true } = {}) {
  const root = fs.realpathSync(directory);
  const files = inventory(root);
  for (const stage of stages) {
    const info = discoverSystem([root], stage, root);
    if (info.status !== "resolved") throw new Error(info.error);
  }
  const {
    name,
    version,
    designKitVersion = null,
    assets,
    theme,
    validation,
    dependencies,
    componentLibrary,
    showcase,
  } = readObject(path.join(root, "manifest.json"));
  const refs = [
    ...Object.values(assets),
    ...Object.values(validation ?? {}),
    theme?.source,
    theme?.adapter,
    theme?.target,
    theme?.generator,
    dependencies?.lockfile,
    componentLibrary?.config,
    showcase?.offline,
  ];
  for (const ref of refs) {
    if (ref === undefined) continue;
    if (typeof ref !== "string" || !Object.hasOwn(files, ref))
      throw new Error("Missing or unsafe asset: " + ref);
    if (ref.endsWith(".json")) readObject(path.join(root, ref));
  }
  // Run the trusted bundled validator only. Never execute a project's own scripts.
  if (runBundledValidator && root === defaultAssets) {
    execFileSync(process.execPath, [path.join(defaultAssets, "scripts/validate.mjs")], {
      stdio: "pipe",
    });
  }
  return { name, version, designKitVersion, files };
}

export function differences(before, after) {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((key) => before[key] !== after[key]).sort();
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const dir = fs.realpathSync(process.argv[2] ?? defaultAssets);
    const { name, version, files } = validateAssets(dir);
    const record = path.join(dir, "project.json");
    const changed = fs.existsSync(record) ? differences(readObject(record).files, files) : null;
    console.log(
      JSON.stringify({
        status: changed?.length ? "changed" : "valid",
        name,
        version,
        count: Object.keys(files).length,
        changed,
      }),
    );
    if (changed?.length) process.exitCode = 2;
  } catch (error) {
    console.log(JSON.stringify({ status: "invalid", error: error.message }));
    process.exitCode = 1;
  }
}
