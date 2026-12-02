// Presentation for each eval's waza-results.html, which reads waza's <model>.json and builds the page from these.
// vally runs have a static report.html instead, written by the HTML reporter in reporter/.

import { parseDiff, compareDiffs } from "./diff.js";
import { ICONS, summarize, pct, num, duration } from "./format.js";

export { credits, duration } from "./format.js";

export const $ = (s) => document.querySelector(s);

// Children are appended as text nodes, never parsed as HTML
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "style") el.style.cssText = v;
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid != null && kid !== false && kid !== "") el.append(kid instanceof Node ? kid : String(kid));
  }
  return el;
}

export function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon");
  for (const d of ICONS[name]) {
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
}

export const ago = (ts) => {
  const mins = Math.round((Date.now() - new Date(ts)) / 60000);
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  const days = Math.round(hrs / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
};

export function statusPill(passed, label) {
  return passed
    ? h("span", { class: "pill green" }, icon("check"), label ?? "pass")
    : h("span", { class: "pill red" }, icon("x"), label ?? "fail");
}

// Kept across re-renders, so switching results doesn't reopen sections
const collapsed = new Set();

export function section(title, extras, ...body) {
  const content = h("div", {}, body);
  const btn = h("button", { type: "button", class: "collapse", "aria-expanded": String(!collapsed.has(title)) }, icon("chevronDown"), title);
  content.hidden = collapsed.has(title);
  btn.addEventListener("click", () => {
    const open = content.hidden;
    content.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    if (open) collapsed.delete(title); else collapsed.add(title);
  });
  return [h("h2", {}, btn, extras), content];
}

// A conversation item is { kind: "user" | "thinking" | "assistant" | "context", text, name? }, or a tool call
// { kind: "tool", name, args, output, success }. A grader pattern { name, tool, cmd } highlights the tool calls it matches.

// Just enough markdown for agent replies: fenced blocks, inline code, bold
function md(text) {
  return text.split(/```[^\n]*\n([\s\S]*?)```/).map((part, i) => (i % 2
    ? h("pre", {}, part.replace(/\n$/, ""))
    : part.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/).map((s, j) => (j % 2 === 0 ? s
      : s.startsWith("`") ? h("code", {}, s.slice(1, -1)) : h("b", {}, s.slice(2, -2))))));
}

function diff(oldStr = "", newStr = "") {
  return h("pre", {},
    oldStr.split("\n").map((l) => h("span", { class: "del" }, `- ${l}\n`)),
    newStr.split("\n").map((l) => h("span", { class: "ins" }, `+ ${l}\n`)));
}

function toolItem(c, patterns, ws) {
  const a = c.args ?? {};
  const rel = (p = "") => (ws && p.startsWith(`${ws}/`) ? p.slice(ws.length + 1) : p);
  const code = (s) => h("code", {}, s);
  const hits = [...new Set(patterns
    .filter((p) => p.tool.test(c.name) && (!p.cmd || p.cmd.test(a.command ?? "")))
    .map((p) => p.name))];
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
    [iconName, title, body] = ["pencil", ["Edited ", code(rel(a.path))], diff(a.old_str, a.new_str)];
  } else if (c.name === "skill") {
    [iconName, title] = ["book", ["Loaded skill ", code(a.skill)]];
  }
  const out = c.output ?? "";
  const chips = hits.map((n) => h("span", { class: "pill blue" }, n));
  const fail = c.success === false && h("span", { class: "fail", title: "tool call failed" }, icon("x"));
  const brief = a.command ? a.command.replace(/^cd \S+ && /, "") : rel(summarize(a));
  return h("div", { class: `tool-call${hits.length ? " hit" : ""}` },
    h("div", { class: "tool-line" }, icon(iconName), h("span", {}, title), chips, fail),
    h("div", { class: "tool-compact" },
      h("div", { class: "tool-line" }, h("b", {}, c.name), chips.map((n) => n.cloneNode(true)), fail && fail.cloneNode(true)),
      h("code", { class: "brief" }, brief)),
    body && h("div", { class: "tool-body" }, body),
    out && h("details", {}, h("summary", {}, "Output"), h("pre", {}, out.length > 6000 ? `${out.slice(0, 6000)}\n…` : out)));
}

function chatItem(e, patterns, ws) {
  switch (e.kind) {
    case "user": return h("div", { class: "msg-user" }, e.text);
    case "thinking": return h("div", { class: "thinking" }, icon("lightbulb"), h("span", {}, md(e.text)));
    case "assistant": return h("div", { class: "msg-text" }, md(e.text));
    case "context": return h("details", { class: "context" },
      h("summary", {}, icon("book"), `Skill context: ${e.name ?? /name="([^"]+)"/.exec(e.text)?.[1] ?? "skill"}`),
      h("pre", {}, e.text));
    default: return toolItem(e, patterns, ws);
  }
}

const diffStat = (ins, del) => [h("span", { class: "green" }, `+${ins}`), " ", h("span", { class: "red" }, `−${del}`)];

function diffPanel(f) {
  const body = h("div", { class: "file-body" }, f.rows.length
    ? h("table", { class: "diff" }, h("tbody", {}, f.rows.map((r) =>
        h("tr", { class: r.type }, h("td", { class: "ln" }, r.o), h("td", { class: "ln" }, r.n), h("td", { class: "code" }, r.text)))))
    : h("p", { class: "empty" }, "No textual changes."));
  const btn = h("button", { type: "button", class: "collapse", "aria-expanded": "true" }, icon("chevronDown"), h("span", { class: "file-path" }, f.path));
  btn.addEventListener("click", () => {
    body.hidden = !body.hidden;
    btn.setAttribute("aria-expanded", String(!body.hidden));
  });
  return h("div", { class: "file" },
    h("div", { class: "file-head" }, btn,
      f.status && h("span", { class: `pill ${["new", "Output only"].includes(f.status) ? "green" : ["deleted", "Reference only"].includes(f.status) ? "red" : ""}` }, f.status),
      h("span", { class: "file-stat" }, diffStat(f.ins, f.del))),
    body);
}

const NO_DIFF = "No diff recorded: the run stopped before its diff graders.";

// Files' totals and panels
function filesBlock(files) {
  const sum = (k) => files.reduce((a, f) => a + f[k], 0);
  return h("div", {},
    h("div", { class: "diff-totals" }, `${files.length} file${files.length === 1 ? "" : "s"} changed `, files.length > 0 && diffStat(sum("ins"), sum("del"))),
    files.length ? h("div", { class: "files" }, files.map(diffPanel)) : h("p", { class: "empty" }, "No files changed."));
}

const diffBlock = (text) => (text == null ? h("p", { class: "empty" }, NO_DIFF) : filesBlock(parseDiff(text)));

// Each file either diff changes, as its Reference version diffed against its Output version
const unifiedBlock = (refText, outputText) =>
  (outputText == null ? h("p", { class: "empty" }, NO_DIFF) : filesBlock(compareDiffs(refText, outputText)));

function resultColumn(head, diff) {
  return h("div", { class: "traj-col" }, h("div", { class: "traj-head" }, head), diff);
}

// Tabs that set a class on <main>, so the chosen tab survives switching results
function toggle(label, mainClass, [first, second]) {
  const buttons = [first, second].map((text, i) =>
    h("button", { type: "button", "aria-pressed": String($("main").classList.contains(mainClass) === (i === 1)) }, text));
  buttons.forEach((b, i) => b.addEventListener("click", () => {
    $("main").classList.toggle(mainClass, i === 1);
    for (const o of buttons) o.setAttribute("aria-pressed", String(o === b));
  }));
  return h("span", { class: "toggle", role: "group", "aria-label": label }, buttons);
}

const viewToggle = () => toggle("Trajectory view", "tools-only", ["Conversation", "Tool calls"]);

// Direct children of a directory, read from the http server's HTML directory listing
export async function listDir(dir) {
  const res = await fetch(encodeURI(dir), { cache: "no-store" });
  if (!res.ok) return [];
  const base = new URL(encodeURI(dir), location.href);
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  const names = [...doc.querySelectorAll("a[href]")]
    .map((a) => new URL(a.getAttribute("href"), base))
    .filter((u) => u.origin === base.origin && u.pathname.startsWith(base.pathname))
    .map((u) => decodeURIComponent(u.pathname.slice(base.pathname.length)))
    .filter((n) => n && !n.replace(/\/$/, "").includes("/"));
  return [...new Set(names)];
}

// A trace: the conversation of one run of a task, with its head (e.g. the run's status)
export function traceColumn(head, items, durationMs, workDir, patterns = []) {
  const calls = items.filter((e) => e.kind === "tool").length;
  return h("div", { class: "traj-col" },
    h("div", { class: "traj-head" }, head, h("span", { class: "faint" }, `${calls} tool calls · ${duration(durationMs)}`)),
    items.length
      ? h("div", { class: "chat" }, items.map((e) => chatItem(e, patterns, workDir)))
      : h("p", { class: "empty" }, "No activity recorded."));
}

// A grader's results across a task's runs, each { passed, feedback }
function graderCell(results) {
  if (!results.length) return h("td", { class: "faint" }, "—");
  const passed = results.filter((v) => v.passed).length;
  const label = results.length === 1 ? null : `${passed}/${results.length}`;
  const pill = passed === results.length ? statusPill(true, label)
    : passed === 0 ? statusPill(false, label)
    : h("span", { class: "pill yellow" }, label);
  const failing = results.find((v) => !v.passed);
  return h("td", {}, pill, failing && h("span", { class: "feedback" }, failing.feedback));
}

// A task's pass rate, graders ({ name, notes, results }) and traces
export function taskSection({ title, id, rate, graders, traces }) {
  return h("section", { class: "task" },
    h("div", { class: "task-head" },
      h("h3", {}, title),
      h("span", { class: "faint small" }, id),
      h("span", { class: `rates ${rate === 1 ? "green" : rate === 0 ? "red" : ""}` }, pct(rate))),
    graders.length > 0 && h("div", { class: "table-wrap" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, "Grader"), h("th", { style: "width:40%" }, "Result"))),
      h("tbody", {}, graders.map((g) => h("tr", {}, h("td", {}, g.name, g.notes), graderCell(g.results)))))),
    traces.map((t) => h("div", { class: "traj single" }, t)));
}

export function renderTitle({ title, passed, label, model, timestamp, file }) {
  $("#title").replaceChildren(
    h("h1", {}, title), statusPill(passed, label),
    h("span", { class: "muted" }, model ?? ""),
    timestamp && h("span", { class: "faint", title: new Date(timestamp).toLocaleString() }, ago(timestamp)));
  $("#footer").replaceChildren(file);
}

// Task id -> fixtures/<id>/reference.diff, the real commit's diff
const references = new Map();

async function loadReferences() {
  for (const dir of (await listDir("fixtures/")).filter((n) => n.endsWith("/"))) {
    const res = await fetch(encodeURI(`fixtures/${dir}reference.diff`), { cache: "no-store" });
    if (res.ok) references.set(dir.slice(0, -1), await res.text());
  }
}

// The real commit and the agent's changes, both diffed from the starting commit. Each task is { id, title, outputs },
// with an output { label, diff } per run: label() makes the run's head, and diff is null when none was recorded.
export function renderResults(tasks) {
  $("#results").replaceChildren(...section("Result", toggle("Result view", "unified", ["Side by side", "Unified"]),
    tasks.map((t) => {
      const reference = references.get(t.id);
      return h("section", { class: "task" },
        tasks.length > 1 && h("div", { class: "task-head" }, h("h3", {}, t.title)),
        t.outputs.map((o) => [
          h("div", { class: `${reference != null ? "traj" : "traj single"} side-by-side` },
            reference != null && resultColumn("Reference", diffBlock(reference)),
            resultColumn(["Output", o.label()], diffBlock(o.diff))),
          h("div", { class: "traj single unified-view" },
            resultColumn(["Reference → Output", o.label(), h("span", { class: "faint" }, "− Reference only, + Output only")],
              reference != null ? unifiedBlock(reference, o.diff) : h("p", { class: "empty" }, "No reference to compare with."))),
        ]));
    })));
}

export function renderTasks(sections) {
  $("#tasks").replaceChildren(...section("Tasks", viewToggle(), sections));
}

// Rows of [label, value, format], with value null when it's unavailable
export function renderUsage(metrics) {
  const rows = metrics.map(([label, v, fmt = num]) =>
    h("tr", {}, h("td", {}, label), h("td", { class: "num" }, v == null ? "—" : fmt(v))));
  $("#usage").replaceChildren(...section("Usage", null,
    h("div", { class: "table-wrap" }, h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, "Metric"), h("th", { class: "num" }, "Value"))),
      h("tbody", {}, rows)))));
}

// Id of the task the page shows, or ALL; kept when switching results
export const ALL = "all";
let shownTask = new URLSearchParams(location.search).get("task");
// Re-renders the loaded result, when switching task
let rerender = () => {};

function setQuery(key, value) {
  const q = new URLSearchParams(location.search);
  q.set(key, value);
  history.replaceState(null, "", `?${q}`);
}

// Tabs for the tasks ({ id, label }) when there's more than one; returns the id of the task to show, or ALL
export function taskTabs(tasks) {
  if (shownTask !== ALL && !tasks.some((t) => t.id === shownTask)) shownTask = tasks[0]?.id ?? ALL;
  const tabs = $("#task-tabs");
  tabs.hidden = tasks.length < 2;
  const tab = (id, label, title) => {
    const b = h("button", { type: "button", title, "aria-pressed": String(id === shownTask) }, label);
    b.addEventListener("click", () => {
      shownTask = id;
      setQuery("task", id);
      rerender();
    });
    return b;
  };
  tabs.replaceChildren(...tasks.map((t) => tab(t.id, t.label, t.id)), tab(ALL, `All tasks (${tasks.length})`));
  return shownTask;
}

// Runs the page: listResults() lists its result files newest first, load(file) reads one, render(result, file) shows
// it, and emptyNotice says what to do when there are none
export function startPage({ listResults, load, render, emptyNotice }) {
  async function show(file) {
    const result = await load(file);
    rerender = () => render(result, file);
    rerender();
  }

  // Re-reads results/ so runs that finish after the page loaded appear in the picker
  async function refreshResults() {
    const select = $("#file");
    const files = await listResults();
    if (files.join() === [...select.options].map((o) => o.value).join()) return;
    const current = select.value;
    select.replaceChildren(...files.map((f) => h("option", { value: f }, f)));
    if (current) {
      select.value = current;
    } else if (files.length) {
      const wanted = new URLSearchParams(location.search).get("file");
      if (files.includes(wanted)) select.value = wanted;
      await show(select.value);
    }
  }

  async function init() {
    $("#logo").replaceChildren(icon("activity"));
    await loadReferences();
    const select = $("#file");
    select.addEventListener("change", () => {
      setQuery("file", select.value);
      show(select.value);
    });
    await refreshResults();
    if (!select.options.length) {
      $("#notice").replaceChildren(h("div", { class: "notice" }, emptyNotice));
    }
    setInterval(() => refreshResults().catch(() => {}), 3000);
  }

  init().catch((e) => $("#notice").replaceChildren(h("div", { class: "notice" }, String(e))));
}
