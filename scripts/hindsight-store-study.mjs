#!/usr/bin/env node
// The hindsight test (lib/hindsight.js) on the store study's own public data, beside the engine's figure for the same
// question (data/store-study.json "slipping", engine/scripts/store_case_study.py). Modeled from public data: Online Retail
// II, a real UK online retailer's order lines from Dec 2009 to Dec 2011, published by the UCI Machine Learning
// Repository under CC BY 4.0 (Chen, D. (2012), https://doi.org/10.24432/C5CG6D). The store is not a client; nothing
// here is a client's result, and nothing written out names a customer: counts only.
//
//   node scripts/hindsight-store-study.mjs [path to online_retail_II.csv]
//
// The CSV is the one engine/scripts/store_case_study.py caches (~/.hubricon/uci/online_retail_II.csv, the workbook's
// two sheets as one CSV); it is never committed, so no test runs this. The rows are read as the engine reads them:
// cancellations, returns, zero prices and the lines that are not products left out, customers with a number only,
// and one order a customer a day (the engine's purchase occasion). The JavaScript rules then run unchanged on the
// orders up to the engine's own cut, and the orders after it say who came back.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { hindsight, kindsSaid, summaryOf } from "../lib/hindsight.js";
import { asOfFrom } from "../lib/model.js";

const NOT_PRODUCTS = new Set(["POST", "DOT", "M", "C2", "BANK CHARGES", "PADS", "D", "AMAZONFEE", "CRUK", "S", "B", "ADJUST", "ADJUST2", "TEST001", "TEST002"]);
const file = process.argv[2] ?? path.join(homedir(), ".hubricon", "uci", "online_retail_II.csv");
const study = JSON.parse(readFileSync(new URL("../data/store-study.json", import.meta.url), "utf8"));

/** One CSV line's cells, quotes honoured. */
function cells(line) {
  const out = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

const text = readFileSync(file, "utf8").split(/\r?\n/);
const head = cells(text[0]);
const col = (name) => head.indexOf(name);
const [I, S, D, Q, T, P, C] = ["Invoice", "StockCode", "Description", "Quantity", "InvoiceDate", "Price", "Customer ID"].map(col);
const rows = [];
for (let n = 1; n < text.length; n++) {
  if (!text[n]) continue;
  const c = cells(text[n]);
  const qty = Number(c[Q]), price = Number(c[P]), who = c[C];
  if (c[I].startsWith("C") || !(qty > 0) || !(price > 0) || NOT_PRODUCTS.has(String(c[S]).toUpperCase()) || !who) continue;
  // no invoice number: the rules then take one order an account a day, the engine's purchase occasion
  rows.push({ line: n + 1, who: String(Math.round(Number(who))), when: c[T].slice(0, 10), what: c[D], code: c[S], qty, cents: Math.round(qty * price * 100) });
}
const inputs = { rows, files: { invoices: "online_retail_II.csv" } };
const e = study.slipping, cut = study.customers.cut;
const pc = (a, b) => `${Math.round((a / b) * 100)}%`;
console.log(`Modeled from public data · Online Retail II (UCI, CC BY 4.0) · ${rows.length.toLocaleString("en-US")} order lines read`);
console.log(`The engine (data/store-study.json): cut ${cut}, to ${study.customers.end}; ${e.regulars} regulars; named ${e.named}, ${e.named_did_not} did not return (${pc(e.named_did_not, e.named)}); steady ${e.steady}, ${e.steady - e.steady_came_back} did not (${pc(e.steady - e.steady_came_back, e.steady)}).`);
for (const asked of [cut, "90 days ago"]) {
  const { asOf, say } = asOfFrom(asked, inputs);
  if (say) throw new Error(say);
  const t = Date.now();
  const h = hindsight(inputs, { asOf, limit: 0 });
  const regulars = h.named.accounts + h.steady.accounts;
  console.log(`\nThe JavaScript rules, cut ${asOf} (${h.days_after} days after), ${((Date.now() - t) / 1000).toFixed(1)} s: ${regulars} regulars`);
  console.log(summaryOf(h));
  console.log(kindsSaid(h));
  console.log(`  one item stopped: ${h.items.not_bought_again} of ${h.items.named} not bought again`);
}
