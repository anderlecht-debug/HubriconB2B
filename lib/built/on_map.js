/**
 * What the owner's own software adds to the map of their business (lib/ontology_page.js): each piece that is on with where it opens, and the kinds of
 * thing those pieces keep, with how many there are, a few by name and what they are joined to.
 *
 *   builtOnMap(store, clientId, { ont, seat, me, piles })   -> { pieces: [{ id, name, reads: [kind], keeps: [kind] }],
 *                                       kinds: [{ kind, name, plural, means, count, piece, names: [text], rows: [{ name, to: [[kind, name]] }], links: [{ link, to, says, pairs }] }] }
 *                                       copies: [{ kind, live, plural, piece, name, more }] }
 *        copies: a list of their own on the map that a piece keeps now too (copiesOf): kind, the map's; live, plural and piece, the software's kind and where it
 *        opens; more, how many of the map's it doesn't have; n, the version that is on; since, when it last took a sheet of that list, or was made (newer_file.js)
 *        lists(): each of those copies as a question reads it, from the software's own lines (lib/built/live_lists.js)
 *        piles: the files each list of theirs came in on (setup.pile)
 *        find(words) and about(kind, thing): the lines those pieces keep that the words find, or that are joined to one thing on the map, as this person may
 *        see them: [{ kind, plural, piece, name, total, lines: [{ key, title, why }] }], so a search or a customer's page never says that what stands there is nowhere
 *        ont: the map as this person may see it (lib/access.js veil). A piece they may not open is not in it, nor a kind, a name or a link held back from them
 *
 * Examples in a draft and what was taken out are never counted. The only thing read is the store.
 */
import { fold } from "../ontology.js";
import { isExample } from "./came.js";
import { cellsOf, copiesOf, tookAt } from "./held.js";
import { liveList } from "./live_lists.js";
import { asKept, inWords, mayOpen, shapeOf } from "./manifest.js";
import { sheetSaves } from "./sheet.js";
import { OF_SHEETS } from "./sheet_door.js";

const own = (o, k) => Object.hasOwn(o ?? {}, k), NAMES = 5, ROWS = 2000, LINES = 6, DAYS = 4;
/** How many of its lines came off each spreadsheet. */
const fromOf = (entries) => entries.reduce((t, e) => (e.came?.way === "sheet" && e.came.name ? { ...t, [e.came.name]: (t[e.came.name] ?? 0) + 1 } : t), {});

/** The sheets each of these pieces was filled from and that still stand, by its kinds: { [piece]: { [kind]: [{ list, name, of, at }] } }, the last first. */
const sheetsOf = async (store, clientId, ids) => Object.fromEntries(await Promise.all(ids.map(async (id) => [id, Object.groupBy(sheetSaves(await store.saves(clientId, id, 5000, OF_SHEETS)).map((s) => ({ kind: s.sheet.kind, name: s.sheet.name, of: s.sheet.of, at: s.at, ...(s.sheet.list ? { list: s.sheet.list } : {}) })), (s) => s.kind)])));

export async function builtOnMap(store, clientId, { ont, seat, me = null, piles = {}, but = null }) {
  const [all, marks] = await Promise.all([store.pieces(clientId), store.marks(clientId)]);
  const on = await Promise.all(all.filter((p) => p.id !== but && p.on != null && !p.taken_out_at).map(async (p) => ({ p, m: asKept((await store.version(clientId, p.id, p.on, { files: false })).manifest, p, marks) })));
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
  const sheets = Object.keys(piles).length ? await sheetsOf(store, clientId, mine.map((x) => x.p.id)) : {}, made = new Map(mine.map(({ p }) => [p.id, p]));
  const copies = copiesOf(ont, kinds.map((k) => ({ ...k, sheets: sheets[k.piece]?.[k.kind], from: fromOf(of.get(k.kind) ?? []), cells: cellsOf(of.get(k.kind) ?? []) })), { namesOf: (k) => known(k.kind), files: piles }).map((c) => ({ ...c, name: pieces.find((p) => p.id === c.piece)?.name ?? "", n: made.get(c.piece).on, since: tookAt(sheets[c.piece]?.[c.live], c.kind, piles) ?? made.get(c.piece).made_at ?? null }));
  const calls = new Map(pieces.map((x) => [x.id, x.name])), seen = (k, e) => Object.keys(k.properties ?? {}).filter((prop) => e.row[prop] != null && e.row[prop] !== "" && !hides(k.id, prop, e));
  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1), dated = (v) => new Date(`${String(v).slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  // at0: on that kind's page, where each line says its days too: what stood on a sheet of theirs is read there beside it
  const pick = (is, at0 = null) => keeps.flatMap((k) => {
    const title = k.title ?? k.key, hits = hides(k.id, title) ? [] : (of.get(k.id) ?? []).filter((e) => !hides(k.id, title, e)).map((e) => [e, is(k, e)]).filter(([, hit]) => hit);
    if (!hits.length) return [];
    const line = ([e, hit]) => {
      const who = e.row[title] != null && fold(e.row[title]) !== fold(e.name) && !hides(k.id, title, e) ? ` ${e.row[title]}` : "", props = seen(k, e), stage = props.find((x) => k.properties[x].choices), tied = who ? null : props.find((x) => k.links?.[x] && k.links[x] !== at0), at = [stage, tied, typeof hit === "string" ? hit : null].filter((x, i, xs) => x && x !== title && x !== k.key && xs.indexOf(x) === i);
      return { key: e.key, title: `${e.name}${who}`, why: [...at.map((x) => `${cap(inWords(x))}: ${k.properties[x].type === "date" ? dated(e.row[x]) : e.row[x]}`), ...(at0 ? props.filter((x) => k.properties[x].type === "date" && !at.includes(x)).slice(0, DAYS).map((x) => `${cap(inWords(x))}: ${dated(e.row[x])}`) : [])].join(", ") };
    };
    return [{ kind: k.id, plural: k.plural, piece: k.piece, name: calls.get(k.piece) ?? "", total: hits.length, lines: hits.slice(0, LINES).map(line) }];
  });
  const find = (words) => {
    const all = fold(words).split(/[^\p{L}\p{N}#&'./-]+/u).filter((t) => t.length > 1 || /\d/.test(t)); if (!all.length) return [];
    // a word is met where a word starts, a number anywhere in a code: as the rest of the search reads them (lib/ontology_search.js)
    const holds = (v, t) => { for (let i = v.indexOf(t); i >= 0; i = v.indexOf(t, i + 1)) if (!i || /\d/.test(t) || !/[\p{L}\p{N}]/u.test(v[i - 1])) return true; return false; };
    return pick((k, e) => {
      const called = new Set(fold(`${k.name} ${k.plural}`).split(" ")), rest = all.filter((t) => !called.has(t)), props = seen(k, e), texts = [[null, fold(e.name)], ...props.filter((x) => !k.properties[x].type || k.properties[x].type === "text").map((x) => [x, fold(String(e.row[x]))])];
      if (!rest.length) return true;
      return rest.every((t) => texts.some(([, v]) => holds(v, t))) && (rest.every((t) => holds(texts[0][1], t)) || texts.find(([x, v]) => x && rest.some((t) => holds(v, t)))?.[0] || true);
    });
  };
  const about = (kind, x) => { const is = new Set([fold(x._title), fold(x._key)]); return pick((k, e) => Object.entries(k.links ?? {}).some(([prop, to]) => to === kind && !hides(k.id, prop, e) && (e.ties?.[prop] != null ? e.ties[prop] === x._key : is.has(fold(e.row[prop] ?? "")))), kind); };
  // two lists that one piece took in are one there, so neither can be counted by itself
  const lists = () => copies.map((c) => { const k = keeps.find((x) => x.id === c.live); return liveList({ ...c, shared: copies.some((o) => o !== c && o.live === c.live), beside: copies.filter((o) => o !== c && o.live === c.live).map((o) => ont.kinds[o.kind]?.plural).filter(Boolean) }, { def: ont.kinds[c.kind], cols: piles[c.kind]?.cols ?? [], kind: k, entries: of.get(k.id) ?? [], hides: (p, e) => hides(k.id, p, e) }); });
  /** Whether everything a piece keeps of one kind is shown to this person. */
  const wholly = (piece, id) => { const k = keeps.find((x) => x.id === id && x.piece === piece); return Boolean(k) && !Object.keys(k.properties).some((p) => (of.get(id) ?? []).some((e) => hides(id, p, e))); };
  /** Each kind a piece keeps as a kind of thing of its own, with its lines: for whoever reads the map and not the software (lib/built/now_on.js). */
  const kept = () => keeps.map((k) => { const shut = (p, e) => hides(k.id, p, e), props = Object.entries(k.properties).filter(([p]) => !(of.get(k.id) ?? []).some((e) => shut(p, e))), fields = Object.fromEntries(props.map(([p, f]) => [p, { type: f.type === "time" ? "text" : f.type, ...(f.unit ? { unit: f.unit } : {}), means: f.means }]));
    return { id: k.id, piece: k.piece, name: calls.get(k.piece) ?? "", def: { name: k.name, plural: k.plural, own: true, built: true, keyProp: k.key, titleProp: k.title ?? k.key, fields }, rows: (of.get(k.id) ?? []).filter((e) => !shut(k.key, e)).map((e) => ({ _kind: k.id, _key: e.key, _title: e.name, ...Object.fromEntries(props.map(([p]) => [p, e.row[p] ?? null])) })) }; });
  return { pieces, kinds, copies, lists, find, about, keeps: wholly, kept };
}

/**
 * Everything the software that is on keeps, whoever may open it: [{ kind, name, plural, piece, names, from, cells, sheets, since }], for telling which list nobody keeps by hand any
 * more (lib/by_hand.js). It names no piece to anybody: a list it keeps is only no gap. An empty list reads nothing but the pieces themselves.
 */
export async function heldIn(store, clientId, { but = null } = {}) {
  const on = (await store.pieces(clientId)).filter((p) => p.id !== but && p.on != null && !p.taken_out_at);
  const kinds = (await Promise.all(on.map(async (p) => (await store.version(clientId, p.id, p.on, { files: false })).manifest.adds.map((k) => ({ kind: k.id, name: k.name, plural: k.plural, piece: p.id }))))).flat();
  if (!kinds.length) return [];
  const of = Map.groupBy((await store.entries(clientId, kinds.map((k) => k.kind))).filter((e) => !isExample(e)), (e) => e.kind);
  const sheets = await sheetsOf(store, clientId, on.map((p) => p.id));
  return kinds.map((k) => ({ ...k, sheets: sheets[k.piece]?.[k.kind] ?? [], since: sheets[k.piece]?.[k.kind]?.[0].at ?? on.find((p) => p.id === k.piece).made_at ?? null, names: [...new Set((of.get(k.kind) ?? []).map((e) => fold(e.name)))].sort(), from: fromOf(of.get(k.kind) ?? []), cells: cellsOf(of.get(k.kind) ?? []) })).filter((k) => k.names.length);
}
