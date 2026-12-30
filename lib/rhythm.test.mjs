// How often a customer orders and where they stand, worked out once (lib/rhythm.js), on made-up customers. That every screen says it
// the same is lib/agree.test.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { rhythmsOf } from "./rhythm.js";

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
  // one whose gaps swing has not gone quiet at the same silence
  assert.equal(after([5, 30, 4, 28, 6, 33, 5, 29, 7, 31], 30).stands, "on time");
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
