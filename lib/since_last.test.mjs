// "Since your last file" (lib/since_last.js): what a file changed, read off the lines it touched, on made-up businesses.
//   node --test lib/since_last.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { addFile } from "./file_history.js";
import { importBills } from "./bill_import.js";
import { importInvoices } from "./importer.js";
import { ontologyOf } from "./ontology.js";
import { sinceCard } from "./since_card.js";
import { sinceLast } from "./since_last.js";
import { treeFrom } from "./tree_data.js";

const H = "Invoice No,Customer,Invoice Date,Product,Qty,Unit Price,Amount,Paid Date", AT = "2026-06-20T12:00:00.000Z", NOW = new Date(AT);
const day = (i) => new Date(Date.UTC(2026, 0, 5 + i)).toISOString().slice(0, 10);
const inv = (lines) => importInvoices([H, ...lines].join("\n")).rows;
let no = 100;
/** Five customers, one order a week for 20 weeks; Cole stopped after 10. */
const past = Array.from({ length: 20 }, (_, w) => ["Acme", "Beta", "Cole", "Dove", "Elm"].flatMap((who, k) => (who === "Cole" && w >= 10 ? [] : [`${++no},${who},${day(w * 7 + k)},Oil,2,10.00,20.00,`]))).flat();
const viewOf = (kinds) => {
  const inputs = { rows: [], received: {}, setup: {} }, last_files = {};
  for (const [kind, before, name, rows, fixes = {}] of kinds) {
    const all = addFile(before.length ? { name: "old.csv", rows: before } : null, { kind, name, rows }, fixes);
    inputs[kind === "invoices" ? "rows" : kind] = all.rows; inputs.received[kind] = AT;
    last_files[kind] = { name, lines: rows.length, at: AT, first: !before.length };
  }
  const setup = { last_files }, tree = treeFrom({ rows: inputs.rows });
  return sinceLast({ inputs, setup, tree, ont: ontologyOf(inputs), now: NOW });
};
const said = (v, key) => v.rows.find((r) => r.key === key), names = (r) => r?.names.map((x) => `${x.name}: ${x.says}`);

test("new orders, who came back, who is new, who went quiet, and what was paid, each from the lines the file touched", () => {
  const week = [past.at(-1).replace(/,$/, ",2026-06-01"), ...[21, 22, 23].flatMap((w) => ["Acme", "Beta", "Dove"].map((who, k) => `${++no},${who},${day(w * 7 + k)},Oil,2,10.00,20.00,`)), `${++no},Cole,${day(162)},Oil,5,10.00,50.00,`, `${++no},Fern,${day(163)},Oil,1,10.00,10.00,`];
  const v = viewOf([["invoices", inv(past), "week.csv", inv(week)]]);
  assert.equal(said(v, "orders").say, "11 new orders, $240, from Jun 1 to Jun 17");
  assert.deepEqual(names(said(v, "back")), ["Cole: had not ordered since Mar 11"]);
  assert.deepEqual(names(said(v, "first")), ["Fern: $10"]);
  assert.deepEqual(names(said(v, "quiet")), ["Elm: last ordered May 22, usually every 7 days"]);
  assert.equal(said(v, "paid").say, "1 invoice paid, $20");
  assert.match(said(v, "back").names[0].page, /^#business\?thing=customer&key=cole$/);
  const html = sinceCard(v);
  assert.match(html, /Since your last file/);
  assert.match(html, /data-file-out="invoices" data-name="week.csv"/);
});

test("the first file says nothing, the same file twice says nothing changed, and one customer's or an older file calls nobody quiet", () => {
  assert.equal(viewOf([["invoices", [], "a.csv", inv(past)]]), null);
  assert.equal(sinceCard(null), "");
  const same = viewOf([["invoices", inv(past), "a.csv", inv(past)]]);
  assert.deepEqual(same.rows, []);
  assert.match(sinceCard(same), /Nothing changed\. Every line in it was here already\./);
  const one = viewOf([["invoices", inv(past), "acme.csv", inv([`900,Acme,${day(165)},Oil,2,10.00,20.00,`])]]);
  assert.equal(said(one, "quiet"), undefined);
  const older = viewOf([["invoices", inv(past), "2025.csv", inv(["1,Gale,2025-11-03,Oil,2,10.00,20.00,"])]]);
  assert.deepEqual(older.rows.map((r) => r.say), ["1 older order, $20, on Nov 3, 2025"]);
});

test("a corrected invoice says the difference it makes, and a cost is set beside the one before it", () => {
  const v = viewOf([["invoices", inv(past), "fix.csv", inv([past[0].replace("20.00", "0.00"), past[1].replace("2,10.00,20.00", "3,10.00,30.00")]), { all: true }]]);
  assert.equal(said(v, "changed_sales").say, "2 lines you had were changed, $10.00 less in sales");
  assert.deepEqual(names(said(v, "changed_sales")), ["Acme: $20.00 less", "Beta: $10.00 more"]);
  const bills = (lines) => importBills(["Bill No,Bill Date,Supplier,Item Code,Description,Qty,Unit Cost,Amount", ...lines].join("\n")).rows;
  const b = viewOf([["invoices", [], "a.csv", inv(past)], ["bills", bills(["1,2026-05-01,Norden,F-1,Bolts,10,4.00,40.00", "2,2026-05-01,Norden,F-2,Nuts,10,2.00,20.00"]), "june.csv", bills(["3,2026-06-01,Norden,F-1,Bolts,10,4.20,42.00", "4,2026-06-01,Norden,F-2,Nuts,10,2.00,20.00"])]]);
  assert.equal(said(b, "bills").say, "2 new supplier bills, $62, on Jun 1");
  assert.deepEqual(names(said(b, "costs")), ["Bolts: $4.00 to $4.20, up 5%, from Norden"]);
  assert.deepEqual(b.files.map((f) => f.kind), ["bills"], "the first sales file has nothing before it");
});

test("a new bill's rise is worked out to the part of a cent, and one kept only to the cent says none", () => {
  const bills = (lines) => importBills(["Bill No,Bill Date,Supplier,Item Code,Description,Qty,Unit Cost,Amount", ...lines].join("\n")).rows, whole = (rows) => rows.map(({ unitExact, ...b }) => b);
  const old = bills(["1,2026-03-02,Acme Bolt,S1,Small screws,10000,0.0345,345.00"]), now = bills(["2,2026-06-10,Acme Bolt,S1,Small screws,10000,0.0352,352.00"]);
  assert.deepEqual(names(said(viewOf([["bills", old, "june.csv", now]]), "costs")), ["Small screws: $0.0345 to $0.0352, up 2%, from Acme Bolt"]);
  assert.equal(said(viewOf([["bills", whole(old), "june.csv", now]]), "costs"), undefined);
});
