/** A first-time owner's awkward files (docs/build/FDE.md, "The first hour"): each is read right, or named for what it is with the one next step. All invented. */
import test from "node:test";
import assert from "node:assert/strict";
import { readAnyFile } from "./owner_route.js";
import { importInvoices } from "./importer.js";
import { NOT_SAID, readGap } from "./owner_gaps.js";
import { readSaid } from "./onboarding.js";
import { ontologyOf } from "./ontology.js";

const csv = (rows) => rows.map((r) => r.map((c) => (/[",]/.test(String(c ?? "")) ? `"${c}"` : c ?? "")).join(",")).join("\n");
const HEAD = ["Customer", "Invoice No", "Invoice Date", "Product", "Qty", "Unit Price", "Amount"];
const COLS = ["", "Date", "Transaction Type", "Num", "Product/Service", "Qty", "Amount"];

test("a summary, a P&L, a customer list and an item list are named for what they are, with the report to run instead", () => {
  for (const [rows, says] of [
    [[["Sales by Customer Summary"], ["Tidewater"], ["2026"], [], ["", "Total"], ["Alder Co", "$1,200.00"], ["Corbin & Sons", "$90.00"], ["TOTAL", "$1,290.00"]], /summary: one total/],
    [[["Customer", "Jan 2026", "Feb 2026", "Total"], ["Alder Co", "10.00", "12.00", "22.00"], ["Corbin", "1.00", "2.00", "3.00"]], /summary: a total for each month/],
    [[["Profit and Loss"], ["Tidewater"], [], ["", "Total"], ["Sales", "120,000.00"], ["Net Income", "20,000.00"]], /profit and loss/],
    [[["Customer", "Phone", "Email", "City", "Open Balance"], ["Alder Co", "302-555-0101", "a@example.com", "Dover", "12.00"], ["Corbin", "302-555-0102", "b@example.com", "Dover", "0.00"]], /list of your customers/],
    [[["Customer Name", "Created Date", "Terms", "Credit Limit"], ["Alder Co", "01/02/2020", "Net 30", "5000"], ["Corbin", "01/03/2020", "Net 30", "900"]], /list of your customers/],
    [[["Item", "Description", "Sales Price"], ["HB-12", "Hex bolt", "0.42"], ["SP-14", "Steel plate", "86.50"]], /list of your items/],
  ]) {
    const got = readAnyFile(csv(rows));
    assert.equal(got.kind, null);
    assert.match(got.ask, says);
    assert.match(got.ask, /Sales by Customer Detail[^]*12 months/);
    assert.equal(got.pick, undefined, "no column of it is the invoice date, so none is asked for");
  }
});

test("a purchases report laid out like a sales report is supplier bills, and two suppliers' same bill is two", () => {
  const lines = [["", "01/05/2026", "Bill", "101", "Chain", "2", "20.00"], ["", "01/19/2026", "Bill", "102", "Chain", "3", "30.00"]];
  const got = readAnyFile(csv([["Tidewater"], ["Purchases by Vendor Detail"], [], COLS, ["Norden Steel"], ...lines, ["Total for Norden Steel", "", "", "", "", "5", "50.00"], ["Apex Chain"], ...lines, ["TOTAL", "", "", "", "", "10", "100.00"]]));
  assert.equal(got.kind, "bills");
  assert.deepEqual(got.rows.map((r) => `${r.supplier} ${r.bill}`).sort(), ["APEX CHAIN 101", "APEX CHAIN 102", "NORDEN STEEL 101", "NORDEN STEEL 102"]);
});

test("estimates and payments among invoices are left out and said, and a file of only estimates is not sales", () => {
  const line = (type, no) => ["01/05/2026", type, no, "Alder Co", "Chain", "2", "20.00"], head = ["Date", "Transaction Type", "Num", "Customer", "Product", "Qty", "Amount"];
  const got = importInvoices(csv([head, line("Invoice", "1"), line("Estimate", "E1"), line("Payment", "P1"), line("Credit Memo", "C1"), line("Sales Receipt", "S1")]));
  assert.deepEqual(got.rows.map((r) => r.invoice), ["1", "C1", "S1"]);
  assert.match(got.notes.join(" "), /not sales: 1 estimate, 1 payment\./);
  assert.match(readAnyFile(csv([head, line("Estimate", "E1"), line("Estimate", "E2")])).ask, /estimates or quotes, not invoices/);
  assert.match(readAnyFile(csv([["Customer", "Estimate No", "Estimate Date", "Product", "Amount"], ["Alder Co", "9", "01/05/2026", "Chain", "20.00"]])).ask, /estimates or quotes/);
});

test("a customer's own sub-customers keep the customer's name, so two East yards stay two", () => {
  const l = (no) => ["", "01/05/2026", "Invoice", no, "Chain", "2", "20.00"];
  const got = importInvoices(csv([["Sales by Customer Detail"], [], COLS, ["Alder Co"], l("1"), ["East yard"], l("2"), ["Total for East yard", "", "", "", "", "2", "20.00"], ["Total for Alder Co with sub-customers", "", "", "", "", "4", "40.00"],
    ["Corbin"], ["East yard"], l("3"), ["Total for East yard", "", "", "", "", "2", "20.00"], ["Total for Corbin", "", "", "", "", "2", "20.00"], ["Delmar"], l("4"), ["Total for Delmar", "", "", "", "", "2", "20.00"], ["TOTAL", "", "", "", "", "8", "80.00"]]));
  assert.deepEqual(got.rows.map((r) => r.who), ["Alder Co", "Alder Co:East yard", "Corbin:East yard", "Delmar"]);
  assert.match(got.notes.join(" "), /add up to the report's own total, \$80\.00/);
});

test("lines that do not add up to the report's own total are said, with how far apart", () => {
  const got = importInvoices(csv([["Date", "Num", "Customer", "Product", "Amount"], ["01/05/2026", "1", "Alder Co", "Chain", "20.00"], ["", "", "Corbin", "Chain", "5.00"], ["TOTAL", "", "", "", "25.00"]]));
  assert.match(got.notes.join(" "), /own total is \$25\.00 and the lines I read add up to \$20\.00, \$5\.00 apart/);
});

test("an invoice's total on each of its lines is never added up as if it were each line's", () => {
  const rows = [];
  for (let i = 1; i <= 6; i++) rows.push(["Alder Co", i, `01/${10 + i}/2026`, "Chain", 2, "10.00", `${20 + i * 10}.00`], ["Alder Co", i, `01/${10 + i}/2026`, "Bolt", i, "10.00", `${20 + i * 10}.00`]);
  const got = importInvoices(csv([HEAD.with(6, "Total"), ...rows]));
  assert.equal(got.rows.reduce((t, r) => t + r.cents, 0), 33000, "each line its quantity times its price");
  assert.match(got.notes.join(" "), /holds each invoice's total/);
  assert.match(readAnyFile(csv([["Customer", "Invoice No", "Invoice Date", "Product", "Qty", "Total"], ...rows.map((r) => r.toSpliced(5, 1))])).ask, /"Total" column holds each invoice's total/);
});

test("dates that read either way: the file's own order settles it, else the owner is asked, and their answer is kept", () => {
  const file = (days) => csv([HEAD, ...days.map((d, i) => ["Alder Co", i + 1, d, "Chain", 1, "10.00", "10.00"])]);
  // a week of December, day first: month first it would be a day in each of seven months
  const week = importInvoices(file(["05/12/2026", "06/12/2026", "07/12/2026", "08/12/2026", "09/12/2026"]));
  assert.equal(week.rows[0].when, "2026-12-05");
  assert.match(week.notes.join(" "), /day first/);
  assert.equal(importInvoices(file(["12/05/2026", "12/06/2026", "12/07/2026", "12/08/2026"])).rows[0].when, "2026-12-05");
  const mixed = file(["01/02/2026", "03/01/2026", "02/03/2026", "01/05/2026", "05/02/2026"]);
  assert.deepEqual(importInvoices(mixed).twoWays, { said: "05/02/2026", month: "2026-05-02", day: "2026-02-05" });
  assert.equal(importInvoices(mixed, { picks: { dates: "day" } }).rows.at(-1).when, "2026-05-01");
  assert.equal(importInvoices(mixed, { picks: { dates: "day" } }).twoWays, undefined);
});

test("columns named with no lines under them, and columns nobody can tell apart, are said and asked, never a bank statement", () => {
  assert.match(readAnyFile(HEAD.join(",")).ask, /no lines under them/);
  const got = readAnyFile(csv([["Name 1", "Name 2", "Day 1", "Day 2", "Text", "Fig A", "Fig B"], ...Array.from({ length: 12 }, (_, i) => [`Shop ${"ABCD"[i % 4]}`, "Dana", `01/${i + 10}/2026`, `01/${i + 14}/2026`, "Hex bolt", `${i + 3}.10`, `${i + 1}.05`])]));
  assert.equal(got.kind, null);
  assert.equal(got.pick.headings.length, 7);
  assert.equal(got.pick.suggest.cents, undefined, "two figures and no word to tell them by: not guessed");
});

test("the map says what was read, and a short file is said to be short", () => {
  const row = (when, cents, line) => ({ line, who: line === 3 ? "Bo's" : "Alder Co", when, what: "Chain", cents, invoice: String(line) }), rows = [row("2025-12-05", 5000, 2), row("2026-01-04", 3000, 3), row("2026-01-20", -1000, 4)];
  assert.equal(readSaid({ rows, ont: ontologyOf({ rows }) }), "3 invoice lines read, Dec 5, 2025 to Jan 20, 2026: 2 customers and 1 item. The biggest: Alder Co and Bo's. A longer history shows more.");
});

test("words that name no job are met with the lists already made, and words that do are kept", () => {
  for (const w of ["I have no idea, just make it easier", "not sure what to say", "anything that saves time", "I don't know, you tell me"]) assert.equal(readGap(w).say, NOT_SAID, w);
  for (const w of ["I don't know which customers stopped buying", "no idea who owes us", "make quotes faster", "help me chase late invoices"]) assert.ok(readGap(w).words, w);
});
