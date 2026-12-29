// The signed-in app under the page policy it ships with (vercel.json, "/app"): everything that leaves the page or comes into it still works, and
// Chrome refuses nothing. The journeys run under the same headers and fail on any refusal; here is what none of them reaches: a real passkey made
// and used, the way to Stripe and to QuickBooks, a file read in the page, a download, and the typeface. The app
// asks for its service worker as it opens, so a refusal of that is seen too.
//   npm run verify:frame
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { appOf, listen } from "../trial/serve.mjs";
import { openBrowser } from "./verify.mjs";

let app, server, url, browser;
before(async () => { app = await appOf({ key: "ashgrove", lists: true }); ({ server, url } = await listen(app, 0)); url = url.replace(/\/$/, "").replace("127.0.0.1", "localhost");  /* a passkey is made for a name, never for a number */ browser = await openBrowser(); });
after(async () => { await browser?.close(); server?.close(); });
const shipped = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8")).headers.find((h) => h.source === "/app").headers;

/** A page of its own that writes down whatever the policy refuses. */
async function opened(path, before = async () => {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true }), p = await ctx.newPage(), refused = []; ctx.setDefaultTimeout(12000);
  await ctx.exposeFunction("__refused", (x) => refused.push(x)); await ctx.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => window.__refused(`${e.effectiveDirective} ${e.blockedURI}`)));
  await before(p, ctx); await p.goto(`${url}${path}`); return { ctx, p, refused };
}

test("a code, a passkey made, signed out, and signed in again with the passkey", async () => {
  const { ctx, p, refused } = await opened("/signed-out", async (page, c) => { const cdp = await c.newCDPSession(page); await cdp.send("WebAuthn.enable"); await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } }); });
  await p.locator("#email").waitFor(); const head = (await p.request.get(`${url}/app`)).headers(); for (const h of shipped) assert.equal(head[h.key.toLowerCase()], h.value, h.key);
  await p.fill("#email", "owner@invented.example"); await p.click("#signin-form button"); await p.locator("#code").waitFor(); await p.fill("#code", app.mails.at(-1).text.match(/\b(\d{6})\b/)[1]); await p.click("#signin-code-form button");
  await p.locator("#signin-make").click(); await p.locator("[data-sign-out]").first().waitFor({ state: "attached" });
  await p.locator("details:has([data-sign-out]) summary").first().click(); await p.locator("[data-sign-out]").first().click(); await p.locator("#signin-passkey").click();
  await p.locator("[data-sign-out]").first().waitFor({ state: "attached" }); assert.deepEqual(refused, []); await ctx.close();
});

test("the way to Stripe and to QuickBooks, a file read, a download, and the typeface", async () => {
  const plan = { fee: "$1 a month", card: "Card", next: "Nothing", can: { card: true } }, away = [];
  const { ctx, p, refused } = await opened("/", async (page, c) => {
    await c.route(/^https:\/\//, (r) => { const u = r.request().url(); away.push(u); return r.fulfill(/googleapis/.test(u) ? { contentType: "text/css", body: "@font-face{font-family:Inter;src:url(https://fonts.gstatic.com/s/x.woff2)}" } : { contentType: "text/html", body: "<p>Stood in</p>" }); });
    await c.route("**/api/owner?plan=1", (r) => r.fulfill({ json: { plan } }));
    await c.route("**/api/owner", (r) => (r.request().method() === "POST" && /"do":"card"/.test(r.request().postData() ?? "") ? r.fulfill({ json: { url: "https://billing.stripe.com/p/session/invented" } }) : r.continue()));
  });
  await p.locator("[data-sign-out]").first().waitFor({ state: "attached" }); assert.ok(away.some((u) => /fonts\.googleapis/.test(u)));
  // a download, as the app makes one: a file of its own, handed to a link
  const [down] = await Promise.all([p.waitForEvent("download"), p.evaluate(() => { const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob(["a,b"], { type: "text/csv" })), download: "list.csv" }); document.body.append(a); a.click(); })]); assert.equal(down.suggestedFilename(), "list.csv");
  // a picture of a paper, and a sheet, chosen from the disk and read in the page
  assert.equal(await p.evaluate(async () => { const { readFile } = await import("/lib/formats.js"); return (await readFile(await new Blob(["Customer,Total\nA,1\n"]).arrayBuffer())).text?.includes("Customer") ?? false; }), true);
  await p.evaluate(() => { location.hash = "#wiring"; }); const card = p.locator('[data-plan-do="card"]'); await card.waitFor({ state: "attached" });
  await card.evaluate((b) => b.click()); await p.waitForURL("https://billing.stripe.com/p/session/invented"); assert.deepEqual(refused, []);
  await p.goBack(); await p.locator("[data-sign-out]").first().waitFor({ state: "attached" }); await p.evaluate(() => { location.assign("https://appcenter.intuit.com/connect/oauth2?x=1"); }); await p.waitForURL(/appcenter\.intuit\.com/); assert.deepEqual(refused, []); await ctx.close();
});
