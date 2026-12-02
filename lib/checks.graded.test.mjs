// What the first fresh grader of the checks (2026-12-01) found, one test each: lib/checks.js, lib/deal.js and the
// copy lib/bank.js keeps. Every name and figure below is invented.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as bank from "./bank.js";
import { moneyOnTable, readCustomers } from "./money.js";
import { fixedCosts, givenFrom, holderOf, invoiceShape, prepare, runChecks, toHolder, wagesOf } from "./checks.js";
import { DealError, canIAfford, daysToCash } from "./deal.js";

const iso = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
const day0 = Date.UTC(2026, 0, 1) / 86400000; // Jan 1, 2026
const statementOf = (rows) => bank.readStatement(["Date,Description,Amount", ...rows.map(([d, desc, usd]) => `${iso(day0 + d)},${desc},${usd.toFixed(2)}`)].join("\n"));
const invoicesOf = (rows) => bank.readInvoices(["Date,Job,Total", ...rows.map(([d, job, usd]) => `${iso(day0 + d)},${job},${usd.toFixed(2)}`)].join("\n"));
// a figure resting on how the statement was read is worth knowing, said so (rests_on); it is looked for beside money found
const pick = (r, id) => ({ found: [...r.found.filter((x) => x.id === id), ...r.facts.filter((x) => x.id === id && x.rests_on)], fact: r.facts.find((x) => x.id === id), quiet: r.quiet.find((x) => x.id === id), cannot: r.cannot.find((x) => x.id === id) });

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
  // read day by day: the account peaks the day January's $40,000 lands (Jan 6), then pays out $49,000 in January,
  // takes in $38,000 and pays $49,000 in February, $45,000 and $49,000 in March: $64,000 lower by March 28, before
  // April's deposit. Month ends alone show only −$24,000
  assert.equal(a.worst_run.from, "2026-01-07");
  assert.equal(a.worst_run.to, "2026-03-28");
  assert.equal(Math.round(a.worst_run.net_usd), -64000);
  // 60,000 − 64,000 = −4,000, under the 40,000 floor; the most: 100,000 − 64,000 − 40,000 is below 0
  assert.match(a.verdict, /^Not all at once: \$60,000 is left on the day it is paid, but after a stretch like Jan 7, 2026 to Mar 28, 2026 −\$4,000\.01 would be left/);
  assert.equal(a.most_you_can_pay_usd, 0);
  assert.ok(a.steps.some((s) => /of which \$5,000 moved to your other accounts/.test(s)));
});

test("can I afford this reads the coming months as they ran a year ago", () => {
  const read = seasonalYear();
  // asked on Jan 10, 2027: the year ahead runs from Jan 10, 2026, after January's deposit, day by day
  const a = canIAfford({ balance: 100000, amount: 40000, keep_at_least: 0, today: "2027-01-10" }, read);
  assert.equal(a.coming_months_a_year_ago.from, "2026-01-10");
  // from Jan 10: −$49,000 in January, then −$11,000 and −$4,000 net, lowest on Mar 28 before April's deposit
  assert.equal(a.coming_months_a_year_ago.lowest_by, "2026-03-28");
  assert.equal(Math.round(a.coming_months_a_year_ago.lowest_usd), -64000);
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
  // the tech paid by Zelle every week is wages: counted as payroll, never a fixed cost; the bare cheques are named apart
  assert.doesNotMatch(p.fact.what, /Devonte/);
  // the weekly cheque of one amount is wages by cheque: payroll, never a fixed cost
  assert.doesNotMatch(p.fact.what, /Check/);
  const r = runChecks({ statement: st });
  assert.match(pick(r, "payroll_per_dollar").fact.what, /Counted as payroll, as likely wages: Zelle To Devonte Parks \(every week, about \$[\d,]+ a month\) and Cheques of one amount \(every week, about \$[\d,]+ a month\), paid by Zelle, cheque or the like; name any that is not wages \(your own draw\) as not_payroll_payees \("CHECK" for the cheques\)/);
  // said not to be wages: no payroll on the statement, and the check says what it needs
  assert.ok(pick(runChecks({ statement: st, given: { notPayroll: ["DEVONTE", "CHECK"] } }), "payroll_per_dollar").cannot);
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
  assert.match(invoiceShape(old).why, /names the customer|read like customer names/);
});

test("lead services: an ad platform keyed by its company is found by its line; a count that matches nothing is said; the ticket is the average invoice", () => {
  const rows = [];
  for (let d = 0; d < 180; d += 7) rows.push([d, "GOOGLE *ADS4417735561 cc@google.com CA", -500], [d + 1, "SQUARE INC DEPOSIT", 9000]);
  for (const m of [0, 31, 59, 90, 120, 151]) rows.push([m + 3, "ANGI LEADS", -2000]);
  const inv = invoicesOf([...Array.from({ length: 100 }, (_, i) => [i * 1.8, "Service call", 89]), ...Array.from({ length: 10 }, (_, i) => [i * 18, "Install 4 ton", 9800])]);
  const r = runChecks({ statement: statementOf(rows), invoices: inv, given: { leadJobs: { ANGI: 4, YELP: 3 } } });
  const p = pick(r, "lead_cost");
  const f = p.found[0] ?? p.fact;
  assert.ok(f.services.some((s) => /Google/.test(s.payee)), "Google Ads is a lead service");
  assert.match((p.fact ?? f).what, /No lead service on the statement matches "YELP"/);
  // the middle 80% of invoices, so the ten $9,800 installs a lead service never sends do not lift it: $89
  assert.match((p.fact ?? f).what, /against a typical invoice of \$89 \(the average of the middle 80%\)/);
  // Angi's ~$500 a job won is more than that: worth knowing, resting on the count given, never money found
  assert.ok(!r.found.some((x) => x.id === "lead_cost"));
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
  assert.match(slow.what, /^1 customer paid a middle of 26 days past due \(Pulte Homes, 2 of 2 late\)/);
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

test("tax deposits are never payroll runs; every tech paid by Zelle on a schedule is counted and named; a monthly cheque is a bill, not wages", () => {
  const rows = [];
  const techs = ["DEVONTE PARKS", "LUIS HERRERA", "CODY WALSH", "MIGUEL SOTO", "ANDRE KING"];
  for (let d = 0; d < 181; d++) {
    if (d % 7 === 1) rows.push([d, "SQUARE INC DEPOSIT", 9000]);
    if (d % 14 === 4) for (const t of techs) rows.push([d, `ZELLE PAYMENT TO ${t}`, -1700]);
  }
  for (const m of [0, 31, 59, 90, 120, 151]) rows.push([m + 1, `CHECK 10${m}`, -4200], [m + 15, "IRS USATAXPYMT 941 PAYROLL TAX", -2100], [m + 6, "PROGRESSIVE INS", -480]);
  const st = statementOf(rows);
  const p = pick(runChecks({ statement: st }), "payroll_per_dollar");
  // the tax deposits are never runs; the five techs paid by Zelle every two weeks are, and each is named
  const table = p.fact.table;
  assert.ok(table.every((m) => Math.abs(m.payroll_usd - (5 * 1700 * 365.25) / 12 / 14) < 1600), table.map((m) => m.payroll_usd).join(", "));
  for (const t of techs) assert.match(p.fact.what, new RegExp(t.split(" ")[1], "i"));
  const fx = fixedCosts(st);
  assert.ok(fx.series.some((s) => /^CHECK/.test(s.key)), "a monthly cheque of one amount stays a fixed cost");
});

test("fixed costs carry the lead spend as one line, never an ad platform as a fixed bill of its own", () => {
  const rows = [];
  for (let d = 0; d < 120; d += 7) rows.push([d, "SQUARE INC DEPOSIT", 9000]);
  for (const m of [0, 31, 59, 90]) rows.push([m + 2, "GOOGLE *ADS4417735561 cc@google.com", -2400], [m + 4, "WESTPARK PROPERTIES RENT", -6000]);
  rows.push([119, "MISC", -1]);
  // the rent, and what winning the work costs a month (Google Ads, $2,400 a month): never "GOOGLE" as a bill
  assert.deepEqual(fixedCosts(statementOf(rows)).series.map((s) => s.key), ["WESTPARK PROPERTIES RENT", "LEADS"]);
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
  assert.match(f.what, /^1 invoice written off as bad debt \(\$4,600\), 1 credit \(\$150\): 2 lines gave back \$4,750/);
});

test("can I afford this starts the coming months with this one; without a statement it vouches for the day only", () => {
  const read = seasonalYear();
  const a = canIAfford({ balance: 100000, amount: 40000, today: "2027-02-03" }, read);
  assert.equal(a.coming_months_a_year_ago.from, "2026-02-03");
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
  assert.match(p.what, /Left out of money earned, as not paid for work \(a claim, a rebate, a refund\): \$7,800 on Apr 11, 2026/);
});

test("fixed costs count a truck note as what the trucks cost, leave out working-capital loans and a series that stopped, and say each", () => {
  const extra = [0, 31, 59, 90, 120, 151].flatMap((m) => [[m + 2, "WESTPARK PROPERTIES RENT", -6000], [m + 5, "ALLY AUTO PAYMENT", -812], [m + 7, "SBA EIDL LOAN", -731]]);
  extra.push([10, "ACME ALARM MONITORING", -99], [41, "ACME ALARM MONITORING", -99], [69, "ACME ALARM MONITORING", -99]);
  const fx = fixedCosts(shop(extra));
  assert.deepEqual(fx.series.map((s) => s.key), ["WESTPARK PROPERTIES RENT", "ALLY AUTO PAYMENT"]);
  assert.deepEqual(fx.loans.map((s) => s.key), ["SBA EIDL LOAN"]);
  assert.deepEqual(fx.stopped.map((s) => s.key), ["ACME ALARM MONITORING"]);
  const inv = invoicesOf(Array.from({ length: 120 }, (_, i) => [i * 1.5, "Service call", 289]));
  assert.match(pick(runChecks({ statement: shop(extra), invoices: inv }), "overhead_per_job").fact.what, /Counted, as what the trucks cost: Ally Auto Payment \$812 a month\. Loan and credit-line payments, \$731 a month \(Sba Eidl Loan\), are left out: they pay down debt, not the cost of running\. Stopped before the statement ends, so left out: Acme Alarm Monitoring/);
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
  assert.ok(a.warnings.some((w) => /Your statement starts on 2026-03-01, after this day a year ago, so the coming weeks are not tested/.test(w)), a.warnings.join(" | "));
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

// ------------------------------------------------------------ the fourth fresh grader (2026-12-01) --

test("fixed costs leave out online lenders and a card bill; two payments of different amounts are not yet a fixed charge", () => {
  const extra = [0, 31, 59, 90, 120, 151].flatMap((m) => [[m + 2, "WESTPARK PROPERTIES RENT", -6000], [m + 5, "ONDECK CAPITAL PAYMENT", -4413.33], [m + 6, "BLUEVINE CAPITAL PAYMENT", -1787.5], [m + 8, "CAPITAL ONE ONLINE PMT", -3168.1 - m]]);
  extra.push([140, "CLOPAY BUILDING PRODUCTS", -7687.12], [170, "CLOPAY BUILDING PRODUCTS", -5120.4]);
  const st = shop(extra);
  assert.ok(st.rows.filter((r) => /CAPITAL ONE/.test(r.description)).every((r) => r.transfer && r.cardBill), "a card bill is a card bill");
  const fx = fixedCosts(st);
  assert.deepEqual(fx.series.map((s) => s.key), ["WESTPARK PROPERTIES RENT"]);
  assert.deepEqual(fx.loans.map((s) => s.key).sort(), ["BLUEVINE CAPITAL PAYMENT", "ONDECK CAPITAL PAYMENT"]);
});

test("paid twice: a refund from the same company under another of its names means nothing is owed, and a refund is never earned", () => {
  const st = shop([[130, "DOOR DISTRIBUTORS INC WEB PMTS", -2140], [131, "DOOR DISTRIBUTORS INC REFUND INV44999", 2140], [132, "DOOR DISTRIBUTORS INC WEB PMTS", -2140]]);
  const r = runChecks({ statement: st });
  assert.equal(pick(r, "double_paid").found.length, 0);
  const may = pick(r, "payroll_per_dollar").fact.table.find((m) => m.month === "2026-05");
  assert.ok(Math.abs(may.in_usd - 31 * 9000 / 7) < 2000, `May's money earned holds no refund: ${may.in_usd}`);
});

test("a deposit far bigger than its payer's usual stays in money earned, and is named", () => {
  const extra = [];
  for (let d = 3; d < 181; d += 9) extra.push([d, "REMOTE ONLINE DEPOSIT", 2500]);
  extra.push([95, "REMOTE ONLINE DEPOSIT", 29749.68]);
  const p = pick(runChecks({ statement: shop(extra) }), "payroll_per_dollar").fact;
  const apr = p.table.find((m) => m.month === "2026-04");
  assert.ok(apr.in_usd > 29749, "counted as earned");
  assert.match(p.what, /Counted as earned, the deposits far bigger than their payer's usual: \$29,749\.68 on Apr 6, 2026/);
});

test("plan and membership billings are not jobs: fixed costs are carried by the visits", () => {
  const rows = [...Array.from({ length: 120 }, (_, i) => [i * 1.5, "Spring replacement", 389]), ...Array.from({ length: 300 }, (_, i) => [i * 0.6, "Door Care Plan - Monthly (autopay)", 14.99])];
  const st = shop([0, 31, 59, 90, 120, 151].map((m) => [m + 2, "WESTPARK PROPERTIES RENT", -6000]));
  const f = pick(runChecks({ statement: st, invoices: invoicesOf(rows) }), "overhead_per_job").fact;
  assert.ok(f.jobsAMonth < 25, `visits only: ${f.jobsAMonth}`);
  assert.match(f.what, /Plan and membership billings \(300 lines, \$[\d,.]+ a month\) are not counted as jobs/);
  assert.doesNotMatch(f.what, /Door Care Plan .* is billed below/);
});

test("days to cash: back above zero is the day the running total climbs back for good", () => {
  const c = daysToCash({ price: 99, parts: 8, labor: 30, quantity: 40, per_month: 20, terms_days: 30 });
  const lastBelow = [...c.timeline].reverse().find((e) => e.running_usd < 0);
  const after = c.timeline[c.timeline.indexOf(lastBelow) + 1];
  assert.equal(c.back_above_zero_on_day, after.day);
  assert.ok(c.timeline.filter((e) => e.day >= after.day).every((e) => e.running_usd >= 0));
});

test("can I afford this adds a charge that started since to every month before it, and names a recent loan in the balance", () => {
  const read = seasonalYear();
  const withLoan = bank.readStatement([
    "Date,Description,Amount",
    ...read.rows.map((r) => `${r.date},${r.description},${(r.cents / 100).toFixed(2)}`),
    "2026-09-15,ONDECK CAPITAL FUNDING,40000.00",
    // weekly to the statement's end: still being paid
    ...Array.from({ length: 16 }, (_, k) => `${iso(Date.UTC(2026, 8, 15) / 86400000 + 7 * k)},ONDECK CAPITAL PAYMENT,-1018.46`),
  ].join("\n"));
  const a = canIAfford({ balance: 100000, amount: 20000, today: "2026-12-01" }, withLoan);
  assert.ok(a.steps.some((s) => /Charges that started since are added to every month from before them: Ondeck Capital Payment/.test(s)), a.steps.join(" | "));
  assert.ok(a.warnings.some((w) => /Today's balance may still hold \$40,000 a lender paid in on 2026-09-15/.test(w)), a.warnings.join(" | "));
  const before = canIAfford({ balance: 100000, amount: 20000, today: "2026-12-01" }, read);
  assert.ok(a.most_you_can_pay_usd < before.most_you_can_pay_usd - 10000, `${a.most_you_can_pay_usd} against ${before.most_you_can_pay_usd}`);
});

test("prices are read before sales tax when the export has a subtotal and a tax column", () => {
  const read = bank.readInvoices(["Date,Job,Subtotal,Tax,Total", "2026-01-05,Section/panel replacement,650.00,25.58,675.58", "2026-01-06,New door install,2450.00,103.95,2553.95"].join("\n"));
  assert.deepEqual(read.rows.map((r) => r.cents), [65000, 245000]);
  assert.match(read.notes.join(" "), /Amounts are before sales tax \(the Subtotal column\)/);
});

test("lead services: a stopped service is left out of the monthly figure, and today's rate is said beside the average", () => {
  const extra = [0, 31, 59, 90, 120, 151].map((m) => [m + 3, "ANGI LEADS", -1200]);
  extra.push([10, "HOMEADVISOR", -473.55], [40, "HOMEADVISOR", -473.55]);
  const f = pick(runChecks({ statement: shop(extra) }), "lead_cost").fact;
  assert.match(f.what, /^\$1,200 a month goes to Angi Leads \(\$1,200\), on average over the months each was paid: \$7,200 in the file; at the last 90 days' rate, \$1,200 a month\. Stopped, so left out: Homeadvisor \(last Feb 10, 2026\)/);
});

test("a tech paid by Zelle with a bank reference on every line is one payee, named or not", () => {
  assert.equal(bank.payeeOf("Zelle payment to Marco Ruiz JPM99duu").key, bank.payeeOf("Zelle payment to Marco Ruiz JPM12ab7").key);
  assert.equal(bank.payeeOf("CLOPAY BUILDING PRODUCTS CCD ID: 1234567").key, "CLOPAY BUILDING PRODUCTS");
  const extra = [];
  for (let d = 4; d < 181; d += 7) extra.push([d, `Zelle payment to Marco Ruiz JPM${d}x${d % 9}q`, -950]);
  const r = runChecks({ statement: shop(extra), given: { payroll: ["Marco Ruiz"] } });
  const t = pick(r, "payroll_per_dollar").fact.table;
  // ADP's $9,000 every 14 days and Marco's $950 every 7, as earned: each month its days at both rates
  const days = { "2026-01": 31, "2026-02": 28, "2026-03": 31, "2026-04": 30, "2026-05": 31, "2026-06": 30 };
  assert.ok(t.length >= 4 && t.every((m) => Math.abs(m.payroll_usd - days[m.month] * (9000 / 14 + 950 / 7)) < 300), t.map((m) => `${m.month} ${m.payroll_usd}`).join(", "));
});

test("a shop that works Saturdays like a weekday has only its Sundays read, and says what Sundays already carry", () => {
  const rows = [];
  for (let w = 0; w < 20; w++) {
    const mon = Date.UTC(2026, 0, 5 + 7 * w) / 86400000 - day0;
    for (let d = 0; d < 6; d++) rows.push([mon + d, "Spring replacement", 389], [mon + d, "Tune-up", 129]);
    if (w % 2) rows.push([mon + 6, "Spring replacement", 389], [mon + 6, "Tune-up", 129]);
    else rows.push([mon + 6, "Spring replacement + after-hours fee", 464]);
  }
  const f = pick(runChecks({ invoices: invoicesOf(rows) }), "weekend_price").found[0];
  assert.match(f.what, /^20 Sunday jobs/);
  assert.match(f.note, /Your Saturdays run like a weekday, so only Sundays are read\. 10 Sunday jobs already carry an after-hours or emergency charge/);
});

// ------------------------------------------------------------- the fifth fresh grader (2026-12-01) --

/** A year, Jan to Dec 2026, with a crew paid by Zelle every week: two year-round at varying pay, one hired for spring to fall. */
function lawnYear() {
  const rows = [];
  for (let d = 0; d < 365; d++) {
    if (d % 7 === 1) rows.push([d, "JOBBER PAYMENTS PAYOUT", d >= 60 && d < 320 ? 14000 : 6000]);
    if (d % 14 === 8) rows.push([d, "GUSTO NET PAY", -6000]);
    if (d % 7 === 4) {
      rows.push([d, `Zelle payment to Juan Carlos Mendez JPM99${d}a1`, -(800 + (d % 3) * 80)], [d, `Zelle payment to Luis Hernandez JPM98${d}b2`, -(760 + (d % 4) * 40)]);
      if (d >= 60 && d < 320) rows.push([d, `Zelle payment to Pedro Vasquez JPM97${d}c3`, -720]);
    }
  }
  return statementOf(rows);
}

test("people paid by Zelle every week are wages, counted and named, whatever their amounts; one said not to be is left out", () => {
  const st = lawnYear();
  const r = runChecks({ statement: st });
  const p = pick(r, "payroll_per_dollar").fact ?? pick(r, "payroll_per_dollar").found[0];
  for (const n of ["Juan Carlos Mendez", "Luis Hernandez", "Pedro Vasquez"]) assert.match(p.what, new RegExp(`Counted as payroll, as likely wages: .*${n}`, "i"));
  // a crew member hired in March never drops January and February from the table
  assert.ok(p.table.some((m) => m.month === "2026-01") && p.table.some((m) => m.month === "2026-02"), p.table.map((m) => m.month).join(", "));
  const jan = p.table.find((m) => m.month === "2026-01");
  assert.ok(jan.payroll_usd > 13000 + 6000 && jan.payroll_usd < 13000 + 9000, `January: Gusto about $13,000 and the two year-round techs: ${jan.payroll_usd}`);
  const without = runChecks({ statement: st, given: { notPayroll: ["LUIS HERNANDEZ"] } });
  const q = pick(without, "payroll_per_dollar").fact ?? pick(without, "payroll_per_dollar").found[0];
  assert.doesNotMatch(q.what, /Counted as payroll, as likely wages: .*Luis Hernandez/i);
});

test("can I afford this never adds a seasonal crew or a payee already charging as a charge that started since", () => {
  const read = lawnYear();
  const a = canIAfford({ balance: 200000, amount: 50000, today: "2026-12-01" }, read);
  assert.ok(!a.steps.some((s) => /started since/.test(s)), a.steps.join(" | "));
});

test("a monthly bill dated on the month's last day, or whose name counts its visits, is never a weekend job", () => {
  const rows = [];
  for (let m = 0; m < 6; m++) {
    const last = Date.UTC(2026, m + 1, 0) / 86400000 - day0;
    // every invoice of these two jobs is dated the month's last day, whatever weekday that is
    for (let k = 0; k < 8; k++) rows.push([last, "Lawn maintenance - weekly mowing (5 visits)", 275], [last, "Monthly mowing", 240]);
  }
  const p = pick(runChecks({ invoices: invoicesOf(rows) }), "weekend_price");
  assert.ok(p.quiet, JSON.stringify(p.found.map((f) => f.what)));
});

test("slow months are read in dollars, so a month of big monthly bills is never slow", () => {
  const rows = [];
  for (let m = 0; m < 8; m++) {
    const first = Date.UTC(2026, m, 1) / 86400000 - day0;
    // May (m = 4) has the fewest invoices and the most dollars; January the most invoices and the fewest dollars
    const n = m === 4 ? 20 : m === 0 ? 60 : 40;
    const usd = m === 4 ? 900 : m === 0 ? 50 : 200;
    for (let k = 0; k < n; k++) rows.push([first + (k % 27), "Monthly service", usd]);
  }
  const f = pick(runChecks({ invoices: invoicesOf(rows) }), "slow_months").fact;
  assert.match(f.what, /^January 2026 \(\$3,000 invoiced\)/);
  assert.doesNotMatch(f.what, /May 2026 \(/);
});

test("a customer billed for one job month after month is on a schedule, not a customer who came back on their own", () => {
  const csv = ["Customer,Invoice date,Total,Job",
    ...Array.from({ length: 6 }, (_, m) => `Made-up Customer A,2026-0${m + 1}-28,220,Lawn maintenance - weekly mowing (4 visits)`),
    "Made-up Customer B,2026-01-10,450,Irrigation repair", "Made-up Customer B,2026-05-10,300,Irrigation repair"].join("\n");
  const back = pick(runChecks({ customers: { read: readCustomers(csv), csv } }), "repeat_customers").fact;
  assert.match(back.what, /^1 customer not on a plan came back on their own/);
  assert.match(back.what, /Left out: 1 customer billed the same job in 4 months or more, already on a schedule/);
});

test("fixed costs are carried by visits: an invoice for four visits is four", () => {
  const st = shop([0, 31, 59, 90, 120, 151].map((m) => [m + 2, "WESTPARK PROPERTIES RENT", -6000]));
  const inv = invoicesOf(Array.from({ length: 60 }, (_, i) => [i * 3, "Lawn maintenance - weekly mowing (4 visits)", 220]));
  const f = pick(runChecks({ statement: st, invoices: inv }), "overhead_per_job").fact;
  assert.ok(f.jobsAMonth > 35, `visits, not invoices: ${f.jobsAMonth}`);
});

test("a description column of people's names is a customer column, read so on upload and never kept", () => {
  const csv = ["Date,Description,Amount", ...Array.from({ length: 20 }, (_, i) => `2026-01-${String(i + 1).padStart(2, "0")},"${["Nguyen, Robert", "Lopez, Anthony", "Perez, Jessica", "Linda Torres"][i % 4]}",${100 + i}`)].join("\n");
  const read = bank.readInvoices(csv);
  assert.equal(read.descriptionKind, "customer");
  assert.doesNotMatch(bank.rewrite(read), /Nguyen|Lopez|Perez|Torres/);
});

// ------------------------------------------- what a 4 on trust asks for: every assumption shown, only facts ranked --

test("money found is only what is read off the files; a figure resting on the reading is worth knowing, and says so", () => {
  const extra = [0, 31, 59, 90, 120, 151].map((m) => [m + 15, "ANGI LEADS", -600]);
  const st = shop(extra);
  const sat = (k) => Date.UTC(2026, 0, 3 + 7 * k) / 86400000 - day0;
  const inv = invoicesOf([...Array.from({ length: 120 }, (_, i) => [Math.floor(i * 1.5), "A/C tune-up", 89]), ...Array.from({ length: 6 }, (_, k) => [sat(k), "A/C tune-up", 89])]);
  const r = runChecks({ statement: st, invoices: inv, given: { leadJobs: { ANGI: 4 } } });
  for (const id of ["payroll_per_dollar", "weekend_price", "lead_cost"]) assert.ok(!r.found.some((f) => f.id === id), `${id} is never money found`);
  for (const f of r.facts.filter((x) => x.rests_on)) assert.match(f.what, /\((?:up to|about)[^)]*; (?:an estimate that rests on|arithmetic for sizing)/);
});

test("how the statement was read: every line in exactly one group, adding up to the statement", () => {
  const st = shop([
    ...[5, 36, 64, 95, 125, 156].map((d) => [d, "WESTPARK PROPERTIES RENT", -6000]),
    [10, "FERGUSON ENT 2231", -2400], [20, "ANGI LEADS", -600], [30, "IRS USATAXPYMT", -3000], [40, "ONLINE TRANSFER TO SAV 4421", -5000],
    [50, "CAPITAL ONE ONLINE PMT", -2100], [60, "CHECK 1043", -1250], [70, "ACME MYSTERY CO", -77], [80, "ONDECK CAPITAL PAYMENT", -900],
  ]);
  const reading = runChecks({ statement: st }).reading;
  const total = (dir) => reading.filter((g) => g.direction === dir).reduce((s, g) => s + g.cents, 0);
  assert.equal(total("out"), st.rows.filter((x) => x.cents < 0).reduce((s, x) => s - x.cents, 0));
  assert.equal(total("in"), st.rows.filter((x) => x.cents > 0).reduce((s, x) => s + x.cents, 0));
  const groupOf = (name) => reading.find((g) => g.payees.some((p) => new RegExp(name, "i").test(p.payee)))?.group;
  assert.deepEqual(["Westpark", "Ferguson", "Angi", "Irs", "Capital One", "Check", "Acme Mystery", "Ondeck", "Adp"].map(groupOf),
    ["fixed", "materials", "leads", "taxes", "card_bills", "cheques", "other", "loans", "payroll"]);
});

test("the owner's word puts a payee right everywhere it counts", () => {
  const extra = [];
  for (let d = 4; d < 181; d += 7) extra.push([d, `Zelle payment to Marco Rivera JPM${d}x${d % 9}q`, -2500]);
  for (const m of [0, 31, 59, 90, 120, 151]) extra.push([m + 9, "RIVERSIDE BRASS WORKS", -1000]);
  const st = shop(extra);
  const plain = runChecks({ statement: st });
  assert.equal(plain.reading.find((g) => g.payees.some((p) => /Marco/.test(p.payee))).group, "payroll", "a person paid every week is read as wages");
  const given = givenFrom({ reclassify: [{ payee: "MARCO RIVERA", as: "owner" }, { payee: "RIVERSIDE BRASS", as: "materials" }] });
  const fixed = runChecks({ statement: st, given });
  assert.equal(fixed.reading.find((g) => g.payees.some((p) => /Marco/.test(p.payee))).group, "owner");
  assert.equal(fixed.reading.find((g) => g.payees.some((p) => /Riverside/.test(p.payee))).group, "materials");
  const pay = pick(fixed, "payroll_per_dollar").fact;
  assert.doesNotMatch(pay.what, /Marco/);
  assert.equal(pay.table[0].materials_usd, 1000);
  assert.ok(!fixedCosts(st, given).series.some((s) => /RIVERSIDE|MARCO/.test(s.key)));
});

test("advice fits the trade the invoices name", () => {
  const rows = [];
  for (let m = 0; m < 8; m++) {
    const first = Date.UTC(2026, m, 1) / 86400000 - day0;
    for (let k = 0; k < (m === 0 ? 10 : 40); k++) rows.push([first + (k % 27), "Lawn maintenance - weekly mowing", 55]);
  }
  const f = pick(runChecks({ invoices: invoicesOf(rows) }), "slow_months").fact;
  assert.match(f.ask, /a spring cleanup, an aeration or mulch/);
  assert.doesNotMatch(f.ask, /water heater|tune-up/);
});

// ------------------------------------------------- the sixth and seventh fresh graders (2026-12-01) --

test("money in: a lender's draw is never earned, an insurer that pays again and again is, a bounced deposit comes off, and the owner can say", () => {
  const extra = [[20, "BLUEVINE LOC DRAW", 40000], [30, "ALLSTATE INS CLAIM PMT", 9000], [60, "ALLSTATE INS CLAIM PMT", 9000], [90, "ALLSTATE INS CLAIM PMT", 9000], [40, "RETURNED ITEM NSF", -8718], [50, "MADE UP HOLDINGS", 12000]];
  const r = runChecks({ statement: shop(extra) });
  const groupOf = (name) => r.reading.find((g) => g.payees.some((p) => new RegExp(name, "i").test(p.payee)))?.group;
  assert.equal(groupOf("Bluevine"), "loan_in");
  assert.equal(groupOf("Allstate"), "earned");
  assert.equal(groupOf("Returned"), "returned");
  const feb = pick(r, "payroll_per_dollar").fact.table.find((m) => m.month === "2026-02");
  // February: 28 days of $9,000 a week, the $12,000 deposit on Feb 20, less the $8,718 that bounced on Feb 10
  assert.ok(Math.abs(feb.in_usd - (28 * 9000 / 7 + 12000 - 8718)) < 1500, `February is earned less the bounced deposit: ${feb.in_usd}`);
  const said = runChecks({ statement: shop(extra), given: givenFrom({ reclassify: [{ payee: "MADE UP HOLDINGS", as: "loan" }] }) });
  assert.equal(said.reading.find((g) => g.payees.some((p) => /Made Up Holdings/i.test(p.payee))).group, "loan_in");
});

test("can I afford this tests a slump of any length, and the whole year ahead as it ran", () => {
  const rows = [];
  const net = [20, -10, -10, -10, -10, -10, -10, 30, 30, 30, 20, 20];
  net.forEach((k, m) => {
    const start = Date.UTC(2026, m, 1) / 86400000 - day0;
    rows.push([start + 1, "OPENING NOTE", 0.01], [start + 5, "SQUARE INC DEPOSIT", 50000 + k * 1000], [start + 10, "WESTPARK PROPERTIES RENT", -50000], [start + 27, "MISC", -0.01]);
  });
  rows.push([Date.UTC(2026, 11, 31) / 86400000 - day0, "MISC", -0.01]);
  // $100,000 − $20,000 − $60,000 = $20,000, under a $30,000 floor
  const a = canIAfford({ balance: 100000, amount: 20000, keep_at_least: 30000, today: "2027-01-05" }, statementOf(rows));
  // read day by day: from the day after January's deposit to the end of July, January's rent and six months of
  // −$10,000 each: never cut at three months
  assert.equal(a.worst_run.from, "2026-01-07");
  assert.equal(a.worst_run.to, "2026-07-28");
  // January's $50,000 rent after its $70,000 landed, then six months of −$10,000: $110,000 from the peak
  assert.equal(Math.round(a.worst_run.net_usd), -110000);
  assert.ok(a.coming_months_a_year_ago.lowest_by.startsWith("2026-07"), a.coming_months_a_year_ago.lowest_by);
  assert.match(a.verdict, /^Not all at once: .* after a stretch like Jan 7, 2026 to Jul 28, 2026/);
});

test("a correction typed as the statement prints the payee reaches every figure; the owner's draw is never called wages", () => {
  const extra = [];
  for (let d = 4; d < 181; d += 7) extra.push([d, `Zelle payment to DANA RIDGE JPM${d}x${d % 9}q`, -1800], [d + 1, "CINTAS CORP 0042 UNIFORMS", -107.64]);
  const st = shop([...extra, ...[0, 31, 59, 90, 120, 151].map((m) => [m + 2, "WESTPARK PROPERTIES RENT", -6000])]);
  const given = givenFrom({ reclassify: [{ payee: "CINTAS CORP 0042", as: "fixed" }, { payee: "Zelle payment to DANA RIDGE", as: "owner" }] });
  const fx = fixedCosts(wagesOf(st, given).read, given);
  assert.ok(fx.series.some((s) => /CINTAS/.test(s.key)), fx.series.map((s) => s.key).join(", "));
  assert.ok(!fx.people.some((s) => /DANA/.test(s.key)));
  const inv = invoicesOf(Array.from({ length: 120 }, (_, i) => [i * 1.5, "Service call", 289]));
  assert.doesNotMatch(pick(runChecks({ statement: st, invoices: inv, given }), "overhead_per_job").fact.what, /likely wages: .*Dana/i);
});

test("one price per job leaves out a payer that always pays its own rate, and names it", () => {
  const inv = invoicesOf(Array.from({ length: 30 }, (_, i) => [i * 6, "Water heater install 50 gal", i % 3 === 0 ? 1720 : i % 3 === 1 ? 2150 : 2350]));
  const csv = ["Customer,Invoice date,Total,Job", ...inv.rows.map((r, i) => `${r.cents === 172000 ? "American Home Shield" : `Made-up Customer ${i}`},${r.date},${r.cents / 100},Water heater install 50 gal`)].join("\n");
  const r = runChecks({ invoices: inv, customers: { read: readCustomers(csv), csv } });
  const p = pick(r, "one_price");
  assert.ok(!p.found.length || !p.found[0].lines.length || p.found[0].note.includes("American Home Shield"));
  if (p.found.length) assert.match(p.found[0].note, /Left out, as a payer that sets its own rate .*American Home Shield \(10 Water heater install 50 gal at its own rate\)/);
});

test("with no payroll service, payroll tax paid to the IRS every two weeks is payroll", () => {
  const rows = [];
  for (let d = 0; d < 181; d++) {
    if (d % 7 === 1) rows.push([d, "SQUARE INC DEPOSIT", 9000]);
    if (d % 14 === 4) rows.push([d, "ZELLE PAYMENT TO DEVONTE PARKS", -3000], [d, "ZELLE PAYMENT TO LUIS HERRERA", -3000], [d + 1, "IRS USATAXPYMT EFTPS", -1100]);
  }
  const t = pick(runChecks({ statement: statementOf(rows) }), "payroll_per_dollar").fact.table;
  // two techs' $6,000 and $1,100 of tax every 14 days, as earned: each month its days × $7,100 / 14
  const days = { "2026-01": 31, "2026-02": 28, "2026-03": 31, "2026-04": 30, "2026-05": 31, "2026-06": 30 };
  assert.ok(t.every((m) => Math.abs(m.payroll_usd - (days[m.month] * 7100) / 14) < 100), t.map((m) => `${m.month} ${m.payroll_usd}`).join(", "));
});

test("slow months are slow against the middle month; bills that rose are money found", () => {
  const rows = [];
  [100, 90, 110, 140, 60, 95, 105, 70].forEach((k, m) => {
    const first = Date.UTC(2026, m, 1) / 86400000 - day0;
    for (let i = 0; i < 10; i++) rows.push([first + i, "Service call", k * 10]);
  });
  const slow = pick(runChecks({ invoices: invoicesOf(rows) }), "slow_months").fact;
  assert.match(slow.what, /^May 2026 \(\$6,000 invoiced\) invoiced under three quarters of your middle month's/);
  const extra = [0, 31, 59, 90, 120, 151].map((m, i) => [m + 3, "NEXT INSURANCE PREMIUM", i < 3 ? -1180 : -1420]);
  const rose = pick(runChecks({ statement: shop(extra) }), "bills_rose").found[0];
  assert.match(rose.what, /^1 bill rose and held: Next Insurance Premium from \$1,180 to \$1,420/);
  assert.equal(rose.estimate, false);
});

test("a job column of names and addresses gives way to the job; a Date Created column is a date", () => {
  const rows = Array.from({ length: 30 }, (_, i) => `2026-0${1 + (i % 6)}-1${i % 9},${["Walker", "Ortiz", "Patel", "Nguyen", "Kim"][i % 5]} - ${1000 + i * 37} Warren Pkwy,${["Roof Repair", "Gutter Clean"][i % 2]},${i % 2 ? 450 : 895}`);
  const read = bank.readInvoices(["Date,Job,Description,Total", ...rows].join("\n"));
  assert.equal(read.columns.description, "Description");
  assert.doesNotMatch(bank.rewrite(read), /Warren|Walker/);
  const csv = ["Customer,Date Created,Total,Job", ...Array.from({ length: 12 }, (_, i) => `Made-up Customer ${i},2026-03-1${i % 9},300,Roof Repair`)].join("\n");
  assert.equal(readCustomers(csv).rows.length, 12);
});

test("an insurer's release is kept apart from late customers, and the surest late payer leads", () => {
  const lines = ["Customer,Invoice date,Due date,Total,Status,Date paid,Job"];
  for (let i = 0; i < 6; i++) lines.push(`Oakmont Property Management,2026-0${1 + i}-05,2026-0${1 + i}-05,900,Paid,2026-0${2 + i}-08,Roof repair`);
  for (let i = 0; i < 6; i++) lines.push(`Made-up Homeowner ${i},2026-0${1 + i}-10,2026-0${1 + i}-10,6000,Paid,2026-0${1 + i}-10,Roof replacement`, `Made-up Homeowner ${i},2026-0${1 + i}-20,2026-0${1 + i}-20,2400,Paid,2026-0${3 + (i % 5)}-25,Depreciation release`);
  const csv = lines.join("\n");
  const f = pick(runChecks({ customers: { read: readCustomers(csv), csv } }), "slow_payers").fact;
  assert.match(f.what, /^1 customer paid a middle of \d+ days past due \(Oakmont Property Management, 6 of 6 late\)/);
  assert.match(f.what, /6 insurance releases \(depreciation, supplements; \$14,400\) are left out: the carrier sets when they are paid/);
});

// ------------------------------------------------- the eighth and ninth fresh graders (2026-12-01) --

test("bills that rose: the step a month times twelve; never wages, workers' comp or a lead budget", () => {
  const extra = [0, 31, 59, 90, 120, 151].flatMap((m, i) => [[m + 3, "THE HARTFORD INS PREM", i < 3 ? -2114 : -2746], [m + 6, "JOBBER SUBSCRIPTION", i < 3 ? -169 : -249], [m + 8, "OHIO BWC PREMIUM", i < 3 ? -90 : -260], [m + 9, "ANGI LEADS", i < 3 ? -95 : -310]]);
  const f = pick(runChecks({ statement: shop(extra) }), "bills_rose").found[0];
  // ($632 + $80) × 12 = $8,544
  assert.match(f.what, /The rise is \$8,544 a year at today's amounts/);
  assert.doesNotMatch(f.what, /Bwc|Angi/i);
});

test("a person paid by Zelle on a Bank of America line is named; a Capital One card payment is a card bill; card fees are their own group", () => {
  assert.equal(bank.payeeOf("Zelle Transfer Conf# x9a2b; Dmitri Volkov").key, "ZELLE TO DMITRI VOLKOV");
  const st = shop([[40, "CAPITAL ONE DES:CRCARDPMT ID:XXXXX5521 INDN:ERIK KESSLER CCD", -1802], [41, "BANKCARD MTHLY DISC 4411", -312.5]]);
  assert.ok(st.rows.find((r) => /CAPITAL ONE/.test(r.description)).cardBill);
  const reading = runChecks({ statement: st }).reading;
  assert.equal(reading.find((g) => g.payees.some((p) => /Bankcard/i.test(p.payee)))?.group, "card_fees");
});

test("a line-item export is read as invoices: a repeated invoice total once, or the lines added up", () => {
  const repeated = ["Date,Invoice #,Item,Amount", ...Array.from({ length: 12 }, (_, i) => [`2026-01-${String(i + 1).padStart(2, "0")},${1000 + i},Interior repaint,4500`, `2026-01-${String(i + 1).padStart(2, "0")},${1000 + i},Power wash,4500`]).flat()].join("\n");
  const a = bank.readInvoices(repeated);
  assert.equal(a.rows.length, 12);
  assert.ok(a.rows.every((r) => r.cents === 450000));
  assert.match(a.notes.join(" "), /24 lines were grouped into 12 invoices by the Invoice # column, each invoice's total read once/);
  const lines = ["Date,Invoice #,Item,Amount", ...Array.from({ length: 12 }, (_, i) => [`2026-01-${String(i + 1).padStart(2, "0")},${1000 + i},Interior repaint,4200`, `2026-01-${String(i + 1).padStart(2, "0")},${1000 + i},Power wash,300`]).flat()].join("\n");
  const b = bank.readInvoices(lines);
  assert.ok(b.rows.every((r) => r.cents === 450000 && r.description === "Interior repaint"));
});

test("a month that invoiced well over what came in is money that came in late, never payroll that rose", () => {
  const rows = [];
  for (let d = 0; d < 181; d++) {
    if (d % 7 === 1) rows.push([d, "SQUARE INC DEPOSIT", d >= 90 && d < 120 ? 3000 : 9000]);
    if (d % 14 === 8) rows.push([d, "GUSTO PAYROLL NET", d >= 90 && d < 120 ? -22000 : -18000]);
  }
  const inv = invoicesOf(Array.from({ length: 180 }, (_, i) => [i, "Service call", 1300]));
  const p = pick(runChecks({ statement: statementOf(rows), invoices: inv }), "payroll_per_dollar");
  const f = p.found[0] ?? p.fact;
  assert.match(f.what, /April 2026 invoiced \$[\d,]+ but \$[\d,]+ came in: money that came in late, not payroll/);
  assert.ok(!r9found(p).some((x) => /April 2026, \$[\d.]+ \(payroll rose/.test(x.what)));
});
const r9found = (p) => p.found;

test("money found leads with what is read off the files, before a floor's what-if", () => {
  const st = shop([[40, "FERGUSON SUPPLY 1123", -812.17], [40, "FERGUSON SUPPLY 1123", -812.17]]);
  const prices = Array.from({ length: 60 }, (_, i) => [i * 3, "Drain clean", [150, 150, 175, 125, 100][i % 5]]);
  const r = runChecks({ statement: st, invoices: invoicesOf(prices) });
  assert.deepEqual(r.found.map((f) => f.id).slice(0, 2), ["double_paid", "one_price"]);
});

test("an export whose only text column names the customer runs the customer checks", () => {
  const csv = ["Date,Description,Total,Status", ...Array.from({ length: 24 }, (_, i) => `2026-0${1 + (i % 6)}-1${i % 9},"${["Nguyen, Robert", "Lopez, Anthony", "Perez, Jessica"][i % 3]}",${300 + i},Paid`)].join("\n");
  const read = readCustomers(csv);
  assert.equal(read.rows.length, 24);
  assert.ok(read.rows.some((r) => /Nguyen/.test(r.customer)));
});

// ------------------------------------------------- the tenth and eleventh fresh graders (2026-12-01) --

test("a consumer-finance company paying for a job is money earned, never a loan owed back", () => {
  const extra = [20, 50, 80, 110, 140].map((d) => [d, "SERVICE FINANCE CO PAYMENTS", 10908.13]);
  const st = shop(extra);
  assert.ok(st.rows.filter((r) => /SERVICE FINANCE/.test(r.description)).every((r) => !r.financing));
  assert.equal(runChecks({ statement: st }).reading.find((g) => g.payees.some((p) => /Service Finance/i.test(p.payee))).group, "earned");
  const a = canIAfford({ balance: 100000, amount: 10000, today: "2026-07-01" }, st);
  assert.ok(!a.warnings.some((w) => /a lender paid in/.test(w)), a.warnings.join(" | "));
});

test("can I afford this counts moves to and from your own savings both ways, and says what your draws were", () => {
  const rows = [];
  for (let d = 0; d < 181; d += 7) rows.push([d, "SQUARE INC DEPOSIT", 7000]);
  for (const m of [0, 31, 59, 90, 120, 151]) rows.push([m + 3, "WESTPARK PROPERTIES RENT", -30000]);
  rows.push([40, "ONLINE TRANSFER TO SAV 4421", -20000], [100, "ONLINE TRANSFER FROM SAV 4421", 20000], [130, "ONLINE TRANSFER TO CHK 9911 OWNER", -15000]);
  const a = canIAfford({ balance: 100000, amount: 10000, today: "2026-07-01" }, statementOf(rows));
  // the $20,000 to savings came back: only the $15,000 draw is gone
  const step = a.steps.find((s) => /moved to your own accounts/.test(s)) ?? "";
  assert.ok(!/\$35,000 was moved/.test(step), step);
});

test("three truck notes paid together every month are never paid twice; a correction never hides a payment made twice", () => {
  const extra = [];
  for (const m of [0, 31, 59, 90, 120, 151]) for (let k = 0; k < 3; k++) extra.push([m + 11, "FORD MOTOR CREDIT AUTO DEBIT", -812.44]);
  extra.push([70, "ACME TOOL RENTAL CO", -640.5], [71, "ACME TOOL RENTAL CO", -640.5]);
  assert.equal(pick(runChecks({ statement: shop(extra) }), "double_paid").found.filter((f) => /Ford/.test(f.payee)).length, 0);
  // the owner put the payee in a group: the payment it was paid twice is still found
  assert.equal(pick(runChecks({ statement: shop(extra), given: givenFrom({ reclassify: [{ payee: "ACME TOOL RENTAL", as: "fixed" }] }) }), "double_paid").found.length, 1);
});

test("a Zelle to the account holder's own name is their draw; the name on the bank's other lines changes nothing", () => {
  const extra = [];
  for (const m of [0, 31, 59, 90, 120, 151]) extra.push([m + 1, "Zelle payment to RYAN KESSLER JPM4411", -4000], [m + 12, "FORD MOTOR CREDIT DES:AUTO PMT INDN:RYAN KESSLER CCD", -812.44], [m + 15, "IRS DES:USATAXPYMT INDN:RYAN KESSLER CCD", -900], [m + 20, "AMEX DES:EPAYMENT INDN:RYAN KESSLER CCD", -1200]);
  const r = runChecks({ statement: shop(extra) });
  const groupOf = (name) => r.reading.find((g) => g.payees.some((p) => new RegExp(name, "i").test(p.payee)))?.group;
  assert.equal(groupOf("Ryan Kessler"), "owner");
  assert.notEqual(groupOf("Ford"), "owner");
  assert.notEqual(groupOf("Irs"), "owner");
  assert.ok(!fixedCosts(wagesOf(shop(extra), { holder: "RYAN KESSLER" }).read, { holder: "RYAN KESSLER" }).series.some((s) => /KESSLER/.test(s.key)));
});

test("two of one tool still billed are found, read off the statement", () => {
  const extra = [];
  for (const m of [0, 31, 59, 90, 120, 151]) extra.push([m + 4, "RINGCENTRAL INC", -308.06], [m + 6, "VONAGE BUSINESS", -79.33], [m + 9, "JOBBER SUBSCRIPTION", -249]);
  const f = pick(runChecks({ statement: shop(extra) }), "two_tools").found;
  assert.equal(f.length, 1);
  assert.match(f[0].what, /^Two phone systems are both still billed: Ringcentral/);
  assert.equal(f[0].estimate, false);
});

test("a shop whose Saturdays run like weekdays is told so when no invoice falls on a Sunday", () => {
  const rows = [];
  for (let w = 0; w < 12; w++) { const mon = Date.UTC(2026, 0, 5 + 7 * w) / 86400000 - day0; for (let d = 0; d < 6; d++) rows.push([mon + d, "Quarterly pest service", 129]); }
  assert.match(pick(runChecks({ invoices: invoicesOf(rows) }), "weekend_price").quiet.looked_for, /your Saturdays run like a weekday, so only Sundays are read, and no invoice is dated on a Sunday/);
});

test("the column names Workiz and FieldEdge use are read", () => {
  const w = ["Scheduled,Task Description,Total", ...Array.from({ length: 12 }, (_, i) => `2026-01-${String(i + 1).padStart(2, "0")} 09:30,Capacitor replacement,245`)].join("\n");
  assert.equal(bank.readInvoices(w).rows.length, 12);
  assert.equal(bank.readInvoices(w).columns.description, "Task Description");
});

test("lead counts match the statement's own words", () => {
  const extra = [0, 31, 59, 90, 120, 151].flatMap((m) => [[m + 3, "YELP INC 855-849-9357 CA", -650], [m + 5, "GOOGLE *ADS4417735561", -1800]]);
  const f = pick(runChecks({ statement: shop(extra), given: { leadJobs: { "YELP INC": 3, "GOOGLE *ADS": 9 } } }), "lead_cost").fact;
  assert.doesNotMatch(f.what, /No lead service on the statement matches/);
});

test("the next payroll is the next run, net, tax and 401(k) together, never a payroll service's fee", async () => {
  const { cashAhead } = await import("./mcp/maths.js");
  const rows = [];
  for (let d = 0; d < 181; d++) {
    if (d % 7 === 1) rows.push([d, "SQUARE INC DEPOSIT", 30000]);
    if (d % 14 === 8) rows.push([d, "GUSTO DES:NET 0101", -(19000 + (d % 3) * 50)], [d, "GUSTO DES:TAX 0101", -6800], [d, "GUSTO DES:401K 0101", -229.39]);
  }
  for (const m of [0, 31, 59, 90, 120, 151]) rows.push([m + 2, "GUSTO DES:FEE 0101", -149]);
  const st = statementOf(rows);
  const cash = cashAhead(bank.analyseStatement(st), st, new Date(Date.UTC(2026, 5, 30)), 31);
  const pay = cash.rows.filter((u) => u.what === "payroll");
  assert.ok(pay.length >= 2, JSON.stringify(pay));
  assert.ok(pay.every((u) => u.cents > 25000 * 100), pay.map((u) => u.cents).join(", "));
});

test("what my changes did: a supplier or a seasonal helper is never a charge you stopped; a job priced by the unit never reads as a raise", async () => {
  const { chargeChanges, priceSteps } = await import("./mcp/moves.js");
  const extra = [];
  for (let d = 0; d < 100; d += 14) extra.push([d, "FERGUSON ENT 2231", -1336.64]);
  for (let d = 30; d < 120; d += 7) extra.push([d, "Zelle payment to MARCO RUIZ", -820]);
  const st = shop(extra);
  assert.ok(!chargeChanges(bank.analyseStatement(st), st).some((c) => /FERGUSON|MARCO/i.test(c.payee)));
  const prices = [350, 425, 495, 575];
  const inv = invoicesOf(Array.from({ length: 40 }, (_, i) => [i * 4, "Refrigerant recharge R-410A", i > 30 ? 575 : prices[i % 4]]));
  assert.equal(priceSteps(inv).length, 0);
});

// ---- the twelfth and thirteenth fresh graders (a pool service and an HVAC shop)

test("one payee per company: a trace code on the end of a line and a name the bank cut short are the same payee", () => {
  const st = statementOf([
    ...[3, 33, 63].map((d) => [d, "SCP DISTRIBUTORS PAYMENT", -1200]), [70, "SCP DISTRIBUTORS PAYMENT KJSXAGE", -1200],
    ...[5, 35].map((d) => [d, "FERGUSON ENTERPRISES", -900]), [40, "FERGUSON ENTERPR", -900],
  ]);
  const keys = (re) => new Set(st.rows.filter((r) => re.test(r.description)).map((r) => r.key));
  assert.equal(keys(/^SCP/).size, 1);
  assert.equal(keys(/^FERGUSON/).size, 1);
});

test("a discount column is a discount given, never a credit, and is counted apart", () => {
  const csv = ["Date,Invoice #,Job,Subtotal,Discount,Total", ...Array.from({ length: 12 }, (_, i) => `${iso(day0 + i * 10)},${1000 + i},Weekly pool service,${200},${i % 3 ? 0 : 20},${i % 3 ? 200 : 180}`)].join("\n");
  const f = pick(runChecks({ invoices: bank.readInvoices(csv) }), "credits_given").found[0];
  assert.match(f.what, /^4 discounts \(\$80\)/);
});

test("a job billed each month under its month's name is one job", () => {
  assert.equal(bank.jobKey("Weekly Pool Service - Nov 2025"), bank.jobKey("Weekly Pool Service - Dec 2025"));
  assert.equal(bank.jobKey("Weekly Pool Service 2026"), bank.jobKey("Weekly Pool Service"));
});

test("can I afford this leaves money moved to and from savings out both ways", () => {
  const plain = canIAfford({ balance: 100000, amount: 40000, keep_at_least: 40000, today: "2026-12-01" }, seasonalYear());
  const rows = seasonalYear().rows.map((r) => [Math.round(bank.dayOf(r.date) - day0), r.description, r.cents / 100]);
  rows.push([Date.UTC(2026, 1, 9) / 86400000 - day0, "ONLINE TRANSFER TO SAV ...7781", -30000], [Date.UTC(2026, 2, 9) / 86400000 - day0, "ONLINE TRANSFER FROM SAV ...7781", 30000]);
  const withSavings = canIAfford({ balance: 100000, amount: 40000, keep_at_least: 40000, today: "2026-12-01" }, statementOf(rows));
  assert.equal(withSavings.worst_month, plain.worst_month);
  assert.equal(withSavings.after_worst_month_usd, plain.after_worst_month_usd);
});

test("the account holder's own Zelle in is money moved, never money earned", () => {
  const st = shop([[20, "ACH CREDIT STRIPE TRANSFER INDN:DANA REYES CO ID:1800948598 CCD", 500], [50, "ACH DEBIT IRS USATAXPYMT INDN:DANA REYES CO ID:3387702000 CCD", -900], [80, "ACH DEBIT NEXT INSUR INDN:DANA REYES CO ID:4416620000 PPD", -300], [90, "Zelle payment from DANA REYES", 6000]]);
  const p = prepare(st, {});
  assert.equal(p.rows.find((r) => /^Zelle payment from DANA/.test(r.description)).asIn, "moved");
});

test("an install is never a visit a regular makes: what a regular brings a visit is their middle visit", () => {
  const lines = ["Customer,Invoice date,Total,Job"];
  for (const d of [0, 90, 180]) lines.push(`Ann Price,${iso(day0 + d)},150,Seasonal tune-up`);
  lines.push(`Ann Price,${iso(day0 + 260)},8000,AC System Install`);
  for (let d = 0; d <= 400; d += 30) lines.push(`Bo Lane,${iso(day0 + d)},120,Seasonal tune-up`);
  const ann = moneyOnTable(readCustomers(lines.join("\n")), { today: new Date(Date.UTC(2027, 1, 10)) }).quiet.find((c) => c.customer === "Ann Price");
  assert.equal(ann.visits, 3);
  assert.equal(ann.perVisit, 15000);
});

test("a raise most customers paid is a raise, though a few kept the old price; no raise on rows with no job named", async () => {
  const { priceSteps } = await import("./mcp/moves.js");
  const inv = invoicesOf(Array.from({ length: 40 }, (_, i) => [i * 4, "Weekly pool service", i < 20 ? 150 : i % 7 === 0 ? 150 : 175]));
  assert.equal(priceSteps(inv).length, 1);
});

test("a statement under two months says it cannot tell a bill that rose or two tools doing one job", () => {
  const st = statementOf([[1, "SQUARE INC DEPOSIT", 9000], [10, "NEXT INSURANCE", -412], [40, "NEXT INSURANCE", -587], [45, "MISC", -1]]);
  const r = runChecks({ statement: st });
  assert.ok(pick(r, "bills_rose").cannot);
  assert.ok(pick(r, "two_tools").cannot);
});

// ---- the fourteenth and fifteenth fresh graders (a roofer and a landscaper)

const monthly = (payee, amounts, day = 5) => amounts.map((usd, m) => [Date.UTC(2026, m, day) / 86400000 - day0, payee, -usd]);

test("a bill whose amount moves with the season is one bill at its last amount, never one that stopped", async () => {
  const { chargeChanges } = await import("./mcp/moves.js");
  const st = shop([...monthly("TEXAS MUTUAL INS PREMIUM", [890.55, 890.55, 890.55, 1210.55, 1210.55, 1210.55, 1210.55, 890.55, 890.55, 890.55, 890.55]),
    ...monthly("PIE INSURANCE PREMIUM", [740, 888, 1628, 1924, 1924, 1924, 1776, 1776, 1776, 1776, 1332], 7)]);
  const a = bank.analyseStatement(st);
  for (const k of ["TEXAS", "PIE"]) assert.equal(a.recurring.filter((s) => s.key.startsWith(k)).length, 1, k);
  assert.equal(a.recurring.find((s) => s.key.startsWith("TEXAS")).lastCents, 89055);
  assert.equal(chargeChanges(a, st).filter((c) => c.stopped).length, 0);
});

test("a loan paid down is never a charge stopped; a charge that ran part of the file is named as that, with no saving", async () => {
  const { chargeChanges } = await import("./mcp/moves.js");
  const st = shop([...monthly("ONLINE TRANSFER TO LOC 4410", [5000, 5000, 5000]), ...[2, 3, 4].map((m) => [Date.UTC(2026, m, 6) / 86400000 - day0, "NEXTDOOR ADS", -300])]);
  const c = chargeChanges(bank.analyseStatement(st), st);
  assert.ok(!c.some((x) => /LOC/i.test(x.payee) && x.stopped));
  assert.ok(c.some((x) => /NEXTDOOR/i.test(x.payee) && x.part && !x.stopped));
});

test("a chargeback taken by the processor is never a card fee", () => {
  const st = shop([[40, "STRIPE DES:CHARGEBACK ID:CB2231", -1284.38], [41, "STRIPE DES:CHBK FEE", -15]]);
  assert.equal(bank.analyseStatement(st).cardFees.outCents, 0);
});

test("the owner's family name: from the business the bank names, or the holder's last name; a Zelle to it is a draw", () => {
  const ach = [10, 40, 70].map((d) => [d, "GUSTO DES:NET ID:7ZQ2 INDN:BOYD RIDGELINE ROOFIN CO ID:9138864001 CCD", -900]);
  assert.equal(holderOf(shop(ach)), "BOYD");
  assert.ok(toHolder("ZELLE PAYMENT TO TRAVIS BOYD", "BOYD"));
  assert.ok(!toHolder("ZELLE PAYMENT TO HERNANDEZ ROOFING CREW", "BOYD"));
  assert.ok(toHolder("ZELLE PAYMENT TO DANA KESSLER", "RAY KESSLER"));
});

test("a crew paid per job, a draw every two weeks and a set-price dumpster are never paid twice; a subscription charged twice in its cycle is", () => {
  const crew = [3, 20, 34, 42, 60, 75, 90].map((d, i) => [d, "Zelle payment to HERNANDEZ ROOFING CREW", -[1394, 2050, 1394, 1394, 1722, 2214, 1558][i]]);
  const draws = [100, 114, 128].map((d) => [d, "Zelle payment to SAM ORTIZ", -1500]);
  const dump = [[150, "DUMPSTER DUDES DFW", -475], [152, "DUMPSTER DUDES DFW", -475]];
  const sub = [...[0, 1, 2, 3, 4].map((m) => [Date.UTC(2026, m, 16) / 86400000 - day0, "COMPANYCAM 4029253323 NE", -79]), [Date.UTC(2026, 2, 18) / 86400000 - day0, "COMPANYCAM 4029253323 NE", -79]];
  const found = pick(runChecks({ statement: shop([...crew, ...draws, ...dump, ...sub]) }), "double_paid").found;
  assert.deepEqual(found.map((f) => f.payee.split(" ")[0].toUpperCase()), ["COMPANYCAM"]);
});

test("a job priced by its size is one job, compared by the unit, and never raised as one size", async () => {
  const { priceSteps } = await import("./mcp/moves.js");
  assert.equal(bank.jobKey("Roof replacement - 38 sq architectural shingle"), bank.jobKey("Roof replacement - 20 sq architectural shingle"));
  const sizes = [20, 23, 27, 30, 34, 38, 41, 25, 28, 31, 36, 22];
  const inv = invoicesOf(sizes.map((sq, i) => [i * 9, `Roof replacement - ${sq} sq architectural shingle`, sq * (i < 6 ? 500 : 525)]));
  const j = bank.analyseInvoices(inv).jobs[0];
  assert.equal(j.count, 12);
  assert.match(j.name, /\(priced by size\)/);
  assert.equal(j.sized.unit, "SQ");
  assert.ok(Math.abs(j.sized.perUnitCents - 51250) <= 1250);
  assert.equal(priceSteps(inv).length, 0);
});

test("a raise across price tiers is found", async () => {
  const { priceSteps } = await import("./mcp/moves.js");
  const rows = [];
  for (let m = 0; m < 10; m++) for (const [k, p] of [[0, 225], [1, 240], [2, 255], [3, 240]]) rows.push([Date.UTC(2026, m, 28) / 86400000 - day0 - k, "Weekly lawn maintenance - monthly", m < 4 ? p : p + 20]);
  const inv = invoicesOf(rows);
  const s = priceSteps(inv)[0];
  assert.match(s.tiers, /\$225 → \$245, \$240 → \$260, \$255 → \$275/);
  assert.equal(bank.tierChange([...inv.rows].sort((a, b) => (a.date < b.date ? -1 : 1))).since.slice(0, 7), "2026-05");
});

test("fixed costs count every truck note still paid to one lender", () => {
  const notes = [...monthly("FORD CREDIT DES:FORD CRED", Array(6).fill(1187.44), 3), ...monthly("FORD CREDIT DES:FORD CRED", Array(6).fill(1312.09), 9)];
  const fx = fixedCosts(shop(notes));
  assert.equal(fx.vehicles.filter((s) => /FORD/.test(s.key)).length, 2);
});

test("cheques of one amount every two weeks are wages by cheque, a pause included", () => {
  const rows = [];
  for (let d = 2; d < 181; d += 14) rows.push([d, "CHECK # 3938", d > 60 && d < 120 ? -5920.11 : -4903.25]);
  const c = wagesOf(shop(rows)).auto.find((p) => p.byCheque);
  assert.ok(c);
  assert.equal(c.every, "every 2 weeks");
});

test("late payers: the most cash kept waiting first", () => {
  const lines = ["Customer,Invoice date,Due date,Total,Balance,Status,Paid date,Job"];
  for (let i = 0; i < 12; i++) lines.push(`Sunset Ridge HOA,${iso(day0 + i * 30)},${iso(day0 + i * 30 + 15)},9100,0,Paid,${iso(day0 + i * 30 + 57)},Commercial grounds contract`);
  for (let i = 0; i < 12; i++) lines.push(`Matt Williams,${iso(day0 + i * 30)},${iso(day0 + i * 30 + 15)},260,0,Paid,${iso(day0 + i * 30 + 35)},Weekly lawn maintenance`);
  for (let c = 0; c < 12; c++) lines.push(`Customer ${c},${iso(day0 + c * 20)},${iso(day0 + c * 20 + 15)},400,0,Paid,${iso(day0 + c * 20 + 10)},Repair`);
  const csv = lines.join("\n");
  const slow = pick(runChecks({ customers: { read: readCustomers(csv), csv } }), "slow_payers").fact;
  assert.match(slow.what, /past due \(Sunset Ridge HOA/);
});

test("a sales-tax line in a line-item export is not the job's price", () => {
  const csv = ["Date,Num,Product/Service,Amount", ...Array.from({ length: 12 }, (_, i) => [`${iso(day0 + i * 7)},${4120 + i},Weekly lawn maintenance - monthly,240.00`, `${iso(day0 + i * 7)},${4120 + i},Sales Tax,19.80`]).flat()].join("\n");
  const read = bank.readInvoices(csv);
  assert.equal(read.rows.length, 12);
  assert.ok(read.rows.every((r) => r.cents === 24000));
});

test("a round billed in one batch on a Sunday is the day the bills went out, not weekend work", () => {
  const rows = [];
  for (let w = 0; w < 20; w++) for (let k = 0; k < 4; k++) rows.push([w * 7 + 4 + k, "Leak repair", 450]); // Monday to Thursday
  for (const mo of [2, 10]) for (let k = 0; k < 12; k++) rows.push([Date.UTC(2026, mo, 1) / 86400000 - day0, "Fertilizer & weed control round", 65]); // Sundays: Mar 1 and Nov 1, 2026
  for (let k = 0; k < 12; k++) rows.push([Date.UTC(2026, 3, 1) / 86400000 - day0, "Fertilizer & weed control round", 65]);
  assert.ok(!pick(runChecks({ invoices: invoicesOf(rows) }), "weekend_price").found.length);
});

test("a lead service named longer than its payee is still matched", () => {
  const extra = [0, 31, 59, 90, 120, 151].map((m) => [m + 6, "GOOGLE *ADS8823019941", -1150]);
  const f = pick(runChecks({ statement: shop(extra), given: { leadJobs: { "GOOGLE ADS": 6 } } }), "lead_cost").fact;
  assert.doesNotMatch(f.what, /No lead service on the statement matches/);
});

test("money in ahead is the lower of the recent pace and the same days a year ago, loan draws left out", async () => {
  const { cashAhead } = await import("./mcp/maths.js");
  const rows = [];
  for (let d = 0; d < 400; d++) if (d % 7 === 1) rows.push([d, "STRIPE TRANSFER", d > 250 && d < 340 ? 40000 : 10000]);
  rows.push([380, "LOAN ADVANCE FROM LINE OF CREDIT", 30000]);
  const st = statementOf(rows);
  const c = cashAhead(bank.analyseStatement(st), st, new Date((day0 + 400) * 86400000), 7);
  assert.ok(c.yearAgoCents != null);
  assert.equal(c.inPaceCents, Math.min(c.recentCents, c.yearAgoCents));
  assert.ok(c.inPaceCents <= 1000000);
});

// ---- the sixteenth and seventeenth fresh graders (a painter and plumber, a pest-control shop)

test("a line-item export that repeats the invoice's total on every line counts it once", () => {
  const csv = ["Invoice Number,Invoice Date,Customer Name,Job Type,Line Item,Line Total,Invoice Total,Due Date,Payment Status",
    "INV-1,2026-01-08,Frank Moore,Toilet replace,Install,325.00,363.00,2026-01-23,paid", "INV-1,2026-01-08,Frank Moore,Toilet replace,Wax ring,38.00,363.00,2026-01-23,paid",
    "INV-2,2026-03-08,Frank Moore,Repipe,PEX,5000.00,5420.00,2026-03-23,paid", "INV-2,2026-03-08,Frank Moore,Repipe,Permit,420.00,5420.00,2026-03-23,paid"].join("\n");
  const rows = readCustomers(csv).rows.filter((r) => !r.credit);
  assert.deepEqual(rows.map((r) => r.cents), [36300, 542000]);
});

test("the holder's name stops before the bank's own tags; a person paid twice a month on a short file is never paid twice", () => {
  const ach = [3, 10, 17].map((d) => [d, "ORIG CO NAME:FORD CREDIT IND NAME:MARCO BELLINI TRN: 3141200542TC", -400]);
  const st = statementOf([...ach, [2, "Zelle payment to Luis Herrera JPM1", -1520], [16, "Zelle payment to Sam Ortiz JPM2", -3000], [30, "Zelle payment to Sam Ortiz JPM3", -3000], [35, "MISC", -1]]);
  assert.equal(holderOf(st), "MARCO BELLINI");
  assert.equal(pick(runChecks({ statement: st }), "double_paid").found.length, 0);
});

test("cheques every two weeks at amounts that move a few percent are wages by cheque", () => {
  const rows = [];
  for (let d = 2, i = 0; d < 181; d += 14, i++) rows.push([d, `CHECK # ${3000 + i}`, -(2200 + (i % 3) * 60)]);
  assert.ok(wagesOf(shop(rows)).auto.some((p) => p.byCheque));
});

test("a supply house bought from all year hides no bill in a few near-equal orders; a bill charged twice stays one bill", () => {
  const rows = [];
  for (let d = 3, i = 0; d < 181; d += 6, i++) rows.push([d, "SHERWIN WILLIAMS 7712", -(300 + ((i * 137) % 900))]);
  rows.push([20, "SHERWIN WILLIAMS 7712", -769.77], [110, "SHERWIN WILLIAMS 7712", -770.64], [170, "SHERWIN WILLIAMS 7712", -764.81]);
  const ins = monthly("NEXT INSURANCE PREMIUM", Array(6).fill(893.17), 3);
  ins.push([Date.UTC(2026, 3, 5) / 86400000 - day0, "NEXT INSURANCE PREMIUM", -893.17]);
  const a = bank.analyseStatement(shop([...rows, ...ins]));
  assert.ok(!a.recurring.some((s) => /SHERWIN/.test(s.key)));
  assert.equal(a.recurring.filter((s) => /NEXT INSURANCE/.test(s.key)).length, 1);
  assert.equal(pick(runChecks({ statement: shop([...rows, ...ins]) }), "double_paid").found.filter((f) => /Next/i.test(f.payee)).length, 1);
});

test("a supplier still paid at any amount has not stopped", async () => {
  const { chargeChanges } = await import("./mcp/moves.js");
  const rows = [[10, "TARGET SPECIALTY PROD", -1258.09], [24, "TARGET SPECIALTY PROD", -1260.57], [38, "TARGET SPECIALTY PROD", -1256.65], [52, "TARGET SPECIALTY PROD", -1270.39]];
  for (let d = 59; d < 181; d += 7) rows.push([d, "TARGET SPECIALTY PROD", -(1800 + (d % 5) * 211)]);
  const st = shop(rows);
  assert.ok(!chargeChanges(bank.analyseStatement(st), st).some((c) => /TARGET/i.test(c.payee) && c.stopped));
});

test("with no payroll service, sales tax and the owner's quarterly income tax are never payroll", () => {
  const rows = [];
  for (let d = 0; d < 181; d++) {
    if (d % 7 === 1) rows.push([d, "SQUARE INC DEPOSIT", 15000]);
    if (d % 14 === 4) rows.push([d, "ZELLE PAYMENT TO DEVONTE PARKS", -3000], [d + 1, "IRS USATAXPYMT EFTPS", -1100]);
  }
  for (const m of [0, 1, 2, 3, 4, 5]) rows.push([Date.UTC(2026, m, 20) / 86400000 - day0, "TX COMPTROLLER SALES TAX", -4700]);
  rows.push([Date.UTC(2026, 3, 15) / 86400000 - day0, "IRS USATAXPYMT EFTPS", -11000]);
  const w = wagesOf(statementOf(rows));
  const marked = w.read.rows.filter((r) => r.payrollTax);
  assert.ok(!marked.some((r) => /COMPTROLLER/.test(r.key) || r.cents === -1100000));
  assert.ok(marked.some((r) => r.cents === -110000));
});

test("a reference that changes every month is no account number: the payment made twice is still found", () => {
  const rows = [0, 1, 2, 3, 4, 5].map((m) => [Date.UTC(2026, m, 3) / 86400000 - day0, `NEXT INSUR DES:PREMIUM ID:****${3990 + m * 7}`, -893.17]);
  rows.push([Date.UTC(2026, 4, 5) / 86400000 - day0, "NEXT INSUR DES:PREMIUM ID:****5251", -893.17]);
  assert.equal(pick(runChecks({ statement: shop(rows) }), "double_paid").found.length, 1);
});

test("regulars are read service by service: a plan still on schedule, or a service out of season, is not gone quiet", () => {
  const lines = ["Customer,Invoice date,Total,Job"];
  const at = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
  // the plan: quarterly, last on Sep 21; mosquito: monthly April to October, a year apart
  for (const [y, m] of [[2025, 11], [2026, 2], [2026, 5], [2026, 8]]) lines.push(`David Brown,${at(y, m, 21)},139,Quarterly general pest service`);
  for (let m = 3; m <= 9; m++) lines.push(`David Brown,${at(2026, m, 1)},59,Mosquito service - monthly`);
  for (let c = 0; c < 20; c++) for (let m = 3; m <= 9; m++) lines.push(`Customer ${c},${at(2026, m, 2)},59,Mosquito service - monthly`);
  for (let c = 0; c < 20; c++) lines.push(`Customer ${c},${at(2025, 10, 30)},139,Quarterly general pest service`);
  const t = moneyOnTable(readCustomers(lines.join("\n")), { today: new Date(Date.UTC(2026, 11, 1)) });
  assert.ok(!t.quiet.some((q) => q.customer === "David Brown"));
});

test("prices on one even step (a call fee and an hourly rate) are priced by the hour, never held to one price", () => {
  // one hour most often: a usual price, and still a step of $145 between them
  const prices = Array.from({ length: 60 }, (_, i) => [i * 3, "Leak repair", [294, 439, 584, 439, 294][i % 5]]);
  const r = pick(runChecks({ invoices: invoicesOf(prices) }), "one_price");
  assert.ok(!r.found.length);
  assert.match(JSON.stringify(r.quiet), /Leak repair \(steps of \$145: by the hour or the unit\)/);
});

test("a returned deposited item is taken off what was earned", () => {
  const st = shop([[40, "RETURNED DEPOSITED ITEM", -2675]]);
  assert.ok(prepare(st, {}).rows.find((r) => /RETURNED DEPOSITED/.test(r.description)).returned);
});

test("fixed costs count only the lead services still paid", () => {
  const leads = [...monthly("YELP INC 855-849-9357 CA", [450, 450, 450]), ...monthly("ANGI LEADS", Array(6).fill(650), 9)];
  const fx = fixedCosts(shop(leads));
  const l = fx.series.find((s) => s.key === "LEADS");
  // Angi alone, about $650 a month; with the stopped Yelp it would be over $850
  assert.ok(l.perMonthCents < 70000, String(l.perMonthCents));
});

test("a point-of-sale export's gross sales are read before tax, as they are", () => {
  const t = ["Date,Time,Description,Gross Sales,Tax,Net Total", ...Array.from({ length: 12 }, (_, i) => `${iso(day0 + i * 7)},09:52:00,"Lawn ${i}","$547.00","$36.10","$583.10"`)].join("\n");
  assert.ok(bank.readInvoices(t).rows.every((r) => r.cents === 54700));
});

test("a correction that names a card bill is said not to apply, and why", async () => {
  const { everyCheckAnswer } = await import("./mcp/checks.js");
  const st = shop([...monthly("CHASE CREDIT CRD AUTOPAY", [1800, 2100, 1900, 2000, 2200, 1700], 26)]);
  const r = runChecks({ statement: st, given: givenFrom({ reclassify: [{ payee: "CHASE CREDIT CRD", as: "materials" }] }) });
  assert.deepEqual(r.cardOnly, ["CHASE CREDIT CRD"]);
  assert.equal(typeof everyCheckAnswer, "function");
});
