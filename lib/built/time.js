/**
 * A day and a clock time in what a piece keeps (docs/build/BUILDER.md, section 2): kept as "2026-06-05T14:30-05:00", the time on the wall where the
 * business is and how far that is from UTC on that day, so hours between two are right past midnight and over a change of the clocks.
 *
 *   isTime(v)                          is it one, as kept
 *   stampAt(ms, zone)                  the moment, as kept
 *   timeOf(v, { zone, now, day })      what somebody typed, as kept: "now", "14:30", "2:30 pm", "2026-06-05T14:30", or one with its own offset.
 *                                      null when it isn't a time; { say } when the clocks skip it
 *   msOf(v)                            the moment, to put two in order; hoursBetween(a, b), null when either isn't there
 *   timeWords(v)                       "2:30 pm"
 *   dayShort(day, now)                 "Fri Jun 5", with the year when it isn't this one: the same way kit.day says it
 * Pure: the clock is given.
 */
const KEPT = /^\d{4}-\d\d-\d\dT\d\d:\d\d[+-]\d\d:\d\d$/, two = (n) => String(n).padStart(2, "0");
export const isTime = (v) => typeof v === "string" && KEPT.test(v) && !Number.isNaN(Date.parse(v));
export const msOf = (v) => (isTime(v) ? Date.parse(v) : null);
export const hoursBetween = (a, b) => (isTime(a) && isTime(b) ? (Date.parse(b) - Date.parse(a)) / 3600000 : null);

const clocks = new Map(), clockOf = (zone) => clocks.get(zone) ?? clocks.set(zone, new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })).get(zone);
const wall = (ms, zone) => { const p = Object.fromEntries(clockOf(zone).formatToParts(ms).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
export function stampAt(ms, zone) {
  const at = Math.floor(ms / 60000) * 60000, w = wall(at, zone), off = Math.round((Date.parse(`${w}Z`) - at) / 60000), a = Math.abs(off);
  return `${w}${off < 0 ? "-" : "+"}${two(Math.floor(a / 60))}:${two(a % 60)}`;
}
/** The time on the wall there, as a moment. Two moments have it when the clocks go back: the first is meant. None has it when they go forward. */
function momentOf(w, zone) {
  const near = Date.parse(`${w}Z`); if (Number.isNaN(near)) return undefined;
  const fits = [...new Set([-26, -13, 0, 13, 26].map((h) => { const s = stampAt(near + h * 3600000, zone); return Date.parse(`${w}${s.slice(16)}`); }))].filter((ms) => wall(ms, zone) === w);
  return fits.length ? Math.min(...fits) : null;
}
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayShort = (iso, now) => { const d = new Date(`${iso}T00:00:00Z`); return `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}${iso.slice(0, 4) === now.slice(0, 4) ? "" : `, ${iso.slice(0, 4)}`}`; };
export function timeWords(v) { const m = /T(\d\d):(\d\d)/.exec(v ?? ""); return m ? `${+m[1] % 12 || 12}:${m[2]} ${+m[1] < 12 ? "am" : "pm"}` : ""; }
export function timeOf(v, { zone, now, day }) {
  if (typeof v !== "string") return null;
  const t = v.trim(); if (t.toLowerCase() === "now") return stampAt(now, zone);
  const clock = /^(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\.?$/i.exec(t) ?? /^(\d{1,2}):(\d\d)$/.exec(t);
  let w = null;
  if (clock) { let h = +clock[1]; const m = +(clock[2] ?? 0); if (m > 59 || (clock[3] ? h < 1 || h > 12 : h > 23)) return null; if (clock[3]) h = (h % 12) + (/p/i.test(clock[3]) ? 12 : 0); w = `${day}T${two(h)}:${two(m)}`; }
  else {
    const m = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d)(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:?\d\d)?$/.exec(t); if (!m) return null;
    // Date.parse takes February 30: the day has to be one there is
    if (Number.isNaN(Date.parse(`${m[1]}T${m[2]}Z`)) || new Date(`${m[1]}T00:00Z`).toISOString().slice(0, 10) !== m[1] || m[2] > "23:59") return null;
    if (m[3]) return stampAt(Date.parse(`${m[1]}T${m[2]}${m[3]}`), zone);
    w = `${m[1]}T${m[2]}`;
  }
  const ms = momentOf(w, zone);
  if (ms === null) return { say: `There is no ${timeWords(w)} that day: the clocks go forward over it.` };
  return ms === undefined ? null : stampAt(ms, zone);
}
