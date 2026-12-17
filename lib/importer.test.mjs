// The importer (docs/history/SPEC.md section 6, task 2): Henderson's invoice export in three shapes
// lands as the same contract rows, and a file without the four columns is asked for them by name.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { askFor, importInvoices, importPhotoCopy, invoicesCsv } from "./importer.js";

const { files } = build();
const accounting = files[`${PREFIX}invoice-lines.csv`];
const contract = (rows) => rows.map(({ who, when, what, cents }) => `${when}|${who}|${what}|${cents}`).sort();
const cell = (v) => (/[",]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const us = (iso) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const money = (cents) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

test("the accounting export lands as one contract row per invoice line, with its optional columns", () => {
  const got = importInvoices(accounting);
  assert.equal(got.ask, null);
  const lines = accounting.trim().split("\n").length - 1;
  assert.equal(got.rows.length, lines);
  const r = got.rows.find((x) => x.who === "Acme Foods");
  assert.ok(r.whoNo && r.invoice && r.code && r.qty && r.unitCents && r.due, "the optional columns come along");
});

test("the same lines as a plain spreadsheet, and as a report copied from a photo, are the same contract rows", () => {
  const rows = importInvoices(accounting).rows;
  // a plain spreadsheet: four columns, US dates, dollar signs
  const plain = ["Account,Date,Item,Sales", ...rows.map((r) => [cell(r.who), us(r.when), cell(r.what), cell(money(r.cents))].join(","))].join("\n");
  // a printed "sales by customer" report, copied out of a photo: the customer as a heading, a total under each
  const byWho = new Map();
  for (const r of rows) byWho.set(r.who, [...(byWho.get(r.who) ?? []), r]);
  const report = ["Henderson Supply", "Sales by Customer Detail", "", "Date,Product,Amount"];
  let grand = 0;
  for (const [who, rs] of byWho) {
    report.push(cell(who));
    for (const r of rs) { report.push([us(r.when), cell(r.what), (r.cents / 100).toFixed(2)].join(",")); grand += r.cents; }
    report.push(`Total for ${cell(who)},,${(rs.reduce((s, r) => s + r.cents, 0) / 100).toFixed(2)}`);
  }
  const want = contract(rows);
  assert.deepEqual(contract(importInvoices(plain).rows), want);
  const photo = importPhotoCopy(report.join("\n"), { printedTotal: (grand / 100).toFixed(2) });
  assert.equal(photo.ask, null);
  assert.deepEqual(contract(photo.rows), want);
  // a copy one line short does not tie, and is not used
  const short = importPhotoCopy(report.filter((_, i) => i !== 6).join("\n"), { printedTotal: (grand / 100).toFixed(2) });
  assert.equal(short.rows.length, 0);
  assert.match(short.ask, /short of the printed total/);
});

test("a file missing a column is asked for it by name, in one sentence", () => {
  assert.equal(importInvoices("Customer,Product,Amount\nAcme,Oil,10.00\n").ask, "I can't read this file yet. I need the invoice date on each line.");
  assert.equal(askFor(["who", "cents"]), "I can't read this file yet. I need the customer and the amount on each line.");
});

test("the whole export is read in well under ten seconds", () => {
  const t0 = performance.now();
  importInvoices(accounting);
  assert.ok(performance.now() - t0 < 10000);
});

// ── the export carried from /start into setup (invoicesCsv): the same rows, on the owner's own lines ──

test("contract rows written back out are read as the same rows, to the field and the line", () => {
  // the accounting export, with every optional column
  const rows = importInvoices(accounting).rows;
  const text = invoicesCsv(rows);
  assert.deepEqual(importInvoices(text).rows, rows);
  assert.equal(importInvoices(text).ask, null);
  assert.equal(text.split("\n")[0], "Customer,Customer No,Invoice No,Invoice Date,Product,Product Code,Qty,Unit Price,Amount,Due Date,Paid Date", "the contract's columns, by its own names");
  // a plain spreadsheet with four columns: no optional column is made up
  const plain = importInvoices(["Account,Date,Item,Sales", ...rows.slice(0, 400).map((r) => [cell(r.who), us(r.when), cell(r.what), cell(money(r.cents))].join(","))].join("\n")).rows;
  assert.equal(invoicesCsv(plain).split("\n")[0], "Customer,Invoice Date,Product,Amount");
  assert.deepEqual(importInvoices(invoicesCsv(plain)).rows, plain);
  // a report with headings, totals and blank lines: each row stays on the line of the owner's file it came from
  const byWho = new Map();
  for (const r of rows.slice(0, 300)) byWho.set(r.who, [...(byWho.get(r.who) ?? []), r]);
  const report = ["Henderson Supply", "Sales by Customer Detail", "", "Date,Product,Amount"];
  for (const [who, rs] of byWho) {
    report.push(cell(who));
    for (const r of rs) report.push([us(r.when), cell(r.what), (r.cents / 100).toFixed(2)].join(","));
    report.push(`Total for ${cell(who)},,${(rs.reduce((s, r) => s + r.cents, 0) / 100).toFixed(2)}`, "");
  }
  const sectioned = importInvoices(report.join("\n")).rows;
  assert.equal(sectioned.length, 300);
  assert.ok(sectioned.some((r, i) => i > 0 && Math.abs(r.line - sectioned[i - 1].line) > 1), "the lines have gaps, where the headings and totals were");
  const back = importInvoices(invoicesCsv(sectioned));
  assert.deepEqual(back.rows, sectioned);
  assert.deepEqual(back.notes, [], "nothing in the written file is a line left out");
});

test("written back out: the awkward values come through as they were", () => {
  const head = "Customer,Customer No,Invoice No,Invoice Date,Product,Product Code,Qty,Unit Price,Amount,Due Date,Paid Date";
  const lines = [
    `"Joe's ""Famous"" Diner, LLC",C-007,INV 00012,2026-01-05,"Fryer oil; 35 lb, ""clear""",OIL-35,2.5,39.99,99.98,2026-02-04,2026-01-30`,
    `Café Zoë | East,0042,0001,2026-01-06,Limes 200ct,LIME 200,1000,0.29,290.00,,`,
    `Blue Door,,,2026-01-06,Credit: returned case,,-1,-12.34,-12.34,,`,
    `Blue Door,,,2026-01-07,Delivery fee,,,,0.05,,`,
    `Big Box,,,2026-01-08,Pallet,,3,"1,234,567.89","3,703,703.67",,`,
  ];
  const rows = importInvoices([head, ...lines].join("\n")).rows;
  assert.equal(rows.length, 5);
  assert.equal(rows[0].who, `Joe's "Famous" Diner, LLC`);
  assert.equal(rows[1].whoNo, "0042", "a number with leading zeros stays the text it is");
  assert.deepEqual(rows.map((r) => r.cents), [9998, 29000, -1234, 5, 370370367]);
  const text = invoicesCsv(rows);
  assert.deepEqual(importInvoices(text).rows, rows);
  // and once more through: writing it out is the same file each time
  assert.equal(invoicesCsv(importInvoices(text).rows), text);
  // semicolons, tabs and bars inside a name never become the separator
  assert.deepEqual(importInvoices(invoicesCsv(importInvoices(`Customer;Date;Product;Amount\nA; B\tC | D;2026-01-05;x;1.00`.replace("A; B", `"A; B`).replace("| D", `| D"`)).rows)).rows.map((r) => r.who), ["A; B C | D"]);
});

test("rows that cannot be put back on their own lines are not written at all", () => {
  const rows = importInvoices(accounting).rows.slice(0, 5);
  assert.equal(invoicesCsv([]), null);
  assert.equal(invoicesCsv(null), null);
  assert.equal(invoicesCsv([{ ...rows[0], line: 1 }]), null, "line 1 is the header's");
  assert.equal(invoicesCsv([rows[0], { ...rows[1], line: rows[0].line }]), null, "two rows on one line");
  assert.equal(invoicesCsv([{ ...rows[0], line: undefined }]), null);
  assert.equal(invoicesCsv([{ ...rows[0], line: 2.5 }]), null);
  for (const bad of [{ who: "" }, { what: "" }, { when: "01/05/2026" }, { cents: 12.5 }, { cents: "12" }, { who: 7 }]) {
    assert.equal(invoicesCsv([{ ...rows[0], ...bad }]), null, JSON.stringify(bad));
  }
  // rows in any order go out in the file's order
  assert.equal(invoicesCsv([...rows].reverse()), invoicesCsv(rows));
});
