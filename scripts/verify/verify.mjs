#!/usr/bin/env node
/**
 * Drives the real site, booking, demo and signed-in app in a browser on this machine, the way a visitor, a rep and an
 * owner use them, and keeps the pictures and the verdict. Nothing is sent and production is never touched.
 *
 *   npm run verify -- doctor              is this machine ready: Chrome, the site, the app
 *   npm run verify -- list                every journey and what it proves
 *   npm run verify                        every journey; the public pages and booking at phone width too
 *   npm run verify -- demo                one surface: site, book, demo, app or admin
 *   npm run verify -- app/kept-list site/page-argo --width desktop   named journeys, one width
 *   npm run verify -- --json              the verdict as JSON on stdout
 *
 * Exit 0 when every check held, 1 when one failed, 2 when it could not run. Evidence is in .cache/verify/<run>/ (out
 * of git): a picture at each step and result.json. Journeys: scripts/verify/journeys.mjs. The guide for agents:
 * .claude/skills/verify-hubricon/SKILL.md.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JOURNEYS, WIDTHS, widthsOf } from "./journeys.mjs";
import { appWorld, root, siteWorld } from "./world.mjs";
import { teamsWorld } from "../trial/teams.mjs";
import { AMOUNTS } from "../../lib/order_amounts.js";
import { FONTS, HELD, flaws } from "./look.mjs";

export const CHROMES = ["/opt/pw-browsers/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"];

function playwright() {
  const require = createRequire(import.meta.url);
  for (const name of ["playwright", "playwright-core", "/opt/node-tools/node_modules/playwright"]) { try { return require(name); } catch { /* the next place */ } }
  throw new Error("Playwright is not on this machine. Run: npm install --no-save playwright-core");
}

/** No name but this machine's is ever looked up. A request the page makes is stopped below, but one that follows a redirect is not seen there. */
export const ONLY_HERE = "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1 , EXCLUDE localhost";

/** Chrome as this machine has it. args: more switches for it. lookups: names are looked up as anywhere, for a test that counts them (built_frame.mjs). */
// what a driven Chrome is told and an owner's isn't: never to slow a page or a frame nobody sees. slows: true leaves it as an owner has it
const SLOWS = ["--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"];
export async function openBrowser({ args = [], lookups = false, slows = false } = {}) {
  const { chromium } = playwright(), found = CHROMES.find(existsSync);
  return chromium.launch({ ...(found ? { executablePath: found } : {}), ...(slows ? { ignoreDefaultArgs: SLOWS } : {}), args: [...(lookups ? [] : [ONLY_HERE]), ...args, ...(process.getuid?.() === 0 ? ["--no-sandbox"] : [])] });
}

/** The journeys these names mean: a surface, or surface/name. Throws on a name that means none. */
export function pick(names, journeys = JOURNEYS) {
  if (!names.length) return journeys;
  return [...new Set(names.flatMap((n) => {
    const hit = journeys.filter((j) => j.surface === n || `${j.surface}/${j.name}` === n);
    if (!hit.length) throw new Error(`No journey called "${n}". Run: npm run verify -- list`);
    return hit;
  }))];
}

async function runOne(browser, journey, widthName, out) {
  const size = WIDTHS[widthName], phone = widthName === "phone", id = `${journey.surface}-${journey.name}-${widthName}`;
  const checks = [], pictures = [], looks = [];
  const check = (what, ok, saw = "") => { checks.push({ what, ok: Boolean(ok), ...(ok ? {} : { saw: String(saw ?? "").slice(0, 300) }) }); };
  const began = Date.now();
  let world, context;
  try {
    world = journey.surface === "app" ? await appWorld(journey.world) : journey.surface === "admin" || journey.shared ? await teamsWorld(journey.world) : await siteWorld();
    context = await browser.newContext({ viewport: size, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1, timezoneId: "America/Chicago", serviceWorkers: "block" });
    context.setDefaultTimeout(20000);   // long enough for a machine that is also running the tests
    const trouble = new Set(), far = [], allowed = (t) => (journey.allow ?? []).some((re) => re.test(t));
    const note = (t) => { if (!allowed(t)) trouble.add(t); };
    // only this machine is reached: a font or a script from anywhere else is left out, and a page must stand without it
    await context.route((u) => u.origin !== world.url && /^https?:$/.test(u.protocol), (r) => r.abort());
    // the faces every page asks for are answered from this folder, so a picture is drawn as an owner sees it
    await context.route((u) => u.origin === "https://fonts.googleapis.com", (r) => r.fulfill({ contentType: "text/css", headers: { "access-control-allow-origin": "*" }, body: FONTS.css }));
    await context.route((u) => u.origin === "https://fonts.gstatic.com", (r) => r.fulfill({ contentType: "font/woff2", headers: { "access-control-allow-origin": "*" }, body: FONTS.face(new URL(r.request().url()).pathname.slice(1)) }));
    context.on("page", (p) => {
      p.on("pageerror", (e) => note(`uncaught: ${e.message}`));
      p.on("console", (m) => { if (m.type() === "error" && !/ERR_FAILED/.test(m.text())) note(`console: ${m.text()} ${m.location().url ?? ""}`); });
      p.on("response", (r) => { if (!r.url().startsWith(world.url)) far.push(r.serverAddr().then((a) => { if (a && a.ipAddress !== "127.0.0.1") note(`reached ${a.ipAddress} for ${r.url().slice(0, 120)}`); }, () => {})); });
      p.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(world.url)) { const line = `${r.status()} ${r.url().slice(world.url.length)}`; if (allowed(line)) return; note(line);
        // a reply the page never read is never finished, so it is not waited for long
        far.push(Promise.race([r.text().then((t) => note(`it was asked ${String(r.request().postData() ?? "").slice(0, 160)} and said ${t.slice(0, 200)}`), () => {}), new Promise((done) => setTimeout(done, 2000))])); } });
    });
    const page = await context.newPage();
    const pathOf = async (name) => { const f = path.join(out, `${id}-${name}.png`); pictures.push(path.relative(root, f)); return f; };
    // a panel that slides in is measured where it lands; what moves for ever is not waited for
    // the page as it is read: its own letters in, and nothing still moving
    const settled = () => page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => r())))).then(() => page.evaluate(() => Promise.race([new Promise((r) => setTimeout(r, 1500)),
      Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => {})))]).then(() => {})));
    const layout = async (name) => {
      await settled();
      const l = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        broken: [...document.images].filter((i) => i.complete && !i.naturalWidth && i.currentSrc.startsWith(location.origin)).map((i) => i.currentSrc) }));
      if (l.over > 1) check(`${name} is no wider than the screen`, false, `${l.over}px too wide`);
      if (l.broken.length) check(`${name} has no broken picture`, false, l.broken.join(", "));
      if (journey.surface === "app" && !phone) {
        const seen = (await flaws(page)).map((f) => ({ at: name, ...f })), held = seen.filter((f) => HELD.has(f.rule));
        if (process.argv.includes("--look")) looks.push(...seen);
        if (held.length) check(`${name} has no words cut, crowded or drawn over others, and its buttons are level`, false, held.slice(0, 4).map((f) => `${f.rule}: "${f.text}" ${f.more}`).join("; "));
      }
    };
    const shot = async (name, opts = {}) => { await layout(name); await page.screenshot({ path: await pathOf(name), ...opts }); };
    shot.path = pathOf;
    try { await journey.go({ page, url: world.url, world, shot, check, phone, context }); }
    catch (err) { check("the journey can be finished", false, String(err.message).split("\n").slice(0, 3).join(" ")); await page.screenshot({ path: await pathOf("stopped") }).catch(() => {}); }
    await Promise.all(far);
    check("nothing broke behind it", trouble.size === 0, [...trouble].join(" | "));
  } finally { await context?.close(); await world?.close(); }
  return { id: `${journey.surface}/${journey.name}`, width: widthName, says: journey.says, pass: checks.every((c) => c.ok), seconds: Math.round((Date.now() - began) / 100) / 10, checks, pictures, ...(looks.length ? { looks } : {}) };
}

/** Runs journeys a few at a time, each in its own world, so none can see what another did. */
export async function run(journeys, { widths = Object.keys(WIDTHS), out, workers = 3, onResult = () => {} }) {
  mkdirSync(out, { recursive: true });
  const browser = await openBrowser(), results = [], was = AMOUNTS.on;
  try {
    // the app as it ships, then the journeys of the amounts to order (amounts: true), which are off until Hagen says (lib/order_amounts.js)
    for (const on of [false, true]) {
      AMOUNTS.on = on;
      const queue = journeys.filter((j) => Boolean(j.amounts) === on).flatMap((j) => widths.filter((w) => widthsOf(j).includes(w)).map((w) => [j, w]));
      await Promise.all(Array.from({ length: workers }, async () => {
        for (let next = queue.shift(); next; next = queue.shift()) { const r = await runOne(browser, ...next, out); results.push(r); onResult(r); }
      }));
    }
  } finally { AMOUNTS.on = was; await browser.close(); }
  results.sort((a, b) => a.id.localeCompare(b.id) || a.width.localeCompare(b.width));
  writeFileSync(path.join(out, "result.json"), `${JSON.stringify({ pass: results.every((r) => r.pass), results }, null, 2)}\n`);
  return results;
}

async function doctor() {
  const lines = [];
  const step = async (what, f) => { try { lines.push([true, `${what}: ${await f()}`]); } catch (e) { lines.push([false, `${what}: ${e.message}`]); } };
  await step("Chrome", async () => { const b = await openBrowser(); const v = b.version(); await b.close(); return v; });
  await step("the site", async () => { const w = await siteWorld(); const r = await fetch(w.url); await w.close(); if (r.status !== 200) throw new Error(`answered ${r.status}`); return "opens"; });
  await step("the app", async () => { const w = await appWorld(); const r = await fetch(w.url); await w.close(); if (r.status !== 200) throw new Error(`answered ${r.status}`); return "opens"; });
  for (const [ok, t] of lines) console.log(`${ok ? "ok  " : "FAIL"} ${t}`);
  return lines.every(([ok]) => ok) ? 0 : 2;
}

async function main(args) {
  const names = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--width" && args[i - 1] !== "--out");
  const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
  if (args.includes("--help")) { console.log("npm run verify -- [doctor | list | site | book | demo | app | admin | <surface>/<journey> ...] [--width desktop|phone] [--out <folder>] [--look] [--json]"); return 0; }
  if (names[0] === "doctor") return doctor();
  if (names[0] === "list") { for (const j of JOURNEYS) console.log(`${`${j.surface}/${j.name}`.padEnd(26)} ${j.says}`); return 0; }
  const width = opt("--width");
  if (width && !WIDTHS[width]) throw new Error(`No width called "${width}". One of: ${Object.keys(WIDTHS).join(", ")}`);
  const json = args.includes("--json"), out = path.resolve(root, opt("--out") ?? path.join(".cache", "verify", new Date().toISOString().replace(/[:.]/g, "-")));
  const results = await run(pick(names), { widths: width ? [width] : undefined, out, onResult: (r) => {
    if (json) return;
    console.log(`${r.pass ? "PASS" : "FAIL"} ${r.id} at ${r.width} (${r.checks.length} checks, ${r.seconds} s)`);
    for (const c of r.checks.filter((x) => !x.ok)) console.log(`     ${c.what}: ${c.saw}`);
  } });
  if (!results.length) throw new Error("Nothing ran: that journey does not run at that width.");
  if (json) console.log(JSON.stringify({ pass: results.every((r) => r.pass), out, results }, null, 2));
  else console.log(`${results.filter((r) => r.pass).length} of ${results.length} passed. Pictures and result.json: ${path.relative(root, out)}`);
  return results.every((r) => r.pass) ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main(process.argv.slice(2)).then((code) => process.exit(code), (err) => { console.error(err.message); process.exit(2); });
