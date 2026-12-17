// The standing-order rules (task 15b, docs/history/SPEC.md section 11): when each run goes in, on fixed dates and
// never the real clock. Henderson Supply delivers Mondays and Thursdays, orders in by 2:00 PM Dallas time.
// Every business and figure here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { everyWords, placeAtOf, readStanding, runsOf, scheduleOf, standingSaid, standingSays, standingView, STANDING, zonedInstant } from "./standing.js";

const DAYS = [1, 4];
const SET = { days: DAYS, cutoff: "14:00", timeZone: "America/Chicago" };
const at = (iso) => ({ ...SET, now: new Date(iso) });
// set up on Monday 30 November, 6 a.m. Dallas: the first delivery it can reach is Thursday 3 December
const EVERY = { id: "so_1", account: "Joe's Diner", lines: [{ item: "SAL04", name: "Salsa, 1 gal, 4 ct", qty: 3 }], every: "delivery", day: null,
  state: "active", skip: [], starts: "2026-12-03", through: "2026-12-02", reminded: null, history: [] };

test("a moment in the distributor's own time zone, summer and winter", () => {
  assert.equal(zonedInstant("2026-12-02", "14:00", "America/Chicago").toISOString(), "2026-12-02T20:00:00.000Z");
  assert.equal(zonedInstant("2026-07-01", "14:00", "America/Chicago").toISOString(), "2026-07-01T19:00:00.000Z");
  assert.equal(zonedInstant("2026-12-02", "09:30", "America/New_York").toISOString(), "2026-12-02T14:30:00.000Z");
  // a run for Thursday 3 December goes in six hours before Wednesday's 2:00 PM cut-off: 8:00 AM Dallas
  assert.equal(placeAtOf("2026-12-03", SET).toISOString(), "2026-12-02T14:00:00.000Z");
  assert.equal(STANDING.placeHours, 6);
  assert.equal(STANDING.remindHours, 24);
});

test("due: nothing before the moment, the run at it, still until the cut-off", () => {
  const r = runsOf(EVERY, at("2026-11-30T12:00:00Z"));
  assert.equal(r.reach, "2026-12-03");
  assert.deepEqual(r.next, { date: "2026-12-03", words: "Thursday 3 December", skipped: false, placeAt: "2026-12-02T14:00:00.000Z" });
  assert.deepEqual([r.due, r.remind, r.missed], [null, null, []]);
  assert.equal(runsOf(EVERY, at("2026-12-02T13:59:00Z")).due, null, "a minute early, not yet");
  assert.equal(runsOf(EVERY, at("2026-12-02T14:00:00Z")).due, "2026-12-03");
  assert.equal(runsOf(EVERY, at("2026-12-02T19:59:00Z")).due, "2026-12-03", "every hourly pass before the cut-off can still place it");
  // dealt with: through moves on, and the next is Monday's
  const done = runsOf({ ...EVERY, through: "2026-12-03" }, at("2026-12-02T15:00:00Z"));
  assert.deepEqual([done.due, done.next.date], [null, "2026-12-07"]);
});

test("the cut-off: past it with nothing placed, the run is missed, never placed late or for another day", () => {
  const r = runsOf(EVERY, at("2026-12-02T20:01:00Z"));
  assert.equal(r.reach, "2026-12-07");
  assert.deepEqual(r.missed, ["2026-12-03"]);
  assert.equal(r.due, null, "Thursday's order is not put on Monday");
  assert.equal(r.next.date, "2026-12-07");
  // a week with no pass at all: each run missed once, and no more than 60 days back
  assert.deepEqual(runsOf(EVERY, at("2026-12-09T12:00:00Z")).missed, ["2026-12-03", "2026-12-07"]);
  assert.ok(runsOf({ ...EVERY, starts: "2025-01-02", through: "2025-01-01" }, at("2026-12-02T15:00:00Z")).missed.length <= 18);
});

test("the reminder: a day before the run goes in, once", () => {
  assert.equal(runsOf(EVERY, at("2026-12-01T13:59:00Z")).remind, null);
  assert.equal(runsOf(EVERY, at("2026-12-01T14:00:00Z")).remind, "2026-12-03");
  assert.equal(runsOf({ ...EVERY, reminded: "2026-12-03" }, at("2026-12-01T15:00:00Z")).remind, null, "never twice");
  assert.equal(runsOf(EVERY, at("2026-12-02T14:00:00Z")).remind, null, "when it is due, it goes in instead");
});

test("skipped, paused, stopped", () => {
  const skipped = runsOf({ ...EVERY, skip: ["2026-12-03"] }, at("2026-12-02T15:00:00Z"));
  assert.deepEqual([skipped.due, skipped.next.skipped, skipped.then.date], [null, true, "2026-12-07"]);
  assert.deepEqual(runsOf({ ...EVERY, skip: ["2026-12-03"] }, at("2026-12-02T21:00:00Z")).missed, [], "a skipped run is not missed");
  const paused = runsOf({ ...EVERY, state: "paused" }, at("2026-12-02T15:00:00Z"));
  assert.deepEqual([paused.due, paused.remind, paused.missed, paused.next.date], [null, null, [], "2026-12-03"]);
  const stopped = runsOf({ ...EVERY, state: "stopped" }, at("2026-12-02T15:00:00Z"));
  assert.deepEqual([stopped.next, stopped.due, stopped.missed], [null, null, []]);
});

test("every week on one day, and the delivery days moved under it", () => {
  const monday = { ...EVERY, every: "week", day: 1 };
  assert.deepEqual(scheduleOf(monday, DAYS), [1]);
  const r = runsOf(monday, at("2026-11-30T12:00:00Z"));
  assert.deepEqual([r.next.date, r.next.placeAt], ["2026-12-07", "2026-12-06T14:00:00.000Z"]);
  assert.equal(runsOf(monday, at("2026-12-06T14:00:00Z")).due, "2026-12-07");
  // the distributor now delivers Tuesdays and Fridays: Monday is gone, and the order says so rather than guess
  const moved = runsOf(monday, { ...at("2026-12-02T15:00:00Z"), days: [2, 5] });
  assert.deepEqual([moved.gone, moved.next, moved.due], [true, null, null]);
  assert.equal(standingSays(monday, moved), "Monday is no longer a delivery day. Change it to keep it going.");
  // every delivery day follows the new days
  const every = runsOf(EVERY, { ...at("2026-11-30T12:00:00Z"), days: [2, 5] });
  assert.equal(every.next.date, "2026-12-04");
  assert.equal(everyWords(EVERY, [2, 5]), "Every Tue and Fri");
  assert.equal(everyWords(monday, DAYS), "Every Monday");
  assert.equal(everyWords(EVERY, [1, 2, 3, 4, 5]), "Every Mon to Fri");
});

test("what the buyer reads about each", () => {
  const s = (x, iso) => standingSays(x, runsOf(x, at(iso)));
  assert.equal(s(EVERY, "2026-11-30T12:00:00Z"), "Next: Thursday 3 December. Change or skip it until Wednesday 2 December, 8:00 AM.");
  assert.equal(s({ ...EVERY, skip: ["2026-12-03"] }, "2026-11-30T12:00:00Z"), "Skipping Thursday 3 December. Then Monday 7 December.");
  assert.equal(s({ ...EVERY, state: "paused" }, "2026-11-30T12:00:00Z"), "Paused. Nothing goes in until you resume it.");
  assert.equal(s(EVERY, "2026-12-02T15:00:00Z"), "Going in now for Thursday 3 December.");
  const [v] = standingView([EVERY, { ...EVERY, id: "so_2", state: "stopped" }], { ...at("2026-11-30T12:00:00Z"), usuals: [{ item: "SAL04", cents: 5235 }] });
  assert.equal(v.total, 3 * 5235, "at today's prices");
  assert.equal(v.words, "Every Mon and Thu");
  assert.equal(standingView([{ ...EVERY, state: "stopped" }], at("2026-11-30T12:00:00Z")).length, 0, "a stopped one is not shown");
});

test("a standing order as the page sent it: only the account's own items, a whole quantity, a day it delivers", () => {
  const usuals = [{ item: "SAL04", name: "Salsa, 1 gal, 4 ct", cents: 5235 }, { item: "TOR12", name: "Flour tortillas, 12 in, 120 ct", cents: 3995 }];
  const r = readStanding({ lines: [{ item: "SAL04", qty: 2 }, { item: "SAL04", qty: 1 }, { item: "NOT-MINE", qty: 5 }, { item: "TOR12", qty: 0 }, { item: "TOR12", qty: 2.5 }],
    every: "delivery", cents: 1 }, { usuals, days: DAYS });
  assert.deepEqual(r.standing, { lines: [{ item: "SAL04", name: "Salsa, 1 gal, 4 ct", qty: 3 }], every: "delivery", day: null }, "no price is ever read from the page");
  assert.equal(readStanding({ lines: [], every: "delivery" }, { usuals, days: DAYS }).say, "Add something to your standing order first.");
  assert.equal(readStanding({ lines: [{ item: "SAL04", qty: 1 }] }, { usuals, days: DAYS }).say, "Pick when it goes: every delivery day, or one of them.");
  assert.equal(readStanding({ lines: [{ item: "SAL04", qty: 1 }], every: "week", day: 3 }, { usuals, days: DAYS }).say, "Pick when it goes: every delivery day, or one of them.",
    "Wednesday is not a delivery day");
  assert.deepEqual(readStanding({ lines: [{ item: "SAL04", qty: 1 }], every: "week", day: 4 }, { usuals, days: DAYS }).standing.day, 4);
});

test("what the owner reads in the feed and the email", () => {
  const e = (what, extra = {}) => standingSaid({ what, words: "Every Mon and Thu", date: "2026-12-03", ...extra }, "Joe's Diner");
  assert.equal(e("created"), "Joe's Diner set up a standing order from their ordering link: every Mon and Thu.");
  assert.equal(e("skipped"), "Joe's Diner skipped their standing order for Thursday 3 December.");
  assert.equal(e("stopped", { by: "owner" }), "You stopped Joe's Diner's standing order (every Mon and Thu).");
  assert.equal(e("missed"), "Joe's Diner's standing order for Thursday 3 December was not placed before the cut-off. Call Joe's Diner to take it.");
  assert.equal(e("already", { number: 1001 }), "Joe's Diner's standing order for Thursday 3 December was not placed: they sent the same order themselves (order 1001).");
});
