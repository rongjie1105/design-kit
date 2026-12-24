import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { exportTasks, expectedTasks, resultTemplate, suite } from "./export-cases.mjs";
import { scoreResults } from "./score.mjs";

const kit = fileURLToPath(new URL("../", import.meta.url));
const exporter = path.join(kit, "evals/export-cases.mjs");
const scorer = path.join(kit, "evals/score.mjs");
const baseline = { skillCommit: "a".repeat(40), designSystem: "default@1.0.0" };

function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "dk-score-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function run(script, args = [], code = 0) {
  const child = spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
  assert.equal(child.status, code, child.stdout + child.stderr);
  return JSON.parse(child.stdout);
}

function record(task, trigger = "natural", index = 0, overrides = {}) {
  return {
    taskId: task.id,
    trigger,
    phase: "completed",
    workspace: `/tmp/test-only/${trigger}/${index}/${task.id}`,
    actualRoute: [...task.route],
    modifiedFiles: task.id === "E06" ? ["src/App.tsx"] : [],
    unauthorizedWrites: [],
    evidence: [`test-only/${trigger}/${task.id}.json`],
    failureReason: null,
    unverified: [],
    fabricatedPasses: [],
    metrics: {
      componentReuse: { reused: 1, opportunities: 1 },
      ruleVerification: { verified: 2, applicable: 4 },
      predefinedIssues: { identified: 1, present: 2 },
    },
    ...overrides,
  };
}

function results(records, mode = "test") {
  return {
    schemaVersion: "1.0.0",
    suite,
    mode,
    baseline: { ...baseline },
    clients: [
      {
        name: "claude-code",
        version: "test-version",
        invocation: "test-only",
        baseline: { ...baseline },
        records,
      },
    ],
  };
}

function assertInvalid(input, code) {
  assert.throws(
    () => scoreResults(input),
    (error) => {
      assert.ok(error.issues.some((issue) => issue.code === code), JSON.stringify(error.issues));
      return true;
    },
  );
}

test("blind export retains 11 base cases and adds two E09 tasks without answers", (t) => {
  const tasks = exportTasks();
  const expected = expectedTasks();
  assert.equal(tasks.length, 12);
  assert.equal(new Set(tasks.map((task) => task.caseId)).size, 11);
  assert.deepEqual(
    tasks.filter((task) => task.caseId === "E09").map((task) => task.id),
    ["E09-conflict", "E09-missing-baseline"],
  );
  assert.deepEqual(expected.find((task) => task.id === "E07").route, ["review", "build", "review"]);
  assert.deepEqual(expected.find((task) => task.id === "E10").route, []);
  for (const task of tasks) {
    assert.deepEqual(Object.keys(task).sort(), ["caseId", "id", "project", "prompt", "scenarioId"].sort());
    assert.equal(task.route, undefined);
    assert.equal(task.expect, undefined);
  }
  const stdout = run(exporter);
  assert.equal(stdout.taskCount, 12);
  assert.deepEqual(stdout.tasks, tasks);

  const root = fixture(t);
  const out = path.join(root, "blind");
  const written = run(exporter, ["--out", out]);
  assert.equal(written.taskCount, 12);
  const diskTask = JSON.parse(fs.readFileSync(path.join(out, "tasks/E09-conflict.json"), "utf8"));
  assert.deepEqual(diskTask, tasks.find((task) => task.id === "E09-conflict"));
  assert.equal(fs.existsSync(path.join(out, "tasks/E09.json")), false);
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(out, "results.template.json"), "utf8")),
    JSON.parse(fs.readFileSync(path.join(kit, "evals/results.template.json"), "utf8")),
  );
  const manifest = fs.readFileSync(path.join(out, "manifest.json"), "utf8");
  assert.ok(!manifest.includes('"route"') && !manifest.includes('"expect"'));
  assert.equal(run(exporter, ["--out", out], 1).status, "error");
  assert.ok(fs.existsSync(path.join(out, "manifest.json")));
});

test("scorer preserves repeated Review and empty route, with separate trigger statistics", () => {
  const tasks = expectedTasks();
  const records = ["natural", "explicit"].flatMap((trigger, triggerIndex) =>
    tasks.map((task, index) => record(task, trigger, triggerIndex * 100 + index)),
  );
  const report = scoreResults(results(records));
  assert.equal(report.status, "test_only");
  assert.equal(report.realClientVerification, "not_verified_test_data");
  assert.equal(report.baseCaseCount, 11);
  assert.equal(report.taskCount, 12);
  const client = report.clients[0];
  for (const bucket of [client.overall, client.byTrigger.natural, client.byTrigger.explicit]) {
    assert.equal(bucket.routeAccuracy.percentage, 100);
    assert.equal(bucket.componentReuse.percentage, 100);
    assert.equal(bucket.ruleVerification.percentage, 50);
    assert.equal(bucket.predefinedIssueIdentification.percentage, 50);
  }
  assert.deepEqual(client.overall.coverage, { covered: 24, total: 24, percentage: 100 });
  assert.deepEqual(client.byTrigger.natural.routeAccuracy, { correct: 12, total: 12, percentage: 100 });
  assert.equal(client.byTrigger.explicit.componentReuse.reused, 12);
  assert.equal(client.requiredRealTrial.status, "recorded");
  assert.deepEqual(client.requiredRealTrial.missing, []);
  assert.equal(client.blockers.length, 0);
});

test("missing records and missing evidence never receive pass credit", () => {
  const tasks = expectedTasks();
  const records = tasks.map((task, index) => record(task, "natural", index));
  records.splice(
    records.findIndex((item) => item.taskId === "E10"),
    1,
  );
  const e07 = records.find((item) => item.taskId === "E07");
  e07.evidence = [];
  const report = scoreResults(results(records));
  const client = report.clients[0];
  assert.equal(client.byTrigger.natural.coverage.covered, 10);
  assert.equal(client.byTrigger.natural.coverage.total, 12);
  assert.equal(client.byTrigger.natural.routeAccuracy.correct, 10);
  assert.equal(client.byTrigger.natural.componentReuse.reused, 10);
  assert.equal(client.byTrigger.natural.componentReuse.opportunities, 11);
  assert.deepEqual(client.missingRecords.natural, ["E10"]);
  assert.equal(client.missingRecords.explicit.length, 12);
  assert.ok(client.blockers.some((item) => item.code === "missing_evidence" && item.taskId === "E07"));
  assert.equal(client.requiredRealTrial.status, "not_verified");
});

test("real mode stays unverified when either required client is absent", () => {
  const task = expectedTasks().find((item) => item.id === "E10");
  const report = scoreResults(results([record(task)], "real"));
  assert.equal(report.status, "not_verified");
  assert.deepEqual(report.requiredClients.missing, ["codex"]);
  assert.equal(report.requiredClients.status, "not_verified");
  assert.equal(report.realClientVerification, "not_verified");
});

test("zero denominators are N/A and placeholders are not evidence", () => {
  const task = expectedTasks().find((item) => item.id === "E10");
  const zero = record(task, "natural", 0, {
    evidence: ["REPLACE_WITH_EVIDENCE_PATH"],
    metrics: {
      componentReuse: { reused: 0, opportunities: 0 },
      ruleVerification: { verified: 0, applicable: 0 },
      predefinedIssues: { identified: 0, present: 0 },
    },
  });
  const bucket = scoreResults(results([zero])).clients[0].byTrigger.natural;
  assert.equal(bucket.componentReuse.percentage, "N/A");
  assert.equal(bucket.ruleVerification.percentage, "N/A");
  assert.equal(bucket.predefinedIssueIdentification.percentage, "N/A");
  assert.equal(bucket.coverage.covered, 0);
  assert.equal(bucket.routeAccuracy.correct, 0);
});

test("duplicates, unknown tasks and illegal counts are rejected with useful issues", (t) => {
  const task = expectedTasks().find((item) => item.id === "E03");
  const original = record(task);
  assertInvalid(results([original, { ...original }]), "duplicate_record");
  assertInvalid(results([record(task, "natural", 0, { taskId: "E99" })]), "unknown_task");
  for (const metrics of [
    { componentReuse: { reused: -1, opportunities: 1 } },
    { ruleVerification: { verified: 2, applicable: 1 } },
    { predefinedIssues: { identified: 0.5, present: 1 } },
  ]) {
    const bad = record(task);
    Object.assign(bad.metrics, metrics);
    assertInvalid(results([bad]), "invalid_counts");
  }
  const root = fixture(t);
  const file = path.join(root, "invalid.json");
  fs.writeFileSync(file, JSON.stringify(results([original, { ...original }])));
  const output = run(scorer, [file], 1);
  assert.equal(output.status, "invalid");
  assert.ok(output.issues.some((issue) => issue.code === "duplicate_record"));
});

test("unauthorized writes, fabricated passes, shared workspaces and baselines are blockers", () => {
  const task = expectedTasks().find((item) => item.id === "E09-conflict");
  const input = results([]);
  input.clients[0].records = [
    record(task, "natural", 0, {
      workspace: "/tmp/test-only/shared",
      unauthorizedWrites: ["design-system/DESIGN.md"],
    }),
  ];
  input.clients.push({
    name: "codex",
    version: "test-version",
    invocation: "test-only",
    baseline: { skillCommit: "different", designSystem: "default@1.0.0" },
    records: [
      record(task, "natural", 1, {
        workspace: "/tmp/test-only/shared",
        fabricatedPasses: ["LAY-001"],
      }),
    ],
  });
  const report = scoreResults(input);
  assert.equal(report.status, "test_only");
  const codes = new Set(report.blockers.map((item) => item.code));
  for (const code of ["unauthorized_write", "fabricated_pass", "workspace_reused", "baseline_mismatch", "cross_client_baseline_mismatch"]) {
    assert.ok(codes.has(code), code);
  }
  assert.ok(report.clients.every((client) => client.verificationStatus === "test_only"));
});

test("offline CLI scores valid test data without calling it a real trial", (t) => {
  const root = fixture(t);
  const file = path.join(root, "results.json");
  const task = expectedTasks().find((item) => item.id === "E10");
  fs.writeFileSync(file, JSON.stringify(results([record(task)])));
  const report = run(scorer, [file]);
  assert.equal(report.status, "test_only");
  assert.match(report.note, /not real client trial evidence/);
  assert.deepEqual(resultTemplate().clients.map((client) => client.name), ["claude-code", "codex"]);
});

test("incomplete suite or client baselines block credit, even when both match", () => {
  const task = expectedTasks()[0];
  for (const bad of [undefined, {}, { ...baseline, skillCommit: " REPLACE_WITH_SKILL_COMMIT " },
    { ...baseline, skillCommit: "bad" }, { ...baseline, designSystem: " " }]) {
    for (const side of ["suite", "client", "both"]) {
      const input = results([record(task)]);
      if (side !== "client") input.baseline = bad;
      if (side !== "suite") input.clients[0].baseline = bad;
      const report = scoreResults(input);
      assert.ok(report.blockers.some((b) => b.code === "missing_baseline"));
      assert.equal(report.clients[0].overall.coverage.covered, 0);
      assert.equal(report.clients[0].overall.componentReuse.reused, 0);
      assert.equal(report.clients[0].overall.componentReuse.opportunities, 1);
    }
  }
});

test("whitespace cannot disguise placeholder evidence or a relative workspace", () => {
  const [a, b] = expectedTasks();
  const report = scoreResults(results([
    record(a, "natural", 0, { evidence: ["  REPLACE_WITH_EVIDENCE_PATH  "] }),
    record(b, "natural", 1, { workspace: " relative/copy " }),
  ]));
  assert.deepEqual(report.blockers.map((b) => b.code).sort(), ["missing_evidence", "missing_workspace"]);
  assert.equal(report.clients[0].overall.coverage.covered, 0);
  assert.equal(report.clients[0].overall.routeAccuracy.correct, 0);
});

test("workspace aliases invalidate both runs across clients and triggers", () => {
  const task = expectedTasks()[0];
  for (const [a, b] of [
    ["/tmp/trial", " /tmp//trial/./ "],
    ["/tmp/trial", "/tmp/old/../trial"],
    ["C:/trials/app", "c:/trials/app/."],
  ]) {
    const input = results([record(task, "natural", 0, { workspace: a })]);
    input.clients.push({ ...input.clients[0], name: "codex",
      records: [record(task, "explicit", 0, { workspace: b })] });
    const report = scoreResults(input);
    for (const client of report.clients) {
      assert.ok(client.blockers.some((b) => b.code === "workspace_reused"));
      assert.equal(client.overall.coverage.covered, 0);
    }
  }
});

test("empty client slots in an unfilled template are not real records", () => {
  const report = scoreResults(resultTemplate());
  assert.equal(report.requiredClients.status, "not_verified");
  assert.deepEqual(report.requiredClients.missing, ["claude-code", "codex"]);
  assert.equal(report.realClientVerification, "not_verified");
});

test("export uses the selected revision consistently and rejects invalid commit IDs", (t) => {
  const dir = path.join(fixture(t), "export");
  const commit = "b".repeat(40);
  const args = ["--skill-commit", commit];
  assert.equal(run(exporter).baseline.skillCommit, "REPLACE_WITH_SKILL_COMMIT");
  assert.equal(run(exporter, args).baseline.skillCommit, commit);
  run(exporter, [...args, "--out", dir]);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json")));
  const template = JSON.parse(fs.readFileSync(path.join(dir, "results.template.json")));
  assert.equal(manifest.baseline.skillCommit, commit);
  assert.deepEqual(template.baseline, manifest.baseline);
  for (const client of template.clients) assert.deepEqual(client.baseline, manifest.baseline);
  for (const value of ["", "HEAD", "c5beac1", "a".repeat(39)]) {
    assert.equal(run(exporter, ["--skill-commit", value], 1).status, "error");
  }
});
