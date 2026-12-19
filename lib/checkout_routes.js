/**
 * The three routes of the card offer, written against what they are handed
 * (the environment, a Stripe client, a database client, a rate limiter) so
 * lib/checkout_routes.test.mjs runs every answer with fakes. The files in
 * api/ hand them the real ones and hold nothing else.
 *
 *   POST /api/checkout                  the pay button: open Stripe's card page
 *   GET  /pay/<business-slug>           the pay link from the call: straight to Stripe's card page, prefilled
 *   GET  /api/checkout-session          what /start asks when the buyer comes back
 *   GET  /api/billing?c=&k=             the cancel link in the welcome email
 *   POST /api/billing                   the cancel itself, when Stripe's own page cannot be opened
 *
 * Nothing here says when a first Brief arrives and nothing here promises a
 * refund: the page promises neither, so the API cannot. Nothing here charges
 * a card either: Checkout saves it, and the engine's go-live charges it.
 */
import { SlidingWindow, clientIp } from "./ratelimit.js";
import {
  PLAN, MONTHLY_FEE_USD, SESSION_ID, START_PATH, cardSaved, chargedAtCheckout, createCheckout, isSelfServe,
  siteBase, verifyBillingKey, TREE_ROUTE, businessFromSlug,
} from "./checkout.js";
import { provisionSelfServe, WAITING } from "./provision.js";
import { sittingToken, sittingUntil } from "./sitting.js";
import { notice, backLink, esc } from "./checkout_page.js";

const MAX_BODY_BYTES = 4 * 1024;
const TEN_MINUTES = 10 * 60 * 1000;

// Per instance, like every other route here: enough to stop a script, no more.
const payWindow = new SlidingWindow({ limit: 20, windowMs: TEN_MINUTES });
// /start asks every 3 seconds for a minute, then every 15: about 60 in ten minutes.
const statusWindow = new SlidingWindow({ limit: 240, windowMs: TEN_MINUTES });
const billingWindow = new SlidingWindow({ limit: 30, windowMs: TEN_MINUTES });

const CHECK_LATER = "Payment status cannot be checked right now. Do not pay again.";
const REPLY = "Reply to the email this link came in and it reaches our team.";

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra },
  });
}

const retryAfter = (ms) => ({ "Retry-After": String(Math.ceil(ms / 1000)) });
const tooMany = (ms) => json({ error: "too_many_requests", message: "Too many requests. Try again later." }, 429, retryAfter(ms));
const isJson = (request) => /application\/json/i.test(request.headers.get("content-type") || "");
const wantsJson = (request) => isJson(request) || /application\/json/i.test(request.headers.get("accept") || "");

/** The fields of a small JSON or form body, or a Response saying why not. */
async function readFields(request) {
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY_BYTES) {
    return { refused: json({ error: "request_too_large" }, 413) };
  }
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return { refused: json({ error: "request_too_large" }, 413) };
  if (isJson(request)) {
    if (!text.trim()) return { fields: {} };
    try {
      const body = JSON.parse(text);
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("not an object");
      return { fields: body };
    } catch {
      return { refused: json({ error: "bad_request", message: "The request was not valid JSON. Nothing was charged." }, 400) };
    }
  }
  return { fields: Object.fromEntries(new URLSearchParams(text)) };
}

// ------------------------------------------------------------ the button --
/**
 * POST /api/checkout  { platform?: "shopify" | "amazon" | "bank" | "prices" | "tree" }   (absent means shopify)
 *   Stripe sends the buyer back to /start?session_id=... or /start?cancelled=1.
 *   JSON request  -> 200 { url, session_id }
 *   form post     -> 303 to Stripe's card page
 *   400 bad_platform · 503 not_configured · 502 stripe_error, each { error, message }
 */
export async function handleCheckout(request, { env, makeStripe, limiter = payWindow }) {
  const gate = limiter.hit(clientIp(request.headers));
  if (!gate.ok) return tooMany(gate.retryAfterMs);
  const asJson = wantsJson(request);
  const { fields, refused } = await readFields(request);
  if (refused) return refused;

  const prospect = { business: fields.business, first: fields.first, city: fields.city, email: fields.email };
  const made = await createCheckout({ env, makeStripe, platform: fields.platform, prospect });
  if (made.ok) {
    return asJson
      ? json({ url: made.url, session_id: made.id })
      : new Response(null, { status: 303, headers: { Location: made.url, "Cache-Control": "no-store" } });
  }
  // The names of what is missing are for the log, never for the page.
  if (made.missing) console.error(`checkout: not switched on, missing ${made.missing.join(", ")}`);
  if (made.detail) console.error(`checkout: ${made.error}: ${made.detail}`);
  if (asJson) return json({ error: made.error, message: made.message }, made.status);
  return notice(made.status, "No payment was taken", [made.message], backLink(START_PATH, "Back to the page"));
}

// ------------------------------------------------- the pay link from the call --
const linkWindow = new SlidingWindow({ limit: 20, windowMs: TEN_MINUTES });
/**
 * GET /pay/trinity-produce-co   (vercel.json rewrites /pay/:slug to /api/pay?slug=:slug, and /pay to /api/pay)
 *   The link Hagen drops in the Meet chat at the demo's close (lib/demo.js payLink). One tap opens Stripe's card page
 *   for the distributor's route ("tree"), with the business the slug names on the session (and on the Stripe customer
 *   once it is paid: lib/stripe_events.js). The link carries nothing else: no name, no city. A link from before
 *   (?for=&first=&city=, and &email= to fill the email) still opens, read the same way. Paid, Stripe sends them to
 *   /start?session_id=..., which opens setup in the owner app on that same screen.
 *   -> 303 to Stripe's card page
 *   -> 503 / 502 a small page: nothing was charged (not switched on, or Stripe could not be reached)
 * Opening the link charges nothing: an unpaid card page expires on its own, and no customer exists until it is paid.
 * In TEST_MODE the key is a test key (lib/test_mode.js), so the card page is Stripe's test page.
 */
export async function handlePayLink(request, { env, makeStripe, limiter = linkWindow }) {
  const gate = limiter.hit(clientIp(request.headers));
  if (!gate.ok) return notice(429, "Too many tries", ["Nothing was charged. Wait a few minutes and open the link again."]);
  const q = new URL(request.url).searchParams;
  const prospect = { business: q.get("for") || businessFromSlug(q.get("slug")), first: q.get("first") ?? "", city: q.get("city") ?? "", email: q.get("email") ?? "" };
  const made = await createCheckout({ env, makeStripe, platform: TREE_ROUTE, prospect });
  if (made.ok) {
    return new Response(null, { status: 303, headers: { Location: made.url, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  }
  if (made.missing) console.error(`pay link: not switched on, missing ${made.missing.join(", ")}`);
  if (made.detail) console.error(`pay link: ${made.error}: ${made.detail}`);
  return notice(made.status, "No payment was taken", [made.message], backLink(START_PATH, "Start on hubricon.com instead"));
}

// ------------------------------------------------- the buyer comes back --
/**
 * GET /api/checkout-session?session_id=cs_...
 *   200 { status: "open" }        no card saved yet, the card page still works
 *   200 { status: "processing" }  card saved or completing, setup not finished: do not pay again
 *   200 { status: "paid", email, platform, route, charged, waiting }, and for the business this card page made,
 *       upload_url, upload_token and cancel_url
 *   ...&sit=1 (a distributor's card-saved page): the same, with `sitting`, the token that opens the owner app's
 *     setup for the next hours without a sign-in link (lib/sitting.js), when one may be given
 *   200 { status: "expired" }
 *   404 { error: "not_found" }    unknown or malformed id, or a session that is not this offer's
 * "paid" means the first month is paid and the card saved; no subscription
 * exists until go-live. `charged` says whether money was taken at checkout:
 * true for a payment session (the first month, kept; a month after it is
 * charged only once proven: engine golive.settle_month), false for a
 * setup session from 2 to 6 Dec 2026. `waiting` says the client is not on
 * monthly billing yet.
 * `platform` is the client's ('any' for an owner-operator) and `route` what
 * /start had read, so the page asks for the right files in any browser.
 * An email or an upload link is only ever returned for a set-up session.
 * The links that open a client's upload or end their plan (`upload_url`, `upload_token`, `cancel_url`) go only to
 * the card page that made the business (lib/provision.js `madeHere`). A card saved under an email that already had
 * a row (a second card, a client coming back) answers "paid" without them: whoever types an address at checkout is
 * not thereby its owner, and the owner has both links in the welcome email, in their own inbox.
 */
export async function handleCheckoutSession(request, { env, makeStripe, makeDb, limiter = statusWindow, now = () => new Date() }) {
  const gate = limiter.hit(clientIp(request.headers));
  if (!gate.ok) return tooMany(gate.retryAfterMs);
  const id = new URL(request.url).searchParams.get("session_id") || "";
  const sit = new URL(request.url).searchParams.get("sit") === "1";
  if (!SESSION_ID.test(id)) return json({ error: "not_found" }, 404);
  if (!env.STRIPE_SECRET_KEY) return json({ error: "not_configured", message: CHECK_LATER }, 503);

  let session;
  try {
    session = await makeStripe().checkout.sessions.retrieve(id);
  } catch (err) {
    if (err?.code === "resource_missing" || err?.statusCode === 404) return json({ error: "not_found" }, 404);
    console.error(`checkout-session: ${err?.message ?? err}`);
    return json({ error: "stripe_error", message: CHECK_LATER }, 502);
  }
  if (!isSelfServe(session)) return json({ error: "not_found" }, 404);
  if (session.status === "expired") return json({ status: "expired" });
  if (session.status === "open") return json({ status: "open" });
  if (!cardSaved(session)) return json({ status: "processing" });

  const missing = ["CHECKOUT_TOKEN_SECRET", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].filter((k) => !env[k]);
  if (missing.length > 0) {
    console.error(`checkout-session: completed session ${id} but missing ${missing.join(", ")}`);
    return json({ error: "not_configured", message: CHECK_LATER }, 503);
  }
  // The webhook may not have landed yet. Setting up here too is safe (it is
  // the same idempotent step) and means the buyer's upload link never waits
  // on Stripe's delivery. The welcome email stays the webhook's to send.
  let made;
  try {
    made = await provisionSelfServe({ db: makeDb(), session, env, welcome: false });
  } catch (err) {
    made = { ok: false, error: "exception", detail: err?.message ?? String(err) };
  }
  if (!made.ok) {
    console.error(`checkout-session: ${id} card saved, setup not finished: ${made.error}${made.detail ? ` (${made.detail})` : ""}`);
    return json({ status: "processing" });
  }
  return json({
    status: "paid",
    email: made.email,
    ...(made.madeHere === true ? { upload_url: made.uploadUrl, upload_token: made.token, cancel_url: made.billingUrl } : {}),
    platform: made.platform,
    route: made.route,
    charged: chargedAtCheckout(session),
    // The paid screen's first-month lines and win only while the client is not on monthly billing yet.
    waiting: made.clientStatus === WAITING,
    ...(sit ? sittingFor({ env, session, made, at: now() }) : {}),
  });
}

/**
 * A setup sitting for the card-saved page of a distributor (lib/sitting.js), or nothing. Given only for the
 * business this card page made, which lib/provision.js knows from the note written when it made it (`madeHere`),
 * never from the outcome alone: a business that was there before and took this session's card answers `same` on
 * the next ask, and gets none. And only while it is not on monthly billing yet, until SITTING_HOURS after
 * the card page was opened.
 */
function sittingFor({ env, session, made, at }) {
  const until = sittingUntil(session);
  if (made.route !== TREE_ROUTE || made.madeHere !== true) return {};
  // not on monthly billing yet, and never a subscription bought at checkout before 2 Dec 2026
  if (made.clientStatus !== WAITING || session.subscription) return {};
  if (!until || until <= at.getTime()) return {};
  return { sitting: sittingToken(env.CHECKOUT_TOKEN_SECRET, { clientId: made.clientId, until }) };
}

// ----------------------------------------------------------------- cancel --
const BILLING_ENV = ["STRIPE_SECRET_KEY", "CHECKOUT_TOKEN_SECRET", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
const fee = `$${MONTHLY_FEE_USD.toLocaleString("en-US")}`;

const notValid = (asJson) => (asJson
  ? json({ error: "not_found" }, 404)
  : notice(404, "This link is not valid", ["Nothing changed.", `To cancel, reply to the email your upload link came in and it reaches our team.`]));

const notNow = (asJson) => (asJson
  ? json({ error: "not_configured", message: `Cancelling online is not available right now. Nothing changed. ${REPLY}` }, 503)
  : notice(503, "Cancelling online is not available right now", ["Nothing changed.", REPLY]));

async function billingClient(db, clientId) {
  const { data, error } = await db.from("clients")
    .select("id, plan, status, stripe_customer_id, stripe_subscription_id").eq("id", clientId).maybeSingle();
  if (error) return { error: error.message };
  if (!data || data.plan !== PLAN || !data.stripe_customer_id) return { client: null };
  return { client: data };
}

/**
 * The subscription as Stripe has it now, or null when Stripe cannot say. Only
 * Stripe knows whether go-live has charged the card yet: a row's status can lag
 * a webhook.
 */
async function subscriptionNow(stripe, id) {
  if (!id) return null;
  try {
    return await stripe.subscriptions.retrieve(id);
  } catch (err) {
    console.error(`billing: could not read ${id}: ${err?.message ?? err}`);
    return null;
  }
}

/** A subscription in a trial: a checkout from before setup mode, nothing charged yet. */
const beforeGoLive = (sub) => sub?.status === "trialing";
/** No subscription made: on the card plan (lib/checkout.js), its first month paid at signing and each month after charged only once proven. */
const waitingForGoLive = (client) => !client.stripe_subscription_id && client.status === WAITING;

// A cancel on the card plan (the founder, 2026-12-12): nothing more is charged, a month not yet decided included,
// and nothing is refunded.
const cancelledBefore = (cardRemoved) => notice(200, "Your plan is cancelled", [
  "Nothing more is charged to your card.",
  ...(cardRemoved ? ["Your saved card is removed."] : []),
  "What Hubris built, and the proof of it, are yours to export, free, including today.",
  `Cancelled by mistake? ${REPLY}`,
]);

/**
 * Cancel before go-live: no subscription exists, so nothing more is charged.
 * The row is marked churned first, which alone stops go-live (it charges only
 * a client still waiting), then every saved card is detached so nothing ever
 * can charge it. Nothing is refunded, and no month is charged after it, one
 * not yet decided included (engine golive.settle_month). A card that will not detach is
 * logged for Hagen and the page does not say it was removed.
 */
async function cancelBeforeGoLive(db, stripe, client, via = "cancel_link") {
  const { error } = await db.from("clients").update({ status: "churned" }).eq("id", client.id).eq("status", WAITING);
  if (error) return { error: error.message };
  let removed = 0;
  let detachError = null;
  try {
    const listed = await stripe.paymentMethods.list({ customer: client.stripe_customer_id, type: "card", limit: 100 });
    for (const pm of listed?.data ?? []) {
      await stripe.paymentMethods.detach(pm.id);
      removed += 1;
    }
  } catch (err) {
    detachError = err?.message ?? String(err);
    console.error(`billing: ${client.id} cancelled before go-live, but a card did not detach: ${detachError}`);
  }
  try {
    await db.from("funnel_events").insert([
      { kind: "self_serve_cancel_requested", client_id: client.id, note: client.stripe_customer_id,
        payload: { plan: PLAN, via, before_golive: true } },
      // engine golive.CANCELLED_EVENT: the exit letter reads it
      { kind: "self_serve_cancelled_before_golive", client_id: client.id, note: client.stripe_customer_id,
        payload: { plan: PLAN, via, cards_removed: removed, detach_error: detachError } },
    ]);
  } catch {
    // A log line never fails a cancellation.
  }
  return { removed, cardRemoved: removed > 0 && !detachError };
}

/**
 * Cancel a client's plan, from the cancel link or from the owner app (The Wiring, task 7f): the one
 * place a cancellation is done. Before go-live the client is marked churned and every saved card
 * detached, so no month is charged after it (nothing is refunded); a subscription still in a
 * trial is ended now; a live one ends with the month already paid. Only Stripe knows whether go-live
 * has charged the card, so if it cannot say, nothing is done.
 *   -> { endsAt, beforeGoLive: true, cardRemoved, already? }  cancelled before go-live: nothing more charged
 *      { endsAt, atPeriodEnd: false }                          a trial ended, nothing charged
 *      { endsAt, atPeriodEnd: true }                           ends with the month already paid
 *      { notValid: true } · { error }
 */
export async function cancelPlan({ db, stripe, client, via = "cancel_link" }) {
  if (!client.stripe_subscription_id) {
    // The card plan: nothing more is charged once cancelled, and nothing is refunded.
    if (client.status === "churned") return { endsAt: null, beforeGoLive: true, cardRemoved: false, already: true };
    if (!waitingForGoLive(client)) return { notValid: true };
    const endsAt = new Date().toISOString();
    const done = await cancelBeforeGoLive(db, stripe, client, via);
    if (done.error) return { error: done.error };
    return { endsAt, beforeGoLive: true, cardRemoved: done.cardRemoved };
  }
  const now = await subscriptionNow(stripe, client.stripe_subscription_id);
  if (!now) return { error: "the subscription could not be read" };
  const trial = beforeGoLive(now);
  let sub;
  try {
    sub = trial
      // Nothing has been charged: end it now, so nothing ever is.
      ? await stripe.subscriptions.cancel(client.stripe_subscription_id)
      : await stripe.subscriptions.update(client.stripe_subscription_id, { cancel_at_period_end: true });
  } catch (err) {
    return { error: err?.message ?? String(err) };
  }
  try {
    await db.from("funnel_events").insert({
      kind: "self_serve_cancel_requested", client_id: client.id, note: client.stripe_subscription_id,
      payload: { plan: PLAN, via, before_golive: trial },
    });
  } catch {
    // A log line never fails a cancellation.
  }
  if (trial) return { endsAt: new Date((sub?.canceled_at ?? sub?.ended_at ?? Math.floor(Date.now() / 1000)) * 1000).toISOString(), atPeriodEnd: false };
  const unix = sub?.cancel_at ?? sub?.items?.data?.[0]?.current_period_end ?? sub?.current_period_end ?? null;
  return { endsAt: unix ? new Date(unix * 1000).toISOString() : null, atPeriodEnd: true };
}

function confirmPage(clientId, key, { trial = false } = {}) {
  return notice(200, "Cancel your plan", [
    trial === "waiting"
      ? "Cancel now and nothing more is charged, a month not yet decided included."
      : trial
      ? "Your card has not been charged. Cancel now and it never is."
      : `Cancelling stops the next ${fee} charge. The month already paid for runs to its end.`,
    "What Hubris built, and the proof of it, are yours to export, free, including the day you cancel.",
  ],
  `<form method="post" action="/api/billing">` +
    `<input type="hidden" name="c" value="${esc(clientId)}"><input type="hidden" name="k" value="${esc(key)}">` +
    `<input type="hidden" name="action" value="cancel">` +
    `<button class="btn" type="submit">Cancel my subscription</button></form>`);
}

const longDate = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * GET /api/billing?c=<client id>&k=<key>   the link in the welcome email.
 *   Before go-live (the first month paid at signing, no subscription): 200
 *   with our own page holding one button that POSTs back here; there is no
 *   subscription for Stripe's portal to cancel.
 *   After go-live: 303 to Stripe's customer portal, opened on "cancel this
 *   subscription"; if Stripe will not open a portal, the same one-button page.
 *   A GET never changes anything, so a mail scanner that follows the link
 *   cancels nothing.
 *
 * POST /api/billing  { c, k, action: "cancel" }  (form or JSON)
 *   Before go-live: the client is marked cancelled (churned) and the saved
 *   card is detached, so nothing more is ever charged; nothing is refunded
 *   (engine golive.settle_month). After: the subscription is
 *   set to end with the paid month (cancel_at_period_end), no further charge;
 *   Stripe is asked where it stands first (a subscription still in a trial,
 *   from before setup mode, is cancelled at once).
 *   200 page, or { ok, cancel_at_period_end, ends_at, card_removed?, charged? } for JSON.
 *
 * 404 for a link that does not verify · 503 when not configured · 502 when Stripe refuses.
 */
export async function handleBilling(request, { env, makeStripe, makeDb, limiter = billingWindow }) {
  const gate = limiter.hit(clientIp(request.headers));
  if (!gate.ok) return tooMany(gate.retryAfterMs);
  const posting = request.method === "POST";
  const asJson = posting && wantsJson(request);

  let fields;
  if (posting) {
    const read = await readFields(request);
    if (read.refused) return read.refused;
    fields = read.fields;
  } else {
    fields = Object.fromEntries(new URL(request.url).searchParams);
  }
  const clientId = typeof fields.c === "string" ? fields.c : "";
  const key = typeof fields.k === "string" ? fields.k : "";

  if (BILLING_ENV.some((k) => !env[k])) {
    console.error(`billing: missing ${BILLING_ENV.filter((k) => !env[k]).join(", ")}`);
    return notNow(asJson);
  }
  if (!verifyBillingKey(env.CHECKOUT_TOKEN_SECRET, clientId, key)) return notValid(asJson);

  const db = makeDb();
  const found = await billingClient(db, clientId);
  if (found.error) {
    console.error(`billing: ${found.error}`);
    return notNow(asJson);
  }
  if (!found.client) return notValid(asJson);
  const client = found.client;
  const stripe = makeStripe();
  const base = siteBase(env);

  if (!posting && !client.stripe_subscription_id) {
    // Not on monthly billing yet: no subscription, so there is no Stripe page to open.
    if (waitingForGoLive(client)) return confirmPage(client.id, key, { trial: "waiting" });
    if (client.status === "churned") return cancelledBefore(false);
    return notNow(false);
  }
  if (!posting) {
    const sub = await subscriptionNow(stripe, client.stripe_subscription_id);
    if (beforeGoLive(sub)) return confirmPage(client.id, key, { trial: true });
    const open = { customer: client.stripe_customer_id, return_url: `${base}/app#wiring` };
    const tries = client.stripe_subscription_id
      ? [{ ...open, flow_data: { type: "subscription_cancel", subscription_cancel: { subscription: client.stripe_subscription_id } } }, open]
      : [open];
    for (const params of tries) {
      try {
        const portal = await stripe.billingPortal.sessions.create(params);
        if (portal?.url) return new Response(null, { status: 303, headers: { Location: portal.url, "Cache-Control": "no-store" } });
      } catch (err) {
        console.error(`billing: portal refused: ${err?.message ?? err}`);
      }
    }
    // Stripe's page could not be opened (no portal configuration saved, or
    // the subscription has already ended there). Offer our own one button.
    if (!client.stripe_subscription_id) return notNow(false);
    // Stripe could not say where the subscription stands: the row's status
    // ('pending' until go-live) chooses the words, never what is done.
    return confirmPage(client.id, key, { trial: !sub && client.status === "pending" });
  }

  if (fields.action !== "cancel") {
    return asJson ? json({ error: "bad_request", message: "Nothing changed." }, 400)
      : confirmPage(client.id, key, { trial: waitingForGoLive(client) ? "waiting" : client.status === "pending" });
  }
  const refused = (err) => {
    console.error(`billing: cancel refused for ${client.id}: ${err?.message ?? err}`);
    const message = `The cancellation did not go through. Nothing changed. ${REPLY}`;
    return asJson
      ? json({ error: "stripe_error", message }, 502)
      : notice(502, "The cancellation did not go through", ["Nothing changed.", REPLY]);
  };
  const done = await cancelPlan({ db, stripe, client, via: "cancel_link" });
  if (done.notValid) return notValid(asJson);
  if (done.error) return refused(done.error);
  if (done.beforeGoLive) {
    if (asJson) return json({ ok: true, cancel_at_period_end: false, ends_at: done.endsAt, ...(done.already ? {} : { card_removed: done.cardRemoved }) });
    return cancelledBefore(done.cardRemoved);
  }
  if (!done.atPeriodEnd) {
    if (asJson) return json({ ok: true, cancel_at_period_end: false, ends_at: done.endsAt, charged: false });
    return notice(200, "Your subscription is cancelled", [
      "Your card was not charged, and it will not be.",
      "What Hubris built, and the proof of it, are yours to export, free, including today.",
      `Cancelled by mistake? ${REPLY}`,
    ]);
  }
  const endsAt = done.endsAt;
  if (asJson) return json({ ok: true, cancel_at_period_end: true, ends_at: endsAt });
  return notice(200, "Your subscription is cancelled", [
    "No further charge will be made.",
    endsAt ? `The month already paid for runs until ${longDate(endsAt)}.` : "The month already paid for runs to its end.",
    "What Hubris built, and the proof of it, are yours to export, free, including today.",
    `Cancelled by mistake? ${REPLY}`,
  ]);
}
