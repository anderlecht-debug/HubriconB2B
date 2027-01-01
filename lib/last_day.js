/**
 * The day a business's files run to: what every "days since", "late" and "in the last year" is counted from.
 *
 * It is the latest day on the lines, except that a day still to come is not one the files have reached. One invoice
 * typed for next month (or for 2027 in place of 2026) used to move "today" on by weeks, and every customer who is on
 * time then read as late. So a line dated after the calendar's tomorrow does not say what day it is. Tomorrow itself is
 * believed: an owner ahead of our clock enters today's invoice while it is still yesterday here.
 *
 *   lastDay(lines, today)   the last day the lines reach, or "" where there are none.
 *                           today: the real day where the server gave it (inputs.today, lib/local_time.js withDay).
 *                           With none, or where every line is still to come, it is simply the latest day.
 *   aheadOf(lines, today)   the lines dated after that. They stay the sales they are, owed until they are paid
 *   daysAhead(days, today, waits)   the days still to come among a file's own, in order. An order or a count waits for its
 *                           day before it is on the map (waits), so tomorrow's is still to come; an invoice's is not
 *   linesTo(lines, day)     the lines up to a day: what reads a rhythm, a year or a trend is given these, so what is
 *                           still to come is never counted as if it had happened
 *
 *   inLast(n)               "in the last n days", the one place it is worked out: the day a date must be on or after, as a list's condition says
 *                           it. The files' last day is itself one of the n, so 30 days start 29 days before it. A figure of how many days ago
 *                           something was is in the last n days when it is under n (lib/own.js)
 *   firstOf(n, end)         the same day on the calendar, for what is counted between two days (lib/ask.js)
 *
 * Every file in lib/ takes the day from here and none works it out by itself (lib/last_day.test.mjs). Worked out once
 * for one reading of the files, since one screen asks for it many times. Pure: no clock, no storage, no network.
 */
const DAY = 86400000, kept = new WeakMap();
const nextDay = (iso) => new Date(Date.parse(`${iso}T00:00:00Z`) + DAY).toISOString().slice(0, 10);

export const inLast = (n) => `${n - 1} days ago`;
export const firstOf = (n, end) => new Date(Date.parse(`${end}T00:00:00Z`) - (n - 1) * DAY).toISOString().slice(0, 10);

export function lastDay(lines, today = null) {
  if (!lines?.length) return "";
  const had = kept.get(lines);
  if (had?.n === lines.length && had.today === today) return had.day;
  const upTo = today ? nextDay(today) : null;
  let all = "", day = "";
  for (const { when } of lines) { if (when > all) all = when; if (when > day && !(upTo && when > upTo)) day = when; }
  day ||= all;
  kept.set(lines, { n: lines.length, today, day });
  return day;
}
export function aheadOf(lines, today = null) {
  const day = lastDay(lines, today);
  return today ? (lines ?? []).filter((r) => r.when > day) : [];
}
export const daysAhead = (days, today, waits = false) => { const to = today && (waits ? today : nextDay(today)); return to ? days.filter((d) => d > to).sort() : []; };
/** The lines up to a day: the same list where none is later, so what was worked out from it once is kept. */
const cuts = new WeakMap();
export function linesTo(lines, day) {
  if (!lines?.length || !day) return lines;
  const had = cuts.get(lines);
  if (had?.n === lines.length && had.day === day) return had.out;
  const out = lines.some((r) => r.when > day) ? lines.filter((r) => !(r.when > day)) : lines;
  cuts.set(lines, { n: lines.length, day, out });
  return out;
}
