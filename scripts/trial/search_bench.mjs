#!/usr/bin/env node
/**
 * The search box's bench (docs/build/ONTOLOGY.md, "Search by meaning"): does the box on Your business find what an
 * owner means, not only the letters they typed? The searches are in searches.json, each as a person at the counter would
 * say it beside the items they would accept: on the proving ground's wholesaler and maker (scripts/trial/companies.mjs), a
 * third business below, and the invented trades in scripts/fixtures/trades.mjs.
 *
 *   letters   the words are in the item's own name (these must never get worse)
 *   meaning   another word for it ("bolts" for hex cap screws, "PPE" for gloves and glasses), a unit or a slip
 *   trades    the same, on the trades
 *   blind     150 written by an agent that had seen the item lists and never the word book, blind_none among them
 *   none      nothing the business has: the box must find nothing, not something near
 *
 *   node scripts/trial/search_bench.mjs           (about 2 seconds)
 *   node scripts/trial/search_bench.mjs --all     every search with what it found
 *
 * "as meant" is a search that shows every item meant; the second count is the share of the items shown that were
 * meant. The word book (data/trade_words.json) has since been given words the blind searches missed, so the fair score
 * for them is the first run's, in docs/build/ONTOLOGY.md, "Search by meaning". Measure a change to the book on new
 * searches, written by someone who has not read it.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { COMPANIES } from "./companies.mjs";
import { PROFILES } from "../fixtures/trades.mjs";
import { ontologyOf } from "../../lib/ontology.js";
import { searchAll } from "../../lib/ontology_search.js";

const here = fileURLToPath(import.meta.url);

/** The third business: invented, and in trades neither of the others is in. */
export const DELMONT = {
  key: "delmont", items: [
    ["THHN-12", "THHN stranded copper, 12 AWG, black, 500 ft"], ["EMT-34", "EMT conduit, 3/4 in x 10 ft"], ["BRK-20", "Circuit breaker, 20 amp, single pole"],
    ["RCP-20", "Duplex receptacle, 20 amp, ivory"], ["LED-4", "LED troffer, 2 x 4, 4000K"], ["WNT-Y", "Wire connectors, yellow, box of 500"],
    ["BVL-34", "Ball valve, brass, 3/4 in"], ["CPL-12", "Copper tube, type L, 1/2 in x 10 ft"], ["PTF-12", "PTFE thread seal tape, 1/2 in"], ["ELB-2P", "PVC elbow, 2 in, schedule 40"],
    ["CTN-12", "Corrugated cartons, 12 x 12 x 12, bundle of 25"], ["STW-18", "Stretch film, 18 in x 1500 ft, case of 4"], ["TPE-2C", "Carton sealing tape, 2 in, clear, case of 36"], ["PLT-48", "Wood pallets, 48 x 40, heat treated"],
    ["LNR-55", "Can liners, 55 gal, 1.5 mil, case of 100"], ["TWL-MF", "Multifold towels, white, case of 4000"], ["DEG-1", "Citrus degreaser, 1 gal, case of 4"], ["HSP-FM", "Foaming hand soap, 1 gal, case of 4"],
  ],
};

/** { business: { kind: [[what is typed, the codes meant...]] } } */
const TYPED = JSON.parse(readFileSync(new URL("./searches.json", import.meta.url), "utf8"));
export const SEARCHES = Object.entries(TYPED).flatMap(([co, kinds]) => Object.entries(kinds).flatMap(([kind, qs]) => qs.map(([q, ...codes]) => ({ co, kind, q, codes }))));

/** Each business as its map: every item sold once to one invented customer. */
export function maps() {
  return Object.fromEntries([...Object.values(COMPANIES), DELMONT, ...Object.entries(PROFILES).filter(([k]) => TYPED[k]).map(([key, p]) => ({ key, items: p.products }))].map((c) => [c.key, ontologyOf({
    rows: c.items.map(([code, what], i) => ({ line: i + 2, no: `T-${i + 1}`, who: "Quarry Lane Works", when: "2026-06-01", code, what, qty: 1, unitCents: 1000, cents: 1000 })),
  })]));
}

export function runSearchBench(search = searchAll) {
  const ont = maps();
  return SEARCHES.map((s) => {
    const items = search(ont[s.co], s.q, { per: 50 }).kinds.find((k) => k.kind === "item");
    const got = (items?.things ?? []).map((t) => ont[s.co].get("item", t.key).code);
    return { ...s, got, right: got.filter((c) => s.codes.includes(c)).length, found: s.codes.length ? s.codes.every((c) => got.includes(c)) : !got.length };
  });
}
export const KINDS = ["letters", "meaning", "trades", "blind", "none", "blind_none"];
export const tally = (runs, kind) => {
  const r = runs.filter((x) => x.kind === kind), shown = r.reduce((n, x) => n + x.got.length, 0);
  return { searches: r.length, found: r.filter((x) => x.found).length, shown, right: r.reduce((n, x) => n + x.right, 0) };
};

if (path.resolve(process.argv[1] ?? "") === here) {
  const runs = runSearchBench();
  for (const r of runs) if (process.argv.includes("--all") || !r.found || r.right < r.got.length) console.log(`${r.found ? "ok  " : "MISS"} ${r.co} "${r.q}": found ${r.got.join(", ") || "nothing"}; meant ${r.codes.join(", ") || "nothing"}`);
  for (const k of KINDS) { const t = tally(runs, k); console.log(`${k}: ${t.found} of ${t.searches} as meant; ${t.right} of ${t.shown} items shown were meant`); }
}
