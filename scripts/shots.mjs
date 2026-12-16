#!/usr/bin/env node
// Screenshots of the site's pages for a look before a merge (the overhaul of 2026-12-15, "Done means": every page
// at 1440 and 390, checked for contrast and layout). The repo is served on a local port the way Vercel serves it
// (clean URLs), each page is opened in headless Chrome over the DevTools protocol at each width, and two pictures
// are kept: the first screen as it loads ("-fold") and the whole page ("-full"). It also prints anything wider than
// the screen, so a sideways scroll is caught without looking.
//
//   node scripts/shots.mjs [--out=<dir>] [--widths=1440,390] [--js=<expression to run before the shot>] /path ...
//
// With no paths it shoots every page in scripts/build-pages.mjs PAGES. Pictures go to .cache/shots/ (out of git).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".csv": "text/csv", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json", ".xml": "application/xml", ".txt": "text/plain" };
const CHROME = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(existsSync);

/** The file a clean URL names, as Vercel resolves it: /a -> a.html, /a/ -> a/index.html. */
export function fileFor(urlPath) {
  const p = decodeURIComponent(urlPath.split("?")[0]).replace(/\/+$/, "") || "/index";
  for (const c of [p, `${p}.html`, `${p}/index.html`]) {
    const f = path.join(root, c);
    if (f.startsWith(root) && existsSync(f) && !f.endsWith("/") && path.extname(f)) return f;
  }
  return null;
}

export function serve() {
  const server = createServer(async (req, res) => {
    const f = fileFor(req.url);
    if (!f) { res.writeHead(404, { "content-type": "text/plain" }); res.end("not found"); return; }
    res.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(await readFile(f));
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok({ server, origin: `http://127.0.0.1:${server.address().port}` })));
}

/** Headless Chrome with its DevTools port open; `send` speaks the protocol to the browser or to one page's session. */
export async function chrome() {
  if (!CHROME) throw new Error("no Chrome found");
  const dir = mkdtempSync(path.join(os.tmpdir(), "hubricon-shots-"));
  const proc = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "--hide-scrollbars", "--disable-gpu", "about:blank"], { stdio: "ignore" });
  let port = null;
  for (let i = 0; i < 100 && !port; i++) {
    await new Promise((r) => setTimeout(r, 100));
    try { port = readFileSync(path.join(dir, "DevToolsActivePort"), "utf8").split("\n"); } catch { /* not up yet */ }
  }
  if (!port) { proc.kill(); throw new Error("Chrome did not open its DevTools port"); }
  const ws = new WebSocket(`ws://127.0.0.1:${port[0]}${port[1]}`);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const waiting = new Map(); const events = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && waiting.has(d.id)) { const [ok, no] = waiting.get(d.id); waiting.delete(d.id); d.error ? no(new Error(d.error.message)) : ok(d.result); }
    else if (d.method) events.push(d);
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { waiting.set(++id, [ok, no]); ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
  const close = () => { try { ws.close(); } catch { /* closed */ } proc.kill(); try { rmSync(dir, { recursive: true, force: true }); } catch { /* in use */ } };
  return { send, events, close };
}

/** One page at one width: opened, scrolled through so everything that plays has played, measured and shot. */
export async function shoot(browser, url, { width, height = width < 600 ? 844 : 900, js = "", out, name }) {
  const { send } = browser;
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);
  await S("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: width < 600 ? 2 : 1, mobile: width < 600 });
  await S("Page.enable");
  await S("Page.navigate", { url });
  const evaluate = async (expression) => (await S("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;
  await evaluate(`new Promise((r) => document.readyState === "complete" ? r() : addEventListener("load", r))`);
  await evaluate(`document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 500)))`);
  if (js) await evaluate(`(async () => { ${js} })().then(() => new Promise((r) => setTimeout(r, 400)))`);
  const png = async (file, clip) => { const { data } = await S("Page.captureScreenshot", { format: "png", captureBeyondViewport: Boolean(clip), ...(clip ? { clip } : {}) }); writeFileSync(file, Buffer.from(data, "base64")); };
  await png(path.join(out, `${name}-${width}-fold.png`));
  const facts = await evaluate(`(async () => {
    const h = document.documentElement.scrollHeight;
    for (let y = 0; y < h; y += innerHeight / 2) { scrollTo({ top: y, behavior: "instant" }); await new Promise((r) => setTimeout(r, 60)); }
    scrollTo({ top: 0, behavior: "instant" }); await new Promise((r) => setTimeout(r, 200));
    const w = document.documentElement.clientWidth;
    const wide = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > w + 1 && getComputedStyle(e).position !== "fixed" && !e.closest("[data-scrolls]"); })
      .slice(0, 6).map((e) => e.tagName.toLowerCase() + (e.className && typeof e.className === "string" ? "." + e.className.split(" ")[0] : ""));
    return { title: document.title, height: document.documentElement.scrollHeight, scrollWidth: document.documentElement.scrollWidth, clientWidth: w, wide };
  })()`);
  await png(path.join(out, `${name}-${width}-full.png`), { x: 0, y: 0, width, height: Math.min(facts.height, 9000), scale: width < 600 ? 1 : 0.6 });
  await send("Target.closeTarget", { targetId });
  return facts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
  const out = path.resolve(root, opt("out", ".cache/shots"));
  const widths = opt("widths", "1440,390").split(",").map(Number);
  const js = opt("js", "");
  let paths = args.filter((a) => a.startsWith("/"));
  if (!paths.length) {
    const { PAGES } = await import("./build-pages.mjs");
    paths = PAGES.map((p) => `/${p.file.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "")}`);
  }
  mkdirSync(out, { recursive: true });
  const { server, origin } = await serve();
  const browser = await chrome();
  let bad = 0;
  try {
    for (const p of paths) for (const width of widths) {
      const name = (p.split("?")[0].replace(/^\/|\/$/g, "").replace(/\//g, "_") || "home") + (p.includes("?") ? "_q" : "");
      const f = await shoot(browser, origin + p, { width, js, out, name });
      const over = f.scrollWidth > f.clientWidth + 1;
      if (over) bad++;
      console.log(`${p} @${width}: "${f.title}" ${f.height}px tall${over ? ` · WIDER THAN THE SCREEN by ${f.scrollWidth - f.clientWidth}px: ${f.wide.join(", ")}` : ""}`);
    }
  } finally { browser.close(); server.close(); }
  console.log(`pictures in ${out}`);
  if (bad) process.exit(1);
}
