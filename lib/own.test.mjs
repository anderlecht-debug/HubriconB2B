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

test("each watch is worked out on the rows, the furthest first, past its line only", () => {
  const quiet = ownResult(make({ measure: "days_since_order", op: "over", value: 5 }), IN, AS_OF);
  assert.deepEqual(quiet.rows.map((r) => [r.who, r.value]), [["Cy", 29], ["Ann", 7]]);
  assert.match(quiet.rows[1].says, /^Last order 7 days ago, on Nov 23, \$100\.$/);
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
  assert.match(html, /Every one is in <a href="#yours">Yours<\/a>\. To add or change one, ask your own AI with Hubricon connected, in your own words\./);
  const text = html.replace(/<[^>]+>/g, " ");
  assert.equal(NEVER_SAY.exec(text), null, text);
  for (const [name, rx] of [["ABSENCE", ABSENCE], ["CLAIM", CLAIM], ["OTHERS", OTHERS]]) assert.equal(rx.exec(text), null, name);
  // none saved: no card; nothing due and nothing later: no card
  assert.equal(ownCard(ownView([], inputs, "2026-11-30")), "");
  assert.equal(ownView(own, null, "2026-11-30"), null);
});
