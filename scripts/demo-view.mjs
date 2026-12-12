#!/usr/bin/env node
// The demo's sample screens (docs/build/SPEC.md section 14.4, task 9c): a sample business's owner app, made up on a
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
import { memoryStore } from "../lib/agent_store.js";
import { handleOrder } from "../lib/order_route.js";
import { orderToken } from "../lib/order_link.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** Where a trade's sample is written: the path lib/trades.js tells the browser to fetch. */
export const demoPath = (trade) => path.join(root, ...TRADES[trade].file.split("/").filter(Boolean));
export const DEMO_FILE = demoPath("food");

/**
 * The Foundation's phone (2026-12-07): the healthy buyer's ordering page at the sample business, as the real route
 * answers it, with the slipping account's Thursday delivery already booked (scripts/visitor-still.mjs orderRig is
 * Henderson's for the screenshots; this is the same page for any trade).
 */
async function orderOf(P, files) {
  const rows = importInvoices(files[`${P.prefix}invoice-lines.csv`]).rows;
  const buyer = P.planted.find((a) => a.noCross).name, slipping = P.planted.find((a) => a.plant === "slipping").name;
  const setup = { ...JSON.parse(files[`${P.prefix}setup.json`]), phone: P.phone, ordering: { since: "2026-11-02", days: [1, 4], cutoff: "14:00", buyers: { [buyer]: { v: 1 } } } };
  const bookings = [{ id: "bk_acme", date: "2026-12-03", time: "07:00", type: "Delivery", account: slipping, note: "", by: "owner", state: "booked",
    made_at: "2026-11-28T15:00:00Z", updated_at: "2026-11-28T15:00:00Z" }];
  const store = memoryStore({ clients: { hs: { setup, invoices: { rows }, bookings } } });
  const secret = "still-frames-only";
  const t = orderToken(secret, { clientId: "hs", account: buyer, business: P.business, phone: P.phone });
  const deps = { env: { ORDER_LINK_SECRET: secret }, makeStore: () => store, now: () => new Date("2026-11-30T12:00:00Z") };
  const res = await handleOrder(new Request("http://x/api/order", { method: "POST", body: JSON.stringify({ t, do: "view" }) }), deps);
  return (await res.json()).view;
}

// The demo's figures when the prospect sent no file (task 10d): the sample's own invented invoice export run through
// the first run, kept as a site booking keeps a visitor's (totals and finds, never a row). And the setup screen the
// close shows, its welcome line naming the business (without the Henderson card setup shows beside its first step). And `made`: whose sample this is, so the prospect's names
// replace the right ones (lib/meet.js personalise), and what it is, so the presenter says "an invented distributor"
// or what a maker's sample is (the profile's `is`; a distributor unless it says).
export async function demoView(P = FOOD) {
  const { files, live, setupStart } = await sampleOf(P);
  const file = `${P.prefix}invoice-lines.csv`;
  const rows = importInvoices(files[file]).rows;
  const found = keptOf(firstRun(rows, { file }));
  const order = await orderOf(P, files);
  return JSON.stringify({ ...live, demo: { found, setup: { ...setupStart.setup, sample: null, tree: setupStart.tree }, order,
    say: sayOf(P, rows, order),
    made: { trade: P.trade, business: P.business, owner: P.owner, is: P.is ?? "distributor" } } }) + "\n";
}

/** How far back the live order reads the buyer's own lines: its usuals and its last order are inside it. */
export const SAY_DAYS = 182;
/**
 * The demo's live order (2026-12-11, Hagen: "make my demo 100 times better"): the sample buyer's own invoice lines for
 * the last half year, and one line, the latest, for every other item, so an item it never ordered still has the price
 * the last account paid (lib/ordering.js lastPaid). lib/text_order.js reads what the prospect types against them, in
 * the browser, on the Meet. Only these fields, and only the sample's invented lines.
 */
export function sayOf(P, rows, order) {
  const buyer = P.planted.find((a) => a.noCross).name;
  const end = rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  const from = new Date(Date.parse(`${end}T00:00:00Z`) - SAY_DAYS * 86400000).toISOString().slice(0, 10);
  const keep = ({ who, when, invoice, code, what, qty, unitCents, cents }) => ({ who, when, invoice, code, what, qty, unitCents, cents });
  const mine = rows.filter((r) => r.who === buyer && r.when >= from);
  const have = new Set(mine.map((r) => r.code ?? r.what));
  const latest = new Map();
  for (const r of rows) {
    const k = r.code ?? r.what;
    if (!have.has(k) && r.cents > 0 && (latest.get(k)?.when ?? "") < r.when) latest.set(k, r);
  }
  return { account: buyer, asOf: end, delivery: order?.delivery?.words ?? null, sign: [P.owner, P.business].filter(Boolean).join(", "),
    rows: [...mine, ...latest.values()].map(keep) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [trade, P] of Object.entries(PROFILES)) {
    writeFileSync(demoPath(trade), await demoView(P));
    console.log(path.relative(process.cwd(), demoPath(trade)));
  }
}
