// The headings people write for a number are read, and one we can't place is asked about before a line is kept (docs/build/TOGETHER.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { numberAsked, numberLike, readCount, readOrders } from "./headings.js";
import { importBills } from "./bill_import.js";
import { importInvoices } from "./importer.js";

const sales = (h) => `Customer,${h},Invoice Date,Product,Qty,Amount\nAsh,5001,2026-05-04,Hinge,1,2.00\nBay,5002,2026-05-05,Hinge,2,4.00\n`;

test("an invoice's number is read under the names it goes by", () => {
  for (const h of ["Inv #", "Inv#", "Inv No", "Inv. No.", "Invoice Num", "Invoice Number", "Invoice#", "Doc #", "Doc No", "Number", "Ref"]) assert.deepEqual(importInvoices(sales(h)).rows.map((r) => r.invoice), ["5001", "5002"], h);
});

test("a supplier's bill the same, and an order sheet and a count under theirs", () => {
  for (const h of ["Bill #", "Invoice #", "Bill No", "Inv #", "Ref"]) assert.deepEqual(importBills(`Vendor,${h},Date,SKU,Description,Quantity,Cost,Total\nRidge,B-2,2026-05-04,H-1,Part,5,2.00,10.00\n`).rows.map((r) => r.bill), ["B-2"], h);
  for (const h of ["PO #", "PO#", "PO Num", "P.O. No.", "Order No.", "Purchase Order"]) {
    const got = readOrders(`${h},Supplier,Item Code,Description,Qty,Order Date,Received Date\nP-1,Keller,H-1,Part,5,2026-05-04,\n`);
    assert.deepEqual(got.rows.map((r) => [r.po, r.qty]), [["P-1", 5]], h);
    assert.ok(got.headings.some(([k, said]) => k === "po" && said === h), `${h}: said as their file says it`);
  }
  assert.deepEqual(readCount("SKU,Item Description,QOH,Date Counted\nH-1,Part 1,38,2026-06-08\n").rows.map((r) => [r.code, r.onHand, r.counted]), [["H-1", 38, "2026-06-08"]]);
});

test("a column that looks like the line's number is asked about, one that is somebody else's number is not", () => {
  const ask = (h, kind = "invoices") => numberAsked(sales(h), kind, importInvoices(sales(h)).headings);
  for (const h of ["Ticket", "Slip #", "SO Number"]) { const a = ask(h); assert.deepEqual([a?.also, a?.headings, a?.numbers], [{ invoice: h }, [h], true], h); }
  for (const h of ["GL Account", "Check #", "Customer No", "Zip"]) assert.equal(ask(h), null, h);
  assert.equal(ask("Inv #"), null, "read, so nothing to ask");
  assert.equal(numberLike("Notes", ["left at the gate", "call first"]), false);
  assert.equal(numberLike("Order Date", ["2026-05-04", "2026-05-05"]), false);
  assert.equal(numberLike("Freight", ["4.10", "5.25"]), false);
});
