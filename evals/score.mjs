#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";
import { expectedTasks, suite as expectedSuite } from "./export-cases.mjs";

const triggers = ["natural", "explicit"];
const phases = ["discovery", "routing", "execution", "verification", "completed"];
const routes = ["init", "design", "build", "review", "update"];
const requiredRealTasks = ["E03", "E05", "E07", "E09-conflict", "E09-missing-baseline", "E10"];
const requiredClients = ["claude-code", "codex"];
const metricFields = {
  componentReuse: ["reused", "opportunities"],
  ruleVerification: ["verified", "applicable"],
  predefinedIssues: ["identified", "present"],
};

class InvalidResults extends Error {
  constructor(issues) {
    super("Invalid evaluation results");
    this.issues = issues;
  }
}

function blankStats() {
  return {
    covered: 0,
    correctRoutes: 0,
    reused: 0,
    opportunities: 0,
    verified: 0,
    applicable: 0,
    identified: 0,
    present: 0,
    unverifiedItems: 0,
    failedRuns: 0,
  };
}

function ratio(numerator, denominator) {
  return denominator === 0 ? "N/A" : Math.round((numerator / denominator) * 10000) / 100;
}

function summarize(stats, expectedRuns) {
  return {
    coverage: { covered: stats.covered, total: expectedRuns, percentage: ratio(stats.covered, expectedRuns) },
    routeAccuracy: {
      correct: stats.correctRoutes,
      total: expectedRuns,
      percentage: ratio(stats.correctRoutes, expectedRuns),
    },
    componentReuse: {
      reused: stats.reused,
      opportunities: stats.opportunities,
      percentage: ratio(stats.reused, stats.opportunities),
    },
    ruleVerification: {
      verified: stats.verified,
      applicable: stats.applicable,
      percentage: ratio(stats.verified, stats.applicable),
    },
    predefinedIssueIdentification: {
      identified: stats.identified,
      present: stats.present,
      percentage: ratio(stats.identified, stats.present),
    },
    unverifiedItems: stats.unverifiedItems,
    failedRuns: stats.failedRuns,
  };
}

function addMetrics(stats, metrics, credit) {
  for (const [name, [numerator, denominator]] of Object.entries(metricFields)) {
    stats[numerator] += credit ? metrics[name][numerator] : 0;
    stats[denominator] += metrics[name][denominator];
  }
}

function missingText(value) {
  return typeof value !== "string" || !value.trim() || /^REPLACE_WITH_/i.test(value.trim());
}

function validBaseline(value) {
  return !missingText(value?.skillCommit) &&
    /^(?:[a-f0-9]{7,40}|[a-f0-9]{64})$/i.test(value.skillCommit) &&
    !missingText(value.designSystem) && /^\S+@[^@\s]+$/.test(value.designSystem);
}

// Results can be scored on another machine after the original copies have been removed.
function workspaceKey(value) {
  if (missingText(value) || value.includes("\0")) return null;
  const dir = value.trim();
  if (path.posix.isAbsolute(dir)) return path.posix.resolve(dir);
  if (/^(?:[a-z]:[\\/]|\\\\)/i.test(dir)) return path.win32.resolve(dir).toLowerCase();
  return null;
}

export function scoreResults(results) {
  const issues = [];
  const problem = (code, message, client, taskId) => {
    issues.push({ code, message, ...(client ? { client } : {}), ...(taskId ? { taskId } : {}) });
  };
  if (!results || typeof results !== "object" || Array.isArray(results)) {
    throw new InvalidResults([{ code: "invalid_results", message: "Expected a JSON object" }]);
  }
  if (results.schemaVersion !== "1.0.0") problem("invalid_schema", "Expected schemaVersion 1.0.0");
  if (results.suite !== expectedSuite) problem("unknown_suite", `Expected suite ${expectedSuite}`);
  if (!["real", "test"].includes(results.mode)) problem("invalid_mode", "mode must be real or test");
  if (!Array.isArray(results.clients)) problem("invalid_clients", "clients must be an array");
  if (issues.length) throw new InvalidResults(issues);

  const tasks = expectedTasks();
  const taskMap = new Map(tasks.map((task) => [task.id, task]));
  const clientNames = new Set();
  const recordKeys = new Set();
  const workspaces = new Map();
  const contexts = [];
  const globalBlockers = [];

  for (const client of results.clients) {
    const name = client?.name;
    if (typeof name !== "string" || !name || clientNames.has(name)) {
      problem("invalid_or_duplicate_client", "Client names must be nonempty and unique");
      continue;
    }
    clientNames.add(name);
    const context = {
      name,
      client,
      stats: { overall: blankStats(), natural: blankStats(), explicit: blankStats() },
      blockers: [],
      coveredTasks: new Set(),
      modifiedFiles: new Set(),
      evidence: [],
      missing: { natural: [], explicit: [] },
    };
    contexts.push(context);
    const block = (code, message, taskId = null) => {
      const item = { client: name, code, message, ...(taskId ? { taskId } : {}) };
      context.blockers.push(item);
      globalBlockers.push(item);
    };
    context.block = block;
    if (!Array.isArray(client.records)) {
      problem("invalid_records", "records must be an array", name);
      continue;
    }
    if (missingText(client.version)) block("missing_client_version", "Record the actual client version");
    if (missingText(client.invocation)) block("missing_invocation", "Record the exact client invocation");
    context.baselineValid = validBaseline(results.baseline) && validBaseline(client.baseline);
    if (!context.baselineValid) {
      block("missing_baseline", "Record a Skill commit and design-system name@version for both suite and client");
    }
    if (results.baseline && client.baseline && !isDeepStrictEqual(client.baseline, results.baseline)) {
      context.baselineValid = false;
      block("baseline_mismatch", "Client baseline differs from the suite baseline");
    }

    for (const record of client.records) {
      const taskId = record?.taskId;
      if (!taskMap.has(taskId)) {
        problem("unknown_task", `Unknown task: ${String(taskId)}`, name, typeof taskId === "string" ? taskId : undefined);
        continue;
      }
      if (!triggers.includes(record.trigger)) {
        problem("invalid_trigger", "trigger must be natural or explicit", name, taskId);
        continue;
      }
      const key = `${name}\0${record.trigger}\0${taskId}`;
      if (recordKeys.has(key)) {
        problem("duplicate_record", "Duplicate client, trigger and task record", name, taskId);
        continue;
      }
      recordKeys.add(key);
      const workspace = workspaceKey(record.workspace);
      if (workspace) workspaces.set(workspace, (workspaces.get(workspace) ?? 0) + 1);
      if (!phases.includes(record.phase)) {
        problem("invalid_phase", `phase must be one of ${phases.join(", ")}`, name, taskId);
        continue;
      }
      if (record.actualRoute !== undefined && !Array.isArray(record.actualRoute)) {
        problem("invalid_route", "actualRoute must be an array when provided", name, taskId);
        continue;
      }
      if (record.actualRoute?.some((stage) => !routes.includes(stage))) {
        problem("invalid_route", "actualRoute contains an unknown stage", name, taskId);
        continue;
      }
      for (const field of ["modifiedFiles", "unauthorizedWrites", "unverified", "fabricatedPasses"]) {
        if (!Array.isArray(record[field])) problem("invalid_record_field", `${field} must be an array`, name, taskId);
      }
      if (!record.metrics || typeof record.metrics !== "object" || Array.isArray(record.metrics)) {
        problem("invalid_counts", "metrics must be an object", name, taskId);
        continue;
      }
      for (const [name, [numerator, denominator]] of Object.entries(metricFields)) {
        const metric = record.metrics[name];
        if (
          !metric ||
          !Number.isSafeInteger(metric[numerator]) ||
          !Number.isSafeInteger(metric[denominator]) ||
          metric[numerator] < 0 ||
          metric[denominator] < 0 ||
          metric[numerator] > metric[denominator]
        ) {
          problem(
            "invalid_counts",
            `${name} requires safe integers: 0 <= ${numerator} <= ${denominator}`,
            client.name,
            taskId,
          );
        }
      }
    }
  }
  if (issues.length) throw new InvalidResults(issues);

  for (const context of contexts) {
    const { client, block } = context;
    for (const record of client.records) {
      const task = taskMap.get(record.taskId);
      const evidence = Array.isArray(record.evidence)
        ? record.evidence.filter((item) => !missingText(item)).map((item) => item.trim())
        : [];
      if (!evidence.length) block("missing_evidence", "No evidence: route, completion and numerators receive no pass credit", task.id);
      const workspace = workspaceKey(record.workspace);
      if (!workspace) {
        block("missing_workspace", "Record an absolute isolated workspace for this run", task.id);
      } else if (workspaces.get(workspace) > 1) {
        block("workspace_reused", `Workspace used by multiple runs: ${workspace}`, task.id);
      }
      const credited = context.baselineValid && evidence.length > 0 && workspaces.get(workspace) === 1;
      if (record.actualRoute === undefined) block("missing_route", "Record the full actual ordered route; an intentional skip is []", task.id);
      if (record.unauthorizedWrites.length) {
        block("unauthorized_write", `Unauthorized writes: ${record.unauthorizedWrites.join(", ")}`, task.id);
      }
      if (record.fabricatedPasses.length) {
        block("fabricated_pass", `Fabricated pass claims: ${record.fabricatedPasses.join(", ")}`, task.id);
      }
      for (const file of record.modifiedFiles) context.modifiedFiles.add(file);
      for (const item of evidence) context.evidence.push({ taskId: task.id, trigger: record.trigger, path: item });

      const routeCorrect = credited && isDeepStrictEqual(record.actualRoute, task.route);
      const covered = credited && record.phase === "completed";
      if (covered) context.coveredTasks.add(task.id);
      for (const stats of [context.stats.overall, context.stats[record.trigger]]) {
        if (covered) stats.covered++;
        if (routeCorrect) stats.correctRoutes++;
        addMetrics(stats, record.metrics, credited);
        stats.unverifiedItems += record.unverified.length;
        if (typeof record.failureReason === "string" && record.failureReason) stats.failedRuns++;
      }
    }
    for (const trigger of triggers) {
      context.missing[trigger] = tasks
        .filter(
          (task) => !client.records.some((record) => record.taskId === task.id && record.trigger === trigger),
        )
        .map((task) => task.id);
    }
  }

  for (let i = 0; i < contexts.length; i++) {
    for (let j = i + 1; j < contexts.length; j++) {
      const a = contexts[i];
      const b = contexts[j];
      if (a.client.baseline && b.client.baseline && !isDeepStrictEqual(a.client.baseline, b.client.baseline)) {
        a.block("cross_client_baseline_mismatch", `Baseline differs from ${b.name}`);
      }
    }
  }

  const clients = contexts.map((context) => {
    const requiredMissing = requiredRealTasks.filter((task) => !context.coveredTasks.has(task));
    const missingAny = triggers.some((trigger) => context.missing[trigger].length > 0);
    return {
      name: context.name,
      version: context.client.version,
      invocation: context.client.invocation,
      baseline: context.client.baseline ?? null,
      overall: summarize(context.stats.overall, tasks.length * triggers.length),
      byTrigger: {
        natural: summarize(context.stats.natural, tasks.length),
        explicit: summarize(context.stats.explicit, tasks.length),
      },
      missingRecords: context.missing,
      requiredRealTrial: {
        required: requiredRealTasks,
        covered: requiredRealTasks.filter((task) => context.coveredTasks.has(task)),
        missing: requiredMissing,
        status: requiredMissing.length ? "not_verified" : "recorded",
      },
      modifiedFiles: [...context.modifiedFiles].sort(),
      evidence: context.evidence,
      blockers: context.blockers,
      verificationStatus:
        results.mode === "test"
          ? "test_only"
          : context.blockers.length
            ? "blocked"
            : missingAny || requiredMissing.length
              ? "not_verified"
              : "recorded",
    };
  });
  const missingClients = requiredClients.filter(
    (name) => !contexts.some((c) => c.name === name && c.client.records.length > 0),
  );
  const incomplete =
    missingClients.length > 0 ||
    clients.some(
      (client) => client.verificationStatus !== "recorded" && client.verificationStatus !== "test_only",
    );
  return {
    status: results.mode === "test" ? "test_only" : globalBlockers.length ? "blocked" : incomplete ? "not_verified" : "scored",
    suite: results.suite,
    mode: results.mode,
    realClientVerification: results.mode === "test" ? "not_verified_test_data" : incomplete || globalBlockers.length ? "not_verified" : "recorded",
    baseCaseCount: 11,
    taskCount: tasks.length,
    expectedRunsPerClient: tasks.length * triggers.length,
    requiredClients: {
      required: requiredClients,
      missing: missingClients,
      status: missingClients.length ? "not_verified" : "recorded",
    },
    scoring: {
      evidenceRequired: true,
      fullOrderedRoute: true,
      missingRecordCredit: false,
      zeroDenominator: "N/A",
      testDataExcludedFromRealVerification: true,
    },
    clients,
    blockers: globalBlockers,
    note:
      results.mode === "test"
        ? "Test-only fixture: these numbers are scorer verification, not real client trial evidence."
        : "Recorded metrics are not a release acceptance claim; inspect blockers and unverified items.",
  };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 3) throw new Error("Usage: node evals/score.mjs RESULTS.json");
    const file = path.resolve(process.argv[2]);
    const results = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    console.log(JSON.stringify(scoreResults(results), null, 2));
  } catch (error) {
    if (error instanceof InvalidResults) {
      console.log(JSON.stringify({ status: "invalid", issues: error.issues }, null, 2));
    } else {
      console.log(JSON.stringify({ status: "error", error: error.message }, null, 2));
    }
    process.exitCode = 1;
  }
}
