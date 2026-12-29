/**
 * The trends and next-4-weeks ranges of lib/trend.js, set beside what the invented companies then did
 * (docs/build/PROVING.md). For each company, on six days four weeks apart, the map is built from the files as they stood
 * that day and every customer's, item's and supplier's reading is kept; then the world runs on and each is judged:
 *
 *   range     the next 4 weeks landed inside the range given (the aim is 8 in 10, and the card's own count says how often)
 *   trend     of the trends named up or down, those where the next 12 weeks still stood at least 5% past the old level
 *   plain     the same for the plain rule: the last 4 weeks a fifth above or below the 12 before
 *
 *   node scripts/trial/trend_bench.mjs [--seeds 101,202,303]     about 15 seconds; writes .cache/trial/trend_bench.json
 */
import path from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { World } from "./world.mjs";
import { COMPANIES } from "./companies.mjs";
import { importInvoices } from "../../lib/importer.js";
import { importBills } from "../../lib/bill_import.js";
import { ontologyOf } from "../../lib/ontology.js";
import { trendOf, TREND_ON, T } from "../../lib/trend.js";

const here = fileURLToPath(import.meta.url), DAY = 86400000, noOf = (iso) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY);
const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

export function runTrend({ company, seed, days = [0, 28, 56, 84, 112, 140] }) {
  const world = new World(company, { seed }), readings = [], count = {};
  const mapOn = (d) => { world.advanceTo(d - 1); const f = world.files(d, "full"); return ontologyOf({ rows: importInvoices(f.invoices).rows, bills: importBills(f.bills).rows, setup: {} }); };
  for (const d of days) {
    const ont = mapOn(d);
    for (const kind of Object.keys(TREND_ON)) for (const x of ont.things(kind)) { const r = trendOf(ont, kind, x._key); if (r.ok) readings.push(r); }
  }
  // what then happened, off the files of 12 weeks after the last day
  const last = mapOn(days.at(-1) + 85), sums = new Map();
  for (const [kind, on] of Object.entries(TREND_ON)) for (const l of [...last.things(on.from), ...last.back(on.from)]) {
    const k = `${kind}\u0000${on.key(last, l)}`;
    (sums.get(k) ?? sums.set(k, []).get(k)).push([noOf(l.date), l.amount_usd, l.qty]);
  }
  for (const r of readings) {
    const c = count[r.kind] ??= { read: 0, ranges: 0, held: 0, said_held: 0, said_of: 0, width: 0, mid: 0, up: 0, up_kept: 0, down: 0, down_kept: 0, plain: 0, plain_kept: 0 };
    const end = noOf(r.through), lines = sums.get(`${r.kind}\u0000${r.key}`) ?? [];
    const after = (n) => lines.reduce((s, [d, usd, qty]) => s + (d > end && d <= end + n ? (r.unit === "$" ? usd : qty) : 0), 0);
    c.read += 1;
    if (r.next) { const v = after(28); c.ranges += 1; c.held += v >= r.next.lo - 0.005 && v <= r.next.hi + 0.005 ? 1 : 0; c.said_held += r.held.held / r.held.of; c.width += r.next.hi - r.next.lo; c.mid += (r.next.hi + r.next.lo) / 2; const w = r.way ?? "new"; c[`${w}_r`] = (c[`${w}_r`] ?? 0) + 1; c[`${w}_h`] = (c[`${w}_h`] ?? 0) + (v >= r.next.lo - 0.005 && v <= r.next.hi + 0.005 ? 1 : 0); }
    if (!r.way) continue;
    const then = after(84) / T.recent;
    if (r.way === "up") { c.up += 1; c.up_kept += then > r.before * 1.05 ? 1 : 0; }
    if (r.way === "down" || r.way === "stopped") { c.down += 1; c.down_kept += then < r.before * 0.95 ? 1 : 0; }
    const v = r.weeks.map((w) => w.value).reverse(), was = mean(v.slice(1, 4));
    if (was > 0 && v[0] >= was * 1.2) { c.plain += 1; c.plain_kept += then > was * 1.05 ? 1 : 0; } else if (was > 0 && v[0] < was * 0.8) { c.plain += 1; c.plain_kept += then < was * 0.95 ? 1 : 0; }
  }
  return { company: company.key, seed, count };
}

function main() {
  const i = process.argv.indexOf("--seeds"), seeds = (i > 0 ? process.argv[i + 1] : "101,202,303").split(",").map(Number);
  const runs = Object.values(COMPANIES).flatMap((company) => seeds.map((seed) => runTrend({ company, seed })));
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "none").padStart(5);
  for (const kind of Object.keys(TREND_ON)) {
    const c = {};
    for (const r of runs) for (const [k, v] of Object.entries(r.count[kind])) c[k] = (c[k] ?? 0) + v;
    console.log(`${kind.padEnd(9)} read ${String(c.read).padStart(5)}  range given ${pct(c.ranges, c.read)}, held ${pct(c.held, c.ranges)} (the card says ${pct(c.said_held, c.ranges).trim()}), half as wide as ${pct(c.width / 2, c.mid)} of its middle`
      + `  | trends still there 12 weeks on: up ${pct(c.up_kept, c.up)} of ${c.up}, down ${pct(c.down_kept, c.down)} of ${c.down}; plain rule ${pct(c.plain_kept, c.plain)} of ${c.plain}`);
    console.log(`${" ".repeat(10)}range held, by what the page calls the thing: ${["up", "down", "steady", "new"].map((w) => `${w} ${pct(c[`${w}_h`], c[`${w}_r`]).trim()} of ${c[`${w}_r`] ?? 0}`).join(", ")}`);
  }
  const out = path.join(path.dirname(here), "../../.cache/trial");
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, "trend_bench.json"), JSON.stringify(runs, null, 1));
}
if (process.argv[1] === here) main();
