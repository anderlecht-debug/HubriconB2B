// Stock, steps 1 to 3 (docs/build/STOCK.md): what each product sells, what's running low, and the draft order,
// on Henderson Supply's invented files and on small made-up cases. Every Henderson figure is the golden file's,
// worked out by scripts/fixtures/henderson/make.mjs from the files it wrote; none is typed in here.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { findAll } from "./agent.js";
import { draftText, importPurchaseOrders, importStockSheet, leadSaid, leadTimes, onHandNow, productSales, stock, trendSaid } from "./stock.js";
import { AMOUNTS } from "./order_amounts.js";

// what is held here is the amounts to order, which are off until they are switched on
AMOUNTS.on = true;

const fx = (p) => readFileSync(new URL(`../scripts/fixtures/henderson/${p}`, import.meta.url), "utf8");
const golden = JSON.parse(fx("golden.json"));
const H = {
  rows: importInvoices(fx("MADE-UP-henderson-invoice-lines.csv")).rows,
  bills: importBills(fx("MADE-UP-henderson-supplier-bills.csv")).rows,
  sheet: importStockSheet(fx("MADE-UP-henderson-stock-count.csv")).rows,
  pos: importPurchaseOrders(fx("MADE-UP-henderson-purchase-orders.csv")).rows,
};
const S = stock({ ...H, asOf: golden.fixed_day });
const G = golden.stock;

test("the stock count and the purchase orders are read whole", () => {
  assert.equal(H.sheet.length, G.counted_products);
  assert.equal(H.pos.length, G.purchase_order_lines);
  assert.ok(H.sheet.every((s) => s.counted === G.count_day));
  const oil = H.sheet.find((s) => s.code === G.running_low.product);
  assert.equal(oil.casePack, G.running_low.case_pack);
  assert.equal(oil.minOrder, G.running_low.min_order);
  assert.equal(oil.quotedLead, G.lead_time.quoted_days);
});

test("a file missing a column gets one sentence naming it", () => {
  assert.equal(importStockSheet("Product Code,Product\nA,Apples\n").ask, "I can't read this stock count yet. I need how many you have on hand and the day it was counted.");
  assert.equal(importStockSheet("Product Code,On Hand\nA,4\n", { counted: "2026-11-02" }).rows[0].onHand, 4);
  assert.equal(importPurchaseOrders("PO No,Supplier,Order Date\n1,ACME,2026-11-01\n").ask, "I can't read these purchase orders yet. I need the day it arrived on each line.");
});

test("step 1: every product's pace and who buys it, from the invoices alone", () => {
  const p = productSales(H.rows, { asOf: golden.fixed_day });
  assert.equal(p.length, golden.stock.counted_products);
  for (const x of p) {
    assert.ok(x.perDay > 0 && x.accounts > 0 && x.top.length > 0, x.code);
    assert.ok(Math.abs(x.top.reduce((s, t) => s + t.share, 0) - 1) < 1e-9 || x.accounts > 3, x.code);
  }
  // the cross-sell product is the one the healthy buyer never takes
  assert.ok(!p.find((x) => x.code === G.running_low.product).top.some((t) => t.who === golden.healthy.account));
});

test("step 1: a product that stopped, one that sped up and one that slowed are each said once", () => {
  const rows = [];
  const add = (code, from, to, every, qty) => { for (let d = Date.parse(from); d <= Date.parse(to); d += every * 86400000) rows.push({ line: rows.length + 2, who: "Joe's", when: new Date(d).toISOString().slice(0, 10), what: code, code, qty, cents: qty * 100 }); };
  add("STOP", "2026-07-01", "2026-10-20", 7, 5);
  add("FAST", "2026-07-01", "2026-10-31", 7, 5); add("FAST", "2026-11-02", "2026-11-30", 7, 15);
  add("SLOW", "2026-07-01", "2026-10-31", 7, 10); add("SLOW", "2026-11-02", "2026-11-30", 14, 3);
  add("SAME", "2026-07-01", "2026-11-30", 7, 4);
  const by = Object.fromEntries(productSales(rows, { asOf: "2026-11-30" }).map((x) => [x.code, x]));
  assert.equal(by.STOP.trend, "stopped");
  assert.equal(by.FAST.trend, "faster");
  assert.equal(by.SLOW.trend, "slower");
  assert.equal(by.SAME.trend, "steady");
  assert.equal(trendSaid(by.SAME), null);
  assert.match(trendSaid(by.STOP), /^STOP hasn't sold since Wednesday, October 14\./);
});

test("step 2: on hand is the count, plus the bills since, less the invoices since", () => {
  const hand = onHandNow({ ...H, asOf: golden.fixed_day });
  assert.equal(hand.get(G.running_low.product).onHand, G.running_low.on_hand);
  // a product never counted has no reading, never a guess
  const h2 = onHandNow({ sheet: [{ code: "A", onHand: 10, counted: "2026-11-01", line: 2 }], bills: [{ code: "A", qty: 5, when: "2026-11-03" }, { code: "B", qty: 9, when: "2026-11-03" }],
    rows: [{ code: "A", qty: 4, when: "2026-11-02" }, { code: "A", qty: 7, when: "2026-11-01" }], asOf: "2026-11-05" });
  assert.equal(h2.get("A").onHand, 11);
  assert.equal(h2.has("B"), false);
});

test("step 3: the lead time is measured from the purchase orders, and the quote is said beside it", () => {
  const t = S.suppliers.find((x) => x.supplier === G.lead_time.supplier);
  assert.equal(t.measured, true);
  assert.equal(t.n, G.lead_time.orders);
  assert.equal(t.days, G.lead_time.measured_days);
  assert.equal(t.quoted, G.lead_time.quoted_days);
  assert.equal(t.reviewDays, 7);
  assert.match(leadSaid(t), new RegExp(`It quotes ${G.lead_time.quoted_days}, so a reorder set on ${G.lead_time.quoted_days} days runs out first\\.$`));
  // under three received orders it uses the quote, and says so
  const few = leadTimes([{ supplier: "ACME", ordered: "2026-11-01", received: "2026-11-04", line: 2 }], { sheet: [{ supplier: "ACME", quotedLead: 6 }] }).get("ACME");
  assert.equal(few.measured, false);
  assert.equal(few.days, 6);
  assert.match(leadSaid(few), /as you told me/);
});

test("Henderson: the planted product is the one running low, and it runs out before an order can arrive", () => {
  assert.deepEqual(S.low.map((l) => l.code), [G.running_low.product]);
  const l = S.low[0];
  assert.equal(l.supplier, G.running_low.supplier);
  assert.equal(Math.round(l.coverDays), G.running_low.days_on_hand);
  assert.equal(l.short, true);
  assert.equal(l.shadow, true);
  assert.equal(l.rule, "RUNNING_LOW");
  assert.match(l.detail, / runs out around .+ An order today arrives around /);
  assert.deepEqual(S.needs, []);
});

test("Henderson: the draft order goes up to the level, then to the case pack and the minimum", () => {
  assert.equal(S.drafts.length, 1);
  const d = S.drafts[0];
  assert.equal(d.supplier, G.running_low.supplier);
  const [line] = d.lines;
  assert.equal(line.qty % G.running_low.case_pack, 0);
  assert.ok(line.qty >= G.running_low.min_order && line.qty >= line.need);
  const p = S.products.find((x) => x.code === line.code);
  assert.equal(line.need, Math.ceil(p.upTo - p.onHand - p.onOrder));
  const text = draftText(d, { business: "Henderson Supply" });
  assert.match(text, new RegExp(`^Purchase order for ${G.running_low.supplier}\n`));
  assert.ok(text.includes(`- ${line.qty} × `));
});

test("a small case: case pack and minimum each round the order up, and an order already placed counts", () => {
  const rows = [];
  for (let k = 0; k < 112; k++) rows.push({ line: k + 2, who: "Joe's", when: new Date(Date.parse("2026-08-10") + k * 86400000).toISOString().slice(0, 10), what: "Oil", code: "OIL", qty: 2, cents: 200, unit: "EA" });
  const sheet = [{ code: "OIL", what: "Oil", supplier: "LONE STAR", onHand: 10, counted: "2026-11-30", casePack: 6, minOrder: 30, quotedLead: null, line: 2 }];
  const pos = [3, 4, 5].map((k) => ({ supplier: "LONE STAR", code: "OIL", unit: "EA", qty: 6, ordered: `2026-10-0${k}`, received: `2026-10-${10 + k}`, line: k }));
  const bills = [{ supplier: "LONE STAR", code: "OIL", unit: "EA", qty: 0, when: "2026-10-01", unitCents: 1000 }];
  const s = stock({ rows, bills, sheet, pos, asOf: "2026-11-30" });
  // 2 a day, no spread, 10 days' lead every time, ordered every day or so: up to about 22, so 12 needed, 12 is two cases, the minimum makes it 30
  assert.equal(s.low.length, 1);
  assert.equal(s.drafts[0].lines[0].qty, 30);
  assert.equal(s.drafts[0].lines[0].forced, 30 - s.drafts[0].lines[0].need);
  const open = stock({ rows, bills, sheet, pos: [...pos, { supplier: "LONE STAR", code: "OIL", unit: "EA", qty: 30, ordered: "2026-11-29", received: null, line: 9 }], asOf: "2026-11-30" });
  assert.equal(open.low.length, 0, "thirty on order covers it");
});

test("without a count, nothing is said to be running low, and the reading says what it needs", () => {
  const s = stock({ rows: H.rows, bills: H.bills, asOf: golden.fixed_day });
  assert.equal(s.low.length, 0);
  assert.equal(s.products.length, G.counted_products);
  assert.equal(s.needs.length, 2);
  assert.match(s.needs[0], /^what's running low: a stock count/);
});

test("a running-low line is a shadow figure: the agent never seals or bills it", () => {
  const { finds } = findAll({ rows: H.rows, bills: H.bills, statement: null, setup: null, files: {} }, golden.fixed_day);
  assert.ok(!finds.some((f) => f.kind === "running_low"));
});

test("what sells, asked twice: a caller changing its answer does not change the next, and another day or file has its own", () => {
  const rows = importInvoices(fx("MADE-UP-henderson-invoice-lines.csv")).rows, was = structuredClone(productSales(rows)), got = productSales(rows);
  for (const p of got) { p.perDay = 0; p.top.forEach((t) => { t.who = "changed"; }); p.lines.length = 0; }
  got.length = 0;
  assert.deepEqual(productSales(rows), was);
  assert.notDeepEqual(productSales(rows, { asOf: "2026-06-30" }), was);
  assert.equal(productSales(rows.filter((r) => r.code !== was[0].code)).length, was.length - 1);
});
