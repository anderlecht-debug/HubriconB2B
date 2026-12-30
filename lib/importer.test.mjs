// The importer (docs/history/SPEC.md section 6, task 2): Henderson's invoice export in three shapes
// lands as the same contract rows, and a file without the four columns is asked for them by name.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { askFor, importInvoices, invoicesCsv } from "./importer.js";
import { importPhotoCopy } from "./photo_import.js";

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

// The pipeline round (docs/build/ONTOLOGY.md, "The pipeline, measured"): what real exports do to a file.
import { businessKey } from "./importer.js";
import { importBills } from "./bill_import.js";

test("one business whatever its case, punctuation, ampersand or legal suffix", () => {
  const k = businessKey("Harlow Machine");
  for (const n of ["HARLOW MACHINE", "Harlow Machine, Inc.", "Harlow Machine LLC", "harlow machine co", "The Harlow Machine Company"]) assert.equal(businessKey(n), k, n);
  assert.equal(businessKey("Reyes & Sons"), businessKey("Reyes and Sons Ltd"));
  assert.notEqual(businessKey("Harlow Machine"), businessKey("Harlow Tool"));
  assert.equal(businessKey("Co"), "co", "a suffix alone is still a name");
});

test("Xero's sales export is read with no question asked", () => {
  const xero = ["ContactName,InvoiceNumber,InvoiceDate,InventoryItemCode,Description,Quantity,UnitAmount,LineAmount",
    "Harlow Machine,INV-1,2026-03-02,BX-100,\"Hex bolt, grade 8\",2,10.00,20.00"].join("\n");
  const got = importInvoices(xero);
  assert.equal(got.ask, null);
  assert.deepEqual({ ...got.rows[0], line: undefined }, { line: undefined, who: "Harlow Machine", when: "2026-03-02", what: "Hex bolt, grade 8", cents: 2000, invoice: "INV-1", code: "BX-100", qty: 2, unitCents: 1000 });
});

test("QuickBooks' product written as \"CODE words\" beside its words: the first part is the code", () => {
  const qbo = ["Date,Num,Customer,Product/Service,Memo/Description,Qty,Amount",
    "03/02/2026,1001,Harlow Machine,BX-100 Hex bolt grade 8,Hex bolt grade 8,2,20.00",
    "03/02/2026,1001,Harlow Machine,Freight,Freight,1,5.00"].join("\n");
  const got = importInvoices(qbo);
  assert.equal(got.rows[0].code, "BX-100");
  assert.equal(got.rows[0].what, "Hex bolt grade 8");
  assert.equal(got.rows[1].code, undefined, "a product with no code part keeps its name");
});

test("the code under Item and the name under Memo: the item goes by its name, and a memo that is a note is never one", () => {
  const file = (items) => ["Date,Num,Customer,Item,Memo/Description,Qty,Amount", ...items.map(([code, memo], i) => `03/0${1 + (i % 9)}/2026,${1001 + i},Harlow Machine,${code},"${memo}",2,20.00`)].join("\n");
  const got = importInvoices(file([["EPX-55", "Epoxy primer, grey, 55 gal drum"], ["ALK-5G", "Alkyd enamel, 5 gal pail"], ["THN-5G", "Reducer, 5 gal pail"], ["RAG25", "Shop rags"], ["CLR-5G", "Clear sealer"], ["EPX-55", "Epoxy primer, grey, 55 gal drum"], ["Freight", "UPS ground"]])).rows;
  assert.deepEqual(got.map((r) => [r.code, r.what]).slice(0, 2), [["EPX-55", "Epoxy primer, grey, 55 gal drum"], ["ALK-5G", "Alkyd enamel, 5 gal pail"]]);
  assert.deepEqual([got.at(-1).code, got.at(-1).what], [undefined, "Freight"]);
  const notes = importInvoices(file([["EPX-55", "rush, call first"], ["ALK-5G", "for the Dayton job"], ["EPX-55", "leave at the dock"], ["ALK-5G", "replaces last week's"]])).rows;
  assert.deepEqual(notes.map((r) => r.what), ["EPX-55", "ALK-5G", "EPX-55", "ALK-5G"]);
  const names = importInvoices(file([["Epoxy primer", "grey, for the tanks"], ["Clear sealer", "gloss"]])).rows;
  assert.deepEqual(names.map((r) => r.what), ["Epoxy primer", "Clear sealer"]);
  const alike = importInvoices(file([["GLV-S", "Gloves"], ["GLV-L", "Gloves"], ["RAG25", "Shop rags"]])).rows;
  assert.deepEqual(alike.map((r) => r.what), ["GLV-S", "GLV-L", "RAG25"], "two sizes said the same way stay two items");
  // a word added after the name on a few lines ("- returned") is no other name, under either heading
  const back = [["EPX-55", "Epoxy primer"], ["ALK-5G", "Alkyd enamel"], ["EPX-55", "Epoxy primer - returned"], ["ALK-5G", "Alkyd enamel - returned"], ["RAG25", "Shop rags"]];
  for (const text of [file(back), file(back).replace("Memo/Description", "Memo"), file(back).replace("Memo/Description", "Description")]) assert.deepEqual([...new Set(importInvoices(text).rows.map((r) => r.code))], ["EPX-55", "ALK-5G", "RAG25"], text.slice(0, 50));
});

test("an invoice exported twice is read once; two of the same line on one invoice stay", () => {
  const head = "Invoice No,Invoice Date,Customer,Product,Amount";
  const inv = ["A1,2026-03-02,Harlow Machine,Bolt,10.00", "A1,2026-03-02,Harlow Machine,Nut,4.00"];
  const got = importInvoices([head, ...inv, "A2,2026-03-03,Ashby Tank,Bolt,10.00", "A2,2026-03-03,Ashby Tank,Bolt,10.00", ...inv].join("\n"));
  assert.equal(got.rows.length, 4);
  assert.equal(got.rows.reduce((s, r) => s + r.cents, 0), 3400);
  assert.ok(got.notes.some((n) => /2 lines came twice/.test(n)), got.notes.join(" "));
  const pasted = importInvoices([head, ...inv, ...inv].join("\n"));
  assert.equal(pasted.rows.length, 2, "pasted straight after itself");
});

test("a supplier typed two ways on its bills is one supplier, its commonest spelling", () => {
  const got = importBills(["Supplier,Date,Description,Amount", "NORDEN FASTENER,2026-03-01,Bolt,10", "Norden Fastener Co.,2026-03-02,Bolt,10", "NORDEN FASTENER,2026-03-03,Bolt,10"].join("\n"));
  assert.deepEqual([...new Set(got.rows.map((r) => r.supplier))], ["NORDEN FASTENER"]);
});

test("one name ending in two kinds of company is two companies until the owner says so; in one, or none, it is one", () => {
  const read = (...names) => [...new Set(importInvoices(["Invoice No,Invoice Date,Customer,Product,Amount", ...names.map((n, i) => `A${i},2026-03-0${i + 1},${n},Bolt,10.00`)].join("\n")).rows.map((r) => r.who))];
  assert.deepEqual(read("Harper Fabrication Co", "HARPER FABRICATION INC."), ["Harper Fabrication Co", "HARPER FABRICATION INC."]);
  assert.deepEqual(read("Harper Fabrication Co", "Harper Fabrication", "Harper Fabrication Inc"), ["Harper Fabrication Co", "Harper Fabrication", "Harper Fabrication Inc"], "one with neither could be either");
  for (const [a, b] of [["Harper Fabrication Co", "HARPER FABRICATION CO."], ["Harper Fabrication Co", "Harper Fabrication Company"], ["Harper Fabrication", "Harper Fabrication Inc."], ["Harper Fabrication, Inc.", "HARPER FABRICATION INCORPORATED"]]) assert.equal(read(a, b).length, 1, `${a} and ${b}`);
  const bills = importBills(["Supplier,Date,Description,Amount", "Norden Co,2026-03-01,Bolt,10", "Norden LLC,2026-03-02,Bolt,10"].join("\n"));
  assert.equal(new Set(bills.rows.map((r) => r.supplier)).size, 2);
});

test("a file's columns that nothing was read from are kept by name", () => {
  const got = importInvoices("Invoice No,Invoice Date,Customer,Product,Amount,Sales Rep,,Freight\nA1,2026-03-02,Harlow Machine,Bolt,10.00,Kim,,4");
  assert.deepEqual(got.headings.filter(([k]) => !k), [["", "Sales Rep"], ["", "Freight"]]);
});

test("customers whose names have no Latin letters stay apart, and two spellings of one are still one", () => {
  const got = importInvoices(["Customer,Invoice No,Invoice Date,Product,Amount", ...["Север", "Юг", "東京商店", "大阪商店", "Север Ltd", "***", "+++", "Café Noir", "CAFE NOIR Inc."].map((n, i) => `${n},${i + 1},2026-05-0${i + 1},Peg,1.00`)].join("\n"));
  assert.equal(new Set(got.rows.map((r) => r.who)).size, 7);
  assert.equal(got.rows[4].who, got.rows[0].who, "the same name with Ltd on it");
  assert.equal(got.rows[8].who, got.rows[7].who, "and one with and without its accent");
});

test("an Item written as its code, with a Description beside it, is the code and the name, on sales and on bills; a name stays a name", () => {
  const sales = (rows) => importInvoices(["Customer,Invoice Date,Item,Description,Amount", ...rows.map((r) => `Ash,2026-05-04,${r},10.00`)].join("\n")).rows.map((r) => [r.code, r.what]);
  assert.deepEqual(sales(["H-1,Brass hinge", "4410,Bolt M8", "BRKT,Bracket", "H-1,Brass hinge"]), [["H-1", "Brass hinge"], ["4410", "Bolt M8"], ["BRKT", "Bracket"], ["H-1", "Brass hinge"]]);
  assert.deepEqual(sales(["H-1,Brass hinge", "4410,"]), [[undefined, "H-1"], [undefined, "4410"]], "half with no name beside them say nothing");
  assert.deepEqual(sales(["Hinge,for the Oak St job", "Bolt,rush"]), [[undefined, "Hinge"], [undefined, "Bolt"]]);
  assert.deepEqual(sales(["H-1,for the Oak St job", "H-1,rush", "H-1,second try"]), [[undefined, "H-1"], [undefined, "H-1"], [undefined, "H-1"]], "a note on each line is no name");
  const bills = importBills("Supplier,Bill Date,Item,Description,Amount\nNorden,2026-05-04,RM-1,Steel bar,10.00\nNorden,2026-05-05,RM-2,Steel plate,20.00\n").rows;
  assert.deepEqual(bills.map((r) => [r.code, r.what]), [["RM-1", "Steel bar"], ["RM-2", "Steel plate"]]);
});

test("a paid date left blank is the line above's only where the line leaves out who or when too: else it is that line's own", () => {
  const paid = (...ls) => importInvoices(["Customer,Ref,Invoice Date,Paid Date,Product,Amount", ...ls].join("\n")).rows.map((r) => r.paid ?? null);
  assert.deepEqual(paid("Cole Fab,R1,2026-03-11,2026-03-14,Nut,10.00", "Ash Mill,R1,2026-03-16,,Bolt,100.00"), ["2026-03-14", null]);
  assert.deepEqual(paid("Cole Fab,R1,2026-03-11,2026-03-14,Nut,10.00", "Cole Fab,R1,2026-03-16,,Bolt,100.00"), ["2026-03-14", null]);
  assert.deepEqual(paid("Cole Fab,R1,2026-03-11,2026-03-14,Nut,10.00", ",R1,,,Pin,5.00"), ["2026-03-14", "2026-03-14"]);
  assert.deepEqual(paid("Cole Fab,R1,2026-03-11,2026-03-14,Nut,10.00", "Cole Fab,R1,2026-03-11,,Bolt,100.00"), ["2026-03-14", null], "two sales under a customer's own number");
});
