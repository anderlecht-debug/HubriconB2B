#!/usr/bin/env node
// Still frames of the pages a visitor uses (task 10, docs/history/SPEC.md sections 14.1 to 14.3), for Hagen's
// look: the home page as it opens and at the tour's first stop (Henderson Supply's slipping branch), /book
// after picking the soonest open time and dropping Henderson Supply's invented invoice export, and /start
// after dropping the same file (what the invoices show), on a desktop and a phone. The repo is
// served on a local port for the length of the shots; each page is the page itself, with a few lines added
// that do what a visitor would. /start's note to Hagen finds no /api/book here, and says nothing of it.
// The education shelf (task 14): /learn, The Account Rhythm's cover, its lesson 2 open, its end, its one page, and /learn/archive.
//   node scripts/visitor-still.mjs [home|home-stop|book|start|start-meet|start-saved|learn|course|course-late|course-end|course-card|archive]   (needs Edge or Chrome installed)
// The minute (section 14's "Done means": "From landing to their own stacked total in under a minute"), timed in a real
// browser: the home page opened cold, "See my numbers →" pressed, Henderson Supply's invented export dropped on /start,
// and the clock stopped when the stacked total shows. The pages are served as they are, compressed as Vercel sends them.
//   node scripts/visitor-still.mjs start-timed [--phone] [--runs=3]
//     --phone  a mid-range phone on 4G, emulated: DevTools' "Slow 4G" (1.6 Mbps down, 750 kbps up, 150 ms round
//              trip), the CPU slowed 4 times, and a 390 by 844 screen
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".csv": "text/csv", ".svg": "image/svg+xml", ".png": "image/png" };
const FILE = "/scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv";
const drop = (input) => `const text = await (await fetch(${JSON.stringify(FILE)})).text();
const dt = new DataTransfer(); dt.items.add(new File([text], "invoices.csv", { type: "text/csv" }));
const input = document.querySelector(${JSON.stringify(input)}); input.files = dt.files; input.dispatchEvent(new Event("change"));`;

/** The pages, and what the visitor does on each. */
export const PAGES = {
  home: { file: "index.html", visitor: "" },
  "home-stop": { file: "index.html", visitor: `setTimeout(() => document.querySelector('[data-stop="Acme Foods"]').click(), 800);
setTimeout(() => document.getElementById("tree").scrollIntoView(), 2500);` },
  book: { file: "book.html", visitor: `${drop("#bk-file")}
setTimeout(() => [...document.querySelectorAll(".au-stone")].at(-1)?.dispatchEvent(new MouseEvent("click", { bubbles: true })), 300);` },
  start: { file: "start.html", visitor: drop("#drop-file") },
  // /start opened by a Meet's own link: the first screen, with "Pay $1,000 and start" before any file
  "start-meet": { file: "start.html", visitor: "", search: "meet=a-meets-own-link" },
  // /start back from the card page, a distributor's card saved: the one button to the owner app's setup
  // back from Stripe in the browser that opened the card page: it kept the session when it left (assets/start.js)
  "start-saved": { file: "start.html", visitor: "", search: "session_id=cs_test_a_still_of_the_card_saved_screen",
    kept: { hubricon_start_session: { id: "cs_test_a_still_of_the_card_saved_screen", at: 0, route: "tree" } } },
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
  { page: "start-meet", name: "desktop", width: 1440, height: 1500 },
  { page: "start-meet", name: "phone", width: 390, height: 2100 },
  { page: "start-saved", name: "desktop", width: 1440, height: 1020 },
  { page: "start-saved", name: "phone", width: 390, height: 1500 },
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

/**
 * The repo on a local port. `plain`: every page as it is, with no visitor's lines added, "/" as the home page and
 * "/start" as start.html, as Vercel serves them, and every answer gzipped when the browser asks, as Vercel sends it.
 */
export function serve({ plain = false } = {}) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    const p = decodeURIComponent(url.pathname);
    if (plain) {
      const file = path.join(root, p === "/" ? "index.html" : path.extname(p) ? p : `${p}.html`);
      if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404); return res.end(); }
      let body = await readFile(file);
      const head = { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-store" };
      if (/\bgzip\b/.test(req.headers["accept-encoding"] ?? "")) { body = gzipSync(body); head["content-encoding"] = "gzip"; }
      res.writeHead(200, head);
      return res.end(body);
    }
    // the card page's answer for the "start-saved" still: a distributor's card saved and the first $1,000 charged
    if (p === "/api/checkout-session") {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ status: "paid", email: "owner@hendersonsupply.example", platform: "any", route: "tree", charged: true, waiting: true,
        // the still is the Meet's: the sitting was given, and the page keeps it for the owner app (this one opens nothing)
        sitting: "a-still-of-the-card-saved-screen-carries-no-sitting-that-opens-anything" }));
    }
    const pg = PAGES[p.replace(/^\/|\.html$/g, "")];
    if (pg) {
      // headless Chrome keeps a window at least ~500px wide, so a phone shot pins the page to its width
      const w = Number(url.searchParams.get("w"));
      // a lesson opens from the address's "#", before the page's first script reads it
      const lesson = pg.hash ? `<script>history.replaceState(null, "", "#${pg.hash}");</script>`
        // a page opened with something after the "?", as a Meet's own link opens /start
        : pg.search ? `<script>history.replaceState(null, "", "?${pg.search}");${Object.entries(pg.kept ?? {}).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(JSON.stringify(v))});`).join("")}</script>` : "";
      // the tree's pulse at rest (task 16a) is held where it is drawn, off its path, so every still is the same picture
      const still = `<style>.tp-rise path, .ow-pulse::after { animation: none !important; }</style>`;
      const pin = still + (w ? `<style>html, body { width: ${w}px; overflow-x: hidden; }\n${await narrowRules(w)}</style>` : "");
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

/** A page in a headless browser, over the DevTools protocol: send a command, wait for an event. */
export function devtools(url) {
  const ws = new WebSocket(url);
  let next = 0;
  const waiting = new Map(), listeners = new Set();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) {
      const { ok, no } = waiting.get(m.id);
      waiting.delete(m.id);
      return m.error ? no(new Error(`${m.error.message}`)) : ok(m.result);
    }
    for (const l of [...listeners]) l(m);
  };
  return {
    open: new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; }),
    send: (method, params = {}) => new Promise((ok, no) => { const id = ++next; waiting.set(id, { ok, no }); ws.send(JSON.stringify({ id, method, params })); }),
    once: (method) => new Promise((ok) => { const l = (m) => { if (m.method === method) { listeners.delete(l); ok(m.params); } }; listeners.add(l); }),
    close: () => ws.close(),
  };
}

/** What the page runs once /start is ready: the visitor's file dropped, and the clock read when the total shows. */
const DROP_AND_TIME = `(async () => {
  // the visitor's file is on their own device: it is fetched here before the clock starts
  const text = await (await fetch(${JSON.stringify(FILE)})).text();
  const dt = new DataTransfer(); dt.items.add(new File([text], "invoices.csv", { type: "text/csv" }));
  const $ = (id) => document.getElementById(id);
  const until = (done, t, cap = 60000) => new Promise((ok) => { const tick = () => (done() ? ok(performance.now() - t) : performance.now() - t > cap ? ok(null) : setTimeout(tick, 4)); tick(); });
  const t = performance.now();
  $("drop-file").files = dt.files;
  $("drop-file").dispatchEvent(new Event("change"));
  const total = await until(() => !$("found").hidden && $("found-total").textContent !== "", t);
  const tree = await until(() => !$("found-tree").closest("figure").hidden, t);
  return { total, tree, says: $("found-total").textContent };
})()`;

/** One cold visit, timed: a fresh browser profile, the home page, the main button, the drop, the total. */
async function timedVisit(exe, base, { phone = false } = {}) {
  const profile = mkdtempSync(path.join(os.tmpdir(), "hubricon-minute-"));
  const chrome = spawn(exe, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--remote-debugging-port=0",
    `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  try {
    const browserWs = await new Promise((ok, no) => {
      let err = "";
      chrome.stderr.on("data", (d) => { err += d; const m = err.match(/DevTools listening on (ws:\/\/\S+)/); if (m) ok(m[1]); });
      chrome.on("exit", () => no(new Error(`the browser stopped: ${err.slice(0, 300)}`)));
    });
    const port = new URL(browserWs).port;
    const pageWs = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page").webSocketDebuggerUrl;
    const page = devtools(pageWs);
    await page.open;
    for (const m of ["Page.enable", "Runtime.enable", "Network.enable"]) await page.send(m);
    await page.send("Network.setCacheDisabled", { cacheDisabled: true });
    if (phone) {
      await page.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
      await page.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
    }
    const t0 = performance.now();
    const home = page.once("Page.loadEventFired");
    await page.send("Page.navigate", { url: `${base}/` });
    await home;
    const landed = performance.now() - t0;
    // "See my numbers →", pressed the moment the home page has loaded; /start is ready when its script has run
    const ready = page.once("Page.domContentEventFired");
    await page.send("Runtime.evaluate", { expression: `document.querySelector('a[data-cta="hero"][href="/start"]').click()` });
    await ready;
    const started = performance.now() - t0;
    const r = (await page.send("Runtime.evaluate", { expression: DROP_AND_TIME, awaitPromise: true, returnByValue: true })).result.value;
    page.close();
    const b = devtools(browserWs);
    await b.open;
    await b.send("Browser.close").catch(() => {});
    b.close();
    if (r.total == null) throw new Error("the stacked total never showed");
    return { landed, started, dropToTotal: r.total, dropToTree: r.tree, total: started + r.total, says: r.says };
  } finally {
    chrome.kill();
    await new Promise((ok) => setTimeout(ok, 300));
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch {}
  }
}

/** The minute, timed `runs` times: each visit's seconds, and the middle one. */
export async function timeTheMinute({ phone = false, runs = 3 } = {}) {
  const exe = browser();
  if (!exe) throw new Error("visitor-still: no Chrome or Edge found.");
  const server = await serve({ plain: true });
  const base = `http://127.0.0.1:${server.address().port}`;
  const visits = [];
  try {
    for (let i = 0; i < runs; i++) visits.push(await timedVisit(exe, base, { phone }));
  } finally { server.close(); }
  const s = (ms) => (ms / 1000).toFixed(2);
  for (const [i, v] of visits.entries()) {
    console.log(`visit ${i + 1}: landed ${s(v.landed)} s · /start ready ${s(v.started)} s · drop to total ${s(v.dropToTotal)} s (tree ${s(v.dropToTree)} s) · landing to total ${s(v.total)} s · ${v.says}`);
  }
  const mid = [...visits].sort((a, b) => a.total - b.total)[Math.floor(visits.length / 2)];
  console.log(`${phone ? "a mid-range phone on 4G, emulated" : "this machine, unthrottled"}: landing to their stacked total in ${s(mid.total)} s (the middle of ${visits.length} cold visits)`);
  return { visits, middle: mid };
}

export function browser() {
  const tries = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"];
  return tries.find((p) => existsSync(p)) ?? null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] === "start-timed") {
  const runs = Number(process.argv.find((a) => a.startsWith("--runs="))?.slice(7)) || 3;
  await timeTheMinute({ phone: process.argv.includes("--phone"), runs });
} else if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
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
