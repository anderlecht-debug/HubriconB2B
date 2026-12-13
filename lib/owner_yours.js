/**
 * Yours (docs/build/SPEC.md section 10, the three tabs of 2026-12-12; docs/build/OWN.md): everything the owner built
 * with their own AI, each in the owner's own words, with what it shows on their latest files and "Take it out"; three
 * questions to try next, written from the owner's own top items, to paste into their AI; and whether their AI is
 * connected, and when it was last used (from the connector's request log, which keeps the time and the tool, never
 * what was asked).
 *
 *   yoursView({ own, inputs, asOf, llm, timeZone })  -> { lists, tryNext, ai, from }
 *   tryNext(rows, asOf)                               -> three questions, in the owner's items
 *   aiView(llm, { timeZone })                         -> { on, used, said }
 *   dropOwn(list, name)                               -> { list, gone } or { say }
 *
 * Pure: no clock, no storage. A list only shows: it sends nothing, seals nothing and charges nothing (lib/own.js).
 */
import { MEASURES, ownResult, ownSaid } from "./own.js";

const DAY = 86400000;
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDay = (iso) => `${SHORT[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
const dayNo = (iso) => Math.floor(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY);
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

/** "Fryer oil, 35 lb jug" as an owner says it: "fryer oil". A word in capitals ("BBQ sauce") keeps them. */
export function itemWords(what = "") {
  const s = String(what).split(",")[0].trim();
  return /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
}

/**
 * Three questions to try in their own AI, each one the connector can turn into a list of theirs (lib/own.js MEASURES):
 * who stopped buying their most-bought item, who is spending less than usual, and when their second item slows down.
 * Written from the items most of their customers buy, so the first thing they paste is about their own business.
 */
export function tryNext(rows = [], asOf = null) {
  const end = asOf ? dayNo(asOf) : null;
  const items = new Map();
  for (const r of rows) {
    if (!r.who || !r.when || (end != null && dayNo(r.when) > end)) continue;
    const code = r.code ?? r.what;
    if (!code) continue;
    const it = items.get(code) ?? { what: r.what ?? code, days: new Map() };
    const d = it.days.get(r.who) ?? new Set();
    d.add(r.when);
    it.days.set(r.who, d);
    items.set(code, it);
  }
  // the items most customers buy again and again: three orders of it or more
  const ranked = [...items.values()].map((it) => ({ what: it.what, regulars: [...it.days.values()].filter((d) => d.size >= 3).length }))
    .filter((it) => it.regulars > 0).sort((a, b) => b.regulars - a.regulars || a.what.localeCompare(b.what));
  const [a, b] = ranked.map((it) => itemWords(it.what));
  return [
    a ? `Who usually buys ${a} and hasn't in the last month?` : "Who hasn't ordered in the last two weeks?",
    "Every Monday, show me who is spending less than usual.",
    b ? `Tell me when sales of ${b} slow down.` : "Who takes the longest to pay me?",
  ];
}

/** The connector's tools in the owner's words, for "last used". A tool not named here is said by its time alone. */
const TOOL_WORDS = {
  slipping_accounts: "it asked who is slipping", account_rhythm: "it read one customer's orders", stale_prices: "it asked about prices left behind",
  todays_orders: "it read today's orders", this_week: "it read your week", make_my_own: "it built one of yours", my_own: "it read yours", drop_my_own: "it took one of yours out",
};

/** When something happened, as the owner reads a clock: "Dec 10 at 9:14 AM". */
function when(iso, timeZone = "America/Chicago") {
  try {
    const p = new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).formatToParts(new Date(iso));
    const v = (t) => p.find((x) => x.type === t)?.value ?? "";
    return `${v("month")} ${v("day")} at ${v("hour")}:${v("minute")} ${v("dayPeriod")}`;
  } catch { return shortDay(iso); }
}

/**
 * The connection as the owner reads it. llm is the store's llmState: null (no key ever made), { on: false } (turned
 * off), or { on: true, made, since, last: { at, tool } } (since: the first question asked with the key).
 */
export function aiView(llm, { timeZone } = {}) {
  if (!llm?.on) return { on: false, used: false, said: "Not connected yet." };
  if (!llm.last) return { on: true, used: false, said: "Your key is made. Your AI hasn't used it yet." };
  const did = TOOL_WORDS[llm.last.tool];
  return { on: true, used: true, since: llm.since ?? null, last: llm.last.at, said: `Connected. Last used ${when(llm.last.at, timeZone)}${did ? `, when ${did}` : ""}.` };
}

/** One list taken out by its name: what is left, and the one that went. */
export function dropOwn(list = [], name = "") {
  const all = Array.isArray(list) ? list : [];
  const gone = all.find((o) => same(o?.name, name));
  if (!gone) return { say: "That one isn't in Yours any more." };
  return { list: all.filter((o) => o !== gone), gone };
}

export function yoursView({ own = [], inputs = null, asOf = null, llm = null, timeZone } = {}) {
  const valid = (Array.isArray(own) ? own : []).filter((o) => MEASURES[o?.measure]);
  const lists = asOf && inputs ? valid.map((o) => ({ name: o.name, asked: o.asked, said: ownSaid(o), ...ownResult(o, inputs, asOf) })) : [];
  return { lists, tryNext: tryNext(inputs?.rows ?? [], asOf), ai: aiView(llm, { timeZone }), from: asOf ? `From your own invoices, to ${shortDay(asOf)}.` : null };
}
