/**
 * Every order placed on the ordering page is emailed to the distributor (docs/build/SPEC.md section 11, "No
 * lost orders", task 11b). The route writes an "order" event to the outbox as it places the order; this
 * delivers those events, the moment the order is placed and again on the hourly catch-up
 * (scripts/hubris-catchup.mjs) for any that could not go. Each event is claimed before it is sent, so two
 * passes never send it twice; one that could not go is let go again for the next pass.
 *
 * TEST_MODE holds (lib/tool_email.js sendResend): while it is on, the email goes to FOUNDER_EMAIL, its subject
 * naming who it was meant for.
 *
 *   orderEmail(order, { business, timeZone })      -> { subject, text, html }
 *   deliverOrders({ store, env, clientId, fetchFn, now }) -> { emailed, waiting }
 */
import { sendResend } from "./tool_email.js";
import { dayWords } from "./ordering.js";

const money = (c) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function orderEmail(order, { timeZone = "America/Chicago" } = {}) {
  const at = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "numeric", minute: "2-digit" }).format(new Date(order.placed_at));
  const lines = order.lines.map((l) => `${l.qty} × ${l.name} at ${money(l.cents)} = ${money(l.qty * l.cents)}`);
  const head = `${order.account} ordered on your ordering page at ${at}.`;
  const text = [head, "", ...lines, "", `Total ${money(order.total)}`, `Delivery ${dayWords(order.delivery)}`, order.note ? `Note: ${order.note}` : null,
    `Order number ${order.number}`, "", "It is on the account's branch in your app too."].filter((x) => x !== null).join("\n");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#0a0e17;max-width:560px">`
    + `<p style="font-size:16px;margin:0 0 16px">${esc(head)}</p>`
    + `<table style="border-collapse:collapse;font-size:15px;width:100%">${order.lines.map((l) => `<tr><td style="padding:6px 0;border-bottom:1px solid #e6e4dc">${l.qty} × ${esc(l.name)}</td>`
      + `<td style="padding:6px 0;border-bottom:1px solid #e6e4dc;text-align:right">${money(l.qty * l.cents)}</td></tr>`).join("")}`
    + `<tr><td style="padding:10px 0"><strong>Total</strong></td><td style="padding:10px 0;text-align:right"><strong>${money(order.total)}</strong></td></tr></table>`
    + `<p style="font-size:15px;margin:16px 0 4px">Delivery ${esc(dayWords(order.delivery))}</p>`
    + (order.note ? `<p style="font-size:15px;margin:0 0 4px">Note: ${esc(order.note)}</p>` : "")
    + `<p style="font-size:13px;color:#636b7a;margin:16px 0 0">Order number ${order.number}. It is on the account's branch in your app too.</p></div>`;
  return { subject: `New order from ${order.account}: ${money(order.total)}, delivery ${dayWords(order.delivery)}`.slice(0, 140), text, html };
}

export async function deliverOrders({ store, env = {}, clientId = null, fetchFn = fetch, now = new Date() }) {
  const out = { emailed: 0, waiting: 0 };
  const events = await store.waiting("order", clientId);
  const at = now.toISOString();
  for (const e of events) {
    if (!(await store.claim(e.id, at))) continue;
    try {
      const [orders, contact, inputs] = await Promise.all([store.orders(e.client_id), store.contact(e.client_id), store.inputs(e.client_id).catch(() => null)]);
      const order = orders.find((o) => o.id === e.body?.order);
      if (!order) { await store.log({ client_id: e.client_id, at, trigger: "deliver", what: "order_missing", detail: { order: e.body?.order ?? null } }); continue; }
      const setup = inputs?.setup ?? {};
      const mail = orderEmail(order, { timeZone: setup.time_zone ?? setup.timezone ?? "America/Chicago" });
      const sent = contact?.email ? await sendResend({
        apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM || "Hubris <hagen.simmons@hubricon.com>", replyTo: env.EMAIL_REPLY_TO || undefined,
        to: contact.email, ...mail, fetchImpl: fetchFn, env,
      }) : { ok: false };
      if (sent.ok) {
        out.emailed++;
        await store.log({ client_id: e.client_id, at, trigger: "deliver", what: "order_emailed", detail: { number: order.number } });
        continue;
      }
      await store.unclaim(e.id);
      out.waiting++;
    } catch {
      await store.unclaim(e.id).catch(() => {});
      out.waiting++;
    }
  }
  return out;
}
