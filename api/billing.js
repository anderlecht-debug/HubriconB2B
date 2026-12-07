import { stripeEnv, stripeKey } from "../lib/test_mode.js";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { handleBilling } from "../lib/checkout_routes.js";

/**
 * The cancel link a card client is emailed the minute they pay their first month.
 *
 *   GET  /api/billing?c=<client id>&k=<key>
 *     Before go-live (the first month paid at signing, no subscription): 200
 *     with our one-button page.
 *     After: 303 to Stripe's customer portal, opened on "cancel this
 *     subscription"; if Stripe will not open one, the same one-button page.
 *   POST /api/billing   form or JSON { c, k, action: "cancel" }
 *     Before go-live: the client is cancelled and the saved card detached,
 *     nothing more charged, and the first month refunded in full unless $1,000
 *     was proven (the engine's next pass, golive.settle_month_one)
 *     ({ ok: true, cancel_at_period_end: false, ends_at, money_back: true, card_removed }).
 *     After: the subscription ends with the month already paid, no further
 *     charge ({ ok: true, cancel_at_period_end: true, ends_at }).
 *
 *   404 a link that does not verify · 503 not configured · 502 Stripe refused
 *
 * The key is an HMAC of the client id (lib/checkout.js), so the link needs no
 * sign-in and no stored token. A GET changes nothing in Stripe. When the
 * subscription ends, Stripe's customer.subscription.deleted marks the client
 * churned (lib/stripe_events.js). The logic and its tests live in
 * lib/checkout_routes.js.
 */
const deps = () => ({
  env: stripeEnv(process.env),
  makeStripe: () => new Stripe(stripeKey(process.env)),
  makeDb: () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  }),
});

export function GET(request) {
  return handleBilling(request, deps());
}

export function POST(request) {
  return handleBilling(request, deps());
}
