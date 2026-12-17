/**
 * The buyer ordering page's door (docs/history/SPEC.md section 11, task 11b): POST /api/order with the link's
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
 *   { t, do: "standing", act, id, lines, every, day, after }  (task 15b) -> { standing, said }: act "save" sets up a
 *                                                          standing order (after an order's number, it starts after
 *                                                          that order's delivery) or changes one; "skip", "unskip",
 *                                                          "pause", "resume" and "stop" do what they say; { say } when not
 *   { t, do: "email", email, order, off }              (task 15b) -> { email, said }: the address the buyer's
 *                                                          confirmations, invoices and receipts go to; with an order's
 *                                                          number, that order's confirmation is sent now; off: true stops them
 *   GET or POST ?off=<token>                           the one-click unsubscribe in every email to a buyer
 *
 * The view carries `standing` (this account's standing orders, lib/standing.js standingView, and the delivery days
 * to choose from) and `email` (whether confirmations are on, and the address masked), each left out when it
 * cannot be read, so ordering never waits on them. A standing order is only ever the link's own account's: an id
 * from another account is not found.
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
import { emailsOn, placeOrder, placeStanding } from "./order_place.js";
import { STANDING, WEEKDAY, everyWords, plusDays, readStanding, runsOf, standingView } from "./standing.js";
import { readOffToken } from "./order_link.js";
import { offPage } from "./buyer_mail.js";

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const MAX_BODY = 20000;
export const LIMITS = { perIp: { limit: 60, windowMs: 60000 }, perLink: { limit: 30, windowMs: 60000 } };
const shared = { ip: new SlidingWindow(LIMITS.perIp), link: new SlidingWindow(LIMITS.perLink) };

const localDate = (now, timeZone) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** What the buyer is told when anything goes wrong: call the distributor, with the number (to book, when booking). */
export const fallbackOf = (read, doing = "place this order") => ({ business: read.business || "your supplier", phone: read.phone || "",
  say: `Call ${read.business || "your supplier"} to ${doing}.` });

/** "j•••@joesdiner.example": enough for the buyer to know it is theirs, not enough for anyone else holding the link. */
export const maskEmail = (e) => { const [l, d] = String(e).split("@"); return d ? `${l.slice(0, 1)}•••@${d}` : ""; };
const emailBlock = (c) => ({ on: emailsOn(c), to: emailsOn(c) ? maskEmail(c.email) : null });
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const keep = (history, e) => [...(history ?? []), e].slice(-STANDING.keep);

/** The one-click unsubscribe: a page for the link, a 200 for the inbox's own button (RFC 8058). */
async function unsubscribe(request, { env, makeStore, now }) {
  const read = readOffToken(env.ORDER_LINK_SECRET, new URL(request.url).searchParams.get("off"));
  const answer = (ok, business) => (request.method === "POST" ? json({ ok }, ok ? 200 : 404)
    : new Response(offPage({ ok, business }), { status: ok ? 200 : 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }));
  if (!read || !makeStore) return answer(false);
  try {
    const store = makeStore();
    const at = now().toISOString();
    const c = await store.buyerContact(read.clientId, read.account);
    if (c && !c.off_at) await store.putBuyerContact({ ...c, off_at: at, updated_at: at });
    await store.log({ client_id: read.clientId, at, trigger: "buyer", what: "buyer_email_off", detail: { account: read.account, via: "unsubscribe" } }).catch(() => {});
    const setup = await store.inputs(read.clientId).then((i) => i.setup ?? {}, () => ({}));
    return answer(true, setup.business);
  } catch { return answer(false); }
}

export async function handleOrder(request, deps) {
  const { env = {}, makeStore, report = async () => {}, limiter = shared, now = () => new Date(), deliver = async () => {}, id } = deps;
  const ip = String(request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (new URL(request.url).searchParams.has("off")) {
    if (!limiter.ip.hit(ip, now().getTime()).ok) return json({ say: "Too many tries from here. Wait a minute and try again." }, 429);
    return unsubscribe(request, { env, makeStore, now });
  }
  if (request.method !== "POST") return json({ say: "Open your ordering link to order." }, 405);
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
    return json({ fallback: fallbackOf(read, body?.do === "book" ? "book this" : body?.do === "standing" || body?.do === "email" ? "set this up" : undefined) });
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
    const stamp = at.toISOString();
    if (body.do === "book") {
      const r = await buyerBook({ store, clientId: read.clientId, account: read.account, body, setup, business, now: at, ...(id ? { id } : {}) });
      if (r.booked) {
        // the distributor hears of it by email, and the buyer gets a receipt when they left an address (task 15b)
        await store.emit({ client_id: read.clientId, at: stamp, type: "booking", body: { booking: r.booked.id } }).catch(() => {});
        if (emailsOn(await store.buyerContact?.(read.clientId, read.account).catch(() => null))) {
          await store.emit({ client_id: read.clientId, at: stamp, type: "buyer_booking", body: { booking: r.booked.id } }).catch(() => {});
        }
        await deliver({ store, clientId: read.clientId, now: at }).catch(() => {});
      }
      return json(r.booked ? { booked: { ...r.booked, business, phone }, book: r.book } : { say: r.say, book: r.book }, r.status);
    }
    // no email can go to a buyer without the distributor's postal address in it, so the page offers none until it is set
    const mails = Boolean(String(setup.postal_address ?? "").trim());
    if (body.do === "email") {
      if (!mails && !body.off) return json({ say: `Emails from this page aren't on yet. Call ${business} for a copy of your order.` }, 409);
      const prev = await store.buyerContact(read.clientId, read.account);
      if (body.off) {
        if (prev && !prev.off_at) await store.putBuyerContact({ ...prev, off_at: stamp, updated_at: stamp });
        await store.log({ client_id: read.clientId, at: stamp, trigger: "buyer", what: "buyer_email_off", detail: { account: read.account, via: "page" } }).catch(() => {});
        return json({ email: emailBlock(null), said: "Done. No more emails from this page." });
      }
      const email = String(body.email ?? "").trim().toLowerCase();
      if (email.length > 254 || !EMAIL_RE.test(email)) return json({ say: "That doesn't look like an email address." }, 422);
      const c = { client_id: read.clientId, account: read.account, email, off_at: null, updated_at: stamp };
      await store.putBuyerContact(c);
      await store.log({ client_id: read.clientId, at: stamp, trigger: "buyer", what: "buyer_email_on", detail: { account: read.account } }).catch(() => {});
      // the order just placed, when the buyer asks for its confirmation from the done screen: their own, from the last day
      const order = body.order == null ? null : (await store.orders(read.clientId, read.account))
        .find((x) => String(x.number) === String(body.order) && at.getTime() - Date.parse(x.placed_at) < 86400000);
      if (order) {
        await store.emit({ client_id: read.clientId, at: stamp, type: "buyer_order", body: { order: order.id, number: order.number } });
        await deliver({ store, clientId: read.clientId, now: at }).catch(() => {});
      }
      return json({ email: emailBlock(c), said: order ? `Sent to ${maskEmail(email)}.` : `Saved. Confirmations go to ${maskEmail(email)}.` });
    }
    const asOf = localDate(at, timeZone);
    const opts = { asOf, hidden: o.hidden ?? [], out: o.out ?? [] };
    const usuals = usualsOf(inputs.rows, read.account, opts);
    const suggestion = suggestionFor(inputs.rows, read.account, { ...opts, setup });
    const delivery = nextDelivery({ days: o.days, cutoff: o.cutoff, timeZone, now: at });
    const when = { date: delivery.date, words: dayWords(delivery.date), moved: delivery.moved ? dayWords(delivery.moved) : null };

    const days = o.days?.length ? o.days : [1, 2, 3, 4, 5];
    const settings = { days, cutoff: o.cutoff ?? "14:00", timeZone, now: at };
    const standingBlock = (list) => {
      const shown = standingView(list, { ...settings, usuals });
      return { days: [...days].sort((a, b) => a - b).map((d) => ({ day: d, words: WEEKDAY[d] })), list: shown, full: shown.length >= STANDING.max };
    };

    if (body.do === "view") {
      const last = lastOrderOf(inputs.rows, read.account, opts);
      // the booking section, the standing orders and the email, each when it can be read; ordering never waits on them
      const book = await store.bookings(read.clientId).then((bookings) => buyerBookView({ bookings, setup, account: read.account, now: at }), () => null);
      const standing = store.standing ? await store.standing(read.clientId, read.account).then(standingBlock, () => null) : null;
      const email = store.buyerContact && mails ? await store.buyerContact(read.clientId, read.account).then(emailBlock, () => null) : null;
      return json({ view: { business, phone, account: read.account, last: last && { ...last, words: dayWords(last.when) },
        usuals: usuals.map(({ item, name, usual, cents }) => ({ item, name, usual, cents })), suggestion, delivery: when, search: usuals.length > 30,
        ...(book?.types.length || book?.mine.length ? { book } : {}), ...(standing ? { standing } : {}), ...(email ? { email } : {}) } });
    }
    if (body.do === "standing") {
      const all = await store.standing(read.clientId, read.account);
      // only this account's, and never one already stopped: an id from anywhere else is not here
      const mine = all.find((x) => x.id === body.id && x.account === read.account && x.client_id === String(read.clientId) && x.state !== "stopped");
      const gone = () => json({ say: `That standing order isn't here any more. Call ${business} if it should be.`, standing: standingBlock(all) }, 404);
      let s, change, date = null, said;
      if (body.act === "save") {
        const r = readStanding(body, { usuals, suggestion, days });
        if (r.say) return json({ say: r.say }, 422);
        if (body.id != null) {
          if (!mine) return gone();
          const before = plusDays(delivery.date, -1);
          s = { ...mine, ...r.standing, through: mine.through && mine.through > before ? mine.through : before };
          change = "changed"; said = "Saved. Your standing order is changed.";
        } else {
          if (all.filter((x) => x.state !== "stopped").length >= STANDING.max) return json({ say: `You have ${STANDING.max} standing orders. To add another, call ${business}.` }, 409);
          // set up from an order just placed: it starts after that order's delivery, so the first run never doubles it
          let starts = delivery.date;
          if (body.after != null) {
            const placed = (await store.orders(read.clientId, read.account)).find((x) => String(x.number) === String(body.after));
            if (placed && placed.delivery >= starts) starts = plusDays(placed.delivery, 1);
          }
          s = { id: `so_${id ? id() : crypto.randomUUID()}`, client_id: String(read.clientId), account: read.account, ...r.standing, note: "", state: "active", skip: [],
            starts, through: plusDays(starts, -1), reminded: null, history: [], created_at: stamp };
          change = "created"; said = "Your standing order is set up.";
        }
      } else {
        if (!mine) return gone();
        s = { ...mine };
        const r = runsOf(s, settings);
        if (body.act === "skip") {
          if (!r.next || r.next.skipped || s.state !== "active") return json({ say: "There is no run to skip.", standing: standingBlock(all) }, 409);
          date = r.next.date; s.skip = [...(s.skip ?? []).filter((d) => d >= delivery.date), date]; change = "skipped"; said = `Skipped ${r.next.words}.`;
        } else if (body.act === "unskip") {
          date = (s.skip ?? []).filter((d) => d >= delivery.date).sort()[0] ?? null;
          if (!date) return json({ say: "Nothing is skipped.", standing: standingBlock(all) }, 409);
          s.skip = s.skip.filter((d) => d !== date); change = "unskipped"; said = `${dayWords(date)} goes in after all.`;
        } else if (body.act === "pause" && s.state === "active") {
          s.state = "paused"; change = "paused"; said = "Paused. Nothing goes in until you resume it.";
        } else if (body.act === "resume" && s.state === "paused") {
          const before = plusDays(delivery.date, -1);
          s.state = "active"; s.through = s.through && s.through > before ? s.through : before; change = "resumed"; said = "Resumed.";
        } else if (body.act === "stop") {
          s.state = "stopped"; change = "stopped"; said = "Stopped. Nothing more goes in from it.";
        } else return json({ say: "That isn't something a standing order can do now.", standing: standingBlock(all) }, 409);
      }
      s.updated_at = stamp;
      s.history = keep(s.history, { at: stamp, what: change, by: "buyer", ...(date ? { date } : {}), words: everyWords(s, days) });
      await store.putStanding(s);
      await store.log({ client_id: read.clientId, at: stamp, trigger: "buyer", what: `standing_${change}`, detail: { standing: s.id, account: read.account } }).catch(() => {});
      // the distributor hears of each, by email and in the feed
      await store.emit({ client_id: read.clientId, at: stamp, type: "standing", body: { standing: s.id, change, by: "buyer", ...(date ? { date } : {}) } }).catch(() => {});
      // a run already due goes in now, not at the next hourly pass: one set up an hour before the cut-off, say
      if (s.state === "active") await placeStanding({ store, clientId: read.clientId, now: at, report, only: s.id }).catch(() => {});
      await deliver({ store, clientId: read.clientId, now: at }).catch(() => {});
      return json({ standing: standingBlock(await store.standing(read.clientId, read.account)), said });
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
    // the store, the distributor's email, the buyer's confirmation when they asked for one, the log and the Forest (lib/order_place.js)
    const order = await placeOrder({ store, clientId: read.clientId, account: read.account, lines: priced.lines, total: priced.total, date: asOf,
      delivery: delivery.date, note, at, report });
    await deliver({ store, clientId: read.clientId, now: at }).catch(() => {});
    return json({ done: { number: order.number, business, phone, delivery: when, lines: order.lines, total: order.total, note } });
  } catch (err) {
    return fallback(err?.message ?? err);
  }
}
