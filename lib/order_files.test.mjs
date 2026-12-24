/**
 * This week's orders read off files as they really come (docs/build/DOCUMENTS.md, "This week's orders"): boxes and eaches,
 * quantities left out, orders that came in part, bills weeks late, one item under two codes, a new supplier. Each test is one
 * way a quantity was wrong while the card said none was in doubt, found on 2026-12-22 by someone who tried to break it. The
 * shop is another than theirs: copper washers, 12 a weekday at $4, from a supplier who takes 8 days, all of it invented.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readAnyFile } from "./owner_route.js";
import { checkAction, ontologyOf } from "./ontology.js";
import { businessScreen, mapFor, sheetAnswer } from "./owner_business.js";
import { seatOf } from "./access.js";
import { buyingOf } from "./buying.js";
import { buyingCard } from "./buying_card.js";
import { buyingFor, paperScreen, paperworkAnswer } from "./owner_paperwork.js";
import { changesAnswer } from "./bulk_edit.js";
import { muchMore } from "./crude.js";
import { madeOrders } from "./made_orders.js";
import { orderPage } from "./paperwork.js";
import { stockView } from "./owner_stock.js";
import { defense } from "./defense.js";
import { picOf } from "./unseen_pic.js";
import { readQuote } from "./quote.js";
import { tryChange } from "./what_if.js";
import { AMOUNTS } from "./order_amounts.js";

// what is held here is the amounts to order, which are off until they are switched on
AMOUNTS.on = true;

const TODAY = "2026-10-16", on = (d) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + d * 864e5).toISOString().slice(0, 10), workday = (d) => ![0, 6].includes(new Date(Date.parse(on(d))).getUTCDay());
const csv = (head, rows) => [head, ...rows].map((r) => r.map((x) => x ?? "").join(",")).join("\n");
const SALES = ["Customer", "Invoice Date", "Invoice No", "Product Code", "Product", "Qty", "Unit Price", "Amount"], BILLS = ["Supplier", "Bill Date", "Bill No", "Product Code", "Product", "Qty", "Unit Cost", "Amount"];
const COUNT = ["Product Code", "Product", "Supplier", "On Hand", "Count Date", "Case Pack", "Min Order", "Lead Days"], ORDERS = ["PO No", "Supplier", "Product Code", "Product", "Qty", "Order Date", "Received Date"];
const C = "CW-7", N = "Copper washers", FROM = "TARN METALS", WHEN = [-100, -86, -72, -58, -44, -30, -16];
const sold = ({ q = () => 12, from = -110, to = 0, price = 4 } = {}) => { const xs = []; for (let d = from; d <= to; d++) if (workday(d)) xs.push([["Moss Plumbing", "Reed Boats"][(d & 1)], on(d), `S${1000 + d}`, C, N, q(d), price, q(d) * price]); return xs; };
const billed = (ds = WHEN, q = 168, cost = 2, by = FROM) => ds.map((d) => [by, on(d + 8), `T${500 + d}`, C, N, q, cost, q * cost]);
const ordered = (ds = WHEN, q = 168, by = FROM) => ds.map((d) => [`P${500 + d}`, by, C, N, q, on(d), d + 8 <= 0 ? on(d + 8) : ""]);
const counted = (n, d = 0, by = FROM, days = "") => [[C, N, by, n, on(d), "", "", days]];
/** The files read as they are when they are sent, and what the owner has answered: today, that nothing is on its way from one whose orders are on no file, and that the count is in singles (lib/three_known.test.mjs holds what is asked where they have not). */
function shop({ sales = sold(), salesHead = SALES, bills = billed(), billsHead = BILLS, count = counted(40), countHead = COUNT, orders = ordered(), ordersHead = ORDERS, edits = [], today = TODAY, said = true } = {}) {
  const inputs = { rows: [], bills: null, sheet: null, pos: null, files: {}, today, setup: { business: "Invented Washers", edits, paperwork: { coming: said ? [FROM, "NEW SOURCE", "ROD HOUSE"].map((supplier) => ({ supplier, day: today, lines: [] })) : [], ...(said ? { count: { day: today, in: "singles", items: [] } } : {}) } } };
  for (const [k, head, rows] of [["rows", salesHead, sales], ["bills", billsHead, bills], ["sheet", countHead, count], ["pos", ordersHead, orders]]) if (rows) { const r = readAnyFile(csv(head, rows)); assert.ok(r.rows?.length, `${k}: ${r.ask}`); inputs[k] = r.rows; }
  return inputs;
}
const owner = seatOf({ role: "owner" }), plain = (html) => html.replace(/<(style|script)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
const week = (inputs, seat = owner) => { const whole = ontologyOf(inputs); return buyingOf(inputs, { ont: mapFor(whole, seat), whole, today: whole.day }); };
/** Its line where it has an amount: one that waits for an answer has none (lib/three_known.test.mjs). */
const row = (inputs, seat) => week(inputs, seat).suppliers.flatMap((g) => g.rows).find((r) => r.item === N && !r.missing) ?? null;
const asked = (inputs) => week(inputs).ask.find((x) => x.item === N)?.says ?? null;
const said = (r) => [r?.check?.says, r?.open?.says].filter(Boolean).join(" ");
const card = (inputs, seat = owner) => plain(buyingCard(buyingFor(inputs, seat)));
const screen = (inputs, seat = owner, params = { thing: "stock", batch: "purchase_order" }) => { const whole = ontologyOf(inputs); return paperScreen(inputs, params, { ont: mapFor(whole, seat), whole, business: "Invented Washers", mayPrint: () => true }); };
const RIGHT = row(shop()).order_qty;
const answer = (inputs, kind, key, property, value) => { const r = changesAnswer(inputs, { kind, changes: [{ key, property, value, was: "" }] }, { day: TODAY, ontology: ontologyOf }); assert.ok(r.setup, JSON.stringify(r)); return { ...inputs, setup: r.setup }; };

test("the plain shop orders what it sells, with nothing in doubt", () => {
  assert.ok(RIGHT > 140 && RIGHT < 260, `${RIGHT}`); assert.equal(row(shop()).check, null);
  assert.match(card(shop()), /Nothing in your files puts a number in doubt/);
});

test("1. bought by the box and sold by the one: asked once, and right from then on", () => {
  const boxes = shop({ bills: billed(WHEN, 2, 190), orders: ordered(WHEN, 2) });
  assert.equal(row(boxes), null, "no number is shown"); assert.match(asked(boxes), /They bill it at \$190\.00 and you sell it at \$4\.00/); assert.match(card(boxes), /1 item from 1 supplier is running low, with no number yet\. Say how many are in one box of Copper washers\./);
  const html = screen(boxes); assert.match(html, /data-sheet="item"/); assert.match(html, /data-prop="box_of"/); assert.match(plain(html), /How many are in one box\?/);
  const told = answer(boxes, "item", "cw-7", "box_of", "84"), r = row(told);
  assert.equal(r.order_qty % 84, 0, "whole boxes"); assert.ok(r.order_qty >= RIGHT && r.order_qty < RIGHT + 84, `${r.order_qty} beside ${RIGHT}`); assert.equal(asked(told), null); assert.equal(r.each, 2.261905);
  assert.match(r.facts.find((f) => f.id === "box").says, /^\d boxes of 84 at \$190\.00 a box\.$/);
  // one in a box is an answer too, but one at $190 is sold at $4: the files say otherwise, so it is asked once more, and then it stands
  const one = answer(boxes, "item", "cw-7", "box_of", "1");
  assert.equal(row(one), null); assert.match(asked(one), /You said 1\. At that, one costs \$190\.00 and you sell it at \$4\.00\..* Type 1 again to keep it/);
  const box = screen(one).match(/<input class="bs-in"[^>]*data-prop="box_of"[^>]*>/)[0]; assert.match(box, /data-was="1" value="" data-again/);
  const again = (was, more) => changesAnswer(one, { kind: "item", changes: [{ key: "cw-7", property: "box_of", value: "1", was, ...more }] }, { day: TODAY, ontology: ontologyOf });
  assert.equal(again("1", {}).same, true); const twice = again("1", { again: true }), kept = { ...one, setup: twice.setup };
  assert.equal(asked(kept), null); assert.equal(row(kept).order_qty, RIGHT);
  // the owner's number stands, and the line keeps a mark while a box at $190 is said to be one washer
  assert.match(row(kept).check.says, /^You said 1 in one\. At that, one costs \$190\.00 and you sell it at \$4\.00\.$/); assert.doesNotMatch(card(kept), /Nothing in your files puts a number in doubt/);
  // and the second yes can be put back
  assert.equal(row({ ...kept, setup: changesAnswer(kept, twice.undo, { day: TODAY, ontology: ontologyOf }).setup }), null);
  assert.match(changesAnswer(boxes, { kind: "item", changes: [{ key: "cw-7", property: "box_of", value: "0", was: "" }] }, { day: TODAY, ontology: ontologyOf }).wrong[0].say, /over 0/);
  assert.match(changesAnswer(boxes, { kind: "item", changes: [{ key: "cw-7", property: "box_of", value: "99,999,999", was: "" }] }, { day: TODAY, ontology: ontologyOf }).wrong[0].say, /No box holds that many/);
  assert.match(changesAnswer(boxes, { kind: "supplier", changes: [{ key: "tarn metals", property: "bill_days", value: "400", was: "" }] }, { day: TODAY, ontology: ontologyOf }).wrong[0].say, /more than half a year/);
});

test("1. a unit column that says how many are in one is read, and a price dear by itself is not a box", () => {
  const bx = shop({ billsHead: [...BILLS, "U/M"], bills: billed(WHEN, 2, 190).map((b) => [...b, "BX/84"]), ordersHead: [...ORDERS, "U/M"], orders: ordered(WHEN, 2).map((o) => [...o, "BX/84"]) });
  assert.equal(asked(bx), null); assert.equal(row(bx).order_qty % 84, 0); assert.ok(row(bx).order_qty >= RIGHT);
  // a box billed since the count is a box on the shelf
  const since = shop({ billsHead: [...BILLS, "U/M"], bills: [...billed(WHEN, 2, 190), [FROM, on(-1), "T900", C, N, 1, 190, 190]].map((b) => [...b, "BX/84"]), ordersHead: [...ORDERS, "U/M"], orders: ordered(WHEN, 2).map((o) => [...o, "BX/84"]), count: counted(40, -4) });
  assert.equal(row(since).on_hand, 40 + 84 - 48);
  // sold at a loss, the same many bought as sold: one unit
  assert.equal(row(shop({ bills: billed(WHEN, 168, 5) })).order_qty, RIGHT); assert.equal(asked(shop({ bills: billed(WHEN, 168, 5) })), null);
});

test("1. a printed order says the boxes, so a supplier who sells boxes never reads 168 of them", () => {
  const told = answer(shop({ bills: billed(WHEN, 2, 190), orders: ordered(WHEN, 2) }), "item", "cw-7", "box_of", "84"), r = row(told);
  const made = paperworkAnswer(told, { do: "make", doc: "purchase_order", mode: "week", orders: [{ supplier: week(told).suppliers[0].key, po: "PO-1", lines: [{ key: r.key, qty: String(r.order_qty), each: String(r.each), on_order: String(r.on_order ?? ""), worked: String(r.order_qty) }] }] }, { seat: owner, day: TODAY, mayPrint: () => true });
  assert.ok(made.setup, made.say); assert.match(JSON.stringify(orderPage(madeOrders(made.setup)[0])), new RegExp(`Copper washers \\(${r.order_qty / 84} boxes of 84\\)`));
});

test("2. a sale with no quantity is worked out from what it came to, or it is asked; never none", () => {
  const blank = sold().map((r, i) => (i % 3 ? r : [...r.slice(0, 5), "", "", r[7]])), fixed = shop({ sales: blank });
  assert.equal(row(fixed).order_qty, RIGHT); assert.match(card(fixed), /27 lines in your files give no quantity\. They are worked out from what the line comes to/);
  // the price moved and the line fits neither: near enough to say, not to swear to
  const odd = sold().map((r, i) => (i % 3 ? r : [...r.slice(0, 5), "", "", (r[7] * 0.83).toFixed(2)]));
  // it would change the order by less than a quarter, so it is said once above and not on the line
  const near = shop({ sales: odd }); assert.equal(said(row(near)), ""); assert.match(card(near), /lines in your files give no quantity\. They are worked out/); assert.ok(Math.abs(row(near).order_qty - RIGHT) < 0.25 * RIGHT);
  // and an amount left out beside the quantity is no sale lost: the units went out
  assert.equal(row(shop({ sales: sold().map((r, i) => (i % 3 ? r : [...r.slice(0, 7), ""])) })).order_qty, RIGHT); assert.equal(row(shop({ sales: sold().map((r, i) => (i % 3 ? r : [...r.slice(0, 6), "", ""])) })).order_qty, RIGHT);
  assert.equal(row(shop({ bills: [...billed(), [FROM, on(-1), "T900", C, N, 20, "", ""]], count: counted(80, -4) })).on_hand, 80 + 20 - 48);
  // nothing says what one costs
  const none = sold().map((r, i) => (i % 3 ? [...r.slice(0, 6), "", ""] : [...r.slice(0, 5), "", "", r[7]]));
  assert.equal(row(shop({ sales: none })), null); assert.match(asked(shop({ sales: none })), /no quantity, and nothing in your files says how many/);
});

test("3. an order that came in part counts what is still to come, by either way a file says it", () => {
  const more = ["PO No", "Supplier", "Product Code", "Product", "Qty", "Qty Received", "Order Date", "Received Date"];
  const part = shop({ ordersHead: more, orders: [...ordered().map((o) => [...o.slice(0, 5), 168, ...o.slice(5)]), ["P900", FROM, C, N, 168, 70, on(-7), ""]] }), r = row(part);
  assert.equal(r.on_order, 98); assert.equal(r.order_qty, RIGHT - 98); assert.match(r.check.says, /70 of the 168 on P900 have come\. The other 98/);
  // "Received" holds how many, not a day
  const many = shop({ count: counted(40, 0, FROM, 8), ordersHead: [...ORDERS.slice(0, 6), "Received"], orders: [...ordered().map((o) => [...o.slice(0, 6), 168]), ["P900", FROM, C, N, 168, on(-7), 70]] });
  assert.equal(row(many).on_order, 98);
});

test("4. a season last year's sales show is said when it falls in the days this order has to last, however far off", () => {
  // a supplier who takes 60 days, and a rush that began 50 days from now last year
  const rush = (d) => (d >= -314 && d <= -270 ? 48 : 12), at = [-300, -240, -180, -120, -70], long = shop({ sales: sold({ q: rush, from: -520 }), bills: null, count: counted(700), orders: at.map((d) => [`P${500 + d}`, FROM, C, N, 700, on(d), on(d + 60)]) }), b = week(long);
  const says = [said(row(long)), ...b.watch.map((x) => x.says)].join(" "); assert.match(says, /Last year it sold [\d.]+ times as much in the \d+ weeks after this/); assert.equal(b.lasts, false);
  assert.doesNotMatch(card(long), /Everything you counted lasts/);
  // the same files without the rush say nothing of one
  const even = week(shop({ sales: sold({ from: -520 }), bills: null, count: counted(700), orders: at.map((d) => [`P${500 + d}`, FROM, C, N, 700, on(d), on(d + 60)]) })); assert.ok(![...even.watch, ...even.suppliers.flatMap((g) => g.rows.map((r) => r.check))].some((x) => x?.id === "season"));
});

test("5. bills that stopped, and bills that come late, are said and asked where no orders are kept", () => {
  const stopped = { orders: null, bills: billed(WHEN.slice(0, 4)), count: counted(400, -45, FROM, 8) }, open = shop({ ...stopped, said: false });
  assert.equal(row(open), null); assert.match(asked(open), /No file says what is already on its way from them/); assert.ok(row(shop(stopped)).order_qty > 0, "what came since and is on no bill is part of what they answered");
  const late = shop({ orders: null, bills: [...billed(WHEN.slice(0, 6)), [FROM, on(-3), "T900", C, N, 168, 2, 336]], count: counted(100, -8, FROM, 8) }), b = week(late), r = row(late) ?? b.watch.find((x) => x.item === N);
  assert.match(r.check?.says ?? r.says, /The 168 billed Oct 13 may have been on the shelf already when you counted\. Say how many days after the goods they bill/);
  assert.match(screen(late), /How many days after the goods does (?:Tarn Metals&#39;s bill come\?[\s\S]*data-lag-save|the bill come\?[\s\S]*data-prop="bill_days")/);
  // told once: a bill five days after the count, for goods that came twenty days before it, adds nothing
  const told = answer(late, "supplier", "tarn metals", "bill_days", "20"); assert.equal(row(told)?.on_hand ?? null, row(told) ? 28 : null);
  assert.doesNotMatch(plain(screen(told)), /are counted twice|How many days after the goods/, "once told, it is counted on the right day and not asked again");
  assert.ok(!JSON.stringify(week(told)).includes("If they bill late"));
});

test("6. one of several orders alike that came in two parts is counted once", () => {
  // 60 every week, 5 days to come; the one of day -26 came as 30 and 30, one before the count of day -22 and one after
  const at = [-61, -54, -47, -40, -33, -26, -19, -12, -5], bills = at.filter((d) => d !== -26).map((d) => [FROM, on(d + 5), `T${500 + d}`, C, N, 60, 2, 120]);
  bills.push([FROM, on(-24), "T900", C, N, 30, 2, 60], [FROM, on(-19), "T901", C, N, 30, 2, 60]);
  const r = shop({ bills, count: counted(20, -22), orders: at.map((d) => [`P${500 + d}`, FROM, C, N, 60, on(d), on(d === -26 ? -19 : d + 5)]) }), b = week(r), it = b.suppliers.flatMap((g) => g.rows).find((x) => x.item === N);
  const sales = sold({ from: -21 }).length * 12; assert.equal(it.on_hand, 20 + 30 + 3 * 60 - sales);
});

test("7. one item under two spellings of its code is one item; two items alike are not joined", () => {
  for (const alt of ["cw7", "CW 7", "CW-07"]) assert.equal(row(shop({ sales: sold().map((r, i) => (i % 3 ? r : [...r.slice(0, 3), alt, ...r.slice(4)])) })).order_qty, RIGHT, alt);
  // another name, or another price altogether, is another item
  const other = shop({ sales: sold().map((r, i) => (i % 3 ? r : [...r.slice(0, 3), "CW-07", "Copper tube", ...r.slice(5)])) }); assert.ok(row(other).order_qty < RIGHT);
  const dear = shop({ sales: sold().map((r, i) => (i % 3 ? r : [...r.slice(0, 3), "CW-07", N, r[5], 40, r[5] * 40])) }); assert.match(said(row(dear)), /CW-07 has the same name and sold \d+ in the same weeks\. It is not counted here/);
});

test("8. the order goes to whoever it was last ordered from, and says so while that is new", () => {
  const moved = shop({ count: counted(40, 0, "", 8), orders: [...ordered(), ["P900", "OSTLER SUPPLY", C, N, 40, on(-6), ""]] }), b = week(moved);
  assert.deepEqual(b.suppliers.map((g) => g.supplier), ["OSTLER SUPPLY"]); assert.equal(row(moved).on_order, 40);
  assert.match(card(moved), /Ostler Supply/); assert.doesNotMatch(card(moved), /nobody has said how many days/, "the count sheet gives the days");
  const all = [row(moved).check?.says, row(moved).open?.says].join(" "); assert.match(all, /Your newest order for it, of Oct 10, went to OSTLER SUPPLY/i);
});

test("9. a manager who may not see costs is told nothing of them, not a share either, and marked all the same", () => {
  const seat = seatOf({ role: "manager", sees_costs: false, sees_prices: true }), credit = shop({ bills: [...billed(), [FROM, on(-1), "K1", C, N, -70, 1.2, -84]], count: counted(160, -5) });
  assert.match(said(row(credit)), /60% of what they cost/); const theirs = row(credit, seat); assert.ok(theirs.check || theirs.open, "marked for them too");
  for (const inputs of [credit, shop({ bills: billed(WHEN, 2, 190), orders: ordered(WHEN, 2) })]) for (const words of [card(inputs, seat), plain(screen(inputs, seat)), JSON.stringify(stockView({ inputs }) ?? {})]) assert.doesNotMatch(words, /% of what|\$190|\$1\.20|what they cost/);
});

test("orders kept on file that stop weeks ago are said, and a line that can change nothing is not", () => {
  // both files end more than two of their usual gaps ago, and the shelf was counted today
  const old = WHEN.slice(0, 4), stops = shop({ orders: ordered(old), bills: billed(old) });
  assert.match(said(row(stops)), /Your newest purchase order is of Aug 19.*What was ordered or came since is not counted/);
  // an order that names nothing known, and a sale dated next year: said while the item is ordered, left out where it is not
  const odd = (n) => shop({ count: counted(n), orders: [...ordered(), ["P900", FROM, "", "Brass elbows", 30, on(-5), ""]], sales: [...sold(), ["Moss Plumbing", on(365), "S9", C, N, 3, 4, 12]] });
  assert.match(card(odd(40)), /P900 from Tarn Metals/); assert.equal(week(odd(40)).unmatched.length, 1);
  assert.deepEqual([week(odd(900)).unmatched, week(odd(900)).ahead], [[], []]);
});

test("a bill weeks late is not a second delivery, and is said where it could be", () => {
  // one bill for as many as one order asked for is that order's, however late, and not spread over two of them
  const late = shop({ orders: [...ordered(WHEN.slice(0, 5)), ["P900", FROM, C, N, 100, on(-24), on(-16)]], bills: [...billed(WHEN.slice(0, 4)), [FROM, on(-10), "T901", C, N, 168, 2, 336], [FROM, on(-2), "T902", C, N, 100, 2, 200]], count: counted(130, -12) });
  assert.equal(row(late).on_hand, 130 - sold({ from: -11 }).length * 12);
  // for fewer than was asked, it may be the one still waited for
  const less = shop({ orders: ordered(WHEN.slice(0, 6)), bills: [...billed(WHEN.slice(0, 5)), [FROM, on(-1), "T902", C, N, 90, 2, 180]], count: counted(40, -5) });
  assert.match(said(row(less)) || said({ check: week(less).watch[0] }), /Their bill of Oct 15 for 90 names no order.*P470, marked in on Sep 24, is still short a bill for 168/);
  // marked in long after it was due, with the count in between
  const slow = shop({ orders: [...ordered(WHEN.slice(0, 6)), ["P900", FROM, C, N, 168, on(-16), on(-1)]], bills: billed(WHEN.slice(0, 6)), count: counted(20, -5) });
  assert.match(said(row(slow)) || said({ check: week(slow).watch[0] }), /P900 was due around Oct 8, before your count, and marked in on Oct 15\. All 168 are added to it/);
});

test("ordered by the box with no bill to go by: how many are in one is asked", () => {
  assert.match(asked(shop({ bills: null, ordersHead: [...ORDERS, "U/M"], orders: ordered(WHEN.slice(-2), 2).map((o) => [...o, "BX"]), count: counted(40, 0, FROM, 8) })), /You order it by the box, and your files don't say how many are in one/);
});

test("billed by the box and ordered by the one: the order is still in whole boxes", () => {
  const mixed = shop({ billsHead: [...BILLS, "U/M"], bills: billed(WHEN, 2, 190).map((b) => [...b, "BX/84"]), orders: [...ordered(), ["P900", FROM, C, N, 20, on(-3), ""]] }), r = row(mixed);
  assert.equal(asked(mixed), null); assert.equal(r.order_qty % 84, 0, `${r.order_qty}`); assert.ok(r.order_qty >= RIGHT - 20);
});

test("ordered by the box with no unit and no bill of it on file: gone in a day, so it is asked", () => {
  // a second item of theirs shows how often they are ordered from; washers go at 12 a weekday, and two came
  const orders = [...ordered(WHEN, 60).map((o) => [o[0], o[1], "Z-1", "Pipe tape", ...o.slice(4)]), ["P900", FROM, C, N, 2, on(-16), on(-8)]];
  assert.match(asked(shop({ bills: null, orders, count: counted(40, 0, FROM, 8) })) ?? "", /how many are in one/i);
  // as many as last from one order to the next are the same unit
  assert.doesNotMatch(asked(shop({ bills: null, count: counted(40, 0, FROM, 8) })) ?? "", /how many are in one/i);
});

test("a month's bill for three deliveries alike is not a box of three", () => {
  const months = [[-100, -93, -86], [-70, -63, -56]], orders = [...months.flat(), -30].map((d, i) => [`P${500 + i}`, FROM, C, N, 112, on(d), on(d + 8)]);
  const bills = months.map((ds, i) => [FROM, on(ds.at(-1) + 14), `M${i}`, C, N, 336, 2, 672]);
  const r = row(shop({ orders, bills }));
  assert.equal(r?.on_hand ?? 40, 40); assert.equal(asked(shop({ orders, bills })), null);
  assert.ok(!r?.box, "no box is made up"); 
});

test("an item no paper names is said where the papers stopped, and asked about where no orders are kept", () => {
  const other = (xs) => xs.map((x) => x.map((v) => (v === C ? "Z-1" : v === N ? "Pipe tape" : v)));
  // orders to them end nine weeks ago, and none of them, nor a bill, is for washers
  assert.match(said(row(shop({ bills: null, orders: other(ordered(WHEN.slice(0, 3))), count: counted(40, -1, "NEW SOURCE", 8) }))), /Your newest purchase order is of Aug 5, and no bill or order names this item/);
  // with no orders kept, what is on its way of it is asked, and once that is answered nothing of it is missing
  const never = { orders: null, bills: other(billed()), count: counted(60, -3, "NEW SOURCE", 8) }, open = shop({ ...never, said: false });
  assert.equal(row(open), null); assert.match(plain(screen(open)), /Is anything from New Source already on its way, or here since your count and not billed yet\?/);
  assert.ok(row(shop(never)).order_qty > 0); assert.equal(said(row(shop(never))), "");
  assert.doesNotMatch(card(shop()), /No bill or purchase order names/);
});

test("8. a count that names a supplier it was never bought from is said, and so is a longer wait with the new one", () => {
  const r = row(shop({ count: counted(40, 0, "NEW SOURCE") }));
  assert.match(said(r), /Your count of Oct 16 names New Source, and all you bought of it came from Tarn Metals|Your count of Oct 16 names NEW SOURCE, and all you bought of it came from TARN METALS/);
});

test("an order dated a year ahead and marked in already is this year's: its goods count, and that is said", () => {
  const orders = ordered(), last = orders.at(-1), right = shop({ orders, bills: null, count: counted(40, -12) });
  const typed = shop({ orders: [...orders.slice(0, -1), [...last.slice(0, 5), last[5].replace("2026", "2027"), last[6]]], bills: null, count: counted(40, -12) });
  assert.equal(row(typed)?.on_hand, row(right)?.on_hand); assert.equal(row(typed)?.order_qty, row(right)?.order_qty);
  assert.match(JSON.stringify(week(typed)), /P484 is dated 2027 and was marked in on Oct 8, so it is taken as placed on Sep 30/);
});

// ── one unit, by supplier, item and date (2026-12-23) ──
const UM = (head) => [...head, "U/M"], unit = (rows, u) => rows.map((r) => [...r, u]);
/** Washers bought 168 at a time at $2, priced by the hundred: 168 at $200 that come to $336. */
const priced = (total = true, q = 168) => WHEN.map((d) => [FROM, on(d + 8), `T${500 + d}`, C, N, q, 200, total ? 336 : ""]);

test("a price for a hundred is not a pack of a hundred: quantity, price and amount together say which", () => {
  // counted before the last delivery, so what that one brought is added
  const count = counted(60, -20), plainly = row(shop({ count })).order_qty, each = { salesHead: UM(SALES), sales: unit(sold(), "EA") };
  for (const [name, files] of Object.entries({
    "on the bill and the order": { billsHead: UM(BILLS), bills: unit(priced(), "C"), ordersHead: UM(ORDERS), orders: unit(ordered(), "C") },
    "on the bill alone": { billsHead: UM(BILLS), bills: unit(priced(), "C") },
    "on the order alone": { ordersHead: UM(ORDERS), orders: unit(ordered(), "C") },
    "with no unit anywhere": { bills: priced() },
    "with the amounts left blank": { billsHead: UM(BILLS), bills: unit(priced(false), "C") },
  })) {
    const r = row(shop({ count, ...each, ...files }));
    assert.ok(r, `${name}: ordered`); assert.equal(r.order_qty, plainly, name); assert.equal(r.check, null, name);
  }
  // the same with some on the way: 60 of them and not 6,000
  const way = [...ordered(), ["P900", FROM, C, N, 60, on(-3), ""]], none = row(shop({ count: counted(10), orders: way })), hundreds = row(shop({ ...each, count: counted(10), ordersHead: UM(ORDERS), orders: unit(way, "C"), billsHead: UM(BILLS), bills: unit(priced(), "C") }));
  assert.equal(hundreds.order_qty, none.order_qty); assert.equal(hundreds.on_order, 60);
  // and an order with no bill of the item to go by: 60 M would last for twenty years
  const alone = row(shop({ ...each, count: counted(10), bills: billed(WHEN, 5, 9).map((b) => b.map((x) => (x === C ? "ZZ-1" : x === N ? "Zinc plate" : x))), ordersHead: UM(ORDERS), orders: unit(way, "M") }));
  assert.equal(alone.on_order, 60);
});

test("a supplier who changes from single ones to cases is read bill by bill, and an order far too small for the shelf says it may be in boxes", () => {
  const n = (d) => (d >= -30 ? 24 : 1), q = (d) => 168 / n(d), way = [...WHEN, -3], orders = way.map((d) => [`P${500 + d}`, FROM, C, N, q(d), on(d), d + 8 <= 0 ? on(d + 8) : ""]), bills = WHEN.map((d) => [FROM, on(d + 8), `T${500 + d}`, C, N, q(d), 2 * n(d), 336]);
  const truth = week(shop({ count: counted(10), orders: way.map((d) => [`P${500 + d}`, FROM, C, N, 168, on(d), d + 8 <= 0 ? on(d + 8) : ""]) })), told = [{ kind: "item", key: C.toLowerCase(), property: "box_of", value: 24 }];
  const open = shop({ count: counted(10), orders, bills });
  assert.equal(row(open)?.order_qty ?? null, null); assert.match(asked(open), /say how many are in one/i);
  const now = week(shop({ count: counted(10), orders, bills, edits: told }));
  assert.equal(now.ask.length, 0); assert.equal(now.suppliers.flatMap((g) => g.rows)[0]?.on_order ?? 168, 168); assert.equal(now.lines, truth.lines);
  // no unit and no bill of it yet: counted as it stands, said, with the place to put it right
  const small = shop({ count: counted(10), orders: [...ordered(), ["P900", FROM, C, N, 7, on(-3), ""]] }), r = row(small);
  assert.equal(r.on_order, 7); assert.equal(r.check.id, "boxes"); assert.match(r.check.says, /is for 7, and you usually buy about 168 at a time. It is counted as 7/);
  assert.match(screen(small), /Say how many are in one<\/a>/);
  // a small one placed while there was plenty is only small
  assert.notEqual(row(shop({ count: counted(150, -4), orders: [...ordered(), ["P900", FROM, C, N, 7, on(-3), ""]] }))?.check?.id, "boxes");
});

test("a second sum that shares nothing with the first is set beside every number, and only then does everything last", () => {
  // 40 left at 12 a weekday, and a bill of 5,000 that the money on it says was 50
  const fine = week(shop({ count: counted(400) })); assert.equal(fine.lasts, true);
  const s = ontologyOf(shop({ count: counted(400) })); assert.ok(s);
  const odd = week(shop({ count: counted(20, -20), bills: [...billed(), [FROM, on(-2), "T999", C, N, 5000, "", 20]] }));
  assert.equal(odd.lasts, false); assert.match([...odd.watch, ...odd.out, ...odd.ask, ...odd.suppliers.flatMap((g) => g.rows.map((r) => r.check ?? {}))].map((x) => x.says ?? "").join(" "), /count|bill/i);
});

test("an item counted and on no bill is said to have none and no supplier, and nothing claims everything lasts", () => {
  const w = week(shop({ count: [...counted(400), ["CP-9", "Copper plate", "", 0, on(0), "", "", 8]], sales: [...sold(), ...sold().map((r) => [r[0], r[1], `Q${r[2]}`, "CP-9", "Copper plate", 3, 9, 27])] }));
  const out = [...w.adrift.map((x) => x.says), ...w.none.map((x) => x.item)].join(" ");
  assert.match(out, /Copper plate/); assert.equal(w.lasts, false);
});

test("how often a supplier is ordered from is read from every order and bill, whether anybody marked it in or not", () => {
  const all = row(shop({ count: counted(10) })).order_qty;
  for (const kept of [(i) => i < 2, (i) => i % 3 === 0, () => false]) assert.equal(row(shop({ count: counted(10, 0, FROM, 8), orders: ordered().map((o, i) => (kept(i) ? o : [...o.slice(0, 6), ""])) })).order_qty, all);
});

test("a column that says how many were received is read, whatever stands beside it", () => {
  const head = ["PO No", "Supplier", "Product Code", "Product", "Qty", "Received", "Order Date", "Received Date"], rows = [...ordered().map((o) => [...o.slice(0, 5), 168, o[5], o[6]]), ["P900", FROM, C, N, 168, 60, on(-10), on(-2)]];
  const r = row(shop({ count: counted(10, -5), orders: rows, ordersHead: head, bills: billed() }));
  assert.equal(r.on_order, 108);
});

test("how late a supplier bills, and how often they are ordered from where no file says, are said once above the orders and on no line", () => {
  const two = shop({ count: counted(10, 0, FROM, 8), orders: null, bills: billed([-60, -25], 420) }), w = week(two), r = row(two);
  assert.deepEqual(w.guessed.map((x) => x.supplier), [FROM]); assert.notEqual(r.check?.id, "bill_days"); assert.notEqual(r.open?.id, "bill_days");
  const page = plain(screen(two));
  assert.equal(page.match(/taken to be in \d+ days?/g)?.length, 1); assert.doesNotMatch(buyingFor(two, owner).sure, /puts a number in doubt/);
});

test("what one costs is the cost of one everywhere once it is known, and until then no cost, margin or alert is shown", () => {
  // sold at $4, bought one by one at $2 until 60 days ago and by the case of 24 at $48 since: nothing went up
  const days = Array.from({ length: 28 }, (_, i) => 14 * (i - 28)), world = (n, edits = []) => shop({ sales: sold({ from: -400 }), count: counted(60), orders: null, edits, bills: days.map((d) => { const k = d >= -60 ? n : 1; return [FROM, on(d + 8), `T${500 + d}`, C, N, 168 / k, 2 * k, 336]; }) });
  const told = [{ kind: "item", key: C.toLowerCase(), property: "box_of", value: 24 }], reads = (inputs) => {
    const ont = ontologyOf(inputs), it = ont.things("item").find((x) => x.item === N), quote = readQuote(ont, { customer: "moss plumbing", date: TODAY, lines: [{ item: N, qty: "10", price: "" }] }, { today: TODAY }).lines[0], tried = tryChange(ont, "item", it._key, { cost: 10 });
    return { cost: it.last_cost_usd, keeps: it.margin_pct, open: it.cost_open, finds: defense({ rows: inputs.rows, bills: inputs.bills, setup: inputs.setup, asOf: TODAY, today: TODAY }).finds.map((f) => f.kind), why: quote.why, tried: JSON.stringify(tried).slice(0, 200) };
  };
  const truth = reads(world(1)), open = reads(world(24)), known = reads(world(24, told));
  assert.equal(truth.cost, 2); assert.equal(truth.keeps, 50); assert.deepEqual(known, truth);
  assert.equal(open.cost ?? null, null); assert.equal(open.keeps ?? null, null); assert.ok(open.open); assert.deepEqual(open.finds, truth.finds, "no alert is built on the price of a case");
  assert.match(open.why, /What it costs you isn't known yet/); assert.doesNotMatch(open.why, /Below your last cost/);
  // nor is it drawn: the picture beside a rise reads the same lines
  const one = (inputs) => picOf("supplier", { who: `${FROM} · ${N}`, at: { name: FROM }, says: "" }, inputs, TODAY);
  assert.equal(one(world(24)), null); assert.equal(one(world(24, told)), null);
});

test("credits by another unit than it is sold by are said once, not taken for whole ones in silence", () => {
  const head = [...SALES, "U/M"], kegs = sold().map((r) => [...r, "KEG"]), empties = sold({ q: () => 4 }).map((r, i) => [...r.slice(0, 2), `K${i}`, C, N, -4, 2.2, -8.8, "EA"]);
  assert.equal(row(shop({ sales: kegs, salesHead: head })).check, null);
  const w = week(shop({ sales: [...kegs, ...empties], salesHead: head })), all = [...w.suppliers.flatMap((g) => g.rows).map((r) => said(r)), ...w.watch.map((x) => x.says)].join(" ");
  assert.equal(all.match(/by the each, and you sell it by the keg/g)?.length, 1); assert.match(all, /up to \d+ fewer/);
  const back = sold({ from: -3 }).slice(0, 1).map((r) => [...r.slice(0, 2), "K1", C, N, -1, 4, -4, "KEG"]);
  assert.doesNotMatch(said(row(shop({ sales: [...kegs, ...back], salesHead: head }))), /by the each/);
});

test("someone who may not see prices, or may not see costs, reads the question and the second sum without either", () => {
  const boxes = shop({ bills: billed(WHEN, 2, 190), orders: ordered(WHEN, 2) }), says = (i, p) => { const w = week(i, seatOf(p)); return [...w.ask.map((x) => x.says), ...w.watch.map((x) => x.says), ...w.suppliers.flatMap((g) => g.rows).map(said)].join(" "); };
  assert.match(says(boxes, { role: "owner" }), /\$190\.00 and you sell it at \$4\.00/);
  // half as much paid for as came, by their money: the owner reads what it comes to, and nobody else can work a cost or a price out of it
  const far = shop({ bills: [...billed(WHEN.slice(0, -2), 168), ...billed(WHEN.slice(-2), 1680, 0.2)], orders: ordered(WHEN.slice(0, -2)), count: counted(40, -30) });
  assert.match(says(far, { role: "owner" }), /what you paid them come to about/);
  for (const p of [{ role: "manager", sees_costs: true }, { role: "manager", sees_prices: true }, { role: "warehouse" }]) {
    assert.match(says(boxes, p), /one of theirs|more than one of yours|how many are in one/i); assert.doesNotMatch(says(boxes, p), /\$/);
    assert.doesNotMatch(says(far, p), /what you paid them/);
  }
});

test("goods that may be counted twice mark the line where they would change its order several times over, and give no figure", () => {
  const late = (n, bills, day = -5) => shop({ orders: null, bills: [...billed([-104, -86, -72, -58, -44, -30]), ...bills], count: counted(n, day, FROM, 8) }), bill = (d, q) => [FROM, on(d), `L${900 + d}`, C, N, q, 2, q * 2];
  const check = (i) => { const w = week(i); return { row: row(i), left: w.watch.find((x) => x.item === N)?.says ?? "", asks: w.lagging }; }, truth = (n) => row(late(n, [])).order_qty;
  // 152 on two bills since the count, all on the shelf when it was counted: ordered with them there, it is far too few
  const big = late(70, [bill(-3, 84), bill(-1, 68)]), b = check(big);
  assert.ok(b.row.order_qty > 0 && b.row.order_qty * 3 <= truth(70), `${b.row.order_qty} beside ${truth(70)}`);
  assert.equal(b.row.check, null); assert.equal(b.row.open?.says, "The 152 billed since Oct 13 may have been on the shelf already when you counted."); assert.match(b.row.open.look, /how many days after the goods they bill/); assert.deepEqual(b.asks, [FROM]);
  assert.doesNotMatch(card(big), /Nothing in your files puts a number in doubt/); assert.match(plain(screen(big)), /How it was worked out Sells about .* The 152 billed since Oct 13/);
  // enough with them there and none ordered, and one to order without
  const none = check(late(70, [bill(-2, 400)])); assert.equal(none.row, null); assert.match(none.left, /^The 400 billed Oct 14 may have been on the shelf already when you counted\. Say how many days/);
  // one bill for the month's deliveries, with more on it than is left now: only what is left can have been there
  const part = check(late(20, [bill(-2, 202)])), none2 = check(late(10, [bill(-2, 260)]));
  assert.match(part.row.open.says, /^Some of the 202 billed Oct 14 may have been on the shelf already when you counted\.$/); assert.match(none2.left, /^Some of the 260 billed Oct 14 may have been on the shelf already when you counted\./);
  // a few of them make little difference: the line is quiet, and the question stands once above
  const few = check(late(70, [bill(-3, 12)])); assert.equal(few.row.check, null); assert.deepEqual(few.asks, [FROM]);
  // and once the days are said, nothing is in doubt
  assert.doesNotMatch(said(row(answer(big, "supplier", "tarn metals", "bill_days", "20")) ?? {}), /already on the shelf/);
});

// ── found on 2026-12-23: a material bought by the bag, a pack counted in what it is sold by, and one last guard ──
const ROD = "Brass rod", HOUSE = "ROD HOUSE", bags = (q, cost, ds = WHEN) => ds.map((d) => [HOUSE, on(d + 8), `R${500 + d}`, "BR-1", ROD, q, cost, q * cost]);
/** Washers made of 2 lb of rod each, 24 lb a weekday, and what the rod's bills say. n: on hand, in pounds. */
const made = (rod, n = 60, more = {}) => { const x = shop({ bills: [...billed(), ...rod], orders: null, count: [[C, N, FROM, 400, on(0), "", "", 8], ["BR-1", ROD, HOUSE, n, on(0), "", "", 8]], ...more }); x.setup.entered = { material: [{ made: N, item: ROD, qty_per: 2 }] }; return x; };
const line = (inputs, item, seat) => week(inputs, seat).suppliers.flatMap((g) => g.rows).find((r) => r.item === item && !r.missing) ?? null, why = (inputs, item) => week(inputs).ask.find((x) => x.item === item)?.says ?? null;

test("33. a material bought by the bag and used by the pound is asked about, and right once the bag is said", () => {
  const truth = line(made(bags(260, 3)), ROD); assert.ok(truth.order_qty > 200 && truth.order_qty < 700, `${truth.order_qty}`); assert.equal(truth.check, null);
  const bag = made(bags(2, 390)); assert.equal(line(bag, ROD), null, "no number is shown");
  assert.match(why(bag, ROD), /By their bills 12 came in while what you made used 1,440, so one of theirs is likely more than one of yours\. Say how much is in one box/);
  assert.match(plain(screen(bag)), /How many are in one box\?/);
  const told = answer(bag, "item", "br-1", "box_of", "130"), r = line(told, ROD);
  assert.equal(why(told, ROD), null); assert.equal(r.check, null, r.check?.says); assert.equal(r.order_qty % 130, 0); assert.ok(r.order_qty >= truth.order_qty && r.order_qty < truth.order_qty + 130, `${r.order_qty} beside ${truth.order_qty}`); assert.equal(r.each, 3);
  // it rests on what the owner typed, so the card doesn't say that nothing is in doubt
  assert.doesNotMatch(card(told), /Nothing in your files puts a number in doubt/);
});

test("34. a pack is worked out in what the item is sold by: 15 dozen to a case, 72 pairs, 12 dozen", () => {
  const HEAD = [...BILLS.slice(0, 5), "U/M", ...BILLS.slice(5)], SOLD = [...SALES.slice(0, 5), "U/M", ...SALES.slice(5)], by = (unit) => sold().map((r) => [...r.slice(0, 5), unit, ...r.slice(5)]);
  const buy = (unit, pack, q, cost) => shop({ sales: by(unit), salesHead: SOLD, billsHead: HEAD, orders: null, bills: billed(WHEN, q, cost).map((r) => [...r.slice(0, 5), pack, ...r.slice(5)]), count: counted(40, 0, FROM, 8) });
  for (const [unit, pack, n, q, each] of [["DZ", "CS/15", 15, 12, 2], ["PR", "CS/72", 72, 2, 2.5], ["DZ", "CS/12", 12, 14, 2]]) {
    const b = buy(unit, pack, q, each * n), r = row(b);
    assert.ok(r, `${unit} ${pack}: ${asked(b)}`);
    assert.equal(r.box?.n ?? 1, n, `${unit} ${pack}`); assert.equal(r.order_qty % n, 0); assert.ok(r.order_qty >= RIGHT && r.order_qty < RIGHT + 2 * n, `${unit} ${pack}: ${r.order_qty} beside ${RIGHT}`); assert.ok(Math.abs(r.each - each) < 0.01, `${r.each}`); assert.equal(r.check, null);
  }
  // 15 eggs to a case is a dozen and a quarter, which no case is
  assert.notEqual(row(buy("DZ", "CS/15", 12, 30))?.box?.n, 1.25);
  // 72 pairs at $2 or 36 pairs at $4 both fit what sold: two readings are a question
  const two = buy("PR", "CS/72", 2, 144); assert.equal(row(two), null); assert.match(asked(two), /how many are in one case/i);
  // a cost above what it sells for is never taken without a word
  const dear = buy("EA", "CS/12", 14, 120); assert.ok(!row(dear) || row(dear).check, JSON.stringify(row(dear)));
});

test("35. far more than was ever bought at once is never shown as sure, whatever else is said", () => {
  // two lots of 10 washers, and the pace asks for many times that. Their bills say single ones: said nowhere, it is asked
  const single = (ds) => ({ billsHead: [...BILLS, "U/M"], bills: billed(ds, 10).map((b) => [...b, "EA"]), orders: ordered(ds, 10), count: counted(40, 0, FROM, 8) });
  assert.equal(row(shop({ bills: billed([-20, -14], 10), orders: ordered([-20, -14], 10), count: counted(40, 0, FROM, 8) })), null);
  const over = shop(single([-20, -14])), r = row(over);
  assert.ok(r, asked(over) ?? "no line"); assert.ok(r.check, "marked"); assert.match(`${r.check.says} ${r.facts.map((f) => f.says).join(" ")}`, new RegExp(`The most you ever bought at once is 10\\. This asks for ${r.order_qty}\\.`)); assert.doesNotMatch(card(over), /Nothing in your files puts a number in doubt/);
  // an item with a single bill is held to that one bill
  const one = shop(single([-14]));
  assert.match(`${row(one)?.check?.says} ${row(one)?.facts.map((f) => f.says).join(" ")}`, /The most you ever bought at once is 10\. This asks for/);
  // and the plain shop, which buys what it asks for, says nothing
  assert.doesNotMatch(JSON.stringify(row(shop())), /ever bought at once/);
});

test("the last guard goes by quantity and by money, and says both figures", () => {
  assert.equal(muchMore({ qty: 100, cents: 1e4, theirs: 5e4 }, { qty: 299, cents: 29900 }), null);
  assert.equal(muchMore({ lots: 9, qty: 100, month: 200, cents: 1e4, theirs: 5e4 }, { qty: 700, cents: 7e4 }), null, "under eight times, and near what they have billed at once");
  assert.ok(muchMore({ lots: 1, qty: 100, month: 100, cents: 1e4, theirs: 5e5 }, { qty: 800, cents: 8e4 }), "eight times, whatever else");
  assert.deepEqual(muchMore({ qty: 5, cents: 1e4, theirs: 5e4 }, { qty: 642, cents: 28853888 }), { most: 5, asks: 642, paid: 1e4, cents: 28853888, whose: "its" });
  // three times where it is bought often, is as many times their largest bill and is half again the most of any 4 weeks
  const often = { lots: 5, qty: 3, month: 6, cents: 1e4, theirs: 1e4 }, nine = { qty: 9, cents: 3e4 };
  assert.equal(muchMore({ ...often, lots: 4 }, nine), null); assert.equal(muchMore({ ...often, month: 7 }, nine), null); assert.equal(muchMore({ ...often, theirs: 2e4 }, nine), null);
  assert.deepEqual(muchMore(often, nine), { most: 3, asks: 9, paid: 1e4, cents: 3e4, whose: "its" });
  // never bought before: their largest bill is all there is to go by
  assert.deepEqual(muchMore({ qty: 0, cents: 0, theirs: 1e4 }, { qty: 50, cents: 9e4 }), { paid: 1e4, cents: 9e4, whose: "theirs" });
  // by money alone where the quantity counts in another unit: one order billed in parts is not enough
  assert.equal(muchMore({ lots: 6, qty: 100, month: 200, cents: 1e4, theirs: 5e4 }, { qty: 100, cents: 9e4 }), null);
  assert.deepEqual(muchMore({ lots: 6, qty: 100, month: 200, cents: 1e4, theirs: 5e4 }, { qty: 100, cents: 1e5 }), { paid: 1e4, cents: 1e5, whose: "its" });
  assert.equal(muchMore({ qty: 0, cents: 0, theirs: 0 }, { qty: 50, cents: null }), null);
});

test("whoever may not see costs is not asked how many are in a box, and can't say it by any way in", () => {
  const boxes = shop({ bills: billed(WHEN, 2, 190), orders: ordered(WHEN, 2) }), seat = seatOf({ role: "manager", sees_costs: false, sees_prices: true }), html = screen(boxes, seat);
  assert.doesNotMatch(html, /data-prop="box_of"/); assert.match(plain(html), /The owner can say how many are in one box/); assert.doesNotMatch(plain(html), /\$190|190\.00/);
  const whole = ontologyOf(boxes), ont = mapFor(whole, seat), ask = { kind: "item", changes: [{ key: "cw-7", property: "box_of", value: "84", was: "" }] };
  assert.match(sheetAnswer(boxes, ask, { day: TODAY, seat }).wrong[0].say, /Ask the owner how many are in one box/);
  assert.match(checkAction("edit", { kind: "item", key: "cw-7" }, { property: "box_of", value: 84 }, ont, { who: "manager" }).say, /Ask the owner/);
  const told = answer(boxes, "item", "cw-7", "box_of", "84"); assert.match(sheetAnswer(told, { kind: "item", changes: [{ key: "cw-7", property: "box_of", value: "", was: "84" }] }, { day: TODAY, seat }).wrong[0].say, /Ask the owner/);
  assert.doesNotMatch(screen(told, seat), /Change how many are in one/); assert.match(screen(told), /Change how many are in one/);
  assert.doesNotMatch(businessScreen(told, { thing: "item", sheet: { blank: null, from: 0 } }, { seat }), /data-prop="box_of"/); assert.match(businessScreen(told, { thing: "item", sheet: { blank: null, from: 0 } }), /data-prop="box_of"/);
  assert.ok(sheetAnswer(boxes, ask, { day: TODAY, seat: owner }).setup);
});

test("an item that sold several times more last year in the weeks after this order is named once on the card", () => {
  const rows = (peak) => sold({ from: -480, q: (d) => (d > -364 + 42 && d <= -364 + 90 ? peak : 12) }), at = (peak) => shop({ sales: rows(peak), bills: billed(WHEN), count: counted(40) });
  assert.match(card(at(100)), /Last year Copper washers sold about \d times what it sells now in the weeks soon after this order\. That isn't in these numbers\./); assert.doesNotMatch(card(at(100)), /Nothing in your files puts a number in doubt/);
  assert.equal(row(at(100)).check, null); assert.doesNotMatch(card(at(12)), /Last year/);
});

// ── found on 2026-12-23, round 4: no number until what one bought unit holds is proven, and a mark only where it could change the order ──
/** Sold by one unit and bought by another, each as its file writes it. q: how many bought ones a lot has, each at cost. */
const twoWays = (sell, buy, q, cost, { name = N, ...more } = {}) => { const put = (rows, u) => (u == null ? rows : unit(rows, u)); return shop({ sales: put(sold(), sell), salesHead: sell == null ? SALES : UM(SALES), bills: put(billed(WHEN, q, cost).map((b) => [...b.slice(0, 4), name, ...b.slice(5)]), buy), billsHead: buy == null ? BILLS : UM(BILLS), orders: put(ordered(WHEN, q), buy), ordersHead: buy == null ? ORDERS : UM(ORDERS), count: counted(40), ...more }); };

test("38. sold by the pair and billed by the dozen: a dozen is 12 pairs or 6, by what the files show, and else it is asked", () => {
  // 120 pairs sold every two weeks: 10 dozen pairs a lot, or 20 dozen single ones
  const twelve = row(twoWays("PR", "DZ", 10, 24)), six = row(twoWays("PR", "DZ", 20, 12));
  assert.equal(twelve.box.n, 12); assert.equal(six.box.n, 6); for (const r of [twelve, six]) { assert.ok(Math.abs(r.order_qty - RIGHT) <= 12, `${r.order_qty} beside ${RIGHT}`); assert.equal(r.check, null); }
  // one bill is on file, and its price fits both: asked, with the two it may be
  const one = twoWays("PR", "DZ", 14, 21, { bills: unit(billed([-16], 14, 21), "DZ"), orders: null, count: counted(40, 0, FROM, 8) });
  assert.equal(row(one), null); assert.match(asked(one), /by the dozen and you sell it by the pair\. One may be 12 or 6, and your prices don't settle which\. Say how many are in one dozen: 12 or 6\./); assert.doesNotMatch(plain(screen(one)), /Your files don't say/);
  // each answer is the order's number
  const as = (n) => row(answer(one, "item", "cw-7", "box_of", n)); assert.equal(as("12").order_qty % 12, 0); assert.equal(as("6").order_qty % 6, 0); assert.equal(as("12").each, 1.75); assert.equal(as("6").each, 3.5);
});

test("39. a small case nobody writes down is asked about, whatever day the newest bill has", () => {
  for (const last of [-3, -1, 0]) for (const n of [2, 3, 4, 6]) {
    const sales = sold().filter((s) => s[1] <= on(-1)), lots = [-97, -83, -69, -55, -41, -27, -13].map((d) => d + 13 + last), bills = lots.map((d, i) => [FROM, on(d), `T${i}`, C, N, 120 / n, 2.4 * n, 288]), x = shop({ sales, bills, orders: null, count: counted(30, last, FROM, 8) });
    assert.equal(row(x), null, `${n} in one, billed day ${last}: ${row(x)?.order_qty}`); assert.match(asked(x), /Say how many are in one box/);
  }
});

test("40. what the bill says is in one is read, in the unit, the name or a column, and not asked", () => {
  const right = (x, n, what) => { const r = row(x); assert.ok(r, `${what}: ${asked(x)}`); assert.equal(r.box?.n, n, what); assert.equal(r.order_qty % n, 0, what); };
  right(twoWays("EA", "CS/12", 14, 24), 12, "CS/12"); right(twoWays("EA", "PAIL/40", 5, 80), 40, "PAIL/40"); right(twoWays("PR", "10 PR/BX", 17, 20), 10, "10 PR/BX"); right(twoWays("LB", "50 LB BAG", 4, 100), 50, "50 LB BAG");
  right(twoWays(null, null, 14, 24, { name: `${N} 12/CS`, orders: null, count: counted(40, 0, FROM, 8) }), 12, "12/CS in the name");
});

test("41. a material in an unnamed 2, and kilos against pounds: a number only once it is known", () => {
  const two = made(bags(130, 6)); assert.equal(line(two, ROD), null); assert.match(why(two, ROD), /Say how much is in one box/);
  const told = answer(two, "item", "br-1", "box_of", "2"), truth = line(made(bags(260, 3)), ROD).order_qty; assert.ok(Math.abs(line(told, ROD).order_qty - truth) <= 2, `${line(told, ROD).order_qty} beside ${truth}`);
  // 168 pounds is 76.2 kilos, sold by the pound
  const r = row(twoWays("LB", "KG", 76.2, 4.41)); assert.ok(Math.abs(r.order_qty - RIGHT) <= 3, `${r.order_qty} beside ${RIGHT}`); assert.ok(Math.abs(r.each - 2) < 0.01, `${r.each}`);
});

test("42. an answer the files speak against is asked once more, whatever number it is, and then stands with a mark", () => {
  const stated = twoWays("EA", "CS/12", 14, 24), wrong = answer(stated, "item", "cw-7", "box_of", "24");
  assert.equal(row(wrong), null); assert.match(asked(wrong), /You said 24, and their bill says 12\..*Type 24 again to keep it/);
  const again = changesAnswer(wrong, { kind: "item", changes: [{ key: "cw-7", property: "box_of", value: "24", was: "24", again: true }] }, { day: TODAY, ontology: ontologyOf }), kept = { ...wrong, setup: again.setup };
  assert.equal(asked(kept), null); assert.equal(row(kept).order_qty % 24, 0); assert.match(row(kept).check.says, /You said 24 in one, and their bill says 12\./);
  assert.equal(row(answer(stated, "item", "cw-7", "box_of", "12")).check, null);
});

test("43. a shelf counted in single ones and sold by the case is named, and so is one counted in cases", () => {
  // 120 left, counted as single ones of a case of 12
  const bottles = shop({ billsHead: UM(BILLS), bills: unit(billed(), "EA"), count: counted(1440) }), w = week(bottles);
  assert.equal(row(bottles), null); assert.match(w.watch.find((x) => x.item === N).says, /By your count you never had fewer than [\d,]+, and you still bought about 168 at a time\. Look if it was counted in smaller ones than you sell/);
  // sold steadily from 100 left, counted as 8 cases
  const cases = shop({ billsHead: UM(BILLS), bills: unit([...billed(), ...billed([-10])], "EA"), orders: ordered([...WHEN, -10]), count: counted(8) });
  assert.match(row(cases).check.says, /By what sold and what came, [\d,]+ more than you counted were there before/);
  assert.doesNotMatch(JSON.stringify(week(shop())), /By your count you never|By what sold and what came/);
});

test("44. a doubt marks a line only where it could change the order by a quarter and by a case", () => {
  const twice = (q) => { const xs = sold(), at = xs.findLastIndex((x) => x[1] <= on(-9)), r = [...xs[at].slice(0, 5), q, 4, q * 4]; xs.splice(at, 1, r, [...r]); return row(shop({ sales: xs, count: counted(40, -12) })); };
  assert.equal(said(twice(12)), "", "a dozen more or fewer of 190 changes nothing worth a look"); assert.match(said(twice(40)), /40 .*twice/);
  // the same doubt, where it comes in cases of 84: under one case, no mark
  const inCases = (q) => { const xs = sold(), at = xs.findLastIndex((x) => x[1] <= on(-9)), r = [...xs[at].slice(0, 5), q, 4, q * 4]; xs.splice(at, 1, r, [...r]); return row(shop({ sales: xs, billsHead: UM(BILLS), bills: unit(billed(WHEN, 2, 168), "CS/84"), ordersHead: UM(ORDERS), orders: unit(ordered(WHEN, 2), "CS/84"), count: counted(60, -12) })); };
  assert.equal(said(inCases(20)), ""); assert.match(said(inCases(40)), /40 .*twice/);
});

test("44b. an order long overdue marks the line that rests on it, also where nobody has timed that supplier", () => {
  // it went to someone with no other order: only the count says how long the item takes
  const x = shop({ orders: [["N-78", "NORVANE SUPPLY", C, N, 132, on(-22), ""]], billsHead: UM(BILLS), bills: unit(billed(WHEN, 120), "EA"), count: counted(40, 0, FROM, 10) });
  assert.match(said(row(x)), /132 ordered Sep 24 on N-78 are overdue, and still count as on order\./);
});

test("44c. a size in the name of what is never sold or used is what the thing is: it costs what its bill says", () => {
  const x = shop({ bills: [...billed(), [FROM, on(-20), "T9", "SP-5", "Steel pail 5 gal", 40, 6.62, 264.8]] });
  assert.equal(ontologyOf(x).things("item").find((i) => i.code === "SP-5").last_cost_usd, 6.62);
});

// ── no purchase orders kept ──
const bare = (more = {}) => shop({ said: false, orders: null, count: counted(40, 0, FROM, 8), billsHead: UM(BILLS), bills: unit(billed(), "EA"), ...more }), say = (inputs, asked, seat = owner) => paperworkAnswer(inputs, { do: "coming", ...asked }, { seat, day: TODAY, mayPrint: () => true });

test("45. where no orders are kept there is no amount until the owner says what is on its way, and what they say holds that day", () => {
  const x = bare(), w = week(x), html = screen(x), waits = w.suppliers[0].rows.find((r) => r.item === N), key = w.suppliers[0].key;
  assert.equal(waits.order_qty, null); assert.equal(waits.on_order, null); assert.equal(waits.missing.id, "way"); assert.equal(w.lines, 0); assert.match(plain(html), /Not known/); assert.match(plain(html), /Is anything from Tarn Metals already on its way/);
  const tr = html.match(new RegExp(`<tr data-pw-row="${waits.key}"[\\s\\S]*?</tr>`))[0]; assert.match(tr, /data-wait/); assert.doesNotMatch(tr, / checked/); assert.match(tr, /data-worked=""/);
  // nothing is coming: a number, and the cell says none
  const none = { ...x, setup: say(x, { supplier: key, lines: [] }).setup }, all0 = row(none).order_qty; assert.ok(all0 > 0); assert.equal(row(none).on_order, 0); assert.match(plain(screen(none)), /You said today that nothing from Tarn Metals is on its way/); assert.doesNotMatch(screen(none), /data-way-save/);
  // 60 are: 60 fewer are ordered
  const some = { ...x, setup: say(x, { supplier: key, lines: [{ key: waits.key, qty: "60" }] }).setup }; assert.equal(row(some).order_qty, all0 - 60); assert.equal(row(some).on_order, 60);
  // all it takes: nothing is ordered, and the answer can still be taken back
  const all = { ...x, setup: say(x, { supplier: key, lines: [{ key: waits.key, qty: "1,000" }] }).setup }; assert.equal(row(all), null); assert.match(screen(all), /data-way-clear/); assert.equal(week({ ...all, setup: say(all, { supplier: key, clear: true }).setup }).suppliers[0].rows[0].missing.id, "way");
  // the next day it is asked again, with what they said, and the line never shows the old answer
  const next = { ...shop({ said: false, orders: null, count: counted(40, 0, FROM, 8), billsHead: UM(BILLS), bills: unit(billed(), "EA"), today: on(1) }), setup: some.setup };
  assert.equal(row(next), null); assert.equal(week(next).suppliers[0].rows[0].on_order, null); assert.match(plain(screen(next)), /On Oct 16 you said/); assert.match(screen(next), /value="60"/);
  // a word that is no number is said back, and staff who can't make orders can't say it
  assert.match(say(x, { supplier: key, lines: [{ key: waits.key, qty: "lots" }] }).say, /Type how many of Copper washers/); assert.ok(!say(x, { supplier: key, lines: [] }, seatOf({ role: "staff" })).setup);
  // with orders kept, none of this
  assert.equal(row(shop()).on_order, 0); assert.doesNotMatch(plain(screen(shop())), /Not known|already on its way/);
});

test("46. the guard names the box size and gives the place to type it, and whoever can't sees who can", () => {
  const over = shop({ billsHead: UM(BILLS), bills: unit(billed([-20, -14], 10), "EA"), orders: ordered([-20, -14], 10), count: counted(40, 0, FROM, 8) }), key = row(over).key;
  assert.equal(row(over).check.id, "over"); assert.match(row(over).check.look, /The likely cause is the box size/);
  const at = screen(over); assert.match(at, new RegExp(`href="[^"]*key=${key}[^"]*">Say how many are in one</a>`));
  const boss = seatOf({ role: "manager", sees_costs: false, sees_prices: false }), theirs = screen(over, boss); assert.doesNotMatch(theirs, /Say how many are in one<\/a>/); assert.match(plain(theirs), /The likely cause is the box size.*The owner can say how many are in one box/);
  // and an item with no number yet: who can say it, and no link to type a number in its place
  const boxes = shop({ bills: billed(WHEN, 2, 190), orders: ordered(WHEN, 2) }); assert.match(plain(screen(boxes, boss)), /The owner can say how many are in one box/); assert.doesNotMatch(screen(boxes, boss), /Type how many<\/a>/);
});
