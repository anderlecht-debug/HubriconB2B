// Free text sorted into groups (lib/sort_text.js; docs/build/ONTOLOGY.md, "Sorted into groups").
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupsOf, keptGroup, sorter } from "./sort_text.js";
import { CUSTOMER_KINDS, PRODUCT_LINES } from "./groups_book.js";

test("a name goes by what the thing is, not what it comes in; another trade word for it will do", () => {
  const s = sorter("item");
  assert.equal(s("Epoxy primer, 5 gal pail").group, "Paint and coatings");
  assert.equal(s("Steel pail, 5 gal").group, "Packaging");
  assert.equal(s("Coolant, semi-synthetic").group, "Oils and lubricants");
  assert.equal(s("HEX NUTS 1/2-13").group, "Fasteners");
});

test("none of these is an answer: a name that says nothing, and a word that is only part of an address", () => {
  const s = sorter("customer");
  for (const n of ["Harlow & Sons", "J.R. Whitcomb Inc", "Church Street Partners", "", null, "???"]) assert.equal(s(n), null, String(n));
  assert.equal(sorter("item")("Volume rebate 2025Q2"), null);
  assert.equal(s("St. Mark's Church").group, "Church");
  assert.equal(s("Farmer Brothers Trucking LLC").group, "Trucking");
});

test("the rest of the list settles a word that reads two ways", () => {
  assert.equal(sorter("item", ["Lager, 24 cans", "Vodka, 1 L", "Cabernet, 12 bottles"])("Rose, 12 bottles").group, "Drinks");
  assert.equal(sorter("item", ["Carnations, 100 stems", "Tulips, 50 stems", "Hydrangeas"])("Rose, 12 ct").group, "Flowers and plants");
});

test("only the groups the owner kept are applied; a refused one is not offered again", () => {
  const things = ["Hex nuts, 1/2", "Hex bolts, 1/2", "Flap discs, 60 grit"].map((_title) => ({ _title, product_line: null }));
  assert.equal(keptGroup("item", {}), null);
  const kept = keptGroup("item", { groups: { item: { yes: ["Fasteners", "No such group"] } } });
  assert.equal(kept("Wing nuts, 3/8"), "Fasteners");
  assert.equal(kept("Flap discs, 60 grit"), null);
  assert.deepEqual(groupsOf("item", things, {}).groups.map((g) => [g.group, g.state, g.things.length]), [["Fasteners", "waiting", 2], ["Abrasives", "waiting", 1]]);
  const after = groupsOf("item", things, { groups: { item: { no: ["Fasteners"] } } });
  assert.deepEqual(after.groups.map((g) => [g.group, g.state]), [["Abrasives", "waiting"], ["Fasteners", "left"]]);
  assert.equal(after.none.length, 0, "left out is not the same as in none of these");
  for (const item of [{ yes: null }, { yes: {} }, { no: 5 }, { yes: "Fasteners" }, 7, null]) assert.equal(groupsOf("item", things, { groups: { item } }).groups.length, 2);
});

test("every group has words, and a word like constructor finds none", () => {
  for (const book of [PRODUCT_LINES, CUSTOMER_KINDS]) for (const [g, ws] of Object.entries(book)) assert.ok(ws.filter((w) => !w.startsWith("!")).length > 2, g);
  assert.equal(sorter("item")("constructor"), null);
});
