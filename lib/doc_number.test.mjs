// A heading only suggests the number of an invoice or a bill, the values decide, and a line that may be another's correction
// is asked about before it is counted beside it (docs/build/TOGETHER.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { importBills } from "./bill_import.js";
import { addFile, fixesIn, takeOut, unsureAsk } from "./file_history.js";
import { numberAsked, numberSay, readOrders } from "./headings.js";
import { importInvoices, invoicesCsv } from "./importer.js";

const MONTHS = ["01", "02", "03", "04", "05", "06"];
const sales = (h, no, more = "") => [`Customer,${h},Invoice Date,Product,Qty,Amount${more && ",Ticket"}`, ...MONTHS.flatMap((m, i) => [`Ash Mill,${no(i, 0)},2026-${m}-03,Hinge,1,${(i + 2) * 100}${more && `,T-${i}1`}`, `Bay Works,${no(i, 1)},2026-${m}-04,Hinge,2,4.00${more && `,T-${i}2`}`])].join("\n");
const seen = (h, no) => { const r = importInvoices(sales(h, no)); return [r.rows.length, r.rows.filter((x) => x.invoice).length, r.number?.[0].why ?? null]; };
const REP = (_, w) => ["KM", "LT"][w];

test("a weak heading over what is no document number is not taken, and what was seen is said", () => {
  for (const h of ["Ref", "Reference", "Number", "Doc", "Inv", "No", "Num", "Ref #"]) assert.deepEqual(seen(h, REP), [12, 0, "KM stands on 6 different days"], h);
  assert.deepEqual(seen("Number", (_, w) => `(555) 555-010${w}`), [12, 0, "(555) 555-0100 looks like a phone number"]);
  assert.equal(seen("Ref", (i) => `90${i}`)[2], "900 stands on 2 different days");
  assert.equal(importInvoices("Customer,Ref,Invoice Date,Product,Qty,Amount\nAsh,900,2026-05-04,Hinge,1,2\nBay,900,2026-05-04,Hinge,1,2\n").number[0].why, "900 stands for 2 different customers, Ash and Bay");
  assert.equal(seen("Doc", (i, w) => `${"ABCDEF"[i]}${"XY"[w]}`)[2], "AX has no figure in it");
  assert.equal(seen("Ref", (i, w) => `2026-0${i + 1}-1${w}`)[2], "2026-01-10 looks like a date");
  assert.equal(seen("No", (i, w) => i * 2 + w + 1)[2], "it only counts the lines, 1, 2, 3");
  assert.equal(importInvoices("Customer,Number,Invoice Date,Product,SKU,Amount\nAsh,H-1,2026-05-04,Hinge,H-1,2\nBay,H-2,2026-05-04,Pin,H-2,2\n").number[0].why, "H-1 is the item's own code");
});

test("one that behaves like a number is taken with no question, and a clear heading beside a weak one wins", () => {
  for (const h of ["Ref", "Reference", "Number", "Doc", "Inv", "No", "Num"]) assert.deepEqual(seen(h, (i, w) => `INV-${500 + i * 2 + w}`), [12, 12, null], h);
  const both = importInvoices("Ref,Customer,Invoice #,Invoice Date,Product,Amount\nKM,Ash,501,2026-05-04,Hinge,2\nKM,Bay,502,2026-05-05,Hinge,2\n");
  assert.deepEqual([both.rows.map((r) => r.invoice), both.number], [["501", "502"], undefined]);
  // the next weak heading is looked at where the first does not hold
  assert.deepEqual(importInvoices("Number,Customer,Ref,Invoice Date,Product,Amount\nKM,Ash,501,2026-05-04,Hinge,2\nKM,Bay,502,2026-05-05,Hinge,2\n").rows.map((r) => r.invoice), ["501", "502"]);
  // a name another client taught is no surer than one of ours; the owner's own answer is taken with no question, and a word
  // with no figure in it is still no number
  assert.equal(importInvoices(sales("Slip", REP), { names: { invoice: ["slip"] } }).number[0].heading, "Slip");
  const own = importInvoices(sales("Ref", (i, w) => (w ? `90${i}` : "KM")), { picks: { invoice: "Ref" } });
  assert.deepEqual([own.number, own.rows[0].invoice, own.rows[1].invoice], [undefined, undefined, "900"]);
  // and what they said before of a heading holds: taken, or left with no question, and what stood there kept beside the line
  const is = importInvoices(sales("Ref", (i) => `90${i}`), { said: { ref: true } }), not = importInvoices(sales("Ref", (i, w) => `9${i}${w}`), { said: { ref: false } });
  assert.deepEqual([is.number, is.rows[1].invoice, not.number, not.rows[1].invoice, not.rows[1].marked], [undefined, "900", undefined, undefined, { under: "Ref", no: "901" }]);
  // an export read on /start goes on to setup under its own heading, so it is judged there again
  assert.match(invoicesCsv(not.rows), /^Customer,Ref,Invoice Date/);
  // a cell that says there is none gives no number
  assert.deepEqual(importInvoices("Customer,Invoice #,Invoice Date,Product,Amount\nAsh,N/A,2026-05-04,Hinge,2\nBay,502,2026-05-05,Hinge,2\n").rows.map((r) => r.invoice), [undefined, "502"]);
});

test("bills by the same rule: a supplier's own invoice number is the bill's, on bills alone", () => {
  const bill = (h, a, b) => importBills(`Vendor,${h},Date,Description,Quantity,Cost,Total\nKeller,${a},2026-05-04,Part,10,2.00,20.00\nKeller,${b},2026-05-05,Pin,5,3.00,15.00\n`);
  for (const h of ["Vendor Inv #", "Vendor Ref", "Supplier Inv No", "Vendor Bill No.", "Supplier's Invoice No", "Vendor Invoice", "Vendor Doc #"]) assert.deepEqual(bill(h, "V-81", "V-82").rows.map((r) => r.bill), ["V-81", "V-82"], h);
  for (const h of ["Ref", "Vendor Ref", "Doc"]) { const r = bill(h, "KM", "KM"); assert.deepEqual([r.rows.length, r.rows.some((x) => x.bill), r.number[0].why], [2, false, "KM stands on 2 different days"], h); }
  assert.equal(importInvoices(sales("Vendor Inv #", (i, w) => `V${i}${w}`)).rows[0].invoice, undefined, "on sales it is somebody else's number");
  // suppliers count their own bills, so a number or two that two of them share says nothing against the column
  const many = importBills(["Vendor,Num,Date,Description,Total", ...Array.from({ length: 24 }, (_, i) => `V${"ABCD"[i % 4]} Supply,${i === 7 ? 1002 : 1000 + i},2026-05-${10 + i % 19},Part,5.00`)].join("\n"));
  assert.deepEqual([many.rows.filter((r) => r.bill).length, many.number], [24, undefined]);
  // a report of purchases, read by the invoice reader
  const report = importInvoices("Type,Date,Vendor Inv #,Name,Item,Qty,Amount\nBill,2026-05-04,V-81,Keller,Part,10,20.00\nBill,2026-05-05,V-82,Keller,Pin,5,15.00\n");
  assert.deepEqual(report.bought.map((r) => r.invoice), ["V-81", "V-82"]);
  const orders = readOrders("Ref,Supplier,Item Code,Description,Qty,Order Date,Received Date\nKM,Keller,H-1,Part,5,2026-05-04,\nKM,Keller,H-1,Part,5,2026-05-09,\n");
  assert.deepEqual([orders.rows.map((r) => r.po), orders.number[0].why], [[null, null], "KM stands on 2 different days"]);
});

test("the question shows the column that was left, never already chosen, and one that fits beside it", () => {
  const ask = (text) => { const r = importInvoices(text); return numberAsked(text, "invoices", r.headings, { whys: Object.fromEntries((r.number ?? []).map((n) => [n.heading.toLowerCase(), n.why])) }); };
  const one = ask(sales("Ref", REP));
  assert.deepEqual([one.also, one.headings, one.numbers], [{ invoice: "" }, ["Ref"], true]);
  assert.match(numberSay("invoices", one), /^I did not take Ref for the invoice number: under Ref, KM stands on 6 different days\./);
  const two = ask(sales("Ref", REP, "t"));
  assert.deepEqual([two.also, two.headings], [{ invoice: "Ticket" }, ["Ref", "Ticket"]]);
  assert.match(numberSay("invoices", two), /under Ref, KM stands on 6 different days\. Ticket looks like it could be one, so it is chosen\./);
});

test("an invoice's total on every line is still caught under a weak heading", () => {
  const rows = Array.from({ length: 6 }, (_, i) => [`Ash,${900 + i},2026-05-0${i + 1},Hinge,${500 + i}`, `Ash,${900 + i},2026-05-0${i + 1},Pin,${500 + i}`]).flat();
  assert.match(importInvoices(["Customer,Num,Invoice Date,Product,Total", ...rows].join("\n")).ask ?? "", /holds each invoice's total/);
});

test("a line with no number that may correct one already here is asked about, and counted as they say", () => {
  const bills = (...l) => importBills(["Vendor,Date,Description,Total", ...l].join("\n")).rows, file = (name, rows) => ({ kind: "bills", name, rows });
  const had = addFile(null, file("a.csv", bills("Plover,2026-05-25,Foam,450.00", "Keller,2026-05-26,Pin,350.00"))), next = file("b.csv", bills("Plover,2026-05-25,Foam,500.00", "Keller,2026-05-26,Pin,350.00"));
  const cents = (r) => r.rows.map((x) => x.cents).sort(), asked = addFile(had, next);
  assert.deepEqual(asked.did.unsure.map((u) => [u.line, u.who, u.wasCents, u.cents]), [[2, "PLOVER", 45000, 50000]]);
  const q = unsureAsk(asked.did.unsure);
  assert.equal(q.fixes[0].said, "PLOVER, Foam: you had $450.00 on May 25, 2026. This file says $500.00. Same one, or two?");
  const yes = addFile(had, next, fixesIn({ fix_2: "yes" })), no = addFile(had, next, fixesIn({ fix_2: "no", fix_x: "yes" }));
  assert.deepEqual([cents(yes), yes.did.changed, yes.did.unsure], [[35000, 50000], 1, undefined]);
  assert.deepEqual([cents(no), no.did.added, no.did.unsure], [[35000, 45000, 50000], 1, undefined]);
  assert.deepEqual(takeOut(yes.rows).map((r) => r.cents).sort(), [35000, 45000], "taken out, the old figure is back");
  // no question: the same file again, days past the last file, another item, and lines that carry their own numbers
  for (const l of [["Plover,2026-05-25,Foam,450.00"], ["Plover,2026-06-01,Foam,500.00"], ["Plover,2026-05-25,Tape,12.00", "Plover,2026-05-25,Foam,450.00"]]) assert.equal(addFile(had, file("c.csv", bills(...l))).did.unsure, undefined, l[0]);
  const many = (c) => bills(...Array.from({ length: 14 }, (_, i) => `Plover,2026-05-${10 + i},Item ${"ABCDEFGHIJKLMN"[i]},${c + i}.00`)), all = addFile(file("a.csv", many(100)), file("b.csv", many(200)));
  assert.deepEqual([all.did.unsure.length, unsureAsk(all.did.unsure).fixes.map((f) => f.line)], [14, Array.from({ length: 14 }, (_, i) => i + 2)], "every line is shown, each with its own answer");
  const each = Object.fromEntries(all.did.unsure.map((u, i) => [`fix_${u.line}`, i < 10 ? "yes" : "no"]));
  assert.equal(addFile(file("a.csv", many(100)), file("b.csv", many(200)), fixesIn(each)).rows.length, 18, "ten corrections and four more orders");
  assert.equal(addFile(file("a.csv", many(100)), file("b.csv", many(200)), fixesIn({ fix_all: "yes" })).rows.length, 14);
});
