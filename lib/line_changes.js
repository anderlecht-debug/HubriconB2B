/**
 * Who changed what is kept on a line of the business's own lists, from what, and when (docs/build/ACCESS.md, "Who changed a line"). A manager may change what
 * a line says, since that is their daily work, so each change is kept beside the lines and the owner reads it there and can put it back.
 *
 *   setup.line_changes  [{ kind, key, at, by: { id, name, role }, was: { property: value | null }, now: { ... }, (a day a file gave with a time: "2026-04-09 19:40", lib/day_time.js) ai?: [property], back?, file?, gone? }], the newest last, MOST in
 *                       all of those typed, and MOST_FILED of those a file made (file: its name), so one long file never takes the place of what was typed
 *
 *   lineChanged(before, after, { kind, key, to, by, at, back })   after, with the change of that one line kept. to: its key now, where it took a new name
 *   fileChanged(setup, kind, changed, { by, at, name })   the setup with what a file said otherwise on lines that were there, a box that stood empty included, and the lines it no longer has. changed: [{ key, values: [{ p, was, now, said?: [was, now], with their times }], file?, gone?: what that line was called }]
 *   fileOut(setup, kind, at)         and without them, where that file is taken back out
 *   filedAt(setup, { at, name })     what one file changed, in the order of its lines
 *   changesOn(setup, kind, key)      those of one line, or of a whole list with no key, the newest first
 *   rowAt(setup, kind, key)          the line itself, as it is kept
 *   stands(change, row)              whether the line still says what this change left on it: only then can it be put back
 *   keyMoved(setup, kind, key, to)   the setup with them under a line's new name
 *   propsMoved(setup, kind, to)      and with properties under their new names ({ was: is })
 *
 * Pure: no clock, no storage.
 */
import { withTime } from "./day_time.js";
import { fold, heldRows } from "./ontology.js";

export const MOST = 300, MOST_FILED = 1000;
const list = (setup) => (Array.isArray(setup?.line_changes) ? setup.line_changes : []);
const none = (v) => v == null || v === "", put = (setup, all) => ({ ...setup, line_changes: all });
const room = (all) => { let typed = MOST, filed = MOST_FILED; return all.toReversed().filter((c) => (c.file ? filed-- : typed--) > 0).toReversed(); };
/** How a row came to be, and what an assistant gave of it, are no values of the line. */
const NOT_SAID = new Set(["by", "ai"]);
export const rowAt = (setup, kind, key) => { const name = setup?.kinds?.[kind]?.key; return name ? heldRows(setup, kind).findLast((r) => fold(r?.[name]) === key) ?? null : null; };

export function lineChanged(before, after, { kind, key, to = key, by = null, at = null, back = false }) {
  const a = rowAt(before, kind, key), b = rowAt(after, kind, to); if (!a || !b) return after;
  const ps = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((p) => !NOT_SAID.has(p) && (none(a[p]) ? !none(b[p]) : a[p] !== b[p])); if (!ps.length) return after;
  const of = (r) => Object.fromEntries(ps.map((p) => [p, none(r[p]) ? null : r[p]])), ai = ps.filter((p) => a.ai?.[p] !== undefined && a.ai[p] === a[p]);
  return put(after, room([...list(after), { kind, key: to, at, by: by ? { id: by.id ?? null, name: by.name ?? null, role: by.role ?? null } : null, was: of(a), now: of(b), ...(ai.length ? { ai } : {}), ...(back ? { back: true } : {}) }]));
}
/** A box that stood empty and was filled in is changed like any other: "Came back" with a day in it says the thing is back. */
export function fileChanged(setup, kind, changed, { by = null, at = null, name = "" }) {
  const who = by ? { id: by.id ?? null, name: by.name ?? null, role: by.role ?? null } : null, of = (vs, k) => Object.fromEntries(vs.map((v) => { const x = v.said ? v.said[k === "was" ? 0 : 1] : v[k]; return [v.p, none(x) ? null : x]; }));
  const mine = changed.flatMap((c) => (c.gone ? [{ kind, key: c.key, at, by: who, was: {}, now: {}, gone: c.gone, file: c.file ?? name }] : c.values.length ? [{ kind, key: c.key, at, by: who, was: of(c.values, "was"), now: of(c.values, "now"), file: c.file ?? name }] : []));
  return mine.length ? put(setup, room([...list(setup), ...mine])) : setup;
}
export function fileOut(setup, kind, at) {
  const left = list(setup).filter((c) => !(c.file && c.kind === kind && c.at === at)); if (left.length === list(setup).length) return setup;
  const { line_changes: _, ...rest } = setup; return left.length ? put(rest, left) : rest;
}
export const filedAt = (setup, { at, name }) => list(setup).filter((c) => c.file === name && c.at === at);
export const changesOn = (setup, kind, key = null) => list(setup).filter((c) => c?.kind === kind && (key == null || c.key === key)).reverse();
export const stands = (c, row) => Boolean(row) && !c.gone && Object.entries(c.now).every(([p, v]) => (none(v) ? none(row[p]) : withTime(row, p) === v));
export const keyMoved = (setup, kind, key, to) => (list(setup).some((c) => c.kind === kind && c.key === key) ? put(setup, list(setup).map((c) => (c.kind === kind && c.key === key ? { ...c, key: to } : c))) : setup);
export function propsMoved(setup, kind, to) {
  const re = (o) => Object.fromEntries(Object.entries(o).map(([p, v]) => [to[p] ?? p, v]));
  return list(setup).some((c) => c.kind === kind) ? put(setup, list(setup).map((c) => (c.kind === kind ? { ...c, was: re(c.was), now: re(c.now), ...(c.ai ? { ai: c.ai.map((p) => to[p] ?? p) } : {}) } : c))) : setup;
}
