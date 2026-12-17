/**
 * Yours (docs/history/SPEC.md section 10, the three tabs of 2026-12-12; docs/build/OWN.md): every list the owner keeps,
 * each in their own words, with what it shows on their latest files and "Take it out"; the lists ready for them to keep
 * (lib/own_propose.js, 2026-12-13: built from what they told Hagen on the demo and their own top items, each with
 * today's names, and Keep); and whether their own AI is connected, if they use one, and when it was last used (from the
 * connector's request log, which keeps the time and the tool, never what was asked). Nothing here needs an AI: Hagen,
 * 2026-12-13, "Works without AI; the owner's AI amplifies."
 *
 *   yoursView({ own, inputs, asOf, llm, timeZone, discovery })  -> { lists, proposed, ai, from }
 *   aiView(llm, { timeZone })                                    -> { on, used, said }
 *   dropOwn(list, name)                                          -> { list, gone } or { say }
 *
 * Pure: no clock, no storage. A list only shows: it sends nothing, seals nothing and charges nothing (lib/own.js).
 */
import { isList, ownResult, ownSaid } from "./own.js";
import { proposeLists } from "./own_propose.js";

export { itemWords } from "./own_propose.js";

const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDay = (iso) => `${SHORT[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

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

export function yoursView({ own = [], inputs = null, asOf = null, llm = null, timeZone, discovery = null } = {}) {
  const valid = (Array.isArray(own) ? own : []).filter(isList);
  const lists = asOf && inputs ? valid.map((o) => ({ name: o.name, asked: o.asked, kept: o.proposed ? "proposed" : "asked", said: ownSaid(o), ...ownResult(o, inputs, asOf) })) : [];
  // ready to keep: worked out again on every view from the owner's own files, so today's names are today's
  const proposed = asOf && inputs ? proposeLists({ inputs, asOf, discovery, kept: valid }).map(({ own: _own, ...p }) => p) : [];
  return { lists, proposed, ai: aiView(llm, { timeZone }), from: asOf ? `From your own invoices, to ${shortDay(asOf)}.` : null };
}
