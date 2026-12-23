// Resolve project-local context only. Never execute a project's manifest commands.
import { lstatSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";

export const stages = ["init", "design", "build", "review", "update"];

export function within(root, file) {
  const rel = path.relative(root, file);
  return !path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + path.sep);
}

export function exists(file) {
  // Count broken symlinks as present so that discovery fails closed.
  return !!lstatSync(file, { throwIfNoEntry: false });
}

export function readObject(file) {
  const value = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Expected JSON object in ${file}`);
  }
  return value;
}

function checked(root, file, kind = "file") {
  const resolved = realpathSync(file);
  if (!within(root, resolved)) {
    throw new Error(`Outside allowed directory: ${file}`);
  }
  const info = statSync(file);
  if (kind === "file" ? !info.isFile() : !info.isDirectory()) {
    throw new Error(`Expected ${kind}: ${file}`);
  }
  return resolved;
}

function resolveContext(root, stage) {
  const manifest = checked(root, path.join(root, "manifest.json"));
  const { schemaVersion, name, version, assets, load } = readObject(manifest);
  if (schemaVersion !== "1.0.0") throw new Error(`Unsupported schemaVersion: ${schemaVersion}`);
  if (![name, version].every((s) => typeof s === "string" && s.trim())) {
    throw new Error("Missing design system name or version");
  }
  for (const [key, obj] of Object.entries({ assets, load })) {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error(`Invalid ${key}`);
  }
  const groups = ["always"];
  if (["design", "build", "review"].includes(stage)) groups.push(stage);
  const files = new Set();
  for (const group of groups) {
    const keys = load[group];
    if (!Array.isArray(keys) || !keys.length) throw new Error(`Invalid load.${group}`);
    if (group === "always" && !["entry", "overrides"].every((k) => keys.includes(k))) {
      throw new Error("load.always must include entry and overrides");
    }
    for (const key of keys) {
      if (typeof key !== "string" || !Object.hasOwn(assets, key)) {
        throw new Error(`Unknown asset in load.${group}: ${String(key)}`);
      }
      const rel = assets[key];
      if (
        typeof rel !== "string" ||
        !rel.trim() ||
        path.win32.isAbsolute(rel) ||
        rel.includes("\\") ||
        rel.split("/").includes("..") ||
        /^[a-z]+:/i.test(rel)
      ) {
        throw new Error(`Unsafe assets.${key}: ${rel}`);
      }
      files.add(checked(root, path.resolve(root, rel)));
    }
  }
  const record = path.join(root, "project.json");
  return {
    status: "resolved",
    root,
    manifest,
    schemaVersion,
    name,
    version,
    projectRecord: exists(record) ? checked(root, record) : null,
    groups,
    files: [...files],
  };
}

export function discoverSystem(ancestors, stage, explicit) {
  const boundary = ancestors.at(-1);
  const selected = explicit
    ? path.resolve(explicit)
    : ancestors.map((dir) => path.join(dir, "design-system")).find(exists);
  if (!selected) return { status: "missing" };
  try {
    const root = checked(boundary, selected, "directory");
    return resolveContext(root, stage);
  } catch (error) {
    return { status: "invalid", root: selected, error: error.message };
  }
}
