/**
 * The self-serve offer: $1,000 by card to start, paid on /start (or on a Meet's
 * own link) with nobody from Hubricon in the loop, and after that $1,000 only
 * for a month Hubris has made the client $1,000.
 *
 * Hagen, 12 Dec 2026 (one offer everywhere, replacing the money back of 6 Dec):
 * "after their first $1,000 charge, which is their initiation. They will never
 * be charged again until that $1,000 is proven every single month." Checkout
 * runs in payment mode. It charges the first $1,000 at signing, saves the card
 * for later charges (setup_future_usage "off_session") and makes no
 * subscription. The first $1,000 pays for the first month and is kept. Each
 * call Hubris makes is graded on the client's own files over the
 * GRADED_OVER_DAYS after it goes out (lib/agent.js MEASURE_AFTER_DAYS). Each
 * month after the first runs MONTH_DAYS; when the calls made in it prove
 * $1,000 once graded, the engine charges $1,000 for that month on the saved
 * card, off session (engine golive.settle_month, the operator's hourly pass).
 * A month not proven by its day MONTH_DECIDED_DAY is free. A cancel
 * (POST /api/billing) marks the client cancelled and detaches the card: nothing
 * more is charged, and nothing is refunded.
 *
 * This file holds everything about it that needs no network: the plan's
 * constants, the Checkout Session the pay button asks Stripe for, and the two
 * links a paying client is handed (their upload page and their cancel link).
 * api/checkout.js, api/checkout-session.js, api/billing.js and
 * lib/provision.js all build on it, and lib/checkout.test.mjs runs it.
 *
 * Both links are derived, not stored:
 *
 *   upload token = HMAC(CHECKOUT_TOKEN_SECRET, "upload:" + Checkout session id)
 *   cancel key   = HMAC(CHECKOUT_TOKEN_SECRET, "billing:" + client id)
 *
 * so the webhook and the page that the buyer lands back on, which race each
 * other, both arrive at the same upload link without either having to read
 * what the other wrote. Only the token's SHA-256 is stored (private.
 * intake_tokens), exactly as for every other upload link.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const PLAN = "self_serve";
export const MONTHLY_FEE_USD = 1000;
// A month runs this many days, the first from the charge at signing: the calls made in a month after the
// first decide whether it is charged (engine golive.MONTH_DAYS; data/offer.json month_days).
export const MONTH_DAYS = 30;
// Each call is graded on the client's own files over this many days after it goes out (lib/agent.js MEASURE_AFTER_DAYS).
export const GRADED_OVER_DAYS = 30;
// A month is decided once its calls are graded, and on this day after it began at the latest: not
// proven by then, it is free (engine golive.MONTH_DECIDED_DAY; data/offer.json month_decided_day).
export const MONTH_DECIDED_DAY = 75;
// What the charge at signing carries on its PaymentIntent, so the engine finds it (engine billing.FIRST_MONTH).
export const FIRST_MONTH = "first_month";
// The two stores a card client can sell on.
export const PLATFORMS = ["shopify", "amazon"];
export const DEFAULT_PLATFORM = "shopify";
// What /start read before the button was pressed: a store's export, or (the
// referee offer, 29 Nov 2026) an owner-operator's bank statement or the prices
// they typed. Either of the last two files the client as platform 'any', the
// owner-operator with no store (migration 20261129000001), whose first call is
// prepared by hand: no Amazon or Shopify model runs for them (engine
// selfserve.py BY_HAND). "tree" is the distributor's route (the master build
// plan, 2026-12-02): an invoice export read on /start, or the pay button on a
// Meet's own link. It files as 'any' too, and its setup is the owner app's
// (/app: 01 your sales, 02 your bank, 03 your rules), never the upload page.
export const TREE_ROUTE = "tree";
export const ROUTES = ["shopify", "amazon", "bank", "prices", TREE_ROUTE];
export const BY_HAND_PLATFORM = "any";
const PLATFORM_OF = { shopify: "shopify", amazon: "amazon", bank: BY_HAND_PLATFORM, prices: BY_HAND_PLATFORM, [TREE_ROUTE]: BY_HAND_PLATFORM };
/** The client's platform for a route: the store itself, or 'any' for a bank statement, typed prices or a distributor's tree. */
export const platformOf = (route) => PLATFORM_OF[route] ?? null;
export const DEFAULT_BASE = "https://www.hubricon.com";
export const START_PATH = "/start";

/**
 * Printed beside the button on Stripe's card page, which names the $1,000 but
 * not what happens after it: a month is charged only once it is proven.
 */
export const GOLIVE_NOTE =
  `$1,000 is charged now, it starts everything, and your card is saved. After that, you only pay in a month ` +
  `Hubris has brought you $1,000 in sales or savings: each move is graded on your own numbers over the ${GRADED_OVER_DAYS} days after it, ` +
  `and a month whose moves prove $1,000 is charged $1,000 that day. A month that doesn't, you don't pay for. ` +
  `Cancel online with the link in your welcome email.`;
// The PaymentIntent's description, shown in the Stripe dashboard beside the charge.
export const PAYMENT_DESCRIPTION =
  `Hubricon: first month, $1,000; after it, $1,000 only for a month whose moves prove $1,000`;
// The line on Stripe's card page and the receipt: what the $1,000 is for.
export const FIRST_MONTH_PRODUCT = {
  name: "Hubricon, your first month",
  description: "It starts everything. After it, you only pay in a month Hubris has brought you $1,000 in sales or savings on your own " +
    "numbers.",
};
// Said to a buyer whenever the button cannot take a card. /start prints the
// same sentence (State D), so the page and the API never disagree.
export const NOT_SWITCHED_ON = "Card payment is not switched on yet. Nothing was charged.";

// Everything the whole chain needs: the button, the webhook that provisions,
// and the email with the upload link. The button refuses to take a card unless
// all of it is there, so nobody pays into a half-configured deploy.
export const CHECKOUT_ENV = [
  "STRIPE_SECRET_KEY",
  "STRIPE_CHECKOUT_PRICE_ID",
  "STRIPE_WEBHOOK_SECRET",
  "CHECKOUT_TOKEN_SECRET",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "RESEND_API_KEY",
];

export function missingForCheckout(env) {
  return CHECKOUT_ENV.filter((name) => !env[name]);
}

/**
 * The product behind STRIPE_CHECKOUT_PRICE_ID, as scripts/stripe-setup.mjs
 * creates it: the price go-live subscribes the saved card to. Stripe prints its
 * name and description on the invoices and receipts the buyer gets, so it is
 * its own product: the retainer's ("Hubricon Managed Profit", "a month
 * is invoiced only when your Record measured more than the $6,000 fee")
 * would tell a card buyer something untrue.
 */
export const CARD_PRODUCT = {
  name: "Hubricon",
  description: "Every move written down with its expected dollars before you make it, and graded on your own " +
               "later reports. $1,000 a month by card. Cancel from the link in your welcome email.",
  unit_amount: MONTHLY_FEE_USD * 100,
  nickname: "Hubricon, card, monthly",
};
/** CARD_PRODUCT's name before 2026-12-19, when Hagen said "Yes, that would be the correct name. That's the business."
 *  to "Hubricon"; the live product was renamed that day. "Profit Record" claimed more than was counted, and "Record"
 *  went with the owner app's old words. scripts/stripe-setup.mjs renames a product it finds under it. */
export const CARD_PRODUCT_WAS = "Hubricon Profit Record";

/**
 * What is wrong with the account's default customer portal for the cancel link
 * (api/billing.js), as lines the founder can act on in the dashboard. Empty when
 * it is right. The confirm page and the welcome email say the paid month runs
 * to its end, so a cancel must take effect at the end of the billing period.
 */
export function portalProblems(config) {
  const where = "Settings → Billing → Customer portal";
  if (!config) return [`no customer portal is saved: ${where}, then Save`];
  const out = [];
  const cancel = config.features?.subscription_cancel ?? {};
  if (!cancel.enabled) out.push(`${where}: turn on Cancel subscriptions`);
  else if (cancel.mode !== "at_period_end") out.push(`${where}: cancel "At the end of the billing period", not immediately`);
  if (config.features?.subscription_update?.enabled) out.push(`${where}: turn off Switch plans (there is one price)`);
  return out;
}

/** The site's own address, from the same variable the engine builds its links with. */
export function siteBase(env = {}) {
  const raw = String(env.INTAKE_BASE_URL || DEFAULT_BASE).trim().replace(/\/+$/, "");
  return /^https?:\/\/[^\s/]+/i.test(raw) ? raw : DEFAULT_BASE;
}

export function normalPlatform(value) {
  const v = String(value ?? "").trim().toLowerCase();
  return PLATFORMS.includes(v) ? v : null;
}

export function normalRoute(value) {
  const v = String(value ?? "").trim().toLowerCase();
  return ROUTES.includes(v) ? v : null;
}

/**
 * The `platform` field of the pay button's request: the route /start read,
 * "shopify", "amazon", "bank", "prices" or "tree". Absent or empty means Shopify (what
 * a bare form post sends); anything else is refused, so a typo in the page can
 * never quietly file an owner-operator as a Shopify store. Resolves to
 * { ok, route, platform }: the route as sent, and the client's platform it
 * records ('any' for a bank statement, typed prices or a distributor's tree).
 */
export function parsePlatform(value) {
  if (value === undefined || value === null || value === "") {
    return { ok: true, route: DEFAULT_PLATFORM, platform: DEFAULT_PLATFORM };
  }
  const route = typeof value === "string" ? normalRoute(value) : null;
  return route ? { ok: true, route, platform: platformOf(route) } : { ok: false, route: null, platform: null };
}

/**
 * The Checkout Session behind the pay button: payment mode, card only. Stripe
 * charges the first month's $1,000 on a new customer and saves the card on it
 * for later charges, and nothing else is asked: the route /start read arrives
 * with the button press and rides on the session's metadata (and the
 * PaymentIntent's), as `hubricon_route` and the client's platform it makes,
 * `hubricon_platform` (it decides which files the upload page asks for, and
 * whether any model runs). No coupon field, no consent box.
 *
 * No subscription and no trial: the session completes with payment_status
 * "paid", the PaymentIntent marked hubricon_charge=first_month so the engine
 * finds it (engine billing.first_month), and the only thing that charges the
 * card after it is a proven month's charge (engine golive.settle_month). The monthly price, STRIPE_CHECKOUT_PRICE_ID, is not on
 * this session; the button still refuses without it, because go-live needs it.
 *
 * Both ways back land on /start, whichever page pressed the button: paid on
 * /start?session_id=..., backed out on /start?cancelled=1. Only /start reads
 * either parameter, so the address is fixed rather than taken from the request
 * (a Referer cut to the origin would otherwise send a buyer to /?cancelled=1).
 * ?cancelled=1 proves nothing by itself; /start asks GET /api/checkout-session
 * before it says "No charge was made".
 */
export function checkoutParams({ base, route, platform, prospect }) {
  const r = normalRoute(route ?? platform) ?? DEFAULT_PLATFORM;
  const who = prospectFor(prospect);
  const metadata = { hubricon_plan: PLAN, hubricon_route: r, hubricon_platform: platformOf(r), ...prospectMetadata(who) };
  return {
    mode: "payment",
    payment_method_types: ["card"],
    customer_creation: "always",
    // a pay link from the call (/pay?...&email=) fills the email Stripe asks for; the button on /start asks it as before
    ...(who.email ? { customer_email: who.email } : {}),
    line_items: [{
      price_data: { currency: "usd", unit_amount: MONTHLY_FEE_USD * 100, product_data: FIRST_MONTH_PRODUCT },
      quantity: 1,
    }],
    success_url: `${base}${START_PATH}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}${START_PATH}?cancelled=1`,
    custom_text: { submit: { message: GOLIVE_NOTE } },
    metadata,
    payment_intent_data: {
      setup_future_usage: "off_session",
      metadata: { ...metadata, hubricon_charge: FIRST_MONTH },
      description: PAYMENT_DESCRIPTION,
    },
  };
}

/**
 * Who a pay link from the call is for (GET /pay?for=&first=&city=&email=, the link Hagen drops in the Meet chat,
 * lib/demo.js payLink): the business, the owner's first name and city Hagen typed for the demo, and an email when
 * he has one. Each trimmed, cut to its length and left out when empty; an email that does not look like one is
 * left out, so Stripe simply asks for it. Nothing here is a question on the card page: the business, the name and
 * the city ride on the session's metadata, and the webhook writes them on the Stripe customer (lib/stripe_events.js
 * customerDetails), so the customer in Stripe carries the business's name, not only the cardholder's.
 */
export const PROSPECT_MAX = { business: 80, first: 40, city: 40 };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function prospectFor(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [key, max] of Object.entries(PROSPECT_MAX)) {
    // control characters out, spaces collapsed: what reaches Stripe is one plain line
    const v = typeof raw[key] === "string" ? raw[key].replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
    if (v) out[key] = v;
  }
  const email = typeof raw.email === "string" ? raw.email.trim().toLowerCase() : "";
  if (EMAIL.test(email) && email.length <= 254) out.email = email;
  return out;
}
/**
 * The business a pay link's slug names (hubricon.com/pay/trinity-produce-co, lib/demo.js paySlug): its words with a
 * capital each, "Trinity Produce Co". Anything that is not a slug as paySlug makes one names nobody ("").
 */
export function businessFromSlug(slug) {
  const s = String(slug ?? "").trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) || s.length > 60) return "";
  return s.split("-").map((w) => (w === "and" ? w : w[0].toUpperCase() + w.slice(1))).join(" ");
}

/** The metadata keys a prospect rides on (the session's and the PaymentIntent's): hubricon_business, _first, _city. */
export const prospectMetadata = (who) => Object.fromEntries(
  Object.keys(PROSPECT_MAX).filter((k) => who?.[k]).map((k) => [`hubricon_${k}`, who[k]]));

/**
 * Has this session done its job: the first month paid and the card saved? A
 * payment session says "paid"; a setup session from 2 to 6 Dec 2026 completed
 * with nothing to pay ("no_payment_required"), as did a subscription session
 * before it ("paid"). Any of them sets the client up.
 */
export function cardSaved(session) {
  return Boolean(session) && session.status === "complete" &&
    (session.payment_status === "paid" || session.payment_status === "no_payment_required");
}

/** Was money taken when this session completed? Yes for a payment session (the first month); never for a setup one. */
export const chargedAtCheckout = (session) => session?.payment_status === "paid";

/**
 * The client's platform a paid session records: a store, or 'any' for an
 * owner-operator. A session from before the route was recorded says its store.
 */
export function readPlatform(session) {
  const said = String(session?.metadata?.hubricon_platform ?? "").trim().toLowerCase();
  if (said === BY_HAND_PLATFORM) return BY_HAND_PLATFORM;
  return normalPlatform(said) ?? platformOf(normalRoute(session?.metadata?.hubricon_route)) ?? DEFAULT_PLATFORM;
}

/** What /start had read when the button was pressed; a session from before routes were recorded gives its store. */
export function readRoute(session) {
  const route = normalRoute(session?.metadata?.hubricon_route);
  if (route) return route;
  const platform = readPlatform(session);
  return PLATFORMS.includes(platform) ? platform : null;
}

/** Is this Checkout Session one of ours: the first month paid on the self-serve button (or, before 6 Dec 2026, a card saved, or a subscription bought, on it)? */
export function isSelfServe(session) {
  return Boolean(session) && ["payment", "setup", "subscription"].includes(session.mode) &&
    session.metadata?.hubricon_plan === PLAN;
}

export const SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]{8,250}$/;

const hmac = (secret, text) => createHmac("sha256", secret).update(text).digest("base64url");

/** The upload link's token for one paid Checkout Session. 43 characters, the same every time it is asked. */
export function uploadToken(secret, sessionId) {
  if (!secret) throw new Error("CHECKOUT_TOKEN_SECRET not set");
  return hmac(secret, `upload:${sessionId}`);
}

/** What private.intake_tokens stores for a token (lib/token.js hashes the same way when a link is opened). */
export const tokenHash = (token) => createHash("sha256").update(token).digest("hex");

export const uploadUrl = (base, token) => `${base}/intake?t=${token}`;

export function billingKey(secret, clientId) {
  if (!secret) throw new Error("CHECKOUT_TOKEN_SECRET not set");
  return hmac(secret, `billing:${clientId}`);
}

/** The cancel link in the welcome email. It needs no sign-in and never expires. */
export function billingUrl(base, secret, clientId) {
  return `${base}/api/billing?c=${clientId}&k=${billingKey(secret, clientId)}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function verifyBillingKey(secret, clientId, key) {
  if (!secret || typeof clientId !== "string" || typeof key !== "string" || !UUID.test(clientId)) return false;
  const want = Buffer.from(billingKey(secret, clientId));
  const got = Buffer.from(key);
  return want.length === got.length && timingSafeEqual(want, got);
}

/**
 * Ask Stripe for the card page. Resolves to
 *   { ok: true, url, id }                      the hosted Checkout page and its session id
 *   { ok: false, status: 400, error, message } a platform that is not one of ROUTES
 *   { ok: false, status: 503, error, message } not switched on (a key is missing)
 *   { ok: false, status: 502, error, message } Stripe refused or could not be reached
 * `makeStripe` is only called once the environment is complete.
 */
export async function createCheckout({ env, makeStripe, platform, prospect }) {
  const sells = parsePlatform(platform);
  if (!sells.ok) {
    return {
      ok: false, status: 400, error: "bad_platform",
      message: 'platform must be "shopify", "amazon", "bank", "prices" or "tree". Nothing was charged.',
    };
  }
  const missing = missingForCheckout(env);
  if (missing.length > 0) {
    return { ok: false, status: 503, error: "not_configured", message: NOT_SWITCHED_ON, missing };
  }
  const params = checkoutParams({ base: siteBase(env), route: sells.route, prospect });
  try {
    const session = await makeStripe().checkout.sessions.create(params);
    if (!session?.url) throw new Error("Stripe returned no checkout URL");
    return { ok: true, url: session.url, id: session.id };
  } catch (err) {
    return {
      ok: false, status: 502, error: "stripe_error", detail: err?.message ?? String(err),
      message: "The card page could not be opened. Nothing was charged. Press the button again.",
    };
  }
}
