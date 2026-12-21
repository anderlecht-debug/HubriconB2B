#!/usr/bin/env node
/**
 * Round four of the proving ground: the owner acts on what was built. Hagen, 2026-12-19, picked what proves a month:
 * $1,000 in sales or savings on the owner's own numbers, from anything the engineer built. Round three judged each list
 * built for a gap by whether its rows were true, and nobody acted on anything. Here the invented owner works each list:
 * every week they look at the rows Today shows and, for a row they have not acted on before, do the one thing that list
 * is for (ring the account, offer the item, ask the supplier, move the price). The world answers at its own rates
 * (scripts/trial/world.mjs PHYSICS), and two things are set side by side for every list and every month.
 *
 *   truly     the same world run again without those acts, on the same draws: what acting on the list brought in sales
 *             and savings, to the cent. Nothing the product could know. It is split in two. `made`: an account that
 *             was truly leaving came back, an item truly dropped was taken again, an item was taken up, a cost came
 *             down, cash came sooner. The rest is orders moved: an account that was only late, rung, orders a few days
 *             sooner. That is an order moved and not an order made (world.mjs says so), and it is kept apart.
 *   read      what the owner's own files show after a row was acted on: the orders that followed a ring, the item
 *             bought for the first time, the cost that came back down. A candidate for how a built thing could be
 *             counted toward a month. It is not in the product: lib/owner_month.js credits a kept list nothing today,
 *             and nothing here changes that.
 *
 * The question is which built things such a reading can be trusted on. In the world where nothing an owner says to a
 * buyer or a supplier changes anything ("deaf"), every dollar read off a ring or an ask is read falsely.
 *
 * A list of prices left behind is worked too. The owner looks at each row: a price left where it is on purpose stays,
 * an account whose prices are already today's is left alone, and the rest are moved to today's prices in the owner's
 * own system. The world answers in units (world.mjs priceHolds, priceElasticity, priceQuits): the account pays the new
 * price on what it needs, buys a little less, and now and then starts to leave over it. Where nothing works it refuses
 * the new price and keeps the old one. The first run of this round left these lists out, because the world then gave
 * every account a set number of dollars an order, whatever the price.
 *
 * A month is counted two ways. `made` is what that month's own acts brought, by the day the month is decided: a result
 * counts once, in the month of the act, as the terms count a call. `keeps` is what every act so far brought inside the
 * month's own thirty days: an account won back keeps ordering and a price moved keeps being paid, and this counts it
 * in each month it comes. Nothing in the product counts that way; it is the most there is to count.
 *
 * Hagen, 2026-12-19, on a card: a result counts in every month it keeps paying off. So the rule that would count a
 * month that way (lib/own_proof.js) is run here too. It is told what the product itself can know, which rows a list
 * of costs or prices showed and the first day it showed each, and never what the owner did; it reads each month's own
 * thirty days on the files as they stood the day that month is decided. `built` is what it read, beside `keeps_sure`,
 * what costs that came down and prices moved truly brought in those days. A last run, in a world where a moved price
 * loses no units (world.mjs units_stay), is the control for how the rule reads a price.
 *
 * And the product runs the rule here as it runs it for an owner: its own agent (lib/agent.js runAgent) is run on each
 * week's files with the lists kept so far. It seals what the lists of costs and prices show as calls on a Record, sends
 * nothing, and reads each list's month once the files reach a week past it. `wired` is what those calls were credited
 * for a month, which is what the month's line and the charge count (lib/owner_month.js, engine golive.month_proof).
 *
 *   node scripts/trial/worth.mjs                 both companies, seeds 101, 202, 303, three worlds and a control (about 12 minutes)
 *   node scripts/trial/worth.mjs --seeds 1,2     other seeds
 *   node scripts/trial/worth.mjs --out a.json    write the runs there, and leave .cache/trial/worth.json as it is
 *   node scripts/trial/worth.mjs --from a.json,b.json   print the tables from runs already written, to run seeds side by side
 *
 * Prints the tables docs/build/PROVING.md quotes and writes .cache/trial/worth.json (out of git). Every company, owner
 * and rate is invented: the dollars show which readings hold and which do not, never a forecast.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { World, PHYSICS, dateOf, dayOf } from "./world.mjs";
import { COMPANIES } from "./companies.mjs";
import { GAPS, MONTHS, MONTH_DAYS, EVERY } from "./gaps.mjs";
import { importInvoices } from "../../lib/importer.js";
import { importBills } from "../../lib/bill_import.js";
import { MAX_SHOWN, ownResult, readOwn } from "../../lib/own.js";
import { proposeForGaps, proposeLists } from "../../lib/own_propose.js";
import { sayGap } from "../../lib/owner_gaps.js";
// how far past a month's start a month is read: the day the proof step decided a month by, until 2026-12-21
const MONTH_DECIDED_DAY = 75;
// the invented world's own count of what a price change truly brought: its six weeks after against the six before, scaled
// to the thirty days a month holds (this file's truth, never the product's rule, which is lib/own_proof.js)
const PRICE_DAYS = 42, MEASURE_AFTER_DAYS = 30;
// the bar the proof step held a month to until 2026-12-21; nothing is charged by it now, and this harness reads against it
export const PROVEN_CENTS = 100_000;
import { BUILT, builtProof, filesUpTo, firstShown, rowsShown } from "../../lib/own_proof.js";
import { runAgent } from "../../lib/agent.js";
import { memoryStore } from "../../lib/agent_store.js";

const here = fileURLToPath(import.meta.url);
/** How often the owner acts on a row they are shown, as in rounds one and two (scripts/trial/trial.mjs). */
export const DILIGENCE = 0.8;
export const WORLDS = ["typical", "responsive", "deaf"];

// ── what the owner does with a row of each list, as something the world answers (world.mjs TYPES) ──
const ring = (row) => ({ type: "note_late", who: row.who });
const aboutItem = (code) => (row) => ({ type: "note_item", who: row.who, item: code });
const chase = (row) => ({ type: "chase", who: row.who });
/**
 * A row of a list of prices left behind. The owner knows their own accounts: a price left on purpose stays (`skip`
 * "purpose"), an account already on today's prices is left alone ("current"), and the rest of that account's prices
 * that are behind are moved to today's in the owner's own system.
 */
const reprice = (row, world) => {
  const a = world.accounts.find((y) => y.name === row.who), behind = a ? Object.keys(a.stuck) : [];
  if (!behind.length) return { skip: "current" };
  const groups = behind.filter((g) => !a.onPurpose[g]);
  if (!groups.length) return { skip: "purpose" };
  return { type: "price_applied", who: row.who, codes: a.basket.filter((b) => groups.includes(world.group(b.code))).map((b) => b.code) };
};
/**
 * Each gap's list, by the gap's id (scripts/trial/gaps.mjs GAPS): what the owner does with a row, in words, and the act.
 * A report has no act: the world keeps no answer to a report being read, so the test cannot say what one brings.
 */
export const ACTS = {
  contract_prices: { does: "moves the account to today's prices, unless the price was left on purpose", act: reprice },
  quiet: { does: "rings the account", act: ring },
  late_invoices: { does: "chases the invoice", act: chase },
  cutting_fluid: { does: "rings the account about the item", act: aboutItem("CTF-5") },
  supplier_rises: { does: "asks the supplier to take the rise back", act: (row, world) => {
    const it = [...world.items.values()].find((i) => row.who.endsWith(` · ${i.name}`));
    return it ? { type: "pushback", who: it.supplier, item: it.code } : null;
  } },
  shelves: { does: "would order what is running low", act: null },   // it shows nothing until a stock count is sent
  inserts: { does: "offers the item to the account", act: (row) => ({ type: "note_cross", who: row.who, item: "INS-CNMG" }) },
  biggest: { does: "reads it", act: null },
  stopped: { does: "rings the account", act: ring },
  price_sheets: { does: "moves the account to this year's sheet, unless it was left on last year's on purpose", act: reprice },
  zinc: { does: "rings the account about the item", act: aboutItem("ZRP-5G") },
  late_payers: { does: "chases the account", act: chase },
  half_orders: { does: "rings the account", act: ring },
  new_accounts: { does: "reads it", act: null },
};
/**
 * The acts whose result the files can show by themselves, because almost nothing of the kind happens with nobody acting:
 * an account that never bought an item buys it, a supplier's cost comes back down. After a ring, what the files show is
 * the account's orders, and most accounts that are late order again anyway.
 */
export const NEW_ONLY = ["note_cross", "pushback"];
/** A price moved is read the way the terms read one (lib/agent.js measure, stale_price): never off what the account
 *  ordered, only off the price it paid on the products moved, less the units it gave up. */
export const PRICE = "price_applied";

const sum = (xs, f = (x) => x) => xs.reduce((s, x) => s + (f(x) ?? 0), 0);
const monthOfDay = (d) => Math.floor(d / MONTH_DAYS) + 1;
const decidedDay = (k) => (k - 1) * MONTH_DAYS + MONTH_DECIDED_DAY;

/**
 * What the owner's files show after one act, up to the day its month is decided (or `to`): [{ line, cents }], each an
 * invoice or bill line and the cents read off it. `inv` and `bills` are the files as they stand at the end.
 */
export function readAct(x, { inv, bills }, to = decidedDay(x.month)) {
  const after = (r) => { const d = dayOf(r.when); return d > x.day && d < to; };
  switch (x.type) {
    // the account's orders after the ring
    case "note_late": return inv.filter((r) => r.who === x.who && after(r)).map((r) => ({ line: `i${r.line}`, cents: r.cents }));
    // its orders of that item after the ring
    case "note_item": return inv.filter((r) => r.who === x.who && r.code === x.item && after(r)).map((r) => ({ line: `i${r.line}`, cents: r.cents }));
    // the item on its invoices for the first time
    case "note_cross": {
      if (inv.some((r) => r.who === x.who && r.code === x.item && dayOf(r.when) <= x.day)) return [];
      return inv.filter((r) => r.who === x.who && r.code === x.item && after(r)).map((r) => ({ line: `i${r.line}`, cents: r.cents }));
    }
    // the supplier's cost of the item under what it was on the last bill before the ask, on what was bought since
    case "pushback": {
      const was = bills.filter((b) => b.code === x.item && !b.credit && dayOf(b.when) <= x.day).at(-1)?.unitCents;
      if (was == null) return [];
      return bills.filter((b) => b.code === x.item && !b.credit && after(b) && b.unitCents < was).map((b) => ({ line: `b${b.line}`, cents: (was - b.unitCents) * b.qty }));
    }
    // on the products moved, over the six weeks after: the price paid above the last price paid before, times what was
    // bought, less the units that went away against the six weeks before at the old price; counted at thirty days' worth
    case "price_applied": {
      let gain = 0, lost = 0;
      for (const k of x.codes ?? []) {
        const mine = inv.filter((r) => r.who === x.who && r.code === k && r.qty && r.unitCents != null);
        const was = mine.filter((r) => dayOf(r.when) <= x.day).reduce((m, r) => (!m || r.when >= m.when ? r : m), null);
        if (!was) continue;
        const qty = (rows) => sum(rows, (r) => r.qty);
        const before = mine.filter((r) => { const d = dayOf(r.when); return d > x.day - PRICE_DAYS && d <= x.day; });
        const since = mine.filter((r) => after(r) && dayOf(r.when) <= x.day + PRICE_DAYS);
        gain += sum(since, (r) => (r.unitCents - was.unitCents) * r.qty);
        lost += Math.max(0, qty(before) - qty(since)) * was.unitCents;
      }
      const cents = Math.round(((gain - lost) * MEASURE_AFTER_DAYS) / PRICE_DAYS);
      return cents > 0 ? [{ line: `p${x.who}`, cents }] : [];
    }
    default: return [];   // a chased invoice is paid sooner: cash a few days early, which this reading leaves out
  }
}
/** Several acts read together: a line is counted once, at the most any act read off it. */
export function readTogether(acts, files, to = undefined) {
  const by = new Map();
  for (const x of acts) for (const l of readAct(x, files, to)) by.set(l.line, Math.max(by.get(l.line) ?? 0, l.cents));
  return sum([...by.values()]);
}

/**
 * The two results that are a price on a document, and so can be read in any later month without guessing what would
 * have happened anyway: a supplier's cost that came down, and a price moved. An account's orders after a ring are not
 * one, in the month of the ring or in any month after.
 */
export const SURE = ["pushback", PRICE];
/**
 * What the files show, inside the days `from` to `to`, of those two kinds of result from acts made before: on the
 * bills of those days, the cost under what it was before the ask, times what was bought; on the invoices of those
 * days, the price paid above the last price before the move, times what was bought, less the units given up against
 * the six weeks before the move at the old price. Cents.
 */
export function readKeeps(acts, { inv, bills }, from, to) {
  const inside = (r, x) => { const d = dayOf(r.when); return d >= from && d < to && d > x.day; };
  const lastBefore = (rows, day) => rows.filter((r) => dayOf(r.when) <= day).reduce((m, r) => (!m || r.when >= m.when ? r : m), null);
  const by = new Map();
  for (const x of acts) {
    if (x.type === "pushback") {
      const of = bills.filter((b) => b.code === x.item && !b.credit), was = lastBefore(of, x.day)?.unitCents;
      if (was != null) for (const b of of) if (inside(b, x) && b.unitCents < was) by.set(`b${b.line}`, Math.max(by.get(`b${b.line}`) ?? 0, (was - b.unitCents) * b.qty));
    } else if (x.type === PRICE) {
      let gain = 0, lost = 0;
      const days = to - Math.max(from, x.day + 1);
      for (const k of x.codes ?? []) {
        const mine = inv.filter((r) => r.who === x.who && r.code === k && r.qty && r.unitCents != null), was = lastBefore(mine, x.day);
        if (!was || days <= 0) continue;
        const before = mine.filter((r) => { const d = dayOf(r.when); return d > x.day - PRICE_DAYS && d <= x.day; }), now = mine.filter((r) => inside(r, x));
        gain += sum(now, (r) => (r.unitCents - was.unitCents) * r.qty);
        lost += Math.max(0, (sum(before, (r) => r.qty) * days) / PRICE_DAYS - sum(now, (r) => r.qty)) * was.unitCents;
      }
      if (gain - lost > 0) by.set(`p${x.who}`, Math.max(by.get(`p${x.who}`) ?? 0, Math.round(gain - lost)));
    }
  }
  return sum([...by.values()]);
}

/**
 * One company on one seed in one world: the lists of round three, worked by the owner for six months.
 *   -> { company, seed, physics, lists: [{ id, name, by, does, from_month, rows_shown, left, acts, on_leaving, truly, made, read }],
 *        months: [{ k, acts, truly, made, read, read_new, read_cost, read_price, keeps, keeps_sure, keeps_sure_beside, read_keeps, built, built_cost, built_whole }],
 *        shown, sales_a_year }
 * A list's `truly`, `made` and `read` run from each act to the end of the run; a month's, to the day that month is
 * decided. `made` leaves out what the acts on accounts that were only late brought (orders moved sooner). `left` is
 * the rows of a price list the owner looked at and left: a price kept on purpose, or an account already on today's.
 * `read_new` is first buys and costs that came down (`read_cost` the costs alone), `read_price` prices moved; `keeps` is said at the top,
 * `keeps_sure` is what costs that came down and prices moved (SURE) brought with nothing else done, `keeps_sure_beside`
 * what they added with everything else built left in place, and `read_keeps` what the files
 * read of that part (readKeeps), told the acts. `built` is what the rule of lib/own_proof.js read of it, told only
 * the rows the lists showed (`shown` of them over the run), `built_cost` the part of that from costs, and `built_whole`
 * the same with a moved price counted whole and not at the rule's share.
 * Cents throughout. `by` is "words" where the product's own word rules make the list from the owner's sentence, and
 * "hand" where it was composed by hand (round three).
 */
export async function runWorth({ company, seed = 101, physics = "typical", diligence = DILIGENCE, months = MONTHS } = {}) {
  const world = new World(company, { seed, physics: PHYSICS[physics] });
  const end = decidedDay(months), last = months * MONTH_DAYS;
  const lists = [], done = [], acted = new Set();
  let files = null, shown = [];
  // the product's own agent on the same files, week by week (lib/agent.js steps 3 and 4): it seals what the kept lists
  // show and reads each list's month once it is over. The first $1,000 is charged on day 0, so month k is the trial's
  const ID = "trial", store = memoryStore({ clients: { [ID]: { setup: { business: company.business }, contact: { business: company.business, started_at: `${dateOf(0)}T00:00:00.000Z` } } } });
  const wire = async (inv, bills, at) => {
    await store.putInput(ID, "invoices", { name: "MADE-UP-invoices.csv", rows: inv, at });
    await store.putInput(ID, "bills", { name: "MADE-UP-bills.csv", rows: bills, at });
    await store.putInput(ID, "own", { name: "Your own", rows: lists.map((l) => l.own), at });
    await runAgent({ store, clientId: ID, trigger: "file", now: new Date(at) });
  };

  for (let d = 0; d <= last; d += EVERY) {
    world.advanceTo(d - 1);
    const f = world.files(d, "full"), inv = importInvoices(f.invoices).rows, bills = importBills(f.bills).rows;
    const inputs = { rows: inv, bills }, asOf = inv.reduce((m, r) => (r.when > m ? r.when : m), ""), at = new Date(Date.parse(`${dateOf(d)}T15:00:00Z`)).toISOString();
    files = { inv, bills };
    // a gap said on the call has its list from day 0; one said in a later month, from that month's first file
    for (const g of GAPS[company.key]) {
      const from = typeof g.when === "number" ? (g.when - 1) * MONTH_DAYS : 0;
      if (d < from || lists.some((l) => l.id === g.id) || !ACTS[g.id]) continue;
      const raw = g.spec ? g.spec(g, { world, inputs, asOf }) : g.nearest ? { name: "Prices behind cost", asked: g.said, reading: g.nearest, every: "monday" } : null;
      const own = raw ? readOwn(raw, { rows: inv }).own : null;
      if (!own) continue;
      const fromWords = typeof g.when === "number" ? proposeForGaps({ inputs, asOf, gaps: [sayGap([], g.said, at).gap] }) : proposeLists({ inputs, asOf, discovery: { gaps: g.said }, kept: [] }).filter((p) => p.from === "discovery");
      lists.push({ id: g.id, name: own.name, own, by: fromWords.some((p) => g.fits(p.own)) || (!g.spec && fromWords.length) ? "words" : "hand", does: ACTS[g.id].does, from_month: monthOfDay(from), rows_shown: 0, left: { purpose: 0, current: 0 }, needs: null });
    }
    await wire(inv, bills, at);
    if (d >= last) break;   // the last file is read, and nothing new is acted on after the sixth month
    for (const l of lists) {
      const r = ownResult(l.own, inputs, asOf, { max: MAX_SHOWN });
      l.needs = r.needs ?? l.needs;
      // what the product itself can know: which rows a list of costs or prices showed, and the first day it showed each
      shown = firstShown(shown, rowsShown(l.own, r.rows, inputs), dateOf(d));
      for (const row of r.rows) {
        const key = `${l.id}|${row.who}`;
        if (acted.has(key)) continue;
        acted.add(key);
        l.rows_shown++;
        const x = ACTS[l.id].act && world.u("owner", "acts", key) < diligence ? ACTS[l.id].act(row, world) : null;
        if (!x) continue;
        if (x.skip) { l.left[x.skip]++; continue; }
        const m = { ...x, day: d + 1 + Math.floor(world.u("owner", "when", key) * 3), id: key, list: l.id, month: monthOfDay(d) };
        done.push(m);
        world.intervene(m);
      }
    }
  }
  // the weeks after the sixth month: nothing is acted on, and the agent reads the months that are over
  for (let d = Math.ceil((last + 1) / EVERY) * EVERY; d <= end; d += EVERY) {
    world.advanceTo(d - 1);
    const g = world.files(d, "full");
    await wire(importInvoices(g.invoices).rows, importBills(g.bills).rows, new Date(Date.parse(`${dateOf(d)}T15:00:00Z`)).toISOString());
  }
  const sealed = (await store.calls(ID)).filter((c) => c.kind === BUILT);
  world.advanceTo(end);
  const f = world.files(end + 1, "full");
  files = { inv: importInvoices(f.invoices).rows, bills: importBills(f.bills).rows };

  // which acts met something real: the account was truly leaving, or had truly dropped the item, the day the act landed
  // (a first offer, an ask of a supplier and a chase move no order, so each is real)
  const landed = new Map(world.heard.map((h) => [h.id, h]));
  for (const x of done) { const h = landed.get(x.id); x.real = x.type === "note_late" ? ["drifting", "gone"].includes(h?.state) : x.type === "note_item" ? Boolean(h?.dropped) : x.type === PRICE ? Boolean(h?.behind) : true; }
  // the same world, on the same draws, with only some of the acts
  const replay = (keep) => { const w = new World(company, { seed, physics: PHYSICS[physics] }); for (const x of done.filter(keep)) w.intervene(x); return w.advanceTo(end); };
  const whole = (w, from = 0, to = end) => w.sales(from, to) + w.saved(from, to);
  const all = replay(() => true);
  for (const l of lists) {
    const mine = done.filter((x) => x.list === l.id);
    l.acts = mine.length;
    l.on_leaving = mine.filter((x) => x.real).length;
    const without = mine.length ? whole(replay((x) => x.list !== l.id)) : whole(all);
    l.truly = whole(all) - without;
    l.made = mine.some((x) => !x.real) ? whole(replay((x) => x.list !== l.id || x.real)) - without : l.truly;
    l.read = readTogether(mine, files, end);
    l.type = mine[0]?.type ?? null;
    delete l.own;
  }
  // a month's acts, by the day that month is decided (as the charge reads a month: scripts/trial/trial.mjs)
  const out = [];
  let before = replay(() => false);
  for (let k = 1; k <= months; k++) {
    const withK = replay((x) => x.month <= k), from = (k - 1) * MONTH_DAYS, to = decidedDay(k), mine = done.filter((x) => x.month === k);
    const real = mine.every((x) => x.real) ? withK : replay((x) => x.month < k || (x.month === k && x.real));
    out.push({ k, acts: mine.length, truly: whole(withK, from, to) - whole(before, from, to), made: whole(real, from, to) - whole(before, from, to), read: readTogether(mine, files), read_new: readTogether(mine.filter((x) => NEW_ONLY.includes(x.type)), files), read_cost: readTogether(mine.filter((x) => x.type === "pushback"), files), read_price: readTogether(mine.filter((x) => x.type === PRICE), files) });
    before = withK;
  }
  // and what everything done so far brought inside each month's own thirty days (orders only moved sooner left out)
  const none = replay(() => false);
  for (const m of out) {
    const from = (m.k - 1) * MONTH_DAYS, to = m.k * MONTH_DAYS, sure = (x) => x.month <= m.k && SURE.includes(x.type);
    const soFar = whole(replay((x) => x.month <= m.k && x.real), from, to);
    m.keeps = soFar - whole(none, from, to);
    m.keeps_sure = done.some(sure) ? whole(replay(sure), from, to) - whole(none, from, to) : 0;
    // the same part with everything else built left in place: an account won back by a ring pays the price that was moved
    m.keeps_sure_beside = done.some(sure) ? soFar - whole(replay((x) => x.month <= m.k && x.real && !SURE.includes(x.type)), from, to) : 0;
    m.read_keeps = readKeeps(done.filter(sure), files, from, to);
    // the rule that would count the month (lib/own_proof.js): it is not told what the owner did, only what the lists
    // showed, and it reads the files as they stood the day the month is decided
    const built = builtProof({ shown, inputs: filesUpTo({ rows: files.inv, bills: files.bills }, dateOf(decidedDay(m.k) - 1)), from: dateOf(from), to: dateOf(to) });
    m.built = built.cents;
    m.built_cost = sum(built.parts.filter((p) => p.kind === "spent_less"), (p) => p.cents);
    // what an account paid extra, before any share of it (the rule now counts all of it)
    m.built_whole = sum(built.parts, (p) => p.paid_cents ?? p.cents);
    // the same as the product ran it: the calls the agent sealed for this month, at what each was credited once read
    const mine = sealed.filter((c) => c.evidence.window.from === dateOf(from));
    m.wired = sum(mine.filter((c) => c.state === "landed"), (c) => c.credited_cents ?? 0);
    m.wired_calls = mine.length;
    m.wired_unread = mine.filter((c) => c.state !== "landed" && c.state !== "missed").length;
  }
  const result = { company: company.key, seed, physics, diligence, lists, months: out, shown: shown.length, sealed: sealed.length, sent: store.outbox.filter((e) => e.type === "send" || e.type === "push").length, sales_a_year: world.sales(-365, 0) };
  // for a closer look at one run (not written to the json): the acts, the rows stamped, the files, and the world run again
  return Object.defineProperty(result, "live", { value: { done, shown, files, replay, whole, end } });
}

const usd = (c) => `${c < 0 ? "-" : ""}$${Math.round(Math.abs(c) / 100).toLocaleString("en-US")}`;
const main = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === here;
if (main) {
  const args = process.argv.slice(2), si = args.indexOf("--seeds");
  // --from a.json,b.json prints the same summary from runs already written (--out), so seeds can be run side by side
  const fi = args.indexOf("--from"), saved = fi >= 0 ? args[fi + 1].split(",").map((f) => JSON.parse(readFileSync(path.resolve(f), "utf8"))) : null;
  const seeds = saved ? [...new Set(saved.flatMap((x) => x.seeds))] : si >= 0 ? args[si + 1].split(",").map(Number) : [101, 202, 303];
  const runs = saved ? saved.flatMap((x) => x.runs) : [];
  for (const company of saved ? [] : Object.values(COMPANIES)) for (const physics of WORLDS) for (const seed of seeds) {
    const t = performance.now();
    runs.push(await runWorth({ company, seed, physics }));
    console.error(`${company.key} ${physics} seed ${seed}: ${Math.round((performance.now() - t) / 1000)} s`);
  }
  const mean = (xs) => (xs.length ? sum(xs) / xs.length : 0);
  for (const key of Object.keys(COMPANIES)) {
    const of = (physics) => runs.filter((r) => r.company === key && r.physics === physics), first = of("typical")[0];
    console.log(`\n== ${COMPANIES[key].business} (${COMPANIES[key].is}), seeds ${seeds.join(", ")}; about ${usd(mean(of("typical").map((r) => r.sales_a_year)))} in sales a year ==`);
    console.log("Each list, six months, a company (the mean of the seeds): rows the owner was shown; acted on, and how many of those met an account truly leaving or an item truly dropped; truly made; orders only moved sooner; read off the files. Then the same in the world where nothing said to a buyer or a supplier changes anything.");
    for (const l of first.lists) {
      const at = (physics, f) => mean(of(physics).map((r) => f(r.lists.find((x) => x.id === l.id) ?? {}) ?? 0));
      const line = (physics) => `${Math.round(at(physics, (x) => x.acts))} acted on (${Math.round(at(physics, (x) => x.on_leaving))} real); truly made ${usd(at(physics, (x) => x.made))}; orders moved ${usd(at(physics, (x) => x.truly - x.made))}; read ${usd(at(physics, (x) => x.read))}`;
      console.log(`  ${l.name} [${l.id}; built ${l.by === "words" ? "from the owner's words" : "by hand"}; from month ${l.from_month}; the owner ${l.does}]${l.needs ? `: shows nothing, it needs ${l.needs}` : ""}`);
      if (ACTS[l.id].act === reprice) console.log(`    of the rows shown, the owner left ${at("typical", (x) => x.left?.purpose).toFixed(1)} where they were on purpose and found ${at("typical", (x) => x.left?.current).toFixed(1)} already on today's prices`);
      if (!l.needs) console.log(`    typical: ${Math.round(at("typical", (x) => x.rows_shown))} rows shown; ${line("typical")}\n    responsive: ${line("responsive")}\n    deaf: ${line("deaf")}`);
    }
    for (const physics of WORLDS) {
      const ms = of(physics).flatMap((r) => r.months.filter((m) => m.k > 1));
      const count = (f) => ms.filter(f).length, over = (c) => c >= PROVEN_CENTS;
      console.log(`  ${physics}: months two to six, ${ms.length} in all. Truly made $1,000 or more: ${count((m) => over(m.made))} (counting orders only moved sooner: ${count((m) => over(m.truly))}). Read at $1,000 or more: ${count((m) => over(m.read))}, of them truly made under $1,000: ${count((m) => over(m.read) && !over(m.made))}. Reading only first buys and costs that came down, at $1,000 or more: ${count((m) => over(m.read_new))}, of them truly made under $1,000: ${count((m) => over(m.read_new) && !over(m.made))}. A month, on average: truly made ${usd(mean(ms.map((m) => m.made)))}, orders moved ${usd(mean(ms.map((m) => m.truly - m.made)))}, read ${usd(mean(ms.map((m) => m.read)))}, first buys and costs down ${usd(mean(ms.map((m) => m.read_new)))}, prices moved ${usd(mean(ms.map((m) => m.read_price)))}.`);
      const sure = (m) => m.read_new + m.read_price, m1 = of(physics).map((r) => r.months[0]);
      console.log(`    counting what everything built so far brought inside the month: $1,000 or more in ${count((m) => over(m.keeps))} of ${ms.length}; a month, on average ${usd(mean(ms.map((m) => m.keeps)))}; by month ${[2, 3, 4, 5, 6].map((k) => usd(mean(of(physics).map((r) => r.months[k - 1].keeps)))).join(", ")}. Of that, from costs that came down and prices moved only: $1,000 or more in ${count((m) => over(m.keeps_sure))}, a month on average ${usd(mean(ms.map((m) => m.keeps_sure)))}; as the files read it: $1,000 or more in ${count((m) => over(m.read_keeps))}, of them truly under $1,000: ${count((m) => over(m.read_keeps) && !over(m.keeps_sure))}, a month on average ${usd(mean(ms.map((m) => m.read_keeps)))}.`);
      console.log(`    the same rule as the product runs it (lib/agent.js: the agent seals what the kept lists show on the Record, and reads each list's month a week after it ends; a list's month under $25 counts nothing): $1,000 or more in ${count((m) => over(m.wired))} of ${ms.length}; of them, everything built truly brought under $1,000: ${count((m) => over(m.wired) && !over(m.keeps))}, and costs and prices beside everything else built: ${count((m) => over(m.wired) && !over(m.keeps_sure_beside))}; a month, on average ${usd(mean(ms.map((m) => m.wired)))}; the most in a month ${usd(Math.max(0, ...ms.map((m) => m.wired)))}; months with a call still unread at the end: ${count((m) => m.wired_unread > 0)}; calls sealed in six months, a company: ${Math.round(mean(of(physics).map((r) => r.sealed)))}; notes sent: ${sum(of(physics).map((r) => r.sent))}.`);
      console.log(`    the rule that counts a month from what was built (lib/own_proof.js), told only what the lists showed: $1,000 or more in ${count((m) => over(m.built))} of ${ms.length}; of them, everything built truly brought under $1,000: ${count((m) => over(m.built) && !over(m.keeps))}; of them, costs that came down and prices moved truly brought under $1,000 with nothing else done: ${count((m) => over(m.built) && !over(m.keeps_sure))}, and beside everything else built: ${count((m) => over(m.built) && !over(m.keeps_sure_beside))} (a month, on average, those truly brought ${usd(mean(ms.map((m) => m.keeps_sure_beside)))} beside everything else); a month, on average ${usd(mean(ms.map((m) => m.built)))}, of it costs ${usd(mean(ms.map((m) => m.built_cost)))}; the most it read in a month ${usd(Math.max(0, ...ms.map((m) => m.built)))}. With a moved price counted whole and not at half: $1,000 or more in ${count((m) => over(m.built_whole))}; of them, everything built truly brought under $1,000: ${count((m) => over(m.built_whole) && !over(m.keeps))}; a month, on average ${usd(mean(ms.map((m) => m.built_whole)))}.`);
      console.log(`    with prices moved read too: at $1,000 or more ${count((m) => over(sure(m)))}, of them truly made under $1,000: ${count((m) => over(sure(m)) && !over(m.made))}; costs that came down and prices moved, without first buys: ${count((m) => over(m.read_cost + m.read_price))}, of them truly made under $1,000: ${count((m) => over(m.read_cost + m.read_price) && !over(m.made))}. Month one, which is paid at signing, a company: truly made ${usd(mean(m1.map((m) => m.made)))}, first buys and costs down ${usd(mean(m1.map((m) => m.read_new)))}, prices moved ${usd(mean(m1.map((m) => m.read_price)))}.`);
    }
  }
  // the control: where a moved price loses no units, what the rule reads of one, counted whole, beside what it brought
  console.log("\n== A control: the typical world, but a moved price loses no units ==");
  for (const company of Object.values(COMPANIES)) {
    const rs = saved ? runs.filter((r) => r.company === company.key && r.physics === "units_stay") : [];
    for (const seed of saved ? [] : seeds) { const t = performance.now(); rs.push(await runWorth({ company, seed, physics: "units_stay" })); console.error(`${company.key} units_stay seed ${seed}: ${Math.round((performance.now() - t) / 1000)} s`); }
    const six = (f) => rs.map((r) => usd(sum(r.months, f))).join(" / ");
    console.log(`  ${company.business}, six months, by seed: the rule read ${six((m) => m.built)}; with a moved price counted whole ${six((m) => m.built_whole)}; costs that came down and prices moved truly brought ${six((m) => m.keeps_sure_beside)}. Of that read, costs: ${six((m) => m.built_cost)}. As the product runs it: ${six((m) => m.wired)}.`);
    if (!saved) runs.push(...rs);
  }
  const dir = path.resolve(path.dirname(here), "../../.cache/trial");
  mkdirSync(dir, { recursive: true });
  const oi = args.indexOf("--out"), out = oi >= 0 ? path.resolve(args[oi + 1]) : path.join(dir, "worth.json");
  writeFileSync(out, JSON.stringify({ seeds, runs }, null, 1));
  console.log(`\nWrote ${out}`);
}
