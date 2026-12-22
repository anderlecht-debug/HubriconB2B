// lib/build_map.js: what a build stands on, read out of its own spec. A reading and a measure are code, not a spec, and a bigger ask is
// neither, so what those stand on is named by hand there: this fails the day one is added and not named.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROLES, seatOf, veil } from "./access.js";
import { PLAN_NAME, PLAN_ON, READS, planWiring, standsOn, wantsOf, wholeWiring, wiringOf } from "./build_map.js";
import { SHARED, THINGS, ontologyOf } from "./ontology.js";
import { LIST_READINGS, MEASURES, ownResult, readOwn } from "./own.js";
import { NEVER_SAY } from "./owner.js";
import { PLANS, planFor } from "./takes.js";
import { RECIPES } from "./tool_recipes.js";

const row = (line, who, when, code, cents, invoice, more = {}) => ({ line, who, when, code, what: `Part ${code}`, qty: 1, unitCents: cents, cents, invoice, ...more });
const ROWS = [row(2, "Oak Mill", "2026-03-02", "A1", 5000, "1"), row(3, "Oak Mill", "2026-04-02", "B2", 7000, "2"), row(4, "Ash Works", "2026-05-02", "A1", 5000, "3")];
const BILLS = [{ line: 2, when: "2026-02-01", supplier: "North Steel", code: "A1", what: "Part A1", qty: 5, unitCents: 3000, cents: 15000, credit: false }];
const IN = { rows: ROWS, bills: BILLS, files: { invoices: "MADE-UP-sales.csv", bills: "MADE-UP-bills.csv" }, setup: {} };
const own = (raw, inputs = IN) => { const r = readOwn({ name: "Try", asked: "What is on it?", every: 1, ...raw }, { rows: inputs.rows, inputs }); assert.ok(r.own, r.say); return r.own; };
const recipe = (id, inputs = {}) => own({ recipe: id, inputs });

test("every reading, every measure and every bigger ask has what it stands on named, each a thing the map has", () => {
  assert.deepEqual(Object.keys(READS).sort(), Object.keys(LIST_READINGS).sort());
  assert.deepEqual(Object.keys(PLAN_ON).sort(), PLANS.map((p) => p.id).sort());
  assert.deepEqual(Object.keys(PLAN_NAME).sort(), PLANS.map((p) => p.id).sort());
  for (const [id, kinds] of [...Object.entries(READS), ...Object.entries(PLAN_ON)]) assert.ok(kinds.length && kinds.every((k) => THINGS[k]), id);
  for (const id of Object.keys(MEASURES)) assert.ok(standsOn({ measure: id }, IN, SHARED).length, id);
  for (const name of Object.values(PLAN_NAME)) assert.doesNotMatch(name, NEVER_SAY);
});

test("every recipe stands on something, the thing it is about first", () => {
  for (const [id, r] of Object.entries(RECIPES)) {
    const need = Object.fromEntries(Object.entries(r.inputs).filter(([, i]) => i.required).map(([k, i]) => [k, i.type === "number" ? 30 : "A1"])), on = standsOn(recipe(id, need), IN);
    assert.ok(on.length, id);
    assert.ok(on.every((k) => SHARED.kinds[k]), id);
  }
  assert.ok(standsOn(recipe("cost_up_price_not"), IN).includes("supplier_bill"), "a list about a cost stands on the bills");
  assert.ok(!standsOn(recipe("late_invoices"), IN).includes("supplier_bill"), "and one about what is owed does not");
});

test("the drawing says the files that are in, by name and how long, and joins each to what it holds", () => {
  const ont = ontologyOf(IN), o = recipe("cost_up_price_not"), w = wiringOf(o, { inputs: IN, ont, state: "on", today: 0, shows: [{ name: "Today" }, { name: "A page", on: false }] });
  const bills = w.files.find((f) => f.id === "bills");
  assert.deepEqual([bills.name, bills.have, bills.n, bills.file], ["Supplier bills", true, 1, "MADE-UP-bills.csv"]);
  for (const [a, b] of w.wires) assert.ok([a, b].every((id) => ["b", ...w.files.map((f) => `f:${f.id}`), ...w.kinds.map((k) => `k:${k.kind}`), "s:0", "s:1"].includes(id)), `${a} to ${b}`);
  assert.deepEqual(w.wires.filter(([a]) => a === "b").map((x) => x[2]), [true, false], "the step nobody has taken is not joined");
  assert.equal(wiringOf(o, { inputs: IN, ont, state: "ready", shows: [{ name: "Today" }] }).wires.at(-1)[2], false, "nor is Today, before it is turned on");
  assert.ok(!w.more.some((m) => w.kinds.some((k) => k.name === m)), "what else the map holds is what this one does not use");
});

test("a list that waits on a file says which, and that file is left open", () => {
  const ont = ontologyOf(IN), o = recipe("running_low"), needs = ownResult(o, IN, "2026-05-02").needs, wants = wantsOf(needs);
  assert.deepEqual(wants, { from: "stock count", says: "Not in yet" });
  const w = wiringOf(o, { inputs: IN, ont, state: "waits", wants, shows: [{ name: "Today" }] }), f = w.files.find((x) => x.id === "stock count");
  assert.deepEqual([f.have, f.says], [false, "Not in yet"]);
  assert.ok(w.wires.filter(([, b]) => b === "b").every((x) => !x[2]), "nothing reaches it yet");
  assert.equal(wantsOf("your supplier bills").from, "bills");
  assert.equal(wantsOf("That is too much to work out at once."), null, "a reason is not a file");
  assert.equal(wantsOf(null), null);
});

test("everything in one drawing: each file and each kind once, at most eight pieces, the rest counted", () => {
  const ont = ontologyOf(IN), kept = Array.from({ length: 11 }, (_, i) => ({ own: { ...recipe(i % 2 ? "late_invoices" : "biggest"), name: `List ${i}` }, today: i, state: i === 1 ? "ready" : "on" }));
  const w = wholeWiring(kept, { inputs: IN, ont });
  assert.equal(w.builds.length, 8);
  assert.equal(w.left, 3);
  assert.equal(new Set(w.files.map((f) => f.id)).size, w.files.length);
  assert.equal(new Set(w.kinds.map((k) => k.kind)).size, w.kinds.length);
  assert.ok(w.wires.filter(([, b]) => b === "b:1").every((x) => !x[2]), "one that is only ready is not joined");
  assert.ok(!w.wires.some(([, b]) => b === "b"), "each line ends at a piece");
});

test("a bigger ask is drawn on what it would stand on, with what is missing left open", () => {
  const ont = ontologyOf(IN), plan = planFor("I need to schedule jobs on my machines so we stop missing due dates", { inputs: IN, map: ont }), w = planWiring(plan, { inputs: IN, ont });
  assert.deepEqual([w.built.name, w.built.state, w.built.today], ["Jobs in order, by machine", "plan", null]);
  assert.equal(w.kinds.find((k) => k.kind === "job").have, false);
  assert.ok(w.wires.filter(([, b]) => b === "b" || b.startsWith("s:")).every((x) => !x[2]));
});

test("someone who may not see costs or prices gets neither the file's name nor how long it is, nor a kind hidden from them", () => {
  const whole = ontologyOf(IN);
  for (const role of Object.keys(ROLES).filter((r) => r !== "owner")) {
    const seat = seatOf({ role }), ont = veil(whole, seat);
    if (seat.full) continue;
    const w = wiringOf(recipe("cost_up_price_not"), { inputs: IN, ont, state: "on" });
    for (const f of w.files) {
      const shut = f.id === "bills" ? !seat.costs : f.id === "invoices" ? !seat.prices : false;
      if (shut) assert.deepEqual([f.says, f.n, f.file], ["In Hubris", undefined, undefined], `${role}: ${f.name}`);
    }
    assert.ok(w.kinds.every((k) => !ont.hides?.(k.kind)), role);
    assert.ok(w.more.every((m) => !Object.keys(whole.kinds).some((k) => whole.kinds[k].plural === m && ont.hides?.(k))), role);
  }
});
