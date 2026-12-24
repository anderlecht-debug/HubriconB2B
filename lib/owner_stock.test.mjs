// Today's stock card (docs/build/STOCK.md): on Henderson Supply's invented files the planted item is the one low, its
// order can be copied, and the card speaks the owner's words; before a count it asks for one. Every Henderson
// figure is the golden file's.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { importPurchaseOrders, importStockSheet } from "./stock.js";
import { nameOf, stockView } from "./owner_stock.js";
import { stockCard } from "./owner_page.js";
import { NEVER_SAY } from "./owner.js";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { PROFILES } from "../scripts/fixtures/trades.mjs";
import { AMOUNTS } from "./order_amounts.js";

// what is held here is the amounts to order, which are off until they are switched on
AMOUNTS.on = true;

const { files, golden } = build();
const f = (n) => files[`${PREFIX}${n}`];
const inputs = { rows: importInvoices(f("invoice-lines.csv")).rows, bills: importBills(f("supplier-bills.csv")).rows,
  sheet: importStockSheet(f("stock-count.csv")).rows, pos: importPurchaseOrders(f("purchase-orders.csv")).rows };
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

test("Henderson: the planted item is low, with the day it is out and the order to its supplier", () => {
  const v = stockView({ inputs, business: "Henderson Supply" });
  assert.equal(v.state, "low");
  assert.equal(v.items.length, 1);
  assert.equal(v.items[0].what, "Fryer oil, 35 lb jug");
  assert.equal(v.items[0].days, golden.stock.running_low.days_on_hand);
  assert.equal(v.items[0].supplier, nameOf(golden.stock.running_low.supplier));
  assert.equal(v.orders.length, 1);
  assert.match(v.orders[0].text, /^Purchase order for Lone Star Oils\n\nHenderson Supply would like to order:\n- \d+ × Fryer oil/);
  assert.match(v.from, /^From your count on November 2, plus what came in and went out since\./);
});

test("the card: the headline, the order to copy, and none of the words the owner never meets", () => {
  const html = stockCard(stockView({ inputs, business: "Henderson Supply" }));
  const t = text(html);
  assert.match(t, /Running low Fryer oil, 35 lb jug will be out around Friday, December 4\./);
  assert.match(t, /Your order to Lone Star Oils/);
  assert.match(html, /data-stock-copy="Purchase order for Lone Star Oils/);
  assert.doesNotMatch(t, NEVER_SAY, t.match(NEVER_SAY)?.[0]);
});

test("before a count: what's selling, and the count to send, through the same file drop", () => {
  const v = stockView({ inputs: { ...inputs, sheet: null, pos: null } });
  assert.equal(v.state, "count");
  assert.equal(v.selling.length, 3);
  const html = stockCard(v);
  assert.match(text(html), /Know what to order before you're out\./);
  assert.match(html, /data-upload/);
  assert.doesNotMatch(text(html), NEVER_SAY);
  assert.equal(stockView({ inputs: { rows: [] } }), null);
  assert.equal(stockCard(null), "");
});

test("counted with nothing low: one quiet line", () => {
  // enough of the two that would run out, one of them only in a busy season, and no more than the bills could have brought
  const more = { "Fryer oil, 35 lb jug": 700, "Russet potatoes, 50 lb": 100 }, sheet = inputs.sheet.map((s) => ({ ...s, onHand: s.onHand + (more[s.what] ?? 0) }));
  const v = stockView({ inputs: { ...inputs, sheet } });
  assert.equal(v.state, "fine");
  assert.match(text(stockCard(v)), /Everything you counted lasts until a new order would arrive\./);
});

test("every trade's sample has its own cross-sell item low, so each demo shows the card", () => {
  for (const P of Object.values(PROFILES)) {
    const { files: fs, golden: g } = build(P);
    const x = (n) => fs[`${P.prefix}${n}`];
    const v = stockView({ inputs: { rows: importInvoices(x("invoice-lines.csv")).rows, bills: importBills(x("supplier-bills.csv")).rows,
      sheet: importStockSheet(x("stock-count.csv")).rows, pos: importPurchaseOrders(x("purchase-orders.csv")).rows } });
    assert.equal(v?.state, "low", P.trade);
    assert.ok(v.items.some((i) => i.days === g.stock.running_low.days_on_hand), P.trade);
  }
});
