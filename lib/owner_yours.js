/**
 * Built (docs/history/SPEC.md section 10; the Built tab since 2026-12-19; docs/build/OWN.md): every list the owner keeps,
 * each in their own words, with what it shows on their latest files and "Take it out"; the lists ready for them to keep
 * (lib/own_propose.js, 2026-12-13: built from what they told Hagen on the demo and their own top items, each with
 * today's names, and Keep); and whether their own AI is connected, if they use one, and when it was last used (from the
 * connector's request log, which keeps the time and the tool, never what was asked). Nothing here needs an AI: Hagen,
 * 2026-12-13, "Works without AI; the owner's AI amplifies."
 *
 * tries: what they could ask next, about their own business (lib/own_tries.js)
 *   yoursView({ own, inputs, asOf, llm, timeZone, discovery, gaps })  -> { lists, proposed, ai, from, gaps? }
 *                                                                  gaps: { list, built, total } once the owner has
 *                                                                  said one, on the call or in the app (lib/owner_gaps.js)
 *   aiView(llm, { timeZone })                                    -> { on, used, said }
 *   dropOwn(list, name)                                          -> { list, gone } or { say }
 *
 * Pure: no clock, no storage. A list only shows and sends nothing (lib/own.js), and nothing it shows is counted.
 */
import { groupOf, keptResult, mapOf, namedLists, whenSaid } from "./own.js";
import { wholeWiring } from "./build_map.js";
import { earlierOf } from "./argo.js";
import { mapShape } from "./ontology.js";
import { discoveryOf, nounOf, proposeLists } from "./own_propose.js";
import { checkFor, gapsView, ours } from "./owner_gaps.js";
import { triesFor } from "./own_tries.js";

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
  if (!gone) return { say: "That one isn't in Build any more." };
  return { list: all.filter((o) => !same(o?.name, name)), gone };
}

/** A piece as the drawing says it: how many it found today, or that it waits, or that it couldn't be worked out. */
const pieceOf = (r, state) => (r.held || /\.$/.test(r.needs ?? "") ? { state: "stuck", today: null } : r.needs ? { state: "waits", today: null } : { state, today: r.total ?? 0 });

export function yoursView({ own = [], inputs = null, asOf = null, llm = null, timeZone, discovery = null, gaps = null } = {}) {
  const kept = namedLists(own), map = mapShape(inputs?.setup);
  // a list built from the owner's own words (a gap said in the app) is one they asked for, not one proposed to them; one
  // this release cannot work out stays in Build, held (lib/own.js keptResult), so it never quietly disappears
  const lists = asOf && inputs ? kept.map((o) => ({ name: o.name, asked: o.asked, ...(groupOf(o) ? { group: groupOf(o) } : {}), kept: o.proposed && !String(o.proposed).startsWith("g:") ? "proposed" : "asked", made_at: o.made_at ?? null, earlier: Boolean(earlierOf(o, map)), noun: nounOf(o, map), when: whenSaid(o.every), ...keptResult(o, inputs, asOf) })) : [];
  // the owner's gaps (lib/owner_gaps.js): the call's answers and what they have said in the app since, each built or heard
  const soft = new Map((Array.isArray(gaps) ? gaps : []).filter((x) => x?.software).map((x) => [x.id, x])), heardAll = gapsView({ discovery, gaps, inputs, asOf, own: kept });
  // one that asks for a whole piece of software has its own row, by the draft that is ready or the software it became
  const apps = (inputs?.setup?.apps ?? []).map((a) => a.spec?.words), drafts = [...soft.values()].filter((x) => !apps.includes(x.words)).map((x) => ({ id: x.id, name: x.software.name, words: x.words, ...(x.software.guess ? { guess: true } : {}), ...(inputs?.setup?.opened?.[`s:${x.id}`] || ours(x.words) ? {} : { check: true }) }));
  const g = heardAll && soft.size ? { ...heardAll, gaps: heardAll.gaps.filter((x) => !soft.has(x.id)) } : heardAll;
  // ready to keep: worked out again on every view from the owner's own files, so today's names are today's. What was
  // built from a gap the owner said comes first, the last one said before the others: they asked for it by name. One
  // that waits on a file has nobody on it yet, so it comes after the ones that do. A guess is asked about beside the box, never listed as ready
  // one made from what they said on the call carries what is held up beside those words (`look`) until they press it
  const call = discoveryOf(discovery) ?? {}, ready = [...(g?.ready ?? []).filter((p) => !p.guess).toReversed().sort((a, b) => Boolean(a.needs) - Boolean(b.needs)), ...(asOf && inputs ? proposeLists({ inputs, asOf, discovery, kept }).map((p) => { const look = p.heard ? checkFor(p, call[p.heard], { inputs }) : null; return look ? { ...p, look } : p; }) : [])];
  const each = ready.filter((p, i) => !ready.slice(0, i).some((x) => same(x.name, p.name))), proposed = each.map(({ own: _own, ...p }) => p);
  // everything they run on, on one drawing (lib/build_map.js): what they keep, or, before they keep anything, what is ready
  const drawn = lists.length ? kept.map((o, i) => ({ own: o, ...pieceOf(lists[i], "on") })) : each.map((p) => ({ own: p.own, ...pieceOf(p, "ready") }));
  return { lists, proposed, ai: aiView(llm, { timeZone }), from: asOf ? `From your own invoices, to ${shortDay(asOf)}.` : null,
    ...(asOf && inputs && drawn.length ? { whole: wholeWiring(drawn, { inputs, ont: mapOf(inputs, asOf) }) } : {}),
    ...(drafts.length ? { software: drafts } : {}),
    ...(g ? { gaps: { list: g.gaps, built: g.built, total: g.total } } : {}),
    ...(inputs?.setup?.turned_off?.length ? { off: inputs.setup.turned_off.map((x) => ({ name: x.own.name, asked: x.own.asked ?? "" })) } : {}),
    ...(asOf && inputs ? { tries: triesFor({ inputs, asOf, gaps }) } : {}) };
}
