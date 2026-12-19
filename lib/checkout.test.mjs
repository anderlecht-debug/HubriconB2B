import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { MEASURE_AFTER_DAYS, STOP_WINDOW_HOURS } from "./agent.js";
import {
  PLAN, MONTHLY_FEE_USD, CHECKOUT_ENV, NOT_SWITCHED_ON, SESSION_ID, parsePlatform,
  missingForCheckout, siteBase, checkoutParams, readPlatform, isSelfServe,
  uploadToken, tokenHash, uploadUrl, billingKey, billingUrl, verifyBillingKey, createCheckout,
  CARD_PRODUCT, portalProblems, GOLIVE_NOTE, PAYMENT_DESCRIPTION, FIRST_MONTH_PRODUCT, FIRST_MONTH, MONTH_DAYS,
  GRADED_OVER_DAYS, MONTH_DECIDED_DAY,
  cardSaved, chargedAtCheckout,
  ROUTES, TREE_ROUTE, BY_HAND_PLATFORM, platformOf, readRoute,
} from "./checkout.js";

const ENV = Object.fromEntries(CHECKOUT_ENV.map((k) => [k, `${k.toLowerCase()}_value`]));
const CLIENT_ID = "0b7c1f0e-3c59-4d0a-9d3e-6a1f5a0f9a11";

function fakeStripe({ fail = null, url = "https://checkout.stripe.com/c/pay/cs_test_abc" } = {}) {
  const calls = [];
  return {
    calls,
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

test("the plan is self_serve at $1,000 a month", () => {
  assert.equal(PLAN, "self_serve");
  assert.equal(MONTHLY_FEE_USD, 1000);
});

test("the session charges the first month in payment mode and saves the card, marked on the session and its PaymentIntent", () => {
  const p = checkoutParams({ base: "https://www.hubricon.com", platform: "amazon" });
  assert.equal(p.mode, "payment");
  assert.deepEqual(p.payment_method_types, ["card"]);
  assert.equal(p.customer_creation, "always", "go-live charges the card saved on this customer");
  assert.equal(p.success_url, "https://www.hubricon.com/start?session_id={CHECKOUT_SESSION_ID}");
  assert.equal(p.cancel_url, "https://www.hubricon.com/start?cancelled=1");
  assert.deepEqual(p.metadata, { hubricon_plan: "self_serve", hubricon_route: "amazon", hubricon_platform: "amazon" });
  // the card is kept for the months after; the engine finds the charge by hubricon_charge (billing.first_month)
  assert.deepEqual(p.payment_intent_data, {
    setup_future_usage: "off_session",
    metadata: { ...p.metadata, hubricon_charge: "first_month" },
    description: PAYMENT_DESCRIPTION,
  });
  assert.equal(FIRST_MONTH, "first_month");
  assert.equal(p.setup_intent_data, undefined);
});

test("the one charge is the first month's $1,000, and the line says a month after it is paid only once proven", () => {
  const p = checkoutParams({ base: "https://www.hubricon.com" });
  assert.deepEqual(p.line_items, [{
    price_data: { currency: "usd", unit_amount: 100000, product_data: FIRST_MONTH_PRODUCT }, quantity: 1,
  }]);
  assert.equal(MONTH_DAYS, 30);
  // a call is graded over the 30 days after it goes out, so a month's calls are decided by day 75 after it began
  assert.equal(GRADED_OVER_DAYS, MEASURE_AFTER_DAYS);
  assert.equal(MONTH_DECIDED_DAY, MONTH_DAYS + STOP_WINDOW_HOURS / 24 + MEASURE_AFTER_DAYS + 14);
  assert.equal(FIRST_MONTH_PRODUCT.name, "Hubricon, your first month");
  assert.equal(FIRST_MONTH_PRODUCT.description,
    "It starts everything. After it, you only pay in a month Hubris has brought you $1,000 in sales or savings on your own numbers.");
  assert.equal(PAYMENT_DESCRIPTION, "Hubricon: first month, $1,000; after it, $1,000 only for a month whose moves prove $1,000");
  // the founder, 2026-12-12: one offer everywhere, no refund promised
  for (const t of [FIRST_MONTH_PRODUCT.description, PAYMENT_DESCRIPTION, GOLIVE_NOTE]) assert.doesNotMatch(t, /refund|back in full|money back/i);
});

test("nothing is bundled into the card: no coupon field, no consent box, no extra question", () => {
  const p = checkoutParams({ base: "https://www.hubricon.com" });
  for (const key of ["consent_collection", "allow_promotion_codes", "discounts", "customer_email", "phone_number_collection", "custom_fields"]) {
    assert.equal(p[key], undefined, key);
  }
});

test("Checkout makes no subscription and no trial: after the first month only a proven month charges (R2, R3)", () => {
  const p = checkoutParams({ base: "https://www.hubricon.com" });
  for (const key of ["subscription_data", "payment_method_collection"]) assert.equal(p[key], undefined, key);
  assert.doesNotMatch(JSON.stringify(p), /trial|"price"|subscription/i, "no stored price, trial or subscription");
  // The note beside the button says what Stripe's page does not: after today, only a proven month is charged.
  assert.equal(p.custom_text.submit.message, GOLIVE_NOTE);
  assert.ok(GOLIVE_NOTE.length <= 1200, "Stripe's limit for the submit message");
  assert.match(GOLIVE_NOTE, /^\$1,000 is charged now, it starts everything, and your card is saved\./);
  assert.match(GOLIVE_NOTE, /After that, you only pay in a month Hubris has brought you \$1,000 in sales or savings: each move is graded on your own numbers over the 30 days after it, and a month whose moves prove \$1,000 is charged \$1,000 that day\./);
  assert.match(GOLIVE_NOTE, /A month that doesn't, you don't pay for\./);
  assert.match(GOLIVE_NOTE, /Cancel online with the link in your welcome email\./);
  assert.doesNotMatch(GOLIVE_NOTE, /free|trial|guarantee|end date|first sealed call is delivered/i);
});

test("a completed session has saved the card whether it charged the first month (payment) or nothing (setup, 2 to 6 Dec)", () => {
  assert.equal(cardSaved({ status: "complete", payment_status: "no_payment_required" }), true);
  assert.equal(cardSaved({ status: "complete", payment_status: "paid" }), true);
  assert.equal(cardSaved({ status: "complete", payment_status: "unpaid" }), false);
  assert.equal(cardSaved({ status: "open", payment_status: "no_payment_required" }), false);
  assert.equal(cardSaved({ status: "expired", payment_status: "unpaid" }), false);
  assert.equal(cardSaved(null), false);
  assert.equal(chargedAtCheckout({ payment_status: "no_payment_required" }), false);
  assert.equal(chargedAtCheckout({ payment_status: "paid" }), true);
});

test("platform is a route: shopify, amazon, bank, prices or tree, shopify when the page sends none, anything else refused", () => {
  assert.deepEqual(ROUTES, ["shopify", "amazon", "bank", "prices", "tree"]);
  assert.deepEqual(parsePlatform(undefined), { ok: true, route: "shopify", platform: "shopify" });
  assert.deepEqual(parsePlatform(""), { ok: true, route: "shopify", platform: "shopify" });
  assert.deepEqual(parsePlatform(null), { ok: true, route: "shopify", platform: "shopify" });
  assert.deepEqual(parsePlatform("shopify"), { ok: true, route: "shopify", platform: "shopify" });
  assert.deepEqual(parsePlatform(" Amazon "), { ok: true, route: "amazon", platform: "amazon" });
  // an owner-operator: a bank statement or typed prices, no store, filed as 'any'
  assert.deepEqual(parsePlatform("bank"), { ok: true, route: "bank", platform: "any" });
  assert.deepEqual(parsePlatform("PRICES"), { ok: true, route: "prices", platform: "any" });
  // a distributor: an invoice export, or the card saved on a Meet's link; filed as 'any', set up in the owner app
  assert.deepEqual(parsePlatform("tree"), { ok: true, route: "tree", platform: "any" });
  assert.equal(TREE_ROUTE, "tree");
  assert.equal(BY_HAND_PLATFORM, "any");
  assert.equal(platformOf("bank"), "any");
  assert.equal(platformOf("nope"), null);
  for (const bad of ["both", "any", "etsy", "0", 7, {}, ["amazon"]]) {
    assert.equal(parsePlatform(bad).ok, false, JSON.stringify(bad));
  }
  const p = checkoutParams({ base: "https://www.hubricon.com" });
  assert.equal(p.metadata.hubricon_platform, "shopify");
  assert.equal(p.metadata.hubricon_route, "shopify");
  // the route and the platform it makes, both on the session and on its PaymentIntent
  for (const route of ["bank", "prices", "tree"]) {
    const made = checkoutParams({ base: "https://www.hubricon.com", route });
    assert.deepEqual(made.metadata, { hubricon_plan: "self_serve", hubricon_route: route, hubricon_platform: "any" });
    assert.deepEqual(made.payment_intent_data.metadata, { ...made.metadata, hubricon_charge: "first_month" });
  }
});

test("where they sell is read back from the paid session, shopify when it carries none", () => {
  assert.equal(readPlatform({ metadata: { hubricon_platform: "amazon" } }), "amazon");
  assert.equal(readPlatform({ metadata: { hubricon_platform: "both" } }), "shopify");
  assert.equal(readPlatform({ metadata: {} }), "shopify");
  assert.equal(readPlatform({}), "shopify");
  assert.equal(readPlatform({ metadata: { hubricon_platform: "any", hubricon_route: "bank" } }), "any");
  assert.equal(readPlatform({ metadata: { hubricon_route: "prices" } }), "any", "the route alone says it");
  // the route, and a session from before routes were recorded: its store
  assert.equal(readRoute({ metadata: { hubricon_platform: "any", hubricon_route: "prices" } }), "prices");
  assert.equal(readRoute({ metadata: { hubricon_platform: "any", hubricon_route: "tree" } }), "tree");
  assert.equal(readPlatform({ metadata: { hubricon_route: "tree" } }), "any");
  assert.equal(readRoute({ metadata: { hubricon_platform: "amazon" } }), "amazon");
  assert.equal(readRoute({}), "shopify");
  assert.equal(readRoute({ metadata: { hubricon_platform: "any" } }), null, "an owner-operator with no route recorded says none");
});

test("only a first month paid on the self-serve button (or, before 6 Dec 2026, a card saved or a subscription bought on it) is ours", () => {
  assert.equal(isSelfServe({ mode: "payment", metadata: { hubricon_plan: "self_serve" } }), true);
  assert.equal(isSelfServe({ mode: "payment", metadata: {} }), false);
  assert.equal(isSelfServe({ mode: "setup", metadata: { hubricon_plan: "self_serve" } }), true);
  assert.equal(isSelfServe({ mode: "setup", metadata: {} }), false);
  assert.equal(isSelfServe({ mode: "subscription", metadata: { hubricon_plan: "self_serve" } }), true);
  assert.equal(isSelfServe({ mode: "subscription", metadata: {} }), false);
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
  const out = await createCheckout({ env: ENV, makeStripe: () => stripe, platform: "amazon" });
  assert.deepEqual(out, { ok: true, url: "https://checkout.stripe.com/c/pay/cs_test_abc", id: "cs_test_abc12345" });
  assert.equal(stripe.calls.length, 1);
  assert.equal(stripe.calls[0].mode, "payment");
  assert.ok(!JSON.stringify(stripe.calls[0]).includes(ENV.STRIPE_CHECKOUT_PRICE_ID), "the price is go-live's, not the card page's");
  assert.equal(stripe.calls[0].metadata.hubricon_platform, "amazon");

  const bank = fakeStripe();
  await createCheckout({ env: ENV, makeStripe: () => bank, platform: "bank" });
  assert.equal(bank.calls[0].metadata.hubricon_route, "bank");
  assert.equal(bank.calls[0].metadata.hubricon_platform, "any");
});

test("a missing key is an honest 503 and Stripe is never called", async () => {
  for (const name of CHECKOUT_ENV) {
    const env = { ...ENV, [name]: "" };
    assert.deepEqual(missingForCheckout(env), [name]);
    const out = await createCheckout({
      env, makeStripe: () => assert.fail(`Stripe must not be built without ${name}`), platform: "shopify",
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
    await createCheckout({ env: ENV, makeStripe: () => stripe, platform: "shopify", ...extra });
  }
  assert.equal(stripe.calls.length, 4);
  for (const call of stripe.calls) {
    assert.equal(call.success_url, "https://www.hubricon.com/start?session_id={CHECKOUT_SESSION_ID}");
    assert.equal(call.cancel_url, "https://www.hubricon.com/start?cancelled=1");
  }
});

test("the card page names its own product, at $1,000 a month, and promises nothing the plan does not do", () => {
  assert.equal(CARD_PRODUCT.unit_amount, 100000);
  assert.notEqual(CARD_PRODUCT.name, "Hubricon Managed Profit", "the retainer's product carries the fee guarantee");
  // the offer as the terms say it (Hagen chose "Fix both" for the live product, 2026-12-19)
  assert.match(CARD_PRODUCT.description, /\$1,000 starts it; after that, a month is \$1,000 only when what it built has brought you \$1,000 in sales or savings\./);
  assert.equal(CARD_PRODUCT.name, "Hubricon");
  // Stripe prints this to the buyer: no guarantee, no free month, no result, no time, no call.
  assert.doesNotMatch(CARD_PRODUCT.description,
    /guarantee|free|refund|void|clear|proven|results?\b|clients?\b|\bcall\b|within|days?\b|6,000|Managed Profit/i);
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

test("a platform that is none of the five routes is a 400 and Stripe is never called", async () => {
  const out = await createCheckout({
    env: ENV, makeStripe: () => assert.fail("Stripe must not be called for a bad platform"), platform: "both",
  });
  assert.equal(out.ok, false);
  assert.equal(out.status, 400);
  assert.equal(out.error, "bad_platform");
  assert.match(out.message, /Nothing was charged/);
  assert.match(out.message, /"shopify", "amazon", "bank", "prices" or "tree"/);
});
