// Paperwork for a whole list (lib/paperwork.js, lib/owner_paperwork.js, lib/made_orders.js; docs/build/DOCUMENTS.md):
// purchase orders from what is running low, statements, job sheets and a sheet for a kind only one business has, on made-up files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { businessParams, businessScreen, makeAnswer } from "./owner_business.js";
import { assemble, memoryStore } from "./agent_store.js";
import { mayAsk, seatOf, veil } from "./access.js";
import { ontologyOf } from "./ontology.js";
import { orderRows, MAX_PAGES } from "./paperwork.js";
import { cutAt } from "./model.js";
import { readOwn } from "./own.js";
import { importReceivables } from "./receivables_import.js";
import { AMOUNTS } from "./order_amounts.js";

// what is held here is the amounts to order, which are off until they are switched on
AMOUNTS.on = true;

const day = (n) => new Date(Date.UTC(2026, 2, 1 + n)).toISOString().slice(0, 10);
const END = 120, TODAY = day(END + 6);
const SUPPLIERS = ["ACME STEEL", "BOLT BARN", "COIL CO", "DRUM DEPOT"];
// eight items, two a supplier, each sold every day, counted ten days ago: the first of each pair is nearly out
const ITEMS = SUPPLIERS.flatMap((supplier, s) => [0, 1].map((i) => ({ code: `P-${s}${i}`, what: `Part ${s}${i}`, supplier, qty: 3 + s, low: i === 0 })));
let ln = 1;
const sales = [];
for (let d = 0; d <= END; d++) for (const [i, x] of ITEMS.entries()) sales.push({ line: ++ln, invoice: `${1000 + d}-${i}`, who: i % 2 ? "Dunn Tools" : "Harlow Machine", when: day(d), what: x.what, code: x.code, qty: x.qty, unitCents: 500, cents: x.qty * 500, due: day(d + 30), ...(d < 100 ? { paid: day(d + 20) } : {}) });
const bill = (x, d, qty, unitCents = 211) => ({ line: ++ln, supplier: x.supplier, when: day(d), what: x.what, code: x.code, qty, unitCents, cents: qty * unitCents });
const bills = ITEMS.map((x) => bill(x, 20, 500));
const pos = ITEMS.flatMap((x, i) => [10, 40, 70].map((d, k) => ({ line: ++ln, po: `${5000 + i * 10 + k}`, supplier: x.supplier, code: x.code, what: x.what, qty: 100, ordered: day(d), received: day(d + 10) })));
const sheet = ITEMS.map((x) => ({ line: ++ln, code: x.code, what: x.what, supplier: x.supplier, onHand: x.qty * (x.low ? 14 : 65), counted: day(END - 10), casePack: x.code === "P-00" ? 12 : null, minOrder: null, quotedLead: null }));
const at = (setup = {}, more = {}) => assemble({ setup: { rows: { business: "Corvale Coatings", ...setup } }, invoices: { rows: more.sales ?? sales, name: "sales.csv" }, bills: { rows: [...bills, ...(more.bills ?? [])], name: "bills.csv" }, stock_count: { rows: more.sheet ?? sheet, name: "count.csv" }, purchase_orders: { rows: [...pos, ...(more.pos ?? [])], name: "pos.csv" }, own: more.own ? { rows: more.own } : undefined });
const seat = seatOf({ role: "owner" });
const own = (raw) => readOwn({ asked: "What do I order?", ...raw }, { rows: sales }).own;
const LOW = own({ name: "Running low", recipe: "running_low" }), READING = own({ name: "Low by reading", reading: "running_low" });
/** What the screen would send with every tick and number left as it opens. */
const asSent = (inputs, from = {}) => ({ do: "make", doc: "purchase_order", orders: orderRows(inputs, ontologyOf(inputs), from).suppliers.map((g, i) => ({ supplier: g.key, po: `PO-${i + 1}`, lines: g.rows.filter((r) => r.order_qty).map((r) => ({ key: r.key, qty: String(r.order_qty), each: String(r.each ?? ""), on_order: String(r.on_order ?? "") })) })) });
const make = (inputs, asked, s = seat, on = TODAY) => makeAnswer(inputs, asked, { day: on, seat: s });
const open = (inputs, address, s = seat) => businessScreen(inputs, businessParams(address), { seat: s, day: TODAY });
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const papers = (html) => html.split("<article").slice(1).map((x) => x.slice(0, x.indexOf("</article>")));

test("low stock across four suppliers makes four purchase orders whose lines add up to the list", () => {
  const inputs = at({}, { own: [LOW, READING] }), low = ontologyOf(inputs).things("stock").filter((s) => s.running_low);
  assert.deepEqual(low.map((s) => s.code).sort(), ["P-00", "P-10", "P-20", "P-30"]);
  // from the list itself, the screen offers one order a supplier with each quantity filled in
  const html = open(inputs, "tool=Running%20low&batch=purchase_order");
  assert.equal(html.match(/data-pw-order=/g).length, 4);
  for (const s of low) assert.ok(html.includes(`value="${s.order_qty}"`), `${s.code}: ${s.order_qty}`);
  for (const q of ["tool=Running%20low", "thing=item", "thing=stock", "thing=supplier"]) assert.doesNotMatch(open(inputs, q), /batch=purchase_order/, "and no screen offers to work out what to buy");
  assert.equal(open(inputs, "tool=Low%20by%20reading&batch=purchase_order").match(/data-pw-order=/g).length, 4, "a list whose names open pages does the same");
  const r = make(inputs, asSent(inputs));
  assert.equal(r.say, undefined);
  const { orders } = r.setup.paperwork;
  assert.deepEqual(orders.map((o) => o.supplier).sort(), SUPPLIERS);
  const made = Object.fromEntries(orders.flatMap((o) => o.lines.map((l) => [l.code, l.qty])));
  assert.deepEqual(made, Object.fromEntries(low.map((s) => [s.code, s.order_qty])));
  assert.equal(made["P-00"] % 12, 0, "whole cases");
  // and four pages, each one supplier's own
  const pages = papers(open({ ...inputs, setup: r.setup }, r.go.slice("#business?".length)));
  assert.equal(pages.length, 4);
  for (const [i, o] of orders.entries()) {
    assert.match(text(pages[i]), new RegExp(`Corvale Coatings.*Purchase order.*${o.po}.*${o.supplier}`));
    for (const s of SUPPLIERS) if (s !== o.supplier) assert.ok(!pages[i].includes(s));
    assert.doesNotMatch(pages[i], /Hubris|Hubricon|Harlow|Dunn|\$5\.00/);
    assert.match(pages[i], /\$2\.11/);
  }
  assert.equal(r.log.what, "paperwork_made");
});

test("once made, the same shortage is not ordered twice: not on the list, not on Today, and not from a page opened before", () => {
  const before = at(), sent = asSent(before), first = make(before, sent), after = at(first.setup);
  const ont = ontologyOf(after);
  assert.equal(ont.things("stock").filter((s) => s.running_low).length, 0);
  assert.ok(ont.things("stock").find((s) => s.code === "P-00").on_order > 0);
  assert.equal(ont.things("purchase_order").filter((p) => p.open && p.po === "PO-1").length, 1);
  assert.match(ont.source(ont.things("purchase_order").find((p) => p.po === "PO-1")).lines[0].line, /purchase order PO-1, made in Hubris, line 1/);
  assert.match(text(open(after, "thing=stock&batch=purchase_order")), /Nothing to order this week\..*Part 00: out around .*, and what is on its way is due around .*Made before.*Not billed yet\. It counts as on order\./);
  // the other tab: the same press again
  const again = make(after, { ...sent, orders: sent.orders.map((o) => ({ ...o, po: `${o.po}-B` })) });
  assert.equal(again.stale, true);
  assert.match(again.say, /on order now, which changed since you opened this/);
  // said to have never been sent, it is short again
  const back = make(after, { do: "back", n: 1 });
  assert.match(back.said, /PO-1 is taken back/);
  assert.equal(ontologyOf(at(back.setup)).things("stock").filter((s) => s.running_low).length, 1);
  assert.match(make(at(back.setup), { do: "back", n: 1 }).say, /taken back already/);
});

test("what became of an order is read from the files that follow, each arrival counted once", () => {
  const { setup } = make(at(), asSent(at())), code = "P-00", x = ITEMS[0];
  const line = setup.paperwork.orders.find((o) => o.supplier === x.supplier).lines[0], on = (more) => ontologyOf(at(setup, more)).things("stock").find((s) => s.code === code).on_order;
  assert.equal(on(), line.qty);
  // part of it billed, then the rest; a bill from before it was made is not it
  assert.equal(on({ bills: [bill(x, END + 5, 40)] }), line.qty);
  const later = [...sales, { line: 9999, invoice: "9999", who: "Dunn Tools", when: day(END + 20), what: "Part 01", code: "P-01", qty: 1, unitCents: 500, cents: 500 }];
  assert.equal(on({ sales: later, bills: [bill(x, END + 12, 5)] }), line.qty - 5);
  assert.equal(on({ sales: later, bills: [bill(x, END + 12, 5), bill(x, END + 14, line.qty)] }), 0);
  const got = ontologyOf(at(setup, { sales: later, bills: [bill(x, END + 14, line.qty)] })).things("purchase_order").find((p) => p.po === "PO-1" && p.code === code);
  assert.deepEqual([got.open, got.received], [false, day(END + 14)]);
  // typed into their own system, under its number or theirs: one order, not two
  for (const po of ["PO-1", "7001"]) assert.equal(on({ pos: [{ line: 8000, po, supplier: x.supplier, code, what: x.what, qty: line.qty, ordered: day(END + 7), received: null }], sales: later }), line.qty, po);
  // never seen again: after twice its usual days it stops hiding the shortage, and stays on the map as not arrived
  const old = [...sales, { line: 9998, invoice: "9998", who: "Dunn Tools", when: day(END + 60), what: "Part 01", code: "P-01", qty: 1, unitCents: 500, cents: 500 }];
  assert.equal(on({ sales: old }), 0);
  assert.equal(ontologyOf(at(setup, { sales: old })).things("purchase_order").filter((p) => p.po === "PO-1" && p.open).length, 1);
  // and a day before it was made does not know it
  assert.equal(ontologyOf(cutAt(at(setup), day(END - 1))).things("purchase_order").filter((p) => p.po === "PO-1").length, 0);
});

test("a number, a price or a supplier that can't stand is refused in words that say which", () => {
  const inputs = at(), sent = asSent(inputs), change = (o, l = {}) => make(inputs, { ...sent, orders: [{ ...sent.orders[0], ...o, lines: [{ ...sent.orders[0].lines[0], ...l }] }] });
  assert.match(make(inputs, { ...sent, orders: [] }).say, /Tick at least one/);
  for (const qty of ["", "0", "-4", "ten", "1e9", "1,00"]) assert.match(change({}, { qty }).say, /How many of Part/, qty);
  assert.match(change({}, { each: "two" }).say, /price of Part/);
  assert.equal(change({}, { qty: "1,200", each: "" }).setup.paperwork.orders[0].lines[0].qty, 1200);
  assert.match(change({ po: "5000" }).say, /number 5000 is taken/);
  assert.match(change({ po: "" }).say, /a number of up to/);
  assert.match(make(inputs, { ...sent, orders: sent.orders.map((o) => ({ ...o, po: "PO-9" })) }).say, /PO-9 is taken/);
  assert.equal(change({ supplier: "bolt barn" }).stale, true);
  assert.equal(change({}, { key: "no such item" }).stale, true);
  // an item with nobody to buy it from is left off and said
  const bare = at({}, { sheet: [...sheet.map((s) => ({ ...s, supplier: null }))] });
  assert.equal(orderRows(bare, ontologyOf(bare)).none.length, 0, "the bills still say who");
});

test("a price is only ever that supplier's own, and one who can't see costs makes an order without them", () => {
  // the owner moved the item to another supplier, who has never billed it
  const moved = at({ edits: [{ kind: "item", key: "p-00", property: "supplier", value: "BOLT BARN", day: day(1) }] }), g = orderRows(moved, ontologyOf(moved)).suppliers.find((s) => s.key === "bolt barn");
  assert.deepEqual(g.rows.map((r) => [r.key, r.each]).sort(), [["p-00", null], ["p-10", 2.11]]);
  const manager = seatOf({ role: "manager", sees_costs: false, sees_prices: true }), html = open(at(), "thing=stock&batch=purchase_order", manager);
  assert.match(html, /data-pw-order/);
  assert.doesNotMatch(html, /name="each"|2\.11/);
  const r = make(at(), asSent(at()), manager);
  assert.ok(r.setup.paperwork.orders.every((o) => o.lines.every((l) => !("each" in l))));
  // nobody else makes one, and the ask itself is one each may send
  for (const role of ["sales", "office", "warehouse"]) {
    const s = seatOf({ role, sees_costs: true, sees_prices: true });
    assert.match(make(at(), asSent(at()), s).say, /owner or a manager/);
    assert.match(make(at(r.setup), { do: "back", n: 1 }, s).say, /owner or a manager/);
    assert.doesNotMatch(open(at(), "thing=stock", s), /batch=purchase_order/);
    assert.doesNotMatch(open(at(r.setup), r.go.slice(10), s), /<article/);
    assert.ok(mayAsk(s, "POST", "https://x/api/owner", { paperwork: {} }));
  }
});

test("a statement a customer: every open invoice, what is left on a part-paid one, and nothing of anyone else's", () => {
  const owed = importReceivables(["Invoice No,Due Date,Amount,Open Balance", "1001,04/01/2026,\"1,000.00\",250.00", "1002,04/02/2026,80.00,80.00", "1003,04/03/2026,70.00,0.00"].join("\n")).rows;
  const sale = (invoice, who, cents, when) => ({ line: ++ln, invoice, who, when, what: "Bolt", code: "B", qty: 1, unitCents: cents, cents });
  const inputs = assemble({ setup: { rows: { business: "Corvale Coatings" } }, invoices: { rows: [sale("1001", "Dunn Tools", 100000, "2026-03-02"), sale("1002", "Dunn Tools", 8000, "2026-03-03"), sale("1003", "Harlow Machine", 7000, "2026-04-20")], name: "s.csv" }, receivables: { rows: owed } });
  assert.equal(ontologyOf(inputs).get("customer", "Dunn Tools").open_usd, 330);
  const html = open(inputs, "thing=customer&batch=statement");
  assert.match(text(html), /1 customer left off, with nothing open/);
  assert.match(text(html), /2 invoices open, \$330\.00\. The oldest was 19 days past due on April 20, 2026/);
  const r = make(inputs, { do: "make", doc: "statement", kind: "customer", keys: ["dunn tools"], note: "Pay to\n12 Mill Road" }), after = { ...inputs, setup: r.setup };
  const [page, ...rest] = papers(open(after, r.go.slice(10)));
  assert.equal(rest.length, 0);
  assert.match(text(page), /Statement.*Dunn Tools.*1001.*\$1,000\.00 \$250\.00.*1002.*Left to pay \$330\.00.*How to pay Pay to 12 Mill Road/);
  assert.doesNotMatch(page, /Harlow|1003/);
  assert.match(text(open(after, "thing=customer&batch=statement")), /Made July 5, 2026/);
  assert.match(make(inputs, { do: "make", doc: "statement", kind: "customer", keys: ["harlow machine"] }).say, /changed since you opened this/);
  assert.match(make(inputs, { do: "make", doc: "statement", kind: "customer", keys: ["dunn tools"] }, seatOf({ role: "warehouse" })).say, /hidden for your role/);
  // files that can't tell who has paid say so
  const bare = assemble({ setup: { rows: {} }, invoices: { rows: [sale("1", "Dunn Tools", 100, "2026-03-02")] } });
  assert.match(text(open(bare, "thing=customer&batch=statement")), /can&#39;t tell which invoices are paid/);
});

test("an item with no code, or one whose supplier the owner changed, is not ordered twice either", () => {
  const bareName = ({ code, ...x }) => x, plain = { sales: sales.map(bareName), allBills: bills.map(bareName), allPos: pos.map(bareName), sheet: sheet.map((s) => ({ ...s, code: s.what })) };
  const from = (setup, m) => assemble({ setup: { rows: { business: "Corvale Coatings", ...setup } }, invoices: { rows: m.sales, name: "s.csv" }, bills: { rows: m.allBills, name: "b.csv" }, stock_count: { rows: m.sheet, name: "c.csv" }, purchase_orders: { rows: m.allPos, name: "p.csv" } });
  const low = (inputs) => ontologyOf(inputs).things("stock").filter((s) => s.running_low).length;
  assert.ok(low(from({}, plain)) > 0);
  assert.equal(low(from(make(from({}, plain), asSent(from({}, plain))).setup, plain)), 0);
  const moved = at({ edits: [{ kind: "item", key: "p-00", property: "supplier", value: "BOLT BARN", day: day(1) }] });
  assert.ok(low(moved) > 0);
  assert.equal(low(at(make(moved, asSent(moved)).setup)), 0);
});

test("a bill's day teaches no lead time, a line of theirs stands for one order, and an earlier order of theirs keeps its own bill", () => {
  const x = ITEMS[0], order = (inputs, po, qty, on_order = "0") => make(inputs, { do: "make", doc: "purchase_order", orders: [{ supplier: "acme steel", po, lines: [{ key: "p-00", qty: String(qty), on_order }] }] });
  const on = (inputs) => ontologyOf(inputs).things("stock").find((s) => s.code === "P-00").on_order;
  const later = [...sales, { line: 9997, invoice: "9997", who: "Dunn Tools", when: day(END + 20), what: "Part 01", code: "P-01", qty: 1, unitCents: 500, cents: 500 }];
  const one = order(at(), "PO-1", 108), came = at(one.setup, { sales: later, bills: [bill(x, END + 8, 108)] });
  // an old order of theirs, from another supplier and never closed, hides nothing
  assert.equal(on(at({}, { pos: [{ line: 8003, po: "9", supplier: "OLD CO", code: x.code, what: x.what, qty: 400, ordered: day(-300), received: null }] })), 0);
  const line = ontologyOf(came).things("purchase_order").find((p) => p.po === "PO-1");
  assert.deepEqual([line.open, line.lead_days], [false, null]);
  const two = order(at(one.setup), "PO-9", 70, "108");
  assert.equal(on(at(two.setup, { sales: later, pos: [{ line: 8001, po: "PO-1", supplier: x.supplier, code: x.code, what: x.what, qty: 108, ordered: day(END + 7), received: null }] })), 178);
  const theirs = { line: 8002, po: "7000", supplier: x.supplier, code: x.code, what: x.what, qty: 60, ordered: day(END - 8), received: null }, ours = order(at({}, { pos: [theirs] }), "PO-1", 80, "60");
  assert.equal(on(at(ours.setup, { sales: later, pos: [{ ...theirs, received: day(END + 8) }], bills: [bill(x, END + 2, 60), bill(x, END + 16, 80)] })), 0);
});

test("a statement takes off an open credit, and what is left goes to the invoice it is of", () => {
  const sale = (invoice, who, cents, when) => ({ line: ++ln, invoice, who, when, what: "Bolt", code: "B", qty: 1, unitCents: cents, cents });
  const owed = (rows, csv) => { const i = assemble({ setup: { rows: { business: "C" } }, invoices: { rows, name: "s.csv" }, receivables: { rows: importReceivables(csv.join("\n")).rows } }); return (who) => ontologyOf(i).get("customer", who).open_usd; };
  const credit = [sale("1001", "Dunn Tools", 10000, "2026-03-02"), sale("CM-7", "Dunn Tools", -4000, "2026-03-05")];
  assert.equal(owed(credit, ["Num,Due Date,Amount,Open Balance", "1001,04/01/2026,100.00,100.00", "CM-7,,-40.00,-40.00"])("Dunn Tools"), 60);
  assert.equal(owed(credit, ["Type,Num,Due Date,Amount,Open Balance", "Invoice,1001,04/01/2026,100.00,100.00", "Credit Memo,CM-7,,-40.00,-40.00"])("Dunn Tools"), 60);
  // two customers' invoices share a number; a credit shares an invoice's digits; an invoice overpaid is paid
  const both = owed([sale("1001", "Dunn Tools", 100000, "2026-03-02"), sale("1001", "Harlow Machine", 8000, "2026-03-03")], ["Num,Due Date,Amount,Open Balance", "1001,04/01/2026,1000.00,250.00"]);
  assert.deepEqual([both("Dunn Tools"), both("Harlow Machine")], [250, 80]);
  assert.equal(owed([sale("1001", "Dunn Tools", 10000, "2026-03-02"), sale("CM1001", "Dunn Tools", -4000, "2026-03-05")], ["Num,Due Date,Amount,Open Balance", "1001,04/01/2026,100.00,60.00"])("Dunn Tools"), 60);
  assert.equal(owed([sale("1001", "Dunn Tools", 10000, "2026-03-02")], ["Num,Due Date,Amount,Open Balance", "1001,04/01/2026,100.00,-5.00"])("Dunn Tools"), 0);
  // a used-up credit memo that shares an invoice's digits never marks the invoice paid
  assert.equal(owed([sale("INV-1001", "Dunn Tools", 50000, "2026-03-02")], ["Type,Num,Due Date,Amount,Open Balance", "Invoice,1001,04/01/2026,500.00,500.00", "Credit Memo,CM1001,,-100.00,0.00"])("Dunn Tools"), 500);
  // sales and the office see prices, so they make statements
  const i = at(); for (const role of ["sales", "office"]) assert.ok(make(i, { do: "make", doc: "statement", kind: "customer", keys: ["dunn tools"] }, seatOf({ role, sees_prices: true })).run, role);
});

test("the address typed once tops every page, one order opens without the others' prices, and nothing kept can break the screen", () => {
  const r = make(at(), { ...asSent(at()), from: "12 Mill Road\u0000\n555 0100" }), after = at(r.setup), [a, b] = r.setup.paperwork.orders;
  assert.equal(r.setup.paperwork.from, "12 Mill Road\n555 0100");
  assert.equal(papers(open(after, `batch=purchase_order&made=${r.run}`)).length, r.setup.paperwork.orders.length);
  const alone = papers(open(after, `batch=purchase_order&made=${r.run}&one=${a.n}`));
  assert.equal(alone.length, 1);
  assert.match(text(alone[0]), /Corvale Coatings.*12 Mill Road/);
  if (b) assert.doesNotMatch(text(alone[0]), new RegExp(b.supplier));
  // the shop makes its lists, and can't change the address on the owner's pages
  const shop = seatOf({ role: "warehouse" }), key = ontologyOf(after).things("order")[0]._key, list = make(after, { do: "make", doc: "packing_list", kind: "order", keys: [key], from: "99 Wrong Road" }, shop);
  assert.equal(list.setup.paperwork.from, r.setup.paperwork.from);
  assert.doesNotMatch(open(after, "thing=order&batch=packing_list", shop), /name="from"/);
  assert.match(text(papers(open(after, "thing=customer&key=dunn+tools&doc=statement"))[0]), /12 Mill Road/);
  for (const paperwork of ["x", [], { runs: null, orders: null, words: null }, { runs: [{ n: 1 }], orders: [{ n: 1, lines: [null] }, { n: 2, supplier: "A", lines: [] }] }]) for (const batch of ["purchase_order", "statement"]) assert.match(open(at({ paperwork }), `thing=${batch === "statement" ? "customer" : "stock"}&batch=${batch}`), /data-paperwork/);
});

test("a job sheet a job: the work, the materials it takes, and no price; the shop can make them", () => {
  const job = (n, more = {}) => ({ job: `J-${n}`, account: "Dunn Tools", item: "Part 00", what: "Weld and coat", qty: 40, price_usd: 912, due: day(130 + n), status: "open", ...more });
  const inputs = at({ entered: { job: [job(1), job(2), job(3, { status: "done", done: day(100) })], material: [{ id: "M-1", made: "Part 00", item: "Part 11", qty_per: 2.5, unit_cost_usd: 77 }] } });
  const shop = seatOf({ role: "warehouse" }), html = open(inputs, "thing=job&batch=job_sheet", shop);
  assert.match(text(html), /1 job left off, already done/);
  const r = make(inputs, { do: "make", doc: "job_sheet", kind: "job", keys: ["J-1", "J-2"] }, shop), pages = papers(open({ ...inputs, setup: r.setup }, r.go.slice(10), shop));
  assert.equal(pages.length, 2);
  assert.match(text(pages[0]), /Job sheet J-1.*Weld and coat.*Part 11 2\.5 100/);
  assert.doesNotMatch(pages.join(""), /\$|912|77/);
});

test("a kind only this business has gets a sheet each, without what a role may not see", () => {
  const kinds = { press: { name: "Press", means: "A machine", key: "press", properties: { press: { type: "text", means: "its name" }, tonnage: { type: "number", unit: "tons", means: "its force" }, hourly_rate: { type: "number", unit: "$", means: "what an hour costs" } } } };
  const inputs = at({ kinds, entered: { press: [{ press: "Big Blue", tonnage: 200, hourly_rate: 85 }, { press: "Red One", tonnage: 60, hourly_rate: 40 }] } }), shop = seatOf({ role: "warehouse" });
  assert.match(open(inputs, "thing=press"), /batch=sheet">Make a sheet for each/);
  const asked = { do: "make", doc: "sheet", kind: "press", keys: ["big blue", "red one"] };
  for (const [s, rate] of [[seat, true], [shop, false]]) {
    const r = make(inputs, asked, s), pages = papers(open({ ...inputs, setup: r.setup }, r.go.slice(10), s));
    assert.equal(pages.length, 2);
    assert.match(text(pages[0]), /Press.*Big Blue.*Tonnage 200/);
    assert.equal(/85/.test(pages[0]), rate);
  }
  assert.match(make(inputs, { ...asked, doc: "job_sheet" }).say, /can't be made here/);
  assert.match(make(inputs, { ...asked, keys: Array.from({ length: MAX_PAGES + 1 }, (_, i) => `x${i}`) }).say, /Make up to/);
});

test("the list a sheet each is made from says what is on each thing, as this person may see it, and ticks no more than one go makes", () => {
  const kinds = { press: { name: "Press", means: "A machine", key: "press", properties: { press: { type: "text", means: "its name" }, tonnage: { type: "number", unit: "tons", means: "its force" }, hourly_rate: { type: "number", unit: "$", means: "what an hour costs" } } } };
  const all = Array.from({ length: MAX_PAGES + 42 }, (_, i) => ({ press: `P${i}`, tonnage: 100 + i, hourly_rate: 85 })), inputs = at({ kinds, entered: { press: all } });
  const html = open(inputs, "thing=press&batch=sheet"), shop = open(inputs, "thing=press&batch=sheet", seatOf({ role: "warehouse" }));
  assert.match(text(html), /P7 Tonnage: 107, Hourly rate: \$85\.00\./); assert.match(text(shop), /P7 Tonnage: 107\./); assert.doesNotMatch(shop, /85\.00/);
  assert.match(text(html), /Up to 100 are made at a time/); assert.match(html, /data-most="100"/);
  assert.ok((html.match(/data-pw-tick[^>]* checked/g) ?? []).length <= MAX_PAGES);
});

test("two people making the same orders at one moment: one is kept, and the other is told", async () => {
  const store = memoryStore({ clients: { c: { setup: { business: "Corvale" }, invoices: { rows: sales }, bills: { rows: bills }, stock_count: { rows: sheet }, purchase_orders: { rows: pos } } } });
  const a = await store.inputs("c"), b = await store.inputs("c"), ra = make(a, asSent(a)), rb = make(b, asSent(b));
  assert.ok(await store.swapInput("c", "setup", { rows: ra.setup, at: "2026-07-05T10:00:00Z", was: a.setupAt }));
  assert.ok(!(await store.swapInput("c", "setup", { rows: rb.setup, at: "2026-07-05T10:00:01Z", was: b.setupAt })));
  assert.equal(make(await store.inputs("c"), asSent(b)).stale, true);
});
