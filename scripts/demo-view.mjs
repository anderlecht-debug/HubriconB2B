#!/usr/bin/env node
// The demo's sample screens (docs/history/SPEC.md section 14.4, task 9c): a sample business's owner app, made up on a
// fixed day by scripts/owner-still.mjs sampleOf, one file per trade (scripts/fixtures/trades.mjs; Henderson Supply's
// is assets/demo-henderson.json, the others assets/demo-<trade>.json, as lib/trades.js names them). The demo reads
// the lead's trade's file and puts the prospect's company name, first name and city in it (lib/meet.js
// personalise), under a SAMPLE DATA tag. Deployed code never imports scripts/, so the screens are kept as files;
// lib/meet.test.mjs fails when one is stale.
//   node scripts/demo-view.mjs
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sampleOf } from "./owner-still.mjs";
import { FOOD } from "./fixtures/henderson/make.mjs";
import { PROFILES } from "./fixtures/trades.mjs";
import { TRADES } from "../lib/trades.js";
import { importInvoices } from "../lib/importer.js";
import { firstRun } from "../lib/firstrun.js";
import { keptOf } from "../lib/book.js";
import { WEEKDAYS, ownResult, ownSaid, readOwn } from "../lib/own.js";
import { productSales } from "../lib/stock.js";
import { demoHindsight } from "../lib/hindsight.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** Where a trade's sample is written: the path lib/trades.js tells the browser to fetch. */
export const demoPath = (trade) => path.join(root, ...TRADES[trade].file.split("/").filter(Boolean));
export const DEMO_FILE = demoPath("food");

/**
 * The fifth screen, Your own (docs/build/OWN.md, task 18b): what an owner of this sample might ask their assistant to
 * keep an eye on, in their own words, each worked out by lib/own.js on the sample's own files, as the connector's
 * try_list and keep_list would. The first is the one the screen's conversation shows: anyone who buys the item most accounts buy
 * again and again and hasn't in two weeks (the first such item that shows anyone); the other two are the screen's
 * "anything else". Nothing here is typed: every row is lib/own.js's.
 */
export function ownAsks(inputs) {
  const asOf = inputs.rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  const shown = (raw) => {
    const r = readOwn(raw, { rows: inputs.rows });
    if (r.say) throw new Error(`ownAsks: ${r.say}`);
    const res = ownResult(r.own, inputs, asOf);
    return { name: r.own.name, asked: r.own.asked, said: ownSaid(r.own), every: r.own.every === "day" ? "morning" : WEEKDAYS[r.own.every],
      total: res.total, rows: res.rows.slice(0, 3).map(({ who, value, says }) => ({ who, value, says })) };
  };
  const items = productSales(inputs.rows, { asOf }).sort((a, b) => b.accounts - a.accounts || a.code.localeCompare(b.code));
  let first = null;
  for (const p of items) {
    const short = p.what.split(",")[0].trim();
    // said as an owner would say it: "fryer oil", but "GFCI outlets" and "DEF" as they are written
    const spoken = /^[A-Z][a-z]/.test(short) ? short[0].toLowerCase() + short.slice(1) : short;
    const ask = shown({ name: `${short} watch`, asked: `Every Monday, show me anyone who buys ${spoken} and hasn't in two weeks.`,
      measure: "days_since_item", op: "over", value: 14, item: p.code, every: "monday" });
    if (ask.total) { first = ask; break; }
  }
  if (!first) throw new Error("ownAsks: no item shows anyone quiet on it for two weeks");
  return [first,
    shown({ name: "Spending less", asked: "Tell me when an account spends 20% less than usual.", measure: "spend_change_pct", op: "under", value: -20 }),
    shown({ name: "Slow to pay", asked: "Every Friday, who's taking more than 45 days to pay?", measure: "days_to_pay", op: "over", value: 45, every: "friday" })];
}

// The demo's figures when the prospect sent no file (task 10d): the sample's own invented invoice export run through
// the first run, kept as a site booking keeps a visitor's (totals and finds, never a row). And the setup screen the
// close shows, its welcome line naming the business (without the Henderson card setup shows beside its first step). And `made`: whose sample this is, so the prospect's names
// replace the right ones (lib/meet.js personalise), and what it is, so the presenter says "an invented distributor"
// or what a maker's sample is (the profile's `is`; a distributor unless it says).
export async function demoView(P = FOOD) {
  // The Meet's demo still walks through the old moves (a note to the account slipping, prices brought up to date, the
  // Record of what each earned), so its screens are made on the old machinery (lib/agent.js OWN_MOVES) until its beats
  // are rewritten for "Only what owners name or keep" (Hagen, 2026-12-19). The signed-in app no longer makes those moves
  const { files, live, setupStart, store } = await sampleOf(P, { ownMoves: true });
  const inputs = await store.inputs("h");
  const own = ownAsks(inputs);
  // the hindsight screen (lib/demo_page.js hindsightStage): the sample's file cut back 90 days, the rules then, what came after
  const hindsight = demoHindsight(inputs);
  const file = `${P.prefix}invoice-lines.csv`;
  const read = importInvoices(files[file]).rows, found = keptOf(firstRun(read, { file }), read);
  return JSON.stringify({ ...live, demo: { found, setup: { ...setupStart.setup, sample: null, tree: setupStart.tree }, own, hindsight,
    made: { trade: P.trade, business: P.business, owner: P.owner, is: P.is ?? "distributor" } } }) + "\n";
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [trade, P] of Object.entries(PROFILES)) {
    writeFileSync(demoPath(trade), await demoView(P));
    console.log(path.relative(process.cwd(), demoPath(trade)));
  }
}
