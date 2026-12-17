/**
 * Standing orders (docs/history/SPEC.md section 11, part two, task 15b): a buyer's order placed again on its own,
 * every delivery day or every week on one delivery day, until the buyer pauses, skips, changes or stops it, or
 * the owner stops it. Pure: a standing order, the distributor's ordering settings and a moment in; what is due
 * out. No clock, no storage, no network, so the route, the hourly catch-up and the tests share it.
 *
 *   readStanding(sent, { usuals, suggestion, days })   -> { standing: { lines, every, day } } or { say }
 *   scheduleOf(s, days)                                -> the ISO weekdays it runs on
 *   runsOf(s, { days, cutoff, timeZone, now })         -> { reach, next, then, due, remind, missed, gone }
 *   standingView(list, { days, cutoff, timeZone, now, usuals }) -> what the buyer's page and the owner's panel show
 *
 * A standing order: { id, client_id, account, lines: [{ item, name, qty }], every: "delivery" | "week", day (ISO
 * weekday, for "week"), note, state: "active" | "paused" | "stopped", skip: [delivery dates], starts (the first
 * delivery it may place), through (the last delivery the catch-up has dealt with: placed, skipped or missed),
 * reminded (the last delivery the buyer was reminded of), history: [{ at, what, by, date }] }.
 *
 * When a run goes in: the order for delivery day D is placed PLACE_HOURS before the cut-off on the day before D,
 * the last moment an order still reaches D, at the account's own prices of that day. The hourly catch-up has
 * six passes to place it. After the cut-off the run is never placed late or for another day: it is missed, and
 * said. The buyer is reminded REMIND_HOURS before it is placed, when they left an email.
 */
import { dayWords, localNow, nextDelivery, weekday } from "./ordering.js";

const DAY = 86400000;
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;
const isoOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);
export const plusDays = (iso, n) => isoOf(dayNo(iso) + n);

/** At most four standing orders an account; placed six hours before the cut-off; the reminder a day before that. */
export const STANDING = { max: 4, placeHours: 6, remindHours: 24, keep: 20 };
export const WEEKDAY = [null, "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const SHORT = [null, "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const daysOf = (days) => (days?.length ? [...new Set(days)].sort((a, b) => a - b) : [1, 2, 3, 4, 5]);

/** "Mon and Thu", "Mon to Fri". */
function said(days) {
  const d = daysOf(days);
  if (d.length > 2 && d.every((x, i) => i === 0 || x === d[i - 1] + 1)) return `${SHORT[d[0]]} to ${SHORT[d.at(-1)]}`;
  return d.length === 1 ? SHORT[d[0]] : `${d.slice(0, -1).map((x) => SHORT[x]).join(", ")} and ${SHORT[d.at(-1)]}`;
}

/** "Every Mon and Thu" (every delivery day) or "Every Thursday". */
export const everyWords = (s, days) => (s.every === "week" ? `Every ${WEEKDAY[s.day]}` : `Every ${said(days)}`);

/** The moment a local date and time is, in the distributor's time zone. */
export function zonedInstant(date, hhmm, timeZone) {
  const [h, m] = String(hhmm).split(":").map(Number);
  const guess = Date.parse(`${date}T00:00:00Z`) + (h * 60 + (m || 0)) * 60000;
  const offset = (t) => { const l = localNow(new Date(t), timeZone); return dayNo(l.date) * 1440 + l.minutes - Math.floor(t / 60000); };
  const first = guess - offset(guess) * 60000;
  return new Date(guess - offset(first) * 60000);
}

/** The weekdays it runs on: every delivery day, or its one day while that is still a delivery day. */
export function scheduleOf(s, days) {
  const d = daysOf(days);
  return s.every === "week" ? d.filter((x) => x === s.day) : d;
}

/** When the run for delivery `date` is placed: PLACE_HOURS before the cut-off on the day before. */
export const placeAtOf = (date, { cutoff = "14:00", timeZone = "America/Chicago" } = {}) =>
  new Date(zonedInstant(plusDays(date, -1), cutoff, timeZone).getTime() - STANDING.placeHours * 3600000);

/**
 * Where a standing order stands at `now`. reach is the delivery an order placed now arrives on; next the first
 * run still to come (skipped or not), then the one after a skipped next; due the delivery to place now; remind
 * the delivery to remind the buyer of now; missed the runs whose cut-off passed with nothing placed; gone true
 * when its one day is no longer a delivery day.
 */
export function runsOf(s, { days, cutoff = "14:00", timeZone = "America/Chicago", now }) {
  const reach = nextDelivery({ days: daysOf(days), cutoff, timeZone, now }).date;
  const none = { reach, next: null, then: null, due: null, remind: null, missed: [], gone: false };
  if (s.state === "stopped") return none;
  const sched = new Set(scheduleOf(s, days));
  if (!sched.size) return { ...none, gone: true };
  const starts = s.starts ?? reach;
  const through = s.through ?? plusDays(starts, -1);
  const skip = new Set(s.skip ?? []);
  const on = (d) => sched.has(weekday(d)) && d >= starts && d > through;
  const missed = [];
  if (s.state === "active") {
    const from = dayNo(plusDays(through, 1)) < dayNo(reach) - 60 ? plusDays(reach, -60) : plusDays(through, 1);
    for (let d = from; d < reach; d = plusDays(d, 1)) if (on(d) && !skip.has(d)) missed.push(d);
  }
  const runs = [];
  for (let d = reach, i = 0; runs.length < 2 && i < 70; d = plusDays(d, 1), i++) if (on(d)) runs.push(d);
  const run = (d) => d && { date: d, words: dayWords(d), skipped: skip.has(d), placeAt: placeAtOf(d, { cutoff, timeZone }).toISOString() };
  const next = run(runs[0]);
  const then = next?.skipped ? run(runs[1]) : null;
  if (s.state !== "active" || !next || next.skipped) return { ...none, next, then, missed };
  const at = now.getTime(), place = Date.parse(next.placeAt);
  const due = next.date === reach && at >= place ? next.date : null;
  const remind = !due && at < place && at >= place - STANDING.remindHours * 3600000 && s.reminded !== next.date ? next.date : null;
  return { ...none, next, then, due, remind, missed };
}

/**
 * A standing order as the page sent it: its lines checked against the account's own items, as an order's are
 * (lib/ordering.js priceOrder; a price the page sends is never read), and when it runs.
 */
export function readStanding(sent = {}, { usuals = [], suggestion = null, days } = {}) {
  const known = new Map(usuals.map((u) => [u.item, u]));
  if (suggestion) known.set(suggestion.item, suggestion);
  const qty = new Map();
  for (const l of Array.isArray(sent.lines) ? sent.lines : []) {
    const q = Number(l?.qty);
    if (known.has(l?.item) && Number.isInteger(q) && q >= 1 && q <= 999) qty.set(l.item, (qty.get(l.item) ?? 0) + q);
  }
  if (!qty.size) return { say: "Add something to your standing order first." };
  const every = sent.every === "week" ? "week" : sent.every === "delivery" ? "delivery" : null;
  const day = Number(sent.day);
  if (!every || (every === "week" && !daysOf(days).includes(day))) return { say: "Pick when it goes: every delivery day, or one of them." };
  return { standing: { lines: [...qty].map(([item, q]) => ({ item, name: known.get(item).name, qty: q })), every, ...(every === "week" ? { day } : { day: null }) } };
}

/** "Wednesday 2 December, 8:00 AM", in the distributor's time zone. */
function momentWords(iso, timeZone) {
  const l = localNow(new Date(iso), timeZone);
  const h = Math.floor(l.minutes / 60), m = l.minutes % 60;
  return `${dayWords(l.date)}, ${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** What one standing order says about itself, in a sentence: paused, its day gone, skipping, or its next run. */
export function standingSays(s, r, { timeZone = "America/Chicago" } = {}) {
  if (s.state === "stopped") return "Stopped.";
  if (r.gone) return `${WEEKDAY[s.day]} is no longer a delivery day. Change it to keep it going.`;
  if (s.state === "paused") return "Paused. Nothing goes in until you resume it.";
  if (!r.next) return "No delivery day is coming up.";
  if (r.next.skipped) return `Skipping ${r.next.words}.${r.then ? ` Then ${r.then.words}.` : ""}`;
  if (r.due) return `Going in now for ${r.next.words}.`;
  return `Next: ${r.next.words}. Change or skip it until ${momentWords(r.next.placeAt, timeZone)}.`;
}

/**
 * Each standing order as the buyer's page and the owner's panel show it: when it runs, its lines and what they
 * come to at today's prices (each run is placed at the prices of its own day), and where it stands.
 */
export function standingView(list = [], { days, cutoff = "14:00", timeZone = "America/Chicago", now, usuals = [] } = {}) {
  const price = new Map(usuals.map((u) => [u.item, u.cents]));
  return list.filter((s) => s.state !== "stopped").map((s) => {
    const r = runsOf(s, { days, cutoff, timeZone, now });
    return {
      id: s.id, account: s.account, every: s.every, day: s.day ?? null, words: everyWords(s, days), state: s.state, gone: r.gone,
      lines: s.lines.map(({ item, name, qty }) => ({ item, name, qty })),
      total: s.lines.reduce((t, l) => t + (price.get(l.item) ?? 0) * l.qty, 0),
      next: r.next && { date: r.next.date, words: r.next.words, skipped: r.next.skipped },
      says: standingSays(s, r, { timeZone }),
    };
  });
}

/** "every Mon and Thu", inside a sentence. */
export const lowerFirst = (w) => { const x = String(w ?? ""); return x.charAt(0).toLowerCase() + x.slice(1); };

/** What happened to a standing order, as the owner reads it in the feed and the email: one sentence, and its stamp. */
export const STANDING_WORDS = { created: "SET UP", changed: "CHANGED", skipped: "SKIPPED", unskipped: "PUT BACK", paused: "PAUSED", resumed: "RESUMED",
  stopped: "STOPPED", missed: "NOT PLACED", nothing: "NOTHING PLACED", already: "ALREADY ORDERED" };
export function standingSaid(e, account) {
  const every = lowerFirst(e.words), day = e.date ? dayWords(e.date) : "";
  switch (e.what) {
    case "created": return `${account} set up a standing order from their ordering link: ${every}.`;
    case "changed": return `${account} changed their standing order: now ${every}.`;
    case "skipped": return `${account} skipped their standing order for ${day}.`;
    case "unskipped": return `${account} put back their standing order for ${day}.`;
    case "paused": return `${account} paused their standing order (${every}). Nothing goes in until they resume it.`;
    case "resumed": return `${account} resumed their standing order (${every}).`;
    case "stopped": return e.by === "owner" ? `You stopped ${account}'s standing order (${every}).` : `${account} stopped their standing order (${every}).`;
    case "missed": return `${account}'s standing order for ${day} was not placed before the cut-off. Call ${account} to take it.`;
    case "nothing": return `${account}'s standing order for ${day} placed nothing: every item on it is out of stock or no longer offered.`;
    case "already": return `${account}'s standing order for ${day} was not placed: they sent the same order themselves${e.number ? ` (order ${e.number})` : ""}.`;
    default: return `${account}'s standing order changed.`;
  }
}
