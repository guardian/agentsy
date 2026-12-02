// Presentation shared by each eval's results pages: results.html reads vally's results.jsonl, and
// waza-results.html waza's <model>.json. Each reads its own format and builds the page from these.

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

// Lucide icons
const ICONS = {
  activity: ["M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"],
  check: ["M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20", "m9 12 2 2 4-4"],
  x: ["M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20", "m15 9-6 6", "m9 9 6 6"],
  minus: ["M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20", "M8 12h8"],
  trendUp: ["M16 7h6v6", "m22 7-8.5 8.5-5-5L2 17"],
  trendDown: ["M16 17h6v-6", "m22 17-8.5-8.5-5 5L2 7"],
  zap: ["M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"],
  circle: ["M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20"],
  arrowRight: ["M5 12h14", "m12 5 7 7-7 7"],
  terminal: ["m4 17 6-6-6-6", "M12 19h8"],
  file: ["M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z", "M14 2v4a2 2 0 0 0 2 2h4", "M10 9H8", "M16 13H8", "M16 17H8"],
  search: ["M11 3a8 8 0 1 0 0 16 8 8 0 1 0 0-16", "m21 21-4.3-4.3"],
  pencil: ["M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z", "m15 5 4 4"],
  book: ["M12 7v14", "M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"],
  wrench: ["M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"],
  lightbulb: ["M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5", "M9 18h6", "M10 22h4"],
  chevronDown: ["m6 9 6 6 6-6"],
};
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

export const pct = (x) => (x == null ? "—" : `${Math.round(x * 100)}%`);
export const num = (n) => (n == null ? "—" : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : `${Math.round(n)}`);
export const credits = (n) => (n == null ? "—" : n.toFixed(2));
export const duration = (ms) => {
  if (ms == null) return "—";
  const s = Math.round(ms / 1000);
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
};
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

function summarize(args = {}) {
  for (const k of ["command", "skill", "path", "pattern", "query", "description"]) if (args[k]) return args[k];
  return Object.entries(args).filter(([, v]) => v !== "" && v != null)
    .map(([k, v]) => `${k}=${typeof v === "string" ? v : JSON.stringify(v)}`).join(" ");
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

function parseDiff(text) {
  return text.split(/^(?=diff --git )/m).filter(Boolean).map((chunk) => {
    const lines = chunk.replace(/\n$/, "").split("\n");
    const path = lines[0].match(/^diff --git a\/.* b\/(.*)$/)?.[1] ?? lines[0];
    const status = lines.find((l) => /^(new|deleted) file mode/.test(l))?.split(" ")[0]
      ?? lines.find((l) => l.startsWith("rename from "))?.replace("rename from ", "renamed from ");
    const rows = [];
    // Each hunk replaces base lines [start, start + len) with its lines; base holds the base lines the diff shows
    const hunks = [], base = new Map();
    let o = 0, n = 0, ins = 0, del = 0;
    for (const l of lines) {
      const m = l.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,\d+)? @@/);
      if (m) {
        o = +m[1]; n = +m[3];
        const len = +(m[2] ?? 1);
        // A hunk with no base lines inserts after line o
        hunks.push({ start: len ? o : o + 1, len, lines: [] });
        rows.push({ type: "hunk", text: l });
      }
      else if (!rows.length) continue;
      else if (l.startsWith("+")) { ins++; hunks.at(-1).lines.push(l.slice(1)); rows.push({ type: "ins", n: n++, text: l }); }
      else if (l.startsWith("-")) { del++; base.set(o, l.slice(1)); rows.push({ type: "del", o: o++, text: l }); }
      else if (l.startsWith("\\")) rows.push({ type: "note", text: l });
      else { base.set(o, l.slice(1)); hunks.at(-1).lines.push(l.slice(1)); rows.push({ type: "ctx", o: o++, n: n++, text: l }); }
    }
    return { path, status, rows, ins, del, hunks, base };
  });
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

// Line diff of a against b as [type, text, index in a, index in b], from their longest common subsequence.
// Ignores whitespace like git diff -w, and leaves blank lines out.
function lineDiff(a, b) {
  const keep = (lines) => lines.map((l, i) => [l.replace(/\s+/g, ""), i]).filter(([k]) => k);
  const [ka, kb] = [keep(a), keep(b)];
  let p = 0, q = 0;
  while (p < ka.length && p < kb.length && ka[p][0] === kb[p][0]) p++;
  while (q < ka.length - p && q < kb.length - p && ka[ka.length - 1 - q][0] === kb[kb.length - 1 - q][0]) q++;
  const x = ka.slice(p, ka.length - q), y = kb.slice(p, kb.length - q);
  const w = y.length + 1;
  const lcs = new Int32Array((x.length + 1) * w);
  for (let i = x.length - 1; i >= 0; i--) {
    for (let j = y.length - 1; j >= 0; j--) {
      lcs[i * w + j] = x[i][0] === y[j][0] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
    }
  }
  // Unchanged lines show Output's text
  const ctx = ([, i], [, j]) => ["ctx", b[j], i, j];
  const ops = ka.slice(0, p).map((e, k) => ctx(e, kb[k]));
  let i = 0, j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i][0] === y[j][0]) ops.push(ctx(x[i++], y[j++]));
    else if (i < x.length && (j === y.length || lcs[(i + 1) * w + j] >= lcs[i * w + j + 1])) { const [, ai] = x[i++]; ops.push(["del", a[ai], ai, null]); }
    else { const [, bj] = y[j++]; ops.push(["ins", b[bj], null, bj]); }
  }
  return ops.concat(ka.slice(ka.length - q).map((e, k) => ctx(e, kb[kb.length - q + k])));
}

// Diff of a file's version in Reference (a) against Output (b), from their diffs. Both start from the
// same commit, so only the base lines either diff touches can differ; the rest are the same and unknown.
function compareFiles(a, b) {
  const base = new Map([...(a?.base ?? []), ...(b?.base ?? [])]);
  const ranges = [a, b].flatMap((f) => f?.hunks ?? []).map((x) => [x.start, x.start + x.len]).sort((x, y) => x[0] - y[0]);
  const merged = [];
  for (const [s, e] of ranges) {
    const last = merged.at(-1);
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  // A side's lines for base lines [s, e), and how many lines its hunks there add
  const side = (f, s, e) => {
    const out = [];
    let pos = s, grew = 0;
    for (const x of (f?.hunks ?? []).filter((x) => x.start >= s && x.start + x.len <= e)) {
      while (pos < x.start) out.push(base.get(pos++) ?? "");
      out.push(...x.lines);
      pos = x.start + x.len;
      grew += x.lines.length - x.len;
    }
    while (pos < e) out.push(base.get(pos++) ?? "");
    return [out, grew];
  };
  const rows = [];
  let offA = 0, offB = 0, ins = 0, del = 0;
  for (const [s, e] of merged) {
    const [x, growA] = side(a, s, e), [y, growB] = side(b, s, e);
    const o = s + offA, n = s + offB;
    const ops = lineDiff(x, y).map(([type, text, i, j]) => ({
      type, text: `${{ ctx: " ", del: "-", ins: "+" }[type]}${text}`,
      o: i == null ? null : o + i, n: j == null ? null : n + j,
    }));
    // Changes with 3 lines of context, as in git diff
    const shown = ops.map((op, i) => ops.slice(Math.max(0, i - 3), i + 4).some((c) => c.type !== "ctx"));
    ops.forEach((op, i) => {
      if (!shown[i]) return;
      if (!shown[i - 1]) {
        const end = shown.indexOf(false, i), hunk = ops.slice(i, end === -1 ? ops.length : end);
        const count = (k) => hunk.filter((c) => c[k] != null).length;
        rows.push({ type: "hunk", text: `@@ -${op.o ?? hunk.find((c) => c.o != null)?.o ?? o},${count("o")} +${op.n ?? hunk.find((c) => c.n != null)?.n ?? n},${count("n")} @@` });
      }
      if (op.type === "ins") ins++;
      if (op.type === "del") del++;
      rows.push(op);
    });
    offA += growA;
    offB += growB;
  }
  const status = !a ? "Output only" : !b ? "Reference only" : null;
  return { path: (a ?? b).path, status, rows, ins, del };
}

// Each file either diff changes, as its Reference version diffed against its Output version
function unifiedBlock(refText, outputText) {
  if (outputText == null) return h("p", { class: "empty" }, NO_DIFF);
  const ref = parseDiff(refText), output = parseDiff(outputText);
  const paths = [...new Set([...ref, ...output].map((f) => f.path))];
  return filesBlock(paths.map((p) => compareFiles(ref.find((f) => f.path === p), output.find((f) => f.path === p))));
}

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
