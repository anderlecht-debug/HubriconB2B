#!/usr/bin/env node
/**
 * The ontology's bench (docs/build/ONTOLOGY.md, "Measured"). Round three of the proving ground (scripts/trial/gaps.mjs,
 * docs/build/PROVING.md) put 17 gaps two invented owners said to the parts as they were: 13 could be built by hand and
 * 4 had no part. This puts the same 17 to the ontology: each gap is built as a tool (lib/tool.js), the way Hubris's AI
 * builder will write one, and each week for six months the tool's list is set beside what is true in the world, by the
 * same truth round three used.
 *
 * What the owner tells Hubris is given here as an owner would give it, from what the invented owner knows and the
 * files cannot: the prices agreed on purpose with a customer (an agreed price each), what each of their products is
 * made of (a material each), and what kind of business each customer is (an edit each). Nothing is given that an owner
 * could not say. Where the world has nothing to judge by (no quotes, no stock count), the tool is built and not judged.
 *
 *   node scripts/trial/ontology_bench.mjs               both companies on seeds 101, 202, 303 (about 2 minutes)
 *   node scripts/trial/ontology_bench.mjs --seeds 101   other seeds
 *
 * Prints the table docs/build/ONTOLOGY.md quotes and writes .cache/trial/ontology_bench.json (out of git). Every
 * company, owner and sentence is invented.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { World, dateOf, dayOf } from "./world.mjs";
import { COMPANIES } from "./companies.mjs";
import { GAPS, MONTHS, MONTH_DAYS, EVERY, TRUTHS } from "./gaps.mjs";
import { importInvoices } from "../../lib/importer.js";
import { importBills } from "../../lib/bill_import.js";
import { applyReceivables, importReceivables } from "../../lib/receivables_import.js";
import { regularItems } from "../../lib/own_propose.js";
import { nameSaid } from "../../lib/notes.js";
import { fold, ontologyOf } from "../../lib/ontology.js";
import { messyFiles } from "./mess.mjs";
import { runTool } from "../../lib/tool.js";
import { recipe } from "../../lib/tool_recipes.js";

const { notBuying, itemGone, slowPayers, supplierRises, neverHad, behind } = TRUTHS;
const SHOWN = 10;
const here = fileURLToPath(import.meta.url);

// ── what the owner says that the files cannot ──
/** Each price a customer pays on purpose (the world's onPurpose), as an agreed price; the owner keeps them current. */
function agreedPrices(world, until) {
  const out = [];
  for (const a of world.accounts) for (const [g, on] of Object.entries(a.onPurpose)) {
    if (!on || a.stuck[g] == null) continue;
    for (const b of a.basket) if (world.group(b.code) === g) out.push({ id: `A${out.length + 1}`, account: a.name, item: b.code, unit_price_usd: world.price(a, b.code, until) / 100, from: dateOf(a.stuck[g]) });
  }
  return out;
}
/** What each product is made of. */
const materials = (world) => [...world.items.values()].filter((it) => it.bom).flatMap((it) => Object.entries(it.bom).map(([m, per]) => ({ id: `${it.code}/${m}`, made: it.code, item: m, qty_per: per })));
/** What kind of business each customer is. */
const kinds = (world, until) => world.accounts.filter((a) => a.joined <= until).map((a) => ({ kind: "customer", key: a.name, property: "kind", value: a.kind, day: null }));

// ── truth for the gaps round three had no part for, or judged more loosely than the owner said ──
/** Accounts paying a price left behind by mistake: the ones the owner did not agree on purpose. */
const forgotten = ({ world }) => ({ yes: new Set(world.accounts.filter((a) => Object.keys(a.stuck).some((g) => !a.onPurpose[g])).map((a) => a.name)), maybe: new Set() });
/** Products whose margin truly fell by more than a point over the last 180 days: materials up, list not. */
const marginFell = ({ world, until }) => {
  const m = (it, d) => { const p = world.list(it.code, d); return (p - Object.entries(it.bom).reduce((s, [c, per]) => s + per * world.cost(c, d), 0)) / p; };
  const made = [...world.items.values()].filter((it) => it.bom);
  return { yes: new Set(made.filter((it) => m(it, until) - m(it, until - 180) < -0.01).map((it) => it.name)), maybe: new Set() };
};
/** Only the accounts of one trade, of a truth. */
const ofTrade = (truth, kind) => (c) => { const t = truth(c), k = new Set(c.world.accounts.filter((a) => a.kind === kind).map((a) => a.name)); const only = (s) => new Set([...s].filter((x) => k.has(x))); return { yes: only(t.yes), maybe: only(t.maybe), ...(t.news ? { news: only(t.news) } : {}) }; };

/**
 * An account the world has just taken back to loyal (a drift that ended, a return) that has placed no order since is
 * the same, in every file, as one still away: no file can know it came back until it orders. Neither right nor wrong
 * to list, the way an account shut for a few weeks is (scripts/trial/gaps.mjs notBuying).
 */
const backUnseen = (truth) => (c) => {
  const t = truth(c), last = new Map();
  for (const v of c.world.invoices) if (v.day <= c.until) last.set(v.who, v.day);
  const back = c.world.accounts.filter((a) => {
    if (a.state !== "loyal") return false;
    const runs = c.world.truth.get(a.name) ?? [], [day] = runs.at(-1) ?? [];
    return runs.length > 1 && day <= c.until && (last.get(a.name) ?? -Infinity) < day;
  }).map((a) => a.name);
  return { ...t, maybe: new Set([...t.maybe, ...back]) };
};
const leaving = backUnseen(notBuying);

/**
 * Only the owner's top accounts, of a truth: the n that bought the most in the year before the last 8 weeks (the
 * weeks a drop is looked for in), from the world's own invoices less what they sent back. "One of my top accounts" is what was said.
 */
const ofTop = (truth, n) => (c) => {
  const t = truth(c), by = new Map();
  for (const v of c.world.papers(c.until - 56)) if (v.day > c.until - 56 - 364) by.set(v.who, (by.get(v.who) ?? 0) + v.cents);
  const k = new Set([...by].sort((a, b) => b[1] - a[1]).slice(0, n).map(([w]) => w)), only = (x) => new Set([...x].filter((w) => k.has(w)));
  return { yes: only(t.yes), maybe: only(t.maybe), ...(t.news ? { news: only(t.news) } : {}) };
};

// ── exact: a report checked line for line against the world's books ──
const lateInvoices = (c) => new Set(c.world.invoices.filter((v) => v.day <= c.until && v.paidDay > c.until && v.due < c.asOfDay).map((v) => v.no));
const opened = (c) => { const first = new Map(); for (const v of c.world.invoices) if (v.day <= c.until && !first.has(v.who)) first.set(v.who, v.day); return new Set([...first].filter(([, d]) => d >= c.asOfDay - 365).map(([w]) => w)); };
/** The twenty biggest accounts of the last 90 days (the last day of the file is one of them), each with whether it is up or down on the 90 before. */
const biggest = (c) => {
  const now = new Map(), before = new Map();
  for (const v of c.world.papers(c.until)) {
    if (v.day > c.asOfDay - 90) now.set(v.who, (now.get(v.who) ?? 0) + v.cents);
    else if (v.day > c.asOfDay - 180) before.set(v.who, (before.get(v.who) ?? 0) + v.cents);
  }
  return new Set([...now].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([w, x]) => `${w}|${x >= (before.get(w) ?? 0) ? "up" : "down"}`));
};

// ── each gap, built from the recipe book (lib/tool_recipes.js) with the inputs the owner's words give ──
/** gap id -> { recipe, inputs(gapOf), name(row): how the world names a row, judge: { truth } | { exact, shown? } | null (why) } */
const TOOLS = {
  contract_prices: { recipe: "prices_behind", inputs: () => ({ mistakes_only: true }), name: (x) => x.account, judge: { truth: forgotten } },
  quiet: { recipe: "gone_quiet", inputs: () => ({ days: 7 }), name: (x) => x.account, judge: { truth: leaving } },
  late_invoices: { recipe: "late_invoices", inputs: () => ({}), name: (x) => String(x.order), judge: { exact: lateInvoices } },
  cutting_fluid: { recipe: "item_lapsed", inputs: (gap) => ({ item: "CTF-5", days: gap("CTF-5") }), name: (x) => x.account, judge: { truth: itemGone("CTF-5") } },
  supplier_rises: { recipe: "supplier_rises", inputs: () => ({}), name: (x) => `${nameSaid(x.supplier ?? "")} · ${x.item}`, judge: { truth: supplierRises } },
  shelves: { recipe: "running_low", inputs: () => ({}), judge: null, why: "the invented world sends no stock count" },
  inserts: { recipe: "never_bought", inputs: () => ({ item: "INS-CNMG", kind: "machine shop" }), name: (x) => x.account, judge: { truth: neverHad("INS-CNMG", "machine shop") } },
  biggest: { recipe: "biggest", inputs: () => ({ days: 90, top: 20 }), name: (x) => `${x.account}|${x.change_pct >= 0 ? "up" : "down"}`, judge: { exact: biggest, shown: 20 } },
  quotes: { recipe: "quotes", inputs: () => ({}), judge: null, why: "the invented world gives no quotes" },
  stopped: { recipe: "gone_quiet", inputs: () => ({ days: 7 }), name: (x) => x.account, judge: { truth: leaving } },
  price_sheets: { recipe: "prices_behind", inputs: () => ({ mistakes_only: false }), name: (x) => x.account, judge: { truth: behind } },
  zinc: { recipe: "item_lapsed", inputs: (gap) => ({ item: "ZRP-5G", days: gap("ZRP-5G"), kind: "steel fabricator" }), name: (x) => x.account, judge: { truth: ofTrade(itemGone("ZRP-5G"), "steel fabricator") } },
  resin_margin: { recipe: "margin_fell", inputs: () => ({ days: 180 }), name: (x) => x.item, judge: { truth: marginFell } },
  late_payers: { recipe: "slow_payers", inputs: () => ({ days: 45 }), name: (x) => x.account, judge: { truth: slowPayers } },
  half_orders: { recipe: "ordering_less", inputs: () => ({ top: 15, weeks: 12, pct: -50 }), name: (x) => x.account, judge: { truth: ofTop(leaving, 15) } },
  zinc_dust: { recipe: "running_low", inputs: () => ({ materials: true }), judge: null, why: "the invented world sends no stock count of materials" },
  new_accounts: { recipe: "opened", inputs: () => ({ days: 365 }), name: (x) => x.account, judge: { exact: opened } },
};

/** One tool's list on one week's map: the rows shown (the table's), and the whole set in the same order, as names. */
function listOf(t, tool, ont) {
  const shownTable = tool.blocks.find((b) => b.block === "table");
  // the whole set, read by a second table past the screen's cap (the bench reads it; no owner sees it)
  const r = runTool({ ...tool, blocks: [...tool.blocks, { ...shownTable, id: "everything", limit: 1e6 }] }, ont);
  const named = (b) => b.rows.map((x) => { const o = ont.get(tool.of, x.key) ?? {}; return t.name({ ...o, ...Object.fromEntries(b.columns.map((c, i) => [c.property, x.values[i]])) }); });
  const all = named(r.blocks.find((b) => b.id === "everything"));
  return { shown: named(r.blocks.find((b) => b.id === shownTable.id)).slice(0, t.judge.shown ?? SHOWN), all, total: all.length };
}

function judgeWeek(t, list, c) {
  if (t.judge.exact) {
    const want = t.judge.exact(c), shown = list.shown;
    return { total: list.total, shown_judged: shown.length, shown_right: shown.filter((x) => want.has(x)).length, truly: want.size, covered: list.all.filter((x) => want.has(x)).length };
  }
  const tr = t.judge.truth(c), judged = (xs) => xs.filter((w) => !tr.maybe.has(w));
  return { total: list.total, shown_judged: judged(list.shown).length, shown_right: list.shown.filter((w) => tr.yes.has(w)).length, truly: tr.yes.size, covered: [...tr.yes].filter((w) => list.all.includes(w)).length,
    ...(tr.news ? { shown_news: list.shown.filter((w) => tr.news.has(w)).length } : {}) };
}
const sum = (xs, f) => xs.reduce((s, x) => s + (f(x) ?? 0), 0);
const over = (weeks) => {
  const judged = sum(weeks, (w) => w.shown_judged), truly = sum(weeks, (w) => w.truly);
  return { weeks: weeks.length, rows: Math.round((sum(weeks, (w) => w.total) / weeks.length) * 10) / 10, empty_weeks: weeks.filter((w) => !w.total).length,
    true: judged ? sum(weeks, (w) => w.shown_right) / judged : null, holds: truly ? sum(weeks, (w) => w.covered) / truly : null,
    ...(weeks.some((w) => w.shown_news != null) ? { news: judged ? sum(weeks, (w) => w.shown_news) / judged : null } : {}) };
};

/** One company on one seed: six months of weekly files, every gap's tool judged each week. */
export function runBench({ company, seed = 101, months = MONTHS, mess = null, resolve = null } = {}) {
  const world = new World(company, { seed }), days = Array.from({ length: Math.floor((months * MONTH_DAYS) / EVERY) + 1 }, (_, i) => i * EVERY);
  const gaps = GAPS[company.key], built = [];
  let gapOf = null;
  for (const d of days) {
    world.advanceTo(d - 1);
    // mess: the files as real systems write them (scripts/trial/mess.mjs); resolve: what the pipeline makes of their names
    const m = mess ? messyFiles(world, d, mess) : null, f = m ?? world.files(d, "full");
    // the receivables export beside a sales report that has no due or paid dates (QuickBooks, Xero)
    const sold = importInvoices(f.invoices).rows, rows = m?.receivables ? applyReceivables(sold, importReceivables(m.receivables).rows).rows : sold, bills = importBills(f.bills).rows;
    const canonOf = (kind, name) => (m && name != null ? m.canon[kind].get(fold(name)) ?? name : name);
    const asOf = rows.reduce((m, r) => (r.when > m ? r.when : m), "");
    const setup = { entered: { agreed_price: agreedPrices(world, d - 1), material: materials(world) }, edits: kinds(world, d - 1) };
    if (resolve) Object.assign(setup, resolve({ rows, bills, setup }));
    const ont = ontologyOf({ rows, bills, setup });
    const c = { world, asOf, asOfDay: dayOf(asOf), until: d - 1 };
    if (d === 0) {
      // as round three: a watch on one item waits twice the item's usual gap, read off the first files
      const regular = regularItems(rows, asOf);
      gapOf = (code) => Math.min(730, Math.max(7, Math.round((regular.find((it) => it.code === code)?.gap ?? 30) * 2)));
      for (const g of gaps) {
        const t = TOOLS[g.id], checked = recipe(t.recipe, t.inputs(gapOf));
        if (!checked.tool) throw new Error(`${g.id}: ${checked.say}`);
        built.push({ g, t, tool: checked.tool, weeks: [] });
      }
    }
    for (const b of built) if (b.t.judge) {
      // a row is named in the world by the true name of whatever spelling it shows
      const t = m ? { ...b.t, name: (x) => b.t.name({ ...x, account: canonOf("customer", x.account), supplier: canonOf("supplier", x.supplier) }) } : b.t;
      b.weeks.push(judgeWeek(t, listOf(t, b.tool, ont), c));
    }
  }
  return { company: company.key, seed, gaps: built.map((b) => ({ id: b.g.id, when: b.g.when, said: b.g.said, recipe: b.t.recipe, tool: b.tool.name, ...(b.t.judge ? over(b.weeks) : { judged: false, why: b.t.why }) })) };
}

async function main() {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const seeds = (arg("--seeds") ?? "101,202,303").split(",").map(Number);
  const runs = [];
  for (const company of Object.values(COMPANIES)) for (const seed of seeds) { const t0 = Date.now(); runs.push(runBench({ company, seed })); console.error(`${company.key} seed ${seed}: ${((Date.now() - t0) / 1000).toFixed(0)} s`); }
  const pct = (x) => (x == null ? "" : `${Math.round(x * 100)}%`);
  for (const company of Object.values(COMPANIES)) {
    console.log(`\n${company.business}`);
    const mine = runs.filter((r) => r.company === company.key);
    for (const g of mine[0].gaps) {
      const all = mine.map((r) => r.gaps.find((x) => x.id === g.id));
      if (g.judged === false) { console.log(`  ${g.id.padEnd(16)} built, not judged: ${g.why}`); continue; }
      const avg = (k) => { const vs = all.map((x) => x[k]).filter((v) => v != null); return vs.length ? vs.reduce((s, v) => s + v, 0) / vs.length : null; };
      console.log(`  ${g.id.padEnd(16)} true ${pct(avg("true")).padStart(4)}  holds ${pct(avg("holds")).padStart(4)}  rows ${String(Math.round(avg("rows"))).padStart(3)}  empty weeks ${all.map((x) => x.empty_weeks).join("/")}${g.news !== undefined ? `  news ${pct(avg("news"))}` : ""}`);
    }
  }
  const out = path.join(path.dirname(here), "../../.cache/trial");
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, "ontology_bench.json"), JSON.stringify(runs, null, 1));
}
if (process.argv[1] === here) await main();
