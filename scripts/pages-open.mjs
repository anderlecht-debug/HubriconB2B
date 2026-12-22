#!/usr/bin/env node
// Every served page that has a script of its own, opened in a real browser on this machine, with what its scripts
// complain of. The stills (scripts/owner-still.mjs, scripts/admin-still.mjs) draw a page's HTML without loading its
// script, so a script no browser can load leaves them unchanged and the page blank: on 2026-12-04 hubricon.com/app
// and the older founder page both opened to nothing, because each reached a server module that imports node:crypto.
// scripts/browser-graph.test.mjs holds the cause in CI; this is the look itself.
//
//   node scripts/pages-open.mjs               every page with a module script
//   node scripts/pages-open.mjs app admin     those pages only
//
// The repo is served on a local port for the length of the run; the routes under /api are not there, so a page says
// what it says to a visitor it knows nothing about (the app and the private page show their sign-in). It exits 1 when a
// page's script did not load or threw as it started.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { browser, devtools, serve } from "./visitor-still.mjs";
import { entries, pages } from "./browser-graph.mjs";

const asked = process.argv.slice(2).map((p) => p.replace(/\.html$/, ""));
const list = asked.length ? asked : pages().filter((p) => entries(p).length).map((p) => p.replace(/\.html$/, ""));
const exe = browser();
if (!exe) { console.error("pages-open: no Chrome or Edge found."); process.exit(1); }
const server = await serve({ plain: true });
const base = `http://127.0.0.1:${server.address().port}`;
const profile = mkdtempSync(path.join(os.tmpdir(), "hubricon-open-"));
const chrome = spawn(exe, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
let failed = 0;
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
  let said = [];
  const listen = (method, pick) => { (async () => { for (;;) said.push(pick(await page.once(method))); })(); };
  listen("Runtime.exceptionThrown", (p) => `threw: ${(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text ?? "").split("\n")[0]}`);
  listen("Log.entryAdded", (p) => `${p.entry.level}: ${p.entry.text}${p.entry.url ? ` (${p.entry.url.replace(base, "")})` : ""}`);
  for (const p of list) {
    said = [];
    const loaded = page.once("Page.loadEventFired");
    await page.send("Page.navigate", { url: `${base}/${p}` });
    await loaded;
    await new Promise((ok) => setTimeout(ok, 1200));
    const shows = (await page.send("Runtime.evaluate", { expression: `document.body.innerText.replace(/\\s+/g, " ").trim().slice(0, 90)`, returnByValue: true })).result.value;
    // a module the browser could not fetch or parse, or a script that threw as it started; a route under /api that
    // is not served here is not the page's fault
    const bad = said.filter((e) => /^threw:|node:|CORS|module script|SyntaxError|does not provide an export/.test(e) || (/Failed to load resource/.test(e) && /\.m?js\)/.test(e)));
    if (bad.length || !shows) failed++;
    console.log(`${bad.length || !shows ? "NOT " : "ok  "} /${p}: ${shows ? `"${shows}"` : "nothing on the page"}${bad.map((b) => `\n       ${b}`).join("")}`);
  }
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
console.log(failed ? `${failed} of ${list.length} pages did not open as they should.` : `${list.length} pages opened, each with its script running.`);
process.exit(failed ? 1 : 0);
