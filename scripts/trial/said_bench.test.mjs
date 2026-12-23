// What an owner says and what is shown for it (scripts/trial/said_bench.mjs), held where it is. Every sentence is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { counts, score, setsOf } from "./said_bench.mjs";

const sets = setsOf(), flat = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/**
 * How many asks the right list or board is among the three shown for, and first for: raise a floor when it is passed, never lower one.
 * The measure changed with the screen on 2026-12-23. Before it one answer was held up as the one: right 79/81/54, wrong 0/0/5 and
 * none 3/1/9 of tester/own/held (98 each), which counts a true "I can't" as right and so is not the same scale.
 * first was 48 for the tester's until a board with nothing to keep on each but a note ("Credit limits") stopped being offered.
 */
const HOLD = { tester: { among: 54, first: 47, none: 7 }, own: { among: 69, first: 67, none: 6 }, held: { among: 81, first: 71, none: 4 } };

for (const [name, hold] of Object.entries(HOLD)) test(`${name}: the right one is among the three shown as often as it was`, () => {
  const rows = score(sets[name]), c = counts(rows);
  assert.ok(c.among >= hold.among && c.first >= hold.first, JSON.stringify(c));
  assert.ok(c.none <= hold.none, rows.filter((r) => r.ours && !r.shown.length).map((r) => r.words).join("\n"));
});

test("no sentence it is scored on was ever taught to it", () => {
  const { said, asks } = JSON.parse(readFileSync(new URL("../../data/ear.json", import.meta.url), "utf8")), taught = new Set([...Object.values(said), ...Object.values(asks)].flat().map(flat));
  assert.deepEqual(Object.values(sets).flat().filter((r) => taught.has(flat(r.words))).map((r) => r.words), []);
});
