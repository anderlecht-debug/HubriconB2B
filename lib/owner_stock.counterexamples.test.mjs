// Counterexamples to the stock reading's hidden assumptions (lib/stock.js, lib/owner_stock.js), each run on invented
// rows, never a client's. "FIXED" cases assert the corrected answer. "ASSUMPTION" cases pin what the code does today,
// on purpose, until Hagen rules: a change to that behaviour fails here and must say why.
//   node --test lib/owner_stock.counterexamples.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { leadTimes, stock } from "./stock.js";
import { stockView } from "./owner_stock.js";
import { NEVER_SAY } from "./owner.js";
import { AMOUNTS } from "./order_amounts.js";

// what is held here is the amounts to order, which are off until they are switched on
AMOUNTS.on = true;

const DAY = 86400000;
const iso = (n) => new Date(Date.parse("2026-12-01T00:00:00Z") + n * DAY).toISOString().slice(0, 10); // day 0 = the last invoice day
let n = 1;
const row = (d, qty, code = "A", what = "Widget") => ({ line: n++, when: iso(d), code, what, qty, cents: qty * 500, who: "Cust" });
const daily = (days, qty, from = 0) => Array.from({ length: days }, (_, k) => row(from - k, typeof qty === "function" ? qty(k) : qty));
const pos = (lead = 10) => [-90, -60, -30].map((d, i) => ({ line: 900 + i, po: `P${i}`, supplier: "SUP", code: "A", what: "A", qty: 10, ordered: iso(d), received: iso(d + lead) }));
const sheet = (onHand, extra = {}) => [{ line: 2, code: "A", what: "Widget", supplier: "SUP", onHand, counted: iso(-5), casePack: null, minOrder: null, quotedLead: null, ...extra }];
const bill = (extra = {}) => ({ line: 5, supplier: "SUP", when: iso(-200), code: "A", qty: 1, unitCents: 300, credit: false, ...extra });
const inputs = (rows, { onHand = 50, po = pos(), sheetX = {}, bills = [bill()] } = {}) => ({ rows, bills, sheet: sheet(onHand, sheetX), pos: po });
const A = (s) => s.products.find((p) => p.code === "A");

test("FIXED: a file shorter than 16 weeks is paced over the days it covers, not one-eighth of them", () => {
  const i = inputs(daily(14, 10), { onHand: 60 });
  const p = A(stock(i));
  assert.equal(p.perDay, 10); // was 1.25: 140 units divided by 112 days
  assert.equal(p.paceDays, 14);
  const v = stockView({ inputs: i });
  assert.equal(v.items[0].days, 1); // was "8 days left" on 10 in hand at 10 a day
  assert.match(v.from, /over the 2 weeks your invoices cover\./);
  assert.doesNotMatch(v.from, /16 weeks/);
});

test("FIXED: a counted item at zero with no lead time is never called fine", () => {
  const v = stockView({ inputs: inputs(daily(112, 10), { onHand: 0, po: [] }) });
  assert.equal(v, null); // was { state: "fine" }: "Everything you counted lasts until a new order would arrive."
});

test("FIXED: a lead time the owner typed is labelled as theirs, not measured", () => {
  // bought by the unit it is sold in, as both files say: without that, what one of theirs holds is asked and no order is written
  const v = stockView({ inputs: inputs(daily(112, 10).map((r) => ({ ...r, unit: "EA" })), { onHand: 0, po: [], bills: [bill({ unit: "EA" })], sheetX: { quotedLead: 20 } }), business: "We" });
  assert.equal(v.state, "low");
  assert.match(v.from, /Sup's 20 days to arrive is the time you told me, not yet measured/);
  assert.doesNotMatch(v.from, NEVER_SAY);
  const measured = stockView({ inputs: inputs(daily(112, 10), { onHand: 0 }) });
  assert.doesNotMatch(measured.from, /told me/);
});

test("ASSUMPTION: a typed lead time carries no spread, so safety stock covers demand swings only", () => {
  const p = A(stock(inputs(daily(112, (k) => (k % 2 ? 5 : 15)), { onHand: 0, po: [], sheetX: { quotedLead: 20 } })));
  const z = 1.645;
  assert.ok(Math.abs(p.reorder - (p.perDay * 20 + z * Math.sqrt(20 * p.sdDay ** 2))) < 1e-9); // σL = 0, not the 20% the engine assumes
});

test("ASSUMPTION: three identical received orders measure a spread of zero days", () => {
  const t = leadTimes(pos(10)).get("SUP");
  assert.deepEqual({ n: t.n, days: t.days, sd: t.sd, measured: t.measured }, { n: 3, days: 10, sd: 0, measured: true });
});

test("one order of 500 sixty-one days ago, and no other ever, is no pace: nothing is drafted, and it says so (it drafted 571)", () => {
  const s = stock(inputs([row(-111, 1, "Z", "pad"), row(-61, 500), row(0, 1, "Z", "pad")], { onHand: 100 }));
  assert.ok(Math.abs(A(s).perDay - 500 / 112) < 1e-9);
  assert.equal(s.drafts.length, 0); assert.equal(A(s).orderQty, null); assert.match(s.low[0].detail, /^Sold only once, on .*, so there is no pace to go by\./);
});

test("ASSUMPTION: a product that has not sold in 40 days, at zero, still gets an order (stopped, or sold out?)", () => {
  const s = stock(inputs([...daily(72, 10, -40), row(0, 1, "Z", "pad")], { onHand: 0 }));
  assert.equal(A(s).trend, "stopped");
  assert.equal(s.drafts[0].lines[0].qty, 308);
});

test("ASSUMPTION: a seasonal ramp is read at the 16-week pace, not the last weeks'", () => {
  const p = A(stock(inputs(daily(112, (k) => (k < 14 ? 30 : 2)), { onHand: 200 })));
  assert.equal(p.trend, "faster");
  assert.equal(p.perDay, 5.5); // selling 30 a day now: out in under 2 days, the card says 9
  assert.equal(Math.round(p.coverDays), 9);
});

test("ASSUMPTION: a return (negative quantity) goes back on the shelf and lowers the pace", () => {
  const p = A(stock(inputs([...daily(112, 10), row(-4, -50)], { onHand: 100 })));
  assert.equal(p.onHand, 100); // count 100, 50 sold since, 50 returned: assumed resellable
  assert.ok(p.perDay < 10);
});

test("ASSUMPTION: bills in cases and invoices in eaches are added as if the same unit", () => {
  const p = A(stock({ rows: daily(112, 12), bills: [bill({ when: iso(-3), qty: 10 })], sheet: sheet(40), pos: pos().map((o) => ({ ...o, qty: 30 })) }));
  assert.equal(p.onHand, -10); // 10 cases of 12 arrived: 110 in hand, read as -10
});

test("ASSUMPTION: negative stock reads as 'out today', not as a count or bill to check", () => {
  const v = stockView({ inputs: inputs(daily(112, 10), { onHand: -30 }) });
  assert.equal(v.items[0].days, 0);
  assert.equal(v.items[0].out, "Tuesday, December 1");
});

test("ASSUMPTION: the card's items carry no service level or reorder inputs", () => {
  const v = stockView({ inputs: inputs(daily(112, 10), { onHand: 0 }) });
  assert.deepEqual(Object.keys(v.items[0]).sort(), ["arrives", "days", "late", "out", "short", "supplier", "what"]);
});
