// Tests the HTML reporter: converting a trial's result, rendering agent-controlled text safely, picking a task with
// no JavaScript, writing report.html into the run's output directory, and rebuilding it with a judge's verdicts.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { HtmlReporter } from "./index.js";
import { renderReport } from "./render.js";
import { rerender } from "./rerender.js";
import { fromRecord, toTrial } from "./trial.js";

const DIFF = `diff --git a/cdk/lib/stack.ts b/cdk/lib/stack.ts
new file mode 100644
--- /dev/null
+++ b/cdk/lib/stack.ts
@@ -0,0 +1 @@
+export class Stack {}
`;

function trialEvent({ stimulus = "restorer", passed = true, events = [], trialIndex, evalFilePath = "/evals/demo/eval.yaml" } = {}) {
  return {
    item: { id: `${stimulus}::trial-0`, evalName: "demo", evalFilePath, stimulus: { name: stimulus }, model: "a-model", trialIndex, totalTrials: 1 },
    result: {
      status: "success",
      durationMs: 1000,
      grade: { passed, details: [{ name: `${stimulus}-changed-stack`, configuredName: `${stimulus}-changed-stack`, passed, evidence: "Pattern not found" }] },
      trajectory: { events, workDir: "/work", workspacePatch: DIFF, metrics: { turnCount: 2, toolCallCount: 1 }, metadata: { startedAt: "2026-12-02T13:21:14Z" } },
    },
  };
}

test("toTrial pairs each tool call with its result and drops the stimulus prefix from grader names", () => {
  const { item, result } = trialEvent({
    events: [
      { type: "user_message", data: { content: "/wrap-cfn-yaml-in-gucdk restorer.yaml" } },
      { type: "tool_call", data: { toolCallId: "1", toolName: "bash", arguments: '{"command":"ls"}' } },
      { type: "tool_result", data: { toolCallId: "1", success: false, result: { content: "short", detailedContent: "detailed" } } },
    ],
  });
  const t = toTrial(item, result);
  assert.deepEqual(t.conversation, [
    { kind: "user", text: "/wrap-cfn-yaml-in-gucdk restorer.yaml" },
    { kind: "tool", name: "bash", args: { command: "ls" }, output: "detailed", success: false },
  ]);
  assert.deepEqual(t.graders.map((g) => g.name), ["changed-stack"]);
  assert.equal(t.diff, DIFF);
  assert.equal(t.status, "passed");
  assert.equal(toTrial(item, { ...result, status: "error", error: "timed out" }).status, "error");
});

test("renderReport escapes the agent's text, tool output, diffs and grader feedback", () => {
  const evil = "<script>alert(1)</script>";
  const { item, result } = trialEvent({
    passed: false,
    events: [
      { type: "assistant_message", data: { content: `Done ${evil} and \`${evil}\`` } },
      { type: "tool_call", data: { toolCallId: "1", toolName: "view", arguments: { path: `/work/${evil}` } } },
      { type: "tool_result", data: { toolCallId: "1", result: evil } },
    ],
  });
  result.trajectory.workspacePatch = DIFF.replace("export class Stack {}", evil);
  result.grade.details[0].evidence = evil;
  const html = renderReport({ trials: [toTrial(item, result)], references: new Map([["demo\u0000restorer", DIFF]]) });
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
});

test("renderReport shows the first task until another is picked, with a rule per task to hide the others", () => {
  const trials = ["a", "b"].map((s) => { const e = trialEvent({ stimulus: s }); return toTrial(e.item, e.result); });
  const html = renderReport({ trials, plannedOrder: ["demo\u0000b", "demo\u0000a"] });
  // Planned order, so b is t0 and checked
  assert.match(html, /<input type="radio" class="state" name="scope" id="scope-t0" checked><label for="scope-t0" title="b">b<\/label>/);
  for (const s of ["t0", "t1", "all"]) assert.ok(html.includes(`main:has(#scope-${s}:checked) [data-scope]:not([data-scope~="${s}"])`));

  const single = renderReport({ trials: trials.slice(0, 1) });
  assert.ok(!single.includes('name="scope"'));
  assert.ok(!single.includes("data-scope"));
});

test("HtmlReporter writes report.html into the run's output directory, with the eval's reference diff", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "html-reporter-"));
  t.after(() => rmSync(root, { recursive: true }));
  const evalFilePath = join(root, "demo", "eval.yaml");
  mkdirSync(join(root, "demo", "fixtures", "restorer"), { recursive: true });
  writeFileSync(join(root, "demo", "fixtures", "restorer", "reference.diff"), DIFF.replace("Stack", "ReferenceStack"));
  const outDir = join(root, "demo", "results", "run");
  mkdirSync(outDir, { recursive: true });

  const reporter = new HtmlReporter();
  await reporter.onRunStart({ runId: "run-1", source: { name: "vally", version: "9.9.9" }, totalItems: 1, workers: 1,
    evals: [{ evalName: "demo", evalFilePath, plannedStimulusNames: ["restorer"] }] });
  const { item, result } = trialEvent({ evalFilePath });
  await reporter.onTrialResult({ item, result });
  // vally may free the trajectory once the run is summarised
  result.trajectory = null;
  await reporter.onRunComplete({ evals: [{ durationMs: 5000 }], passed: true }, { sessionLogsDir: outDir }, "completed");

  const html = readFileSync(join(outDir, "report.html"), "utf8");
  assert.ok(html.includes("ReferenceStack"));
  assert.ok(html.includes("export class Stack {}"));
  assert.ok(html.includes("vally 9.9.9 · run run-1"));
  assert.ok(!html.includes("may be missing trials"));
  assert.deepEqual(JSON.parse(readFileSync(join(outDir, "report.json"), "utf8")).plannedOrder, ["demo\u0000restorer"]);
});

// A trial event as vally records it in results.jsonl, with its diff in a sidecar file
function trialRecord({ item, result }) {
  const { workspacePatch, ...trajectory } = result.trajectory;
  return {
    type: "trial-result", runId: "run-1", itemId: `${item.evalFilePath}::main::${item.model}::${item.stimulus.name}::trial-${item.trialIndex ?? 0}`,
    evalName: item.evalName, evalFilePath: item.evalFilePath, stimulus: item.stimulus.name, model: item.model,
    status: result.status, durationMs: result.durationMs, gradeResult: result.grade,
    trajectory: { ...trajectory, id: "trajectory-1", diffPath: "diffs/0000.diff" },
  };
}

test("fromRecord turns a results.jsonl record into the trial its trial event gives", () => {
  const event = trialEvent({
    trialIndex: 2,
    events: [{ type: "tool_call", data: { toolCallId: "1", toolName: "bash", arguments: '{"command":"ls"}' } }],
  });
  const { item, result } = fromRecord(trialRecord(event), DIFF);
  assert.deepEqual(toTrial(item, result), toTrial(event.item, event.result));
});

test("rerender adds the judge's verdicts as advisory, leaving the trial's status to its graders", async (t) => {
  const runDir = mkdtempSync(join(tmpdir(), "html-reporter-"));
  t.after(() => rmSync(runDir, { recursive: true }));
  const record = trialRecord(trialEvent());
  mkdirSync(join(runDir, "diffs"));
  writeFileSync(join(runDir, "diffs", "0000.diff"), DIFF);
  writeFileSync(join(runDir, "results.jsonl"), `${JSON.stringify(record)}\n${JSON.stringify({ type: "run-summary", runId: "run-1", evals: [] })}\n`);
  writeFileSync(join(runDir, "report.json"), JSON.stringify({ runId: "run-1", version: "9.9.9", descriptions: { demo: "A demo eval" } }));
  const verdict = {
    name: "restorer-matches-reference", configuredName: "restorer-matches-reference", kind: "llm", passed: false, score: 0.25,
    evidence: "Misses the stack names",
    metadata: { scoring: "scale_1_5", rubric_scores: [{ criterion: "Wraps the YAML", score: 2, reasoning: "Adds a construct" }] },
  };
  writeFileSync(join(runDir, "judge.jsonl"), `${JSON.stringify({ trajectory: { id: "trajectory-1" }, gradeResult: { details: [verdict] } })}\n`);

  await rerender(runDir);

  const html = readFileSync(join(runDir, "report.html"), "utf8");
  assert.match(html, /matches-reference <span class="pill zinc"[^>]*>advisory<\/span>/);
  assert.match(html, /25%<\/span><span class="feedback">Misses the stack names/);
  assert.match(html, /<b>2\/5<\/b> Wraps the YAML<span class="feedback">Adds a construct/);
  assert.ok(html.includes("1/1 passed"));
  assert.ok(html.includes("export class Stack {}"));
  assert.ok(html.includes("A demo eval"));
  assert.ok(html.includes("vally 9.9.9 · run run-1"));
});

test("HtmlReporter flags a run that didn't complete, and skips the report without an output directory", async (t) => {
  const outDir = mkdtempSync(join(tmpdir(), "html-reporter-"));
  t.after(() => rmSync(outDir, { recursive: true }));
  const reporter = new HtmlReporter();
  await reporter.onRunStart({ evals: [], totalItems: 0, workers: 1 });
  await reporter.onRunComplete({ evals: [], passed: false }, { sessionLogsDir: outDir }, "cancelled");
  assert.match(readFileSync(join(outDir, "report.html"), "utf8"), /The run cancelled, so this report may be missing trials/);

  const logged = t.mock.method(console, "error", () => {});
  await new HtmlReporter().onRunComplete({ evals: [], passed: true }, {}, "completed");
  assert.match(logged.mock.calls[0].arguments[0], /no report written.*--output-dir/);
});
