/**
 * The self-serve offer: $1,000 a month by card, the card saved on /start with
 * nobody from Hubricon in the loop, and charged on go-live.
 *
 * Go-live (Hagen, 29 Nov 2026: "card now, charged at go-live") is the day the
 * client's first sealed call is delivered. Checkout runs in setup mode: Stripe
 * saves the card and makes no subscription, so nothing exists in Stripe that
 * could charge it, and Stripe's page shows no trial and no date. The engine
 * makes the $1,000 monthly subscription on the saved card at go-live
 * (`hubricon call` the moment it delivers the first sealed call, or
 * `hubricon golive <client>`, or the operator's pass: engine golive.py), and
 * its first invoice is charged at once, monthly from that day. A client with
 * no call delivered GOLIVE_DEADLINE_DAYS after checkout is marked expired and
 * told nothing was charged; with no subscription, there is nothing to cancel,
 * so that backstop needs no key, no webhook and no hourly job. A cancel before
 * go-live (POST /api/billing) marks the client cancelled and detaches the card.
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
// The two stores a card client can sell on.
export const PLATFORMS = ["shopify", "amazon"];
export const DEFAULT_PLATFORM = "shopify";
// What /start read before the button was pressed: a store's export, or (the
// referee offer, 29 Nov 2026) an owner-operator's bank statement or the prices
// they typed. Either of the last two files the client as platform 'any', the
// owner-operator with no store (migration 20261129000001), whose first call is
// prepared by hand: no Amazon or Shopify model runs for them (engine
// selfserve.py BY_HAND).
export const ROUTES = ["shopify", "amazon", "bank", "prices"];
export const BY_HAND_PLATFORM = "any";
const PLATFORM_OF = { shopify: "shopify", amazon: "amazon", bank: BY_HAND_PLATFORM, prices: BY_HAND_PLATFORM };
/** The client's platform for a route: the store itself, or 'any' for a bank statement or typed prices. */
export const platformOf = (route) => PLATFORM_OF[route] ?? null;
export const DEFAULT_BASE = "https://www.hubricon.com";
export const START_PATH = "/start";

// A client with no sealed call delivered this many days after checkout is
// marked expired with nothing charged, and told so (the engine's operator
// pass, golive.DEADLINE_DAYS, which a test holds equal to this).
export const GOLIVE_DEADLINE_DAYS = 14;

/**
 * Printed beside the button on Stripe's card page. In setup mode the page
 * saves a card and names no price, trial or date, so this says what the card
 * is saved for and when it is charged.
 */
export const GOLIVE_NOTE =
  `Nothing is charged now: your card is saved. It is charged $1,000 the day your first sealed call is ` +
  `delivered to you, then once a month from that day. If no sealed call reaches you in the first ` +
  `${GOLIVE_DEADLINE_DAYS} days, nothing is ever charged. Cancel online with the link in your welcome email.`;
// The SetupIntent's description, shown in the Stripe dashboard beside the saved card.
export const SETUP_DESCRIPTION = "Hubricon Profit Record: card saved, charged $1,000 a month from the first sealed call";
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
 * is invoiced only when your Profit Record measured more than the $6,000 fee")
 * would tell a card buyer something untrue.
 */
export const CARD_PRODUCT = {
  name: "Hubricon Profit Record",
  description: "Every move written down with its expected dollars before you make it, and graded on your own " +
               "later reports. $1,000 a month by card. Cancel from the link in your welcome email.",
  unit_amount: MONTHLY_FEE_USD * 100,
  nickname: "Profit Record, card, monthly",
};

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
 * "shopify", "amazon", "bank" or "prices". Absent or empty means Shopify (what
 * a bare form post sends); anything else is refused, so a typo in the page can
 * never quietly file an owner-operator as a Shopify store. Resolves to
 * { ok, route, platform }: the route as sent, and the client's platform it
 * records ('any' for a bank statement or typed prices).
 */
export function parsePlatform(value) {
  if (value === undefined || value === null || value === "") {
    return { ok: true, route: DEFAULT_PLATFORM, platform: DEFAULT_PLATFORM };
  }
  const route = typeof value === "string" ? normalRoute(value) : null;
  return route ? { ok: true, route, platform: platformOf(route) } : { ok: false, route: null, platform: null };
}

/**
 * The Checkout Session behind "Start my Profit Record": setup mode, card only.
 * Stripe saves the card on a new customer and nothing else is asked: the
 * route /start read arrives with the button press and rides on the session's
 * metadata (and the SetupIntent's), as `hubricon_route` and the client's
 * platform it makes, `hubricon_platform` (it decides which files the upload
 * page asks for, and whether any model runs). No coupon field, no consent
 * box: nothing is bundled into the card.
 *
 * No subscription, no invoice and no trial: the session completes with
 * payment_status "no_payment_required", and the only thing that can ever
 * charge the card is the subscription go-live makes on it (engine golive.py).
 * The price, STRIPE_CHECKOUT_PRICE_ID, is not on this session; the button
 * still refuses without it, because go-live needs it.
 *
 * Both ways back land on /start, whichever page pressed the button: paid on
 * /start?session_id=..., backed out on /start?cancelled=1. Only /start reads
 * either parameter, so the address is fixed rather than taken from the request
 * (a Referer cut to the origin would otherwise send a buyer to /?cancelled=1).
 * ?cancelled=1 proves nothing by itself; /start asks GET /api/checkout-session
 * before it says "No charge was made".
 */
export function checkoutParams({ base, route, platform }) {
  const r = normalRoute(route ?? platform) ?? DEFAULT_PLATFORM;
  const metadata = { hubricon_plan: PLAN, hubricon_route: r, hubricon_platform: platformOf(r) };
  return {
    mode: "setup",
    payment_method_types: ["card"],
    customer_creation: "always",
    success_url: `${base}${START_PATH}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}${START_PATH}?cancelled=1`,
    custom_text: { submit: { message: GOLIVE_NOTE } },
    metadata,
    setup_intent_data: { metadata, description: SETUP_DESCRIPTION },
  };
}

/**
 * Has this session done its job: the card saved? A setup session completes
 * with nothing to pay ("no_payment_required"); a subscription session from
 * before setup mode, charged at once, says "paid". Either way the client is
 * set up.
 */
export function cardSaved(session) {
  return Boolean(session) && session.status === "complete" &&
    (session.payment_status === "paid" || session.payment_status === "no_payment_required");
}

/** Was money taken when this session completed? Never in setup mode; only a session from before it says yes. */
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

/** Is this Checkout Session one of ours: a card saved on the self-serve button (or, before setup mode, a subscription bought on it)? */
export function isSelfServe(session) {
  return Boolean(session) && (session.mode === "setup" || session.mode === "subscription") &&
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
export async function createCheckout({ env, makeStripe, platform }) {
  const sells = parsePlatform(platform);
  if (!sells.ok) {
    return {
      ok: false, status: 400, error: "bad_platform",
      message: 'platform must be "shopify", "amazon", "bank" or "prices". Nothing was charged.',
    };
  }
  const missing = missingForCheckout(env);
  if (missing.length > 0) {
    return { ok: false, status: 503, error: "not_configured", message: NOT_SWITCHED_ON, missing };
  }
  const params = checkoutParams({ base: siteBase(env), route: sells.route });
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
