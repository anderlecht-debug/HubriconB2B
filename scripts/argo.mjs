#!/usr/bin/env node
/**
 * Argo's release check, run by hand (docs/build/ARGO.md, lib/argo.js). The saved tools are the recipe book's, kept
 * exactly as built, and the businesses are four invented companies of scripts/fixtures/ in four trades. What each tool
 * showed on each is in scripts/fixtures/argo/record.json; scripts/argo.test.mjs runs the check on every push and
 * fails on a tool that breaks or moved.
 *
 *   node scripts/argo.mjs            the check, in plain lines
 *   node scripts/argo.mjs --accept   writes the record again from the parts as they are now, and saves any recipe
 *                                    not yet saved. Run it only when a moved tool moved on purpose: the diff of
 *                                    record.json in the pull request is what the reviewer reads.
 *
 * Every company is invented.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { build, PREFIX } from "./fixtures/henderson/make.mjs";
import { PROFILES } from "./fixtures/trades.mjs";
import { importInvoices } from "../lib/importer.js";
import { importBills } from "../lib/bill_import.js";
import { ontologyOf } from "../lib/ontology.js";
import { RECIPES, recipe } from "../lib/tool_recipes.js";
import { printOf, releaseCheck } from "../lib/argo.js";

export const RECORD = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "argo", "record.json");
export const COMPANIES = ["food", "metals", "packaging", "fabrication"];
const ITEM = new Set(["item_lapsed", "never_bought"]);

/** One invented company's map, and the item its neighbours buy that a healthy buyer never takes. */
export function companyOf(trade) {
  const P = PROFILES[trade], prefix = P.prefix ?? PREFIX, { files } = build(P);
  return { item: P.cross, ont: ontologyOf({ rows: importInvoices(files[`${prefix}invoice-lines.csv`]).rows, bills: importBills(files[`${prefix}supplier-bills.csv`]).rows }) };
}

/** The tools a company runs: every recipe with no item, and the item recipes on its own item. */
export const toolsFor = (tools, item) => Object.fromEntries(Object.entries(tools).filter(([id]) => !id.includes("@") || id.endsWith(`@${item}`)));

export const readRecord = () => JSON.parse(readFileSync(RECORD, "utf8"));

/** Every recipe not saved yet, built with its defaults (an item recipe once for each company's item). */
export function unsaved(saved, items) {
  const out = {};
  for (const id of Object.keys(RECIPES)) {
    for (const item of ITEM.has(id) ? items : [null]) {
      const key = item ? `${id}@${item}` : id;
      if (saved[key]) continue;
      const c = recipe(id, item ? (id === "item_lapsed" ? { item, days: 30 } : { item }) : {});
      if (c.tool) out[key] = c.tool;
    }
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const accept = process.argv.includes("--accept");
  let rec; try { rec = readRecord(); } catch { rec = { tools: {}, shown: {} }; }
  const companies = Object.fromEntries(COMPANIES.map((t) => [t, companyOf(t)]));
  if (accept) {
    const tools = { ...rec.tools, ...unsaved(rec.tools, Object.values(companies).map((c) => c.item)) };
    const shown = {};
    for (const [t, c] of Object.entries(companies)) shown[t] = Object.fromEntries(Object.entries(toolsFor(tools, c.item)).map(([id, spec]) => [id, printOf(spec, c.ont)]));
    writeFileSync(RECORD, JSON.stringify({ about: "Argo's release check: saved tools and what each showed on each invented company. Written by node scripts/argo.mjs --accept.", tools, shown }, null, 1) + "\n");
    console.log(`Recorded ${Object.keys(tools).length} saved tools on ${COMPANIES.length} invented companies.`);
  } else {
    let bad = 0;
    for (const [t, c] of Object.entries(companies)) for (const f of releaseCheck(toolsFor(rec.tools, c.item), rec.shown[t] ?? {}, c.ont)) {
      if (f.state === "same") continue;
      bad++; console.log(`${t} · ${f.tool} · ${f.state} · ${f.say}`);
    }
    console.log(bad ? `${bad} saved tools would change for a customer.` : "Every saved tool shows what it showed.");
    process.exitCode = bad ? 1 : 0;
  }
}
