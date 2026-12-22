/**
 * Onboarding: the one path from sign-in to the first thing built (docs/build/FDE.md, "The first hour", 2026-12-21).
 * Four steps, in this order, and each is finished by something that happened, never by a screen having been seen:
 *
 *   file    the owner's sales file is in                         inputs.rows
 *   map     the owner said the map of it is their business       setup.steps.map_at (when the customers change before setup
 *                                                                is over, the map is asked about again)
 *   gap     a gap in the owner's own words has a list built      a list ready from their words, or one already kept
 *           from it (said on the call, or here)
 *   built   the owner kept the first list                        inputs.own
 *
 * The step they are on is the first unfinished one, worked out from their files and setup on every view, so a browser
 * closed half way opens on the same step. A gap the owner's files can't answer never blocks them: it stays in their
 * words, and what Hubris found in their files is offered beside the box. "Open Today" is there from the first file on.
 *
 *   pathOf({ setup, inputs, discovery })  -> { stage, steps, map?, words?, found?, gaps?, lists?, from? }
 *     stage   "file" | "map" | "gap" | "built" | "done"
 *     map     on the map step: { read: { lines, from, to, cents, back, years, months, few }, kinds: [{ kind, name, count, example, connects }], offers: [{ key, what, from, to, why }], more }
 *     words   lists ready from the owner's own words, the latest said first; found: the ones from their files
 *
 * It builds nothing of its own: the map is lib/ontology.js, the lists lib/own_propose.js, the gaps lib/owner_gaps.js.
 * Pure: no clock, no storage, no network.
 */
import { apartKey, linksOf, ontologyOf, propertiesOf, THINGS } from "./ontology.js";
import { yoursView } from "./owner_yours.js";
import { SURE_ENOUGH } from "./own_propose.js";
import { offerSaid } from "./owner_business.js";

export const PATH = [
  { key: "file", name: "Your file" },
  { key: "map", name: "Your business, mapped" },
  { key: "gap", name: "Your first gap" },
  { key: "built", name: "Built from it" },
];
/** Close-call joins asked during onboarding; the rest wait in Your business. */
export const MAX_OFFERS = 3;

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The biggest thing of a kind by its first dollar property, else the first one the files give. */
function exampleOf(ont, kind) {
  const all = ont.things(kind);
  const by = Object.entries(propertiesOf(kind)).find(([, f]) => f.unit === "$")?.[0];
  const top = by ? all.reduce((m, x) => ((Number(x[by]) || 0) > (Number(m[by]) || 0) ? x : m), all[0]) : all[0];
  // a title that carries a day carries it as the files do; said here the way a person says it
  return top?._title?.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, y, m, d) => `${MONTH[+m - 1]} ${+d}, ${y}`) ?? null;
}

/** Fewer months than this say little of how often a customer usually orders. */
export const FEW_MONTHS = 6;
/** What was read, in the figures an owner knows by heart: how much they sold, a year at a time, and over which days. */
function readOf(rows) {
  const by = new Map();
  let from = rows[0].when, to = rows[0].when, back = 0;
  for (const r of rows) {
    if (r.when < from) from = r.when;
    if (r.when > to) to = r.when;
    if (r.cents < 0) back += r.cents;
    by.set(r.when.slice(0, 4), (by.get(r.when.slice(0, 4)) ?? 0) + r.cents);
  }
  const day = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8)}, ${iso.slice(0, 4)}`;
  const months = Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 86400000 / 30.44));
  return { lines: rows.length, from: day(from), to: day(to), cents: [...by.values()].reduce((a, b) => a + b, 0), back, years: [...by].sort().map(([year, cents]) => ({ year, cents })), months, few: months < FEW_MONTHS };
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
  return { read: readOf(inputs.rows), kinds, offers, more: Math.max(0, ont.proposals.length - offers.length) };
}

export function pathOf({ setup = {}, inputs = null, discovery = null } = {}) {
  const rows = inputs?.rows ?? [];
  const steps = (stage, said = {}) => {
    const at = stage === "done" ? PATH.length : PATH.findIndex((p) => p.key === stage);
    return PATH.map((p, i) => ({ ...p, state: i < at ? "done" : i === at ? "here" : "next", said: i < at ? said[p.key] ?? null : null }));
  };
  if (!rows.length) return { stage: "file", steps: steps("file") };

  const n = (x) => x.toLocaleString("en-US");
  // counted on the map, so names the owner joined are one customer here as they are there
  const customers = ontologyOf(inputs).things("customer").length;
  const said = { file: `${n(rows.length)} ${rows.length === 1 ? "line" : "lines"} read`, map: `${n(customers)} ${customers === 1 ? "customer" : "customers"}, confirmed` };
  if (!setup.steps?.map_at) return { stage: "map", steps: steps("map", said), map: mapOf(inputs) };

  const asOf = rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  const y = yoursView({ own: inputs.own, inputs, asOf, discovery: discovery ?? setup.discovery ?? null, gaps: setup.gaps ?? null });
  const spoken = y.proposed.filter((p) => p.from === "gap" || p.from === "discovery");
  // the last thing they said is the one they are looking for; of the call's, one with names on it today comes first
  const words = [...spoken.filter((p) => p.from === "gap").reverse(), ...spoken.filter((p) => p.from === "discovery").sort((a, b) => Boolean(b.total) - Boolean(a.total))];
  // a list Hubris is not sure of is asked about, never announced as built
  for (const w of words) if ((w.sure ?? 1) < SURE_ENOUGH) w.unsure = true;
  const stage = y.lists.length ? "done" : words.length ? "built" : "gap";
  const gaps = y.gaps?.list ?? [];
  // a first list kept from the files with no gap said is said as that, never as a gap done
  said.gap = gaps.length ? "In your own words" : "Started from your files";
  if (y.lists.length) said.built = y.lists[0].name;
  return { stage, steps: steps(stage, said), words, found: y.proposed.filter((p) => !spoken.includes(p)), gaps, lists: y.lists, from: y.from };
}
