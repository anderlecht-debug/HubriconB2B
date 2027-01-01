/**
 * Built (docs/history/SPEC.md section 10; the Built tab since 2026-12-19; docs/build/OWN.md): every list the owner keeps,
 * each in their own words, with what it shows on their latest files and "Take it out"; what they have said is missing; and whether their own LLM is
 * connected and when it was last used (from the connector's request log, which keeps the time and the tool, never what was asked). It offers no list.
 *
 *   yoursView({ own, inputs, asOf, llm, timeZone, discovery, gaps, me })  -> { lists, ai, from, gaps? }
 *                                                                  gaps: { list, built, total } once the owner has
 *                                                                  said one, on the call or in the app (lib/owner_gaps.js)
 *   aiView(llm, { timeZone })                                    -> { on, used, quiet?, said }
 *   dropOwn(list, name)                                          -> { list, gone } or { say }
 *
 * Pure: no clock, no storage. A list only shows and sends nothing (lib/own.js), and nothing it shows is counted.
 */
import { groupOf, keptResult, mapOf, namedLists, whenSaid } from "./own.js";
import { aiSaid } from "./worked_out.js";
import { wholeWiring } from "./build_map.js";
import { earlierOf } from "./argo.js";
import { mapShape } from "./ontology.js";
import { nounOf } from "./own_propose.js";
import { gapsView, outView } from "./owner_gaps.js";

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
 * The connection as the owner reads it. llm is the store's llmState: null (no key ever made), { on: false } (turned off), or { on: true, made, seen,
 * since, last: { at, tool } }. used: it has made a call with this key, whatever the call was, which is what connected means. quiet: none for QUIET_DAYS.
 */
export const QUIET_DAYS = 14;
export function aiView(llm, { timeZone, now = null } = {}) {
  if (!llm?.on) return { on: false, used: false, said: "Not connected yet." };
  const seen = [llm.seen, llm.last?.at].filter(Boolean).sort().at(-1);
  if (!seen) return { on: true, used: false, said: "Allowed. Your LLM has not used it yet." };
  const did = llm.last && llm.last.at === seen ? TOOL_WORDS[llm.last.tool] : null, quiet = Boolean(now) && now.getTime() - Date.parse(seen) > QUIET_DAYS * 86400000;
  return { on: true, used: true, ...(quiet ? { quiet } : {}), since: llm.since ?? null, last: seen, said: `Connected. Last used ${when(seen, timeZone)}${did ? `, when ${did}` : ""}.${quiet ? " If it can't reach Hubricon, turn it off and connect it again." : ""}` };
}

/** One list taken out by its name: what is left, and the one that went. */
export function dropOwn(list = [], name = "") {
  const all = Array.isArray(list) ? list : [];
  const gone = all.find((o) => same(o?.name, name));
  if (!gone) return { say: "That one isn't in Hubris any more." };
  return { list: all.filter((o) => !same(o?.name, name)), gone };
}

/** A piece as the drawing says it: how many it found today, or that it waits, or that it couldn't be worked out. */
const pieceOf = (r, state) => (r.held || /\.$/.test(r.needs ?? "") ? { state: "stuck", today: null } : r.needs ? { state: "waits", today: null } : { state, today: r.total ?? 0 });

export function yoursView({ own = [], inputs = null, asOf = null, llm = null, timeZone, discovery = null, gaps = null, setup = null, me = { owner: true } } = {}) {
  const kept = namedLists(own), map = mapShape(inputs?.setup);
  // a list built from the owner's own words (a gap said in the app) is one they asked for, not one proposed to them; one
  // this release cannot work out stays in Hubris, held (lib/own.js keptResult), so it never quietly disappears
  const lists = asOf && inputs ? kept.map((o) => ({ name: o.name, asked: o.asked, ...(aiSaid(o) ? { ai: true } : {}), ...(o.asked && aiSaid(o, o.asked) ? { ai_asked: true } : {}), ...(groupOf(o) ? { group: groupOf(o) } : {}), kept: o.proposed && !String(o.proposed).startsWith("g:") ? "proposed" : "asked", made_at: o.made_at ?? null, earlier: Boolean(earlierOf(o, map)), noun: nounOf(o, map), when: whenSaid(o.every), ...keptResult(o, inputs, asOf) }))
    // with no invoices in, a list is still theirs: it says what it waits on, and never leaves Build
    : kept.map((o) => ({ name: o.name, asked: o.asked, ...(aiSaid(o) ? { ai: true } : {}), ...(groupOf(o) ? { group: groupOf(o) } : {}), kept: "asked", when: whenSaid(o.every), rows: [], total: 0, needs: "your invoices" }));
  const g = gapsView({ discovery, gaps, own: kept, me }), out = outView(inputs?.setup ?? setup, me);
  // everything they run on, on one drawing (lib/build_map.js)
  const drawn = kept.map((o, i) => (lists[i] ? { own: o, ...pieceOf(lists[i], "on") } : null)).filter(Boolean);
  return { lists, ai: aiView(llm, { timeZone }), from: asOf ? `From your own invoices, to ${shortDay(asOf)}.` : null,
    ...(asOf && inputs && drawn.length ? { whole: wholeWiring(drawn, { inputs, ont: mapOf(inputs, asOf) }) } : {}),
    ...(out.length ? { taken_out: out } : {}),
    ...(g ? { gaps: { list: g.gaps, built: g.built, total: g.total } } : {}),
    ...(inputs?.setup?.turned_off?.length ? { off: inputs.setup.turned_off.map((x) => ({ name: x.own.name, asked: x.own.asked ?? "", ...(aiSaid(x.own) ? { ai: true } : {}) })) } : {}) };
}
