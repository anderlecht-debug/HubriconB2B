// How often a customer orders and where they stand, worked out once (lib/rhythm.js), on made-up customers. That every screen says it
// the same is lib/agree.test.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { habitIn, itemHabit, rhythmsOf } from "./rhythm.js";

const on = (i) => new Date(Date.UTC(2026, 0, 5) + i * 86400000).toISOString().slice(0, 10);
/** Orders so many days apart, then so many days of silence to the end of the files. */
const after = (gaps, silence, more = {}) => {
  let d = 0;
  const all = [0, ...gaps].map((g) => ({ when: on(d += g) })), end = on(d + silence);
  return rhythmsOf(new Map([["A", all], ...Object.entries(more)]), end).get("A");
};
const weekly = Array(12).fill(7);

test("the usual is the middle of the last 8 gaps, so a customer who changed their pace is read at the new one", () => {
  assert.equal(after([...Array(12).fill(28), ...Array(8).fill(7)], 3).usual, 7);
});

test("two invoices on one day are one day they ordered", () => {
  const twice = weekly.flatMap((g) => [g, 0]);
  assert.deepEqual([after(twice, 3).usual, after(twice, 3).stands], [7, "on time"]);
});

test("under four days ordered on is too few to say, whatever the silence", () => {
  const x = after([7, 7], 200);
  assert.deepEqual([x.usual, x.quiet, x.stands], [null, false, "new"]);
});

test("a silence is quiet once it is over a week past the usual and rare for them, and stopped once it is far past anything before", () => {
  assert.equal(after(weekly, 12).stands, "on time");
  assert.equal(after(weekly, 25).stands, "late");
  assert.equal(after(weekly, 80).stands, "stopped");
  // one whose gaps swing has not gone quiet at the same silence, and has no pace to be on time by either
  assert.equal(after([5, 30, 4, 28, 6, 33, 5, 29, 7, 31], 30).stands, "unsteady");
});

test("came back means a real break that ended in the last 60 days: not a long gap once, and not one long over", () => {
  const back = after([...weekly, 70, 7], 3);
  assert.equal(back.stands, "back");
  assert.deepEqual(back.back, { last: on(84), on: on(154) });
  assert.equal(after([...weekly, 14, 7], 3).stands, "on time");
  assert.equal(after([...weekly, 70, ...Array(12).fill(7)], 3).stands, "on time");
});

test("an order dated ahead of the files' last day has not happened yet", () => {
  const all = [...Array(8).keys()].map((i) => ({ when: on(i * 7) }));
  assert.equal(rhythmsOf(new Map([["A", [...all, { when: on(400) }]]]), on(52)).get("A").since, 3);
});

test("a usual is said only of steady gaps; of the rest, the longest they went before", () => {
  const x = after([37, 77, 1, 10, 10, 22, 7, 26, 26, 4], 126);
  assert.deepEqual([x.usual, x.longest, x.lately, x.past, x.quiet, x.stands], [null, 77, false, 49, true, "stopped"]);
  // short of the longest they ever went, they have not gone quiet
  assert.deepEqual([after([37, 77, 1, 10, 10, 22, 7, 26, 26, 4], 30).quiet, after([37, 77, 1, 10, 10, 22, 7, 26, 26, 4], 30).longest], [false, 77]);
  // a pace kept is still said, a day or two either way and one long holiday in it
  assert.deepEqual([after([30, 33, 28, 31, 29, 34, 30], 3).usual, after([7, 7, 8, 35, 7, 6, 7, 7], 3).usual], [30, 7]);
});

test("one who went longer once, long ago, and is far past anything since is quiet, and said to be past the longest of late", () => {
  const x = after([90, 9, 7, 10, 2, 9, 8, 11, 2, 9, 3], 60);
  assert.deepEqual([x.usual, x.longest, x.lately, x.quiet, x.stands], [null, 11, true, true, "late"]);
});

test("an item's habit: never of uneven gaps, and of two gaps only where they are close", () => {
  assert.deepEqual(itemHabit([7, 5, 35]), { mid: 7, usual: null, longest: 35 });
  assert.deepEqual([itemHabit([7, 7]).usual, itemHabit([7, 20]).usual, itemHabit([7]).mid], [7, null, null]);
});

test("what a sentence says of a habit is read back as it was said", () => {
  assert.deepEqual(habitIn("It bought it about every 7 days, $900 of it."), { usual: 7, longest: null });
  assert.deepEqual(habitIn("The longest it had gone without it before was 35 days. It bought $900 of it."), { usual: null, longest: 35 });
});
