// The free order page a cold text points to (lib/order_sample.js, order-sample.html): hubricon.com/order/<slug>.
//   node --test lib/order_sample.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { businessOfSlug, sampleBanner, sampleDone, sampleView, slugOfPath, SAMPLE_ITEMS } from "./order_sample.js";
import { paySlug } from "./demo.js";
import { orderScreen, reviewScreen, cartLines } from "./order_page.js";

test("the slug the texts carry gives back the business's name, as the pay link's does", () => {
  for (const name of ["Modular Management Group", "Trinity Ceramic Supply", "Best Wire and Cable"]) assert.equal(businessOfSlug(paySlug(name)), name);
  assert.equal(businessOfSlug(paySlug("Best Wire & Cable")), "Best Wire and Cable");
  for (const bad of ["", "Trinity Ceramic", "a--b", "<script>", "x".repeat(61), "-a"]) assert.equal(businessOfSlug(bad), "", bad);
});

test("the path names the slug, and nothing else does", () => {
  assert.equal(slugOfPath("/order/trinity-ceramic-supply"), "trinity-ceramic-supply");
  assert.equal(slugOfPath("/order/trinity-ceramic-supply/"), "trinity-ceramic-supply");
  for (const p of ["/order", "/order/", "/order/a/b", "/pay/a"]) assert.equal(slugOfPath(p), "", p);
});

test("the page is the buyer ordering page with their name on it, and says its items are samples", () => {
  const v = sampleView("Trinity Ceramic Supply");
  const page = orderScreen(v, { items: {} });
  assert.match(page, /<h1 class="or-biz">Trinity Ceramic Supply<\/h1>/);
  for (const u of SAMPLE_ITEMS) assert.ok(page.includes(u.name), u.name);
  const band = sampleBanner("Trinity Ceramic Supply");
  assert.match(band, /AN ORDER PAGE FOR TRINITY CERAMIC SUPPLY/);
  assert.match(band, /The items on it are samples\./);
  assert.match(band, /we put your real items and prices on it/);
  assert.match(band, /href="\/start"/);
  assert.match(band, /href="\/book"/);
});

test("Confirm shows the order it made and says nothing was sent", () => {
  const v = sampleView("Trinity Ceramic Supply");
  const cart = { items: { s1: 2, s4: 1 } };
  assert.match(reviewScreen(v, cart), /Confirm order/);
  const done = sampleDone("Trinity Ceramic Supply", cartLines(v, cart).lines);
  assert.match(done, /Your best seller<\/span><span class="or-q">2</);
  assert.match(done, /This one was a sample, so nothing was sent\./);
  assert.doesNotMatch(done, /Order placed/);
});

test("a name that is not the slug's is escaped, and a page with no name still says what it is", () => {
  assert.doesNotMatch(sampleBanner("<b>x</b>"), /<b>x<\/b>/);
  assert.match(sampleBanner(""), /AN ORDER PAGE FOR YOUR BUSINESS/);
  assert.equal(sampleView("").business, "Your business");
});

test("hubricon.com/order/<slug> serves the sample page, and the page talks to no server", () => {
  const v = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.ok(v.rewrites.some((r) => r.source === "/order/:slug" && r.destination === "/order-sample"));
  const js = readFileSync(new URL("../assets/order_sample.js", import.meta.url), "utf8");
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon/);
  assert.match(readFileSync(new URL("../order-sample.html", import.meta.url), "utf8"), /\/assets\/order_sample\.js/);
});
