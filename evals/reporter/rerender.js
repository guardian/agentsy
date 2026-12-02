// Rebuilds a run's report.html from its results.jsonl and report.json, adding the advisory LLM judge verdicts in its
// judge.jsonl, if it has one. evals/evals.sh writes judge.jsonl with `vally grade --eval-spec <eval>/judge.yaml`, as
// vally eval can't give a judge the golden patch, and then runs this:
//   node evals/reporter/rerender.js <run directory>

import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readOptional, writeReport } from "./index.js";
import { fromRecord, toGrader, toTrial } from "./trial.js";

const jsonl = (text = "") => text.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));

// Each judged trajectory's grader results, by trajectory ID, from `vally grade --output jsonl` records
export function verdicts(records) {
  return new Map(records.filter((r) => r.trajectory?.id).map((r) => [r.trajectory.id, r.gradeResult?.details ?? []]));
}

export async function rerender(runDir) {
  const results = await readOptional(join(runDir, "results.jsonl"));
  if (results == null) throw new Error(`${runDir} has no results.jsonl`);
  const records = jsonl(results);
  const judged = verdicts(jsonl(await readOptional(join(runDir, "judge.jsonl"))));
  const trials = await Promise.all(records.filter((r) => r.type === "trial-result").map(async (r) => {
    const diffPath = r.trajectory?.diffPath;
    const { item, result } = fromRecord(r, diffPath ? await readOptional(join(runDir, diffPath)) : null);
    const trial = toTrial(item, result);
    for (const g of judged.get(r.trajectory?.id) ?? []) trial.graders.push({ ...toGrader(trial.stimulus, g), advisory: true });
    return trial;
  }));

  // Runs from before the reporter wrote report.json have no eval descriptions or vally version
  const summary = records.find((r) => r.type === "run-summary");
  const meta = JSON.parse(await readOptional(join(runDir, "report.json")) ?? "null") ?? {
    runId: summary?.runId,
    status: summary ? "completed" : "failed",
    wallMs: summary?.evals?.reduce((n, e) => n + (e.durationMs ?? 0), 0),
  };
  await writeReport(runDir, { trials, meta });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if (process.argv.length !== 3) {
    console.error("Usage: node evals/reporter/rerender.js <run directory>");
    process.exit(2);
  }
  await rerender(process.argv[2]);
}
