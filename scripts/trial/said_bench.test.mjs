// What an owner says and what they are answered (scripts/trial/said_bench.mjs), held where it is: a wrong answer claimed as the
// right one costs more than a question back, so the wrong count is the one that may never rise. Every sentence is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { proposeForGaps } from "../../lib/own_propose.js";
import { gapsView } from "../../lib/owner_gaps.js";
import { SURE_ENOUGH } from "../../lib/own_propose.js";
import { COMPANIES } from "./companies.mjs";
import { inputsOf } from "./ear.mjs";
import { counts, score, setsOf } from "./said_bench.mjs";

const sets = setsOf(), flat = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** The most each set may get wrong, and the fewest right: raise a floor when it is passed, never lower one. */
const HOLD = { tester: { wrong: 0, right: 78 }, own: { wrong: 0, right: 78 }, held: { wrong: 12, right: 54 } };

for (const [name, hold] of Object.entries(HOLD)) test(`${name}: nothing it did not mean is claimed, and most are answered`, () => {
  const rows = score(sets[name]), c = counts(rows);
  assert.ok(c.wrong <= hold.wrong, rows.filter((r) => r.as === "wrong").map((r) => r.words).join("\n"));
  assert.ok(c.right >= hold.right, JSON.stringify(c));
});

test("no sentence it is scored on was ever taught to it", () => {
  const { said, asks } = JSON.parse(readFileSync(new URL("../../data/ear.json", import.meta.url), "utf8")), taught = new Set([...Object.values(said), ...Object.values(asks)].flat().map(flat));
  assert.deepEqual(Object.values(sets).flat().filter((r) => taught.has(flat(r.words))).map((r) => r.words), []);
});

test("the app and the owner's own AI get the same answer to the same words", () => {
  const f = inputsOf(COMPANIES.ashgrove);
  for (const { words } of [...sets.tester, ...sets.own]) {
    // the connector's try_list and keep_list take the first of these (lib/mcp/lists.js fromWords); the app draws the gap
    const [p] = proposeForGaps({ ...f, gaps: [{ id: "asked", words }] }), [g] = gapsView({ ...f, gaps: [{ id: "g", words, at: f.asOf }] }).gaps;
    if (g.kind === "list" && !g.waits) assert.deepEqual([p.name, p.guess ?? false, p.sure >= SURE_ENOUGH], [g.name, false, true], words);
    else assert.ok(!p || g.waits || (p.guess && p.sure < SURE_ENOUGH), `${words}: the app says ${g.kind}, the connector would build ${p?.name}`);
  }
});
