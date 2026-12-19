/**
 * Instant setup for a completed self-serve Checkout Session: the client row,
 * the upload link, the owner app's seat and the one welcome email, with nobody from
 * Hubricon in the loop.
 *
 * The first month's $1,000 is charged at checkout and the card saved (Checkout
 * in payment mode since 6 Dec 2026: a customer, a card and a payment, no
 * subscription). The first $1,000 is kept, and each month after it is charged
 * $1,000 only once its calls prove $1,000 (lib/checkout.js, engine golive.settle_month). Until go-live the row's
 * status is WAITING ('pending': not on monthly billing yet) and
 * stripe_subscription_id is empty. The engine's go-live makes the subscription
 * and writes it on the row, and it and the webhook's invoice.paid move the row
 * to 'active'. The rest of the row is the paid client's from the start, so the
 * engine reads files and seals calls for them exactly as for anyone who has
 * said yes: the yes is the payment (retainer_started_at).
 *
 * Two callers race each other and both must be safe to run any number of
 * times, in either order, at once:
 *
 *   the webhook   (checkout.session.completed)  provisions and sends the email
 *   the paid page (GET /api/checkout-session)   provisions and sends nothing
 *
 * What makes that safe:
 *   - the client is found by customer, then email (and, for a session from
 *     before setup mode, subscription), and the unique constraints on those
 *     columns turn a lost race into a re-read instead of a second row;
 *   - the upload token is derived from the session id (lib/checkout.js), so
 *     both callers mint the same one and a duplicate mint is a success;
 *   - the welcome email is deduped on client_emails (client, kind, session).
 *     It is sent first and recorded after: a webhook that dies between the
 *     two sends it twice on Stripe's retry, which is better than never,
 *     because the email is the only place the cancel link lives.
 *
 * A live client on another plan is never overwritten: that is a conflict a
 * person settles, and the webhook says so to Stripe. A client who saves a card
 * twice keeps the first customer and card on the row; the second is logged for
 * Hagen (funnel_events, self_serve_duplicate_payment), and the webhook removes
 * the second card (lib/stripe_events.js), so nothing can ever charge it.
 */
import {
  PLAN, MONTHLY_FEE_USD, MONTH_DAYS, GRADED_OVER_DAYS, MONTH_DECIDED_DAY, BY_HAND_PLATFORM, TREE_ROUTE, cardSaved, chargedAtCheckout, isSelfServe,
  readPlatform, readRoute, siteBase, uploadToken, tokenHash, uploadUrl, billingUrl,
} from "./checkout.js";
import { sendResend, EMAIL_FONT, EMAIL_INK, EMAIL_INK_2, EMAIL_RULE, EMAIL_P, EMAIL_SMALL, EMAIL_LIST, EMAIL_URL } from "./tool_email.js";
import { carryDiscovery } from "./discovery_carry.js";

export const WELCOME_KIND = "self_serve_welcome";
export const WELCOME_SUBJECT = "Your Hubricon upload link, and what happens next";
// a distributor's (the route "tree"): their setup is the owner app's, so the email leads there
export const TREE_SUBJECT = "Your Hubricon app, and what happens next";
export const TOKEN_LABEL = "self-serve checkout";
// The email says "Keep this email", so the link outlives the default 90 days.
export const TOKEN_DAYS = 365;

const CLIENT_COLS = "id, status, plan, contact_email, contact_name, stripe_customer_id, stripe_subscription_id, platform, retainer_started_at";
const LIVE = ["active", "past_due"];
// A card client not on monthly billing yet: its first month paid at signing, or
// waiting for $1,000 proven. clients.status allows no new word without a
// migration, and 'pending' already means "no subscription yet" to every reader
// of the row (the webhook's invoice.paid moves it to 'active').
export const WAITING = "pending";
const DEFAULT_FROM = "Hubricon <hagen.simmons@hubricon.com>";
const DEFAULT_REPLY_TO = "hagen.simmons@hubricon.com";

const idOf = (v) => (v && typeof v === "object" ? v.id : v) || null;
const isDuplicate = (error) => error?.code === "23505" || /duplicate key/i.test(error?.message || "");
const isInternal = (email) => /@hubricon\.internal$/i.test(email || "");
const fail = (error, detail, extra = {}) => ({ ok: false, error, detail: detail ?? null, ...extra });

/** What a paid session says about its buyer. */
export function sessionFacts(session) {
  const email = String(session?.customer_details?.email ?? session?.customer_email ?? "").trim().toLowerCase();
  const name = String(session?.customer_details?.name ?? "").trim().slice(0, 120) || null;
  return {
    id: session?.id ?? null,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : null,
    name,
    customer: idOf(session?.customer),
    subscription: idOf(session?.subscription),
    // the first month's payment (payment mode): it pays for the first month and is kept
    paymentIntent: idOf(session?.payment_intent),
    charged: chargedAtCheckout(session),
    amountPaid: Number.isFinite(session?.amount_total) ? session.amount_total / 100 : null,
    // the client's platform ('any' for an owner-operator) and the route /start read
    platform: readPlatform(session),
    route: readRoute(session),
  };
}

// ------------------------------------------------------------- the email --
const SHOPIFY_FILES = [
  "Your Products export. Products, Export, All products, Plain CSV file.",
  "Your Orders export for the last 6 months. Orders, clear any filters, Export, Orders by date, set the range, Plain CSV file, Export orders. Shopify emails that one to you.",
];
const AMAZON_FILES = [
  "Reports, Business Reports, Detail Page Sales and Traffic by Child Item.",
  "Reports, SKU Economics.",
];
// An owner-operator (platform 'any'): the upload page reads the statement
// before it sends it (lib/bank.js) and reads both files the moment they land.
const BY_HAND_FILES = [
  "Your business account's activity for the last 12 months, as CSV: your bank's Download or Export button on the account's activity page, then CSV. Only each line's date, description and amount are sent, with long numbers masked to their last 4.",
  "Your prices, if you did not send them from the page you paid on: your most common jobs, what you charge for each and how many you do a month, typed on your upload page.",
];

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// What the card was charged, and what happens after (lib/checkout.js: the first
// month at signing, then only a month that's proven). The email's lines on the card,
// and the cancel paragraph's promise.
const fee = `$${MONTHLY_FEE_USD.toLocaleString("en-US")}`;
export const CARD_SAVED = `Your first month is paid: ${fee}, and your card is saved for the months after.`;
export const FIRST_CALL = "Your first sealed call comes by email: the move, its expected dollars and their range, and how " +
  "and when it is graded, written down and sealed before you make it.";
export const CHARGED_WHEN = `Each sealed call is graded on your own numbers over the ${GRADED_OVER_DAYS} days after it. ` +
  `After your first month, you only pay in a month Hubris has brought you ${fee} in sales or savings: when the calls made in a month prove ` +
  `${fee}, that month is ${fee}, charged the day it is proven. A month not proven by day ${MONTH_DECIDED_DAY} after it ` +
  `began, you don't pay for. A call alone charges nothing.`;
export const CANCEL_AFTER = "Cancel any time and nothing more is charged. Your Record is yours to export, free, including " +
  "the day you cancel.";

/**
 * The email after checkout (the copy chief's wording, 27 Nov 2026; the card
 * lines 6 Dec 2026, for the first month paid at signing), with only the
 * platform block that applies. It says what happens next and nothing else: the
 * first month is paid and the card saved, the first sealed call comes by
 * email, after the first month only a month that proves $1,000 is charged,
 * and the plan cancels online. It says
 * what Hubricon is, never what it lacks, and nothing about a phone call the
 * buyer may never have had (red team R30). It promises no time for the first
 * Brief.
 */
export function welcomeEmail({ platform, route = null, uploadUrl: upload, cancelUrl, portalUrl }) {
  if (route === TREE_ROUTE) return treeWelcome({ cancelUrl, portalUrl });
  const amazon = platform === "amazon";
  const byHand = platform === BY_HAND_PLATFORM;
  const heading = byHand
    ? "What to send, your bank statement, your prices, or both:"
    : amazon
    ? "What to send, if you sell on Amazon, one file per month for the last 6 months:"
    : "What to send, if you sell on Shopify:";
  const files = byHand ? BY_HAND_FILES : amazon ? AMAZON_FILES : SHOPIFY_FILES;
  const portal = String(portalUrl).replace(/^https?:\/\/(www\.)?/i, "");
  const next = [
    ...(byHand
      ? ["Each file shows Read the moment it arrives, or says what to fix."]
      : ["Each file shows Received, then Read, or says what to fix.",
        `Profit Brief No. 001 is written once both ${amazon ? "reports" : "files"} are in.`]),
    FIRST_CALL,
    CHARGED_WHEN,
    `Each call is on your Record at ${portal}. Sign in there with the email you gave at checkout.`,
    "Cancel online whenever you like, with the link below.",
  ];

  const text = [
    "Hi,",
    CARD_SAVED,
    `Your upload page is here:\n${upload}`,
    "Keep this email. The link is yours alone.",
    `${heading}\n${files.map((f, i) => `${i + 1}. ${f}`).join("\n")}`,
    `What happens next:\n${next.join("\n")}`,
    `To cancel online, open this link and confirm:\n${cancelUrl}\n${CANCEL_AFTER}`,
    "Reply to this email and it reaches me.",
    "Our team\nHubricon",
  ].join("\n\n");

  const html = [
    `<div style="max-width:520px;margin:0 auto;padding:32px 24px;font-family:${EMAIL_FONT};color:${EMAIL_INK};font-size:16px;line-height:1.6">`,
    `  <p style="font-size:17px;font-weight:600;letter-spacing:-0.01em;color:${EMAIL_INK};margin:0 0 28px">Hubricon</p>`,
    `  <p ${EMAIL_P}>Hi,</p>`,
    `  <p ${EMAIL_P}>${esc(CARD_SAVED)}</p>`,
    `  <p ${EMAIL_P}>Your upload page is here:<br><a href="${esc(upload)}" ${EMAIL_URL}>${esc(upload)}</a></p>`,
    `  <p ${EMAIL_P}>Keep this email. The link is yours alone.</p>`,
    `  <p ${EMAIL_P}>${esc(heading)}</p>`,
    `  <ol ${EMAIL_LIST}>\n${files.map((f) => `    <li style="margin:0 0 8px">${esc(f)}</li>`).join("\n")}\n  </ol>`,
    `  <p ${EMAIL_P}>What happens next:<br>${next.map(esc).join("<br>")}</p>`,
    `  <p ${EMAIL_P}>To cancel online, open this link and confirm:<br><a href="${esc(cancelUrl)}" ${EMAIL_URL}>${esc(cancelUrl)}</a><br>${esc(CANCEL_AFTER)}</p>`,
    `  <p ${EMAIL_SMALL}>Reply to this email and it reaches me.</p>`,
    `  <hr style="border:0;border-top:1px solid ${EMAIL_RULE};margin:8px 0 20px">`,
    `  <p style="font-size:14px;color:${EMAIL_INK};margin:0">Our team<br><span style="color:${EMAIL_INK_2}">Hubricon</span></p>`,
    `</div>`,
  ].join("\n");

  return { subject: WELCOME_SUBJECT, text, html };
}

// What setup asks for in the owner app, in its order (lib/owner.js setupView's three panels): the invoice export is
// the one it needs; the other two can wait (setup, redrawn 2026-12-09)
export const TREE_STEPS = [
  "Your sales (needed): your invoice export, every line with the date, the customer and the amount. In QuickBooks, the Sales by Customer Detail report, saved as CSV.",
  "Your bank and bills (optional): a statement and your supplier bills, so Hubris can spot software it can replace and a supplier's price rise.",
  "Your rules (optional): four limits Hubris keeps. Change them if you like.",
];
export const TREE_SIGN_IN = "To sign in, type the email you gave at checkout. A six-digit code comes to this inbox, then your device gets a passkey.";
export const TREE_OPENS = "The app opens once your invoice export is in. Hubris builds the rest from it.";

/**
 * The same email for a distributor (the route "tree", 2026-12-04): the card lines and the cancel
 * paragraph are the ones above; the link is the owner app, where setup is, and how to sign in to
 * it. It names no upload page: a distributor's files go in at setup, in the app.
 */
function treeWelcome({ cancelUrl, portalUrl }) {
  const next = ["Hubris reads each file the moment it arrives.", CHARGED_WHEN, "Cancel online whenever you like, with the link below."];
  const text = [
    "Hi,",
    CARD_SAVED,
    `Your Hubricon app is here:\n${portalUrl}\n${TREE_SIGN_IN}`,
    `Setup is three steps, and only the first is needed:\n${TREE_STEPS.map((f, i) => `${i + 1}. ${f}`).join("\n")}\n${TREE_OPENS}`,
    `What happens next:\n${next.join("\n")}`,
    `To cancel online, open this link and confirm:\n${cancelUrl}\n${CANCEL_AFTER}`,
    "Reply to this email and it reaches me.",
    "Our team\nHubricon",
  ].join("\n\n");

  const html = [
    `<div style="max-width:520px;margin:0 auto;padding:32px 24px;font-family:${EMAIL_FONT};color:${EMAIL_INK};font-size:16px;line-height:1.6">`,
    `  <p style="font-size:17px;font-weight:600;letter-spacing:-0.01em;color:${EMAIL_INK};margin:0 0 28px">Hubricon</p>`,
    `  <p ${EMAIL_P}>Hi,</p>`,
    `  <p ${EMAIL_P}>${esc(CARD_SAVED)}</p>`,
    `  <p ${EMAIL_P}>Your Hubricon app is here:<br><a href="${esc(portalUrl)}" ${EMAIL_URL}>${esc(portalUrl)}</a><br>${esc(TREE_SIGN_IN)}</p>`,
    `  <p ${EMAIL_P}>Setup is three steps, and only the first is needed:</p>`,
    `  <ol ${EMAIL_LIST}>\n${TREE_STEPS.map((f) => `    <li style="margin:0 0 8px">${esc(f)}</li>`).join("\n")}\n  </ol>`,
    `  <p ${EMAIL_P}>${esc(TREE_OPENS)}</p>`,
    `  <p ${EMAIL_P}>What happens next:<br>${next.map(esc).join("<br>")}</p>`,
    `  <p ${EMAIL_P}>To cancel online, open this link and confirm:<br><a href="${esc(cancelUrl)}" ${EMAIL_URL}>${esc(cancelUrl)}</a><br>${esc(CANCEL_AFTER)}</p>`,
    `  <p ${EMAIL_SMALL}>Reply to this email and it reaches me.</p>`,
    `  <hr style="border:0;border-top:1px solid ${EMAIL_RULE};margin:8px 0 20px">`,
    `  <p style="font-size:14px;color:${EMAIL_INK};margin:0">Our team<br><span style="color:${EMAIL_INK_2}">Hubricon</span></p>`,
    `</div>`,
  ].join("\n");

  return { subject: TREE_SUBJECT, text, html };
}

// ---------------------------------------------------------- the database --
async function findClient(db, { subscription, customer, email }) {
  for (const [column, value] of [["stripe_subscription_id", subscription], ["stripe_customer_id", customer], ["contact_email", email]]) {
    if (!value) continue;
    const { data, error } = await db.from("clients").select(CLIENT_COLS).eq(column, value).maybeSingle();
    if (error) return { error: error.message };
    if (data) return { client: data };
  }
  return { client: null };
}

/**
 * create | same | convert | duplicate | conflict. In setup mode a session has
 * a customer and no subscription, so "the same session again" is the same
 * customer; a subscription session from before setup mode is matched by its
 * subscription as before.
 */
export function decide(client, facts) {
  if (!client) return "create";
  if (client.plan === PLAN) {
    if (facts.subscription && client.stripe_subscription_id === facts.subscription) return "same";
    if (!facts.subscription && facts.customer && client.stripe_customer_id === facts.customer) return "same";
  }
  if (LIVE.includes(client.status)) return client.plan === PLAN ? "duplicate" : "conflict";
  // A card client still waiting for go-live has its card saved already: a
  // second checkout is a duplicate, never a second card on the row.
  if (client.plan === PLAN && client.status === WAITING && (client.stripe_customer_id || client.stripe_subscription_id)) {
    return "duplicate";
  }
  return "convert";
}

function paidRow(facts, now) {
  return {
    plan: PLAN,
    status: WAITING,
    platform: facts.platform,
    monthly_fee_usd: MONTHLY_FEE_USD,
    free_months: 0,
    stripe_customer_id: facts.customer,
    stripe_subscription_id: facts.subscription,
    retainer_started_at: now.toISOString(),
    retainer_source: "first_invoice",
  };
}

/** One row per (kind, session): a note for Hagen's digest, never a second time. */
async function logOnce(db, kind, clientId, facts, extra = {}) {
  try {
    const seen = await db.from("funnel_events").select("id").eq("kind", kind).eq("note", facts.id).limit(1);
    if (seen.error || seen.data?.length) return;
    await db.from("funnel_events").insert({
      kind, client_id: clientId, note: facts.id,
      payload: { plan: PLAN, platform: facts.platform, route: facts.route, customer: facts.customer, subscription: facts.subscription,
        // engine golive.paid_at_signing reads `charged`
        charged: facts.charged, payment_intent: facts.paymentIntent, amount_paid_usd: facts.amountPaid, ...extra },
    });
  } catch {
    // A log line never fails a payment.
  }
}

/**
 * Did this session's card page create this client? Asked when the same session comes round again (`same`): the
 * `self_serve_paid` note written the first time says what happened then. A business that was there before and took
 * this session's card (`convert`) reads as `same` from then on, and its note says `convert`, so it is never "made
 * here". No note, or one from before notes said this, answers no.
 */
async function madeBySession(db, clientId, sessionId) {
  try {
    const { data, error } = await db.from("funnel_events").select("client_id, payload").eq("kind", "self_serve_paid").eq("note", sessionId).limit(1);
    if (error || !data?.length) return false;
    return data[0].client_id === clientId && data[0].payload?.outcome === "create";
  } catch {
    return false;
  }
}

async function ensureClient(db, facts, now) {
  let found = await findClient(db, facts);
  if (found.error) return fail("database", found.error);
  let what = decide(found.client, facts);

  if (what === "create") {
    const { data, error } = await db.from("clients")
      .insert({ contact_email: facts.email, contact_name: facts.name, ...paidRow(facts, now) })
      .select(CLIENT_COLS).single();
    if (!error) return { ok: true, client: data, what };
    if (!isDuplicate(error)) return fail("database", error.message);
    // The other caller got there first: read what it wrote.
    found = await findClient(db, facts);
    if (found.error || !found.client) return fail("database", found.error ?? "client vanished after a duplicate insert");
    what = decide(found.client, facts);
  }

  const client = found.client;
  if (what === "conflict") {
    return fail("conflict", `client ${client.id} is ${client.status} on the ${client.plan} plan`, { clientId: client.id });
  }
  if (what === "convert") {
    const patch = { ...paidRow(facts, now), declined_at: null, ...(client.contact_name ? {} : { contact_name: facts.name }) };
    const { error } = await db.from("clients").update(patch).eq("id", client.id);
    if (error) return fail("database", error.message);
    return { ok: true, client: { ...client, ...patch }, what };
  }
  return { ok: true, client, what };
}

async function mintToken(db, clientId, token, now) {
  const { error } = await db.rpc("create_intake_token", {
    p_client_id: clientId,
    p_token_hash: tokenHash(token),
    p_label: TOKEN_LABEL,
    p_expires_at: new Date(now.getTime() + TOKEN_DAYS * 86400000).toISOString(),
  });
  return !error || isDuplicate(error) ? null : error.message;
}

/** The owner app (/app) signs in with `create_user: false`, so the buyer's user and seat must exist before the email says "sign in". */
export async function ensureSeat(db, clientId, email) {
  let userId = null;
  const created = await db.auth.admin.createUser({ email, email_confirm: true });
  if (!created.error && created.data?.user?.id) {
    userId = created.data.user.id;
  } else {
    for (let page = 1; page <= 20 && !userId; page += 1) {
      const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) return error.message;
      const users = data?.users ?? [];
      userId = users.find((u) => (u.email || "").toLowerCase() === email)?.id ?? null;
      if (users.length < 1000) break;
    }
    if (!userId) return created.error?.message ?? "could not create the owner app's user";
  }
  const { error } = await db.from("client_users")
    .upsert({ user_id: userId, client_id: clientId, role: "owner" }, { onConflict: "user_id,client_id" });
  return error ? error.message : null;
}

/**
 * Provision one completed session: the card saved on a customer.
 * Resolves to
 *   { ok: true, clientId, email, platform, route, token, uploadUrl, billingUrl, outcome, madeHere, emailed }
 *   { ok: false, error, detail }   error: not_self_serve | not_paid | not_configured | no_email |
 *                                         database | conflict | token | seat | email
 * (`not_paid` keeps its name: the session has not saved a card on a customer yet.)
 * `welcome: true` (the webhook) also guarantees the seat and sends the email;
 * without it (the paid page) the seat is tried once and nothing is sent.
 */
export async function provisionSelfServe({ db, session, env = {}, now = new Date(), welcome = false, fetchImpl }) {
  if (!isSelfServe(session)) return fail("not_self_serve");
  if (!cardSaved(session)) return fail("not_paid", session.payment_status);
  const secret = env.CHECKOUT_TOKEN_SECRET;
  if (!secret) return fail("not_configured", "CHECKOUT_TOKEN_SECRET not set");
  const facts = sessionFacts(session);
  if (!facts.id || !facts.email) return fail("no_email", "the paid session carries no usable email");
  // Checkout makes a customer (customer_creation: "always") and the card is
  // saved on it; go-live charges that card. Without one there is nothing to charge.
  if (!facts.customer) return fail("not_paid", "the session has no customer, so no saved card");

  const made = await ensureClient(db, facts, now);
  if (!made.ok) {
    if (made.error === "conflict") await logOnce(db, "self_serve_conflict", made.clientId, facts, { detail: made.detail });
    return made;
  }
  const client = made.client;
  if (made.what === "create" || made.what === "convert") await logOnce(db, "self_serve_paid", client.id, facts, { outcome: made.what });
  // this card page made this business: the call that created it, or the same session asked again once its note says so
  const madeHere = made.what === "create" || (made.what === "same" && await madeBySession(db, client.id, facts.id));
  if (made.what === "duplicate") {
    await logOnce(db, "self_serve_duplicate_payment", client.id, facts,
      { kept_subscription: client.stripe_subscription_id, kept_customer: client.stripe_customer_id });
  }

  const token = uploadToken(secret, facts.id);
  const tokenError = await mintToken(db, client.id, token, now);
  if (tokenError) return fail("token", tokenError, { clientId: client.id });

  const base = siteBase(env);
  const result = {
    ok: true,
    clientId: client.id,
    email: client.contact_email || facts.email,
    platform: made.what === "duplicate" || made.what === "same" ? client.platform || facts.platform : facts.platform,
    route: facts.route,
    token,
    uploadUrl: uploadUrl(base, token),
    billingUrl: billingUrl(base, secret, client.id),
    outcome: made.what,
    // true only for the business this session's own card page created; never one that was there before
    madeHere,
    emailed: false,
    // what /start's paid screen may say: still waiting for go-live (not on monthly billing yet),
    // and the day they paid, from which golive.py counts proven dollars
    clientStatus: client.status ?? null,
    startedAt: client.retainer_started_at ?? null,
  };

  // what the owner told Hagen on the demo, carried to this business so Yours is ready on day one (lib/discovery_carry.js):
  // only when the pay link named a business a saved demo was for; never fails this setup
  result.discovery = (await carryDiscovery({ db, clientId: client.id, session, now })).carried;

  if (!welcome) {
    // The page beat the webhook: give the buyer their seat now if it is quick, and let the webhook insist on it.
    if (made.what === "create" || made.what === "convert") await ensureSeat(db, client.id, result.email).catch(() => null);
    return result;
  }

  const prior = await db.from("client_emails").select("id")
    .eq("client_id", client.id).eq("kind", WELCOME_KIND).eq("ref_id", facts.id).maybeSingle();
  if (prior.error) return fail("database", prior.error.message, { clientId: client.id });
  if (prior.data) return result;

  let seatError;
  try { seatError = await ensureSeat(db, client.id, result.email); } catch (err) { seatError = String(err?.message || err); }
  if (seatError) return fail("seat", seatError, { clientId: client.id });

  let subject = WELCOME_SUBJECT;
  if (!isInternal(result.email)) {
    const mail = welcomeEmail({
      platform: result.platform,
      route: result.route,
      uploadUrl: result.uploadUrl,
      cancelUrl: result.billingUrl,
      portalUrl: `${base}/app`,
    });
    const sent = await sendResend({
      apiKey: env.RESEND_API_KEY,
      from: env.EMAIL_FROM || DEFAULT_FROM,
      to: result.email,
      replyTo: env.EMAIL_REPLY_TO || DEFAULT_REPLY_TO,
      ...mail,
      ...(fetchImpl ? { fetchImpl } : {}),
      env, // TEST_MODE in this environment sends the welcome to FOUNDER_EMAIL instead (lib/test_mode.js)
    });
    if (!sent.ok) return fail("email", sent.error, { clientId: client.id });
    result.emailed = true;
    subject = mail.subject;
  }
  const noted = await db.from("client_emails")
    .insert({ client_id: client.id, kind: WELCOME_KIND, ref_id: facts.id, subject });
  if (noted.error && !isDuplicate(noted.error)) return fail("database", noted.error.message, { clientId: client.id });
  return result;
}
