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
import * as defenseModule from "./defense.js";
import { defense, rebateLedger, serveLedger } from "./defense.js";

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

test("small drops, the slow payer, the missed rebate and the supplier's creep", () => {
  assert.deepEqual(of("small_drop").map((f) => f.who).sort(), golden.small_drops.map((d) => d.account).sort());
  assert.ok(of("slow_payer").some((f) => f.who === golden.slow_payer.account));
  const rebate = of("rebate");
  assert.equal(rebate.length, 1);
  assert.equal(rebate[0].who, golden.rebate.supplier);
  assert.match(rebate[0].detail, /^2026 Q3:/);
  assert.ok(Math.abs(rebate[0].stakeCents / 100 - golden.rebate.credit_missing_usd) <= 1);
  const creep = of("price_creep");
  assert.ok(creep.some((f) => f.who === golden.price_creep.supplier && new RegExp(`${golden.price_creep.pct}% on Nov 2`).test(f.detail)), JSON.stringify(creep.map((f) => f.detail)));
});

test("a module whose inputs are missing stays silent and says what it needs", () => {
  const bare = defense({ rows: rows.map(({ paid, ...r }) => r) });
  assert.deepEqual(bare.finds, []);
  assert.equal(bare.needs.length, 5);
});

test("no tool on the statement is offered to be taken over or replaced (2026-12-21)", () => {
  assert.equal(defenseModule.toolsOnStatement, undefined);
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
      assert.equal(calls.get(x.who).stakeCents, Math.round(-x.six.net * 2));
      assert.equal(calls.get(x.who).worth, undefined, "no dollar range");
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

test("asked twice, the second answer is the same whatever was done to the first; other bills or rebates give their own", () => {
  const ask = (more = {}) => defense({ rows, bills, setup, asOf: golden.fixed_day, ...more }), was = structuredClone(ask()), got = ask();
  for (const f of got.finds) { f.stakeCents = 0; f.evidence.lines.length = 0; f.codes?.push("changed"); }
  got.finds.length = 0; got.needs.push("changed");
  assert.deepEqual(ask(), was);
  assert.ok(was.finds.some((f) => f.kind === "rebate"));
  assert.ok(!ask({ setup: { ...setup, rebates: [] } }).finds.some((f) => f.kind === "rebate"));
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
