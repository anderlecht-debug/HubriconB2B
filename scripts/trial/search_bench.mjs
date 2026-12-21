#!/usr/bin/env node
/**
 * The search box's bench (docs/build/ONTOLOGY.md, "Search by meaning"): does the box on Your business find what an
 * owner means, not only the letters they typed? Three invented businesses: the proving ground's wholesaler and maker
 * (scripts/trial/companies.mjs), and a third, below, selling electrical, plumbing, packaging and cleaning goods. Each
 * search is written the way a person at the counter would say it, beside the items a person would accept as the answer:
 *
 *   letters   the words are in the item's own name (these must never get worse)
 *   meaning   another word for it ("bolts" for hex cap screws, "PPE" for gloves and glasses), a unit or a slip
 *   none      nothing the business has: the box must find nothing, not something near
 *
 *   node scripts/trial/search_bench.mjs           (about 2 seconds)
 *   node scripts/trial/search_bench.mjs --all     every search with what it found
 *
 * "found" is a search that shows every item meant; "right" is the share of the items shown that were meant. The
 * searches and the word book (data/trade_words.json) were written by the same hand, the searches first, so this shows
 * the book does its job on them, not how often a real owner's word is in it.
 */
import { fileURLToPath } from "node:url";
import path from "node:path";
import { COMPANIES } from "./companies.mjs";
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

const Q = (co, kind, q, ...codes) => ({ co, kind, q, codes });
export const SEARCHES = [
  Q("ashgrove", "letters", "flap discs", "FLD-4560"), Q("ashgrove", "letters", "welding wire", "WWR-035"), Q("ashgrove", "letters", "HCS-1213", "HCS-1213"),
  Q("ashgrove", "letters", "hose", "HYH-12", "HYF-12", "AIR-38"), Q("ashgrove", "letters", "gloves", "GLV-CUT"), Q("ashgrove", "letters", "carbide", "EM-12", "INS-CNMG"),
  Q("ashgrove", "meaning", "bolts", "HCS-3816", "HCS-1213"), Q("ashgrove", "meaning", "1/2 bolts", "HCS-1213"), Q("ashgrove", "meaning", "fasteners", "HCS-3816", "HCS-1213", "NUT-1213", "WSH-12", "ANC-1245", "TRD-3816"),
  Q("ashgrove", "meaning", "allthread", "TRD-3816"), Q("ashgrove", "meaning", "concrete anchors", "ANC-1245"), Q("ashgrove", "meaning", "cutoff wheel", "COW-45"),
  Q("ashgrove", "meaning", "sanding discs", "FLD-4560", "SBD-2"), Q("ashgrove", "meaning", "abrasives", "COW-45", "FLD-4560", "GRW-7", "SBD-2"), Q("ashgrove", "meaning", "drill bits", "DRL-29"),
  Q("ashgrove", "meaning", "coolant", "CTF-5"), Q("ashgrove", "meaning", "cutting fluid 5 gallon", "CTF-5"), Q("ashgrove", "meaning", "mig wire", "WWR-035"), Q("ashgrove", "meaning", "welding rod", "ROD-7018"),
  Q("ashgrove", "meaning", "ppe", "GLV-CUT", "GLS-CLR", "EAR-200", "RSP-N95"), Q("ashgrove", "meaning", "dust masks", "RSP-N95"), Q("ashgrove", "meaning", "hearing protection", "EAR-200"),
  Q("ashgrove", "meaning", "eye protection", "GLS-CLR"), Q("ashgrove", "meaning", "spill pads", "ABS-50"), Q("ashgrove", "meaning", "wipers", "RAG-25"), Q("ashgrove", "meaning", "hydrolic hose", "HYH-12"),
  Q("ashgrove", "meaning", "threading taps", "TAP-SET"), Q("ashgrove", "meaning", "quick disconnects", "QDC-38"),
  Q("ashgrove", "none", "forklift"), Q("ashgrove", "none", "pvc pipe"), Q("ashgrove", "none", "paint"), Q("ashgrove", "none", "light bulbs"),
  Q("corvale", "letters", "epoxy primer", "EPX-5G", "EPX-55"), Q("corvale", "letters", "xylene", "SOL-XYL"), Q("corvale", "letters", "resin", "RES-EPX", "RES-PU", "RES-ALK", "RES-SIL"),
  Q("corvale", "meaning", "paint thinner", "THN-5G", "SOL-MIN"), Q("corvale", "meaning", "solvents", "SOL-XYL", "SOL-MEK", "SOL-MIN"), Q("corvale", "meaning", "urethane", "PUT-5G", "PUT-BLK", "RES-PU"),
  Q("corvale", "meaning", "aluminum paste", "PIG-ALU"), Q("corvale", "meaning", "gray primer", "EPX-5G", "EPX-55"), Q("corvale", "meaning", "tio2", "PIG-TIO"), Q("corvale", "meaning", "pigments", "PIG-TIO", "PIG-YEL", "PIG-BLK", "PIG-ALU"),
  Q("corvale", "meaning", "buckets", "PAIL-5"), Q("corvale", "meaning", "galvanizing primer", "ZRP-5G"), Q("corvale", "meaning", "methyl ethyl ketone", "SOL-MEK"), Q("corvale", "meaning", "polyurethene topcoat", "PUT-5G", "PUT-BLK"),
  Q("corvale", "none", "bolts"), Q("corvale", "none", "gloves"),
  Q("delmont", "letters", "ball valve", "BVL-34"), Q("delmont", "letters", "copper", "THHN-12", "CPL-12"),
  Q("delmont", "meaning", "electrical wire", "THHN-12"), Q("delmont", "meaning", "outlets", "RCP-20"), Q("delmont", "meaning", "wire nuts", "WNT-Y"), Q("delmont", "meaning", "teflon tape", "PTF-12"),
  Q("delmont", "meaning", "copper pipe", "CPL-12"), Q("delmont", "meaning", "cardboard boxes", "CTN-12"), Q("delmont", "meaning", "shrink wrap", "STW-18"), Q("delmont", "meaning", "packing tape", "TPE-2C"),
  Q("delmont", "meaning", "skids", "PLT-48"), Q("delmont", "meaning", "trash bags", "LNR-55"), Q("delmont", "meaning", "paper towels", "TWL-MF"), Q("delmont", "meaning", "light fixtures", "LED-4"),
  Q("delmont", "meaning", "pipe fittings", "ELB-2P"), Q("delmont", "meaning", "breakers", "BRK-20"), Q("delmont", "meaning", "janitorial", "LNR-55", "TWL-MF", "DEG-1", "HSP-FM"), Q("delmont", "meaning", "20a outlet", "RCP-20"),
  Q("delmont", "none", "welding helmet"), Q("delmont", "none", "resin"),
];

/** Each business as its map: every item sold once to one invented customer. */
export function maps() {
  return Object.fromEntries([...Object.values(COMPANIES), DELMONT].map((c) => [c.key, ontologyOf({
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
export const tally = (runs, kind) => {
  const r = runs.filter((x) => x.kind === kind), shown = r.reduce((n, x) => n + x.got.length, 0);
  return { searches: r.length, found: r.filter((x) => x.found).length, shown, right: r.reduce((n, x) => n + x.right, 0) };
};

if (path.resolve(process.argv[1] ?? "") === here) {
  const runs = runSearchBench();
  for (const r of runs) if (process.argv.includes("--all") || !r.found || r.right < r.got.length) console.log(`${r.found ? "ok  " : "MISS"} ${r.co} "${r.q}": found ${r.got.join(", ") || "nothing"}; meant ${r.codes.join(", ") || "nothing"}`);
  for (const k of ["letters", "meaning", "none"]) { const t = tally(runs, k); console.log(`${k}: ${t.found} of ${t.searches} as meant; ${t.right} of ${t.shown} items shown were meant`); }
}
