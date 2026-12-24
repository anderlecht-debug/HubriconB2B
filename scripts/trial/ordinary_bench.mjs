/**
 * This week's orders (lib/buying.js) in ordinary shops, against the bar they were given on 2026-12-23 (docs/build/PROVING.md).
 * scripts/trial/counts_bench.mjs fills its shops with everything that goes wrong in real files. These are the other kind: a
 * shelf that is filled when it runs low and never holds fewer than none, sales, bills, orders and a count written from it,
 * and the ways shops really write how they buy: by the unit they sell, by the case with the case written in the unit, in
 * the name, in a column of its own or nowhere, pairs billed by the dozen, a sack of a material, kilos against pounds. And
 * what ordinary shops do: customers send some back, a delivery comes in two parts, an order is placed by phone and is on no
 * file, a supplier bills once a month or days late, a case changes size, some is wasted, a supplier has a smallest order, an
 * item has its season, a count is weeks old, and one in twenty of its lines is simply wrong. All of it is invented.
 *
 *   node scripts/trial/ordinary_bench.mjs [--shops 1000] [--from 1]      the four parts of the bar, at first sight
 *   node scripts/trial/ordinary_bench.mjs --said 0                        the owner said what is on its way today, and what the count is in
 *   node scripts/trial/ordinary_bench.mjs --said 7                        they said it 7 days ago, truly, and nothing since
 *   node scripts/trial/ordinary_bench.mjs --boxes                         they have also said how many are in one, wherever that was asked
 *   node scripts/trial/ordinary_bench.mjs --shop 12                       one shop: what is right and what is said
 *
 * A stopper is an amount with no mark that is at least twice or at most half of what is right, and more than $250 off or out
 * before the next order comes; an item left off with nothing said is one too. A line that waits for an answer is neither a
 * stopper nor a mark: it is counted as asked. The bar: stoppers in no more than 1 shop of 100; no ordinary situation that
 * gives one every time; no more than 1 right line in 20 with a mark on it; and where orders are kept no more than 1 line in
 * 10 waiting, where none are at most one question a supplier and one for the count, and 1 line in 10 waiting after them.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { seatOf } from "../../lib/access.js";
import { buyingOf } from "../../lib/buying.js";
import { ontologyOf } from "../../lib/ontology.js";
import { mapFor } from "../../lib/owner_business.js";
import { readAnyFile } from "../../lib/owner_route.js";
import { rightOrder } from "./counts_bench.mjs";
import { AMOUNTS } from "../../lib/order_amounts.js";

// what is held here is the amounts to order, which are off until they are switched on
AMOUNTS.on = true;

const here = fileURLToPath(import.meta.url), DAY = 864e5, END = Date.parse("2026-10-16T00:00:00Z");
/** Days are numbers from the last invoice's: 0 is Friday October 16, 2026. */
const iso = (d) => new Date(END + d * DAY).toISOString().slice(0, 10), weekday = (d) => ![0, 6].includes(new Date(END + d * DAY).getUTCDay()), sum = (xs) => xs.reduce((a, b) => a + b, 0);
const HEAD = { rows: ["Customer", "Invoice Date", "Invoice No", "Product Code", "Product", "Qty", "Unit Price", "Amount", "U/M"], bills: ["Supplier", "Bill Date", "Bill No", "Product Code", "Product", "Qty", "Unit Cost", "Amount", "U/M"], sheet: ["Product Code", "Product", "Supplier", "On Hand", "Count Date", "Case Pack", "Min Order", "Lead Days"], pos: ["PO No", "Supplier", "Product Code", "Product", "Qty", "Order Date", "Received Date", "U/M"] };
const csv = (head, rows) => [head, ...rows].map((r) => r.map((x) => (x == null ? "" : /[",]/.test(String(x)) ? `"${String(x).replace(/"/g, '""')}"` : x)).join(",")).join("\n");

/** name, sold: what it is sold and counted in, by: the word it is bought by, n: how many sold ones that is, cost of one, price over cost, size of a usual sale, how a bill may write it, and for a material how much goes into each thing made. */
const T = (name, sold, by, n, cost, times, size, ways = [], per = 0) => ({ name, sold, by, n, cost, times, size, ways, per });
export const TRADES = {
  garden: [T("Potting mix 40qt", "EA", "EA", 1, 7.4, 1.5, 9), T("Seed packet basil", "EA", "BX", 50, 0.6, 2.4, 30, ["BX/50", "50/BX"]), T("Jute twine", "RL", "CS", 24, 1.9, 1.8, 10, ["CS/24", "24 RL/CS"]), T("Hand trowel", "EA", "EA", 1, 4.6, 1.8, 6)],
  shoes: [T("Cork insole", "PR", "DZ", 12, 3.1, 1.9, 9, ["DZ", "DZPR"]), T("Heel tip", "PR", "DZ", 6, 0.9, 2.2, 14, ["DZ"]), T("Waxed lace 36in", "PR", "GR", 144, 0.32, 2.5, 40, ["GR"]), T("Shoe polish black", "EA", "EA", 1, 2.7, 1.9, 7)],
  brewery: [T("Pale malt", "LB", "BAG", 55, 0.62, 0, 40, ["55 LB BAG", "BG/55"], 9), T("Cascade hops", "LB", "KG", 2.20462, 9.5, 0, 6, ["KG"], 0.4), T("Growler 64oz", "EA", "CS", 12, 2.2, 1.8, 12, ["CS/12", "12/CS"]), T("Tap handle", "EA", "EA", 1, 11, 1.6, 3)],
  tableware: [T("Dinner plate white", "DZ", "CS", 3, 26, 1.5, 3, ["3 DZ/CS", "CS/3"]), T("Steak knife", "DZ", "CS", 12, 14, 1.7, 2, ["12 DZ/CS", "CS/12"]), T("Water glass 10oz", "EA", "CS", 36, 1.3, 1.8, 24, ["CS/36", "36/CS"]), T("Serving tongs", "EA", "EA", 1, 3.8, 1.7, 5)],
  wine: [T("House red", "CS", "CS", 1, 62, 1.35, 3), T("House white", "CS", "CS", 1, 58, 1.35, 3), T("Corkscrew", "EA", "BX", 10, 4.1, 1.8, 6, ["BX/10", "10 CT"]), T("Tonic water 200ml", "EA", "CS", 24, 0.85, 1.7, 30, ["CS/24"])],
  candles: [T("Soy wax flake", "LB", "PAIL", 45, 1.9, 0, 30, ["45 LB PAIL", "PAIL/45"], 0.6), T("Cotton wick", "EA", "BAG", 100, 0.07, 2.6, 60, ["100/BAG"]), T("Candle tin 8oz", "EA", "CS", 72, 0.74, 2, 36, ["CS/72", "72/CS"]), T("Gift box small", "EA", "EA", 1, 1.1, 1.8, 18)],
  workwear: [T("Leather work glove", "PR", "DZ", 12, 6.2, 1.7, 7, ["DZ", "DZ PR"]), T("Ear plug", "PR", "BX", 200, 0.11, 2.4, 90, ["200 PR/BX", "BX/200"]), T("Hi-vis vest", "EA", "EA", 1, 5.4, 1.7, 8), T("Knee pad", "PR", "CS", 6, 8.8, 1.7, 4, ["CS/6", "6 PR/CS"])],
  repair: [T("Brake cable", "EA", "EA", 1, 3.3, 1.9, 9), T("Inner tube 26in", "EA", "BX", 10, 2.9, 1.9, 11, ["BX/10", "10/BX"]), T("Chain link pin", "EA", "PK", 2, 1.6, 2, 8, ["PK/2"]), T("Bearing grease", "EA", "CS", 4, 6.5, 1.6, 4, ["CS/4", "4/CS"])],
};
const SUPPLIERS = ["ALDER WHOLESALE", "BRIAR SUPPLY", "CORMORANT TRADE"], WHO = ["Fen Stores", "Gull Works", "Heron House", "Ibis Market"];
/** What an ordinary item does now and then, one of them at a time, beside the ways it is bought. */
export const HABITS = ["customers send some back", "a delivery in two parts", "the case changed size", "bought by the case and singly", "some is wasted", "some sent back to the supplier", "counted in cases", "a smallest order", "a season"];
/** What a column of how many are in one is called. */
const COLUMNS = ["Pack Size", "Pack", "Case Pack", "Case Qty", "Qty Per", "Pk Qty", "Qty/Case", "Pack Qty", "Units Per Case"];
/** What can be asked of a shop, for one ordinary situation at a time. */
export const SITUATIONS = ["bought by the unit it is sold in", "a case written in the unit", "a case written in the name", "a case, its size nowhere", "nothing says how it is billed", "pairs billed by the dozen", "a material by the bag", "kilos against pounds", "sold by the case, counted in single ones", "bill dated after the last sale", "no purchase orders", "bills come days late", "new item", "sells more lately", "one large lot", "another supplier now",
  "a case in a column of its own", ...HABITS, "billed once a month", "some orders by phone", "an old count", "a wrong count"];

function random(seed) { let a = (seed * 2246822519 + 7) >>> 0; const u = () => { a = (a + 0x9E3779B9) >>> 0; let t = Math.imul(a ^ (a >>> 16), 0x21f0aaad); t = Math.imul(t ^ (t >>> 15), 0x735a2d97); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; }; for (let i = 0; i < 7; i++) u(); return { u, int: (lo, hi) => lo + Math.floor(u() * (hi - lo + 1)), one: (xs) => xs[Math.floor(u() * xs.length)], yes: (p) => u() < p }; }

/** One ordinary shop: what really happened day by day, and the four files its owner keeps of it. */
export function ordinaryShop(seed, { said = null, boxes = [] } = {}) {
  const r = random(seed), { u, int, one, yes } = r, trade = one(Object.keys(TRADES)), start = -int(140, 260), today = one([0, 0, 1, 2, 3]), hasPos = yes(0.75), says = yes(0.6), marks = one([1, 1, 0.8, 0]), phone = hasPos && yes(0.12) ? 0.15 : 0, old = yes(0.1), column = one(COLUMNS);
  const suppliers = SUPPLIERS.slice(0, int(1, 3)).map((name) => ({ name, lead: int(2, 13), every: one([7, 7, 14, 14, 21, 28]), first: int(0, 6), late: yes(0.15) ? int(3, 14) : 0, monthly: yes(0.06), orders: [], bills: "at once" })), files = { rows: [], bills: [], sheet: [], pos: [] };
  let number = 2000;
  // they order from each on one day of the week, and not on a weekend
  for (const x of suppliers) while (!weekday(start + x.first)) x.first++;
  const items = TRADES[trade].map((t, i) => {
    const cost = t.cost * (0.85 + 0.3 * u()), pack = t.n !== 1 && yes(0.75), how = !pack ? "unit" : one(["U/M", "U/M", "name", "column", "word", "nothing"]), s = one(suppliers);
    const item = { ...t, code: `${t.name.slice(0, 2).toUpperCase()}${10 + i}`, what: t.name, cost, holds: pack ? t.n : 1, how, way: one(t.ways.length ? t.ways : [""]), supplier: s, often: 0.45 + 0.5 * u(), each: Math.max(1, Math.round(t.size * (0.6 + 0.8 * u()))), use: t.per || 1, sales: [], came: [], placed: [], coming: [], road: [], tags: new Set() };
    // pairs by the dozen: the case is a unit word whose size is known by both units, never written
    if (how === "name" && !/\d/.test(item.way)) item.how = "word"; if (how === "word" && t.ways.some((w) => w === t.by || /PR$/.test(w))) item.how = "U/M", item.way = one(t.ways.filter((w) => !/\d/.test(w)));
    if (item.how === "column" && /^(DZ|GR|KG)$/.test(t.by)) item.how = "U/M", item.way = one(t.ways.filter((w) => !/\d/.test(w)));
    if (item.how === "U/M" && /^\d/.test(item.way)) item.way = `${t.by}/${t.n}`;
    if (yes(0.06)) { item.launch = -int(20, 80); item.tags.add("new item"); } else if (yes(0.06)) { item.more = [-int(20, 60), 1.6 + 1.4 * u()]; item.tags.add("sells more lately"); }
    if (!item.launch && suppliers.length > 1 && yes(0.05)) { item.was = one(suppliers.filter((x) => x !== s)); item.since = -int(15, 60); item.tags.add("another supplier now"); }
    if (yes(0.05)) { item.big = -int(40, 120); item.tags.add("one large lot"); }
    item.tags.add(!pack ? (says ? "bought by the unit it is sold in" : "nothing says how it is billed") : item.by === "KG" ? "kilos against pounds" : t.sold === "PR" && /^(DZ|GR)/.test(t.by) ? "pairs billed by the dozen" : { "U/M": "a case written in the unit", name: "a case written in the name", column: "a case in a column of its own", word: "a case, its size nowhere", nothing: "nothing says how it is billed" }[item.how]);
    if (t.per) item.tags.add("a material by the bag"); if (s.late) item.tags.add("bills come days late"); if (!hasPos) item.tags.add("no purchase orders"); if (s.monthly) item.tags.add("billed once a month"); if (phone) item.tags.add("some orders by phone"); if (old) item.tags.add("an old count");
    const habit = yes(0.42) ? one(HABITS) : null, cased = /case|counted/.test(habit ?? "");
    if (habit && !(cased && (item.holds < 4 || /^(DZ|GR|KG)$/.test(t.by))) && !(habit === "counted in cases" && t.per)) {
      item.habit = habit; item.tags.add(habit);
      if (habit === "the case changed size") { item.held = item.holds; item.holds = Math.max(2, Math.round(item.holds * one([0.5, 0.8, 1.25, 1.5, 2]))); item.turned = -int(20, 100); }
      if (habit === "a season") item.season_ = { deep: 0.25 + 0.3 * u(), peak: int(0, 364) };
    }
    return item;
  });
  const rate = (i, d) => (i.more && d >= i.more[0] ? i.more[1] : 1) * (i.season_ ? 1 + i.season_.deep * Math.cos((2 * Math.PI * (d - i.season_.peak)) / 365) : 1), pace = (i, d = 0) => i.often * i.each * i.use * (5 / 7) * rate(i, d), holds = (i, d) => (i.turned != null && d < i.turned ? i.held : i.holds), whole = (i, q, n = i.holds) => Math.max(1, Math.ceil(q / n - 1e-9)) * n, from = (i, d) => (i.was && d < i.since ? i.was : i.supplier);
  for (const i of items) { i.rate = (d) => rate(i, d); if (i.habit === "a smallest order") i.minOrder = whole(i, Math.max(i.holds, pace(i) * one([10, 20, 30]))); }
  const way = (i, n) => (i.held ? i.way.replace(String(i.n), String(n)) : i.way), unit = (i, n) => (i.how === "U/M" ? (n === 1 ? i.sold : way(i, n)) : n === 1 && i.holds > 1 && says ? i.sold : !says || i.how === "nothing" ? "" : i.holds === 1 && i.how === "unit" ? i.sold : i.by);
  const monthEnd = (d) => { const e = new Date(END + d * DAY); return Math.round((Date.UTC(e.getUTCFullYear(), e.getUTCMonth() + 1, 0) - END) / DAY); };
  const bill = (i, s, d, q, n, back = false) => { const on = back ? d : s.monthly ? monthEnd(d) : d + s.late; if (on > today) return false; files.bills.push([s.name, iso(on), `B${++number}`, i.code, i.how === "name" && n > 1 ? `${i.what} ${way(i, n)}` : i.what, +(q / n).toFixed(3), +(i.cost * n).toFixed(i.cost * n < 1 ? 4 : 2), (i.cost * q).toFixed(2), unit(i, n), i.how === "column" && n > 1 ? n : ""]); if (on > 0) i.tags.add("bill dated after the last sale"); return true; };
  const comes = (i, s, d, q, n = i.holds) => {
    i.shelf += q; i.came.push({ day: d, qty: q, by: s, billed: bill(i, s, d, q, n) });
    const some = i.habit === "some sent back to the supplier" && q / n >= 2 && yes(0.25) ? Math.max(1, Math.floor((q / n) * 0.2)) * n : 0;
    if (some && i.shelf >= some) { i.shelf -= some; i.came.push({ day: d, qty: -some, by: s, billed: bill(i, s, d, -some, n, true) }); }
  };
  const shelf = new Map(items.map((i) => [i, new Map()])), price = (i) => +(i.per ? i.cost * i.per * 2.4 + 3 : i.cost * i.times).toFixed(2);
  for (const i of items) i.shelf = i.launch ? 0 : Math.round(pace(i, start) * (from(i, start).lead + from(i, start).every + 5));
  for (let d = start; d <= today; d++) {
    for (const i of items) { for (const x of i.road.filter((x) => x.on === d)) comes(i, x.s, d, x.q, x.n); i.road = i.road.filter((x) => x.on > d); if (i.launch === d) comes(i, i.supplier, d, whole(i, pace(i, d) * 21)); }
    if (d <= 0 && weekday(d)) for (const i of items) if (d >= (i.launch ?? start) && yes(i.often)) {
      const q = Math.min(Math.max(1, Math.round(int(1, 2 * i.each - 1) * rate(i, d))), Math.floor(i.shelf / i.use + 1e-9)); if (q < 1) continue;
      i.shelf -= q * i.use; i.sales.push({ day: d, qty: q * i.use });
      files.rows.push([one(WHO), iso(d), `S${++number}`, i.per ? `K-${i.code}` : i.code, i.per ? `${i.what} batch` : i.what, q, price(i), (q * price(i)).toFixed(2), says ? (i.per ? "EA" : i.sold) : ""]);
      if (i.habit === "customers send some back" && yes(0.08) && d < 0) { const b = Math.max(1, q >> 1); i.shelf += b * i.use; i.sales.push({ day: d, qty: -b * i.use }); files.rows.push([WHO[0], iso(d), `C${++number}`, i.per ? `K-${i.code}` : i.code, i.per ? `${i.what} batch` : i.what, -b, price(i), (-b * price(i)).toFixed(2), says ? (i.per ? "EA" : i.sold) : ""]); }
    }
    if (weekday(d)) for (const i of items) if (i.habit === "some is wasted" && yes(0.3)) { const w = Math.min(i.shelf, Math.max(1, Math.round(pace(i, d) * 0.15))); if (w > 0) { i.shelf -= w; i.came.push({ day: d, qty: -w, by: null, billed: true, wasted: true }); } }
    for (const i of items) shelf.get(i).set(d, i.shelf);
    for (const s of suppliers) if (weekday(d) && (d - start - s.first) % s.every === 0 && d - start >= s.first) {
      const low = items.filter((i) => from(i, d) === s && d >= (i.launch ?? start) && i.shelf + sum(i.road.map((x) => x.q)) < pace(i, d) * (s.lead + s.every + 5)); if (!low.length) continue;
      const on = d + Math.max(1, s.lead + int(-1, 2)), po = `P${++number}`, marked = on <= today && yes(marks); s.orders.push({ day: d, received: marked ? on : null });
      const phoned = phone && yes(phone);
      for (const i of low) {
        const lot = i.big != null && d >= i.big ? (i.big = null, 5) : 1, n = i.habit === "bought by the case and singly" && i.holds > 1 && yes(0.35) ? 1 : holds(i, on), q = Math.max(i.minOrder ?? 0, whole(i, (pace(i, d) * (s.lead + 2 * s.every + 5) - i.shelf - sum(i.road.map((x) => x.q))) * lot, n));
        const some = i.habit === "a delivery in two parts" && q / n >= 2 && yes(0.4) ? Math.ceil((q / n) * 0.6) * n : q, rest = q - some, then = on + int(3, 8);
        for (const [q_, on_] of rest > 0 ? [[some, on], [rest, then]] : [[q, on]]) { const x = { s, q: q_, on: on_, n }; i.road.push(x); i.placed.push({ day: d, q: q_, on: on_, by: s, filed: hasPos && !phoned }); }
        const all = marked && (rest <= 0 || then <= today); if (!phoned) files.pos.push([po, s.name, i.code, i.what, +(q / n).toFixed(3), iso(d), all ? iso(rest > 0 ? then : on) : "", unit(i, n)]);
      }
    }
  }
  const counted = old ? -int(25, 45) : Math.min(today, -int(-1, 16)), single = trade === "wine" && yes(0.25);
  for (const i of items) {
    Object.assign(i, { counted, count: shelf.get(i).get(counted), coming: i.road.map((x) => x.q), at: Math.min(Math.max(0, counted), today), now: shelf.get(i).get(Math.min(Math.max(0, counted), today)), box: i.holds > 1 ? { n: i.holds } : null, last: i.supplier });
    const alone = single && i.sold === "CS"; if (alone) { i.tags.delete("bought by the unit it is sold in"); i.tags.add("sold by the case, counted in single ones"); }
    // one line in twenty of a count is simply wrong, and no file says so
    const off = yes(0.05) ? one([0.7, 0.8, 1.2, 1.3]) : 1; if (off !== 1) i.tags.add("a wrong count");
    const by = i.habit === "counted in cases" ? 1 / i.holds : alone ? 12 : 1; files.sheet.push([i.code, i.what, i.supplier.name, i.habit === "counted in cases" ? Math.round(i.count * off * by * 10) / 10 : +Math.round(i.count * by * off * 100) / 100, iso(counted), "", i.minOrder ? i.minOrder / i.holds : "", i.supplier.lead]);
  }
  files.rows.push([WHO[0], iso(0), `S${++number}`, "FRT", "Freight", 1, 18, "18.00", says ? "EA" : ""]);
  const cols = [0, 1, 2, 3, 4, 5, 6, 7, ...(files.bills.some((b) => b[8]) ? [8] : []), ...(files.bills.some((b) => b[9]) ? [9] : [])], heads = { ...HEAD, bills: cols.map((c) => [...HEAD.bills, column][c]) }; files.bills = files.bills.map((b) => cols.map((c) => b[c]));
  // what the owner said, truly, on the day they said it: what was on its way from each then that no order on file shows, and where none are kept what is here since the count and on no bill yet
  const day = said == null ? null : today - said;
  const coming = () => suppliers.map((s) => ({ supplier: s.name, day: iso(day), lines: items.flatMap((i) => { const q = sum(i.placed.filter((x) => x.by === s && !x.filed && x.day <= day && x.on > day).map((x) => x.q)) + sum(hasPos ? [] : i.came.filter((x) => x.by === s && x.qty > 0 && x.day > i.counted && x.day <= day && !x.billed).map((x) => x.qty)); return q > 0 ? [{ item: i.what, code: i.code, qty: q }] : []; }) }));
  const by = (i) => (i.sold === "CS" ? (single ? "singles" : "cases") : i.habit === "counted in cases" ? "cases" : "singles"), boxed = items.filter((i) => i.holds > 1 || i.sold === "CS"), ways = new Set(boxed.map(by)), count = { day: iso(day ?? today), in: ways.size > 1 ? "mixed" : [...ways][0] ?? "singles", items: boxed.map((i) => ({ item: i.what, code: i.code, in: by(i) })) };
  const setup = { business: "Invented Supply", ...(boxes.length ? { edits: boxes } : {}), entered: { material: items.filter((i) => i.per).map((i) => ({ made: `${i.what} batch`, item: i.what, qty_per: i.per })) }, ...(said != null ? { paperwork: { count, coming: coming() } } : {}) }, inputs = { bills: null, pos: null, sheet: null, setup, files: {}, today: iso(today) };
  for (const [k, rows] of Object.entries(files)) if (rows.length && (k !== "pos" || hasPos)) { const got = readAnyFile(csv(heads[k].slice(0, rows[0].length), rows)); if (!got.rows?.length) throw new Error(`${seed} ${k}: ${got.ask}`); inputs[k] = got.rows; }
  return { seed, trade, start, today, says, hasPos: hasPos && files.pos.length > 0, suppliers, items, inputs };
}

/** What is right of one item, in the unit it is sold in, from what its shelf really holds. Sold faster of late or in its season, it is right by the pace it sells at now. */
function truth(i, shop) {
  // what the shelf really holds today is what is right, whatever the count said
  const item = { ...i, counted: i.at, count: i.now, sales: i.more || i.season_ ? i.sales.map((x) => ({ ...x, qty: (x.qty * i.rate(0)) / i.rate(x.day) })) : i.sales };
  const t = rightOrder({ ...item, made: i.coming }, shop), up = (q) => Math.ceil(q / i.holds - 1e-9) * i.holds;
  return { ...t, box: up(t.qty), full: t.full == null ? null : up(Math.max(0, t.full - t.have)) };
}

const see = (shop) => { const whole = ontologyOf(shop.inputs), ont = mapFor(whole, seatOf({ role: "owner" })); return buyingOf(shop.inputs, { ont, whole, today: whole.day }); };
const mine = (i) => (x) => x.code === i.code || x.item === i.what || String(x.item).startsWith(`${i.what} `);

export function judge(shop, b = see(shop)) {
  const rows = b.suppliers.flatMap((g) => g.rows);
  return shop.items.map((i) => {
    const is = mine(i), row = rows.find(is) ?? null, ask = b.ask.find(is) ?? row?.missing ?? null, got = ask ? null : row?.order_qty ?? 0;
    const named = [b.out, b.watch, b.late].some((xs) => xs.some(is)) || (b.adrift ?? []).some((x) => x.item === i.what) || (b.noLead ?? []).some((x) => x.supplier === i.supplier.name || i.placed.some((o) => o.by.name === x.supplier));
    const wrong = (t) => {
      if (got == null) return null;
      // a day early or late at the point where it is ordered is no wrong order: it is held to what an order now would be
      const edge = t.low > 0 && Math.abs(t.have - t.low) <= 0.15 * t.low && (got > 0) !== (t.qty > 0); if (edge && !got) return { stop: false };
      const lo = edge ? t.full : Math.min(t.qty, t.box), hi = edge ? t.full : Math.max(t.qty, t.box), big = got > 0 && got >= 2 * hi, small = lo > 0 && got <= lo / 2, off = (big ? got - hi : small ? lo - got : 0) * i.cost, dry = small && t.have + got < t.pace * (t.lead + 7);
      return { stop: (big && off > 250) || (small && (off > 250 || dry)), off };
    };
    const t = truth(i, shop), a = wrong(t);
    return { seed: shop.seed, item: i.what, tags: [...i.tags], got, right: t.qty, box: t.box, row, line: got > 0, check: Boolean(row?.check), open: Boolean(row?.open), named, ask: ask ? { id: ask.id, says: ask.says } : null, says: row?.check?.says ?? row?.open?.says ?? null, id: row?.check?.id ?? null, stop: Boolean(a?.stop), off: Math.round(a?.off ?? 0),
      ok: got > 0 && Math.min(Math.abs(got - t.qty), Math.abs(got - t.box)) <= 0.1 * Math.max(got, t.qty) };
  });
}

/** The shop once its owner has also said how many are in one, wherever that was asked. */
export function boxesSaid(seed, opts) {
  let shop = ordinaryShop(seed, opts); const boxes = [];
  for (let k = 0; k < 3; k++) {
    let put = 0;
    for (const x of see(shop).ask.filter((x) => x.id === "unit")) {
      const i = shop.items.find((i) => mine(i)(x)); if (!i) continue;
      boxes.push({ kind: "item", key: x.key, property: "box_of", value: i.tags.has("sold by the case, counted in single ones") ? 12 : i.holds, day: iso(shop.today), ...(boxes.some((e) => e.key === x.key) ? { again: true } : {}) }); put++;
    }
    if (!put) break;
    shop = ordinaryShop(seed, { ...opts, boxes });
  }
  return shop;
}

/** said: how many days ago the owner said what is on its way and what the count is in, or null where they said nothing. */
export function run({ shops = 1000, from = 1, said = null, boxes = false } = {}) {
  const none = () => ({ shops: 0, items: 0, lines: 0, waits: 0, ways: 0, sheets: 0, boxes: 0, over: 0, suppliers: 0, right: 0, marked: 0, stop: [], left: [] });
  const t = { shops: 0, kept: none(), unkept: none(), open: 0, asks: {}, ids: {}, own: 0, ownAsk: 0, by: Object.fromEntries(SITUATIONS.map((s) => [s, { items: 0, lines: 0, asked: 0, marked: 0, stop: 0, left: 0 }])) };
  for (let seed = from; seed < from + shops; seed++) {
    const shop = boxes ? boxesSaid(seed, { said }) : ordinaryShop(seed, { said }), b = see(shop), g = shop.hasPos ? t.kept : t.unkept; t.shops++; g.shops++;
    const ways = new Set(b.ask.filter((x) => x.id === "way").map((x) => x.supplier)).size, sheet = b.ask.some((x) => x.id === "shelf_unit") ? 1 : 0, who = new Set(shop.items.map((i) => i.supplier)).size;
    g.ways += ways; g.sheets += sheet; g.boxes += b.ask.filter((x) => x.id === "unit").length; g.suppliers += who; if (ways + sheet > who + 1) g.over++;
    for (const x of judge(shop, b)) {
      g.items++; const silent = x.stop && !x.check, left = x.got === 0 && x.stop && !x.named;
      if (x.ask) { g.waits++; t.asks[x.ask.id] = (t.asks[x.ask.id] ?? 0) + 1; }
      if (x.tags.includes("bought by the unit it is sold in")) { t.own++; if (x.ask?.id === "unit") t.ownAsk++; }
      if (x.line) { g.lines++; if (x.open) t.open++; if (silent) g.stop.push(x); }
      if (x.ok) { g.right++; if (x.check) { g.marked++; t.ids[x.id] = (t.ids[x.id] ?? 0) + 1; } }
      if (left) g.left.push(x);
      for (const s of x.tags) { const y = t.by[s]; if (!y) continue; y.items++; if (x.ask) y.asked++; if (left) y.left++; if (x.line) { y.lines++; if (x.check) y.marked++; if (silent) y.stop++; } }
    }
  }
  for (const g of [t.kept, t.unkept]) { g.stopShops = new Set([...g.stop, ...g.left].map((x) => x.seed)).size; g.waiting = g.waits / Math.max(1, g.waits + g.lines); }
  t.stopShops = t.kept.stopShops + t.unkept.stopShops; t.right = t.kept.right + t.unkept.right; t.marked = t.kept.marked + t.unkept.marked;
  return t;
}

if (process.argv[1] === here) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : Number(process.argv[i + 1]); }, pct = (a, b) => `${((100 * a) / Math.max(1, b)).toFixed(1)}%`, one = arg("--shop", null), said = arg("--said", null), boxes = process.argv.includes("--boxes");
  if (one != null) {
    const s = boxes ? boxesSaid(one, { said }) : ordinaryShop(one, { said }); console.log(`Shop ${one}, ${s.trade}: today ${iso(s.today)}, counted ${iso(s.items[0].counted)}${s.hasPos ? "" : ", no purchase orders"}${s.says ? "" : ", no units"}`);
    for (const x of judge(s)) console.log(`${x.item}: right ${x.right}, said ${x.got ?? "asks"}${x.stop && !x.check ? " STOPPER" : ""} [${x.tags.join(", ")}] ${x.ask?.says ?? x.says ?? ""}`);
  } else {
    const t = run({ shops: arg("--shops", 1000), from: arg("--from", 1), said, boxes }), both = [["with orders kept", t.kept], ["with none kept  ", t.unkept]], eg = (xs) => xs.slice(0, 14).map((x) => `${x.seed} ${x.item} ${x.right}/${x.got} $${x.off} [${x.tags.slice(1).join(", ")}]`).join("; ");
    // of every time it was low: an amount, a question, or left off with nothing said
    const worst = Object.entries(t.by).filter(([, x]) => x.lines + x.left + x.asked >= 5).map(([s, x]) => [s, (x.stop + x.left) / (x.lines + x.left + x.asked)]).sort((a, b) => b[1] - a[1])[0];
    console.log(`${path.basename(here)}: ${t.shops} ordinary shops, ${t.kept.items + t.unkept.items} items${said == null ? ", at first sight" : `, the owner said what is on its way and what the count is in ${said ? `${said} days ago` : "today"}`}${boxes ? ", and how many are in one" : ""}`);
    console.log(`  1. shops with a stopper                    ${t.stopShops}  ${pct(t.stopShops, t.shops)}   (at most 1%)`);
    for (const [k, g] of both) console.log(`       ${k}  ${g.stopShops} of ${g.shops}, ${pct(g.stopShops, g.shops)}: ${g.stop.length} amounts, and ${g.left.length} left off with nothing said`);
    console.log(`  2. the situation that gives one most often ${worst?.[0]}, ${pct(worst?.[1] ?? 0, 1)} of its lines   (never every time)`);
    console.log(`  3. right lines with a mark on them         ${t.marked} of ${t.right}  ${pct(t.marked, t.right)}   (at most 5%)   ${JSON.stringify(t.ids)}`);
    for (const [k, g] of both) console.log(`  4. ${k} ${g.waits} of ${g.waits + g.lines} lines wait for an answer, ${pct(g.waiting, 1)} (at most 10%), which is ${pct(g.waits, g.items)} of all items. Questions a shop: ${(g.ways / Math.max(1, g.shops)).toFixed(2)} on what is on its way for ${(g.suppliers / Math.max(1, g.shops)).toFixed(2)} suppliers, ${(g.sheets / Math.max(1, g.shops)).toFixed(2)} on the count, ${(g.boxes / Math.max(1, g.shops)).toFixed(2)} on a box. More than one a supplier and one for the count: ${g.over} shops`);
    console.log(`     what is asked ${JSON.stringify(t.asks)}; how many are in one, where the bill says it is bought the way it is sold: ${t.ownAsk} of ${t.own} items`);
    console.log(`     lines with something more in how they were worked out ${pct(t.open, t.kept.lines + t.unkept.lines)}`);
    console.table(t.by);
    for (const [k, xs] of [["wrong, orders kept", t.kept.stop], ["left off, orders kept", t.kept.left], ["wrong, none kept", t.unkept.stop], ["left off, none kept", t.unkept.left]]) if (xs.length) console.log(`  ${k}: ${eg(xs)}`);
  }
}
