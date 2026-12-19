// Defense and infrastructure savings (docs/history/SPEC.md sections 7.2 and 7.3, task 3), on
// Henderson Supply: each module finds the answer planted in its files, a module without its inputs
// stays silent, and a tool whose charge stopped is credited in full. Expected answers come from
// golden.json.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { readStatement } from "./bank.js";
import { defense, hoursSaved, rebateLedger, serveLedger, toolsOnStatement } from "./defense.js";
import { WORTH } from "./rules.js";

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

// The proving ground's finding (scripts/trial, 2026-12-19): a credit claimed a year late left its quarter listed as
// unclaimed for good, and the credit a supplier sent on time for another quarter was read as the claim's answer.
test("each credit pays one quarter, the one whose amount it is nearest: a late credit closes its own, a timely one never pays an old claim", () => {
  const tier = { supplier: "ACME MEATS", quarter_threshold_usd: 10000, rate: 0.02, since: "2026-01-01" };
  const bought = (when, cents, line) => ({ supplier: "ACME MEATS", when, cents, line, credit: false });
  const credit = (when, cents, line) => ({ supplier: "ACME MEATS", when, cents: -cents, line, credit: true });
  // Q1 owes $240 and is never credited; Q2 owes $300 and its credit comes on time
  const bills = [bought("2026-02-10", 1200000, 2), bought("2026-05-12", 1500000, 3), credit("2026-07-22", 30000, 4), bought("2026-08-03", 1100000, 5)];
  const ledger = rebateLedger(bills, tier, "2026-11-30");
  assert.deepEqual(ledger.map((x) => [x.quarter, x.owed, x.credit?.when ?? null]), [["2026 Q1", 24000, null], ["2026 Q2", 30000, "2026-07-22"], ["2026 Q3", 22000, null]]);
  const found = (bs, asOf) => defense({ rows: [], bills: bs, setup: { rebates: [tier] }, asOf }).finds.filter((f) => f.kind === "rebate").map((f) => f.quarter);
  assert.deepEqual(found(bills, "2026-11-20"), ["2026 Q1"], "Q1 is still owed; Q3 ended under 60 days ago");
  // the Q1 credit, claimed and paid in December: Q1 is closed, however late it came
  const late = [...bills, credit("2026-12-14", 24000, 6), bought("2026-12-20", 100, 7)];
  assert.equal(rebateLedger(late, tier).find((x) => x.quarter === "2026 Q1").credit.when, "2026-12-14");
  assert.deepEqual(found(late, "2026-12-21"), ["2026 Q3"]);
});

// Cost to serve (task 14g, 2026-12-04): serveLedger is the book both delivery rules decide on, so a page that
// shows its figures shows what Hubris read. Its six months' net decides the rule: below zero is a find, unless
// the account is already reported as a small drop.
const ctsAgrees = (book, finds) => {
  const drops = new Set(finds.filter((f) => f.kind === "small_drop").map((f) => f.who));
  const calls = new Map(finds.filter((f) => f.kind === "cost_to_serve").map((f) => [f.who, f]));
  for (const x of book) {
    const costly = Boolean(x.six && x.six.net < 0 && !drops.has(x.who));
    assert.equal(calls.has(x.who), costly, `${x.who}: net ${x.six?.net} against the rule's decision`);
    if (costly) {
      const w = WORTH.cost_to_serve, at = -x.six.net * 2;
      assert.deepEqual(calls.get(x.who).worth, { low: Math.floor((at * w.low) / 100) * 100, high: Math.floor((at * w.high) / 100) * 100 });
    }
  }
  return calls;
};

test("cost to serve: on Henderson the accounts under water are exactly the small drops, so no account is called twice", () => {
  const book = serveLedger({ rows, bills, setup, asOf: golden.fixed_day });
  const under = book.filter((x) => x.six && x.six.net < 0).map((x) => x.who).sort();
  assert.deepEqual(under, of("small_drop").map((f) => f.who).sort());
  assert.equal(ctsAgrees(book, run.finds).size, 0);
});

test("cost to serve: an account whose wait sinks it below zero is called, at twice its six months' loss", () => {
  const day = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  const line = (who, whoNo, invoice, when, waited) => ({ line: invoice, who, whoNo, invoice: String(invoice), when, what: "Fryer oil", code: "OIL", qty: 100, unitCents: 10000, cents: 1000000, due: day(when, 30), paid: day(when, waited) });
  const mine = [
    ...["2026-06-10", "2026-07-10", "2026-08-01"].map((d, i) => line("Slow Cafe", "C1", 10 + i, d, 120)),
    ...["2026-06-10", "2026-07-10", "2026-08-01"].map((d, i) => line("Quick Cafe", "C2", 20 + i, d, 1)),
  ];
  const cost = [{ line: 1, supplier: "Oil Co", when: "2026-01-01", code: "OIL", what: "Fryer oil", qty: 1, unitCents: 9970, cents: 9970, credit: false }];
  const s = { accounts: [{ name: "Slow Cafe", drive_minutes: 10 }, { name: "Quick Cafe", drive_minutes: 10 }], delivery: { cost_per_drive_minute_usd: 1.1, round_trip: true } };
  const book = serveLedger({ rows: mine, bills: cost, setup: s, asOf: "2026-11-30" });
  const slow = book.find((x) => x.who === "Slow Cafe").six;
  // each delivery earns $30 against a $22 drive, so it is no small drop; the wait is what sinks it
  assert.equal(slow.margin, 9000);
  assert.equal(slow.deliveries, 6600);
  assert.ok(Math.abs(slow.waitCost - 3000000 * (120 / 365) * 0.08) < 1e-6);
  const calls = ctsAgrees(book, defense({ rows: mine, bills: cost, setup: s, asOf: "2026-11-30" }).finds);
  assert.deepEqual([...calls.keys()], ["Slow Cafe"]);
  assert.match(calls.get("Slow Cafe").move, /^Look at Slow Cafe's minimum order, delivery fee or price.$/);
});

test("two invoices to one account on one day are two orders, each with only its own lines' margin", () => {
  const row = (line, invoice, qty) => ({ line, who: "Twin Cafe", whoNo: "T1", invoice, when: "2026-11-02", what: "Fryer oil", code: "OIL", qty, unitCents: 10000, cents: qty * 10000 });
  const rows = [row(2, "A-1", 10), row(3, "A-1", 5), row(4, "A-2", 1)];
  const bills = [{ line: 1, supplier: "Oil Co", when: "2026-01-01", code: "OIL", what: "Fryer oil", qty: 1, unitCents: 9000, cents: 9000, credit: false }];
  const setup = { accounts: [{ name: "Twin Cafe", drive_minutes: 10 }], delivery: { cost_per_drive_minute_usd: 1, round_trip: false } };
  const book = serveLedger({ rows, bills, setup, asOf: "2026-11-30" });
  const margins = book[0].orders.map((o) => o.margin).sort((a, b) => a - b);
  assert.deepEqual(margins, [1000, 15000], "A-2 earns $10 on its one line, A-1 $150 on its two; neither is credited the whole day's $160");
});
