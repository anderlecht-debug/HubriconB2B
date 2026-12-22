// One item under two names (scripts/trial/twins_bench.mjs), on pairs written by an agent that never saw the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runTwins, tally } from "./twins_bench.mjs";

test("no different product is joined by itself, few are offered, and most second names reach their item", () => {
  const t = tally(runTwins());
  assert.equal(t.wrongly_joined, 0);
  assert.equal(t.to_the_wrong_item, 0);
  assert.ok(t.wrongly_offered <= t.different * 0.1, JSON.stringify(t));
  assert.ok(t.joined + t.offered >= t.same * 0.7, JSON.stringify(t));
});
