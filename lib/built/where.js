/**
 * One condition set against one thing: { property, op, value }, as hub.read's where, Today, a reminder and a rule all say it (docs/build/BUILDER.md, sections 2
 * and 3). One place, so what a rule holds is what a read would find. Pure: no clock of its own, no storage.
 *
 *   whereOf({ zone, now, day })   -> { valueFor(field, value, on), holds(row, condition, field, on), passes(row, condition, field, on) }. passes also takes a value that is
 *                                    another property of the same row, { property }. on: the day it is looked at, today unless said
 *   dayOf(v, today)               "today", "+3", "-30" or a day written out -> the day, or null
 */
import { fold } from "../ontology.js";
import { isTime, msOf, timeOf } from "./time.js";

const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
export const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const isDay = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && addDays(s, 0) === s;
export const dayOf = (v, today) => (v === "today" ? today : typeof v === "string" && /^[+-]\d{1,4}$/.test(v) ? addDays(today, Number(v)) : isDay(v) ? v : null);

export function whereOf(clock) {
  const { day } = clock;
  const valueFor = (f, v, on = day) => (f.type === "date" && typeof v === "string" ? dayOf(v, on) ?? v : v);
  const same = (a, b) => (typeof a === "string" && typeof b === "string" ? fold(a) === fold(b) : a === b);
  const holds = (r, c, f, on = day) => {
    if (f.type === "time" && !["empty", "filled", "contains"].includes(c.op)) return timeHolds(r[c.property] ?? null, c, on);
    const x = r[c.property] ?? null, v = c.op === "in" ? c.value.map((y) => valueFor(f, y, on)) : valueFor(f, c.value, on);
    switch (c.op) {
      case "empty": return x === null || x === "";
      case "filled": return x !== null && x !== "";
      case "=": return x !== null && same(x, v);
      case "!=": return x === null || !same(x, v);
      case "in": return x !== null && v.some((y) => same(x, y));
      case "contains": return x !== null && fold(String(x)).includes(fold(String(v)));
      default: if (x === null || typeof x !== typeof v) return false; return c.op === "<" ? x < v : c.op === "<=" ? x <= v : c.op === ">" ? x > v : x >= v;
    }
  };
  /** A time beside a day is looked at as the day it is on; beside another time, as the moment it was. */
  const timeHolds = (x, c, on) => {
    if (x === null) return c.op === "!=";
    const cmp = (v) => { const d = dayOf(v, on); if (d) return x.slice(0, 10) < d ? -1 : x.slice(0, 10) > d ? 1 : 0; const t = timeOf(v, { ...clock, day: on }); return isTime(t) ? Math.sign(msOf(x) - msOf(t)) : null; };
    if (c.op === "in") return c.value.some((v) => cmp(v) === 0);
    const n = cmp(c.value); if (n === null) return c.op === "!=";
    return c.op === "=" ? n === 0 : c.op === "!=" ? n !== 0 : c.op === "<" ? n < 0 : c.op === "<=" ? n <= 0 : c.op === ">" ? n > 0 : n >= 0;
  };
  /** One property of a thing beside another of it. Where either isn't filled in, nothing is known, and it doesn't hold. */
  const besideHolds = (r, c, f) => {
    const a = r[c.property] ?? null, b = r[c.value.property] ?? null; if (a === null || b === null) return false;
    const n = f.type === "time" ? Math.sign(msOf(a) - msOf(b)) : same(a, b) ? 0 : a < b ? -1 : 1;
    return c.op === "=" ? n === 0 : c.op === "!=" ? n !== 0 : c.op === "<" ? n < 0 : c.op === "<=" ? n <= 0 : c.op === ">" ? n > 0 : n >= 0;
  };
  const passes = (r, c, f, on) => (isObject(c.value) ? besideHolds(r, c, f) : holds(r, c, f, on));
  return { valueFor, holds, passes };
}
