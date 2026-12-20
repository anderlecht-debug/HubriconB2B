#!/usr/bin/env node
// The Tapestry's still frame (docs/history/SPEC.md section 10.2, task 6b): Henderson Supply, an invented
// example, drawn by lib/tree.js at the three levels of detail and photographed for Hagen's look before
// any motion is built. The pages are written to the system's temp folder (they are large and
// generated); the screenshots go to docs/review/.
//   node scripts/tapestry-still.mjs            pages and screenshots (needs Edge or Chrome installed)
//   node scripts/tapestry-still.mjs --pages    the pages only, and prints where they are
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PREFIX, build } from "./fixtures/henderson/make.mjs";
import { importInvoices } from "../lib/importer.js";
import { importBills } from "../lib/bill_import.js";
import { readStatement } from "../lib/bank.js";
import { treeFrom } from "../lib/tree_data.js";
import { CLOSE_ZOOM, drawTapestry, treeList } from "../lib/tree.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Henderson's tree, from its own made-up files. */
export function hendersonTree() {
  const { files } = build();
  return treeFrom({
    rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows,
    bills: importBills(files[`${PREFIX}supplier-bills.csv`]).rows,
    statement: readStatement(files[`${PREFIX}bank-statement.csv`]).rows,
    setup: JSON.parse(files[`${PREFIX}setup.json`]),
    calls: JSON.parse(files[`${PREFIX}calls.json`]),
    bookings: JSON.parse(files[`${PREFIX}bookings.json`]),
    files: { invoices: `${PREFIX}invoice-lines.csv`, bills: `${PREFIX}supplier-bills.csv`, statement: `${PREFIX}bank-statement.csv` },
  });
}

/** The views Hagen gets: the whole tree far and middle, two close-ups, and a phone. */
export const VIEWS = [
  { name: "desktop-far", level: "far", width: 1440, height: 1000 },
  { name: "desktop-middle", level: "middle", width: 1440, height: 1000 },
  { name: "desktop-close-left", level: "close", width: 1440, height: 1000, view: { x: 150, y: 150, zoom: CLOSE_ZOOM } },
  { name: "desktop-close-right", level: "close", width: 1440, height: 1000, view: { x: 1440 - 150 - 1440 / CLOSE_ZOOM, y: 150, zoom: CLOSE_ZOOM } },
  { name: "desktop-close-roots", level: "close", width: 1440, height: 1000, view: { x: 720 - 720 / CLOSE_ZOOM, y: 1000 - 1000 / CLOSE_ZOOM - 20, zoom: CLOSE_ZOOM } },
  { name: "phone-far", level: "far", width: 390, height: 844, phone: true },
];

const HEAD = 44;
function page(tree, v) {
  const css = pathToFileURL(path.join(root, "assets", "hubricon.css")).href;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>The Tapestry · ${v.name}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,600&display=swap">
<link rel="stylesheet" href="${css}">
<style>body{margin:0;background:var(--paper);width:${v.width}px} .tp-head{height:${HEAD}px;display:flex;align-items:center;justify-content:space-between;padding:0 ${v.phone ? 10 : 18}px}
${v.phone ? ".tp-head .fig-k,.tp-head .label{font-size:9px;letter-spacing:.06em;white-space:nowrap}.tp-head .label{padding:3px 6px}.tp-head .fig-k::before{display:none}" : ""}
.tp-list{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)} svg{display:block}</style></head><body>
<div class="tp-head"><p class="fig-k" style="margin:0">FIG. 01 · ${v.phone ? "" : "THE TAPESTRY · "}${tree.business.toUpperCase()}</p><span class="label label-box">An invented example</span></div>
${drawTapestry(tree, v)}
${treeList(tree)}
</body></html>`;
}

function browser() {
  const tries = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"];
  return tries.find((p) => existsSync(p)) ?? null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const tree = hendersonTree();
  const dir = path.join(tmpdir(), "hubricon-tapestry");
  mkdirSync(dir, { recursive: true });
  const out = path.join(root, "docs", "review");
  mkdirSync(out, { recursive: true });
  const only = process.argv.includes("--pages");
  const exe = only ? null : browser();
  if (!only && !exe) { console.error("tapestry-still: no Chrome or Edge found; run with --pages for the pages only."); process.exit(1); }
  for (const v of VIEWS) {
    const file = path.join(dir, `${v.name}.html`);
    writeFileSync(file, page(tree, v));
    if (only) { console.log(file); continue; }
    const shot = path.join(out, `tapestry-${v.name}.png`);
    execFileSync(exe, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--window-size=${v.width},${v.height + HEAD}`,
      "--force-device-scale-factor=2", "--virtual-time-budget=6000", `--screenshot=${shot}`, pathToFileURL(file).href], { stdio: "ignore" });
    console.log(`${v.name}: ${path.relative(root, shot)}`);
  }
}
