import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { seatOf } from "../access.js";
import { ontologyOf } from "../ontology.js";
import { checkFiles } from "./check.js";
import { called, checkManifest, checksOf, closedTo, mayDo, mayOpen, missingFrom, moneyIn, saidOf, shapeOf, standsIn } from "./manifest.js";
import { DELIVERIES, filesFor } from "./sample.mjs";

const app = await appOf({ key: "ashgrove" }), inputs = await app.store.inputs(app.id), map = ontologyOf(inputs);
const check = (m, others = {}) => checkManifest(m, { map, others }), ok = (m, others) => { const r = check(m, others); assert.deepEqual(r.say ?? [], []); return r.manifest; };
const fails = (change, re, others) => { const m = structuredClone(DELIVERIES); change(m); const r = check(m, others); assert.ok(r.say, `accepted: ${re}`); assert.match(r.say.join("\n"), re); };
const WAREHOUSE = seatOf({ role: "warehouse" }), OWNER = seatOf({ role: "owner" });

test("a whole manifest is taken, with several kinds in it", () => {
  const m = ok(DELIVERIES);
  assert.deepEqual(m.adds.map((k) => k.id), ["truck", "delivery"]);
  assert.deepEqual(m.adds[1].properties.step.choices, ["Planned", "Loaded", "Delivered"]);
});
test("an unknown field is refused at every level", () => {
  fails((m) => { m.network = ["https://x"]; }, /"network" isn't a field/);
  fails((m) => { m.adds[0].secret = 1; }, /adds\[0\]\.secret/);
  fails((m) => { m.adds[0].properties.truck.html = 1; }, /truck\.html/);
  fails((m) => { m.changes[0].always = true; }, /changes\[0\]\.always/);
  fails((m) => { m.today[0].send = "x"; }, /today\[0\]\.send/);
  fails((m) => { m.today[0].when[0].sql = "x"; }, /when\[0\]\.sql/);
});
test("what isn't there can't be read, and what came from their files can't be changed", () => {
  fails((m) => { m.reads.payroll = ["pay"]; }, /payroll isn't a kind/);
  fails((m) => { m.reads.customer = ["shoe_size"]; }, /no shoe_size/);
  fails((m) => { m.reads.constructor = ["x"]; }, /isn't a kind/);
  fails((m) => { m.changes.push({ kind: "customer", may: ["edit"], roles: [] }); }, /stays as they sent it/);
  fails((m) => { m.adds[0].id = "customer"; }, /already/);
  fails((m) => { m.changes[1].roles = ["owner"]; }, /isn't a role/);
  fails((m) => { m.open_to = ["office"]; }, /may not open it/);
});
test("which column of the owner's spreadsheet fills a property is kept, and is held to properties the kind has", () => {
  const m = structuredClone(DELIVERIES); m.adds[1].sheet = { customer: " Cust. " }; assert.equal(ok(m).adds[1].sheet.customer.trim(), "Cust.");
  fails((m) => { m.adds[1].sheet = { shoe_size: "Size" }; }, /has no shoe_size/); fails((m) => { m.adds[1].sheet = { customer: 3 }; }, /is the heading of a column/); fails((m) => { m.adds[1].sheet = ["Cust."]; }, /sheet is \{/);
  // the numbers they already use fill a numbered property (lib/built/sheet.js), so it may name their heading
  const n = structuredClone(DELIVERIES); n.adds[1].properties.slip = { type: "text", means: "its number", numbered: { from: 1 } }; n.adds[1].sheet = { slip: "No." }; assert.equal(ok(n).adds[1].sheet.slip, "No.");
});
test("a figure with no unit is refused, since it could be a price nobody marked", () => fails((m) => { delete m.adds[0].properties.holds.unit; }, /no unit/));
test("a piece that holds a price and saves anything isn't opened to someone who may not see it", () => {
  const sold = structuredClone(DELIVERIES); sold.reads.order.push("total_usd"); const s = ok(sold); assert.match(mayOpen(s, WAREHOUSE, map), /closed to you/); assert.equal(mayOpen(s, seatOf({ role: "office", sees_prices: true }), map), null);
  assert.match(checkFiles(filesFor(sold), { map }).notes.join(" "), /Closed by itself to Warehouse, .*it reads total/);   // named, so it is plain what to take out
  // it may be opened to them when it saves nothing: the prices are left out for them
  const m = ok({ name: "Orders", does: "Lists orders.", reads: { order: ["order", "total_usd"] }, open_to: ["warehouse"] });
  assert.equal(mayOpen(m, WAREHOUSE, map), null);
  // asked again at every open: a person whose prices were taken away
  const priced = ok({ ...structuredClone(DELIVERIES), reads: { order: ["total_usd"] }, open_to: ["manager"], changes: [{ kind: "truck", may: ["add"], roles: ["manager"] }], today: [] });
  assert.match(mayOpen(priced, seatOf({ role: "manager", sees_costs: false, sees_prices: false }), map), /closed to you/);
  assert.equal(mayOpen(priced, OWNER, map), null);
});
test("who may do what", () => {
  const m = ok(DELIVERIES);
  assert.equal(mayDo(m, WAREHOUSE, "edit", "delivery", ["step"]), null);
  assert.match(mayDo(m, WAREHOUSE, "edit", "delivery", ["customer"]), /can't change the customer here/);
  assert.match(mayDo(m, WAREHOUSE, "add", "delivery"), /can't add/);
  assert.match(mayDo(m, OWNER, "add", "order"), /doesn't add/);
  assert.match(mayOpen(m, seatOf({ role: "sales" }), map), /isn't open to your role/);
});
test("two pieces that pass words from someone who sees prices to someone who may not: said whichever goes on second", () => {
  const b = ok(DELIVERIES), a = ok({ name: "Loads by value", does: "Plans loads.", reads: { order: ["total_usd"], delivery: ["delivery", "customer"] }, changes: [{ kind: "delivery", may: ["edit"], roles: ["manager"] }], open_to: ["manager"] }, { p1: b });
  const people = [{ id: "s", name: "Sam", role: "warehouse", sees_costs: false, sees_prices: false }, { id: "d", name: "Dana", role: "office", sees_costs: false, sees_prices: true }];
  assert.deepEqual(closedTo(b, people, map, [a]).says, ["It shows what Loads by value changes, and money Sam may not see could be told by that."]); assert.deepEqual(closedTo(a, people, map, [b]).people, []);
  assert.deepEqual(closedTo(b, people, map, []).people, []);
});
test("another piece's kind can be read and not taken", () => {
  const b = ok(DELIVERIES);
  fails(() => {}, /"Deliveries" already keeps truck/, { p1: b });
});
test("what it reads that is no longer there", () => {
  const m = ok(DELIVERIES), had = standsIn(m, map);
  assert.deepEqual(missingFrom(m, map, had), []);
  const gone = missingFrom({ ...m, reads: { ...m.reads, payroll: ["x"] } }, map, had);
  assert.deepEqual(gone, [{ kind: "payroll", property: null, says: "payroll is no longer on your map" }]);
  assert.ok(missingFrom(m, ontologyOf({ rows: [], bills: [] }), had).some((x) => /no customers in your files/.test(x.says)));
});
test("a piece whose reading was kept by one since taken out can still be told to the owner", () => {
  const b = ok(DELIVERIES), a = ok({ name: "Loads", does: "Counts.", reads: { delivery: ["delivery", "customer"] }, open_to: [] }, { p1: b });
  assert.deepEqual(saidOf(a, map, []).reads, [{ name: "delivery (gone)", of: [{ name: "delivery", money: false, from: null }, { name: "customer", money: false, from: null }] }]);
});
test("the files: only ours, no code that can't run, and the line it is on", () => {
  const run = (files, more = {}) => checkFiles(files, { map, ...more });
  assert.ok(run(filesFor(DELIVERIES)).manifest);
  assert.match(run({ ...filesFor(DELIVERIES), "server.js": "x" }).say.join(), /server\.js isn't one/);
  assert.match(run(filesFor(DELIVERIES, { "app.js": "let a = 1;\nlet a = (;" })).say.join(), /doesn't compile.*line 2/);
  assert.match(run(filesFor(DELIVERIES, { "index.html": "<link rel=dns-prefetch href=//x>" })).say.join(), /markup only/);
  assert.match(run(filesFor(DELIVERIES, { "app.js": "\nfetch('/x')" })).notes.join(), /app\.js, line 2: There is no network/);
  assert.match(run(filesFor(DELIVERIES, { "app.js": "x".repeat(200_001) })).say.join(), /is the most/);
  assert.match(run(filesFor(DELIVERIES), { owned: { truck: "Old one" } }).say.join(), /Old one/);
});

const RENTAL = { name: "Rentals", does: "Who has what.", adds: [{ id: "rental", name: "Rental", plural: "Rentals", means: "one thing out on rent", properties: { rental: { type: "text", means: "which" }, fee: { type: "number", unit: "$ a week", means: "what they pay us" }, note: { type: "text", means: "the invoice number or anything worth remembering" }, owes: { type: "number", unit: "pallets", means: "how many they owe us" } } }], changes: [{ kind: "rental", may: ["add", "edit"], roles: ["warehouse"] }], open_to: ["office", "warehouse"] };
test("money is what is counted in money: not a word in its name or in what it means", () => {
  const m = ok(RENTAL), s = saidOf(m, map, []);
  assert.deepEqual(moneyIn(m, map), { needs: [], props: [], kept: ["rental.fee"] });
  assert.deepEqual(s.typed, { ids: ["rental.fee"], says: "the fee", of: ["fee"], roles: [{ id: "office", name: "Office", sees: true }, { id: "warehouse", name: "Warehouse", sees: true }], maybe: ["rental.fee"] });
  assert.deepEqual(s.keeps[0].of.filter((p) => p.money).map((p) => p.name), ["fee"]);
  ok({ ...structuredClone(DELIVERIES), adds: DELIVERIES.adds.map((k) => (k.id === "delivery" ? { ...k, properties: { ...k.properties, freight: { type: "number", unit: "$", means: "what the drop pays" } } } : k)) });
});
test("the owner's own word is taken where it is the id too, and one cut short is no name", () => {
  const says = (p, means = p.replace(/_/g, " ")) => checkManifest({ name: "Floor", does: "What is where.", adds: [{ id: "run", name: "Run", plural: "Runs", means: "one run", key: "run", properties: { run: { type: "text", means: "which" }, [p]: { type: "text", means } } }], changes: [], open_to: [] }, { map }).say;
  for (const p of ["station", "resin", "mold", "bay", "ink", "dye_lot", "press_side", "customer"]) assert.equal(says(p), undefined, p); for (const p of ["qty", "cust", "shp_dt", "po", "ord_qty", "wt"]) assert.match(says(p)?.join() ?? "taken", /means says what it is as the owner would, and not its id/, p); assert.equal(says("qty", "how many"), undefined);
  // one that is written as no id is, or that they said themselves, is their word
  assert.equal(says("ph", "pH"), undefined); const spoken = (p, words) => checkManifest({ name: "Floor", does: "What is where.", adds: [{ id: "run", name: "Run", plural: "Runs", means: "one run", key: "run", properties: { run: { type: "text", means: "which" }, [p]: { type: "text", means: p } } }], changes: [], open_to: [] }, { map, spoken: words }).say;
  assert.equal(spoken("pcs", "Count the PCS in each tote."), undefined); assert.ok(spoken("pcs", "Count the pieces.")); assert.ok(spoken("po", "Post the poles."));
  const def = (means) => ({ name: "Tank", plural: "Tanks", means: "a tank", properties: { ph: { type: "number", unit: "pH", means } } }); assert.equal(called(def("pH"), "ph"), "pH"); assert.equal(called(def("the pH, by the meter"), "ph"), "pH");
});
test("a look is a check by another name: at most six, and no two share a name", () => {
  const of = (more) => checkManifest({ name: "Floor", does: "What is where.", adds: [], changes: [], open_to: [], checks: ["a"], ...more }, { map }); assert.deepEqual(checksOf(of({ looks: ["b"] }).manifest), ["a", "b"]); assert.equal("looks" in of({}).manifest, false);
  assert.match(of({ looks: ["a"] }).say.join(), /two have the same name/); assert.match(of({ looks: Array.from({ length: 7 }, (_, i) => `l${i}`) }).say.join(), /looks: at most 6/);
});
test("a price from the books can't be copied into money that staff see, whichever piece came first", () => {
  const rentals = ok(RENTAL), copier = { name: "Rates", does: "Sets the fee.", reads: { price: ["unit_price_usd"], rental: ["rental", "fee"] }, changes: [{ kind: "rental", may: ["edit"], roles: [] }], open_to: [] };
  const said = check(copier, { p1: rentals }).say.join(); assert.match(said, /"Rates" reads price and can change rental\.fee, which Warehouse sees in "Rentals"/); assert.doesNotMatch(said, /Office/);
  assert.match(checkManifest(RENTAL, { map, others: { p2: { ...copier, open_to: [], adds: [], today: [], not: [], checks: [] } } }).say.join(), /which Warehouse sees/);
  // told not to: they don't see it, so there is nothing to refuse; and what isn't money may still be changed
  assert.ok(check(copier, { p1: { ...rentals, hide_money: ["warehouse"] } }).manifest);
  ok({ ...copier, changes: [{ kind: "rental", may: ["edit"], only: ["rental"], roles: [] }] }, { p1: rentals });
  // and a piece that reads a price itself keeps it as one: a second piece shows it to nobody who may not
  const costed = ok({ ...RENTAL, reads: { price: ["unit_price_usd"] }, open_to: [], changes: [{ kind: "rental", may: ["add"], roles: [] }] }), shape = shapeOf(map, [costed]);
  assert.equal(shape.hides(WAREHOUSE, "rental", "fee"), true); assert.equal(shape.hides(OWNER, "rental", "fee"), false); assert.equal(shape.hides(WAREHOUSE, "rental", "owes"), false);
});

test("a word that is taken is refused once, with a name to use, and nothing is said that only follows from it", () => {
  const rental = (properties, id = "rental") => ({ name: "Rentals", does: "What is out.", adds: [{ id, name: "Rental", plural: "Rentals", means: "one thing out on hire", key: "rental", properties: { rental: { type: "text", means: "which" }, ...properties } }], changes: [{ kind: id, may: ["add"], roles: ["office"] }], open_to: ["office"], today: [{ kind: id, when: [{ property: "rental", op: "filled" }], title: "{rental} is out" }] });
  const says = (m) => checkManifest(m, { map }).say;
  assert.equal(says(rental({ line: { type: "text", means: "the line it runs on" }, sheet: { type: "text", means: "the job sheet" } })), undefined, "a production line is a thing to say");
  for (const [p, instead] of [["by", "made_by"], ["day", "due"], ["key", "code"], ["linked", "goes_with"], ["as_written", "notes"]]) { const s = says(rental({ [p]: { type: "text", means: "something" } })); assert.equal(s.length, 1, s.join("\n")); assert.match(s[0], new RegExp(`every row has ${p} already.*such as ${instead}`)); }
  const s = says(rental({ fee: { type: "number", means: "what it costs a day" } })); assert.equal(s.length, 1, s.join("\n")); assert.match(s[0], /no unit/);
});
