// Pure presentation helpers shared by results-view.js and the HTML reporter

// Lucide icons
export const ICONS = {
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

export const pct = (x) => (x == null ? "—" : `${Math.round(x * 100)}%`);
export const num = (n) => (n == null ? "—" : n >= 1000 ? `${(n / 1000).toFixed(1)}K` : `${Math.round(n)}`);
export const credits = (n) => (n == null ? "—" : n.toFixed(2));
export const duration = (ms) => {
  if (ms == null) return "—";
  const s = Math.round(ms / 1000);
  return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
};

// The gist of a tool call's arguments
export function summarize(args = {}) {
  for (const k of ["command", "skill", "path", "pattern", "query", "description"]) if (args[k]) return args[k];
  return Object.entries(args).filter(([, v]) => v !== "" && v != null)
    .map(([k, v]) => `${k}=${typeof v === "string" ? v : JSON.stringify(v)}`).join(" ");
}
