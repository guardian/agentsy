// Parses git diffs and compares a Reference diff with an Output diff. Pure, so both the browser pages and the
// HTML reporter use it.

// Each file in a git diff as { path, status, rows, ins, del, hunks, base }, where a row is
// { type: "hunk" | "ins" | "del" | "ctx" | "note", text, o?, n? } with its old and new line numbers
export function parseDiff(text) {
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
export function compareDiffs(refText, outputText) {
  const ref = parseDiff(refText), output = parseDiff(outputText);
  const paths = [...new Set([...ref, ...output].map((f) => f.path))];
  return paths.map((p) => compareFiles(ref.find((f) => f.path === p), output.find((f) => f.path === p)));
}
