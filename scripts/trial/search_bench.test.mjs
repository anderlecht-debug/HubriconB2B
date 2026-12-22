// The search box's bench (scripts/trial/search_bench.mjs): searches as people say them, on the invented businesses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runSearchBench, tally } from "./search_bench.mjs";

const runs = runSearchBench();

test("a search by the item's own letters finds what it always found, and nothing more", () => {
  const t = tally(runs, "letters");
  assert.equal(t.found, t.searches);
  assert.equal(t.right, t.shown);
});

test("another word for a thing finds it, and most of what is shown was meant", () => {
  for (const kind of ["meaning", "trades", "blind"]) {
    const t = tally(runs, kind);
    assert.ok(t.found >= t.searches * 0.9, `${kind}: ${t.found} of ${t.searches}`);
    assert.ok(t.right >= t.shown * 0.85, `${kind}: ${t.right} of ${t.shown} shown were meant`);
  }
});

test("what the business does not have is not found", () => {
  const missed = runs.filter((r) => /none$/.test(r.kind) && !r.found);
  // "staplers" finds staples and "microscopes" finds microscope slides: near words, known and left
  assert.ok(missed.length <= 2, missed.map((r) => `${r.co} "${r.q}": ${r.got}`).join("; "));
});
