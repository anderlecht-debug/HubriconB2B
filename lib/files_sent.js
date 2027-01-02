/**
 * Every file the business was sent, and every one taken back out (docs/build/ONTOLOGY.md, "Everything at once"): who sent it, when, what it became, and who
 * may take it out. Kept in setup, so it stands whatever way a file came in: alone, in a pile, or as a sheet for a list of their own.
 *
 *   setup.files_sent   [{ name, at, by, kind?, rows }], the latest last; rows as lib/pile_page.js draws what a file became
 *   setup.files_out    [{ at, by, names, pack }], what was taken out and can be put back (lib/files_out.js), the latest last
 *   by                 { id, name, role } of the person; null where it was sent before this was kept (2026-12-30)
 *
 *   sentOf(setup)                         the files in now. A setup from before this was kept is read from its last pile and its last files
 *   addSent(setup, files, { at, by })     -> setup
 *   unsent(setup, is)                     -> setup, without the ones is(file) picks
 *   filesIn(setup)                        the files in now, the newest first, one sent again under its name once
 *   heldOf(inputs)                        how many lines of each sort are on the map now, however many files said them: { invoices: 1140, own_job: 93 }, null for a list they took off the map
 *   mayTakeOut(by, seat, me)              the owner any file, anybody else with a full seat what they sent themselves
 *   outsOf(setup, { seat, me, day, zone })   [{ at, day, n, names, who, can, lately }], what was taken out, the newest first. lately: in the last week
 * Pure.
 */
import { localNow, shortDay } from "./local_time.js";

export const MOST_SENT = 400;
const WEEK = 7 * 86400000;
const text = (v) => String(v ?? "").toLowerCase();

export function sentOf(setup) {
  if (Array.isArray(setup?.files_sent)) return setup.files_sent;
  const pile = (setup?.drop?.files ?? []).map((f) => ({ name: f.name, at: setup.drop.at, by: setup.drop.by ?? null, rows: f.rows })), have = new Set(pile.map((f) => text(f.name)));
  const alone = Object.entries(setup?.last_files ?? {}).filter(([, x]) => x?.name && !have.has(text(x.name))).map(([kind, x]) => ({ name: x.name, at: x.at, by: x.by ?? null, kind, rows: [{ lines: x.lines ?? 0, to: kind, says: "" }] }));
  return [...pile, ...alone].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}
export const addSent = (setup, files, { at, by = null }) => ({ ...setup, files_sent: [...sentOf(setup), ...files.map((f) => ({ name: f.name, at, by, ...(f.kind ? { kind: f.kind } : {}), rows: f.rows }))].slice(-MOST_SENT) });
export const unsent = (setup, is) => ({ ...setup, files_sent: sentOf(setup).filter((f) => !is(f)) });
export function filesIn(setup) {
  const at = new Map();
  // two of one name in one pile are two files; the same name on another day is that file again
  return sentOf(setup).toReversed().filter((f) => { const k = text(f.name), was = at.get(k); if (was == null) at.set(k, f.at); return was == null || was === f.at; });
}
/** How many lines of each sort are held now, by what a file's row says it became (its `to` or its `kind`). A line two files both have is one. */
export function heldOf(inputs) {
  const of = { invoices: inputs?.rows, bills: inputs?.bills, receivables: inputs?.owed, stock_count: inputs?.sheet, purchase_orders: inputs?.pos, statement: inputs?.statement }, size = (v) => (Array.isArray(v) ? v.length : v && typeof v === "object" ? Object.keys(v).length : null);
  const { kinds = {}, kinds_off: off = {}, entered = {} } = inputs?.setup ?? {}, gone = Object.keys(off ?? {}).filter((k) => !Object.hasOwn(kinds ?? {}, k));
  return { ...Object.fromEntries([...Object.entries(of), ...Object.entries(entered ?? {})].map(([k, v]) => [k, size(v)]).filter(([, n]) => n != null)), ...Object.fromEntries(gone.map((k) => [k, null])) };
}
export const mayTakeOut = (by, seat, me) => seat?.role === "owner" || Boolean(seat?.full && by?.id != null && String(by.id) === String(me));
export const NOT_YOUR_FILE = "The owner sent this, so only the owner can take it out.";
export const outsOf = (setup, { seat, me = null, day = "", zone = "America/Chicago" } = {}) => (seat?.full ? (setup?.files_out ?? []).toReversed().map((o) => ({ at: o.at, n: o.names.length, names: o.names, who: o.by?.id != null && String(o.by.id) === String(me) ? "You" : o.by?.name || (o.by?.role === "manager" ? "A manager" : "The owner"), can: mayTakeOut(o.by, seat, me), day: shortDay(localNow(new Date(o.at), zone).date), lately: !day || Date.parse(day) - Date.parse(o.at.slice(0, 10)) <= WEEK })) : []);
