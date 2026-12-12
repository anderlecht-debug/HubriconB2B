/**
 * What the Stripe webhook does with an event once api/stripe-webhook.js has
 * proved it came from Stripe. Split out so it runs against a fake database in
 * lib/stripe_events.test.mjs.
 *
 * Four jobs:
 *
 *   1. Mirror every invoice into `invoices`, so the Profit Record's
 *      denominator is what Stripe billed rather than what we assume.
 *   2. Hold every retainer invoice at draft (auto_advance=false). The hourly
 *      operator judges it against the Profit Record and either sends it or
 *      voids it unsent, so a client never receives a bill the Record has not
 *      covered (terms §3). Without the hold Stripe finalizes and emails a
 *      subscription invoice about an hour after creating it, and the gate
 *      could only void it after the client had read it.
 *   3. Keep the client row's status in step with what Stripe says: paid,
 *      past due, ended.
 *   4. Set up a client who paid on /start (plan self_serve): a completed
 *      Checkout Session (payment mode since 6 Dec 2026: the first month's
 *      $1,000 charged, the card saved on a customer, no subscription) becomes
 *      the client row, the upload link, the owner app's seat and the welcome
 *      email (lib/provision.js), with no person in the loop, and its card
 *      becomes the customer's default, the one go-live charges. That is the
 *      only way this file ever creates a client.
 *
 * An invoice never creates a client. The operator provisions every booking
 * and a completed Checkout Session provisions every card client, so an
 * invoice for a customer no client matches is not ours to act on.
 *
 * A self-serve invoice is never held (job 2). That client paid the first month
 * at checkout, and the card is charged $1,000 a month from go-live (engine
 * golive.py makes the subscription: on day 30 when $1,000 was proven in time,
 * else the day it is), and nothing judges the invoice first: the offer on
 * /start is a flat price, and a held draft would simply never be collected. A
 * $0 invoice is mirrored like any other, but it is not a charge: it never
 * moves a card client from waiting (status 'pending') to 'active'.
 */
import { PLAN as SELF_SERVE, cardSaved, isSelfServe } from "./checkout.js";
import { provisionSelfServe } from "./provision.js";

const idOf = (v) => (v && typeof v === "object" ? v.id : v) || null;

// Stripe holds money in integer cents; the ledger holds dollars.
const dollars = (cents) => (cents == null ? null : cents / 100);
const stamp = (unix) => (unix ? new Date(unix * 1000).toISOString() : null);
const day = (unix) => (unix ? stamp(unix).slice(0, 10) : null);

// Webhooks arrive in any order. A late `invoice.created` must not drag a paid
// invoice back to draft, so a mirrored row only ever moves forward.
const RANK = { draft: 0, open: 1, uncollectible: 2, paid: 3, void: 3 };

export const INVOICE_EVENTS = new Set([
  "invoice.created",
  "invoice.finalized",
  "invoice.paid",
  "invoice.payment_failed",
  "invoice.voided",
  "invoice.marked_uncollectible",
]);

// Every event the endpoint must be subscribed to. scripts/stripe-setup.mjs
// reads this list, so the subscription and the handler cannot drift apart
// again: until 2026-09-25 the endpoint was created with three events and the
// open invoice the gate voids never reached the mirror.
export const CHECKOUT_EVENTS = new Set([
  "checkout.session.completed",
  // Card payments settle at once, so `completed` already says paid. This one
  // only fires for a delayed method, kept so a later change in the dashboard
  // (a bank debit switched on) cannot leave a paid buyer without a setup.
  "checkout.session.async_payment_succeeded",
]);
export const WEBHOOK_EVENTS = [...INVOICE_EVENTS, "customer.subscription.deleted", ...CHECKOUT_EVENTS];

/** The subscription an invoice was raised by. API 2025-03-31 (basil) moved it under `parent`. */
export function subscriptionOf(invoice) {
  const details = invoice.parent?.subscription_details ?? invoice.subscription_details ?? null;
  const raw = details?.subscription ?? invoice.subscription ?? null;
  return { id: raw && typeof raw === "object" ? raw.id : raw, metadata: details?.metadata ?? {} };
}

/**
 * The month an invoice bills for. A subscription invoice's own period_start
 * and period_end describe the period that just ended (Stripe bills a month in
 * advance and reports usage in arrears); its line carries the month served,
 * which is what the letters name.
 */
export function servicePeriod(invoice) {
  const line = invoice.lines?.data?.find((l) => l.period?.start) ?? null;
  return {
    start: day(line?.period?.start ?? invoice.period_start),
    end: day(line?.period?.end ?? invoice.period_end),
  };
}

async function first(query) {
  const { data, error } = await query.maybeSingle();
  return error ? null : data;
}

/** The client an invoice belongs to: by the id we stamped on it, the Stripe customer we recorded, or the email. */
export async function findClientId(db, { hint, customer, email }) {
  if (hint) {
    const byId = await first(db.from("clients").select("id").eq("id", hint));
    if (byId) return byId.id;
  }
  if (customer) {
    const byCustomer = await first(db.from("clients").select("id").eq("stripe_customer_id", customer));
    if (byCustomer) return byCustomer.id;
  }
  if (email) {
    const byEmail = await first(db.from("clients").select("id").eq("contact_email", email));
    if (byEmail) return byEmail.id;
  }
  return null;
}

/**
 * Mirror what Stripe says we billed, keyed on stripe_invoice_id, so a retry or
 * a later status change updates the same row. Only the columns Stripe owns are
 * written: the gate's decision and any refund are the operator's, and an
 * upsert leaves columns it does not name alone.
 */
export async function mirrorInvoice(db, invoice) {
  const sub = subscriptionOf(invoice);
  const email = invoice.customer_email ? invoice.customer_email.toLowerCase() : null;
  const hint = sub.metadata?.hubricon_client_id ?? invoice.metadata?.hubricon_client_id ?? null;
  const clientId = await findClientId(db, { hint, customer: invoice.customer, email });

  const { data: stored, error: readError } = await db
    .from("invoices").select("status").eq("stripe_invoice_id", invoice.id).maybeSingle();
  if (readError) return { clientId, stored: null, error: readError };
  const status = invoice.status ?? "draft";
  if (stored && (RANK[stored.status] ?? 0) > (RANK[status] ?? 0)) {
    return { clientId, stored, skipped: true };
  }

  const period = servicePeriod(invoice);
  const row = {
    client_id: clientId,
    stripe_invoice_id: invoice.id,
    stripe_customer_id: invoice.customer,
    number: invoice.number ?? null,
    status,
    currency: invoice.currency ?? "usd",
    amount_due: dollars(invoice.amount_due),
    amount_paid: dollars(invoice.amount_paid) ?? 0,
    period_start: period.start,
    period_end: period.end,
    issued_at: stamp(invoice.status_transitions?.finalized_at) ?? stamp(invoice.created),
    paid_at: stamp(invoice.status_transitions?.paid_at),
    voided_at: stamp(invoice.status_transitions?.voided_at),
    hosted_invoice_url: invoice.hosted_invoice_url ?? null,
    raw: invoice,
  };
  const { error } = await db.from("invoices").upsert(row, { onConflict: "stripe_invoice_id" });
  return { clientId, stored, error };
}

/** Should this invoice wait at draft for the gate? Only a retainer draft of ours, never one already moved on,
 *  never a $0 one (the trial invoice Stripe raises when billing starts bills nothing, so there is nothing to judge),
 *  and never a self-serve one: `plan` is the client row's plan when the caller has read it. */
export function shouldHold(invoice, { clientId, stored, plan }) {
  if (invoice.status !== "draft" || invoice.auto_advance === false) return false;
  if (!(Number(invoice.amount_due) > 0)) return false;
  if (stored && stored.status !== "draft") return false;
  const sub = subscriptionOf(invoice);
  if (sub.metadata?.hubricon_plan === SELF_SERVE || plan === SELF_SERVE) return false;
  return Boolean(sub.id) && Boolean(sub.metadata?.hubricon_client_id || clientId);
}

/** The plan on a client row, or null when it cannot be read (a failed read never lifts a hold). */
async function planOf(db, clientId) {
  if (!clientId) return null;
  const row = await first(db.from("clients").select("plan").eq("id", clientId));
  return row?.plan ?? null;
}

/**
 * The card a session saved, and the payment it made: a payment session's
 * PaymentIntent (its payment method, saved for later charges), or a setup
 * session's SetupIntent (2 to 6 Dec 2026); { pm: null } for a session that
 * saved none.
 */
async function savedCardOf(stripe, session) {
  const pi = session.payment_intent;
  if (pi) {
    const intent = typeof pi === "object" ? pi : await stripe.paymentIntents.retrieve(pi);
    return { pm: idOf(intent?.payment_method), owner: idOf(intent?.customer), paymentIntent: intent?.id ?? idOf(pi) };
  }
  const si = session.setup_intent;
  if (!si) return { pm: null };
  const intent = typeof si === "object" ? si : await stripe.setupIntents.retrieve(si);
  return { pm: idOf(intent?.payment_method), owner: idOf(intent?.customer) };
}

/** Does this session carry a card we keep (a payment or a setup), with the Stripe client able to read it? */
const carriesCard = (stripe, session) =>
  (session.payment_intent && stripe?.paymentIntents) || (session.setup_intent && stripe?.setupIntents);

/**
 * Who a pay link from the call said it was for (lib/checkout.js prospectFor, on the session's metadata), as the
 * fields of a Stripe customer update: the business as the customer's name, a one-line description, and the same
 * three in its metadata. Empty for a session from the plain button, which leaves the customer as Checkout made it.
 */
export function customerDetails(session) {
  const m = session?.metadata ?? {};
  const pick = (k) => (typeof m[`hubricon_${k}`] === "string" ? m[`hubricon_${k}`].trim() : "");
  const business = pick("business"), first = pick("first"), city = pick("city");
  if (!business && !first && !city) return {};
  const metadata = Object.fromEntries([["hubricon_business", business], ["hubricon_first", first], ["hubricon_city", city]].filter(([, v]) => v));
  const description = [first && business ? `${first} at ${business}` : first || business, city].filter(Boolean).join(", ");
  return { ...(business ? { name: business } : {}), description: `${description} (from the call)`, metadata };
}

/**
 * The card the buyer saved becomes their customer's default payment method,
 * so go-live (engine billing.saved_card) charges that one and no other.
 * Attached first if Checkout left it loose. A subscription session from before
 * setup mode carries neither intent and is left as it is. Returns null, or an
 * error message so Stripe retries the event.
 */
async function saveCard(stripe, session) {
  if (!carriesCard(stripe, session)) return null;
  const customer = idOf(session.customer);
  try {
    const { pm, owner } = await savedCardOf(stripe, session);
    if (!pm || !customer) return `No saved card on ${session.id}`;
    if (owner !== customer) await stripe.paymentMethods.attach(pm, { customer });
    // and, for a pay link from the call, the customer carries the business's name, not only the cardholder's
    await stripe.customers.update(customer, { invoice_settings: { default_payment_method: pm }, ...customerDetails(session) });
  } catch (err) {
    return `Saved card error on ${session.id}: ${err.message}`;
  }
  return null;
}

/**
 * A second checkout by a client already set up (provision's "duplicate")
 * charged a second $1,000 and saved a second card on a second customer. The
 * row keeps the first, so the second payment is refunded in full at once and
 * the second card removed: nothing is kept that the client did not mean to
 * leave with us. The refund carries the payment's own idempotency key, so a
 * retried event refunds once. Returns null, or an error message so Stripe
 * retries the event.
 */
async function dropDuplicateCard(db, stripe, session, clientId) {
  if (!carriesCard(stripe, session)) return null;
  let pm = null;
  let paymentIntent = null;
  let refund = null;
  try {
    ({ pm, paymentIntent } = await savedCardOf(stripe, session));
    if (paymentIntent && session.payment_status === "paid") {
      const made = await stripe.refunds.create(
        { payment_intent: paymentIntent, metadata: { hubricon_refund: "duplicate" } },
        { idempotencyKey: `duplicate-${paymentIntent}` });
      refund = made?.id ?? null;
    }
  } catch (err) {
    // Delivered again after the idempotency key has lapsed: the payment is already back, which is done.
    if (!/already been refunded|charge_already_refunded/i.test(`${err?.message ?? ""} ${err?.code ?? ""}`)) {
      return `Duplicate payment refund error on ${session.id}: ${err.message}`;
    }
  }
  try {
    if (pm) await stripe.paymentMethods.detach(pm);
  } catch (err) {
    if (!/not attached|No such PaymentMethod/i.test(err?.message ?? "")) {
      return `Duplicate card removal error on ${session.id}: ${err.message}`;
    }
  }
  try {
    await db.from("funnel_events").insert({
      kind: "self_serve_duplicate_card_removed", client_id: clientId, note: session.id,
      payload: { plan: SELF_SERVE, customer: idOf(session.customer), payment_method: pm ?? null,
        payment_intent: paymentIntent, refund },
    });
  } catch {
    // A log line never fails a removal.
  }
  return null;
}

/**
 * Handle one verified event. Returns null when done, or an error message the
 * route turns into a 500 so Stripe retries. Every write is an idempotent
 * upsert or update, so a retry that processes an event twice is harmless.
 */
export async function handleStripeEvent(event, { db, stripe, env = {}, fetchImpl }) {
  let clientId = null;

  if (CHECKOUT_EVENTS.has(event.type)) {
    const session = event.data.object;
    // Another Checkout on this Stripe account is not ours to act on, and a
    // session that completed without paying is not a client yet. A payment
    // session completes "paid": the first month charged, the card saved on the
    // customer, and no subscription exists.
    if (!isSelfServe(session) || !cardSaved(session)) return null;
    const made = await provisionSelfServe({ db, session, env, welcome: true, fetchImpl });
    if (!made.ok) {
      return `Self-serve setup error on ${session.id}: ${made.error}${made.detail ? ` (${made.detail})` : ""}`;
    }
    const failed = made.outcome === "duplicate"
      ? await dropDuplicateCard(db, stripe, session, made.clientId)
      : await saveCard(stripe, session);
    if (failed) return failed;
    // The first invoice's events can land before the session's does, and were
    // mirrored against no client. Now there is one.
    const customer = typeof session.customer === "object" ? session.customer?.id : session.customer;
    if (customer) {
      const { error } = await db.from("invoices").update({ client_id: made.clientId })
        .eq("stripe_customer_id", customer).is("client_id", null);
      if (error) return `Invoice backfill error on ${session.id}: ${error.message}`;
    }
    return null;
  }

  if (INVOICE_EVENTS.has(event.type)) {
    const invoice = event.data.object;
    const mirrored = await mirrorInvoice(db, invoice);
    if (mirrored.error) return `Invoice mirror error: ${mirrored.error.message}`;
    clientId = mirrored.clientId;

    if (event.type === "invoice.created" && shouldHold(invoice, mirrored)
        && (await planOf(db, clientId)) !== SELF_SERVE) {
      try {
        await stripe.invoices.update(invoice.id, { auto_advance: false });
      } catch (err) {
        // A 500 makes Stripe retry, and Stripe waits on a failing
        // invoice.created before it finalizes. If the hold never lands, the
        // gate still judges the invoice once it is open.
        return `Hold error on ${invoice.id}: ${err.message}`;
      }
    }
  }

  switch (event.type) {
    case "invoice.paid": {
      // A payment keeps a client in good standing, or puts a pending one
      // there; it never brings back a client who has left.
      if (!clientId) break;
      const invoice = event.data.object;
      const { data: client, error: findError } = await db
        .from("clients").select("id, status, plan, stripe_customer_id, retainer_started_at")
        .eq("id", clientId).maybeSingle();
      if (findError) return `Provisioning lookup error: ${findError.message}`;
      if (!client) break;
      const patch = {};
      if (!client.stripe_customer_id) patch.stripe_customer_id = invoice.customer;
      // A card client is active once money is taken: a $0 invoice leaves
      // them waiting for go-live.
      const charged = client.plan !== SELF_SERVE || Number(invoice.amount_paid) > 0;
      if (charged && (client.status === "pending" || client.status === "past_due")) patch.status = "active";
      // terms.html §3: the retainer starts the day they say yes. The first
      // invoice is the earliest hard evidence of that yes we ever hold, so it
      // stands in until someone records the real date, but it never
      // overwrites a date already set, which is always better evidence.
      if (!client.retainer_started_at && invoice.period_start) {
        patch.retainer_started_at = stamp(invoice.period_start);
        patch.retainer_source = "first_invoice";
      }
      if (Object.keys(patch).length === 0) break;
      const { error } = await db.from("clients").update(patch).eq("id", client.id);
      if (error) return `Provisioning error: ${error.message}`;
      break;
    }
    case "invoice.payment_failed": {
      if (!clientId) break;
      const { error } = await db.from("clients").update({ status: "past_due" })
        .eq("id", clientId).in("status", ["pending", "active"]);
      if (error) return `Status error: ${error.message}`;
      break;
    }
    case "customer.subscription.deleted": {
      // Only the subscription on the client row ends the engagement. The
      // downsell to Recovery Only ends the retainer's subscription too, after
      // clearing it from the row, and that client has not left.
      const subscription = event.data.object;
      const { error } = await db.from("clients").update({ status: "churned" })
        .eq("stripe_subscription_id", subscription.id).in("status", ["pending", "active", "past_due"]);
      if (error) return `Status error: ${error.message}`;
      break;
    }
    default:
      break;
  }
  return null;
}
