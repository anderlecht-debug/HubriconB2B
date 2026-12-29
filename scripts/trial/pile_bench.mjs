/**
 * Everything a shop keeps in spreadsheets, dropped in one go, and what the reader of it (lib/pile.js) makes of each table beside what is true:
 * node scripts/trial/pile_bench.mjs [--why] [--said] [--seed 1] [--only first|second|exam|exam2]
 * Three sets, each reported by itself. 44 invented shops of 22 trades (./pile/shops.mjs). 20 more from a generator written by somebody who hadn't seen the
 * reader (./pile/fresh.mjs): it began as the unseen set, and was then worked on too, so it proves nothing about files nobody has seen. And 20 from
 * ./pile/exam.mjs, written the same way later and run once when the reader was done: docs/build/ONTOLOGY.md, "Everything at once", gives that first score.
 * The bars: wrong without saying at most 1 in 100 tables and never a figure or a day; 85 in 100 of the tables that belong on the map are there with no
 * question; at most 5 questions a shop. Leaves with 1 where one of the first two sets misses one.
 */
import { judge, readShop } from "./pile/judge.mjs";
import { pileShops } from "./pile/shops.mjs";
import { freshShops } from "./pile/fresh.mjs";

const arg = (k) => process.argv.includes(k), seed = Number(process.argv[process.argv.indexOf("--seed") + 1]) || 1;
async function run(name, shops) {
  const all = [], links = { said: 0, found: 0, odd: [], missed: [] }, asks = []; let ms = 0;
  for (const s of shops) {
    const got = await readShop(s), j = judge(s, got); ms = Math.max(ms, got.ms); all.push(...j.rows.map((r) => ({ ...r, shop: s.name }))); asks.push(got.asks.length);
    links.said += j.links.said; links.found += j.links.found; links.odd.push(...j.links.odd); links.missed.push(...j.links.missed);
    if (arg("--why")) for (const r of j.rows) if (r.got === "wrong" || (r.got === "asked" && arg("--said"))) console.log(`  ${r.got === "asked" ? "said " : ""}${s.name} | ${r.table} | ${r.what}: ${r.why}`);
    if (arg("--asks")) for (const a of got.asks) console.log(`  ${s.name} ? ${a.q}`);
  }
  const of = (g) => all.filter((r) => r.got === g), belongs = all.filter((r) => !["nothing", "copy"].includes(r.what)), wrong = of("wrong"), share = (a, b) => `${a} of ${b} (${(100 * a / b).toFixed(1)}%)`;
  const should = all.filter((r) => r.truth.ask), out = { wrong: wrong.length / all.length, figures: wrong.filter((r) => r.figure).length, plain: belongs.filter((r) => r.got === "right").length / belongs.length, most: Math.max(...asks) };
  console.log(`${name}: ${shops.length} shops, ${shops.reduce((s, x) => s + x.files.length, 0)} files, ${all.length} tables`);
  console.log(`  taken right        ${share(belongs.filter((r) => r.got === "right").length, belongs.length)} of those that belong on the map, with no question`);
  console.log(`  asked about        ${of("asked").length}; a careful person would ask of ${should.length}, and it asked of ${should.filter((r) => r.got === "asked").length} of those`);
  console.log(`  left out rightly   ${share(all.filter((r) => ["nothing", "copy"].includes(r.what) && r.got === "right").length, all.length - belongs.length)}`);
  console.log(`  WRONG, UNSAID      ${share(wrong.length, all.length)}, ${out.figures} with a wrong figure or day`);
  console.log(`  questions a shop   ${(asks.reduce((a, b) => a + b, 0) / asks.length).toFixed(1)}, at most ${out.most}`);
  console.log(`  links              ${share(links.found, links.said)} found; ${links.odd.length} more it made by itself`);
  console.log(`  the slowest pile   ${Math.round(ms)} ms to read`);
  if (arg("--links")) { console.log(links.missed.slice(0, 60).join("\n")); console.log("ODD"); console.log(links.odd.slice(0, 60).join("\n")); }
  return out;
}
const bars = (o) => [["wrong unsaid at most 1 in 100", o.wrong <= 0.01], ["none of them a figure", o.figures === 0], ["85 in 100 with no question", o.plain >= 0.85], ["at most 5 questions a shop", o.most <= 5]];
const only = arg("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
for (const [k, name, shops, must] of [["first", "Worked on", () => pileShops({ seed }), true], ["second", "Worked on too", () => freshShops(20, seed), true], ["exam", "The exam", async () => (await import("./pile/exam.mjs")).examShops(20, seed), false], ["exam2", "The last exam", async () => (await import("./pile/exam2.mjs")).exam2Shops(20, seed), false]]) {
  if (only && only !== k) continue;
  const a = bars(await run(name, await shops())); for (const [w, ok] of a) console.log(`  ${ok ? "holds " : "MISSED"} ${w}`); if (must && a.some(([, ok]) => !ok)) process.exitCode = 1;
}
