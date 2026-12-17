/**
 * One-shot Stripe setup for Hubricon.
 *
 *   npm install
 *   npm run stripe:setup          (reads STRIPE_SECRET_KEY from .env)
 *
 * On a fresh account (since 2026-11-29, when the business moved to a new Stripe
 * account) it sets up the $1,000 card plan only: its product and price, the
 * webhook, and the checks the card plan needs. The retired $6,000 Managed Profit
 * product is touched only when the account already has it, or with
 * --managed-profit.
 *
 * Idempotent: reuses the product, price and webhook endpoint when they exist,
 * and brings an existing endpoint's events up to what the handler reads.
 * STRIPE_PRICE_ID and a new endpoint's STRIPE_WEBHOOK_SECRET are written into
 * .env, never printed, so neither lands in a terminal log or a chat.
 * Ends with a checklist of what it could verify and what only you can do.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import Stripe from "stripe";
import { WEBHOOK_EVENTS } from "../lib/stripe_events.js";
import { CARD_PRODUCT, CARD_PRODUCT_WAS, portalProblems } from "../lib/checkout.js";

const ENV_FILE = new URL("../.env", import.meta.url);

/** Set NAME=value in .env, replacing the line (or its commented example) if there is one. */
function remember(name, value) {
  const text = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8") : "";
  const line = new RegExp(`^#?\\s*${name}=.*$`, "m");
  const next = line.test(text) ? text.replace(line, `${name}=${value}`)
                               : `${text}${text.endsWith("\n") || !text ? "" : "\n"}${name}=${value}\n`;
  if (next !== text) writeFileSync(ENV_FILE, next);
  return next !== text;
}

const key = process.env.STRIPE_SECRET_KEY;
if (!key) {
  console.error("Set STRIPE_SECRET_KEY in .env before running: the account's secret key (Developers → API keys → " +
                "Secret key) works. A restricted key needs write access to Products, Prices, Webhook Endpoints, " +
                "Customers, Payment Methods, Setup Intents, Subscriptions, Invoices, Credit Notes, Checkout Sessions and Customer portal, and read " +
                "access to Payment Method Configurations.");
  process.exit(1);
}
const stripe = new Stripe(key);
const live = /^(sk|rk)_live_/.test(key);

const PRODUCT_NAME = "Hubricon Managed Profit";
// The product was created under this name before the 2026-09-10 repositioning.
// It is found by either name and renamed in place, never duplicated: the live
// STRIPE_PRICE_ID hangs off it.
const LEGACY_PRODUCT_NAME = "Hubricon Quantitative CFO Protocol";
// docs/history/HUBRICON_SPEC.md, "Offer, attribution and the scoreboard": the offer is one line.
const PRODUCT_DESCRIPTION = "More profit than our bill every month, or you don't pay: a month is invoiced only " +
                            "when your Record measured more than the $6,000 fee.";
const MONTHLY_USD_CENTS = 600000; // $6,000.00 / month
// www, never the apex: hubricon.com 308-redirects and Stripe treats
// redirected webhook deliveries as failures.
const WEBHOOK_URL = "https://www.hubricon.com/api/stripe-webhook";

const checks = [];
const check = (ok, what) => checks.push(`${ok ? "  ok  " : "  !!  "} ${what}`);

console.log(`Stripe account in ${live ? "LIVE" : "TEST"} mode.\n`);

const products = (await stripe.products.list({ active: true, limit: 100 })).data;
// Managed Profit ($6,000, ACH, the month gate) is retired for new clients since 2026-11-28. A new
// account gets the card plan only; an account that already has the product keeps it in shape.
const hasManagedProfit = products.some((p) => p.name === PRODUCT_NAME || p.name === LEGACY_PRODUCT_NAME);
const managedProfit = hasManagedProfit || process.argv.includes("--managed-profit");
let product = null, price = null;
if (managedProfit) {
  product = products.find((p) => p.name === PRODUCT_NAME) || products.find((p) => p.name === LEGACY_PRODUCT_NAME);
  if (!product) {
    product = await stripe.products.create({ name: PRODUCT_NAME, description: PRODUCT_DESCRIPTION });
    console.log("Created product:", product.id);
  } else if (product.name !== PRODUCT_NAME || product.description !== PRODUCT_DESCRIPTION) {
    product = await stripe.products.update(product.id, { name: PRODUCT_NAME, description: PRODUCT_DESCRIPTION });
    console.log("Renamed product in place:", product.id);
  } else {
    console.log("Product already exists:", product.id);
  }
  check(product.name === PRODUCT_NAME, `product "${product.name}" (${product.id})`);

  price = (await stripe.prices.list({ product: product.id, active: true, limit: 100 })).data.find(
    (p) => p.unit_amount === MONTHLY_USD_CENTS && p.recurring?.interval === "month" && p.currency === "usd"
  );
  if (!price) {
    price = await stripe.prices.create({
      product: product.id,
      unit_amount: MONTHLY_USD_CENTS,
      currency: "usd",
      recurring: { interval: "month" },
      nickname: "Managed Profit — monthly",
    });
    console.log("Created price:", price.id);
  } else {
    console.log("Price already exists:", price.id);
  }
  check(true, `price ${price.id}: $6,000.00 a month`);
  if (remember("STRIPE_PRICE_ID", price.id)) console.log("STRIPE_PRICE_ID written to .env");
} else {
  checks.push("  --   Managed Profit ($6,000) skipped: not in this account, and retired for new clients. " +
              "STRIPE_PRICE_ID stays unset; nothing reads it without a Managed Profit client.");
}

// The card offer on /start (plan self_serve, lib/checkout.js): its own product,
// because Stripe's card page prints the product's name and description, and the
// retainer's promise a month must clear a fee is untrue for a card charged monthly.
// The same product under its name before 2026-12-13 ("Hubricon Record", which claimed more than the Record
// counts: the founder, CLAUDE.md) is renamed in place, never made twice.
let cardProduct = products.find((p) => p.name === CARD_PRODUCT.name) || products.find((p) => p.name === CARD_PRODUCT_WAS);
if (!cardProduct) {
  cardProduct = await stripe.products.create({ name: CARD_PRODUCT.name, description: CARD_PRODUCT.description });
  console.log("Created card product:", cardProduct.id);
} else if (cardProduct.name !== CARD_PRODUCT.name || cardProduct.description !== CARD_PRODUCT.description) {
  cardProduct = await stripe.products.update(cardProduct.id, { name: CARD_PRODUCT.name, description: CARD_PRODUCT.description });
  console.log("Card product name and description brought up to date:", cardProduct.id);
} else {
  console.log("Card product already exists:", cardProduct.id);
}
let cardPrice = (await stripe.prices.list({ product: cardProduct.id, active: true, limit: 100 })).data.find(
  (p) => p.unit_amount === CARD_PRODUCT.unit_amount && p.recurring?.interval === "month" && p.currency === "usd"
);
if (!cardPrice) {
  cardPrice = await stripe.prices.create({
    product: cardProduct.id,
    unit_amount: CARD_PRODUCT.unit_amount,
    currency: "usd",
    recurring: { interval: "month" },
    nickname: CARD_PRODUCT.nickname,
  });
  console.log("Created card price:", cardPrice.id);
} else {
  console.log("Card price already exists:", cardPrice.id);
}
check(true, `card price ${cardPrice.id}: $${(CARD_PRODUCT.unit_amount / 100).toLocaleString("en-US")}.00 a month, product "${cardProduct.name}"`);
if (remember("STRIPE_CHECKOUT_PRICE_ID", cardPrice.id)) console.log("STRIPE_CHECKOUT_PRICE_ID written to .env");

// The cancel link (api/billing.js) opens the default customer portal on
// "cancel this subscription". Read, never changed: the dashboard owns it.
try {
  const [portal] = (await stripe.billingPortal.configurations.list({ is_default: true, limit: 1 })).data;
  const problems = portalProblems(portal);
  check(problems.length === 0, problems.length ? problems.join("; ")
        : "customer portal: cancels at the end of the paid month, no plan switching");
} catch (err) {
  checks.push(`  ??   could not read the customer portal (${err.message.slice(0, 80)}); confirm Settings → Billing → ` +
              "Customer portal: Cancel subscriptions on, at the end of the billing period, Switch plans off");
}

// The endpoint pins the SDK's API version at creation, so event payloads come
// in the shape lib/stripe_events.js and the engine (billing.STRIPE_VERSION) read.
// An endpoint made without a pinned version takes the account's default, which
// moves with the account and cannot be changed afterwards, so it is replaced:
// a new pinned one is made beside it, and the old one is deleted once the
// website verifies with the new secret.
const atUrl = (await stripe.webhookEndpoints.list({ limit: 100 })).data.filter((e) => e.url === WEBHOOK_URL);
let endpoint = atUrl.find((e) => e.api_version === Stripe.API_VERSION && e.status === "enabled")
            ?? atUrl.find((e) => e.api_version === Stripe.API_VERSION);
const unpinned = atUrl.filter((e) => e !== endpoint);
if (!endpoint) {
  endpoint = await stripe.webhookEndpoints.create({
    url: WEBHOOK_URL,
    enabled_events: WEBHOOK_EVENTS,
    api_version: Stripe.API_VERSION,
    description: "Hubricon: invoice mirror, the hold for the gate, client status",
  });
  console.log("Created webhook endpoint:", endpoint.id, `(pinned to ${Stripe.API_VERSION})`);
  remember("STRIPE_WEBHOOK_SECRET", endpoint.secret);
  console.log("Its signing secret is written to .env as STRIPE_WEBHOOK_SECRET. Vercel needs it, then a redeploy.");
} else {
  const wants = new Set(WEBHOOK_EVENTS);
  const has = new Set(endpoint.enabled_events);
  const missing = [...wants].filter((e) => !has.has(e) && !has.has("*"));
  if (missing.length || endpoint.status !== "enabled") {
    endpoint = await stripe.webhookEndpoints.update(endpoint.id, {
      enabled_events: [...new Set([...endpoint.enabled_events.filter((e) => e !== "*"), ...wants])],
      disabled: false,
    });
    console.log(`Webhook endpoint ${endpoint.id} updated: ${missing.length ? `added ${missing.join(", ")}` : "re-enabled"}.`);
  } else {
    console.log("Webhook endpoint already exists with every event:", endpoint.id);
  }
  console.log("(Its signing secret is only revealed at creation: Developers → Webhooks → the endpoint → Reveal.)");
}
const subscribed = new Set(endpoint.enabled_events);
check(endpoint.status === "enabled" && WEBHOOK_EVENTS.every((e) => subscribed.has(e) || subscribed.has("*")),
      `webhook ${endpoint.id} → ${WEBHOOK_URL}, ${WEBHOOK_EVENTS.length} events, ${endpoint.status}`);
for (const old of unpinned) {
  checks.push(`  --   ${old.id} also posts to ${WEBHOOK_URL} (${old.api_version ?? "account default version"}, ` +
              `${old.status}): delete it once the site verifies with the new secret`);
}

if (managedProfit) {
  // Invoices go out as ACH only: each subscription and invoice names
  // us_bank_account itself, so what decides it is the account's capability, not
  // the payment-method settings page (which governs Checkout and Elements and
  // may show ACH as off while invoices take it).
  try {
    const account = await stripe.accounts.retrieve();
    const ach = account.capabilities?.us_bank_account_ach_payments;
    check(ach === "active", ach === "active" ? "ACH Direct Debit is active on the account"
          : `ACH Direct Debit is ${ach ?? "missing"}: Settings → Payment methods → ACH Direct Debit → Turn on`);
  } catch (err) {
    checks.push(`  ??   could not read the account (${err.message.slice(0, 80)}); ` +
                "confirm ACH Direct Debit is on under Settings → Payment methods");
  }
}

console.log(`
Checks:
${checks.join("\n")}

Then, from .env (values never go in chat or in the repo):

  1. Vercel (hubricon-b2-b, Production): STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET,
     STRIPE_CHECKOUT_PRICE_ID and CHECKOUT_TOKEN_SECRET, then a redeploy
     (npm run vercel:stripe copies all four). The pay button answers "not
     switched on" until every one of them is there.

  2. GitHub (Settings → Environments → Production → secrets): replace
     STRIPE_SECRET_KEY with this account's key, so the hourly operator never
     reaches the old account, and add STRIPE_CHECKOUT_PRICE_ID, the price the
     operator's go-live names once a client's first $1,000 is proven, for the
     monthly charge after the first month (without it that go-live refuses and
     nothing more is charged):
       gh secret set STRIPE_CHECKOUT_PRICE_ID --env Production --body ${cardPrice.id}${managedProfit ? `
       node --env-file=.env -p process.env.STRIPE_SECRET_KEY | gh secret set STRIPE_SECRET_KEY --env Production
       gh secret set STRIPE_PRICE_ID --env Production --body ${price.id}` : ""}

  3. Stripe dashboard (no API reaches these):
     Settings → Billing → Customer portal: Cancel subscriptions ON, at the end
       of the billing period; Switch plans OFF; Save.
     Settings → Billing → Subscriptions and emails → Manage failed payments:
       Smart Retries ON, failed-payment emails to customers ON, and if all
       retries fail: Cancel the subscription (terms, the card plan).
     Settings → Customer emails: successful payments, refunds and failed card
       payments ON.
     Settings → Public details: business name, statement descriptor, support email.
     Settings → Branding: brand/stripe-mark-512.png as icon and logo, brand
       colour #0a0e17, accent #0b5fff.

  4. A live account takes real cards only once Stripe has activated it
     (business details, identity, bank account for payouts).

The card plan charges the first month's $1,000 at checkout and saves the card
(Stripe payment mode, no price needed: the line is built on the session). If
the calls of the client's first 30 days don't prove $1,000 on their own files,
the hourly operator refunds it in full, by day 75 at the latest. Once $1,000
is proven, the $1,000 monthly subscription is created on the saved card (the
operator's hourly pass, or \`hubricon golive <client>\`), never before day 30;
a declined charge is tried once a day for 7 days. \`hubricon cancel <client>\`
ends it, and refunds the first month unless $1,000 was proven.

`);
