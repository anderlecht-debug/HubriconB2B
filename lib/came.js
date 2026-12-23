/**
 * What came in, what is still to come, and what the files can't tell (docs/build/DOCUMENTS.md, "What came and what is still
 * to come"). Every screen that says what is on hand or on order reads it here, so nothing stands both on the shelf and on
 * the way, and an order the owner placed and one made in Hubris are read by one rule.
 *
 *   cameOf(inputs, asOf)   -> { rows, bills, sheet, pos, in, unmatched, near, ahead, repeats, now }, worked out once for one reading
 *       rows       the sales, one there twice counted once and a credit with a quantity as goods back
 *       bills      the supplier bills that count, each with item (the code the sales use) and by (the supplier's one spelling)
 *       sheet      the stock count, its codes spelled as the sales spell them
 *       pos        the purchase orders, each with item, by, billed (how many of it a bill covers), billed_on and to_come;
 *                  one made in Hubris that came in part is two lines, what came and what is still to come
 *       in         Map of item -> [{ day, qty, order?, bill?, marked? }] what came in, each delivery once
 *       doubts     Map of item -> [{ id, says, look, less, sold, day, quiet }] what the files can't tell about it: less, how many fewer there
 *                  would be if it went the other way (under 0 more, NaN no telling), sold, how many more were sold, look, what to do
 *       unmatched  order lines still to come that name nothing the business sells, counts or is billed for
 *       ahead      lines dated after today, which count for nothing until then: [{ file, line, when, what }]
 *   nowOf(inputs, asOf)    the day everything but the sales is read to: the real day, or the day asked about where it is an
 *                          earlier one. Sales are known only to the files' last day
 *   creditIs(line, cost)   "goods", "money", or a guess: "unsure" counted as goods, "price" as money
 *
 * The rules, each a choice the owner can see on the line and put right in their own files:
 *   - A bill says the goods came. An order that a bill from that supplier for that item covers, on or after the day it was
 *     placed, counts only for what is left. Where a bill comes sooner than they usually take, the goods are counted as here
 *     and the line is marked Check (lib/stock.js).
 *   - An order marked in has come on the day it was marked, billed or not yet. Its bill is not a second delivery, however
 *     late it comes: it is found by the item and how many, and one bill for the month's deliveries is for all of them.
 *   - An invoice or a bill whose number is there twice is one, unless the owner has said it is not a repeat. Two numbers are
 *     two sales, or two deliveries: both count, and it is said where that is not how they order.
 *   - A supplier's credit at about what the item cost is goods sent back. One for a small part of it is a price put right.
 *     Between them the likelier is counted, and said to be a guess.
 *     A customer's credit with a quantity is always goods back, since what they pay may be hidden from who reads the shelf;
 *     far under their price, the line is marked Check.
 *   - The orders marked in take their bills first, then the open ones, one for the same quantity before any other and the
 *     oldest open one before the newer. One open far longer than they take waits behind the newer ones.
 *
 * Pure: no clock, no storage, no network.
 */
import { businessKey, onceEach } from "./importer.js";
import { lastDay } from "./last_day.js";
import { repeatsIn } from "./odd.js";
import { onceFor, refusals } from "./resolve.js";
import { exactly, nearest, OFFER, readName } from "./same_item.js";
import { fold } from "./trade_words.js";
import { centsEach } from "./unit_cost.js";

/** Of what an item costs, what a credit for each one comes to: about all of it for goods sent back, under money for a price put right. Between them it is a guess, goods from half up, and said. */
export const CREDIT = { goods: 0.95, half: 0.5, money: 0.3 };
/** A bill within two weeks of the day goods were marked in may be for part of them. Past one week it is said, unless they always bill late. An order may be typed some days after it was placed. */
const BILLED_WITHIN = 14, LATE_BILL = 7, TYPED_LATE = 3;
/** One bill is for several deliveries where it is over this many times the last, and a late one is for an order of about this share as many. */
const TOGETHER = 1.2, ABOUT = 0.9;
/** The same again after as many days, this many times more, is how a customer orders. */
const OFTEN = 2;
/** This share of a supplier's bills at a month's end, over more months than OFTEN in a year, and it bills by the month. */
const MOSTLY = 0.8, YEAR = 365;
/** Bills in this many months, one day a month, no more than this many days either side of the same day: by the month too, whatever day it is. */
const SAME_DAY = { months: 4, off: 2 };
/** Days after which a bill is taken for a newer order first. */
const STALE = 60;
/** The days of sales a pace is read from (lib/stock.js RULES.PRODUCT_TREND). */
const SOLD = 112;
const DAY = 864e5;
const plus = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const SHORT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }), said = (iso) => SHORT.format(new Date(`${iso}T00:00:00Z`));
const tight = (s) => fold(s).replace(/\s+/g, ""), letters = (s) => fold(s).replace(/[^\p{L}\p{N}]+/gu, "");
const num = (x) => Number(x).toLocaleString("en-US");
const under = (m, k, v) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };

export function nowOf(inputs, asOf = null) {
  const last = lastDay(inputs?.rows ?? [], inputs?.today), end = asOf ?? last, today = inputs?.today ?? null;
  return today && today > end && end >= last ? today : end;
}

export function creditIs(line, cost) {
  const qty = Math.abs(line.qty ?? 0), all = Math.abs(line.cents ?? 0);
  // money with no quantity: goods only where it comes to a whole number of them
  if (!qty) { const k = cost > 0 ? all / cost : 0; return k >= 1 - 0.005 && Math.abs(k - Math.round(k)) < 0.005 * Math.max(1, k) ? "unsure" : "money"; }
  if (!(cost > 0)) return "unsure";
  const share = all / qty / cost;
  return share >= CREDIT.goods ? "goods" : share >= CREDIT.half ? "unsure" : share >= CREDIT.money ? "price" : "money";
}

// ── names ──
/**
 * Every line's item under the code the sales use, and every supplier under one spelling. A code matches whatever its
 * capitals and spaces. A line with no code is matched by its name, where the name reads the same and one item has it.
 * loose: matched by name although it carries a code the sales never use (a supplier's own part number).
 */
function named({ rows, bills, sheet, pos, setup }) {
  const spelt = new Map(), close = new Map(), refused = refusals(setup);
  const learn = (code) => { const f = fold(code); if (!f || spelt.has(f)) return; spelt.set(f, code); const t = tight(code); close.set(t, close.has(t) && close.get(t) !== code ? null : code); };
  for (const r of rows) if (r.code) learn(r.code);
  // a sale typed with no code is of the item whose name it says, where one item has that name; else its name is what it is known by
  const coded = new Map(), bare = new Map();
  for (const r of rows) if (r.code && r.what) { const f = fold(r.what), id = spelt.get(fold(r.code)); coded.set(f, coded.has(f) && coded.get(f) !== id ? null : id); }
  const plain = (r) => { const f = fold(r.what), id = coded.get(f); if (id && !refused("item", r.what, id)) return { code: id }; const w = bare.get(f) ?? bare.set(f, r.what).get(f); return w === r.what ? null : { what: w }; };
  const as = (r) => { if (!r.code) return r.what ? plain(r) : null; const c = spelt.get(fold(r.code)); return !c || c === r.code ? null : { code: c }; };
  const out = rows.some(as) ? rows.map((r) => { const x = as(r); return x ? { ...r, ...x } : r; }) : rows;
  const sold = new Set(spelt.values()), names = new Map(), reads = new Map(), seen = new Set(), pool = [];
  for (const r of out) {
    const id = r.code ?? r.what;
    if (!id || !r.what) continue;
    const k = `${id}\u0000${r.what}`;
    if (seen.has(k)) continue;
    seen.add(k); sold.add(id); pool.push([id, r.what]);
    (names.get(fold(r.what)) ?? names.set(fold(r.what), new Set()).get(fold(r.what))).add(id);
  }
  // "HX10B" is "HX-10B" where the name says so too, and only one code is spelled like it
  const dashed = new Map();
  for (const id of new Set(spelt.values())) { const k = letters(id); dashed.set(k, dashed.has(k) ? null : id); }
  const undashed = (x) => { const id = dashed.get(letters(x.code)); return id && (!x.what || x.what === x.code || names.get(fold(x.what))?.has(id)) && !refused("item", x.what ?? x.code, id) ? id : null; };
  // what a maker buys is on its bills and its count and never on an invoice
  for (const x of [...(bills ?? []), ...(sheet ?? []), ...(pos ?? [])]) if (x.code && !spelt.has(fold(x.code))) { const t = tight(x.code); const id = close.get(t) ?? undashed(x) ?? x.code; spelt.set(fold(x.code), id); if (!close.has(t)) close.set(t, id); }
  for (const x of [...(bills ?? []), ...(sheet ?? [])]) if (x.code && x.what) { const id = spelt.get(fold(x.code)); if (!sold.has(id)) { const n = fold(x.what); if (!names.has(n)) names.set(n, new Set([id])); else if (![...names.get(n)].some((c) => sold.has(c))) names.get(n).add(id); } }
  const readOf = onceEach(exactly);
  const byName = (what) => { const hit = names.get(fold(what)); if (hit) return hit; if (!reads.size) for (const [n, ids] of names) for (const id of ids) (reads.get(readOf(n)) ?? reads.set(readOf(n), new Set()).get(readOf(n))).add(id); return reads.get(readOf(what)); };
  const one = (what, no) => { const all = what ? [...(byName(what) ?? [])].filter((c) => !refused("item", what, c)) : []; return all.length === 1 && !no?.has(all[0]) ? all[0] : null; };
  const spell = new Map();
  for (const x of [...(bills ?? []), ...(pos ?? []), ...(sheet ?? [])]) if (x.supplier) { const k = businessKey(x.supplier); if (!spell.has(k)) spell.set(k, x.supplier); }
  const by = onceEach((s) => spell.get(businessKey(s)) ?? s);
  const match = (list) => {
    if (!list) return null;
    const used = new Set(list.map((x) => (x.code ? spelt.get(fold(x.code)) : null)));
    return list.map((x) => {
      const bare = !x.code || (x.what && x.code === x.what), c = x.code || x.what, f = c ? spelt.get(fold(c)) ?? close.get(tight(c)) : null;
      let item = f && (!bare || sold.has(f)) ? f : null, loose = false;
      if (!item || !sold.has(item)) { const id = one(x.what, bare ? null : used); if (id && id !== item && (bare || sold.has(id))) { loose = !bare; item = id; } }
      return { ...x, item, ...(loose ? { loose: true } : {}), ...(x.supplier ? { by: by(x.supplier) } : { by: null }) };
    });
  };
  const itemOf = (x) => (x.code ? spelt.get(fold(x.code)) ?? close.get(tight(x.code)) : null) ?? one(x.what);
  return { itemOf, rows: out, bills: match(bills), sheet: match(sheet), pos: match(pos), pool, sold, refused, supplier: by };
}

// ── orders and the bills that cover them ──
/**
 * Which bill brought which order. orders: [{ who, item, ordered, received, qty, made }], bills: [{ who, item, when, qty }],
 * both to one day. Each order gets came (how many its bills cover) and on (the day of the last); each bill the quantity
 * left over, that no order explains.
 */
export function settle(orders, bills, staleAfter = () => STALE) {
  const groups = new Map(), day = (a, b) => (a < b ? -1 : a > b ? 1 : 0), key = (x) => `${x.who}\u0000${x.item}`, far = (o, b) => Math.abs(Date.parse(b.when) - Date.parse(o.received));
  for (const o of orders) { o.came = 0; o.on = null; o.took = []; if (o.item) (groups.get(key(o)) ?? groups.set(key(o), { os: [], bs: [] }).get(key(o))).os.push(o); }
  for (const b of bills) { b.left = b.qty > 0 ? b.qty : 0; if (b.item && b.left) groups.get(key(b))?.bs.push(b); }
  for (const { os, bs } of groups.values()) {
    if (!bs.length) continue;
    bs.sort((a, b) => day(a.when, b.when)); os.sort((a, b) => day(a.ordered, b.ordered));
    const take = (o, b) => { const n = o.qty > 0 ? Math.min(o.qty - o.came, b.left) : b.left; if (!(n > 0)) return; b.left -= n; o.came += n; o.on = !o.on || b.when > o.on ? b.when : o.on; o.took.push({ b, n }); };
    const wants = (o) => (o.qty > 0 ? o.came < o.qty : !o.came), after = (o, b) => (o.made ? b.when > o.ordered : b.when >= o.ordered);
    const marked = os.filter((o) => o.received).sort((a, b) => day(a.received, b.received)), open = os.filter((o) => !o.received), fresh = (o, b) => b.when <= plus(o.ordered, staleAfter(o));
    const soon = (o, b) => b.left > 0 && b.when <= plus(o.received, BILLED_WITHIN), mine = (o, b) => soon(o, b) && b.when >= o.ordered, bare = (o) => !o.came && o.qty > 0;
    const closest = (o, can) => bs.filter((b) => b.left === o.qty && can(b)).sort((a, b) => far(o, a) - far(o, b))[0];
    // the bill of an order marked in is the one for as many, the closest to the day it came
    for (const o of marked) { const b = closest(o, (x) => mine(o, x)); if (b) take(o, b); }
    // two bills that make up the order between them, before any that only happen to fall near it
    const pair = (o, can) => { const xs = o.qty > 0 && !o.came ? bs.filter((b) => can(o, b) && b.left < o.qty).slice(0, 12) : []; for (const [i, a] of xs.entries()) { const b = xs.slice(i + 1).find((x) => a.left + x.left === o.qty); if (b) { take(o, a); take(o, b); return; } } };
    for (const o of marked) if (wants(o)) pair(o, mine);
    // one bill for several deliveries: the newest of them back to the one that makes it up
    for (const b of bs) if (b.left > 0) {
      const xs = marked.filter((o) => bare(o) && o.received <= b.when && o.ordered <= b.when).reverse(), last = xs[0];
      if (xs.length < 2 || b.left <= TOGETHER * last.qty) continue;
      let t = 0; const upTo = xs.findIndex((o) => (t += o.qty) >= b.left), run = upTo < 0 ? xs.filter((o) => soon(o, b) || t <= b.left * TOGETHER) : xs.slice(0, upTo + 1);
      for (const o of run) { take(o, b); o.together = true; }
    }
    // however late, one for as many is that order's. An open order due by then has the better claim to it
    const due = (b) => open.some((o) => wants(o) && o.qty === b.left && after(o, b) && fresh(o, b) && Date.parse(b.when) - Date.parse(o.ordered) >= (o.days ?? 0) * DAY / 2);
    for (const o of marked) if (bare(o)) { const b = closest(o, (x) => x.when > o.received && !due(x)); if (b) take(o, b); }
    for (const o of marked) for (const b of bs) if (wants(o) && mine(o, b)) take(o, b);
    // typed in some days after it was placed
    for (const o of marked) if (bare(o)) { const b = closest(o, (x) => soon(o, x) && x.when >= plus(o.ordered, -TYPED_LATE)); if (b) take(o, b); }
    for (const o of open) { const b = bs.find((x) => x.left === o.qty && after(o, x) && fresh(o, x)); if (b) take(o, b); }
    for (const o of open) if (wants(o)) pair(o, (x, b) => b.left > 0 && after(x, b) && fresh(x, b));
    for (const b of bs) for (const o of [...open.filter((x) => fresh(x, b)), ...open.filter((x) => !fresh(x, b))]) if (b.left > 0 && wants(o) && after(o, b)) take(o, b);
    // a late one for a little less or more than one still without its bill, that no open order wants
    for (const o of marked) if (bare(o)) { const b = bs.find((x) => x.left > 0 && x.left === x.qty && x.when > o.received && x.left >= o.qty * ABOUT && x.left <= o.qty / ABOUT); if (b) take(o, b); }
  }
}

// ── all of it ──
const read = onceFor((inputs, now) => {
  const { rows = [], bills = null, sheet = null, pos = null, setup = null } = inputs, right = Array.isArray(setup?.right) ? setup.right : [];
  const last = lastDay(rows ?? [], inputs.today), today = inputs.today ?? (now > last ? now : null), end = lastDay(rows ?? [], today);
  const doubts = new Map(), ahead = [], off = [], doubt = (item, id, says, less = 0, sold = 0, look = "", day = null, quiet = false) => { if (item) under(doubts, item, { id, says, less, sold, look, day, quiet }); };
  const late = (file, xs, dayOf) => (xs ?? []).filter((x) => { const d = dayOf(x); if (!(d > now)) return true; if (today && now >= today) ahead.push({ file, line: x.paper ? null : x.from?.line ?? x.line, when: d, what: x.what ?? x.code ?? "", supplier: x.supplier ?? x.who ?? null, po: x.po ?? null, invoice: x.invoice ?? null, bill: x.bill ?? null }), off.push([file, x, d]); return false; });
  const keep = (xs, left) => (xs && left.length === xs.length ? xs : left);
  const n = named({ rows: rows ?? [], bills: bills && keep(bills, late("bills", bills, (b) => b.when)), sheet: sheet && late("sheet", sheet, (s) => s.counted), pos: pos && late("pos", pos, (p) => p.since ?? p.ordered), setup });
  // the sales stay whole: what reads them is given the day they run to. The line is still the owner's to put right
  if (rows?.length && now >= end) late("rows", rows, (r) => r.when);
  // what it would have changed is said on its item: a day typed wrong is mostly something that did happen
  const wrongDay = { rows: (x, d) => [`A sale of ${num(x.qty ?? 0)} is dated ${d}, so it is not counted.`, x.qty ?? 0], bills: (x, d) => [`Their bill for ${num(x.qty ?? 0)} is dated ${d}, so it is not counted.`, -(x.qty ?? 0)], pos: (x, d) => [`${x.po ?? "An order"} for ${num(x.qty ?? 0)} is dated ${d}, so it is not counted.`, -(x.qty ?? 0)], sheet: (x, d) => [`A count of ${num(x.onHand)} is dated ${d}, so it is not used.`, NaN] };
  for (const [file, x, d] of off) if (!x.made) { const [says, less] = wrongDay[file](x, new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })); const item = n.itemOf(x);
    doubt(item, "ahead", says, less, file === "rows" ? x.qty ?? 0 : 0, "Put that date right.", d);
  }

  // what the last count says, and from when what came and went is added to it
  const counts = new Map();
  for (const s of n.sheet ?? []) { const k = s.item ?? s.code; if (!counts.has(k) || s.counted > counts.get(k)) counts.set(k, s.counted); }
  const since = [...counts.values()].sort()[0] ?? now;

  // an invoice or a bill there twice is one, a money credit for it or not
  const sold = plus(now, -SOLD) < since ? plus(now, -SOLD) : since, twiceSold = repeatsIn(n.rows, "order_line", { since: sold, right, until: now }), twiceBilled = repeatsIn(n.bills ?? [], "supplier_bill", { since: sold, right, until: now });
  const said2 = (r, one) => `${one}${r.no ? ` ${r.no}` : ""} of ${said(r.date)} looks entered twice, so it is counted once.`;
  const cost = new Map(), price = new Map();
  for (const b of n.bills ?? []) if (!b.credit && centsEach(b) > 0 && b.item) cost.set(b.item, centsEach(b));
  let salesOut = n.rows;
  const after2 = (r) => r.when > (counts.get(r.code ?? r.what) ?? ""), last2 = new Map(), pairs = new Map(), two = [];
  // the same again for one customer: on one invoice twice, on two of one day, or the day after. Two numbers are two sales and
  // both count. Where it is not how they order it is said, with what it would change
  for (const r of n.rows) if (r.qty > 0 && r.when >= sold && r.when <= now && !twiceSold.get(r.line)?.sure && !twiceSold.get(r.line)?.settled) {
    const id = r.code ?? r.what, who = `${r.who}\u0000${id}`, k = `${who}\u0000${r.qty}\u0000${r.cents}`, had = last2.get(k), day = last2.get(who), apart = day == null ? null : (Date.parse(r.when) - Date.parse(day)) / DAY;
    if (apart != null && apart <= 1) { const p = `${who}\u0000${apart}`; pairs.set(p, (pairs.get(p) ?? 0) + 1); }
    const again = twiceSold.get(r.line);
    if (again?.right) { last2.set(k, r); last2.set(who, r.when); continue; }
    if (had && r.invoice && had.invoice === r.invoice && had.when !== r.when) two.push([id, null, r, `${num(r.qty)} to ${r.who} is on invoice ${r.invoice} twice, on ${said(had.when)} and ${said(r.when)}. Both are counted.`]);
    else if (had && (had.when === r.when || plus(had.when, 1) === r.when)) two.push([id, `${who}\u0000${had.when === r.when ? 0 : 1}`, r, `${num(r.qty)} to ${r.who} on ${said(had.when)} ${had.when === r.when ? (r.invoice && had.invoice === r.invoice ? `is on invoice ${r.invoice} twice` : "is there twice") : "is there again the day after"}. Both are counted.`]);
    else if (again && !again.settled) two.push([id, null, r, `${num(r.qty)} to ${r.who} on ${said(r.when)} is the same as their order just before. Both are counted.`]);
    last2.set(k, r); last2.set(who, r.when);
  }
  // one who often orders on days running, and not as many both days, may still be there twice: said, and not asked
  const alikes = new Map();
  for (const [, p] of two) if (p) alikes.set(p, (alikes.get(p) ?? 0) + 1);
  for (const [id, p, r, says] of two) if (!(p && alikes.get(p) > OFTEN)) doubt(id, "twice", says, after2(r) ? -r.qty : 0, -r.qty, "Look for one order invoiced twice.", r.when, Boolean(p && pairs.get(p) > OFTEN));
  if (twiceSold.size || n.rows.some((r) => r.cents < 0 && r.qty)) {
    for (const r of n.rows) if (r.cents > 0 && centsEach(r) > 0) price.set(r.code ?? r.what, centsEach(r));
    salesOut = n.rows.flatMap((r) => {
      const id = r.code ?? r.what, again = twiceSold.get(r.line);
      if (again?.sure || again?.settled) { if (!again.settled) doubt(id, "twice", said2(again, "Invoice"), after2(r) ? r.qty ?? 0 : 0, r.qty ?? 0, "Look at that invoice.", r.when); return []; }
      if (!(r.cents < 0) || !r.qty) return [r];
      // a customer's credit with a quantity is goods back. What they pay may be hidden from who reads the shelf, so it never
      // moves the count (lib/access_lists.test.mjs); where it says a price was put right, the line is marked
      const many = Math.abs(r.qty);
      if (r.when >= sold && ["money", "price"].includes(creditIs(r, price.get(id)))) doubt(id, "credit", `A credit to ${r.who} on ${said(r.when)} is for less than ${num(many)} cost them. ${many === 1 ? "It is" : "They are"} counted as sent back. If it was only money, that is ${num(many)} fewer.`, after2(r) ? many : 0, many, "Ask if they sent any back.", r.when);
      return [r.qty > 0 ? { ...r, qty: -r.qty } : r];
    });
  }

  // on one bill twice over: two lines of it, or one typed twice. lib/odd.js can't say, so both count and the line is marked
  const alike = new Map();
  const back = [], goods = [], same = [], after = (b) => b.when > (counts.get(b.item) ?? "");
  for (const b of n.bills ?? []) {
    const again = twiceBilled.get(b.line);
    if (again?.sure || again?.settled) { if (!again.settled && after(b)) doubt(b.item, "twice", said2(again, "Bill"), -(b.qty ?? 0), 0, "Look at that bill."); continue; }
    if (!b.credit) {
      goods.push(b);
      const k = JSON.stringify([b.by, b.bill ?? b.when, b.item, b.qty, b.cents]), was = alike.get(k);
      if (b.qty > 0 && after(b) && (was || again) && !again?.right) same.push([b, again ? `${num(b.qty)} on their bill${b.bill ? ` ${b.bill}` : ""} of ${said(b.when)} is the same as the bill just before. Both are counted.` : `${num(b.qty)} is on their bill${b.bill ? ` ${b.bill}` : ""} ${was === b.when ? `of ${said(b.when)} twice` : `twice, on ${said(was)} and ${said(b.when)}`}. Both are counted.`]);
      alike.set(k, b.when);
      if (b.loose && after(b)) doubt(b.item, "name", `Their bill of ${said(b.when)} calls it ${b.code}. It is counted by its name.`, b.qty ?? 0, 0, "Look at that bill.");
      continue;
    }
    const each = cost.get(b.item), is = creditIs(b, each), many = b.qty ? Math.abs(b.qty) : each > 0 ? Math.round(Math.abs(b.cents) / each) : 0;
    if (is === "money" || !b.item) continue;
    // the likelier one is counted and the other said. With no quantity the goods are not taken off
    const gone = Boolean(b.qty) && is !== "price", part = each > 0 && b.qty ? Math.round(100 * Math.abs(b.cents) / many / each) : null;
    if (after(b) && is !== "goods") doubt(b.item, "credit", !b.qty ? `Their credit of ${said(b.when)} comes to what ${num(many)} cost, with no quantity on it. Nothing is counted as sent back.`
      : `Their credit of ${said(b.when)} for ${num(many)}${part == null ? "" : ` is ${part}% of what they cost, so it`} may be goods sent back or only money. ${gone ? `${num(many)} are counted as sent back.` : "Nothing is counted as sent back."}`, gone ? -many : many, 0, "Ask if any went back.");
    if (gone) back.push({ ...b, many });
  }

  const leads = new Map(), took = new Map();
  for (const p of n.pos ?? []) if (p.received && !p.made && p.received >= p.ordered) under(leads, p.by, (Date.parse(p.received) - Date.parse(p.ordered)) / DAY);
  for (const [by, xs] of leads) { xs.sort((a, b) => a - b); took.set(by, xs[xs.length >> 1]); leads.set(by, Math.max(STALE, 3 * xs[xs.length >> 1])); }
  const usual = (o) => leads.get(o.row.by) ?? STALE;
  // a day it is promised for is not a day it came
  const orders = (n.pos ?? []).filter((row) => !row.canceled).map((row) => ({ row, who: row.by, item: row.item, ordered: row.ordered, received: row.received && row.received <= now && (!row.made || row.mark) ? row.received : null, qty: row.qty, made: row.made }));
  const canceled = (n.pos ?? []).filter((row) => row.canceled).map((row) => ({ ...row, billed: null, billed_on: null, to_come: 0 }));
  const lines = goods.map((b) => ({ row: b, who: b.by, item: b.item, when: b.when, qty: b.qty }));
  for (const o of orders) o.days = took.get(o.who) ?? 0;
  settle(orders, lines, usual);
  // two alike that two orders asked for are two deliveries
  const spokenFor = new Set(orders.flatMap((o) => o.took.filter((t) => o.took.length === 1 && t.n === t.b.qty).map((t) => t.b.row)));
  for (const [b, says] of same) if (!spokenFor.has(b)) doubt(b.item, "twice", says, b.qty, 0, "Look for one delivery billed twice.");
  // a supplier who bills by the month bills late every time: that is no news
  const lateBy = new Map();
  for (const o of orders) if (o.received && o.took.length) under(lateBy, o.who, o.took.every((t) => t.b.when > plus(o.received, LATE_BILL)));
  const billsLate = (who) => (lateBy.get(who) ?? []).filter(Boolean).length > OFTEN;

  const cameIn = new Map(), posOut = [], unmatched = [], counted = new Set((n.sheet ?? []).map((s) => s.item ?? s.code)), stocked = (id) => Boolean(id) && (n.sold.has(id) || counted.has(id)), billedFor = new Set(goods.map((b) => b.item));
  for (const o of orders) {
    const p = o.row, whole = o.received || (o.qty > 0 ? o.came >= o.qty : o.came > 0), left = whole ? 0 : o.qty > 0 ? o.qty - o.came : null;
    if (o.received) {
      // marked in: here that day, as many as were billed (more than was asked for too), or as were ordered where no bill has come for it yet
      for (const t of o.took) { o.came += t.b.left; t.b.left = 0; }
      const count = counts.get(p.item) ?? "", since = o.took.filter((t) => t.b.when > count);
      if (o.received > count && o.took.length && o.took.every((t) => t.b.when > plus(o.received, LATE_BILL))) { if (!billsLate(o.who)) doubt(p.item, "part", `Their bill of ${said(o.on)} for ${num(o.came)} is taken as the one for ${p.po ?? "an order"}, marked in on ${said(o.received)}, and adds nothing more.`, -o.came, 0, "Ask if it was a second delivery."); }
      // counted as on the shelf already, so a bill long after is either that order's or goods the count never saw
      else if (o.received <= count && since.length && since[0].b.when > plus(o.received, LATE_BILL) && !billsLate(o.who)) doubt(p.item, "part", `Their bill of ${said(since[0].b.when)} for ${num(since[0].b.qty)} is taken as the one for ${p.po ?? "an order"}, marked in on ${said(o.received)}, before your count, and adds nothing.`, -since[0].n, 0, "Ask if it was a second delivery.");
      else if (o.received <= count && since.length && o.came < o.qty) doubt(p.item, "part", `${p.po ?? "An order"} was marked in on ${said(o.received)}, before your count, for ${num(o.qty)}. Their bill of ${said(since[0].b.when)} for ${num(since[0].b.qty)} is taken as part of it and adds nothing.`, -since[0].n, 0, "Ask if it was a second delivery.");
      if (!o.came && !(o.qty > 0) && p.item && o.received > (counts.get(p.item) ?? "")) doubt(p.item, "open", `${p.po ?? "An order"} was marked in on ${said(o.received)} with no quantity on it, so it adds nothing.`, -Infinity, 0, "Look up how many came.");
      // billed in parts, all after it was marked in: the first of them may have been here when the shelf was counted
      if (o.received > count && p.ordered < count && o.took.length > 1 && o.took.every((t) => t.b.when > o.received)) doubt(p.item, "part", `${p.po ?? "An order"} is billed in ${o.took.length} parts and was marked in on ${said(o.received)}, after your count. All ${num(o.came)} are added to it.`, o.took[0].n, 0, "Look if some were in when you counted.");
      // billed on more days than one it came in parts, the last of them on the day it was marked in
      const parts = o.took.filter((t) => t.b.when < o.on && t.b.when < o.received), early = parts.reduce((t, x) => t + x.n, 0);
      for (const t of parts) under(cameIn, p.item, { day: t.b.when, qty: t.n, order: p, bill: t.b.row, part: true });
      under(cameIn, p.item, { day: o.received, qty: (o.came || Math.max(0, o.qty ?? 0)) - early, order: p, marked: true, short: o.came > 0 && o.qty > o.came ? o.qty - o.came : 0 });
    } else {
      for (const t of o.took) under(cameIn, p.item, { day: t.b.when, qty: t.n, order: p, bill: t.b.row, parts: o.took.length > 1 });
      if (left > 0 && o.came > 0) doubt(p.item, "part", `${num(o.came)} of the ${num(o.qty)} on ${p.po ?? `the order of ${said(p.ordered)}`} are billed. The other ${num(left)} are counted as still to come.`, left, 0, "Ask if the rest is coming.");
      if (left === 0 && o.took.some((t) => t.b.qty !== t.n)) doubt(p.item, "part", `${p.po ?? `The order of ${said(p.ordered)}`} for ${num(o.qty)} is taken to be all in, by ${o.took.length > 1 ? "bills" : "a bill"} for ${o.took.map((t) => num(t.b.qty)).join(" and ")}.`, -o.qty, 0, "Look at what came against it.");
      if (p.stands && p.stands.qty !== p.qty && left > 0) doubt(p.item, "open", `${p.stands.po} was made here for ${num(p.stands.qty)}, and ${p.po ?? "an order"} in your files is for ${num(p.qty)}. They are taken to be one order.`, -left, 0, "Look if there are two.");
    }
    const more = { billed: o.came || null, billed_on: o.on, to_come: left };
    if (!p.made || o.received) posOut.push({ ...p, received: o.received ?? (today ? null : p.received), ...more });
    else {
      // part of it came: what came and what is still to come are two lines
      if (o.came > 0) posOut.push({ ...p, qty: o.came, received: o.on, billed: o.came, billed_on: o.on, to_come: 0 });
      if (left > 0) posOut.push({ ...p, line: o.came > 0 ? p.line + 1 : p.line, qty: left, received: null, billed: null, billed_on: null, to_come: left, ...(p.lapses < (end < now ? end : now) ? { lapsed: true } : {}) });
    }
    if (left !== 0 && !(p.item && (stocked(p.item) || billedFor.has(p.item)))) unmatched.push({ ...p, to_come: left });
    // marked in, not billed yet, and no telling what it was
    else if (o.received && !p.item && !o.came && o.received > since) unmatched.push({ ...p, to_come: p.qty });
  }
  posOut.push(...canceled);
  // what a bill brought that no order asked for; more than was ordered came with the order marked in
  for (const l of lines) if (l.left > 0 && l.item) under(cameIn, l.item, { day: l.when, qty: l.left, bill: l.row });
  // a supplier who bills by the month, or puts several deliveries on one bill, says nothing of the day the goods came:
  // before the count as easily as after, and what came since their last bill is on no file
  const billed = new Map(), asked = new Set(orders.map((o) => o.who)), monthEnd = (d) => plus(d, 2).slice(0, 7) !== d.slice(0, 7), month = (d) => d.slice(0, 7);
  for (const b of goods) if (b.when >= plus(now, -YEAR) && b.by) under(billed, b.by, b);
  const inLots = new Map();
  for (const [who, bs] of billed) {
    const days = [...new Set(bs.map((b) => b.when))].sort(), ends = days.filter(monthEnd), months = new Set(days.map(month)), at = days.map((d) => Number(d.slice(8))).sort((x, y) => x - y), mid = at[at.length >> 1];
    // the same item on two lines of one bill, on bill after bill: each line is a delivery
    const on = new Map(), several = new Set();
    for (const b of bs) if (b.bill && b.item) under(on, `${b.bill}\u0000${b.item}`, b);
    for (const xs of on.values()) if (new Set(xs.map((x) => x.qty)).size > 1) several.add(xs[0].bill);
    if (new Set(ends.map(month)).size > OFTEN && ends.length >= MOSTLY * days.length) inLots.set(who, { how: "They bill at the end of the month", last: ends.at(-1), end: true });
    else if (months.size >= SAME_DAY.months && days.length === months.size && at.filter((d) => Math.abs(d - mid) <= SAME_DAY.off).length >= MOSTLY * at.length) inLots.set(who, { how: "They bill once a month", last: days.at(-1) });
    else if (several.size > OFTEN) inLots.set(who, { how: "They put several deliveries on one bill", last: days.at(-1) });
  }
  if (inLots.size) {
    const by = new Map();
    for (const l of lines) if (inLots.has(l.who) && l.item && counts.has(l.item)) by.set(l.item, l.who);
    for (const [item, who] of by) {
      const { how, last, end } = inLots.get(who), day = counts.get(item);
      // the bill after the count holds what came before it too
      const xs = (cameIn.get(item) ?? []).filter((x) => x.bill && x.bill.by === who && x.day > day && (end ? monthEnd(x.day) && month(x.day) === month(day) : x.day <= plus(day, 31))), many = xs.reduce((t, x) => t + x.qty, 0);
      if (many > 0) doubt(item, "billed", `${how}. ${num(many)} on their bill of ${said(xs[0].day)} are added to your count of ${said(day)}.`, many, 0, "Look if they were in when you counted.");
      // with no orders of theirs kept, what came since the last bill is on no file
      const from = day > last ? day : last;
      if (!asked.has(who) && plus(from, LATE_BILL) < now) doubt(item, "unbilled", `${how}, so nothing that came since ${said(from)} is counted.`, -Infinity, 0, "Count it again, or send what came.");
    }
  }
  for (const b of back) under(cameIn, b.item, { day: b.when, qty: -b.many, bill: b, back: true });

  // a name that is near one of the items and not surely it is said on that item, since what it brings is not counted
  const loose = [...unmatched.map((p) => ({ x: p, says: (y) => `${y.po ? `${y.po} has` : `An order of ${said(y.ordered)} has`} ${y.qty > 0 ? num(y.qty) : "some"} of "${y.what}", which may be this. It is not counted.`, less: -(p.qty ?? 0) })),
    ...goods.filter((b) => !stocked(b.item) && b.what && b.qty > 0 && b.when > since).map((b) => ({ x: b, says: (y) => `Their bill of ${said(y.when)} has ${num(y.qty)} of "${y.what}", which may be this. It is not counted.`, less: -b.qty })),
    ...(n.sheet ?? []).filter((s) => !n.sold.has(s.item ?? s.code) && s.what).map((s) => ({ x: s, says: (y) => `Your count has ${num(y.onHand)} of "${y.what}", which may be this. It is not counted.`, less: -s.onHand }))].filter((l) => l.x.what).slice(0, 300);
  if (loose.length) {
    const find = nearest(n.pool.map(([id, name]) => ({ ...readName(name), id })), (x) => x.id);
    for (const { x, says, less } of loose) { const hit = find({ ...readName(x.what), x }); if (hit.best && hit.score >= OFFER && !n.refused("item", x.what, hit.best.id)) doubt(hit.best.id, "name", says(x), less, 0, "Look if it is the same item."); }
  }
  for (const s of n.sheet ?? []) if (s.loose) doubt(s.item, "name", `Your count calls it ${s.code}. It is counted by its name.`, s.onHand, 0, "Look if it is the same item.");
  for (const p of posOut) if (p.loose && p.to_come !== 0) doubt(p.item, "name", `${p.po ?? `The order of ${said(p.ordered)}`} calls it ${p.code}. It is counted by its name.`, p.to_come ?? 0, 0, "Look if it is the same item.");
  return { rows: salesOut, bills: goods, all: n.bills, sheet: n.sheet, pos: pos ? posOut : null, in: cameIn, doubts, unmatched, ahead, now, supplier: n.supplier };
}, 4);
/** now: the real day, where the caller knows it and the files don't carry it. Files read here once are not read again. */
export const cameOf = (inputs, asOf = null, now = null) => inputs?.came ?? read(inputs ?? {}, (now ?? nowOf(inputs, asOf)) || newest(inputs));
/** With no invoice and no day given, the newest day the other files have. */
const newest = (i) => [...(i?.sheet ?? []).map((s) => s.counted), ...(i?.pos ?? []).map((p) => p.received ?? p.ordered), ...(i?.bills ?? []).map((b) => b.when)].filter(Boolean).sort().at(-1) ?? "2000-01-01";
