/** This week's orders (lib/buying.js): what is ordered for a week ahead, what is pointed at, and who is shown it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buyingOf, lineOf, weekOf } from "./buying.js";
import { buyingCard } from "./buying_card.js";
import { gapsOf } from "./map_gaps.js";
import { ontologyOf } from "./ontology.js";
import { seatOf } from "./access.js";
import { buyingFor, paperScreen } from "./owner_paperwork.js";
import { mapFor, mayPrint } from "./owner_business.js";
import { ordersLine } from "./owner.js";
import { hubrisState } from "./hubris_state.js";
import { staffView } from "./staff_today.js";
import { ownerPage } from "./owner_page.js";
import { freshState } from "./today_screen.js";
import { makeOrders } from "./paperwork.js";
import { withMade } from "./made_orders.js";
import { stockOf } from "./stock.js";
import { usedRows } from "./made_of.js";
import { AMOUNTS } from "./order_amounts.js";

// what is held here is the amounts to order, which are off until they are switched on
AMOUNTS.on = true;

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
const ids = (b) => b.suppliers.flatMap((g) => g.rows.flatMap((r) => (r.check ? [r.check.id] : [])));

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
test("with everything steady no number is in doubt, and the card says so with no dollars", () => {
  const b = see(shop({ hand: 110 }));
  assert.equal(b.state, "orders"); assert.deepEqual(ids(b), []);
  const html = buyingCard(buyingFor({ ...shop({ hand: 110 }), today: on(0) }, seatOf({ role: "owner" })));
  assert.match(html, /1 item from 1 supplier\. Nothing in your files puts a number in doubt\./); assert.match(html, /Look over the order</); assert.ok(!html.includes("$"));
});
test("what puts the number in doubt is one reason, and a day, a pack or a price is only said", () => {
  const p = { onHand: 40, onOrder: 0, coverDays: 4, runsOut: on(1), leadDays: 10, reviewDays: 7, trend: "steady", perDay: 10, perWeek: 70, recentPerWeek: 70, beforePerWeek: 70, need: 100, minOrder: null };
  const why = (more, qty = 100, ctx = {}) => { const l = lineOf({ ...p, ...more }, qty, { asOf: on(-3), today: on(0), ...ctx }); return [...(l.check ? [`check ${l.check.id}`] : []), ...l.facts.map((o) => o.id)]; };
  assert.deepEqual(why({}), ["late"]);
  assert.deepEqual(why({ onOrder: 200, dry: on(24) }), [], "one on its way in time is not late");
  assert.deepEqual(why({ onOrder: 5, dry: on(1) }), ["late"], "and one that does not come in time is");
  const calm = { runsOut: on(30), onHand: 300 };
  assert.deepEqual(why(calm), []);
  assert.deepEqual(why({ ...calm, check: { id: "quiet", says: "", look: "" }, moves: 100 }), ["check quiet"]);
  assert.deepEqual(why({ ...calm, minOrder: 1000 }, 1000), ["minimum"]);
  assert.deepEqual(why(calm, 100, { ordered: [40, 45, 30] }), ["most"]);
  assert.deepEqual(why(calm, 100, { ordered: [40, 45] }), [], "two orders are no habit");
  const bills = [{ when: on(-40), unitCents: 200 }, { when: on(-10), unitCents: 220 }];
  assert.deepEqual(why(calm, 100, { bills }), ["price"]);
  assert.deepEqual(why(calm, 100, { bills, costs: false }), [], "a price is not spoken of to someone who may not see costs");
  assert.deepEqual(why(calm, 100, { sales: [{ line: 1, when: on(-20), who: "Fenwick", qty: 500 }, { line: 2, when: on(-10), who: "Harlow", qty: 90 }] }), ["check one_sale"]);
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
test("an order Today says never came is said on the orders too, where it still counts, and nothing claims the shelf will last", () => {
  const lost = (qty) => { const s = { ...shop({ hand: 40 }), today: on(0) }; return { ...s, pos: [...s.pos, ...[190, 160, 130, 100, 80].map((d, i) => ({ line: 20 + i, po: `P-${i}`, supplier: "NORDEN", code: "B-9", what: "Washers", qty: 5, ordered: on(-d), received: on(-d + 10) })), { line: 9, po: "P-LOST", supplier: "NORDEN", code: "A-1", what: "Hex nuts", qty, ordered: on(-42), received: null }] }; };
  const seat = seatOf({ role: "owner" }), screen = (inputs) => { const whole = ontologyOf(inputs); return paperScreen(inputs, { thing: "stock", batch: "purchase_order" }, { ont: mapFor(whole, seat), whole, business: "Invented Supply", mayPrint }); };
  // all of what is needed rests on it: nothing is ordered, and the item is named with a way to order it again
  const all = lost(400);
  assert.deepEqual(gapsOf({ inputs: all }).filter((g) => g.kind === "not_arrived").map((g) => g.title), ["P-LOST from Norden never came"]);
  const b = see(all);
  assert.equal(b.state, "none"); assert.deepEqual(b.late.map((x) => [x.item, x.po, x.qty]), [["Hex nuts", "P-LOST", 400]]);
  const card = buyingCard(buyingFor(all, seat));
  assert.match(card, /1 item is left off because an order that is overdue still counts/); assert.doesNotMatch(card, /lasts until/);
  assert.match(screen(all), /Order again<\/a>/); assert.doesNotMatch(screen(all), /lasts until/);
  // part of it does: the number rests on it, so it is one to check
  const some = see(lost(60)), [row] = some.suppliers[0].rows;
  assert.equal(row.check.id, "overdue"); assert.deepEqual(row.facts.map((o) => o.id), ["late"]); assert.deepEqual(some.late, []);
  assert.match(screen(lost(60)), /60 ordered Apr 20 on P-LOST are overdue, and still count as on order/);
  // one due any day is nobody's gap and nobody's note
  const due = { ...shop({ hand: 40 }), today: on(0) }, placed = (d) => ({ ...due, pos: [...due.pos, { line: 9, po: "P-SOON", supplier: "NORDEN", code: "A-1", what: "Hex nuts", qty: 400, ordered: on(d), received: null }] }), soon = placed(-12);
  assert.deepEqual(see(soon).late, []); assert.equal(gapsOf({ inputs: soon }).filter((g) => g.kind === "not_arrived").length, 0);
  assert.match(buyingCard(buyingFor(soon, seat)), /lasts until next week&#39;s order would arrive/);
  // but one due by the day of the count may be on the count already, and everything rests on it
  assert.match(buyingCard(buyingFor(placed(-13), seat)), /Hex nuts is not ordered, but check it\. P-SOON was due around May 29, close to your count\. Its 400 are counted as still to come/);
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
test("a manager is told what is low once: in this week's orders where there are any, never beside another count of it", () => {
  const inputs = { ...shop({ hand: 40 }), today: on(0) }, now = new Date(`${on(0)}T15:00:00Z`), view = (role) => staffView({ seat: seatOf({ role }), owner: { id: "u1", name: "Dana", business: "Invented Supply" }, userId: "u1" }, inputs, now), see = (role, folder = "open") => ownerPage(view(role), { desk: { ...freshState(), folder } });
  assert.match(see("manager", "card:orders"), /data-buying="orders"/); for (const f of ["open", "card:orders"]) assert.doesNotMatch(see("manager", f), /running low/i); assert.ok(!view("manager").gaps.some((g) => g.kind === "stock"));
  assert.equal(view("warehouse").gaps.filter((g) => g.kind === "stock").length, 1); assert.match(see("warehouse"), /Running low/); for (const f of ["open", "card:orders"]) assert.doesNotMatch(see("warehouse", f), /data-buying|This week&#39;s orders/);
});
test("Today never says nothing needs them over orders to make, and says anything graver first", () => {
  const buying = { state: "orders" }, quiet = { state: "quiet", line: "Nothing needs you right now." };
  assert.deepEqual(ordersLine({ ...quiet, buying }), { state: "live", line: "This week's orders are ready to look over." });
  assert.equal(ordersLine({ ...quiet, buying: { state: "none" } }), null); assert.equal(ordersLine(quiet), null);
  assert.equal(ordersLine({ state: "live", line: "One thing waits for your yes.", buying }), null);
  assert.equal(hubrisState({ state: "live", buying }).words, "This week's orders are ready."); assert.equal(hubrisState({ state: "live" }).words, "Nothing needs you right now.");
  assert.equal(hubrisState({ state: "live", buying, first: { total: 2 } }).words, "2 things in your files need a look.");
});

test("an order with a day given for it says the day it is coming, beside what to order", () => {
  const base = { ...shop({ hand: 40 }), today: on(0) }, b = see({ ...base, pos: [...base.pos, { line: 9, po: "P-DAY", supplier: "NORDEN", code: "A-1", what: "Hex nuts", qty: 45, ordered: on(-12), received: null, expected: on(6) }] });
  const row = b.suppliers.flatMap((g) => g.rows).find((r) => r.code === "A-1");
  assert.deepEqual(row.given, [{ po: "P-DAY", qty: 45, day: on(6) }]);
});
