// The three readings of lib/defense.js, on Henderson Supply: each finds the answer planted in its files, and one without its
// inputs stays silent. Expected answers come from golden.json.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import * as defenseModule from "./defense.js";
import { defense } from "./defense.js";

const { files, golden } = build();
const rows = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
const bills = importBills(files[`${PREFIX}supplier-bills.csv`]).rows;
const setup = JSON.parse(files[`${PREFIX}setup.json`]);
const run = defense({ rows, bills, setup, asOf: golden.fixed_day });
const of = (kind) => run.finds.filter((f) => f.kind === kind);

test("prices left behind against cost: the three accounts on 2025 prices, about the planted gap", () => {
  const stale = of("stale_price");
  assert.deepEqual(stale.map((f) => f.who).sort(), golden.old_prices.accounts.map((a) => a.account).sort());
  const monthly = stale.reduce((s, f) => s + f.stakeCents / 12, 0) / 100;
  assert.ok(Math.abs(monthly - golden.old_prices.usd_a_month) / golden.old_prices.usd_a_month < 0.15, `${monthly} a month against ${golden.old_prices.usd_a_month}`);
});

test("the slow payer and the supplier's creep", () => {
  assert.ok(of("slow_payer").some((f) => f.who === golden.slow_payer.account));
  const creep = of("price_creep");
  assert.ok(creep.some((f) => f.who === golden.price_creep.supplier && new RegExp(`${golden.price_creep.pct}% on Nov 2`).test(f.detail)), JSON.stringify(creep.map((f) => f.detail)));
});

test("a module whose inputs are missing stays silent and says what it needs", () => {
  const bare = defense({ rows: rows.map(({ paid, ...r }) => r) });
  assert.deepEqual(bare.finds, []);
  assert.equal(bare.needs.length, 3);
});

test("no rebate, delivery cost or cost to serve is looked for: rules of an offer we left (2026-12-29)", () => {
  const kinds = new Set(run.finds.map((f) => f.kind));
  assert.deepEqual([...kinds].sort(), ["price_creep", "slow_payer", "stale_price"]);
  for (const gone of ["rebateLedger", "serveLedger", "onThePage", "TYPED_NOTE"]) assert.equal(defenseModule[gone], undefined, gone);
});

test("no tool on the statement is offered to be taken over or replaced (2026-12-21)", () => {
  assert.equal(defenseModule.toolsOnStatement, undefined);
});

test("asked twice, the second answer is the same whatever was done to the first; other bills give their own", () => {
  const ask = (more = {}) => defense({ rows, bills, setup, asOf: golden.fixed_day, ...more }), was = structuredClone(ask()), got = ask();
  for (const f of got.finds) { f.stakeCents = 0; f.evidence.lines.length = 0; f.codes?.push("changed"); }
  got.finds.length = 0; got.needs.push("changed");
  assert.deepEqual(ask(), was);
  assert.ok(was.finds.some((f) => f.kind === "price_creep"));
  assert.ok(!ask({ bills: null }).finds.some((f) => f.kind === "price_creep"));
  assert.deepEqual(ask(), was, "and the first is still itself after the others");
});

test("a supplier's rise is that supplier's own: buying from a dearer one is none, and one supplier under two names is one", () => {
  const day = (n) => new Date(Date.UTC(2026, 10, 30) - n * 864e5).toISOString().slice(0, 10);
  const bill = (line, n, supplier, unitCents, qty = 10) => ({ line, supplier, when: day(n), code: "HCS", what: "Cap screws", qty, unitCents, cents: unitCents * qty, credit: false });
  const sold = [{ line: 2, who: "Ann", invoice: "1", when: day(0), code: "HCS", what: "Cap screws", qty: 1, unitCents: 900, cents: 900 }];
  const rises = (bills, setup = {}, today = null) => defense({ rows: sold, bills, setup, asOf: day(0), today }).finds.filter((f) => f.kind === "price_creep").map((f) => `${f.who}|${f.detail}|${f.stakeCents}`);
  // neither raised anything: the owner went from the cheap one to the dear one
  assert.deepEqual(rises([bill(2, 120, "CHEAP", 300), bill(3, 30, "CHEAP", 300), bill(4, 8, "RUSH", 500)]), []);
  // Cheap did raise its price; while the owner buys from it that is said, whatever Rush sent in between counting for nothing
  assert.deepEqual(rises([bill(2, 120, "CHEAP", 300), bill(4, 38, "RUSH", 500, 1000), bill(3, 30, "CHEAP", 330)]), ["CHEAP|Cheap raised cap screws 10% on Oct 31.|1200"]);
  // and once they buy from another, no rise is spoken of
  assert.deepEqual(rises([bill(2, 120, "CHEAP", 300), bill(3, 30, "CHEAP", 330), bill(4, 8, "RUSH", 500)]), []);
  // two names the owner joined are one supplier, said by the name it goes by now; two it did not join are two
  const two = [bill(2, 120, "ACME BOLT", 300), bill(3, 100, "ACME BOLT", 300), bill(4, 30, "ACME FASTENING", 330)];
  assert.deepEqual(rises(two), []);
  assert.deepEqual(rises(two, { aliases: { supplier: { "acme fastening": "ACME BOLT" } } }), ["ACME BOLT|Acme Bolt raised cap screws 10% on Oct 31.|1200"]);
  assert.deepEqual(rises([bill(2, 100, "Acme Bolt", 300), bill(3, 30, "ACME BOLT", 330)]).length, 1, "however it is cased");
  // two prices on one day are no rise, and nothing rises from a free line
  assert.deepEqual(rises([bill(2, 8, "CHEAP", 300), bill(3, 8, "CHEAP", 500)]), []);
  assert.deepEqual(rises([bill(2, 40, "CHEAP", 0), bill(3, 8, "CHEAP", 500)]), []);
  // a bill typed for next month raises nothing on a day still to come
  assert.deepEqual(rises([bill(2, 120, "CHEAP", 300), bill(3, 30, "CHEAP", 300), bill(4, -28, "CHEAP", 500)], {}, day(0)), []);
});
