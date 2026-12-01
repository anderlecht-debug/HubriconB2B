// lib/deal.js: a deal's floors, its days to cash and a big payment against the worst month, worked by hand.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as bank from "./bank.js";
import { DealError, canIAfford, daysToCash, dealFloor } from "./deal.js";

test("a deal's two floors: its own cash, and its share of fixed costs by the hour", () => {
  const d = dealFloor({ price: 450, parts: 120, hours: 3, cost_per_hour: 35, overhead_per_hour: 40 });
  assert.equal(d.cash_floor_usd, 225); // 120 + 3 × 35
  assert.equal(d.keeps_usd, 225);
  assert.equal(d.keeps_per_hour_usd, 75);
  assert.equal(d.full_cost_floor_usd, 345); // 225 + 3 × 40
  assert.match(d.verdict, /It pays\.$/);
});

test("below its cash, a deal says so; below the full-cost floor, it pays only into empty hours", () => {
  assert.match(dealFloor({ price: 200, parts: 120, hours: 3, cost_per_hour: 35 }).verdict, /^At \$200 the job puts out \$25 more cash than it brings\. The lowest price that pays its own cash is \$225\./);
  assert.match(dealFloor({ price: 300, parts: 120, hours: 3, cost_per_hour: 35, overhead_per_hour: 40 }).verdict, /^It keeps \$75 in cash, so with hours that would otherwise sit empty it adds \$75 to the month/);
});

test("in a full week, a deal is held to the owner's usual take an hour, and the counter-offer is named", () => {
  const d = dealFloor({ price: 400, parts: 120, hours: 3, cost_per_hour: 35, usual_per_hour: 90, week_full: true });
  assert.equal(d.usual_rate_floor_usd, 495); // 225 + 3 × 90
  assert.match(d.verdict, /Counter at \$495/);
});

test("days to cash: parts on day 0, labor on the last day, the rest after the terms; the deposit that covers it", () => {
  const c = daysToCash({ price: 8000, parts: 3500, labor: 1200, job_days: 2, terms_days: 30 });
  assert.deepEqual(c.timeline.map((e) => [e.day, e.running_usd]), [[0, -3500], [2, -4700], [32, 3300]]);
  assert.equal(c.lowest_usd, -4700);
  assert.equal(c.out_of_pocket_from_day, 0);
  assert.equal(c.deposit_that_never_goes_below_zero_percent, 59); // 4,700 of 8,000, rounded up
  const covered = daysToCash({ price: 8000, parts: 3500, labor: 1200, job_days: 2, terms_days: 30, deposit_percent: 59 });
  assert.ok(covered.lowest_usd >= 0);
  assert.match(covered.verdict, /never leaves you out of pocket|never has you out of pocket/);
});

test("can I afford this: the payment, then a month like the worst one on the statement", () => {
  const rows = ["Date,Description,Amount"];
  // Jan: in 20,000 out 15,000; Feb: in 12,000 out 16,000 (the worst); Mar: in 18,000 out 15,000
  for (const [m, i, o] of [["01", 20000, 15000], ["02", 12000, 16000], ["03", 18000, 15000]]) {
    rows.push(`2026-${m}-01,OPENING NOTE,0.01`, `2026-${m}-10,SQUARE INC DEPOSIT,${i}`, `2026-${m}-20,OAKCLIFF YARD RENT,-${o}`, `2026-${m}-28,MISC,-0.01`);
  }
  rows.push("2026-03-31,MISC,-0.01");
  const read = bank.readStatement(rows.join("\n"));
  const a = canIAfford({ balance: 30000, amount: 12000, keep_at_least: 10000 }, read);
  assert.equal(a.after_usd, 18000);
  assert.equal(a.worst_month, "2026-02");
  assert.equal(a.after_worst_month_usd, 14000);
  assert.match(a.verdict, /^Yes, on the months on file: \$18,000 is left on the day it is paid, and \$14,000 after a month like your worst/);
  const b = canIAfford({ balance: 30000, amount: 20000, keep_at_least: 10000 }, read);
  assert.equal(b.most_you_can_pay_usd, 16000); // 30,000 − 4,000 − 10,000
  assert.match(b.verdict, /^Not all at once/);
});

test("can I afford this tests the day it is paid first; a month that nets money in is never cash today", () => {
  // the red team's case: $10,000 in the account, $12,000 to pay, a worst month that still nets $5,000 in
  const a = canIAfford({ balance: 10000, amount: 12000, keep_at_least: 2000, worst_month_in: 30000, worst_month_out: 25000 });
  assert.match(a.verdict, /^Not all at once: on the day it is paid, −?\$2,000 would be left|^Not all at once: on the day it is paid, -\$2,000/);
  assert.equal(a.most_you_can_pay_usd, 8000); // 10,000 − 2,000, never more than is there
  assert.match(dealFloor({ price: 301, parts: 100, hours: 2, cost_per_hour: 100 }).verdict, /^It keeps \$1 in cash, \$0\.50 an hour\. Fixed costs are not counted/);
});

test("a deal missing a number says which", () => {
  assert.throws(() => dealFloor({ price: 100, parts: 10, hours: 0, cost_per_hour: 30 }), DealError);
  assert.throws(() => dealFloor({ price: 100, hours: 1, cost_per_hour: 30 }), /Give parts/);
  assert.throws(() => canIAfford({ amount: 10 }), /Give balance/);
});
