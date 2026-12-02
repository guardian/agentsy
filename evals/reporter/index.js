// A vally reporter plugin that writes a static report.html into each run's output directory, next to results.jsonl.
// Load it with `vally eval --reporter-plugin <path to this file> --output-dir <dir>`, as evals/evals.sh does.

import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { renderReport, taskKey } from "./render.js";
import { toTrial } from "./trial.js";

const reporterDir = dirname(fileURLToPath(import.meta.url));
const evalsDir = dirname(reporterDir);

// The eval's fixtures/<stimulus>/reference.diff, the real commit's diff, if it has one
async function readReference(evalFilePath, stimulus) {
  try {
    return await readFile(join(dirname(evalFilePath), "fixtures", stimulus, "reference.diff"), "utf8");
  } catch (e) {
    if (e.code === "ENOENT") return undefined;
    throw e;
  }
}

export class HtmlReporter {
  name = "html-reporter";
  #trials = [];
  #plannedOrder = [];
  #descriptions = new Map();
  #runId;
  #version;

  async onRunStart(ctx) {
    this.#runId = ctx.runId;
    this.#version = ctx.source?.version;
    for (const e of ctx.evals) {
      this.#plannedOrder.push(...e.plannedStimulusNames.map((s) => taskKey(e.evalName, s)));
      if (e.evalDescription) this.#descriptions.set(e.evalName, e.evalDescription.trim());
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
    const tasks = new Map(this.#trials.map((t) => [taskKey(t.evalName, t.stimulus), t]));
    const references = new Map();
    for (const [key, t] of tasks) {
      const reference = await readReference(t.evalFilePath, t.stimulus);
      if (reference != null) references.set(key, reference);
    }
    const css = (await Promise.all([join(evalsDir, "results.css"), join(reporterDir, "report.css")]
      .map((f) => readFile(f, "utf8")))).join("\n");
    const html = renderReport({
      trials: this.#trials,
      plannedOrder: this.#plannedOrder,
      references,
      descriptions: this.#descriptions,
      wallMs: summary.evals.reduce((n, e) => n + (e.durationMs ?? 0), 0),
      status,
      runId: this.#runId,
      version: this.#version,
      homeHref: relative(outDir, join(evalsDir, "evals.html")),
      css,
    });
    const file = join(outDir, "report.html");
    await writeFile(file, html);
    console.error(`HTML report: ${file}`);
  }
}

export function registerReporters(registry) {
  registry.register(new HtmlReporter());
}
