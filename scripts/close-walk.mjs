#!/usr/bin/env node
// The real close, walked in a real browser on this machine (docs/manual/DEMO.md section 5), on invented files:
//
//   1. /start: Henderson Supply's invented invoice export is dropped, and read in the browser
//   2. "Pay $1,000 and start" -> the card page -> back on /start: "You're in. Let's build your ordering pages."
//   3. the line under the button names the export that goes with them
//   4. "Set up Hubris" -> /app opens straight into setup, with no sign-in, and 01 Your sales is already read
//   5. the bank panel and the rules left for later, "Turn on your ordering page →": Today, with their tree
//
// What is real: the three pages and their scripts as they are served, and the three routes they talk to
// (lib/checkout_routes.js, lib/owner_route.js) with everything those call. What is not: Stripe (lib/checkout_fakes.mjs
// answers as Stripe does once a card is saved, and its card page is skipped: the browser is sent straight back),
// the database and the store (kept in memory), and the clock the server reads (the fixtures' own day). Nothing
// leaves this machine: the repo is served on a local port for the length of the walk.
//
//   node scripts/close-walk.mjs            every step checked, three stills into docs/review/
//   node scripts/close-walk.mjs --no-stills
//
// It exits 1 when any step is not what the walkthrough says.
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { browser, devtools } from "./visitor-still.mjs";
import { handleCheckout, handleCheckoutSession } from "../lib/checkout_routes.js";
import { handleOwner } from "../lib/owner_route.js";
import { ENV, fakeDb, fakeStripe, paidSession } from "../lib/checkout_fakes.mjs";
import { memoryStore } from "../lib/agent_store.js";
import { importInvoices } from "../lib/importer.js";
import { readSitting } from "../lib/sitting.js";
import { SlidingWindow } from "../lib/ratelimit.js";
import { KEPT } from "../lib/carry.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".csv": "text/csv", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
const FILE = "/scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv";
const SESSION = "cs_test_abc12345";   // the id lib/checkout_fakes.mjs gives every card page it opens
const golden = JSON.parse(await readFile(path.join(root, "scripts/fixtures/henderson/golden.json"), "utf8"));
const NOW = new Date(`${golden.fixed_day}T15:00:00Z`);   // the fixtures' own day, 9 in the morning in Texas

/** The repo and its three routes on a local port. `seen` lists every request to /api, in order. */
function serve() {
  const seen = [];
  const db = fakeDb();
  const store = memoryStore();
  const open = new SlidingWindow({ limit: 1000, windowMs: 60_000 });
  let base = "";
  // the card page Stripe would show is skipped: its answer is the address Stripe sends the browser back to
  const stripe = () => fakeStripe({
    url: `${base}/start?session_id=${SESSION}`,
    sessions: { [SESSION]: paidSession({ id: SESSION, created: Math.floor(NOW.getTime() / 1000) - 360,
      customer_details: { email: "pat@otherfoods.example", name: "Pat Example" },
      metadata: { hubricon_plan: "self_serve", hubricon_route: "tree", hubricon_platform: "any" } }) },
  });
  const routes = {
    "/api/checkout": (request) => handleCheckout(request, { env: ENV, makeStripe: stripe, limiter: open }),
    "/api/checkout-session": (request) => handleCheckoutSession(request, { env: ENV, makeStripe: stripe, makeDb: () => db, limiter: open, now: () => NOW }),
    "/api/owner": (request) => handleOwner(request, { env: ENV, db, makeStore: () => store, now: () => NOW }),
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, base);
    const p = decodeURIComponent(url.pathname);
    if (p.startsWith("/api/")) {
      const body = await new Promise((ok) => { let b = ""; req.on("data", (c) => { b += c; }); req.on("end", () => ok(b)); });
      let said = null;
      try { said = body ? JSON.parse(body) : null; } catch { /* not JSON */ }
      const entry = { method: req.method, path: p, search: url.search, auth: (req.headers.authorization ?? "").split(" ")[0] || null, keys: said && typeof said === "object" ? Object.keys(said) : [], file: said?.file ?? null };
      seen.push(entry);
      if (!routes[p]) { entry.status = 404; res.writeHead(404, { "content-type": "application/json" }); return res.end("{}"); }
      const headers = {};
      for (const k of ["content-type", "authorization", "accept"]) if (req.headers[k]) headers[k] = req.headers[k];
      const answer = await routes[p](new Request(url, { method: req.method, headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : body }));
      entry.status = answer.status;
      res.writeHead(answer.status, Object.fromEntries(answer.headers));
      return res.end(Buffer.from(await answer.arrayBuffer()));
    }
    // every page as it is, "/start" as start.html and "/app" as app.html, as Vercel serves them
    const file = path.join(root, p === "/" ? "index.html" : path.extname(p) ? p : `${p}.html`);
    if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(await readFile(file));
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => { base = `http://127.0.0.1:${server.address().port}`; ok({ server, base, seen, db, store }); }));
}

const checks = [];
const check = (ok, what, detail = "") => { checks.push(Boolean(ok)); console.log(`${ok ? "ok  " : "NOT "} ${what}${detail ? `: ${detail}` : ""}`); return Boolean(ok); };

async function walk({ stills = true } = {}) {
  const exe = browser();
  if (!exe) throw new Error("close-walk: no Chrome or Edge found.");
  const { server, base, seen, db, store } = await serve();
  const profile = mkdtempSync(path.join(os.tmpdir(), "hubricon-close-"));
  const chrome = spawn(exe, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--remote-debugging-port=0",
    `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const out = path.join(root, "docs", "review");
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
    for (const m of ["Page.enable", "Runtime.enable", "Log.enable"]) await page.send(m);
    // what the pages themselves complain of (a script that threw, a file that did not load), read when a step stops
    const errors = [];
    const listen = (method, pick) => { (async () => { for (;;) errors.push(pick(await page.once(method))); })(); };
    listen("Runtime.exceptionThrown", (p) => p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text ?? "a script threw");
    listen("Log.entryAdded", (p) => `${p.entry.level}: ${p.entry.text}${p.entry.url ? ` (${p.entry.url})` : ""}`);
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1020, deviceScaleFactor: 1, mobile: false });
    const run = async (expression) => {
      const r = await page.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(`in the page: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
      return r.result.value;
    };
    const until = async (expression, what, cap = 20000) => {
      const t = Date.now();
      for (;;) {
        const v = await run(expression).catch(() => null);   // a page that is still loading has no answer
        if (v) return v;
        if (Date.now() - t > cap) {
          // what the page shows and what it asked for, so the step that stopped can be read
          const at = await run(`location.pathname + " | " + document.body.innerText.replace(/\\s+/g, " ").slice(0, 300)`).catch(() => "(the page gave no answer)");
          const asked = seen.slice(-6).map((r) => `${r.method} ${r.path}${r.search} ${r.auth ?? "-"} ${r.status ?? "?"}`).join("; ");
          throw new Error(`waited ${cap / 1000} s for ${what}. The page: ${at}. Its last requests: ${asked}. Its complaints: ${errors.slice(-5).join(" | ") || "none"}`);
        }
        await new Promise((ok) => setTimeout(ok, 50));
      }
    };
    const still = async (name) => {
      if (!stills) return;
      mkdirSync(out, { recursive: true });
      const { data } = await page.send("Page.captureScreenshot", { format: "png" });
      await writeFile(path.join(out, `${name}.png`), Buffer.from(data, "base64"));
      console.log(`     still: docs/review/${name}.png`);
    };
    const shown = (id) => `(() => { const e = document.getElementById(${JSON.stringify(id)}); return Boolean(e) && !e.hidden; })()`;
    const kept = (key) => `new Promise((ok) => { const o = indexedDB.open(${JSON.stringify(KEPT.name)}, ${KEPT.version}); o.onupgradeneeded = () => o.result.createObjectStore(${JSON.stringify(KEPT.store)});
      o.onsuccess = () => { const r = o.result.transaction(${JSON.stringify(KEPT.store)}, "readonly").objectStore(${JSON.stringify(KEPT.store)}).get(${JSON.stringify(key)}); r.onsuccess = () => ok(r.result ? { name: r.result.name ?? null, lines: r.result.lines ?? null, has: true } : { has: false }); r.onerror = () => ok({ has: false }); };
      o.onerror = () => ok({ has: false }); })`;

    // ── 1. /start: the export dropped, read in the browser ──
    const text = await readFile(path.join(root, FILE), "utf8");
    const rows = importInvoices(text).rows;
    const loaded = page.once("Page.loadEventFired");
    await page.send("Page.navigate", { url: `${base}/start` });
    await loaded;
    await until(shown("arrive"), "/start's first screen");
    await run(`(async () => { const text = await (await fetch(${JSON.stringify(FILE)})).text();
      const dt = new DataTransfer(); dt.items.add(new File([text], "invoices.csv", { type: "text/csv" }));
      const input = document.getElementById("drop-file"); input.files = dt.files; input.dispatchEvent(new Event("change")); return true; })()`);
    await until(`${shown("found")} && document.getElementById("found-total").textContent !== ""`, "the invoices to be read");
    check(true, "/start read the export in the browser", await run(`document.getElementById("found-total").textContent`));
    check(seen.every((r) => !r.file && !JSON.stringify(r).includes("Joe's Diner")), "no row of the file has left the browser before the card");

    // ── 2. "Pay $1,000 and start" -> the card page -> back on /start ──
    const back = page.once("Page.loadEventFired");
    await run(`document.getElementById("found-card").click()`);
    await back;
    await until(shown("paid-tree"), "the card-saved screen");
    const saved = await run(`({ head: document.getElementById("paid-head").textContent, line: document.getElementById("paid-line-1").textContent,
      carry: document.getElementById("paid-carry").hidden ? "" : document.getElementById("paid-carry").textContent, signin: !document.getElementById("paid-app-line").hidden,
      href: document.getElementById("paid-app").getAttribute("href"), address: location.pathname + location.search + location.hash,
      sitting: localStorage.getItem("hubricon_sitting"), upload: !document.getElementById("paid-open").hidden })`);
    check(saved.head === "You're in. Let's build your ordering pages.", "the paid screen says so", saved.head);
    // the browser's own day, so the line is the one lib/paid.js says for some day: paid, decided by day 30, back by day 75
    check(/^\$1,000 paid on [A-Z][a-z]+ \d{1,2}, \d{4}\. What Hubris sends out by [A-Z][a-z]+ \d{1,2}, \d{4} decides your first month: if it doesn't make you \$1,000, your \$1,000 comes back, by [A-Z][a-z]+ \d{1,2}, \d{4} at the latest\.$/.test(saved.line ?? ""),
      "$1,000 paid, back in full if the first 30 days' moves don't prove $1,000 (the founder, 2026-12-06), with its dates", saved.line);
    const made = db.store.clients ?? [];
    const client = made[0];
    check(made.length === 1 && client?.status === "pending" && client?.plan === "self_serve", "the card page made one business, waiting for its first proven $1,000");
    const sat = readSitting(ENV.CHECKOUT_TOKEN_SECRET, saved.sitting, { now: NOW });
    check(sat?.clientId === client?.id, "this browser holds a sitting for that business");
    check(sat && sat.until - NOW.getTime() <= 2 * 3600 * 1000 && sat.until > NOW.getTime(), "it ends within two hours of the card page opening");
    check(saved.href === "/app" && !saved.address.includes(saved.sitting ?? "x") && saved.address === "/start", "no address carries the sitting", `${saved.address} -> ${saved.href}`);
    check(!saved.signin, "the sign-in line is hidden: setup opens at once");

    // ── 3. the line under the button names the export that goes with them ──
    const n = rows.length.toLocaleString("en-US");
    check(saved.carry === `invoices.csv goes with you: pressing the button sends its ${n} lines to your account, so step 1 is done for you.`, "the line under the button says what pressing it sends", saved.carry || "(no line)");
    const before = await run(kept(KEPT.carry));
    check(before.has && before.lines === rows.length, "the export is kept in this browser as one record", `${before.lines} lines`);
    check(!(await run(kept(KEPT.reading))).has, "in place of the reading it came from");
    check(seen.every((r) => !r.file), "and still nothing of it has been sent");
    await still("close-walk-1-card-saved");

    // ── 4. "Set up Hubris" -> /app, straight into setup, 01 Your sales already read ──
    const app = page.once("Page.loadEventFired");
    await run(`document.getElementById("paid-app").click()`);
    await app;
    await until(`Boolean(document.querySelector('[data-panel="sales"]'))`, "setup");
    check(await run(`location.pathname`) === "/app" && !(await run(`Boolean(document.querySelector("#signin:not([hidden]) input[type=email]"))`)), "setup opened with no sign-in");
    await until(`/LINES READ/.test(document.querySelector("[data-count]")?.textContent ?? "")`, "the carried export to be read");
    const told = await run(`({ said: document.querySelector("[data-said]")?.textContent ?? "", count: document.querySelector("[data-count]")?.textContent ?? "", welcome: document.body.innerText.match(/Welcome, [^\\n]*/)?.[0] ?? "" })`);
    check(told.said === `I read ${n} lines of your invoices.`, "01 Your sales is read without the file being dropped again", told.said);
    const files = seen.filter((r) => r.file);
    check(files.length === 1 && files[0].path === "/api/owner" && files[0].auth === "Sitting" && files[0].status === 200, "sent once, to the owner's own route, as the sitting", files.map((f) => `${f.method} ${f.path} ${f.auth} ${f.status}`).join(", "));
    check(isDeepStrictEqual(store.inputsOf[client.id]?.invoices?.rows, rows), "what Hubris keeps is the file's own rows, to the field and the line", `${store.inputsOf[client.id]?.invoices?.rows?.length ?? 0} rows`);
    check(Object.keys(store.inputsOf).length === 1, "for that business and no other");
    await until(`(${kept(KEPT.carry)}).then((r) => !r.has)`, "the record to be deleted");
    check(true, "the record is deleted from the browser once the server has answered");
    await still("close-walk-2-setup");

    // ── 5. the bank panel and the rules left for later, "Turn on your ordering page →" ──
    for (const key of ["bank", "rules"]) {
      await until(`Boolean(document.querySelector('[data-skip="${key}"]'))`, `the ${key} panel's "later"`);
      await run(`document.querySelector('[data-skip="${key}"]').click()`);
      await until(`!document.querySelector('[data-skip="${key}"]')`, `the ${key} panel to be left`);
    }
    await until(`Boolean(document.querySelector("[data-open]:not([disabled])"))`, '"Turn on your ordering page →"');
    await run(`document.querySelector("[data-open]:not([disabled])").click()`);
    await until(`document.querySelectorAll(".tp-branch[data-account]").length > 0`, "their tree");
    const tree = await run(`({ branches: document.querySelectorAll(".tp-branch[data-account]").length, title: document.title })`);
    check(tree.branches > 0, "their tree is open", `${tree.branches} accounts, "${tree.title}"`);
    check(seen.filter((r) => r.path === "/api/owner").every((r) => r.auth === "Sitting" && r.status === 200), "every step of setup went through as the sitting, with no sign-in");
    check((db.store.clients ?? []).length === 1, "and the walk made no second business");
    await new Promise((ok) => setTimeout(ok, 1500));   // the tree's first glide
    await still("close-walk-3-tree");

    page.close();
    const b = devtools(browserWs);
    await b.open;
    await b.send("Browser.close").catch(() => {});
    b.close();
  } finally {
    chrome.kill();
    server.close();
    await new Promise((ok) => setTimeout(ok, 300));
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch {}
  }
  const failed = checks.filter((c) => !c).length;
  console.log(failed ? `${failed} of ${checks.length} steps are not what the walkthrough says.` : `The close, walked: ${checks.length} of ${checks.length} steps as the walkthrough says.`);
  return failed === 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ok = await walk({ stills: !process.argv.includes("--no-stills") }).catch((err) => { console.error(`close-walk: ${err.message}`); return false; });
  process.exit(ok ? 0 : 1);
}
