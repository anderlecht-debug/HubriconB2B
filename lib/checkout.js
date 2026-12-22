/**
 * The self-serve offer: $2,500 a month by card, paid at the Stripe checkout (the button on /start, or a Meet's own
 * link) with nobody from Hubricon in the loop, and charged every month after until the client cancels.
 *
 * Hagen, 2026-12-21, on a card ("Drop it: $2,500 every month"), replacing the pay-only-when-proven months of
 * 2026-12-12: the price is $2,500 a month, charged every month, cancel online. The price is written nowhere on the
 * site or in the demo; the checkout is the first place a buyer reads it. Checkout runs in subscription mode: Stripe
 * charges the first month at signing and every month after on the same card. A cancel (POST /api/billing) ends the
 * subscription at the end of the month already paid: nothing more is charged, and nothing is refunded.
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
// The price: data/offer.json monthly_fee_usd holds the same figure, and scripts/build-pages.test.mjs fails if the
// two ever differ. Stripe charges it every month, by the price STRIPE_CHECKOUT_PRICE_ID names (scripts/stripe-setup.mjs
// makes it from CARD_PRODUCT); the pay button refuses a price that is not this figure a month (priceProblem).
export const MONTHLY_FEE_USD = 2500;
// What /start read before the button was pressed. "tree" is what every page sends: an invoice
// export read on /start, or the pay button on a Meet's own link; its setup is the owner app's
// (/app: 01 your sales, 02 your bank), never the upload page. "bank" and "prices"
// are an owner's bank statement or the prices they typed, sent to the upload page. Every route
// files the client as platform 'any' (migration 20261129000001).
export const TREE_ROUTE = "tree";
export const DEFAULT_ROUTE = TREE_ROUTE;
export const ROUTES = ["bank", "prices", TREE_ROUTE];
export const BY_HAND_PLATFORM = "any";
const PLATFORM_OF = { bank: BY_HAND_PLATFORM, prices: BY_HAND_PLATFORM, [TREE_ROUTE]: BY_HAND_PLATFORM };
/** The client's platform for a route: 'any' for a bank statement, typed prices or a distributor's tree. */
export const platformOf = (route) => PLATFORM_OF[route] ?? null;
export const DEFAULT_BASE = "https://www.hubricon.com";
export const START_PATH = "/start";

/** Dollars as a buyer reads them: "$2,500". */
export const dollars = (usd) => `$${Number(usd).toLocaleString("en-US")}`;
/** Printed beside the button on Stripe's card page: what the card is charged, and when, for the price on that page. */
export const goliveNote = (usd = MONTHLY_FEE_USD) =>
  `${dollars(usd)} is charged today and every month after, on this card. Cancel online any time with the link in your ` +
  `welcome email: the month you've paid for runs to its end, and nothing more is charged.`;
/** The subscription's description, shown in the Stripe dashboard. */
export const paymentDescription = (usd = MONTHLY_FEE_USD) => `Hubricon: ${dollars(usd)} a month`;
// Said to a buyer whenever the button cannot take a card. /start prints the
// same sentence (State D), so the page and the API never disagree.
export const NOT_SWITCHED_ON = "Card payment is not switched on yet. Nothing was charged.";

// Everything the whole chain needs: the button, the webhook that provisions,
// and the email with the upload link. The button refuses to take a card unless
// all of it is there, so nobody pays into a half-configured deploy.
export const CHECKOUT_ENV = [
  "STRIPE_SECRET_KEY",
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
 * The product and price the subscription is made of, as scripts/stripe-setup.mjs creates them (STRIPE_CHECKOUT_PRICE_ID
 * names the price): Stripe prints its name and description on the card page, the invoices and the receipts the buyer
 * gets, so they say the offer in its own words.
 */
export const CARD_PRODUCT = {
  name: "Hubricon",
  description: "An AI engineer that builds what your business is missing, alongside the software you already run. Billed monthly; cancel online.",
  unit_amount: MONTHLY_FEE_USD * 100,
  nickname: "Hubricon, card, monthly",
};
/**
 * What is wrong with a price checkout would charge, or null when it is MONTHLY_FEE_USD in dollars, every
 * month: a price left from an earlier offer never reaches a buyer.
 */
export function priceProblem(price) {
  if (!price) return "the price could not be read";
  if (price.active === false) return `price ${price.id} is archived`;
  if (price.currency !== "usd" || price.unit_amount !== CARD_PRODUCT.unit_amount || price.recurring?.interval !== "month" ||
      (price.recurring?.interval_count ?? 1) !== 1) {
    return `price ${price.id} is not $${MONTHLY_FEE_USD.toLocaleString("en-US")} a month: run npm run stripe:setup`;
  }
  return null;
}

/** The lookup key the monthly price carries in Stripe (scripts/stripe-setup.mjs sets it), so checkout finds the price
 *  without a website setting: STRIPE_CHECKOUT_PRICE_ID, when set and right, is used first. */
export const PRICE_LOOKUP_KEY = "hubricon_monthly";

/**
 * The price a card page charges: the one STRIPE_CHECKOUT_PRICE_ID names when it is MONTHLY_FEE_USD a month, otherwise
 * the active price under PRICE_LOOKUP_KEY. Resolves to { price } or { problem }: a price left from an earlier offer
 * never reaches a buyer.
 */
export async function chargedPrice(stripe, env) {
  let problem = null;
  if (env.STRIPE_CHECKOUT_PRICE_ID) {
    const named = await stripe.prices.retrieve(env.STRIPE_CHECKOUT_PRICE_ID);
    problem = priceProblem(named);
    if (!problem) return { price: named };
  }
  const [found] = (await stripe.prices.list({ lookup_keys: [PRICE_LOOKUP_KEY], active: true, limit: 1 })).data ?? [];
  const wrong = found ? priceProblem(found) : `no active price carries the lookup key ${PRICE_LOOKUP_KEY}: run npm run stripe:setup`;
  return wrong ? { problem: problem ?? wrong } : { price: found };
}

/**
 * A price code: six lowercase letters and digits a pay link may end in (/pay/<business>/<code>). It names another
 * active monthly price in Stripe, by the lookup key "hubricon_<code>". What a code charges is written in Stripe only,
 * never in this repository or on a page.
 */
export const PRICE_CODE = /^[a-z0-9]{6}$/;
export const codeKey = (code) => `hubricon_${code}`;
/** Is this lookup key a price code's? scripts/stripe-setup.mjs leaves those prices alone. */
export const isCodeKey = (key) => typeof key === "string" && key.startsWith("hubricon_") && PRICE_CODE.test(key.slice(9));

/**
 * The price a code names: { price }, { unknown: true } when no active price carries it, or { problem } when the price is
 * not whole dollars every month, up to MONTHLY_FEE_USD. It never falls back to another price: a buyer is charged what
 * they were told, or nothing.
 */
export async function codedPrice(stripe, code) {
  if (!PRICE_CODE.test(code)) return { unknown: true };
  const [found] = (await stripe.prices.list({ lookup_keys: [codeKey(code)], active: true, limit: 1 })).data ?? [];
  if (!found) return { unknown: true };
  const cents = found.unit_amount;
  const right = found.lookup_key === codeKey(code) && found.currency === "usd" && found.recurring?.interval === "month" &&
    (found.recurring.interval_count ?? 1) === 1 && Number.isInteger(cents) && cents > 0 && cents % 100 === 0 && cents <= CARD_PRODUCT.unit_amount;
  return right ? { price: found } : { problem: `price ${found.id} is not a monthly price a pay link can charge` };
}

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

export function normalRoute(value) {
  const v = String(value ?? "").trim().toLowerCase();
  return ROUTES.includes(v) ? v : null;
}

/**
 * The `platform` field of the pay button's request: the route /start read,
 * "bank", "prices" or "tree". Absent or empty means "tree" (what a bare form post
 * sends); anything else is refused, so a typo in the page never charges a card.
 * Resolves to { ok, route, platform }: the route as sent, and the client's
 * platform it records ('any').
 */
export function parsePlatform(value) {
  if (value === undefined || value === null || value === "") {
    return { ok: true, route: DEFAULT_ROUTE, platform: platformOf(DEFAULT_ROUTE) };
  }
  const route = typeof value === "string" ? normalRoute(value) : null;
  return route ? { ok: true, route, platform: platformOf(route) } : { ok: false, route: null, platform: null };
}

/**
 * The Checkout Session behind the pay button: subscription mode, card only. Stripe makes a customer, charges the
 * first month and subscribes the card to the price chargedPrice finds, MONTHLY_FEE_USD a month, or the one a pay link's
 * code names (createCheckout reads it first and refuses any other); `usd` is that price, so the words match the charge. Nothing else is asked: the route /start read arrives
 * with the button press and rides on the session's metadata (and the subscription's), as `hubricon_route` and the
 * client's platform it makes, `hubricon_platform` (the route decides which setup the buyer is sent to). No coupon
 * field, no consent box, no trial: the session completes with payment_status "paid".
 *
 * Both ways back land on /start, whichever page pressed the button: paid on /start?session_id=..., backed out on
 * /start?cancelled=1. Only /start reads either parameter, so the address is fixed rather than taken from the
 * request (a Referer cut to the origin would otherwise send a buyer to /?cancelled=1). ?cancelled=1 proves nothing
 * by itself; /start asks GET /api/checkout-session before it says "No charge was made".
 */
export function checkoutParams({ base, route, platform, prospect, price, usd = MONTHLY_FEE_USD }) {
  const r = normalRoute(route ?? platform) ?? DEFAULT_ROUTE;
  const who = prospectFor(prospect);
  const metadata = { hubricon_plan: PLAN, hubricon_route: r, hubricon_platform: platformOf(r), ...prospectMetadata(who) };
  return {
    mode: "subscription",
    payment_method_types: ["card"],
    // a pay link from the call (/pay?...&email=) fills the email Stripe asks for; the button on /start asks it as before
    ...(who.email ? { customer_email: who.email } : {}),
    line_items: [{ price, quantity: 1 }],
    success_url: `${base}${START_PATH}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}${START_PATH}?cancelled=1`,
    custom_text: { submit: { message: goliveNote(usd) } },
    metadata,
    subscription_data: { metadata, description: paymentDescription(usd) },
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

/** Has this session done its job: the first month paid and the subscription made? */
export function cardSaved(session) {
  return Boolean(session) && session.status === "complete" && session.payment_status === "paid";
}

/** The client's platform a paid session records: 'any', the only one there is. */
export function readPlatform(session) {
  return platformOf(normalRoute(session?.metadata?.hubricon_route)) ?? BY_HAND_PLATFORM;
}

/** What /start had read when the button was pressed, or null for a session from an earlier offer. */
export function readRoute(session) {
  return normalRoute(session?.metadata?.hubricon_route);
}

/** Is this Checkout Session one of ours: the monthly plan bought on the self-serve button? */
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
 *   { ok: false, status: 404, error, message } a price code no active price carries
 *   { ok: false, status: 503, error, message } not switched on (a key is missing)
 *   { ok: false, status: 502, error, message } Stripe refused or could not be reached
 * `makeStripe` is only called once the environment is complete.
 */
export async function createCheckout({ env, makeStripe, platform, prospect, code = "" }) {
  const sells = parsePlatform(platform);
  if (!sells.ok) {
    return {
      ok: false, status: 400, error: "bad_platform",
      message: 'platform must be "bank", "prices" or "tree". Nothing was charged.',
    };
  }
  const missing = missingForCheckout(env);
  if (missing.length > 0) {
    return { ok: false, status: 503, error: "not_configured", message: NOT_SWITCHED_ON, missing };
  }
  try {
    const stripe = makeStripe();
    const { price, problem, unknown } = code ? await codedPrice(stripe, code) : await chargedPrice(stripe, env);
    if (unknown) return { ok: false, status: 404, error: "bad_code", message: "This link is not complete. Nothing was charged. Ask for a new one." };
    if (problem) {
      console.error(`checkout: ${problem}`);
      return { ok: false, status: 503, error: "not_configured", message: NOT_SWITCHED_ON, missing: [] };
    }
    const params = checkoutParams({ base: siteBase(env), route: sells.route, prospect, price: price.id, usd: price.unit_amount / 100 });
    const session = await stripe.checkout.sessions.create(params);
    if (!session?.url) throw new Error("Stripe returned no checkout URL");
    return { ok: true, url: session.url, id: session.id };
  } catch (err) {
    return {
      ok: false, status: 502, error: "stripe_error", detail: err?.message ?? String(err),
      message: "The card page could not be opened. Nothing was charged. Press the button again.",
    };
  }
}
