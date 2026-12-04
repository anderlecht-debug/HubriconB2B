// Defense and infrastructure savings (docs/build/SPEC.md sections 7.2 and 7.3, task 3), on
// Henderson Supply: each module finds the answer planted in its files, a module without its inputs
// stays silent, and a tool whose charge stopped is credited in full. Expected answers come from
// golden.json.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importBills, importInvoices } from "./importer.js";
import { readStatement } from "./bank.js";
import { defense, hoursSaved, toolsOnStatement } from "./defense.js";

const { files, golden } = build();
const rows = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
const bills = importBills(files[`${PREFIX}supplier-bills.csv`]).rows;
const setup = JSON.parse(files[`${PREFIX}setup.json`]);
const run = defense({ rows, bills, setup, asOf: golden.fixed_day });
const of = (kind) => run.finds.filter((f) => f.kind === kind);

test("prices left behind against cost: the three accounts on 2025 prices, about the planted gap", () => {
  const stale = of("stale_price");
  assert.deepEqual(stale.map((f) => f.who).sort(), golden.old_prices.accounts.map((a) => a.account).sort());
  const monthly = stale.reduce((s, f) => s + f.worth.high / 12, 0) / 100;
  assert.ok(Math.abs(monthly - golden.old_prices.usd_a_month) / golden.old_prices.usd_a_month < 0.15, `${monthly} a month against ${golden.old_prices.usd_a_month}`);
});

test("small drops, the slow payer, the missed rebate and the supplier's creep", () => {
  assert.deepEqual(of("small_drop").map((f) => f.who).sort(), golden.small_drops.map((d) => d.account).sort());
  assert.ok(of("slow_payer").some((f) => f.who === golden.slow_payer.account));
  const rebate = of("rebate");
  assert.equal(rebate.length, 1);
  assert.equal(rebate[0].who, golden.rebate.supplier);
  assert.match(rebate[0].detail, /^2026 Q3:/);
  assert.ok(Math.abs(rebate[0].worth.high / 100 - golden.rebate.credit_missing_usd) <= 1);
  const creep = of("price_creep");
  assert.ok(creep.some((f) => f.who === golden.price_creep.supplier && new RegExp(`${golden.price_creep.pct}% on Nov 2`).test(f.detail)), JSON.stringify(creep.map((f) => f.detail)));
});

test("a module whose inputs are missing stays silent and says what it needs", () => {
  const bare = defense({ rows: rows.map(({ paid, ...r }) => r) });
  assert.deepEqual(bare.finds, []);
  assert.equal(bare.needs.length, 5);
});

test("a tool still charging is a takeover worth its year; a stopped one is credited in full", () => {
  const statement = readStatement(files[`${PREFIX}bank-statement.csv`]).rows;
  const live = toolsOnStatement(statement, setup.tools, golden.fixed_day);
  assert.equal(live.finds.length, 1);
  assert.equal(live.finds[0].worth.high, golden.tool.monthly_usd * 12 * 100);
  // the payment reminders, taken over in November: their last charge was October's, so November counts
  assert.equal(live.credits.length, 1);
  assert.equal(live.credits[0].who, golden.taken_over.name);
  assert.equal(live.credits[0].lastCharge, golden.taken_over.last_charge);
  assert.equal(live.credits[0].cents, golden.taken_over.monthly_usd * 100);
  // the same statement with Fresho cancelled after August: September to November count, in full
  const cancelled = statement.filter((r) => !(/FRESHO/.test(r.description) && r.date > "2026-08-31"));
  const done = toolsOnStatement(cancelled, setup.tools, golden.fixed_day);
  assert.equal(done.finds.length, 0);
  assert.equal(done.credits.length, 2);
  const fresho = done.credits.find((c) => c.who === "Fresho");
  assert.equal(fresho.grade, "direct");
  assert.ok(fresho.cents >= 2 * golden.tool.monthly_usd * 100);
});

test("hours saved are measured: orders on the page times the owner's minutes and rate", () => {
  const h = hoursSaved(120, golden.order_entry);
  assert.equal(h.cents, Math.floor(((120 * golden.order_entry.minutes_per_order) / 60) * golden.order_entry.hourly_usd * 100));
  assert.equal(hoursSaved(0, golden.order_entry).cents, 0);
  assert.equal(hoursSaved(50, {}).cents, 0);
});

test("a rebate tier starting on a quarter's last day still checks that quarter, and the supplier's name matches however it is cased", () => {
  // Q2 2026 over a $10,000 tier, no credit; the tier was entered from March 31 and in lower case
  const bills = [
    { supplier: "ACME MEATS", when: "2026-04-10", cents: 600000, line: 2 },
    { supplier: "ACME MEATS", when: "2026-05-20", cents: 600000, line: 3 },
  ];
  const setup = { rebates: [{ supplier: "acme meats ", quarter_threshold_usd: 10000, rate: 0.02, since: "2026-03-31" }] };
  const found = defense({ rows: [], bills, setup, asOf: "2026-11-30" }).finds.filter((f) => f.kind === "rebate");
  assert.equal(found.length, 1, JSON.stringify(found));
  assert.match(found[0].detail, /^2026 Q2:/);
  assert.equal(found[0].once, true, "a rebate is owed once, not every month");
});
