// Renders a vally run as a static HTML page. Pure: it takes the run's data and returns the page as a string, which
// needs no JavaScript. Radio inputs and CSS :has() pick the task and views, and <details> collapses sections.

import { compareDiffs, parseDiff } from "../diff.js";
import { ICONS, credits, duration, num, pct, summarize } from "../format.js";

// Markup made by h() or raw(); h() escapes any other child as text
class Html {
  constructor(html) { this.html = html; }
}
const raw = (html) => new Html(html);
const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ESCAPES[c]);

export function h(tag, attrs = {}, ...kids) {
  const a = Object.entries(attrs).filter(([, v]) => v != null && v !== false)
    .map(([k, v]) => (v === true ? ` ${k}` : ` ${k}="${escape(v)}"`)).join("");
  if (tag === "input" || tag === "meta") return raw(`<${tag}${a}>`);
  const body = kids.flat(Infinity).filter((k) => k != null && k !== false && k !== "")
    .map((k) => (k instanceof Html ? k.html : escape(k))).join("");
  // The parser drops a newline straight after <pre>, so this one keeps any the text starts with
  return raw(`<${tag}${a}>${tag === "pre" ? "\n" : ""}${body}</${tag}>`);
}

const icon = (name) => h("svg", { viewBox: "0 0 24 24", class: "icon", "aria-hidden": "true" }, ICONS[name].map((d) => h("path", { d })));

const statusPill = (passed, label) => (passed
  ? h("span", { class: "pill green" }, icon("check"), label ?? "pass")
  : h("span", { class: "pill red" }, icon("x"), label ?? "fail"));

// e.g. 2026-12-02 13:21 UTC
const timestamp = (ts) => `${new Date(ts).toISOString().slice(0, 16).replace("T", " ")} UTC`;

// Just enough markdown for agent replies: fenced blocks, inline code, bold
function md(text) {
  return text.split(/```[^\n]*\n([\s\S]*?)```/).map((part, i) => (i % 2
    ? h("pre", {}, part.replace(/\n$/, ""))
    : part.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/).map((s, j) => (j % 2 === 0 ? s
      : s.startsWith("`") ? h("code", {}, s.slice(1, -1)) : h("b", {}, s.slice(2, -2))))));
}

function editDiff(oldStr = "", newStr = "") {
  return h("pre", {},
    oldStr.split("\n").map((l) => h("span", { class: "del" }, `- ${l}\n`)),
    newStr.split("\n").map((l) => h("span", { class: "ins" }, `+ ${l}\n`)));
}

function toolItem(c, ws) {
  const a = c.args ?? {};
  const rel = (p = "") => (ws && p.startsWith(`${ws}/`) ? p.slice(ws.length + 1) : p);
  const code = (s) => h("code", {}, s);
  let [iconName, title, body] = ["wrench", [`${c.name} `, code(summarize(a))], null];
  if (c.name === "bash") {
    [iconName, title, body] = ["terminal", a.description || "Ran terminal command",
      h("pre", {}, `$ ${(a.command ?? "").replace(/^cd \S+ && /, "")}`)];
  } else if (c.name === "view") {
    const range = a.view_range && `, lines ${a.view_range[0]}–${a.view_range[1] === -1 ? "end" : a.view_range[1]}`;
    [iconName, title] = ["file", ["Read ", code(rel(a.path)), range]];
  } else if (c.name === "glob") {
    [iconName, title] = ["search", ["Searched for files matching ", code(a.pattern)]];
  } else if (c.name === "edit") {
    [iconName, title, body] = ["pencil", ["Edited ", code(rel(a.path))], editDiff(a.old_str, a.new_str)];
  } else if (c.name === "skill") {
    [iconName, title] = ["book", ["Loaded skill ", code(a.skill)]];
  }
  const out = c.output ?? "";
  const fail = c.success === false && h("span", { class: "fail", title: "tool call failed" }, icon("x"));
  const brief = a.command ? a.command.replace(/^cd \S+ && /, "") : rel(summarize(a));
  return h("div", { class: "tool-call" },
    h("div", { class: "tool-line" }, icon(iconName), h("span", {}, title), fail),
    h("div", { class: "tool-compact" }, h("div", { class: "tool-line" }, h("b", {}, c.name), fail), h("code", { class: "brief" }, brief)),
    body && h("div", { class: "tool-body" }, body),
    out && h("details", {}, h("summary", {}, "Output"), h("pre", {}, out.length > 6000 ? `${out.slice(0, 6000)}\n…` : out)));
}

function chatItem(e, ws) {
  switch (e.kind) {
    case "user": return h("div", { class: "msg-user" }, e.text);
    case "thinking": return h("div", { class: "thinking" }, icon("lightbulb"), h("span", {}, md(e.text)));
    case "assistant": return h("div", { class: "msg-text" }, md(e.text));
    case "context": return h("details", { class: "context" },
      h("summary", {}, icon("book"), `Skill context: ${e.name ?? /name="([^"]+)"/.exec(e.text)?.[1] ?? "skill"}`),
      h("pre", {}, e.text));
    default: return toolItem(e, ws);
  }
}

const diffStat = (ins, del) => [h("span", { class: "green" }, `+${ins}`), " ", h("span", { class: "red" }, `−${del}`)];

function diffPanel(f) {
  const tone = ["new", "Output only"].includes(f.status) ? "green" : ["deleted", "Reference only"].includes(f.status) ? "red" : "";
  return h("details", { class: "file", open: true },
    h("summary", { class: "file-head" }, icon("chevronDown"), h("span", { class: "file-path" }, f.path),
      f.status && h("span", { class: `pill ${tone}` }, f.status),
      h("span", { class: "file-stat" }, diffStat(f.ins, f.del))),
    h("div", { class: "file-body" }, f.rows.length
      ? h("table", { class: "diff" }, h("tbody", {}, f.rows.map((r) =>
          h("tr", { class: r.type }, h("td", { class: "ln" }, r.o), h("td", { class: "ln" }, r.n), h("td", { class: "code" }, r.text)))))
      : h("p", { class: "empty" }, "No textual changes.")));
}

const NO_DIFF = "No diff recorded: the run stopped before its diff graders.";

function filesBlock(files) {
  const sum = (k) => files.reduce((a, f) => a + f[k], 0);
  return h("div", {},
    h("div", { class: "diff-totals" }, `${files.length} file${files.length === 1 ? "" : "s"} changed `, files.length > 0 && diffStat(sum("ins"), sum("del"))),
    files.length ? h("div", { class: "files" }, files.map(diffPanel)) : h("p", { class: "empty" }, "No files changed."));
}

const diffBlock = (text) => (text == null ? h("p", { class: "empty" }, NO_DIFF) : filesBlock(parseDiff(text)));
const unifiedBlock = (refText, outputText) =>
  (outputText == null ? h("p", { class: "empty" }, NO_DIFF) : filesBlock(compareDiffs(refText, outputText)));

const column = (head, body) => h("div", { class: "traj-col" }, h("div", { class: "traj-head" }, head), body);

// A radio group of labelled options ({ id, text, checked }), styled as tabs or buttons. The ids are the report's own,
// as the stylesheet selects on them.
const radios = (name, options) => options.map((o) => [
  h("input", { type: "radio", class: "state", name, id: o.id, checked: o.checked }),
  h("label", { for: o.id, title: o.title }, o.text),
]);

const toggle = (label, name, options) =>
  h("span", { class: "toggle", role: "radiogroup", "aria-label": label }, radios(name, options));

function section(title, tools, ...body) {
  return h("details", { class: "section", open: true },
    h("summary", {}, h("h2", {}, icon("chevronDown"), title)),
    tools && h("div", { class: "section-tools" }, tools),
    body);
}

// --- The run's data -------------------------------------------------------------------------------------------------

const passed = (t) => t.status === "passed";
export const taskKey = (evalName, stimulus) => `${evalName}\u0000${stimulus}`;

// Each eval stimulus's trials, as tasks in plan order and then any others in the order their first trial finished
function tasksOf(trials, plannedOrder) {
  const byKey = Map.groupBy(trials, (t) => taskKey(t.evalName, t.stimulus));
  const rank = (key) => (plannedOrder.includes(key) ? plannedOrder.indexOf(key) : plannedOrder.length);
  const evals = new Set(trials.map((t) => t.evalName));
  return [...byKey].sort(([a], [b]) => rank(a) - rank(b)).map(([key, ts], i) => ({
    key,
    id: `t${i}`,
    title: evals.size > 1 ? `${ts[0].evalName} · ${ts[0].stimulus}` : ts[0].stimulus,
    trials: ts.sort((a, b) => String(a.model).localeCompare(String(b.model)) || a.trialIndex - b.trialIndex),
  }));
}

// A trial's status, with its run number and model when its task has more than one of either
function trialLabel(task, t) {
  const many = (get) => new Set(task.trials.map(get)).size > 1;
  return [
    many((x) => x.trialIndex) && h("span", { class: "muted" }, `run ${t.trialIndex + 1}`),
    many((x) => x.model) && h("span", { class: "muted" }, t.model),
    statusPill(passed(t), t.status),
  ];
}

function title(heading, scope, trials) {
  const byTask = Map.groupBy(trials, (t) => taskKey(t.evalName, t.stimulus));
  const succeeded = [...byTask.values()].filter((ts) => ts.every(passed)).length;
  const started = trials.map((t) => t.startedAt).filter(Boolean).sort()[0];
  return h("div", { class: "title", "data-scope": scope },
    h("h1", {}, heading),
    statusPill(byTask.size > 0 && succeeded === byTask.size, `${succeeded}/${byTask.size} passed`),
    h("span", { class: "muted" }, [...new Set(trials.map((t) => t.model).filter(Boolean))].join(", ")),
    started && h("span", { class: "faint" }, timestamp(started)));
}

function resultsSection(tasks, reference) {
  return section("Result",
    toggle("Result view", "result-view", [
      { id: "result-side-by-side", text: "Side by side", checked: true },
      { id: "result-unified", text: "Unified" },
    ]),
    tasks.map((task) => {
      const ref = reference(task);
      return h("section", { class: "task", "data-scope": task.scope },
        tasks.length > 1 && h("div", { class: "task-head" }, h("h3", {}, task.title)),
        task.trials.map((t) => [
          h("div", { class: `${ref != null ? "traj" : "traj single"} side-by-side` },
            ref != null && column("Reference", diffBlock(ref)),
            column(["Output", trialLabel(task, t)], diffBlock(t.diff))),
          h("div", { class: "traj single unified-view" },
            column(["Reference → Output", trialLabel(task, t), h("span", { class: "faint" }, "− Reference only, + Output only")],
              ref != null ? unifiedBlock(ref, t.diff) : h("p", { class: "empty" }, "No reference to compare with."))),
        ]));
    }));
}

// A grader's results across a task's trials
function graderCell(results) {
  if (!results.length) return h("td", { class: "faint" }, "—");
  const ok = results.filter((r) => r.passed).length;
  const label = results.length === 1 ? null : `${ok}/${results.length}`;
  const pill = ok === results.length ? statusPill(true, label)
    : ok === 0 ? statusPill(false, label)
    : h("span", { class: "pill yellow" }, label);
  const failing = results.find((r) => !r.passed);
  return h("td", {}, pill, failing && h("span", { class: "feedback" }, failing.feedback));
}

// An LLM judge's verdict on each of a task's trials: its score and summary, and each criterion's score and reasoning
function judgeCell(results) {
  return h("td", {}, results.map((r) => h("div", { class: "verdict" },
    statusPill(r.passed, pct(r.score)),
    h("span", { class: "feedback" }, r.feedback),
    r.criteria.length > 0 && h("details", { class: "criteria" }, h("summary", {}, "Criteria"),
      h("ul", {}, r.criteria.map((c) => h("li", {}, h("b", {}, c.score), " ", c.text, h("span", { class: "feedback" }, c.reasoning))))))));
}

// A grader's name, flagged when its verdict doesn't count towards the trial's status
const graderLabel = (name, results) => h("td", {}, name,
  results.some((r) => r.advisory) && [" ", h("span", { class: "pill zinc", title: "Doesn't count towards the trial's status" }, "advisory")]);

function traceColumn(task, t) {
  const items = [...t.conversation, ...(t.error ? [{ kind: "assistant", text: `Error: ${t.error}` }] : [])];
  const calls = items.filter((e) => e.kind === "tool").length;
  return column([h("span", {}, "Trace"), trialLabel(task, t), h("span", { class: "faint" }, `${calls} tool calls · ${duration(t.durationMs)}`)],
    items.length ? h("div", { class: "chat" }, items.map((e) => chatItem(e, t.workDir))) : h("p", { class: "empty" }, "No activity recorded."));
}

function taskSection(task) {
  const names = [...new Set(task.trials.flatMap((t) => t.graders.map((g) => g.name)))];
  const rate = task.trials.filter(passed).length / task.trials.length;
  return h("section", { class: "task", "data-scope": task.scope },
    h("div", { class: "task-head" },
      h("h3", {}, task.title),
      h("span", { class: `rates ${rate === 1 ? "green" : rate === 0 ? "red" : ""}` }, pct(rate))),
    names.length > 0 && h("div", { class: "table-wrap" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, "Grader"), h("th", { style: "width:40%" }, "Result"))),
      h("tbody", {}, names.map((name) => {
        const results = task.trials.flatMap((t) => t.graders.filter((g) => g.name === name));
        return h("tr", {}, graderLabel(name, results), results.some((r) => r.criteria) ? judgeCell(results) : graderCell(results));
      })))),
    task.trials.map((t) => h("div", { class: "traj single" }, traceColumn(task, t))));
}

// With every task shown, the duration is the run's wall-clock time, as trials run in parallel
function usageTable(scope, trials, wallMs) {
  const sum = (get) => trials.reduce((n, t) => n + (get(t) ?? 0), 0);
  const rows = [
    ["Duration", wallMs || sum((t) => t.durationMs), duration],
    ["Turns", sum((t) => t.usage.turns)],
    ["Tool calls", sum((t) => t.usage.toolCalls)],
    ["Input tokens", sum((t) => t.usage.inputTokens)],
    ["Output tokens", sum((t) => t.usage.outputTokens)],
    ["AI Credits", trials.some((t) => t.usage.aiCredits != null) ? sum((t) => t.usage.aiCredits) : undefined, credits],
  ];
  return h("div", { class: "table-wrap", "data-scope": scope }, h("table", {},
    h("thead", {}, h("tr", {}, h("th", {}, "Metric"), h("th", { class: "num" }, "Value"))),
    h("tbody", {}, rows.map(([label, v, fmt = num]) => h("tr", {}, h("td", {}, label), h("td", { class: "num" }, v == null ? "—" : fmt(v)))))));
}

// Hides what a scope leaves out: each scoped element lists the scopes that show it
const scopeRules = (scopes) => scopes
  .map((s) => `main:has(#scope-${s}:checked) [data-scope]:not([data-scope~="${s}"]) { display: none; }`).join("\n");

/**
 * The run's report page.
 * @param run.trials the run's trials, from toTrial()
 * @param run.plannedOrder taskKey()s in the order the run planned them
 * @param run.references a task's taskKey() -> its reference diff, the real commit's
 * @param run.descriptions eval name -> its description
 * @param run.wallMs the run's wall-clock time
 * @param run.status "completed", "failed" or "cancelled"
 * @param run.homeHref link to the evals index
 * @param run.css the stylesheet, inlined so the page stands alone
 */
export function renderReport({
  trials, plannedOrder = [], references = new Map(), descriptions = new Map(), wallMs, status = "completed",
  runId, version, homeHref, css = "",
}) {
  const tasks = tasksOf(trials, plannedOrder);
  const scoped = tasks.length > 1;
  // With one task, nothing is scoped; otherwise the first task shows until another is picked, as on the waza page
  for (const t of tasks) t.scope = scoped ? `all ${t.id}` : null;
  const scopes = scoped ? [...tasks.map((t) => t.id), "all"] : [];
  const evals = [...new Set(trials.map((t) => t.evalName))];
  const name = evals.join(", ") || "vally run";
  const description = evals.length === 1 ? descriptions.get(evals[0]) : null;

  const notice = [
    status !== "completed" && `The run ${status}, so this report may be missing trials.`,
    trials.length === 0 && "No trials ran.",
  ].filter(Boolean);

  const page = h("html", { lang: "en" },
    h("head", {},
      h("meta", { charset: "utf-8" }),
      h("meta", { name: "viewport", content: "width=device-width, initial-scale=1" }),
      h("title", {}, `vally — ${name}`),
      h("style", {}, raw(`${css}\n${scopeRules(scopes)}`))),
    h("body", {},
      h("header", {}, h("a", { class: "brand", href: homeHref }, icon("activity"), h("b", {}, "vally"), h("span", {}, "skill diff"))),
      h("main", {},
        title(name, scoped ? "all" : null, trials),
        scoped && tasks.map((t) => title(t.title, t.id, t.trials)),
        description && h("p", { class: "description muted small" }, description),
        scoped && h("nav", { class: "task-tabs", "aria-label": "Task" }, radios("scope", [
          ...tasks.map((t, i) => ({ id: `scope-${t.id}`, text: t.title, title: t.title, checked: i === 0 })),
          { id: "scope-all", text: `All tasks (${tasks.length})` },
        ])),
        notice.map((n) => h("div", { class: "notice" }, n)),
        tasks.length > 0 && [
          resultsSection(tasks, (task) => references.get(task.key)),
          section("Tasks",
            toggle("Trajectory view", "trace-view", [
              { id: "trace-conversation", text: "Conversation", checked: true },
              { id: "trace-tools", text: "Tool calls" },
            ]),
            tasks.map(taskSection)),
          section("Usage", null,
            usageTable(scoped ? "all" : null, trials, wallMs),
            scoped && tasks.map((t) => usageTable(t.id, t.trials))),
        ],
        h("footer", {}, [version && `vally ${version}`, runId && `run ${runId}`].filter(Boolean).join(" · ")))));
  return `<!doctype html>\n${page.html}\n`;
}
