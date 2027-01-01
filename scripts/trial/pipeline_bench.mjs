#!/usr/bin/env node
/**
 * The pipeline's bench (docs/build/ONTOLOGY.md, "The pipeline, measured"): everything before the ontology, from the
 * owner's own exports to one map. The invented world's truth is written as real systems and people write it
 * (scripts/trial/mess.mjs) and read by the product's own importers, model and ontology; what comes out is set beside
 * the truth.
 *
 *   read      was the file read with no question asked; of its real lines, how many were read exactly (day, amount,
 *             product); how many lines pasted in twice were kept twice; how far the money read is from the truth
 *   one       of the businesses the files name, how many came out as one thing each: a customer typed three ways is
 *             three customers until something joins them; a supplier the same; a bill line with no code reaches its
 *             item or it does not
 *   lists     the 17 gaps of the ontology's bench (scripts/trial/ontology_bench.mjs), on the messy files, beside the
 *             same on clean ones
 *
 *   node scripts/trial/pipeline_bench.mjs               both companies on seeds 101, 202, 303 (about 3 minutes)
 *   node scripts/trial/pipeline_bench.mjs --seeds 101   other seeds
 *
 * Writes .cache/trial/pipeline_bench.json (out of git). Every company and name is invented.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { World, dateOf } from "./world.mjs";
import { COMPANIES } from "./companies.mjs";
import { messyFiles } from "./mess.mjs";
import { runBench } from "./ontology_bench.mjs";
import { importInvoices } from "../../lib/importer.js";
import { importBills } from "../../lib/bill_import.js";
import { fold, ontologyOf } from "../../lib/ontology.js";
import { resolveInputs } from "../../lib/resolve.js";
import { applyReceivables, importReceivables } from "../../lib/receivables_import.js";

/** The owner taps yes on every join the pipeline offers (each offer goes into setup.aliases). */
export const confirmAll = ({ rows, bills }) => {
  const aliases = {};
  for (const p of resolveInputs({ rows, bills }).proposals) (aliases[p.kind] ??= {})[p.from] = p.to;
  return { aliases };
};

const here = fileURLToPath(import.meta.url);
export const FORMATS = ["full", "qbo", "xero"];
export const AT = 180;

/** One export, read: the reading half of the bench, on one company, seed and format, on day AT. */
export function readBench({ company, seed = 101, format = "full", mess = {}, resolve = null } = {}) {
  const world = new World(company, { seed });
  world.advanceTo(AT - 1);
  const m = messyFiles(world, AT, { format, ...mess });
  const sold = importInvoices(m.invoices), bil = importBills(m.bills);
  // the receivables export beside the sales report: each invoice's due and paid dates, by its number
  const rec = m.receivables ? importReceivables(m.receivables) : null, applied = rec ? applyReceivables(sold.rows, rec.rows) : null;
  const inv = applied ? { ...sold, rows: applied.rows } : sold;
  const out = { company: company.key, seed, format, asked: inv.ask ?? null };
  // the real lines and the lines pasted in twice, by what they are
  const seen = new Set(), dup = new Set();
  for (const [line, t] of m.truth.invoices) if (t) { const k = `${t.no}|${t.code}|${t.cents}`; if (seen.has(k)) dup.add(line); else seen.add(k); }
  const real = [...m.truth.invoices].filter(([l, t]) => t && !dup.has(l));
  const byLine = new Map(inv.rows.map((r) => [r.line, r]));
  // the right product: its code, or the line names it (QuickBooks writes "CODE Name" in one column)
  const product = (r, t) => r.code === t.code || fold(r.what).includes(fold(t.code)) || fold(r.what) === fold(world.items.get(t.code).name);
  const exact = real.filter(([l, t]) => { const r = byLine.get(l); return r && r.when === dateOf(t.day) && r.cents === t.cents && product(r, t); }).length;
  const trueCents = real.reduce((s, [, t]) => s + t.cents, 0), readCents = inv.rows.reduce((s, r) => s + (r.cents ?? 0), 0);
  // each real line's invoice: its due date and paid date as the world has them (null where the files give none)
  const invNo = new Map(world.invoices.map((v) => [v.no, v]));
  const datesRight = real.filter(([l, t]) => { const r = byLine.get(l), v = invNo.get(t.no); if (t.credit) return r && !r.due && (r.paid == null || r.paid === dateOf(t.day)); return r && v && r.due === dateOf(v.due) && (r.paid ?? null) === (v.paidDay <= AT - 1 ? dateOf(v.paidDay) : null); }).length;
  out.dates_right = datesRight;
  Object.assign(out, { lines: real.length, read: inv.rows.length, exact, twice: dup.size, twice_kept: inv.rows.filter((r) => dup.has(r.line)).length,
    money_off_pct: trueCents ? Math.round(((readCents - trueCents) / trueCents) * 10000) / 100 : null });

  // one business, one thing
  const setup = resolve ? resolve({ rows: inv.rows, bills: bil.rows }) : {};
  const o = ontologyOf({ rows: inv.rows, bills: bil.rows, setup });
  const ones = (kind, field, canon) => {
    const things = o.things(kind), by = new Map();
    for (const x of things) { const c = canon.get(fold(x[field])) ?? x[field]; by.set(c, (by.get(c) ?? 0) + 1); }
    return { things: things.length, businesses: by.size, split: [...by.values()].filter((n) => n > 1).length, as_one: [...by.values()].filter((n) => n === 1).length };
  };
  out.customers = ones("customer", "account", m.canon.customer);
  out.suppliers = ones("supplier", "supplier", m.canon.supplier);
  // a bill line reaches the item it is for
  const bills = o.things("supplier_bill");
  const lineOf = new Map([...m.truth.bills].filter(([, t]) => t));
  const reached = bills.filter((b) => { const t = lineOf.get(b._cite?.lines?.[0]); const it = o.linked(b, "bill_item")[0]; return t && it && (it.code === t.code); }).length;
  // a supplier's rebate is a credit for no one item, so it has none to reach
  out.bill_items = { lines: bills.length, rebates: bills.filter((b) => /rebate/i.test(b.item ?? "") && !b.code).length, reach_their_item: reached };
  return out;
}

const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "");

async function main() {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const seeds = (arg("--seeds") ?? "101,202,303").split(",").map(Number);
  const res = { read: [], lists: [] };
  console.log("Reading, on day 180, each format, every mess on:");
  for (const company of Object.values(COMPANIES)) for (const format of FORMATS) {
    for (const [mode, resolve] of [["", null], ["+yes", confirmAll]]) {
    const rs = seeds.map((seed) => readBench({ company, seed, format, resolve }));
    res.read.push(...rs.map((r) => ({ ...r, mode })));
    const s = (f) => rs.reduce((x, r) => x + f(r), 0);
    console.log(`  ${company.key.padEnd(9)} ${(format + mode).padEnd(9)} asked ${rs.filter((r) => r.asked).length}/${rs.length}  exact ${pct(s((r) => r.exact), s((r) => r.lines))}  twice kept ${s((r) => r.twice_kept)}/${s((r) => r.twice)}  money off ${(s((r) => r.money_off_pct ?? 0) / rs.length).toFixed(1)}%  customers as one ${pct(s((r) => r.customers.as_one), s((r) => r.customers.businesses))} (${s((r) => r.customers.things)} things for ${s((r) => r.customers.businesses)})  suppliers as one ${pct(s((r) => r.suppliers.as_one), s((r) => r.suppliers.businesses))}  bill lines to their item ${pct(s((r) => r.bill_items.reach_their_item), s((r) => r.bill_items.lines))}  due and paid dates right ${pct(s((r) => r.dates_right), s((r) => r.lines))}`);
    }
  }
  console.log("\nThe 17 gaps' lists: clean files, QuickBooks' report with every mess, and the same with the owner's yes to each join offered (true / holds):");
  for (const company of Object.values(COMPANIES)) {
    const clean = seeds.map((seed) => runBench({ company, seed })), messy = seeds.map((seed) => runBench({ company, seed, mess: { format: "qbo" } }));
    const yes = seeds.map((seed) => runBench({ company, seed, mess: { format: "qbo" }, resolve: confirmAll }));
    res.lists.push({ company: company.key, clean, messy, yes });
    for (const g of clean[0].gaps) {
      if (g.judged === false) continue;
      const avg = (runs, k) => { const vs = runs.map((r) => r.gaps.find((x) => x.id === g.id)[k]).filter((v) => v != null); return vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null; };
      const p = (x) => (x == null ? "  -" : `${Math.round(x * 100)}%`.padStart(4));
      console.log(`  ${g.id.padEnd(16)} clean ${p(avg(clean, "true"))} / ${p(avg(clean, "holds"))}   messy ${p(avg(messy, "true"))} / ${p(avg(messy, "holds"))}   messy, joins confirmed ${p(avg(yes, "true"))} / ${p(avg(yes, "holds"))}`);
    }
  }
  const out = path.join(path.dirname(here), "../../.cache/trial");
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, "pipeline_bench.json"), JSON.stringify(res, null, 1));
}
if (process.argv[1] === here) await main();
