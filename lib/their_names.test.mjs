// The names an owner types, read off their own files (lib/their_names.js), and what an ask does with them (lib/nearest.js).
// The files here are invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CLOSE, nearBody, nearTitle, NOT_READY } from "./built_page.js";
import { nearestTo } from "./nearest.js";
import { theirsIn } from "./their_names.js";
import { inputsAt } from "../scripts/trial/said_bench.mjs";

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

const near = (words, at = "a") => nearestTo({ id: "g", words }, inputsAt(at));

test("a name that is also a word of the language the code is written in is a name like any other", () => {
  const files = { rows: [line("Bayside Constructors", "Bolt", 1), line("Prototype Works", "Nut", 2)] };
  assert.deepEqual(theirsIn("what does bayside buy", files).customers, ["Bayside Constructors"]);
  assert.deepEqual(theirsIn("what did the constructor order", files).customers.length <= 1, true);
});

test("a named supplier's rises are its own, and which suppliers rose is all of them, whoever is named beside it", () => {
  assert.match(near("what did halvard raise")[0].name, /HALVARD/);
  assert.match(near("Halvard went up again. Which suppliers went up on me?")[0].name, /^Suppliers that went up$/);
});

test("the opposite of what they asked is never held up as ready", () => {
  for (const [words, not] of [["worst sellers", /^Best sellers/], ["who do we owe", /Who owes you|Past due/], ["who do we owe money to", /./], ["suppliers that got cheaper", /went up|raised/], ["who is buying more than they used to", /^Spending less/]])
    assert.ok(!near(words).some((x) => x.well && not.test(x.name)), `${words}: ${near(words).map((x) => x.name)}`);
});

test("where no list goes by what they said, that is said first, their words go to their own Claude, and what is close comes after", () => {
  const words = "which customers in Nevada stopped buying", items = near(words), html = nearBody({ id: "g", words }, items);
  assert.equal(nearTitle(items), NOT_READY);
  assert.ok(items.length > 0 && !items.some((x) => x.well));
  assert.ok(html.indexOf("Ask your Claude") < html.indexOf(CLOSE) && html.indexOf(CLOSE) < html.indexOf("data-near="));
  assert.match(html, new RegExp(`data-mcp-open data-words="${words}"`));
  const plain = near("who owes me money"), ready = nearBody({ id: "g", words: "who owes me money" }, plain);
  assert.notEqual(nearTitle(plain), NOT_READY);
  assert.ok(ready.indexOf("data-near=") < ready.indexOf("Ask your Claude") && !ready.includes(CLOSE));
});
