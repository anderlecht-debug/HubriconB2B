/**
 * Which list of theirs a piece of software that is on keeps now. Pure: the entries are read by lib/built/on_map.js.
 *
 *   copiesOf(ont, kinds, { namesOf, files })  -> [{ kind, live, plural, piece, more }]
 *        kinds: what the software keeps: { kind, name, plural, piece, names: [folded], from: { [file]: how many of its lines came off it }, cells: Map(folded name -> Set of what its boxes hold) }
 *        sheets, on one of them: [{ list, name, of, at }], the sheets it was filled from, the last first (on_map.js): a list of theirs it took is its, however much a newer file has added to that list since
 *        namesOf: the names one of them holds, where the caller has them already; files: { [kind]: { files, tabs, cols } }, the files each list of theirs came in on (setup.pile)
 *        more: how many of the list's lines the software doesn't have
 *   listOf(sheet, files)       -> the one list of theirs a sheet brought into the software is, or null where that can't be told
 *   tookAt(sheets, id, files)  -> when the software last took that list: the other tab of a workbook says nothing of this one
 *
 * A workbook is as many lists as it has tabs that differ, so its name alone never says which of them the software keeps.
 */
import { fold } from "../ontology.js";

/** A list of theirs and a kind a piece keeps are one set of things when nearly all of the list's names are in the piece: a sheet lent to a piece is added to it. */
const SAME = 0.8, FEW = 3;
const wordsOf = (d) => new Set([d.name, d.plural].flatMap((w) => fold(w ?? "").split(/[^\p{L}\p{N}]+/u)).filter((w) => w.length > 3));
const MARK = /_in_the_sheet$/, said = (v) => fold(String(v));
/** What each line a piece keeps holds in its boxes, by its name. */
export const cellsOf = (entries) => entries.reduce((m, e) => { const set = m.get(fold(e.name)) ?? m.set(fold(e.name), new Set()).get(fold(e.name)); for (const v of Object.values(e.row ?? {})) if (v != null && v !== "") set.add(said(v)); return m; }, new Map());
/** Whether the software holds what the list says, and not only the same names: half of the boxes the list fills are on its lines there too. A permit log and a job board share their job numbers and nothing else. */
function carried(d, rows, k) {
  const at = (x) => k.cells?.get(fold(x._title)) ?? k.cells?.get(fold(x._key)), met = rows.filter(at);
  const full = Object.keys(d.fields).filter((p) => p !== d.keyProp && p !== "entry" && !MARK.test(p)).map((p) => [p, met.filter((x) => x[p] != null && x[p] !== "")]).filter(([, xs]) => xs.length);
  return full.length > 0 && full.filter(([p, xs]) => xs.filter((x) => at(x).has(said(x[p]))).length >= xs.length / 2).length >= full.length / 2;
}
const onFile = (files, f) => Object.keys(files).filter((id) => files[id]?.files?.includes(f));
export function listOf(s, files = {}) {
  if (s.list) return s.list;
  const its = onFile(files, s.name), [tab = "", ...heads] = String(s.of ?? "").split(" | "), tabs = (id) => files[id].tabs?.[s.name] ?? [];
  // one tab of a list that stands on several is not that list
  const whole = (id) => (tab && tabs(id).length > 1 && tabs(id).includes(tab) ? null : id);
  if (its.length < 2) return its.length ? whole(its[0]) : null;
  const named = tab ? its.filter((id) => tabs(id).includes(tab)) : [], alike = heads.length ? its.filter((id) => files[id].cols?.length && files[id].cols.every((c) => c.heading === "tab" || heads.includes(fold(c.said ?? c.heading)))) : [], one = named.length ? named : alike;
  return one.length === 1 ? whole(one[0]) : null;
}
export function tookAt(sheets, id, files = {}) { const on = (sheets ?? []).map((s) => ({ at: s.at, is: listOf(s, files) })); return (on.find((s) => s.is === id) ?? on.find((s) => s.is == null))?.at ?? null; }
/**
 * Lines that came off the list's own file are the list. Without that the names have to be the same and so does what stands on the lines, or, where the
 * software keeps less of each line, a word of the two names: then one list at most is that software's, never every list that names the same jobs.
 */
export function copiesOf(ont, kinds, { namesOf = (k) => new Set(k.names ?? []), files = {} } = {}) {
  if (!kinds.length) return [];
  const took = (k, id) => (k.sheets ?? []).some((s) => listOf(s, files) === id), alone = (f) => onFile(files, f).length === 1;
  // filled from another tab of this list's own workbook and never from this one: what the two share is the workbook
  const beside = (k, id) => !took(k, id) && (k.sheets ?? []).some((s) => { const o = listOf(s, files); return o && o !== id && files[o]?.files?.some((f) => files[id]?.files?.includes(f)); });
  const found = Object.entries(ont.kinds).filter(([id, d]) => d.own && !ont.hides?.(id)).flatMap(([id, d]) => {
    const rows = ont.things(id), mine = files[id]?.files ?? [], ours = mine.filter(alone), lines = (k, fs) => fs.reduce((t, f) => t + (k.from?.[f] ?? 0), 0), kept = (k) => { const names = namesOf(k); return rows.filter((x) => names.has(fold(x._title)) || names.has(fold(x._key))).length; }, is = (k, n, sure) => [{ sure, n, copy: { kind: id, live: k.kind, plural: k.plural, piece: k.piece, more: rows.length - n } }];
    if (!rows.length) return [];
    // a file of several lists says how many lines came off it, and not of which: counted only where no name is met
    const filled = kinds.filter((k) => took(k, id)).map((k) => ({ k, n: Math.max(Math.min(rows.length, lines(k, ours)), kept(k)) || Math.min(rows.length, lines(k, mine)) })).sort((a, b) => b.n - a.n)[0];
    if (filled?.n) return is(filled.k, filled.n, true);
    // the lines the software took off the very files this list came in on: a line with no name of its own is known by that alone
    const off = kinds.map((k) => ({ k, n: Math.min(rows.length, lines(k, ours)) })).sort((a, b) => b.n - a.n)[0];
    if (off.n && off.n >= rows.length * SAME) return is(off.k, off.n, true);
    if (rows.length < FEW) return [];
    const held = kinds.filter((k) => !beside(k, id)).map((k) => ({ k, n: kept(k) })).filter((h) => h.n >= FEW && h.n >= rows.length * SAME).sort((a, b) => b.n - a.n);
    const sure = held.find((h) => carried(d, rows, h.k)); if (sure) return is(sure.k, sure.n, true);
    const words = wordsOf(d), like = held.find((h) => [...wordsOf(h.k)].some((w) => words.has(w)));
    return like ? is(like.k, like.n, false) : [];
  });
  return found.filter((f) => f.sure || !found.some((o) => o !== f && o.copy.live === f.copy.live && (o.sure || o.n > f.n))).map((f) => f.copy);
}
