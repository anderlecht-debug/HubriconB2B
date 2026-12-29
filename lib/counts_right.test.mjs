/**
 * What an owner spends money on, right to the item (docs/build/DOCUMENTS.md, "What came and what is still to come"). Each test
 * is one way a number was wrong and looked certain, found on 2026-12-22 by someone who tried to break it, in the shop they
 * used: 10 hex nuts every weekday, a supplier who takes 10 days, invoices and the count to Friday May 29, today a Monday.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { productSales, stockOf } from "./stock.js";
import { buyingOf, weekOf } from "./buying.js";
import { buyingCard } from "./buying_card.js";
import { gapsCard } from "./gaps_card.js";
import { gapsOf, handleGap, HANDLED } from "./map_gaps.js";
import { oddRows, rightAnswer } from "./odd.js";
import { ontologyOf } from "./ontology.js";
import { seatOf } from "./access.js";
import { buyingFor, paperScreen, paperworkAnswer } from "./owner_paperwork.js";
import { mapFor, mayPrint } from "./owner_business.js";
import { withMade } from "./made_orders.js";
import { AMOUNTS } from "./order_amounts.js";

// what is held here is the amounts to order, which are off until they are switched on
AMOUNTS.on = true;

const DAY = 864e5, on = (d) => new Date(Date.parse("2026-06-01T00:00:00Z") + d * DAY).toISOString().slice(0, 10), workday = (d) => ![0, 6].includes(new Date(Date.parse(on(d))).getUTCDay());
const owner = seatOf({ role: "owner" });
let line = 5000;
const sale = (d, qty = 10, more = {}) => ({ line: ++line, invoice: `I${line}`, when: on(d), who: d % 2 ? "Fenwick Steel" : "Harlow Machine", code: "A-1", what: "Hex nuts", qty, unitCents: 500, cents: qty * 500, ...more });
const bill = (d, qty, more = {}) => ({ line: ++line, bill: `B${line}`, when: on(d), supplier: "NORDEN", code: "A-1", what: "Hex nuts", qty, unitCents: 200, cents: 200 * qty, credit: false, ...more });
const order = (d, qty, more = {}) => ({ line: ++line, po: `PO-${line}`, supplier: "NORDEN", code: "A-1", what: "Hex nuts", qty, ordered: on(d), received: null, ...more });
const count = (onHand, more = {}) => ({ line: ++line, code: "A-1", what: "Hex nuts", supplier: "NORDEN", onHand, counted: on(-3), casePack: null, minOrder: null, quotedLead: null, ...more });
/** from: the first day it sells; past orders of 150, received and billed 10 days on. */
function shop({ hand = 60, from = -112, sales = [], bills = [], pos = [], sheet = [count(hand)], today = 0, setup = {} } = {}) {
  const rows = [];
  for (let d = -112; d < 0; d++) if (workday(d)) { if (d >= from) rows.push(sale(d)); else rows.push(sale(d, 1, { code: "Z-9", what: "Shims" })); }
  const past = [-52, -45, -38, -31];
  return { rows: [...rows, ...sales], bills: [...past.map((d) => bill(d + 10, 150)), ...bills], pos: [...past.map((d) => order(d, 150, { received: on(d + 10) })), ...pos], sheet, setup: { business: "Invented Supply", ...setup }, files: {}, today: on(today) };
}
const see = (inputs) => { const whole = ontologyOf(inputs); return buyingOf(inputs, { ont: mapFor(whole, owner), whole, today: whole.day }); };
/** What an owner said today is on its way from Norden: nothing. Some shops here have bills for no order on file, and then it is asked (lib/three_known.test.mjs). */
const nothing = (day = on(0)) => ({ setup: { paperwork: { coming: [{ supplier: "NORDEN", day, lines: [] }] } } });
/** Its line where it has an amount: one that waits for an answer has none (lib/three_known.test.mjs). */
const row = (inputs, key = "a-1") => see(inputs).suppliers.flatMap((g) => g.rows).find((r) => r.key === key && !r.missing) ?? null;
const qty = (inputs) => row(inputs)?.order_qty ?? 0;
/** The one thing that puts the number in doubt, by its name, and what is only said beside it. */
const ids = (inputs) => [row(inputs)?.check?.id].filter(Boolean), facts = (inputs) => (row(inputs)?.facts ?? []).map((o) => o.id);
const card = (inputs) => buyingCard(buyingFor(inputs, owner)).replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const screen = (inputs, params = { thing: "stock", batch: "purchase_order" }) => { const whole = ontologyOf(inputs); return paperScreen(inputs, params, { ont: mapFor(whole, owner), whole, business: "Invented Supply", mayPrint }); };
const plain = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");

test("1. an order or a bill dated after the last invoice counts, up to today", () => {
  const before = (d, more) => qty(shop({ today: 3, ...more(d) })), placed = (d) => ({ pos: [order(d, 200)] }), came = (d) => ({ bills: [bill(d, 200)] });
  assert.ok(qty(shop({ today: 3 })) > 100, "with nothing on its way there is something to order");
  assert.equal(before(0, placed), before(-3, placed));
  assert.equal(before(1, came), before(0, placed), "in by a bill or still to come, it is one 200");
  const [old] = [shop({ today: 7, pos: [order(0, 200)] })];
  assert.match(card(old), /What sold since May 29 is estimated/);
  assert.doesNotMatch(plain(screen(old, { thing: "stock", batch: "purchase_order" })), /-\d+ days/);
});
test("2. goods billed have come: an order covered by its bill is not on order too, in part or in whole", () => {
  const none = qty(shop({ ...nothing(), hand: 0, bills: [bill(-2, 60)] })), both = (n, m) => shop({ hand: 0, pos: [order(-13, n)], bills: [bill(-2, m)] });
  assert.equal(qty(both(60, 60)), none); assert.equal(row(both(60, 60)).on_order, 0);
  assert.equal(row(both(100, 60)).on_order, 40); assert.equal(qty(both(100, 60)), none - 40);
  // Today does not say it never came, where nobody marks an order in once it is billed
  const lost = shop({ pos: [...[190, 160, 130, 100, 80].map((d) => order(-d, 5, { code: "B-9", what: "Washers", received: on(-d + 10) })), order(-45, 60, { po: "PO-55" })], bills: [bill(-35, 60)] });
  assert.deepEqual(gapsOf({ inputs: lost }).filter((g) => g.kind === "not_arrived"), []);
  // a bill well before the goods could be here: the number is the same either way, and the line says the shelf may still wait
  const early = shop({ hand: 0, pos: [order(-3, 60)], bills: [bill(-2, 60)] });
  assert.equal(row(early).on_hand, 60); assert.deepEqual(ids(early), []);
  assert.match(row(early).facts.map((f) => f.says).join(" "), /left(?: by now)?, unless PO-\d+, billed May 30, is here already\./);
});
test("3. a new item is paced over the time it has been sold, and says so; one that came back is one to check, and one with a season", () => {
  const fresh = shop({ from: -21, hand: 60 }), r = row(fresh);
  assert.ok(r && r.order_qty > 100 && r.order_qty < 250, `about what 50 a week needs, not ${r?.order_qty}`);
  // the same every day, three weeks tell its pace; with two big sales in them the order hangs on whether more will come
  assert.equal(r.check, null); assert.equal(r.open, null); const lumpy = row(shop({ from: -21, hand: 60, sales: [sale(-9, 90), sale(-16, 70)] })); assert.match(lumpy.open.says, /New: only 2 weeks of sales\.|New: only 3 weeks of sales\./);
  const steady = shop({ hand: 60 }), away = { ...steady, rows: steady.rows.filter((x) => !(x.when > on(-90) && x.when < on(-30))) };
  assert.ok(Math.abs(qty(away) - qty(steady)) < 40, "the weeks it was not there to be sold are not slow weeks"); assert.ok(ids(away).includes("back"));
  const year = shop({ hand: 60 });
  for (let d = -480; d < -112; d++) if (workday(d)) year.rows.push(sale(d, d >= -364 && d < -322 ? 30 : 10));
  assert.ok(ids(year).includes("season")); assert.deepEqual(ids(steady), [], "no number is in doubt in the plain shop"); assert.deepEqual(facts(steady), ["late"]);
  // an item bought in lumps is not said to have a season because three lumps fell close together
  const lumps = shop({ hand: 60 });
  for (let w = 0; w < 22; w++) lumps.rows.push(sale(-473 + 7 * w, [150, 5, 5, 120, 5, 5, 60, 5, 140, 5, 5, 60, 5, 130, 5, 5, 100, 5, 110, 5, 100, 100][w]));
  assert.ok(!ids(lumps).includes("season"));
});
test("3a. customers who all order once a month leave three weeks empty every month, and those weeks count", () => {
  // five customers within three days of each other, every 28 days, with the last month before these 16 weeks like the others
  const paced = (inputs) => productSales(inputs.rows).find((i) => i.code === "A-1");
  const months = [-134, -106, -78, -50, -22], monthly = shop({ from: 1, hand: 60, sales: months.flatMap((d) => [0, 0, 1, 1, 2].map((n) => sale(d + n, 40))) });
  const x = paced(monthly);
  assert.equal(x.gap?.out ?? false, false, JSON.stringify(x.gap)); assert.equal(x.paceDays, 112);
  // one that was gone for months before them is still paced over the weeks since it came back
  const back = shop({ from: -60, hand: 60, sales: [sale(-300), sale(-299)] }), y = paced(back);
  assert.equal(y.gap?.out, true, JSON.stringify(y.gap)); assert.ok(y.paceDays <= 61, `${y.paceDays}`);
});

test("3b. a new item whose one sale got money back is said, not left out as if it never sold", () => {
  const extra = { code: "N-1", what: "Rivets" }, sheet = [count(400), count(4, extra)], sold = sale(-9, 17, extra), back = { ...sold, line: ++line, invoice: "C1", when: on(-4), qty: -17, unitCents: 50, cents: -850 };
  // one sale ever is no pace: it is named with what is missing, and no quantity is given
  const once = shop({ sheet, sales: [sold] });
  assert.equal(row(once, "n-1"), null); assert.match(see(once).ask.map((x) => `${x.item} ${x.says}`).join(" "), /Rivets Sold only once, on May 23, so there is no pace to go by\. Say how many/);
  assert.match(card(once), /Rivets has no number yet/); assert.match(plain(screen(once, { thing: "item", key: "n-1", batch: "purchase_order" })), /No number yet Sold only once/);
  assert.match(see(shop({ sheet, sales: [sold, back] })).watch.map((w) => `${w.item} ${w.says}`).join(" "), /Rivets.*If it was only money/);
  assert.equal(see(shop({ sheet, sales: [sold, { ...back, unitCents: 500, cents: -8500 }] })).watch.length, 0, "all of it came back at the price it was sold at");
});
test("4. a bill there twice is one delivery until the owner says otherwise, and goods sent back are off the shelf", () => {
  const once = shop({ ...nothing(), hand: 20, bills: [bill(-2, 60, { bill: "N-7" })] }), twice = { ...once, bills: [...once.bills, { ...once.bills.at(-1), when: on(-1), line: ++line }] };
  assert.equal(qty(twice), qty(once)); assert.ok(ids(twice).includes("twice")); assert.ok(!ids(once).includes("twice"));
  const ont = ontologyOf(twice), [asked] = oddRows(ont), { setup } = rightAnswer(ont, twice.setup, asked.key), right = { ...twice, setup };
  assert.equal(qty(right), qty(once) - 60); assert.ok(!ids(right).includes("twice"));
  const same = { ...once, bills: [...once.bills, { ...once.bills.at(-1), line: ++line }] };
  assert.equal(qty(same), qty(once) - 60); assert.match(row(same).check.says, /60 is on their bill N-7 of May 30 twice\. Both are counted/);
  const back = (more) => shop({ ...nothing(), hand: 10, bills: [bill(-2, 150), bill(-1, 150, { cents: -30000, credit: true, ...more })] });
  assert.equal(row(back({})).on_hand, 10, "all 150 went back"); assert.equal(row(back({ qty: -150 })).on_hand, 10);
  assert.equal(see(back({ unitCents: 10, cents: -1500 })).suppliers.length ? row(back({ unitCents: 10, cents: -1500 })).on_hand : 160, 160, "a price put right brings nothing back");
  const unsure = back({ unitCents: 130, cents: -19500 });
  assert.ok(ids(unsure).includes("credit"));
});
test("5. a date in the future is not today, moves nothing, and the owner is told which line has it", () => {
  const good = shop({ hand: 20 }), bad = { ...good, rows: [...good.rows, sale(365, 10, { line: 77 })] };
  assert.equal(qty(bad), qty(good)); assert.match(card(bad), /An invoice to .* is dated June 1, 2027, line 77 of its file\. That day is still to come/);
  const later = { ...good, bills: [...good.bills, bill(300, 500, { line: 78 })], pos: [...good.pos, order(300, 500, { line: 79 })] };
  assert.equal(qty(later), qty(good)); assert.match(plain(screen(later)), /a bill from Norden for Hex nuts, March 28, 2027, line 78 of its file; a purchase order from Norden for Hex nuts, March 28, 2027, line 79 of its file/);
});
test("6. two shelves add up, a code matches whatever its capitals, and an order that names no code is matched by its name or shown", () => {
  assert.equal(qty(shop({ sheet: [count(100), count(60)] })), qty(shop({ hand: 160 })));
  assert.equal(qty(shop({ sheet: [count(100, { counted: on(-20) }), count(60)] })), qty(shop({ hand: 60 })), "a later count takes the earlier one's place");
  for (const code of ["a-1", " A-1 ", "A -1"]) assert.equal(qty(shop({ sheet: [count(60, { code })] })), qty(shop()), code);
  for (const more of [{ code: null }, { code: "a-1" }, { code: null, what: "HEX NUTS" }]) assert.equal(see(shop({ pos: [order(-3, 300, more)] })).state, "none", JSON.stringify(more));
  const odd = shop({ pos: [order(-3, 300, { code: null, what: "Brass elbows", po: "PO-88" })] });
  assert.equal(qty(odd), qty(shop())); assert.match(card(odd), /PO-88 from Norden has 300 of "Brass elbows", which matches nothing you sell or count, so it is not counted/);
});
test("7. everything lasts is said only when it does; one that is out before its order comes is said by name", () => {
  const waits = shop({ hand: 0, sheet: [count(0)], pos: [order(-5, 400)] });
  assert.equal(see(waits).state, "none"); assert.doesNotMatch(card(waits), /lasts until/); assert.match(card(waits), /Hex nuts: none left, and what is on its way is due around Jun 6/);
  const few = shop({ sheet: [count(0)], pos: [order(-3, 50)] });
  assert.ok(facts(few).includes("late")); assert.match(card(few), /1 runs out before an order today arrives/);
  assert.match(card(shop({ hand: 900 })), /Everything you counted lasts until next week's order would arrive\./);
  assert.doesNotMatch(card(shop({ hand: 900, today: 40 })), /lasts until/, "files 6 weeks old say nothing of what lasts");
});
test("8. an order is made only for the number the screen showed: a newer count shows it again", () => {
  const opened = shop({ hand: 20 }), r = row(opened), html = screen(opened), key = (n) => html.match(new RegExp(`data-${n}="([^"]*)"`))?.[1];
  assert.equal(key("worked"), String(r.order_qty));
  const ask = { do: "make", doc: "purchase_order", mode: key("mode"), orders: [{ supplier: "norden", po: "PO-1", lines: [{ key: "a-1", qty: "200", each: "2", on_order: key("on-order"), worked: key("worked") }] }] };
  const press = (inputs) => paperworkAnswer(inputs, ask, { seat: owner, day: on(0), mayPrint }), newer = press({ ...opened, sheet: [count(900)] });
  assert.equal(newer.stale, true); assert.match(newer.say, /Hex nuts now works out to nothing to order, not \d+.*Nothing was made/);
  assert.match(press(opened).said, /Made: 1 purchase order/);
});
test("9. order again opens with the number filled in, and an item that needs none says why it is empty", () => {
  const lost = shop({ hand: 40, pos: [order(-42, 400, { po: "P-LOST" })] }), again = screen(lost).match(/href="#business\?([^"]*)">Order again/)[1].replace(/&amp;/g, "&");
  const p = Object.fromEntries(new URLSearchParams(again)), html = screen(lost, p), n = Number(html.match(/name="qty"[^>]*value="([^"]*)"/)[1]);
  assert.equal(n, qty(shop({ hand: 40 })), "what it would be were the lost one not counted");
  assert.match(plain(html), /400 ordered Apr 20 on P-LOST are overdue\. This is how many to order if they aren't coming/);
  const full = plain(screen(shop({ hand: 900 }), { thing: "item", key: "a-1", batch: "purchase_order" }));
  assert.match(full, /None of these is running low, so no number is filled in/); assert.doesNotMatch(full, /worked out from your count/);
});

/** Eight customers who each buy weekly and pay in 20 days; the first `stopped` of them paid nothing sent in the last 60 days. */
function payers(stopped) {
  const rows = [];
  for (let c = 0; c < 8; c++) for (let d = -300 + c; d < 0; d += 7) rows.push(sale(d, 10, { who: `Shop ${"ABCDEFGH"[c]}`, cents: 5000 + c * 100, paid: d + 20 < 0 && !(c < stopped && d > -60) ? on(d + 20) : null, due: on(d + 30), open: undefined }));
  return { rows: rows.sort((a, b) => (a.when < b.when ? -1 : 1)), bills: [], pos: [], sheet: [], setup: { business: "Invented Supply" }, files: {}, today: on(0) };
}
test("10. whoever is behind on paying is always shown, the largest first, however many there are", () => {
  for (const many of [2, 3, 5, 6, 7, 8]) {
    const gaps = gapsOf({ inputs: payers(many) }), owed = gaps.filter((g) => g.kind === "unpaid");
    assert.equal(owed.length, Math.min(3, many), `${many} of 8`); assert.equal(gaps.unpaid?.more ?? 0, Math.max(0, many - 3));
    const html = gapsCard(gaps, { more: gaps.more, unpaid: gaps.unpaid });
    assert.match(html, new RegExp(`Needs you · ${gaps.length + Math.max(0, many - 3)}<`));
    if (many > 3) assert.match(plain(html), new RegExp(`And ${many - 3} more customers? (is|are) behind on paying you: \\$`));
  }
});
test("11. a job handled and then late again against a new day is back at once", () => {
  const job = (due) => ({ ...payers(0), setup: { business: "Invented Supply", entered: { job: [{ id: "1", job: "J-1", account: "Shop A", what: "Brackets", due: on(due), price_usd: 900, status: "open", day: on(-40) }] } } });
  const late = (inputs) => gapsOf({ inputs }).filter((g) => g.kind === "job_late"), first = job(-10), [g] = late(first);
  assert.ok(g);
  const { setup } = handleGap(first, HANDLED(g.id), on(-8)), next = (due) => { const x = job(due); return { ...x, setup: { ...x.setup, handled: setup.handled } }; };
  assert.equal(late(next(-10)).length, 0); assert.equal(late(next(-3)).length, 1);
});
test("12. what is left off the gaps is said as it is, and an order's days are counted to the last invoice in the files, and the day is said", () => {
  const html = plain(gapsCard(gapsOf({ inputs: payers(3) }), { more: 4 }));
  assert.doesNotMatch(html, /smaller/); assert.match(html, /4 more are not shown: only the 3 heaviest of a kind are, and up to 12 in all/);
  const lost = shop({ today: 10, pos: [...[190, 160, 130, 100, 80].map((d) => order(-d, 5, { code: "B-9", what: "Washers", received: on(-d + 10) })), order(-45, 60, { po: "PO-55" })] });
  const g = gapsOf({ inputs: lost }).find((x) => x.kind === "not_arrived");
  assert.match(g.says, /^Ordered Apr 17, and still not in 42 days later, on May 29\./);
});
test("an order made here is never said to be on its way when nobody has said it was sent", () => {
  const inputs = shop({ hand: 20 }), r = row(inputs), made = paperworkAnswer(inputs, { do: "make", doc: "purchase_order", orders: [{ supplier: "norden", po: "PO-1", lines: [{ key: "a-1", qty: String(r.order_qty), each: "2", on_order: "0" }] }] }, { seat: owner, day: on(0), mayPrint });
  assert.doesNotMatch(plain(screen(withMade({ ...inputs, setup: made.setup }))), /On its way\./);
});

// ── found by the second try at breaking it, 2026-12-22 ──
const nonstop = (days, n = 30) => { const rows = []; for (let d = -112; d < 0; d++) if (days.includes(new Date(Date.parse(on(d))).getUTCDay())) rows.push(sale(d, n, { who: "Cafe Uno" })); return rows; };
const hand = (inputs) => { const whole = ontologyOf(inputs); return weekOf(whole.read, { asOf: whole.asOf, today: whole.day }).products.find((p) => p.code === "A-1").onHand; };
const only = (rows, more = {}) => ({ ...shop(more), rows });
test("two days running, each on its own number, are two sales and two deliveries", () => {
  const steady = only(nonstop([4, 5])), week = only(nonstop([4], 60));
  assert.ok(Math.abs(qty(steady) - qty(week)) < 0.35 * qty(week), `${qty(steady)} beside ${qty(week)} for the same sold in one go`);
  assert.deepEqual(ids(steady), [], "it is how they order, so nothing is asked");
  // where it is not how they order it still counts, and is asked about
  const once = shop({ sheet: [count(170, { counted: on(-6) })], sales: [sale(-4, 60, { who: "Oxbow" }), sale(-3, 60, { who: "Oxbow" })] }), few = shop({ sheet: [count(130, { counted: on(-6) })], sales: [sale(-4, 8, { who: "Oxbow" }), sale(-3, 8, { who: "Oxbow" })] });
  assert.equal(row(once).open.id, "twice"); assert.match(row(once).open.says, /60 to Oxbow on May 28 is there again the day after\. Both are counted\./);
  assert.equal(row(few).check ?? row(few).open, null, "eight more or fewer change no order");
  const two = shop({ ...nothing(), hand: 0, bills: [bill(-2, 50), bill(-1, 50)] });
  assert.equal(row(two).on_hand, 100); assert.equal(row(two).check.id, "twice");
});
test("a bill weeks after the goods were marked in, or one at the month's end for all of them, brings nothing more", () => {
  for (const late of [5, 14, 15, 30]) {
    const sheet = [count(300, { counted: on(-34) })];
    assert.equal(hand(shop({ sheet, pos: [order(-45, 70, { received: on(-35) })], bills: [bill(-35 + late, 70)] })), hand(shop({ sheet })), `${late} days`);
  }
  const marked = [-33, -26, -19, -12].map((d) => order(d, 50, { received: on(d + 10) })), start = [count(200, { counted: on(-24) })], each = shop({ sheet: start, pos: marked, bills: marked.map((p) => bill((Date.parse(p.received) - Date.parse(on(0))) / DAY, 50)) });
  const oneLine = shop({ sheet: start, pos: marked, bills: [bill(0, 200)] }), lines = shop({ sheet: start, pos: marked, bills: marked.map(() => bill(0, 50, { bill: "MAY" })) });
  assert.equal(hand(oneLine), hand(each)); assert.equal(hand(lines), hand(each));
});
test("a bill dated just before an order was placed is another's where a later one fits the order", () => {
  const x = shop({ hand: 0, pos: [order(-20, 40, { received: on(-10) })], bills: [bill(-23, 40), bill(-10, 40)], sheet: [count(100, { counted: on(-24) })] }), y = shop({ hand: 0, pos: [order(-20, 40, { received: on(-10) })], bills: [bill(-10, 40)], sheet: [count(140, { counted: on(-24) })] });
  assert.equal(hand(x), hand(y), "both came");
  // the one before is nearer the day it was marked in, and still not its bill: the later one brings nothing more
  const marked = (bills) => hand(shop({ pos: [order(-24, 40, { received: on(-14) })], bills, sheet: [count(200, { counted: on(-20) })] })); assert.equal(marked([bill(-27, 40), bill(0, 40)]), marked([bill(0, 40)]));
});
test("an empty shelf is never said to last while an order is due, a day or two late, or only billed", () => {
  for (const d of [-10, -11, -12]) { const x = shop({ hand: 0, sheet: [count(0)], pos: [order(d, 400)] }); assert.equal(see(x).lasts, false, `ordered ${-d} days ago`); assert.match(card(x), /Hex nuts: none left, and what is on its way was due/); }
  const shipped = shop({ hand: 50, pos: [order(-4, 200, { po: "PO-88" })], bills: [bill(-1, 200)] });
  assert.equal(see(shipped).lasts, false); assert.match(card(shipped), /unless PO-88, billed May 31, is here already/);
});
test("order again on an overdue order made here opens with a number", () => {
  const inputs = shop({ hand: 20 }), n = "400", { setup } = paperworkAnswer(inputs, { do: "make", doc: "purchase_order", orders: [{ supplier: "norden", po: "PO-1", lines: [{ key: "a-1", qty: n, each: "2", on_order: "0" }] }] }, { seat: owner, day: on(0), mayPrint });
  // the sales are sent again each week, or they would be too old to order from
  const since = Array.from({ length: 18 }, (_, d) => d).filter(workday).map((d) => sale(d));
  const later = withMade({ ...inputs, rows: [...inputs.rows, ...since], setup, today: on(18) }), [x] = see(later).late;
  assert.equal(x.po, "PO-1"); assert.ok(x.again > 0);
  assert.match(screen(later, { thing: "item", key: "a-1", batch: "purchase_order" }), new RegExp(`name="qty"[^>]*value="${x.again}"`));
});
test("what the files don't hold gives no quantity, and says what is missing", () => {
  const missing = (inputs, says, key = "a-1") => { const b = see(inputs), x = b.ask.find((a) => a.key === key); assert.equal(row(inputs, key), null); assert.match(x?.says ?? "", says); assert.equal(b.lasts, false); assert.match(card(inputs), /no number yet/); const page = plain(screen(inputs)); assert.match(page, /No number yet/); assert.match(page, says); };
  missing(shop({ hand: 5, from: -5 }), /New: only 3 days of sales\. Say how many you want/);
  missing(shop({ hand: 5, sheet: [count(5, { counted: on(-20) })] }), /more went out than the count and the bills put in\. Count it, or send the bill/);
  missing(shop({ hand: 5, pos: [order(-3, null, { po: "PO-9" })] }), /PO-9 of May 29 gives no quantity/);
  // a week of sales is a pace, over the days it has been sold, and it says so
  const week = row(shop({ hand: 5, from: -10 })); assert.ok(week.order_qty > 150, `${week.order_qty}`); assert.equal(week.open, null, "the same every day");
});
test("two counts are not one: on two days, or twice on one, it is asked", () => {
  const days = shop({ sheet: [count(100, { counted: on(-4) }), count(60)] }), twice = shop({ sheet: [count(100), count(60)] });
  assert.match(row(days).check.says, /Counted 100 on May 28 and 60 on May 29\. Only the later one is used/); assert.match(row(twice).check.says, /on 2 lines, 100 and 60\. They are added up/);
});
test("a pack of part of a unit gives a number the order takes", () => {
  for (const casePack of [1.1, 2.2, 2.5]) {
    const inputs = shop({ hand: 20, sheet: [count(20, { casePack })] }), n = row(inputs).order_qty;
    for (let have = 5; have < 60; have += 5) { const q = qty(shop({ sheet: [count(have, { casePack })] })); assert.equal(q, Number(q.toFixed(3)), `${have} on hand, packs of ${casePack}`); }
    assert.match(paperworkAnswer(inputs, { do: "make", doc: "purchase_order", mode: "week", orders: [{ supplier: "norden", po: "PO-1", lines: [{ key: "a-1", qty: String(n), each: "2", on_order: "0", worked: String(n) }] }] }, { seat: owner, day: on(0), mayPrint }).said ?? "", /Made: 1/, `${casePack}`);
  }
});
test("a credit between money and goods is said as a guess, at 80% and at 45%", () => {
  const at = (share) => shop({ ...nothing(), hand: 10, bills: [bill(-2, 150), bill(-1, 150, { credit: true, unitCents: 200 * share, cents: -30000 * share })] }), said = (x) => { const b = see(x); return row(x)?.check?.says ?? b.watch.map((w) => w.says).join(" "); };
  for (const share of [0.8, 0.45]) assert.match(said(at(share)), new RegExp(`is ${share * 100}% of what they cost, so it may be goods sent back or only money`));
});
test("Today's first line counts who is behind as the cards under it do", async () => {
  const { ownerView } = await import("./owner.js"), inputs = payers(5), v = ownerView({ inputs: { ...inputs, setup: { ...inputs.setup, steps: { opened_at: "2026-01-01T00:00:00Z" } }, received: {} }, owner: { name: "Sam" }, now: new Date(`${on(0)}T15:00:00Z`) });
  const all = gapsOf({ inputs, today: on(0), all: true }).filter((g) => g.kind === "unpaid"), worth = Math.round(all.reduce((t, g) => t + g.worth, 0)).toLocaleString("en-US");
  assert.equal(all.length, 5); assert.ok(v.line.includes(`5 customers have $${worth} past due`), v.line);
});
test("a season the numbers leave out is said once on the card, and an item left off for it is named", () => {
  assert.match(card(shop({ hand: 60 })), /Your sales start on Feb 9, too short a time to show last year's same weeks/);
  const year = shop({ hand: 420 });
  for (let d = -480; d < -112; d++) if (workday(d)) year.rows.push(sale(d, d >= -364 && d < -322 ? 40 : 10));
  assert.equal(row(year), null); assert.match(card(year), /Hex nuts is not ordered, but check it\. Last year it sold [\d.]+ times as much in the 6 weeks after this/);
});
test("sales over 14 days old give no quantity anywhere: what looked low stays in view, and the file's age and what to send are said once", async () => {
  const at = (day) => shop({ hand: 5, today: day }), fresh = at(11), old = at(12), b = see(old);
  assert.equal(see(fresh).daysOld, 14); assert.equal(see(fresh).state, "orders"); assert.ok(qty(fresh) > 0);
  assert.equal(b.daysOld, 15); assert.equal(b.state, "old"); assert.equal(b.lasts, false);
  assert.deepEqual(b.suppliers.flatMap((g) => g.rows).map((r) => [r.key, r.order_qty, r.on_hand, r.had]), [["a-1", null, null, { qty: 5, day: on(-3) }]]);
  const came = { ...old, bills: [...old.bills, bill(1, 3)] }; assert.match(plain(screen(came)), /5 on hand on May 29/, "what came later was not there that day");
  const html = screen(old), says = "Your newest sales are 15 days old, too old to order from. Send your sales since May 29";
  assert.match(html, /name="qty"[^>]*value=""/); assert.doesNotMatch(html, /data-pw-tick[^>]*aria-label="Order Hex nuts"[^>]* checked/); assert.equal(plain(html).split(says).length, 2); assert.match(plain(html), /Hex nuts.*5 on hand on May 29/);
  assert.match(card(old), new RegExp(says)); assert.match(buyingCard(buyingFor(old, owner), { files: ".csv" }), /data-upload/); assert.doesNotMatch(card(old), /lasts|to check|to order this week/i);
  // every other list, the maps, the worker's card and the owner's own AI
  const one = screen(old, { thing: "item", key: "a-1", batch: "purchase_order" }); assert.match(one, /name="qty"[^>]*value=""/); assert.doesNotMatch(plain(one), /Days left|no stock count/); assert.equal(plain(one).split("15 days old").length, 2);
  assert.equal(ontologyOf(old).get("stock", "a-1").order_qty, null);
  const { stockView } = await import("./owner_stock.js"), v = stockView({ inputs: old }); assert.equal(v.state, "old"); assert.deepEqual(v.items, [{ what: "Hex nuts" }]); assert.equal(v.orders, undefined);
  const s = stockOf(old, { asOf: on(-3) }); assert.deepEqual(s.drafts, []); assert.ok(s.products.every((p) => p.orderQty == null)); assert.match(s.low[0].move, /Send your sales since May 29/);
});
test("a doubt that would not change the order is not on its line, and one seldom so is in how the number was worked out, as every line has", () => {
  const twice = sale(-10, 2, { invoice: "I77" }), small = row(shop({ sales: [twice, { ...twice, line: ++line }] })); assert.equal(small.check, null); assert.equal(small.open, null);
  const inputs = shop({ sheet: [count(170, { counted: on(-6) })], sales: [sale(-4, 60, { who: "Oxbow" }), sale(-3, 60, { who: "Oxbow" })] }), r = row(inputs); assert.equal(r.check, null);
  assert.match(screen(inputs), /<details class="by-how"><summary>How it was worked out<\/summary><p>Sells about [^<]* 60 to /); assert.match(card(inputs), /None has to be checked\. What could move one of them a little is under How it was worked out\./); assert.doesNotMatch(card(inputs), /in doubt/);
  assert.equal(row(shop()).open, null, "nothing known of, nothing said");
});
test("a new item whose one sale has a credit that may be only money is asked about, not left out as selling nothing", () => {
  const one = sale(-11, 42), inputs = shop({ sales: [{ ...one, code: "N-1", what: "Wing nuts" }, { ...one, line: ++line, invoice: "C1", code: "N-1", what: "Wing nuts", qty: -42, unitCents: 100, cents: -4200 }], bills: [bill(-12, 50, { code: "N-1", what: "Wing nuts" })], sheet: [count(60), count(40, { code: "N-1", what: "Wing nuts" })] });
  const b = see(inputs); assert.match([...b.watch, ...b.ask].find((x) => x.key === "n-1")?.says ?? "", /A credit to .* is for less than 42 cost them/);
});
test("an order dated years ahead by mistake leaves too few to tell how often they are ordered from, and their lines say so", () => {
  const base = shop({ ...nothing(), hand: 5 }), two = base.pos.filter((p) => p.received).slice(-2), r = row({ ...base, sheet: [count(5, { quotedLead: 10 })], pos: [...two, order(340, 150, { po: "PO-1225", code: "B-9", what: "Washers" })] });
  assert.equal(r.check.id, "astray"); assert.match(r.check.says, /PO-1225 is dated May 7, 2027, so how often you order from them is worked out without it/);
  // with plenty of others it moves nothing: the line is quiet, and the order is named once below
  const many = row({ ...base, pos: [...base.pos, order(340, 150, { po: "PO-1225", code: "B-9", what: "Washers" })] }); assert.equal(many.check, null); assert.equal(many.open, null);
});
test("a supplier who bills once a month, or several deliveries at a time, is asked what is on its way where no orders are kept, and then has a number", () => {
  const lead = [count(5, { quotedLead: 10 })], at = (bills, said = {}) => ({ ...shop({ hand: 5, today: 8, ...said }), sheet: lead, pos: null, bills });
  const days = ["2026-01-12", "2026-02-12", "2026-03-12", "2026-04-13", "2026-05-12"], when = (iso, more) => bill(0, 150, { when: iso, ...more });
  const several = ["2026-02-03", "2026-03-20", "2026-04-08", "2026-05-15"].flatMap((d, i) => [when(d, { bill: `M${i}`, qty: 60 }), when(d, { bill: `M${i}`, qty: 90 })]);
  for (const bills of [days.map((d) => when(d)), several, ["2026-01-05", "2026-02-19", "2026-03-10", "2026-04-28"].map((d) => when(d))]) {
    const b = see(at(bills)), r = b.suppliers[0].rows.find((x) => x.key === "a-1"); assert.equal(r.order_qty, null); assert.equal(r.missing.id, "way"); assert.equal(r.on_order, null, "never On order 0 from no answer");
    // what came since the count and is on no bill yet is asked with it, so once it is said nothing of theirs is missing
    assert.match(plain(screen(at(bills))), /Is anything from Norden already on its way, or here since your count and not billed yet\?/);
    const told = row(at(bills, nothing(on(8)))); assert.ok(told.order_qty > 0); assert.equal(told.on_order, 0); assert.doesNotMatch(told.check?.says ?? "", /nothing that came since/);
  }
});
test("two overdue orders of one item are one line with one button, and several lines dated ahead are said in one sentence", () => {
  const late = [order(-60, 400, { po: "PO-1" }), order(-50, 300, { po: "PO-2" })], text = plain(screen(shop({ hand: 5, pos: late })));
  assert.equal(text.split("Order again").length, 2); assert.match(text, /400 on PO-1 \(ordered Apr 2\) and 300 on PO-2 \(ordered Apr 12\), from Norden/);
  const ahead = plain(screen(shop({ bills: [bill(300, 50)], pos: [order(300, 50)] }))); assert.match(ahead, /2 lines are dated on days still to come, so they are not counted, and how long those suppliers take is worked out without them: a bill from Norden/); assert.doesNotMatch(ahead, /That day is still to come/);
});
