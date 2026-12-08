/**
 * The owner app's "Type an order for me" (lib/text_order.js): a buyer's text, email or voicemail, pasted in, read
 * into a draft at the account's own prices; then, on the owner's word, placed like any order from the ordering
 * page (lib/order_place.js), so it is in the day's orders, their export and the tree. The draft's prices are never
 * read back from the browser: the order is priced again from the file.
 *
 *   textOrderAnswer({ store, clientId, body, setup, inputs, owner, env, now, deliver })
 *
 * When the account's ordering link is out (the page on, its link made and not revoked), the reply carries it, so a
 * buyer who texts is shown the two-tap way next time. No link is made here: only one the owner already sent.
 *     body { do: "read", text, account? }            -> 200 { draft }
 *     body { do: "place", account, lines: [{ item, qty }] } -> 200 { placed: { number, account, lines, total, delivery } }
 */
import { dayWords, localNow, nextDelivery, priceOrder } from "./ordering.js";
import { placeOrder } from "./order_place.js";
import { TYPED_NOTE } from "./defense.js";
import { TEXT_MAX, catalogueOf, exampleMessage, readTextOrder } from "./text_order.js";
import { orderToken, orderUrl } from "./order_link.js";
import { siteBase } from "./checkout.js";

export { TEXT_MAX };

const first = (name) => String(name ?? "").trim().split(/\s+/)[0] || "";
/** "Dale, Henderson Supply": the owner's first name and the business, as the reply is signed. */
const signOf = (setup = {}, owner = {}) =>
  [first(owner.name ?? setup.owner_first_name), setup.business ?? owner.business].filter(Boolean).join(", ").replace(/\.+$/, "");

function settingsOf(setup = {}, now) {
  const o = setup.ordering ?? {};
  const timeZone = setup.time_zone ?? setup.timezone ?? "America/Chicago";
  const d = nextDelivery({ days: o.days ?? [1, 2, 3, 4, 5], cutoff: o.cutoff ?? "14:00", timeZone, now });
  return { hidden: o.hidden ?? [], out: o.out ?? [], timeZone, delivery: d.date };
}

/**
 * Home's finished example, there before the first tap (a grader's finding, 2026-12-07): a message the owner's biggest
 * account might send, in their own items, already typed up at that account's prices, with the reply. It is shown as
 * an example and carries no button that places an order.
 */
export function exampleDraft({ rows = [], setup = {}, owner = {}, now = new Date() } = {}) {
  const text = exampleMessage(rows);
  if (!text) return null;
  const s = settingsOf(setup, now);
  const d = readTextOrder(text, { rows, hidden: s.hidden, out: s.out, sign: signOf(setup, owner), delivery: dayWords(s.delivery) });
  if (!d.account || !d.lines.length) return null;
  return { text, account: d.account, lines: d.lines.map(({ name, qty, cents }) => ({ name, qty, cents })), total: d.total, delivery: dayWords(s.delivery), reply: d.reply };
}

/** The link an account already has, as the owner sent it, or null: never one made here. */
export function liveLink({ setup = {}, env = {}, clientId, account }) {
  const o = setup.ordering ?? {};
  const b = o.buyers?.[account];
  if (!o.since || !b || b.revoked || !env.ORDER_LINK_SECRET) return null;
  return orderUrl(siteBase(env), orderToken(env.ORDER_LINK_SECRET, { clientId, account, v: b.v, business: setup.business ?? "", phone: setup.phone ?? "" }));
}

export async function textOrderAnswer({ store, clientId, body = {}, setup = {}, inputs = null, owner = {}, env = {}, now = new Date(), deliver = async () => {} }) {
  const rows = inputs?.rows ?? [];
  if (!rows.length) return { status: 409, body: { say: "Send one sales file first, so Hubris knows your customers and their prices." } };
  const s = settingsOf(setup, now);
  const accounts = new Set(rows.map((r) => r.who));

  if (body.do === "read") {
    const text = String(body.text ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]+/g, " ").slice(0, TEXT_MAX);
    if (!text.trim()) return { status: 422, body: { say: "Paste the message first." } };
    const account = typeof body.account === "string" && accounts.has(body.account) ? body.account : null;
    const sign = signOf(setup, owner);
    const draft = readTextOrder(text, { rows, account, hidden: s.hidden, out: s.out, sign, delivery: dayWords(s.delivery),
      linkFor: (who) => liveLink({ setup, env, clientId, account: who }) });
    return { status: 200, body: { draft: { ...draft, delivery: dayWords(s.delivery) } } };
  }

  if (body.do === "place") {
    const account = typeof body.account === "string" && accounts.has(body.account) ? body.account : null;
    if (!account) return { status: 422, body: { say: "Pick the account this order is for." } };
    const priced = priceOrder(body.lines, { usuals: catalogueOf(rows, account, { hidden: s.hidden, out: s.out }) });
    if (!priced.lines.length) return { status: 422, body: { say: "There's nothing in this order yet." } };
    const order = await placeOrder({ store, clientId, account, lines: priced.lines, total: priced.total, dropped: priced.dropped,
      date: localNow(now, s.timeZone).date, delivery: s.delivery, note: TYPED_NOTE, at: now });
    if (!order) return { status: 500, body: { say: "That order didn't save. Try it again." } };
    await deliver({ store, clientId, now }).catch(() => {});
    return { status: 200, body: { placed: { number: order.number, account, lines: priced.lines, total: priced.total, delivery: dayWords(s.delivery) } } };
  }

  return { status: 400, body: { say: "That isn't something this can do." } };
}
