#!/usr/bin/env node
// Still frames of the pages a visitor uses (task 10, docs/build/SPEC.md sections 14.1 to 14.3), for Hagen's
// look: the home page as it opens and at the tour's first stop (Henderson Supply's slipping branch), /book
// after picking the soonest open time and dropping Henderson Supply's invented invoice export, and /start
// after dropping the same file (what the invoices show), on a desktop and a phone. The repo is
// served on a local port for the length of the shots; each page is the page itself, with a few lines added
// that do what a visitor would. /start's note to Hagen finds no /api/book here, and says nothing of it.
// The buyer ordering page (task 11b) is Joe's Diner's link at Henderson Supply, served by the real route over a
// memory store of the invented files, at 6 a.m. on Monday 30 November: as it opens, the whole page, review
// after "Repeat last order", and done after "Confirm order"; and booking a time from the same link (task 15a): the section
// opened with a delivery picked under the usuals, and "Booked." after "Book it". Acme Foods has Thursday at 7:00 AM.
// The education shelf (task 14): /learn, The Account Rhythm's cover, its lesson 2 open, its end, its one page, and /learn/archive.
//   node scripts/visitor-still.mjs [home|home-stop|book|start|order|order-full|order-review|order-done|order-book|order-booked|learn|course|course-late|course-end|course-card|archive]   (needs Edge or Chrome installed)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, mkdirSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".csv": "text/csv", ".svg": "image/svg+xml", ".png": "image/png" };
const FILE = "/scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv";
const drop = (input) => `const text = await (await fetch(${JSON.stringify(FILE)})).text();
const dt = new DataTransfer(); dt.items.add(new File([text], "invoices.csv", { type: "text/csv" }));
const input = document.querySelector(${JSON.stringify(input)}); input.files = dt.files; input.dispatchEvent(new Event("change"));`;

/** A buyer opening "Book a time", picking a delivery on Thursday at 7:30 AM with a note, and, when go, booking it. */
function bookVisitor(go) {
  const pick = (sel, v) => `const e = document.querySelector(${JSON.stringify(sel)}); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event("input", { bubbles: true }));`;
  return `setTimeout(() => document.querySelector("[data-book-open]").click(), 600);
setTimeout(() => { ${pick("[data-book-day]", "2026-12-03")} }, 700);
setTimeout(() => { ${pick("[data-book-time]", "07:30")} }, 800);
setTimeout(() => { const n = document.querySelector("[data-book-note]"); n.value = "Back door, please. Kitchen opens at 7."; n.dispatchEvent(new Event("input", { bubbles: true })); }, 900);
${go ? `setTimeout(() => document.querySelector("[data-book-go]").click(), 1000);\n` : ""}`;
}

/** The pages, and what the visitor does on each. */
export const PAGES = {
  home: { file: "index.html", visitor: "" },
  "home-stop": { file: "index.html", visitor: `setTimeout(() => document.querySelector('[data-stop="Acme Foods"]').click(), 800);
setTimeout(() => document.getElementById("tree").scrollIntoView(), 2500);` },
  book: { file: "book.html", visitor: `${drop("#bk-file")}
setTimeout(() => [...document.querySelectorAll(".au-stone")].at(-1)?.dispatchEvent(new MouseEvent("click", { bubbles: true })), 300);` },
  start: { file: "start.html", visitor: drop("#drop-file") },
  order: { file: "order.html", visitor: "", order: true },
  "order-full": { file: "order.html", visitor: "", order: true },
  "order-review": { file: "order.html", order: true, visitor: `setTimeout(() => document.querySelector("[data-repeat]").click(), 600);` },
  "order-done": { file: "order.html", order: true, visitor: `setTimeout(() => document.querySelector("[data-repeat]").click(), 600);
setTimeout(() => document.querySelector("[data-confirm]").click(), 900);` },
  "order-book": { file: "order.html", order: true, visitor: bookVisitor(false) },
  "order-booked": { file: "order.html", order: true, visitor: bookVisitor(true) },
  learn: { file: "learn/index.html", visitor: "" },
  course: { file: "learn/account-rhythm.html", visitor: "" },
  "course-late": { file: "learn/account-rhythm.html", visitor: "", hash: "late" },
  "course-end": { file: "learn/account-rhythm.html", visitor: "", hash: "call" },
  "course-card": { file: "learn/account-rhythm-card.html", visitor: "" },
  "sp-course": { file: "learn/stale-price.html", visitor: "" },
  "sp-lesson": { file: "learn/stale-price.html", visitor: "", hash: "others-pay" },
  "sd-course": { file: "learn/small-drop.html", visitor: "" },
  "sd-lesson": { file: "learn/small-drop.html", visitor: "", hash: "under-water" },
  "spay-course": { file: "learn/slow-payer.html", visitor: "" },
  "spay-lesson": { file: "learn/slow-payer.html", visitor: "", hash: "past-terms" },
  "fr-course": { file: "learn/forgotten-rebate.html", visitor: "" },
  "fr-lesson": { file: "learn/forgotten-rebate.html", visitor: "", hash: "forgotten-quarter" },
  "cts-course": { file: "learn/cost-to-serve.html", visitor: "" },
  "cts-lesson": { file: "learn/cost-to-serve.html", visitor: "", hash: "serve-ledger" },
  archive: { file: "learn/archive.html", visitor: "" },
};
export const SHOTS = [
  { page: "home", name: "desktop", width: 1440, height: 2400 },
  { page: "home", name: "phone", width: 390, height: 2600 },
  { page: "home-stop", name: "desktop", width: 1440, height: 1500 },
  { page: "home-stop", name: "phone", width: 390, height: 1400 },
  { page: "book", name: "desktop", width: 1440, height: 2300 },
  { page: "book", name: "phone", width: 390, height: 3000 },
  { page: "start", name: "desktop", width: 1440, height: 3000 },
  { page: "start", name: "phone", width: 390, height: 4200 },
  { page: "order", name: "phone", width: 390, height: 844 },
  { page: "order-full", name: "phone", width: 390, height: 1500 },
  { page: "order-review", name: "phone", width: 390, height: 1100 },
  { page: "order-done", name: "phone", width: 390, height: 844 },
  { page: "order-book", name: "phone", width: 390, height: 1540 },
  { page: "order-booked", name: "phone", width: 390, height: 1420 },
  { page: "learn", name: "desktop", width: 1440, height: 2200 },
  { page: "course", name: "desktop", width: 1440, height: 1700 },
  { page: "course", name: "phone", width: 390, height: 2400 },
  { page: "course-late", name: "desktop", width: 1440, height: 2700 },
  { page: "course-late", name: "phone", width: 390, height: 3800 },
  { page: "course-end", name: "desktop", width: 1440, height: 3000 },
  { page: "course-card", name: "desktop", width: 1440, height: 1700 },
  { page: "sp-course", name: "desktop", width: 1440, height: 1700 },
  { page: "sp-course", name: "phone", width: 390, height: 2400 },
  { page: "sp-lesson", name: "desktop", width: 1440, height: 2700 },
  { page: "sp-lesson", name: "phone", width: 390, height: 3800 },
  { page: "sd-course", name: "desktop", width: 1440, height: 1700 },
  { page: "sd-course", name: "phone", width: 390, height: 2400 },
  { page: "sd-lesson", name: "desktop", width: 1440, height: 2700 },
  { page: "sd-lesson", name: "phone", width: 390, height: 3800 },
  { page: "spay-course", name: "desktop", width: 1440, height: 1700 },
  { page: "spay-course", name: "phone", width: 390, height: 2400 },
  { page: "spay-lesson", name: "desktop", width: 1440, height: 2700 },
  { page: "spay-lesson", name: "phone", width: 390, height: 3800 },
  { page: "fr-course", name: "desktop", width: 1440, height: 1700 },
  { page: "fr-course", name: "phone", width: 390, height: 2400 },
  { page: "fr-lesson", name: "desktop", width: 1440, height: 2700 },
  { page: "fr-lesson", name: "phone", width: 390, height: 3800 },
  { page: "cts-course", name: "desktop", width: 1440, height: 1700 },
  { page: "cts-course", name: "phone", width: 390, height: 2400 },
  { page: "cts-lesson", name: "desktop", width: 1440, height: 2700 },
  { page: "cts-lesson", name: "phone", width: 390, height: 3800 },
  { page: "learn", name: "phone", width: 390, height: 3400 },
  { page: "archive", name: "desktop", width: 1440, height: 1500 },
];

/** Joe's Diner's ordering page on Henderson Supply's invented files: the real route over a memory store. */
async function orderRig() {
  const { importInvoices } = await import("../lib/importer.js");
  const { memoryStore } = await import("../lib/agent_store.js");
  const { handleOrder } = await import("../lib/order_route.js");
  const { orderToken } = await import("../lib/order_link.js");
  const fx = (f) => readFile(path.join(root, "scripts", "fixtures", "henderson", f), "utf8");
  const rows = importInvoices(await fx("MADE-UP-henderson-invoice-lines.csv")).rows;
  const setup = { ...JSON.parse(await fx("MADE-UP-henderson-setup.json")), phone: "214-555-0100",
    ordering: { since: "2026-11-02", days: [1, 4], cutoff: "14:00", buyers: { "Joe's Diner": { v: 1 } } } };
  // Acme Foods has the owner's delivery on Thursday at 7:00 AM, so that time is not offered to Joe's Diner
  const bookings = [{ id: "bk_acme", date: "2026-12-03", time: "07:00", type: "Delivery", account: "Acme Foods", note: "", by: "owner", state: "booked",
    made_at: "2026-11-28T15:00:00Z", updated_at: "2026-11-28T15:00:00Z" }];
  const store = memoryStore({ clients: { hs: { setup, invoices: { rows }, bookings } } });
  const secret = "still-frames-only";
  const token = orderToken(secret, { clientId: "hs", account: "Joe's Diner", business: "Henderson Supply", phone: "214-555-0100" });
  const deps = { env: { ORDER_LINK_SECRET: secret }, makeStore: () => store, now: () => new Date("2026-11-30T12:00:00Z") };
  return { token, answer: (req) => handleOrder(req, deps) };
}

export function serve() {
  let rig = null;
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    const p = decodeURIComponent(url.pathname);
    if (p === "/api/order") {
      rig ??= await orderRig();
      const body = await new Promise((ok) => { let b = ""; req.on("data", (c) => { b += c; }); req.on("end", () => ok(b)); });
      const answer = await rig.answer(new Request("http://x/api/order", { method: "POST", body }));
      res.writeHead(answer.status, { "content-type": "application/json" });
      return res.end(await answer.text());
    }
    const pg = PAGES[p.replace(/^\/|\.html$/g, "")];
    if (pg) {
      // headless Chrome keeps a window at least ~500px wide, so a phone shot pins the page to its width
      const w = Number(url.searchParams.get("w"));
      if (pg.order) rig ??= await orderRig();
      // the buyer's link sits after the "#", as it does on a phone
      const hash = pg.order ? `<script>history.replaceState(null, "", "#${rig.token}");</script>` : "";
      // a lesson opens from the address's "#", before the page's first script reads it
      const lesson = pg.hash ? `<script>history.replaceState(null, "", "#${pg.hash}");</script>` : "";
      const pin = (w ? `<style>html, body { width: ${w}px; overflow-x: hidden; }\n${await narrowRules(w)}</style>` : "") + hash;
      const html = (await readFile(path.join(root, pg.file), "utf8")).replace("<head>", `<head>${lesson}`).replace("</head>", `${pin}</head>`)
        .replace("</body>", `<script type="module">\n${pg.visitor}\n</script>\n</body>`);
      res.writeHead(200, { "content-type": "text/html" });
      return res.end(html);
    }
    const file = path.join(root, p);
    if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    res.end(await readFile(file));
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

/**
 * The site's own phone rules, for a shot pinned narrower than the window: headless Chrome keeps the
 * window at least ~500px, so a rule such as "@media (max-width: 480px)" never fires on a 390px shot
 * (the bar's Sign in then showed over the wordmark, which no phone shows). Every plain max-width block
 * at or above the shot's width and under 500px is applied as it stands, in the stylesheets' order.
 */
export async function narrowRules(w, sheets = ["assets/hubricon.css", "assets/learn.css"]) {
  let out = "";
  for (const sheet of sheets) {
    const css = await readFile(path.join(root, sheet), "utf8").catch(() => "");
    const re = /@media\s*\(\s*max-width:\s*(\d+)px\s*\)\s*\{/g;
    for (let m; (m = re.exec(css));) {
      const n = Number(m[1]);
      let depth = 1, i = re.lastIndex;
      for (; i < css.length && depth; i++) depth += css[i] === "{" ? 1 : css[i] === "}" ? -1 : 0;
      if (n >= w && n < 500) out += css.slice(re.lastIndex, i - 1) + "\n";
      re.lastIndex = i;
    }
  }
  return out;
}

export function browser() {
  const tries = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"];
  return tries.find((p) => existsSync(p)) ?? null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const exe = browser();
  if (!exe) { console.error("visitor-still: no Chrome or Edge found."); process.exit(1); }
  const only = process.argv[2];
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const out = path.join(root, "docs", "review");
  mkdirSync(out, { recursive: true });
  try {
    for (const s of SHOTS.filter((x) => !only || x.page === only)) {
      const shot = path.join(out, `${s.page}-${s.name}.png`);
      await promisify(execFile)(exe, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--window-size=${s.width},${s.height}`, "--force-device-scale-factor=1",
        "--virtual-time-budget=10000", `--screenshot=${shot}`, `${base}/${s.page}${s.width < 500 ? `?w=${s.width}` : ""}`]);
      console.log(`${s.page} ${s.name}: ${path.relative(root, shot)}`);
    }
  } finally { server.close(); }
}
