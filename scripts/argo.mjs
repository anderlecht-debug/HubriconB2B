#!/usr/bin/env node
/**
 * Argo's release check, run by hand (docs/build/ARGO.md, lib/argo.js). Two kinds of saved thing, kept exactly as
 * built, on four invented companies of scripts/fixtures/ in four trades:
 *
 *   tools   the recipe book's tools on the map (lib/tool.js), the same for every company
 *   lists   what an owner keeps today (lib/own.js): each company's own set, made the way Built offers them (what
 *           Hubris found, the owner's own items, spending less) plus every shared reading, as each company would keep
 *           them
 *
 * What each showed on each company is in scripts/fixtures/argo/record.json; scripts/argo.test.mjs runs the check on
 * every push and fails on a saved thing that breaks or moved.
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
import { importPurchaseOrders, importStockSheet } from "../lib/stock.js";
import { ontologyOf } from "../lib/ontology.js";
import { RECIPES, recipe } from "../lib/tool_recipes.js";
import { LIST_READINGS, MEASURES, readOwn } from "../lib/own.js";
import { TABLES } from "../lib/model.js";
import { FOUND, proposeLists } from "../lib/own_propose.js";
import { listPrint, printOf, releaseCheck } from "../lib/argo.js";

export const RECORD = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "argo", "record.json");
export const COMPANIES = ["food", "metals", "packaging", "fabrication"];
const ITEM = new Set(["item_lapsed", "never_bought"]);

/** One invented company: its files as the product reads them, its map, and the item a healthy buyer never takes. */
export function companyOf(trade) {
  const P = PROFILES[trade], prefix = P.prefix ?? PREFIX, { files } = build(P), f = (n) => files[`${prefix}${n}`];
  const inputs = { rows: importInvoices(f("invoice-lines.csv")).rows, bills: importBills(f("supplier-bills.csv")).rows,
    sheet: importStockSheet(f("stock-count.csv")).rows, pos: importPurchaseOrders(f("purchase-orders.csv")).rows, own: [] };
  const asOf = inputs.rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  return { item: P.cross, inputs, asOf, ont: ontologyOf({ rows: inputs.rows, bills: inputs.bills }) };
}

/** The lists a company would keep, by name: what Built offers it, what Hubris found, and every shared reading. */
export function listsFor({ inputs, asOf, item }) {
  // Built offers three at a time and the next three once those are kept, so keep asking until it offers no more
  const offered = [];
  for (let more = proposeLists({ inputs, asOf }); more.length && offered.length < 12; more = proposeLists({ inputs, asOf, kept: offered })) offered.push(...more.map((p) => ({ ...p.own, proposed: p.key })));
  const raws = [...offered, ...FOUND.map((x) => x.raw),
    ...Object.entries(LIST_READINGS).map(([k, r]) => ({ name: `Reading: ${k}`, asked: r.said, reading: k, every: "day" })),
    // every measure, on the company's own item where it watches one (readOwn refuses the other form)
    ...Object.keys(MEASURES).flatMap((k) => [{ item }, {}].map((x) => ({ name: `Measure: ${k}`, asked: `Every ${k.replace(/_/g, " ")} past its line`, measure: k, op: "over", value: 0, every: "day", ...x })))];
  // every table of the owner's data as kept queries. A row says its key and four more columns, so the fields go four at
  // a time and every one of them is in some print: a field renamed, dropped or worked out another way shows
  for (const [table, def] of Object.entries(TABLES)) {
    const fields = Object.keys(def.fields), key = ["account", "item", "supplier", "order", "po"].find((k) => def.fields[k]) ?? fields[0], rest = fields.filter((f) => f !== key);
    for (let i = 0; i < rest.length; i += 4) raws.push({ name: `Query: ${table} ${i / 4 + 1}`, asked: `The ${table}, by ${key}`, query: { table, fields: [key, ...rest.slice(i, i + 4)] }, every: "day" });
    raws.push({ name: `Query: ${table} counted`, asked: `How many ${table} by ${key}`, query: { table, group_by: [key], measures: [{ op: "count" }] }, every: "day" });
  }
  const out = {};
  for (const raw of raws) { const r = readOwn(raw, { rows: inputs.rows }); if (r.own && !out[r.own.name]) out[r.own.name] = r.own; }
  return out;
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

/** Every saved thing that would change for a customer, one line each: company · thing · breaks or moved · why. */
export function checkAll(rec, companies) {
  const off = [];
  for (const [t, c] of Object.entries(companies)) {
    const found = [...releaseCheck(toolsFor(rec.tools, c.item), rec.shown[t] ?? {}, c.ont),
      ...releaseCheck(rec.lists?.[t]?.saved ?? {}, rec.lists?.[t]?.shown ?? {}, (o) => listPrint(o, c.inputs, c.asOf)).map((f) => ({ ...f, tool: `list "${f.tool}"` }))];
    for (const f of found) if (f.state !== "same") off.push(`${t} · ${f.tool} · ${f.state} · ${f.say}`);
  }
  return off;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const accept = process.argv.includes("--accept");
  let rec; try { rec = readRecord(); } catch { rec = { tools: {}, shown: {}, lists: {} }; }
  const companies = Object.fromEntries(COMPANIES.map((t) => [t, companyOf(t)]));
  if (accept) {
    const tools = { ...rec.tools, ...unsaved(rec.tools, Object.values(companies).map((c) => c.item)) };
    const shown = {};
    for (const [t, c] of Object.entries(companies)) shown[t] = Object.fromEntries(Object.entries(toolsFor(tools, c.item)).map(([id, spec]) => [id, printOf(spec, c.ont)]));
    const lists = {};
    for (const [t, c] of Object.entries(companies)) {
      const saved = { ...listsFor(c), ...(rec.lists?.[t]?.saved ?? {}) };
      lists[t] = { saved, shown: Object.fromEntries(Object.entries(saved).map(([n, o]) => [n, listPrint(o, c.inputs, c.asOf)])) };
    }
    writeFileSync(RECORD, JSON.stringify({ about: "Argo's release check: saved tools and kept lists, and what each showed on each invented company. Written by node scripts/argo.mjs --accept.", tools, shown, lists }, null, 1) + "\n");
    console.log(`Recorded ${Object.keys(tools).length} saved tools and ${Object.values(lists).reduce((n, l) => n + Object.keys(l.saved).length, 0)} kept lists on ${COMPANIES.length} invented companies.`);
  } else {
    let bad = 0;
    for (const f of checkAll(rec, companies)) { bad++; console.log(f); }
    console.log(bad ? `${bad} saved things would change for a customer.` : "Every saved tool and kept list shows what it showed.");
    process.exitCode = bad ? 1 : 0;
  }
}
