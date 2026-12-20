// The sheets kept beside the books, read into the ontology's entered kinds. Every sheet here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { KINDS, MAX_ROWS, importEntered, kindOfSheet } from "./entered_import.js";

const PRICES = `Customer,Item Code,Contract Price,Effective Date,End Date,Notes
Harlan Fab,HB-100,$9.40,2026-01-01,,annual deal
Harlan Fab,WSH-25,1.15,01/15/2026,06/30/2026,
Total,,,,,
Ridge Tool,HB-100,9.80,,,
`;
const QUOTES = `Quote No,Customer,Quote Date,Description,Total,Status,Date Won
Q-881,Harlan Fab,2026-10-02,Custom bracket run,"$4,250.00",Accepted,2026-10-09
Q-882,Ridge Tool,2026-10-05,Hose assemblies,1800,Declined,
Q-883,Ridge Tool,2026-11-01,Gasket kit,640,,
`;
const JOBS = `Work Order,Customer,Item,Qty,Price,Due Date,Completed,Status
WO-12,Harlan Fab,BRK-7,200,4250,2026-10-30,2026-10-28,
WO-13,Ridge Tool,HSE-3,50,1800,2026-11-20,,In progress
`;
const BOM = `Product,Component,Qty Per,Unit Cost
CT-GRY,RESIN-A,0.6,4.10
CT-GRY,SOLV-2,0.3,
CT-GRY,PIG-W,0,1.00
`;

test("each kind is read into the ontology's fields, with the sheet's lines", () => {
  assert.equal(importEntered(PRICES, "agreed_price").ask, "I need the day each agreed price holds from, or the day this sheet was sent.");
  const p = importEntered(PRICES, "agreed_price", { sentOn: "2026-12-01" });
  assert.equal(p.ask, null);
  assert.deepEqual(p.rows.map((r) => [r.account, r.item, r.unit_price_usd, r.from ?? null, r.to ?? null]), [
    ["Harlan Fab", "HB-100", 9.4, "2026-01-01", null], ["Harlan Fab", "WSH-25", 1.15, "2026-01-15", "2026-06-30"], ["Ridge Tool", "HB-100", 9.8, "2026-12-01", null]]);
  assert.deepEqual(p.rows.map((r) => r.line), [2, 3, 5]);
  assert.equal(p.rows[0].note, "annual deal");
  assert.deepEqual(p.rows.map((r) => r.id), ["AP-1", "AP-2", "AP-3"]);
  assert.ok(p.notes.some((n) => n.startsWith("1 line without")), p.notes.join(" | "));
  assert.ok(p.notes.includes("1 price with no day it holds from is read as holding from the day the sheet came, 2026-12-01."), p.notes.join(" | "));
  assert.ok(p.notes.some((n) => n.includes("no day it holds from")));

  const q = importEntered(QUOTES, "quote");
  assert.deepEqual(q.rows.map((r) => [r.quote, r.account, r.date, r.what, r.total_usd, r.status, r.decided ?? null]), [
    ["Q-881", "Harlan Fab", "2026-10-02", "Custom bracket run", 4250, "won", "2026-10-09"],
    ["Q-882", "Ridge Tool", "2026-10-05", "Hose assemblies", 1800, "lost", null],
    ["Q-883", "Ridge Tool", "2026-11-01", "Gasket kit", 640, "open", null]]);

  const j = importEntered(JOBS, "job");
  assert.deepEqual(j.rows.map((r) => [r.job, r.item, r.qty, r.price_usd, r.due, r.done ?? null, r.status]), [
    ["WO-12", "BRK-7", 200, 4250, "2026-10-30", "2026-10-28", "done"], ["WO-13", "HSE-3", 50, 1800, "2026-11-20", null, "open"]]);

  const m = importEntered(BOM, "material");
  assert.deepEqual(m.rows.map((r) => [r.made, r.item, r.qty_per, r.unit_cost_usd ?? null]), [["CT-GRY", "RESIN-A", 0.6, 4.1], ["CT-GRY", "SOLV-2", 0.3, null]]);
});

test("a sheet without what a kind needs is asked for it by name", () => {
  assert.equal(importEntered("Customer,Item\nHarlan,HB-100\n", "agreed_price").ask, "I can't read these agreed prices yet. I need the agreed price on each line.");
  assert.equal(importEntered("Quote No,Total\nQ-1,10\n", "quote").ask, "I can't read these quotes yet. I need the customer and the day it was given on each line.");
  assert.equal(importEntered("", "job").ask, "This file is empty.");
  assert.equal(importEntered(PRICES, "nothing").ask, "I don't know that kind of sheet.");
  assert.equal(importEntered("Customer,Item,Price\nHarlan,,\n", "agreed_price").ask, "I found no line with the customer, the item and the agreed price.");
});

test("the kind a sheet fits is read off its headers", () => {
  assert.equal(kindOfSheet(PRICES), "agreed_price");
  assert.equal(kindOfSheet(QUOTES), "quote");
  assert.equal(kindOfSheet(JOBS), "job");
  assert.equal(kindOfSheet(BOM), "material");
  assert.equal(kindOfSheet("Invoice Date,Amount\n2026-01-01,5\n"), null);
  assert.equal(kindOfSheet(""), null);
});

test("at most MAX_ROWS of a kind, and it says so", () => {
  const big = `Customer,Item,Price\n${Array.from({ length: MAX_ROWS + 5 }, (_, i) => `C${i},I${i},1`).join("\n")}\n`;
  const r = importEntered(big, "agreed_price", { sentOn: "2026-12-01" });
  assert.equal(r.rows.length, MAX_ROWS);
  assert.ok(r.notes.includes(`Only the first ${MAX_ROWS} agreed prices were read.`));
  assert.deepEqual(Object.keys(KINDS), ["agreed_price", "quote", "job", "material"]);
});
