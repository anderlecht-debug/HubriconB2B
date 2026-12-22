#!/usr/bin/env node
/**
 * One item under two names (lib/same_item.js; docs/build/ONTOLOGY.md): 160 second names for items of 24 invented
 * businesses, as a supplier, a clerk or an old system would write them, and 120 names of different products that look
 * like one of theirs (another size, grade or color). An agent wrote both in twins.json, having seen the item lists and
 * never the code. Each name comes in as a supplier's bill line with no code, beside the business's own items:
 *
 *   joined    by itself, with nobody asked       offered   put to the owner to say yes or no
 *
 * Every other business (in order of name) was looked at while the reading was built; the rest, "unseen", were not.
 *
 *   node scripts/trial/twins_bench.mjs          (about 1 second)
 *   node scripts/trial/twins_bench.mjs --all    every pair it missed or got wrong
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { COMPANIES } from "./companies.mjs";
import { PROFILES } from "../fixtures/trades.mjs";
import { joinBillItems } from "../../lib/resolve.js";

const TWINS = JSON.parse(readFileSync(new URL("./twins.json", import.meta.url), "utf8"));

export function runTwins(join = joinBillItems) {
  return Object.keys(TWINS).sort().flatMap((key, i) => {
    const rows = (COMPANIES[key]?.items ?? PROFILES[key].products).map(([code, what]) => ({ who: "Quarry Lane Works", code, what }));
    return ["same", "different"].flatMap((kind) => TWINS[key][kind].map(([code, name]) => {
      const r = join(rows, [{ supplier: "A SUPPLIER", code: null, what: name }]);
      const joined = r.bills[0].code ?? null, offered = joined ? null : r.proposals[0]?.to ?? null;
      return { key, unseen: i % 2 === 1, kind, code, name, joined, offered };
    }));
  });
}
export function tally(runs) {
  const same = runs.filter((r) => r.kind === "same"), other = runs.filter((r) => r.kind === "different");
  return { same: same.length, joined: same.filter((r) => r.joined === r.code).length, offered: same.filter((r) => r.offered === r.code).length,
    to_the_wrong_item: same.filter((r) => (r.joined ?? r.offered ?? r.code) !== r.code).length,
    different: other.length, wrongly_joined: other.filter((r) => r.joined).length, wrongly_offered: other.filter((r) => r.offered).length };
}

if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  const runs = runTwins();
  if (process.argv.includes("--all")) for (const r of runs) { const to = r.joined ?? r.offered; if (r.kind === "same" ? to !== r.code : to) console.log(`${r.kind} ${r.key} ${r.code} "${r.name}": ${r.joined ? "joined to" : r.offered ? "offered as" : "not found"} ${to ?? ""}`); }
  console.log("looked at:", tally(runs.filter((r) => !r.unseen)));
  console.log("unseen:   ", tally(runs.filter((r) => r.unseen)));
}
