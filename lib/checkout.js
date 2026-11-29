/**
 * The self-serve offer: $1,000 a month by card, the card saved on /start with
 * nobody from Hubricon in the loop, and charged on go-live.
 *
 * Go-live (Hagen, 29 Nov 2026: "card now, charged at go-live") is the day the
 * client's first sealed call is delivered. Checkout saves the card and starts
 * the subscription in a trial that charges nothing; the engine ends the trial
 * at go-live (`hubricon golive <client>`, or the operator's pass once the
 * first sealed call has reached them: engine golive.py), which charges the
 * first $1,000 and starts the monthly cycle from that day. The trial is set to
 * Stripe's maximum, TRIAL_BACKSTOP_DAYS, only because Stripe needs an end
 * date: a client still waiting GOLIVE_DEADLINE_DAYS after checkout is
 * cancelled with nothing charged by the operator's pass, and one whose
 * go-live will not come can be cancelled sooner (`hubricon cancel`, or their
 * own cancel link), so that date never charges anyone.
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

// Stripe's longest trial, for Checkout as for any subscription: "The maximum
// free trial length is 2 years (730 days)" (docs.stripe.com/payments/checkout/
// free-trials, read 29 Nov 2026). Go-live ends the trial long before this, and
// the deadline below cancels it long before this: Stripe only needs an end.
export const TRIAL_BACKSTOP_DAYS = 730;

// A client still waiting for go-live this many days after checkout is
// cancelled with nothing charged, and told so (the engine's operator pass,
// golive.DEADLINE_DAYS, which a test holds equal to this).
export const GOLIVE_DEADLINE_DAYS = 14;

/**
 * Printed beside the button on Stripe's card page. With a trial, Stripe's page
 * shows its own end date and "then $1,000 a month starting" that date; this
 * says what is true instead: the charge comes on go-live, nothing is charged
 * if go-live does not come in time, and the date shown is only the end Stripe
 * must be given.
 */
export const GOLIVE_NOTE =
  `Nothing is charged now. Your card is charged $1,000 the day your first sealed call is delivered, ` +
  `then once a month from that day. If no sealed call reaches you in the first ${GOLIVE_DEADLINE_DAYS} days, ` +
  `the subscription is cancelled and nothing is charged. The end date Stripe shows is the latest it allows, ` +
  `not the day you are charged.`;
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
 * creates it. Stripe's card page prints its name and description to the buyer,
 * so it is its own product: the retainer's ("Hubricon Managed Profit", "a month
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
 * The Checkout Session behind "Start my Profit Record". One subscription line
 * at the $1,000 price, card only. Stripe collects the email and the card and
 * nothing else is asked: the route /start read arrives with the button press
 * and rides on the session's metadata, as `hubricon_route` and the client's
 * platform it makes, `hubricon_platform` (it decides which files the upload
 * page asks for, and whether any model runs). No coupon field, no consent
 * box: nothing is bundled into the payment.
 *
 * The subscription starts in a trial that charges nothing (Stripe raises a $0
 * invoice and the session completes with payment_status "no_payment_required").
 * The card is always collected, so go-live can charge it; and should the card
 * be gone when the trial ends, the subscription cancels rather than billing
 * a card that is not there.
 *
 * Both ways back land on /start, whichever page pressed the button: paid on
 * /start?session_id=..., backed out on /start?cancelled=1. Only /start reads
 * either parameter, so the address is fixed rather than taken from the request
 * (a Referer cut to the origin would otherwise send a buyer to /?cancelled=1).
 * ?cancelled=1 proves nothing by itself; /start asks GET /api/checkout-session
 * before it says "No charge was made".
 */
export function checkoutParams({ priceId, base, route, platform }) {
  const r = normalRoute(route ?? platform) ?? DEFAULT_PLATFORM;
  const metadata = { hubricon_plan: PLAN, hubricon_route: r, hubricon_platform: platformOf(r) };
  return {
    mode: "subscription",
    line_items: [{ price: priceId, quantity: 1 }],
    payment_method_types: ["card"],
    payment_method_collection: "always",
    success_url: `${base}${START_PATH}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}${START_PATH}?cancelled=1`,
    custom_text: { submit: { message: GOLIVE_NOTE } },
    metadata,
    subscription_data: {
      metadata,
      trial_period_days: TRIAL_BACKSTOP_DAYS,
      trial_settings: { end_behavior: { missing_payment_method: "cancel" } },
    },
  };
}

/**
 * Has this session done its job: the card saved and the subscription made?
 * A session on the go-live trial completes with nothing to pay
 * ("no_payment_required"); one from before it, charged at once, says "paid".
 * Either way the subscription exists and the client is set up.
 */
export function cardSaved(session) {
  return Boolean(session) && session.status === "complete" &&
    (session.payment_status === "paid" || session.payment_status === "no_payment_required");
}

/** Was money taken when this session completed? Only a session from before go-live billing says yes. */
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

/** Is this Checkout Session one of ours: a subscription bought on the self-serve button? */
export function isSelfServe(session) {
  return Boolean(session) && session.mode === "subscription" && session.metadata?.hubricon_plan === PLAN;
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
  const params = checkoutParams({ priceId: env.STRIPE_CHECKOUT_PRICE_ID, base: siteBase(env), route: sells.route });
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
