#!/usr/bin/env node
// The Forest (docs/build/SPEC.md section 12, task 8a) for Hagen's look: an invented book of nine
// clients on a fixed day, drawn by lib/forest_page.js exactly as the browser draws it, on a desktop and a
// phone, and one tree opened ("Viewing as"). Every name and figure here is invented. Pages go to the
// system's temp folder; the screenshots to docs/review/.
//   node scripts/forest-still.mjs            pages and screenshots (needs Edge or Chrome installed)
//   node scripts/forest-still.mjs --pages    the pages only, and prints where they are
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { forestView } from "../lib/forest.js";
import { forestPage, viewingStrip } from "../lib/forest_page.js";
import { ownerPage } from "../lib/owner_page.js";
import { hendersonViews } from "./owner-still.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NOW = new Date("2026-12-04T16:00:00Z");
const DAY = 86400000;
const ago = (d) => new Date(NOW.getTime() - d * DAY).toISOString();

/** An invented book of clients: who joined when, what each has proven, and how its calls went. */
export function inventedRows() {
  const book = [
    ["Henderson Supply", 95, [457_600, 210_000, 300_000], 0, true],
    ["Brazos Restaurant Supply", 80, [128_000, 260_000], 0, true],
    ["Cedar Creek Provisions", 64, [81_200, 150_000], 2, false],
    ["Pecan Valley Foods", 52, [212_000, 90_000], 0, true],
    ["Lone Star Paper", 47, [0, 120_000], 0, false, "paused"],
    ["Hill Country Linen", 33, [96_000, 40_000], 0, false],
    ["Gulf Coast Ice", 21, [52_000], 0, false],
    ["Knox Street Café", 14, [20_000], 0, false],
    ["Trinity Janitorial", 6, [], 0, false],
  ];
  const clients = [], calls = [], invoices = [], events = [], inputs = [], runs = [], log = [];
  book.forEach(([name, joined, landed, missed, paid, state], i) => {
    const id = `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
    clients.push({ id, company_name: name, created_at: ago(joined), status: "active", stripe_customer_id: `cus_invented_${i}` });
    // the first figure landed this month, the rest earlier
    landed.forEach((cents, k) => { if (cents) calls.push({ client_id: id, state: "landed", credited_cents: cents, measured: { at: ago(k === 0 ? 1 + i % 3 : 10 + k * 9) } }); });
    for (let k = 0; k < missed; k++) calls.push({ client_id: id, state: "missed", credited_cents: 0, measured: { at: ago(0.5 + k) } });
    if (paid) invoices.push({ client_id: id, status: "paid", amount_due: 1000, issued_at: ago(2 + i) });
    if (state === "paused") events.push({ id: 100 + i, kind: "self_serve_paused", client_id: id, payload: { resumes_at: new Date(NOW.getTime() + 16 * DAY).toISOString() }, occurred_at: ago(14) });
    inputs.push({ client_id: id, kind: "invoices", updated_at: ago(name === "Hill Country Linen" ? 13 : 2) });
  });
  for (let k = 0; k < 7; k++) events.push({ id: 200 + k, kind: "meet_booked", prospect_id: `p${k}`, occurred_at: ago(k + 1) });
  for (let k = 0; k < 3; k++) events.push({ id: 300 + k, kind: "demo_done", prospect_id: `p${k}`, occurred_at: ago(k + 0.5) });
  const ids = clients.map((c) => c.id);
  runs.push({ client_id: ids[6], at: ago(0.2), what: "broken" });
  log.push(
    { client_id: ids[0], at: ago(0.05), what: "graded", detail: { state: "landed", credited_cents: 457_600 } },
    { client_id: ids[6], at: ago(0.2), what: "broken", detail: {} },
    { client_id: ids[3], at: ago(0.3), what: "found", detail: { finds: 3, worth_high_cents: 184_000 } },
    { client_id: ids[3], at: ago(0.31), what: "read", detail: { invoice_lines: 2140 } },
    { client_id: ids[1], at: ago(0.4), what: "sealed", detail: {} },
    { client_id: ids[2], at: ago(0.5), what: "graded", detail: { state: "missed" } },
    { client_id: ids[7], at: ago(0.6), what: "asked", detail: {} },
    { client_id: ids[5], at: ago(0.7), what: "done", detail: { sealed: 2 } },
    { client_id: ids[0], at: ago(0.8), what: "pushed", detail: {} },
    { client_id: ids[4], at: ago(0.9), what: "tap", detail: {} },
  );
  return { clients, calls, invoices, events, inputs, runs, log, cash: 1_862_400 };
}

const SHOTS = [
  { name: "desktop", width: 1440, height: 1100 },
  { name: "phone", width: 390, height: 2300, phone: true },
  { name: "desktop-viewing", width: 1440, height: 1000, viewing: true },
];

function page(html, s) {
  const css = pathToFileURL(path.join(root, "assets", "hubricon.css")).href;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Forest · ${s.name}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,600&display=swap">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,500&family=Geist+Mono:wght@400;500&display=swap">
<link rel="stylesheet" href="${css}"><style>body{margin:0;width:${s.width}px}${s.phone ? `.ow-rail{right:auto;width:${s.width}px}` : ""}.ow-pulse i{animation:none!important}</style></head><body>
${html}
</body></html>`;
}

function browser() {
  const tries = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"];
  return tries.find((p) => existsSync(p)) ?? null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const view = forestView(inventedRows(), { now: NOW });
  const henderson = (await hendersonViews()).live;
  const dir = path.join(tmpdir(), "hubricon-forest");
  mkdirSync(dir, { recursive: true });
  const out = path.join(root, "docs", "review");
  mkdirSync(out, { recursive: true });
  const only = process.argv.includes("--pages");
  const exe = only ? null : browser();
  if (!only && !exe) { console.error("forest-still: no Chrome or Edge found; run with --pages for the pages only."); process.exit(1); }
  for (const s of SHOTS) {
    const w = s.phone ? s.width - 24 : Math.min(1120, s.width - 72 - 64);
    const html = s.viewing
      ? `<div class="is-viewing">${viewingStrip(henderson.business)}${ownerPage(henderson, { room: "home", width: w, height: Math.round(w * 0.69) })}</div>`
      : forestPage(view, { width: w, phone: s.phone });
    const file = path.join(dir, `${s.name}.html`);
    writeFileSync(file, page(html, s));
    if (only) { console.log(file); continue; }
    const shot = path.join(out, `forest-${s.name}.png`);
    execFileSync(exe, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--window-size=${s.width},${s.height}`,
      "--force-device-scale-factor=2", "--virtual-time-budget=6000", `--screenshot=${shot}`, pathToFileURL(file).href], { stdio: "ignore" });
    console.log(`${s.name}: ${path.relative(root, shot)}`);
  }
}
