#!/usr/bin/env node
// The demo's sample screens (docs/build/SPEC.md section 14.4, task 9c): Henderson Supply's owner app, made up
// on a fixed day by scripts/owner-still.mjs, written once to assets/demo-henderson.json. The Forest's demo
// (#demo=<Meet>) reads it and puts the prospect's company name, first name and city in it (lib/meet.js
// personalise), under a SAMPLE DATA tag. Deployed code never imports scripts/, so the screens are kept as a
// file; lib/meet.test.mjs fails when the file is stale.
//   node scripts/demo-view.mjs
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hendersonViews } from "./owner-still.mjs";
import { importInvoices } from "../lib/importer.js";
import { firstRun } from "../lib/firstrun.js";
import { keptOf } from "../lib/book.js";
import { orderRig } from "./visitor-still.mjs";

export const DEMO_FILE = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), "assets", "demo-henderson.json");

// The demo's figures when the prospect sent no file (task 10d): Henderson's own invented invoice export run
// through the first run, kept as a site booking keeps a visitor's (totals and finds, never a row). And the
// setup screen the close shows, its welcome line naming the business. And the Foundation's phone (2026-12-07): Joe's
// Diner's ordering page at Henderson Supply, as the real route answers it (scripts/visitor-still.mjs orderRig).
const INVOICES = "MADE-UP-henderson-invoice-lines.csv";

export async function demoView() {
  const views = await hendersonViews();
  const csv = readFileSync(path.join(path.dirname(DEMO_FILE), "..", "scripts", "fixtures", "henderson", INVOICES), "utf8");
  const found = keptOf(firstRun(importInvoices(csv).rows, { file: INVOICES }));
  const s = views["setup-start"];
  const rig = await orderRig();
  const order = (await (await rig.answer(new Request("http://x/api/order", { method: "POST", body: JSON.stringify({ t: rig.token, do: "view" }) }))).json()).view;
  return JSON.stringify({ ...views.live, demo: { found, setup: { ...s.setup, tree: s.tree }, order } }) + "\n";
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(DEMO_FILE, await demoView());
  console.log(path.relative(process.cwd(), DEMO_FILE));
}
