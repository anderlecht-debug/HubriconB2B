// The first card on a customer's and an item's page (lib/map_cards.js): what each says set beside what Today says of the
// same file, beside a count made here by hand, and as each role may see it. Every name and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { ontologyOf } from "./ontology.js";
import { treeFrom } from "./tree_data.js";
import { costStep, firstCard, whatTheyBuy, whoBuysIt } from "./map_cards.js";

const DAY = 86400000, iso = (n) => new Date(Date.UTC(2026, 0, 5) + n * DAY).toISOString().slice(0, 10);
const href = (p) => `#${new URLSearchParams(p)}`;
const text = (h) => h.replace(/<\/(tr|p|header)>/g, "\n").replace(/<\/t[dh]>/g, "|").replace(/<[^>]+>/g, "").replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const said = (h) => text(/<div class="mc-say">([\s\S]*?)<\/div>/.exec(h)?.[1] ?? "").trim();
const rowsOf = (h) => text(/<tbody>([\s\S]*?)<\/tbody>/.exec(h)?.[1] ?? "").trim().split("\n").filter(Boolean).map((r) => r.split("|").slice(0, -1));
let line = 1;
const sale = (who, day, code, what, qty, unit, extra = {}) => ({ line: ++line, who, when: iso(day), invoice: `${who}-${day}`, code, what, qty, unitCents: unit, cents: qty * unit, ...extra });
const bill = (day, unit, extra = {}) => ({ line: ++line, supplier: "NORDEN", when: iso(day), code: "NUT", what: "Hex nuts", qty: 10, unitCents: unit, cents: unit * 10, credit: false, ...extra });
/** Orders every 7 days to the last, each with these items until the day given. */
const weekly = (who, last, items) => { const out = []; for (let d = 0; d <= last; d += 7) for (const [code, what, unit, until = last] of items) if (d <= until) out.push(sale(who, d, code, what, 1, unit)); return out; };
const buys = (inputs, key, o = {}) => whatTheyBuy(ontologyOf(inputs), inputs, key, { href, ...o }).html;
const buyers = (inputs, key, o = {}) => whoBuysIt(ontologyOf(inputs), key, { href, ...o }).html;
const OFFICE = { costs: false, prices: true }, FLOOR = { costs: false, prices: false }, COSTS = { costs: true, prices: false };

const { files } = build();
const HEN = { rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, bills: importBills(files[`${PREFIX}supplier-bills.csv`]).rows };

test("on a whole company every customer stands as Today says, orders as often, and its items add up to Today's year", () => {
  const ont = ontologyOf(HEN), SAID = { healthy: "On rhythm", slipping: "Slipping", lost: "Stopped ordering", won_back: "Came back" };
  let seen = 0;
  for (const a of treeFrom({ rows: HEN.rows }).accounts) {
    const { html } = whatTheyBuy(ont, HEN, a.name, { href }), label = /<b>([^<]+)\.<\/b>/.exec(html)?.[1];
    if (label) { assert.equal(label, SAID[a.state], a.name); seen += 1; }
    const gap = /every (\d+) days/.exec(said(html))?.[1];
    if (gap) assert.equal(+gap, Math.round(a.gap), a.name);
    const items = rowsOf(html), at = [...html.matchAll(/<th scope="col"[^>]*>/g)].length - 2, sum = items.reduce((s, r) => s + Number(r[at].replace(/[$,]/g, "")), 0);
    assert.ok(Math.abs(sum - a.yearCents / 100) <= items.length, `${a.name}: ${sum} beside ${a.yearCents / 100}`);
    assert.doesNotMatch(html, /[\u2013\u2014]|\brecords?\b|NaN|undefined|null/i);
  }
  assert.ok(seen > 30);
});

const JOE = [...weekly("Joe's Shop", 329, [["BIG", "Steel plate", 90000], ["OIL", "Cutting oil", 4500, 280], ["ROD", "Weld rod", 9000, 203]]), sale("Joe's Shop", 329, "ONE", "Vise", 1, 5000)];

test("a customer still ordering: what they stopped buying comes first, by dollars, each item opening its page", () => {
  const html = buys({ rows: JOE }, "joe's shop");
  assert.equal(said(html), "On rhythm. Last order Nov 30, 2026, usually every 7 days.\nStill ordering, but 2 items they used to buy have stopped. Worth asking about.");
  assert.deepEqual(rowsOf(html), [
    ["Weld rod", "Stopped", "Jul 27, 2026", "7 days", "$2,700", "$90.00"],
    ["Cutting oil", "Stopped", "Oct 12, 2026", "7 days", "$1,845", "$45.00"],
    ["Steel plate", "", "Nov 30, 2026", "7 days", "$43,200", "$900.00"],
    ["Vise", "", "Nov 30, 2026", "Bought once", "$50", "$50.00"]]);
  assert.match(html, /href="#thing=item&amp;key=rod"/);
});

test("a customer who has stopped altogether: said with the days, and no item is called stopped", () => {
  const rows = [...weekly("Ann's Mill", 200, [["BIG", "Steel plate", 90000], ["OIL", "Cutting oil", 4500, 100]]), ...weekly("Bo's Grill", 329, [["BIG", "Steel plate", 90000]])];
  const html = buys({ rows }, "ann's mill");
  assert.equal(said(html), "Stopped ordering. Usually orders every 7 days. Nothing since Jul 20, 2026: 133 days.");
  assert.doesNotMatch(html, /Stopped</);
});

test("a credit is not an order, a purchase or a price; it comes off the year", () => {
  const rows = [...JOE, sale("Joe's Shop", 330, "OIL", "Cutting oil", -2, 4000)];
  const html = buys({ rows }, "joe's shop");
  assert.match(said(html), /Last order Nov 30, 2026/);
  assert.deepEqual(rowsOf(html)[1], ["Cutting oil", "Stopped", "Oct 12, 2026", "7 days", "$1,765", "$45.00"]);
  assert.equal(buys({ rows: [sale("Only Credit", 1, "OIL", "Cutting oil", -1, 4000)] }, "only credit"), "");
});

test("too few orders to have a usual, or none for a long while, is never called on rhythm", () => {
  const two = [sale("New Shop", 300, "OIL", "Cutting oil", 1, 4500), sale("New Shop", 310, "OIL", "Cutting oil", 1, 4500), ...weekly("Bo's Grill", 329, [["BIG", "Steel plate", 90000]])];
  assert.equal(said(buys({ rows: two }, "new shop")), "Last order Nov 11, 2026, 19 days before the last day in your invoices.");
  const rare = [0, 90, 180].map((d) => sale("Rare Shop", d, "OIL", "Cutting oil", 1, 4500)).concat(weekly("Bo's Grill", 329, [["BIG", "Steel plate", 90000]]));
  assert.equal(said(buys({ rows: rare }, "rare shop")), "Last order Jul 4, 2026, 149 days before the last day in your invoices. They usually order every 90 days.");
});

test("a seat without prices: no dollar, no state read off dollars, and no order that says who is biggest", () => {
  // a customer whose orders shrank is slipping by dollars alone
  const rows = weekly("Lee's Fab", 329, [["BIG", "Steel plate", 90000]]).map((r) => (r.when > iso(310) ? { ...r, unitCents: 10000, cents: 10000 } : r));
  assert.match(said(buys({ rows }, "lee's fab")), /^Slipping\. Last order Nov 30, 2026, usually every 7 days\. Their last 3 orders averaged \$100, against \$900 over the 9 before\.$/);
  assert.equal(said(buys({ rows }, "lee's fab", { seat: FLOOR })), "On rhythm. Last order Nov 30, 2026, usually every 7 days.");
  const joe = buys({ rows: JOE }, "joe's shop", { seat: COSTS });
  assert.doesNotMatch(joe, /\$|Pays now|Last 12 months<\/th>/);
  assert.deepEqual(rowsOf(joe).map((r) => r[0]), ["Cutting oil", "Weld rod", "Steel plate", "Vise"], "the stopped ones, then the rest, each by name");
});

test("two spellings the owner joined are one customer's purchases", () => {
  const rows = JOE.map((r, i) => (i % 2 ? { ...r, who: "Joes Shoppe" } : r));
  const html = buys({ rows, setup: { aliases: { customer: { "Joes Shoppe": "Joe's Shop" } } } }, "joe's shop");
  assert.equal(said(html), said(buys({ rows: JOE }, "joe's shop")));
  assert.deepEqual(rowsOf(html), rowsOf(buys({ rows: JOE }, "joe's shop")));
});

// ── an item ──
const NUTS = {
  rows: [
    ...[0, 50, 120].map((d) => sale("Stays", d, "NUT", "Hex nuts", 10, 1500)),
    sale("Moved", 10, "NUT", "Hex nuts", 30, 1500), sale("Moved", 125, "NUT", "Hex nuts", 30, 1800),
    sale("First-timer", 126, "NUT", "Hex nuts", 5, 1700),
    sale("Not since", 40, "NUT", "Hex nuts", 2, 1400), sale("Moved", 126, "NUT", "Hex nuts", -1, 1500)],
  bills: [bill(0, 1000), bill(60, 1000), bill(100, 1200), bill(110, 500, { credit: true, cents: -5000 }), bill(120, 1200)],
};

test("what the supplier's rise did: who bought since, and who still pays the old price, a first-time buyer in neither", () => {
  const html = buyers(NUTS, "nut");
  assert.match(html, /4 customers in the last 12 months/);
  assert.equal(said(html), "NORDEN put it up from $10.00 to $12.00 on Apr 15, 2026.\n3 customers have bought it since. 1 of them still pays what they paid before.");
  assert.deepEqual(rowsOf(html), [
    ["Moved", "$18.00", "May 10, 2026", "33%", "59", "May 10, 2026"],
    ["Stays", "$15.00", "Jan 5, 2026", "20%", "30", "May 5, 2026"],
    ["First-timer", "$17.00", "May 11, 2026", "29%", "5", "May 11, 2026"],
    ["Not since", "$14.00", "Feb 14, 2026", "14%", "2", "Feb 14, 2026"]]);
  assert.match(html, /href="#thing=customer&amp;key=moved"/);
});

test("each seat sees its part of it: costs, prices, both or neither", () => {
  const office = buyers(NUTS, "nut", { seat: OFFICE });
  assert.doesNotMatch(office, /NORDEN|You keep|%/); assert.match(office, /\$18\.00/);
  const costs = buyers(NUTS, "nut", { seat: COSTS });
  assert.equal(said(costs), "NORDEN put it up from $10.00 to $12.00 on Apr 15, 2026.\n3 customers have bought it since.", "who still pays the old price is read off prices");
  assert.doesNotMatch(costs, /Pays|\$15|You keep/);
  const floor = buyers(NUTS, "nut", { seat: FLOOR });
  assert.doesNotMatch(floor, /\$|%|pays|NORDEN/i); assert.equal(rowsOf(floor)[0].join(), "Moved,59,May 10, 2026");
});

test("no cost, no first sentence; a cost that never moved, none either; a fall is said as one", () => {
  assert.equal(said(buyers({ rows: NUTS.rows }, "nut")), "");
  assert.equal(said(buyers({ rows: NUTS.rows, bills: [bill(0, 1000), bill(9, 1000)] }, "nut")), "");
  assert.match(said(buyers({ rows: NUTS.rows, bills: [bill(0, 1000), bill(100, 900)] }, "nut")), /^NORDEN brought it down from \$10\.00 to \$9\.00 on Apr 15, 2026\./);
  assert.match(said(buyers({ rows: NUTS.rows, bills: [bill(0, 1000), bill(126, 1100, { when: iso(127) })] }, "nut")), /No customer has bought it since\./);
});

test("the last cost step: credits left out, the day the new cost first came, and two suppliers' prices never one rise", () => {
  const b = (date, unit_cost_usd, supplier = "A", credit = false) => ({ date, unit_cost_usd, supplier, credit });
  assert.deepEqual(costStep([b("2026-03-01", 12), b("2026-01-01", 10), b("2026-02-01", 12), b("2026-02-10", 3, "A", true)]), { was: 10, now: 12, day: "2026-02-01", supplier: "A" });
  assert.deepEqual(costStep([b("2026-01-01", 10, "B"), b("2026-02-01", 12)]), { was: null, now: 12, day: "2026-02-01", supplier: "A" });
  assert.equal(costStep([b("2026-01-01", null)]), null);
  assert.equal(costStep([]), null);
});

test("nothing to say, nothing drawn: a kind with no card, a thing that is not there, an item only bought", () => {
  const ont = ontologyOf(NUTS), none = { html: "", instead: [] };
  assert.deepEqual(firstCard(ont, NUTS, "supplier", "norden"), none);
  assert.deepEqual(firstCard(ont, NUTS, "customer", "nobody"), none);
  const only = { rows: NUTS.rows, bills: [...NUTS.bills, bill(3, 700, { code: "RAW", what: "Bar stock" })] };
  assert.deepEqual(firstCard(ontologyOf(only), only, "item", "raw"), none);
  assert.deepEqual(firstCard(ont, NUTS, "item", "nut").instead, ["line_item", "price_item"]);
});

test("a free sample is not a cost, a credit with a positive amount is not a price, and a retyped code has not stopped", () => {
  const rows = weekly("Ann", 49, [["NUT", "Hex nuts", 500]]);
  const bills = [bill(0, 300), bill(20, 330), bill(30, 0), bill(35, -250, { cents: 500 })];
  assert.match(said(buyers({ rows, bills }, "nut")), /NORDEN put it up from \$3\.00 to \$3\.30/);
  const back = sale("Ann", 49, "NUT", "Hex nuts", -2, 400, { cents: 800 });
  assert.match(text(buys({ rows: [...rows, back] }, "ann")), /\$5\.00/);
  assert.doesNotMatch(text(buys({ rows: [...rows, back] }, "ann") + buyers({ rows: [...rows, back] }, "nut")), /\$4\.00/);
  const typed = rows.map((r, i) => (i < 3 ? { ...r, code: undefined } : i < 5 ? { ...r, code: "nut" } : r));
  assert.doesNotMatch(said(buys({ rows: typed }, "ann")), /stopped/);
  assert.equal(rowsOf(buys({ rows: typed }, "ann")).length, 1);
});
