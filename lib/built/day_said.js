/**
 * What a rule asks of a day, in words an owner reads once and gets right (lib/built/rules_stand.js, lib/built/remind.js). "Under 150 days before that day" says the opposite of
 * what "out since < -150" holds, so a day is before or after, and more or less than so many days from it.
 *
 *   daySays(op, value, now)   -> "is more than 150 days before that day", or null where the value is no day counted from now and no day of the calendar. now: "that day", "that morning"
 * Pure.
 */
const n$ = (n) => `${n.toLocaleString("en-US")} ${n === 1 ? "day" : "days"}`, BARE = { "=": "is", "!=": "isn't", "<": "is before", "<=": "is on or before", ">": "is after", ">=": "is on or after" };
/** One that is so many days off: how far before, or after. The far side of it is said too where the words alone would leave it out. */
const OFF = {
  before: { "<": (d) => `is more than ${d} before`, "<=": (d) => `is ${d} or more before`, ">": (d) => `is less than ${d} before, or later than,`, ">=": (d) => `is ${d} or less before, or later than,`, "=": (d) => `is ${d} before`, "!=": (d) => `isn't ${d} before` },
  after: { ">": (d) => `is more than ${d} after`, ">=": (d) => `is ${d} or more after`, "<": (d) => `is less than ${d} after, or earlier than,`, "<=": (d) => `is ${d} or less after, or earlier than,`, "=": (d) => `is ${d} after`, "!=": (d) => `isn't ${d} after` },
};
export function daySays(op, value, now) {
  if (typeof value !== "string" || !Object.hasOwn(BARE, op)) return null;
  if (value === "today" || /^[+-]0+$/.test(value)) return `${BARE[op]} ${now}`;
  if (/^[+-]\d+$/.test(value)) return `${OFF[value[0] === "-" ? "before" : "after"][op](n$(Number(value.slice(1))))} ${now}`;
  return null;
}
/** The word between two days, or a day and one of the calendar: a day is before another, never under it. */
export const dayIs = (op) => BARE[op] ?? null;
