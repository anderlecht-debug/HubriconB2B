/**
 * What the second sum (lib/crude.js) catches and what it says for nothing (docs/build/PROVING.md). On the random shops of
 * scripts/trial/counts_bench.mjs it is asked two things. Of every item as the app reads it: how often it marks an order
 * that is right. And with one mistake put into the app's own reading and none into the files, what came in and what is on
 * order of one item taken as so many times what it was, or its sales so: of those that leave the order three times too big,
 * a third of what it should be, or none where one is due, how many it marks.
 *
 *   node scripts/trial/crude_bench.mjs [--shops 1000] [--from 1]   about half a minute; writes .cache/trial/crude_bench.json
 */
import path from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cameOf } from "../../lib/came.js";
import { withMade } from "../../lib/made_orders.js";
import { ontologyOf } from "../../lib/ontology.js";
import { stock } from "../../lib/stock.js";
import { judge, shopOf } from "./counts_bench.mjs";
import { AMOUNTS } from "../../lib/order_amounts.js";

// what is held here is the amounts to order, which are off until they are switched on
AMOUNTS.on = true;

const here = fileURLToPath(import.meta.url), TIMES = [1 / 100, 1 / 30, 1 / 12, 1 / 4, 4, 12, 30, 100], WRONG = 3;
/** One item's lines as a mistake would have them. */
const bent = (came, item, f, sales) => {
  const it = (x) => (x.item ?? x.code) === item, by = (x) => ({ ...x, ...(x.qty == null ? {} : { qty: x.qty * f }), ...(x.to_come == null ? {} : { to_come: x.to_come * f }) });
  if (sales) return { ...came, rows: came.rows.map((r) => ((r.code ?? r.what) === item ? { ...r, qty: r.qty == null ? r.qty : r.qty * f } : r)) };
  return { ...came, bills: came.bills?.map((b) => (it(b) ? by(b) : b)), pos: came.pos?.map((p) => (it(p) ? by(p) : p)), in: new Map([...came.in].map(([k, l]) => [k, k === item ? l.map(by) : l])) };
};

export function run({ shops = 1000, from = 1 } = {}) {
  const t = { shops, items: 0, right: 0, right_marked: 0, wrong_marked: 0, bent: {} };
  for (let seed = from; seed < from + shops; seed++) {
    const shop = shopOf(seed), whole = ontologyOf(withMade(shop.inputs)), read = whole.read, now = whole.day, came = cameOf(read, whole.asOf, now), of = (c) => new Map(stock({ ...read, asOf: whole.asOf, now, lookDays: 7, came: c }).products.map((p) => [p.code, p]));
    const plain = of(came), judged = new Map(judge(shop).map((x) => [x.code, x]));
    for (const p of plain.values()) if (p.reorder != null && p.orderQty != null) { const x = judged.get(p.code); t.items++; const crude = p.check?.id === "crude"; if (x && x.got === x.right) { t.right++; if (crude) t.right_marked++; } else if (crude) t.wrong_marked++; }
    // one item and one mistake a shop, or it would be the same shop over and over
    const able = [...plain.values()].filter((p) => p.reorder != null && p.orderQty != null && judged.get(p.code)?.got === judged.get(p.code)?.right), p = able[seed % Math.max(1, able.length)];
    if (!p) continue;
    for (const f of TIMES) for (const sales of [false, true]) {
      const q = of(bent(came, p.code, f, sales)).get(p.code), had = p.orderQty, has = q?.orderQty;
      if (has == null || !(Math.max(had, has) >= WRONG * Math.max(1, Math.min(had, has)))) continue;
      const k = `${sales ? "sales" : "what came and is on order"}, ${f >= 1 ? `${f} times too many` : `${Math.round(1 / f)} times too few`}`, b = (t.bent[k] ??= { wrong: 0, marked: 0, crude: 0, silent: [] });
      b.wrong++; if (q.check) b.marked++; if (q.check?.id === "crude") b.crude++; if (!q.check && !q.about) b.silent.push(`${seed}/${p.code} ${had}/${has}`);
    }
  }
  return t;
}

if (process.argv[1] === here) {
  const arg = (k, d) => (process.argv.includes(k) ? Number(process.argv[process.argv.indexOf(k) + 1]) : d), began = Date.now(), t = run({ shops: arg("--shops", 1000), from: arg("--from", 1) }), pct = (a, b) => `${((100 * a) / Math.max(1, b)).toFixed(1)}%`;
  console.log(`${t.shops} invented shops, ${t.items} items, ${Math.round((Date.now() - began) / 1000)} s\n  marked by the second sum alone: ${t.right_marked} of ${t.right} right (${pct(t.right_marked, t.right)}), and ${t.wrong_marked} that are wrong`);
  for (const [k, b] of Object.entries(t.bent)) console.log(`  ${k.padEnd(52)} far wrong ${String(b.wrong).padStart(4)}, marked ${pct(b.marked, b.wrong).padStart(6)}, by the second sum alone ${String(b.crude).padStart(4)}, nothing said ${b.silent.length}${process.argv.includes("--which") ? ` ${b.silent.slice(0, 6).join("; ")}` : ""}`);
  const out = path.join(path.dirname(here), "../../.cache/trial"); mkdirSync(out, { recursive: true }); writeFileSync(path.join(out, "crude_bench.json"), JSON.stringify(t));
}
