import { stripeEnv, stripeKey } from "../lib/test_mode.js";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { handleCheckoutSession } from "../lib/checkout_routes.js";

/**
 * What /start asks when a buyer lands back from Stripe's card page.
 *
 *   GET /api/checkout-session?session_id=cs_...
 *     200 { status: "open" }        nothing paid; the card page still works
 *     200 { status: "processing" }  paid or completing, setup not finished: do not pay again
 *     200 { status: "paid", email, platform, route, charged, waiting }, and for the business this card page
 *         made, upload_url, upload_token and cancel_url (never for an email that already had a row)
 *     200 { status: "expired" }
 *   GET /api/checkout-session?session_id=cs_...&sit=1
 *     the same; "paid" for a distributor also carries `sitting`, the token that opens setup in the owner
 *     app for the next hours without a sign-in link (lib/sitting.js), when one may be given
 *
 * "paid" means the first month is paid and the card saved (Checkout runs in
 * payment mode: no subscription exists until go-live). `charged` is true: the
 * first $1,000 is taken at checkout and kept, and a month after it is charged
 * only once its calls prove $1,000 (lib/checkout.js); false only for a setup
 * session from 2 to 6 Dec 2026. `waiting` says the client is not on monthly
 * billing yet.
 *     404 { error: "not_found" }    unknown or malformed session id
 *     503 / 502 { error, message }  status cannot be checked right now
 *
 * `upload_url` is the upload page with the client's token in `?t=`, the
 * parameter intake.html and /api/intake already read. A completed session is set
 * up here if the webhook has not done it yet (the same idempotent step), so
 * the link never waits on Stripe's delivery. The logic and its tests live in
 * lib/checkout_routes.js.
 */
export function GET(request) {
  return handleCheckoutSession(request, {
    env: stripeEnv(process.env),
    makeStripe: () => new Stripe(stripeKey(process.env)),
    makeDb: () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false },
    }),
  });
}
