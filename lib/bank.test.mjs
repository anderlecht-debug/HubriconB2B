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
import { importBills } from "./bill_import.js";
import { importEntered } from "./entered_import.js";
import { importInvoices } from "./importer.js";
import { importReceivables } from "./receivables_import.js";
import { importPurchaseOrders, importStockSheet } from "./stock.js";

const DIR = new URL("../scripts/fixtures/bank/", import.meta.url);
const FIXTURES = readdirSync(DIR).filter((f) => f.endsWith(".csv")).sort();
const raw = (f) => readFileSync(new URL(f, DIR), "utf8");
const read = (f) => bank.readStatement(raw(f));
const CHECKING = ["MADE-UP-chase-checking.csv", "MADE-UP-bank-of-america-checking.csv", "MADE-UP-wells-fargo-checking.csv",
  "MADE-UP-credit-union-checking.csv", "MADE-UP-credit-union-parentheses.csv"];
const CARD = "MADE-UP-capital-one-card.csv";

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

test("dates: MM/DD/YYYY, M/D/YY, YYYY-MM-DD, DD.MM.YYYY and a time after them; impossible days refused", () => {
  const cases = [["01/02/2026", "2026-01-02"], ["1/2/26", "2026-01-02"], ["2026-01-02", "2026-01-02"], ["2026/1/2", "2026-01-02"],
    ["12-31-2025", "2025-12-31"], ["2026-01-02 00:00:00", "2026-01-02"], ["2026-01-02T08:00:00Z", "2026-01-02"], ["02/29/2028", "2028-02-29"],
    ["31.01.2026", "2026-01-31"], ["1.2.26", "2026-02-01"]];
  for (const [v, want] of cases) assert.equal(bank.parseDate(v), want, v);
  for (const v of ["02/30/2026", "13/01/2026", "02/29/2026", "Jan 2", "", "20260102", "4417", "32.01.2026", "01.13.2026"]) assert.equal(bank.parseDate(v), null, v);
});

test("CSV: quoted delimiters, doubled quotes, a line break inside quotes, CRLF, a byte-order mark, tabs and semicolons", () => {
  const recs = bank.parseCsv('﻿Date,Description,Amount\r\n01/02/2026,"ACME, ""THE"" SUPPLY",-1.00\r\n01/03/2026,"TWO\nLINES",2.00\r\n\r\n01/04/2026,X,3.00');
  assert.deepEqual(recs.map((r) => r.cells), [["Date", "Description", "Amount"], ["01/02/2026", 'ACME, "THE" SUPPLY', "-1.00"],
    ["01/03/2026", "TWO\nLINES", "2.00"], ["01/04/2026", "X", "3.00"]]);
  assert.deepEqual(recs.map((r) => r.line), [1, 2, 3, 6], "each record keeps the line it starts on");
  assert.deepEqual(bank.parseCsv("Date\tDescription\tAmount\n01/02/2026\tA, B\t-1.00").map((r) => r.cells)[1], ["01/02/2026", "A, B", "-1.00"]);
  assert.deepEqual(bank.parseCsv("Date;Description;Amount\n01/02/2026;A;-1,00").map((r) => r.cells)[1], ["01/02/2026", "A", "-1,00"]);
});

test("CSV: a quote opens a quoted part only as the first thing in a cell, so an inch or a ditto never takes the lines after it along", () => {
  const cells = (text) => bank.parseCsv(text).map((r) => r.cells), ten = Array.from({ length: 10 }, (_, i) => [`G${i + 1}`, i === 3 ? 'Pipe 6" black' : "Elbow", String(i + 1)]);
  assert.deepEqual(cells(ten.map((r) => r.join("\t")).join("\n")), ten);
  assert.deepEqual(cells(ten.map((r) => r.join(",")).join("\n")), ten);
  assert.deepEqual(cells('A,B,C\n1,3/4" x 12",x\n2,"Clamp, 2""",y\n3, "a, b" ,z'), [["A", "B", "C"], ["1", '3/4" x 12"', "x"], ["2", 'Clamp, 2"', "y"], ["3", "a, b", "z"]]);
  // a ditto, a name that starts with a quote, and one never closed
  assert.deepEqual(cells('A\tB\tC\n1\tx\t2\n2\t"\t"\n3\t"Blue" pipe\t4\n4\t"odd\t5\n5\ty\t"\n6\tz\t7'), [["A", "B", "C"], ["1", "x", "2"], ["2", '"', '"'], ["3", '"Blue" pipe', "4"], ["4", '"odd', "5"], ["5", "y", '"'], ["6", "z", "7"]]);
  assert.deepEqual(cells('A,B\n"12 Main St, Suite 4\nChicago, IL",1\n"never closed,2\nlast,3'), [["A", "B"], ["12 Main St, Suite 4\nChicago, IL", "1"], ['"never closed', "2"], ["last", "3"]]);
  assert.deepEqual(bank.parseCsv('A,B\n"x\ny",1\nz,6"\nw,2').map((r) => r.line), [1, 2, 4, 5]);
  // the inches of a quote don't hide what separates the cells either
  assert.deepEqual(cells('Pipe 6" a;1\nPipe 8" b;2'), [['Pipe 6" a', "1"], ['Pipe 8" b', "2"]]);
});

test("every importer keeps the lines after one with an inch mark in it", () => {
  const ten = Array.from({ length: 10 }, (_, i) => i + 1), part = (i) => (i === 4 ? 'Pipe 6" black' : `Elbow ${i}`), day = (i) => `2026-03-${String(i).padStart(2, "0")}`;
  const file = (head, line) => [head, ...ten.map(line)].map((r) => r.join("\t")).join("\n"), all = (rows, what) => { assert.equal(rows.length, 10, what); assert.ok(rows.some((r) => JSON.stringify(r).includes('6\\" black')), what); };
  all(importInvoices(file(["Invoice No", "Invoice Date", "Customer", "Product", "Qty", "Amount"], (i) => [1000 + i, day(i), "Harlow Machine", part(i), i, `${i}.50`])).rows, "sales");
  all(importBills(file(["Supplier", "Bill date", "Product", "Qty", "Amount"], (i) => ["Corbin Steel", day(i), part(i), i, `${i}.50`])).rows, "bills");
  all(importStockSheet(file(["Product", "On hand", "Counted"], (i) => [part(i), i, day(i)])).rows, "a stock count");
  all(importPurchaseOrders(file(["PO No", "Supplier", "Product", "Qty", "Ordered", "Received"], (i) => [`P${i}`, "Corbin Steel", part(i), i, day(i), day(i)])).rows, "purchase orders");
  all(importEntered(file(["Customer", "Item", "Contract price", "Effective date"], (i) => ["Harlow Machine", part(i), "4.50", day(i)]), "agreed_price").rows, "agreed prices");
  assert.equal(importReceivables(file(["Invoice number", "Customer", "Memo", "Date", "Due date", "Amount"], (i) => [1000 + i, "Harlow Machine", part(i), day(i), day(i), `${i}.50`])).rows.length, 10, "what is owed");
  assert.equal(bank.readStatement(file(["Date", "Description", "Amount"], (i) => [day(i), part(i), `-${i}.50`])).rows.length, 10, "a bank statement");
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

test("a card number written in groups is masked too: 4-4-4-4, 4 4 4 4, with spaces or dashes, and Amex's 4-6-5", () => {
  const cases = [
    ["PAYMENT TO MADEUP SUPPLY 4111 1111 1111 1111", "PAYMENT TO MADEUP SUPPLY ****1111"],
    ["CARD 4111-1111-1111-1234 SHELL", "CARD ****1234 SHELL"],
    ["CARD 4111 - 1111 - 1111 - 1234", "CARD ****1234"],
    ["CARD 4111  1111  1111  1234 X", "CARD ****1234 X"],
    ["AMEX 3782 822463 10005", "AMEX ****0005"],
    ["4111111111111111", "****1111"],
  ];
  for (const [raw, want] of cases) assert.equal(bank.maskDigits(raw), want, raw);
  // what stays: short numbers, a card's last 4, a date, a phone number in its usual groups
  for (const keep of ["CARD 4417", "CHECKCARD 0105 SHELL OIL", "CALL 800-555-1234", "2026-01-05", "INV 1042 1043"]) assert.equal(bank.maskDigits(keep), keep, keep);
  for (const [raw] of cases) {
    assert.equal(bank.holdsLongNumber(raw), true, `${raw}: what the server refuses unmasked`);
    assert.equal(bank.holdsLongNumber(bank.maskDigits(raw)), false, `${raw}: masked, it passes`);
  }
});

// Made-up lines for each case the red team found (council/feynman-on-launch-v2.md, R17, R18, R25), in
// the plain Date,Description,Amount shape. Every payee, number and amount is invented.
const PROBE = (() => {
  const rows = [];
  const add = (iso, desc, amount) => rows.push(`${iso},"${desc}",${amount}`);
  const months = ["01", "02", "03", "04", "05", "06"];
  months.forEach((m, i) => {
    // Square: its deposits, its monthly plan (a fee line), its payroll every 2 weeks, its loan, once its hardware
    for (const d of ["04", "11", "18", "25"]) add(`2026-${m}-${d}`, `SQUARE INC DES:SQ26${m}${d} ID:T3XXXX INDN:MADEUP HVAC LLC CO ID:9424300002 CCD`, "1200.00");
    add(`2026-${m}-03`, "SQUARE INC DES:SUBSCR ID:148008015 INDN:MADEUP HVAC LLC CO ID:1100366534 PPD", "-60.00");
    add(`2026-${m}-02`, "SQUARE INC DES:PAYROLL ID:550012 INDN:MADEUP HVAC LLC CO ID:9424300002 CCD", `-${(4100 + i * 10).toFixed(2)}`);
    add(`2026-${m}-16`, "ORIG CO NAME:SQUARE PAYROLL ORIG ID:9424300002 DESC DATE:260116 CO ENTRY DESCR:PAYROLL SEC:CCD TRACE#:1", `-${(4200 + i * 10).toFixed(2)}`);
    add(`2026-${m}-20`, "SQUARE CAPITAL DES:LOAN PMT ID:771 INDN:MADEUP HVAC LLC CO ID:9424300009 CCD", "-900.00");
    if (i === 2) add(`2026-${m}-21`, "SQUARE INC DES:HARDWARE ID:772 INDN:MADEUP HVAC LLC CO ID:9424300002 CCD", "-299.00");
    // a processor's own fee line by another name
    add(`2026-${m}-28`, "STRIPE DES:STRIPE FEES ID:ST-881 INDN:MADEUP HVAC LLC CO ID:4270465600 CCD", "-25.00");
    // the electric bill moves with use; it held flat, then stepped, then held: still not a price that rose
    add(`2026-${m}-12`, "TXU ENERGY DES:PAYMENT ID:5521 INDN:MADEUP HVAC LLC CO ID:1752030003 PPD", i < 3 ? "-300.00" : "-360.00");
    // the water bill varies month to month
    add(`2026-${m}-14`, "CITY OF MADEUP DES:WATER BILL ID:88 INDN:MADEUP HVAC LLC CO ID:1752030004 PPD", `-${(95 + (i % 3) * 21.5).toFixed(2)}`);
    // field software: a fixed plan that stepped up and held
    add(`2026-${m}-08`, "FIELDPRO SOFTWARE 8885550100 CA", i < 3 ? "-169.00" : "-249.00");
    // fuel every week, the same amount by chance
    for (const d of ["06", "13", "20", "27"]) add(`2026-${m}-${d}`, "CARD PURCHASE SHELL OIL 57444 DALLAS TX CARD 4417", "-130.00");
    // a phone plan that stepped up once, at the last charge: not yet held
    add(`2026-${m}-05`, "VERIZON WIRELESS DES:PAYMENTS ID:000123", i < 5 ? "-189.43" : "-209.43");
  });
  // card numbers written out in a description, in groups
  add("2026-03-09", "PAYMENT TO MADEUP SUPPLY 4111 1111 1111 1111", "-410.00");
  add("2026-03-10", "REFUND CARD 4111-1111-1111-1234", "35.00");
  add("2026-03-11", "CARD 4111 - 1111 - 1111 - 9876 ACME HVAC SUPPLY", "-88.00");
  return `Date,Description,Amount\n${rows.join("\n")}\n`;
})();

test("a card number in groups is masked before it is shown and before it is sent (R25)", () => {
  const r = bank.readStatement(PROBE);
  const out = bank.rewrite(r);
  for (const x of r.rows) assert.equal(bank.holdsLongNumber(x.description), false, `shown: ${x.description}`);
  for (const rec of bank.parseCsv(out, ",").slice(1)) assert.equal(bank.holdsLongNumber(rec.cells[1]), false, `sent: ${rec.cells[1]}`);
  assert.doesNotMatch(out, /4111|1111 1111/, "no group of the card number but its last 4");
  assert.match(out, /PAYMENT TO MADEUP SUPPLY \*\*\*\*1111/);
  assert.match(out, /CARD \*\*\*\*9876 ACME HVAC SUPPLY/);
  for (const x of r.rows) assert.doesNotMatch(`${x.key} ${x.payee}`, /\d{4}/, `the payee is never the card number: ${x.payee}`);
  for (const f of FIXTURES) for (const x of read(f).rows) assert.equal(bank.holdsLongNumber(x.description), false, f);
});

test("every checking-account shape reads the same 340 rows", () => {
  for (const f of CHECKING) {
    const r = read(f);
    assert.equal(r.rows.length, 340, f);
    assert.equal(r.first, "2026-01-01", f);
    assert.equal(r.last, "2026-06-30", f);
  }
});

test("each row carries the file's own line number, and that line holds it", () => {
  for (const f of FIXTURES) {
    const lines = raw(f).split(/\r?\n/);
    for (const row of read(f).rows) assert.ok(lines[row.line - 1].toUpperCase().includes(row.key.split(" ")[0]), `${f} line ${row.line}: ${row.key}`);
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
  assert.equal(card.rows.filter((x) => x.transfer).length, 6, "the card's six payments are kept apart");
  assert.equal(card.rows.find((x) => x.key === "ACME HVAC SUPPLY" && x.cents > 0).cents, 8410, "a return is money in");
  // a card export that lists charges above zero and the payment below: read as charges going out
  const amexLike = bank.readStatement("Date,Description,Amount\n01/02/2026,SHELL OIL 57444 DALLAS TX,45.20\n01/03/2026,ACME HVAC SUPPLY #0412,812.00\n01/04/2026,CINTAS CORP #082,38.50\n01/05/2026,VERIZON WIRELESS,189.43\n01/20/2026,AUTOPAY PAYMENT - THANK YOU,-1085.13\n");
  assert.deepEqual(amexLike.rows.map((x) => x.cents), [-4520, -81200, -3850, -18943, 108513]);
  assert.match(amexLike.notes[0], /read as money out/);
  // an indicator column with amounts all above zero
  const cu = read("MADE-UP-credit-union-checking.csv");
  assert.match(cu.notes[0], /Credit Debit Indicator/);
  assert.equal(cu.rows.filter((x) => x.cents < 0).length, read("MADE-UP-chase-checking.csv").rows.filter((x) => x.cents < 0).length);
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
    // read back, it is the same statement: the same rows and payees
    const again = bank.readStatement(out);
    assert.deepEqual(again.rows.map((x) => [x.date, x.cents, x.key]), r.rows.map((x) => [x.date, x.cents, x.key]), f);
  }
});

test("a file that is not a statement says so in a sentence", () => {
  assert.throws(() => bank.readStatement(""), /empty/);
  assert.throws(() => bank.readStatement("colour,size,weight\nred,4,hi\nblue,5,lo\n"), /No date and amount columns/);
  assert.throws(() => bank.readStatement("Date,Description,Amount\n01/02/2026,Beginning balance as of 01/02/2026,\n"), /no rows with both/);
});

test("red team, 30 Nov: a wire is money out, a move to savings is kept apart, a card statement says so", () => {
  const lines = ["Date,Description,Amount"];
  for (const m of ["01", "02", "03"]) {
    lines.push(`2026-${m}-02,DEPOSIT,20000.00`, `2026-${m}-05,WIRE TRANSFER TO CARRIER ENTERPRISE,-1800.00`,
      `2026-${m}-06,ONLINE TRANSFER TO SAVINGS XXXX5678,-1000.00`, `2026-${m}-07,ZELLE TRANSFER TO JOE SMITH,-250.00`,
      `2026-${m}-08,BANKCARD 8076 MTHLY DISC ID:1,-412.00`, `2026-${m}-09,FIRST DATA MTHLY FEES,-35.00`,
      `2026-${m}-10,CLOVER MERCH FEES MONTHLY,-22.00`, `2026-${m}-11,SQUARE INC DES:SUBSCR ID:1,-60.00`,
      `2026-${m}-12,SQUARE INC DES:SQ26 ID:2,5000.00`, `2026-${m}-13,PAYPAL INST XFER,800.00`);
  }
  const r = bank.readStatement(`${lines.join("\n")}\n`);
  const by = (rx) => r.rows.filter((x) => rx.test(x.description));
  assert.ok(by(/WIRE TRANSFER TO CARRIER/).every((x) => !x.transfer), "a wire to a supplier is money out");
  assert.ok(by(/ZELLE/).every((x) => !x.transfer), "Zelle to a person is money out");
  assert.ok(by(/TRANSFER TO SAVINGS/).every((x) => x.transfer && !x.cardBill), "a move to his own savings is kept apart");
  for (const rx of [/MTHLY DISC/, /FIRST DATA MTHLY FEES/, /CLOVER MERCH FEES MONTHLY/]) {
    assert.ok(by(rx).every((x) => x.cardFee && !x.cardPlan), `${rx}: a per-sale fee, never a plan`);
  }
  assert.ok(by(/SUBSCR/).every((x) => x.cardFee && x.cardPlan), "Square's subscription is its plan");
  assert.equal(r.cardStatement, false);
  assert.equal(read("MADE-UP-capital-one-card.csv").cardStatement, true, "a card statement is named as one");
  // and a checking file paid mostly by Zelle and Intuit, with a debit-card column, is checking (red team, N1)
  const zelle = ["Date,Card Number,Description,Amount"];
  for (const m of ["01", "02", "03"]) {
    zelle.push(`2026-${m}-02,4417,Zelle Payment From John Doe,1200.00`, `2026-${m}-03,4417,Zelle Payment From Ann Lee,900.00`,
      `2026-${m}-04,4417,INTUIT PYMT SOLN DEP,3000.00`, `2026-${m}-05,4417,MOBILE PYMT DEPOSIT,500.00`, `2026-${m}-06,4417,ACME HVAC SUPPLY,-800.00`);
  }
  assert.equal(bank.readStatement(`${zelle.join("\n")}\n`).cardStatement, false);
});
