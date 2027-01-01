/**
 * Who changed what is kept on a line of the business's own lists, from what, and when (docs/build/ACCESS.md, "Who changed a line"). A manager may change what
 * a line says, since that is their daily work, so each change is kept beside the lines and the owner reads it there and can put it back.
 *
 *   setup.line_changes  [{ kind, key, at, by: { id, name, role }, was: { property: value | null }, now: { ... }, ai?: [property], back? }], the newest last, MOST in all
 *
 *   lineChanged(before, after, { kind, key, to, by, at, back })   after, with the change of that one line kept. to: its key now, where it took a new name
 *   changesOn(setup, kind, key)      those of one line, or of a whole list with no key, the newest first
 *   rowAt(setup, kind, key)          the line itself, as it is kept
 *   stands(change, row)              whether the line still says what this change left on it: only then can it be put back
 *   keyMoved(setup, kind, key, to)   the setup with them under a line's new name
 *   propsMoved(setup, kind, to)      and with properties under their new names ({ was: is })
 *
 * Pure: no clock, no storage.
 */
import { fold, heldRows } from "./ontology.js";

export const MOST = 300;
const list = (setup) => (Array.isArray(setup?.line_changes) ? setup.line_changes : []);
const none = (v) => v == null || v === "", put = (setup, all) => ({ ...setup, line_changes: all });
/** How a row came to be, and what an assistant gave of it, are no values of the line. */
const NOT_SAID = new Set(["by", "ai"]);
export const rowAt = (setup, kind, key) => { const name = setup?.kinds?.[kind]?.key; return name ? heldRows(setup, kind).findLast((r) => fold(r?.[name]) === key) ?? null : null; };

export function lineChanged(before, after, { kind, key, to = key, by = null, at = null, back = false }) {
  const a = rowAt(before, kind, key), b = rowAt(after, kind, to); if (!a || !b) return after;
  const ps = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((p) => !NOT_SAID.has(p) && (none(a[p]) ? !none(b[p]) : a[p] !== b[p])); if (!ps.length) return after;
  const of = (r) => Object.fromEntries(ps.map((p) => [p, none(r[p]) ? null : r[p]])), ai = ps.filter((p) => a.ai?.[p] !== undefined && a.ai[p] === a[p]);
  return put(after, [...list(after), { kind, key: to, at, by: by ? { id: by.id ?? null, name: by.name ?? null, role: by.role ?? null } : null, was: of(a), now: of(b), ...(ai.length ? { ai } : {}), ...(back ? { back: true } : {}) }].slice(-MOST));
}
export const changesOn = (setup, kind, key = null) => list(setup).filter((c) => c?.kind === kind && (key == null || c.key === key)).reverse();
export const stands = (c, row) => Boolean(row) && Object.entries(c.now).every(([p, v]) => (none(v) ? none(row[p]) : row[p] === v));
export const keyMoved = (setup, kind, key, to) => (list(setup).some((c) => c.kind === kind && c.key === key) ? put(setup, list(setup).map((c) => (c.kind === kind && c.key === key ? { ...c, key: to } : c))) : setup);
export function propsMoved(setup, kind, to) {
  const re = (o) => Object.fromEntries(Object.entries(o).map(([p, v]) => [to[p] ?? p, v]));
  return list(setup).some((c) => c.kind === kind) ? put(setup, list(setup).map((c) => (c.kind === kind ? { ...c, was: re(c.was), now: re(c.now), ...(c.ai ? { ai: c.ai.map((p) => to[p] ?? p) } : {}) } : c))) : setup;
}
