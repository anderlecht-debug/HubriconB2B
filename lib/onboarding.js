/**
 * Onboarding: the one path from sign-in to the first thing built (docs/build/FDE.md, "The first hour"). Three steps, in
 * this order, and each is finished by something that happened, never by a screen having been seen:
 *
 *   file    the owner's sales are in, from a file or a connection        inputs.rows
 *   gap     what is missing: what their books hold and don't say, and     a list ready from their words, or one built
 *           what they still do outside them, in their own words
 *   built   the owner kept the first list                        inputs.own
 *
 * The map of their business was a step of its own until 2026-12-22, with a yes to press and their own sales added up on
 * it (Hagen: "we're just regurgitating information that's not helping them"). What was read is now one line under what
 * was found in it, and opens for whoever wants to check it.
 *
 * The step they are on is the first unfinished one, worked out from their files and setup on every view, so a browser
 * closed half way opens on the same step. A gap the owner's files can't answer never blocks them: it stays in their
 * words. "Open Today" is there from the first file on.
 *
 *   pathOf({ setup, inputs, discovery })  -> { stage, steps, unseen?, map?, words?, found?, gaps?, lists?, from?, soft? }
 *     stage   "file" | "gap" | "built" | "done"
 *     unseen  what their books don't say, not yet built (lib/unseen.js)
 *     map     { read: { lines, from, to, cents, back, years, months, few }, kinds: [{ kind, name, count, example, connects }], offers: [{ key, what, from, to, why }], more }
 *     words   lists ready from the owner's own words, the latest said first; found: the ones from their files
 *
 * It builds nothing of its own: the map is lib/ontology.js, the lists lib/own_propose.js, the gaps lib/owner_gaps.js.
 * Pure: no clock, no storage, no network.
 */
import { apartKey, linksOf, ontologyOf, propertiesOf, THINGS } from "./ontology.js";
import { yoursView } from "./owner_yours.js";
import { gapBy } from "./owner_gaps.js";
import { nearestTo } from "./nearest.js";
import { offerSaid } from "./owner_business.js";
import { drawnRows, unseenOf } from "./unseen.js";
import { aheadOf, lastDay } from "./last_day.js";
import { appHref, newAppHref } from "./software_door.js";

export const PATH = [
  { key: "file", name: "Your books" },
  { key: "gap", name: "What's missing" },
  { key: "built", name: "Built for you" },
];
/** Close-call joins asked during onboarding; the rest wait in Your business. */
export const MAX_OFFERS = 3;

/** Things they said that the page answers at once: the call has three. */
const MAX_NEAR = 3;
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The biggest thing of a kind by its first dollar property, else the first one the files give. */
function exampleOf(ont, kind) {
  const all = ont.things(kind);
  const by = Object.entries(propertiesOf(kind)).find(([, f]) => f.unit === "$")?.[0];
  const top = by ? all.reduce((m, x) => ((Number(x[by]) || 0) > (Number(m[by]) || 0) ? x : m), all[0]) : all[0];
  // a title that carries a day carries it as the files do; said here the way a person says it
  return top?._title?.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, y, m, d) => `${MONTH[+m - 1]} ${+d}, ${y}`) ?? null;
}

const dayOf = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8)}, ${iso.slice(0, 4)}`;
/** Fewer months than this say little of how often a customer usually orders. */
export const FEW_MONTHS = 6;
/** What was read, in the figures an owner knows by heart: how much they sold, a year at a time, and over which days. */
function readOf(rows, today) {
  const by = new Map();
  let from = rows[0].when, to = rows[0].when, back = 0;
  for (const r of rows) {
    if (r.when < from) from = r.when;
    if (r.when > to) to = r.when;
    if (r.cents < 0) back += r.cents;
    by.set(r.when.slice(0, 4), (by.get(r.when.slice(0, 4)) ?? 0) + r.cents);
  }
  // how long they cover is counted to the last day they reach, never to one typed ahead (lib/last_day.js)
  const months = Math.max(1, Math.round((Date.parse(lastDay(rows, today)) - Date.parse(from)) / 86400000 / 30.44));
  return { lines: rows.length, from: dayOf(from), to: dayOf(to), cents: [...by.values()].reduce((a, b) => a + b, 0), back, years: [...by].sort().map(([year, cents]) => ({ year, cents })), months, few: months < FEW_MONTHS };
}

/** What the files hold, as the owner's own things: each kind with how many, one by name and what it connects to. */
export function mapOf(inputs) {
  const ont = ontologyOf(inputs), d = ont.describe();
  const live = new Set(d.kinds.filter((k) => k.count).map((k) => k.kind)), used = new Set(d.links.filter((l) => l.pairs).map((l) => l.link));
  const kinds = d.kinds.filter((k) => k.count).map((k) => ({
    kind: k.kind, name: THINGS[k.kind].plural, count: k.count, example: exampleOf(ont, k.kind),
    connects: [...new Set(linksOf(k.kind).filter((l) => used.has(l.link) && live.has(l.to)).map((l) => THINGS[l.to].plural.toLowerCase()))],
  }));
  const offers = ont.proposals.slice(0, MAX_OFFERS).map((p) => ({ key: apartKey(p), why: p.why, ...offerSaid(ont, p) }));
  return { read: readOf(inputs.rows, inputs.today), kinds, offers, more: Math.max(0, ont.proposals.length - offers.length) };
}

export function pathOf({ setup = {}, inputs = null, discovery = null } = {}) {
  const rows = inputs?.rows ?? [];
  const steps = (stage, said = {}) => {
    const at = stage === "done" ? PATH.length : PATH.findIndex((p) => p.key === stage);
    return PATH.map((p, i) => ({ ...p, state: i < at ? "done" : i === at ? "here" : "next", said: i < at ? said[p.key] ?? null : null }));
  };
  if (!rows.length) return { stage: "file", steps: steps("file") };

  const n = (x) => x.toLocaleString("en-US");
  // a line dated ahead is kept as they typed it, and they are told, since it is nearly always a slip
  const ahead = aheadOf(rows, inputs.today).map((r) => r.when).sort();
  const said = { file: `${n(rows.length)} ${rows.length === 1 ? "line" : "lines"} read${ahead.length ? `, ${n(ahead.length)} dated ahead (${dayOf(ahead[0])}${ahead.at(-1) > ahead[0] ? ` to ${dayOf(ahead.at(-1))}` : ""})` : ""}` };

  const asOf = lastDay(rows, inputs.today);
  const y = yoursView({ own: inputs.own, inputs, asOf, discovery: discovery ?? setup.discovery ?? null, gaps: setup.gaps ?? null });
  // what they pressed for something they said, the last one first
  const words = y.proposed.filter((p) => p.from === "gap");
  const unseen = unseenOf({ inputs, asOf, kept: inputs.own ?? [] }).map(({ own: _own, ...u }) => u);
  const stage = y.lists.length ? "done" : words.length ? "built" : "gap";
  // for what they said and have pressed nothing for yet, the last one first: the nearest there is (lib/nearest.js), on this page, since no other is open yet
  const list = y.gaps?.list ?? [], soft = new Set((setup.gaps ?? []).filter((g) => g?.software).map((g) => g.id));
  const gaps = list.map((g, i) => (stage !== "done" && g.state === "heard" && !soft.has(g.id) && list.slice(i + 1).filter((x) => x.state === "heard").length < MAX_NEAR ? { ...g, near: nearestTo(gapBy(g.id, { gaps: setup.gaps, discovery: discovery ?? setup.discovery }), { inputs, asOf }).map(({ own: _own, spec: _spec, ...x }) => x) } : g));
  // a first list kept from the files with no gap said is said as that, never as a gap done
  said.gap = gaps.length ? "In your own words" : "Found in your files";
  if (y.lists.length) {
    said.built = y.lists[0].name;
    y.lists[0].drawn = drawnRows((inputs.own ?? []).find((o) => o.name === y.lists[0].name), y.lists[0], inputs, asOf);
  }
  return { stage, steps: steps(stage, said), unseen, ...(stage === "done" ? {} : { map: mapOf(inputs) }), words, found: y.proposed.filter((p) => !words.includes(p)), gaps, lists: y.lists, from: y.from,
    // a whole piece of software made from their words, ready to try or on already: what they said never drops off the page
    soft: [...(y.software ?? []).map((d) => ({ name: d.name, words: d.words, on: false, href: newAppHref({ words: d.words, gap: d.id }) })), ...(setup.apps ?? []).filter((a) => a.spec).map((a) => ({ name: a.name, words: a.spec.words ?? "", on: true, href: appHref(a.id) }))] };
}
