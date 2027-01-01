// Lines worth a look (lib/odd.js): each figure here is worked out by hand from the lines above it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ontologyOf } from "./ontology.js";
import { oddCard, oddId, oddOf, oddSaid, rightAnswer } from "./odd.js";
import { businessScreen } from "./owner_business.js";

let line = 1;
const sale = (who, when, qty, unit, { code = "B", what = "Bracket", invoice = null, cents = null } = {}) => ({ line: ++line, who, invoice: invoice ?? `I${line}`, when, code, what, qty, unitCents: Math.round(unit * 100), cents: cents ?? Math.round(qty * unit * 100) });
const bill = (supplier, when, qty, unit, { code = "B", what = "Bracket", credit = false } = {}) => ({ line: ++line, supplier, when, code, what, qty, unitCents: Math.round(unit * 100), cents: Math.round(qty * unit * 100) * (credit ? -1 : 1), credit });
const mapOf = (rows, bills = []) => ontologyOf({ rows, bills, files: { invoices: "sales.csv", bills: "bills.csv" }, setup: {} });
const MONTHS = ["2025-06-10", "2025-07-10", "2025-08-10", "2025-09-10", "2025-10-10", "2025-11-10"];
const oak = MONTHS.map((d, k) => sale("Oak Mill", d, 100 + k, 42));
const said = (r) => oddSaid(r, "2025-12-01").join(" ");
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} is not ${b}`);

test("a slipped decimal in a price is found, with what the customer paid before and what it changes", () => {
  const [r, ...rest] = oddOf(mapOf([...oak, sale("Oak Mill", "2025-12-05", 100, 4.2)]));
  assert.equal(rest.length, 0);
  assert.equal(r.what, "price");
  near(r.worth, -3780);   // 100 x (4.20 - 42.00)
  assert.equal(said(r), "100 at $4.20 each. Oak Mill paid $42.00 the last 6 times. It reads like a slipped decimal. At $42.00 the line would come to $3,780 more.");
});

test("an ordinary rise is not odd, and a big one everyone got is a new price", () => {
  assert.deepEqual(oddOf(mapOf([...oak, sale("Oak Mill", "2025-12-05", 100, 46)])), []);
  const others = ["Fenn Tool", "Hale Works"].flatMap((w) => [...MONTHS.map((d) => sale(w, d, 50, 42)), sale(w, "2025-12-04", 50, 63)]);
  assert.deepEqual(oddOf(mapOf([...oak, ...others, sale("Oak Mill", "2025-12-05", 100, 63)])), []);
});

test("a customer new to an item is set against what others paid", () => {
  const ont = mapOf([...oak, sale("Reed Co", "2025-12-05", 10, 420)]);
  assert.match(said(oddOf(ont)[0]), /^10 at \$420\.00 each\. Others paid \$42\.00 the last 6 times\./);
});

test("a zero too many in a quantity", () => {
  const [r] = oddOf(mapOf([...oak, sale("Oak Mill", "2025-12-05", 1020, 42)]));
  assert.equal(r.what, "qty");
  assert.match(said(r), /^1,020 on one line\. Oak Mill usually takes about 102\. It reads like a zero too many\./);
});

test("boxes in place of pieces: the total is in line, so neither number is called wrong", () => {
  const [r] = oddOf(mapOf([...oak, sale("Oak Mill", "2025-12-05", 10, 420)]));
  assert.equal(r.what, "unit");
  assert.match(said(r), /counted another way/);
});

test("a line that does not multiply out, unless the whole file is like that", () => {
  const [r] = oddOf(mapOf([...oak, sale("Oak Mill", "2025-12-05", 100, 42, { cents: 430000 })]));
  assert.equal(said(r), "100 at $42.00 comes to $4,200.00. The line says $4,300.00.");
  const taxed = [...MONTHS, "2025-12-05"].map((d) => sale("Oak Mill", d, 100, 42, { cents: 454650 }));
  assert.deepEqual(oddOf(mapOf(taxed)), []);
});

const two = (who, when, invoice) => [sale(who, when, 40, 42, { invoice }), sale(who, when, 7, 5, { code: "H", what: "Hinge", invoice })];
test("an invoice entered twice is found when it comes far too soon after its match; the same order a month on is not", () => {
  const usual = MONTHS.flatMap((d, k) => two("Oak Mill", d, `A${k}`));
  assert.deepEqual(oddOf(mapOf(usual)), []);
  // six times before to the unit is a standing order: one that comes early says nothing
  assert.deepEqual(oddOf(mapOf([...usual, ...two("Oak Mill", "2025-11-12", "A9")])), []);
  const once = [...oak.slice(0, 5), ...two("Oak Mill", "2025-11-10", "A5"), ...two("Oak Mill", "2025-11-12", "A9")];
  const [r, ...rest] = oddOf(mapOf(once));
  assert.equal(rest.length, 0);
  assert.equal(said(r), "The invoice A9 of Nov 12 matches A5 of Nov 10 line for line: 2 lines, $1,715. If it is one order entered twice, they are charged $1,715 too much.");
  // credited back already: settled
  assert.deepEqual(oddOf(mapOf([...once, sale("Oak Mill", "2025-11-14", 1, -1715, { code: "CR", what: "Credit" })])), []);
});

test("two of one supplier's bills on one day, in a file with no bill numbers", () => {
  const pair = (d) => [bill("Dale Metals", d, 40, 8), bill("Dale Metals", d, 9, 3, { code: "S", what: "Steel" })];
  const [r, ...rest] = oddOf(mapOf([...oak, sale("Oak Mill", "2025-12-05", 100, 42)], [...MONTHS.slice(0, 5).map((d) => bill("Dale Metals", d, 40, 8)), ...pair("2025-11-10"), ...pair("2025-11-10")]));
  assert.equal(rest.length, 0);
  assert.equal(said(r), "Two bills of Nov 10 match line for line: 2 lines, $347 each. If it is one delivery entered twice, you would pay $347 too much.");
});

test("free lines, credits and lines older than 4 weeks are left alone", () => {
  const rows = [...oak, sale("Oak Mill", "2025-12-01", 100, 0), sale("Oak Mill", "2025-12-02", 100, -42), sale("Oak Mill", "2025-12-05", 100, 42)];
  assert.deepEqual(oddOf(mapOf(rows, [...MONTHS.map((d) => bill("Dale Metals", d, 100, 8)), bill("Dale Metals", "2025-12-05", 100, 80, { credit: true })])), []);
  const old = [...oak.slice(0, 5), sale("Oak Mill", "2025-10-20", 100, 4.2), oak[5], sale("Oak Mill", "2025-12-05", 100, 42)];
  assert.deepEqual(oddOf(mapOf(old)), []);
});

test("what looks wrong in a figure is on no screen: not the map, nor the customer's, item's or line's own page (Hagen, 2026-12-31)", () => {
  const inputs = { rows: [...oak, sale("Fenn Tool", "2025-11-20", 5, 42), sale("Oak Mill", "2025-12-05", 100, 4.2)], bills: [], files: {}, setup: {} }, ont = ontologyOf(inputs);
  const has = (params) => /Worth a look/.test(businessScreen(inputs, params));
  assert.ok(oddOf(ont).length > 0 && /Worth a look/.test(oddCard(ont)), "it can still be worked out, or this proves nothing");
  for (const at of [{}, { thing: "customer", key: "Oak Mill" }, { thing: "item", key: "B" }, { thing: "order_line", key: oddOf(ont)[0].key }, { thing: "customer", key: "Fenn Tool" }]) assert.ok(!has(at), JSON.stringify(at));
  assert.equal(oddCard(ont, { thing: "order", key: "I2" }), "");
  const bad = ontologyOf({ ...inputs, rows: inputs.rows.map((r) => (r.who === "Oak Mill" ? { ...r, who: "<b>Oak" } : r)) });
  assert.doesNotMatch(oddCard(bad), /<b>Oak/);
});

test("how a business runs is not odd: a rise on several items, a quantity price, a discount, a price of part of a cent", () => {
  const items = [["B", 42], ["H", 5], ["S", 12], ["G", 90]];
  const costs = items.flatMap(([code, u]) => [...MONTHS.map((d) => bill("Dale Metals", d, 100, u, { code, what: code })), bill("Dale Metals", "2025-12-02", 100, u * 1.3, { code, what: code })]);
  assert.deepEqual(oddOf(mapOf([...oak, sale("Oak Mill", "2025-12-05", 100, 42)], costs)), []);
  // one of them moved by itself: that one is worth a look
  const alone = costs.map((b) => (b.when === "2025-12-02" && b.code !== "B" ? { ...b, unitCents: b.unitCents / 1.3, cents: b.cents / 1.3 } : b));
  assert.deepEqual(oddOf(mapOf([...oak, sale("Oak Mill", "2025-12-05", 100, 42)], alone)).map((r) => [r.what, r.item]), [["price", "b"]]);
  assert.deepEqual(oddOf(mapOf([...oak, sale("Oak Mill", "2025-12-05", 300, 30)])), []);
  assert.deepEqual(oddOf(mapOf([...oak, sale("Oak Mill", "2025-12-05", 100, 42, { cents: 378000 })])), []);
  const screws = [...MONTHS, "2025-12-05"].map((d) => ({ ...sale("Oak Mill", d, 10000, 0.01), cents: 12500 }));
  assert.deepEqual(oddOf(mapOf([...oak, ...screws])), []);
});

test("an earlier slip does not hide the next one", () => {
  const rows = [...oak.slice(0, 5), sale("Oak Mill", "2025-10-20", 100, 4.2), oak[5], sale("Oak Mill", "2025-12-05", 100, 4.2)];
  assert.deepEqual(oddOf(mapOf(rows)).map((r) => r.what), ["price"]);
});

test("part of a unit is said as it is, and what others paid leaves the customer's own lines out", () => {
  const hours = [...MONTHS.map((d) => sale("Oak Mill", d, 12.5, 85, { code: "L", what: "Labor" })), sale("Oak Mill", "2025-12-05", 12.5, 85, { code: "L", what: "Labor", cents: 120000 })];
  assert.equal(said(oddOf(mapOf(hours))[0]), "12.5 at $85.00 comes to $1,062.50. The line says $1,200.00.");
  const mix = [...oak, sale("Reed Co", "2025-09-01", 10, 20), sale("Reed Co", "2025-10-01", 10, 20), sale("Reed Co", "2025-12-05", 10, 4.2)];
  assert.match(said(oddOf(mapOf(mix))[0]), /Others paid \$42\.00 the last 6 times/);
});

const press = (html, words) => JSON.parse(`"${html.match(new RegExp(`data-join="([^"]*)"[^>]*>${words}<`))[1].replaceAll("&quot;", '\\"').replaceAll("&#39;", "'")}"`);
test("a line the owner says is right is not shown again, on any page or in the next file, until they ask for it back", () => {
  const slip = sale("Oak Mill", "2025-12-05", 100, 4.2), ont = mapOf([...oak, slip]), may = { may: true };
  const kept = rightAnswer(ont, { business: "Us" }, press(oddCard(ont, {}, may), "This is right"));
  assert.deepEqual([kept.setup.business, kept.setup.right.length, kept.log.what, kept.log.detail.who, kept.shown], ["Us", 1, "odd_right", "oak mill", {}]);
  const right = kept.setup.right, after = oddCard(ont, {}, { may: true, right });
  assert.doesNotMatch(after, /slipped decimal/);
  assert.match(after, /You said 1 line is right\./);
  assert.equal(oddCard(ont, {}, { right }), "", "someone who can't answer sees nothing where nothing is left");
  assert.doesNotMatch(oddCard(ont, { thing: "customer", key: "oak mill" }, { may: true, right }), /slipped decimal/);
  // the next export numbers its lines afresh; the line is known by what is on it
  const again = mapOf([...oak, slip].map((r) => ({ ...r, line: r.line + 500 })));
  assert.equal(oddCard(again, {}, { right }), "");
  // changed since, it is another line
  assert.match(oddCard(mapOf([...oak, { ...slip, unitCents: 840, cents: 84000 }]), {}, { right }), /\$8\.40 each/);
  const back = rightAnswer(ont, kept.setup, press(after, "Show it again"));
  assert.deepEqual([back.setup.right, back.log.what], [[], "odd_again"]);
  assert.match(oddCard(ont, {}, { may: true, right: back.setup.right }), /slipped decimal/);
});

test("an answer from a customer's page goes back to it, and a key no button carries keeps nothing", () => {
  const ont = mapOf([...oak, sale("Oak Mill", "2025-12-05", 100, 4.2)]), of = { thing: "customer", key: "oak mill" };
  assert.deepEqual(rightAnswer(ont, {}, press(oddCard(ont, of, { may: true }), "This is right")).shown, of);
  for (const key of ["odd|", "odd|{}", "odd|null", 'odd|["nope","",""]', 'odd|["again","",""]', 'odd|["again",{"toString":1},"x"]', 'odd|["again"]', `odd|${JSON.stringify([oddId(ont, oddOf(ont)[0]), "customer", "someone else"])}`]) {
    const r = rightAnswer(ont, {}, key);
    assert.ok(r.say && !r.setup, key);
  }
  assert.doesNotMatch(oddCard(ont, {}), /<button/, "no button without the right to answer");
});

test("a line said right stays gone through a join, a new spelling, another order and an identical one; a changed price does not", () => {
  const may = { may: true }, keep = (rows, bills, setup = {}) => { const ont = ontologyOf({ rows, bills, setup }); return rightAnswer(ont, setup, press(oddCard(ont, {}, may), "(?:This is right|Not a repeat)")).setup; };
  const see = (rows, bills, setup) => oddCard(ontologyOf({ rows, bills, setup }), {}, { right: setup.right });
  // the customer's name joined to another spelling after the answer
  const mil = MONTHS.map((d, k) => sale("Oak Mil", d, 100 + k, 42)), slip = sale("Oak Mil", "2025-12-05", 100, 4.2);
  const setup = keep([...mil, slip], []);
  assert.equal(see([...mil, slip], [], { ...setup, aliases: { customer: { "Oak Mil": "Oak Mill" } } }), "");
  // a newer line that writes the same item another way
  assert.equal(see([...mil, slip, sale("Zed Co", "2025-12-06", 3, 42, { what: "BRACKET, STEEL" })], [], setup), "");
  // two bills of one day that match, in either order
  const pair = (no) => [["B", "Bracket", 40, 42], ["H", "Hinge", 7, 5], ["W", "Washer", 90, 1]].map(([code, what, qty, unit]) => ({ ...bill("Dale", "2025-12-05", qty, unit, { code, what }), bill: no }));
  const past = MONTHS.map((d) => bill("Dale", d, 3, 9, { code: "Z", what: "Zinc" })), a = pair("T1"), b = pair("T2"), twice = keep([], [...past, ...a, ...b]);
  assert.equal(twice.right.length, 1);
  assert.equal(see([], [...past, ...b.reverse(), ...a.reverse()], twice), "");
  // a line that doesn't add up, its unit price changed since
  const wrong = sale("Oak Mill", "2025-12-05", 100, 42, { cents: 500000 }), said = keep([...oak, wrong], []);
  assert.equal(see([...oak, wrong], [], said), "");
  assert.match(see([...oak, { ...wrong, unitCents: 3000 }], [], said), /comes to \$3,000/);
});
