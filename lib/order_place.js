/**
 * Placing an order, one way for every order (docs/history/SPEC.md section 11, task 15b): the buyer's own from their
 * page (lib/order_route.js) and each run of a standing order (placeStanding, from the hourly catch-up). Either
 * way the order is written to the store, so it grows as a leaf on the account's branch and shows in the owner's
 * feed; the distributor's email is queued in the outbox, and the buyer's confirmation and invoice too when the
 * buyer left an email; the log and the Forest hear of it. Emails go by lib/order_mail.js deliverOrders.
 *
 *   placeOrder({ store, clientId, account, lines, total, dropped, date, delivery, note, standing, at, report }) -> the order, or null
 *   placeStanding({ store, clientId, now, report, only })  -> { placed, missed, nothing, reminded, failed }
 */
import { localNow, suggestionFor, usualsOf, priceOrder } from "./ordering.js";
import { STANDING, everyWords, plusDays, runsOf } from "./standing.js";

/** The buyer wants emails: they left an address and have not turned them off. */
export const emailsOn = (c) => Boolean(c?.email && !c.off_at);
const contactOf = (store, clientId, account) => (store.buyerContact ? store.buyerContact(clientId, account).catch(() => null) : null);

export async function placeOrder({ store, clientId, account, lines, total, dropped = [], date, delivery, note = "", standing = null, at, report = async () => {} }) {
  const order = await store.putOrder({ client_id: clientId, account, date, delivery, lines, total, note, placed_at: at.toISOString(),
    ...(standing ? { standing } : {}), ...(dropped.length ? { dropped } : {}) });
  if (!order) return null;
  const stamp = at.toISOString();
  // the owner hears of it by email (now, or by the catch-up), the buyer too when they asked, and the Forest counts it; none can undo the order
  await store.emit({ client_id: clientId, at: stamp, type: "order", body: { order: order.id, number: order.number } }).catch((err) => console.error("order email not queued", err?.message));
  if (emailsOn(await contactOf(store, clientId, account))) {
    await store.emit({ client_id: clientId, at: stamp, type: "buyer_order", body: { order: order.id, number: order.number } }).catch((err) => console.error("buyer email not queued", err?.message));
  }
  await store.log({ client_id: clientId, at: stamp, trigger: standing ? "standing" : "order", what: "placed", detail: { number: order.number, account, total_cents: order.total, ...(standing ? { standing } : {}) } }).catch(() => {});
  await report({ kind: "order_placed", client_id: clientId, occurred_at: stamp, payload: { account, number: order.number, total_cents: order.total, ...(standing ? { standing: true } : {}) } }).catch(() => {});
  return order;
}

const sameLines = (a, b) => {
  const key = (ls) => ls.map((l) => `${l.item}×${l.qty}`).sort().join("|");
  return a.length > 0 && key(a) === key(b);
};
const keep = (history, e) => [...(history ?? []), e].slice(-STANDING.keep);
const localDate = (now, timeZone) => localNow(now, timeZone).date;

/**
 * The hourly catch-up's pass over every standing order (or one client's, or `only` one): each run due now is
 * placed at the account's own prices of today, an item marked out or hidden dropped and said; a run is placed
 * once for its delivery day however many passes run (the store refuses a second); a run whose cut-off passed
 * with nothing placed is said to the owner and the Forest; the buyer is reminded a day before a run goes in.
 */
export async function placeStanding({ store, clientId = null, now = new Date(), report = async () => {}, only = null }) {
  const out = { placed: 0, missed: 0, nothing: 0, reminded: 0, failed: [] };
  if (!store.standing) return out;
  const ids = clientId != null ? [String(clientId)] : await store.clients();
  const at = now.toISOString();
  for (const id of ids) {
    try {
      let list;
      try { list = (await store.standing(id)).filter((s) => s.state !== "stopped" && (!only || s.id === only)); } catch (err) {
        if (/hubris_standing_orders|42P01|PGRST205/.test(String(err?.message))) continue;   // until the migration is applied there are none
        throw err;
      }
      if (!list.length) continue;
      const inputs = await store.inputs(id);
      const setup = inputs.setup ?? {}, o = setup.ordering ?? {};
      if (!o.since) continue;
      const timeZone = setup.time_zone ?? setup.timezone ?? "America/Chicago";
      const settings = { days: o.days, cutoff: o.cutoff ?? "14:00", timeZone, now };
      const asOf = localDate(now, timeZone);
      for (const s of list) {
        const r = runsOf(s, settings);
        let history = s.history ?? [];
        const patch = {};
        const tell = async (change, date, extra = {}) => {
          history = keep(history, { at, what: change, by: "hubris", date, words: everyWords(s, o.days), ...extra });
          await store.emit({ client_id: id, at, type: "standing", body: { standing: s.id, change, by: "hubris", date, ...extra } }).catch(() => {});
        };
        // a link the owner revoked places nothing: the buyer's page no longer opens, and neither does their standing order
        const live = o.buyers?.[s.account] && !o.buyers[s.account].revoked;
        for (const d of live ? r.missed : []) {
          await tell("missed", d);
          out.missed++;
          await report({ kind: "ordering_fallback", client_id: id, occurred_at: at, payload: { account: s.account, why: `standing order for ${d} not placed before the cut-off` } }).catch(() => {});
        }
        if (r.due && live) {
          const usuals = usualsOf(inputs.rows, s.account, { asOf, hidden: o.hidden ?? [], out: o.out ?? [] });
          const want = s.lines.map(({ item, qty }) => ({ item, qty }));
          const known = new Set(usuals.map((u) => u.item));
          // the one suggestion, read only when a line is not one of the account's usuals (attack() reads the whole book)
          const suggestion = want.some((l) => !known.has(l.item)) ? suggestionFor(inputs.rows, s.account, { asOf, hidden: o.hidden ?? [], out: o.out ?? [], setup }) : null;
          const priced = priceOrder(want, { usuals, suggestion });
          const nameOf = (item) => s.lines.find((l) => l.item === item)?.name ?? item;
          const dropped = priced.dropped.map((item) => ({ item, name: nameOf(item),
            why: (o.out ?? []).includes(item) ? "out of stock" : (o.hidden ?? []).includes(item) ? "no longer offered" : "not on your list now" }));
          const twin = !priced.lines.length ? null : (await store.orders(id, s.account)).find((x) => x.delivery === r.due && !x.standing && sameLines(priced.lines, x.lines));
          if (!priced.lines.length) {
            await tell("nothing", r.due, { dropped });
            out.nothing++;
          } else if (twin) {
            // the buyer already sent these same lines for that day themselves: a second would be a double order
            await tell("already", r.due, { number: twin.number });
          } else {
            const order = await placeOrder({ store, clientId: id, account: s.account, lines: priced.lines, total: priced.total, dropped, date: asOf, delivery: r.due,
              note: s.note ?? "", standing: s.id, at: now, report });
            if (order) out.placed++;
          }
          patch.through = r.due;
        } else {
          // everything before the delivery an order placed now reaches has been dealt with: placed, skipped or missed
          // (a revoked link's runs are neither placed nor said missed)
          const before = plusDays(r.reach, -1);
          if (!s.through || s.through < before) patch.through = before;
        }
        if (r.remind && live && emailsOn(await contactOf(store, id, s.account))) {
          await store.emit({ client_id: id, at, type: "buyer_standing", body: { standing: s.id, change: "reminder", date: r.remind } }).catch(() => {});
          patch.reminded = r.remind;
          out.reminded++;
        }
        if (history !== (s.history ?? []) || Object.keys(patch).length) await store.putStanding({ ...s, ...patch, history });
      }
    } catch (err) {
      out.failed.push({ clientId: id, error: String(err?.message ?? err) });
    }
  }
  return out;
}
