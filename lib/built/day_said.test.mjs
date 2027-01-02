// What a rule asks of a day, said the way round it holds (lib/built/day_said.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { dayIs, daySays } from "./day_said.js";

test("a day is before or after, and how far off says which side: out since < -150 is more than 150 days before", () => {
  assert.equal(daySays("<", "-150", "that day"), "is more than 150 days before that day"); assert.equal(daySays(">=", "-1", "that day"), "is 1 day or less before, or later than, that day");
  assert.equal(daySays(">", "+30", "that morning"), "is more than 30 days after that morning"); assert.equal(daySays("<", "today", "that day"), "is before that day"); assert.equal(daySays("=", "+0", "that day"), "is that day");
  for (const v of ["2026-12-01", 5, null, { property: "x" }]) assert.equal(daySays("<", v, "that day"), null, String(v)); assert.equal(daySays("empty", "today", "that day"), null); assert.equal(dayIs("<"), "is before");
});
