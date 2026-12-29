/**
 * What the owner's own software adds to the map of their business (lib/ontology_page.js): each piece that is on with where it opens, and the kinds of
 * thing those pieces keep, with how many there are, a few by name and what they are joined to.
 *
 *   builtOnMap(store, clientId, { ont, seat, me })   -> { pieces: [{ id, name, reads: [kind], keeps: [kind] }],
 *                                       kinds: [{ kind, name, plural, means, count, piece, names: [text], links: [{ link, to, says, pairs }] }] }
 *        ont: the map as this person may see it (lib/access.js veil). A piece they may not open is not in it, nor a kind, a name or a link held back from them
 *
 * Examples in a draft and what was taken out are never counted. The only thing read is the store.
 */
import { fold } from "../ontology.js";
import { isExample } from "./came.js";
import { asKept, inWords, mayOpen, shapeOf } from "./manifest.js";

const own = (o, k) => Object.hasOwn(o ?? {}, k), NAMES = 5;
const a = (w) => `${/^[aeiou]/i.test(w) ? "an" : "a"} ${w}`;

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
      links: Object.entries(k.links ?? {}).filter(([prop, to]) => (shown.has(to) || (own(ont.kinds, to) && !ont.hides?.(to))) && !hides(k.id, prop))
        .map(([prop, to]) => ({ link: `${k.id}.${prop}`, to, says: `has ${a(inWords(prop))}`, pairs: rows.filter((e) => !hides(k.id, prop, e) && linked(e, prop, to)).length })),
    };
  });
  return { pieces, kinds };
}
