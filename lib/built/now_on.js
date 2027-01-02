/**
 * A list of theirs that one piece of software keeps now, as every other reader has it: another piece, and the owner's own AI through the connector. Without this
 * a crew swapped in the planner still stood as the old file had it on the board beside it.
 *
 *   readsNow({ store, clientId, map, piles, seat, me, but, kinds })  -> the map with those lists' own lines as they stand now, map.now: Map(kind -> { name, piece, live })
 *                                                     and map.older: [{ plural, name | null }], the lists whose file still shows, since this person may not open what keeps them
 *        but     a piece that is not looked at: what it took over itself it reads as its file had it, beside its own
 *        kinds   the kinds the reader reads; with none of them a list of the owner's own nothing is asked of the store
 *   mapNow({ store, clientId, map, piles, seat, day }) -> the same for the owner's AI, with every kind their software keeps beside the map's own: a kind like any other, to read and not
 *                                                     to act on. said(kind): where its lines are kept, or null
 *   olderSaid(older)                                  a sentence for each of map.older
 *   nowRows(was, list)                                the lines: the old one's name and key where it is still there, so what links to it still does
 */
import { fold } from "../ontology.js";
import { builtOnMap, heldIn } from "./on_map.js";
import { copiesOf } from "./held.js";

const own = (o, k) => Object.hasOwn(o ?? {}, k);

export function nowRows(def, things, { def: now, rows, whole = true }) {
  const at = new Map(things.flatMap((x) => [[fold(x._key), x], [fold(x._title), x]])), met = Object.keys(now.fields).filter((p) => own(def.fields, p)), title = met.includes(def.titleProp) ? def.titleProp : met.includes(def.keyProp) ? def.keyProp : null;
  return rows.map((r) => {
    const was = at.get(fold(r._title)) ?? at.get(fold(r._key)) ?? (title && r[title] != null ? at.get(fold(String(r[title]))) : null) ?? null, { _cite, _edited, ...rest } = was ?? {};
    // a box the software never took says what the file said; one it keeps, and that is empty now, is empty
    return { ...(whole ? rest : {}), ...Object.fromEntries(met.map((p) => [p, r[p] ?? null])), _kind: r._kind, _key: was?._key ?? r._key, _title: was?._title ?? (title && r[title] != null ? String(r[title]) : r._title) };
  });
}

export async function readsNow({ store, clientId, map, piles = {}, seat, me = null, but = null, kinds = Object.keys(map.kinds) }) {
  const mine = kinds.filter((k) => own(map.kinds, k) && map.kinds[k].own && !map.hides?.(k)); if (!mine.length) return map;
  if (!(await store.pieces(clientId)).some((p) => p.id !== but && p.on != null && !p.taken_out_at)) return map;
  const on = await builtOnMap(store, clientId, { ont: map, seat, me, piles, but }), now = new Map(), older = [];
  for (const l of on.lists()) { if (!mine.includes(l.kind)) continue; if (l.shut) { older.push({ plural: map.kinds[l.kind].plural, name: l.name }); continue; } const k = on.keeps(l.piece, l.live); now.set(l.kind, { name: l.name, piece: l.piece, live: l.live, rows: nowRows(map.kinds[l.kind], map.things(l.kind), { ...l, whole: k }) }); }
  if (seat?.role !== "owner") {
    const met = new Set(on.copies.map((c) => c.kind));
    for (const c of copiesOf(map, await heldIn(store, clientId, { but }), { files: piles })) if (mine.includes(c.kind) && !met.has(c.kind)) older.push({ plural: map.kinds[c.kind].plural, name: null });
  }
  if (!now.size && !older.length) return map;
  return Object.assign(Object.create(map), { now, older, things: (k) => now.get(k)?.rows ?? map.things(k) });
}

export async function mapNow({ store, clientId, map, piles = {}, seat, day = null }) {
  const at = await readsNow({ store, clientId, map, piles, seat }), kept = (await builtOnMap(store, clientId, { ont: map, seat, piles })).kept().filter((k) => !own(map.kinds, k.id)); if (at === map && !kept.length) return map;
  const of = new Map(kept.map((k) => [k.id, k])), is = (k) => of.has(k) || Boolean(at.now?.has(k)), find = (k, key) => at2.things(k).find((x) => x._key === key || fold(x._key) === fold(String(key)) || fold(x._title) === fold(String(key))) ?? null;
  // a list that is read from its software is joined by what its lines say now, both ways
  const linked = (x, name, opts) => {
    const l = map.links[name]; if (!l || of.has(x._kind)) return []; if (!at.now?.has(l.from) && !at.now?.has(l.to)) return map.linked(x, name, opts);
    const to = (r) => (r[l.by] == null || r[l.by] === "" ? null : find(l.to, r[l.by]) ?? at2.get(l.to, r[l.by]));
    return x._kind === l.from ? [to(x)].filter(Boolean) : at2.things(l.from).filter((r) => to(r)?._key === x._key);
  };
  const walk = (start, path = []) => path.reduce((here, name) => [...new Map(here.flatMap((r) => linked(r, name)).map((r) => [r._key, r])).values()], start.keys ? start.keys.map((k) => at2.get(start.kind, k)).filter(Boolean) : at2.things(start.kind));
  const at2 = Object.assign(Object.create(at), {
    kinds: { ...map.kinds, ...Object.fromEntries(kept.map((k) => [k.id, k.def])) }, built: kept, things: (k) => of.get(k)?.rows ?? at.things(k), walk, get: (k, key) => (is(k) ? find(k, key) : map.get(k, key)),
    propertiesOf: (k) => of.get(k)?.def.fields ?? map.propertiesOf(k), linksOf: (k) => (of.has(k) ? [] : map.linksOf(k)), actionsOf: (k) => (is(k) ? [] : map.actionsOf(k)), dayOf: (k) => (is(k) ? day ?? map.dayOf(k) : map.dayOf(k)),
    linked, source: (x, ...rest) => (is(x._kind) ? { file: of.get(x._kind)?.name ?? at.now.get(x._kind).name, lines: [] } : map.source(x, ...rest)),
    said: (k) => { const o = at.now?.get(k); return of.has(k) ? `Kept in ${of.get(k).name}, software of the owner's, as it stands now.` : o ? `Kept in ${o.name} now, software of the owner's, so these are its lines as they stand there and not the older file's.` : (at.older ?? []).some((x) => x.plural === map.kinds[k]?.plural) ? "Kept in software of the owner's now, together with another list, so these are the file's lines and may be older." : null; },
  });
  return at2;
}

export const olderSaid = (older = []) => older.map(({ plural, name }) => `${plural} ${name ? `are kept in ${name} now, together with another list` : "are kept in software now that isn't open to you"}. This still shows them as the file had them.`);
