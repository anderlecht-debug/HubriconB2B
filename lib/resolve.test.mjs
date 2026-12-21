// The pipeline's join (lib/resolve.js; docs/build/ONTOLOGY.md, "The pipeline, measured"): a bill line with no code
// reaches its item by itself only when its words and sizes are the same; one item under two names and a name with a slip are
// offered to the owner, never joined.
import { test } from "node:test";
import assert from "node:assert/strict";
import { joinBillItems, nameProposals, resolveInputs, twinProposals, wordsOf } from "./resolve.js";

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

test("a line as near to two items as to one is not offered: a yes could be the wrong one", () => {
  const got = joinBillItems(rows, [{ supplier: "NORDEN", code: null, what: "Hex bolt grade box" }]);
  assert.equal(got.bills[0].code, null);
  assert.equal(got.proposals.length, 0);
});

test("another size or grade is another item, however alike the words; a supplier's short way of writing one is offered", () => {
  const got = joinBillItems(rows, ["Hex bolt, grade 5, box of 100", "Cutting fluid 55 gallon", "HX BLT GR8 100/BX"].map((what) => ({ supplier: "NORDEN", code: null, what })));
  assert.deepEqual(got.bills.map((b) => b.code), [null, null, null]);
  assert.deepEqual(got.proposals.map((p) => [p.from, p.to]), [["HX BLT GR8 100/BX", "BX-100"]]);
});

const line = (o) => ({ who: "Harlow Machine", when: "2026-03-01", unitCents: 2000, ...o });
test("a supplier's own part number is offered as the item it is, unless its cost says it is not", () => {
  const sold = [line({ no: "1", code: "BX-100", what: "Hex bolt, grade 8, box of 100" }), line({ no: "1", code: "CF-5", what: "Cutting fluid 5 gallon" })];
  const bill = (unitCents) => [{ supplier: "NORDEN", code: "N-7731", what: "HX BLT GR8 100/BX", unitCents, when: "2026-02-01" }];
  assert.deepEqual(twinProposals(sold, bill(1200)).map((p) => [p.from, p.said, p.to]), [["N-7731", "HX BLT GR8 100/BX", "BX-100"]]);
  assert.deepEqual(twinProposals(sold, bill(12)), [], "a cost for one bolt is not the box's");
});

test("two codes on the invoices are two items, unless one took over from the other", () => {
  const two = (a, b) => twinProposals([line({ no: "1", code: "HB8", what: "Hex bolts gr 8, bx 100", when: a }), line({ no: "2", code: "BX-100", what: "Hex bolt, grade 8, box of 100", when: b })], []).map((p) => [p.from, p.to]);
  assert.deepEqual(two("2026-01-05", "2026-03-01"), [["HB8", "BX-100"]]);
  assert.deepEqual(two("2026-03-01", "2026-03-01"), []);
  const uncoded = { code: null, what: "Hex bolts gr 8, bx 100" };
  assert.equal(twinProposals([line({ no: "1", ...uncoded }), line({ no: "2", code: "BX-100", what: "Hex bolt, grade 8, box of 100" })], []).length, 1);
  assert.equal(twinProposals([line({ no: "1", ...uncoded }), line({ no: "1", code: "BX-100", what: "Hex bolt, grade 8, box of 100" })], []).length, 0, "both on one invoice");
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
