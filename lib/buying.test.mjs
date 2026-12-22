/** This week's orders (lib/buying.js): what is ordered for a week ahead, what is pointed at, and who is shown it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buyingOf, oddOf, weekOf } from "./buying.js";
import { buyingCard } from "./buying_card.js";
import { ontologyOf } from "./ontology.js";
import { seatOf } from "./access.js";
import { buyingFor, paperScreen } from "./owner_paperwork.js";
import { mapFor, mayPrint } from "./owner_business.js";
import { makeOrders } from "./paperwork.js";
import { withMade } from "./made_orders.js";
import { stockOf, usedRows } from "./stock.js";

const DAY = 864e5, on = (d) => new Date(Date.parse("2026-06-01T00:00:00Z") + d * DAY).toISOString().slice(0, 10);   // a Monday
/** 16 weeks of the same sales every weekday to two customers, four received orders of 10 days, a week apart, and a count on the last day. */
function shop({ hand = 100, code = "A-1", supplier = "NORDEN", qty = 10, more = [], cost = 200 } = {}) {
  const rows = [], bills = [], pos = [];
  for (let d = -112; d < 0; d++) if (![0, 6].includes(new Date(Date.parse(on(d))).getUTCDay())) rows.push({ line: rows.length + 2, invoice: `I${d}`, when: on(d), who: d % 2 ? "Fenwick Steel" : "Harlow Machine", code, what: "Hex nuts", qty, unitCents: 500, cents: qty * 500 });
  for (const [i, d] of [-42, -35, -28, -21].entries()) {
    pos.push({ line: i + 2, po: `P${i}`, supplier, code, what: "Hex nuts", qty: 150, ordered: on(d), received: on(d + 10) });
    bills.push({ line: i + 2, bill: `B${i}`, when: on(d + 10), supplier, code, what: "Hex nuts", qty: 150, unitCents: cost, cents: cost * 150 });
  }
  return { rows: [...rows, ...more], bills, pos, sheet: [{ line: 2, code, what: "Hex nuts", supplier, onHand: hand, counted: on(-3), casePack: null, minOrder: null, quotedLead: null }], setup: { business: "Invented Supply" }, files: {} };
}
const see = (inputs, today = on(0), seat = seatOf({ role: "owner" })) => { const whole = ontologyOf({ ...inputs, today }); return buyingOf(inputs, { ont: mapFor(whole, seat), whole, today }); };
const ids = (b) => b.suppliers.flatMap((g) => g.rows.flatMap((r) => r.odd.map((o) => o.id)));

test("an item that would run low before next Monday's look is ordered now, where a daily look would wait", () => {
  const inputs = shop({ hand: 130 }), asOf = on(-3), daily = stockOf(inputs, { asOf }), week = weekOf(inputs, { asOf, today: on(0) });
  assert.equal(daily.low.length, 0);
  assert.equal(week.low.length, 1);
  const p = week.products[0], days = p.leadDays + p.reviewDays;
  assert.ok(p.reviewDays >= 7 && Math.abs(130 + p.orderQty - p.perDay * days) < p.perDay * 14, "about what lasts until next week's order comes, with some spare");
});
test("days since the files ended are made up for, and no more than two weeks of them", () => {
  const inputs = shop(), q = (d) => weekOf(inputs, { asOf: on(-3), today: on(d) }).products[0].orderQty;
  assert.ok(q(4) > q(0));
  assert.equal(q(30), q(60));
});
test("a shelf counted on Sunday counts, though the invoices end on Friday", () => {
  const inputs = shop({ hand: 100 }), q = (counted) => see({ ...inputs, sheet: [{ ...inputs.sheet[0], counted }] });
  assert.equal(q(on(-1)).state, "orders"); assert.equal(q(on(-1)).counted, on(-1));
  assert.ok(q(on(-1)).suppliers[0].rows[0].order_qty < q(on(-3)).suppliers[0].rows[0].order_qty, "the weekend before the count is not made up for twice");
  assert.equal(q(on(5)).state, "count", "a day that has not come yet is no count");
});
test("with everything steady nothing is pointed at, and the card says so with no dollars", () => {
  const b = see(shop({ hand: 110 }));
  assert.equal(b.state, "orders"); assert.deepEqual(ids(b), []);
  const html = buyingCard(buyingFor({ ...shop({ hand: 110 }), today: on(0) }, seatOf({ role: "owner" })));
  assert.match(html, /1 item from 1 supplier\. Nothing looks odd/); assert.match(html, /Look over the order</); assert.ok(!html.includes("$"));
});
test("each odd line says why in one plain sentence", () => {
  const p = { onHand: 40, onOrder: 0, coverDays: 4, runsOut: on(1), leadDays: 10, reviewDays: 7, trend: "steady", perDay: 10, perWeek: 70, recentPerWeek: 70, beforePerWeek: 70, need: 100, minOrder: null };
  const why = (more, qty = 100, ctx = {}) => oddOf({ ...p, ...more }, qty, { asOf: on(-3), today: on(0), ...ctx }).map((o) => o.id);
  assert.deepEqual(why({}), ["late"]);
  assert.deepEqual(why({ onOrder: 200 }), [], "one already on its way is not late");
  const calm = { runsOut: on(30), onHand: 300 };
  assert.deepEqual(why(calm), []);
  assert.deepEqual(why({ ...calm, onHand: -5 }), ["count"]);
  assert.deepEqual(why({ ...calm, trend: "stopped", lastSold: on(-40) }), ["stopped"]);
  assert.deepEqual(why({ ...calm, trend: "faster", recentPerWeek: 140 }), ["pace"]);
  assert.deepEqual(why({ ...calm, trend: "faster", recentPerWeek: 75 }), [], "a change that hardly moves the order");
  assert.deepEqual(why({ ...calm, minOrder: 1000 }, 1000), ["minimum"]);
  assert.deepEqual(why(calm, 100, { ordered: [40, 45, 30] }), ["most"]);
  assert.deepEqual(why(calm, 100, { ordered: [40, 45] }), [], "two orders are no habit");
  const bills = [{ when: on(-40), unitCents: 200 }, { when: on(-10), unitCents: 220 }];
  assert.deepEqual(why(calm, 100, { bills }), ["price"]);
  assert.deepEqual(why(calm, 100, { bills, costs: false }), [], "a price is not spoken of to someone who may not see costs");
  assert.deepEqual(why(calm, 100, { sales: [{ line: 1, when: on(-20), who: "Fenwick", qty: 500 }, { line: 2, when: on(-10), who: "Harlow", qty: 90 }] }), ["one_sale"]);
});
test("once made, the same items do not come back the next morning, and the week after they do", () => {
  const inputs = { ...shop({ hand: 110 }), today: on(0) }, seat = seatOf({ role: "owner" }), b = see(inputs), [g] = b.suppliers;
  const r = makeOrders(inputs, { orders: [{ supplier: g.key, po: "PO-1", lines: g.rows.map((x) => ({ key: x.key, qty: x.order_qty, each: x.each, on_order: x.on_order })) }] }, { ont: mapFor(ontologyOf(inputs), seat), seat, day: on(0) });
  assert.ok(!r.say, r.say);
  const after = withMade({ ...inputs, setup: r.setup });
  for (const d of [0, 1, 2, 3, 4, 5]) assert.equal(see(after, on(d)).state, "none", `day ${d}`);
  assert.deepEqual(see(after, on(1)).made, { run: r.run, many: 1, day: on(0) });
  assert.equal(see(after, on(7)).made, null);
  assert.equal(see(after, on(7)).state, "orders");
});
test("with no count nothing is made up: what sold since it was last bought is said, and the count is asked for", () => {
  const b = see({ ...shop(), sheet: null });
  assert.equal(b.state, "count");
  const [row] = b.suppliers[0].rows;
  assert.equal(row.order_qty, null); assert.equal(row.last, on(-11)); assert.equal(row.since, 60);
  assert.match(buyingCard(buyingFor({ ...shop(), sheet: null, today: on(0) }, seatOf({ role: "owner" }))), /Send a stock count/);
});
test("a supplier nobody has given a time for is named, and the days typed for it are used", () => {
  const inputs = { ...shop(), pos: [] }, b = see(inputs);
  assert.equal(b.state, "none"); assert.deepEqual(b.noLead.map((x) => [x.supplier, x.items]), [["NORDEN", 1]]);
  const typed = see({ ...inputs, setup: { edits: [{ kind: "supplier", key: b.noLead[0].key, property: "lead_days", value: 10, day: on(-1) }] } });
  assert.equal(typed.state, "orders"); assert.equal(typed.noLead.length, 0);
});
test("a maker's materials are ordered from what its products use, and a material made of others uses those", () => {
  const recipes = [{ made: "A-1", item: "Resin", qty_per: 2 }, { made: "Resin", item: "Oil", qty_per: 0.5 }], rows = [{ line: 2, when: on(-1), who: "Fenwick", code: "A-1", what: "Paint", qty: 10 }];
  assert.deepEqual(usedRows(rows, recipes).map((r) => [r.code, r.qty]), [["Resin", 20], ["Oil", 10]]);
  assert.ok(usedRows([{ line: 1, when: on(0), who: "x", code: "a", what: "a", qty: 1 }], [{ made: "a", item: "a", qty_per: 1 }]).length < 10, "one made of itself stops");
  const inputs = shop();
  inputs.bills = inputs.bills.map((b) => ({ ...b, code: "RES", what: "Resin" })); inputs.pos = inputs.pos.map((p) => ({ ...p, code: "RES", what: "Resin" }));
  inputs.sheet = [{ ...inputs.sheet[0], code: "RES", what: "Resin", onHand: 150 }];
  inputs.setup.entered = { material: [{ id: "1", made: "A-1", item: "Resin", qty_per: 2 }] };
  const [row] = see(inputs).suppliers[0].rows;
  assert.equal(row.code, "RES"); assert.ok(row.order_qty > 200);
});
test("a manager who may not see costs gets the orders with no price; sales, office and warehouse get no card", () => {
  const inputs = { ...shop(), today: on(0) }, seat = seatOf({ role: "manager", sees_costs: false, sees_prices: false });
  inputs.bills = inputs.bills.map((b, i) => (i === 3 ? { ...b, unitCents: 300 } : b));
  assert.equal(seat.costs, false);
  const whole = ontologyOf(inputs), ont = mapFor(whole, seat), html = paperScreen(inputs, { thing: "stock", batch: "purchase_order" }, { ont, whole, business: "Invented Supply", mayPrint });
  assert.match(html, /This week's orders/); assert.ok(!html.includes('name="each"') && !html.includes("$") && !html.includes("price rose"));
  assert.ok(buyingFor(inputs, seat));
  for (const role of ["sales", "office", "warehouse"]) assert.equal(buyingFor(inputs, seatOf({ role })), null, role);
});
