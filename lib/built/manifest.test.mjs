import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { seatOf } from "../access.js";
import { ontologyOf } from "../ontology.js";
import { checkFiles } from "./check.js";
import { checkManifest, mayDo, mayOpen, missingFrom, saidOf, standsIn } from "./manifest.js";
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
test("a figure with no unit is refused, since it could be a price nobody marked", () => fails((m) => { delete m.adds[0].properties.holds.unit; }, /no unit/));
test("a piece that holds a price and saves anything isn't opened to someone who may not see it", () => {
  fails((m) => { m.reads.order.push("total_usd"); }, /Warehouse|warehouse/);
  fails((m) => { m.adds[1].properties.freight = { type: "number", unit: "$", means: "what the drop pays" }; }, /may not see/);
  // it may be opened to them when it saves nothing: the prices are left out for them
  const m = ok({ name: "Orders", does: "Lists orders.", reads: { order: ["order", "total_usd"] }, open_to: ["warehouse"] });
  assert.equal(mayOpen(m, WAREHOUSE, map), null);
  // asked again at every open: a person whose prices were taken away
  const priced = ok({ ...structuredClone(DELIVERIES), reads: { order: ["total_usd"] }, open_to: ["manager"], changes: [{ kind: "truck", may: ["add"], roles: ["manager"] }], today: [] });
  assert.match(mayOpen(priced, seatOf({ role: "manager", sees_costs: false, sees_prices: false }), map), /doesn't see/);
  assert.equal(mayOpen(priced, OWNER, map), null);
});
test("who may do what", () => {
  const m = ok(DELIVERIES);
  assert.equal(mayDo(m, WAREHOUSE, "edit", "delivery", ["step"]), null);
  assert.match(mayDo(m, WAREHOUSE, "edit", "delivery", ["customer"]), /can't change customer/);
  assert.match(mayDo(m, WAREHOUSE, "add", "delivery"), /can't add/);
  assert.match(mayDo(m, OWNER, "add", "order"), /doesn't add/);
  assert.match(mayOpen(m, seatOf({ role: "sales" }), map), /isn't open to your role/);
});
test("two pieces that pass words from someone who sees prices to someone who may not: said whichever goes on second", () => {
  const b = ok(DELIVERIES), a = ok({ name: "Loads by value", does: "Plans loads.", reads: { order: ["total_usd"], delivery: ["delivery", "customer"] }, changes: [{ kind: "delivery", may: ["edit"], roles: ["manager"] }], open_to: ["manager"] }, { p1: b });
  assert.deepEqual(saidOf(a, map, [b]).pairs, [{ sees: "Loads by value", shown: "Deliveries", who: ["Office", "Warehouse"] }]);
  assert.deepEqual(saidOf(b, map, [a]).pairs, [{ sees: "Loads by value", shown: "Deliveries", who: ["Office", "Warehouse"] }]);
  assert.deepEqual(saidOf(b, map, []).pairs, []);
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
