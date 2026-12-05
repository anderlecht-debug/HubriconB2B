import { stripeEnv, stripeKey } from "../lib/test_mode.js";
import Stripe from "stripe";
import { handleCheckout } from "../lib/checkout_routes.js";

/**
 * The pay button on /start: $1,000 a month by card, no call and no calendar.
 *
 *   POST /api/checkout   JSON { platform?: "shopify" | "amazon" | "bank" | "prices" | "tree" }   (absent means shopify)
 *     -> 200 { url, session_id }     go to `url` (Stripe's card page)
 *   POST /api/checkout   as a plain form (the button works without script)
 *     -> 303 to Stripe's card page
 *
 *   400 { error: "bad_platform", message }     platform is none of the five
 *
 * `platform` is the route /start read: a store's export, a bank statement or
 * typed prices. The session's metadata carries it (hubricon_route) and the
 * client's platform it makes (hubricon_platform: the store, or 'any' for a
 * bank statement or prices), which provisioning writes on the client row.
 *   503 { error: "not_configured", message }   card payment is not switched on; nothing was charged
 *   502 { error: "stripe_error", message }     Stripe refused or could not be reached
 *   429, 413                                   rate limit, body over 4 KB
 *
 * The button refuses with 503 unless the whole chain is configured
 * (lib/checkout.js CHECKOUT_ENV), so nobody pays into a deploy that could not
 * set them up. The logic and its tests live in lib/checkout_routes.js.
 */
export function POST(request) {
  return handleCheckout(request, {
    env: stripeEnv(process.env),
    makeStripe: () => new Stripe(stripeKey(process.env)),
  });
}
