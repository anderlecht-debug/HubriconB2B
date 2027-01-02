/**
 * A list of theirs that software of theirs keeps now, as a question reads it (lib/ask_own.js): the software's own lines under the headings their sheet had, so
 * the same words find the same things, and never the older copy on the map.
 *
 *   liveList(copy, { def, cols, kind, entries, hides })   -> { kind, piece, name, def, rows } | { kind, piece, name, shut: true }
 *        copy     one of copiesOf (lib/built/held.js), with the name of its software
 *        def      the list as it is on the map; cols: the headings its files had (setup.pile[kind].cols)
 *        kind     the kind as the software declares it; entries: its lines, without examples; hides(p, e): whether this person may not see that box
 *        shut     its lines can't be told from another list's, so nothing is counted; beside: the names of those lists, to say so
 *   withLive(ont, lists)   the map with each of those lists in the place of its older copy, and ont.live: Map(kind -> { piece, name, shut? }). away: a list kept in software
 *                          this person can't open: { kind }, which is only ever said
 * A box that is hidden from this person on any line is no heading of theirs, as on the map. Pure.
 */
import { fold } from "../ontology.js";
import { inDollars } from "./manifest.js";

const own = (o, k) => Object.hasOwn(o ?? {}, k), bare = (h) => fold(String(h ?? "")).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** What a box of the software holds is the heading's own where both are days, or neither is: "Came in" that became a word and was a day would be read as a day that came. */
const alike = (a, b) => (a?.type === "date") === (b.type === "date" || b.type === "time");

export function liveList(copy, { def, cols = [], kind, entries, hides = () => false }) {
  const base = { kind: copy.kind, piece: copy.piece, name: copy.name, live: copy.live }; if (copy.shared) return { ...base, shut: true, beside: copy.beside ?? [] };
  const shown = Object.entries(kind.properties).filter(([p]) => !entries.some((e) => hides(p, e))), taken = new Set(), to = new Map();
  const from = (words) => cols.find((c) => own(def.fields, c.p) && !taken.has(c.p) && [c.heading, c.said].some((h) => h && bare(h) === bare(words)))?.p ?? (Object.keys(def.fields).find((p) => !taken.has(p) && bare(p.replace(/_/g, " ")) === bare(words)) ?? null);
  // by the heading it was read from first, then by its own name
  for (const said of [(p) => kind.sheet?.[p], (p) => p.replace(/_/g, " ")]) for (const [p, f] of shown) { if (to.has(p) || typeof said(p) !== "string") continue; const at = from(said(p)); if (at && alike(def.fields[at], f)) { to.set(p, at); taken.add(at); } }
  // what the software keeps beside what the sheet had goes by the software's own name for it
  for (const [p] of shown) if (!to.has(p)) { let at = p; while (taken.has(at) || own(def.fields, at)) at = `${at}_now`; to.set(p, at); taken.add(at); }
  const fields = Object.fromEntries(shown.map(([p, f]) => [to.get(p), { type: f.type === "time" ? "date" : f.type, ...(f.type === "number" && inDollars(f) ? { unit: "$" } : {}), means: f.means }]));
  const rows = entries.filter((e) => !hides(kind.key, e)).map((e) => ({ _kind: copy.kind, _key: e.key, _title: e.name, _at: `${kind.id}/${e.key}`, ...Object.fromEntries(shown.filter(([p]) => e.row[p] != null && e.row[p] !== "").map(([p, f]) => [to.get(p), f.type === "time" ? String(e.row[p]).slice(0, 10) : e.row[p]])) }));
  return { ...base, def: { ...def, fields, keyProp: to.get(kind.key) ?? null, titleProp: to.get(kind.title ?? kind.key) ?? null, also: [kind.plural, kind.name] }, rows };
}

export function withLive(ont, { lists = [], away = [] } = {}) {
  const live = new Map([...lists, ...away.map((a) => ({ kind: a.kind, shut: true }))].filter((l) => own(ont.kinds, l.kind)).map((l) => [l.kind, l])); if (!live.size) return ont;
  const names = (d) => [d.name, d.plural].map(fold), others = (id) => new Set(Object.keys(ont.kinds).filter((k) => k !== id).flatMap((k) => names(ont.kinds[k])));
  const kinds = { ...ont.kinds }; for (const l of live.values()) if (!l.shut) { const not = others(l.kind); kinds[l.kind] = { ...l.def, also: l.def.also.filter((w) => w && !not.has(fold(w))) }; }
  return Object.assign(Object.create(ont), {
    kinds, live, things: (k) => (live.has(k) ? live.get(k).rows ?? [] : ont.things(k)),
    // a heading only the software has was held to this person already
    hides: (k, p = null, x = null) => (p != null && live.has(k) && !own(ont.kinds[k].fields, p) ? Boolean(ont.hides?.(k)) : Boolean(ont.hides?.(k, p, x))),
  });
}
