/**
 * What the owner's own software adds to the map of their business (lib/ontology_page.js): each piece that is on with where it opens, and the kinds of
 * thing those pieces keep, with how many there are, a few by name and what they are joined to.
 *
 *   builtOnMap(store, clientId, { ont, seat, me })   -> { pieces: [{ id, name, reads: [kind], keeps: [kind] }],
 *                                       kinds: [{ kind, name, plural, means, count, piece, names: [text], rows: [{ name, to: [[kind, name]] }], links: [{ link, to, says, pairs }] }] }
 *                                       copies: [{ kind, live, plural, piece, name, more }] }
 *        copies: a list of their own on the map that a piece keeps now too (copiesOf): kind, the map's; live, plural and piece, the software's kind and where it
 *        opens; more, how many of the map's it doesn't have
 *        ont: the map as this person may see it (lib/access.js veil). A piece they may not open is not in it, nor a kind, a name or a link held back from them
 *
 * Examples in a draft and what was taken out are never counted. The only thing read is the store.
 */
import { fold } from "../ontology.js";
import { isExample } from "./came.js";
import { asKept, inWords, mayOpen, shapeOf } from "./manifest.js";

const own = (o, k) => Object.hasOwn(o ?? {}, k), NAMES = 5, ROWS = 2000;
const a = (w) => `${/^[aeiou]/i.test(w) ? "an" : "a"} ${w}`;

/** A list of theirs and a kind a piece keeps are one set of things when nearly all of the list's names are in the piece: a sheet lent to a piece is added to it. */
const SAME = 0.8, FEW = 3;
const wordsOf = (d) => new Set([d.name, d.plural].flatMap((w) => fold(w ?? "").split(/[^\p{L}\p{N}]+/u)).filter((w) => w.length > 3));
/** Two lists each named by the customer (who is on hold, who gets a truck) hold the same names and are not the same things, so those count only where a word of their names is shared. */
export function copiesOf(ont, kinds, namesOf) {
  let shared = null;
  const common = () => (shared ??= new Set(["customer", "supplier", "item"].flatMap((k) => ont.things(k).flatMap((x) => [fold(x._title), fold(x._key)]))));
  return Object.entries(ont.kinds).filter(([id, d]) => d.own && !ont.hides?.(id)).flatMap(([id, d]) => {
    const rows = ont.things(id);
    if (rows.length < FEW) return [];
    const held = kinds.map((k) => { const names = namesOf(k.kind); return { k, n: rows.filter((x) => names.has(fold(x._title)) || names.has(fold(x._key))).length }; }).sort((a, b) => b.n - a.n)[0];
    if (!held || held.n < FEW || held.n < rows.length * SAME) return [];
    const named = rows.filter((x) => common().has(fold(x._title))).length >= rows.length / 2, mine = wordsOf(d);
    if (named && ![...wordsOf(held.k)].some((w) => mine.has(w))) return [];
    return [{ kind: id, live: held.k.kind, plural: held.k.plural, piece: held.k.piece, more: rows.length - held.n }];
  });
}

export async function builtOnMap(store, clientId, { ont, seat, me = null }) {
  const [all, marks] = await Promise.all([store.pieces(clientId), store.marks(clientId)]);
  const on = await Promise.all(all.filter((p) => p.on != null && !p.taken_out_at).map(async (p) => ({ p, m: asKept((await store.version(clientId, p.id, p.on, { files: false })).manifest, p, marks) })));
  const mine = on.filter((x) => !mayOpen(x.m, seat, ont, on.filter((y) => y !== x).map((y) => y.m), me));
  const shape = shapeOf(ont, on.map((x) => x.m)), hides = (...at) => shape.hides(seat, ...at);
  const pieces = mine.map(({ p, m }) => ({ id: p.id, name: p.name, reads: Object.keys(m.reads ?? {}), keeps: m.adds.map((k) => k.id).filter((k) => !hides(k)) }));
  const keeps = mine.flatMap(({ p, m }) => m.adds.filter((k) => !hides(k.id)).map((k) => ({ ...k, piece: p.id })));
  const entries = keeps.length ? (await store.entries(clientId, keeps.map((k) => k.id))).filter((e) => !isExample(e)) : [], of = Map.groupBy(entries, (e) => e.kind), shown = new Set(keeps.map((k) => k.id));
  // what a link names: the thing it was tied to when it was written, or the one that goes by that name
  const names = new Map(), known = (to) => names.get(to) ?? names.set(to, new Set(shown.has(to) ? (of.get(to) ?? []).map((e) => fold(e.name)) : ont.things(to).map((x) => fold(x._title)))).get(to);
  const linked = (e, prop, to) => Boolean(e.ties?.[prop]) || (e.row[prop] != null && e.row[prop] !== "" && known(to).has(fold(e.row[prop])));
  const kinds = keeps.map((k) => {
    const rows = of.get(k.id) ?? [], title = k.title ?? k.key;
    return {
      kind: k.id, name: k.name, plural: k.plural, means: k.means, piece: k.piece, count: rows.length,
      names: rows.filter((e) => !hides(k.id, title, e)).slice(0, NAMES).map((e) => e.name),
      // each by name with what it is joined to, for the map drawn by name (lib/money_map.js)
      rows: rows.slice(0, ROWS).map((e) => ({ name: hides(k.id, title, e) ? null : e.name, to: Object.entries(k.links ?? {}).filter(([prop, to]) => own(ont.kinds, to) && !ont.hides?.(to) && !hides(k.id, prop, e) && linked(e, prop, to)).map(([prop, to]) => [to, e.row[prop]]) })),
      links: Object.entries(k.links ?? {}).filter(([prop, to]) => (shown.has(to) || (own(ont.kinds, to) && !ont.hides?.(to))) && !hides(k.id, prop))
        .map(([prop, to]) => ({ link: `${k.id}.${prop}`, to, says: inWords(prop), pairs: rows.filter((e) => !hides(k.id, prop, e) && linked(e, prop, to)).length })),
    };
  });
  const copies = copiesOf(ont, kinds, (k) => known(k)).map((c) => ({ ...c, name: pieces.find((p) => p.id === c.piece)?.name ?? "" }));
  return { pieces, kinds, copies };
}
