/**
 * The buyer ordering page's door (docs/build/SPEC.md section 11, task 11b): POST /api/order with the link's
 * token in the body (it travels after the "#", so no request line or log ever holds it).
 *
 *   { t, do: "view" }                                  -> { view }: the distributor, the account, its last order,
 *                                                          its usuals at its own prices, the one suggestion, the
 *                                                          delivery day
 *   { t, do: "place", lines, note, confirmed }         -> { done } once placed; { asks } when something must be
 *                                                          asked first (an unusual quantity, a double order, a
 *                                                          delivery day moved by the cut-off); { say } when empty
 *   { t, do: "book", type, date, time, note }          -> { booked, book } once booked (task 15a); { say, book }
 *                                                          when the slot is not one offered, is taken, or the
 *                                                          account already has four bookings ahead
 *
 * The view carries `book` too, what the page's booking section needs (lib/owner_audience.js buyerBookView):
 * the owner's booking types, the days each is open, the times, the slots taken, and this account's own
 * bookings ahead. It is left out, and the section with it, when the bookings cannot be read, so ordering
 * never waits on them. A booking is always the link's own account's: the body's account is never read, and a
 * buyer never sees another account's bookings.
 *
 * Whatever fails inside, the buyer never sees an error: the answer is { fallback } with the distributor's name
 * and phone, which ride in the signed link itself, so it works with the database down. Each fallback is
 * reported to the Forest (an ordering_fallback event). A placed order is written to the store, joins the
 * account's branch as a leaf (lib/agent_store.js), shows in the owner's feed (lib/owner_calls.js), and is
 * emailed to the distributor (lib/order_mail.js), now or by the hourly catch-up if the email cannot go yet.
 *
 * deps: { env, makeStore, report(event), limiter, now(), deliver({ store, clientId, now }), id() for a new booking's id }
 */
import { SlidingWindow } from "./ratelimit.js";
import { readOrderToken, liveLink } from "./order_link.js";
import { checks, dayWords, lastOrderOf, nextDelivery, priceOrder, suggestionFor, usualsOf } from "./ordering.js";
import { buyerBook, buyerBookView } from "./owner_audience.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const MAX_BODY = 20000;
export const LIMITS = { perIp: { limit: 60, windowMs: 60000 }, perLink: { limit: 30, windowMs: 60000 } };
const shared = { ip: new SlidingWindow(LIMITS.perIp), link: new SlidingWindow(LIMITS.perLink) };

const localDate = (now, timeZone) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** What the buyer is told when anything goes wrong: call the distributor, with the number (to book, when booking). */
export const fallbackOf = (read, doing = "place this order") => ({ business: read.business || "your supplier", phone: read.phone || "",
  say: `Call ${read.business || "your supplier"} to ${doing}.` });

export async function handleOrder(request, deps) {
  const { env = {}, makeStore, report = async () => {}, limiter = shared, now = () => new Date(), deliver = async () => {}, id } = deps;
  if (request.method !== "POST") return json({ say: "Open your ordering link to order." }, 405);
  const ip = String(request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (!limiter.ip.hit(ip, now().getTime()).ok) return json({ say: "Too many tries from here. Wait a minute and try again." }, 429);
  const text = await request.text().catch(() => "");
  if (text.length > MAX_BODY) return json({ say: "That order is too long to send in one go." }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return json({ say: "Open your ordering link to order." }, 400); }
  const read = readOrderToken(env.ORDER_LINK_SECRET, body?.t);
  if (!read) return json({ unknown: { say: "This link doesn't open an order page. Ask your supplier for a new one." } }, 404);
  if (!limiter.link.hit(`${read.clientId}|${read.account}`, now().getTime()).ok) return json({ say: "Too many tries. Wait a minute and try again." }, 429);

  const at = now();
  const fallback = async (why) => {
    await report({ kind: "ordering_fallback", client_id: read.clientId, occurred_at: at.toISOString(), payload: { account: read.account, why: String(why).slice(0, 200) } })
      .catch((err) => console.error("ordering fallback not reported", err?.message));
    return json({ fallback: fallbackOf(read, body?.do === "book" ? "book this" : undefined) });
  };
  if (!makeStore) return fallback("the store is not configured");

  try {
    const store = makeStore();
    const inputs = await store.inputs(read.clientId);
    const setup = inputs.setup ?? {};
    const o = setup.ordering ?? {};
    const business = setup.business || read.business;
    const phone = setup.phone || read.phone;
    if (!liveLink(setup, read)) {
      return json({ closed: { business, phone, say: `This link no longer opens ${business}'s order page. Call ${business} to order.` } }, 410);
    }
    const timeZone = setup.time_zone ?? setup.timezone ?? "America/Chicago";
    if (body.do === "book") {
      const r = await buyerBook({ store, clientId: read.clientId, account: read.account, body, setup, business, now: at, ...(id ? { id } : {}) });
      return json(r.booked ? { booked: { ...r.booked, business, phone }, book: r.book } : { say: r.say, book: r.book }, r.status);
    }
    const asOf = localDate(at, timeZone);
    const opts = { asOf, hidden: o.hidden ?? [], out: o.out ?? [] };
    const usuals = usualsOf(inputs.rows, read.account, opts);
    const suggestion = suggestionFor(inputs.rows, read.account, { ...opts, setup });
    const delivery = nextDelivery({ days: o.days, cutoff: o.cutoff, timeZone, now: at });
    const when = { date: delivery.date, words: dayWords(delivery.date), moved: delivery.moved ? dayWords(delivery.moved) : null };

    if (body.do === "view") {
      const last = lastOrderOf(inputs.rows, read.account, opts);
      // the booking section, when the bookings can be read; ordering never waits on them
      const book = await store.bookings(read.clientId).then((bookings) => buyerBookView({ bookings, setup, account: read.account, now: at }), () => null);
      return json({ view: { business, phone, account: read.account, last: last && { ...last, words: dayWords(last.when) },
        usuals: usuals.map(({ item, name, usual, cents }) => ({ item, name, usual, cents })), suggestion, delivery: when, search: usuals.length > 30,
        ...(book?.types.length || book?.mine.length ? { book } : {}) } });
    }
    if (body.do !== "place") return json({ say: "Open your ordering link to order." }, 400);

    const priced = priceOrder(body.lines, { usuals, suggestion });
    if (!priced.lines.length) return json({ say: "Add something to your order first." }, 422);
    const confirmed = Array.isArray(body.confirmed) ? body.confirmed.map(String) : [];
    const recent = await store.orders(read.clientId, read.account);
    const asks = checks(priced, { usuals, recent, now: at, timeZone, confirmed }).asks;
    if (delivery.moved && !confirmed.includes(`late:${delivery.date}`)) {
      asks.push({ key: `late:${delivery.date}`, say: `Today's cut-off has passed, so this arrives ${when.words} instead of ${when.moved}.` });
    }
    if (asks.length) return json({ asks, delivery: when }, 409);

    const note = String(body.note ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 300);
    const order = await store.putOrder({ client_id: read.clientId, account: read.account, date: asOf, delivery: delivery.date,
      lines: priced.lines, total: priced.total, note, placed_at: at.toISOString() });
    // the owner hears of it by email (now, or by the catch-up), and the Forest counts it; neither can undo the order
    await store.emit({ client_id: read.clientId, at: at.toISOString(), type: "order", body: { order: order.id, number: order.number } }).catch((err) => console.error("order email not queued", err?.message));
    await store.log({ client_id: read.clientId, at: at.toISOString(), trigger: "order", what: "placed", detail: { number: order.number, account: read.account, total_cents: order.total } }).catch(() => {});
    await report({ kind: "order_placed", client_id: read.clientId, occurred_at: at.toISOString(), payload: { account: read.account, number: order.number, total_cents: order.total } }).catch(() => {});
    await deliver({ store, clientId: read.clientId, now: at }).catch(() => {});
    return json({ done: { number: order.number, business, phone, delivery: when, lines: order.lines, total: order.total, note } });
  } catch (err) {
    return fallback(err?.message ?? err);
  }
}
