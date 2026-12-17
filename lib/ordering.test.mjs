// The buyer ordering page's rules (task 11a, docs/history/SPEC.md section 11), on Henderson Supply's invented
// invoice export: the usuals at the account's own prices, the last order, the one suggestion, the delivery day,
// the safeguards, and the signed link. Every business, buyer and figure here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importInvoices } from "./importer.js";
import { DOUBLE_MINUTES, STALE_PRICE_DAYS, UNUSUAL_TIMES, checks, lastOrderOf, nextDelivery, orderRows, priceOrder, suggestionFor, usualsOf } from "./ordering.js";
import { liveLink, orderToken, orderUrl, readOrderToken } from "./order_link.js";
import { ordersOf } from "./firstrun.js";
import { messageFor, nameSaid, productSaid } from "./notes.js";

const read = (p) => readFileSync(new URL(`../scripts/fixtures/henderson/${p}`, import.meta.url), "utf8");
const ROWS = importInvoices(read("MADE-UP-henderson-invoice-lines.csv")).rows;
const SETUP = JSON.parse(read("MADE-UP-henderson-setup.json"));
const AS_OF = "2026-11-30";
const JOE = "Joe's Diner";

test("the usuals: every item the account ordered in six months, most frequent first, at the price it last paid", () => {
  const u = usualsOf(ROWS, JOE, { asOf: AS_OF });
  assert.deepEqual(u.map((x) => x.item).sort(), ["BEN10", "EGG15", "POT50", "SAL04", "TOR12"]);
  for (let i = 1; i < u.length; i++) assert.ok(u[i - 1].orders >= u[i].orders, "most frequent first");
  // the price is this account's own: its last line for the item, never another account's
  for (const x of u) {
    const last = ROWS.filter((r) => r.who === JOE && r.code === x.item).sort((a, b) => (a.when < b.when ? 1 : -1))[0];
    assert.equal(x.cents, last.unitCents, `${x.name} at Joe's own last price`);
    assert.equal(x.paidOn, last.when);
  }
  // an item hidden by the owner, or marked out of stock, does not show
  assert.ok(!usualsOf(ROWS, JOE, { asOf: AS_OF, hidden: ["SAL04"], out: ["EGG15"] }).some((x) => x.item === "SAL04" || x.item === "EGG15"));
  // a price the account last paid long ago is flagged stale for the owner
  const later = usualsOf(ROWS, JOE, { asOf: "2027-06-30" });
  assert.equal(later.length, 0, "nothing ordered in the six months before is a usual");
  const edge = usualsOf(ROWS, JOE, { asOf: new Date(Date.parse(`${AS_OF}T00:00:00Z`) + (STALE_PRICE_DAYS + 1) * 86400000).toISOString().slice(0, 10) });
  assert.ok(edge.length && edge.every((x) => x.stale));
  assert.equal(usualsOf(ROWS, "Nobody Here").length, 0);
});

test("repeat last order: its lines at today's prices, without what can't be ordered now", () => {
  const last = lastOrderOf(ROWS, JOE, { asOf: AS_OF });
  assert.equal(last.when, AS_OF);
  assert.equal(last.lines.length, 5);
  assert.equal(last.total, last.lines.reduce((s, l) => s + l.qty * l.cents, 0));
  const out = lastOrderOf(ROWS, JOE, { asOf: AS_OF, out: ["SAL04"] });
  assert.equal(out.lines.length, 4);
  assert.deepEqual(out.left, ["Salsa, 1 gal, 4 ct"], "the page can say what was left out");
  assert.equal(lastOrderOf(ROWS, "Nobody Here"), null);
});

test("at most one suggestion, Hubris's cross-sell, never one the owner hid", () => {
  const s = suggestionFor(ROWS, JOE, { asOf: AS_OF, setup: SETUP });
  assert.deepEqual({ item: s.item, says: s.says }, { item: "FRY35", says: "Places like yours also order fryer oil." });
  assert.ok(!ROWS.some((r) => r.who === JOE && r.code === "FRY35"), "Joe's has never ordered it");
  assert.ok(s.cents > 0);
  assert.equal(suggestionFor(ROWS, JOE, { asOf: AS_OF, setup: SETUP, hidden: ["FRY35"] }), null);
  assert.equal(suggestionFor(ROWS, JOE, { asOf: AS_OF, setup: SETUP, out: ["FRY35"] }), null);
});

// A distributor's item names carry acronyms (GFCI, PEX, LED, THHN): the suggestion and the cross-sell note say them as
// written, and everything else in lower case, as a sentence would.
test("a product is said as a sentence says it: lower case, but for its acronyms", () => {
  const said = { "Fryer oil, 35 lb": "fryer oil", "Eggs, 15 dozen": "eggs", "GFCI outlets, 20 A, 10 ct": "GFCI outlets",
    "PEX pipe, 1/2 in, 300 ft coil": "PEX pipe", "LED can lights, 6 in, 12": "LED can lights", "NM-B cable, 14/2, 250 ft": "NM-B cable",
    "A19 lamps, 24 ct": "A19 lamps", "A frame signs": "a frame signs", "2x4 studs, 8 ft, 10 ct": "2x4 studs", "Welding wire, ER70S-6, 33 lb": "welding wire" };
  for (const [product, words] of Object.entries(said)) assert.equal(productSaid(product), words, product);
  assert.match(messageFor({ kind: "cross_sell", product: "GFCI outlets, 20 A, 10 ct" }, { business: "Sample Electric Supply", owner: "Pat" }),
    /also order GFCI outlets from us\./);
});

// The moves on the owner's Today name the supplier and the product as a person would write them, not as the bills print them.
test("a supplier the bills print in capitals is said in a sentence's case; a typed name is kept", () => {
  const said = { "LONE STAR FINDINGS": "Lone Star Findings", "GULF COAST CHAIN CO": "Gulf Coast Chain Co", "ACME MFG LLC": "Acme MFG LLC",
    "JOE'S HVAC SUPPLY": "Joe's HVAC Supply", "A&B 2 DISTRIBUTING": "A&B 2 Distributing", "Sysco North Texas": "Sysco North Texas" };
  for (const [name, words] of Object.entries(said)) assert.equal(nameSaid(name), words, name);
});

test("the delivery day: the next one from tomorrow before the cut-off, from the day after once it has passed", () => {
  const mt = { days: [1, 4], cutoff: "14:00", timeZone: "America/Chicago" };
  // Monday 30 November, 6 a.m. in Dallas: Thursday
  assert.deepEqual(nextDelivery({ ...mt, now: new Date("2026-11-30T12:00:00Z") }), { date: "2026-12-03", late: false, moved: null });
  // Wednesday 2 December, 3 p.m.: Thursday's cut-off has passed, so Monday, and the page says it moved
  assert.deepEqual(nextDelivery({ ...mt, now: new Date("2026-12-02T21:00:00Z") }), { date: "2026-12-07", late: true, moved: "2026-12-03" });
  // past the cut-off, with the next delivery day still ahead after it: later, but nothing moved
  assert.deepEqual(nextDelivery({ days: [4], cutoff: "14:00", now: new Date("2026-11-30T21:00:00Z") }), { date: "2026-12-03", late: true, moved: null });
});

test("prices are the account's own: a price the page sends is never read, and anything else is dropped", () => {
  const usuals = usualsOf(ROWS, JOE, { asOf: AS_OF });
  const suggestion = suggestionFor(ROWS, JOE, { asOf: AS_OF, setup: SETUP });
  const o = priceOrder([{ item: "EGG15", qty: 2, cents: 1 }, { item: "EGG15", qty: 1 }, { item: "FRY35", qty: 1 }, { item: "CHK40", qty: 3 }, { item: "BEN10", qty: 0 }, { item: "TOR12", qty: 2.5 }], { usuals, suggestion });
  const egg = usuals.find((u) => u.item === "EGG15");
  assert.deepEqual(o.lines.map((l) => [l.item, l.qty, l.cents]), [["EGG15", 3, egg.cents], ["FRY35", 1, suggestion.cents]]);
  assert.deepEqual(o.dropped, ["CHK40", "BEN10", "TOR12"], "an item this account can't order here, and quantities that aren't whole numbers from 1 to 999");
  assert.equal(o.total, 3 * egg.cents + suggestion.cents);
});

test("orders must not go wrong: an unusual quantity and a double order are asked about, then go once confirmed", () => {
  const usuals = usualsOf(ROWS, JOE, { asOf: AS_OF });
  const pot = usuals.find((u) => u.item === "POT50");
  const now = new Date("2026-11-30T12:30:00Z");
  const big = priceOrder([{ item: "POT50", qty: pot.usual * UNUSUAL_TIMES }], { usuals });
  const c = checks(big, { usuals, now });
  assert.deepEqual(c.asks, [{ key: "unusual:POT50", say: `You usually order ${pot.usual} of Russet potatoes, 50 lb. Did you mean ${pot.usual * UNUSUAL_TIMES}?` }]);
  assert.deepEqual(checks(big, { usuals, now, confirmed: ["unusual:POT50"] }).asks, []);
  assert.deepEqual(checks(priceOrder([{ item: "POT50", qty: pot.usual * UNUSUAL_TIMES - 1 }], { usuals }), { usuals, now }).asks, []);
  // the same order within the hour asks; an hour and a minute later it does not
  const usual = priceOrder([{ item: "POT50", qty: pot.usual }, { item: "EGG15", qty: 3 }], { usuals });
  const placed = { placed_at: "2026-11-30T12:02:00Z", lines: [...usual.lines].reverse() };
  assert.deepEqual(checks(usual, { usuals, recent: [placed], now }).asks, [{ key: "double", say: "You placed this same order at 6:02 AM. Send it again?" }]);
  assert.deepEqual(checks(usual, { usuals, recent: [placed], now: new Date(Date.parse(placed.placed_at) + (DOUBLE_MINUTES + 1) * 60000) }).asks, []);
  assert.deepEqual(checks(usual, { usuals, recent: [{ ...placed, lines: [usual.lines[0]] }], now }).asks, [], "a different order is not a double");
});

test("a placed order becomes invoice rows: one more order on the account's branch", () => {
  const usuals = usualsOf(ROWS, JOE, { asOf: AS_OF });
  const o = { account: JOE, number: 1001, date: "2026-12-01", placed_at: "2026-12-01T12:05:00Z", ...priceOrder([{ item: "EGG15", qty: 3 }, { item: "BEN10", qty: 2 }], { usuals }) };
  const rows = orderRows(o);
  assert.deepEqual(rows.map((r) => [r.who, r.when, r.code, r.qty, r.cents, r.invoice, r.source]),
    [[JOE, "2026-12-01", "EGG15", 3, 3 * o.lines[0].cents, "ORDER-1001", "ordering_page"], [JOE, "2026-12-01", "BEN10", 2, 2 * o.lines[1].cents, "ORDER-1001", "ordering_page"]]);
  const before = ordersOf(ROWS).get(JOE).length;
  assert.equal(ordersOf([...ROWS, ...rows]).get(JOE).length, before + 1);
});

test("a buyer's link is signed, names one account, and stops when revoked or when ordering is off", () => {
  const secret = "test-secret-not-a-real-one";
  const t = orderToken(secret, { clientId: "c-1", account: JOE, v: 1, business: "Henderson Supply", phone: "214-555-0100" });
  assert.deepEqual(readOrderToken(secret, t), { clientId: "c-1", account: JOE, v: 1, business: "Henderson Supply", phone: "214-555-0100" },
    "the distributor's name and phone ride in the link, for the fallback when the database is down");
  assert.equal(readOrderToken("another-secret", t), null);
  const [body, mac] = t.split(".");
  const forged = Buffer.from(JSON.stringify({ c: "c-1", a: "Acme Foods", v: 1 })).toString("base64url");
  assert.equal(readOrderToken(secret, `${forged}.${mac}`), null, "another account's name with Joe's signature");
  assert.equal(readOrderToken(secret, `${body}.${mac}x`), null);
  assert.equal(readOrderToken(secret, "nonsense"), null);
  assert.equal(readOrderToken(null, t), null);
  assert.throws(() => orderToken("", { clientId: "c-1", account: JOE }), /ORDER_LINK_SECRET/);
  assert.equal(orderUrl("https://www.hubricon.com", t), `https://www.hubricon.com/order#${t}`, "after the #, which no request carries");
  const read = readOrderToken(secret, t);
  const on = { ordering: { since: "2026-11-02", buyers: { [JOE]: { v: 1 } } } };
  assert.equal(liveLink(on, read), true);
  assert.equal(liveLink({ ordering: { ...on.ordering, buyers: { [JOE]: { v: 2 } } } }, read), false, "a new link replaces the old");
  assert.equal(liveLink({ ordering: { ...on.ordering, buyers: { [JOE]: { v: 1, revoked: true } } } }, read), false);
  assert.equal(liveLink({ ordering: { buyers: { [JOE]: { v: 1 } } } }, read), false, "no link works until the owner turns ordering on");
  assert.equal(liveLink(on, null), false);
});
