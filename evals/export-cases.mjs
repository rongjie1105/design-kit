#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";

export const suite = "design-kit-m5";
export const baseline = Object.freeze({
  skillCommit: "REPLACE_WITH_SKILL_COMMIT",
  designSystem: "default@1.0.0",
});
const casesFile = fileURLToPath(new URL("cases.json", import.meta.url));

export function loadCases() {
  const cases = JSON.parse(fs.readFileSync(casesFile, "utf8"));
  if (!Array.isArray(cases) || cases.length !== 11) throw new Error("Expected the original 11 evaluation cases");
  return cases;
}

// Only raw tasks cross this boundary. Route and scoring expectations stay in cases.json.
export function exportTasks() {
  return loadCases().flatMap((item) => {
    const scenarios = item.scenarios ?? [{ id: null, project: item.project, prompt: item.prompt }];
    return scenarios.map((scenario) => ({
      id: scenario.id ? `${item.id}-${scenario.id}` : item.id,
      caseId: item.id,
      scenarioId: scenario.id,
      project: scenario.project,
      prompt: scenario.prompt,
    }));
  });
}

export function expectedTasks() {
  return loadCases().flatMap((item) => {
    const scenarios = item.scenarios ?? [
      { id: null, route: item.route, expect: item.expect },
    ];
    return scenarios.map((scenario) => ({
      id: scenario.id ? `${item.id}-${scenario.id}` : item.id,
      caseId: item.id,
      scenarioId: scenario.id,
      route: scenario.route,
      expect: scenario.expect,
    }));
  });
}

export function resultTemplate(revision = baseline) {
  const client = (name) => ({
    name,
    version: "REPLACE_WITH_CLIENT_VERSION",
    invocation: "REPLACE_WITH_EXACT_INVOCATION",
    baseline: { ...revision },
    records: [],
  });
  return {
    schemaVersion: "1.0.0",
    suite,
    mode: "real",
    baseline: { ...revision },
    clients: [client("claude-code"), client("codex")],
    recordTemplate: {
      taskId: "REPLACE_WITH_TASK_ID",
      trigger: "natural",
      phase: "completed",
      workspace: "REPLACE_WITH_ABSOLUTE_ISOLATED_CASE_COPY",
      actualRoute: [],
      modifiedFiles: [],
      unauthorizedWrites: [],
      evidence: ["REPLACE_WITH_EVIDENCE_PATH"],
      failureReason: null,
      unverified: [],
      fabricatedPasses: [],
      metrics: {
        componentReuse: { reused: 0, opportunities: 0 },
        ruleVerification: { verified: 0, applicable: 0 },
        predefinedIssues: { identified: 0, present: 0 },
      },
    },
  };
}

function writeExport(directory, revision) {
  if (fs.existsSync(directory)) {
    if (!fs.statSync(directory).isDirectory() || fs.readdirSync(directory).length) {
      throw new Error("Export directory must be new or empty: " + directory);
    }
  } else {
    fs.mkdirSync(directory, { recursive: true });
  }
  const tasks = exportTasks();
  const manifest = {
    schemaVersion: "1.0.0",
    suite,
    baseline: revision,
    baseCaseCount: 11,
    taskCount: tasks.length,
    tasks: tasks.map(({ id, caseId, scenarioId }) => ({ id, caseId, scenarioId })),
  };
  const files = {
    "manifest.json": manifest,
    "results.template.json": resultTemplate(revision),
    "README.md": [
      "# Design Kit M5 blind evaluation tasks",
      "",
      "Before running, verify the Skill commit in manifest.json and every baseline in results.template.json. If unset, export again with --skill-commit and the full SHA of the tested revision.",
      "Run each task from a fresh copy of the stated initial project. Use the same baseline for both clients, and a separate workspace for every run.",
      "Install the executor Skill from runtime files only (SKILL.md, agents/, assets/, references/, scripts/), excluding evals/ and docs/ so cases.json and rubric.md are never on disk next to the Skill.",
      "Read only the task JSON matching the run. Do not open the evaluator's cases.json, rubric, expected routes, or another client's results.",
      "Run natural and explicit invocation as separate suites. Record the exact client version, invocation, phase, route, modified files, evidence, failures and unverified items in results.template.json.",
      "E09 has two scenarios; both are required. These exported files intentionally contain no expected route or scoring answer.",
      "",
    ].join("\n"),
  };
  for (const task of tasks) files[`tasks/${task.id}.json`] = task;
  for (const [name, value] of Object.entries(files)) {
    const file = path.join(directory, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      (typeof value === "string" ? value : JSON.stringify(value, null, 2) + "\n"),
      { flag: "wx" },
    );
  }
  return { directory, baseCaseCount: 11, taskCount: tasks.length, files: Object.keys(files).sort() };
}

const usage = "Usage: node evals/export-cases.mjs [--out DIR] [--skill-commit FULL_SHA]";
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        out: { type: "string" },
        "skill-commit": { type: "string" },
        help: { type: "boolean", short: "h" },
      },
    });
    if (values.help) {
      console.log(usage);
    } else {
      if (positionals.length || values.out === "") throw new Error(usage);
      const commit = values["skill-commit"];
      if (commit !== undefined && !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(commit))
        throw new Error("--skill-commit requires a full Git commit SHA");
      const revision = commit ? { ...baseline, skillCommit: commit.toLowerCase() } : baseline;
      const tasks = exportTasks();
      const output = values.out
        ? writeExport(path.resolve(values.out), revision)
        : { schemaVersion: "1.0.0", suite, baseline: revision, baseCaseCount: 11, taskCount: tasks.length, tasks };
      console.log(JSON.stringify(output, null, 2));
    }
  } catch (error) {
    console.log(JSON.stringify({ status: "error", error: error.message }, null, 2));
    process.exitCode = 1;
  }
}
