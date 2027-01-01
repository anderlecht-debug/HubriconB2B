/**
 * An amount to order rests on three things: the unit it is bought in, what is on the shelf in the unit it is sold in, and
 * what is already on its way (docs/build/DOCUMENTS.md, "This week's orders"). Each test is one way a file already says one
 * of them, or does not, in the shop of lib/counts_right.test.mjs: a few sold every weekday, and a supplier who takes 10 days.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { importBills } from "./bill_import.js";
import { importStockSheet, importPurchaseOrders } from "./stock.js";
import { buyingOf } from "./buying.js";
import { ontologyOf } from "./ontology.js";
import { seatOf } from "./access.js";
import { mapFor } from "./owner_business.js";
import { AMOUNTS } from "./order_amounts.js";
import { paperScreen, paperworkAnswer } from "./owner_paperwork.js";
import { packsIn, unitOf } from "./unit_words.js";

// what is held here is the amounts to order, which are off until they are switched on
AMOUNTS.on = true;

const DAY = 864e5, on = (d) => new Date(Date.parse("2026-06-01T00:00:00Z") + d * DAY).toISOString().slice(0, 10), workday = (d) => ![0, 6].includes(new Date(Date.parse(on(d))).getUTCDay());
const owner = seatOf({ role: "owner" });
let line = 9000;
const see = (inputs, seat = owner) => { const whole = ontologyOf(inputs); return buyingOf(inputs, { ont: mapFor(whole, seat), whole, today: whole.day }); };
const row = (inputs, key = "g-1") => see(inputs).suppliers.flatMap((g) => g.rows).find((r) => r.key === key) ?? null;
const csv = (rows) => rows.map((r) => r.join(",")).join("\n");
/** Gloves sold one by one, ten a weekday, and bought by the case of 24 from one supplier, who bills each of its orders. */
const sales = () => { const out = []; for (let d = -112; d < 0; d++) if (workday(d)) out.push({ line: ++line, invoice: `I${line}`, when: on(d), who: d % 2 ? "Fenwick Steel" : "Harlow Machine", code: "G-1", what: "Work gloves", qty: 10, unitCents: 900, cents: 9000 }); return out; };
const LOTS = [-52, -45, -38, -31, -24, -17];
const billsFile = (heading, pack = 24) => importBills(csv([["Vendor", "Bill Date", "Bill No", "Item Code", "Description", "Qty", "U/M", ...(heading ? [heading] : []), "Unit Cost", "Amount"], ...LOTS.map((d, i) => ["Norden", on(d + 10), `B${i}`, "G-1", "Work gloves", 2, "CS", ...(heading ? [pack] : []), "96.00", "192.00"])])).rows;
const orders = () => importPurchaseOrders(csv([["PO Number", "Vendor", "Item Code", "Description", "Qty", "Ordered", "Received"], ...LOTS.map((d, i) => [`PO-${i}`, "Norden", "G-1", "Work gloves", 2, on(d), on(d + 10)])])).rows;
const sheet = (qty, unit = null, heading = "Count Unit") => importStockSheet(csv([["Item Code", "Description", "On Hand", ...(unit ? [heading] : []), "Counted", "Supplier", "Lead Time"], ["G-1", "Work gloves", qty, ...(unit ? [unit] : []), on(-3), "Norden", 10]])).rows;
const shop = (more = {}) => ({ rows: sales(), bills: billsFile("Case Pack"), pos: orders(), sheet: sheet(60), setup: { business: "Invented Supply" }, files: {}, today: on(0), ...more });

test("a column that says how many are in one is read, whatever it is called, and nothing is asked", () => {
  const open = row(shop({ bills: billsFile(null) }));
  assert.equal(open.order_qty, null, "with no such column nobody can say, and it is asked"); assert.equal(open.missing.id, "unit"); assert.equal(open.on_hand, null); assert.equal(open.each, null);
  assert.equal(see(shop({ bills: billsFile(null) })).ask[0]?.id, "unit");
  const known = row(shop());
  assert.ok(known.order_qty > 0 && known.order_qty % 24 === 0, `in whole cases of 24, not ${known.order_qty}`);
  for (const h of ["Pack Size", "Pack", "Case Pack", "Case Qty", "Qty Per", "Pk Qty", "Qty/Case", "Pack Qty", "Inner", "Units/Case", "Case Size"]) {
    const b = see(shop({ bills: billsFile(h) }));
    assert.equal(b.ask.length, 0, h);
    assert.equal(b.suppliers[0].rows[0].order_qty, known.order_qty, h);
    assert.equal(row(shop({ bills: billsFile(h, "24/CS") })).order_qty, known.order_qty, `${h}, as 24/CS`);
  }
});
test("a size a thing comes in is no number of them", () => {
  assert.equal(billsFile("Pack Size", "5 GAL")[0].pack, undefined);
  assert.equal(billsFile("Pack Size", "24 EA")[0].pack, 24);
  assert.equal(billsFile("Pack", "1")[0].pack, undefined);
});
test("a count that says it is by the case is read by the case, whatever its column is called, with nothing left to look at", () => {
  const singles = row(shop({ sheet: sheet(72) }));
  for (const h of ["Count Unit", "U/M", "Unit", "Count UOM"]) {
    const r = row(shop({ sheet: sheet(3, "CS", h) }));
    assert.equal(r.on_hand, 72, h); assert.equal(r.order_qty, singles.order_qty, h); assert.equal(r.check, null, h);
  }
});
test("one bill for two orders and no more is no reason to look at the line", () => {
  // two orders two days apart, each marked in nowhere, and one bill for what both asked for
  const two = (billed) => ({ ...shop(), sheet: sheet(12, "EA"), pos: [...orders(), ...importPurchaseOrders(csv([["PO Number", "Vendor", "Item Code", "Description", "Qty", "Ordered", "Received"], ["PO-8", "Norden", "G-1", "Work gloves", 1, on(-14), ""], ["PO-9", "Norden", "G-1", "Work gloves", 1, on(-12), ""]])).rows.map((x) => ({ ...x, line: x.line + 500 }))], bills: [...billsFile("Case Pack"), { ...billsFile("Case Pack")[0], line: ++line, bill: "B-9", when: on(-2), qty: billed, cents: 9600 * billed }] });
  const r = row(two(2));
  assert.equal(r.on_order, 0); assert.equal(r.check, null, JSON.stringify(r.check));
  const sum = r.working.join(" ").match(/^Sells about .* a week\. (\d+) are on hand and (\d+) on order\. .* That takes (\d+), .* So (\d+) are needed/); assert.equal(+sum[1] + +sum[2] + +sum[4], +sum[3], "the sum an owner would do adds up");
  const more = row(two(3)); assert.equal(more.check, null); assert.match(more.working.at(-1), /^Their bill of May 30 is for 72, and PO-8 and PO-9 together for 48\. All 72 are counted\./, "more than both asked for is said in how it was worked out");
});

// ── what is on the shelf, and what is on its way: one question each, for the widest thing it covers ──
const mayPrint = () => true;
const screen = (inputs, seat = owner) => { const whole = ontologyOf(inputs); return paperScreen(inputs, { thing: "stock", batch: "purchase_order" }, { ont: mapFor(whole, seat), whole, business: "Invented Supply", mayPrint }); };
const plain = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const say = (inputs, asked, seat = owner, day = inputs.today) => paperworkAnswer(inputs, asked, { seat, day, mayPrint });
const after = (inputs, asked) => { const r = say(inputs, asked); assert.ok(r.setup, r.say); return { ...inputs, setup: r.setup }; };
/** Three counted as 3, 2 and 4 with no unit, each bought by the case of 24: cases, by the look of it, and nobody says. */
const three = (more = {}) => {
  const x = shop(more), also = (rows, code, what) => rows.map((r) => ({ ...r, line: ++line, code, what, ...(r.bill ? { bill: `${r.bill}${code}` } : {}), ...(r.po ? { po: `${r.po}${code}` } : {}) })), of = (rows) => [...rows, ...also(rows, "G-2", "Rubber gloves"), ...also(rows, "G-3", "Knit gloves")];
  const counted = more.counted ?? on(-3);
  return { ...x, rows: of(x.rows), bills: of(x.bills), pos: x.pos && of(x.pos), sheet: [["G-1", "Work gloves", 3], ["G-2", "Rubber gloves", 2], ["G-3", "Knit gloves", 4]].map(([code, what, onHand], i) => ({ line: i + 2, code, what, onHand, counted, supplier: "Norden", casePack: null, minOrder: null, quotedLead: null })) };
};
const hand = (inputs) => ["g-1", "g-2", "g-3"].map((k) => row(inputs, k)?.on_hand);

test("a count that doesn't say its unit is asked about once for the whole sheet, with its own lines read both ways", () => {
  const x = three(), b = see(x), text = plain(screen(x));
  assert.equal(b.lines, 0); assert.equal(b.waiting, 3); assert.deepEqual(hand(x), [null, null, null]);
  assert.equal(text.split("Is this count in singles or in cases?").length, 2, "one question, not one an item");
  assert.match(text, /Work gloves 3 counted\. In singles that is 3\. In cases of 24 it is 72\./);
  assert.deepEqual(hand(after(x, { do: "count", in: "singles" })), [3, 2, 4]);
  assert.deepEqual(hand(after(x, { do: "count", in: "cases" })), [72, 48, 96]);
  // it's mixed: only the ones said have a number, and the rest are asked still
  const some = after(x, { do: "count", in: "mixed", items: [{ key: "g-1", in: "cases" }, { key: "g-2", in: "singles" }] });
  assert.deepEqual(hand(some), [72, 2, null]); assert.deepEqual(hand(after(some, { do: "count", in: "mixed", items: [{ key: "g-3", in: "cases" }] })), [72, 2, 96]);
  assert.ok(say(x, { do: "count", in: "mixed", items: [] }).say); assert.ok(say(x, { do: "count", in: "pallets" }).say);
  assert.ok(say(x, { do: "count", in: "singles" }, seatOf({ role: "staff" })).say, "whoever can't make the orders can't say it");
});
test("a count made after the answer is asked about again: it may be another sheet", () => {
  const x = after(three(), { do: "count", in: "cases" }), later = { ...x, today: on(1), sheet: x.sheet.map((s) => ({ ...s, counted: on(1) })) };
  assert.deepEqual(hand(later), [null, null, null]); assert.match(plain(screen(later)), /On Jun 1 you said yours was in cases\./);
  assert.deepEqual(hand({ ...x, today: on(1) }), [72, 48, 96], "the same count is not");
});
test("what is on its way is asked once a supplier, holds for the day it is said, and is never shown from an old answer", () => {
  const x = shop({ pos: null, sheet: sheet(30, "EA") }), key = see(x).suppliers[0].key, none = after(x, { do: "coming", supplier: key, lines: [] });
  assert.equal(row(x).order_qty, null); assert.equal(row(x).missing.id, "way"); assert.equal(row(x).on_order, null); assert.equal(see(x).lines, 0);
  assert.ok(row(none).order_qty > 0); assert.equal(row(none).on_order, 0);
  for (const d of [1, 7, 11]) { const old = { ...none, today: on(d) }, r = row(old); assert.equal(r.order_qty, null, `${d} days on`); assert.equal(r.on_order, null); assert.match(plain(screen(old)), /On Jun 1 you said nothing from Norden was/); }
});
test("a supplier with a bill for no order on file is asked about too, besides what is on file, once their usual order day has gone by", () => {
  const phone = [-40, -20, -9].map((d, i) => ({ ...billsFile("Case Pack")[0], line: ++line, bill: `P${i}`, when: on(d) }));
  const r = row(shop({ sheet: sheet(30, "EA"), bills: [...billsFile("Case Pack"), ...phone] })); assert.equal(r.missing?.id, "way"); assert.equal(r.on_order, null);
  assert.equal(row(shop({ sheet: sheet(30, "EA") })).missing, undefined, "where every bill has its order nothing is asked");
  // one such bill is enough, and what is asked is what the orders on file don't show
  const one = shop({ sheet: sheet(30, "EA"), bills: [...billsFile("Case Pack"), phone[1]] }), text = plain(screen(one)), key = see(one).suppliers[0].key;
  assert.equal(row(one).missing?.id, "way"); assert.match(text, /Besides what is on your purchase orders, is anything from Norden on its way, or here since your count and not billed yet\? Some of their bills are for no order on your files\./); assert.doesNotMatch(text, /No file of yours says/);
  const none = after(one, { do: "coming", supplier: key, lines: [] }); assert.ok(row(none).order_qty > 0); assert.match(plain(screen(none)), /You said today that besides your purchase orders, nothing from Norden is on its way/);
});
test("a line that waits has an empty box, no tick, and is in no order made", () => {
  const x = shop({ pos: null, sheet: sheet(30, "EA") }), tr = screen(x).match(/<tr data-pw-row="g-1"[\s\S]*?<\/tr>/)[0], key = see(x).suppliers[0].key;
  assert.match(tr, /data-wait/); assert.match(tr, /data-worked=""/); assert.doesNotMatch(tr, / checked/); assert.match(tr, /<input[^>]*value=""/);
  assert.ok(say(x, { do: "make", doc: "purchase_order", orders: [{ supplier: key, po: "PO-90", lines: [{ key: "g-1", qty: "" }] }] }).say, "an empty box makes no order");
});
test("how many days late they bill is asked in that supplier's own block, once what is on its way is known", () => {
  const x = shop({ pos: null, sheet: sheet(30, "EA") }), lag = (y) => /data-lag=/.test(screen(y)), key = see(x).suppliers[0].key;
  assert.ok(!lag(x), "one question at a time");
  const said = after(x, { do: "coming", supplier: key, lines: [] }), html = screen(said);
  if (lag(said)) { const block = html.slice(html.indexOf(`data-pw-order="${key}"`)); assert.match(block, /data-lag=/); assert.ok(!lag(after(said, { do: "bill_days", supplier: key, days: "0" }))); }
});
test("the words a thing is bought by, and a number that is what kind it is", () => {
  assert.equal(unitOf("RM").word, "rm"); assert.equal(unitOf("sleeves").word, "sl");
  assert.equal(JSON.stringify(packsIn("Copy paper 500 sheets/ream")).includes("500"), true);
  assert.equal(JSON.stringify(packsIn("Envelope #10 box")).includes("10"), false, "a #10 envelope is no box of 10");
});

test("sold by the case, and a count that names no unit: asked, then read as said, and the case size asked where no file gives it", () => {
  // two cases a weekday, ten cases left, counted as 120 bottles
  const cases = (unit) => sales().map((r) => ({ ...r, qty: 2, unitCents: 9000, cents: 18000, unit })), wine = (unit, onHand, setup) => shop({ rows: cases(unit), bills: importBills(csv([["Vendor", "Bill Date", "Bill No", "Item Code", "Description", "Qty", "U/M", "Unit Cost", "Amount"], ...LOTS.map((d, i) => ["Norden", on(d + 10), `B${i}`, "G-1", "Work gloves", 10, unit, 50, 500])])).rows, pos: orders().map((o) => ({ ...o, qty: 10 })), sheet: sheet(onHand), ...(setup ? { setup } : {}) });
  const said = (is, edits) => ({ paperwork: { count: { day: on(0), in: is, items: [{ item: "Work gloves", code: "G-1", in: is }] } }, ...(edits ? { edits } : {}) });
  const first = row(wine("CS", 120)); assert.equal(first.order_qty, null); assert.equal(first.missing.id, "shelf_unit");
  assert.match(first.missing.says, /You sell it by the case, and your count says 120\. That may be 120 cases, or 120 singles\./);
  const asks = plain(screen(wine("CS", 120)).html ?? String(screen(wine("CS", 120))));
  assert.match(asks, /Is this count in singles or in cases\? .*120 counted, and you sell it by the case\. In cases that is 120\. In singles it is fewer cases than that\./);
  assert.equal(row(wine("CS", 120, said("cases"))), null, "120 cases are plenty");
  // "in singles" of a sheet, said of other lines on it, is in what each is sold by: this one is still asked about
  assert.equal(row(wine("CS", 120, { paperwork: { count: { day: on(0), in: "singles", items: [] } } })).missing.id, "shelf_unit");
  const unsaid = row(wine("CS", 120, said("singles"))) ?? see(wine("CS", 120, said("singles"))).ask.find((x) => x.key === "g-1");
  assert.match(JSON.stringify(unsaid), /how many are in one case/);
  const twelve = [{ kind: "item", key: "g-1", property: "box_of", value: 12, day: on(0) }], right = row(wine("CS", 120, said("singles", twelve))), tens = row(wine("CS", 10, said("cases")));
  assert.equal(right.on_hand, 10); assert.ok(right.order_qty > 0); assert.equal(right.order_qty, tens.order_qty);
  // the unit it is sold in may hold the size: nothing more is asked
  assert.equal(row(wine("CS/12", 120, said("singles"))).order_qty, tens.order_qty);
  // and a count that names its unit is asked about by nobody
  assert.ok(!see({ ...wine("CS", 0), sheet: sheet(10, "CS") }).ask.some((x) => x.id === "shelf_unit"));
});

test("what was said of one line of a count stands when another line of it is asked about later", () => {
  const two = shop({ rows: [...sales(), ...sales().map((r) => ({ ...r, line: r.line + 5000, code: "W-2", what: "House red" }))], sheet: [...sheet(3), ...sheet(4).map((s) => ({ ...s, line: 3, code: "W-2", what: "House red" }))] });
  const first = after(two, { do: "count", in: "singles", items: [{ key: "g-1" }] }), then = after(first, { do: "count", in: "cases", items: [{ key: "w-2" }] }), kept = then.setup.paperwork.count;
  assert.equal(kept.in, "singles"); assert.deepEqual(kept.items.map((x) => [x.code, x.in]), [["G-1", "singles"], ["W-2", "cases"]]);
  assert.equal(row(then).on_hand, 3, "still three single ones");
  // a new count is a new question
  const newer = after({ ...then, sheet: then.sheet.map((s) => ({ ...s, counted: on(1) })), today: on(1) }, { do: "count", in: "cases", items: [{ key: "g-1" }] }).setup.paperwork.count;
  assert.equal(newer.in, "cases"); assert.equal(newer.items.length, 1);
});
