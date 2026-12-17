/**
 * The buyer ordering page's rules (docs/history/SPEC.md section 11, task 11a): what one account sees and
 * what an order it places becomes, read from the distributor's own invoice lines. Pure: contract rows in,
 * the page's figures out; no DOM, no storage, no network, so the route and the tests share it.
 *
 *   usualsOf(rows, account, { asOf, hidden, out })     the items this account ordered in the last six months,
 *                                                        most frequent first, each at the price it last paid
 *   lastOrderOf(rows, account, { hidden, out })        its last order: the date and the lines, at today's prices
 *   suggestionFor(rows, account, { asOf, hidden, out }) at most one cross-sell from Hubris, or null
 *   nextDelivery({ days, cutoff, timeZone, now })      the delivery day an order placed now arrives on
 *   priceOrder(lines, { usuals, suggestion })          the order at the account's own prices; a line the
 *                                                        account cannot order here is dropped and said
 *   checks(order, { usuals, recent, now })             what to ask before sending: an unusual quantity, the
 *                                                        same order twice within an hour
 *   orderRows(order)                                   a placed order as invoice-contract rows, so it grows as
 *                                                        a leaf on the tree and Hubris reads it as any order
 *
 * Settings (setup.ordering): { since, days: [1..7 ISO weekdays], cutoff: "HH:MM", hidden: [item],
 * out: [item], buyers: { [account]: { v, revoked } } }. An item is a product's code, or its name where the
 * file has no code, as everywhere else (lib/attack.js).
 */
import { attack } from "./attack.js";
import { productSaid } from "./notes.js";

const DAY = 86400000;
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;
const isoOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };

/** The usuals reach back this far (section 11: "every item this account has ordered in the last six months"). */
export const USUAL_DAYS = 183;
/** A price the account last paid longer ago than this is flagged stale for the owner (section 11, safeguard 4). */
export const STALE_PRICE_DAYS = 120;
/** A quantity at least this many times the account's usual one is asked about (safeguard 1). */
export const UNUSUAL_TIMES = 5;
/** The same order again within this many minutes is asked about (safeguard 2). */
export const DOUBLE_MINUTES = 60;
/** The repeat panel shows this many lines, then "and 6 more" (section 11's look). */
export const REPEAT_LINES = 5;

const itemOf = (r) => r.code ?? r.what;
const unitOf = (r) => (r.unitCents != null ? r.unitCents : r.qty ? Math.round(r.cents / r.qty) : r.cents);
const blocked = ({ hidden = [], out = [] } = {}) => new Set([...hidden, ...out]);

/** Each order (one invoice, or one date where the file has no invoice numbers) of one account, oldest first. */
function ordersOfAccount(rows, account) {
  const by = new Map();
  for (const r of rows) {
    if (r.who !== account) continue;
    const k = r.invoice ?? r.when;
    const o = by.get(k) ?? { when: r.when, invoice: r.invoice ?? null, lines: [] };
    if (r.when > o.when) o.when = r.when;
    o.lines.push(r);
    by.set(k, o);
  }
  return [...by.values()].sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0));
}

const asOfOf = (rows, asOf) => asOf ?? rows.reduce((m, r) => (r.when > m ? r.when : m), "");

export function usualsOf(rows, account, { asOf = null, hidden = [], out = [] } = {}) {
  const end = asOfOf(rows, asOf);
  const no = blocked({ hidden, out });
  const recent = ordersOfAccount(rows, account).filter((o) => dayNo(end) - dayNo(o.when) < USUAL_DAYS);
  const by = new Map();
  for (const o of recent) {
    const seen = new Set();
    for (const r of o.lines) {
      const k = itemOf(r);
      if (no.has(k)) continue;
      const u = by.get(k) ?? { item: k, name: r.what, orders: 0, qtys: [], cents: 0, paidOn: "" };
      if (!seen.has(k)) { u.orders++; seen.add(k); u.qtys.push(r.qty ?? 1); } else u.qtys[u.qtys.length - 1] += r.qty ?? 1;
      if (o.when >= u.paidOn) { u.cents = unitOf(r); u.paidOn = o.when; u.name = r.what; }
      by.set(k, u);
    }
  }
  return [...by.values()]
    .map((u) => ({ item: u.item, name: u.name, orders: u.orders, usual: Math.max(1, Math.round(median(u.qtys))), cents: u.cents, paidOn: u.paidOn,
      stale: dayNo(end) - dayNo(u.paidOn) > STALE_PRICE_DAYS }))
    .sort((a, b) => b.orders - a.orders || (a.paidOn < b.paidOn ? 1 : a.paidOn > b.paidOn ? -1 : 0) || a.name.localeCompare(b.name));
}

/** The last order, its lines priced from the usuals (the account's own last price), the hidden and sold-out ones left out. */
export function lastOrderOf(rows, account, { asOf = null, hidden = [], out = [] } = {}) {
  const os = ordersOfAccount(rows, account);
  if (!os.length) return null;
  const last = os[os.length - 1];
  const usuals = new Map(usualsOf(rows, account, { asOf, hidden, out }).map((u) => [u.item, u]));
  const lines = [];
  const left = [];
  const qty = new Map();
  for (const r of last.lines) qty.set(itemOf(r), (qty.get(itemOf(r)) ?? 0) + (r.qty ?? 1));
  for (const [item, q] of qty) {
    const u = usuals.get(item);
    if (!u) { left.push(last.lines.find((r) => itemOf(r) === item).what); continue; }
    lines.push({ item, name: u.name, qty: q, cents: u.cents });
  }
  return { when: last.when, lines, left, total: lines.reduce((s, l) => s + l.qty * l.cents, 0) };
}

/**
 * The last price any account paid for each item: the latest invoice day, and on a day with two prices, the later line
 * of the file. One rule for the buyer page's suggestion and a typed-up order (lib/text_order.js catalogueOf), so the
 * same item never shows one customer two prices.
 */
export function lastPaid(rows = []) {
  const last = new Map();
  for (const r of rows) {
    const k = itemOf(r);
    const seen = last.get(k);
    if (!seen || r.when >= seen.when) last.set(k, r);
  }
  return last;
}

/**
 * The one suggestion: Hubris's first cross-sell for this account (lib/attack.js), priced at the last price any
 * account paid for it, since this one never has. Never one the owner hid or marked out of stock.
 */
export function suggestionFor(rows, account, { asOf = null, hidden = [], out = [], setup = null } = {}) {
  const no = blocked({ hidden, out });
  const { finds } = attack({ rows, setup, asOf: asOfOf(rows, asOf) });
  const f = finds.find((x) => x.kind === "cross_sell" && x.who === account && !no.has(x.item));
  if (!f) return null;
  const paid = lastPaid(rows).get(f.item);
  if (!paid) return null;
  return { item: f.item, name: f.product, cents: unitOf(paid), says: `Places like yours also order ${productSaid(f.product)}.` };
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "Thursday 3 December" (section 11's done screen: "Arrives Thursday 3 December."). */
export const dayWords = (iso) => { const d = new Date(`${iso}T00:00:00Z`); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };

/** Today's date and minutes past midnight where the distributor is. */
export function localNow(now, timeZone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}
export const weekday = (iso) => ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;   // ISO: Monday 1 ... Sunday 7

/**
 * The delivery an order placed now arrives on. An order before the cut-off goes on the next delivery day from
 * tomorrow; after it, from the day after (section 11, safeguard 5, and the done screen's "Arrives Thursday").
 */
export function nextDelivery({ days = [1, 2, 3, 4, 5], cutoff = "14:00", timeZone = "America/Chicago", now = new Date() } = {}) {
  const { date, minutes } = localNow(now, timeZone);
  const [h, m] = String(cutoff).split(":").map(Number);
  const late = minutes >= h * 60 + (m || 0);
  const ok = new Set(days.length ? days : [1, 2, 3, 4, 5]);
  let d = dayNo(date) + (late ? 2 : 1);
  for (let i = 0; i < 14 && !ok.has(weekday(isoOf(d))); i++) d++;
  // the first day that would have come before the cut-off, so the page can say it moved
  let before = dayNo(date) + 1;
  for (let i = 0; i < 14 && !ok.has(weekday(isoOf(before))); i++) before++;
  return { date: isoOf(d), late, moved: late && isoOf(before) !== isoOf(d) ? isoOf(before) : null };
}

/**
 * An order as the page sent it ({ lines: [{ item, qty }] }), priced from the account's own usuals or the one
 * suggestion: a price the page sends is never read. A line for anything else, or a quantity that is not a
 * whole number from 1 to 999, is dropped and said.
 */
export function priceOrder(lines = [], { usuals = [], suggestion = null } = {}) {
  const known = new Map(usuals.map((u) => [u.item, u]));
  if (suggestion) known.set(suggestion.item, { item: suggestion.item, name: suggestion.name, cents: suggestion.cents });
  const qty = new Map();
  const dropped = [];
  for (const l of Array.isArray(lines) ? lines : []) {
    const q = Number(l?.qty);
    if (!known.has(l?.item) || !Number.isInteger(q) || q < 1 || q > 999) { dropped.push(String(l?.item ?? "")); continue; }
    qty.set(l.item, (qty.get(l.item) ?? 0) + q);
  }
  const priced = [...qty].map(([item, q]) => { const u = known.get(item); return { item, name: u.name, qty: q, cents: u.cents }; });
  return { lines: priced, dropped, total: priced.reduce((s, l) => s + l.qty * l.cents, 0) };
}

const sameLines = (a, b) => {
  const key = (ls) => ls.map((l) => `${l.item}×${l.qty}`).sort().join("|");
  return a.length > 0 && key(a) === key(b);
};

/**
 * What the page asks before an order goes (section 11, "Orders must not go wrong"): a line far above the
 * account's usual quantity ("You usually order 4. Did you mean 40?"), and the same order placed again within
 * the hour. Each ask has a key; the order goes once every key is in confirmed.
 */
export function checks(order, { usuals = [], recent = [], now = new Date(), timeZone = "America/Chicago", confirmed = [] } = {}) {
  const asks = [];
  const usual = new Map(usuals.map((u) => [u.item, u]));
  for (const l of order.lines) {
    const u = usual.get(l.item);
    if (u && l.qty >= UNUSUAL_TIMES * u.usual) asks.push({ key: `unusual:${l.item}`, say: `You usually order ${u.usual} of ${l.name}. Did you mean ${l.qty}?` });
  }
  const since = now.getTime() - DOUBLE_MINUTES * 60000;
  const twin = recent.filter((o) => Date.parse(o.placed_at) >= since && sameLines(order.lines, o.lines)).sort((a, b) => (a.placed_at < b.placed_at ? 1 : -1))[0];
  if (twin) {
    const at = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(twin.placed_at));
    asks.push({ key: "double", say: `You placed this same order at ${at}. Send it again?` });
  }
  const ok = new Set(confirmed);
  return { asks: asks.filter((a) => !ok.has(a.key)), all: asks };
}

/** A placed order as invoice-contract rows: Hubris reads it, and the tree grows it as a leaf, like any order. */
export function orderRows(order) {
  return order.lines.map((l, i) => ({
    who: order.account, when: order.date ?? order.placed_at.slice(0, 10), what: l.name, code: l.item, qty: l.qty, unitCents: l.cents,
    cents: l.qty * l.cents, invoice: `ORDER-${order.number}`, line: `order ${order.number}, line ${i + 1}`, source: "ordering_page",
    at: order.placed_at, delivery: order.delivery ?? null, note: order.note || null, standing: order.standing ?? null, dropped: i === 0 && order.dropped?.length ? order.dropped : null,
  }));
}

/** The orders placed on the ordering page, read back from the rows they became, newest first: the owner's feed lists them. */
export function pageOrdersOf(rows = []) {
  const by = new Map();
  for (const r of rows) {
    if (r.source !== "ordering_page") continue;
    const o = by.get(r.invoice) ?? { id: r.invoice, number: r.invoice.replace(/^ORDER-/, ""), account: r.who, at: r.at ?? `${r.when}T12:00:00Z`, delivery: r.delivery, note: r.note ?? null,
      standing: r.standing ?? null, dropped: [], lines: [], total: 0 };
    if (r.dropped) o.dropped = r.dropped;
    o.lines.push({ item: r.code ?? r.what, name: r.what, qty: r.qty, cents: r.unitCents });
    o.total += r.cents;
    by.set(r.invoice, o);
  }
  return [...by.values()].sort((a, b) => (a.at < b.at ? 1 : -1));
}
