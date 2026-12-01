// What the first fresh grader of the checks (2026-12-01) found, one test each: lib/checks.js, lib/deal.js and the
// copy lib/bank.js keeps. Every name and figure below is invented.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as bank from "./bank.js";
import { readCustomers } from "./money.js";
import { fixedCosts, invoiceShape, runChecks } from "./checks.js";
import { DealError, canIAfford } from "./deal.js";

const iso = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
const day0 = Date.UTC(2026, 0, 1) / 86400000; // Jan 1, 2026
const statementOf = (rows) => bank.readStatement(["Date,Description,Amount", ...rows.map(([d, desc, usd]) => `${iso(day0 + d)},${desc},${usd.toFixed(2)}`)].join("\n"));
const invoicesOf = (rows) => bank.readInvoices(["Date,Job,Total", ...rows.map(([d, job, usd]) => `${iso(day0 + d)},${job},${usd.toFixed(2)}`)].join("\n"));
const pick = (r, id) => ({ found: r.found.filter((x) => x.id === id), fact: r.facts.find((x) => x.id === id), quiet: r.quiet.find((x) => x.id === id), cannot: r.cannot.find((x) => x.id === id) });

/** A year, Jan to Dec 2026: monthly in and out, the owner's draws to his own checking, a loan draw in March. */
function seasonalYear() {
  const rows = [];
  // in, by month: a slow winter and a busy summer
  const inBy = [40, 38, 45, 50, 80, 95, 110, 115, 90, 70, 55, 50];
  inBy.forEach((k, m) => {
    const start = Date.UTC(2026, m, 1) / 86400000 - day0;
    rows.push([start + 1, "OPENING NOTE", 0.01], [start + 5, "SQUARE INC DEPOSIT", k * 1000], [start + 10, "WESTPARK PROPERTIES RENT", -6000], [start + 12, "GUSTO PAYROLL NET", -38000]);
    rows.push([start + 15, "ONLINE TRANSFER TO CHK ...4421", -5000], [start + 27, "MISC", -0.01]);
  });
  rows.push([Date.UTC(2026, 2, 18) / 86400000 - day0, "LOAN ADVANCE FROM LINE OF CREDIT", 25000]);
  rows.push([Date.UTC(2026, 11, 31) / 86400000 - day0, "MISC", -0.01]);
  return statementOf(rows);
}

test("can I afford this counts owner draws as money out, leaves loan draws out of money in, and tests the worst run of months", () => {
  const read = seasonalYear();
  const a = canIAfford({ balance: 100000, amount: 40000, keep_at_least: 40000, today: "2026-12-01" }, read);
  // January: in 40,000; out 6,000 + 38,000 + 5,000 (the draw counts) = 49,000: net −9,000
  assert.equal(a.worst_month, "2026-02"); // in 38,000, out 49,000: −11,000
  assert.equal(a.after_worst_month_usd, 60000 - 11000);
  // the loan draw in March is never money earned: March nets 45,000 − 49,000 = −4,000, not +21,000
  // the worst run: January to March, −9,000 − 11,000 − 4,000 = −24,000
  assert.deepEqual(a.worst_run, { months: ["2026-01", "2026-02", "2026-03"], net_usd: -24000 });
  // 60,000 − 24,000 = 36,000, under the 40,000 floor; the most: 100,000 − 24,000 − 40,000
  assert.match(a.verdict, /^Not all at once: \$60,000 is left on the day it is paid, but after a stretch like January 2026 to March 2026 \$36,000 would be left, \$4,000 under the \$40,000 you want to keep\. The most you can pay now and stay above it is \$36,000/);
  assert.ok(a.steps.some((s) => /of which \$5,000 moved to your other accounts/.test(s)));
});

test("can I afford this reads the coming months as they ran a year ago", () => {
  const read = seasonalYear();
  // asked in December 2026 for January to March: a year ago is January to March 2026, on the statement
  const a = canIAfford({ balance: 100000, amount: 40000, keep_at_least: 0, today: "2026-12-15" }, read);
  assert.deepEqual(a.coming_months_a_year_ago.months, ["2026-01", "2026-02", "2026-03"]);
  assert.equal(a.coming_months_a_year_ago.lowest_usd, -24000);
});

test("can I afford this on a short statement vouches only for the day it is paid", () => {
  const rows = [];
  for (let d = 0; d < 40; d += 7) rows.push([d, "SQUARE INC DEPOSIT", 9000]);
  rows.push([10, "WESTPARK PROPERTIES RENT", -6000], [30, "MISC", -0.01]);
  const a = canIAfford({ balance: 100000, amount: 40000, keep_at_least: 25000 }, statementOf(rows));
  assert.match(a.verdict, /^On the day it is paid, yes: \$60,000 is left, above the \$25,000 you want to keep\. Whether a bad stretch after it leaves enough cannot be read from 1 whole month\.$/);
  assert.match(a.warnings[0], /your worst season may not be in it/);
  assert.throws(() => canIAfford({ balance: 1000, amount: 10, worst_month_in: 5000 }), DealError);
});

test("fixed costs: a short statement says it is too short; wages by Zelle or cheque and taxes are never fixed; a savings transfer with a reference is a transfer", () => {
  const short = statementOf([[1, "WESTPARK PROPERTIES RENT", -6000], [3, "SQUARE INC DEPOSIT", 9000], [20, "RELIANT ENERGY", -800], [33, "MISC", -1]]);
  const inv = invoicesOf(Array.from({ length: 20 }, (_, i) => [i, "Service call", 89]));
  assert.match(pick(runChecks({ statement: short, invoices: inv }), "overhead_per_job").cannot.needs, /^a bank statement of 2 months or more \(this one covers 5 weeks/);
  const rows = [];
  for (let d = 0; d < 120; d++) {
    if (d % 7 === 4) rows.push([d, `ZELLE TO DEVONTE PARKS ON 01/${(d % 28) + 1} REF # PP0${d}`, -1679], [d, "CHECK # 1210", -1385], [d + 1, "STRIPE TRANSFER ST-AB12", 6000]);
  }
  for (const m of [0, 31, 59, 90]) rows.push([m + 1, "RECURRING TRANSFER TO BAYOU STORAGE YARD LLC RENT", -2400], [m + 5, "ONLINE TRANSFER REF #IB0X4K TO WAY2SAVE SAVINGS", -4000], [m + 20, "TX COMPTROLLER SALES TAX PAYMENT", -900], [m + 8, "PROGRESSIVE INS PREM", -486]);
  const st = statementOf(rows);
  assert.ok(st.rows.filter((r) => /WAY2SAVE/.test(r.description)).every((r) => r.transfer));
  const fx = fixedCosts(st);
  assert.deepEqual(fx.series.map((s) => s.key).sort(), ["PROGRESSIVE INS PREM", "RECURRING TRANSFER TO BAYOU STORAGE YARD LLC RENT"]);
  assert.ok(fx.people.some((s) => /DEVONTE/.test(s.key)));
  const p = pick(runChecks({ statement: st, invoices: invoicesOf(Array.from({ length: 80 }, (_, i) => [i * 1.5, "Service call", 289])) }), "overhead_per_job");
  assert.match(p.fact.what, /Left out as likely wages: Zelle To Devonte Parks/);
  // no payroll service: the payroll check names the people paid on a schedule, and runs once they are named as wages
  const r = runChecks({ statement: st });
  assert.match(pick(r, "payroll_per_dollar").cannot.needs, /This statement pays .*Devonte Parks.*\(every week\).*name them as payroll_payees/);
  assert.ok(!pick(runChecks({ statement: st, given: { payroll: ["ZELLE TO DEVONTE PARKS", "CHECK"] } }), "payroll_per_dollar").cannot);
});

test("a customer-named export is kept with no names, reads back as naming customers, and is never priced by job", () => {
  const qb = ["Date,Transaction type,Num,Name,Due date,Amount", ...Array.from({ length: 30 }, (_, i) => `01/${String((i % 28) + 1).padStart(2, "0")}/2026,Invoice,${1000 + i},${["Gessner Plaza LLC", "Luis Rodriguez", "Laura Walker"][i % 3]},01/30/2026,${[3600, 89, 325, 2900, 450][i % 5]}.00`)].join("\n");
  const read = bank.readInvoices(qb);
  assert.equal(read.descriptionKind, "customer");
  const kept = bank.rewrite(read);
  assert.doesNotMatch(kept, /Gessner|Rodriguez|Walker/);
  assert.equal(bank.readInvoices(kept).descriptionKind, "customer");
  assert.match(pick(runChecks({ invoices: bank.readInvoices(kept) }), "one_price").cannot.needs, /this file names the customer/);
  // a copy kept before this rule, names under Description: read by its rows
  const old = bank.readInvoices(["Date,Description,Amount", ...read.rows.map((r) => `${r.date},${r.description},${(r.cents / 100).toFixed(2)}`)].join("\n"));
  assert.match(invoiceShape(old).why, /read like customer names/);
});

test("lead services: an ad platform keyed by its company is found by its line; a count that matches nothing is said; the ticket is the average invoice", () => {
  const rows = [];
  for (let d = 0; d < 180; d += 7) rows.push([d, "GOOGLE *ADS4417735561 cc@google.com CA", -500], [d + 1, "SQUARE INC DEPOSIT", 9000]);
  for (const m of [0, 31, 59, 90, 120, 151]) rows.push([m + 3, "ANGI LEADS", -2000]);
  const inv = invoicesOf([...Array.from({ length: 100 }, (_, i) => [i * 1.8, "Service call", 89]), ...Array.from({ length: 10 }, (_, i) => [i * 18, "Install 4 ton", 9800])]);
  const r = runChecks({ statement: statementOf(rows), invoices: inv, given: { leadJobs: { ANGI: 4, YELP: 3 } } });
  const p = pick(r, "lead_cost");
  const f = p.fact ?? p.found[0];
  assert.ok(f.services.some((s) => /Google/.test(s.payee)), "Google Ads is a lead service");
  assert.match(f.what, /No lead service on the statement matches "YELP"/);
  // average invoice (100 × $89 + 10 × $9,800) / 110 = $971.82: Angi's ~$500 a job won is under it, so not money to win
  assert.match(f.what, /against an average invoice of \$971\.82/);
  assert.equal(p.found.length, 0);
});

test("one price per job leaves out jobs with no usual price and work of very different sizes, names them, and shows every job over the line", () => {
  const rows = [];
  // refrigerant by the pound: $150 + $95 a pound, spread evenly
  for (let i = 0; i < 12; i++) rows.push([i * 15, "Refrigerant recharge R-410A", 150 + 95 * (1 + (i % 4))]);
  // installs quoted per house: every price different
  for (let i = 0; i < 8; i++) rows.push([i * 20, "Install 4 ton", 9000 + i * 137]);
  // a commercial job of very different sizes under one name
  for (let i = 0; i < 8; i++) rows.push([i * 20 + 3, "RTU belt and filter change", [385, 385, 2100, 2100, 465, 465, 1250, 1250][i]]);
  // four discounted jobs with a usual price
  for (const [name, list, usual] of [["AC tune-up", [79, 99, 149], 129], ["Capacitor replacement", [195, 225], 245], ["Drain line clear", [115, 135], 165], ["Ignitor replacement", [225, 235], 265]]) {
    for (let i = 0; i < 18; i++) rows.push([i * 10 + 1, name, i % 2 ? usual : list[Math.floor(i / 2) % list.length]]);
  }
  const r = runChecks({ invoices: invoicesOf(rows) });
  const found = pick(r, "one_price").found;
  assert.deepEqual(found.map((f) => f.what.split(" was billed")[0]).sort(), ["AC tune-up", "Capacitor replacement", "Drain line clear", "Ignitor replacement"]);
  assert.match(found[0].note, /Left out as quoted, priced by the unit or work of very different sizes under one name: .*Refrigerant recharge R-410A/);
  assert.match(found[0].note, /Install 4 ton/);
  assert.match(found[0].note, /RTU belt and filter change/);
});

test("paid twice leaves out two loans with one lender, and two payments to two accounts at one payee", () => {
  const rows = [];
  for (let d = 0; d < 120; d += 7) rows.push([d, "SQUARE INC DEPOSIT", 9000]);
  rows.push([40, "FORD CREDIT DES:AUTO PYMT ID:XXXXX04471", -1148.22], [40, "FORD CREDIT DES:AUTO PYMT ID:XXXXX04488", -1148.22]);
  rows.push([50, "CENTERPOINT ENERGY DES:UTIL ID:XXXXX5512", -412.18], [51, "CENTERPOINT ENERGY DES:UTIL ID:XXXXX5590", -412.18]);
  rows.push([60, "CARRIER ENTERPRISE DES:ACH ID:XXXXX7001", -4070.75], [60, "CARRIER ENTERPRISE DES:ACH ID:XXXXX7001", -4070.75]);
  const p = pick(runChecks({ statement: statementOf(rows) }), "double_paid");
  assert.deepEqual(p.found.map((f) => f.payee), ["Carrier Enterprise"]);
});

test("late payers are measured from the due date when the export has one, and a business on terms is told about terms", () => {
  const lines = ["Customer,Invoice date,Due date,Total,Balance,Status,Date paid,Job"];
  for (let c = 1; c <= 12; c++) {
    const name = c === 1 ? "St. Mark Lutheran Church" : c === 2 ? "Pulte Homes" : `Made-up Customer ${String(c).padStart(2, "0")}`;
    const terms = c <= 2 ? 30 : 0, late = c === 2 ? 26 : c === 1 ? 2 : 0;
    for (const d of [10, 100]) lines.push(`${name},${iso(day0 + d)},${iso(day0 + d + terms)},900,0,Paid,${iso(day0 + d + terms + late)},Repair`);
  }
  const csv = lines.join("\n");
  const slow = pick(runChecks({ customers: { read: readCustomers(csv), csv } }), "slow_payers").fact;
  assert.match(slow.what, /^1 customer paid a middle of 26 days past due \(Pulte Homes\)/);
  assert.doesNotMatch(slow.what, /Lutheran/);
  assert.match(slow.ask, /for an account on terms \(a builder, a business, a public body\)/);
});

test("a membership sold on a weekend is not a weekend call; a business account is not a customer who comes back on their own", () => {
  const sat = (k) => Date.UTC(2026, 0, 3 + 7 * k) / 86400000 - day0, mon = (k) => sat(k) + 2;
  const inv = invoicesOf([...Array.from({ length: 4 }, (_, k) => [sat(k), "Comfort Club Membership", 199]), ...Array.from({ length: 4 }, (_, k) => [mon(k), "Comfort Club Membership", 199])]);
  assert.ok(pick(runChecks({ invoices: inv }), "weekend_price").quiet);
  const csv = ["Customer,Invoice date,Total,Job", ...["Pulte Homes - Cypress Creek", "Gessner Plaza LLC", "Linda Torres"].flatMap((n) => [10, 200].map((d) => `${n},${iso(day0 + d)},400,Repair`))].join("\n");
  const back = pick(runChecks({ customers: { read: readCustomers(csv), csv } }), "repeat_customers").fact;
  assert.match(back.what, /^1 customer not on a plan came back on their own/);
  assert.match(back.what, /2 business accounts \(builders, commercial customers\) are left out/);
});

test("the payroll check never counts the second of a payment made twice as materials, and never ranks a quiet season as money", () => {
  const rows = [];
  for (let d = 0; d < 181; d++) {
    if (d % 7 === 1) rows.push([d, "SQUARE INC DEPOSIT", d >= 90 && d < 151 ? 1500 : 3000]);
    if (d % 14 === 8) rows.push([d, "GUSTO PAYROLL NET", -4120]);
  }
  rows.push([40, "FERGUSON SUPPLY 1123", -5000.17], [41, "FERGUSON SUPPLY 1123", -5000.17]);
  const r = runChecks({ statement: statementOf(rows) });
  assert.equal(pick(r, "double_paid").found.length, 1);
  const pay = pick(r, "payroll_per_dollar");
  assert.equal(pay.found.length, 0, "a season where the work fell and the crew held is worth knowing, not money found");
  const feb = pay.fact.table.find((m) => m.month === "2026-02");
  assert.equal(feb.materials_usd, 5000.17, "counted once");
});
