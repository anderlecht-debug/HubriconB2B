/**
 * What the owner's own software adds to the map of their business (lib/ontology_page.js): each piece that is on with where it opens, and the kinds of
 * thing those pieces keep, with how many there are, a few by name and what they are joined to.
 *
 *   builtOnMap(store, clientId, { ont, seat, me, piles })   -> { pieces: [{ id, name, reads: [kind], keeps: [kind] }],
 *                                       kinds: [{ kind, name, plural, means, count, piece, names: [text], rows: [{ name, to: [[kind, name]] }], links: [{ link, to, says, pairs }] }] }
 *                                       copies: [{ kind, live, plural, piece, name, more }] }
 *        copies: a list of their own on the map that a piece keeps now too (copiesOf): kind, the map's; live, plural and piece, the software's kind and where it
 *        opens; more, how many of the map's it doesn't have
 *        piles: the files each list of theirs came in on (setup.pile)
 *        ont: the map as this person may see it (lib/access.js veil). A piece they may not open is not in it, nor a kind, a name or a link held back from them
 *
 * Examples in a draft and what was taken out are never counted. The only thing read is the store.
 */
import { fold } from "../ontology.js";
import { isExample } from "./came.js";
import { copiesOf } from "./held.js";
import { asKept, inWords, mayOpen, shapeOf } from "./manifest.js";

const own = (o, k) => Object.hasOwn(o ?? {}, k), NAMES = 5, ROWS = 2000;
/** How many of its lines came off each spreadsheet. */
const fromOf = (entries) => entries.reduce((t, e) => (e.came?.way === "sheet" && e.came.name ? { ...t, [e.came.name]: (t[e.came.name] ?? 0) + 1 } : t), {});

export async function builtOnMap(store, clientId, { ont, seat, me = null, piles = {} }) {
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
  const copies = copiesOf(ont, kinds.map((k) => ({ ...k, from: fromOf(of.get(k.kind) ?? []) })), { namesOf: (k) => known(k.kind), files: piles }).map((c) => ({ ...c, name: pieces.find((p) => p.id === c.piece)?.name ?? "" }));
  return { pieces, kinds, copies };
}

/**
 * Everything the software that is on keeps, whoever may open it: [{ kind, name, plural, piece, names, from }], for telling which list nobody keeps by hand any
 * more (lib/by_hand.js). It names no piece to anybody: a list it keeps is only no gap. An empty list reads nothing but the pieces themselves.
 */
export async function heldIn(store, clientId) {
  const on = (await store.pieces(clientId)).filter((p) => p.on != null && !p.taken_out_at);
  const kinds = (await Promise.all(on.map(async (p) => (await store.version(clientId, p.id, p.on, { files: false })).manifest.adds.map((k) => ({ kind: k.id, name: k.name, plural: k.plural, piece: p.id }))))).flat();
  if (!kinds.length) return [];
  const of = Map.groupBy((await store.entries(clientId, kinds.map((k) => k.kind))).filter((e) => !isExample(e)), (e) => e.kind);
  return kinds.map((k) => ({ ...k, names: [...new Set((of.get(k.kind) ?? []).map((e) => fold(e.name)))].sort(), from: fromOf(of.get(k.kind) ?? []) })).filter((k) => k.names.length);
}
