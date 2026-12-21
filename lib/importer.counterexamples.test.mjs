// Counterexamples to the importer's hidden assumptions (2026-12-11): the owner's first file, as real
// distributors' software writes it, must land as the right rows, or be refused in one plain sentence that
// says what to send instead. Every file here is made up, inline. Each test names the assumption it breaks.
//   node --test lib/importer.counterexamples.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { importInvoices, MIXED_DATES, readQty } from "./importer.js";
import { firstRun } from "./firstrun.js";
import { readExport } from "./start.js";

const H = "Customer,Invoice Date,Product,Amount";
const core = (rows) => rows.map(({ who, when, what, cents }) => `${when}|${who}|${what}|${cents}`);
const iso = (d) => new Date(Date.UTC(2025, 0, 1) + d * 86400000).toISOString().slice(0, 10);
const us = (s) => `${s.slice(5, 7)}/${s.slice(8, 10)}/${s.slice(0, 4)}`;
const PLAIN = core(importInvoices(`${H}\nAcme,01/05/2026,"Oil, 35 lb",10.00\nBeta,01/06/2026,Salt,"1,234.50"\n`).rows);

test("file shape: a BOM, semicolons, tabs, CRLF with blank lines and a quoted newline read as the plain file", () => {
  const shapes = {
    bom: `﻿${H}\nAcme,01/05/2026,"Oil, 35 lb",10.00\nBeta,01/06/2026,Salt,"1,234.50"\n`,
    semicolon: `Customer;Invoice Date;Product;Amount\nAcme;01/05/2026;Oil, 35 lb;10.00\nBeta;01/06/2026;Salt;"1,234.50"\n`,
    tab: `Customer\tInvoice Date\tProduct\tAmount\nAcme\t01/05/2026\tOil, 35 lb\t10.00\nBeta\t01/06/2026\tSalt\t1,234.50\n`,
    crlf: `${H}\r\n\r\nAcme,01/05/2026,"Oil, 35 lb",10.00\r\n\r\nBeta,01/06/2026,Salt,"1,234.50"\r\n`,
    newline: `${H}\nAcme,01/05/2026,"Oil,\n35 lb",10.00\nBeta,01/06/2026,Salt,"1,234.50"\n`,
  };
  for (const [name, text] of Object.entries(shapes)) {
    const got = importInvoices(text);
    assert.equal(got.ask, null, name);
    assert.deepEqual(core(got.rows), PLAIN, name);
  }
});

test("dates: a day-first file is read day first on every line, never half dropped and half misdated", () => {
  // before: 13/01 was dropped as "a heading or a total" and 05/02 was read as May 2
  const got = importInvoices(`${H}\nAcme,13/01/2026,Oil,10.00\nAcme,05/02/2026,Oil,10.00\n`);
  assert.deepEqual(got.rows.map((r) => r.when), ["2026-01-13", "2026-02-05"]);
  assert.ok(got.notes.includes("Your dates were read day first (31/01/2026)."), "the owner is told how the dates were read");
  // the due and paid dates follow the same order as the invoice date
  const due = importInvoices(`Customer,Invoice Date,Product,Amount,Due Date\nAcme,13/01/2026,Oil,10.00,12/02/2026\n`);
  assert.equal(due.rows[0].due, "2026-02-12");
});

test("dates: day first and month first in one file are refused, in one sentence saying what to send", () => {
  const text = `${H}\nAcme,13/01/2026,Oil,10.00\nBeta,01/13/2026,Salt,5.00\n`;
  assert.equal(importInvoices(text).ask, MIXED_DATES);
  // and /start shows that sentence (with the four columns under it), not another reader's guess that the date column is missing
  assert.deepEqual(readExport("sales.csv", text), { error: MIXED_DATES, ask: MIXED_DATES });
});

test("dates: a file whose every date could be either way is read month first (the US way)", () => {
  assert.equal(importInvoices(`${H}\nAcme,05/02/2026,Oil,10.00\n`).rows[0].when, "2026-05-02");
});

test("dates: dotted dates are read day first, as European systems write them; Excel's day counts are refused, naming the column and the form to send", () => {
  // 2026-12-20: dotted dates were refused until a client's system wrote them (docs/build/ONTOLOGY.md, "The pipeline learns")
  assert.equal(importInvoices(`${H}\nAcme,13.01.2026,Oil,10.00\n`).rows[0].when, "2026-01-13");
  // before: "I need the invoice date and the amount", though both columns were there
  const ask = `I can't read the dates in your "Invoice Date" column: send them as 2026-01-31.`;
  for (const when of ["46027", "January fifth"]) {
    const text = `${H}\nAcme,${when},Oil,10.00\n`;
    assert.equal(importInvoices(text).ask, ask, when);
    assert.deepEqual(readExport("sales.csv", text), { error: ask, ask }, when);
  }
});

test("amounts: dollar signs, thousands, parentheses and minus signs are cents; a comma decimal is refused by name", () => {
  const got = importInvoices(`${H}\nAcme,01/05/2026,Oil,"$1,234.56"\nAcme,01/06/2026,Oil,(45.00)\nAcme,01/07/2026,Oil,-$3.00\n`);
  assert.deepEqual(got.rows.map((r) => r.cents), [123456, -4500, -300]);
  const euro = `${H}\nAcme,01/05/2026,Oil,"1.234,56"\n`;
  const ask = `I can't read the amounts in your "Amount" column: send them as 1234.56.`;
  assert.equal(importInvoices(euro).ask, ask);
  assert.deepEqual(readExport("sales.csv", euro), { error: ask, ask });
});

test("rows: a total row that carries a date and a product is not a customer", () => {
  const got = importInvoices(`${H}\nAcme,01/05/2026,Oil,10.00\nGrand Total,01/31/2026,All products,10.00\nTOTAL,01/31/2026,,10.00\n\n,,,\n`);
  assert.deepEqual(core(got.rows), ["2026-01-05|Acme|Oil|1000"]);
});

test("column names: QuickBooks, NetSuite and Acumatica headers (made up in their style)", () => {
  const cases = {
    quickbooks: ["Type,Date,Num,Memo/Description,Name,Product/Service,Qty,Sales Price,Amount,Balance", "Invoice,01/05/2026,1001,Fryer oil,Acme Foods,Oil:Fryer,2,5.00,10.00,10.00", "Acme Foods"],
    netsuite: ["Date,Document Number,Name,Item,Quantity,Amount", "1/5/2026,INV1001,Acme Foods,OIL-35,2,10.00", "Acme Foods"],
    netsuiteProject: ["Date,Document Number,Customer/Project,Item,Quantity,Amount", "1/5/2026,INV1001,Acme Foods,OIL-35,2,10.00", "Acme Foods"],
    acumatica: ["Customer,Customer Name,Reference Nbr.,Date,Inventory ID,Description,Quantity,Ext. Price", "C000123,Acme Foods,INV001,1/5/2026,OIL35,Fryer oil,2,10.00", "Acme Foods"],
  };
  for (const [name, [head, line, who]] of Object.entries(cases)) {
    const got = importInvoices(`${head}\n${line}\n`);
    assert.equal(got.ask, null, name);
    assert.equal(got.rows[0].who, who, `${name}: the account by its name, not its code, where both are there`);
    assert.equal(got.rows[0].cents, 1000, name);
  }
});

test("column names it does not know are refused by name, never guessed: a customer number alone, no amount, a ship date", () => {
  const ask = (head, line) => importInvoices(`${head}\n${line}\n`).ask;
  // Sage-style: the account only by its number
  assert.equal(ask("Customer ID,Date,Invoice/CM #,Item ID,Description,Qty,Amount", "ACME01,01/05/2026,1001,OIL35,Fryer oil,2,10.00"), "I can't read this file yet. I need the customer on each line.");
  // order lines: a quantity and a unit price, no line amount
  assert.equal(ask("Customer,Date,Product,Qty,Unit Price", "Acme,1/5/2026,Oil,3,5.25"), "I can't read this file yet. I need the amount on each line.");
  assert.equal(ask("Customer,Ship Date,Product,Amount", "Acme,1/5/2026,Oil,10"), "I can't read this file yet. I need the invoice date on each line.");
});

// a year of Acme every 14 days at $2,000 and Beta every 14 days at $500
const year = (acme) => {
  const lines = ["Customer,Customer No,Invoice Date,Invoice No,Product,Amount"];
  let n = 1000;
  for (let d = 0; d <= 350; d += 14) lines.push(`${acme(d)},${n++},Oil,2000.00`);
  for (let d = 3; d <= 350; d += 14) lines.push(`Beta Cafe,B-2,${us(iso(d))},${n++},Salt,500.00`);
  return lines.join("\n");
};

test("one customer spelled two ways is one account, so a live customer is never shown as lost", () => {
  // before: "Acme Foods Inc" stopped at the spelling change and was shown as lapsed, 184 days quiet
  const byName = importInvoices(year((d) => `${d < 180 ? "Acme Foods Inc" : '"ACME FOODS, INC."'},,${us(iso(d))}`));
  assert.ok(byName.notes.some((n) => /spelled two ways, each read as one account/.test(n)));
  const run = firstRun(byName.rows, { asOf: iso(352) });
  assert.equal(run.accounts, 2);
  assert.deepEqual(run.finds.filter((f) => f.kind === "lapsed"), []);
  // the same account number under two names is one account too
  const byNo = importInvoices(year((d) => `${d < 180 ? "Acme Foods" : "Acme Foods (Dallas)"},A-1,${us(iso(d))}`));
  assert.equal(firstRun(byNo.rows, { asOf: iso(352) }).accounts, 2);
});

test("a credit (a return) is not an order: it does not hide a lost account or stand as its last order", () => {
  const lines = ["Customer,Invoice Date,Invoice No,Product,Qty,Amount"];
  let n = 1;
  for (let d = 0; d <= 200; d += 14) lines.push(`Gamma,${us(iso(d))},${n++},Oil,10,1500.00`);
  lines.push(`Gamma,${us(iso(330))},CM-${n},Oil,-1,-150.00`);
  // before: shown as slipping, "its last order came 22 days ago", averaging $950 with the credit in it
  const run = firstRun(importInvoices(lines.join("\n")).rows, { asOf: iso(352) });
  assert.deepEqual(run.finds.map((f) => f.kind), ["lapsed"]);
  assert.match(run.finds[0].detail, /Nothing since Jul 16, 2025/);
});

test("a 30,000-line export is read and run in seconds", () => {
  const big = ["Customer,Invoice Date,Invoice No,Product,Qty,Unit Price,Amount"];
  for (let i = 0; i < 30000; i++) big.push(`Cust ${i % 300},${us(iso(i % 365))},${i},Item ${i % 500},2,"1,005.00","2,010.00"`);
  const t0 = performance.now();
  const got = importInvoices(big.join("\r\n"));
  const run = firstRun(got.rows);
  assert.equal(got.rows.length, 30000);
  assert.equal(run.accounts, 300);
  assert.ok(performance.now() - t0 < 5000);
});

// ── cleaned, and said (2026-12-21): what people and systems leave in the cells ──
test("an invoice that says its customer and day once: the lines under it are its own, and a sum, another invoice's line or a gap is not", () => {
  const got = importInvoices("Invoice No,Customer,Invoice Date,Product,Qty,Amount\n1,Acme,2026-01-05,Oil,1,10.00\n,,,Total Care cleaner,2,2.00\n1,,,Freight,,3.00\n,,,Subtotal,3,15.00\n2,Beta,2026-01-06,Oil,1,4.00\n3,,,Flour,1,5.00\n");
  assert.deepEqual(core(got.rows), ["2026-01-05|Acme|Oil|1000", "2026-01-05|Acme|Total Care cleaner|200", "2026-01-05|Acme|Freight|300", "2026-01-06|Beta|Oil|400"]);
  assert.equal(got.rows[1].invoice, "1");
  assert.ok(got.notes.some((n) => /^2 lines left the customer or the date blank/.test(n)), got.notes.join(" "));
  // with no invoice number to go by, a line with its own day but no customer is nobody's
  assert.equal(importInvoices(`${H}\nAcme,2026-01-05,Oil,10.00\n,2026-01-06,Salt,2.00\n`).rows.length, 1);
  // the sums at the foot of a report, straight under the last line or after a gap, are nobody's sales, and are counted
  for (const gap of ["", "\n"]) {
    const foot = importInvoices(`Customer,Invoice Date,Product,Qty,Amount\nAcme,2026-01-05,Oil,1,10.00\nBeta,2026-01-06,Salt,1,5.00\n${gap},,Net sales,,15.00\n,,Sales tax collected,,1.24\n,,Deposits,,3.00\n,,Sum,2,15.00\n${gap ? "" : "Beta,2026-01-06,Tea,1,1.00\n"},,Total units,3,15.00\n,,Total 2026,3,15.00\n,,Running balance,3,15.00\n,,All customers,3,15.00\n`);
    assert.deepEqual(core(foot.rows), ["2026-01-05|Acme|Oil|1000", "2026-01-06|Beta|Salt|500", ...(gap ? [] : ["2026-01-06|Beta|Tea|100"])]);
    assert.ok(foot.notes.includes("1 line with an amount but no date was left out."), foot.notes.join(" "));
  }
  // a lookup that failed in the workbook is not a blank: its line is nobody's
  assert.equal(importInvoices(`Customer,Invoice Date,Product,Qty,Amount\nAcme,2026-01-05,Oil,1,10.00\n#N/A,#N/A,Salt,1,500.00\n#REF!,2026-01-05,Salt,1,500.00\n`).rows.length, 1);
});

test("a customer called by a word JavaScript keeps for itself is a customer like any other", () => {
  assert.deepEqual(core(importInvoices(`${H}\n__proto__,2026-01-05,Oil,10.00\nconstructor,2026-01-05,Oil,1.00\n`).rows), ["2026-01-05|__proto__|Oil|1000", "2026-01-05|constructor|Oil|100"]);
});

test("a quantity it can't read is said, never dropped in silence", () => {
  const got = importInvoices("Customer,Invoice Date,Product,Qty,Amount\nAcme,2026-01-05,Oil,\"12,50\",10.00\nAcme,2026-01-06,Oil,2,10.00\n");
  assert.deepEqual(got.rows.map((r) => r.qty), [undefined, 2]);
  assert.ok(got.notes.includes("1 line has a quantity I can't read, and was read without it."), got.notes.join(" "));
});

test("a heading the owner picks is found however its spaces were kept", () => {
  assert.equal(importInvoices("Sold to  party,Date,Item,Amount\nAcme,2026-01-05,Oil,10.00\n", { picks: { who: "Sold to party" } }).rows[0].who, "Acme");
});

test("a system's word for nothing is never a customer or a product, and the lines left out are counted", () => {
  const got = importInvoices(`${H}\nAcme,2026-01-05,Oil,10.00\nN/A,2026-01-05,Oil,1.00\nAcme,2026-01-05,#N/A,1.00\nNULL,2026-01-05,Oil,1.00\n-,2026-01-05,Oil,1.00\n`);
  assert.deepEqual(core(got.rows), ["2026-01-05|Acme|Oil|1000"]);
  assert.ok(got.notes.includes("4 lines with an amount but no customer or no product were left out."), got.notes.join(" "));
});

test("a count is read with its unit, its commas and its credit sign; words are not a count", () => {
  for (const [said, want] of [["1e3", 1000], ["+5", 5], ["12.", 12], ["12", 12], ["12 EA", 12], ["1,200 lbs.", 1200], ["(3)", -3], ["3-", -3], ["-2.5", -2.5], [".5", 0.5], ["0", 0], ["12x4", null], ["case", null], ["", null], ["1,20", null]]) assert.equal(readQty(said), want, said);
});
