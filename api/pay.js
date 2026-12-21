import { stripeEnv, stripeKey } from "../lib/test_mode.js";
import Stripe from "stripe";
import { handlePayLink } from "../lib/checkout_routes.js";

/**
 * The pay link from the call: hubricon.com/pay/<business-slug>, e.g. hubricon.com/pay/trinity-produce-co
 * (vercel.json rewrites /pay and /pay/:slug here). One tap opens Stripe's card page for the monthly plan, with who it is for on
 * the session and, once paid, on the Stripe customer. The demo's presenter builds and copies it (lib/demo.js
 * payLink). In TEST_MODE only a test key is used, so no real card is charged until Hagen turns it off.
 * The logic and its tests live in lib/checkout_routes.js.
 */
export function GET(request) {
  return handlePayLink(request, {
    env: stripeEnv(process.env),
    makeStripe: () => new Stripe(stripeKey(process.env)),
  });
}
