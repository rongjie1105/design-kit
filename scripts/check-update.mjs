#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { defaultAssets, inventory, validateAssets } from "./validate-assets.mjs";
import { exists, readObject, within } from "./design-system.mjs";
import { parents, projectScope } from "./project-scope.mjs";

const kitRoot = fs.realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const digest = /^[0-9a-f]{64}$/;
const labels = {
  unchanged: "unchanged",
  identical_change: "identical_change",
  local_only: "local_only",
  candidate_only: "candidate_only",
  conflict: "conflict",
};

class InputError extends Error {}

function safeRelative(key) {
  if (
    typeof key !== "string" ||
    !key ||
    key === "project.json" ||
    key.includes("\\") ||
    key.includes("\0") ||
    path.posix.isAbsolute(key) ||
    path.win32.isAbsolute(key) ||
    path.posix.normalize(key) !== key ||
    key.split("/").some((part) => !part || part === "." || part === "..")
  ) {
    throw new InputError("Unsafe baseline path: " + String(key));
  }
  return key;
}

function baselineFiles(record) {
  if (record.files == null) return null;
  if (!record.files || typeof record.files !== "object" || Array.isArray(record.files)) {
    throw new InputError("project.json files must be an object");
  }
  const files = Object.create(null);
  for (const [key, value] of Object.entries(record.files)) {
    safeRelative(key);
    if (typeof value !== "string" || !digest.test(value)) {
      throw new InputError("Invalid SHA-256 digest for baseline path: " + key);
    }
    files[key] = value;
  }
  // Every successfully initialized system had a manifest, even if it is now deleted.
  return Object.hasOwn(files, "manifest.json") ? files : null;
}

function assertSafeTree(root) {
  const info = fs.lstatSync(root);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new InputError("Unsafe directory: " + root);
}

function localManifest(root) {
  const file = path.join(root, "manifest.json");
  if (!exists(file)) return { version: null, warning: "Local manifest.json is missing" };
  try {
    if (!fs.lstatSync(file).isFile()) throw new Error("not a regular file");
    const manifest = readObject(file);
    return {
      version: typeof manifest.version === "string" ? manifest.version : null,
      warning: typeof manifest.version === "string" ? null : "Local manifest has no version",
    };
  } catch (error) {
    return { version: null, warning: "Local manifest cannot be read: " + error.message };
  }
}

function findSystem(target) {
  const root = fs.realpathSync(target);
  if (!fs.statSync(root).isDirectory()) throw new InputError("TARGET must be a directory");
  if (within(kitRoot, root)) throw new InputError("TARGET must be a business application, not the Skill");
  for (const dir of projectScope(parents(root))) {
    const candidate = path.join(dir, "design-system");
    if (exists(candidate)) {
      const info = fs.lstatSync(candidate);
      if (!info.isDirectory() || info.isSymbolicLink()) {
        throw new InputError("Unsafe project design-system directory: " + candidate);
      }
      return { application: root, root: fs.realpathSync(candidate) };
    }
  }
  return { application: root, root: null };
}

function parseVersion(value) {
  if (typeof value !== "string") return null;
  const match = value.match(
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/,
  );
  if (!match) return null;
  return {
    core: match.slice(1, 4).map(BigInt),
    prerelease: match[4] ? match[4].split(".") : [],
  };
}

function compareVersion(baseline, candidate) {
  if (baseline === candidate) return "same";
  const a = parseVersion(baseline);
  const b = parseVersion(candidate);
  if (!a || !b) return "unknown";
  for (let i = 0; i < 3; i++) {
    if (a.core[i] !== b.core[i]) return b.core[i] > a.core[i] ? "newer" : "older";
  }
  if (!a.prerelease.length || !b.prerelease.length) {
    if (a.prerelease.length === b.prerelease.length) return "same";
    return a.prerelease.length ? "newer" : "older";
  }
  for (let i = 0; i < Math.max(a.prerelease.length, b.prerelease.length); i++) {
    const left = a.prerelease[i];
    const right = b.prerelease[i];
    if (left === right) continue;
    if (left === undefined) return "newer";
    if (right === undefined) return "older";
    const leftNumber = /^\d+$/.test(left);
    const rightNumber = /^\d+$/.test(right);
    if (leftNumber && rightNumber) return BigInt(right) > BigInt(left) ? "newer" : "older";
    if (leftNumber !== rightNumber) return rightNumber ? "older" : "newer";
    return right > left ? "newer" : "older";
  }
  return "same";
}

function change(before, after) {
  if (before === after) return "unchanged";
  if (before === undefined) return "added";
  if (after === undefined) return "deleted";
  return "modified";
}

function classify(b, l, c) {
  if (b === l && l === c) return labels.unchanged;
  if (l === c) return labels.identical_change;
  if (b === c) return labels.local_only;
  if (b === l) return labels.candidate_only;
  return labels.conflict;
}

function changes(before, after) {
  const result = { added: [], modified: [], deleted: [] };
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const kind = change(before[key], after[key]);
    if (kind !== "unchanged") result[kind].push(key);
  }
  for (const list of Object.values(result)) list.sort();
  return result;
}

function conflictReason(b, l, c) {
  const local = change(b, l);
  const candidate = change(b, c);
  if (local === "modified" && candidate === "deleted") return "local_modified_candidate_deleted";
  if (local === "deleted" && candidate === "modified") return "local_deleted_candidate_modified";
  if (local === "added" && candidate === "added") return "both_added_differently";
  return `${local}_locally_and_${candidate}_in_candidate`;
}

function scopeFor(file) {
  if (/^(theme\/|foundations\/tokens\.json$)/.test(file)) return "theme";
  if (/^(components\/|showcase\/src\/components\/)/.test(file)) return "components";
  if (/^patterns\/interaction-patterns\.md$/.test(file)) return "interaction";
  if (/^(patterns\/|foundations\/(layout|typography|icons)\.md$)/.test(file)) return "layout";
  if (/^review\//.test(file)) return "review";
  if (file === "overrides/project.md") return "project_overrides";
  return "assets";
}

function verificationFor(files) {
  const scopes = new Set(files.map(scopeFor));
  const result = [];
  if (scopes.has("theme")) {
    result.push({
      scope: "theme",
      checks: ["Run representative cross-page checks", "Verify light and dark themes", "Recheck desktop and narrow viewports"],
    });
  }
  if (scopes.has("components")) {
    result.push({
      scope: "components",
      checks: ["Recheck every affected component consumer", "Include representative cross-page and light/dark checks"],
    });
  }
  if (scopes.has("interaction")) {
    result.push({ scope: "interaction", checks: ["Replay affected keyboard, focus, validation and recovery paths"] });
  }
  if (scopes.has("layout")) {
    result.push({ scope: "layout", checks: ["Recheck affected pages at desktop, tablet and narrow widths"] });
  }
  if (scopes.has("review")) {
    result.push({ scope: "review", checks: ["Rerun changed review rules against their applicable pages"] });
  }
  if (scopes.has("project_overrides")) {
    result.push({ scope: "project_overrides", checks: ["Manually reconcile approved project exceptions before any later merge"] });
  }
  if (scopes.has("assets")) {
    result.push({ scope: "assets", checks: ["Validate changed assets and recheck only their actual consumers"] });
  }
  return result;
}

function currentOnly(application, root, source, local, files, reason, candidate = null) {
  const localChanges = source?.files ? changes(source.files, files) : null;
  return {
    status: "insufficient_evidence",
    reason,
    application,
    designSystem: root,
    source: source?.source ?? null,
    versions: { baseline: source?.source?.version ?? null, local: local.version, candidate: candidate?.version ?? null, relation: "unknown" },
    candidate,
    current: { fileCount: Object.keys(files).length, warning: local.warning, changesFromBaseline: localChanges },
    comparison: { status: "unavailable", reason },
    remote: { queried: false, latestKnown: false },
    writes: 0,
    exitCode: 3,
  };
}

function checkUpdate(target, explicitCandidate) {
  const { application, root } = findSystem(target);
  if (!root) {
    return {
      status: "insufficient_evidence",
      reason: "missing_design_system",
      application,
      designSystem: null,
      comparison: { status: "unavailable", reason: "missing_design_system" },
      remote: { queried: false, latestKnown: false },
      writes: 0,
      exitCode: 3,
    };
  }
  assertSafeTree(root);
  const local = localManifest(root);
  const files = inventory(root);
  const recordFile = path.join(root, "project.json");
  if (!exists(recordFile)) {
    return currentOnly(application, root, null, local, files, "missing_baseline");
  }
  if (!fs.lstatSync(recordFile).isFile()) throw new InputError("project.json must be a regular file");
  const record = readObject(recordFile);
  if (record.schemaVersion !== "1.0.0") {
    throw new InputError("Unsupported project.json schemaVersion: " + String(record.schemaVersion));
  }
  if (
    !record.source ||
    typeof record.source.name !== "string" ||
    !record.source.name.trim() ||
    typeof record.source.version !== "string" ||
    !record.source.version.trim()
  ) {
    return currentOnly(application, root, null, local, files, "incomplete_source_identity");
  }
  const baseline = baselineFiles(record);
  const source = { source: record.source, files: baseline };
  if (!baseline) return currentOnly(application, root, source, local, files, "missing_baseline");
  const useDefault = !explicitCandidate && record.source.name === "default";
  if (!explicitCandidate && !useDefault) {
    return currentOnly(application, root, source, local, files, "candidate_required_for_custom_system");
  }
  const candidatePath = explicitCandidate ? path.resolve(explicitCandidate) : defaultAssets;
  assertSafeTree(candidatePath);
  const candidateRoot = fs.realpathSync(candidatePath);
  // Validation is static: never run candidate, project, lifecycle or manifest scripts.
  const candidate = validateAssets(candidateRoot, { runBundledValidator: false });
  const candidateInfo = { root: candidateRoot, explicit: !!explicitCandidate, name: candidate.name, version: candidate.version };
  if (candidate.name !== record.source.name) {
    return currentOnly(application, root, source, local, files, "candidate_identity_mismatch", candidateInfo);
  }

  // New baselines omit mutable project overrides; use the candidate template as their implicit baseline.
  const comparisonBaseline = { ...baseline };
  const templateOverrides = inventory(defaultAssets)["overrides/project.md"];
  for (const key of ["overrides/project.md"]) {
    if (!Object.hasOwn(comparisonBaseline, key) && templateOverrides)
      comparisonBaseline[key] = templateOverrides;
  }

  const keys = [...new Set([...Object.keys(comparisonBaseline), ...Object.keys(files), ...Object.keys(candidate.files)])].sort();
  const compared = keys.map((key) => {
    const b = comparisonBaseline[key];
    const l = files[key];
    const c = candidate.files[key];
    return {
      path: key,
      classification: classify(b, l, c),
      localChange: change(b, l),
      candidateChange: change(b, c),
      baseline: b ? "present" : "missing",
      local: l ? "present" : "missing",
      candidate: c ? "present" : "missing",
    };
  });
  const summary = { total: keys.length, unchanged: 0, identical_change: 0, local_only: 0, candidate_only: 0, conflict: 0 };
  for (const file of compared) summary[file.classification]++;
  const conflicts = compared.filter((file) => file.classification === "conflict");
  const changed = compared.filter((file) => file.classification !== "unchanged");
  const relation = compareVersion(record.source.version, candidate.version);
  const manualReview = changed
    .filter((file) => file.path === "overrides/project.md")
    .map((file) => ({ path: file.path, reason: "Project overrides require manual review; do not merge them automatically" }));
  const verification = verificationFor(changed.map((file) => file.path));
  return {
    status: conflicts.length ? "conflicts" : changed.length ? "compared" : "unchanged",
    application,
    designSystem: root,
    source: record.source,
    versions: { baseline: record.source.version, local: local.version, candidate: candidate.version, relation },
    candidate: candidateInfo,
    current: { fileCount: Object.keys(files).length, warning: local.warning },
    comparison: {
      status: "complete",
      algorithm: "baseline-local-candidate-sha256",
      summary,
      files: compared,
      localChanges: changes(comparisonBaseline, files),
      candidateChanges: changes(comparisonBaseline, candidate.files),
    },
    conflicts: conflicts.map((file) => ({
      path: file.path,
      reason: conflictReason(comparisonBaseline[file.path], files[file.path], candidate.files[file.path]),
      affectedScope: scopeFor(file.path),
    })),
    manualReview,
    affectedScopes: [...new Set(changed.map((file) => scopeFor(file.path)))].sort(),
    verification,
    notes: [
      "Version precedence and content differences are reported independently",
      "project.json is excluded from its own baseline and comparison",
      "No remote query was performed; this does not establish that a candidate is the latest release",
      ...(relation === "unknown" ? ["Version relation is unknown; use content differences as evidence, not an upgrade decision"] : []),
    ],
    remote: { queried: false, latestKnown: false },
    writes: 0,
    exitCode: conflicts.length ? 2 : 0,
  };
}

const usage = "Usage: node scripts/check-update.mjs TARGET [--candidate DIR]";
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { candidate: { type: "string" }, help: { type: "boolean", short: "h" } },
    });
    if (values.help) {
      console.log(usage);
    } else {
      if (positionals.length !== 1 || values.candidate === "") throw new InputError(usage);
      const result = checkUpdate(positionals[0], values.candidate);
      const { exitCode, ...output } = result;
      console.log(JSON.stringify(output, null, 2));
      process.exitCode = exitCode;
    }
  } catch (error) {
    console.log(JSON.stringify({ status: "error", error: error.message, writes: 0 }, null, 2));
    process.exitCode = 1;
  }
}

export { checkUpdate, compareVersion };
