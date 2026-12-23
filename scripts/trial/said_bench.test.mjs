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
import { counts, misTold, score, setsOf } from "./said_bench.mjs";

const sets = setsOf(), flat = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/**
 * The most each set may get wrong, the fewest right, and the most told no where we have the list: raise a floor when it is passed, never
 * lower one. A phrase taken for something its list doesn't do counts as wrong too (misTold).
 */
const HOLD = { tester: { wrong: 0, right: 79, none: 3 }, own: { wrong: 0, right: 81, none: 1 }, held: { wrong: 5, right: 54, none: 9 } };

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

/**
 * 40 asks as owners talk, written before the code that lets different words through (scripts/trial/whole_asks.json, `want`): ok, we have the list;
 * wide, we have it and it shows more than they asked; two, it could as well be either of two; no, nothing we have shows it.
 */
test("of 40 asks written first, a list we have is offered, one nothing shows is never held up, and one wider than asked says so", () => {
  const f = inputsOf(COMPANIES.ashgrove), asks = JSON.parse(readFileSync(new URL("./whole_asks.json", import.meta.url), "utf8")).filter((a) => a.want), got = { offered: 0, refused: [], held: [], narrow: [], both: 0 };
  assert.equal(asks.length, 40);
  for (const { words, want } of asks) {
    const [g] = gapsView({ ...f, gaps: [{ id: "g", words, at: f.asOf }] }).gaps, lists = (g.closest ?? []).filter((x) => x.kind === "list");
    if (want === "no") { if (g.check) got.held.push(words); if (lists.length) got.held.push(`${words}: ${lists.map((x) => x.name)}`); continue; }
    if (g.check || lists.length) got.offered++; else got.refused.push(words);
    if (want === "wide" && g.check && !g.check.wide) got.narrow.push(words);
    if (want === "two" && !g.check && lists.length > 1) got.both++;
    assert.deepEqual([g.check, ...lists].flatMap((x) => misTold(x?.took, x?.shows)), [], words);
  }
  assert.deepEqual(got.held, []); assert.deepEqual(got.narrow, []);
  assert.deepEqual(got.refused, ["where am i making the least money", "what should i be worried about with my money"]);
  assert.ok(got.both >= 3, `${got.both}`);
});

test("a no says what comes nearest, and never the opposite", () => {
  const f = inputsOf(COMPANIES.ashgrove), of = (words) => gapsView({ ...f, gaps: [{ id: "g", words, at: f.asOf }] }).gaps[0];
  assert.equal(of("customers buying more on fridays than mondays").nearest.name, "Spending more");
  for (const words of ["suppliers who dropped their prices", "customers who pay on time every time", "whos buying less welding wire then they used to", "customers still ordering like clockwork"]) { const g = of(words); assert.ok(g.stop, words); assert.equal(g.nearest ?? null, null, words); }
});
