// The names an owner types, read off their own files (lib/their_names.js), and what an ask does with them (lib/nearest.js).
// The files here are invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILT, IS_IT, IS_THIS, nearBody, nearTitle, NOT_READY } from "./built_page.js";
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

test("where Hubris isn't sure it asks, with the nearest lists and their own Claude side by side, and says there is none only where nothing is near", () => {
  const words = "which customers in Nevada stopped buying", items = near(words), html = nearBody({ id: "g", words }, items);
  assert.ok(items.length > 1 && !items[0].sure);
  assert.equal(nearTitle(items), IS_IT); assert.equal(nearTitle(items.slice(0, 1)), IS_THIS); assert.equal(nearTitle([]), NOT_READY);
  assert.match(html, /^<div class="nr-two"><ul class="nr">/);
  assert.match(html, new RegExp(`<h3>${BUILT}</h3>.*<button class="ws-btn" type="button" data-mcp-open data-words="${words}"`), "no louder than a list's own button");
  assert.doesNotMatch(html, /no ready list|ws-btn-1/);
  assert.match(nearBody({ id: "g", words: "zorp" }, []), /ws-btn-1/, "where nothing is near it is the one way on");
});

test("a list opens straight away only where it is all of the ask: anything left unread, turned round or on another day is not sure", () => {
  const first = (words, at) => near(words, at)[0];
  for (const [at, words, name] of [["a", "who buys flap discs", /flap discs/], ["a", "customers with no order in 120 days", /^No order in 120 days/], ["c", "suppliers that raised prices", /^Suppliers that went up/], ["a", "what did Fenwick Machine buy", /Fenwick Machine/], ["a", "did any supplier bill us twice", /^Billed twice/]])
    assert.ok(first(words, at).sure && name.test(first(words, at).name), `${words}: ${JSON.stringify([first(words, at).name, first(words, at).open])}`);
  for (const [at, words] of [["a", "did we bill anybody twice"], ["c", "returns this year"], ["a", "who barely buys flap discs"], ["a", "who buys flap discs in Ohio"], ["a", "customers who never stopped ordering"], ["a", "suppliers that lowered their prices"], ["a", "who owes us money and who hasn't ordered in a while"], ["a", "customers with a dog at the shop"], ["a", "invoices due this friday"], ["a", "which items are selling slower than last year"]])
    assert.ok(!near(words, at).some((x) => x.sure), `${words}: ${near(words, at)[0]?.name}`);
});

test("a question about what their files hold is never answered with an empty board to type into", () => {
  for (const words of ["which driver is always behind schedule", "how many gallons did the mixer spill", "who has the key to the paint booth", "tell me which trucks are due for inspection"]) assert.ok(!near(words, "c").some((x) => x.kind === "software"), words);
  const { inputs, asOf } = inputsAt("a"), none = { ...inputs, setup: { ...inputs.setup, entered: { ...inputs.setup?.entered, quote: [] } } }, quotes = "I want to know which quotes I never heard back on";
  assert.equal(nearestTo({ id: "g", words: quotes }, { inputs: none, asOf })[0].kind, "software", "a quote is in no file, so where none is entered the board to keep them on is what answers it");
  assert.equal(near(quotes)[0].kind, "list", "and once one is, their list is");
  for (const words of ["keep track of which molds need cleaning", "what goes on which machine tomorrow, that's me and a legal pad every night"]) assert.equal(near(words)[0]?.kind, "software", `${words}: something to keep still has one`);
});
