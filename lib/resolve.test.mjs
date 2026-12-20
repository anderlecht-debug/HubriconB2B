// The pipeline's join (lib/resolve.js; docs/build/ONTOLOGY.md, "The pipeline, measured"): a bill line with no code
// reaches its item by its words only when one item is plainly the match; a closer call and a name with a slip are
// offered to the owner, never joined.
import { test } from "node:test";
import assert from "node:assert/strict";
import { joinBillItems, nameProposals, resolveInputs, wordsOf } from "./resolve.js";

const rows = [
  { who: "Harlow Machine", code: "BX-100", what: "Hex bolt, grade 8, box of 100" },
  { who: "Harlow Machine", code: "BX-250", what: "Hex bolt, grade 5, box of 250" },
  { who: "Ashby Tank", code: "CF-5", what: "Cutting fluid 5 gallon" },
];

test("words read the same whoever wrote them: abbreviations and quiet words make no difference", () => {
  assert.deepEqual([...wordsOf("Hex Bolt Gr 8 Bx 100")].sort(), [...wordsOf("Hex bolt, grade 8, box of 100")].sort());
});

test("a bill line with no code joins its item when one item is plainly the match, by exact name or by words", () => {
  const bills = [
    { supplier: "NORDEN", code: null, what: "Hex bolt, grade 8, box of 100" },
    { supplier: "NORDEN", code: null, what: "HEX BOLT GR 8 BX 100" },
    { supplier: "NORDEN", code: "CF-5", what: "Cutting fluid 5 gallon" },
  ];
  const got = joinBillItems(rows, bills);
  assert.deepEqual(got.bills.map((b) => b.code), ["BX-100", "BX-100", "CF-5"]);
  assert.equal(got.joined.length, 1, "the exact name needs no join to be said");
  assert.equal(got.joined[0].to, "BX-100");
  assert.equal(got.proposals.length, 0);
});

test("a close call between two items is offered, not joined", () => {
  const got = joinBillItems(rows, [{ supplier: "NORDEN", code: null, what: "Hex bolt grade box" }]);
  assert.equal(got.bills[0].code, null);
  assert.equal(got.proposals.length, 1);
  assert.match(got.proposals[0].why, /close too/);
});

test("a name one letter from a commoner one is offered from the rarer to the commoner; short names are left alone", () => {
  const r = [...Array(5)].map(() => ({ who: "Harlow Machine" })).concat([{ who: "Harow Machine" }, { who: "Ashby Tank" }, { who: "Ashby Bank" }]);
  const got = nameProposals(r, []);
  assert.deepEqual(got.map((p) => [p.kind, p.from, p.to]), [["customer", "Harow Machine", "Harlow Machine"]]);
});

test("resolveInputs fills the codes into the bills it returns and gathers every offer", () => {
  const got = resolveInputs({ rows, bills: [{ supplier: "NORDEN", code: null, what: "hex bolt grade 5 box 250" }], other: 1 });
  assert.equal(got.inputs.bills[0].code, "BX-250");
  assert.equal(got.inputs.other, 1);
  assert.equal(got.joined.length, 1);
});
