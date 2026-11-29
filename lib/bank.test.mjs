// lib/bank.js: any US bank's statement CSV, read in the owner's browser. Held here to six made-up
// statements in the shapes of five big banks (Chase, Bank of America, Wells Fargo, Capital One and
// two credit unions), all rendered from one invented ledger of an invented A/C shop, so every
// checking-account shape must find the same charges to the cent. The fixtures are labelled
// MADE-UP in their names; every payee, number and amount in them is invented.
//   node --test lib/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as bank from "./bank.js";

const DIR = new URL("../scripts/fixtures/bank/", import.meta.url);
const FIXTURES = readdirSync(DIR).filter((f) => f.endsWith(".csv")).sort();
const raw = (f) => readFileSync(new URL(f, DIR), "utf8");
const read = (f) => bank.readStatement(raw(f));
const CHECKING = ["MADE-UP-chase-checking.csv", "MADE-UP-bank-of-america-checking.csv", "MADE-UP-wells-fargo-checking.csv",
  "MADE-UP-credit-union-checking.csv", "MADE-UP-credit-union-parentheses.csv"];
const CARD = "MADE-UP-capital-one-card.csv";
const series = (a, word) => a.recurring.find((s) => s.key.includes(word));

test("the fixtures are made-up, by name, and cover five banks", () => {
  assert.deepEqual(FIXTURES, [...CHECKING, CARD].sort());
  for (const f of FIXTURES) assert.match(f, /^MADE-UP-/);
  for (const bankName of ["chase", "bank-of-america", "wells-fargo", "capital-one", "credit-union"]) {
    assert.ok(FIXTURES.some((f) => f.includes(bankName)), bankName);
  }
});

test("amounts: separators, dollar signs, parentheses, trailing minus, DR and CR", () => {
  const cases = [["1,234.56", 123456], ["$1,234.56", 123456], ["-$45.20", -4520], ["$-45.20", -4520], ["(45.20)", -4520],
    ["($2,400.00)", -240000], ["45.20-", -4520], ["45.20 DR", -4520], ["45.20 CR", 4520], ["−12.00", -1200], ["+7", 700],
    ["0.5", 50], [".99", 99], ["1234567.891", 123456789], ["USD 10.00", 1000]];
  for (const [v, want] of cases) assert.equal(bank.parseCents(v), want, v);
  for (const v of ["", "*", "n/a", "12/31/2026", "1,23,4.00", "abc", "1.2.3"]) assert.equal(bank.parseCents(v), null, v);
});

test("dates: MM/DD/YYYY, M/D/YY, YYYY-MM-DD and a time after them; impossible days refused", () => {
  const cases = [["01/02/2026", "2026-01-02"], ["1/2/26", "2026-01-02"], ["2026-01-02", "2026-01-02"], ["2026/1/2", "2026-01-02"],
    ["12-31-2025", "2025-12-31"], ["2026-01-02 00:00:00", "2026-01-02"], ["2026-01-02T08:00:00Z", "2026-01-02"], ["02/29/2028", "2028-02-29"]];
  for (const [v, want] of cases) assert.equal(bank.parseDate(v), want, v);
  for (const v of ["02/30/2026", "13/01/2026", "02/29/2026", "Jan 2", "", "20260102", "4417"]) assert.equal(bank.parseDate(v), null, v);
});

test("CSV: quoted delimiters, doubled quotes, a line break inside quotes, CRLF, a byte-order mark, tabs and semicolons", () => {
  const recs = bank.parseCsv('﻿Date,Description,Amount\r\n01/02/2026,"ACME, ""THE"" SUPPLY",-1.00\r\n01/03/2026,"TWO\nLINES",2.00\r\n\r\n01/04/2026,X,3.00');
  assert.deepEqual(recs.map((r) => r.cells), [["Date", "Description", "Amount"], ["01/02/2026", 'ACME, "THE" SUPPLY', "-1.00"],
    ["01/03/2026", "TWO\nLINES", "2.00"], ["01/04/2026", "X", "3.00"]]);
  assert.deepEqual(recs.map((r) => r.line), [1, 2, 3, 6], "each record keeps the line it starts on");
  assert.deepEqual(bank.parseCsv("Date\tDescription\tAmount\n01/02/2026\tA, B\t-1.00").map((r) => r.cells)[1], ["01/02/2026", "A, B", "-1.00"]);
  assert.deepEqual(bank.parseCsv("Date;Description;Amount\n01/02/2026;A;-1,00").map((r) => r.cells)[1], ["01/02/2026", "A", "-1,00"]);
});

test("a payee from a bank's description", () => {
  const cases = [
    ["ORIG CO NAME:LONE STAR FLEET INS ORIG ID:1234567890 DESC DATE:260105 CO ENTRY DESCR:INS PREM SEC:PPD TRACE#:1", "LONE STAR FLEET INS"],
    ["VERIZON WIRELESS DES:PAYMENTS ID:000123 INDN:MADEUP HVAC LLC CO ID:1234567890 PPD", "VERIZON WIRELESS"],
    ["SQUARE INC DES:SQ260105 ID:T3XXXX INDN:MADEUP HVAC LLC CO ID:9424300002 CCD", "SQUARE"],
    ["CARD PURCHASE 01/05 SHELL OIL 57444 DALLAS TX CARD 4417", "SHELL OIL"],
    ["CHECKCARD 0105 SHELL OIL 57444 DALLAS TX 24431066005000001234567", "SHELL OIL"],
    ["PURCHASE AUTHORIZED ON 01/05 SHELL OIL 57444 DALLAS TX S386005123456789 CARD 4417", "SHELL OIL"],
    ["RECURRING PAYMENT AUTHORIZED ON 01/01 GOOGLE *GSUITE_MADEUPHV CC@GOOGLE.COM CA S615853897126503 CARD 4417", "GOOGLE GSUITE"],
    ["DEBIT CARD PURCHASE ACME HVAC SUPPLY #0412 GARLAND TX XXXX4417", "ACME HVAC SUPPLY"],
    ["POS Purchase CINTAS CORP #082 MESQUITE TX", "CINTAS"],
    ["SQ *JOES COFFEE DALLAS TX", "JOES COFFEE"],
    ["TST* PECAN LODGE DALLAS TX", "PECAN LODGE"],
    ["PAYPAL *MADEUPPARTS 4029357733 CA", "MADEUPPARTS"],
    ["AMAZON.COM*1A2B3C4D5 AMZN.COM/BILL WA", "AMAZON COM"],
    ["INTUIT *QBOOKS ONLINE CL.INTUIT.COM CA", "INTUIT"],
    ["JOHNSTONE SUPPLY FORT WORTH TX", "JOHNSTONE SUPPLY"],
    ["CHEVRON DALLAS TX", "CHEVRON"],
    ["ACME CO", "ACME"],
    ["AT&T BILL PAYMENT", "AT&T BILL PAYMENT"],
  ];
  for (const [d, key] of cases) assert.equal(bank.payeeOf(d).key, key, d);
  assert.equal(bank.payeeOf("SQUARE INC DES:SQ260105").name, "Square");
  assert.equal(bank.payeeOf("ACME HVAC SUPPLY #0412").name, "Acme HVAC Supply");
});

test("every run of 6 or more digits is masked to its last 4", () => {
  assert.equal(bank.maskDigits("ORIG ID:1800948598 TRACE#:028626060309282 CARD 4417"), "ORIG ID:****8598 TRACE#:****9282 CARD 4417");
  assert.equal(bank.maskDigits("REF 12345"), "REF 12345");
});

test("every checking-account shape reads the same 340 rows and finds the same money", () => {
  const all = CHECKING.map((f) => ({ f, r: read(f) }));
  for (const { f, r } of all) {
    assert.equal(r.rows.length, 340, f);
    assert.equal(r.first, "2026-01-01", f);
    assert.equal(r.last, "2026-06-30", f);
    const a = bank.analyseStatement(r);
    assert.equal(a.totals.inCents, 16636616, `${f}: money in`);
    assert.equal(a.totals.outCents, 14075960, `${f}: money out`);
    assert.equal(a.transfers.count, 12, `${f}: six transfers to savings and six card bills kept apart`);
    assert.equal(a.recurring.length, 10, `${f}: ${a.recurring.map((s) => s.payee).join(", ")}`);
    assert.equal(a.totals.recurringPerMonthCents, 1361850, f);
    assert.equal(a.totals.recurringPayrollPerMonthCents, 892667, `${f}: payroll every 2 weeks, 4,120.00 × 26 ÷ 12`);
    // the designed series
    const cintas = series(a, "CINTAS");
    assert.equal(cintas.cadence, "weekly");
    assert.equal(cintas.count, 26);
    assert.equal(cintas.perMonthCents, Math.round(3850 * 52 / 12));
    assert.equal(series(a, "GUSTO").cadence, "biweekly");
    for (const k of ["VERIZON", "OAKCLIFF", "FIELDPRO", "MADEUP AUTO", "GOOGLE", "INTUIT", "LONE STAR"]) assert.equal(series(a, k)?.cadence, "monthly", `${f}: ${k}`);
    assert.equal(series(a, "SHELL"), undefined, `${f}: fuel at irregular gaps is not recurring`);
    assert.equal(series(a, "ACME"), undefined, `${f}: parts at irregular gaps are not recurring`);
    // the two rises, by how much and since when
    assert.equal(a.rose.length, 2, f);
    const [ins, qb] = a.rose;
    assert.match(ins.key, /^LONE STAR FLEET INS/);
    assert.deepEqual([ins.fromCents, ins.toCents, ins.since, ins.perMonthCents], [61200, 66800, "2026-04-05", 5600]);
    assert.ok(Math.abs(ins.pct - 56 / 612) < 1e-9);
    assert.equal(qb.key, "INTUIT");
    assert.deepEqual([qb.fromCents, qb.toCents, qb.since, qb.perMonthCents], [9000, 9900, "2026-03-20", 900]);
    assert.equal(a.totals.rosePerMonthCents, 6500);
    // card processors: Square's monthly charge counted; its deposits and Stripe's beside it;
    // a coffee bought through Square and a purchase paid through PayPal are not card fees
    const sq = a.cardFees.processors.find((p) => p.name === "Square");
    assert.equal(sq.outCents, 36000, f);
    assert.equal(sq.outLines.length, 6);
    assert.equal(sq.inLines.length, 101);
    assert.equal(a.cardFees.processors.find((p) => p.name === "Stripe").outCents, 0);
    assert.equal(a.cardFees.outCents, 36000);
    assert.ok(!a.cardFees.processors.some((p) => p.name === "PayPal" && p.outCents));
    assert.ok(r.rows.filter((x) => x.key === "JOES COFFEE").every((x) => !x.processor), "SQ *JOES COFFEE is a purchase at Joe's");
    // the largest payees: payroll, then the parts house
    assert.match(a.payees[0].key, /^GUSTO/);
    assert.equal(a.payees[1].key, "ACME HVAC SUPPLY");
    assert.equal(a.payees[1].cents, 3211719);
    assert.ok(Math.abs(a.payees.reduce((s, p) => s + p.share, 0) - a.payees.reduce((s, p) => s + p.cents, 0) / a.totals.payeeOutCents) < 1e-9);
    // by month, adding up to the whole file
    assert.deepEqual(a.byMonth.map((m) => m.month), ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"]);
    assert.equal(a.byMonth.reduce((s, m) => s + m.inCents, 0), a.totals.inCents);
    assert.equal(a.byMonth.reduce((s, m) => s + m.outCents, 0), a.totals.outCents);
    assert.equal(a.byMonth.reduce((s, m) => s + m.count, 0), 340);
  }
});

test("each figure carries the file's own line numbers, and those lines hold its rows", () => {
  for (const f of FIXTURES) {
    const lines = raw(f).split(/\r?\n/);
    const r = read(f);
    const a = bank.analyseStatement(r);
    for (const row of r.rows) assert.ok(lines[row.line - 1].toUpperCase().includes(row.key.split(" ")[0]), `${f} line ${row.line}: ${row.key}`);
    for (const s of a.recurring) {
      assert.equal(s.lines.length, s.count, `${f}: ${s.payee}`);
      for (const n of s.lines) assert.equal(r.rows.find((x) => x.line === n)?.key, s.key);
    }
    for (const x of a.rose) assert.ok(x.lines.length >= 2, "the charge before the rise and the ones after");
    for (const p of a.payees) assert.equal(p.lines.length, p.count);
  }
});

test("columns are found whatever their names and order; an account or card number is never read", () => {
  const expect = {
    "MADE-UP-chase-checking.csv": { date: "Posting Date", amount: "Amount", skipped: ["Details", "Type", "Balance", "Check or Slip #"] },
    "MADE-UP-bank-of-america-checking.csv": { date: "Date", amount: "Amount", skipped: ["Running Bal."] },
    "MADE-UP-wells-fargo-checking.csv": { date: "column 1", amount: "column 2", description: "column 5", skipped: ["column 3", "column 4"] },
    "MADE-UP-credit-union-checking.csv": { date: "Transaction Date", amount: "Amount", indicator: "Credit Debit Indicator", skipped: ["Account Number", "Posting Date", "Type", "Balance"] },
    "MADE-UP-credit-union-parentheses.csv": { date: "Date", amount: "Amount", skipped: ["Member Number", "Balance"] },
    [CARD]: { date: "Transaction Date", debit: "Debit", credit: "Credit", skipped: ["Posted Date", "Card No.", "Category"] },
  };
  for (const [f, want] of Object.entries(expect)) {
    const r = read(f);
    for (const k of ["date", "amount", "debit", "credit", "indicator", "description"]) if (want[k]) assert.equal(r.columns[k], want[k], `${f}: ${k}`);
    assert.deepEqual(r.skipped, want.skipped, f);
    const kept = JSON.stringify(r.rows);
    for (const secret of ["000123456789", "1234567,", '"1234567"']) assert.ok(!kept.includes(secret), `${f}: ${secret} is not kept`);
    assert.ok(r.rows.every((x) => !/\d{6,}/.test(x.description)), `${f}: long digit runs are masked in what is kept`);
  }
  // an account-number column with no header is set aside by its values, never taken for the amount
  const headless = '"01/05/2026","1234567890","-45.20","SHELL OIL 57444 DALLAS TX"\n"01/09/2026","1234567890","-61.10","SHELL OIL 57444 DALLAS TX"\n"01/12/2026","1234567890","900.00","SQUARE INC SQ260112"\n';
  const h = bank.readStatement(headless);
  assert.equal(h.columns.amount, "column 3");
  assert.ok(h.skipped.includes("column 2"));
  assert.deepEqual(h.rows.map((x) => x.cents), [-4520, -6110, 90000]);
  // a header that names an account is skipped even when its values look like money
  const named = bank.readStatement("Acct,Date,Desc,Amount\n12.00,01/02/2026,A,-1.00\n13.00,01/03/2026,B,-2.00\n");
  assert.deepEqual(named.skipped, ["Acct"]);
  assert.equal(named.columns.amount, "Amount");
});

test("which way the money went: signed amounts, an indicator column, debit and credit columns, and a card's own sign", () => {
  const card = read(CARD);
  assert.equal(card.style, "split");
  const ca = bank.analyseStatement(card);
  assert.equal(ca.transfers.count, 6, "the card's six payments are kept apart");
  assert.equal(card.rows.find((x) => x.key === "ACME HVAC SUPPLY" && x.cents > 0).cents, 8410, "a return is money in");
  assert.deepEqual(ca.recurring.map((s) => s.key).sort(), ["CINTAS", "GOOGLE GSUITE", "INTUIT"]);
  assert.deepEqual(ca.rose.map((x) => [x.key, x.since]), [["INTUIT", "2026-03-20"]]);
  // a card export that lists charges above zero and the payment below: read as charges going out
  const amexLike = bank.readStatement("Date,Description,Amount\n01/02/2026,SHELL OIL 57444 DALLAS TX,45.20\n01/03/2026,ACME HVAC SUPPLY #0412,812.00\n01/04/2026,CINTAS CORP #082,38.50\n01/05/2026,VERIZON WIRELESS,189.43\n01/20/2026,AUTOPAY PAYMENT - THANK YOU,-1085.13\n");
  assert.deepEqual(amexLike.rows.map((x) => x.cents), [-4520, -81200, -3850, -18943, 108513]);
  assert.match(amexLike.notes[0], /read as money out/);
  // an indicator column with amounts all above zero
  const cu = read("MADE-UP-credit-union-checking.csv");
  assert.match(cu.notes[0], /Credit Debit Indicator/);
  assert.equal(cu.rows.filter((x) => x.cents < 0).length, read("MADE-UP-chase-checking.csv").rows.filter((x) => x.cents < 0).length);
});

test("a regular interval: one missed month is allowed in a longer series, and two charges must be near in amount", () => {
  const occ = (dates, cents = 1000) => dates.map((date) => ({ date, cents }));
  assert.equal(bank.cadenceOf(occ(["2026-01-15", "2026-02-15", "2026-04-15", "2026-05-15"])).id, "monthly");
  assert.equal(bank.cadenceOf(occ(["2026-01-15", "2026-04-15"])).id, "quarterly");
  assert.equal(bank.cadenceOf(occ(["2026-01-15", "2026-01-17", "2026-02-15"])), null);
  const two = bank.readStatement("Date,Description,Amount\n01/02/2026,SQ *JOES COFFEE,-4.50\n02/01/2026,SQ *JOES COFFEE,-11.25\n01/05/2026,VERIZON WIRELESS,-189.43\n02/05/2026,VERIZON WIRELESS,-189.43\n");
  assert.deepEqual(bank.analyseStatement(two).recurring.map((s) => s.key), ["VERIZON WIRELESS"]);
  // a subscription among one payee's other charges is still found
  const mixed = ["01/03", "01/09", "02/03", "02/21", "03/03", "03/15", "04/03"].map((d, i) => `${d}/2026,GOOGLE *ADS1234,-${i % 2 ? (100 + i * 37).toFixed(2) : "14.40"}`);
  const m = bank.analyseStatement(bank.readStatement(`Date,Description,Amount\n${mixed.join("\n")}\n`));
  assert.equal(m.recurring.length, 1);
  assert.equal(m.recurring[0].lastCents, 1440);
});

test("what may be uploaded: exactly Date, Description and Amount, digit runs masked, nothing else", () => {
  for (const f of FIXTURES) {
    const r = read(f);
    const out = bank.rewrite(r);
    const recs = bank.parseCsv(out, ",");
    const head = recs[0].cells;
    // one form whatever the bank's own was, debit and credit columns included: the form the server takes
    assert.equal(out.split("\n")[0], "Date,Description,Amount", f);
    assert.deepEqual(head, bank.REWRITE_HEADER, f);
    for (const rec of recs.slice(1)) assert.match(rec.cells[2], /^-?\d+\.\d{2}$/, `${f}: dollars and cents, money out below zero`);
    assert.equal(recs.length - 1, r.rows.length, `${f}: every row, once`);
    for (const rec of recs.slice(1)) {
      assert.equal(rec.cells.length, head.length);
      assert.doesNotMatch(rec.cells[1], /\d{6,}/, `${f}: "${rec.cells[1]}"`);
    }
    for (const secret of ["000123456789", "Account Number", "Member Number", "Card No.", "Balance", "Running Bal"]) {
      assert.ok(!out.includes(secret), `${f}: ${secret} is not in what is uploaded`);
    }
    if (f === "MADE-UP-credit-union-parentheses.csv") assert.ok(!/^1234567,/m.test(out));
    // the original's long numbers are gone, their last 4 kept
    if (f === "MADE-UP-chase-checking.csv") {
      assert.match(raw(f), /ORIG ID:\d{10}/);
      assert.match(out, /ORIG ID:\*\*\*\*\d{4} /);
      assert.doesNotMatch(out, /ORIG ID:\d/);
    }
    // read back, it is the same statement: the same rows, payees and findings
    const again = bank.readStatement(out);
    assert.deepEqual(again.rows.map((x) => [x.date, x.cents, x.key]), r.rows.map((x) => [x.date, x.cents, x.key]), f);
    const [a, b] = [bank.analyseStatement(r), bank.analyseStatement(again)];
    assert.deepEqual(b.totals, a.totals, f);
    assert.deepEqual(b.rose.map((x) => [x.key, x.since, x.perMonthCents]), a.rose.map((x) => [x.key, x.since, x.perMonthCents]));
  }
});

test("a file that is not a statement says so in a sentence", () => {
  assert.throws(() => bank.readStatement(""), /empty/);
  assert.throws(() => bank.readStatement("colour,size,weight\nred,4,hi\nblue,5,lo\n"), /No date and amount columns/);
  assert.throws(() => bank.readStatement("Date,Description,Amount\n01/02/2026,Beginning balance as of 01/02/2026,\n"), /no rows with both/);
});
