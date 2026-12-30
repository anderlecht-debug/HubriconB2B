/**
 * The date and time where the business is, and a day in words. Hubris reads and says days in the owner's own time
 * zone (setup.timezone), never the server's.
 *
 *   localNow(now, timeZone)   -> { date: "YYYY-MM-DD", minutes } where the business is
 *   dayWords(iso)             -> "Thursday 3 December"
 *   shortDay(iso)             -> "Dec 9"
 *   withDay(inputs, now)      -> a business's files with the day it is there as today, so what is entered by hand (a
 *                                permit's last day, a job's due day) is counted from it and not from the last invoice
 *   datedStore(store, now)    -> the store, every reading of the files carrying that day; now: the clock, a function
 */
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "Dec 9". Here and not in lib/owner_gaps.js, since the browser reads it too (scripts/browser-graph.test.mjs). */
export const shortDay = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso)) ? `${MONTHS[+String(iso).slice(5, 7) - 1].slice(0, 3)} ${+String(iso).slice(8, 10)}` : "");
/** "Thursday 3 December". */
export const dayWords = (iso) => { const d = new Date(`${iso}T00:00:00Z`); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };

// the same files on the same day are the same object, so what was worked out from them once (the map, the lists) is kept
const dayed = new WeakMap();
export function withDay(inputs, now) {
  if (!inputs) return inputs;
  const today = localNow(new Date(now), inputs.setup?.time_zone ?? inputs.setup?.timezone ?? "America/Chicago").date, had = dayed.get(inputs);
  if (had?.today === today) return had;
  const made = { ...inputs, today };
  dayed.set(inputs, made);
  return made;
}
export function datedStore(store, now) {
  const inputs = async (...asked) => withDay(await store.inputs(...asked), now());
  return new Proxy(store, { get: (s, name) => (name === "inputs" ? inputs : s[name]) });
}

/** Today's date and minutes past midnight where the business is. */
export function localNow(now, timeZone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}
