/**
 * What an owner spends money on, right to the item (docs/build/DOCUMENTS.md, "What came and what is still to come"). Each test
 * is one way a number was wrong and looked certain, found on 2026-12-22 by someone who tried to break it, in the shop they
 * used: 10 hex nuts every weekday, a supplier who takes 10 days, invoices and the count to Friday May 29, today a Monday.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { productSales } from "./stock.js";
import { buyingOf } from "./buying.js";
import { buyingCard } from "./buying_card.js";
import { gapsCard } from "./gaps_card.js";
import { gapsOf, handleGap, HANDLED } from "./map_gaps.js";
import { oddRows, rightAnswer } from "./odd.js";
import { ontologyOf } from "./ontology.js";
import { seatOf } from "./access.js";
import { buyingFor, paperScreen, paperworkAnswer } from "./owner_paperwork.js";
import { mapFor, mayPrint } from "./owner_business.js";
import { withMade } from "./made_orders.js";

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
const row = (inputs, key = "a-1") => see(inputs).suppliers.flatMap((g) => g.rows).find((r) => r.key === key) ?? null;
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
  const none = qty(shop({ hand: 0, bills: [bill(-2, 60)] })), both = (n, m) => shop({ hand: 0, pos: [order(-13, n)], bills: [bill(-2, m)] });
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
test("3. a new item is paced over the time it has been sold, and is one to check; so is one that came back, and one with a season", () => {
  const fresh = shop({ from: -21, hand: 60 }), r = row(fresh);
  assert.ok(r && r.order_qty > 100 && r.order_qty < 250, `about what 50 a week needs, not ${r?.order_qty}`);
  assert.match(r.check.says, /New: only 2 weeks of sales\.|New: only 3 weeks of sales\./);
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
  assert.ok(row(shop({ sheet, sales: [sold] }), "n-1").order_qty > 0);
  assert.match(see(shop({ sheet, sales: [sold, back] })).watch.map((w) => `${w.item} ${w.says}`).join(" "), /Rivets.*If it was only money/);
  assert.equal(see(shop({ sheet, sales: [sold, { ...back, unitCents: 500, cents: -8500 }] })).watch.length, 0, "all of it came back at the price it was sold at");
});
test("4. a bill there twice is one delivery until the owner says otherwise, and goods sent back are off the shelf", () => {
  const once = shop({ hand: 20, bills: [bill(-2, 60, { bill: "N-7" })] }), twice = { ...once, bills: [...once.bills, { ...once.bills.at(-1), when: on(-1), line: ++line }] };
  assert.equal(qty(twice), qty(once)); assert.ok(ids(twice).includes("twice")); assert.ok(!ids(once).includes("twice"));
  const ont = ontologyOf(twice), [asked] = oddRows(ont), { setup } = rightAnswer(ont, twice.setup, asked.key), right = { ...twice, setup };
  assert.equal(qty(right), qty(once) - 60); assert.ok(!ids(right).includes("twice"));
  const same = { ...once, bills: [...once.bills, { ...once.bills.at(-1), line: ++line }] };
  assert.equal(qty(same), qty(once) - 60); assert.match(row(same).check.says, /60 is on their bill N-7 of May 30 twice\. Both are counted/);
  const back = (more) => shop({ hand: 10, bills: [bill(-2, 150), bill(-1, 150, { cents: -30000, credit: true, ...more })] });
  assert.equal(row(back({})).on_hand, 10, "all 150 went back"); assert.equal(row(back({ qty: -150 })).on_hand, 10);
  assert.equal(see(back({ unitCents: 10, cents: -1500 })).suppliers.length ? row(back({ unitCents: 10, cents: -1500 })).on_hand : 160, 160, "a price put right brings nothing back");
  const unsure = back({ unitCents: 130, cents: -19500 });
  assert.ok(ids(unsure).includes("credit"));
});
test("5. a date in the future is not today, moves nothing, and the owner is told which line has it", () => {
  const good = shop({ hand: 20 }), bad = { ...good, rows: [...good.rows, sale(365, 10, { line: 77 })] };
  assert.equal(qty(bad), qty(good)); assert.match(card(bad), /An invoice to .* is dated June 1, 2027, line 77 of its file\. That day is still to come/);
  const later = { ...good, bills: [...good.bills, bill(300, 500, { line: 78 })], pos: [...good.pos, order(300, 500, { line: 79 })] };
  assert.equal(qty(later), qty(good)); assert.match(plain(screen(later)), /A bill from Norden for Hex nuts is dated .* line 78.*A purchase order from Norden for Hex nuts is dated .* line 79/);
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
  const few = shop({ sheet: [count(0)], pos: [order(-3, 5)] });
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
test("12. what is left off the gaps is said as it is, and an order's days are counted to today", () => {
  const html = plain(gapsCard(gapsOf({ inputs: payers(3) }), { more: 4 }));
  assert.doesNotMatch(html, /smaller/); assert.match(html, /4 more are not shown: only the 3 heaviest of a kind are, and up to 12 in all/);
  const lost = shop({ today: 10, pos: [...[190, 160, 130, 100, 80].map((d) => order(-d, 5, { code: "B-9", what: "Washers", received: on(-d + 10) })), order(-45, 60, { po: "PO-55" })] });
  const g = gapsOf({ inputs: lost }).find((x) => x.kind === "not_arrived");
  assert.match(g.says, /^Ordered Apr 17, 55 days ago\./);
});
test("an order made here is never said to be on its way when nobody has said it was sent", () => {
  const inputs = shop({ hand: 20 }), r = row(inputs), made = paperworkAnswer(inputs, { do: "make", doc: "purchase_order", orders: [{ supplier: "norden", po: "PO-1", lines: [{ key: "a-1", qty: String(r.order_qty), each: "2", on_order: "0" }] }] }, { seat: owner, day: on(0), mayPrint });
  assert.doesNotMatch(plain(screen(withMade({ ...inputs, setup: made.setup }))), /On its way\./);
});
