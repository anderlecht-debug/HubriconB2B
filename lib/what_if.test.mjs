// Try a change first (lib/what_if.js): each figure here is worked out by hand from the lines above it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ontologyOf } from "./ontology.js";
import { tryCard, tryChange, trySaid } from "./what_if.js";
import { ROLES, seatOf } from "./access.js";
import { readOwn } from "./own.js";
import { businessParams, businessScreen } from "./owner_business.js";

let line = 1;
const sale = (who, when, code, what, qty, unit) => ({ line: ++line, who, invoice: `I${line}`, when, code, what, qty, unitCents: unit * 100, cents: Math.round(qty * unit * 100) });
const bill = (supplier, when, code, what, unit) => ({ line: ++line, supplier, when, code, what, qty: 100, unitCents: unit * 100, cents: unit * 10000, credit: false });
const rows = [
  sale("Oak Mill", "2024-01-05", "B", "Bracket", 999, 10),     // over a year before the last day: not counted
  sale("Oak Mill", "2025-06-01", "B", "Bracket", 40, 9),
  sale("Oak Mill", "2025-09-01", "B", "Bracket", 60, 10),      // its price now: $10
  sale("Fenn Tool", "2025-10-01", "B", "Bracket", 100, 12),
  sale("Fenn Tool", "2025-10-02", "H", "Hinge", 10, 5),        // no cost on file
  sale("Oak Mill", "2025-12-01", "G", "Gate", 10, 100),        // made from steel, entered as a material
];
const bills = [bill("Dale Metals", "2025-08-01", "B", "Bracket", 8), bill("Dale Metals", "2025-08-01", "S", "Steel", 4)];
const setup = { entered: { material: [{ id: "M-1", made: "Gate", item: "Steel", qty_per: 15 }] } };
const inputs = (extra = {}) => ({ rows, bills, files: { invoices: "sales.csv", bills: "bills.csv" }, setup: { ...setup, ...extra } });
const ont = ontologyOf(inputs());
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} is not ${b}`);

test("a price up 5%: the last year's units at each customer's last price, and the share of units it can lose", () => {
  const r = tryChange(ont, "item", "B", { price: "5%" });
  near(r.now, 600);              // Oak 100 x (10 - 8), Fenn 100 x (12 - 8)
  near(r.then, 710);             // Oak 100 x 2.50, Fenn 100 x 4.60
  near(r.even.lose, (110 / 710) * 100);
  assert.deepEqual(r.rows.map((x) => [x.title, x.units]), [["Fenn Tool", 100], ["Oak Mill", 100]]);
  // the claim itself: with that share of units gone, the owner keeps what they keep today
  near(r.then * (1 - r.even.lose / 100), r.now);
});

test("a price down: how much more must be sold, and a price under cost never makes it up", () => {
  const r = tryChange(ont, "item", "B", { price: "-5" });
  near(r.then, 490);
  near(r.then * (1 + r.even.sell / 100), r.now);
  const u = tryChange(ont, "item", "B", { price: "-50" });
  assert.equal(u.even.never, true);
  assert.match(trySaid(u).join(" "), /2 prices your customers pay would go under cost/);
});

test("a supplier's rise reaches what is bought from it and what is made from that, and says the price that covers it", () => {
  const r = tryChange(ont, "supplier", "Dale Metals", { cost: "10" });
  // Bracket 200 x 0.80 = 160; Gate 10 x 15 x 0.40 = 60
  near(r.change, -220);
  assert.deepEqual(r.rows.map((x) => x.title), ["Bracket", "Gate"]);
  near(r.cover, (220 / 3200) * 100);   // 1,000 + 1,200 + 1,000 of sales
  const covered = tryChange(ont, "supplier", "Dale Metals", { cost: "10", price: String(r.cover) });
  near(covered.change, 0);
  // the share it can lose is set against the cost rise with prices left alone, not against today
  assert.match(trySaid(r).join(" "), /have to be 6\.9% above what they are now/, "6.875% said as at least 6.9%");
  near(covered.then * (1 - covered.even.lose / 100), r.then);
});

test("a material's cost moves the item made from it", () => {
  const r = tryChange(ont, "item", "S", { cost: "50" });
  near(r.now, 400); near(r.then, 100);
  assert.deepEqual(r.rows.map((x) => x.title), ["Gate"]);
});

test("an agreed price stays as agreed while it holds, and moves once it has ended", () => {
  const with_ = (to) => ontologyOf(inputs({ entered: { ...setup.entered, agreed_price: [{ id: "A-1", account: "Oak Mill", item: "Bracket", unit_price_usd: 10, from: "2025-01-01", ...(to ? { to } : {}) }] } }));
  const r = tryChange(with_(null), "item", "B", { price: "5" });
  near(r.change, 60); assert.equal(r.held, 1);
  near(r.then - (r.even.lose / 100) * 100 * 4.6, r.now);   // only Fenn's units are at risk
  near(tryChange(with_("2025-11-01"), "item", "B", { price: "5" }).change, 110);
});

test("an item with no cost is left out of what is kept, and said; alone, it is said as what is invoiced", () => {
  const r = tryChange(ont, "customer", "Fenn Tool", { price: "10" });
  near(r.now, 400); near(r.then, 520); assert.equal(r.no_cost, 1); near(r.no_cost_sales, 5);
  const h = tryChange(ont, "item", "H", { price: "10" });
  assert.equal(h.by_cost, false); near(h.now, 50); near(h.then, 55); assert.equal(h.even, null);
  assert.match(tryChange(ont, "item", "H", { cost: "10" }).say, /no full unit cost on file for Hinge/);
  assert.match(tryCard(ont, "item", "h", { price: "10", cost: "3" }), /The cost change you tried is not in it/);
  // a supplier nothing sold is linked to: what to add, not a zero
  const loose = ontologyOf({ ...inputs({ entered: {} }), bills: [bill("Dale Metals", "2025-08-01", "S", "Steel", 4)] });
  assert.match(tryChange(loose, "supplier", "Dale Metals", { cost: "10" }).say, /linked by what it is made of/);
});

// the odd lines a second check found (2026-12-21), each on Bracket at $10 and $8 of cost
const odd = (sales, { bills: bs = [bill("Dale Metals", "2025-08-01", "B", "Bracket", 8)], entered = {}, edits } = {}) => ontologyOf({ rows: sales, bills: bs, files: {}, setup: { entered, ...(edits ? { edits } : {}) } });
const oak = (qty, unit, extra = {}) => ({ ...sale("Oak Mill", "2025-09-01", "B", "Bracket", qty, unit), ...extra });

test("free lines, credits, discounts and prices of part of a cent count as they were", () => {
  let r = tryChange(odd([oak(100, 10), oak(50, 0)]), "item", "B", { price: "5" });
  near(r.now, -200); near(r.change, 50);
  r = tryChange(odd([oak(100, 10), oak(60, 10, { cents: -60000 })]), "item", "B", { price: "5" });
  near(r.now, 80); near(r.then, 100);
  r = tryChange(odd([oak(100, 10, { cents: 90000 })]), "item", "B", { price: "5" });
  near(r.now, 100); near(r.then, 145);
  const washer = { ...bill("Dale Metals", "2025-08-01", "B", "Bracket", 0.02), qty: 100000, cents: 240000 };
  r = tryChange(odd([oak(100000, 0.03, { cents: 340000 })], { bills: [washer] }), "item", "B", { price: "5" });
  near(r.now, 1000); near(r.change, 170);
});

test("a free line on the last bill is not a cost of nothing", () => {
  const r = tryChange(odd([oak(100, 10)], { bills: [bill("Dale Metals", "2025-08-01", "B", "Bracket", 8), bill("Dale Metals", "2025-08-20", "B", "Bracket", 0)] }), "item", "B", { price: "-10" });
  near(r.now, 200); near(r.even.sell, 100);
});

test("two suppliers: only the share this one billed moves, and the earlier one is reached too", () => {
  const o = odd([oak(200, 10)], { bills: [bill("Ann Steel", "2025-07-01", "B", "Bracket", 7), bill("Dale Metals", "2025-08-01", "B", "Bracket", 8)] });
  near(tryChange(o, "supplier", "Dale Metals", { cost: "10" }).change, -80);
  const ann = tryChange(o, "supplier", "Ann Steel", { cost: "10" });
  near(ann.change, -70); assert.equal(ann.shared, 1);
});

const gate = sale("Oak Mill", "2025-12-01", "G", "Gate", 10, 100), steel = bill("Dale Metals", "2025-08-01", "S", "Steel", 4);
test("what an item is made of: a part with no cost is said, a part of a part is reached, and a change lands once", () => {
  const short = odd([gate], { bills: [steel], entered: { material: [{ id: "M-1", made: "Gate", item: "Steel", qty_per: 15 }, { id: "M-2", made: "Gate", item: "Paint", qty_per: 1 }] } });
  assert.match(tryChange(short, "supplier", "Dale Metals", { cost: "10" }).say, /no full unit cost on file for Gate/);
  const nested = { material: [{ id: "M-1", made: "Gate", item: "Frame", qty_per: 1 }, { id: "M-2", made: "Frame", item: "Steel", qty_per: 15 }] };
  near(tryChange(odd([gate], { bills: [steel], entered: nested }), "supplier", "Dale Metals", { cost: "10" }).change, -60);
  const once = odd([gate], { bills: [steel], entered: { material: [{ id: "M-1", made: "Gate", item: "Steel", qty_per: 15 }] }, edits: [{ kind: "item", key: "g", property: "supplier", value: "Dale Metals", day: "2025-12-01" }] });
  near(tryChange(once, "supplier", "Dale Metals", { cost: "10" }).change, -60);
  const loop = odd([gate], { bills: [steel], entered: { material: [{ id: "M-1", made: "Gate", item: "Frame", qty_per: 1 }, { id: "M-2", made: "Frame", item: "Gate", qty_per: 1 }] } });
  assert.ok(tryChange(loop, "item", "G", { price: "5" }).ok);
});

test("a sold material: its price moves it alone; its cost moves both, and the price that covers it is over both", () => {
  const o = odd([gate, sale("Oak Mill", "2025-12-01", "S", "Steel", 5, 6)], { bills: [steel], entered: { material: [{ id: "M-1", made: "Gate", item: "Steel", qty_per: 15 }] } });
  const p = tryChange(o, "item", "S", { price: "5" });
  near(p.now, 10); near(p.change, 1.5); assert.equal(p.rows.length, 1);
  const c = tryChange(o, "item", "S", { cost: "10" });
  near(c.change, -62); near(c.cover, (62 / 1030) * 100);
});

test("the limits are said against what they are measured from, and the warning counts each customer's price", () => {
  const r = tryChange(ont, "item", "B", { price: "-2", cost: "5" });
  assert.match(trySaid(r).join(" "), /to keep as much as with the cost change and your prices left alone/);
  const o = odd([oak(100, 20), sale("Fenn Tool", "2025-09-01", "B", "Bracket", 10, 8.2)]);
  assert.match(trySaid(tryChange(o, "supplier", "Dale Metals", { cost: "10" })).join(" "), /1 price your customers pay would go under cost/);
  const held = odd([oak(100, 10), sale("Fenn Tool", "2025-09-01", "B", "Bracket", 100, 10)], { entered: { agreed_price: [{ id: "A-1", account: "Oak Mill", item: "Bracket", unit_price_usd: 10, from: "2025-01-01" }] } });
  assert.match(trySaid(tryChange(held, "item", "B", { cost: "10" })).join(" "), /apart from agreed prices, would have to be 16% above/);
  // the files reach back over a year, though this item's first sale in the window does not
  assert.equal(tryChange(ont, "item", "G", { price: "5" }).days, 365);
});

test("what is not a percent, or not there, is said in plain words", () => {
  assert.match(tryChange(ont, "item", "B", {}).say, /Say how much/);
  assert.match(tryChange(ont, "item", "B", { price: "a lot" }).say, /as a percent/);
  assert.match(tryChange(ont, "item", "B", { price: "900" }).say, /-90 to 200/);
  assert.match(tryChange(ont, "item", "nothing", { price: "5" }).say, /isn't in your files/);
  assert.match(tryChange(ont, "order", "I1", { price: "5" }).say, /Open an item/);
  const none = ontologyOf({ ...inputs(), rows: rows.map((r) => ({ ...r, qty: null })) });
  assert.match(tryChange(none, "item", "B", { price: "5" }).say, /no quantity/);
});

test("in the app: the form is on the thing's page, the answer comes from the address, and nothing in it is trusted", () => {
  assert.match(businessScreen(inputs(), { thing: "item", key: "b" }), /form class="ob-act-f" data-try data-kind="item"/);
  assert.doesNotMatch(businessScreen(inputs(), { thing: "order", key: "i3" }), /data-try/);
  const p = businessParams("thing=item&key=b&price=5&cost=");
  assert.deepEqual(p.asked, { price: "5", cost: "" });
  const html = businessScreen(inputs(), p);
  assert.match(html, /Bracket: price up 5%/); assert.match(html, /\+\$110/); assert.match(html, /You could lose up to 15.4% of the units/);
  assert.equal((html.match(/<form class="ob-act-f" data-try/g) ?? []).length, 1);
  assert.equal(businessParams("thing=order&key=x&price=5").asked, undefined);
  assert.doesNotMatch(tryCard(ont, "item", "b", { price: '"><img>' }), /<img>/);
});

test("beside the documents: an order prints and a customer is tried, and neither address opens the other", () => {
  const order = businessScreen(inputs(), { thing: "order", key: "i3" });
  assert.match(order, />Print packing list</); assert.doesNotMatch(order, /data-try/);
  const p = businessParams("thing=customer&key=oak+mill&price=5");
  assert.equal(p.doc, undefined);
  assert.match(businessScreen(inputs(), p), /Oak Mill: prices up 5%/);
  const d = businessParams("thing=order&key=i3&doc=packing_list&price=5");
  assert.equal(d.asked, undefined);
  assert.doesNotMatch(businessScreen(inputs(), d), /ob-try/);
  assert.equal(businessParams("thing=constructor&key=x&price=5").asked, undefined);
});

test("on a list, the change is on every one of them together, and comes to what each comes to alone", () => {
  const one = (kind, key, asked) => tryChange(ont, kind, key, asked).change, all = (kind, keys, asked) => tryChange(ont, kind, keys, asked);
  const both = all("customer", ["oak mill", "fenn tool"], { price: "5" });
  near(both.change, one("customer", "oak mill", { price: "5" }) + one("customer", "fenn tool", { price: "5" }));
  assert.deepEqual([both.title, both.by, both.several], ["2 customers", "item", true]);
  // a sold item and a material together: the bracket's own price, and the price of the gate the steel goes into
  const items = all("item", ["b", "s"], { price: "10", cost: "10" });
  near(items.change, one("item", "b", { price: "10", cost: "10" }) + one("item", "s", { price: "10", cost: "10" }));
  assert.deepEqual(items.rows.map((x) => x.title).sort(), ["Bracket", "Gate"]);
  // a gate and the steel it is made of: its cost moves once
  near(all("item", ["g", "s"], { cost: "50" }).change, one("item", "s", { cost: "50" }));
  // one on the list reads as that one's own page does, a row an item
  near(all("item", ["b"], { price: "5" }).change, one("item", "b", { price: "5" }));
  assert.match(all("item", [], { price: "5" }).say, /no items on this list now/);
  assert.match(all("item", ["nobody"], { price: "5" }).say, /no items on this list now/);
});

test("two suppliers of one item: with both on the list its whole cost moves, with one only that one's share", () => {
  const two = ontologyOf({ ...inputs(), bills: [...bills, bill("Zinc Co", "2025-09-01", "B", "Bracket", 8)] });
  const dale = tryChange(two, "supplier", ["dale metals"], { cost: "10" }), both = tryChange(two, "supplier", ["dale metals", "zinc co"], { cost: "10" });
  near(dale.change, -(200 * 0.4 + 60));
  near(both.change, -(200 * 0.8 + 60));
  assert.deepEqual([dale.shared, both.shared], [1, 0]);
});

test("a built list offers the change on all it shows, its filters kept, and answers above its rows", () => {
  const got = readOwn({ asked: "what do we sell", name: "Items we sell", tool: { name: "Items we sell", of: "item", where: [{ property: "sold", op: "=", value: true }], filters: ["item"], blocks: [{ id: "t", block: "table", show: ["item", "units"] }] } }, inputs());
  assert.ok(got.own, JSON.stringify(got));
  const own = [got.own];
  const see = (text) => businessScreen({ ...inputs(), own }, businessParams(text));
  const plain = see("tool=Items+we+sell");
  assert.match(plain, /Try a change on all \d/, plain.slice(0, 600));
  const some = see("tool=Items+we+sell&f.item=Bracket");
  assert.match(some, /Try a change on it/);
  assert.match(some, /data-try data-to="#business\?tool=Items\+we\+sell&amp;f\.item=Bracket"/);
  const tried = see("tool=Items+we+sell&f.item=Bracket&price=5");
  assert.match(tried, /1 item: prices up 5%/);
  assert.match(tried, /You keep \$110 more/);
  const gone = see("tool=Items+we+sell&f.item=Nothing&price=5");
  assert.match(gone, /There are no items on this list now/);
  assert.doesNotMatch(gone, /Try another/);
  assert.match(see("tool=Items+we+sell&price=lots"), /Give the price change as a percent/);
});

test("a made item and its own material on one list: the item's whole cost moves by what was asked, once", () => {
  const made = ontologyOf({ rows: [sale("Oak Mill", "2025-12-01", "G", "Gate", 10, 200)], bills: [bill("Dale", "2025-08-01", "S", "Steel", 4), bill("Dale", "2025-08-01", "W", "Wood", 100)],
    setup: { entered: { material: [{ id: "M-1", made: "Gate", item: "Steel", qty_per: 15 }, { id: "M-2", made: "Gate", item: "Wood", qty_per: 1 }] } } });
  for (const keys of [["g"], ["g", "s"], ["s", "g"], ["g", "s", "w"], ["g", "g"]]) near(tryChange(made, "item", keys, { cost: "10" }).change, -160);
  near(tryChange(made, "item", ["s"], { cost: "10" }).change, -60);
  assert.equal(tryChange(made, "item", ["g", "g", "s"], { cost: "10" }).title, "2 items");
});

test("a price change alone says nothing of a supplier's share, since the whole price moves", () => {
  const two = ontologyOf({ ...inputs(), bills: [...bills, bill("Zinc Co", "2025-09-01", "B", "Bracket", 8)] });
  assert.doesNotMatch(tryCard(two, "supplier", "dale metals", { price: "10" }), /Only the share/);
  assert.match(tryCard(two, "supplier", "dale metals", { cost: "10" }), /Only the share billed by this one moves/);
});

test("someone who may not see costs and prices both opens the list with no change to try, whatever the address says", () => {
  const got = readOwn({ asked: "what do we sell", name: "Items we sell", tool: { name: "Items we sell", of: "item", blocks: [{ id: "t", block: "table", show: ["item", "units"] }] } }, inputs());
  const see = (role) => businessScreen({ ...inputs(), own: [got.own] }, businessParams("tool=Items+we+sell&price=5"), { seat: seatOf({ role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices }) });
  assert.match(see("owner"), /You keep \$/);
  for (const role of ["sales", "office", "warehouse"]) {
    const html = see(role);
    assert.match(html, /Items we sell/, `${role} opens it`);
    assert.doesNotMatch(html, /Try a change|You keep|data-try/, role);
  }
});
