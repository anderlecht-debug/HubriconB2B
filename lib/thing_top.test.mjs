// lib/thing_top.js: the top of one thing's page, worked out by hand from the lines above each check. Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { custom, thingTop } from "./thing_top.js";
import { ontologyOf } from "./ontology.js";
import { thingScreen } from "./ontology_page.js";
import { businessScreen } from "./owner_business.js";
import { ROLES, seatOf, veil } from "./access.js";

const day = (n) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);
const sale = (line, n, invoice, who, what, code, qty, unitCents, more = {}) => ({ line, invoice, who, when: day(n), what, code, qty, unitCents, cents: qty * unitCents, due: day(n + 30), paid: day(n + 20), ...more });
const open = { paid: null };
const ROWS = [
  ...[0, 14, 28, 42, 56, 70].map((n, i) => sale(2 + i, n, `H${i}`, "Harlow Machine", "Steel plate", "SP-2", 4, i < 4 ? 5000 : 5500, i === 5 ? open : i === 1 ? open : {})),
  // the rod, bought three times and then not, while the plate went on
  ...[0, 7, 14].map((n, i) => sale(20 + i, n, `H${n === 0 ? 0 : `r${i}`}`, "Harlow Machine", "Threaded rod", "TR-6", 10, 800)),
  ...[1, 40, 100].map((n, i) => sale(30 + i, n, `Z${i}`, "Zeller Tool", "Steel plate", "SP-2", 1, 6000)),
];
const bill = (line, n, unitCents, code = "SP-2", what = "Steel plate") => ({ line, supplier: "Corvid Steel", when: day(n), what, code, qty: 20, unitCents, cents: 20 * unitCents });
const PO = (line, n, received) => ({ line, po: `PO-${line}`, supplier: "Corvid Steel", what: "Steel plate", code: "SP-2", qty: 20, ordered: day(n), received });
const INPUTS = { rows: ROWS, bills: [bill(2, 0, 3000), bill(3, 60, 3300)], pos: [PO(2, 0, day(9)), PO(3, 20, day(29)), PO(4, 80, null)], files: { invoices: "sales.csv", bills: "bills.csv", purchase_orders: "pos.csv" },
  setup: { entered: { agreed_price: [{ id: "A-1", account: "Harlow Machine", item: "Steel plate", code: "SP-2", unit_price_usd: 52, from: day(50) }], quote: [{ quote: "Q-1", account: "Harlow Machine", date: day(90), what: "Brackets", total_usd: 640, status: "open" }, { quote: "Q-2", account: "Harlow Machine", date: day(80), what: "Old", total_usd: 99, status: "lost" }], job: [{ job: "J-1", account: "Harlow Machine", what: "Frames", due: day(120), status: "open" }] } } };
const O = ontologyOf(INPUTS);
const text = (h) => h.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");
const top = (kind, key, ont = O) => thingTop(O, ont, kind, key, { href: (p) => `#${new URLSearchParams(p)}` });
const part = (html, id) => text(new RegExp(`data-top="${id}">([\\s\\S]*?)</section>`).exec(html)?.[1] ?? "");

/** Off every screen since 2026-12-31 (docs/build/GAPS.md): late, past a usual day, stopped, gone up. */
const OLD = /past due|not due yet|days late|every \d+ days|stopped|dropped|went up|went from|\bup \d+%|usually \d+ days\b|so far/i;
test("a customer: the invoices open with their days, when they last ordered, what they buy and were promised, and nothing of who is late or stopped", () => {
  const html = top("customer", "harlow machine"), all = text(html);
  // open: H1 (Jan 15, 4 at $50) and H5 (Mar 12, 4 at $55); the last invoice is Apr 11, the day all of it is counted to, whatever was paid on May 1
  assert.match(all, /Not paid yet \$420\.00 2 invoices Last ordered/);
  assert.match(part(html, "owed"), /H1 Jan 15, 2026 Feb 14, 2026 \$200\.00/);
  assert.match(part(html, "owed"), /H5 Mar 12, 2026 Apr 11, 2026 \$220\.00/);
  assert.match(all, /Last ordered Mar 12, 2026 30 days before your files end, on your invoices\. Job J-1 of theirs is still open\./);
  assert.match(part(html, "buys"), /Steel plate \$55\.00 agreed \$52\.00 from Feb 20, 2026 4 6 Mar 12, 2026 Threaded rod \$8\.00 10 3 Jan 15, 2026/);
  assert.equal(part(html, "stopped"), ""); assert.doesNotMatch(all, OLD);
  assert.match(part(html, "promised"), /Quote Q-1 Brackets \$640\.00 Given Apr 1, 2026, still open/);
  assert.match(part(html, "promised"), /Job J-1 Frames .*Due May 1, 2026/);
  assert.doesNotMatch(all, /Q-2|No value|undefined|NaN/);
  assert.match(html, /href="#thing=order&amp;key=harlow\+machine%7Ch1"/, "each fact opens its source");
});

test("an item: what is paid for it, what it costs and leaves, who buys, and each cost beside the price it had then, with nothing said to have gone up", () => {
  const html = top("item", "sp-2"), all = text(html);
  assert.match(all, /Price now \$55\.00 to \$60\.00/);
  assert.match(all, /Your cost \$33\.00 From Corvid Steel, billed Mar 2, 2026 You keep/);
  assert.match(all, /You keep 40% to 45% \$22\.00 to \$27\.00 on each one/);
  assert.match(part(html, "costs"), /Mar 2, 2026 \$33\.00 \$57\.50 43% Jan 1, 2026 \$30\.00 \$50\.00 40%/);
  assert.match(part(html, "suppliers"), /Corvid Steel \$33\.00 Mar 2, 2026 9 days/);
  assert.match(part(html, "arriving"), /PO-4 Corvid Steel 20 Mar 22, 2026/); assert.doesNotMatch(all, OLD);
});

test("a supplier: how long it takes, what is still to arrive; an order: its lines and whether it is paid", () => {
  const all = text(top("supplier", "corvid steel"));
  assert.match(all, /Usually arrives in 9 days/); assert.match(all, /Steel plate \$33\.00/); assert.doesNotMatch(all, OLD);
  const o = text(top("order", "harlow machine|h1"));
  assert.match(o, /Customer Harlow Machine Invoiced Jan 15, 2026\. Total \$200\.00/);
  assert.match(o, /Not paid Due Feb 14, 2026/);
  for (const h of ["h1", "h4"]) assert.doesNotMatch(text(top("order", `harlow machine|${h}`)), /past due|from the time before/, h);
  assert.equal(top("price", "x"), "", "a kind with no top of its own has none");
});

test("each role reads the top without what it may not see: no price, no cost, and nothing worked out from either", () => {
  for (const role of ["sales", "office", "warehouse"]) {
    const ont = veil(O, seatOf({ role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices })), pages = [["customer", "harlow machine"], ["item", "sp-2"], ["supplier", "corvid steel"], ["order", "harlow machine|h1"]].map(([k, key]) => text(top(k, key, ont)));
    const all = pages.join(" ");
    assert.doesNotMatch(all, /You keep|You kept|Your cost|Went up|Last cost|\$33|\$30\.00|\$22\.00/, `${role} sees no cost and no margin`);
    if (!ROLES[role].prices) assert.doesNotMatch(all, /\$|%/, `${role} sees no dollars at all`);
    else assert.match(pages[0], /Not paid yet \$420\.00/);
    assert.match(pages[0], /H1 Jan 15, 2026 Feb 14, 2026/, `${role} still sees which invoices are open`); assert.doesNotMatch(all, OLD, role);
    assert.match(pages[1], /who buys it/i);
  }
  // one who sees costs and not prices: what it costs, never what is left of a price
  const ont = veil(O, seatOf({ role: "manager", sees_costs: true, sees_prices: false })), item = text(top("item", "sp-2", ont));
  assert.match(item, /Your cost \$33\.00/);
  assert.doesNotMatch(item, /You keep|You kept|\$55|\$60|40%/);
});

test("stopped is over twice their usual wait and 45 days at least, never on one or two purchases", () => {
  assert.equal(custom([day(0), day(7), day(14)], day(50)).stopped, false, "36 days on a weekly habit is not yet 45");
  assert.equal(custom([day(0), day(7), day(14)], day(60)).stopped, true);
  assert.equal(custom([day(0), day(40), day(80)], day(150)).stopped, false, "70 days on a 40-day habit");
  assert.equal(custom([day(0), day(7)], day(300)).stopped, false);
});

test("an item: no supplier is said to have put its price up, and a cost kept to the cent is shown as it is known", () => {
  const page = (bills, rows = INPUTS.rows) => { const o = ontologyOf({ ...INPUTS, rows, bills, pos: [] }); return text(thingTop(o, o, "item", "sp-2", { href: (p) => `#${new URLSearchParams(p)}` })); };
  const own = page([bill(2, 0, 3000), bill(3, 60, 3300)]); assert.match(own, /Mar 2, 2026 \$33\.00/); assert.match(own, /Jan 1, 2026 \$30\.00/); assert.doesNotMatch(own, OLD);
  const switched = page([bill(2, 0, 3000), { ...bill(3, 60, 3300), supplier: "Rush Metals" }]);
  assert.match(switched, /Your cost \$33\.00 From Rush Metals/); assert.doesNotMatch(switched, OLD);
  const parts = [{ ...bill(2, 0, 3), unitExact: 0.0345, qty: 1000, cents: 3450 }, { ...bill(3, 60, 4), unitExact: 0.0352, qty: 1000, cents: 3520 }];
  // sold for cents, as a part that costs 3 of them is
  const small = INPUTS.rows.map((r) => ({ ...r, unitCents: 6, cents: 6 * (r.qty ?? 1) }));
  assert.match(page(parts, small), /Your cost \$0\.0352 From Corvid Steel, billed Mar 2, 2026/);
  const old = page(parts.map(({ unitExact, ...b }) => b), small);
  assert.match(old, /Your cost \$0\.04 From Corvid Steel, billed Mar 2, 2026/);
  assert.doesNotMatch(old, /up 33%|went from/);
});

test("an invoice with a fee on it: every line is counted there and said to be what it is, and the order lines say what they leave out", () => {
  const ride = (line, n, invoice, qty = 1) => sale(line, n, invoice, "Harlow Machine", "Permit fee", "", qty, 18000), back = sale(62, 28, "H2", "Harlow Machine", "Steel plate", "SP-2", -1, 5000);
  const ont = ontologyOf({ ...INPUTS, rows: [...ROWS, ride(60, 14, "H1"), ride(61, 28, "H2"), back] }), at = (kind, key) => thingTop(ont, ont, kind, key, { href: () => "#" });
  const one = text(at("order", "harlow machine|h1")); assert.match(one, /What is on it 2 /); assert.match(one, /1 item and 1 fee\./);
  assert.match(text(at("order", "harlow machine|h2")), /What is on it 3 .*1 item, 1 fee and 1 return\./);
  assert.doesNotMatch(text(at("order", "harlow machine|h4")), /fee|1 item/);
  const page = text(thingScreen(ont, "order_line")), sold = ROWS.length; assert.equal(ont.things("order_line").length, sold);
  assert.match(page, /Your invoices also have 2 fees and 1 return, which are not counted here\./);
  assert.doesNotMatch(text(thingScreen(O, "order_line")), /Your invoices also have/);
  // no second count of the same lines under it
  assert.doesNotMatch(text(businessScreen({ ...INPUTS, rows: [...ROWS, ride(60, 14, "H1")] }, { thing: "order", key: "harlow machine|h1" })), /Has order lines/);
});
