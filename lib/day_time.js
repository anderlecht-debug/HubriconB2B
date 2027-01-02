/**
 * The time a box of their sheet says beside its day: "4/9/26 7:40 PM" under "OK to go back in". The day is the value, so it sorts, counts and filters as a day, and the
 * time stands beside it in row._wrote (lib/pile_keep.js) as "2026-04-09 19:40": the day it goes with, the time, and any words after it. It counts only while the box
 * still says that day, so a day somebody typed since never carries the time of the one before it, and a box they emptied never says it. Midnight is how a spreadsheet
 * keeps a plain day, so it is no time. A box that is empty keeps its words in the same place ("ASAP"), which are never in that form.
 *
 *   stampOf(day, raw)     "2026-04-09 19:40", from what the box says, or null where it says no time
 *   isStamp(v)            is it one
 *   withTime(x, p)        what a thing says under a property: the day with its time where it has one, else its value
 *   inBox(x, p)           the same, and the words of an empty box where there are any: what a printed page, a download and a list of a file show
 *   wordsIn(x, p)         the words alone, or null
 *   timeSaid(v)           "7:40 PM" of a day with its time, or ""
 *   dayAndTime(v)         "Apr 9, 2026 7:40 PM", as a person writes one and every reader of days here reads it
 *   dayWords(iso)         "Apr 9, 2026"
 * Pure.
 */
const STAMP = /^\d{4}-\d\d-\d\d \d\d:\d\d(?: |$)/, MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CLOCK = /(?<![\d:])(\d{1,2}):(\d\d)(?::\d\d(?:\.\d+)?)?(?:\s*([ap])\.?\s?m\b\.?)?\s*(.*)$/i, ZONE = /^(?:UTC|[+-]\d\d:?\d\d)$/;
const none = (v) => v == null || v === "";

export const isStamp = (v) => typeof v === "string" && STAMP.test(v);
export function stampOf(day, raw) {
  const m = CLOCK.exec(String(raw ?? "").replace(/\s+/g, " ").trim()); if (!m || !/^\d{4}-\d\d-\d\d$/.test(day ?? "")) return null;
  const half = m[3]?.toLowerCase(), h = half && +m[1] <= 12 ? (+m[1] % 12) + (half === "p" ? 12 : 0) : +m[1], rest = m[4].trim().replace(/^Z$/i, "UTC"); if (h > 23 || +m[2] > 59) return null;
  return h || +m[2] || (rest && !ZONE.test(rest)) ? `${day} ${String(h).padStart(2, "0")}:${m[2]}${rest ? ` ${rest}` : ""}`.slice(0, 120) : null;
}
export const withTime = (x, p) => { const v = x?.[p], w = x?._wrote?.[p]; return typeof v === "string" && isStamp(w) && w.startsWith(`${v} `) ? w : v; };
export const wordsIn = (x, p) => { const w = x?._wrote?.[p]; return none(x?.[p]) && typeof w === "string" && w && !isStamp(w) ? w : null; };
export const inBox = (x, p) => wordsIn(x, p) ?? withTime(x, p);
export const timeSaid = (v) => (isStamp(v) ? `${+v.slice(11, 13) % 12 || 12}:${v.slice(14, 16)} ${+v.slice(11, 13) < 12 ? "AM" : "PM"}${v.slice(16)}` : "");
export const dayWords = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
export const dayAndTime = (v) => (isStamp(v) ? `${dayWords(v)} ${timeSaid(v)}` : v);
