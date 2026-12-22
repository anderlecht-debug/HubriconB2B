/**
 * Are Today's gaps true? (docs/build/GAPS.md). Each invented company runs on its own, and on six mornings a month apart
 * its files go through the importers and lib/map_gaps.js. Every gap it raises is set beside what the world knows and no
 * file says: whether that customer is really leaving, whether that item was really dropped, whether that cost really
 * rose by more than the list price did. Then, for every gap that offers a list, the list is worked out on the same files
 * and must hold the thing the gap is about.
 *
 *   node scripts/trial/gaps_bench.mjs [--seeds 101,202,303]     about 30 seconds
 *
 * Who is behind on paying, what never arrived, what was billed twice and what was typed wrong are planted and scored by
 * flow_bench.mjs and odd_bench.mjs, which read the same two modules this does. Everything here is invented.
 */
import { fileURLToPath } from "node:url";
import { World, dayOf } from "./world.mjs";
import { COMPANIES } from "./companies.mjs";
import { importInvoices } from "../../lib/importer.js";
import { importBills } from "../../lib/bill_import.js";
import { fold, ontologyOf } from "../../lib/ontology.js";
import { gapsOf } from "../../lib/map_gaps.js";
import { ownResult } from "../../lib/own.js";

const keyOf = (t) => new URLSearchParams(t.href.split("?")[1]).get("key");
export function runGaps({ company, seed, days = [0, 28, 56, 84, 112, 140] }) {
  const world = new World(company, { seed }), out = [];
  for (const d of days) {
    world.advanceTo(d - 1);
    const f = world.files(d, "full"), inputs = { rows: importInvoices(f.invoices).rows, bills: importBills(f.bills).rows, setup: {} }, ont = ontologyOf(inputs), by = new Map(world.accounts.map((a) => [fold(a.name), a]));
    for (const g of gapsOf({ inputs, ont })) {
      const a = by.get(g.on.key), code = g.touches[0] && keyOf(g.touches[0]);
      const truth = g.kind === "quiet" ? world.truthOf(a?.name, d - 1) !== "loyal"
        : g.kind === "dropped" ? Boolean(a) && (world.truthOf(a.name, d - 1) !== "loyal" || a.basket.some((b) => fold(b.code) === code && b.dropped))
        : g.kind === "cost_up" ? g.touches.every((t) => { const it = [...world.items.values()].find((x) => fold(x.code) === keyOf(t)), rose = (f) => f(d - 1) - Math.min(f(d - 91), f(d - 151)); return it && rose((x) => world.cost(it.code, x)) > Math.max(0, rose((x) => world.list(it.code, x))); })
        : null;
      const shown = g.build && ownResult(g.build.own, inputs, ont.asOf, { max: 1000 }).rows.map((r) => fold(r.who)), about = fold(g.on.title);
      out.push({ company: company.key, seed, d, kind: g.kind, truth, offered: Boolean(g.build), holds: shown ? shown.some((n) => n.includes(about) || g.touches.some((t) => n.includes(fold(t.title)))) : null });
    }
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--seeds"), seeds = (i > 0 ? process.argv[i + 1] : "101,202,303").split(",").map(Number);
  const all = Object.values(COMPANIES).flatMap((company) => seeds.flatMap((seed) => runGaps({ company, seed })));
  for (const [kind, l] of Map.groupBy(all, (g) => g.kind)) { const j = l.filter((g) => g.truth != null), o = l.filter((g) => g.offered); console.log(`${kind.padEnd(13)} raised ${String(l.length).padStart(4)} | true ${j.length ? `${Math.round((100 * j.filter((g) => g.truth).length) / j.length)}%` : "not judged here"} | a list offered on ${o.length}, and it holds the gap on ${o.filter((g) => g.holds).length}`); }
  const mornings = seeds.length * 6 * Object.keys(COMPANIES).length; console.log(`${(all.length / mornings).toFixed(1)} gaps a morning over ${mornings} mornings`);
}
