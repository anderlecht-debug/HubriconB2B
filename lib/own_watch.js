/**
 * What is new on the owner's lists (docs/build/FDE.md, "What Hubris watches"): a kept list says who is on it; this says
 * who came onto it and who left since the last look, so the same name is not news every morning.
 *
 * A look is one line in the client's log, `lists_watched`, written by the hourly pass on the owner's morning
 * (lib/owner_mornings.js) and only when something moved. The newest line is the whole memory:
 *
 *   { day, lists: { [list name]: { id, on: { [who]: day it came on, or null }, off: { [who]: day it left } } } }
 *
 * null is a name that was there at the first look: what the list found, never news. A list is looked at on the days it
 * shows, so a Friday list is set beside last Friday's.
 *
 *   lookAt(list, inputs, asOf, { today, last })   { look, moved, news: [{ name, total, came: [who], left: [who] }] }
 *   newsOf(o, rows, total, { today, last })       one list on Today: { came: Set of who, left: [who] }, or null before
 *                                                 its first look. A name stays news for NEWS_DAYS
 *
 * One name is one entry: a second late invoice from an account already on the list is not told as new.
 * Pure: no clock, no storage. Nothing here sends anything.
 */
import { MAX_ROWS } from "./model.js";
import { dueOn, isList, ownResult } from "./own.js";

/** How long a name reads as new, or as just off the list. */
export const NEWS_DAYS = 7;
/**
 * A list longer than this isn't watched name by name. A query hands back at most MAX_ROWS rows, so at that length a
 * name could come and go with nothing changed.
 */
export const MAX_NAMES = MAX_ROWS - 1;
const DAY = 86400000;
const daysSince = (then, today) => Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${then}T00:00:00Z`)) / DAY);
const recent = (then, today) => then != null && daysSince(then, today) < NEWS_DAYS;

/** Which list this is: one taken out and kept again under the same name, or changed, starts over. */
const idOf = ({ name: _n, asked: _a, ...o }) => JSON.stringify(o);
const ownEntry = (last, o) => { const l = last?.lists; const e = l && Object.hasOwn(l, o.name) ? l[o.name] : null; return e?.id === idOf(o) ? e : null; };
const get = (map, k) => (map && Object.hasOwn(map, k) ? map[k] : undefined);

/** One list's names set beside what it held: who came on, who left, and what to hold from now. */
function compare(e, names, today) {
  const now = new Set(names);
  const came = [], on = [], off = [];
  for (const who of now) {
    const since = get(e.on, who);
    if (since !== undefined) { on.push([who, since]); continue; }
    // one that left days ago and is back is on the edge of the list's line, not news a second time
    const back = recent(get(e.off, who), today);
    on.push([who, back ? null : today]);
    if (!back) came.push(who);
  }
  const left = Object.keys(e.on).filter((who) => !now.has(who));
  for (const [who, day] of Object.entries(e.off ?? {})) if (!now.has(who) && recent(day, today)) off.push([who, day]);
  for (const who of left) off.push([who, today]);
  return { came, left, on: Object.fromEntries(on), off: Object.fromEntries(off) };
}

export function lookAt(list, inputs, asOf, { today, last = null } = {}) {
  const lists = {}, news = [];
  let moved = false;
  for (const o of (Array.isArray(list) ? list : []).filter(isList)) {
    const e = ownEntry(last, o);
    if (!dueOn(o, today)) { if (e) lists[o.name] = e; continue; }
    const r = ownResult(o, inputs, asOf, { max: MAX_NAMES + 1 });
    // a file it needs is missing, or it is too long to watch: what it held stays as it was
    if (r.needs || r.total > MAX_NAMES) { if (e) lists[o.name] = e; continue; }
    const names = r.rows.map((x) => x.who);
    if (!e) {
      lists[o.name] = { id: idOf(o), on: Object.fromEntries(names.map((who) => [who, null])), off: {} };
      moved = true;
      continue;
    }
    const c = compare(e, names, today);
    if (!c.came.length && !c.left.length && names.every((who) => get(e.on, who) !== undefined)) { lists[o.name] = e; continue; }
    lists[o.name] = { id: e.id, on: c.on, off: c.off };
    moved = true;
    if (c.came.length || c.left.length) news.push({ name: o.name, total: r.total, came: c.came, left: c.left });
  }
  return { look: { day: today, lists }, moved, news };
}

export function newsOf(o, rows, total, { today, last = null } = {}) {
  const e = ownEntry(last, o);
  if (!e || total > MAX_NAMES) return null;
  const c = compare(e, rows.map((r) => r.who), today);
  return { came: new Set(Object.keys(c.on).filter((who) => recent(c.on[who], today))), left: Object.keys(c.off).filter((who) => recent(c.off[who], today)) };
}
