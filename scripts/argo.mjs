#!/usr/bin/env node
/**
 * Argo's release check, run by hand (docs/build/ARGO.md, lib/argo.js). Three kinds of saved thing, kept exactly as
 * built, on four invented companies of scripts/fixtures/ in four trades:
 *
 *   tools   the recipe book's tools on the map (lib/tool.js), the same for every company
 *   lists   what an owner keeps today (lib/own.js): each company's own set, made the way Built offers them (what
 *           Hubris found, the owner's own items, spending less), every shared reading and measure, and queries that
 *           between them use every field, condition, sum and grouping a kept list can ask
 *   map     every property and link of the map itself (lib/ontology.js), what the owner enters in Hubris included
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
import { withReturns } from "./fixtures/returns.mjs";
import { importInvoices } from "../lib/importer.js";
import { importBills } from "../lib/bill_import.js";
import { importPurchaseOrders, importStockSheet } from "../lib/stock.js";
import { checkKind, ontologyOf } from "../lib/ontology.js";
import { RECIPES, recipe } from "../lib/tool_recipes.js";
import { LIST_READINGS, MEASURES, readOwn, sameList } from "../lib/own.js";
import { AGGS, OPS, TABLES, cutAt } from "../lib/model.js";
import { FOUND, proposeLists } from "../lib/own_propose.js";
import { listPrint, mapPrint, printOf, releaseCheck } from "../lib/argo.js";

export const RECORD = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "argo", "record.json");
export const COMPANIES = ["food", "metals", "packaging", "fabrication"];
const ITEM = new Set(["item_lapsed", "never_bought"]);

/** One invented company: its files as the product reads them, its map, and the item a healthy buyer never takes. */
export function companyOf(trade) {
  const P = PROFILES[trade], prefix = P.prefix ?? PREFIX, { files } = build(P), f = (n) => files[`${prefix}${n}`];
  // the food company is the public demo's own files, as they are; from the others, some goods come back
  const sold = importInvoices(f("invoice-lines.csv")).rows, inputs = { rows: trade === "food" ? sold : withReturns(sold), bills: importBills(f("supplier-bills.csv")).rows,
    sheet: importStockSheet(f("stock-count.csv")).rows, pos: importPurchaseOrders(f("purchase-orders.csv")).rows, own: [] };
  const asOf = inputs.rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  const day = (n) => new Date(Date.parse(`${asOf}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  // the same files a year's silence on, and in the company's first five weeks: the rules about accounts long gone and
  // buyers too new to judge decide there, and on the whole files they seldom do
  const first = inputs.rows.reduce((m, r) => (r.when < m ? r.when : m), asOf), young = new Date(Date.parse(`${first}T00:00:00Z`) + 35 * 86400000).toISOString().slice(0, 10);
  const views = { later: { inputs, asOf: day(320) }, young: { inputs: cutAt(inputs, young), asOf: young } };
  const setup = enteredFor(inputs, asOf);
  return { item: P.cross, inputs, asOf, views, ont: ontologyOf({ rows: inputs.rows, bills: inputs.bills }), map: ontologyOf({ ...inputs, ...unfinished(inputs), setup }, asOf), aliases: setup.aliases };
}

/** What a week in progress leaves in the files: the last purchase order not received yet, a bill line with no code. */
const unfinished = ({ pos, bills }) => ({ pos: pos.map((p, i) => (i === pos.length - 1 ? { ...p, qty: 2 * p.qty, received: null } : p)), bills: bills.map((b, i) => (i === bills.length - 1 ? { ...b, code: null } : b)) });

/** A kind of thing one business has and others do not (setup.kinds), so the check covers those too. */
const MOLD = { name: "Mold", means: "Each mold: whose it is and what it makes.",
  properties: { mold: { type: "text", means: "its tag" }, owner: { type: "text", means: "the customer who owns it" }, makes: { type: "text", means: "the item it makes" }, cavities: { type: "number", unit: "units", means: "parts a shot" } },
  links: [{ by: "owner", to: "customer", says: "is owned by", back: "owns" }, { by: "makes", to: "item", says: "makes", back: "is made by" }] };

/** What an owner enters in Hubris, invented on the company's own names: one of each kind, a joined
 * spelling, an edit, and a kind of its own with one thing of it. Each names an order of its own customer. */
function enteredFor({ rows, bills }, asOf) {
  const whos = [...new Set(rows.map((r) => r.who))].sort(), whats = [...new Set(rows.map((r) => r.what))].sort(), orderOf = (who) => rows.find((r) => r.who === who)?.invoice ?? null;
  const mold = checkKind(MOLD);
  return { entered: {
    agreed_price: [{ id: "a1", account: whos[0], item: whats[0], unit_price_usd: 12.5, from: rows[0].when }],
    quote: [{ quote: "Q1", account: whos[1], date: asOf, item: whats[1], what: "A quote", total_usd: 900, status: "won", decided: asOf, order: orderOf(whos[1]) }],
    quote_line: [{ id: "Q1-1", quote: "Q1", account: whos[1], item: whats[1], qty: 3, unit_price_usd: 300, amount_usd: 900 }],
    job: [{ job: "J1", account: whos[2], item: whats[2], what: "A job", qty: 4, price_usd: 400, due: asOf, status: "open", order: orderOf(whos[2]) }],
    material: [{ id: "m1", made: whats[0], item: whats[1], qty_per: 2, unit_cost_usd: 3 }],
    [mold.kind.id]: [{ mold: "M-14", owner: whos[0], makes: whats[0], cavities: 4 }],
  }, kinds: { [mold.kind.id]: mold.kind.spec }, aliases: { customer: { [whos[3]]: whos[4] } }, edits: [{ kind: "customer", key: whos[5], property: "terms_days", value: 45, day: asOf }, { kind: "supplier", key: bills[0].supplier, property: "lead_days", value: 9, day: asOf }] };
}

/** What an owner says on the call that Built makes lists from: a buyer who stopped, stock, and slow payers. */
const SAID = { bend: "I keep a spreadsheet of who hasn't ordered lately", gaps: "Nobody tells me what is running low", wish: "Tell me who is paying slower than they used to" };

/** The lists a company would keep, by name: what Built offers it, what Hubris found, and every shape a list can take. */
export function listsFor({ inputs, asOf, item }) {
  // Built offers three at a time and the next three once those are kept, so keep asking until it offers no more
  const offered = [];
  for (const discovery of [null, SAID]) {
    const kept = [];
    for (let more = proposeLists({ inputs, asOf, discovery }); more.length && kept.length < 12; more = proposeLists({ inputs, asOf, discovery, kept })) kept.push(...more.map((p) => ({ ...p.own, proposed: p.key })));
    offered.push(...kept);
  }
  const out = Object.fromEntries(offered.map((o) => [o.name, o]).reverse());   // as Built keeps them, checked already
  const raws = [...FOUND.map((x) => x.raw),
    ...Object.entries(LIST_READINGS).map(([k, r]) => ({ name: `Reading: ${k}`, asked: r.said, reading: k, every: "day" })),
    // every recipe as a kept list, an item recipe on the company's own item
    ...Object.entries(RECIPES).map(([k, r]) => ({ name: `Recipe: ${k}`, asked: r.says[0], recipe: k, inputs: ITEM.has(k) ? { item, ...(k === "item_lapsed" ? { days: 30 } : {}) } : {}, every: "day" })),
    // every measure, on the company's own item where it watches one (readOwn refuses the other form)
    ...Object.keys(MEASURES).flatMap((k) => [{ item }, {}].map((x) => ({ name: `Measure: ${k}`, asked: `Every ${k.replace(/_/g, " ")} past its line`, measure: k, op: "over", value: 0, every: "day", ...x })))];
  // every table of the owner's data as kept queries. A row says its key and four more columns, so the fields go four at
  // a time and every one of them is in some print: a field renamed, dropped or worked out another way shows
  for (const [table, def] of Object.entries(TABLES)) {
    const fields = Object.keys(def.fields), key = ["account", "item", "supplier", "order", "po"].find((k) => def.fields[k]) ?? fields[0], rest = fields.filter((f) => f !== key);
    for (let i = 0; i < rest.length; i += 4) raws.push({ name: `Query: ${table} ${i / 4 + 1}`, asked: `The ${table}, by ${key}`, query: { table, fields: [key, ...rest.slice(i, i + 4)] }, every: "day" });
    raws.push({ name: `Query: ${table} counted`, asked: `How many ${table} by ${key}`, query: { table, group_by: [key], measures: [{ op: "count" }] }, every: "day" });
  }
  raws.push(...shapesFor(inputs, asOf));
  for (const raw of raws) { const r = readOwn(raw, { rows: inputs.rows }); if (r.own && !out[r.own.name]) out[r.own.name] = r.own; }
  return out;
}

/**
 * Every shape a list can ask in, on the company's own names: each condition, each sum, groups by week and month, both
 * sorts, a line over and under, accounts named, a weekday, and the most conditions a kept query may carry.
 */
function shapesFor({ rows }, asOf) {
  const who = rows.at(-1).who, two = [who, rows.at(-9).who], mid = [...rows].map((r) => r.cents).sort((a, b) => a - b)[Math.floor(rows.length / 2)] / 100;
  const q = (name, query, x = {}) => ({ name: `Shape: ${name}`, asked: name, query: { table: "orders", ...query }, every: "day", ...x });
  const value = { "=": ["account", who], "!=": ["account", who], contains: ["account", who.slice(1, 6)], starts_with: ["account", who.slice(0, 4)], is_empty: ["paid"], not_empty: ["paid"] };
  const each = (group_by) => ({ group_by, measures: AGGS.map((op) => (op === "count" ? { op } : { op, field: "total_usd" })).slice(0, 6) });
  return [
    ...OPS.flatMap((op) => (value[op] ? [q(`where ${op}`, { where: [{ field: value[op][0], op, ...(value[op][1] ? { value: value[op][1] } : {}) }], fields: ["account", "date", "total_usd"] })]
      : [["total_usd", mid], ["date", "30 days ago"], ["date", rows.at(-1).when]].map(([field, v], i) => q(`where ${field} ${op}${i === 2 ? " a day" : ""}`, { where: [{ field, op, value: v }], group_by: ["account"], measures: [{ op: "count" }] })))),
    ...["account", "date:week", "date:month"].map((g) => q(`every sum by ${g}`, each([g]))),
    ...AGGS.filter((op) => op !== "count").map((op) => q(`${op} alone`, { group_by: ["account"], measures: [{ op, field: "total_usd" }] })),
    ...["asc", "desc"].map((dir) => q(`sorted ${dir}`, { fields: ["account", "date", "total_usd"], sort: [{ by: "total_usd", dir }] })),
    ...["over", "under"].map((op) => q(`line ${op}`, { group_by: ["account"], measures: [{ op: "sum", field: "total_usd" }] }, { line: { field: "sum_total_usd", op, value: Math.round(mid * 20) } })),
    q("the most conditions", { where: [["date", ">=", "300 days ago"], ["date", "<=", "as_of"], ["total_usd", ">", 1], ["total_usd", "<", 1e6], ["account", "contains", "a"], ["account", "not_empty"]].map(([field, op, v]) => ({ field, op, ...(v != null ? { value: v } : {}) })), fields: ["account", "total_usd"] }),
    { name: "Shape: accounts named", asked: "these two", measure: "days_since_order", op: "over", value: 0, accounts: [...new Set(two)], every: "day" },
    // the line falls on accounts exactly at it, so over and under are told from at least and at most
    ...["over", "under"].flatMap((op) => [1, 7].map((v) => ({ name: `Shape: ${op} ${v} days`, asked: `${op} ${v}`, measure: "days_since_order", op, value: v, every: v }))),
  ];
}

/** The tools a company runs: every recipe with no item, and the item recipes on its own item. */
export const toolsFor = (tools, item) => Object.fromEntries(Object.entries(tools).filter(([id]) => !id.includes("@") || id.endsWith(`@${item}`)));

/** The record as text, one saved thing or one print a line, so a pull request's diff names exactly what moved. */
const written = (rec) => {
  const lines = (o, deep) => (deep && o && typeof o === "object" ? `{\n${Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${lines(v, deep - 1)}`).join(",\n")}\n}` : JSON.stringify(o));
  const { about, tools, shown, lists, map } = rec;
  return `{\n"about": ${JSON.stringify(about)},\n"tools": ${lines(tools, 1)},\n"shown": ${lines(shown, 2)},\n"lists": ${lines(lists, 3)},\n"map": ${lines(map, 3)}\n}\n`;
};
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

/** A kept list's print; a measure or a reading in the other views too (a query asks for its own days). */
const printed = (o, c) => listPrint(o, c.inputs, c.asOf, o.query ? {} : c.views);
const mapOf = (c) => mapPrint(c.map, Object.keys(c.map.kinds), c.map.linksOf, c.aliases);

/** Every saved thing that would change for a customer, one line each: company · thing · breaks or moved · why. */
export function checkAll(rec, companies) {
  const off = [];
  for (const [t, c] of Object.entries(companies)) {
    const found = [...releaseCheck(toolsFor(rec.tools, c.item), rec.shown[t] ?? {}, c.ont),
      ...releaseCheck(rec.lists?.[t]?.saved ?? {}, rec.lists?.[t]?.shown ?? {}, (o) => printed(o, c)).map((f) => ({ ...f, tool: `list "${f.tool}"` })),
      ...releaseCheck({ "the map": null }, { "the map": rec.map?.[t] }, () => mapOf(c))];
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
      const now = listsFor(c), had = Object.entries(rec.lists?.[t]?.saved ?? {});
      // a name Built now makes another way: the list kept before stays in the check under a name of its own, because an
      // owner who kept it has it still
      const saved = Object.fromEntries(had.filter(([n, o]) => !now[n] || sameList(now[n], o)));
      // and one kept from before that stays too: the next takes the next free name
      for (const [n, o] of had) if (!saved[n]) { let as = `${n}, as kept before`, k = 2; while (saved[as] ?? rec.lists[t].saved[as]) as = `${n}, as kept before ${k++}`; saved[as] = o; }
      for (const [n, o] of Object.entries(now)) saved[n] ??= o;
      lists[t] = { saved, shown: Object.fromEntries(Object.entries(saved).map(([n, o]) => [n, printed(o, c)])) };
    }
    const map = Object.fromEntries(Object.entries(companies).map(([t, c]) => [t, mapOf(c)]));
    writeFileSync(RECORD, written({ about: "Argo's release check: saved tools, kept lists and the map, and what each showed on each invented company. Written by node scripts/argo.mjs --accept.", tools, shown, lists, map }));
    console.log(`Recorded ${Object.keys(tools).length} saved tools and ${Object.values(lists).reduce((n, l) => n + Object.keys(l.saved).length, 0)} kept lists on ${COMPANIES.length} invented companies.`);
  } else {
    let bad = 0;
    for (const f of checkAll(rec, companies)) { bad++; console.log(f); }
    console.log(bad ? `${bad} saved things would change for a customer.` : "Every saved tool and kept list shows what it showed.");
    process.exitCode = bad ? 1 : 0;
  }
}
