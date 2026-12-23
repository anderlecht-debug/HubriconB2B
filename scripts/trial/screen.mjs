#!/usr/bin/env node
/**
 * The owner's Build screen, open and signed in, in a browser nobody sees: what software_check waits for when no person has the app open.
 *
 *   node scripts/trial/screen.mjs http://127.0.0.1:4267 [made=new] [--as warehouse] [--wide 1280] [--shot /path/to/screen.png] [--for 600]
 *
 * made=new opens the next piece written; made=p1 opens that one; made=all lists them. With --shot the picture is written again every two seconds,
 * so it shows the screen as it stands. It stays open for --for seconds (600), or until it is stopped. Whatever the page says went wrong is printed.
 */
import { existsSync } from "node:fs";
import { chromium } from "playwright-core";

const args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args.splice(args.indexOf(k), 2)[1] : d), as = opt("--as", ""), wide = Number(opt("--wide", 1440)), shot = opt("--shot", null), secs = Number(opt("--for", 600)), [base, at = "made=new"] = args;
if (!/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(base ?? "")) { console.error("Give it the address serve.mjs printed: http://127.0.0.1:<port>"); process.exit(2); }
const found = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/opt/pw-browsers/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
const browser = await chromium.launch(found ? { executablePath: found } : {}), page = await (await browser.newContext({ viewport: { width: wide, height: 900 } })).newPage();
page.on("pageerror", (e) => console.log(`page: ${e.message}`));
await page.goto(`${base.replace(/\/$/, "")}/${as ? `as/${as}` : ""}#business?${at}`);
console.log(`Open on ${at}${as ? `, signed in as ${as}` : ""}.`);
const until = Date.now() + secs * 1000; let stop = false;
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { stop = true; });
while (!stop && Date.now() < until) { await page.waitForTimeout(2000); if (shot) await page.screenshot({ path: shot }).catch(() => {}); }
await browser.close();
