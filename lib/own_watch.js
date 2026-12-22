/**
 * What is new on the owner's lists (docs/build/FDE.md, "What Hubris watches"): a kept list says who is on it; this says
 * who came onto it and who left since the last look, so the same name is not news every morning.
 *
 * A look is one line in the client's log, `lists_watched`, written by the hourly pass on the owner's morning
 * (lib/owner_mornings.js) and only when something moved. The newest line is the whole memory:
 *
 *   { day, lists: { [list name]: { id, on: { [key]: [name, day it came on, or null] }, off: { [key]: [name, day it left] } } } }
 *
 * null is a name that was there at the first look: what the list found, never news. A list is looked at on the days it
 * shows, so a Friday list is set beside last Friday's.
 *
 *   lookAt(list, inputs, asOf, { today, last })   { look, moved, news: [{ name, total, came: [who], left: [who] }] }
 *   newsOf(o, r, inputs, { today, last })         one list on Today, r its keptResult: { isNew(who), left: [who] }, or
 *                                                 null before its first look. A name stays news for NEWS_DAYS
 *
 * One name is one entry: a second late invoice from an account already on the list is not told as new.
 * Pure: no clock, no storage. Nothing here sends anything.
 */
import { businessKey } from "./importer.js";
import { MAX_ROWS, remember } from "./model.js";
import { dueOn, keptResult, namedLists } from "./own.js";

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
const get = (map, k) => (map && Object.hasOwn(map, k) ? map[k] : undefined);
const ownEntry = (last, o) => { const e = get(last?.lists, o.name); return e?.id === idOf(o) ? e : null; };

/** A query with no grouping has one row, the whole business: it is on the list or not, and has no name to give. */
export const WHOLE = "All of it";

/**
 * Who a row is, whatever way the files write it today: an item by its code, a business by its key (lib/importer.js), so
 * a changed spelling is not somebody new. A row that names two things ("a supplier · an item") is both.
 */
function keysOf(inputs) {
  const codes = remember(inputs?.rows, "watched items", [inputs?.rows?.length], () => {
    const made = new Map();
    for (const r of inputs?.rows ?? []) if (r.what && !made.has(r.what)) made.set(r.what, r.code ?? r.what);
    return made;
  });
  return (who) => String(who).split(" · ").map((p) => (codes.has(p) ? `#${codes.get(p)}` : businessKey(p) || p)).join(" · ");
}

/**
 * Whether a list can be watched name by name today. One this release can't work out as it was kept (held, or shown from
 * its earlier version: lib/own.js keptResult) is not: its names moved with the release, not with the business.
 */
const watchable = (r) => !r.needs && !r.held && !r.recalled && !r.cut && r.total <= MAX_NAMES;

/** One list's names set beside what it held: who came on, who left, and what to hold from now. */
function compare(e, rows, keyOf, today) {
  const now = new Map(rows.map((r) => [keyOf(r.who), r.who]));
  const came = [], left = [], on = new Map(), off = new Map();
  for (const [key, who] of now) {
    const held = get(e.on, key);
    if (held) { on.set(key, [who, held[1]]); continue; }
    // one that left days ago and is back is on the edge of the list's line, not news a second time
    const back = recent(get(e.off, key)?.[1], today);
    on.set(key, [who, back ? null : today]);
    if (!back) came.push(who);
  }
  for (const [key, [who, day]] of Object.entries(e.off ?? {})) if (!now.has(key) && recent(day, today)) off.set(key, [who, day]);
  for (const [key, [who]] of Object.entries(e.on)) if (!now.has(key)) { left.push(who); off.set(key, [who, today]); }
  return { came, left, on: Object.fromEntries(on), off: Object.fromEntries(off), moved: left.length > 0 || [...now.keys()].some((k) => !get(e.on, k)) };
}

export function lookAt(list, inputs, asOf, { today, last = null } = {}) {
  const lists = new Map(), news = [], keyOf = keysOf(inputs);
  let moved = false;
  for (const o of namedLists(list)) {
    const e = ownEntry(last, o);
    const r = dueOn(o, today) ? keptResult(o, inputs, asOf, { max: MAX_NAMES + 1 }) : null;
    // not its day, a file it needs is missing, or it is too long to watch: what it held stays as it was
    if (!r || !watchable(r)) { if (e) lists.set(o.name, e); continue; }
    if (!e) {
      lists.set(o.name, { id: idOf(o), on: Object.fromEntries(r.rows.map((x) => [keyOf(x.who), [x.who, null]])), off: {} });
      moved = true;
      continue;
    }
    const c = compare(e, r.rows, keyOf, today);
    lists.set(o.name, c.moved ? { id: e.id, on: c.on, off: c.off } : e);
    moved ||= c.moved;
    if (c.came.length || c.left.length) news.push({ name: o.name, total: r.total, came: c.came, left: c.left });
  }
  return { look: { day: today, lists: Object.fromEntries(lists) }, moved, news };
}

export function newsOf(o, r, inputs, { today, last = null } = {}) {
  const e = ownEntry(last, o);
  if (!e || !watchable(r)) return null;
  const keyOf = keysOf(inputs), c = compare(e, r.rows, keyOf, today);
  return { isNew: (who) => who !== WHOLE && recent(get(c.on, keyOf(who))?.[1], today), left: Object.values(c.off).filter(([who, day]) => who !== WHOLE && recent(day, today)).map(([who]) => who) };
}
