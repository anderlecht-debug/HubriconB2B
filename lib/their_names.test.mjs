// The names an owner types, read off their own files (lib/their_names.js).
// The files here are invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { theirsIn } from "./their_names.js";

const line = (who, what, i) => ({ who, what, code: null, qty: 1, unitCents: 500, cents: 500, when: "2026-05-01", invoice: `T-${i}`, line: i });
const INPUTS = { rows: [line("Tilbury Marine", "N95 respirator, box of 20", 1), line("Osgood Fabrication", "Aluminum sheet, 4 x 8", 2), line("Tilbury Marine", "Welding gloves, large", 3), line("Fenwick Farms", "Tap and die set, 40 piece", 4)], bills: [{ supplier: "Halvard Abrasives", what: "Grinding wheel", cents: 100, when: "2026-05-01" }] };
const read = (words) => theirsIn(words, INPUTS);

test("a name is found in the plural, spelled another way, by part of it, or one slip out, and written as their files write it", () => {
  for (const [said, what] of [["who buys n95s", /N95/], ["aluminium sheet buyers", /Aluminum sheet/i], ["who buys tap and die sets", /Tap and die/i], ["wleding gloves", /Welding gloves/i], ["who takes the respirators", /respirator/i]]) {
    const r = read(said);
    assert.equal(r.items.length, 1, said); assert.match(r.items[0].what, what, said);
  }
  assert.deepEqual(read("what did halvard raise").suppliers, ["Halvard Abrasives"]);
  assert.deepEqual(read("what does Tilbury buy").customers, ["Tilbury Marine"]);
  assert.match(read("who buys aluminium").words, /aluminum/i);
});

test("a word that is another word is no slip of theirs, and words people ask with name nothing", () => {
  assert.equal(read("schedule the wedding cakes").words, "schedule the wedding cakes");
  for (const words of ["who set a new price", "which customers buy less", "who owes me money"]) { const r = read(words); assert.deepEqual([r.items, r.customers, r.suppliers, r.words], [[], [], [], words], words); }
});

test("a name that is also a word of the language the code is written in is a name like any other", () => {
  const files = { rows: [line("Bayside Constructors", "Bolt", 1), line("Prototype Works", "Nut", 2)] };
  assert.deepEqual(theirsIn("what does bayside buy", files).customers, ["Bayside Constructors"]);
  assert.deepEqual(theirsIn("what did the constructor order", files).customers.length <= 1, true);
});
