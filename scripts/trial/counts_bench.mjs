/**
 * This week's orders (lib/buying.js) set beside the right answer, in small shops made at random (docs/build/PROVING.md).
 * Every shop has a true story first: what was sold, what came in on what day, what was counted, what was sent back. The
 * files are then written from it the way people keep them: orders marked in or not, bills early or late, an order that
 * came in part, an invoice typed twice, a price put right, a line dated next year, two spellings of a code, an order with
 * only a name, a customer who orders the same two days running every week, a supplier who bills weeks late or once a month,
 * two shelves counted on two days, a shelf counted twice on one. The widest shops, which are the ones it runs on unless told
 * otherwise, also buy by the box what they sell by the one, leave quantities off sales, write how many of an order came and
 * not the day, change supplier, send bills and orders that stop weeks ago, have a season that starts anywhere in the months
 * ahead, and sell one item under two codes. The right order is worked out here from the true story, by the rule in docs/build/DOCUMENTS.md, and reads
 * nothing from lib/stock.js or lib/came.js.
 *
 *   node scripts/trial/counts_bench.mjs [--shops 2000] [--from 1]   about 20 seconds; writes .cache/trial/counts_bench.json
 *   node scripts/trial/counts_bench.mjs --easy                       the shops without what was added on 2026-12-22
 *   node scripts/trial/counts_bench.mjs --before                     with that, and without what was added on 2026-12-23
 *   node scripts/trial/counts_bench.mjs --units                      with prices by the hundred and suppliers who changed to boxes as well
 *   node scripts/trial/counts_bench.mjs --trades                     with makers' materials bought by the bag and used by the pound, and goods
 *                                                                    sold by the dozen or the pair and bought by the case, as well
 *   node scripts/trial/counts_bench.mjs --asked                      before the owner answers: what is on its way where no orders are kept
 *   node scripts/trial/counts_bench.mjs --shop 41                    one shop: every item that differs, and its story
 *
 * A shop is exact when every quantity is the right one, to the unit. Else each item that differs either says so by name
 * ("Check the number", or among the ones not ordered), or it does not. "Runs out soon" or "the price rose" on a wrong line
 * does not count, and nor does the one line for a whole file too short to show a season. The shops wrong with nothing said
 * are the ones that matter, those off by a quarter and by a case first: a smaller doubt is left unsaid on purpose
 * (lib/stock.js MUCH). How often a right line is marked is said too, since a mark on everything tells nobody anything.
 * What is said once above the orders of all of a supplier's lines (when its bills come, how often it is ordered from) names
 * the supplier and what it does to the number, so a line it is true of is not wrong with nothing said; it is counted apart.
 * Since 2026-12-23 no amount shows until what is on its way is known, so the owner of a shop that keeps no orders answers
 * that here, truly; before, it was not in the right order and the line said it might be missing.
 */
import path from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { seatOf } from "../../lib/access.js";
import { buyingOf, weekOf } from "../../lib/buying.js";
import { withMade } from "../../lib/made_orders.js";
import { ontologyOf } from "../../lib/ontology.js";
import { mapFor } from "../../lib/owner_business.js";
import { AMOUNTS } from "../../lib/order_amounts.js";

// what is held here is the amounts to order, which are off until they are switched on
AMOUNTS.on = true;

const here = fileURLToPath(import.meta.url), DAY = 864e5, END = Date.parse("2026-05-29T00:00:00Z");
/** Days are numbers from the last invoice's: 0 is Friday May 29, 2026. */
const iso = (d) => new Date(END + d * DAY).toISOString().slice(0, 10), workday = (d) => ![0, 6].includes(new Date(END + d * DAY).getUTCDay());
const sum = (xs) => xs.reduce((a, b) => a + b, 0), middle = (xs) => { const s = [...xs].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const NAMES = ["Hex nuts 3/8", "Hex nuts 1/2", "Shop towels", "Cable ties 8 in", "Cable ties 11 in", "Brass elbow", "Safety gloves large", "Safety gloves medium", "Packing tape clear", "Wood screws #8", "Paint roller", "Hose clamp"];
const WHO = ["Fenwick Steel", "Harlow Machine", "Tern Joinery", "Oxbow Foods", "Pell & Daughters"], SUPPLIERS = ["NORDEN SUPPLY", "ASHBY TRADE", "KESTREL WHOLESALE"];

function random(seed) {
  let a = seed * 2654435761 >>> 0;
  const u = () => { a = a + 0x6D2B79F5 >>> 0; let t = Math.imul(a ^ a >>> 15, a | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  for (let i = 0; i < 5; i++) u();
  const int = (lo, hi) => lo + Math.floor(u() * (hi - lo + 1));
  return { u, int, one: (xs) => xs[int(0, xs.length - 1)], yes: (p) => u() < p };
}

/** Was it that item's season on that day last year? */
const inSeason = (item, d) => Boolean(item.season) && (item.busy ? d >= item.busy[0] && d <= item.busy[1] : d > -364 && d <= -364 + 42);
/** As many as come in whole boxes, where it comes in boxes. */
const boxed = (item, q) => (item.box ? Math.max(1, Math.round(q / item.box.n)) * item.box.n : q);
/** How many suppliers send the bill with the goods. */
const AT_ONCE = 0.75;
/** One shop: what really happened, and the files its owner keeps of it. newer: false leaves out what was added on 2026-12-22, for the shops the limit of 2 in 300 was set on. */
export function shopOf(seed, { newer = true, wide = newer, units = false, trades = false, told = true } = {}) {
  // the second stream is for what was added on 2026-12-22, so the shops from before then keep their stories
  const r = random(seed), extra = newer ? random(seed + 5e6) : { yes: (p) => p === AT_ONCE }, { int, one, yes } = r, today = one([0, 1, 2, 3, 3, 4, 6, 10]), long = yes(0.12), start = long ? -480 : yes(0.15) ? -int(30, 90) : -int(112, 170);
  const marks = one([1, 1, 0.5, 0]), jitter = yes(0.5), hasPos = yes(0.88), names = [...NAMES].sort(() => r.u() - 0.5), rows = [], bills = [], pos = [], sheet = [], made = [], story = [];
  // the third stream, for what was added on 2026-12-23
  const turn = random(seed + 17e6), kind = random(seed + 29e6), recipes = [], w = random(seed + 9e6), has = (p) => wide && w.yes(p), blanks = has(0.15) ? w.one([0.05, 0.15, 0.3]) : 0, saysHowMany = hasPos && has(0.25), stops = has(0.08) ? w.int(25, 70) : 0;
  let line = 1, number = 1000;
  const suppliers = SUPPLIERS.slice(0, int(1, 3)).map((name) => ({ name, lead: int(4, 21), every: int(9, 26), orders: [], bills: extra.yes(AT_ONCE) ? "at once" : extra.one(["late", "monthly", "monthly", "one line a month"]), owed: [] }));
  const items = Array.from({ length: int(2, 6) }, (_, i) => {
    const cost = int(100, 2000), item = { code: `${one(["A", "B", "HX"])}-${10 + i}${one(["", "B", " X"])}`, what: names[i], supplier: one(suppliers), cost, price: Math.round(cost * 1.6), often: one([1, 0.7, 0.4, 0.15]), size: int(5, 40), sales: [], came: [], coming: [], tags: new Set() };
    item.pace = item.often * item.size * 5 / 7;
    if (!long && start <= -112 && yes(0.18)) { item.launch = -int(6, 75); item.tags.add("new"); }
    else if (!long && start <= -112 && item.often >= 0.4 && yes(0.12)) { const from = -int(50, 100); item.closed = [from, from + int(28, 45)]; item.tags.add("gap"); }
    if (long && item.often >= 0.4 && yes(0.3)) { item.season = one([0.3, 2.5]); item.tags.add("season"); }
    // last year's rush began on some day of the three months ahead, or a week ago
    if (item.season && wide) { const from = -364 + w.int(-7, 90); item.busy = [from, from + w.int(28, 60)]; }
    if (has(0.12)) { item.box = { n: w.one([6, 10, 12, 24, 50, 100]), as: w.one(["BX/n", "column", "BX", "BX", "", "", ""]), ordersToo: w.yes(0.8) }; item.tags.add("boxes"); if (units && turn.yes(0.6)) { item.box.since = -turn.int(2, 90); item.tags.add("boxes since"); } }
    if (suppliers.length > 1 && has(0.12)) { item.was = w.one(suppliers.filter((s) => s !== item.supplier)); item.since = -w.int(8, 70); item.tags.add("changed supplier"); }
    if (has(0.08)) { item.other = w.one([item.code.toLowerCase(), item.code.replace("-", ""), item.code.replace("-", " "), item.code.replace("-", "-0")]); item.tags.add("two codes"); }
    // trades: in no other shop, so the ones the limits were set on stay as they were. sold: the unit it is sold and counted in; holds: how many single ones that is
    if (trades && !item.box && kind.yes(0.5)) {
      item.other = null;
      if (kind.yes(0.5)) { item.per = kind.one([0.5, 2, 3, 5]); item.box = { n: kind.one([10, 25, 50, 130]), word: "BG", as: kind.one(["", "", "BX", "BX/n", "column"]), ordersToo: true }; item.tags.add("material"); }
      else { const [sold, holds] = kind.one([["DZ", 12], ["DZ", 12], ["PR", 2]]), n = kind.one(sold === "DZ" ? [2, 6, 12, 15, 24] : [12, 36, 72, 100]); item.box = { n, says: kind.yes(0.5) ? n : n * holds, word: "CS", as: kind.one(["BX/n", "BX/n", "column", "BX"]), ordersToo: true, sold }; item.tags.add("dozen or pair"); }
    }
    return item;
  });
  const tell = (item, tag, says) => { item.tags.add(tag); story.push(`${item.code} ${tag}: ${says}`); };
  /** The code or name as somebody typed it. */
  const typed = (item, where, name = 0.06) => {
    if (yes(name)) { const other = item.what.split(" "), way = int(0, 2), what = way === 0 ? item.what : way === 1 ? item.what.toUpperCase() : [...other.slice(1), other[0]].join(" "); tell(item, "name", `${where} says only "${what}"`); return { code: null, what }; }
    if (yes(0.08)) { const code = one([item.code.toLowerCase(), item.code.replace("-", ""), item.code.replace("-", " "), ` ${item.code} `.trim().replace(/\s/g, "")]); tell(item, "code", `${where} says ${code}`); return { code, what: item.what }; }
    return { code: item.code, what: item.what };
  };

  // what sold, a customer's day on one invoice
  const papers = new Map();
  for (const item of items) for (let d = item.launch ?? start; d <= 0; d++) {
    if (!workday(d) || !yes(item.often) || (item.closed && d >= item.closed[0] && d <= item.closed[1])) continue;
    const seasonal = inSeason(item, d) ? item.season : 1, qty = Math.max(1, Math.round(int(1, 2 * item.size - 1) * seasonal));
    item.sales.push({ day: d, qty });
    const who = one(WHO), k = `${d}|${who}`;
    if (!papers.has(k)) papers.set(k, `I${++number}`);
    rows.push({ line: ++line, invoice: papers.get(k), when: iso(d), who, code: item.code, what: item.what, qty, unitCents: item.price, cents: qty * item.price });
  }
  // one customer who takes the same two days running every week, each on its own invoice
  for (const item of items) if (extra.yes(0.1)) {
    const [a, b] = extra.one([[4, 5], [1, 2]]), qty = extra.int(5, 30), who = "Cafe Uno";
    for (let d = item.launch ?? start; d <= 0; d++) if ([a, b].includes(new Date(END + d * DAY).getUTCDay()) && !(item.closed && d >= item.closed[0] && d <= item.closed[1])) {
      const n = Math.max(1, Math.round(qty * (inSeason(item, d) ? item.season : 1)));
      item.sales.push({ day: d, qty: n }); rows.push({ line: ++line, invoice: `I${++number}`, when: iso(d), who, code: item.code, what: item.what, qty: n, unitCents: item.price, cents: n * item.price });
    }
    item.pace += (2 * qty) / 7; tell(item, "two days running", `${qty} to ${who}, every week`);
  }
  // a material is never sold: what is made of it is, and so many of it go into each
  for (const item of items) if (item.per) {
    const made = `${item.what} kit`; recipes.push({ id: `R-${item.code}`, made, item: item.what, qty_per: item.per });
    for (const x of rows) if (x.code === item.code) Object.assign(x, { code: `K-${item.code}`, what: made, unitCents: Math.round(item.price * item.per), cents: x.qty * Math.round(item.price * item.per) });
    for (const x of item.sales) x.qty *= item.per;
    item.pace *= item.per; story.push(`${item.code} is a material: ${item.per} in each ${made}`);
  }
  // the shop is open every weekday, and its last invoice is on day 0
  for (const d of [start, 0]) rows.push({ line: ++line, invoice: `I${++number}`, when: iso(d), who: WHO[0], code: "FRT", what: "Freight", qty: null, unitCents: null, cents: 2500 });

  // what was ordered and what came
  const billed = (item, day, qty, more = {}) => { if (day <= today) bills.push({ ...(item.box ? {} : { unit: "EA" }), line: ++line, bill: more.bill ?? `B${++number}`, when: iso(day), supplier: (more.from ?? item.supplier).name, ...typed(item, "a bill", 0.03), qty, unitCents: item.cost, cents: qty * item.cost, credit: false, ...Object.fromEntries(Object.entries(more).filter(([k]) => k !== "from")) }); return day <= today; };
  for (const s of suppliers) {
    const own = items.filter((i) => i.supplier === s || i.was === s), from = (i, d) => (i.was && d < i.since ? i.was : i.supplier) === s;
    if (!own.length) continue;
    for (let d = Math.max(start, -160) + int(0, s.every); d <= today; d += Math.max(4, s.every + int(-4, 4))) {
      const lines = own.filter((i) => from(i, d) && (i.launch ?? -999) - s.lead <= d && yes(0.75));
      if (!lines.length) continue;
      const lead = Math.max(1, Math.round(s.lead * (jitter ? 0.75 + 0.5 * r.u() : 1))), part = yes(0.12) ? int(4, 14) : 0, ours = hasPos && d >= today - 24 && yes(0.12), mark = !ours && yes(marks), lost = !ours && !mark && yes(0.03) && d + s.lead + 9 <= today;
      const days = part ? [d + lead, d + lead + part] : [d + lead], done = days.at(-1) <= today && !lost, late = hasPos && yes(0.12) ? int(-3, 6) : 0, unbilled = hasPos && mark && yes(0.06), po = `PO-${++number}`;
      const order = { day: d, received: mark && done ? days.at(-1) : null, ours };
      s.orders.push(order);
      const kept = [];
      for (const item of lines) {
        const qty = boxed(item, Math.max(2, Math.round(item.pace * s.every * (0.7 + 0.6 * r.u())))), first = part ? Math.min(qty, boxed(item, Math.max(1, Math.floor(qty * (0.3 + 0.4 * r.u()))))) : qty, few = !part && mark && done && !unbilled && yes(0.05) ? int(1, Math.max(1, qty >> 2)) : 0, short = item.box ? 0 : few;
        if (!(item.lastDay > d)) { item.lastDay = d; item.last = s; }
        const comes = part ? [first, qty - first] : [qty - short];
        comes.forEach((q, i) => {
          if (lost || !(q > 0)) return;
          if (days[i] <= today) item.came.push({ day: days[i], qty: q, by: s }); else { item.coming.push(q); (item.road ??= []).push({ q, by: s }); if (ours) (item.made ??= []).push(q); }
          if (days[i] > today || (unbilled && done)) return;
          const here = item.came.at(-1);
          if (s.bills === "at once") { here.billed = billed(item, Math.max(d + 1, days[i] + late), q, { from: s }); return; }
          if (s.bills === "late") here.billed = billed(item, days[i] + extra.int(15, 30), q, { from: s });
          else { const x = new Date(END + days[i] * DAY); s.owed.push({ item, q, here, on: Math.round((Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0) - END) / DAY) }); }
          if (days[i] > today - 60) tell(item, s.bills === "late" ? "late bill" : "monthly bill", `${q} of ${po}, came ${iso(days[i])}`);
        });
        if (part && days[0] > today - 60) tell(item, "part", `${po} of ${iso(d)}, ${qty}: ${comes.join(" and ")} on ${days.map(iso).join(" and ")}`);
        if (late && days[0] > today - 60) tell(item, "bill day", `${po} of ${iso(d)} came ${days.map(iso).join(" and ")}, billed ${late} days off`);
        if (lost && d > today - 90) tell(item, "lost", `${po} of ${iso(d)}, ${qty}, never came`);
        if (short) tell(item, "short", `${po} of ${iso(d)}: ${qty} asked, ${comes[0]} came`);
        kept.push({ item, qty, got: lost ? 0 : sum(comes.filter((q, i) => days[i] <= today)) });
      }
      // one whose file says how many came says that it was ordered, and when
      order.said = saysHowMany && !ours && kept.some((k) => k.got > 0);
      if (ours) {
        made.push({ n: made.length + 1, run: `r${made.length}`, po, supplier: s.name, day: iso(d), since: iso(Math.min(d, 0)), lead_days: s.lead, lines: kept.map(({ item, qty }) => ({ code: item.code, item: item.what, what: item.what, qty })) });
        for (const { item, qty } of kept) tell(item, "ours", `${po} of ${iso(d)}, ${qty}, due ${iso(d + lead)}`);
        if (yes(0.4)) for (const { item, qty } of kept) pos.push({ line: ++line, po: `T-${number}`, supplier: s.name, code: item.code, what: item.what, qty, ordered: iso(d), received: null });
      } else for (const { item, qty } of kept) pos.push({ line: ++line, po, ...(item.box ? {} : { unit: "EA" }), supplier: s.name, ...typed(item, po, 0.08), qty, ordered: iso(d), received: order.received == null ? null : iso(order.received), ...(saysHowMany ? { came: kept.find((k) => k.item === item).got } : {}) });
    }
    // the month's deliveries on one bill, a line each or all on one
    for (const x of s.owed) x.here.billed = x.on <= today;
    if (s.bills === "monthly") for (const x of s.owed) billed(x.item, x.on, x.q, { from: s, bill: `M${s.name[0]}${x.on}` });
    else for (const [on, xs] of Map.groupBy(s.owed, (x) => x.on)) for (const [item, ys] of Map.groupBy(xs, (x) => x.item)) billed(item, on, sum(ys.map((y) => y.q)), { from: s, bill: `M${s.name[0]}${on}` });
    // bought without an order
    for (const item of own) if (yes(0.15)) { const day = int(-40, today), qty = boxed(item, Math.max(1, Math.round(item.pace * 7))); if (!from(item, day)) continue; item.came.push({ day, qty, by: s, billed: true }); billed(item, day, qty, { from: s }); tell(item, "no order", `${qty} on ${iso(day)}`); }
  }

  // what was counted, at the end of a day
  const day = yes(0.3) ? int(1, Math.max(1, today)) : -int(0, 40), counted = Math.min(day, today);
  for (const item of items) {
    item.counted = counted; item.count = Math.round(item.pace * int(0, 45));
    // nothing leaves a shelf that is not on it: what sold after the count was there, or had come by then
    let left = item.count, least = 0;
    for (const x of [...item.came.map((c) => [c.day, 0, c.qty]), ...item.sales.map((v) => [v.day, 1, -v.qty])].filter((x) => x[0] > counted).sort((a, b) => a[0] - b[0] || a[1] - b[1])) least = Math.min(least, left += x[2]);
    item.count -= least;
    // nor before it: what came by then and was not sold yet was on it
    let was = item.count, under = 0;
    for (const x of [...item.came.map((c) => [c.day, 0, c.qty]), ...item.sales.map((v) => [v.day, 1, -v.qty])].filter((x) => x[0] <= counted).sort((a, b) => b[0] - a[0] || b[1] - a[1])) under = Math.min(under, was -= x[2]);
    item.count -= under;
    const names_ = item.was ? w.one([item.was, item.supplier, null]) : item.supplier, base = { supplier: names_?.name ?? null, casePack: yes(0.2) ? one([6, 12, 24]) : null, minOrder: yes(0.1) ? 50 : null, quotedLead: (names_ ?? item.last ?? item.supplier).lead };
    Object.assign(item, { casePack: base.casePack, minOrder: base.minOrder });
    const put = (d, onHand, more = {}) => sheet.push({ line: ++line, code: item.code, what: item.what, onHand, counted: iso(d), ...base, ...more });
    if (yes(0.15)) { put(counted - int(5, 30), int(0, 300)); item.tags.add("older count"); }
    if (item.count > 3 && extra.yes(0.04)) { const a = extra.int(1, item.count - 1), apart = extra.int(1, 3); put(counted - apart, a); put(counted, item.count - a); tell(item, "two days' counts", `${a} and ${item.count - a}, ${apart} days apart`); }
    else if (extra.yes(0.04)) { const was = item.count + extra.int(1, 40); put(counted, was); put(counted, item.count); tell(item, "counted twice", `${was}, then ${item.count}`); }
    else if (item.count > 3 && yes(0.2)) { const a = int(1, item.count - 1); put(counted, a); put(counted, item.count - a, yes(0.3) ? { code: item.code.toLowerCase() } : {}); tell(item, "two shelves", `${a} and ${item.count - a}`); }
    else put(counted, item.count, yes(0.1) ? { code: item.code.replace("-", "") } : {});
  }

  // what went wrong or came back
  const back = (item, d, qty) => { rows.push({ line: ++line, invoice: `C${++number}`, when: iso(d), who: one(WHO), code: item.code, what: item.what, qty: -qty, unitCents: item.price, cents: -qty * item.price }); };
  for (const item of items) {
    const mine = rows.filter((x) => x.what === item.what && x.when > iso(-45));
    if (mine.length && yes(0.1)) { const x = one(mine), n = Math.max(1, x.qty >> 1), d = Math.min(0, Math.round((Date.parse(x.when) - END) / DAY) + int(1, 6)); back(item, d, n); item.sales.push({ day: d, qty: -n }); tell(item, "return", `${n} on ${iso(d)}`); }
    if (mine.length && yes(0.1)) { const x = one(mine); rows.push({ line: ++line, invoice: `C${++number}`, when: x.when, who: x.who, code: item.code, what: item.what, qty: -x.qty, unitCents: Math.round(item.price * 0.1), cents: -x.qty * Math.round(item.price * 0.1) }); tell(item, "price put right", `on ${x.qty} sold`); }
    if (mine.length && yes(0.12)) { const x = one(mine), later = int(0, 3), d = Math.min(0, Math.round((Date.parse(x.when) - END) / DAY) + later); for (const y of rows.filter((y) => y.invoice === x.invoice && y.when === x.when)) rows.push({ ...y, line: ++line, when: iso(d) }); tell(item, "invoice twice", `${x.invoice}, ${x.qty}, on ${x.when} and ${iso(d)}`); }
    if (mine.length && yes(0.06)) { const x = one(mine), d = Math.min(0, Math.round((Date.parse(x.when) - END) / DAY) + int(0, 1)), real = yes(0.5); rows.push({ ...x, line: ++line, invoice: `I${++number}`, when: iso(d) }); if (real) item.sales.push({ day: d, qty: x.qty }); tell(item, real ? "same order again" : "invoice twice, new number", `${x.qty} on ${x.when} and ${iso(d)}`); }
    const bought = bills.filter((b) => b.what?.toLowerCase() === item.what.toLowerCase() && b.when > iso(-45));
    if (bought.length && yes(0.12)) { const b = one(bought), d = Math.min(today, Math.round((Date.parse(b.when) - END) / DAY) + int(0, 4)); bills.push({ ...b, line: ++line, when: iso(d) }); tell(item, "bill twice", `${b.bill}, ${b.qty}, on ${b.when} and ${iso(d)}`); }
    if (bought.length && yes(0.18)) {
      const b = one(bought), d = Math.min(today, Math.round((Date.parse(b.when) - END) / DAY) + int(1, 12)), kind = one(["goods", "money", "money", "no quantity", "unsure"]), n = item.box ? Math.max(1, b.qty / item.box.n >> 1) * item.box.n : Math.max(1, b.qty >> 1);
      const each = kind === "goods" ? item.cost : kind === "unsure" ? Math.round(item.cost * 0.6) : Math.round(item.cost * 0.15), went = kind === "goods" || (kind === "unsure" && yes(0.5));
      bills.push({ ...b, line: ++line, bill: `C${++number}`, when: iso(d), qty: kind === "no quantity" ? null : -n, unitCents: each, cents: -n * each, credit: true });
      if (went) item.came.push({ day: d - (yes(0.3) ? int(1, 8) : 0), qty: -n, billed: true });
      tell(item, `credit, ${kind}`, `${n} on ${iso(d)}, ${went ? "sent back" : "only money"}`);
    }
    for (const [file, list, key] of [["invoice", rows, "when"], ["bill", bills, "when"], ["order", pos, "ordered"], ["count", sheet, "counted"]]) if (yes(0.025)) {
      const all = list.filter((x) => x.what === item.what && x[key] > iso(-60) && !x.credit && x.cents !== 0 && !(x.qty < 0));
      if (all.length) { const x = one(all), was = x[key]; x[key] = `2027${was.slice(4)}`; tell(item, "next year", `the ${file} of ${was} says 2027`); }
    }
  }
  // what the files say otherwise than it was: boxes for eaches, no quantity, how many came, another code, and an end weeks ago
  const called = (x) => items.find((i) => i.code === x.code || i.what.toLowerCase() === x.what?.toLowerCase() || (x.code && i.code.replace(/\W/g, "").toLowerCase() === x.code.replace(/\W/g, "").toLowerCase()) || i.what.split(" ").sort().join(" ").toLowerCase() === x.what?.split(" ").sort().join(" ").toLowerCase());
  if (wide) {
    for (const [list, bill] of [[bills, true], [pos, false]]) for (const x of list) {
      const item = called(x), box = item?.box, from = box?.since == null ? "" : iso(box.since);
      if (box && x.qty != null && (bill || box.ordersToo) && (x.when ?? x.ordered) >= from) { x.qty /= box.n; if (x.came != null) x.came /= box.n; if (bill) x.unitCents *= box.n; const word = box.word ?? "BX", says = box.says ?? box.n; Object.assign(x, box.as === "BX/n" ? { unit: `${word}/${says}` } : box.as === "column" ? { unit: word, pack: says } : box.as === "BX" ? { unit: word } : {}); }
    }
    for (const x of rows) { const item = called(x); if (item?.box?.sold) x.unit = item.box.sold; if (item?.other && w.yes(0.25)) x.code = item.other; if (blanks && item && x.qty > 0 && w.yes(blanks)) { x.qty = null; if (w.yes(0.5)) x.unitCents = null; item.tags.add("no quantity"); } }
    if (saysHowMany) for (const x of pos) if (x.came != null) { if (!(x.received && x.came === x.qty)) { x.got = x.came; if (x.got < x.qty) x.received = null; } delete x.came; const item = called(x); if (x.got > 0 && x.got < x.qty) item?.tags.add("came in part, said"); }
    if (stops) {
      const last = iso(today - stops); for (const list of [bills, pos]) for (let i = list.length - 1; i >= 0; i--) if ((list[i].when ?? list[i].ordered) > last) list.splice(i, 1);
      for (const x of pos) if (x.received > last) { x.received = null; delete x.got; } for (const item of items) item.tags.add("files stop"); story.push(`bills and orders stop on ${last}`);
    }
    for (const item of items) for (const k of ["box", "was", "other", "busy"]) if (item[k]) story.push(`${item.code} ${k}: ${JSON.stringify(k === "was" ? [item.was.name, item.supplier.name, iso(item.since)] : k === "busy" ? item.busy.map(iso) : item[k])}`);
  }
  // units: priced by the hundred or thousand, or bought in ones until a day and in boxes from then on. In no other shop, so
  // the ones the limits were set on stay as they were
  if (units) {
    const v = random(seed + 13e6);
    for (const item of items) {
      const mine = (xs) => xs.filter((x) => called(x) === item && x.qty != null);
      if (item.box) continue;
      if (v.yes(0.3)) {
        const by = v.one([100, 100, 1000]), word = v.one([by === 100 ? "C" : "M", by === 100 ? "C" : "M", by === 100 ? "/100" : "/1000", null]), short = v.yes(0.35), onOrder = v.yes(0.5), blank = word && v.yes(0.3);
        for (const x of mine(bills)) { x.unitCents *= by; if (short) x.qty /= by; if (word) x.unit = word; if (blank) { x.cents = Math.round(x.qty * x.unitCents); x.worked = true; } }
        for (const x of mine(pos)) { if (short && onOrder) { x.qty /= by; for (const k of ["came", "got"]) if (x[k] != null) x[k] /= by; } if (word && (onOrder || !short)) x.unit = word; }
        item.tags.add("by the hundred"); story.push(`${item.code} by the ${by}: ${JSON.stringify({ word, short, onOrder, blank })}`);
      }
    }
  }
  // what the owner answered today, truly (told): what the count is in, and what is on its way that no file shows. Where
  // orders are kept, nothing else is
  const kept = hasPos && pos.length > 0, way = (i, s) => (kept ? 0 : sum((i.road ?? []).filter((x) => x.by === s).map((x) => x.q)) + sum(i.came.filter((c) => (c.by ?? i.supplier) === s && c.day > i.counted && (!c.billed || (stops && c.day > today - stops))).map((c) => c.qty)));
  const answers = told ? { count: { day: iso(today), in: "singles", items: [] }, coming: suppliers.map((s) => ({ supplier: s.name, day: iso(today), lines: items.flatMap((i) => { const qty = way(i, s); return qty > 0 ? [{ item: i.what, code: i.code, qty }] : []; }) })) } : {};
  const setup = { business: "Invented Supply", ...(made.length || told ? { paperwork: { ...(made.length ? { orders: made } : {}), ...answers } } : {}), ...(recipes.length ? { entered: { material: recipes } } : {}) }, by = (k) => (a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : a.line - b.line);
  return { seed, items, suppliers, story, start, today, told, hasPos: kept, inputs: { rows: rows.sort(by("when")), bills: bills.sort(by("when")), pos: hasPos ? pos.sort(by("ordered")) : null, sheet, setup, files: {}, today: iso(today) } };
}

/**
 * The days that say how often they are ordered from: every order placed, marked in or not. Where no orders are kept, the days
 * the goods came that their bills on file are for, which is as near as the files go; and where all of a month is on one bill nothing says, so it is a week.
 */
const orderedOn = (s, shop) => (shop.hasPos ? s.orders.map((o) => o.day) : ["monthly", "one line a month"].includes(s.bills) ? [] : shop.items.flatMap((i) => i.came.filter((c) => c.by === s && c.billed).map((c) => c.day)));

/** How many of one item to order today, from what really happened (docs/build/DOCUMENTS.md, "This week's orders"), and the sums under it. */
export function rightOrder(item, shop) {
  const { today } = shop, s = item.last ?? item.supplier, window = Math.min(112, 1 - shop.start), sold = item.sales.filter((x) => x.day > -window).sort((a, b) => a.day - b.day);
  // the days it was there to be sold: from its first sale where it is new, and without the weeks there was none
  const plusOnes = sold.filter((x) => x.qty > 0), first = plusOnes[0]?.day;
  if (first === undefined) return { qty: 0 };
  let days = item.launch ? 1 - first : window;
  if (item.closed) { const before = item.sales.filter((x) => x.qty > 0 && x.day < item.closed[0]).at(-1)?.day, after = plusOnes.find((x) => x.day > item.closed[1])?.day ?? 1; days -= after - Math.max(1 - window, (before ?? -window) + 1); }
  days = Math.max(days, Math.min(7, window));
  let pace = sum(sold.map((x) => x.qty)) / days;
  const perDay = new Map();
  for (const x of sold) perDay.set(x.day, (perDay.get(x.day) ?? 0) + x.qty);
  let spread = Math.sqrt((sum([...perDay.values()].map((q) => (q - pace) ** 2)) + (days - Math.min(days, perDay.size)) * pace ** 2) / (days - 1));
  // how long they take, over the last 12 marked in, else what they quote
  const known = shop.hasPos ? s.orders.filter((o) => o.received != null).sort((a, b) => a.received - b.received) : [], took = known.slice(-12).map((o) => o.received - o.day), measured = took.length >= 3, avg = sum(took) / took.length;
  const lead = measured ? middle(took) : s.lead, off = measured ? Math.sqrt(sum(took.map((t) => (t - avg) ** 2)) / (took.length - 1)) : 0, ordered = [...new Set(orderedOn(s, shop))].sort((a, b) => a - b), apart = ordered.slice(1).map((d, i) => d - ordered[i]);
  const had = s.orders.some((o) => (shop.hasPos || o.ours) && today - o.day < 6), look = had ? 0 : 7, next = Math.max(apart.length >= 2 ? middle(apart) : 7, look), since = Math.min(14, Math.max(0, today - Math.max(0, item.counted)));
  // last year's weeks as they went, over the days this order has to last, beside the 16 before them
  if (item.season) {
    const times = item.busy ? (() => { const far = Math.round(lead + since + next), sold = (a, b) => sum(item.sales.filter((x) => x.day >= a && x.day <= b).map((x) => x.qty)), was = sold(-364 - 111, -364) / 112; return item.busy[0] <= -364 + far && was > 0 ? sold(-363, -364 + far) / far / was : 1; })() : item.season;
    pace *= times; spread *= times;
  }
  if (!(pace > 0)) return { qty: 0, pace };
  const safety = (t) => 1.645 * Math.sqrt(t * spread ** 2 + pace ** 2 * off ** 2), level = (t) => pace * t + safety(t);
  const hand = item.count + sum(item.came.filter((x) => x.day > item.counted).map((x) => x.qty)) - sum(item.sales.filter((x) => x.day > item.counted).map((x) => x.qty)), have = hand + sum(shop.hasPos || shop.told ? item.coming : item.made ?? []);
  const sums = { hand, have, pace, days, lead, off, look, next, since, low: level(lead + since + look), full: level(lead + since + next) };
  if (have > level(lead + since + look)) return { qty: 0, ...sums };
  const need = Math.max(0, level(lead + since + next) - have), pack = item.box && !(item.casePack > 0 && item.casePack % item.box.n === 0) ? item.box.n : item.casePack ?? 1;
  return { qty: Math.max(Math.ceil((need - 1e-9) / pack) * pack, item.minOrder ?? 0), ...sums };
}

/** What the app says of every item of a shop: { qty, mark, line, short } by code. qty: null where it gives no number and says what is missing; line: it is on an order; short: all that is said is that the file is too short to show a season. */
export function saidOf(shop) {
  const inputs = withMade(shop.inputs), whole = ontologyOf(inputs), ont = mapFor(whole, seatOf({ role: "owner" })), b = buyingOf(inputs, { ont, whole, today: whole.day }), out = new Map();
  const rows = new Map(b.suppliers.flatMap((g) => g.rows).map((x) => [x.key, x]));
  for (const item of shop.items) {
    // an item the files spell two ways is ordered once, under one of them
    const spelt = [item.code, item.other, item.what].map((c) => c && ont.get("item", c)?._key).filter(Boolean), said = new Set([...rows.keys(), ...[b.ask, b.out, b.watch, b.late].flatMap((xs) => xs.map((x) => x.key))]);
    const key = spelt.find((k) => said.has(k)) ?? spelt[0], row = b.state === "count" ? null : rows.get(key), marks = [];
    if (row?.check) marks.push(row.check.says);
    // in how it was worked out, and no mark on the line
    const quiet = row?.open?.says ?? null; if (quiet) marks.push(quiet);
    if (row?.lag) marks.push(`above the orders: how many days after the goods ${row.lag} bill`);
    if (row?.unnamed) marks.push("above the orders: no bill or order names it");
    if (row?.often) marks.push(`above the orders: how often ${row.often.supplier} is ordered from`);
    const ask = b.ask.find((x) => x.key === key) ?? row?.missing ?? null;
    if (ask) marks.push(ask.says);
    for (const x of b.out) if (x.key === key && x.check) marks.push(x.check.says);
    if (b.season.items.some((x) => x.key === key)) marks.push("last year it sold otherwise in the weeks ahead");
    // counted and used, and on no bill: named as something no order here can name, with about how many would do
    const adrift = (b.adrift ?? []).find((x) => x.item === item.what); if (adrift) marks.push(adrift.says);
    const next = b.season.ahead?.some((x) => x.key === key); if (next) marks.push("on the card: last year it sold several times more in the weeks after this order");
    if (row?.late?.length) marks.push("an order counted on its way is overdue");
    for (const x of [...b.late, ...b.watch]) if (x.key === key) marks.push(x.says ?? `${x.po} is overdue`);
    if (b.none.some((x) => x.key === key)) marks.push("no supplier known");
    if ([...b.uncounted, ...b.unread].includes(item.what)) marks.push("not on the count");
    if (b.noLead.some((x) => [item.supplier.name, item.was?.name].includes(x.supplier))) marks.push("no time to arrive known");
    const words = (x) => x.toLowerCase().split(/\W+/).filter(Boolean).sort().join(" ");
    for (const u of b.unmatched) if (words(u.what) === words(item.what)) marks.push(`${u.po} matches nothing`);
    // a line of it dated after today is listed by name, whether or not the item has any other
    if (b.ahead.some((x) => words(x.what ?? "") === words(item.what))) marks.push("a line of it is dated after today");
    out.set(item.code, { qty: ask || adrift ? null : row?.order_qty ?? 0, mark: marks, line: Boolean(row) && !ask, check: Boolean(row?.check), quiet, about: Number(Boolean(quiet)), above: Number(Boolean(row?.lag)) + Number(Boolean(row?.often)) + Number(Boolean(row?.unnamed)) + Number(Boolean(next)), ahead: Boolean(next), over: Boolean(row?.check?.id === "over"), short: Boolean(b.season.from) });
  }
  return out;
}

export function judge(shop) {
  const said = saidOf(shop);
  return shop.items.map((item) => { const right = rightOrder(item, shop).qty, got = said.get(item.code); return { code: item.code, right, got: got.qty, mark: got.mark, line: got.line, check: got.check, about: got.about, above: got.above, quiet: got.quiet, ahead: got.ahead, over: got.over, short: got.short, tags: [...item.tags], pack: Math.max(item.casePack ?? 1, item.box?.n ?? 1), cost: item.cost }; });
}
/** Off by this share of what it says, and by a whole case, is a wrong order: under it a line carries no mark, by rule (docs/build/DOCUMENTS.md). */
const FAR = 0.25, TENTH = 0.1;
/**
 * silent and far count an order wrong with nothing said anywhere, as they did when they were set. unseen is the same shops by
 * what the line shows alone: what is said in how the number was worked out, which has to be opened, doesn't count there.
 */
export function run({ shops = 2000, from = 1, newer = true, wide = newer, units = false, trades = false, told = true } = {}) {
  const t = { silent_unkept: 0, tenth: 0, unseen: { any: 0, tenth: 0, far: 0 }, shops: 0, exact: 0, marked: 0, silent: 0, items: 0, items_marked: 0, items_silent: 0, items_far: 0, items_open: 0, far: 0, lines: 0, lines_check: 0, lines_about: 0, lines_about_wrong: 0, lines_check_wrong: 0, lines_wrong: 0, right: 0, right_marked: 0, right_said: 0, right_above: 0, plain: 0, plain_marked: 0, silent_shops: [], by: {} };
  for (let seed = from; seed < from + shops; seed++) {
    const shop = shopOf(seed, { newer, wide, units, trades, told }), all = judge(shop), wrong = all.filter((x) => x.got !== x.right && x.got !== null), silent = wrong.filter((x) => !x.mark.length), by = (xs, share, pack) => xs.filter((x) => Math.abs(x.got - x.right) >= Math.max(1, pack ? x.pack : 0, share * x.got)), far = by(silent, FAR, true), unseen = wrong.filter((x) => !x.mark.some((m) => m !== x.quiet));
    if (silent.length && !shop.hasPos) t.silent_unkept++; if (by(silent, TENTH).length) t.tenth++; for (const [k, xs] of [["any", unseen], ["tenth", by(unseen, TENTH)], ["far", by(unseen, FAR, true)]]) if (xs.length) t.unseen[k]++;
    t.items_far += far.length; if (far.length) t.far++;
    for (const x of all) if (x.line) { const off = x.got !== x.right; t.lines++; if (x.check) t.lines_check++; if (x.about) { t.lines_about++; if (off) t.lines_about_wrong++; } if (off) t.lines_wrong++; if (off && x.check) t.lines_check_wrong++; }
    const open = all.length - all.filter((x) => x.got !== null).length;
    t.shops++; t[silent.length ? "silent" : wrong.length || open ? "marked" : "exact"]++; t.items_open += open;
    t.items += all.length; t.items_marked += wrong.length - silent.length; t.items_silent += silent.length;
    for (const x of all) if (x.got === x.right) { const on = x.mark.length - x.above, asks = on > x.about; t.right++; if (asks) t.right_marked++; if (on) t.right_said++; if (x.mark.length) t.right_above++; if (!x.tags.length) { t.plain++; if (asks) t.plain_marked++; } }
    for (const x of far) { t.silent_shops.push({ seed, ...x }); for (const tag of x.tags.length ? x.tags : ["nothing odd"]) t.by[tag] = (t.by[tag] ?? 0) + 1; }
  }
  return t;
}

if (process.argv[1] === here) {
  const kinds = { units: process.argv.includes("--units"), trades: process.argv.includes("--trades"), told: !process.argv.includes("--asked"), newer: !process.argv.includes("--easy"), ...(process.argv.includes("--before") || process.argv.includes("--easy") ? { wide: false } : {}) };
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : Number(process.argv[i + 1]); }, one = arg("--shop", null);
  if (one != null) {
    const shop = shopOf(one, kinds);
    console.log(`Shop ${one}: today ${iso(shop.today)}, counted ${iso(shop.items[0].counted)}, files from ${iso(shop.start)}${shop.hasPos ? "" : ", no purchase orders kept"}`);
    const whole = ontologyOf(withMade(shop.inputs)), read = weekOf(whole.read, { asOf: whole.asOf, today: whole.day }).products, r1 = (x) => (x == null ? "-" : Math.round(x * 100) / 100);
    for (const item of shop.items) {
      const t = rightOrder(item, shop), p = read.find((x) => x.code === item.code) ?? {};
      console.log(`${item.code}: on hand ${r1(t.hand)} / ${r1(p.onHand)}, with what is coming ${r1(t.have)} / ${r1(p.onHand + p.onOrder)}, a day ${r1(t.pace)} / ${r1(p.perDay)} over ${t.days} / ${p.paceDays}, takes ${r1(t.lead)} / ${r1(p.leadDays)}, every ${t.next} / ${p.reviewDays}   (right / said)`);
    }
    for (const x of judge(shop)) console.log(`${x.got === x.right ? "right" : x.mark.length ? "MARKED" : "SILENT"}  ${x.code}: right ${x.right}, said ${x.got ?? "no number"}  [${x.tags.join(", ")}]  ${x.mark.join(" | ")}`);
    console.log(shop.story.join("\n"));
  } else {
    const began = Date.now(), t = run({ shops: arg("--shops", 2000), from: arg("--from", 1), ...kinds }), pct = (a, b) => `${(100 * a / Math.max(1, b)).toFixed(1)}%`;
    console.log(`${t.shops} invented shops, ${t.items} items, ${((Date.now() - began) / 1000).toFixed(0)} s`);
    console.log(`  exact, every item to the unit      ${t.exact}  ${pct(t.exact, t.shops)}`);
    console.log(`  wrong somewhere, and said so       ${t.marked}  ${pct(t.marked, t.shops)}`);
    const row = (says, a, b) => console.log(`  ${says.padEnd(34)} ${`${a}  ${pct(a, t.shops)}`.padEnd(16)} ${b}  ${pct(b, t.shops)}`);
    console.log("  wrong with nothing said: anywhere, as it was always counted, and beside it on the line itself, with what is only in how it was worked out not counted as said");
    row("  by any amount", t.silent, t.unseen.any); row("  by a tenth or more", t.tenth, t.unseen.tenth); row("  by a quarter and by a case", t.far, t.unseen.far);
    console.log(`    shops that keep no orders among those silent by any amount: ${t.silent_unkept}`);
    console.log(`  items: ${t.right} right, ${t.items_marked} wrong and said, ${t.items_open} given no number and told what is missing, ${t.items_silent} wrong with nothing said, ${t.items_far} of them by a quarter and a case, ${t.silent_shops.filter((x) => x.short && x.tags.includes("season")).length} of those a season in a file too short to show it, which the card says of all of them`);
    console.log(`  Check the number: on ${t.lines_check} of ${t.lines} lines ordered, ${pct(t.lines_check, t.lines)}. Wrong: ${pct(t.lines_check_wrong, t.lines_check)} of the lines with it, ${pct(t.lines_wrong - t.lines_check_wrong, t.lines - t.lines_check)} of the lines without`);
    console.log(`  Said in how it was worked out: on ${t.lines_about} of ${t.lines} lines, ${pct(t.lines_about, t.lines)}. Wrong: ${pct(t.lines_about_wrong, t.lines_about)} of them, and ${pct(t.lines_wrong - t.lines_check_wrong - t.lines_about_wrong, t.lines - t.lines_check - t.lines_about)} of the lines with neither`);
    console.log(`  marked though right: ${pct(t.right_marked, t.right)} of right items, ${pct(t.right_said, t.right)} with the quiet ones, ${pct(t.right_above, t.right)} with what is said once above of all of a supplier's; ${pct(t.plain_marked, t.plain)} of those with nothing odd in their files`);
    if (t.items_far) { console.log(`  what is in the files of those: ${Object.entries(t.by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ")}`); console.log(`  shops: ${t.silent_shops.slice(0, 40).map((x) => `${x.seed} (${x.code} ${x.right}/${x.got})`).join(", ")}`); }
    const out = path.join(path.dirname(here), "..", "..", ".cache", "trial"); mkdirSync(out, { recursive: true }); writeFileSync(path.join(out, "counts_bench.json"), JSON.stringify(t, null, 1));
  }
}
