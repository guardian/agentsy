// vally reporter plugin that writes report.html into each run's directory, styled like the vally dashboard
import { readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

export function registerReporters(registry) {
  registry.register(createHtmlReporter());
}

function createHtmlReporter() {
  const trials = [];
  const goldenPatches = new Map();
  let evalNames = [];

  return {
    async onRunStart(ctx) {
      evalNames = [...new Set(ctx.evals.map((e) => e.evalName))];
    },

    // Render now: vally may free the trajectory after this callback returns
    async onTrialResult({ item, result }) {
      trials.push(summarizeTrial(item, result));
      const key = stimulusKey(item.evalName, item.stimulus.name);
      if (!goldenPatches.has(key)) goldenPatches.set(key, await renderGoldenPatch(item));
    },

    async onRunComplete(summary, artifacts, status = "completed") {
      // sessionLogsDir is only set once a trial has run
      const runFile = artifacts.markdown ?? artifacts.jsonl;
      const runDir = artifacts.sessionLogsDir ?? (runFile && dirname(runFile));
      if (!runDir) {
        process.stderr.write("html-report: no run directory (pass --output-dir), so no report.html\n");
        return;
      }
      const systemPrompts = await readSystemPrompts(runDir);
      for (const trial of trials) trial.systemPrompt = systemPrompts.get(trial.id);
      trials.sort(
        (a, b) =>
          a.evalName.localeCompare(b.evalName) ||
          a.stimulus.localeCompare(b.stimulus) ||
          a.model.localeCompare(b.model) ||
          a.trialIndex - b.trialIndex,
      );
      const file = join(runDir, "report.html");
      await writeFile(file, renderPage({ evalNames, trials, goldenPatches, status }));
      process.stderr.write(`html-report: ${file}\n`);
    },
  };
}

function summarizeTrial(item, result) {
  const trajectory = result.trajectory;
  const metrics = trajectory?.metrics;
  return {
    id: item.id,
    evalName: item.evalName,
    stimulus: item.stimulus.name,
    model: trajectory?.metadata.modelDisplayName ?? trajectory?.metadata.model ?? item.model ?? "",
    trialIndex: item.trialIndex ?? 0,
    outcome: outcomeOf(result),
    durationMs: result.durationMs,
    turns: metrics?.turnCount ?? 0,
    toolCalls: metrics?.toolCallCount ?? 0,
    tokens: metrics?.tokenUsage.totalTokens ?? 0,
    conversation: trajectory
      ? renderConversation(trajectory)
      : `<div class="chat-error">${esc(result.error ?? result.skipReason ?? "No trajectory")}</div>`,
    changes: renderChanges(trajectory),
    graders: (result.grade?.details ?? []).map((g) => ({
      key: g.configuredName ?? g.name,
      name: g.name,
      type: g.graderType ?? g.kind,
      passed: g.passed,
      error: g.status === "error",
      score: g.score,
      evidence: g.evidence,
    })),
  };
}

function outcomeOf(result) {
  if (result.status === "skipped") return "skipped";
  if (result.status === "error") return "error";
  return result.grade?.passed ? "pass" : "fail";
}

// ---------------------------------------------------------------------------
// System prompt: vally's trajectory drops it, so read it from each trial's native events.jsonl
// ---------------------------------------------------------------------------

// Maps each trial's id to { content } or { error }. A retried trial has a session log per attempt, the last of which
// produced its result
async function readSystemPrompts(runDir) {
  const sessions = new Map();
  let entries;
  try {
    entries = await readdir(runDir, { recursive: true });
  } catch (err) {
    process.stderr.write(`html-report: couldn't list ${runDir}, so no system prompts: ${err.message}\n`);
    return new Map();
  }
  for (const entry of entries.filter((e) => basename(e) === "metadata.json")) {
    const file = join(runDir, entry);
    let metadata;
    try {
      metadata = JSON.parse(await readFile(file, "utf8"));
    } catch (err) {
      process.stderr.write(`html-report: couldn't read ${file}: ${err.message}\n`);
      continue;
    }
    if (typeof metadata?.trialId !== "string") continue;
    const attempt = metadata.attemptIndex ?? 0;
    const latest = sessions.get(metadata.trialId);
    if (!latest || attempt > latest.attempt) sessions.set(metadata.trialId, { attempt, dir: dirname(file) });
  }

  const prompts = new Map();
  await Promise.all(
    [...sessions].map(async ([trialId, { dir }]) => prompts.set(trialId, await readSystemPrompt(join(dir, "events.jsonl")))),
  );
  return prompts;
}

// The root agent's first system message is the prompt it started with; later ones are rebuilds mid-session
async function readSystemPrompt(eventsFile) {
  let text;
  try {
    text = await readFile(eventsFile, "utf8");
  } catch (err) {
    return { error: err.code === "ENOENT" ? "No events.jsonl was recorded for this trial." : `Couldn't read events.jsonl: ${err.message}` };
  }
  for (const line of text.split("\n")) {
    if (!line.includes('"system.message"')) continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (event.type === "system.message" && event.agentId == null && typeof event.data?.content === "string") {
      return { content: event.data.content };
    }
  }
  return { error: "events.jsonl has no system message." };
}

function renderSystemPrompt(systemPrompt) {
  if (!systemPrompt) return "";
  const body = systemPrompt.error
    ? `<div class="chat-error">${esc(systemPrompt.error)}</div>`
    : `<div class="md system-prompt">${markdown(systemPrompt.content, { xmlTags: true })}</div>`;
  return `<details class="system">
    <summary>${chevron}${gearIcon}System prompt${systemPrompt.content ? `<span class="tool-meta">${formatNumber(systemPrompt.content.length)} chars</span>` : ""}</summary>
    ${body}
  </details>`;
}

// ---------------------------------------------------------------------------
// Conversation, in the style of the VS Code Copilot chat view
// ---------------------------------------------------------------------------

function renderConversation(trajectory) {
  const events = [...trajectory.events];
  // Skill activations are emitted before the prompt that triggered them
  const firstPrompt = events.findIndex((e) => e.type === "user_message");
  if (firstPrompt > 0) events.unshift(...events.splice(firstPrompt, 1));

  const results = new Map(
    events.filter((e) => e.type === "tool_result").map((e) => [e.data.toolCallId, e]),
  );
  const assistantName = trajectory.metadata.modelDisplayName ?? trajectory.metadata.model;
  const blocks = [];
  let response = null;

  for (const event of events) {
    if (event.type === "user_message") {
      response = null;
      blocks.push(message("user", "You", `<div class="bubble">${markdown(event.data.content)}</div>`));
      continue;
    }
    const part = renderEvent(event, results, trajectory.workDir);
    if (!part) continue;
    if (!response) {
      response = [];
      blocks.push(response);
    }
    response.push(part);
  }

  return blocks
    .map((b) => (Array.isArray(b) ? message("copilot", "GitHub Copilot", b.join(""), assistantName) : b))
    .join("");
}

function message(role, name, body, detail = "") {
  return `<div class="msg msg-${role}">
    <div class="msg-head"><span class="avatar">${role === "user" ? userIcon : copilotIcon}</span>
      <span class="msg-name">${esc(name)}</span>${detail ? `<span class="msg-detail">${esc(detail)}</span>` : ""}</div>
    <div class="msg-body">${body}</div>
  </div>`;
}

function renderEvent(event, results, workDir) {
  switch (event.type) {
    case "assistant_message":
      return event.data.content.trim() ? `<div class="md">${markdown(event.data.content)}</div>` : "";
    case "reasoning":
      return event.data.content.trim()
        ? `<details class="thinking"><summary>${chevron}Thinking</summary><div class="md">${markdown(event.data.content)}</div></details>`
        : "";
    case "tool_call":
      return renderToolCall(event, results.get(event.data.toolCallId), workDir);
    case "skill_activation":
      return `<div class="event-line">${bookIcon}Read skill <code>${esc(event.data.name)}</code></div>`;
    case "error":
      return `<div class="chat-error">${esc(event.data.message)}</div>`;
    case "system":
      return `<div class="event-line muted">${esc(event.data.message ?? event.data.eventType)}</div>`;
    default:
      return "";
  }
}

const toolVerbs = {
  bash: "Ran",
  create: "Created",
  edit: "Edited",
  str_replace_editor: "Edited",
  view: "Read",
  grep: "Searched",
  glob: "Searched",
};

function renderToolCall(call, result, workDir) {
  const { toolName } = call.data;
  const args = call.data.arguments;
  const fields = args && typeof args === "object" && !Array.isArray(args) ? args : {};
  const relative = (s) => (workDir ? String(s).replaceAll(`${workDir}/`, "").replaceAll(workDir, ".") : String(s));

  let target;
  if (fields.description) target = esc(fields.description);
  else if (fields.path) target = `<code>${esc(relative(fields.path))}</code>`;
  else if (fields.pattern) target = `<code>${esc(fields.pattern)}</code>`;
  else if (typeof fields.command === "string") target = `<code>${esc(truncate(relative(fields.command.split("\n")[0]), 100))}</code>`;
  const verb = toolVerbs[toolName];
  const label = verb ? `${verb} ${target ?? `<code>${esc(toolName)}</code>`}` : `Used <code>${esc(toolName)}</code>${target ? ` ${target}` : ""}`;

  const state = !result ? "pending" : result.data.success ? "ok" : "failed";
  const icon = { ok: checkIcon, failed: crossIcon, pending: dotIcon }[state];
  const took = result ? elapsed(call.timestamp, result.timestamp) : "";

  const input = typeof fields.command === "string" ? `$ ${fields.command}` : formatArgs(args);
  const output = result ? (result.data.success ? formatResult(result.data.result) : result.data.error?.message ?? "Failed") : "";

  return `<details class="tool tool-${state}">
    <summary>${chevron}<span class="tool-icon">${icon}</span><span class="tool-label">${label}</span>
      <span class="tool-meta">${esc(toolName)}${took ? ` · ${took}` : ""}</span></summary>
    <div class="tool-body">
      <div class="io-label">Input</div><pre class="io">${esc(input)}</pre>
      ${result ? `<div class="io-label">Output</div><pre class="io${state === "failed" ? " io-failed" : ""}">${esc(output)}</pre>` : ""}
    </div>
  </details>`;
}

function formatArgs(args) {
  if (args == null) return "";
  if (typeof args !== "object" || Array.isArray(args)) return JSON.stringify(args, null, 2);
  return Object.entries(args)
    .map(([key, value]) => `${key}: ${typeof value === "string" ? value : JSON.stringify(value, null, 2)}`)
    .join("\n");
}

function formatResult(result) {
  if (result == null) return "";
  if (typeof result === "string") return result;
  if (typeof result.detailedContent === "string" && result.detailedContent) return result.detailedContent;
  if (typeof result.content === "string") return result.content;
  return JSON.stringify(result, null, 2);
}

// ---------------------------------------------------------------------------
// Minimal markdown: escapes everything first, so agent output can't inject HTML
// ---------------------------------------------------------------------------

// With xmlTags, a line that is only an XML-style tag, as delimits system prompt sections, becomes its own block
function markdown(text, { xmlTags = false } = {}) {
  const out = [];
  const lists = [];
  let paragraph = [];
  const flush = () => {
    if (paragraph.length) out.push(`<p>${inline(paragraph.join(" "))}</p>`);
    paragraph = [];
  };
  const closeLists = (indent = -1) => {
    while (lists.length && lists.at(-1).indent > indent) out.push(`</li></${lists.pop().tag}>`);
  };

  const lines = text.replace(/\r\n/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(/^\s*(`{3,})\s*(\S*)/);
    if (fence) {
      flush();
      closeLists();
      const code = [];
      while (++i < lines.length && !lines[i].trim().startsWith(fence[1])) code.push(lines[i]);
      out.push(`<pre class="code"><code>${esc(code.join("\n"))}</code></pre>`);
      continue;
    }
    if (xmlTags && /^\s*<\/?[A-Za-z][\w.-]*(\s[^<>]*)?\/?>\s*$/.test(line)) {
      flush();
      closeLists();
      out.push(`<div class="md-tag">${esc(line.trim())}</div>`);
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flush();
      closeLists();
      out.push(`<h${heading[1].length + 2} class="md-h">${inline(heading[2])}</h${heading[1].length + 2}>`);
      continue;
    }
    const item = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (item) {
      flush();
      const indent = item[1].length;
      const tag = /\d/.test(item[2]) ? "ol" : "ul";
      closeLists(indent);
      const top = lists.at(-1);
      if (top?.indent === indent && top.tag === tag) out.push("</li><li>");
      else {
        if (top?.indent === indent) out.push(`</li></${lists.pop().tag}>`);
        lists.push({ indent, tag });
        out.push(`<${tag}><li>`);
      }
      out.push(inline(item[3]));
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    if (lists.length && /^\s/.test(line)) {
      out.push(` ${inline(line.trim())}`);
      continue;
    }
    closeLists();
    paragraph.push(line.trim());
  }
  flush();
  closeLists();
  return out.join("");
}

function inline(text) {
  // Code spans become placeholders so emphasis can wrap them without matching inside them
  const spans = [];
  const withPlaceholders = text
    .replace(/\u0000/g, "")
    .replace(/`([^`]+)`/g, (_, code) => `\u0000${spans.push(code) - 1}\u0000`);
  return esc(withPlaceholders)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)/g, "$1<em>$2</em>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener noreferrer">$1</a>')
    .replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(spans[i])}</code>`);
}

// ---------------------------------------------------------------------------
// Changes: the workspace patch (baseline → final workspace), in the style of a GitHub PR diff
// ---------------------------------------------------------------------------

function renderChanges(trajectory) {
  const patch = trajectory?.workspacePatch ?? trajectory?.diff;
  if (patch == null) {
    const reason = trajectory?.workspacePatchCaptureError ?? trajectory?.diffError ?? "No workspace patch was captured";
    return patchError(reason);
  }
  return renderPatch(patch, "The agent didn't change any files.");
}

// golden_patch paths resolve from the eval file's directory, as in vally oracle and vally grade
async function renderGoldenPatch(item) {
  const golden = item.stimulus.golden_patch;
  if (!golden) return undefined;
  if (golden.inline !== undefined) return { source: "inline", ...renderPatch(golden.inline, "The golden patch is empty.") };
  try {
    const patch = await readFile(resolve(dirname(item.evalFilePath), golden.path), "utf8");
    return { source: golden.path, ...renderPatch(patch, "The golden patch is empty.") };
  } catch (err) {
    return { source: golden.path, ...patchError(`Couldn't read the golden patch: ${err.message}`) };
  }
}

function patchError(message) {
  return { files: 0, additions: 0, deletions: 0, html: `<div class="chat-error">${esc(message)}</div>` };
}

function renderPatch(patch, emptyMessage) {
  const files = parseDiff(patch);
  const additions = files.reduce((n, f) => n + f.additions, 0);
  const deletions = files.reduce((n, f) => n + f.deletions, 0);
  const html = files.length
    ? `<div class="diff-summary">Showing <strong>${files.length} changed ${files.length === 1 ? "file" : "files"}</strong> with
        <strong>${additions.toLocaleString("en")} ${additions === 1 ? "addition" : "additions"}</strong> and
        <strong>${deletions.toLocaleString("en")} ${deletions === 1 ? "deletion" : "deletions"}</strong>.</div>
      ${files.map(renderDiffFile).join("")}`
    : `<div class="diff-summary">${esc(emptyMessage)}</div>`;
  return { files: files.length, additions, deletions, html };
}

function parseDiff(patch) {
  const files = [];
  let file;
  let oldLine = 0;
  let newLine = 0;
  for (const line of patch.replace(/\n$/, "").split("\n")) {
    if (line.startsWith("diff --git ")) {
      const paths = line.match(/^diff --git a\/(.*) b\/(.*)$/);
      file = { oldPath: paths?.[1] ?? "", newPath: paths?.[2] ?? "", status: "modified", rows: [], additions: 0, deletions: 0, inHunk: false };
      files.push(file);
    } else if (!file) {
      continue;
    } else if (line.startsWith("@@")) {
      const range = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      oldLine = Number(range?.[1] ?? 0);
      newLine = Number(range?.[2] ?? 0);
      file.inHunk = true;
      file.rows.push({ type: "hunk", text: line });
    } else if (!file.inHunk) {
      if (line.startsWith("new file mode")) file.status = "added";
      else if (line.startsWith("deleted file mode")) file.status = "deleted";
      else if (line.startsWith("rename from ")) [file.status, file.oldPath] = ["renamed", line.slice(12)];
      else if (line.startsWith("rename to ")) file.newPath = line.slice(10);
      else if (line.startsWith("Binary files ")) file.binary = true;
    } else if (line.startsWith("+")) {
      file.rows.push({ type: "add", newNo: newLine++, text: line.slice(1) });
      file.additions++;
    } else if (line.startsWith("-")) {
      file.rows.push({ type: "del", oldNo: oldLine++, text: line.slice(1) });
      file.deletions++;
    } else if (line.startsWith("\\")) {
      file.rows.push({ type: "note", text: line.slice(2) });
    } else {
      file.rows.push({ type: "ctx", oldNo: oldLine++, newNo: newLine++, text: line.slice(1) });
    }
  }
  return files;
}

const largeDiffLines = 400;
const largeDiffChars = 40_000;
const statusLabels = { added: "New", deleted: "Deleted", renamed: "Renamed" };

function renderDiffFile(file) {
  const path = file.status === "renamed" ? `${file.oldPath} → ${file.newPath}` : file.status === "deleted" ? file.oldPath : file.newPath;
  const large = file.rows.length > largeDiffLines || file.rows.reduce((n, row) => n + row.text.length, 0) > largeDiffChars;
  let body;
  if (file.binary) body = '<div class="diff-empty">Binary file not shown.</div>';
  else if (large) body = '<div class="diff-empty">File contents omitted from this report. See the raw patch for the full diff.</div>';
  else if (!file.rows.length) body = `<div class="diff-empty">${file.status === "renamed" ? "File renamed without changes." : "No content changes."}</div>`;
  else body = `<table class="diff-table"><tbody>${file.rows.map(renderDiffRow).join("")}</tbody></table>`;

  return `<details class="diff-file"${large ? "" : " open"}>
    <summary class="diff-file-head">${chevron}
      <span class="diff-path">${esc(path)}</span>
      ${statusLabels[file.status] ? `<span class="diff-status diff-status-${file.status}">${statusLabels[file.status]}</span>` : ""}
      ${large ? '<span class="diff-status">Large diff omitted</span>' : ""}
      <span class="diffstat"><span class="pass">+${file.additions}</span><span class="fail">−${file.deletions}</span>${diffstatBlocks(file)}</span>
    </summary>
    ${body}
  </details>`;
}

// Line numbers live in data attributes so copying the code doesn't copy them
function renderDiffRow(row) {
  const num = (n) => `<td class="num"${n == null ? "" : ` data-n="${n}"`}></td>`;
  if (row.type === "hunk" || row.type === "note") {
    return `<tr class="${row.type}"><td class="num" colspan="2"></td><td class="code">${esc(row.text)}</td></tr>`;
  }
  const marker = { add: "+", del: "-", ctx: " " }[row.type];
  return `<tr class="${row.type}">${num(row.oldNo)}${num(row.newNo)}<td class="code" data-marker="${marker}">${esc(row.text)}</td></tr>`;
}

function diffstatBlocks({ additions, deletions }) {
  const total = additions + deletions;
  const green = total ? Math.round((additions / total) * 5) : 0;
  const red = total ? Math.min(5 - green, Math.round((deletions / total) * 5)) : 0;
  const block = (cls) => `<span class="block ${cls}"></span>`;
  return `<span class="blocks">${block("block-add").repeat(green)}${block("block-del").repeat(red)}${block("").repeat(5 - green - red)}</span>`;
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

function stimulusKey(evalName, stimulus) {
  return `${evalName}\u0000${stimulus}`;
}

function renderPage({ evalNames, trials, goldenPatches, status }) {
  const groups = Map.groupBy(trials, (t) => (evalNames.length > 1 ? `${t.evalName} / ${t.stimulus}` : t.stimulus));
  const stimuli = [...groups.entries()];

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>vally report — ${esc(evalNames.join(", "))}</title>
<style>${styles}</style>
</head>
<body>
<div class="container">
  <header>
    <h1><span>vally</span> report</h1>
    <nav>${stimuli
      .map(([name], i) => `<button data-stimulus="${i}"${i ? "" : ' class="active"'}>${esc(name)}</button>`)
      .join("")}${status === "completed" ? "" : `<span class="badge badge-error">Run ${esc(status)}</span>`}</nav>
  </header>
  ${stimuli
    .map(([, group], i) => renderStimulus(group, goldenPatches.get(stimulusKey(group[0].evalName, group[0].stimulus)), i))
    .join("")}
</div>
<script>
  for (const button of document.querySelectorAll("nav button")) {
    button.addEventListener("click", () => {
      for (const b of document.querySelectorAll("nav button")) b.classList.toggle("active", b === button);
      for (const panel of document.querySelectorAll(".stimulus")) panel.hidden = panel.dataset.stimulus !== button.dataset.stimulus;
    });
  }
</script>
</body>
</html>
`;
}

function renderStimulus(trials, golden, index) {
  const count = (outcome) => trials.filter((t) => t.outcome === outcome).length;
  const passed = count("pass");
  const stats = [
    [trials.length, "trials"],
    [passed, "passed", "pass"],
    [count("fail"), "failed", "fail"],
    [count("error"), "errored", "neutral"],
    [`${Math.round((passed / trials.length) * 100)}%`, "pass rate"],
    [formatNumber(trials.reduce((n, t) => n + t.tokens, 0)), "tokens"],
  ];
  return `<div class="stimulus" data-stimulus="${index}"${index ? " hidden" : ""}>
  <div class="stats-row">${stats
    .map(([value, label, cls]) => `<div class="stat-inline"><span class="value ${cls ?? ""}">${esc(value)}</span><span class="label">${label}</span></div>`)
    .join('<div class="stat-sep"></div>')}</div>
  <section class="card">
    <h2>Trajectories</h2>
    <p class="subtitle">Each trial's conversation with the agent</p>
    <div class="trial-head"><span>Trial</span><span>Model</span><span>Result</span><span>Duration</span><span>Turns</span><span>Tools</span><span>Tokens</span></div>
    ${trials.map(renderTrial).join("")}
  </section>
  ${renderGraders(trials)}
  <section class="card">
    <h2>Changes</h2>
    <p class="subtitle">Everything each trial changed in the repo, from just before the agent started</p>
    <div class="trial-head changes-head"><span>Trial</span><span>Model</span><span>Files</span><span>Additions</span><span>Deletions</span></div>
    ${trials.map(renderTrialChanges).join("")}
  </section>
  ${golden ? renderGoldenSection(golden) : ""}
</div>`;
}

function renderGraders(trials) {
  const keys = [...new Set(trials.flatMap((t) => t.graders.map((g) => g.key)))];
  if (!keys.length) return "";
  const grid = `class="grader-grid" style="--trials: ${trials.length}"`;
  const rows = keys.map((key) => {
    const results = trials.map((t) => t.graders.find((g) => g.key === key));
    const { name, type } = results.find(Boolean);
    const evidence = results
      .map((r, i) => r && `<div class="grader-result">
        <div class="grader-result-head">${verdict(r)}Trial ${trials[i].trialIndex + 1}<span class="muted">${esc(trials[i].model)} · score ${Number(r.score.toFixed(2))}</span></div>
        <pre class="io${r.error ? " io-failed" : ""}">${esc(r.evidence || "No evidence")}</pre>
      </div>`)
      .join("");
    return `<details class="grader">
      <summary ${grid}>
        <span class="grader-name">${chevron}<span class="mono">${esc(name)}</span></span>
        <span class="grader-type"><span class="diff-status">${esc(type)}</span></span>
        ${results.map(verdict).join("")}
      </summary>
      <div class="grader-body">${evidence}</div>
    </details>`;
  });
  const totals = trials.map((t) => `<span>${t.graders.filter((g) => g.passed && !g.error).length}/${t.graders.length}</span>`);
  return `<section class="card">
    <h2>Graders</h2>
    <p class="subtitle">Each grader's verdict on each trial, with its evidence</p>
    <div ${grid.replace('"grader-grid"', '"grader-grid grader-head"')}><span>Grader</span><span class="grader-type">Type</span>${trials
      .map((t) => `<span title="${esc(t.model)}">Trial ${t.trialIndex + 1}</span>`)
      .join("")}</div>
    ${rows.join("")}
    <div ${grid.replace('"grader-grid"', '"grader-grid grader-foot"')}><span>Passed</span><span class="grader-type"></span>${totals.join("")}</div>
  </section>`;
}

function verdict(result) {
  if (!result) return '<span class="verdict verdict-none" title="Not graded">—</span>';
  if (result.error) return `<span class="verdict neutral" title="Grader error">${warnIcon}</span>`;
  return result.passed
    ? `<span class="verdict pass" title="Passed">${checkIcon}</span>`
    : `<span class="verdict fail" title="Failed">${crossIcon}</span>`;
}

function renderGoldenSection({ source, files, additions, deletions, html }) {
  return `<section class="card">
    <h2>Golden patch</h2>
    <p class="subtitle">The reference solution from the stimulus's <code>golden_patch</code></p>
    <div class="trial-head changes-head"><span>Patch</span><span>Source</span><span>Files</span><span>Additions</span><span>Deletions</span></div>
    <details class="trial trial-changes">
      <summary>
        <span class="trial-name">${chevron}Golden patch</span>
        <span class="mono">${esc(source)}</span>
        <span data-label="Files">${files}</span>
        <span class="pass">+${additions.toLocaleString("en")}</span>
        <span class="fail">−${deletions.toLocaleString("en")}</span>
      </summary>
      <div class="diff">${html}</div>
    </details>
  </section>`;
}

function renderTrialChanges(trial) {
  const { files, additions, deletions, html } = trial.changes;
  return `<details class="trial trial-changes">
    <summary>
      <span class="trial-name">${chevron}Trial ${trial.trialIndex + 1}</span>
      <span class="mono">${esc(trial.model)}</span>
      <span data-label="Files">${files}</span>
      <span class="pass">+${additions.toLocaleString("en")}</span>
      <span class="fail">−${deletions.toLocaleString("en")}</span>
    </summary>
    <div class="diff">${html}</div>
  </details>`;
}

function renderTrial(trial) {
  const badge = {
    pass: '<span class="badge badge-pass">✔ Pass</span>',
    fail: '<span class="badge badge-fail">✘ Fail</span>',
    error: '<span class="badge badge-error">Error</span>',
    skipped: '<span class="badge badge-skip">Skipped</span>',
  }[trial.outcome];
  return `<details class="trial">
    <summary>
      <span class="trial-name">${chevron}Trial ${trial.trialIndex + 1}</span>
      <span class="mono">${esc(trial.model)}</span>
      <span>${badge}</span>
      <span data-label="Duration">${formatDuration(trial.durationMs)}</span>
      <span data-label="Turns">${trial.turns}</span>
      <span data-label="Tools">${trial.toolCalls}</span>
      <span data-label="Tokens">${formatNumber(trial.tokens)}</span>
    </summary>
    <div class="chat">${renderSystemPrompt(trial.systemPrompt)}${trial.conversation}</div>
  </details>`;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function esc(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function truncate(text, max) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function elapsed(start, end) {
  const ms = new Date(end).getTime() - new Date(start).getTime();
  return Number.isFinite(ms) && ms >= 0 ? formatDuration(ms) : "";
}

function formatDuration(ms) {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  return `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
}

function formatNumber(n) {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n);
}

const chevron = '<svg class="chevron" viewBox="0 0 16 16" width="12" height="12"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const checkIcon = '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const crossIcon = '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M4.5 4.5l7 7m0-7l-7 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const dotIcon = '<svg viewBox="0 0 16 16" width="14" height="14"><circle cx="8" cy="8" r="2.5" fill="currentColor"/></svg>';
const warnIcon = '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M8 3.5v6M8 12.2v.3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const bookIcon = '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M2.5 3.5h4a1.5 1.5 0 011.5 1.5v8a1 1 0 00-1-1h-4.5zM13.5 3.5h-4A1.5 1.5 0 008 5v8a1 1 0 011-1h4.5z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';
const gearIcon = '<svg viewBox="0 0 16 16" width="14" height="14"><circle cx="8" cy="8" r="2" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';
const userIcon = '<svg viewBox="0 0 16 16" width="14" height="14"><circle cx="8" cy="5.5" r="2.5" fill="currentColor"/><path d="M3 13.5c.6-2.6 2.6-4 5-4s4.4 1.4 5 4" fill="currentColor"/></svg>';
const copilotIcon = '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M8 1.5l1.6 4.9 4.9 1.6-4.9 1.6L8 14.5l-1.6-4.9L1.5 8l4.9-1.6z" fill="currentColor"/></svg>';

// Palette, type and components follow the vally dashboard (`vally serve`)
const styles = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');

*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
:root {
  --bg-base: #fafaf9; --bg-surface: #ffffff; --bg-elevated: #f5f5f4;
  --border: #e7e5e4; --border-subtle: #f0eeec;
  --text: #1c1917; --text-muted: #78716c; --text-faint: #a8a29e;
  --accent: #b45309; --accent-dim: rgba(180,83,9,0.08);
  --green: #16a34a; --green-dim: rgba(22,163,74,0.08);
  --red: #dc2626; --red-dim: rgba(220,38,38,0.06);
  --amber: #ca8a04; --amber-dim: rgba(202,138,4,0.08);
  --blue: #2563eb; --blue-dim: rgba(37,99,235,0.06);
  --radius: 8px; --radius-sm: 5px;
  --mono: 'JetBrains Mono', 'SF Mono', ui-monospace, monospace;
}
body { font-family: 'Inter', -apple-system, system-ui, sans-serif; background: var(--bg-base); color: var(--text); line-height: 1.5; -webkit-font-smoothing: antialiased; }
.container { max-width: 1440px; margin: 0 auto; padding: 1.5rem 2rem; }

header { display: flex; align-items: center; gap: 1.2rem; margin-bottom: 2rem; flex-wrap: wrap; padding-bottom: 1.2rem; border-bottom: 1px solid var(--border); }
header h1 { font-size: 1.1rem; font-weight: 600; letter-spacing: -0.02em; }
header h1 span { color: var(--accent); }
nav { display: flex; gap: 0.35rem; flex-wrap: wrap; align-items: center; }
nav button { background: transparent; border: 1px solid var(--border); color: var(--text-muted); padding: 0.3rem 0.75rem; border-radius: 20px; cursor: pointer; font-size: 0.75rem; font-family: 'Inter', sans-serif; font-weight: 500; transition: all 0.15s ease; }
nav button:hover { border-color: var(--accent); color: var(--text); }
nav button.active { background: var(--text); border-color: var(--text); color: var(--bg-surface); }

.stats-row { display: flex; gap: 1.5rem; align-items: baseline; margin-bottom: 1.5rem; padding: 0.8rem 0; flex-wrap: wrap; border-bottom: 1px solid var(--border); }
.stat-inline { display: flex; align-items: baseline; gap: 0.35rem; }
.stat-inline .value { font-size: 1.1rem; font-weight: 700; letter-spacing: -0.02em; }
.stat-inline .label { font-size: 0.72rem; color: var(--text-faint); }
.stat-sep { width: 1px; height: 1.2rem; background: var(--border); align-self: center; }

.card { min-width: 0; background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius); padding: 1.2rem 1.4rem; margin-bottom: 0.8rem; }
h2 { font-size: 0.75rem; font-weight: 600; color: var(--text-muted); margin-bottom: 0.6rem; text-transform: uppercase; letter-spacing: 0.06em; }
.subtitle { font-size: 0.72rem; color: var(--text-faint); margin-bottom: 0.8rem; margin-top: -0.3rem; }
.mono { font-family: var(--mono); font-size: 0.75rem; }
.muted { color: var(--text-muted); }
.pass { color: var(--green); } .fail { color: var(--red); } .neutral { color: var(--amber); }

.badge { display: inline-flex; align-items: center; gap: 0.2rem; padding: 2px 10px; border-radius: 20px; font-size: 0.68rem; font-weight: 600; letter-spacing: 0.01em; }
.badge-pass { background: var(--green-dim); color: var(--green); }
.badge-fail { background: var(--red-dim); color: var(--red); }
.badge-error { background: var(--amber-dim); color: var(--amber); }
.badge-skip { background: var(--bg-elevated); color: var(--text-muted); }

.chevron { flex: none; color: var(--text-faint); transition: transform 0.15s ease; }
details[open] > summary .chevron { transform: rotate(90deg); }
summary { list-style: none; cursor: pointer; }
summary::-webkit-details-marker { display: none; }

/* Trials, laid out like the dashboard's outcomes table */
.trial-head, .trial > summary { display: grid; grid-template-columns: minmax(110px, 1.2fr) minmax(140px, 1.5fr) repeat(5, minmax(60px, 1fr)); gap: 0.7rem; align-items: center; padding: 0.5rem 0.7rem; font-size: 0.78rem; font-variant-numeric: tabular-nums; }
.trial-head { color: var(--text-faint); font-weight: 600; font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid var(--border-subtle); }
.trial { border-bottom: 1px solid var(--border-subtle); }
.trial > summary { transition: background 0.1s; }
.trial > summary:hover { background: var(--bg-elevated); }
.trial-name { display: flex; align-items: center; gap: 0.4rem; font-weight: 500; }
.trial[open] > summary { background: var(--bg-elevated); }

/* Conversation, after the VS Code Copilot chat view */
.chat { background: var(--bg-base); border-top: 1px solid var(--border); padding: 1.2rem 1.2rem 0.4rem; }
.chat > * { max-width: 880px; margin-left: auto; margin-right: auto; }
.msg { padding-bottom: 1.2rem; margin-bottom: 1.2rem; border-bottom: 1px solid var(--border-subtle); font-size: 0.85rem; }
.msg:last-child { border-bottom: none; margin-bottom: 0; }
.msg-head { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.5rem; }
.avatar { width: 22px; height: 22px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex: none; }
.msg-user .avatar { background: var(--bg-elevated); color: var(--text-muted); border: 1px solid var(--border); }
.msg-copilot .avatar { background: var(--accent); color: #fff; }
.msg-name { font-weight: 600; font-size: 0.8rem; }
.msg-detail { font-size: 0.72rem; color: var(--text-faint); }
.msg-body { padding-left: 1.85rem; display: flex; flex-direction: column; gap: 0.5rem; }
.bubble { background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 0.55rem 0.8rem; align-self: flex-start; max-width: 100%; }

.md { line-height: 1.6; overflow-wrap: anywhere; }
.md p, .md ul, .md ol, .md pre, .md .md-h { margin-bottom: 0.55rem; }
.md > :last-child { margin-bottom: 0; }
.md ul, .md ol { padding-left: 1.3rem; }
.md li > ul, .md li > ol { margin: 0.2rem 0 0; }
.md li { margin-bottom: 0.15rem; }
.md .md-h { font-size: 0.9rem; font-weight: 600; }
.md a { color: var(--accent); }
code { font-family: var(--mono); font-variant-ligatures: none; font-size: 0.78em; background: var(--bg-elevated); border: 1px solid var(--border-subtle); border-radius: 4px; padding: 0.05rem 0.3rem; }
pre code { background: none; border: none; padding: 0; font-size: inherit; }
pre.code, pre.io { font-family: var(--mono); font-size: 0.74rem; line-height: 1.5; background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.6rem 0.75rem; overflow: auto; white-space: pre; }

.tool { border-radius: var(--radius-sm); }
.tool > summary { display: flex; align-items: center; gap: 0.4rem; padding: 0.2rem 0.4rem; margin-left: -0.4rem; border-radius: var(--radius-sm); font-size: 0.8rem; color: var(--text-muted); }
.tool > summary:hover { background: var(--bg-elevated); color: var(--text); }
.tool-icon { display: inline-flex; flex: none; }
.tool-ok .tool-icon { color: var(--green); }
.tool-failed .tool-icon { color: var(--red); }
.tool-pending .tool-icon { color: var(--text-faint); }
.tool-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tool-meta { margin-left: auto; flex: none; font-size: 0.7rem; color: var(--text-faint); font-variant-numeric: tabular-nums; }
.tool-body { margin: 0.3rem 0 0.4rem 1.4rem; display: flex; flex-direction: column; gap: 0.3rem; }
.io-label { font-size: 0.65rem; font-weight: 600; color: var(--text-faint); text-transform: uppercase; letter-spacing: 0.05em; }
pre.io { max-height: 360px; white-space: pre-wrap; overflow-wrap: anywhere; }
pre.io-failed { border-color: var(--red); background: var(--red-dim); }

.thinking > summary { display: flex; align-items: center; gap: 0.4rem; font-size: 0.8rem; color: var(--text-muted); }
.thinking > .md { margin: 0.3rem 0 0 1.4rem; padding-left: 0.7rem; border-left: 2px solid var(--border); color: var(--text-muted); font-size: 0.8rem; }
.system { padding-bottom: 1.2rem; margin-bottom: 1.2rem; border-bottom: 1px solid var(--border-subtle); }
.system > summary { display: flex; align-items: center; gap: 0.4rem; font-size: 0.8rem; color: var(--text-muted); }
.system > summary:hover { color: var(--text); }
.system > .system-prompt, .system > .chat-error { margin-top: 0.5rem; }
.system-prompt { max-height: 480px; overflow: auto; background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.6rem 0.9rem; font-size: 0.8rem; }
.md .md-tag { font-family: var(--mono); font-size: 0.72rem; color: var(--text-faint); margin-bottom: 0.3rem; }
.event-line { display: flex; align-items: center; gap: 0.4rem; font-size: 0.8rem; color: var(--text-muted); }
.chat-error { background: var(--red-dim); color: var(--red); border: 1px solid var(--red); border-radius: var(--radius-sm); padding: 0.4rem 0.8rem; font-size: 0.78rem; white-space: pre-wrap; }

/* Changes, after a GitHub pull request's "Files changed" tab */
.changes-head, .trial-changes > summary { grid-template-columns: minmax(110px, 1.2fr) minmax(140px, 1.5fr) repeat(3, minmax(60px, 1fr)); }
.diff { background: var(--bg-base); border-top: 1px solid var(--border); padding: 1rem 1.2rem; display: flex; flex-direction: column; gap: 0.8rem; }
.diff-summary { font-size: 0.8rem; color: var(--text-muted); }
.diff-summary strong { color: var(--text); font-weight: 600; }
.diff-file { background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius); overflow: clip; }
.diff-file-head { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; gap: 0.5rem; padding: 0.45rem 0.75rem; background: var(--bg-elevated); font-size: 0.78rem; }
.diff-file[open] > .diff-file-head { border-bottom: 1px solid var(--border); }
.diff-path { font-family: var(--mono); font-size: 0.75rem; font-weight: 500; overflow-wrap: anywhere; }
.diff-status { font-size: 0.66rem; font-weight: 600; padding: 1px 8px; border-radius: 20px; border: 1px solid var(--border); color: var(--text-muted); white-space: nowrap; }
.diff-status-added { color: var(--green); border-color: var(--green); }
.diff-status-deleted { color: var(--red); border-color: var(--red); }
.diff-status-renamed { color: var(--blue); border-color: var(--blue); }
.diffstat { margin-left: auto; display: flex; align-items: center; gap: 0.4rem; font-family: var(--mono); font-size: 0.72rem; font-weight: 600; white-space: nowrap; }
.blocks { display: inline-flex; gap: 1px; }
.block { width: 8px; height: 8px; border-radius: 1px; background: var(--border); }
.block-add { background: var(--green); } .block-del { background: var(--red); }
.diff-empty { padding: 0.8rem 1rem; font-size: 0.78rem; color: var(--text-muted); }
.diff-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-family: var(--mono); font-variant-ligatures: none; font-size: 0.72rem; line-height: 1.6; }
.diff-table td { vertical-align: top; }
.diff-table .num { width: 3.6rem; padding: 0 0.6rem; text-align: right; color: var(--text-faint); user-select: none; }
.diff-table .num::before { content: attr(data-n); }
.diff-table .code { padding: 0 0.8rem 0 1.4rem; white-space: pre-wrap; overflow-wrap: anywhere; position: relative; }
.diff-table .code[data-marker]::before { content: attr(data-marker); position: absolute; left: 0.5rem; color: var(--text-faint); user-select: none; }
.diff-table tr.add .code { background: rgba(22,163,74,0.10); } .diff-table tr.add .num { background: rgba(22,163,74,0.18); color: var(--text-muted); }
.diff-table tr.del .code { background: rgba(220,38,38,0.08); } .diff-table tr.del .num { background: rgba(220,38,38,0.15); color: var(--text-muted); }
.diff-table tr.hunk td { background: var(--blue-dim); color: var(--text-muted); padding-top: 0.2rem; padding-bottom: 0.2rem; }
.diff-table tr.note .code { color: var(--text-faint); font-style: italic; }

/* Graders: one row per grader, one column per trial */
.grader-grid { display: grid; grid-template-columns: minmax(200px, 2.5fr) minmax(100px, 1fr) repeat(var(--trials), minmax(56px, 0.5fr)); gap: 0.7rem; align-items: center; padding: 0.5rem 0.7rem; font-size: 0.78rem; font-variant-numeric: tabular-nums; }
.grader-head { color: var(--text-faint); font-weight: 600; font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid var(--border-subtle); }
.grader-foot { color: var(--text-muted); font-weight: 600; }
.grader { border-bottom: 1px solid var(--border-subtle); }
.grader > summary { transition: background 0.1s; }
.grader > summary:hover, .grader[open] > summary { background: var(--bg-elevated); }
.grader-name { display: flex; align-items: center; gap: 0.4rem; min-width: 0; }
.grader-name .mono { overflow-wrap: anywhere; }
.verdict { display: inline-flex; }
.verdict-none { color: var(--text-faint); }
.grader-body { background: var(--bg-base); border-top: 1px solid var(--border); padding: 0.8rem 1.2rem; display: flex; flex-direction: column; gap: 0.7rem; }
.grader-result { display: flex; flex-direction: column; gap: 0.3rem; }
.grader-result-head { display: flex; align-items: center; gap: 0.4rem; font-size: 0.78rem; font-weight: 500; }
.grader-result-head .muted { font-weight: 400; font-size: 0.72rem; }

@media (max-width: 900px) {
  .container { padding: 0.75rem; }
  .trial-head { display: none; }
  .trial > summary { display: flex; flex-wrap: wrap; gap: 0.3rem 0.9rem; }
  .trial-name { flex-basis: 100%; }
  .trial > summary [data-label] { color: var(--text-muted); font-size: 0.72rem; }
  .trial > summary [data-label]::before { content: attr(data-label) " "; color: var(--text-faint); }
  .chat { padding: 0.8rem 0.6rem 0.2rem; }
  .msg-body { padding-left: 0; }
  .grader-grid { grid-template-columns: minmax(0, 1fr) repeat(var(--trials), 40px); gap: 0.5rem; }
  .grader-type { display: none; }
}
`;
