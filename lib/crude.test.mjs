// The second sum beside every number (lib/crude.js): what it makes of plain files, what it calls far apart, and how much it
// catches and marks for nothing over the invented shops (scripts/trial/crude_bench.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { apart, crudeOf } from "./crude.js";
import { run } from "../scripts/trial/crude_bench.mjs";

const on = (d) => new Date(Date.parse("2026-10-16T00:00:00Z") + d * 864e5).toISOString().slice(0, 10), FROM = "TARN METALS";
const rows = Array.from({ length: 100 }, (_, i) => ({ when: on(i - 99), code: "CW-7", what: "Copper washers", qty: 10, unitCents: 400, cents: 4000 }));
const sheet = [{ code: "CW-7", what: "Copper washers", onHand: 50, counted: on(-10), supplier: FROM, quotedLead: 8 }], bill = (d, qty, unitCents, cents = qty * unitCents) => ({ when: on(d), supplier: FROM, code: "CW-7", what: "Copper washers", qty, unitCents, cents, credit: false });
const sees = (files) => crudeOf({ rows, sheet, bills: [], pos: [], ...files }, { asOf: on(0), today: on(0) })({ code: "CW-7", what: "Copper washers", supplier: FROM });

test("a bill is read by its money, so 2 boxes and 200 single ones for the same amount are the same goods", () => {
  const ones = sees({ bills: [bill(-5, 200, 240)] }), boxes = sees({ bills: [bill(-5, 2, 24000)] });
  assert.equal(ones.aDay, 10); assert.equal(Math.round(ones.left), Math.round(boxes.left)); assert.equal(Math.round(ones.left), 150);
  // an amount the file left blank was filled in from the quantity: no money to go by
  assert.equal(sees({ bills: [{ ...bill(-5, 1000, 1400), unit: "C", worked: true }] }), null);
});

test("the two sums are far apart where one is several times the other, and not where they only differ", () => {
  const it = sees({ bills: [bill(-5, 200, 240)] });
  assert.equal(apart(it, { qty: 100, have: 150, pace: 10 }), null);
  assert.equal(apart(it, { qty: 60, have: 190, pace: 10 }), null);
  // 2,000 taken to be there, and by the money about 150: it runs out while nothing is ordered
  assert.equal(apart(it, { qty: 0, have: 2000, pace: 10 })?.is, "short");
  // 4 taken to be there, and by the money 150
  assert.equal(apart(sees({ bills: [bill(-5, 400, 240)] }), { qty: 200, have: 4, pace: 10 })?.is, "much");
  assert.equal(sees({ sheet: [] }), null);
});

test("over the invented shops it marks few right numbers and most far wrong ones", () => {
  const r = run({ shops: 150 }), all = Object.values(r.bent), of = (k, name) => Object.entries(r.bent).filter(([n]) => name.test(n)).reduce((t, [, b]) => t + b[k], 0);
  assert.ok(r.right > 300, JSON.stringify(r).slice(0, 200));
  assert.ok(r.right_marked / r.right < 0.015, `right ones marked by nothing else: ${r.right_marked} of ${r.right}`);
  // a mistake of 12 times or more, in what sold or in what came
  assert.ok(of("marked", /sales, \d+ times too many/) / of("wrong", /sales, \d+ times too many/) > 0.9);
  assert.ok(of("marked", /what came.*(12|30|100) times too many/) / of("wrong", /what came.*(12|30|100) times too many/) > 0.9);
  assert.ok(all.reduce((t, b) => t + b.marked, 0) / all.reduce((t, b) => t + b.wrong, 0) > 0.8);
});
