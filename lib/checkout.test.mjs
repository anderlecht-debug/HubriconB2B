import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  PLAN, MONTHLY_FEE_USD, CHECKOUT_ENV, PRICE_LOOKUP_KEY, NOT_SWITCHED_ON, SESSION_ID, parsePlatform,
  missingForCheckout, siteBase, checkoutParams, readPlatform, isSelfServe,
  uploadToken, tokenHash, uploadUrl, billingKey, billingUrl, verifyBillingKey, createCheckout,
  CARD_PRODUCT, portalProblems, goliveNote, paymentDescription, priceProblem, isCodeKey, codeKey, PRICE_CODE,
  cardSaved,
  ROUTES, TREE_ROUTE, BY_HAND_PLATFORM, platformOf, readRoute,
} from "./checkout.js";

const ENV = { ...Object.fromEntries(CHECKOUT_ENV.map((k) => [k, `${k.toLowerCase()}_value`])), STRIPE_CHECKOUT_PRICE_ID: "stripe_checkout_price_id_value" };
const CLIENT_ID = "0b7c1f0e-3c59-4d0a-9d3e-6a1f5a0f9a11";
const OFFER = JSON.parse(readFileSync(new URL("../data/offer.json", import.meta.url), "utf8"));
const PRICE = { id: "price_new1", active: true, currency: "usd", unit_amount: 250000, recurring: { interval: "month", interval_count: 1 } };

function fakeStripe({ fail = null, url = "https://checkout.stripe.com/c/pay/cs_test_abc", price = PRICE, listed = { ...PRICE, id: "price_looked_up" } } = {}) {
  const calls = [];
  return {
    calls,
    prices: {
      retrieve: async (id) => { calls.push(["prices.retrieve", id]); return { ...price, id }; },
      list: async (params) => { calls.push(["prices.list", params]); return { data: listed ? [listed] : [] }; },
    },
    checkout: {
      sessions: {
        create: async (params) => {
          calls.push(params);
          if (fail) throw new Error(fail);
          return { id: "cs_test_abc12345", url };
        },
      },
    },
  };
}
const created = (stripe) => stripe.calls.filter((c) => !Array.isArray(c));

test("the plan is self_serve at data/offer.json's one price, $2,500 a month (Hagen, 2026-12-21)", () => {
  assert.equal(PLAN, "self_serve");
  assert.equal(MONTHLY_FEE_USD, 2500);
  assert.equal(MONTHLY_FEE_USD, OFFER.monthly_fee_usd);
  assert.equal(CARD_PRODUCT.unit_amount, OFFER.monthly_fee_usd * 100);
});

test("the session is a monthly subscription to the named price, card only, marked on the session and the subscription", () => {
  const p = checkoutParams({ base: "https://www.hubricon.com", platform: "bank", price: "price_new1" });
  assert.equal(p.mode, "subscription");
  assert.deepEqual(p.payment_method_types, ["card"]);
  assert.deepEqual(p.line_items, [{ price: "price_new1", quantity: 1 }]);
  assert.equal(p.success_url, "https://www.hubricon.com/start?session_id={CHECKOUT_SESSION_ID}");
  assert.equal(p.cancel_url, "https://www.hubricon.com/start?cancelled=1");
  assert.deepEqual(p.metadata, { hubricon_plan: "self_serve", hubricon_route: "bank", hubricon_platform: "any" });
  assert.deepEqual(p.subscription_data, { metadata: p.metadata, description: paymentDescription() });
  for (const key of ["payment_intent_data", "setup_intent_data", "customer_creation"]) assert.equal(p[key], undefined, key);
  assert.doesNotMatch(JSON.stringify(p), /trial/i, "no trial");
});

test("a price that is not $2,500 every month never reaches a buyer", () => {
  assert.equal(priceProblem(PRICE), null);
  assert.match(priceProblem({ ...PRICE, unit_amount: 100000 }), /is not \$2,500 a month: run npm run stripe:setup/);
  assert.match(priceProblem({ ...PRICE, recurring: { interval: "year" } }), /is not \$2,500 a month/);
  assert.match(priceProblem({ ...PRICE, recurring: { interval: "month", interval_count: 3 } }), /is not \$2,500 a month/);
  assert.match(priceProblem({ ...PRICE, currency: "eur" }), /is not \$2,500 a month/);
  assert.match(priceProblem({ ...PRICE, active: false }), /is archived/);
  assert.match(priceProblem(null), /could not be read/);
});

test("nothing is bundled into the card: no coupon field, no consent box, no extra question", () => {
  const p = checkoutParams({ base: "https://www.hubricon.com" });
  for (const key of ["consent_collection", "allow_promotion_codes", "discounts", "customer_email", "phone_number_collection", "custom_fields"]) {
    assert.equal(p[key], undefined, key);
  }
});

test("the note beside the button says the card is charged today and every month after, and how to cancel", () => {
  const p = checkoutParams({ base: "https://www.hubricon.com" });
  assert.equal(p.custom_text.submit.message, goliveNote());
  assert.ok(goliveNote().length <= 1200, "Stripe's limit for the submit message");
  assert.equal(goliveNote(), "$2,500 is charged today and every month after, on this card. Cancel online any time with the link in your " +
    "welcome email: the month you've paid for runs to its end, and nothing more is charged.");
  assert.equal(paymentDescription(), "Hubricon: $2,500 a month");
  // no refund, no pay-only-when-proven month, no other figure (the old offer ended on 2026-12-21)
  for (const t of [CARD_PRODUCT.description, paymentDescription(), goliveNote()]) {
    assert.doesNotMatch(t, /refund|back in full|money back|proven|sales or savings|first month|\$1,000|free|trial|guarantee/i);
  }
});

test("a completed session is set up once its first month is paid", () => {
  assert.equal(cardSaved({ status: "complete", payment_status: "paid" }), true);
  assert.equal(cardSaved({ status: "complete", payment_status: "no_payment_required" }), false);
  assert.equal(cardSaved({ status: "complete", payment_status: "unpaid" }), false);
  assert.equal(cardSaved({ status: "open", payment_status: "paid" }), false);
  assert.equal(cardSaved({ status: "expired", payment_status: "unpaid" }), false);
  assert.equal(cardSaved(null), false);
});

test("platform is a route: bank, prices or tree, tree when the page sends none, anything else refused", () => {
  assert.deepEqual(ROUTES, ["bank", "prices", "tree"]);
  assert.deepEqual(parsePlatform(undefined), { ok: true, route: "tree", platform: "any" });
  assert.deepEqual(parsePlatform(""), { ok: true, route: "tree", platform: "any" });
  assert.deepEqual(parsePlatform(null), { ok: true, route: "tree", platform: "any" });
  // a bank statement or typed prices, no store, filed as 'any'
  assert.deepEqual(parsePlatform("bank"), { ok: true, route: "bank", platform: "any" });
  assert.deepEqual(parsePlatform("PRICES"), { ok: true, route: "prices", platform: "any" });
  // a distributor: an invoice export, or the card saved on a Meet's link; filed as 'any', set up in the owner app
  assert.deepEqual(parsePlatform("tree"), { ok: true, route: "tree", platform: "any" });
  assert.equal(TREE_ROUTE, "tree");
  assert.equal(BY_HAND_PLATFORM, "any");
  assert.equal(platformOf("bank"), "any");
  assert.equal(platformOf("nope"), null);
  for (const bad of ["shopify", "amazon", "both", "any", "etsy", "0", 7, {}, ["tree"]]) {
    assert.equal(parsePlatform(bad).ok, false, JSON.stringify(bad));
  }
  const p = checkoutParams({ base: "https://www.hubricon.com" });
  assert.equal(p.metadata.hubricon_platform, "any");
  assert.equal(p.metadata.hubricon_route, "tree");
  // the route and the platform it makes, both on the session and on its subscription
  for (const route of ["bank", "prices", "tree"]) {
    const made = checkoutParams({ base: "https://www.hubricon.com", route });
    assert.deepEqual(made.metadata, { hubricon_plan: "self_serve", hubricon_route: route, hubricon_platform: "any" });
    assert.deepEqual(made.subscription_data.metadata, made.metadata);
  }
});

test("the platform read back from a paid session is always 'any', and the route only when it is one of ours", () => {
  assert.equal(readPlatform({ metadata: { hubricon_platform: "amazon" } }), "any");
  assert.equal(readPlatform({ metadata: {} }), "any");
  assert.equal(readPlatform({}), "any");
  assert.equal(readPlatform({ metadata: { hubricon_platform: "any", hubricon_route: "bank" } }), "any");
  assert.equal(readPlatform({ metadata: { hubricon_route: "prices" } }), "any", "the route alone says it");
  // the route, and a session from an earlier offer: none
  assert.equal(readRoute({ metadata: { hubricon_platform: "any", hubricon_route: "prices" } }), "prices");
  assert.equal(readRoute({ metadata: { hubricon_platform: "any", hubricon_route: "tree" } }), "tree");
  assert.equal(readPlatform({ metadata: { hubricon_route: "tree" } }), "any");
  assert.equal(readRoute({ metadata: { hubricon_route: "amazon" } }), null);
  assert.equal(readRoute({}), null);
  assert.equal(readRoute({ metadata: { hubricon_platform: "any" } }), null, "an owner-operator with no route recorded says none");
});

test("only the monthly plan bought on the self-serve button is ours", () => {
  assert.equal(isSelfServe({ mode: "subscription", metadata: { hubricon_plan: "self_serve" } }), true);
  assert.equal(isSelfServe({ mode: "subscription", metadata: {} }), false);
  // the earlier offers' sessions (a first month paid, a card saved) are not this plan
  assert.equal(isSelfServe({ mode: "payment", metadata: { hubricon_plan: "self_serve" } }), false);
  assert.equal(isSelfServe({ mode: "setup", metadata: { hubricon_plan: "self_serve" } }), false);
  assert.equal(isSelfServe(null), false);
});

test("the site base comes from INTAKE_BASE_URL, without a trailing slash, and falls back to the live site", () => {
  assert.equal(siteBase({ INTAKE_BASE_URL: "https://preview.hubricon.com/" }), "https://preview.hubricon.com");
  assert.equal(siteBase({}), "https://www.hubricon.com");
  assert.equal(siteBase({ INTAKE_BASE_URL: "hubricon.com" }), "https://www.hubricon.com");
});

test("the upload token is the same every time for one session, different for another, and fits the link resolver", () => {
  const a = uploadToken("secret", "cs_test_aaaaaaaa");
  assert.equal(a, uploadToken("secret", "cs_test_aaaaaaaa"));
  assert.notEqual(a, uploadToken("secret", "cs_test_bbbbbbbb"));
  assert.notEqual(a, uploadToken("other", "cs_test_aaaaaaaa"));
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.ok(a.length >= 20 && a.length <= 200, "lib/token.js accepts 20 to 200 characters");
  assert.equal(tokenHash(a), createHash("sha256").update(a).digest("hex"));
  assert.equal(uploadUrl("https://www.hubricon.com", a), `https://www.hubricon.com/intake?t=${a}`);
  assert.throws(() => uploadToken("", "cs_test_aaaaaaaa"), /CHECKOUT_TOKEN_SECRET/);
});

test("the cancel link verifies for its own client and for nobody else", () => {
  const url = new URL(billingUrl("https://www.hubricon.com", "secret", CLIENT_ID));
  assert.equal(url.pathname, "/api/billing");
  const [c, k] = [url.searchParams.get("c"), url.searchParams.get("k")];
  assert.equal(c, CLIENT_ID);
  assert.equal(k, billingKey("secret", CLIENT_ID));
  assert.equal(verifyBillingKey("secret", c, k), true);
  assert.equal(verifyBillingKey("secret", "1b7c1f0e-3c59-4d0a-9d3e-6a1f5a0f9a11", k), false);
  assert.equal(verifyBillingKey("other", c, k), false);
  assert.equal(verifyBillingKey("secret", c, k.slice(0, -1)), false);
  assert.equal(verifyBillingKey("secret", c, ""), false);
  assert.equal(verifyBillingKey("secret", "not-a-uuid", billingKey("secret", "not-a-uuid")), false);
  assert.equal(verifyBillingKey("", c, k), false);
  assert.equal(verifyBillingKey("secret", c, undefined), false);
});

test("a Checkout session id is recognised by its shape", () => {
  assert.match("cs_test_a1B2c3D4e5F6g7H8", SESSION_ID);
  assert.match("cs_live_a1B2c3D4e5F6g7H8", SESSION_ID);
  for (const bad of ["", "cs_test_", "sub_123456789", "cs_test_abc/../x", "{CHECKOUT_SESSION_ID}"]) {
    assert.doesNotMatch(bad, SESSION_ID);
  }
});

test("the button opens Stripe's card page when everything behind it is configured", async () => {
  const stripe = fakeStripe();
  const out = await createCheckout({ env: ENV, makeStripe: () => stripe, platform: "tree" });
  assert.deepEqual(out, { ok: true, url: "https://checkout.stripe.com/c/pay/cs_test_abc", id: "cs_test_abc12345" });
  // the price is read first, then the session made on it
  assert.deepEqual(stripe.calls[0], ["prices.retrieve", ENV.STRIPE_CHECKOUT_PRICE_ID]);
  assert.equal(created(stripe).length, 1);
  assert.equal(created(stripe)[0].mode, "subscription");
  assert.deepEqual(created(stripe)[0].line_items, [{ price: ENV.STRIPE_CHECKOUT_PRICE_ID, quantity: 1 }]);
  assert.equal(created(stripe)[0].metadata.hubricon_platform, "any");

  const bank = fakeStripe();
  await createCheckout({ env: ENV, makeStripe: () => bank, platform: "bank" });
  assert.equal(created(bank)[0].metadata.hubricon_route, "bank");
  assert.equal(created(bank)[0].metadata.hubricon_platform, "any");
});

test("with no price named, or one left from an earlier offer, checkout finds the monthly price by its lookup key", async () => {
  const { STRIPE_CHECKOUT_PRICE_ID, ...unnamed } = ENV;
  for (const [env, over] of [[unnamed, {}], [ENV, { price: { ...PRICE, unit_amount: 100000 } }], [ENV, { price: { ...PRICE, active: false } }]]) {
    const stripe = fakeStripe(over);
    const out = await createCheckout({ env, makeStripe: () => stripe, platform: "tree" });
    assert.equal(out.ok, true);
    assert.ok(stripe.calls.some(([c, p]) => c === "prices.list" && p.lookup_keys[0] === PRICE_LOOKUP_KEY && p.active === true));
    assert.deepEqual(created(stripe)[0].line_items, [{ price: "price_looked_up", quantity: 1 }]);
  }
  assert.equal(STRIPE_CHECKOUT_PRICE_ID, ENV.STRIPE_CHECKOUT_PRICE_ID);
});

test("a price left from an earlier offer is refused as not switched on, and no card page opens", async () => {
  const stripe = fakeStripe({ price: { ...PRICE, unit_amount: 100000 }, listed: null });
  const out = await createCheckout({ env: ENV, makeStripe: () => stripe, platform: "tree" });
  assert.equal(out.ok, false);
  assert.equal(out.status, 503);
  assert.equal(out.message, NOT_SWITCHED_ON);
  assert.equal(created(stripe).length, 0);
});

test("a missing key is an honest 503 and Stripe is never called", async () => {
  for (const name of CHECKOUT_ENV) {
    const env = { ...ENV, [name]: "" };
    assert.deepEqual(missingForCheckout(env), [name]);
    const out = await createCheckout({
      env, makeStripe: () => assert.fail(`Stripe must not be built without ${name}`), platform: "tree",
    });
    assert.equal(out.ok, false);
    assert.equal(out.status, 503);
    assert.equal(out.error, "not_configured");
    assert.equal(out.message, NOT_SWITCHED_ON);
    assert.match(out.message, /Nothing was charged/);
  }
});

test("a Stripe failure says nothing was charged and is a 502", async () => {
  const out = await createCheckout({ env: ENV, makeStripe: () => fakeStripe({ fail: "No such price" }) });
  assert.equal(out.ok, false);
  assert.equal(out.status, 502);
  assert.match(out.message, /Nothing was charged/);
  assert.equal(out.detail, "No such price");
});

test("both ways back from the card page are /start, whatever the request carries", async () => {
  const stripe = fakeStripe();
  // The contract /start is built against: paid on ?session_id=, backed out on ?cancelled=1.
  for (const extra of [{}, { from: "/offer" }, { referer: "https://www.hubricon.com/" }, { referer: "https://evil.example/phish" }]) {
    await createCheckout({ env: ENV, makeStripe: () => stripe, platform: "tree", ...extra });
  }
  assert.equal(created(stripe).length, 4);
  for (const call of created(stripe)) {
    assert.equal(call.success_url, "https://www.hubricon.com/start?session_id={CHECKOUT_SESSION_ID}");
    assert.equal(call.cancel_url, "https://www.hubricon.com/start?cancelled=1");
  }
});

test("the card page names its own product, at $2,500 a month, and promises nothing the plan does not do", () => {
  assert.equal(CARD_PRODUCT.unit_amount, 250000);
  assert.equal(CARD_PRODUCT.name, "Hubricon");
  assert.equal(CARD_PRODUCT.description, "An AI engineer that builds what your business is missing, alongside the software you already run. Billed monthly; cancel online.");
  // Stripe prints this to the buyer: no guarantee, no free month, no result, no time, no call, no earlier figure.
  assert.doesNotMatch(CARD_PRODUCT.description,
    /guarantee|free|refund|void|clear|proven|results?\b|clients?\b|\bcall\b|within|days?\b|\$|Managed Profit/i);
});

test("the portal check names each dashboard fix the cancel link needs, and nothing when it is right", () => {
  const right = { features: { subscription_cancel: { enabled: true, mode: "at_period_end" }, subscription_update: { enabled: false } } };
  assert.deepEqual(portalProblems(right), []);
  assert.match(portalProblems(null)[0], /no customer portal is saved/);
  assert.match(portalProblems({ features: { subscription_cancel: { enabled: false } } })[0], /turn on Cancel subscriptions/);
  assert.match(portalProblems({ features: { subscription_cancel: { enabled: true, mode: "immediately" } } })[0],
    /At the end of the billing period/);
  const both = portalProblems({ features: { subscription_cancel: { enabled: true, mode: "at_period_end" }, subscription_update: { enabled: true } } });
  assert.equal(both.length, 1);
  assert.match(both[0], /turn off Switch plans/);
  for (const line of portalProblems(null)) assert.match(line, /Settings → Billing → Customer portal/);
});

test("a platform that is none of the three routes is a 400 and Stripe is never called", async () => {
  const out = await createCheckout({
    env: ENV, makeStripe: () => assert.fail("Stripe must not be called for a bad platform"), platform: "both",
  });
  assert.equal(out.ok, false);
  assert.equal(out.status, 400);
  assert.equal(out.error, "bad_platform");
  assert.match(out.message, /Nothing was charged/);
  assert.match(out.message, /"bank", "prices" or "tree"/);
});

test("the words on the card page name the price on that page, and a price code is six characters under one key", () => {
  const p = checkoutParams({ base: "https://www.hubricon.com", route: "tree", price: "price_x", usd: 1234 });
  assert.match(p.custom_text.submit.message, /^\$1,234 is charged today and every month after/);
  assert.equal(p.subscription_data.description, "Hubricon: $1,234 a month");
  assert.ok(isCodeKey(codeKey("ab12cd")));
  assert.ok(!isCodeKey(PRICE_LOOKUP_KEY), "the standard price is no code");
  for (const bad of ["", "ab12c", "AB12CD", "monthly", "ab-2cd", null]) assert.ok(!PRICE_CODE.test(bad ?? ""), String(bad));
});
