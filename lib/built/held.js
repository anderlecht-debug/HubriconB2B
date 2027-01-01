/**
 * Which list of theirs a piece of software that is on keeps now. Pure: the entries are read by lib/built/on_map.js.
 *
 *   copiesOf(ont, kinds, { namesOf, files })  -> [{ kind, live, plural, piece, more }]
 *        kinds: what the software keeps: { kind, name, plural, piece, names: [folded], from: { [file]: how many of its lines came off it } }
 *        namesOf: the names one of them holds, where the caller has them already; files: { [kind]: { files } }, the files each list of theirs came in on (setup.pile)
 *        more: how many of the list's lines the software doesn't have
 */
import { fold } from "../ontology.js";

/** A list of theirs and a kind a piece keeps are one set of things when nearly all of the list's names are in the piece: a sheet lent to a piece is added to it. */
const SAME = 0.8, FEW = 3;
const wordsOf = (d) => new Set([d.name, d.plural].flatMap((w) => fold(w ?? "").split(/[^\p{L}\p{N}]+/u)).filter((w) => w.length > 3));
/** Two lists each named by the customer (who is on hold, who gets a truck) hold the same names and are not the same things, so those count only where a word of their names is shared. */
export function copiesOf(ont, kinds, { namesOf = (k) => new Set(k.names ?? []), files = {} } = {}) {
  if (!kinds.length) return [];
  let shared = null;
  const common = () => (shared ??= new Set(["customer", "supplier", "item"].flatMap((k) => ont.things(k).flatMap((x) => [fold(x._title), fold(x._key)]))));
  return Object.entries(ont.kinds).filter(([id, d]) => d.own && !ont.hides?.(id)).flatMap(([id, d]) => {
    const rows = ont.things(id), mine = files[id]?.files ?? [];
    if (!rows.length) return [];
    // the lines the software took off the very files this list came in on: a line with no name of its own is known by that alone
    const off = kinds.map((k) => ({ k, n: Math.min(rows.length, mine.reduce((t, f) => t + (k.from?.[f] ?? 0), 0)) })).sort((a, b) => b.n - a.n)[0];
    if (off.n && off.n >= rows.length * SAME) return [{ kind: id, live: off.k.kind, plural: off.k.plural, piece: off.k.piece, more: rows.length - off.n }];
    if (rows.length < FEW) return [];
    const held = kinds.map((k) => { const names = namesOf(k); return { k, n: rows.filter((x) => names.has(fold(x._title)) || names.has(fold(x._key))).length }; }).sort((a, b) => b.n - a.n)[0];
    if (held.n < FEW || held.n < rows.length * SAME) return [];
    const named = rows.filter((x) => common().has(fold(x._title))).length >= rows.length / 2, words = wordsOf(d);
    if (named && ![...wordsOf(held.k)].some((w) => words.has(w))) return [];
    return [{ kind: id, live: held.k.kind, plural: held.k.plural, piece: held.k.piece, more: rows.length - held.n }];
  });
}
