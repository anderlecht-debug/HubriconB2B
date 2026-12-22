// The reader of a business's own kinds (lib/own_kind_lists.js), held where it is: docs/build/PROVING.md, "Their own
// kinds", quotes these counts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkKind } from "../../lib/ontology.js";
import { SETS, VIEWS, count, score, surely } from "./own_kinds.mjs";

test("every invented shop's kinds are ones an owner could set up, and every answer names something entered", () => {
  for (const { businesses, sentences } of Object.values(SETS)) {
    for (const b of businesses) for (const [id, spec] of Object.entries(b.kinds)) assert.equal(checkKind({ ...spec, id }, b.kinds).kind?.id, id, `${b.id} ${id}`);
    for (const [id, words, want] of sentences) { const b = businesses.find((x) => x.id === id), keys = Object.entries(b.kinds).flatMap(([k, s]) => b.entered[k].map((r) => r[s.key])); assert.ok(want === null || want.every((x) => keys.includes(x)), words); }
  }
});

test("the lists it was right about stay right, and what nothing kept answers is left alone", () => {
  const practice = count(score(SETS.practice)), last = count(score(SETS.last));
  assert.deepEqual([practice.asks.said, practice.none.said, last.asks.said, last.none.said], [135, 65, 80, 40]);
  assert.ok(practice.asks.right >= 135 && practice.none.right >= 63, JSON.stringify(practice));
  assert.ok(last.asks.right >= 78 && last.none.right >= 39, JSON.stringify(last));
});

test("a list that is not what was asked is not said to be sure, however roundabout the asking", () => {
  const rows = score(SETS.roundabout), sure = surely(rows);
  assert.deepEqual([rows.length, count(rows).none.said], [90, 20]);
  assert.equal(sure.wrongOfTheirs, 0, JSON.stringify(rows.filter((r) => r.got && r.as !== "right" && r.sure >= 0.6)));
  assert.ok(sure.wrong <= 3, JSON.stringify(sure));
  // and it is still sure of nearly all it gets right
  for (const [set, least] of [["practice", 124], ["last", 69]]) { const s = surely(score(SETS[set])); assert.ok(s.said - s.wrong >= least && s.wrong <= 1, `${set} ${JSON.stringify(s)}`); }
});

test("a board or a calendar asked for is that view, and one the kind does not have is not made up", () => {
  assert.deepEqual(score(VIEWS).filter((r) => r.as !== "right"), []);
});
