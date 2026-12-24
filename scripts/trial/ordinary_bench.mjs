/**
 * This week's orders (lib/buying.js) in ordinary shops, against the bar they were given on 2026-12-23 (docs/build/PROVING.md).
 * scripts/trial/counts_bench.mjs fills its shops with everything that goes wrong in real files. These are the other kind: a
 * shelf that is filled when it runs low and never holds fewer than none, sales, bills, orders and a count written from it,
 * and the ways shops really write how they buy: by the unit they sell, by the case with the case written in the unit, in
 * the name or nowhere, pairs billed by the dozen, a sack of a material, kilos against pounds. Some keep no purchase orders,
 * some suppliers bill days late, some bills are dated after the last sale. All of it is invented.
 *
 *   node scripts/trial/ordinary_bench.mjs [--shops 1000] [--from 1]      the bar, and how many items are asked about
 *   node scripts/trial/ordinary_bench.mjs --answered                      where no orders are kept, the owner says what is on its way or here and not billed
 *   node scripts/trial/ordinary_bench.mjs --shop 12                       one shop: what is right and what is said
 *
 * A stopper is a line with no mark that is at least twice or at most half of what is right, and more than $250 off or out
 * before the next order comes. The bar: in no more than 1 shop of 100; no ordinary situation that gives one every time;
 * and no more than 1 right line in 20 that says "Check the number".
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
/** What can be asked of a shop, for one ordinary situation at a time. */
export const SITUATIONS = ["bought by the unit it is sold in", "a case written in the unit", "a case written in the name", "a case, its size nowhere", "nothing says how it is billed", "pairs billed by the dozen", "a material by the bag", "kilos against pounds", "sold by the case, counted in single ones", "bill dated after the last sale", "no purchase orders", "bills come days late", "new item", "sells more lately", "one large lot", "another supplier now"];

function random(seed) { let a = (seed * 2246822519 + 7) >>> 0; const u = () => { a = (a + 0x9E3779B9) >>> 0; let t = Math.imul(a ^ (a >>> 16), 0x21f0aaad); t = Math.imul(t ^ (t >>> 15), 0x735a2d97); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; }; for (let i = 0; i < 7; i++) u(); return { u, int: (lo, hi) => lo + Math.floor(u() * (hi - lo + 1)), one: (xs) => xs[Math.floor(u() * xs.length)], yes: (p) => u() < p }; }

/** One ordinary shop: what really happened day by day, and the four files its owner keeps of it. */
export function ordinaryShop(seed, { answered = false } = {}) {
  const r = random(seed), { u, int, one, yes } = r, trade = one(Object.keys(TRADES)), start = -int(140, 260), today = one([0, 0, 1, 2, 3]), hasPos = yes(0.75), says = yes(0.6), marks = one([1, 1, 0.8, 0]);
  const suppliers = SUPPLIERS.slice(0, int(1, 3)).map((name) => ({ name, lead: int(2, 13), every: one([7, 7, 14, 14, 21, 28]), first: int(0, 6), late: yes(0.15) ? int(3, 14) : 0, orders: [], bills: "at once" })), files = { rows: [], bills: [], sheet: [], pos: [] };
  let number = 2000;
  // they order from each on one day of the week, and not on a weekend
  for (const x of suppliers) while (!weekday(start + x.first)) x.first++;
  const items = TRADES[trade].map((t, i) => {
    const cost = t.cost * (0.85 + 0.3 * u()), pack = t.n !== 1 && yes(0.75), how = !pack ? "unit" : one(["U/M", "U/M", "name", "word", "nothing"]), s = one(suppliers);
    const item = { ...t, code: `${t.name.slice(0, 2).toUpperCase()}${10 + i}`, what: t.name, cost, holds: pack ? t.n : 1, how, way: one(t.ways.length ? t.ways : [""]), supplier: s, often: 0.45 + 0.5 * u(), each: Math.max(1, Math.round(t.size * (0.6 + 0.8 * u()))), use: t.per || 1, sales: [], came: [], coming: [], road: [], tags: new Set() };
    // pairs by the dozen: the case is a unit word whose size is known by both units, never written
    if (how === "name" && !/\d/.test(item.way)) item.how = "word"; if (how === "word" && t.ways.some((w) => w === t.by || /PR$/.test(w))) item.how = "U/M", item.way = one(t.ways.filter((w) => !/\d/.test(w)));
    if (item.how === "U/M" && /^\d/.test(item.way)) item.way = `${t.by}/${t.n}`;
    if (yes(0.06)) { item.launch = -int(20, 80); item.tags.add("new item"); } else if (yes(0.06)) { item.more = [-int(20, 60), 1.6 + 1.4 * u()]; item.tags.add("sells more lately"); }
    if (!item.launch && suppliers.length > 1 && yes(0.05)) { item.was = one(suppliers.filter((x) => x !== s)); item.since = -int(15, 60); item.tags.add("another supplier now"); }
    if (yes(0.05)) { item.big = -int(40, 120); item.tags.add("one large lot"); }
    item.tags.add(!pack ? (says ? "bought by the unit it is sold in" : "nothing says how it is billed") : item.by === "KG" ? "kilos against pounds" : t.sold === "PR" && /^(DZ|GR)/.test(t.by) ? "pairs billed by the dozen" : { "U/M": "a case written in the unit", name: "a case written in the name", word: "a case, its size nowhere", nothing: "nothing says how it is billed" }[item.how]);
    if (t.per) item.tags.add("a material by the bag"); if (s.late) item.tags.add("bills come days late"); if (!hasPos) item.tags.add("no purchase orders");
    return item;
  });
  const pace = (i, d = 0) => i.often * i.each * i.use * (5 / 7) * (i.more && d >= i.more[0] ? i.more[1] : 1), whole = (i, q) => Math.max(1, Math.ceil(q / i.holds - 1e-9)) * i.holds, from = (i, d) => (i.was && d < i.since ? i.was : i.supplier);
  const unit = (i) => (i.how === "U/M" ? i.way : !says || i.how === "nothing" ? "" : i.holds === 1 && i.how === "unit" ? i.sold : i.by);
  const bill = (i, s, d, q) => { const on = d + s.late; if (on > today) return false; files.bills.push([s.name, iso(on), `B${++number}`, i.code, i.how === "name" ? `${i.what} ${i.way}` : i.what, +(q / i.holds).toFixed(3), +(i.cost * i.holds).toFixed(i.cost * i.holds < 1 ? 4 : 2), (i.cost * q).toFixed(2), unit(i)]); if (on > 0) i.tags.add("bill dated after the last sale"); return true; };
  const comes = (i, s, d, q) => { i.shelf += q; i.came.push({ day: d, qty: q, by: s, billed: bill(i, s, d, q) }); };
  const shelf = new Map(items.map((i) => [i, new Map()])), price = (i) => +(i.per ? i.cost * i.per * 2.4 + 3 : i.cost * i.times).toFixed(2);
  for (const i of items) i.shelf = i.launch ? 0 : Math.round(pace(i, start) * (from(i, start).lead + from(i, start).every + 5));
  for (let d = start; d <= today; d++) {
    for (const i of items) { for (const x of i.road.filter((x) => x.on === d)) comes(i, x.s, d, x.q); i.road = i.road.filter((x) => x.on > d); if (i.launch === d) comes(i, i.supplier, d, whole(i, pace(i, d) * 21)); }
    if (d <= 0 && weekday(d)) for (const i of items) if (d >= (i.launch ?? start) && yes(i.often)) {
      const q = Math.min(Math.max(1, Math.round(int(1, 2 * i.each - 1) * (i.more && d >= i.more[0] ? i.more[1] : 1))), Math.floor(i.shelf / i.use + 1e-9)); if (q < 1) continue;
      i.shelf -= q * i.use; i.sales.push({ day: d, qty: q * i.use });
      files.rows.push([one(WHO), iso(d), `S${++number}`, i.per ? `K-${i.code}` : i.code, i.per ? `${i.what} batch` : i.what, q, price(i), (q * price(i)).toFixed(2), says ? (i.per ? "EA" : i.sold) : ""]);
    }
    for (const i of items) shelf.get(i).set(d, i.shelf);
    for (const s of suppliers) if (weekday(d) && (d - start - s.first) % s.every === 0 && d - start >= s.first) {
      const low = items.filter((i) => from(i, d) === s && d >= (i.launch ?? start) && i.shelf + sum(i.road.map((x) => x.q)) < pace(i, d) * (s.lead + s.every + 5)); if (!low.length) continue;
      const on = d + Math.max(1, s.lead + int(-1, 2)), po = `P${++number}`, marked = on <= today && yes(marks); s.orders.push({ day: d, received: marked ? on : null });
      for (const i of low) { const lot = i.big != null && d >= i.big ? (i.big = null, 5) : 1, q = whole(i, (pace(i, d) * (s.lead + 2 * s.every + 5) - i.shelf - sum(i.road.map((x) => x.q))) * lot); i.road.push({ s, q, on }); files.pos.push([po, s.name, i.code, i.what, +(q / i.holds).toFixed(3), iso(d), marked ? iso(on) : "", unit(i)]); }
    }
  }
  const counted = Math.min(today, -int(-1, 16)), single = trade === "wine" && yes(0.25);
  for (const i of items) {
    Object.assign(i, { counted, count: shelf.get(i).get(counted), coming: i.road.map((x) => x.q), box: i.holds > 1 ? { n: i.holds } : null, last: i.supplier });
    const alone = single && i.sold === "CS"; if (alone) { i.tags.delete("bought by the unit it is sold in"); i.tags.add("sold by the case, counted in single ones"); }
    files.sheet.push([i.code, i.what, i.supplier.name, +(i.count * (alone ? 12 : 1)).toFixed(2), iso(counted), "", "", i.supplier.lead]);
  }
  files.rows.push([WHO[0], iso(0), `S${++number}`, "FRT", "Freight", 1, 18, "18.00", says ? "EA" : ""]);
  if (!files.bills.some((b) => b[8])) files.bills = files.bills.map((b) => b.slice(0, 8));
  const setup = { business: "Invented Supply", entered: { material: items.filter((i) => i.per).map((i) => ({ made: `${i.what} batch`, item: i.what, qty_per: i.per })) }, ...(answered && !hasPos ? { paperwork: { coming: suppliers.map((s) => ({ supplier: s.name, day: iso(today), lines: items.flatMap((i) => { const q = sum(i.road.filter((x) => x.s === s).map((x) => x.q)) + sum(i.came.filter((x) => x.by === s && x.day > i.counted && !x.billed).map((x) => x.qty)); return q > 0 ? [{ item: i.what, code: i.code, qty: q }] : []; }) })) } } : {}) }, inputs = { bills: null, pos: null, sheet: null, setup, files: {}, today: iso(today) };
  for (const [k, rows] of Object.entries(files)) if (rows.length && (k !== "pos" || hasPos)) { const got = readAnyFile(csv(HEAD[k].slice(0, rows[0].length), rows)); if (!got.rows?.length) throw new Error(`${seed} ${k}: ${got.ask}`); inputs[k] = got.rows; }
  return { seed, trade, start, today, says, hasPos: hasPos && files.pos.length > 0, suppliers, items, inputs };
}

/** What is right of one item, in the unit it is sold in. known: only by what is on a file. Sold faster of late, it is right by the new pace. */
function truth(i, shop, known) {
  const item = { ...i, coming: known && !shop.hasPos ? [] : i.coming, sales: i.more ? i.sales.map((x) => (x.day < i.more[0] ? { ...x, qty: x.qty * i.more[1] } : x)) : i.sales };
  const t = rightOrder(item, { ...shop, hasPos: true, items: shop.items }), up = (q) => Math.ceil(q / i.holds - 1e-9) * i.holds;
  return { ...t, box: up(t.qty), full: t.full == null ? null : up(Math.max(0, t.full - t.have)) };
}

export function judge(shop) {
  const whole = ontologyOf(shop.inputs), ont = mapFor(whole, seatOf({ role: "owner" })), b = buyingOf(shop.inputs, { ont, whole, today: whole.day }), rows = b.suppliers.flatMap((g) => g.rows.map((x) => ({ ...x, asked: g.on_way === "ask" })));
  const mine = (i) => (x) => x.code === i.code || x.item === i.what || x.item === `${i.what} ${i.way}`;
  return shop.items.map((i) => {
    const is = mine(i), row = rows.find(is) ?? null, ask = b.ask.find(is) ?? null, got = ask ? null : row?.order_qty ?? 0, way = Boolean(row?.facts.some((f) => f.id === "on_way")), named = [b.out, b.watch, b.late].some((xs) => xs.some(is)) || (b.adrift ?? []).some((x) => x.item === i.what);
    const wrong = (t) => {
      if (got == null) return null;
      // a day early or late at the point where it is ordered is no wrong order: it is held to what an order now would be
      const edge = t.low > 0 && Math.abs(t.have - t.low) <= 0.15 * t.low && (got > 0) !== (t.qty > 0); if (edge && !got) return { stop: false };
      const lo = edge ? t.full : Math.min(t.qty, t.box), hi = edge ? t.full : Math.max(t.qty, t.box), big = got > 0 && got >= 2 * hi, small = lo > 0 && got <= lo / 2, off = (big ? got - hi : small ? lo - got : 0) * i.cost, dry = small && t.have + got < t.pace * (t.lead + 7);
      return { big, small, off, stop: (big && off > 250) || (small && (off > 250 || dry)) };
    };
    const t = truth(i, shop, false), k = truth(i, shop, true), a = wrong(t);
    return { seed: shop.seed, item: i.what, tags: [...i.tags], got, right: t.qty, box: t.box, known: k.qty, row, line: got > 0, check: Boolean(row?.check), about: Boolean(row?.about), way, asked: Boolean(row?.asked), named, ask: ask ? { id: ask.id, says: ask.says } : null, says: row?.check?.says ?? row?.about?.says ?? null, id: row?.check?.id ?? row?.about?.id ?? null, stop: Boolean(a?.stop), stopKnown: Boolean(wrong(k)?.stop), off: Math.round(a?.off ?? 0),
      ok: got > 0 && Math.min(Math.abs(got - t.qty), Math.abs(got - t.box)) <= 0.1 * Math.max(got, t.qty) };
  });
}

export function run({ shops = 1000, from = 1, answered = false } = {}) {
  const t = { shops: 0, kept: 0, unkept: 0, items: 0, lines: 0, right: 0, right_check: 0, right_about: 0, right_way: 0, stop: [], stopUnkept: [], stopWay: [], zeros: [], own: 0, ownAsk: 0, ownBlank: 0, ownBlankAsk: 0, asked: 0, ids: {}, by: Object.fromEntries(SITUATIONS.map((s) => [s, { items: 0, lines: 0, asked: 0, marked: 0, stop: 0 }])) };
  for (let seed = from; seed < from + shops; seed++) {
    const shop = ordinaryShop(seed, { answered }), all = judge(shop); t.shops++; t[shop.hasPos ? "kept" : "unkept"]++;
    for (const x of all) {
      t.items++; const box = x.ask?.id === "unit"; if (x.ask) t.asked++;
      if (x.tags.includes("bought by the unit it is sold in")) { t.own++; if (box) t.ownAsk++; } else if (x.tags.includes("nothing says how it is billed") && shop.items.find((i) => i.what === x.item).holds === 1) { t.ownBlank++; if (box) t.ownBlankAsk++; }
      const silent = x.stop && !x.check && !x.about;
      if (x.line) { t.lines++; if (x.ok) { t.right++; if (x.check) { t.right_check++; t.ids[x.id] = (t.ids[x.id] ?? 0) + 1; } else if (x.about) t.right_about++; if (x.way) t.right_way++; } if (silent) (shop.hasPos ? t.stop : x.way ? t.stopWay : t.stopUnkept).push(x); }
      else if (x.got === 0 && x.stop && !x.named) t.zeros.push(x);
      for (const s of x.tags) { const y = t.by[s]; y.items++; if (x.ask) y.asked++; if (x.line) { y.lines++; if (x.check || x.about) y.marked++; if (silent && !x.way) y.stop++; } }
    }
  }
  t.stopShops = new Set([...t.stop, ...t.stopUnkept].map((x) => x.seed)).size; t.stopShopsWay = new Set([...t.stop, ...t.stopUnkept, ...t.stopWay].map((x) => x.seed)).size;
  return t;
}

if (process.argv[1] === here) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : Number(process.argv[i + 1]); }, pct = (a, b) => `${((100 * a) / Math.max(1, b)).toFixed(2)}%`, one = arg("--shop", null);
  if (one != null) {
    const s = ordinaryShop(one); console.log(`Shop ${one}, ${s.trade}: today ${iso(s.today)}, counted ${iso(s.items[0].counted)}${s.hasPos ? "" : ", no purchase orders"}${s.says ? "" : ", no units"}`);
    for (const x of judge(s)) console.log(`${x.item}: right ${x.right} (by the files ${x.known}), said ${x.got ?? "asks"}${x.stop && !x.check && !x.about ? " STOPPER" : ""} [${x.tags.join(", ")}] ${x.ask?.says ?? x.says ?? ""}`);
  } else {
    const t = run({ shops: arg("--shops", 1000), from: arg("--from", 1), answered: process.argv.includes("--answered") }), eg = (xs) => xs.slice(0, 12).map((x) => `${x.seed} ${x.item} ${x.right}/${x.got} $${x.off}`).join("; ");
    console.log(`${path.basename(here)}: ${t.shops} ordinary shops, ${t.items} items, ${t.lines} lines ordered`);
    console.log(`  shops with an unmarked stopper            ${t.stopShops}  ${pct(t.stopShops, t.shops)}   (at most 1%)`);
    console.log(`    ${t.kept} with purchase orders: ${new Set(t.stop.map((x) => x.seed)).size}. ${t.unkept} with none: ${new Set(t.stopUnkept.map((x) => x.seed)).size}, and ${new Set(t.stopWay.map((x) => x.seed)).size} more whose line says "If more is on its way, take it off."`);
    console.log(`  right lines that say Check the number     ${t.right_check} of ${t.right}  ${pct(t.right_check, t.right)}   (at most 5%)   ${JSON.stringify(t.ids)}`);
    console.log(`    with a quiet About                      ${t.right_about}  ${pct(t.right_about, t.right)}`);
    console.log(`  asked how many are in one box: bought by the unit it is sold in, and the bill says so ${t.ownAsk} of ${t.own} items, ${pct(t.ownAsk, t.own)}; the same with no unit on any file ${t.ownBlankAsk} of ${t.ownBlank}, ${pct(t.ownBlankAsk, t.ownBlank)}; any question at all ${t.asked} of ${t.items}, ${pct(t.asked, t.items)}`);
    console.log(`  not ordered, nothing said, and it should be ${t.zeros.length}: ${eg(t.zeros)}`);
    console.table(t.by); if (t.stop.length) console.log(`  with orders kept: ${eg(t.stop)}`); if (t.stopUnkept.length) console.log(`  with none kept: ${eg(t.stopUnkept)}`); if (t.stopWay.length) console.log(`  with none kept, and said: ${eg(t.stopWay)}`);
  }
}
