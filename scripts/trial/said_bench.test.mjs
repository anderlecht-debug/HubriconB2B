// What an owner says and what they are answered (scripts/trial/said_bench.mjs), held where it is: a wrong answer claimed as the
// right one costs more than a question back, so the wrong count is the one that may never rise. Every sentence is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { firstThatFits } from "../../lib/covers.js";
import { mapShape } from "../../lib/ontology.js";
import { proposeForGaps } from "../../lib/own_propose.js";
import { gapsView } from "../../lib/owner_gaps.js";
import { SURE_ENOUGH } from "../../lib/own_propose.js";
import { COMPANIES } from "./companies.mjs";
import { inputsOf } from "./ear.mjs";
import { counts, score, setsOf } from "./said_bench.mjs";

const sets = setsOf(), flat = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/**
 * The most each set may get wrong, the fewest right, and the most told no where we have the list: raise a floor when it is passed, never
 * lower one. Lowered once, on purpose, on 2026-12-23 (right was 78, 78 and 54): a list whose sentence lacks the main thing they
 * asked for is no longer held up at all, so some right ones are not offered either (lib/covers.js cantBe). `none` holds what that costs.
 */
const HOLD = { tester: { wrong: 0, right: 67, none: 22 }, own: { wrong: 0, right: 66, none: 26 }, held: { wrong: 7, right: 42, none: 44 } };

for (const [name, hold] of Object.entries(HOLD)) test(`${name}: nothing it did not mean is held up, and no more are told no than were`, () => {
  const rows = score(sets[name]), c = counts(rows);
  assert.ok(c.wrong <= hold.wrong, rows.filter((r) => r.as === "wrong").map((r) => r.words).join("\n"));
  assert.ok(c.right >= hold.right, JSON.stringify(c));
  assert.ok(c.none <= hold.none, rows.filter((r) => r.as === "none").map((r) => r.words).join("\n"));
});

test("no sentence it is scored on was ever taught to it", () => {
  const { said, asks } = JSON.parse(readFileSync(new URL("../../data/ear.json", import.meta.url), "utf8")), taught = new Set([...Object.values(said), ...Object.values(asks)].flat().map(flat));
  assert.deepEqual(Object.values(sets).flat().filter((r) => taught.has(flat(r.words))).map((r) => r.words), []);
});

test("the app and the owner's own AI get the same answer to the same words", () => {
  const f = inputsOf(COMPANIES.ashgrove);
  for (const { words } of [...sets.tester, ...sets.own]) {
    // the connector's try_list and keep_list take the first of these that fits (lib/mcp/lists.js fromWords); the app draws the gap
    const { p } = firstThatFits(words, proposeForGaps({ ...f, gaps: [{ id: "asked", words }] }), { inputs: f.inputs, map: mapShape(f.inputs.setup) }), [g] = gapsView({ ...f, gaps: [{ id: "g", words, at: f.asOf }] }).gaps;
    if (g.kind === "list" && !g.waits) assert.deepEqual([p.name, p.guess ?? false, p.sure >= SURE_ENOUGH], [g.name, false, true], words);
    else assert.ok(!p || g.waits || (p.guess && p.sure < SURE_ENOUGH), `${words}: the app says ${g.kind}, the connector would build ${p?.name}`);
  }
});
