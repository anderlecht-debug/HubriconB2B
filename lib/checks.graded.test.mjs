// What the first fresh grader of the checks (2026-12-01) found, one test each: lib/checks.js, lib/deal.js and the
// copy lib/bank.js keeps. Every name and figure below is invented.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as bank from "./bank.js";
import { readCustomers } from "./money.js";
import { fixedCosts, invoiceShape, runChecks } from "./checks.js";
import { DealError, canIAfford, daysToCash } from "./deal.js";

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
  // asked in January 2027: this month and the next two a year ago are January to March 2026, on the statement
  const a = canIAfford({ balance: 100000, amount: 40000, keep_at_least: 0, today: "2027-01-10" }, read);
  assert.deepEqual(a.coming_months_a_year_ago.months, ["2026-01", "2026-02", "2026-03"]);
  assert.equal(a.coming_months_a_year_ago.lowest_usd, -24000);
});

test("can I afford this on a short statement vouches only for the day it is paid", () => {
  const rows = [];
  for (let d = 0; d < 40; d += 7) rows.push([d, "SQUARE INC DEPOSIT", 9000]);
  rows.push([10, "WESTPARK PROPERTIES RENT", -6000], [30, "MISC", -0.01]);
  const a = canIAfford({ balance: 100000, amount: 40000, keep_at_least: 25000 }, statementOf(rows));
  assert.match(a.verdict, /^On the day it is paid, yes: \$60,000 is left, above the \$25,000 you want to keep\. Whether a bad stretch after it leaves enough cannot be read from 1 whole month\.$/);
  assert.ok(a.warnings.some((w) => /your worst season may not be in it/.test(w)), a.warnings.join(" | "));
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
  assert.equal(found.length, 1, "one finding, every job in its table");
  assert.deepEqual(found[0].jobs.map((j) => j.job).sort(), ["AC tune-up", "Capacitor replacement", "Drain line clear", "Ignitor replacement"]);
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

// ------------------------------------------------------------ the second fresh grader (2026-12-01) --

test("one price per job is a floor: only the jobs below it move, the higher prices stay, and the figure never goes negative", () => {
  // made-up: a slab leak billed $2,800 ×14, $3,400 ×14 and $4,500 ×21 over a year
  const prices = [...Array(14).fill(2800), ...Array(14).fill(3400), ...Array(21).fill(4500)];
  const inv = invoicesOf(prices.map((p, i) => [i * 7, "Slab leak repair", p]));
  const f = pick(runChecks({ invoices: inv }), "one_price").found[0];
  assert.equal(f.jobs[0].floor_usd, 3400);
  assert.equal(f.jobs[0].below_floor, 14);
  // 14 × $600 over the file's months, to the $10: the $4,500 jobs are never lowered
  assert.equal(f.usd.high, Math.round(Math.round((14 * 60000 * 12) / inv.months) / 1000) * 10);
  assert.match(f.what, /as a floor, with the higher prices kept/);
  assert.match(f.ask, /^Set a floor for each: no Slab leak repair under \$3,400/);
});

test("payroll as earned: a payroll service's monthly fee never shortens a run's span, and IRS deposits are not runs", () => {
  const rows = [];
  for (let d = 0; d < 181; d++) {
    if (d % 7 === 1) rows.push([d, "SQUARE INC DEPOSIT", 9000]);
    if (d % 14 === 8) rows.push([d, "GUSTO PAYROLL NET", -14000]);
  }
  for (const m of [0, 31, 59, 90, 120, 151]) rows.push([m + 27, "GUSTO FEE", -149], [m + 15, "IRS USATAXPYMT 941 PAYROLL TAX", -2100]);
  const table = pick(runChecks({ statement: statementOf(rows) }), "payroll_per_dollar").fact.table;
  const pay = table.map((m) => m.payroll_usd);
  // $14,000 every 14 days is $1,000 a day earned: each month its days × $1,000, whatever the fee and tax days
  const days = { "2026-01": 31, "2026-02": 28, "2026-03": 31, "2026-04": 30, "2026-05": 31, "2026-06": 30 };
  for (const m of table) assert.ok(Math.abs(m.payroll_usd - days[m.month] * 1000) <= 1, `${m.month} ${m.payroll_usd}`);
});

test("a supplier the bank cuts short is still a supplier, and materials_payees adds to the list, never replaces it", () => {
  const rows = [];
  for (let d = 0; d < 181; d++) {
    if (d % 7 === 1) rows.push([d, "SQUARE INC DEPOSIT", 9000]);
    if (d % 14 === 8) rows.push([d, "GUSTO PAYROLL NET", -9000]);
  }
  for (const m of [0, 31, 59, 90, 120, 151]) rows.push([m + 3, "CONSOLIDATED PIPE & SUPP", -4000], [m + 9, "FERGUSON ENT 2231", -3000], [m + 11, "RIVERSIDE BRASS WORKS", -1000]);
  const st = statementOf(rows);
  const plain = pick(runChecks({ statement: st }), "payroll_per_dollar").fact;
  assert.equal(plain.table[0].materials_usd, 7000);
  assert.match(plain.what, /Counted as parts and materials: Consolidated Pipe & Supp and Ferguson Ent/);
  const named = pick(runChecks({ statement: st, given: { materials: ["RIVERSIDE BRASS"] } }), "payroll_per_dollar").fact;
  assert.equal(named.table[0].materials_usd, 8000);
});

test("tax deposits alone are never a payroll; every tech paid on a schedule is listed; a monthly cheque is a bill, not wages", () => {
  const rows = [];
  const techs = ["DEVONTE PARKS", "LUIS HERRERA", "CODY WALSH", "MIGUEL SOTO", "ANDRE KING"];
  for (let d = 0; d < 181; d++) {
    if (d % 7 === 1) rows.push([d, "SQUARE INC DEPOSIT", 9000]);
    if (d % 14 === 4) for (const t of techs) rows.push([d, `ZELLE PAYMENT TO ${t}`, -1700]);
  }
  for (const m of [0, 31, 59, 90, 120, 151]) rows.push([m + 1, `CHECK 10${m}`, -4200], [m + 15, "IRS USATAXPYMT 941 PAYROLL TAX", -2100], [m + 6, "PROGRESSIVE INS", -480]);
  const st = statementOf(rows);
  const p = pick(runChecks({ statement: st }), "payroll_per_dollar");
  assert.ok(p.cannot, "never a ratio from tax deposits");
  for (const t of techs) assert.match(p.cannot.needs, new RegExp(t.split(" ")[1], "i"));
  const fx = fixedCosts(st);
  assert.ok(fx.series.some((s) => /^CHECK/.test(s.key)), "a monthly cheque of one amount stays a fixed cost");
});

test("fixed costs leave out an ad platform found only by its line", () => {
  const rows = [];
  for (let d = 0; d < 120; d += 7) rows.push([d, "SQUARE INC DEPOSIT", 9000]);
  for (const m of [0, 31, 59, 90]) rows.push([m + 2, "GOOGLE *ADS4417735561 cc@google.com", -2400], [m + 4, "WESTPARK PROPERTIES RENT", -6000]);
  rows.push([119, "MISC", -1]);
  assert.deepEqual(fixedCosts(statementOf(rows)).series.map((s) => s.key), ["WESTPARK PROPERTIES RENT"]);
});

test("paid twice: a monthly bill charged twice in one cycle is found; small repeat buys at a supply house are not", () => {
  const rows = [];
  for (let d = 0; d < 300; d += 7) rows.push([d, "SQUARE INC DEPOSIT", 9000]);
  for (let m = 0; m < 9; m++) rows.push([m * 30 + 3, "NEXT INSURANCE PREMIUM", -689]);
  rows.push([184, "NEXT INSURANCE PREMIUM", -689]);
  rows.push([200, "WINSUPPLY 0042", -108.5], [201, "WINSUPPLY 0042", -108.5], [210, "FERGUSON ENT 2231", -412.4], [211, "FERGUSON ENT 2231", -412.4]);
  const found = pick(runChecks({ statement: statementOf(rows) }), "double_paid").found;
  assert.deepEqual(found.map((f) => f.payee), ["Next Insurance Premium"]);
});

test("an invoice written off as bad debt is read as billed and given back, kept so in the copy, and said apart from credits", () => {
  const csv = ["Date,Job,Status,Total", "2026-01-05,Water heater replacement,Paid,2400", "2026-01-09,Tankless water heater,Bad debt,4600", "2026-01-12,Drain cleaning,Paid,189", "2026-01-15,Callback credit,Paid,-150"].join("\n");
  const read = bank.readInvoices(csv);
  assert.deepEqual(read.rows.map((r) => r.cents), [240000, 460000, -460000, 18900, -15000]);
  assert.match(read.notes.join(" "), /1 invoice was written off as bad debt \(\$4,600\.00\)/);
  const kept = bank.readInvoices(bank.rewrite(read));
  const f = pick(runChecks({ invoices: kept }), "credits_given").found[0];
  assert.match(f.what, /^1 invoice written off as bad debt \(\$4,600\) and 1 credit \(\$150\): 2 lines gave back \$4,750/);
});

test("can I afford this starts the coming months with this one; without a statement it vouches for the day only", () => {
  const read = seasonalYear();
  const a = canIAfford({ balance: 100000, amount: 40000, today: "2027-02-03" }, read);
  assert.deepEqual(a.coming_months_a_year_ago.months, ["2026-02", "2026-03", "2026-04"]);
  assert.match(canIAfford({ balance: 60000, amount: 30000 }).verdict, /^On the day it is paid, yes: .*cannot be read without a statement/);
});

test("weekend pricing reads service-sized work only; a payroll table from invoice lines counts no jobs", () => {
  const sat = (k) => Date.UTC(2026, 0, 3 + 7 * k) / 86400000 - day0, mon = (k) => sat(k) + 2;
  const rows = [];
  for (let k = 0; k < 20; k++) rows.push([mon(k), "Drain cleaning", 189], [mon(k) + 1, "Service call", 89]);
  for (let k = 0; k < 4; k++) rows.push([sat(k), "Whole house repipe (PEX)", 8500], [mon(k) + 2, "Whole house repipe (PEX)", 11800]);
  assert.ok(pick(runChecks({ invoices: invoicesOf(rows) }), "weekend_price").quiet);
  const st = [];
  for (let d = 0; d < 181; d++) { if (d % 7 === 1) st.push([d, "SQUARE INC DEPOSIT", 9000]); if (d % 14 === 8) st.push([d, "GUSTO PAYROLL NET", -9000]); }
  const lines = invoicesOf(Array.from({ length: 90 }, (_, i) => [i * 2, ["Labor", "Trip charge", "Capacitor"][i % 3], 120]));
  assert.ok(pick(runChecks({ statement: statementOf(st), invoices: lines }), "payroll_per_dollar").fact.table.every((m) => m.jobs == null));
});

test("lead services on a short file say what the file holds, never a month of it", () => {
  const rows = [[2, "ANGI LEADS", -1800], [5, "SQUARE INC DEPOSIT", 9000], [35, "SQUARE INC DEPOSIT", 9000], [41, "MISC", -1]];
  const f = pick(runChecks({ statement: statementOf(rows) }), "lead_cost").fact;
  assert.match(f.what, /^\$1,800 went to Angi Leads \(\$1,800\) in the file's 6 weeks: too short a file to say a month or a year/);
});

test("the paid date and amount columns real tools use are read", () => {
  const csv = ["Customer,Invoice date,Due date,Requested Amount,Marked paid date,Job", ...Array.from({ length: 12 }, (_, i) => `Made-up Customer ${i},2026-01-${String(i + 2).padStart(2, "0")},2026-01-${String(i + 2).padStart(2, "0")},300,2026-02-${String(i + 2).padStart(2, "0")},Repair`)].join("\n");
  assert.equal(bank.readInvoices(csv).rows.length, 12);
  const r = runChecks({ customers: { read: readCustomers(csv), csv } });
  assert.ok(!pick(r, "slow_payers").cannot, "Marked paid date is a paid date");
});

// ------------------------------------------------------------- the third fresh grader (2026-12-01) --

/** Six months of a shop's account, with extra rows. */
function shop(extra = []) {
  const rows = [];
  for (let d = 0; d < 181; d++) {
    if (d % 7 === 1) rows.push([d, "SQUARE INC DEPOSIT", 9000]);
    if (d % 14 === 8) rows.push([d, "ADP WAGE PAY", -9000]);
  }
  return statementOf([...rows, ...extra]);
}

test("electrical distributors are suppliers; a claim paid in is never money earned, and is named", () => {
  const extra = [0, 31, 59, 90, 120, 151].flatMap((m) => [[m + 3, "CED CONSOLIDATED ELEC 4410", -3000], [m + 9, "REXEL USA 0021", -1000]]);
  const p = pick(runChecks({ statement: shop([...extra, [100, "HARTFORD CLAIM PMT", 7800]]) }), "payroll_per_dollar").fact;
  assert.equal(p.table[0].materials_usd, 4000);
  assert.match(p.what, /Counted as parts and materials: Ced Consolidated Elec and Rexel Usa/i);
  const apr = p.table.find((m) => m.month === "2026-04");
  assert.ok(apr.in_usd < 50000, "the claim is not in April's money earned");
  assert.match(p.what, /Left out of money earned as one-off deposits \(a claim, a rebate, or far bigger than the payer's usual\): \$7,800 on Apr 11, 2026/);
});

test("fixed costs leave out loan and credit-line payments and a series that stopped, and say both", () => {
  const extra = [0, 31, 59, 90, 120, 151].flatMap((m) => [[m + 2, "WESTPARK PROPERTIES RENT", -6000], [m + 5, "ALLY AUTO PAYMENT", -812], [m + 7, "SBA EIDL LOAN", -731]]);
  extra.push([10, "ACME ALARM MONITORING", -99], [41, "ACME ALARM MONITORING", -99], [69, "ACME ALARM MONITORING", -99]);
  const fx = fixedCosts(shop(extra));
  assert.deepEqual(fx.series.map((s) => s.key), ["WESTPARK PROPERTIES RENT"]);
  assert.deepEqual(fx.loans.map((s) => s.key).sort(), ["ALLY AUTO PAYMENT", "SBA EIDL LOAN"]);
  assert.deepEqual(fx.stopped.map((s) => s.key), ["ACME ALARM MONITORING"]);
  const inv = invoicesOf(Array.from({ length: 120 }, (_, i) => [i * 1.5, "Service call", 289]));
  assert.match(pick(runChecks({ statement: shop(extra), invoices: inv }), "overhead_per_job").fact.what, /Loan and credit-line payments, \$1,543 a month \(.+\), are left out: they pay down debt, not the cost of running\. Stopped before the statement ends, so left out: Acme Alarm Monitoring/);
});

test("days to cash: jobs started a month apart need far less than all on one day; rough-in billing and labor every two weeks", () => {
  const one = { price: 5800, parts: 2200, labor: 2000, other: 350, job_days: 60, terms_days: 45, parts_day: 5 };
  const same = daysToCash({ ...one, quantity: 30 });
  const staggered = daysToCash({ ...one, quantity: 30, per_month: 4 });
  assert.ok(-staggered.lowest_usd < -same.lowest_usd / 2, `${staggered.lowest_usd} against ${same.lowest_usd}`);
  assert.match(same.verdict, /all started the same day.*give per_month/);
  // one job: labor paid on days 14, 28, 42, 56 and 60; permits beside the parts
  const single = daysToCash({ ...one, terms_days: 15, rough_in_percent: 40 });
  assert.deepEqual(single.timeline.filter((e) => /labor/.test(e.what)).map((e) => e.day), [14, 28, 42, 56, 60]);
  assert.ok(single.timeline.some((e) => e.day === 5 && /other costs paid/.test(e.what)));
  // billed at day 30, paid 15 days later, before the job ends: it lowers the most the job needs
  assert.ok(single.timeline.some((e) => e.day === 45 && /rough-in billed \(40%\) paid/.test(e.what)));
  assert.ok(single.lowest_usd > daysToCash({ ...one, terms_days: 15 }).lowest_usd, "billing at rough-in needs less cash");
});

test("a credit's own words are read, from the next text column when its job column is blank", () => {
  const csv = ["Date,Job Type,Summary,Total", "2026-01-05,Repair,Replaced breaker,245", "2026-01-06,,Credit - discount honored,-245", "2026-01-07,,Credit - callback,-129", "2026-01-08,,Credit - callback,-129", "2026-01-09,Service Call,Diagnosed,129"].join("\n");
  const kept = bank.readInvoices(bank.rewrite(bank.readInvoices(csv)));
  const f = pick(runChecks({ invoices: kept }), "credits_given").found[0];
  assert.match(f.note, /Their descriptions: Credit - callback ×2 and Credit - discount honored\. How much can be kept depends on why each was given\./);
});

test("a job already sold as after-hours or emergency work is not a weekend job at the weekday price", () => {
  const sat = (k) => Date.UTC(2026, 0, 3 + 7 * k) / 86400000 - day0, mon = (k) => sat(k) + 2;
  const rows = [];
  for (let k = 0; k < 6; k++) rows.push([sat(k), "After Hours Emergency", 289], [mon(k), "After Hours Emergency", 289], [mon(k) + 1, "Service Call", 129]);
  assert.ok(pick(runChecks({ invoices: invoicesOf(rows) }), "weekend_price").quiet);
});

test("can I afford this says which coming months the statement cannot test", () => {
  const rows = [];
  for (let d = 0; d < 120; d += 7) rows.push([Date.UTC(2026, 2, 1) / 86400000 - day0 + d, "SQUARE INC DEPOSIT", 9000]);
  rows.push([Date.UTC(2026, 6, 31) / 86400000 - day0, "MISC", -1]);
  const a = canIAfford({ balance: 100000, amount: 20000, today: "2026-12-01" }, statementOf(rows));
  assert.ok(a.warnings.some((w) => /Your statement holds no December 2025, January 2026 and February 2026, so the coming months are not tested/.test(w)), a.warnings.join(" | "));
});

test("paid twice leaves out a lead service's per-lead charges and two permits of the same fee", () => {
  const p = pick(runChecks({ statement: shop([[40, "THUMBTACK 4412", -61.25], [41, "THUMBTACK 4412", -61.25], [60, "CITY OF FRISCO PERMITS", -125.5], [62, "CITY OF FRISCO PERMITS", -125.5]]) }), "double_paid");
  assert.equal(p.found.length, 0);
});

test("the best customers say how many invoices each holds; returning customers are never sized as money to win", () => {
  const csv = ["Customer,Invoice date,Total,Job", "Trinity Dental,2026-03-01,85000,Tenant finish-out", ...Array.from({ length: 12 }, (_, i) => [`Made-up Customer ${i}`, `2026-0${1 + (i % 3)}-1${i % 9}`, 400 + i, "Repair"].join(",")), ...Array.from({ length: 12 }, (_, i) => [`Made-up Customer ${i}`, `2026-0${6 + (i % 3)}-1${i % 9}`, 300, "Repair"].join(","))].join("\n");
  const r = runChecks({ customers: { read: readCustomers(csv), csv } });
  assert.match(pick(r, "best_customers").fact.what, /Trinity Dental \$85,000 \(1 invoice\)/);
  const back = pick(r, "repeat_customers").fact.what;
  assert.match(back, /what they already spend, not money to win/);
  assert.doesNotMatch(back, /a year at this pace/);
});
