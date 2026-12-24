// What one costs, to the part of a cent (lib/unit_cost.js). A file's $0.0345 and $0.0352 were kept as 3 and 4 cents, and
// the first screen said the supplier had put it up 33%. Every sentence here is worked out from the file as it was sent.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { centsEach, priceSaid, roundedAway, usdEach } from "./unit_cost.js";
import { billsFrom, importBills } from "./bill_import.js";
import { importInvoices } from "./importer.js";
import { costsFrom, defense } from "./defense.js";
import { lineOf } from "./buying.js";
import { stockOf } from "./stock.js";
import { cameOf } from "./came.js";
import { ontologyOf } from "./ontology.js";
import { ownResult, readOwn } from "./own.js";
import { picOf } from "./unseen_pic.js";
import { AMOUNTS } from "./order_amounts.js";

// what is held here is the amounts to order, which are off until they are switched on
AMOUNTS.on = true;

const END = "2026-11-30";
const file = (costs) => importBills(["Date,Vendor,Bill No,Item Code,Description,Quantity,Unit Cost,Amount",
  ...costs.map(([day, each, qty = 10000], i) => `${day},Acme Bolt,${i + 1},S1,Small screws,${qty},${each},${(each * qty).toFixed(2)}`)].join("\n")).rows;
const sales = (price) => importInvoices(["Customer,Date,Invoice,Item Code,Item,Qty,Unit Price,Amount",
  ...["2026-01-10", "2026-04-10", "2026-07-20", "2026-08-10", "2026-10-15", "2026-11-05", END].map((d, i) => `Ann's Shop,${d},${100 + i},S1,Small screws,20000,${price},${(price * 20000).toFixed(2)}`)].join("\n")).rows;
const kept = (bills) => bills.map(({ unitExact, ...b }) => b);   // as a bill was kept before 2026-12-22
const list = (own, bills, rows = sales(0.05)) => { const inputs = { rows, bills }; return ownResult(readOwn({ name: "x", asked: "x", ...own }, inputs).own, inputs, END).rows; };
const said = (own, bills, rows) => list(own, bills, rows).map((r) => r.says);
const RISES = { recipe: "supplier_rises" }, READING = { reading: "supplier_rises" };
const small = file([["2026-08-01", 0.0345], ["2026-08-20", 0.0345], ["2026-11-10", 0.0352]]);

test("a bill keeps its unit cost as the file wrote it, and a price in whole cents is kept as it was", () => {
  assert.deepEqual(small.map((b) => [b.unitCents, b.unitExact, b.cents]), [[3, 0.0345, 34500], [3, 0.0345, 34500], [4, 0.0352, 35200]]);
  assert.ok(!("unitExact" in file([["2026-08-01", 19.19]])[0]));
  // a purchases report read as sales keeps it too
  assert.equal(billsFrom([{ line: 2, who: "Acme", when: END, what: "Small screws", qty: 100, unitCents: 3, unitExact: 0.0345, cents: 345 }])[0].unitExact, 0.0345);
  assert.deepEqual([centsEach({ unitCents: 1919 }), usdEach({ unitCents: 1919 }), usdEach(small[0]), centsEach({}), usdEach(null)], [1919, 19.19, 0.0345, null, null]);
});

test("a price says its part of a cent only where it has one", () => {
  assert.deepEqual([19.19, 0.0345, 0.35, 12.3456, 0.00125, 1250, 0].map(priceSaid), ["$19.19", "$0.0345", "$0.35", "$12.3456", "$0.00125", "$1,250.00", "$0.00"]);
});

test("a small part's rise is the size it was: 2%, not 33%", () => {
  assert.deepEqual(said(RISES, small), ["$0.0345 then, $0.0352 now (up 2%). You've paid $7 more for it since Nov 10."]);
  // under 3% is no rise to the older reading, which used to say 33%
  assert.deepEqual(said(READING, small), []);
  assert.deepEqual(said(READING, file([["2026-08-01", 0.0345], ["2026-11-10", 0.038]])), ["Acme Bolt raised small screws 10% on Nov 10. $0.0345 to $0.038 each. About $140 more a year at what you buy now, an estimate."]);
  // the same cost twice, one side of the half cent and the other
  assert.deepEqual(said(RISES, file([["2026-08-01", 0.0349], ["2026-08-20", 0.0349], ["2026-11-10", 0.0351]])), []);
  // and in whole cents nothing reads any other way
  assert.deepEqual(said(RISES, file([["2026-08-20", 19.19, 10], ["2026-11-10", 20.97, 10]]), sales(30)), ["$19.19 then, $20.97 now (up 9.3%). You've paid $18 more for it since Nov 10."]);
});

test("the picture beside it shows the figures the words say", () => {
  const rows = sales(0.05), inputs = { rows, bills: small }, [row] = list(RISES, small, rows);
  const pic = picOf("supplier", row, inputs, END);
  assert.deepEqual([pic.then, pic.now].map((c) => Math.round(c * 100) / 100), [3.45, 3.52]);
});

test("what it costs in a year, what is kept on each and the price beside it are worked out from the exact figure", () => {
  // 100,000 or so a year at $0.0007 more each: about $98, where whole cents said $1,400
  assert.deepEqual(said({ recipe: "cost_up_price_not" }, small), ["Costs $0.0352, was $0.0345. You sell it at $0.05. About $98 a year if the price stays there."]);
  const item = ontologyOf({ rows: sales(0.0425), bills: small }, END).things("item").find((x) => x.code === "S1");
  assert.deepEqual([item.last_cost_usd, item.last_price_usd, item.margin_pct], [0.0352, 0.0425, 17]);
  assert.equal(Math.round(costsFrom(small)("S1", END) * 100) / 100, 3.52);
  // a price that did move up by a part of a cent has kept up
  const moved = [...sales(0.05).slice(0, 4), ...sales(0.051).slice(4)];
  assert.deepEqual(said({ recipe: "cost_up_price_not" }, small, moved), []);
});

test("a bill kept only to the cent still says what it cost, and no rise is claimed from it", () => {
  const old = kept(small);
  assert.deepEqual(old.map(roundedAway), [true, true, true]);
  assert.deepEqual([RISES, READING, { recipe: "cost_up_price_not" }].flatMap((o) => said(o, old)), []);
  // nor from one kept so and one kept whole, whichever came first
  assert.deepEqual([RISES, READING].flatMap((o) => said(o, [old[0], old[1], small[2]])), []);
  assert.deepEqual([RISES, READING].flatMap((o) => said(o, [small[0], small[1], old[2]])), []);
  const item = ontologyOf({ rows: sales(0.05), bills: old }, END).things("item").find((x) => x.code === "S1");
  assert.equal(item.last_cost_usd, 0.04, "it reads as it did");
  // whole cents are whole cents, whenever they were read; so is one billed with money off
  assert.deepEqual([{ qty: 10, unitCents: 1919, cents: 19190 }, { qty: 100, unitCents: 30, cents: 2940 - 100 }, { qty: 100, unitCents: 30, cents: 3000 }, { unitCents: 1919 }].map(roundedAway), [false, false, false, false]);
  assert.equal(roundedAway({ unitCents: 3, cents: 345 }), true, "with no quantity, nobody can tell");
});

test("a price under half a cent is a price, not a free sample", () => {
  const item = ontologyOf({ rows: sales(0.0049), bills: file([["2026-08-01", 0.0031], ["2026-11-10", 0.0034]]) }, END).things("item").find((x) => x.code === "S1");
  assert.deepEqual([item.last_cost_usd, item.last_price_usd], [0.0034, 0.0049]);
  assert.deepEqual(said(RISES, file([["2026-08-20", 0.0031], ["2026-11-10", 0.0034]])), ["$0.0031 then, $0.0034 now (up 9.7%). You've paid $3 more for it since Nov 10."]);
});

test("this week's orders say and add up a part of a cent as the bills have it", () => {
  const p = { onHand: 10, leadDays: 5, reviewDays: 7, dry: "2027-01-10", trend: "steady", perDay: 1, need: 5, minOrder: 0 }, price = (bills) => lineOf(p, 10, { asOf: END, bills }).facts.filter((o) => o.id === "price").map((o) => o.says);
  assert.deepEqual(price(small), [], "2% is under what is worth a word, though 3 to 4 cents reads as a third");
  assert.deepEqual(price(file([["2026-08-01", 0.0345], ["2026-11-10", 0.0414]])), ["Their price rose 20% on the last bill, from $0.0345 to $0.0414."]);
  assert.deepEqual(price(kept(file([["2026-08-01", 0.0345], ["2026-11-10", 0.0352]]))), [], "kept only to the cent, how far it rose is not known");
  const rows = sales(0.05), sheet = [{ line: 2, code: "S1", what: "Small screws", onHand: 100, counted: END, quotedLead: 5, supplier: "Acme Bolt" }], each = (xs) => xs.map((x) => ({ ...x, unit: "EA" })), s = stockOf({ rows: each(rows), bills: each(small), sheet, setup: { paperwork: { coming: [{ supplier: "Acme Bolt", day: END, lines: [] }] } } }, { asOf: END }), [d] = s.drafts;
  assert.equal(d.lines[0].unitCents, 3.52); assert.equal(d.cents, Math.round(3.52 * d.lines[0].qty));
  // under half a cent is a price, so what a credit comes to is set beside it
  const tiny = file([["2026-08-01", 0.004]]), back = cameOf({ rows, bills: [...tiny, { ...tiny[0], line: 9, when: "2026-11-20", qty: -100, cents: -40, credit: true }] }, END).in.get("S1").find((x) => x.back);
  assert.equal(back.qty, -100);
});

test("a dearer item's rise is still known when only the cent was kept, and a bill sent ahead of the invoices counts", () => {
  // found 2026-12-22: the next file of bills emptied the whole list, since each price had a hundredth of a cent the file had rounded off
  assert.equal(roundedAway({ qty: 309, unitCents: 1555, cents: 480501 }), false);
  assert.equal(roundedAway({ qty: 309, unitCents: 155, cents: 48000 }), true);
  const ahead = file([["2026-08-20", 12.5], [new Date(Date.parse(`${END}T00:00:00Z`) + 10 * 86400000).toISOString().slice(0, 10), 13.4]]);
  assert.equal(said(RISES, ahead, sales(20)).length, 1);
  const wrongYear = file([["2026-08-20", 12.5], [`${Number(END.slice(0, 4)) + 1}${END.slice(4)}`, 13.4]]);
  assert.equal(said(RISES, wrongYear, sales(20)).length, 0);
});
