// A vally reporter plugin that writes a static report.html into each run's output directory, next to results.jsonl.
// Load it with `vally eval --reporter-plugin <path to this file> --output-dir <dir>`, as evals/evals.sh does.
// It also writes report.json, what the report needs that results.jsonl leaves out, so rerender.js can rebuild the
// report once the run has been judged.

import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { renderReport, taskKey } from "./render.js";
import { toTrial } from "./trial.js";

const reporterDir = dirname(fileURLToPath(import.meta.url));
const evalsDir = dirname(reporterDir);

// A file's contents, or undefined if it doesn't exist
export async function readOptional(file) {
  try {
    return await readFile(file, "utf8");
  } catch (e) {
    if (e.code === "ENOENT") return undefined;
    throw e;
  }
}

// The eval's fixtures/<stimulus>/reference.diff, the real commit's diff, if it has one
const readReference = (evalFilePath, stimulus) =>
  readOptional(join(dirname(evalFilePath), "fixtures", stimulus, "reference.diff"));

/**
 * Writes the run's report.html into outDir.
 * @param run.trials the run's trials, from toTrial()
 * @param run.meta the rest of renderReport()'s run data, as report.json holds it
 */
export async function writeReport(outDir, { trials, meta }) {
  const tasks = new Map(trials.map((t) => [taskKey(t.evalName, t.stimulus), t]));
  const references = new Map();
  for (const [key, t] of tasks) {
    const reference = await readReference(t.evalFilePath, t.stimulus);
    if (reference != null) references.set(key, reference);
  }
  const css = (await Promise.all([join(evalsDir, "results.css"), join(reporterDir, "report.css")]
    .map((f) => readFile(f, "utf8")))).join("\n");
  const html = renderReport({
    ...meta,
    trials,
    references,
    descriptions: new Map(Object.entries(meta.descriptions ?? {})),
    homeHref: relative(outDir, join(evalsDir, "evals.html")),
    css,
  });
  const file = join(outDir, "report.html");
  await writeFile(file, html);
  console.error(`HTML report: ${file}`);
}

export class HtmlReporter {
  name = "html-reporter";
  #trials = [];
  #plannedOrder = [];
  #descriptions = {};
  #runId;
  #version;

  async onRunStart(ctx) {
    this.#runId = ctx.runId;
    this.#version = ctx.source?.version;
    for (const e of ctx.evals) {
      this.#plannedOrder.push(...e.plannedStimulusNames.map((s) => taskKey(e.evalName, s)));
      if (e.evalDescription) this.#descriptions[e.evalName] = e.evalDescription.trim();
    }
  }

  // Copies the trial now, as vally may free its trajectory once the run is summarised
  async onTrialResult({ item, result }) {
    this.#trials.push(toTrial(item, result));
  }

  async onRunComplete(summary, artifacts, status = "completed") {
    const outDir = artifacts.sessionLogsDir ?? (artifacts.jsonl && dirname(artifacts.jsonl));
    if (!outDir) {
      console.error("html-reporter: no report written, as the run has no output directory; pass --output-dir");
      return;
    }
    const meta = {
      runId: this.#runId,
      version: this.#version,
      status,
      wallMs: summary.evals.reduce((n, e) => n + (e.durationMs ?? 0), 0),
      plannedOrder: this.#plannedOrder,
      descriptions: this.#descriptions,
    };
    await writeFile(join(outDir, "report.json"), `${JSON.stringify(meta, null, 2)}\n`);
    await writeReport(outDir, { trials: this.#trials, meta });
  }
}

export function registerReporters(registry) {
  registry.register(new HtmlReporter());
}
