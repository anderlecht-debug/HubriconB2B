// The pay link from the call (GET /pay, api/pay.js): built by the demo's presenter, opened by the prospect from the
// Meet chat, straight to Stripe's card page, and the Stripe customer it makes named for the business. On fakes:
// no Stripe, no database, no email leaves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SlidingWindow } from "./ratelimit.js";
import { handlePayLink, handleCheckout } from "./checkout_routes.js";
import { NOT_SWITCHED_ON, checkoutParams, prospectFor } from "./checkout.js";
import { handleStripeEvent, customerDetails } from "./stripe_events.js";
import { ENV, fakeDb, fakeStripe, fakeResend, paidSession } from "./checkout_fakes.mjs";
import { BEATS, figuresFor, payLink } from "./demo.js";
import { presenterStrip } from "./demo_page.js";
import { personalise } from "./meet.js";

const SITE = "https://www.hubricon.com";
const open = () => new SlidingWindow({ limit: 1000, windowMs: 60_000 });
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const link = (q, over = {}) => {
  const stripe = over.stripe ?? fakeStripe();
  return handlePayLink(new Request(`${SITE}/pay${q}`), { env: ENV, makeStripe: () => stripe, limiter: open(), ...over })
    .then((res) => ({ res, stripe }));
};

test("the demo's pay link carries who the demo is for, and nothing else", () => {
  assert.equal(payLink({ business: "Trinity Produce Co.", first: "Rosa", city: "Plano" }),
    "https://hubricon.com/pay?for=Trinity%20Produce%20Co.&first=Rosa&city=Plano");
  assert.equal(payLink({ business: "A&B Supply" }, "https://preview.vercel.app/"), "https://preview.vercel.app/pay?for=A%26B%20Supply");
  assert.equal(payLink({}), "https://hubricon.com/pay");
  assert.equal(payLink({ business: "  Lone   Star  ", secret: "x" }), "https://hubricon.com/pay?for=Lone%20Star");
});

test("opening the link goes straight to Stripe's card page, on the distributor's route, with who it is for", async () => {
  const { res, stripe } = await link("?for=Trinity%20Produce%20Co.&first=Rosa&city=Plano&email=Rosa@Trinity.com");
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "https://checkout.stripe.test/c/pay/cs_test_abc12345");
  assert.equal(res.headers.get("cache-control"), "no-store");
  const [, p] = stripe.calls[0];
  assert.equal(p.mode, "payment");
  assert.deepEqual(p.metadata, {
    hubricon_plan: "self_serve", hubricon_route: "tree", hubricon_platform: "any",
    hubricon_business: "Trinity Produce Co.", hubricon_first: "Rosa", hubricon_city: "Plano",
  });
  assert.deepEqual(p.payment_intent_data.metadata, { ...p.metadata, hubricon_charge: "first_month" });
  assert.equal(p.customer_email, "rosa@trinity.com", "the email the link carries is filled in");
  assert.equal(p.customer_creation, "always");
  assert.equal(p.success_url, `${SITE}/start?session_id={CHECKOUT_SESSION_ID}`, "paid, setup opens on /start as before");
  assert.equal(p.custom_fields, undefined, "no extra question on the card page");
});

test("a bare link, or one with a bad email, still opens the card page and Stripe asks for the email", async () => {
  const { res, stripe } = await link("?email=not-an-email");
  assert.equal(res.status, 303);
  const [, p] = stripe.calls[0];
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
  assert.equal(stripe.calls[0][1].metadata.hubricon_business, "Acme Foods");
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
  assert.deepEqual(update, ["customers.update", "cus_new1", {
    invoice_settings: { default_payment_method: "pm_new1" }, ...customerDetails(session) }]);
});

test("the presenter has the pay link for the Meet chat, set off on the close", () => {
  const WHO = { business: "Trinity Produce Co.", first: "Rosa", city: "Plano" };
  const VIEW = personalise(JSON.parse(read("assets/demo-henderson.json")), WHO);
  const ctx = { view: VIEW, answers: {}, figures: figuresFor({}, VIEW.demo.found), who: WHO, width: 1120, height: 773, phone: false };
  const close = BEATS.findIndex((b) => b.shows === "setup");
  const strip = presenterStrip(close, { ...ctx, payBase: "https://www.hubricon.com" });
  assert.match(strip, /PAY LINK · FOR THE MEET CHAT/);
  assert.match(strip, /https:\/\/www\.hubricon\.com\/pay\?for=Trinity%20Produce%20Co\.&amp;first=Rosa&amp;city=Plano/);
  assert.match(strip, /dm-paylink is-now/);
  assert.match(strip, /data-copy-pay/);
  assert.doesNotMatch(presenterStrip(0, ctx), /is-now/);
  assert.match(presenterStrip(0, { ...ctx, who: {} }), /Type their business above first/);
  // the rewrite that makes hubricon.com/pay the link
  assert.ok(JSON.parse(read("vercel.json")).rewrites.some((r) => r.source === "/pay" && r.destination === "/api/pay"));
});
