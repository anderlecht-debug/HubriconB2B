/**
 * How an answer is written for a client's AI to read and pass on: short markdown, every figure
 * with its source. The text is the whole answer (lib/mcp/protocol.js toolResult): a block shows
 * fewer rows by asking for fewer, never by leaving them in structured data a reader may not get.
 */
import { maskDigits } from "../bank.js";

export const dollars = (cents) => Math.round(cents) / 100;

/** $1,234 for whole dollars and anything from $100, $12.50 below: how /start prints money. */
export function usd(v) {
  if (v == null || !Number.isFinite(Number(v))) return "—";
  const x = Number(v);
  const sign = x < 0 ? "−" : "";
  const a = Math.abs(x);
  return Number.isInteger(a) || a >= 100
    ? `${sign}$${Math.round(a).toLocaleString("en-US")}`
    : `${sign}$${a.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** 2026-11-30 -> Nov 30, 2026 (long: November 30, 2026). A date only, read in UTC so it never shifts a day. */
export function day(iso, long = false) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ""));
  if (!m) return "—";
  return `${(long ? LONG : MONTHS)[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
}

/** "lines 4, 9, 12 and 30 more": the file's own line numbers, so the owner can find each row. */
export function lines(list, max = 8) {
  const xs = [...new Set(list ?? [])].sort((a, b) => a - b);
  if (!xs.length) return "";
  const shown = xs.slice(0, max).join(", ");
  return `line${xs.length === 1 ? "" : "s"} ${shown}${xs.length > max ? ` and ${xs.length - max} more` : ""}`;
}

const cell = (v) => String(v ?? "").replace(/\|/g, "/").replace(/\s+/g, " ").trim() || " ";

/** A markdown table of every row, or of at most `max` with `more(n)` saying how to see the n left out. */
export function table(head, rows, max = Infinity, more = (n) => `${n} more not shown.`) {
  if (!rows.length) return "";
  const out = [`| ${head.map(cell).join(" | ")} |`, `|${head.map(() => "---").join("|")}|`];
  for (const r of rows.slice(0, max)) out.push(`| ${r.map(cell).join(" | ")} |`);
  if (rows.length > max) out.push("", more(rows.length - max));
  return out.join("\n");
}

/** At most `n` of a list, and how many were left out: { shown, more }. */
export const firstOf = (list, n) => ({ shown: list.slice(0, n), more: Math.max(0, list.length - n) });

/** Joins the parts of an answer, leaving out the empty ones. */
export const join = (...parts) => parts.flat().filter((p) => p != null && String(p).trim() !== "").join("\n\n");

/**
 * A last pass over everything an answer read from a file says: a run of 6 or more digits, or a
 * grouped card or account number, is cut to its last 4 (lib/bank.js maskDigits). The reader skips
 * the account column already; this catches a number written into a description.
 */
export function masked(value) {
  if (typeof value === "string") return maskDigits(value);
  if (Array.isArray(value)) return value.map(masked);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, masked(v)]));
  return value;
}

/**
 * /start's sentences speak to someone typing into the page. Here the numbers come from the
 * owner's file or from their AI, so the few that say "typed" say "given" instead.
 */
const REWORDS = [
  [/Type parts and labor to count what you keep/g, "Give parts_and_labor_share to count what you keep"],
  [/the counts you typed/g, "the counts given"],
  [/the jobs you typed/g, "the jobs given"],
];
export function reworded(value) {
  if (typeof value === "string") return REWORDS.reduce((s, [re, to]) => s.replace(re, to), value);
  if (Array.isArray(value)) return value.map(reworded);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, reworded(v)]));
  return value;
}
