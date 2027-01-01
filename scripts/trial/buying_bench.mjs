/**
 * This week's orders (lib/buying.js) set beside what the owner did, on the invented companies (docs/build/PROVING.md).
 * Each company is run for 26 weeks from the same shelf with the same customers, once ordering as its owner does (every
 * Monday, what went out the week before: scripts/trial/world.mjs) and once ordering what the app says that Monday, every
 * line taken as it stands. What cannot be filled from the shelf is a sale lost, and the files then show only what sold,
 * so the app never sees what it missed. A maker's sale is filled from the materials it is made of.
 *
 *   node scripts/trial/buying_bench.mjs [--seeds 101,202,303]     about a minute; writes .cache/trial/buying_bench.json
 *
 * Invented here and nowhere measured: the days each supplier takes (6 to 24, a tenth to a third either way), a count that
 * is right on the first day, and how much stood on the shelf that day, which the world does not say. So the shelf is
 * tried at three sizes, in weeks of sales past what the supplier's own wait takes.
 */
import path from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { World, dateOf } from "./world.mjs";
import { COMPANIES } from "./companies.mjs";
import { stockOf } from "../../lib/stock.js";
import { buyingOf, lineOf, weekOf } from "../../lib/buying.js";
import { ontologyOf } from "../../lib/ontology.js";
import { AMOUNTS } from "../../lib/order_amounts.js";

// what is held here is the amounts to order, which are off until they are switched on
AMOUNTS.on = true;

const here = fileURLToPath(import.meta.url), WEEKS = 26, LAST = WEEKS * 7, PAST = -112;
export const SHELVES = [1, 2, 4];
const wide = (x) => String(x).padStart(8);

/** What of the shelf one sold uses: itself, or for a maker what it is made of. */
const usesOf = (world, code) => Object.entries(world.items.get(code).bom ?? { [code]: 1 });
/** The days one order takes, the same for both sides: it hangs on the supplier and the day, never on who ordered. */
const leadOf = (world, supplier, day) => Math.max(1, Math.round((6 + 18 * world.u("buy", "lead", supplier)) * Math.exp((0.1 + 0.2 * world.u("buy", "uneven", supplier)) * world.z("buy", "came", supplier, day))));

/** One run. policy(day, state) -> [{ code, qty }] ordered that Monday. */
export function runShelf(world, shelf, policy) {
  const items = [...world.items.values()].filter((i) => !i.bom), info = new Map(items.map((i) => [i.code, i])), pace = new Map(), byDay = new Map();
  for (const v of world.invoices) {
    if (v.day >= 0 && v.day < LAST) (byDay.get(v.day) ?? byDay.set(v.day, []).get(v.day)).push(v);
    if (v.day >= PAST && v.day < 0) for (const l of v.lines) for (const [m, per] of usesOf(world, l.code)) pace.set(m, (pace.get(m) ?? 0) + (l.qty * per) / -PAST);
  }
  // what is sent back goes on the shelf again, as much of it as had been sent. A maker's comes back made, and is not its materials again
  const back = world.credits.filter((v) => !world.items.get(v.lines[0].code).bom), sent = new Map(), line = (v, l, day) => ({ no: v.no, day, who: v.who, code: l.code, qty: l.qty, unit: l.unit });
  // before the first day the world bought once a week and it all came: those are its past orders, still on their way or in
  const pos = [], bills = [], hand = new Map(), out = new Map();
  let no = 1000;
  for (const b of world.bills) if (!b.credit && b.day < 0) {
    const came = b.day + leadOf(world, b.supplier, b.day);
    pos.push({ po: `P-${b.no}`, supplier: b.supplier, code: b.code, what: b.what, qty: b.qty, day: b.day, came, unit: b.unit });
  }
  for (const i of items) hand.set(i.code, Math.ceil((pace.get(i.code) ?? 0) * 7 * shelf));
  // the shelf holds what the supplier's wait takes as well, less what is already on its way
  for (const i of items) hand.set(i.code, Math.max(0, hand.get(i.code) + Math.ceil((pace.get(i.code) ?? 0) * (6 + 18 * world.u("buy", "lead", i.supplier))) - pos.filter((p) => p.code === i.code && p.came >= 0).reduce((t, p) => t + p.qty, 0)));
  const count = new Map(hand), sales = [...world.invoices, ...back].filter((v) => v.day < 0).sort((a, b) => a.day - b.day).flatMap((v) => v.lines.map((l) => line(v, l, v.day)));
  const t = { said: [], asked: 0, short: 0, worth: 0, lost: 0, orders: 0, lines: 0, odd: 0, shelfDays: 0, end: 0, reads: [], looks: [], abouts: [], facts: [] };
  const arrive = (d) => { for (const p of pos) if (p.came === d) hand.set(p.code, (hand.get(p.code) ?? 0) + p.qty); };
  for (let d = 0; d < LAST; d++) {
    arrive(d);
    if (d % 7 === 0) {
      const by = new Map();
      for (const x of policy(d, { sales, pos, count, info, world, t })) if (x.qty > 0) { const s = info.get(x.code).supplier; (by.get(s) ?? by.set(s, []).get(s)).push(x); }
      for (const [supplier, xs] of by) { const po = `P-${++no}`; t.orders++; for (const x of xs) { t.lines++; pos.push({ po, supplier, code: x.code, what: info.get(x.code).name, qty: x.qty, day: d, came: d + leadOf(world, supplier, d), unit: world.cost(x.code, d) }); } }
    }
    for (const v of byDay.get(d) ?? []) for (const l of v.lines) {
      const uses = usesOf(world, l.code), can = Math.max(0, Math.min(l.qty, ...uses.map(([m, per]) => Math.floor((hand.get(m) + 1e-9) / per))));
      for (const [m, per] of uses) hand.set(m, hand.get(m) - can * per);
      t.asked++; t.worth += l.qty * l.unit;
      if (can < l.qty) { t.short++; t.lost += (l.qty - can) * l.unit; }
      if (can > 0) sales.push({ no: v.no, day: d, who: v.who, code: l.code, qty: can, unit: l.unit });
      sent.set(`${v.no}|${l.code}`, can);
    }
    for (const v of back) if (v.day === d) for (const l of v.lines) {
      const qty = Math.min(-l.qty, sent.get(`${v.of}|${l.code}`) ?? -l.qty);
      if (qty > 0) { hand.set(l.code, hand.get(l.code) + qty); sales.push(line(v, { ...l, qty: -qty }, d)); }
    }
    const worth = items.reduce((s, i) => s + hand.get(i.code) * world.cost(i.code, d), 0);
    t.shelfDays += worth / LAST;
    if (d === LAST - 1) t.end = worth;
  }
  // of the lines ordered, was the pace they went by wrong by half or more over the next 4 weeks?
  const went = (code, d) => { let q = 0; for (let k = d; k < d + 28; k++) for (const v of byDay.get(k) ?? []) for (const l of v.lines) for (const [m, per] of usesOf(world, l.code)) if (m === code) q += l.qty * per; return q; };
  t.wrong = { pointed: [0, 0], rest: [0, 0] };
  for (const r of t.reads) if (r.d + 28 <= LAST) { const x = t.wrong[r.pointed ? "pointed" : "rest"]; x[1]++; if (Math.abs(went(r.code, r.d) - 4 * r.a_week) >= 2 * r.a_week) x[0]++; }
  delete t.reads;
  return t;
}

/** Every Monday, what went out the week before: what the world's owner does. */
export const owner = (d, { sales, world }) => {
  const need = new Map();
  for (const s of sales) if (s.day >= d - 7 && s.day < d) for (const [m, per] of usesOf(world, s.code)) need.set(m, (need.get(m) ?? 0) + s.qty * per);
  return [...need].map(([code, q]) => ({ code, qty: Math.max(1, Math.round(q)) }));
};

/** The business's own files as they stood that Monday morning. */
export function filesOn(d, { sales, pos, count, info, world }) {
  const name = (code) => world.items.get(code).name, before = pos.filter((p) => p.day < d);
  return { rows: sales.map((s, i) => ({ line: i + 2, invoice: s.no, when: dateOf(s.day), who: s.who, code: s.code, what: name(s.code), qty: s.qty, unitCents: s.unit, cents: s.qty * s.unit })),
    bills: before.filter((p) => p.came < d).sort((a, b) => a.came - b.came).map((p, i) => ({ line: i + 2, when: dateOf(p.came), supplier: p.supplier, code: p.code, what: p.what, qty: p.qty, unitCents: p.unit, cents: p.unit * p.qty })),
    pos: before.map((p, i) => ({ line: i + 2, po: p.po, supplier: p.supplier, code: p.code, what: p.what, qty: p.qty, ordered: dateOf(p.day), received: p.came < d ? dateOf(p.came) : null })),
    sheet: [...count].map(([code, qty], i) => ({ line: i + 2, code, what: name(code), supplier: info.get(code).supplier, onHand: qty, counted: dateOf(-1), casePack: null, minOrder: null, quotedLead: null })),
    setup: { entered: { material: [...world.items.values()].filter((i) => i.bom).flatMap((i) => Object.entries(i.bom).map(([item, qty_per]) => ({ made: i.code, item, qty_per }))) } } };
}
/** What the app says that Monday, every line taken as it stands. week false: what it said before it looked a week ahead. */
export const app = (week) => (d, state) => {
  const read = filesOn(d, state), today = dateOf(d), asOf = read.rows.reduce((m, r) => (r.when > m ? r.when : m), ""), said = state.t.said, work = () => (week ? weekOf({ ...read, setup: { ...read.setup, edits: said } }, { asOf, today }) : stockOf(read, { asOf }));
  let s = work();
  // how many are in one box is asked once an item: these companies buy by the unit they sell, so the owner answers 1, and again where it is asked once more
  for (let twice = 0; week && twice < 2; twice++) {
    const open = s.products.filter((p) => p.check?.blank && p.check.id === "unit"); if (!open.length) break;
    for (const p of open) said.push({ kind: "item", key: p.code, property: "box_of", value: 1, ...(said.some((e) => e.key === p.code) ? { again: true } : {}) });
    s = work();
  }
  const low = s.products.filter((p) => p.orderQty > 0);
  const lines = (xs, code) => xs.filter((x) => x.code === code);
  for (const p of low) {
    const { check, facts } = lineOf(p, p.orderQty, { asOf, today, sales: lines(s.rows, p.code), bills: lines(read.bills, p.code), ordered: lines(read.pos, p.code).map((x) => x.qty) });
    if (check) { state.t.odd++; state.t.looks.push(check.id); }
    // in how it was worked out, and no mark on the line
    if (!check && p.about) state.t.abouts.push(p.about.id);
    for (const w of facts) state.t.facts.push(w.id);
    state.t.reads.push({ d, code: p.code, a_week: p.perWeek, pointed: ["pace", "stopped", "quiet", "season", "new", "once", "back", "one_sale"].includes(check?.id) });
  }
  return low.map((p) => ({ code: p.code, qty: p.orderQty }));
};

export function runBuying({ company, seed, shelves = SHELVES }) {
  const world = new World(company, { seed }).advanceTo(LAST);
  return shelves.map((shelf) => ({ company: company.key, seed, shelf, owner: runShelf(world, shelf, owner), week: runShelf(world, shelf, app(true)), day: runShelf(world, shelf, app(false)) }));
}

/** The orders as the screen shows them that first Monday, worked out through the whole map, and how long that took. */
export function screenOn(world, shelf) {
  let got = null;
  runShelf(world, shelf, (d, state) => {
    if (d) return [];
    // asked first, so what the owner answers is on both
    const alone = new Map(app(true)(d, state).map((x) => [x.code, x.qty])), read = filesOn(d, state);
    const inputs = { ...read, setup: { ...read.setup, edits: state.t.said }, files: {}, today: dateOf(d) }, began = performance.now(), ont = ontologyOf(inputs), b = buyingOf(inputs, { ont, today: dateOf(d) });
    got = { ms: performance.now() - began, lines: new Map(b.suppliers.flatMap((g) => g.rows.map((r) => [r.code, r.order_qty]))), alone };
    return [];
  });
  return got;
}

/** How long a person takes over one line they have to judge [inference: nobody has been timed]. */
const A_LINE = 10;

function main() {
  const i = process.argv.indexOf("--seeds"), seeds = (i > 0 ? process.argv[i + 1] : "101,202,303").split(",").map(Number), all = [];
  const pct = (a, b) => `${((100 * a) / b).toFixed(1)}%`, usd = (c) => `$${Math.round(c / 100).toLocaleString("en-US")}`;
  for (const company of Object.values(COMPANIES)) for (const seed of seeds) all.push(...runBuying({ company, seed }));
  for (const company of Object.values(COMPANIES)) {
    console.log(`\n${company.business}, ${seeds.length} runs of ${WEEKS} weeks        sold short   sales lost   on the shelf  on the last day  orders a week  lines a week  to check`);
    for (const shelf of SHELVES) for (const [who, name] of [["owner", "as the owner did"], ["week", "as the app says"], ["day", "  as it said before"]]) {
      const runs = all.filter((r) => r.company === company.key && r.shelf === shelf).map((r) => r[who]), sum = (k) => runs.reduce((s, r) => s + r[k], 0);
      console.log(`  ${`${shelf} week${shelf === 1 ? " " : "s"} spare, ${name}`.padEnd(46)}${wide(pct(sum("short"), sum("asked")))} ${wide(pct(sum("lost"), sum("worth")))}     ${wide(usd(sum("shelfDays") / runs.length))}       ${wide(usd(sum("end") / runs.length))}        ${wide((sum("orders") / runs.length / WEEKS).toFixed(1))}      ${wide((sum("lines") / runs.length / WEEKS).toFixed(1))}  ${who === "owner" ? "" : wide(pct(sum("odd"), sum("lines")))}`);
    }
  }
  const mondays = all.length * WEEKS, was = all.reduce((s, r) => s + r.day.lines, 0) / mondays, now = all.reduce((s, r) => s + r.week.odd, 0) / mondays, of = all.reduce((s, r) => s + r.week.lines, 0) / mondays;
  const ms = Object.values(COMPANIES).map((company) => screenOn(new World(company, { seed: seeds[0] }).advanceTo(LAST), 2).ms);
  console.log(`\na Monday, from Today to every order made: 2 presses before and 2 now. Lines a person has to judge: ${was.toFixed(1)} before, none pointed at; ${now.toFixed(1)} of ${of.toFixed(1)} now`);
  console.log(`  at ${A_LINE} seconds a line [inference], ${((was * A_LINE) / 60).toFixed(1)} minutes before and ${((now * A_LINE) / 60).toFixed(1)} now. Working every order out took the computer ${Math.round(Math.max(...ms))} ms at most`);
  const boxes = all.reduce((t, r) => t + new Set(r.week.said.map((e) => e.key)).size, 0), again = all.reduce((t, r) => t + r.week.said.length, 0) - boxes;
  console.log(`how many are in one box was asked ${(boxes / all.length).toFixed(1)} times a run, once an item, and ${(again / all.length).toFixed(1)} times once more. The owner answers 1`);
  const why = (of) => { const by = new Map(); for (const r of all) for (const id of r.week[of]) by.set(id, (by.get(id) ?? 0) + 1); return [...by].sort((a, b) => b[1] - a[1]).map(([id, k]) => `${id} ${k}`).join(", "); };
  console.log(`why a number is to be checked: ${why("looks")}. Said only in how it was worked out: ${why("abouts") || "none"}. Only said beside it: ${why("facts")}. Of ${all.reduce((s, r) => s + r.week.lines, 0).toLocaleString("en-US")} lines`);
  const wrong = (k) => all.reduce(([a, b], r) => [a + r.week.wrong[k][0], b + r.week.wrong[k][1]], [0, 0]), [a, b] = wrong("pointed"), [c, e] = wrong("rest");
  console.log(`the pace a line went by was wrong by half or more over the next 4 weeks: ${pct(a, b)} of ${b} pointed at for their sales, ${pct(c, e)} of the other ${e.toLocaleString("en-US")}`);
  const out = path.join(path.dirname(here), "../../.cache/trial");
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, "buying_bench.json"), JSON.stringify(all.map((r) => ({ ...r })), null, 1));
}
if (process.argv[1] === here) main();
