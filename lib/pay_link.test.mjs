// The pay link from the call (GET /pay, api/pay.js): built by the demo's presenter, opened by the prospect from the
// Meet chat, straight to Stripe's card page, and the Stripe customer it makes named for the business. On fakes:
// no Stripe, no database, no email leaves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SlidingWindow } from "./ratelimit.js";
import { handlePayLink, handleCheckout } from "./checkout_routes.js";
import { NOT_SWITCHED_ON, businessFromSlug, checkoutParams, prospectFor } from "./checkout.js";
import { handleStripeEvent, customerDetails } from "./stripe_events.js";
import { ENV, fakeDb, fakeStripe, fakeResend, goodPrice, paidSession } from "./checkout_fakes.mjs";
import { BEATS, figuresFor, payLink } from "./demo.js";
import { presenterStrip } from "./demo_page.js";
import { personalise } from "./meet.js";

const SITE = "https://www.hubricon.com";
const open = () => new SlidingWindow({ limit: 1000, windowMs: 60_000 });
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
// the session-create call (prices.retrieve, the guard on the fee, comes first)
const made = (stripe) => stripe.calls.find(([name]) => name === "checkout.create")[1];
const link = (q, over = {}) => {
  const stripe = over.stripe ?? fakeStripe();
  return handlePayLink(new Request(`${SITE}/pay${q}`), { env: ENV, makeStripe: () => stripe, limiter: open(), ...over })
    .then((res) => ({ res, stripe }));
};

test("the demo's pay link is the business as a slug, and nothing else: no name, no city", () => {
  assert.equal(payLink({ business: "Trinity Produce Co.", first: "Rosa", city: "Plano" }), "https://hubricon.com/pay/trinity-produce-co");
  assert.equal(payLink({ business: "A&B Supply" }, "https://preview.vercel.app/"), "https://preview.vercel.app/pay/a-and-b-supply");
  assert.equal(payLink({ business: "Joe's Café" }), "https://hubricon.com/pay/joes-cafe");
  assert.equal(payLink({}), "https://hubricon.com/pay");
  assert.equal(payLink({ business: "Joe's Café" }, "https://hubricon.com", " AB1-2cd "), "https://hubricon.com/pay/joes-cafe/ab12cd");
  assert.equal(payLink({}, "https://hubricon.com", "ab12cd"), "https://hubricon.com/pay?code=ab12cd");
  assert.equal(payLink({ business: "  Lone   Star  ", secret: "x" }), "https://hubricon.com/pay/lone-star");
  assert.equal(businessFromSlug("trinity-produce-co"), "Trinity Produce Co");
  assert.equal(businessFromSlug("a-and-b-supply"), "A and B Supply");
  for (const bad of ["", "Trinity Produce", "../x", "a--b", "x".repeat(61)]) assert.equal(businessFromSlug(bad), "", bad);
});

test("hubricon.com/pay/<slug> opens the card page with the business, and nothing else on it", async () => {
  const { res, stripe } = await link("?slug=trinity-produce-co");
  assert.equal(res.status, 303);
  const p = made(stripe);
  assert.equal(p.metadata.hubricon_business, "Trinity Produce Co");
  assert.equal(p.metadata.hubricon_first, undefined);
  assert.equal(p.metadata.hubricon_city, undefined);
  assert.deepEqual(customerDetails({ metadata: p.metadata }), {
    name: "Trinity Produce Co", description: "Trinity Produce Co (from the call)", metadata: { hubricon_business: "Trinity Produce Co" } });
});

test("a code on the link charges the monthly price it names in Stripe, and the card page says that amount", async () => {
  const stripe = fakeStripe({ coded: { hubricon_ab12cd: goodPrice({ id: "price_coded", unit_amount: 123400 }) } });
  const { res } = await link("?slug=trinity-produce-co&code=AB12CD", { stripe });
  assert.equal(res.status, 303);
  const p = made(stripe);
  assert.deepEqual(p.line_items, [{ price: "price_coded", quantity: 1 }]);
  assert.match(p.custom_text.submit.message, /^\$1,234 is charged today/);
  assert.equal(p.metadata.hubricon_business, "Trinity Produce Co");
  assert.ok(!JSON.stringify(p).includes("2,500"));
});

test("a code no price carries, or one on a wrong price, opens nothing: it never falls back to the standard price", async () => {
  for (const code of ["zzzzzz", "abc", "monthly", "x'y"]) {
    const { res, stripe } = await link(`?slug=acme&code=${encodeURIComponent(code)}`);
    assert.equal(res.status, 404, code);
    const html = await res.text();
    assert.match(html, /Nothing was charged/);
    assert.ok(!html.includes('href="/start"'), "no way round to another price");
    assert.ok(!stripe.calls.some(([n]) => n === "checkout.create"), code);
  }
  for (const over of [{ currency: "eur" }, { recurring: { interval: "year" } }, { unit_amount: 999900 }, { unit_amount: 0 }, { recurring: null }]) {
    const stripe = fakeStripe({ coded: { hubricon_ab12cd: goodPrice(over) } });
    const { res } = await link("?slug=acme&code=ab12cd", { stripe });
    assert.equal(res.status, 503, JSON.stringify(over));
    assert.ok(!stripe.calls.some(([n]) => n === "checkout.create"));
  }
});

test("opening the link goes straight to Stripe's card page, on the distributor's route, with who it is for", async () => {
  const { res, stripe } = await link("?for=Trinity%20Produce%20Co.&first=Rosa&city=Plano&email=Rosa@Trinity.com");
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "https://checkout.stripe.test/c/pay/cs_test_abc12345");
  assert.equal(res.headers.get("cache-control"), "no-store");
  const p = made(stripe);
  assert.equal(p.mode, "subscription");
  assert.deepEqual(p.metadata, {
    hubricon_plan: "self_serve", hubricon_route: "tree", hubricon_platform: "any",
    hubricon_business: "Trinity Produce Co.", hubricon_first: "Rosa", hubricon_city: "Plano",
  });
  assert.deepEqual(p.subscription_data.metadata, p.metadata);
  assert.equal(p.customer_email, "rosa@trinity.com", "the email the link carries is filled in");
  assert.equal(p.customer_creation, undefined, "a subscription always makes its customer");
  assert.equal(p.success_url, `${SITE}/start?session_id={CHECKOUT_SESSION_ID}`, "paid, setup opens on /start as before");
  assert.equal(p.custom_fields, undefined, "no extra question on the card page");
});

test("a bare link, or one with a bad email, still opens the card page and Stripe asks for the email", async () => {
  const { res, stripe } = await link("?email=not-an-email");
  assert.equal(res.status, 303);
  const p = made(stripe);
  assert.equal(p.customer_email, undefined);
  assert.equal(p.metadata.hubricon_business, undefined);
  assert.equal(p.metadata.hubricon_route, "tree");
});

test("not switched on, the link says nothing was charged and asks Stripe nothing", async () => {
  const { res, stripe } = await link("?for=X", { env: { ...ENV, STRIPE_SECRET_KEY: "" } });
  assert.equal(res.status, 503);
  assert.match(await res.text(), new RegExp(NOT_SWITCHED_ON.replace(/\./g, "\\.")));
  assert.equal(stripe.calls.length, 0);
});

test("who it is for is one plain line each, cut to length; the plain button is unchanged", async () => {
  assert.deepEqual(prospectFor({ business: "Acme\n\tFoods\u0000", first: "x".repeat(60), city: "", email: " A@B.CO " }),
    { business: "Acme Foods", first: "x".repeat(40), email: "a@b.co" });
  assert.deepEqual(prospectFor(null), {});
  assert.deepEqual(checkoutParams({ base: SITE, route: "tree" }).metadata,
    { hubricon_plan: "self_serve", hubricon_route: "tree", hubricon_platform: "any" });
  // /start's button may send them too (the Meet card): they ride the same way
  const stripe = fakeStripe();
  await handleCheckout(new Request(`${SITE}/api/checkout`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ platform: "tree", business: "Acme Foods" }) }), { env: ENV, makeStripe: () => stripe, limiter: open() });
  assert.equal(made(stripe).metadata.hubricon_business, "Acme Foods");
});

test("paid, the Stripe customer is named for the business, with the owner and city beside it", async () => {
  const session = paidSession({ metadata: { ...paidSession().metadata, hubricon_route: "tree", hubricon_platform: "any",
    hubricon_business: "Trinity Produce Co.", hubricon_first: "Rosa", hubricon_city: "Plano" } });
  assert.deepEqual(customerDetails(session), {
    name: "Trinity Produce Co.", description: "Rosa at Trinity Produce Co., Plano (from the call)",
    metadata: { hubricon_business: "Trinity Produce Co.", hubricon_first: "Rosa", hubricon_city: "Plano" },
  });
  assert.deepEqual(customerDetails(paidSession()), {}, "the plain button leaves the customer as Checkout made it");
  const stripe = fakeStripe();
  const done = await handleStripeEvent({ id: "evt_1", type: "checkout.session.completed", data: { object: session } },
    { db: fakeDb(), stripe, env: ENV, fetchImpl: fakeResend().fetchImpl });
  assert.equal(done, null);
  const update = stripe.calls.find(([name]) => name === "customers.update");
  assert.deepEqual(update, ["customers.update", "cus_new1", customerDetails(session)]);
});

test("the presenter has the pay link for the Meet chat, set off on the close", () => {
  const WHO = { business: "Trinity Produce Co.", first: "Rosa", city: "Plano" };
  const VIEW = personalise(JSON.parse(read("assets/demo-henderson.json")), WHO);
  const ctx = { view: VIEW, answers: {}, figures: figuresFor({}), who: WHO, width: 1120, height: 773, phone: false };
  const close = BEATS.findIndex((b) => b.shows === "setup");
  const strip = presenterStrip(close, { ...ctx, payBase: "https://www.hubricon.com" });
  assert.match(strip, /Pay link · for the Meet chat/);
  assert.match(strip, /https:\/\/www\.hubricon\.com\/pay\/trinity-produce-co</);
  assert.match(strip, /dm-paylink is-now/);
  assert.match(strip, /data-copy-pay/);
  assert.match(strip, /data-pay-code/);
  assert.match(presenterStrip(close, { ...ctx, payBase: "https://www.hubricon.com", code: "ab12cd" }), /\/pay\/trinity-produce-co\/ab12cd</);
  assert.doesNotMatch(strip, /\$\d[\d,]*(?: a month)/, "the presenter names no price");
  assert.doesNotMatch(presenterStrip(0, ctx), /is-now/);
  assert.match(presenterStrip(0, { ...ctx, who: {} }), /Type their business above first/);
  // the rewrite that makes hubricon.com/pay the link
  const rw = JSON.parse(read("vercel.json")).rewrites;
  assert.ok(rw.some((r) => r.source === "/pay" && r.destination === "/api/pay"));
  assert.ok(rw.some((r) => r.source === "/pay/:slug" && r.destination === "/api/pay?slug=:slug"));
  assert.ok(rw.some((r) => r.source === "/pay/:slug/:code" && r.destination === "/api/pay?slug=:slug&code=:code"));
});
