// lib/checks.js on made-up files built here, one check at a time: each finds what its rule says, and
// stays quiet on the look-alike its rule leaves out. Every name and figure below is invented.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as bank from "./bank.js";
import { readCustomers } from "./money.js";
import { IDEAS, fixedCosts, invoiceShape, runChecks } from "./checks.js";

const iso = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
const day0 = Date.UTC(2026, 0, 1) / 86400000; // Jan 1, 2026, a Thursday
const statementOf = (rows) => bank.readStatement(["Date,Description,Amount", ...rows.map(([d, desc, usd]) => `${iso(day0 + d)},${desc},${usd.toFixed(2)}`)].join("\n"));
const invoicesOf = (rows) => bank.readInvoices(["Date,Job,Total", ...rows.map(([d, job, usd]) => `${iso(day0 + d)},${job},${usd.toFixed(2)}`)].join("\n"));
const all = (r) => [...r.found, ...r.facts, ...r.quiet, ...r.cannot];
// a figure resting on how the statement was read is worth knowing, said so (rests_on); it is looked for beside money found
const pick = (r, id) => ({ found: [...r.found.filter((x) => x.id === id), ...r.facts.filter((x) => x.id === id && x.rests_on)], fact: r.facts.find((x) => x.id === id), quiet: r.quiet.find((x) => x.id === id), cannot: r.cannot.find((x) => x.id === id) });

/** Six whole months (Jan to Jun 2026): deposits, biweekly payroll, rent, insurance, software, a supplier. */
function sixMonths({ depositFor = () => 3000, extra = [] } = {}) {
  const rows = [];
  for (let d = 0; d < 181; d++) {
    if (d % 7 === 1) rows.push([d, "SQUARE INC DEPOSIT", depositFor(d)]);
    if (d % 14 === 8) rows.push([d, "GUSTO PAYROLL NET", -4120]);
  }
  for (const m of [0, 31, 59, 90, 120, 151]) {
    rows.push([m + 1, "OAKCLIFF YARD RENT", -2400], [m + 4, "LONE STAR FLEET INS PREM", -668], [m + 9, "FIELDPRO SOFTWARE", -249]);
    rows.push([m + 12, "ACME HVAC SUPPLY", -1500]);
  }
  return statementOf([...rows, ...extra]);
}

test("every check lands in exactly one place: found, worth knowing, ran clean or needs", () => {
  for (const r of [runChecks({}), runChecks({ statement: sixMonths() }), runChecks({ invoices: invoicesOf([[3, "A/C tune-up", 89]]) })]) {
    const ids = all(r).map((x) => x.id);
    for (const id of Object.keys(IDEAS)) assert.ok(ids.includes(id), `${id} is missing`);
    // a check may find more than one thing, but it is never both found and quiet, or quiet and missing a file
    for (const id of Object.keys(IDEAS)) {
      const p = pick(r, id);
      assert.ok([p.found.length > 0 || p.fact, p.quiet, p.cannot].filter(Boolean).length === 1, id);
    }
  }
  const none = runChecks({});
  assert.equal(none.found.length + none.facts.length + none.quiet.length, 0);
  assert.equal(pick(none, "overhead_per_job").cannot.needs, "a bank statement and the invoices");
});

test("paid twice: the same payee and amount within 5 days; a round fill-up, a regular amount and a gap of 10 days are left out", () => {
  const st = sixMonths({ extra: [
    [60, "FERGUSON SUPPLY 1123", -1284.17], [62, "FERGUSON SUPPLY 1123", -1284.17],
    [70, "QT 552 FUEL", -50], [71, "QT 552 FUEL", -50],
    [80, "HOME DEPOT 6510", -312.4], [90, "HOME DEPOT 6510", -312.4],
    [100, "CINTAS CORP", -38.5], [102, "CINTAS CORP", -38.5], [104, "CINTAS CORP", -38.5], [106, "CINTAS CORP", -38.5],
  ] });
  const p = pick(runChecks({ statement: st }), "double_paid");
  assert.equal(p.found.length, 1);
  const f = p.found[0];
  assert.match(f.what, /\$1,284\.17 on Mar 2, 2026 and \$1,284\.17 again on Mar 4, 2026, 2 days apart/);
  assert.deepEqual(f.usd, { low: 0, high: 1284.17, per: "once" });
  assert.equal(f.estimate, false);
  assert.equal(f.lines.length, 2);
  for (const n of f.lines) assert.equal(st.rows.find((r) => r.line === n).cents, -128417);
  assert.equal(f.call.grade, "direct");
});

test("paid twice leaves out two cheques, and a payment already credited back", () => {
  const st = sixMonths({ extra: [
    [60, "CHECK 1043", -1250], [61, "CHECK 1044", -1250],
    [70, "JOHNSTONE SUPPLY 88", -412.38], [71, "JOHNSTONE SUPPLY 88", -412.38], [73, "JOHNSTONE SUPPLY 88", 412.38],
  ] });
  const p = pick(runChecks({ statement: st }), "double_paid");
  assert.equal(p.found.length, 0, p.found.map((f) => f.what).join(" | "));
  assert.ok(p.quiet);
});

test("a line-item export and a customer-named copy are never priced by job", () => {
  // made-up: 60 invoices, each on three lines
  const rows = [];
  for (let i = 0; i < 60; i++) rows.push([i * 2, "Labor", 90 + (i % 5) * 45], [i * 2, "Trip charge", 79], [i * 2, "Capacitor", 245]);
  const inv = invoicesOf(rows);
  assert.ok(invoiceShape(inv)?.lineItems);
  const r = runChecks({ statement: sixMonths(), invoices: inv });
  for (const id of ["one_price", "weekend_price", "overhead_per_job", "slow_months"]) assert.match(pick(r, id).cannot?.needs ?? "", /one row per invoice/, id);
  // a customer export, rewritten as the copy on file keeps it (Date,Description,Amount), reads back as one-off names
  const names = Array.from({ length: 40 }, (_, i) => [i * 4, `Made-up Customer ${i % 30}`, 150 + (i % 7) * 25]);
  const onFile = bank.readInvoices(bank.rewrite(invoicesOf(names)));
  assert.match(pick(runChecks({ invoices: onFile }), "one_price").cannot.needs, /read like customer names/);
});

test("payroll is read as earned: a month with three biweekly runs is not read as a month that paid more", () => {
  const steady = pick(runChecks({ statement: sixMonths() }), "payroll_per_dollar");
  assert.equal(steady.found.length, 0);
  const ratios = steady.fact.table.map((m) => m.gross_profit_per_payroll_dollar);
  // the same deposits and wages every week: every month within a few cents of the others, three-run months included
  assert.ok(Math.max(...ratios) - Math.min(...ratios) < 0.25, ratios.join(", "));
  // two months whose deposits fell by half while payroll held: the season, worth knowing, never ranked as money
  const dip = pick(runChecks({ statement: sixMonths({ depositFor: (d) => (d >= 90 && d < 151 ? 1500 : 3000) }) }), "payroll_per_dollar");
  assert.equal(dip.found.length, 0);
  assert.match(dip.fact.what, /your middle month, March 2026 \(best January 2026, \$[\d.]+\), and under four fifths of that in April 2026, \$[\d.]+ \(payroll held and gross profit fell\) and May 2026, \$[\d.]+ \(payroll held and gross profit fell\): months where the work fell away and the crew stayed/);
  assert.match(dip.fact.ask, /a choice, not a leak/);
  // payroll that rose against flat deposits in the last two months is said as payroll rising, against the middle month
  const st = sixMonths();
  const raised = bank.readStatement(["Date,Description,Amount", ...st.rows.map((r) => `${r.date},${r.description},${((r.payroll && r.date >= "2026-05-05" ? -6000 : r.cents / 100)).toFixed(2)}`)].join("\n"));
  const rose = pick(runChecks({ statement: raised }), "payroll_per_dollar").found[0];
  assert.match(rose.what, /\(payroll rose and gross profit held\)/);
  assert.doesNotMatch(rose.what, /gross profit fell/);
  assert.equal(rose.estimate, true);
  assert.equal(rose.usd.per, "span", "the file's own months, never scaled to a year");
  assert.equal(rose.usd.high % 10, 0, "an estimate is shown to the $10");
});

test("payroll per dollar needs payroll on the statement, and says so", () => {
  const st = statementOf([[1, "SQUARE INC DEPOSIT", 3000], [40, "SQUARE INC DEPOSIT", 3000], [70, "SQUARE INC DEPOSIT", 3000]]);
  assert.match(pick(runChecks({ statement: st }), "payroll_per_dollar").cannot.needs, /payroll on the statement/);
});

test("lead services: what they cost a month, and a job won when the owner says how many each sends", () => {
  const extra = [0, 31, 59, 90, 120, 151].map((m) => [m + 15, "ANGI LEADS", -600]);
  const st = sixMonths({ extra });
  const inv = invoicesOf(Array.from({ length: 120 }, (_, i) => [Math.floor(i * 1.5), "A/C tune-up", 89]));
  const p = pick(runChecks({ statement: st, invoices: inv, given: { leadJobs: { ANGI: 4 } } }), "lead_cost");
  // $600 a month over the 4 jobs counted is more than the $89 middle invoice brings in: money to win, an estimate
  const f = p.found[0];
  // a monthly charge at its own amount a month
  assert.equal(f.services[0].usd_a_month, 600);
  assert.equal(f.services[0].jobs_a_month, 4);
  assert.match(f.what, /^Angi Leads costs \$[\d.]+ a job won/i);
  assert.equal(f.estimate, true);
  // without the owner's count, what the services cost is worth knowing, never money to win: cutting them cuts their jobs
  const plain = pick(runChecks({ statement: st, invoices: inv }), "lead_cost");
  assert.equal(plain.found.length, 0);
  assert.match(plain.fact.what, /a month goes to Angi Leads/i);
  assert.equal(pick(runChecks({ statement: sixMonths() }), "lead_cost").quiet.looked_for, "no payee on the statement is a lead service or ad platform");
});

test("fixed costs per job: the regular charges, payroll left out, over the jobs a month; the jobs billed below them", () => {
  const st = sixMonths();
  // 30 jobs a month, Jan 1 to Jun 30: tune-ups at $89 and replacements at $6,500
  const rows = [];
  for (let i = 0; i < 180; i++) rows.push([i, i % 3 ? "A/C tune-up" : "Capacitor replacement", i % 3 ? 89 : 245]);
  for (let i = 0; i < 6; i++) rows.push([i * 30 + 5, "System replacement", 6500]);
  const inv = invoicesOf(rows);
  const p = pick(runChecks({ statement: st, invoices: inv }), "overhead_per_job");
  // the supplier comes every month too, but moves with the work: it is never a fixed cost
  const fixed = bank.analyseStatement(st).recurring.filter((s) => !s.payroll && !/SUPPLY/.test(s.key)).reduce((s, x) => s + x.perMonthCents, 0);
  assert.equal(fixedCosts(st).cents, fixed);
  assert.ok(!fixedCosts(st).series.some((s) => /ACME HVAC SUPPLY/.test(s.key)));
  assert.equal(p.fact.fixedPerMonthCents, fixed);
  const from = st.first > inv.first ? st.first : inv.first, to = st.last < inv.last ? st.last : inv.last;
  const jobs = inv.rows.filter((r) => r.date >= from && r.date <= to).length;
  const months = (bank.dayOf(to) - bank.dayOf(from) + 1) / (365.25 / 12);
  assert.equal(p.fact.perJobCents, Math.round(fixed / (jobs / months)));
  // worth knowing, never ranked as money to win, and no short job judged by an average over every job
  assert.equal(p.found.length, 0);
  assert.doesNotMatch(p.fact.what, /billed below that/);
  assert.match(p.fact.ask, /Give billable_hours_a_month to see fixed costs by the hour/);
  // by the hour, when the crew's billable hours are given
  const byHour = pick(runChecks({ statement: st, invoices: inv, given: { billableHours: 400 } }), "overhead_per_job").fact;
  assert.equal(byHour.perHourCents, Math.round(fixed / 400));
  assert.match(byHour.what, /^Fixed costs come to \$[\d.,]+ an hour of the 400 billable hours a month given/);
});

test("one price per job: the dollars billing every one below the middle at the middle would have added", () => {
  const prices = [150, 150, 175, 200, 125, 100, 150, 175, 150, 90];
  const inv = invoicesOf([...prices.map((p, i) => [i * 18, "Drain clean", p]), [179, "Drain clean", 150]]);
  const f = pick(runChecks({ invoices: inv }), "one_price").found[0];
  const all11 = [...prices, 150];
  const mid = [...all11].sort((a, b) => a - b)[5];
  const gap = all11.filter((p) => p < mid).reduce((s, p) => s + (mid - p), 0) * 100;
  const year = Math.round((gap * 12) / inv.months);
  assert.equal(f.usd.high, Math.round(year / 1000) * 10);
  assert.match(f.what, /^1 job was billed below its own middle price: Drain clean \(3 of 11 below \$150\)\. Raising only those to the middle, as a floor, with the higher prices kept/);
  assert.deepEqual([f.jobs[0].prices, f.jobs[0].lowest_usd, f.jobs[0].highest_usd], [6, 90, 200]);
  assert.equal(f.lines.length, all11.filter((p) => p < mid).length);
  // one price every time: nothing to find
  assert.ok(pick(runChecks({ invoices: invoicesOf(Array.from({ length: 12 }, (_, i) => [i * 15, "Drain clean", 150])) }), "one_price").quiet);
});

test("weekend jobs at the weekday price are found; a weekend price already charged is not", () => {
  const rows = [];
  for (let d = 0; d < 120; d++) rows.push([d, "Service call", [3, 4].includes((d + 4) % 7) ? 79 : 79]); // Jan 3, 2026 is a Saturday
  const same = pick(runChecks({ invoices: invoicesOf(rows) }), "weekend_price");
  assert.equal(same.found.length, 1);
  assert.match(same.found[0].what, /Service call: \$79 on weekends, \$79 on weekdays/);
  const dearer = rows.map(([d, j]) => [d, j, [0, 6].includes(new Date((day0 + d) * 86400000).getUTCDay()) ? 119 : 79]);
  assert.ok(pick(runChecks({ invoices: invoicesOf(dearer) }), "weekend_price").quiet);
});

test("credits given: what the file gave back, its share of what was invoiced, the biggest with their lines", () => {
  const rows = Array.from({ length: 40 }, (_, i) => [i * 4, "Repair", 400]);
  rows.push([50, "Credit - callback", -150], [90, "Refund - remake", -400]);
  const f = pick(runChecks({ invoices: invoicesOf(rows) }), "credits_given").found[0];
  assert.match(f.what, /^2 credits gave back \$550 in the file \(3\.4% of what was invoiced\): about \$[\d,]+ a year at this pace/);
  assert.equal(f.estimate, true, "a year of it is an estimate");
  // five weeks of file: the file's own figure, read, never a year
  const short = pick(runChecks({ invoices: invoicesOf([...Array.from({ length: 10 }, (_, i) => [i * 3, "Repair", 400]), [20, "Refund - remake", -450]]) }), "credits_given").found[0];
  assert.deepEqual(short.usd, { low: 0, high: 450, per: "span", span: "in the file" });
  assert.equal(short.estimate, false);
  assert.doesNotMatch(short.what, /a year/);
});

test("slow months need 6 whole months, and say which months held under two thirds of the busiest", () => {
  const rows = [];
  const perMonth = [30, 28, 31, 40, 52, 60, 58, 20, 18]; // Jan to Sep
  perMonth.forEach((n, m) => { for (let i = 0; i < n; i++) rows.push([Math.round(m * 30.4 + (i * 28) / n), "Repair", 300]); });
  rows.push([0, "Repair", 300], [272, "Repair", 300]);
  const fact = pick(runChecks({ invoices: invoicesOf(rows) }), "slow_months").fact;
  assert.ok(fact, "a fact");
  assert.match(fact.what, /August 2026/);
  assert.match(pick(runChecks({ invoices: invoicesOf(rows.filter(([d]) => d < 120)) }), "slow_months").cannot.needs, /6 or more whole months/);
});

test("with the export with names: the best customers, those who come back on their own, those who pay late every time", () => {
  const lines = ["Customer,Invoice date,Total,Balance,Status,Date paid,Job"];
  for (let c = 1; c <= 20; c++) {
    const name = `Made-up Customer ${String(c).padStart(2, "0")}`;
    const late = c <= 2;
    for (const d of c <= 6 ? [10, 200] : [10]) lines.push(`${name},${iso(day0 + d)},${c <= 4 ? 900 : 150},0,Paid,${iso(day0 + d + (late ? 60 : 7))},Repair`);
  }
  lines.push(`Made-up Customer 21,${iso(day0 + 20)},165,0,Paid,${iso(day0 + 25)},Maintenance plan visit`, `Made-up Customer 21,${iso(day0 + 220)},165,0,Paid,${iso(day0 + 225)},Maintenance plan visit`);
  const csv = lines.join("\n");
  const r = runChecks({ customers: { read: readCustomers(csv), csv } });
  assert.match(pick(r, "best_customers").fact.what, /^Your top 4 of 21 customers/);
  const back = pick(r, "repeat_customers").fact;
  assert.match(back.what, /^6 customers not on a plan came back on their own/);
  assert.match(back.what, /Left out: 1 customer on a plan or contract/);
  const slow = pick(r, "slow_payers").fact;
  assert.match(slow.what, /^2 customers took a middle of 60 days \(Made-up Customer 01\), 60 days \(Made-up Customer 02\) to pay, against 7 days for everyone/);
  // no paid date: the check says what it needs
  const plain = csv.replace(",Date paid", "").replace(/,(\d{4}-\d\d-\d\d),(Repair|Maintenance plan visit)$/gm, ",$2");
  assert.match(pick(runChecks({ customers: { read: readCustomers(plain), csv: plain } }), "slow_payers").cannot.needs, /the date each invoice was paid/);
});

test("on the made-up shop's own files, every figure found names lines that exist in its file", () => {
  const f = (p) => readFileSync(new URL(`../scripts/fixtures/${p}`, import.meta.url), "utf8");
  const statement = bank.readStatement(f("bank/MADE-UP-chase-checking.csv"));
  const invoices = bank.readInvoices(f("invoices/MADE-UP-jobber-like-invoices.csv"));
  const year = f("mcp/MADE-UP-shop-year-with-a-raise.csv");
  const r = runChecks({ statement, invoices, customers: { read: readCustomers(year), csv: year } });
  const bankLines = new Set(statement.rows.map((x) => x.line)), invLines = new Set(invoices.rows.map((x) => x.line));
  for (const x of [...r.found, ...r.facts]) {
    assert.ok(x.lines.length, x.id);
    const file = x.from === "your bank statement" ? bankLines : x.from === "your invoices" ? invLines : null;
    if (file) for (const n of x.lines) assert.ok(file.has(n), `${x.id}: line ${n}`);
    if (x.estimate) assert.equal(Math.round(x.usd.high * 100) % 1000, 0, `${x.id}: an estimate is shown to the $10`);
  }
});
