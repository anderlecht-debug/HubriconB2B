// What an owner's own list is called on the map (lib/pile_own.js) and what the map says waits for a file (lib/ontology_page.js). Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { nounOf, partsOf, placed } from "./pile_names.js";
import { keepLists } from "./pile_keep.js";
import { ownFrom, sortPile } from "./pile.js";
import { readAnyFile } from "./owner_route.js";
import { ontologyOf } from "./ontology.js";
import { mapScreen } from "./ontology_page.js";

const who = (i) => (i % 2 ? "Made-Up Dairy" : "Made-Up Farm"), FIVE = [1, 2, 3, 4, 5];
const rows = [1, 2, 3, 4, 5, 6].map((i) => ({ line: i + 1, who: who(i), code: `P-${i}`, what: `Pump ${i}`, qty: 1, cents: 1000, unitCents: 1000, invoice: `${i}`, when: `2026-06-0${i}` }));
function mapWith(name, tab, heads, lines) {
  const { tables } = sortPile([{ name, at: null, sheets: [{ name: tab, text: [heads, ...lines].join("\n"), marks: {} }] }], { read: readAnyFile });
  return ontologyOf({ rows, setup: keepLists({}, ownFrom(tables, { ont: ontologyOf({ rows }) }).kinds, { at: "2026-06-10T12:00:00.000Z", day: "2026-06-10" }).setup });
}
const ownOf = (ont) => Object.entries(ont.kinds).filter(([, k]) => k.own).map(([id, k]) => [id, k.plural]);
const TESTS = ["Bench test log.xlsx", "Bench", "Test no,Pump,Tested for,Date,Result", FIVE.map((i) => `T-${i},Pump ${i},${who(i)},2026-06-0${i},${i % 2 ? "Pass" : "Fail"}`)];
const LOANERS = ["Loaner pumps.xlsx", "Loaner pumps", "Loaner,Who has it,Went out,Due back,Came back", [1, 2, 1, 2, 1].map((p, i) => `Pump ${p},${who(i)},2026-05-0${i + 1},2026-05-1${i},`)];
const STOCK = ["Stock.xlsx", "Stock", "Code,Item,On hand,Min", FIVE.map((i) => `P-${i},Pump ${i},${i},3`)];

test("a list is called by what its lines are, never by the word its tab was cut to", () => {
  assert.deepEqual(ownOf(mapWith(...TESTS)).map(([, n]) => n), ["Bench tests"]);
  assert.deepEqual(ownOf(mapWith(...LOANERS)).map(([, n]) => n), ["Loaner pumps"]);
  assert.deepEqual(ownOf(mapWith(...STOCK)).map(([, n]) => n), ["Stock list lines"]);
});

test("a heading that asks who has it is never read into a sentence as the words for the link", () => {
  const ont = mapWith(...LOANERS), links = ont.linksOf(ownOf(ont)[0][0]);
  assert.equal(links.find((l) => l.to === "customer").says, "names");
  assert.equal(mapWith(...TESTS).linksOf("bench_test").find((l) => l.to === "customer").says, "tested for", "words that do say it are kept");
});

test("stock is not said to wait for a file while a list of their own says what is on hand", () => {
  const waits = (ont) => [...JSON.stringify(mapScreen(ont, {})).matchAll(/om-gap-t\\*">([^<]+)</g)].map((m) => m[1]);
  assert.ok(waits(mapWith(...LOANERS)).includes("Stock"), "with no list of what is on hand it waits");
  const with_ = waits(mapWith(...STOCK));
  assert.ok(with_.length && !with_.includes("Stock"), with_.join(", "));
});

test("a list named for the place they are kept in is of what is kept there, and a thing that only sounds like a place keeps its name", () => {
  for (const [name, many] of [["Tool crib", "Tools"], ["TOOL CRIB LIST", "Tools"], ["Die room", "Dies"], ["Parts cage", "Parts"], ["Gage cabinet", "Gages"], ["Convertible crib", "Convertible cribs"], ["Roll cage", "Roll cages"], ["Kitchen cabinets", "Kitchen cabinets"]]) assert.equal(nounOf(name).many, many, name);
});

test("a tab that says what became of its lines keeps its words, and a month in a name keeps its capital", () => {
  assert.deepEqual(["Gone home", "Won and lost", "Done in Dec", "Back orders", "Lost tools", "Jobs for March", "Sold cars"].map((n) => nounOf(n).many), ["Gone home", "Won and lost", "Done in Dec", "Back orders", "Lost tools", "Jobs for March", "Sold cars"]);
  assert.deepEqual(["Back orders", "Lost tools", "Sold cars"].map((n) => nounOf(n).one), ["Back order", "Lost tool", "Sold car"]);
});

test("a word for how things stand is never made many, both things of a pair are, and a plus is an and", () => {
  for (const [name, one, many] of [["Waiting", "Waiting", "Waiting"], ["Tagged not picked up", "Tagged not picked up", "Tagged not picked up"], ["Houses and lot", "House and lot", "Houses and lots"], ["Drivers and trucks", "Driver and truck", "Drivers and trucks"], ["Gas and oil", "Gas and oil", "Gas and oils"]]) { const got = nounOf(name); assert.deepEqual([got.one, got.many], [one, many], name); }
  assert.equal(nounOf(partsOf("racks + pots out.csv").base).many, "Racks and pots out");
  assert.ok(placed({ name: "Who can spray", plural: "Who can spray" }), "said in quotes: nobody has 3 of their who can spray");
});

test("a weekday beside a date is part of the date, on a tab and in a title; one that names a list stays in its name", () => {
  for (const [name, base] of [["Wed 12-30", ""], ["DELIVERY BOARD - WEDNESDAY 12/30", "DELIVERY BOARD"], ["12/30 Wed deliveries", "deliveries"], ["Board Wed Dec 30", "Board"], ["Sat 1-2 pickups", "pickups"], ["Monday route", "Monday route"], ["Route 12 Monday", "Route 12 Monday"], ["Wedding orders", "Wedding orders"], ["Sun dried stock", "Sun dried stock"]]) assert.equal(partsOf(name).base, base, name);
});
