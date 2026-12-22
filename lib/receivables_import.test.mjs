// What the customers owe (lib/receivables_import.js; docs/build/ONTOLOGY.md, "The pipeline, measured"): each
// invoice's due date and paid date, read from a receivables export and put onto its sales lines by number.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyReceivables, importReceivables } from "./receivables_import.js";
import { readAnyFile } from "./owner_route.js";

const qbo = ["Ashgrove Industrial Supply", "Invoices and Received Payments", "", ",Date,Transaction Type,Num,Due Date,Amount,Open Balance",
  "Harlow Machine", ",03/02/2026,Invoice,1001,04/01/2026,100.00,0.00", ",03/20/2026,Payment,,,-60.00,", ",04/05/2026,Payment,,,-40.00,",
  ",03/09/2026,Invoice,1002,04/08/2026,50.00,50.00", "Total for Harlow Machine"].join("\n");

test("QuickBooks' invoices with their payments under them: paid on the day the payments reach the amount, open while a balance is", () => {
  const got = importReceivables(qbo);
  assert.equal(got.ask, null);
  assert.deepEqual(got.rows.map(({ invoice, due, paid, open }) => ({ invoice, due, paid, open })), [
    { invoice: "1001", due: "2026-04-01", paid: "2026-04-05", open: false },
    { invoice: "1002", due: "2026-04-08", paid: null, open: true },
  ]);
});

test("an invoice list with a paid-in-full date reads the same, and a file with no invoice number is asked for one", () => {
  const xero = ["InvoiceNumber,ContactName,InvoiceDate,DueDate,Total,AmountDue,FullyPaidOnDate", "INV-1001,Harlow Machine,03/02/2026,04/01/2026,100.00,0.00,04/05/2026"].join("\n");
  assert.deepEqual(importReceivables(xero).rows.map((r) => [r.invoice, r.due, r.paid, r.open]), [["INV-1001", "2026-04-01", "2026-04-05", false]]);
  assert.match(importReceivables("Date,Amount\n2026-03-02,10").ask, /invoice number/);
});

test("the dates go onto every sales line of the invoice, matched by number however it is written; others are left as they were", () => {
  const rows = [{ invoice: "INV-1001", what: "Bolt" }, { invoice: "INV-1001", what: "Nut" }, { invoice: "1002", what: "Bolt" }, { invoice: "9", what: "Washer", due: "2026-01-01" }, { what: "No number" }];
  const got = applyReceivables(rows, importReceivables(qbo).rows);
  assert.deepEqual(got.rows.map((r) => [r.due ?? null, r.paid ?? null]), [["2026-04-01", "2026-04-05"], ["2026-04-01", "2026-04-05"], ["2026-04-08", null], ["2026-01-01", null], [null, null]]);
  assert.deepEqual([got.matched, got.of], [2, 3]);
});

test("an owner's upload of it is read as what the customers owe, never as invoices or bills", () => {
  assert.equal(readAnyFile(qbo).kind, "receivables");
});

test("a client's files put together carry the dates on their sales lines", async () => {
  const { assemble } = await import("./agent_store.js");
  const got = assemble({ invoices: { rows: [{ invoice: "1002", who: "Harlow Machine", when: "2026-03-09", what: "Bolt", cents: 5000 }] }, receivables: { name: "owed.csv", rows: importReceivables(qbo).rows } });
  assert.equal(got.rows[0].due, "2026-04-08");
  assert.equal(got.files.receivables, "owed.csv");
});

test("an invoice with nothing left to pay and no day given is not waiting, late or owed", async () => {
  const { assemble } = await import("./agent_store.js");
  const { ontologyOf } = await import("./ontology.js");
  const { flowOf } = await import("./flow.js");
  const sale = (invoice, when, extra = {}) => ({ invoice, who: "Harlow Machine", when, what: "Bolt", qty: 1, cents: 10000, line: Number(invoice), ...extra });
  const list = (lines) => importReceivables(["Invoice No,Due Date,Amount,Open Balance", ...lines].join("\n")).rows;
  const read = (invoices, receivables) => {
    const ont = ontologyOf(assemble({ invoices: { rows: invoices }, receivables: { rows: receivables } }));
    return { orders: Object.fromEntries(ont.things("order").map((o) => [o.order, [o.open, o.days_past_due]])), owed: ont.things("customer")[0].open_usd, waits: flowOf(ont).find((s) => s.step === "paid") };
  };
  const mixed = read([sale("1", "2026-01-05", { paid: "2026-02-01" }), sale("2", "2026-01-06"), sale("3", "2026-01-07"), sale("4", "2026-04-01")], list(["2,02/05/2026,100.00,0.00", "3,02/06/2026,100.00,100.00"]));
  assert.deepEqual(mixed.orders, { 1: [false, null], 2: [false, null], 3: [true, 54], 4: [true, null] });
  assert.equal(mixed.owed, 200);
  assert.equal(mixed.waits.waiting, 2);
  // a list of balances alone, with no paid day anywhere: what is owed is known, and the rest is not guessed
  const alone = read([sale("1", "2026-01-05"), sale("2", "2026-01-06"), sale("3", "2026-04-01")], list(["1,02/04/2026,100.00,100.00", "2,02/05/2026,100.00,0.00"]));
  assert.deepEqual(alone.orders, { 1: [true, 56], 2: [false, null], 3: [null, null] });
  assert.equal(alone.owed, 100);
  assert.equal(alone.waits?.waiting, 1);
});
