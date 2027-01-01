// Your own (docs/build/OWN.md, lib/own.js): what an owner asks Hubris to keep an eye on, checked and worked out on
// Henderson Supply's made-up files, and on small invented rows whose answers are counted by hand. Every business,
// account and figure here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_SHOWN, MEASURES, dueOn, itemNamed, ownResult, ownSaid, ownView, readOwn } from "./own.js";
import { sampleOf } from "../scripts/owner-still.mjs";
import { NEVER_SAY } from "./owner.js";
import { ownCard } from "./owner_page.js";
import { ABSENCE, CLAIM, OTHERS } from "../scripts/lib/says-what-it-is.mjs";

// three accounts, invented: Ann orders every 7 days to Nov 23; Bo every 7 days from Aug 3 to Nov 30, paying in 40 days; Cy once
const row = (line, who, when, cents, extra = {}) => ({ line, who, when, what: "Flour, 50 lb", code: "FL50", qty: 1, cents, unitCents: cents, invoice: `${who}-${when}`, ...extra });
const ROWS = [];
let n = 2;
for (const d of ["2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"]) ROWS.push(row(n++, "Ann", d, 10000));
for (let t = Date.UTC(2026, 7, 3); t <= Date.UTC(2026, 10, 30); t += 7 * 86400000) {
  const d = new Date(t).toISOString().slice(0, 10);
  const paid = new Date(Date.parse(`${d}T00:00:00Z`) + 40 * 86400000).toISOString().slice(0, 10);
  ROWS.push(row(n++, "Bo", d, 20000, { due: new Date(Date.parse(`${d}T00:00:00Z`) + 30 * 86400000).toISOString().slice(0, 10), paid }));
}
ROWS.push(row(n++, "Cy", "2026-11-01", 5000, { what: "Salt, 25 lb", code: "SA25" }));
const IN = { rows: ROWS };
const AS_OF = "2026-11-30";
const make = (raw) => { const r = readOwn({ name: "Test", asked: "test", measure: "days_since_order", op: "over", value: 5, ...raw }, { rows: ROWS }); assert.ok(r.own, r.say); return r.own; };

test("each watch is worked out on the rows, the most money in a year first, past its line only", () => {
  const quiet = ownResult(make({ measure: "days_since_order", op: "over", value: 5 }), IN, AS_OF);
  assert.deepEqual(quiet.rows.map((r) => [r.who, r.value]), [["Ann", 7], ["Cy", 29]]);
  assert.match(quiet.rows[0].says, /^Last order 7 days ago, on Nov 23, \$100\. \$[\d,]+ with you in the last year\.$/);
  const past = ownResult(make({ measure: "days_past_usual", op: "over", value: -1 }), IN, AS_OF);
  assert.deepEqual(past.rows.map((r) => [r.who, r.value]), [["Ann", 0]], "Ann is on her 7-day gap today; Bo ordered today");
  const pay = ownResult(make({ measure: "days_to_pay", op: "over", value: 35 }), IN, AS_OF);
  // only invoices paid by the file's last day count: Bo's latest are not paid yet
  assert.deepEqual(pay.rows.map((r) => [r.who, r.value]), [["Bo", 40]]);
  assert.match(pay.rows[0].says, /^Pays in about 40 days on 30-day terms, over its last 6 paid invoices\.$/);
  const big = ownResult(make({ measure: "last_order_usd", op: "under", value: 150 }), IN, AS_OF);
  assert.deepEqual(big.rows.map((r) => [r.who, r.value]), [["Cy", 50], ["Ann", 100]]);
  const only = ownResult(make({ measure: "last_order_usd", op: "under", value: 150, accounts: ["ann"] }), IN, AS_OF);
  assert.deepEqual(only.rows.map((r) => r.who), ["Ann"]);
});

test("a last order of an earlier year is said with its year: June of last year is not this June", () => {
  const says = (when) => ownResult(make({ measure: "last_order_usd", op: "over", value: 1 }), { rows: [...ROWS, row(98, "Di", when, 79100)] }, AS_OF).rows.find((r) => r.who === "Di").says;
  assert.deepEqual([says("2025-06-17"), says("2026-06-17")], ["Last order $791, on Jun 17, 2025.", "Last order $791, on Jun 17."]);
});

test("an item is matched to the invoices, or the owner is asked which one", () => {
  assert.deepEqual(itemNamed("flour", ROWS).item, { code: "FL50", what: "Flour, 50 lb" });
  assert.deepEqual(itemNamed("SA25", ROWS).item, { code: "SA25", what: "Salt, 25 lb" });
  assert.match(itemNamed("sugar", ROWS).say, /No item on the invoices matches "sugar"/);
  const both = [...ROWS, row(99, "Ann", "2026-11-01", 100, { what: "Flour, 25 lb", code: "FL25" })];
  assert.match(itemNamed("flour", both).say, /could be Flour, 50 lb \(FL50\), Flour, 25 lb \(FL25\)\. Ask the owner which one\./);
  const item = ownResult(make({ measure: "days_since_item", op: "over", value: 3, item: "flour" }), IN, AS_OF);
  assert.deepEqual(item.rows.map((r) => [r.who, r.value]), [["Ann", 7]]);
  assert.match(item.rows[0].says, /^Last bought it 7 days ago, on Nov 23\. 6 orders of it in your invoices\.$/);
});

test("a watch an assistant sends is checked, and what to fix is said in plain words", () => {
  const bad = (raw, rx) => assert.match(readOwn({ name: "T", asked: "t", measure: "days_since_order", op: "over", value: 5, ...raw }, { rows: ROWS }).say, rx);
  bad({ name: " " }, /short name/);
  bad({ asked: "" }, /own words/);
  bad({ measure: "vibes" }, /measure is one of days_since_order/);
  bad({ op: "above" }, /op is "over" or "under"/);
  bad({ value: 1.5 }, /whole number from 0 to 730/);
  bad({ every: "someday" }, /every is "day"/);
  bad({ measure: "days_since_item" }, /give item/);
  bad({ measure: "item_pace_change_pct", accounts: ["Ann"] }, /takes no accounts/);
  bad({ accounts: ["Zed"] }, /No account on the invoices matches "Zed"/);
  const ok = make({ every: "Monday" });
  assert.equal(ok.every, 1);
  assert.equal(dueOn(ok, "2026-11-30"), true, "Nov 30, 2026 is a Monday");
  assert.equal(dueOn(ok, "2026-12-01"), false);
  assert.equal(dueOn(make({}), "2026-12-01"), true, "every morning by default");
});

test("each watch reads back as one plain sentence", () => {
  assert.equal(ownSaid(make({ measure: "days_since_item", op: "over", value: 14, item: "flour", every: "monday" })),
    "Every Monday: accounts that buy Flour, 50 lb, with none of it in over 14 days.");
  assert.equal(ownSaid(make({ measure: "spend_change_pct", op: "under", value: -20 })), "Every morning: accounts spending 20% or more below their usual 4 weeks.");
  assert.equal(ownSaid(make({ measure: "last_order_usd", op: "over", value: 3000, accounts: ["Ann", "Bo"] })), "Every morning: accounts whose last order was over $3,000. Only Ann and Bo.");
  for (const k of Object.keys(MEASURES)) for (const op of ["over", "under"]) {
    const s = MEASURES[k].said(op, 10, { item: { what: "Flour, 50 lb" } });
    assert.ok(s && !/undefined|NaN/.test(s), `${k} ${op}: ${s}`);
  }
});

test("on Henderson's sample, the watches an owner might ask for show what the files bear out", async () => {
  const s = await sampleOf();
  const inputs = await s.store.inputs("h");
  const asOf = "2026-11-30";
  const r = (raw) => readOwn({ name: "T", asked: "t", ...raw }, { rows: inputs.rows });
  const oil = ownResult(r({ measure: "days_since_item", op: "over", value: 14, item: "fryer oil" }).own, inputs, asOf);
  assert.deepEqual(oil.rows.map((x) => x.who), ["Blue Door Catering", "Acme Foods", "Garland Road Tex-Mex"]);
  const low = ownResult(r({ measure: "days_of_stock", op: "under", value: 10 }).own, inputs, asOf);
  assert.deepEqual(low.rows.map((x) => [x.who, x.value]), [["Fryer oil, 35 lb jug", 4]], "the planted running-low item (golden.json stock)");
  assert.deepEqual(ownResult(r({ measure: "days_of_stock", op: "under", value: 10 }).own, { ...inputs, sheet: null }, asOf).needs, "a stock count");
  const late = ownResult(r({ measure: "days_to_pay", op: "over", value: 45 }).own, inputs, asOf);
  assert.deepEqual(late.rows.map((x) => x.who), ["Northside Grill"], "the planted slow payer");
  const less = ownResult(r({ measure: "spend_change_pct", op: "under", value: -20 }).own, inputs, asOf);
  assert.equal(less.rows[0].who, "Acme Foods", "the planted slipping account spends least against its usual");
  assert.ok(less.rows.length <= MAX_SHOWN && less.total >= less.rows.length);
});

test("Today's card shows the ones due today in the owner's words, never a word the owner's screens keep out", async () => {
  const s = await sampleOf();
  const inputs = await s.store.inputs("h");
  const own = [
    readOwn({ name: "Fryer oil watch", asked: "Every Monday, anyone who buys fryer oil and hasn't in two weeks", measure: "days_since_item", op: "over", value: 14, item: "fryer oil", every: "monday" }, { rows: inputs.rows }).own,
    readOwn({ name: "Slow payers", asked: "Who takes more than 45 days to pay?", measure: "days_to_pay", op: "over", value: 45, every: "friday" }, { rows: inputs.rows }).own,
  ];
  s.store.inputsOf.h.own = { name: "Your own", rows: own };
  const v = await s.view(s.T0);   // Nov 30, 2026: a Monday
  assert.deepEqual(v.own.due.map((w) => [w.name, w.total]), [["Fryer oil watch", 3]]);
  assert.deepEqual(v.own.later, [{ name: "Slow payers", when: "Every Friday" }]);
  const html = ownCard(v.own);
  assert.match(html, /You asked: “Every Monday, anyone who buys fryer oil and hasn&#39;t in two weeks”/);
  assert.match(html, /Also yours: Slow payers \(every Friday\)\./);
  assert.match(html, /Every one is in <a href="#built">Hubris<\/a>, where you can turn more on or take one out\./);
  const text = html.replace(/<[^>]+>/g, " ");
  assert.equal(NEVER_SAY.exec(text), null, text);
  for (const [name, rx] of [["ABSENCE", ABSENCE], ["CLAIM", CLAIM], ["OTHERS", OTHERS]]) assert.equal(rx.exec(text), null, name);
  // none saved: no card; nothing due and nothing later: no card
  assert.equal(ownCard(ownView([], inputs, "2026-11-30")), "");
  assert.equal(ownView(own, null, "2026-11-30"), null);
});

// ── the two parts round three of the proving ground asked for (docs/build/PROVING.md) ──
// Six invented accounts and five items. Four are machine shops (they buy end mills and taps; three of them inserts);
// two are diners (they buy flour and salt). Mill has never bought inserts, and buys what the insert buyers buy.
test("who should be buying an item and never has: an account whose own buying is what the item's buyers buy", () => {
  const rows = [];
  let line = 2;
  const buy = (who, code, what) => { for (const when of ["2026-09-01", "2026-10-01", "2026-11-01"]) rows.push({ line: line++, who, when, code, what, qty: 1, cents: 5000, unitCents: 5000, invoice: `${who}-${code}-${when}` }); };
  for (const who of ["Lathe", "Bore", "Turn"]) { buy(who, "INS", "Carbide inserts, box of 10"); buy(who, "EM", "End mills, 1/2 in"); buy(who, "TAP", "Tap set"); }
  buy("Mill", "EM", "End mills, 1/2 in"); buy("Mill", "TAP", "Tap set"); buy("Mill", "FL", "Flour, 50 lb");
  for (const who of ["Diner", "Cafe"]) { buy(who, "FL", "Flour, 50 lb"); buy(who, "SA", "Salt, 25 lb"); }
  const r = readOwn({ name: "Not buying inserts", asked: "Which machine shops aren't buying inserts from me?", measure: "item_fit_pct", op: "over", value: 33, item: "carbide inserts", every: "monday" }, { rows });
  assert.ok(r.own, r.say);
  assert.equal(ownSaid(r.own), "Every Monday: accounts that have never bought Carbide inserts, box of 10, and whose own buying is over 33% what its buyers buy.");
  const got = ownResult(r.own, { rows }, "2026-11-30");
  // Mill buys three items again and again, and two of them are the insert buyers' own; the diners buy none of them
  assert.deepEqual(got.rows.map((x) => [x.who, x.value]), [["Mill", 67]]);
  assert.equal(got.rows[0].says, "No carbide inserts on any invoice. 2 of the 3 items it buys again and again are ones its buyers buy and other accounts mostly do not (End mills; Tap set).");
  assert.ok(got.rows[0].lines.length && got.rows[0].lines.every((l) => rows.some((x) => x.line === l && x.who === "Mill")), "it cites Mill's own lines");
  // everyone who never bought it, with the line at nothing: the diners are there at 0, and no buyer of inserts is
  const all = ownResult({ ...r.own, op: "over", value: -1 }, { rows }, "2026-11-30");
  assert.deepEqual(all.rows.map((x) => [x.who, x.value]), [["Mill", 67], ["Cafe", 0], ["Diner", 0]]);
  // an item with fewer than three buyers says nothing about what its buyers have in common
  const few = readOwn({ name: "Not buying salt", asked: "x", measure: "item_fit_pct", op: "over", value: 0, item: "SA" }, { rows });
  assert.deepEqual(ownResult(few.own, { rows }, "2026-11-30").rows, []);
});

test("a supplier's rises: every item raised 3% or more in the last 90 days and kept there, with what it adds in a year", () => {
  const sale = [{ line: 2, who: "Ann", when: "2026-11-20", code: "BOLT", what: "Hex bolts, box of 100", qty: 1, cents: 4000, unitCents: 4000, invoice: "A-1" }];
  const bill = (line, when, code, what, unitCents, qty = 100) => ({ line, when, supplier: "NORDEN FASTENER", code, what, qty, unitCents, cents: unitCents * qty });
  const bills = [
    bill(2, "2026-08-01", "BOLT", "Hex bolts, box of 100", 1000), bill(3, "2026-10-01", "BOLT", "Hex bolts, box of 100", 1060), bill(4, "2026-11-01", "BOLT", "Hex bolts, box of 100", 1060),
    bill(5, "2026-08-01", "NUT", "Hex nuts, box of 100", 500), bill(6, "2026-10-15", "NUT", "Hex nuts, box of 100", 510),            // 2%: under the rule
    bill(7, "2026-03-01", "WSH", "Washers, box of 100", 200), bill(8, "2026-05-01", "WSH", "Washers, box of 100", 230),             // 15%, and over 90 days ago
    bill(9, "2026-09-20", "ANC", "Wedge anchors, box of 25", 2000), bill(10, "2026-10-20", "ANC", "Wedge anchors, box of 25", 2200), bill(11, "2026-11-10", "ANC", "Wedge anchors, box of 25", 2000),   // went up and came back
  ];
  const inputs = { rows: sale, bills };
  const r = readOwn({ name: "Suppliers that went up", asked: "Which suppliers went up on me, and on what?", reading: "supplier_rises", every: "monday" }, { rows: sale });
  assert.ok(r.own, r.say);
  assert.equal(ownSaid(r.own), "Every Monday: items a supplier raised 3% or more in the last 90 days, and kept there.");
  const got = ownResult(r.own, inputs, "2026-11-30");
  assert.deepEqual(got.rows.map((x) => x.who), ["Norden Fastener · Hex bolts, box of 100"]);
  assert.match(got.rows[0].says, /raised hex bolts 6% on Oct 1\. \$10\.00 to \$10\.60 each\. About \$\d[\d,]* more a year at what you buy now, an estimate\.$/);
  assert.deepEqual(got.rows[0].lines, [2, 3, 4], "it cites the bills the rise is read from: the one before it, and each since");
  // a line on the rise itself: only rises over 10%
  const big = readOwn({ name: "Big rises", asked: "x", reading: "supplier_rises", line: { field: "rise_pct", op: "over", value: 10 } }, { rows: sale });
  assert.ok(big.own, big.say);
  assert.equal(ownResult(big.own, inputs, "2026-11-30").total, 0);
  // with no supplier bills it says what it needs, and shows nothing
  assert.deepEqual(ownResult(r.own, { rows: sale }, "2026-11-30"), { rows: [], total: 0, needs: "your supplier bills" });
});

test("an empty list says the file it needs: due or paid dates on the invoices, or bills for what is sold", () => {
  // an accounting system's sales report: the same invoices with no due date and no paid date (the proving ground, 2026-12-19)
  const bare = { rows: ROWS.map(({ due, paid, ...r }) => r) };
  const late = make({ measure: undefined, op: undefined, value: undefined, every: "friday",
    query: { table: "orders", where: [{ field: "open", op: "=", value: true }, { field: "days_past_due", op: ">", value: 0 }], fields: ["order", "account", "days_past_due"], sort: [{ by: "days_past_due", dir: "desc" }] } });
  assert.deepEqual(ownResult(late, bare, AS_OF), { rows: [], total: 0, needs: "an invoice export with due dates" });
  const dueOnly = { rows: ROWS.map(({ paid, ...r }) => r) };
  assert.equal(ownResult(late, dueOnly, AS_OF).needs, "an invoice export with paid dates");
  assert.equal(ownResult(late, IN, AS_OF).needs, null, "with both dates it reads");
  const slow = make({ measure: "days_to_pay", op: "over", value: 30 });
  assert.deepEqual(ownResult(slow, bare, AS_OF), { rows: [], total: 0, needs: "an invoice export with paid dates" });
  assert.deepEqual(ownResult(slow, IN, AS_OF).rows.map((r) => r.who), ["Bo"]);
  // a query that reads no dates needs none
  const all = make({ measure: undefined, op: undefined, value: undefined, query: { table: "orders", where: [], group_by: ["account"], measures: [{ op: "count" }] } });
  assert.equal(ownResult(all, bare, AS_OF).needs, null);
  // a maker's bills are for its materials, none for what it sells: prices behind cost says so instead of showing nothing
  const behind = make({ measure: undefined, op: undefined, value: undefined, reading: "stale_prices" });
  const resin = [{ line: 2, who: "Resin Co", when: "2026-10-01", code: "RES", what: "Resin, drum", qty: 1, unitCents: 50000, cents: 50000 }];
  assert.deepEqual(ownResult(behind, { rows: ROWS, bills: resin }, AS_OF), { rows: [], total: 0, needs: "supplier bills for the items you sell" });
  assert.equal(ownResult(behind, { rows: ROWS }, AS_OF).needs, "your supplier bills");
  assert.equal(ownResult(behind, { rows: ROWS, bills: [{ ...resin[0], code: "FL50", what: "Flour, 50 lb" }] }, AS_OF).needs, null);
});

test("a list that can't be worked out shows every day until it is mended; one recalled keeps its earlier version's days; a query waits for its file", () => {
  const good = { name: "Q", asked: "a", reading: "lapsed", every: 1 }, bad = { ...good, reading: "gone_reading" };
  const inputs = { rows: [{ who: "A", what: "x", when: "2026-11-30", cents: 100, qty: 1, line: 2 }] };
  const on = (o, today) => ownView([o], inputs, "2026-11-30", { today });
  assert.ok(on(bad, "2026-12-01").due[0].held, "a Monday list, on a Tuesday");
  assert.equal(on({ ...bad, versions: [good] }, "2026-12-01").later[0].when, "Every Monday");
  assert.ok(on({ ...bad, versions: [good] }, "2026-11-30").due[0].recalled);
  assert.equal(on({ ...good, every: undefined }, "2026-12-01").due.length, 1, "no day stored is every morning");
  assert.equal(ownResult({ query: { table: "bills", where: [], group_by: [], measures: [], sort: [] } }, inputs, "2026-11-30").needs, "your supplier bills");
});

test("a list worked out once is worked out again when the files change, and marking a row it gave changes no later answer", () => {
  const rows = [...ROWS], inputs = { rows };
  const lists = [make({ value: 5 }), { name: "Late", asked: "x", recipe: "gone_quiet", inputs: { days: 1 }, every: "day" }, { name: "Orders", asked: "x", query: { table: "accounts", where: [], group_by: [], measures: [], sort: [{ by: "days_since_order", dir: "desc" }], limit: 10 }, every: "day" }];
  const was = lists.map((o) => structuredClone(ownResult(o, inputs, AS_OF)));
  for (const o of lists) {
    const r = ownResult(o, inputs, AS_OF);
    for (const x of r.rows) { x.who = "marked"; x.lines.push(-1); if (x.at) x.at.kind = "marked"; }
    r.rows.length = 0; r.total = -1;
  }
  assert.deepEqual(lists.map((o) => ownResult(o, inputs, AS_OF)), was);
  assert.equal(ownResult(lists[0], inputs, AS_OF, { max: 1 }).rows.length, 1, "fewer rows asked for");
  assert.equal(ownResult(lists[0], inputs, AS_OF).rows.length, 2, "and then more");
  // the same list drawn at another day, the same files read as of another, and Cy ordering again
  assert.deepEqual(ownResult({ ...lists[0], value: 10 }, inputs, AS_OF).rows.map((r) => r.who), ["Cy"]);
  assert.equal(ownResult(lists[0], inputs, "2026-12-01").rows.find((r) => r.who === "Cy").value, 30);
  rows.push(row(99, "Cy", AS_OF, 5000));
  assert.deepEqual(ownResult(lists[0], inputs, AS_OF).rows.map((r) => r.who), ["Ann"]);
  // two names said to be one business: Ann is Bo now, and Bo ordered today
  inputs.setup = { aliases: { customer: { Ann: "Bo" } } };
  assert.deepEqual(ownResult(lists[0], inputs, AS_OF).rows, []);
});

test("a stock count sent since is read: a list that waited for it stops waiting", () => {
  const inputs = { rows: ROWS }, low = { name: "Low", asked: "x", reading: "running_low", every: "day" };
  assert.equal(ownResult(low, inputs, AS_OF).needs, "a stock count");
  inputs.sheet = [{ line: 2, code: "FL50", what: "Flour, 50 lb", onHand: 5, counted: AS_OF }];
  assert.equal(ownResult(low, inputs, AS_OF).needs, null);
});
