// The importer (docs/build/SPEC.md section 6, task 2): Henderson's invoice export in three shapes
// lands as the same contract rows, and a file without the four columns is asked for them by name.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { askFor, importInvoices, importPhotoCopy } from "./importer.js";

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
