#!/usr/bin/env node
/**
 * Round three of the proving ground: the offer as it is. Hagen, 2026-12-19: we embed in the owner's own business, hear
 * their gaps in their own words, and build each one into their business from the platform's parts, with nothing
 * ready-made. So the test is no longer what a note brought in. It is: an invented owner states gaps, on the call and
 * in the months after, and for each one the product as it stands is asked three things.
 *
 *   heard   the owner's sentence is put to the product's own reader of an owner's words (lib/own_propose.js): as an
 *           answer of the call, and as a gap said in the signed-in app (lib/owner_gaps.js), which is where a gap said
 *           after the call goes. Does it build the thing the owner meant, another thing, or nothing?
 *   built   can the gap be built from the parts at all (lib/own.js readOwn: a recipe, a measure with a line, a shared
 *           reading, or a query on the data model)? The spec here is composed by hand, as the owner's own assistant
 *           would through the connector (lib/mcp/lists.js keep_list) or as we would at a keyboard.
 *   right   on each weekly file for six months, what the list shows is set beside what is true in the world, which the
 *           list cannot see (scripts/trial/world.mjs keeps who is really leaving, which price was really left behind,
 *           who really pays slowly). Nobody acts on anything here: the lists are judged, not what acting on them does.
 *
 *   node scripts/trial/gaps.mjs                 both companies on seeds 101, 202, 303 (under a minute on four cores)
 *   node scripts/trial/gaps.mjs --seeds 1,2     other seeds
 *
 * Prints the tables docs/build/PROVING.md quotes and writes .cache/trial/gaps.json (out of git). Every company, owner
 * and sentence is invented, and the word rules and the ear were written with these seventeen sentences in view: how often
 * they are heard says the parts are reached and nothing about how owners talk (scripts/trial/ear.mjs measures that on
 * sentences the ear was never shown).
 */
import { execFile } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { promisify } from "node:util";
import { World, dateOf, dayOf } from "./world.mjs";
import { COMPANIES } from "./companies.mjs";
import { importInvoices } from "../../lib/importer.js";
import { importBills } from "../../lib/bill_import.js";
import { memoryStore } from "../../lib/agent_store.js";
import { MAX_SHOWN, ownResult, ownSaid, readOwn } from "../../lib/own.js";
import { keepProposal, proposeForGaps, proposeLists, regularItems } from "../../lib/own_propose.js";
import { answerFor, sayGap } from "../../lib/owner_gaps.js";
import { nameSaid } from "../../lib/notes.js";
import { MAX_ROWS, runQuery } from "../../lib/model.js";

export const MONTHS = 6, MONTH_DAYS = 30, EVERY = 7;
const here = fileURLToPath(import.meta.url);

// ── what is true in the world on the file's last day, by the name a list's row carries ──
const LEAVING = ["drifting", "gone"], NEWS_DAYS = 90;
/** The day an account's present trouble began: the first day of its unbroken run of anything but loyal. */
const beganOn = (world, a) => { let start = null; for (const [d, s] of world.truth.get(a.name) ?? []) start = s === "loyal" ? null : start ?? d; return start; };
/**
 * Accounts truly pulling away or gone. One shut for a few weeks and coming back is neither right nor wrong to list.
 * `news` is the ones whose trouble began in the last NEWS_DAYS: an account gone a year is true, and no use to hear again.
 */
const notBuying = ({ world, until }) => {
  const yes = world.accounts.filter((a) => LEAVING.includes(a.state));
  return { yes: new Set(yes.map((a) => a.name)), maybe: new Set(world.accounts.filter((a) => a.state === "paused").map((a) => a.name)),
    news: new Set(yes.filter((a) => beganOn(world, a) >= until - NEWS_DAYS).map((a) => a.name)) };
};
/** Accounts that take an item and have truly dropped it, or are pulling away with it. */
const itemGone = (code) => ({ world, until }) => {
  const takes = world.accounts.filter((a) => a.basket.some((b) => b.code === code)), item = (a) => a.basket.find((b) => b.code === code);
  const yes = takes.filter((a) => LEAVING.includes(a.state) || item(a).dropped);
  return { yes: new Set(yes.map((a) => a.name)), maybe: new Set(takes.filter((a) => a.state === "paused").map((a) => a.name)),
    news: new Set(yes.filter((a) => (LEAVING.includes(a.state) ? beganOn(world, a) : item(a).since) >= until - NEWS_DAYS).map((a) => a.name)) };
};
/** Accounts truly paying a price the list has since moved past, on purpose or forgotten. */
const behind = ({ world }) => ({ yes: new Set(world.accounts.filter((a) => Object.keys(a.stuck).length).map((a) => a.name)), maybe: new Set() });
const slowPayers = ({ world }) => ({ yes: new Set(world.accounts.filter((a) => a.payLag >= 50).map((a) => a.name)), maybe: new Set() });
/**
 * Items a supplier truly raised in the last 90 days, by the row's own name (supplier · item): a rise on the supplier's
 * whole line, or one item creeping. One the owner has not been billed for since cannot be on any file yet, and one
 * from a few weeks further back may first have reached a bill inside the 90 days: neither is right or wrong to list.
 */
const RISE_DAYS = 90, RISE_EDGE = 150;
const supplierRises = ({ world, until }) => {
  const yes = new Set(), maybe = new Set();
  for (const it of world.items.values()) {
    const rises = [...world.events.filter((e) => e.group === it.supplier), ...world.creeps.filter((e) => e.code === it.code)].filter((e) => e.day <= until && e.day > until - RISE_EDGE);
    if (!rises.length) continue;
    const who = `${nameSaid(it.supplier)} · ${it.name}`, billedSince = (e) => world.bills.some((b) => b.code === it.code && b.day >= e.day && b.day <= until);
    if (rises.some((e) => e.day > until - RISE_DAYS && billedSince(e))) yes.add(who); else maybe.add(who);
  }
  return { yes, maybe };
};
/** Accounts of a trade that takes an item and have never had it from this company. A plant buys across the whole list: neither. */
const neverHad = (code, kind) => ({ world, until }) => {
  const live = world.accounts.filter((a) => a.joined <= until && a.state !== "gone" && !a.basket.some((b) => b.code === code));
  return { yes: new Set(live.filter((a) => a.kind === kind).map((a) => a.name)), maybe: new Set(live.filter((a) => a.kind === "plant").map((a) => a.name)) };
};

/** How the world judges a list, for the ontology's bench (scripts/trial/ontology_bench.mjs) to judge by the same truth. */
export const TRUTHS = { notBuying, itemGone, behind, slowPayers, supplierRises, neverHad, LEAVING, NEWS_DAYS };

// ── a report: the list is arithmetic on the owner's own file, so it is checked line for line against the world's books ──
const sameSet = (got, want, total) => ({ total, shown: Math.min(MAX_SHOWN, total), shown_judged: Math.min(MAX_SHOWN, got.length), shown_right: got.slice(0, MAX_SHOWN).filter((x) => want.has(x)).length,
  full_judged: got.length, full_right: got.filter((x) => want.has(x)).length, truly: want.size, covered: total > MAX_ROWS ? Math.min(total, want.size) : got.filter((x) => want.has(x)).length });
/** A kept recipe's rows, whole (lib/own.js ownResult): who each names, and the number it is sorted by. */
const recipeRows = (own, { inputs, asOf }) => ownResult(own, inputs, asOf, { max: 1e6 });
const rowsOf = (own, { inputs, asOf }) => runQuery({ ...own.query, limit: MAX_ROWS }, inputs, asOf);
const lateInvoices = (own, c) => {
  const r = own.recipe ? recipeRows(own, c) : rowsOf(own, c);
  // the files know of payments made after the last invoice, so late is counted to the later of the two (lib/model.js)
  const known = c.world.invoices.reduce((m, v) => (v.day <= c.until && v.paidDay <= c.until && v.paidDay > m ? v.paidDay : m), c.asOfDay);
  const want = new Set(c.world.invoices.filter((v) => v.day <= c.until && v.paidDay > c.until && v.due < known).map((v) => v.no));
  return sameSet(r.rows.map((x) => (own.recipe ? x.who.split(" · ").at(-1) : String(x.order))), want, r.total);
};
const biggest = (own, c) => {
  const r = own.recipe ? recipeRows(own, c) : rowsOf(own, c);
  const by = new Map();
  for (const v of c.world.invoices) if (v.day <= c.until && v.day >= c.asOfDay - 90) by.set(v.who, (by.get(v.who) ?? 0) + v.cents);
  const want = new Set([...by].sort((a, b) => b[1] - a[1]).slice(0, MAX_SHOWN).map(([who, cents]) => `${who}|${cents}`));
  const got = r.rows.slice(0, MAX_SHOWN).map((x) => (own.recipe ? `${x.who}|${Math.round(x.value * 100)}` : `${x.account}|${Math.round(x.sum_total_usd * 100)}`));
  return { ...sameSet(got, want, r.total), truly: want.size };
};
const opened = (own, c) => {
  const r = own.recipe ? recipeRows(own, c) : rowsOf(own, c);
  const first = new Map();
  for (const v of c.world.invoices) if (v.day <= c.until && !first.has(v.who)) first.set(v.who, v.day);
  const want = new Set([...first].filter(([, d]) => d >= c.asOfDay - 365).map(([who]) => who));
  return sameSet(r.rows.map((x) => (own.recipe ? x.who : x.account)), want, r.total);
};

const KEEPS_AN_EYE = (o) => o.recipe === "gone_quiet" || ["days_past_usual", "days_since_order"].includes(o.measure) || ["slipping", "lapsed"].includes(o.reading);
const twiceItsGap = (code, { inputs, asOf }) => Math.min(730, Math.max(7, Math.round((regularItems(inputs.rows, asOf).find((it) => it.code === code)?.gap ?? 30) * 2)));

/** A watch on who stopped buying one item, whichever part it is made of. */
const watches = (code) => (o) => (o.measure === "days_since_item" && o.item?.code === code) || (o.recipe === "item_lapsed" && o.inputs.item === code);

/**
 * The owners' gaps. Each: when it is said (an answer of the call, or the month the owner brings it up), the owner's
 * words, the kind of problem it is (four kinds, chosen to be unlike each other), `fits` (whether a list is the thing meant),
 * `spec` (the list composed by hand from the parts), `short` (what the
 * hand-built list leaves out of what was said) and `truth` or `exact` (how the world judges it; neither where the world
 * keeps no answer).
 */
export const GAPS = {
  ashgrove: [
    { id: "contract_prices", when: "bend", problem: "prices and margin",
      said: "QuickBooks gives every customer the same price list, so the contract prices live in my head.",
      fits: (o) => o.recipe === "prices_behind", truth: behind,
      short: "A price left behind on purpose shows beside one forgotten until the owner enters the agreed one.",
      spec: (g) => ({ name: "Prices left behind", asked: g.said, recipe: "prices_behind", inputs: { mistakes_only: false }, every: "monday" }) },
    { id: "quiet", when: "gaps", problem: "accounts",
      said: "I keep a spreadsheet of who hasn't ordered lately",
      fits: KEEPS_AN_EYE, truth: notBuying,
      spec: (g) => ({ name: "Hasn't ordered lately", asked: g.said, measure: "days_past_usual", op: "over", value: 7, every: "day" }) },
    { id: "late_invoices", when: "gaps", problem: "reports",
      said: "I chase late invoices by phone on Fridays",
      fits: (o) => o.recipe === "late_invoices" || (o.query?.table === "orders" && o.query.where.some((w) => w.field === "days_past_due")), exact: lateInvoices,
      spec: (g) => ({ name: "Late invoices", asked: g.said, every: "friday",
        query: { table: "orders", where: [{ field: "open", op: "=", value: true }, { field: "days_past_due", op: ">", value: 0 }], fields: ["order", "account", "date", "total_usd", "due", "days_past_due"], sort: [{ by: "days_past_due", dir: "desc" }] } }) },
    { id: "cutting_fluid", when: "wish", problem: "accounts",
      said: "Tell me when a shop stops buying cutting fluid before they're gone for good.",
      fits: watches("CTF-5"), truth: itemGone("CTF-5"),
      spec: (g, c) => ({ name: "Cutting fluid watch", asked: g.said, measure: "days_since_item", op: "over", value: twiceItsGap("CTF-5", c), item: "CTF-5", every: "day" }) },
    { id: "supplier_rises", when: 2, problem: "prices and margin",
      said: "Norden put fasteners up again and I only saw it when the bill came. Which suppliers went up on me, and on what?",
      fits: (o) => o.recipe === "supplier_rises" || o.reading === "supplier_rises", truth: supplierRises,
      spec: (g) => ({ name: "Suppliers that went up", asked: g.said, reading: "supplier_rises", every: "monday" }) },
    { id: "shelves", when: 3, problem: "stock",
      said: "Every Monday I walk the shelves to see what to buy. Tell me what's about to run out.",
      fits: (o) => (o.recipe === "running_low" && !o.inputs.materials) || o.reading === "running_low" || o.measure === "days_of_stock",
      spec: (g) => ({ name: "About to run out", asked: g.said, reading: "running_low", every: "monday" }) },
    { id: "inserts", when: 4, problem: "reports",
      said: "Every machine shop I sell to uses carbide inserts. Which ones aren't buying them from me?",
      fits: (o) => (o.measure === "item_fit_pct" && o.item?.code === "INS-CNMG") || (o.recipe === "never_bought" && o.inputs.item === "INS-CNMG"), truth: neverHad("INS-CNMG", "machine shop"),
      short: "The model does not know which accounts are machine shops. It lists accounts that have never bought inserts and whose own buying is at least a third what the buyers of inserts buy.",
      spec: (g) => ({ name: "Not buying carbide inserts", asked: g.said, measure: "item_fit_pct", op: "over", value: 33, item: "INS-CNMG", every: "monday" }) },
    { id: "biggest", when: 5, problem: "reports",
      said: "Who are my twenty biggest accounts this quarter, and is each one up or down?",
      fits: (o) => o.recipe === "biggest" || (o.query?.table === "orders" && o.query.group_by.includes("account")), exact: biggest,
      short: "Today shows ten rows, not twenty, and one list cannot set this quarter beside the last.",
      spec: (g) => ({ name: "Biggest accounts this quarter", asked: g.said, every: "monday",
        query: { table: "orders", where: [{ field: "date", op: ">=", value: "90 days ago" }], group_by: ["account"], measures: [{ op: "sum", field: "total_usd" }], sort: [{ by: "sum_total_usd", dir: "desc" }] } }) },
    { id: "quotes", when: 6, problem: "reports",
      said: "I send quotes out of Word and never find out which ones turned into orders.",
      fits: (o) => o.recipe === "quotes", kept: "somewhere to keep each quote",
      short: "No file carries a quote: the owner logs each one on the customer's page, and until one is logged it shows nothing.",
      spec: (g) => ({ name: "Quotes and what they became", asked: g.said, recipe: "quotes", every: "monday" }) },
  ],
  corvale: [
    { id: "stopped", when: "bend", problem: "accounts",
      said: "Our batch software tracks what we make, not who has stopped buying it.",
      fits: KEEPS_AN_EYE, truth: notBuying,
      spec: (g) => ({ name: "Stopped buying", asked: g.said, measure: "days_past_usual", op: "over", value: 7, every: "day" }) },
    { id: "price_sheets", when: "gaps", problem: "prices and margin",
      said: "Sales keeps the price sheets in a shared folder and nobody knows which customer is on which year's sheet.",
      fits: (o) => o.recipe === "prices_behind" || o.query?.table === "prices", truth: behind,
      short: "It is built on the day this year's sheet went out, which the owner has to tell us; when the next sheet goes out the list has to be told again.",
      // the owner knows the day this year's sheet went out; a price still paid after it, that began before it, is last year's
      spec: (g, c) => {
        const sheet = dateOf(c.world.events.filter((e) => e.group === "HOUSE" && e.day <= 0).at(-1).day);
        return { name: "On an old price sheet", asked: g.said, every: "monday",
          query: { table: "prices", where: [{ field: "current", op: "=", value: true }, { field: "from", op: "<", value: sheet }, { field: "to", op: ">=", value: sheet }], group_by: ["account"], measures: [{ op: "count" }], sort: [{ by: "count", dir: "desc" }] } };
      } },
    { id: "zinc", when: "wish", problem: "accounts",
      said: "Show me which fabricators have gone quiet on zinc primer.",
      fits: watches("ZRP-5G"), truth: itemGone("ZRP-5G"),
      short: "It lists every account that buys it, not only fabricators: the model does not know what kind of business an account is.",
      spec: (g, c) => ({ name: "Zinc primer watch", asked: g.said, measure: "days_since_item", op: "over", value: twiceItsGap("ZRP-5G", c), item: "ZRP-5G", every: "day" }) },
    { id: "resin_margin", when: 2, problem: "prices and margin",
      said: "Resin went up twice this year and our prices didn't move. Which products am I making less on now?",
      fits: (o) => o.recipe === "margin_fell",
      short: "It waits for what each product is made of, which the owner enters once.",
      spec: (g) => ({ name: "Making less on", asked: g.said, recipe: "margin_fell", every: "monday" }) },
    { id: "late_payers", when: 3, problem: "reports",
      said: "Two of my big accounts stretch me to sixty days and I only notice when cash gets tight. Who's paying late?",
      fits: (o) => ["slow_payers", "late_invoices"].includes(o.recipe) || o.measure === "days_to_pay" || (o.query?.table === "orders" && o.query.where.some((w) => w.field === "days_past_due")), truth: slowPayers,
      spec: (g) => ({ name: "Paying late", asked: g.said, measure: "days_to_pay", op: "over", value: 45, every: "monday" }) },
    { id: "half_orders", when: 4, problem: "accounts",
      said: "Tell me when one of my top accounts orders half what they normally do.",
      fits: (o) => o.recipe === "ordering_less" || o.measure === "spend_change_pct" || o.query?.where?.some((w) => w.field === "spend_change_pct"), truth: notBuying,
      short: "It watches every account, not only the top ones.",
      spec: (g) => ({ name: "Ordering half as much", asked: g.said, measure: "spend_change_pct", op: "under", value: -50, every: "monday" }) },
    { id: "zinc_dust", when: 5, problem: "stock",
      said: "We ran out of zinc dust in March and lost a week of production. Warn me before a material runs short.",
      fits: (o) => o.recipe === "running_low" && o.inputs.materials === true,
      short: "It waits for a stock count of the materials and what each product is made of.",
      spec: (g) => ({ name: "Materials about to run short", asked: g.said, recipe: "running_low", inputs: { materials: true }, every: "day" }) },
    { id: "new_accounts", when: 6, problem: "reports",
      said: "Which accounts did we open this year, and have they reordered?",
      fits: (o) => o.recipe === "opened" || (o.query?.table === "accounts" && o.query.where.some((w) => w.field === "first_order")), exact: opened,
      spec: (g) => ({ name: "Opened this year", asked: g.said, every: "monday",
        query: { table: "accounts", where: [{ field: "first_order", op: ">=", value: "365 days ago" }], fields: ["account", "first_order", "orders", "last_order", "spend_usd"], sort: [{ by: "orders", dir: "asc" }] } }) },
  ],
};

/** Three parts that could each be "who is leaving", judged side by side so the builder's first choice is not a guess. */
const WATCHES = [
  { key: "days_past_usual over 7", raw: { measure: "days_past_usual", op: "over", value: 7 } },
  { key: "reading slipping", raw: { reading: "slipping" } },
  { key: "reading lapsed", raw: { reading: "lapsed" } },
  { key: "spend_change_pct under -50", raw: { measure: "spend_change_pct", op: "under", value: -50 } },
  // the same line as the first, less the accounts whose last order is over 90 days back: late, and not yet old news
  { key: "past usual over 7, ordered inside 90 days", raw: { query: { table: "accounts", where: [{ field: "days_past_usual", op: ">", value: 7 }, { field: "days_since_order", op: "<=", value: 90 }], fields: ["account", "days_past_usual", "days_since_order", "usual_gap_days", "last_order_usd"], sort: [{ by: "days_past_usual", dir: "desc" }] } } },
];

/** One list on one day's files, against the world. */
function judge(own, gap, c) {
  const r = ownResult(own, c.inputs, c.asOf, { max: 1e6 });
  if (r.needs) return { needs: r.needs };
  if (gap.exact) return gap.exact(own, c);
  if (!gap.truth) return { total: r.total };
  // a price is a customer and an item, and the world keeps which customers are behind
  const t = gap.truth(c), full = [...new Set(r.rows.map((x) => (own.recipe === "prices_behind" ? x.who.split(" · ")[0] : x.who)))], shown = full.slice(0, MAX_SHOWN);
  const judged = (xs) => xs.filter((w) => !t.maybe.has(w));
  return { total: r.total, shown: shown.length, shown_judged: judged(shown).length, shown_right: shown.filter((w) => t.yes.has(w)).length,
    ...(t.news ? { shown_news: shown.filter((w) => t.news.has(w)).length, news: t.news.size, news_shown: [...t.news].filter((w) => shown.includes(w)).length } : {}),
    full_judged: judged(full).length, full_right: full.filter((w) => t.yes.has(w)).length, truly: t.yes.size, covered: [...t.yes].filter((w) => full.includes(w)).length, names: full };
}

const sum = (xs, f) => xs.reduce((s, x) => s + (f(x) ?? 0), 0);
/** Six months of one list, as two shares: of the rows Today shows, how many are true; of what is true, how much the list holds. */
function over(weeks) {
  const ok = weeks.filter((w) => w && !w.needs && w.shown_judged != null);
  if (!ok.length) return weeks.some((w) => w?.needs) ? { needs: weeks.find((w) => w?.needs).needs } : { files: weeks.length, rows: Math.round(sum(weeks, (w) => w?.total) / Math.max(1, weeks.length)) };
  const judged = sum(ok, (w) => w.shown_judged), truly = sum(ok, (w) => w.truly);
  return { files: ok.length, rows: Math.round((sum(ok, (w) => w.total) / ok.length) * 10) / 10, empty_files: ok.filter((w) => !w.total).length,
    shown_right: judged ? sum(ok, (w) => w.shown_right) / judged : null, all_right: sum(ok, (w) => w.full_judged) ? sum(ok, (w) => w.full_right) / sum(ok, (w) => w.full_judged) : null,
    covered: truly ? sum(ok, (w) => w.covered) / truly : null, truly: Math.round((truly / ok.length) * 10) / 10,
    ...(ok.some((w) => w.news != null) ? { shown_news: judged ? sum(ok, (w) => w.shown_news) / judged : null, news_shown: sum(ok, (w) => w.news) ? sum(ok, (w) => w.news_shown) / sum(ok, (w) => w.news) : null } : {}) };
}

/** One company on one seed: the call, the lists, six months of weekly files. */
export async function runGaps({ company, seed = 101, format = "full", months = MONTHS } = {}) {
  const world = new World(company, { seed }), id = "trial", gaps = GAPS[company.key];
  const discovery = { bend: company.heard.bend, gaps: company.heard.gaps, wish: company.heard.wish };
  const store = memoryStore({ clients: { [id]: { setup: { business: company.business, owner: company.owner, discovery }, contact: { name: company.owner, business: company.business } } } });
  const days = Array.from({ length: Math.floor((months * MONTH_DAYS) / EVERY) + 1 }, (_, i) => i * EVERY);
  const lists = [], watches = [], keptRows = [], out = { company: company.key, seed, format, gaps: [] };
  let call = null;

  for (const d of days) {
    world.advanceTo(d - 1);
    const f = world.files(d, format), at = new Date(Date.parse(`${dateOf(d)}T15:00:00Z`)).toISOString();
    const inv = importInvoices(f.invoices), bills = importBills(f.bills);
    await store.putInput(id, "invoices", { name: "sales.csv", rows: inv.rows, at });
    await store.putInput(id, "bills", { name: "bills.csv", rows: bills.rows, at });
    const inputs = await store.inputs(id), asOf = inputs.rows.reduce((m, r) => (r.when > m ? r.when : m), "");
    const c = { world, inputs, asOf, asOfDay: dayOf(asOf), until: d - 1 };

    if (d === 0) {
      // the call: what the product itself proposes from the three answers, and the owner keeps every one
      const proposals = proposeLists({ inputs, asOf, discovery, kept: [] });
      let kept = [];
      for (const p of proposals) { const r = keepProposal(kept, p.key, proposals, at); if (r.list) kept = r.list; }
      await store.putInput(id, "own", { name: "Your own", rows: kept, at });
      const after = proposeLists({ inputs: await store.inputs(id), asOf, discovery, kept });
      call = { proposals: proposals.map((p) => ({ key: p.key, from: p.from, name: p.name, said: p.said, total: p.total, needs: p.needs })), kept: kept.length, proposed_after_keeping: after.map((p) => p.name) };
      for (const o of kept) keptRows.push({ own: o, totals: [] });
      // which answer each proposal was made from: the same rules on that answer alone
      const madeFrom = Object.fromEntries(Object.keys(discovery).map((k) => [k, proposeLists({ inputs, asOf, discovery: { [k]: discovery[k] }, kept: [] }).filter((p) => p.from === "discovery").map((p) => p.key)]));
      for (const g of gaps) {
        const onCall = typeof g.when === "string";
        const fitting = onCall ? proposals.filter((p) => p.from === "discovery" && g.fits(p.own)) : [];
        // built for this gap only when it was made from the answer the gap was said in; a list made from another answer
        // that happens to serve it is said to be that
        const mine = fitting.find((p) => madeFrom[g.when].includes(p.key)) ?? null, lucky = mine ? null : fitting[0] ?? null;
        // the same sentence alone, as if it were the whole of one answer: what the word rules make of it
        const alone = proposeLists({ inputs, asOf, discovery: { gaps: g.said }, kept: [] }).filter((p) => p.from === "discovery");
        const heard = alone.some((p) => g.fits(p.own)) ? "the thing meant" : alone.length ? "another thing" : "nothing";
        // and said in the signed-in app (lib/owner_gaps.js), where a gap can be said any day: the list made ready from it
        const made = proposeForGaps({ inputs, asOf, gaps: [sayGap([], g.said, at).gap] })[0] ?? null;
        // an ask for what nobody has entered yet is answered with software to keep it in, not with an empty list
        const kept = !made && g.kept && answerFor(g.said, { inputs, asOf })?.kind === "software";
        const inApp = kept ? { name: "Software of its own", software: true, meant: true, needs: g.kept } : made ? { name: made.name, meant: Boolean(g.fits(made.own)), needs: made.needs ?? null } : null;
        const hand = readOwn(g.spec(g, c), { rows: inputs.rows });
        const row = { id: g.id, when: g.when, problem: g.problem, said: g.said, heard, heard_as: alone.map((p) => p.name), in_app: inApp, on_call: mine ? mine.name : null, by_another_answer: lucky ? lucky.name : null,
          hand: hand.own ? ownSaid(hand.own) : null, refused: hand.say ?? null, short: g.short ?? null, weeks: {} };
        out.gaps.push(row);
        const ready = mine ?? lucky ?? (inApp?.meant && made ? made : null);
        if (ready) lists.push({ gap: g, row, by: "product", own: ready.own });
        if (hand.own) lists.push({ gap: g, row, by: "hand", own: hand.own });
      }
      for (const w of WATCHES) { const r = readOwn({ name: w.key, asked: w.key, every: "day", ...w.raw }, { rows: inputs.rows }); if (r.own) watches.push({ key: w.key, own: r.own, weeks: [] }); }
    }
    for (const l of lists) (l.row.weeks[l.by] ??= []).push(judge(l.own, l.gap, c));
    for (const w of watches) w.weeks.push(judge(w.own, { truth: notBuying }, c));
    for (const k of keptRows) k.totals.push(ownResult(k.own, inputs, asOf).total);
  }

  // how soon the lists that watch for an account leaving held each account that truly began to, in these six months
  const end = months * MONTH_DAYS, onsets = [];
  for (const [who, t] of world.truth) { const x = t.find(([d, s]) => d >= 0 && d < end - 28 && LEAVING.includes(s)); if (x) onsets.push({ who, day: x[0] }); }
  const sooner = (weeks) => {
    const within = (rows) => onsets.filter((o) => { const i = days.findIndex((d, k) => d - 1 >= o.day && rows(weeks[k])?.includes(o.who)); return i >= 0 && days[i] - 1 - o.day <= 28; }).length;
    return { began: onsets.length, listed_in_4_weeks: within((w) => w?.names), shown_in_4_weeks: within((w) => w?.names?.slice(0, MAX_SHOWN)) };
  };
  for (const g of out.gaps) {
    const gap = gaps.find((x) => x.id === g.id);
    g.result = Object.fromEntries(Object.entries(g.weeks).map(([by, weeks]) => [by, { ...over(weeks), ...(gap.truth === notBuying ? { sooner: sooner(weeks) } : {}) }]));
    for (const r of Object.values(g.result)) delete r.names;
    delete g.weeks;
  }
  // each list the owner kept on the call: how many rows it showed a week, and the weeks it showed none
  call.kept_lists = keptRows.map((k) => ({ name: k.own.name, rows_a_week: Math.round((sum(k.totals, (x) => x) / k.totals.length) * 10) / 10, empty_weeks: k.totals.filter((x) => !x).length, weeks: k.totals.length }));
  out.call = call;
  out.watches = watches.map((w) => ({ key: w.key, ...over(w.weeks), sooner: sooner(w.weeks) }));
  return out;
}

/**
 * What each month holds: the gaps the owner brought that month, and how many of them were built, and by whom. Each gap
 * is counted once among: built by the product on the call, made ready in the app as the thing meant (showing rows, or
 * waiting on a file or a fact), and buildable by hand only. `in_app_other` and `in_app_heard` say what the app did with
 * the ones it did not get right, and `by_another_answer` is a note on a gap counted by hand.
 */
export function ledger(run) {
  return Array.from({ length: MONTHS }, (_, i) => {
    const k = i + 1, said = run.gaps.filter((g) => (typeof g.when === "string" ? 1 : g.when) === k);
    const usable = (g) => g.hand && !Object.values(g.result).some((r) => r.needs);
    // a gap said after the call is said in the app: a list ready from it that is the thing meant, another thing, or none
    const later = said.filter((g) => typeof g.when === "number");
    const meant = (g) => later.includes(g) && Boolean(g.in_app?.meant);
    return { month: k, said: said.length, by_product: said.filter((g) => g.on_call).length, by_another_answer: said.filter((g) => g.by_another_answer).length,
      in_app_meant: later.filter(meant).length, in_app_shows: later.filter((g) => meant(g) && !g.in_app.needs).length, in_app_other: later.filter((g) => g.in_app && !g.in_app.meant).length, in_app_heard: later.filter((g) => !g.in_app).length,
      by_hand: said.filter((g) => !g.on_call && !meant(g) && usable(g)).length,
      waits_on_a_file: said.filter((g) => g.hand && !usable(g)).length };
  });
}

/** Each run in a process of its own, as many at once as the machine has cores: one company on one seed shares nothing. */
async function sideBySide(jobs) {
  const out = new Array(jobs.length), queue = jobs.map((job, i) => [job, i]);
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [job, i] = next, t = performance.now();
      out[i] = JSON.parse((await promisify(execFile)(process.execPath, [here, "--one", JSON.stringify(job)], { maxBuffer: 1 << 28 })).stdout);
      console.error(`${job.key} seed ${job.seed}${job.format === "full" ? "" : `, ${job.format}`}: ${Math.round((performance.now() - t) / 1000)} s`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, worker));
  return out;
}

const pct = (x) => (x == null ? "n/a" : `${Math.round(x * 100)}%`);
const main = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === here;
if (main && process.argv[2] === "--one") {
  const { key, ...job } = JSON.parse(process.argv[3]);
  process.stdout.write(JSON.stringify(await runGaps({ company: COMPANIES[key], ...job })));
} else if (main) {
  const args = process.argv.slice(2), si = args.indexOf("--seeds");
  const seeds = si >= 0 ? args[si + 1].split(",").map(Number) : [101, 202, 303], keys = Object.keys(COMPANIES);
  const jobs = [...keys.flatMap((key) => seeds.map((seed) => ({ key, seed, format: "full", months: MONTHS }))),
    // the same companies on the report an accounting system gives, with no due date and no paid date: which lists go dark
    ...keys.map((key) => ({ key, seed: seeds[0], format: "qbo", months: 1 }))];
  const done = await sideBySide(jobs), runs = done.filter((_, i) => jobs[i].format === "full"), dark = done.filter((_, i) => jobs[i].format === "qbo");

  const mean = (xs) => { const v = xs.filter((x) => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  for (const key of Object.keys(COMPANIES)) {
    const rs = runs.filter((r) => r.company === key), first = rs[0];
    console.log(`\n== ${COMPANIES[key].business} (${COMPANIES[key].is}), seeds ${seeds.join(", ")} ==`);
    console.log(`The call. The product proposed: ${first.call.proposals.map((p) => `${p.name} [from ${p.from}]`).join("; ")}. After the owner kept all ${first.call.kept}, it proposed: ${first.call.proposed_after_keeping.join("; ") || "nothing more"}.`);
    for (const k of first.call.kept_lists) { const all = rs.map((r) => r.call.kept_lists.find((x) => x.name === k.name)).filter(Boolean); console.log(`  kept: ${k.name}: ${mean(all.map((x) => x.rows_a_week))?.toFixed(1)} rows a week; showed nothing in ${sum(all, (x) => x.empty_weeks)} of ${sum(all, (x) => x.weeks)} weeks`); }
    for (const g of first.gaps) {
      const all = rs.map((r) => r.gaps.find((x) => x.id === g.id));
      const by = (who, f) => mean(all.map((x) => (x.result[who] ? f(x.result[who]) : null)));
      const who = all[0].result.product ? "product" : g.hand ? "hand" : null;
      const needs = who && all[0].result[who]?.needs;
      console.log(`\n[${typeof g.when === "string" ? `call, ${g.when}` : `month ${g.when}`}] ${g.problem}: "${g.said}"`);
      console.log(`  word rules, given this sentence alone: built ${g.heard}${g.heard_as.length ? ` (${g.heard_as.join(", ")})` : ""}`);
      console.log(`  ${typeof g.when === "string" ? `on the call: ${g.on_call ? `the product built it (${g.on_call})` : g.by_another_answer ? `not from this answer; the list it made from another answer serves it (${g.by_another_answer})` : "the product did not build it"}`
        : `said in the app: ${g.in_app?.software ? `software of its own is the answer, and it needs ${g.in_app.needs}` : g.in_app ? `a list is ready, ${g.in_app.meant ? "the thing meant" : "another thing"} (${g.in_app.name})${g.in_app.needs ? `, and it needs ${g.in_app.needs}` : ""}` : "heard, kept as said, nothing built"}`}`);
      console.log(`  from the parts, by hand: ${g.hand ?? `refused: ${g.refused}`}${g.short ? ` Short of what was said: ${g.short}` : ""}`);
      if (needs) console.log(`  it shows nothing: it needs ${needs}`);
      else if (who && by(who, (r) => r.shown_right) != null) {
        console.log(`  six months, built by ${who}: about ${by(who, (r) => r.rows)?.toFixed(1)} rows a week; of the rows Today shows, ${pct(by(who, (r) => r.shown_right))} true; of all its rows, ${pct(by(who, (r) => r.all_right))} true; it holds ${pct(by(who, (r) => r.covered))} of what is true (about ${by(who, (r) => r.truly)?.toFixed(1)} a week)`);
        if (by(who, (r) => r.shown_news) != null) console.log(`  news: of the rows Today shows, ${pct(by(who, (r) => r.shown_news))} began in the last ${NEWS_DAYS} days; of everything that began in the last ${NEWS_DAYS} days, Today's rows hold ${pct(by(who, (r) => r.news_shown))}`);
        const s = all.map((x) => x.result[who]?.sooner).filter(Boolean);
        if (s.length) console.log(`  accounts that began to leave in these months: ${sum(s, (x) => x.began)}; somewhere on the list within 4 weeks: ${sum(s, (x) => x.listed_in_4_weeks)}; in the rows Today shows within 4 weeks: ${sum(s, (x) => x.shown_in_4_weeks)}`);
      } else if (who) console.log(`  six months, built by ${who}: about ${by(who, (r) => r.rows)} rows a week; the world keeps no answer to judge it by`);
    }
    console.log("\n  Which part for \"who is leaving\":");
    for (const w of first.watches) {
      const all = rs.map((r) => r.watches.find((x) => x.key === w.key));
      console.log(`    ${w.key}: ${mean(all.map((x) => x.rows))?.toFixed(1)} rows a week; shown rows true ${pct(mean(all.map((x) => x.shown_right)))}; shown rows that are news ${pct(mean(all.map((x) => x.shown_news)))}; of ${sum(all, (x) => x.sooner.began)} that began to leave, ${sum(all, (x) => x.sooner.listed_in_4_weeks)} listed and ${sum(all, (x) => x.sooner.shown_in_4_weeks)} shown within 4 weeks`);
    }
    console.log("\n  Month by month (gaps the owner brought; built by the product; buildable by hand only; waiting on a file):");
    for (const m of ledger(first)) console.log(`    month ${m.month}: ${m.said} said; ${m.by_product} by the product on the call${m.by_another_answer ? ` (and ${m.by_another_answer} served by a list made from another answer)` : ""}; in the app: ${m.in_app_meant} the thing meant, ${m.in_app_other} another thing, ${m.in_app_heard} heard only; ${m.by_hand} by hand only; ${m.waits_on_a_file} waiting on a file or a fact`);
    const d = dark.find((r) => r.company === key);
    console.log("\n  On the sales report an accounting system gives (no due date, no paid date), the lists that show nothing:");
    for (const g of d.gaps) for (const [by, r] of Object.entries(g.result)) if (r.needs || r.rows === 0) console.log(`    ${g.id} (${by}): ${r.needs ? `needs ${r.needs}` : "no rows, and no word why"}`);
  }
  const dir = path.resolve(path.dirname(here), "../../.cache/trial");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "gaps.json"), JSON.stringify({ seeds, runs, dark }, null, 1));
  console.log(`\nWrote ${path.join(dir, "gaps.json")}`);
}
