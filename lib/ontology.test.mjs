// lib/ontology.js on small invented rows whose answers are counted by hand: every kind of thing, the links walked
// both ways, things entered in Hubris, and actions checked and applied. Every customer, item and supplier here is
// invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ACTIONS, INTERFACES, LINKS, THINGS, actionsOf, applyAction, asInterface, checkAction, linksOf, maxEntered, ontologyOf, propertiesOf } from "./ontology.js";

const row = (line, who, when, what, code, cents, invoice, extra = {}) => ({ line, who, when, what, code, qty: 1, unitCents: cents, cents, invoice, ...extra });
const ROWS = [
  row(2, "Ann's Diner", "2026-11-02", "Fryer oil 35 lb", "OIL35", 4000, "1001"),
  row(3, "Ann's Diner", "2026-11-02", "Flour 50 lb", "FLR50", 2500, "1001"),
  row(4, "Ann's Diner", "2026-11-16", "Fryer oil 35 lb", "OIL35", 4200, "1002", { paid: "2026-11-30" }),
  row(5, "Bo's Grill", "2026-11-09", "Flour 50 lb", "FLR50", 2500, "1003"),
];
const BILLS = [
  { line: 2, when: "2026-10-28", supplier: "Prairie Mills", what: "Flour 50 lb", code: "FLR50", qty: 10, unitCents: 1800, cents: 18000 },
  { line: 3, when: "2026-10-30", supplier: "Gulf Oils", what: "Fryer oil 35 lb", code: "OIL35", qty: 5, unitCents: 3000, cents: 15000 },
  { line: 4, when: "2026-11-10", supplier: "Gulf Oils", what: "Fryer oil 35 lb", code: "OIL35", qty: 5, unitCents: 3100, cents: 15500 },
];
const POS = [
  { line: 2, po: "PO-7", supplier: "Gulf Oils", what: "Fryer oil 35 lb", code: "OIL35", qty: 5, ordered: "2026-10-20", received: "2026-10-30" },
  { line: 3, po: "PO-8", supplier: "Gulf Oils", what: "Fryer oil 35 lb", code: "OIL35", qty: 5, ordered: "2026-11-01", received: "2026-11-09" },
  { line: 4, po: "PO-9", supplier: "Gulf Oils", what: "Fryer oil 35 lb", code: "OIL35", qty: 5, ordered: "2026-11-15" },
];
const ENTERED = {
  agreed_price: [{ id: "A1", account: "ann's diner", item: "Fryer oil 35 lb", unit_price_usd: 40, from: "2026-11-01", day: "2026-11-01" }],
  quote: [
    { quote: "Q1", account: "Bo's Grill", date: "2026-11-05", what: "Weekly flour", total_usd: 500, status: "won", order: "1003" },
    { quote: "Q2", account: "Bo's Grill", date: "2026-11-20", total_usd: 900 },
    { quote: "Q3", account: "Bo's Grill", total_usd: 50 }, // no date: left out
  ],
  material: [{ id: "M1", made: "OIL35", item: "Flour 50 lb", qty_per: 0.5 }],
};
const IN = { rows: ROWS, bills: BILLS, pos: POS, files: { invoices: "invented.csv", bills: "bills.csv" }, setup: { entered: ENTERED } };
const keys = (rs) => rs.map((r) => r._key);

test("every kind names a table that exists, or carries its own properties; every link joins two kinds", () => {
  for (const [kind, def] of Object.entries(THINGS)) {
    assert.ok(def.name && def.plural && def.means, kind);
    assert.ok(Object.keys(propertiesOf(kind)).length, kind);
    if (def.entered) for (const p of def.required) assert.ok(def.fields[p], `${kind}.${p}`);
  }
  for (const [name, l] of Object.entries(LINKS)) assert.ok(THINGS[l.from] && THINGS[l.to] && l.says && l.back, name);
  for (const [name, a] of Object.entries(ACTIONS)) {
    assert.ok(a.on === "*" || THINGS[a.on], name);
    assert.ok(["hubricon", "draft"].includes(a.writes), `${name} writes only inside Hubricon or a draft`);
    for (const spec of Object.values(a.inputs)) if (spec.thing) assert.ok(THINGS[spec.thing], name);
  }
});

test("the things worked out from the files, each with its key and title", () => {
  const o = ontologyOf(IN);
  assert.deepEqual(keys(o.things("customer")), ["ann's diner", "bo's grill"]);
  assert.deepEqual(keys(o.things("item")).sort(), ["flr50", "oil35"]);
  assert.equal(o.get("customer", "Ann's Diner")._title, "Ann's Diner", "a key is matched however it is written");
  const gulf = o.get("supplier", "Gulf Oils");
  assert.deepEqual({ items: gulf.items, bills: gulf.bills, spend_usd: gulf.spend_usd, lead_days: gulf.lead_days, open_orders: gulf.open_orders, last_bill: gulf.last_bill },
    { items: 1, bills: 2, spend_usd: 305, lead_days: 9, open_orders: 1, last_bill: "2026-11-10" });
});

test("links walked from either end", () => {
  const o = ontologyOf(IN);
  const ann = o.get("customer", "ann's diner");
  assert.deepEqual(keys(o.linked(ann, "places")), ["ann's diner|1001", "ann's diner|1002"]);
  const order = o.get("order", "1001");
  assert.deepEqual(o.linked(order, "places").map((r) => r._title), ["Ann's Diner"], "read backwards, an order is placed by one customer");
  assert.equal(o.linked(order, "has_line").length, 2);
  // the suppliers behind what Ann buys: customer → orders → lines → items → suppliers
  assert.deepEqual(o.walk({ kind: "customer", keys: ["Ann's Diner"] }, ["places", "has_line", "line_item", "bought_from"]).map((r) => r._title).sort(), ["Gulf Oils", "Prairie Mills"]);
  // who buys what Gulf Oils supplies: supplier → items (backwards) → lines (backwards) → orders (backwards) → customers (backwards)
  assert.deepEqual(o.walk({ kind: "supplier", keys: ["Gulf Oils"] }, ["bought_from", "line_item", "has_line", "places"]).map((r) => r._title), ["Ann's Diner"]);
  assert.deepEqual(keys(o.linked(o.get("item", "OIL35"), "stocked")), [], "no stock count: nothing to reach");
  assert.throws(() => o.linked(ann, "sent"), /does not reach a customer/);
});

test("things entered in Hubris: checked, matched to the owner's own, and linked like the rest", () => {
  const o = ontologyOf(IN);
  assert.deepEqual(keys(o.things("quote")), ["Q1", "Q2"], "a quote with no date is left out");
  assert.equal(o.things("quote")[0]._cite.file, "entered in Hubris");
  const ann = o.get("customer", "Ann's Diner");
  const agreed = o.linked(ann, "agreed");
  assert.equal(agreed.length, 1, "matched however the customer's name was typed");
  assert.equal(o.linked(agreed[0], "agreed_item")[0]._key, "oil35", "an item named by its name reaches the item by its code");
  assert.deepEqual(keys(o.linked(o.get("quote", "Q1"), "became")), ["bo's grill|1003"]);
  assert.deepEqual(o.linked(o.get("item", "OIL35"), "made_of").map((r) => r.item), ["Flour 50 lb"], "a material names the item it goes into by code");
  assert.deepEqual(keys(ontologyOf(IN, "2026-11-10").things("quote")), ["Q1"], "a day before reads what was entered by then");
});

test("quote lines have room for ten on every quote kept; any other kind stops at 500", () => {
  assert.equal(maxEntered("quote_line"), maxEntered("quote") * 10);
  const quote = Array.from({ length: 500 }, (_, i) => ({ quote: `Q${i}`, account: "Bo's Grill", date: "2026-11-05", total_usd: 10 }));
  const quote_line = quote.flatMap((q) => Array.from({ length: 10 }, (_, n) => ({ id: `${q.quote}-${n}`, quote: q.quote, item: "Flour 50 lb", qty: n + 1 })));
  const o = ontologyOf({ ...IN, setup: { entered: { quote: [...quote, { quote: "Q500", account: "Bo's Grill", date: "2026-11-05", total_usd: 10 }], quote_line } } });
  assert.equal(o.things("quote").length, 500);
  assert.equal(o.linked(o.get("quote", "Q499"), "quote_has_line").length, 10, "the last quote keeps every line");
});

test("describe: each kind's count and state, what fills an empty one, and how many pairs each link matches", () => {
  const d = ontologyOf(IN).describe();
  const k = Object.fromEntries(d.kinds.map((x) => [x.kind, x]));
  assert.equal(k.customer.state, "live");
  assert.equal(k.customer.count, 2);
  assert.equal(k.quote.state, "entered");
  assert.equal(k.job.state, "ready");
  assert.equal(k.stock.state, "waiting");
  assert.match(k.stock.needs, /stock count/);
  assert.ok(k.customer.links.includes("places orders"));
  assert.ok(k.order.links.includes("placed by a customer"));
  assert.ok(k.customer.actions.includes("log_quote"));
  assert.equal(d.links.find((l) => l.link === "places").pairs, 3);
  assert.equal(d.links.find((l) => l.link === "places").says, "Customer places order");
  assert.doesNotMatch(JSON.stringify(d), /\brecords?\b/i, "the map never says records");
});

test("the crosswalk: other spellings of a customer, supplier or item reach the one the files use", () => {
  const o = ontologyOf({ ...IN, setup: { entered: { quote: [{ quote: "Q9", account: "Anns Diner LLC", date: "2026-11-10", total_usd: 10, item: "Canola oil" }] }, aliases: { customer: { "Anns Diner LLC": "Ann's Diner" }, item: { "canola oil": "Fryer oil 35 lb" } } } });
  const q = o.get("quote", "Q9");
  assert.deepEqual(o.linked(q, "quoted").map((r) => r._title), ["Ann's Diner"]);
  assert.equal(o.get("customer", "ANNS DINER LLC")._title, "Ann's Diner");
  assert.equal(o.get("item", "Canola oil")._key, "oil35");
  assert.deepEqual(keys(o.linked(o.get("customer", "Ann's Diner"), "quoted")), ["Q9"]);
});

test("linksOf and actionsOf read from one kind's side", () => {
  assert.ok(linksOf("item").some((l) => l.link === "bought_from" && !l.back && l.to === "supplier"));
  assert.ok(linksOf("supplier").some((l) => l.link === "bought_from" && l.back && l.says === "supplies"));
  assert.deepEqual(actionsOf("quote").map((a) => a.action), ["keep_watch", "add_note", "mark_quote", "reopen_quote"]);
});

test("an action is checked against the map: its kind, its target, its inputs, and the names it carries", () => {
  const o = ontologyOf(IN);
  const ok = checkAction("set_agreed_price", { kind: "customer", key: "Bo's Grill" }, { item: "flour 50 LB", unit_price_usd: "$24.50", from: "2026-12-01" }, o);
  assert.deepEqual(ok.action, { name: "set_agreed_price", target: { kind: "customer", key: "bo's grill", title: "Bo's Grill" }, args: { item: "Flour 50 lb", code: "FLR50", unit_price_usd: 24.5, from: "2026-12-01" }, who: "owner" });
  assert.match(checkAction("mark_quote", { kind: "quote", key: "Q1" }, { status: "lost", decided: "2026-11-25" }, o).say, /already won/, "a guardrail: a decided quote is not decided again");
  assert.match(checkAction("log_job", { kind: "customer", key: "Bo's Grill" }, { due: "2026-12-01" }, o, { who: "warehouse" }).say, /Only owner/, "who may take it");
  assert.match(checkAction("burn_it", { kind: "customer", key: "Bo's Grill" }, {}, o).say, /no action/);
  assert.match(checkAction("draft_order", { kind: "customer", key: "Bo's Grill" }, {}, o).say, /acts on a supplier/);
  assert.match(checkAction("log_job", { kind: "customer", key: "Nobody" }, { due: "2026-12-01" }, o).say, /No customer "Nobody"/);
  assert.match(checkAction("log_job", { kind: "customer", key: "Bo's Grill" }, {}, o).say, /needs due/);
  assert.match(checkAction("log_job", { kind: "customer", key: "Bo's Grill" }, { due: "2026-02-30" }, o).say, /is a day/);
  assert.match(checkAction("log_job", { kind: "customer", key: "Bo's Grill" }, { due: "2026-12-01", item: "Caviar" }, o).say, /No item "Caviar"/);
  assert.match(checkAction("log_job", { kind: "customer", key: "Bo's Grill" }, { due: "2026-12-01", sql: "drop" }, o).say, /not sql/);
  assert.match(checkAction("mark_quote", { kind: "quote", key: "Q2" }, { status: "maybe", decided: "2026-11-25" }, o).say, /won, lost/);
  assert.match(checkAction("draft_price", { kind: "customer", key: "Ann's Diner" }, { item: "Flour 50 lb", unit_price_usd: -3 }, o).say, /0 or more/);
});

test("applying an action: a new thing entered, a property set, or a draft handed on; never a send", () => {
  const o = ontologyOf(IN);
  const quote = applyAction(checkAction("log_quote", { kind: "customer", key: "Ann's Diner" }, { date: "2026-11-28", total_usd: 1200, what: "Holiday order" }, o).action, { id: "Q4", day: "2026-11-28" });
  assert.deepEqual(quote.log, { action: "log_quote", kind: "customer", key: "ann's diner", args: { date: "2026-11-28", total_usd: 1200, what: "Holiday order" }, who: "owner", day: "2026-11-28", id: "Q4" });
  delete quote.log;
  assert.deepEqual(quote, { entry: { kind: "quote", row: { quote: "Q4", date: "2026-11-28", total_usd: 1200, what: "Holiday order", day: "2026-11-28", by: "action", account: "Ann's Diner", status: "open" } } });
  // what was entered reads back as a thing, linked to its customer
  const o2 = ontologyOf({ ...IN, setup: { entered: { ...ENTERED, quote: [...ENTERED.quote, quote.entry.row] } } });
  assert.deepEqual(keys(o2.linked(o2.get("customer", "Ann's Diner"), "quoted")), ["Q4"]);
  const mat = applyAction(checkAction("add_material", { kind: "item", key: "FLR50" }, { item: "Salt", qty_per: 0.1 }, o).action, { id: "M2" });
  assert.equal(mat.entry.row.made, "Flour 50 lb", "a material is entered against the item it goes into");
  const won = applyAction(checkAction("mark_quote", { kind: "quote", key: "Q2" }, { status: "won", decided: "2026-11-25", order: "1003" }, o).action);
  delete won.log;
  assert.deepEqual(won, { set: { kind: "quote", key: "Q2", values: { status: "won", decided: "2026-11-25", order: "1003" } } });
  const draft = applyAction(checkAction("draft_note", { kind: "customer", key: "Ann's Diner" }, { words: "Your oil is in." }, o).action);
  delete draft.log;
  assert.deepEqual(draft, { hand: { to: "lib/mcp/drafts.js note", target: { kind: "customer", key: "ann's diner", title: "Ann's Diner" }, args: { words: "Your oil is in." } } });
});

test("on Henderson's made-up files: every kind built from a file is live, every link from it matches, in well under a second", async () => {
  const { PREFIX, build } = await import("../scripts/fixtures/henderson/make.mjs");
  const { importInvoices } = await import("./importer.js");
  const { importBills } = await import("./bill_import.js");
  const { importStockSheet, importPurchaseOrders } = await import("./stock.js");
  const { files } = build();
  const f = (n) => files[`${PREFIX}${n}`];
  const inputs = { rows: importInvoices(f("invoice-lines.csv")).rows, bills: importBills(f("supplier-bills.csv")).rows, sheet: importStockSheet(f("stock-count.csv")).rows, pos: importPurchaseOrders(f("purchase-orders.csv")).rows };
  const t0 = performance.now();
  const d = ontologyOf(inputs).describe();
  assert.ok(performance.now() - t0 < 2000, "the whole map of 7,195 invoice lines in under 2 s");
  for (const k of d.kinds) assert.equal(k.state, THINGS[k.kind].entered ? "ready" : "live", k.kind);
  // nothing was ever sent back to them: the kind is read, and holds none (lib/orders.test.mjs has a company with many)
  assert.equal(d.kinds.find((k) => k.kind === "return").count, 0);
  for (const l of d.links) if (!THINGS[l.from].entered && !THINGS[l.to].entered) assert.ok(l.pairs > 0 || [l.from, l.to].includes("return"), l.link);
  const o = ontologyOf(inputs);
  assert.equal(o.walk({ kind: "customer" }, ["places"]).length, o.things("order").length, "every order is placed by a customer");
});

test("lineage: a thing reads back the lines of the owner's own file it rests on, and an entered thing says it was entered", () => {
  const o = ontologyOf(IN);
  const ann = o.source(o.get("customer", "Ann's Diner"));
  assert.equal(ann.file, "invented.csv");
  assert.deepEqual(ann.lines.map((l) => l.line), [2, 3, 4]);
  assert.deepEqual(ann.lines[2], { line: 4, date: "2026-11-16", who: "Ann's Diner", what: "Fryer oil 35 lb", qty: 1, unit_usd: 42, amount_usd: 42 });
  const bill = o.source(o.things("supplier_bill").find((b) => b.supplier === "Prairie Mills"));
  assert.equal(bill.file, "bills.csv");
  assert.deepEqual(bill.lines.map((l) => [l.line, l.who, l.amount_usd]), [[2, "Prairie Mills", 180]]);
  assert.equal(o.source(o.get("quote", "Q1")).file, "entered in Hubris");
  assert.equal(o.source(o.get("customer", "Ann's Diner"), { max: 1 }).lines.length, 1, "capped at max, the newest kept");
});

test("an edit: the owner sets what the files cannot say, laid over the file's value; only what may be set, typed", () => {
  const o = ontologyOf({ ...IN, setup: { ...IN.setup, edits: [
    { kind: "customer", key: "Ann's Diner", property: "kind", value: "diner", day: "2026-11-20" },
    { kind: "customer", key: "ann's diner", property: "kind", value: "cafe", day: "2026-11-21" }, // the last wins
    { kind: "customer", key: "Bo's Grill", property: "spend_usd", value: 1 }, // not settable: ignored
  ] } });
  assert.equal(o.get("customer", "Ann's Diner").kind, "cafe");
  assert.notEqual(o.get("customer", "Bo's Grill").spend_usd, 1);
  const ok = checkAction("edit", { kind: "customer", key: "Bo's Grill" }, { property: "terms_days", value: "30" }, o);
  assert.deepEqual(applyAction(ok.action, { day: "2026-11-30" }).edit, { kind: "customer", key: "bo's grill", property: "terms_days", value: 30, day: "2026-11-30" });
  assert.match(checkAction("edit", { kind: "customer", key: "Bo's Grill" }, { property: "spend_usd", value: "1" }, o).say, /you can set kind, terms_days/);
  assert.match(checkAction("edit", { kind: "order", key: "1001" }, { property: "total_usd", value: "1" }, o).say, /Nothing on an order is set by hand/);
  assert.ok(!actionsOf("order").some((a) => a.action === "edit"), "no edit button where nothing can be set");
  // a price is linked to the agreed price for the same customer and item
  const price = o.things("price").find((p) => p.account === "Ann's Diner" && p.code === "OIL35");
  assert.deepEqual(o.linked(price, "agreed_for").map((a) => a.id), ["A1"]);
});

test("a thing read from the owner's sheet names its line, the way a thing from a file does", () => {
  const o = ontologyOf({ ...IN, setup: { entered: { quote: [{ quote: "Q7", account: "Ann's Diner", date: "2026-11-01", total_usd: 10, line: 4, sheet: "quotes.csv" }] } } }, "2026-11-20");
  const q = o.things("quote").find((x) => x.quote === "Q7");
  assert.deepEqual(q._cite.lines, [4]);
  assert.deepEqual(o.source(q), { file: "entered in Hubris", day: null, sheet: "quotes.csv", lines: [{ line: 4 }] });
  const typed = ontologyOf(IN).things("quote")[0];
  assert.equal(typed._cite.lines, undefined, "typed in by hand: no line");
});

test("interfaces: each kind maps every property of the shape to one of its own; a thing read through one", () => {
  for (const [name, face] of Object.entries(INTERFACES)) {
    for (const [kind, map] of Object.entries(face.implements)) {
      assert.ok(THINGS[kind], `${name}: ${kind}`);
      for (const [p, own] of Object.entries(map)) {
        assert.ok(p in face.properties, `${name}.${p}`);
        assert.ok(own in propertiesOf(kind), `${kind}.${own}`);
      }
    }
  }
  const o = ontologyOf(IN);
  assert.deepEqual(asInterface("party", o.get("supplier", "Gulf Oils")), { kind: "supplier", key: "gulf oils", title: "Gulf Oils", name: "Gulf Oils", spend_usd: 305 });
  assert.equal(asInterface("party", o.get("customer", "Ann's Diner")).name, "Ann's Diner");
  assert.equal(asInterface("deal", o.get("customer", "Ann's Diner")), null, "a customer is not a deal");
  const lines = ["order_line", "supplier_bill", "purchase_order"].flatMap((k) => o.things(k)).map((t) => asInterface("line", t));
  assert.equal(lines.length, ROWS.length + BILLS.length + POS.length);
  assert.ok(lines.every((l) => l.item && l.qty > 0 && l.date), "every line has its item, how many and its day");
});

test("two customers with the same invoice number stay two orders, each with its own lines, payment and quote", () => {
  const rows = [row(2, "Ann's Diner", "2026-11-02", "Flour 50 lb", "FLR50", 2500, "100", { paid: "2026-11-20" }), row(3, "Bo's Grill", "2026-11-03", "Fryer oil 35 lb", "OIL35", 4000, "100"), row(4, "Bo's Grill", "2026-11-04", "Flour 50 lb", "FLR50", 2500, "a1"), row(5, "Bo's Grill", "2026-11-05", "Flour 50 lb", "FLR50", 2500, null)];
  const quotes = [{ quote: "Q1", account: "Bo's Grill", date: "2026-11-01", total_usd: 40 }, { quote: "Q2", account: "bo's grill", date: "2026-11-01", total_usd: 40, status: "won", order: "100" }];
  const o = ontologyOf({ rows, setup: { entered: { quote: quotes } } });
  const [ann, bo] = ["Ann's Diner", "Bo's Grill"].map((who) => o.things("order").find((r) => r.account === who && r.order === "100"));
  assert.notEqual(ann._key, bo._key);
  assert.equal(o.get("order", ann._key), ann);
  assert.equal(o.get("order", bo._key), bo);
  assert.deepEqual(o.linked(ann, "has_line").map((l) => l.item), ["Flour 50 lb"]);
  assert.deepEqual(o.linked(bo, "has_line").map((l) => l.item), ["Fryer oil 35 lb"]);
  assert.equal(o.linked(ann, "settles").length, 1);
  assert.equal(o.linked(bo, "settles").length, 0, "Ann's payment is not Bo's");
  assert.equal(o.linked(o.get("quote", "Q2"), "became")[0], bo);
  const dayOnly = o.things("order").find((r) => r.date === "2026-11-05");
  assert.equal(o.linked(dayOnly, "has_line").length, 1, "an order with no number still has its line");
  assert.equal(o.get("order", "A1").account, "Bo's Grill", "a number only one customer has still opens it");
  assert.equal(o.get("order", "100"), null, "a number two have opens neither");
  const mark = (order) => checkAction("mark_quote", { kind: "quote", key: "Q1" }, { status: "won", decided: "2026-11-05", order }, o);
  assert.equal(mark("100").action.args.order, "100");
  const p = ontologyOf({ rows: [...rows, row(6, "Ann's Diner", "2026-11-06", "Flour 50 lb", "FLR50", 2500, "777")], setup: { entered: { quote: quotes } } });
  assert.match(checkAction("mark_quote", { kind: "quote", key: "Q1" }, { status: "won", decided: "2026-11-05", order: "777" }, p).say, /No order "777" for Bo's Grill/);
});

test("a thing worked out from many lines says how many, not only the few it shows", () => {
  const rows = Array.from({ length: 8 }, (_, i) => row(i + 2, "Ann's Diner", `2026-11-0${i + 1}`, "Flour 50 lb", "FLR50", 2500, String(100 + i)));
  const bills = Array.from({ length: 5 }, (_, i) => ({ ...BILLS[0], line: i + 2, when: `2026-10-0${i + 1}` }));
  const o = ontologyOf({ rows, bills });
  for (const [kind, key, of] of [["customer", "Ann's Diner", 8], ["item", "FLR50", 8], ["supplier", "Prairie Mills", 5]]) {
    const src = o.source(o.get(kind, key));
    assert.equal(src.of, of, kind);
    assert.equal(src.lines.length, 3, kind);
  }
});

test("the pairs the map counts are the pairs its links find, one thing at a time, whether or not the things were read first", () => {
  const inputs = () => ({ ...IN, setup: { entered: ENTERED, aliases: { customer: { "Bo's Grill": "Ann's Diner" } }, edits: [{ kind: "item", key: "flr50", property: "supplier", value: "Gulf Oils", day: "2026-11-01" }] } });
  const o = ontologyOf(inputs()), d = o.describe();
  for (const l of d.links) assert.equal(l.pairs, o.things(l.from).reduce((n, r) => n + o.linked(r, l.link).length, 0), l.link);
  for (const k of d.kinds) assert.equal(k.count, o.things(k.kind).length, k.kind);
  assert.deepEqual(o.describe(), d);
});

test("one request's map is made once, for each day asked; a setup changed gives another", () => {
  const inputs = { ...IN }, o = ontologyOf(inputs);
  assert.equal(ontologyOf(inputs), o);
  assert.notEqual(ontologyOf(inputs, "2026-11-10"), o);
  assert.equal(ontologyOf(inputs), o, "another day does not push today's out");
  inputs.setup = { ...inputs.setup, entered: {} };
  assert.equal(ontologyOf(inputs).things("quote").length, 0);
  assert.notEqual(ontologyOf({ ...IN }), ontologyOf({ ...IN }), "two requests never share one");
});
