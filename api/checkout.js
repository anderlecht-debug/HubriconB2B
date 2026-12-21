import { stripeEnv, stripeKey } from "../lib/test_mode.js";
import Stripe from "stripe";
import { handleCheckout } from "../lib/checkout_routes.js";

/**
 * The pay button on /start: the monthly plan by card, no call and no calendar. The price is first written on Stripe's page.
 *
 *   POST /api/checkout   JSON { platform?: "bank" | "prices" | "tree" }   (absent means tree)
 *     -> 200 { url, session_id }     go to `url` (Stripe's card page)
 *   POST /api/checkout   as a plain form (the button works without script)
 *     -> 303 to Stripe's card page
 *
 *   400 { error: "bad_platform", message }     platform is none of the three
 *
 * `platform` is the route /start read: an invoice export (tree), a bank statement
 * or typed prices. The session's metadata carries it (hubricon_route) and the
 * client's platform it makes (hubricon_platform: 'any'), which provisioning
 * writes on the client row.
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
