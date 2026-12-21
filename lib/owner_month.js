/**
 * Today's one line for the month (docs/history/SPEC.md section 10, the three tabs of 2026-12-12): the dollars what Hubris
 * built has brought so far in the owner's month, counted the way the engine counts them (engine golive.month_proof):
 *
 *   - the calls made in the month (issued_at), graded landed on the owner's own files, at the dollars they credited; a
 *     call counts toward the month it was made in, and only that month, whenever it was graded. Since 2026-12-19 the
 *     calls a run makes are the ones that carry what the owner's kept lists showed (kind "built", lib/own_proof.js):
 *     one for a list and a month, read once the month is over;
 *   - while those calls are still out, what their rows have brought so far on the files as they stand (`built`,
 *     lib/own_proof.js builtSoFar): the same reading taken early, so the line is not empty all month. It is `so_far`,
 *     never part of `cents`, and the note says it is read again when the month is over.
 *
 * Orders placed on an ordering page count for nothing here (hours saved on order entry left the terms on 2026-12-12;
 * until 2026-12-19 this line still added them).
 *
 * A month runs MONTH_DAYS from the charge at signing (clients.retainer_started_at). What it brought never changes what
 * the owner pays: one monthly fee, charged every month (the founder, 2026-12-21; until then a month after the first was
 * charged only once it had proven a figure, and this line said so). Before a card is on file there is no such month: the
 * line counts the calendar month instead. Only what the owner app's view holds is counted.
 *
 *   monthProof({ calls, startedAt, now, built }) -> { cents, k, start, end, money, line, note }, and while a
 *     kept list's month is being read also { reading, so_far, parts }
 *
 * Pure: no clock but `now`, no storage.
 */
import { MONTH_DAYS } from "./checkout.js";

const DAY = 86400000;
const DONE = ["landed", "missed", "stopped"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const day = (ms) => { const d = new Date(ms); return `${SHORT[d.getUTCMonth()]} ${d.getUTCDate()}`; };

/** The month `now` falls in: from the charge at signing when there is one, else the calendar month (UTC). */
export function monthOf(now, startedAt = null) {
  const s = startedAt ? Date.parse(startedAt) : NaN;
  if (Number.isFinite(s) && s <= now.getTime()) {
    const k = Math.floor((now.getTime() - s) / (MONTH_DAYS * DAY)) + 1;
    const start = s + (k - 1) * MONTH_DAYS * DAY;
    return { k, start, end: start + MONTH_DAYS * DAY };
  }
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  return { k: null, start, end: Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1) };
}

/** What the line says is not counted: the measure the proving ground found missing (docs/build/PROVING.md). */
export const NOT_COUNTED = "An account you kept or won back is not counted.";

export function monthProof({ calls = [], startedAt = null, now = new Date(), built = null } = {}) {
  const { k, start, end } = monthOf(now, startedAt);
  const inMonth = (iso) => { const t = Date.parse(iso ?? ""); return Number.isFinite(t) && t >= start && t < end; };
  let cents = 0, reading = 0;
  for (const c of calls) {
    if (!inMonth(c.issued_at)) continue;
    if (!DONE.includes(c.state)) { reading += 1; continue; }
    if (c.state === "landed" && c.measured?.at && (c.credited_cents ?? 0) > 0) cents += c.credited_cents;
  }
  // what the kept lists' rows have brought so far, only while their calls for this month are still to be read
  const soFar = reading ? Math.max(0, Math.round(built?.cents ?? 0)) : 0;
  const money = usd(cents + soFar);
  const early = reading ? ` It is read off your files as they stand today, and read once more when the month is over. ${NOT_COUNTED}` : "";
  let line, note;
  if (k == null) {
    line = { money, rest: ` brought in ${MONTHS[new Date(start).getUTCMonth()]} so far.` };
    note = `Counted on your own invoices and bills, from what the lists you keep have shown you.${early}`;
  } else {
    line = { money, rest: " brought in this month so far." };
    note = `This month runs ${day(start)} to ${day(end - DAY)}. Counted on your own invoices and bills.${early}`;
  }
  const parts = soFar ? (built?.parts ?? []).filter((p) => p.cents > 0).map((p) => ({ list: p.list, who: p.who, money: usd(p.cents), says: p.says })) : [];
  // `reading`, `so_far` and `parts` are there only while a kept list's month is being read
  return { cents, k, start: new Date(start).toISOString(), end: new Date(end).toISOString(), money, line, note, ...(reading ? { reading, so_far: soFar, parts } : {}) };
}
