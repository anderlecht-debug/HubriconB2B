/**
 * Every order placed on the ordering page is emailed to the distributor (docs/history/SPEC.md section 11, "No
 * lost orders", task 11b). The route writes an "order" event to the outbox as it places the order; this
 * delivers those events, the moment the order is placed and again on the hourly catch-up
 * (scripts/hubris-catchup.mjs) for any that could not go. Each event is claimed before it is sent, so two
 * passes never send it twice; one that could not go is let go again for the next pass.
 *
 * TEST_MODE holds (lib/tool_email.js sendResend): while it is on, the email goes to FOUNDER_EMAIL, its subject
 * naming who it was meant for.
 *
 * Task 15b adds the rest of the ordering page's email through the same outbox: to the distributor, each buyer's
 * booking ("booking") and each standing order a buyer sets up, changes, skips, pauses or stops, and any run that
 * could not be placed ("standing"); to the buyer, only when they left their address and have not turned email off,
 * each order's confirmation with its invoice ("buyer_order"), each booking's receipt ("buyer_booking"), and a
 * standing order's reminder, or the distributor stopping it ("buyer_standing"), lib/buyer_mail.js. A buyer email
 * goes only with the distributor's postal address and an unsubscribe link in it; without either it is not sent,
 * and the log says why.
 *
 *   orderEmail(order, { business, timeZone })      -> { subject, text, html }
 *   bookingEmail(booking) / standingEmail(event, s, { days })  -> { subject, text, html }
 *   deliverOrders({ store, env, clientId, fetchFn, now }) -> { emailed, waiting }
 */
import { sendResend } from "./tool_email.js";
import { dayWords, localNow } from "./ordering.js";
import { siteBase } from "./checkout.js";
import { offToken, offUrl } from "./order_link.js";
import { timeWords } from "./owner_audience.js";
import { everyWords, placeAtOf, standingSaid } from "./standing.js";
import { bookingReceipt, orderConfirmation, standingNote } from "./buyer_mail.js";
import { emailsOn } from "./order_place.js";

const money = (c) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function orderEmail(order, { timeZone = "America/Chicago" } = {}) {
  const at = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "numeric", minute: "2-digit" }).format(new Date(order.placed_at));
  const lines = order.lines.map((l) => `${l.qty} × ${l.name} at ${money(l.cents)} = ${money(l.qty * l.cents)}`);
  const head = order.standing ? `${order.account}'s standing order went in at ${at}.` : `${order.account} ordered on your ordering page at ${at}.`;
  const left = (order.dropped ?? []).map((d) => `${d.name} (${d.why})`);
  const text = [head, "", ...lines, "", `Total ${money(order.total)}`, `Delivery ${dayWords(order.delivery)}`, left.length ? `Left out: ${left.join(", ")}.` : null, order.note ? `Note: ${order.note}` : null,
    `Order number ${order.number}`, "", "It is on the account's branch in your app too."].filter((x) => x !== null).join("\n");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#0a0e17;max-width:560px">`
    + `<p style="font-size:16px;margin:0 0 16px">${esc(head)}</p>`
    + `<table style="border-collapse:collapse;font-size:15px;width:100%">${order.lines.map((l) => `<tr><td style="padding:6px 0;border-bottom:1px solid #e6e4dc">${l.qty} × ${esc(l.name)}</td>`
      + `<td style="padding:6px 0;border-bottom:1px solid #e6e4dc;text-align:right">${money(l.qty * l.cents)}</td></tr>`).join("")}`
    + `<tr><td style="padding:10px 0"><strong>Total</strong></td><td style="padding:10px 0;text-align:right"><strong>${money(order.total)}</strong></td></tr></table>`
    + `<p style="font-size:15px;margin:16px 0 4px">Delivery ${esc(dayWords(order.delivery))}</p>`
    + (left.length ? `<p style="font-size:15px;margin:0 0 4px">Left out: ${esc(left.join(", "))}.</p>` : "")
    + (order.note ? `<p style="font-size:15px;margin:0 0 4px">Note: ${esc(order.note)}</p>` : "")
    + `<p style="font-size:13px;color:#636b7a;margin:16px 0 0">Order number ${order.number}. It is on the account's branch in your app too.</p></div>`;
  return { subject: `New order from ${order.account}: ${money(order.total)}, delivery ${dayWords(order.delivery)}`.slice(0, 140), text, html };
}

const lines = (ls) => ls.map((l) => `${l.qty} × ${l.name}`);
const page = (body) => `<div style="font-family:Arial,Helvetica,sans-serif;color:#0a0e17;max-width:560px">${body}</div>`;

/** A buyer's booking from their ordering link, to the distributor (the feed's BOOKING row, by email). */
export function bookingEmail(b) {
  const when = `${dayWords(b.date)} at ${timeWords(b.time)}`;
  const head = `${b.account} booked ${/^[aeiou]/i.test(b.type) ? "an" : "a"} ${b.type.toLowerCase()} from their ordering link, for ${when}.`;
  // the owner app has no Bookings since the three rooms of 2026-12-12: a change is agreed with the buyer directly
  const tail = `To move or cancel it, get in touch with ${b.account}.`;
  return { subject: `${b.account} booked ${b.type.toLowerCase()}: ${when}`.slice(0, 140),
    text: [head, b.note ? `Their note: ${b.note}` : null, "", tail].filter((x) => x !== null).join("\n"),
    html: page(`<p style="font-size:16px;margin:0 0 12px">${esc(head)}</p>` + (b.note ? `<p style="font-size:15px;margin:0 0 12px">Their note: ${esc(b.note)}</p>` : "")
      + `<p style="font-size:13px;color:#636b7a;margin:16px 0 0">${esc(tail)}</p>`) };
}

/** A standing order a buyer set up, changed, skipped, paused or stopped, or a run that could not be placed, to the distributor. */
export function standingEmail(e, s, { days } = {}) {
  const head = standingSaid({ words: everyWords(s, days), ...e }, s.account);
  const showLines = ["created", "changed", "nothing"].includes(e.what);
  const left = (e.dropped ?? []).map((d) => `${d.name} (${d.why})`);
  const tail = ["created", "changed", "resumed"].includes(e.what)
    ? `Each run goes in six hours before your cut-off on the day before delivery, at ${s.account}'s own prices that day, and reaches you as an order.`
    : null;
  return { subject: head.replace(/\.$/, "").replace(/: now /, ": ").slice(0, 140),
    text: [head, ...(showLines ? ["", ...lines(s.lines)] : []), left.length ? `Left out: ${left.join(", ")}.` : null, ...(tail ? ["", tail] : [])].filter((x) => x !== null).join("\n"),
    html: page(`<p style="font-size:16px;margin:0 0 12px">${esc(head)}</p>` + (showLines ? `<ul style="font-size:15px;margin:0 0 12px">${lines(s.lines).map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : "")
      + (left.length ? `<p style="font-size:15px;margin:0 0 12px">Left out: ${esc(left.join(", "))}.</p>` : "") + (tail ? `<p style="font-size:13px;color:#636b7a;margin:16px 0 0">${esc(tail)}</p>` : "")) };
}

/** The ordering page's email, in the order each kind is delivered: the distributor's first, then the buyer's. */
export const MAIL_TYPES = ["order", "booking", "standing", "buyer_order", "buyer_booking", "buyer_standing"];
const momentOf = (iso, timeZone) => { const l = localNow(new Date(iso), timeZone); return `${timeWords(`${Math.floor(l.minutes / 60)}:${String(l.minutes % 60).padStart(2, "0")}`)} on ${dayWords(l.date)}`; };

/**
 * One event's email: { to, mail, from, replyTo } to send, { skip: why } to let go (the buyer turned email off, or
 * there is no postal address to put in it), or null when what it is about cannot be found.
 */
async function mailFor(e, { store, env, contact, setup }) {
  const timeZone = setup.time_zone ?? setup.timezone ?? "America/Chicago";
  const business = setup.business || contact?.business || "";
  const owner = { from: env.EMAIL_FROM || "Hubris <hagen.simmons@hubricon.com>", replyTo: env.EMAIL_REPLY_TO || undefined, to: contact?.email ?? null };
  const find = async (kind) => {
    if (kind === "order") return (await store.orders(e.client_id)).find((o) => o.id === e.body?.order) ?? null;
    if (kind === "booking") return (await store.bookings(e.client_id)).find((b) => b.id === e.body?.booking) ?? null;
    return (await store.standing(e.client_id)).find((s) => s.id === e.body?.standing) ?? null;
  };
  if (e.type === "order") { const o = await find("order"); return o && { ...owner, mail: orderEmail(o, { timeZone }) }; }
  if (e.type === "booking") { const b = await find("booking"); return b && { ...owner, mail: bookingEmail(b) }; }
  if (e.type === "standing") { const s = await find("standing"); return s && { ...owner, mail: standingEmail({ what: e.body.change, ...e.body }, s, { days: setup.ordering?.days }) }; }
  // the buyer's: only to an address they left, with the postal address and the way to stop them
  const kind = e.type.slice("buyer_".length);
  const thing = await find(kind);
  if (!thing) return null;
  const buyer = await store.buyerContact(e.client_id, thing.account);
  if (!emailsOn(buyer)) return { skip: "the buyer has no email on, or turned it off" };
  const postal = String(setup.postal_address ?? "").trim();
  if (!postal) return { skip: "no postal address in setup: every email to a buyer carries it" };
  if (!env.ORDER_LINK_SECRET) return { skip: "no unsubscribe link can be made without ORDER_LINK_SECRET" };
  const ctx = { business, phone: setup.phone ?? "", postal, account: thing.account, timeZone,
    offUrl: offUrl(siteBase(env), offToken(env.ORDER_LINK_SECRET, { clientId: e.client_id, account: thing.account })) };
  const addr = /<([^>]+)>/.exec(env.BUYER_EMAIL_FROM || "")?.[1] ?? (env.BUYER_EMAIL_FROM || "orders@hubricon.com");
  const sendAs = { from: `${business.replace(/[<>"]/g, "")} <${addr}>`, replyTo: contact?.email || undefined, to: buyer.email };
  if (kind === "order") {
    const s = thing.standing ? (await store.standing(e.client_id)).find((x) => x.id === thing.standing) : null;
    return { ...sendAs, mail: orderConfirmation(thing, { ...ctx, every: s ? everyWords(s, setup.ordering?.days) : null }) };
  }
  if (kind === "booking") return { ...sendAs, mail: bookingReceipt(thing, ctx) };
  const o = setup.ordering ?? {};
  const goes = e.body?.date ? momentOf(placeAtOf(e.body.date, { cutoff: o.cutoff ?? "14:00", timeZone }).toISOString(), timeZone) : null;
  return { ...sendAs, mail: standingNote(e.body?.change, thing, { ...ctx, every: everyWords(thing, o.days), date: e.body?.date ?? null, goes }) };
}

export async function deliverOrders({ store, env = {}, clientId = null, fetchFn = fetch, now = new Date() }) {
  const out = { emailed: 0, waiting: 0 };
  const at = now.toISOString();
  for (const type of MAIL_TYPES) {
    const events = await store.waiting(type, clientId);
    for (const e of events) {
      if (!(await store.claim(e.id, at))) continue;
      try {
        const [contact, inputs] = await Promise.all([store.contact(e.client_id), store.inputs(e.client_id).catch(() => null)]);
        const m = await mailFor(e, { store, env, contact, setup: inputs?.setup ?? {} });
        if (!m) { await store.log({ client_id: e.client_id, at, trigger: "deliver", what: `${type}_missing`, detail: e.body ?? {} }); continue; }
        if (m.skip) { await store.log({ client_id: e.client_id, at, trigger: "deliver", what: "buyer_email_not_sent", detail: { type, why: m.skip } }); continue; }
        const sent = m.to ? await sendResend({ apiKey: env.RESEND_API_KEY, from: m.from, replyTo: m.replyTo, to: m.to, ...m.mail, fetchImpl: fetchFn, env }) : { ok: false };
        if (sent.ok) {
          out.emailed++;
          await store.log({ client_id: e.client_id, at, trigger: "deliver", what: `${type}_emailed`, detail: e.body?.number ? { number: e.body.number } : { ...(e.body ?? {}) } });
          continue;
        }
        await store.unclaim(e.id);
        out.waiting++;
      } catch {
        await store.unclaim(e.id).catch(() => {});
        out.waiting++;
      }
    }
  }
  return out;
}
