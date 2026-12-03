// The golden path (docs/build/SPEC.md section 1): the whole chain from a lead to a paying client, on
// Henderson Supply, in test mode. Each step not built yet is a todo naming the task that builds it,
// so the chain's gaps are listed every time the tests run; task 12 makes every step a real check.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { isTestMode } from "../lib/test_mode.js";
import { FIXED_DAY, build } from "./fixtures/henderson/make.mjs";

const henderson = build();

test("the golden path runs on Henderson Supply in test mode", () => {
  assert.equal(isTestMode({}), true);
  assert.equal(FIXED_DAY, "2026-11-30");
  assert.equal(henderson.golden.label, "An invented example");
});

const STEPS = [
  ["1. the list engine adds a qualified lead, and it shows in the caller dashboard", "task 9: list engine and caller dashboard"],
  ["2. Meet booked creates the invite, prepares the file link, and fills the demo with the lead's company and city", "tasks 9 and 10: caller dashboard and demo mode"],
  ["3. a sample invoice export dropped on See my numbers returns a stacked yearly total and ranked finds within seconds", "task 2: importer and first-run mode"],
  ["4. owner setup completes, roots appear on the tree, and the first-run finds show", "task 7: owner app"],
  ["5. Hubris seals a call, acts inside the house rules, grades it later; its rosette draws and turns blue when it lands", "task 5: seal, grade, rosettes, billing, agent"],
  ["6. proven dollars cross $1,000 and Stripe, in test mode, charges the saved card", "task 5: billing trigger"],
  ["7. a buyer repeats an order in two taps; it lands in the Foundation, on the tree, in the feed and in the distributor's email", "task 11: buyer ordering page"],
  ["8. the Forest shows all of it, and Hagen receives the push notifications", "task 8: the Forest"],
];
for (const [step, task] of STEPS) test(`golden path ${step}`, { todo: `not built yet: ${task}` }, () => {});
