/**
 * The owner's business as one data model, built from the owner's own files (docs/build/FDE.md, "The one rule", and
 * "The connector's building blocks (2026-12-12)"). Every business gets the same tables; nothing here is written for
 * one client. The connector's `describe` and `query` read it (lib/mcp/parts.js), and a list the owner keeps can be any
 * query (lib/own.js), so Today and the owner's own assistant work from the same rows.
 *
 *   TABLES                       each object: what it is, the file it comes from, its main date, and its fields
 *                                (name, type, unit, what it means)
 *   tablesOf(inputs, asOf)       each table's rows, worked out once per call; every row carries _cite: { file, lines }
 *   describeModel(inputs, asOf)  each table's row count and date range, and which files are missing
 *   checkQuery(raw, opts)        a query as an assistant sent it, checked: { query } or { say } (what to fix)
 *   runQuery(query, inputs, asOf)  { table, columns, rows, total, grouped }: each row with cites: { file, lines }
 *   querySaid(query, name)       the query in one plain sentence; name says a field as a person does (the owner's screens)
 *
 * A query is JSON, never SQL: { table, where: [{ field, op, value }], group_by: ["account" | "date:week" | ...],
 * measures: [{ op: "count" | "sum" | "avg" | "median" | "min" | "max", field }], sort: [{ by, dir }], fields, limit }.
 * At most 200 rows come back. Maths for money, words for words (SPEC section 3): the assistant picks the pieces; every
 * figure is worked out here, the same way every time. Pure: no clock, no storage, no network. Nothing here sends,
 * seals, charges or changes an account.
 */
import { believed } from "./paid_day.js";
import { cameOf, inOnes } from "./came.js";
import { ofCustomers } from "./customer_list.js";
import { stockOf } from "./stock.js";
import { AMOUNTS } from "./order_amounts.js";
import { lastDay } from "./last_day.js";
import { backIn, isCharge, markLines, marksOf, papersOf } from "./orders.js";
import { creditsOff, dueDay, toldTo } from "./past_due.js";
import { STANDS, rhythmsOf } from "./rhythm.js";
import { offFields } from "./off_screen.js";
import { centsEach, roundedAway, usdEach } from "./unit_cost.js";

export const MAX_ROWS = 200;
/** Rows a query returns when it names no limit: an assistant reads every row it is sent, on the owner's own plan, and
 *  asks for more (up to MAX_ROWS) when it needs them (2026-12-12, was 50). A kept list runs with MAX_ROWS (lib/own.js). */
export const DEFAULT_ROWS = 10;
const MAX_CITED = 12;
const DAY = 86400000;
/** A day as a number. A file writes the same few hundred days on every line, so each is read once: at most DAYS_KEPT of them. */
const DAYS_KEPT = 20_000, dayNos = new Map();
export function dayNo(iso) {
  const day = String(iso).slice(0, 10), had = dayNos.get(day);
  if (had !== undefined) return had;
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY);
  if (dayNos.size >= DAYS_KEPT) dayNos.clear();
  dayNos.set(day, n);
  return n;
}
/**
 * What was worked out from one reading of a business's files, kept beside them: one screen asks for the same tables and
 * lists many times. It is held on the request's own object (`on`), so it goes with the request and two businesses can
 * never meet in it, and it is worked out again when any of `parts` is another thing than it was. At most `most` a thing.
 */
const worked = new WeakMap();
export function remember(on, key, parts, make, most = 64) {
  if (!on || typeof on !== "object") return make();
  const all = worked.get(on) ?? worked.set(on, new Map()).get(on), had = all.get(key);
  if (had && had.parts.length === parts.length && had.parts.every((x, i) => x === parts[i])) return had.value;
  const value = make();
  all.delete(key);
  if (all.size >= most) all.delete(all.keys().next().value);
  all.set(key, { parts, value });
  return value;
}
/** The parts of a business's files an answer can rest on: each by which one it is and how long, all but the lists kept (own). */
export const partsOf = (inputs) => Object.entries(inputs ?? {}).flatMap(([k, v]) => (k === "own" ? [] : [k, v, Array.isArray(v) ? v.length : null]));
const isoOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const cents$ = (c) => (c == null || !Number.isFinite(c) ? null : Math.round(c) / 100);
/** What one costs, in dollars, with its part of a cent where the file gives it. */
const each$ = (c) => (c == null || !Number.isFinite(c) ? null : Math.round(c * 1e4) / 1e6);
const median = (xs) => { const s = xs.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const round1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const fold = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

const F = (type, unit, means) => ({ type, unit, means });
const T = "text", N = "number", D = "date", Y = "yes/no";

/** Monday of the ISO week a day falls in, and its month. */
export const weekOf = (iso) => { const n = dayNo(iso); const wd = (new Date(n * DAY).getUTCDay() + 6) % 7; return isoOf(n - wd); };
export const monthOf = (iso) => String(iso).slice(0, 7);

/** The owner's orders by account, oldest first: an invoice, or an account's day, with something bought on it (lib/orders.js). */
export const ordersBy = (rows, asOf) => papersOf(rows, asOf).orders;

/**
 * The price most customers pay for an item now, from each one's last ({ price, at } by customer): the one that more of
 * them have than any other, and of two alike the later. One customer's last price is only theirs. A customer who has not
 * bought it in the 90 days to its last sale has not been charged today's price, so they are not counted.
 * Work priced by the job has no price that most pay: where hardly two customers pay alike, it is the middle of what they last paid.
 */
const ALIKE = 0.2;
function mostPay(paid) {
  let end = "";
  for (const { at } of paid.values()) if (at > end) end = at;
  if (!end) return null;
  const from = isoOf(dayNo(end) - 90), by = new Map();
  for (const { price, at } of paid.values()) if (at >= from) { const x = by.get(price) ?? by.set(price, { price, n: 0, at: "" }).get(price); x.n += 1; if (at > x.at) x.at = at; }
  const most = [...by.values()].reduce((m, x) => (x.n > m.n || (x.n === m.n && (x.at > m.at || (x.at === m.at && x.price > m.price))) ? x : m)), all = [...by.values()].flatMap((x) => Array(x.n).fill(x.price)).sort((a, b) => a - b);
  if (all.length < 3 || (most.n > 1 && most.n >= all.length * ALIKE)) return most.price;
  const mid = (all[(all.length - 1) >> 1] + all[all.length >> 1]) / 2; return Math.abs(mid) < 100 ? mid : Math.round(mid);   // halfway between two prices is no half a cent, but on what sells for less than a dollar
}

/** The furthest past the last invoice a paid day is believed: a week, and as long as the business goes between invoice days. */
export function paidAhead(whens) {
  const ds = [...new Set(whens)].map(dayNo).filter(Number.isFinite).sort((a, b) => a - b), gaps = ds.slice(1).map((d, i) => d - ds[i]).sort((a, b) => a - b);
  return 7 + Math.min(45, gaps[Math.floor(gaps.length * 0.9)] ?? 0);
}
/** Whether an order is still to be paid: what stands on it (lib/owed.js), its paid day, its balance, else no paid day where others carry one. */
const stillOpen = (o, paidCol) => (o.open !== true && o.paid ? false : o.open ?? (paidCol ? true : null));
/**
 * The last day a paid day is believed: the day the newest file was sent, and for lines kept before it was asked of each file as it
 * came, no earlier than paidAhead past the last invoice. Where nobody kept the day it was sent, a season past the last invoice.
 */
function paidUpTo(inputs, asOf) {
  if (!asOf) return null;
  const sent = String(inputs.received?.invoices ?? "").slice(0, 10);
  if (!sent) return isoOf(dayNo(asOf) + 90);
  const most = isoOf(dayNo(asOf) + paidAhead((inputs.rows ?? []).map((r) => r.when).filter(Boolean)));
  return sent > most ? sent : most;
}

/** One line of an invoice, as invoice_lines gives it. */
const lineOf = (c, r) => ({
  date: r.when, account: r.who, item: r.what, code: r.code ?? null, qty: r.qty ?? null, unit_price_usd: usdEach(r), amount_usd: cents$(r.cents),
  order: c.papers().numberOf(r), due: r.due ?? null, paid: r.paid ?? null, _cite: { file: c.files.invoices, lines: [r.line] } });

/**
 * The tables. Each: means (what it is, in plain words), from (the file it needs), date (its main date field, for
 * describe's range), fields, and rows(c) where c = { inputs, asOf, files, orders() } (orders memoised per call).
 */
export const TABLES = {
  accounts: {
    means: "Each account you invoice: how often it orders, what it spends, how it pays. An order is an invoice with something bought on it. A return or a credit is none, and comes off what it spent. A bill for freight or a fee alone is none either, and is owed like any invoice.",
    from: "invoices", date: "last_order",
    fields: {
      account: F(T, null, "the account's name, as your invoices write it"),
      number: F(T, null, "its customer number, where your invoices carry one"),
      kind: F(T, null, "what kind of business it is, from your own customer list or set by hand"),
      terms_days: F(N, "days", "its payment terms, in days from the invoice, from your own customer list or set by hand (0 is due on receipt)"),
      orders: F(N, "count", "its orders: one an invoice with something bought on it (or a day, where the invoices carry no invoice numbers)"),
      first_order: F(D, null, "its first order in your invoices"),
      last_order: F(D, null, "its last order in your invoices"),
      days_since_order: F(N, "days", "days from its last order to the last day in your invoices"),
      usual_gap_days: F(N, "days", "its usual days between orders, over its last 9: empty under 4 orders, and where its gaps are not steady, so never say it orders every so many days then"),
      longest_gap_days: F(N, "days", "the longest it went between orders before now: what to hold its silence to where it has no usual (4 or more orders, else empty)"),
      days_past_usual: F(N, "days", "how many days its silence is past its usual gap, or past the longest it went before where it has no usual: over 0 is late for them"),
      gap_this_long_pct: F(N, "%", "how often a gap of its as long as this silence comes, on its own rhythm: under 5 is a silence it rarely keeps (4 or more orders, else empty)"),
      stands: F(T, null, "where it stands against its own rhythm: On time; No steady pace (its gaps are too uneven to say a usual, and it has not gone quiet); Gone quiet (over a week past its usual, or past its longest where it has none, and longer than all but 1 in 20 of its gaps); Stopped ordering; Came back (ordering again after a real break, in the last 60 days); Has an open order (quiet on your invoices, with a line of theirs still open on a sheet of yours, so it has not gone quiet); empty under 4 orders"),
      spend_usd: F(N, "$", "everything invoiced to it, less what it returned or was credited"),
      returned_usd: F(N, "$", "goods it sent back, already off spend_usd (0 when nothing was)"),
      credited_usd: F(N, "$", "other credits it was given, for no goods, already off spend_usd (0 when none were)"),
      avg_order_usd: F(N, "$", "its average order (a credit note is not one)"),
      last_order_usd: F(N, "$", "its last order"),
      last_4_weeks_usd: F(N, "$", "invoiced to it in the last 4 weeks"),
      usual_4_weeks_usd: F(N, "$", "its usual 4 weeks: the 12 weeks before those, divided by 3"),
      spend_change_pct: F(N, "%", "the last 4 weeks against its usual 4 weeks (2 or more orders in those 12 weeks, else empty)"),
      items: F(N, "count", "how many different items it has bought"),
      days_to_pay: F(N, "days", "its usual days from invoice to paid, over its last 6 paid invoices (3 or more, else empty)"),
      open_usd: F(N, "$", "what it owes: every invoice not yet paid, bills for a fee or freight alone too, less credits it has not used (only where your files carry paid dates or open balances)"),
    },
    rows(c) {
      const setup = new Map((c.inputs.setup?.accounts ?? []).map((a) => [fold(a.name), a])), listed = ofCustomers(c.inputs.setup);
      const paidCol = (c.inputs.rows ?? []).some((r) => r.paid || r.paidAhead);
      const end = dayNo(c.asOf);
      // somebody on your invoices who has bought nothing yet (a credit, a fee or a free sample alone) is a customer with no order
      const { apart, others } = c.papers(), none = [], whos = new Set([...c.orders().keys(), ...apart.keys(), ...others.map((r) => r.who)]);
      const all = [...whos].map((who) => { const os = c.orders().get(who) ?? none, been = os.filter((o) => o.when <= c.asOf); return [who, os, been.length ? been : os, apart.get(who) ?? none]; }), rhythms = rhythmsOf(c.orders(), c.asOf);
      const numbers = new Map();
      for (const r of c.inputs.rows ?? []) if (r.whoNo && !numbers.has(r.who)) numbers.set(r.who, r.whoNo);
      // every: all it ordered; os: what has happened by the last day, which is what days and weeks are counted from; back: its credits and its bills for charges alone
      return all.map(([who, every, os, back]) => {
        const last = os.at(-1);
        const at = rhythms.get(who), since = at?.since ?? null;
        // money is what was sold less what came back, each on its own day; orders are only orders
        const recent = (xs) => xs.filter((o) => o.when <= c.asOf && end - dayNo(o.when) < 28), usually = (xs) => xs.filter((o) => end - dayNo(o.when) >= 28 && end - dayNo(o.when) < 112), sum = (...xs) => xs.flat().reduce((s, o) => s + o.cents, 0), before = usually(os);
        const now = sum(recent(os), recent(back)), base = sum(before, usually(back)) / 3;
        const paid = os.filter((o) => o.paid && o.paid >= o.when && o.paid <= c.asOf).slice(-6);
        const spend = sum(every, back), off = backIn([...every, ...back]);
        const s = setup.get(fold(who)) ?? {}, l = listed.get(fold(who)) ?? {};
        const no = numbers.get(who) ?? s.no ?? null;
        return {
          account: who, number: no, kind: s.kind ?? l.kind ?? null, terms_days: Number.isFinite(s.terms_days) ? s.terms_days : l.terms_days ?? null,
          orders: every.length, first_order: os[0]?.when ?? null, last_order: last?.when ?? null, days_since_order: since,
          usual_gap_days: at?.usual ?? null, longest_gap_days: at?.longest ?? null, days_past_usual: at?.past ?? null, gap_this_long_pct: at?.pct ?? null, stands: at ? STANDS[at.stands] : null, ...(at?.lately ? { _lately: true } : {}),
          spend_usd: cents$(spend), returned_usd: cents$(off.returned), credited_usd: cents$(off.credited), avg_order_usd: every.length ? cents$(sum(every) / every.length) : null, last_order_usd: last ? cents$(last.cents) : null,
          last_4_weeks_usd: cents$(now), usual_4_weeks_usd: before.length >= 2 ? cents$(base) : null,
          spend_change_pct: before.length >= 2 && base > 0 ? Math.round(((now - base) / base) * 100) : null,
          items: new Set(every.flatMap((o) => [...o.items])).size,
          days_to_pay: paid.length >= 3 ? Math.round(median(paid.map((o) => dayNo(o.paid) - dayNo(o.when)))) : null,
          open_usd: paidCol || [...every, ...back].some((o) => o.open != null) ? cents$([...every, ...back].filter((o) => stillOpen(o, paidCol)).reduce((t, o) => t + (o.left ?? o.cents), 0)) : null,
          _cite: { file: c.files.invoices, lines: (os.length ? os : back).slice(-3).flatMap((o) => o.lines), of: [...every, ...back].reduce((k, o) => k + o.lines.length, 0) },
        };
      });
    },
  },
  items: {
    means: "Each item you sell: how much, to how many accounts, at what price and cost.",
    from: "invoices", date: "last_sold",
    fields: {
      item: F(T, null, "the item, as your invoices name it"),
      code: F(T, null, "its product code, where your invoices carry one"),
      units: F(N, "units", "how many were sold, less those returned (lines that carry a quantity)"),
      sales_usd: F(N, "$", "everything invoiced for it, less what was returned or credited"),
      returned_usd: F(N, "$", "what of it was sent back, already off sales_usd (0 when nothing was)"),
      credited_usd: F(N, "$", "money credited on it with no goods sent back, already off sales_usd (0 when none was)"),
      charge: F(Y, null, "yes for freight, a fee or money off: on your invoices, and not something you sell"),
      accounts: F(N, "count", "how many accounts bought it"),
      lines: F(N, "count", "how many invoice lines sold it"),
      first_sold: F(D, null, "the first day it was sold"),
      last_sold: F(D, null, "the last day it was sold"),
      days_since_sold: F(N, "days", "days from last_sold to the last day in your invoices"),
      last_price_usd: F(N, "$", "the unit price most of its customers pay: of each one's last price, the one that more of them have than any other, and the middle one where hardly two pay alike (those who bought it in the 90 days to its last sale)"),
      last_cost_usd: F(N, "$", "its last unit cost on your supplier bills, credits left out"),
      margin_pct: F(N, "%", "last_price_usd less last_cost_usd, as a share of last_price_usd"),
      supplier: F(T, null, "the supplier on its last bill, or on your stock count"),
      cost_open: F(Y, null, "yes while nobody has said how many are in one box, so its cost isn't known"),
    },
    rows(c) {
      const by = new Map(), { kindOf, nameOf } = c.papers(), doubt = new Map();
      for (const r of c.inputs.rows ?? []) {
        if (!r.when) continue;
        const code = r.code ?? r.what;
        if (!code) continue;
        const x = by.get(code) ?? { code: r.code ?? null, what: r.what, units: 0, cents: 0, back: 0, off: 0, who: new Set(), n: 0, first: null, last: null, paid: new Map(), lines: [] }, kind = kindOf(r);
        if (r.desc) x.desc = r.desc;
        x.code ??= r.code ?? null;   // a code first met as a line's name is still the item's code
        x.cents += r.cents ?? 0;
        // money credited is no unit back, whatever quantity its line says
        if (kind !== "off") x.units += r.qty ?? 0; else x.off -= r.cents ?? 0;
        if (kind === "back") x.back -= r.cents ?? 0;
        if (kind === "bought" || kind === "back" || (kind === "none" && !isCharge(r.what))) x.goods = true;
        if (kind !== "bought" || nameOf(r)?.sure === false || nameOf(r)?.answered) { const g = nameOf(r); if (g) doubt.set(fold(r.code ?? r.what), { key: g.key, what: g.what, as: g.as, on: g.on, cents: g.cents, sure: g.sure, ...(g.answered ? { answered: true } : {}) }); }
        by.set(code, x);
        // a return, a free sample or a voided line sold nothing: it says nothing of who buys it, when, or at what price
        if (kind !== "bought") { if (!x.n) x.spare = [...(x.spare ?? []), r.line].slice(-3); continue; }
        x.who.add(r.who); x.n += 1;
        if (!x.first || r.when < x.first) x.first = r.when;
        // one dated ahead is sold, but says nothing of when it last sold or what it sells for now
        const been = r.when <= c.asOf;
        if (!x.last || (x.last > c.asOf ? been || r.when >= x.last : been && r.when >= x.last)) { x.last = r.when; x.what = r.what || x.what; }
        // each customer's last price for it
        if (been && centsEach(r) > 0 && !(r.when < x.paid.get(r.who)?.at)) x.paid.set(r.who, { price: centsEach(r), at: r.when });
        x.lines.push(r.line);
      }
      // the latest by its day, whichever way round the file lists them
      const billed = lastDay(c.inputs.bills, c.inputs.today), cost = new Map(), sup = new Map(), on = new Map(), costOn = new Map(), shut = new Set(), later = (m, k, b) => !(b.when < m.get(k)) && m.set(k, b.when ?? "");
      for (const b of c.inputs.bills ?? []) {
        const k = fold(b.code ?? b.what);   // as the map links a bill to its item
        if (!k || b.credit || b.when > billed) continue;   // a bill dated ahead is not what it costs now
        if (b.unit_open) shut.add(k);
        // a free sample is not what the item costs, nor who supplies it where another bill says
        const free = b.unitCents != null && !(centsEach(b) > 0);
        if (centsEach(b) > 0 && later(costOn, k, b)) cost.set(k, centsEach(b));
        if (free ? !sup.has(k) : later(on, k, b)) sup.set(k, b.supplier);
      }
      for (const s of c.inputs.sheet ?? []) if (s.supplier && !sup.has(fold(s.code))) sup.set(fold(s.code), s.supplier);
      return [...by.values()].map((x) => {
        const k = fold(x.code ?? x.what), lc = cost.get(k) ?? null, price = mostPay(x.paid);
        return {
          item: x.what, code: x.code, units: x.units || null, sales_usd: cents$(x.cents), returned_usd: cents$(x.back), credited_usd: x.goods ? cents$(Math.max(0, x.off)) : 0, charge: !x.goods, accounts: x.who.size, lines: x.n,
          first_sold: x.first, last_sold: x.last, days_since_sold: x.last ? Math.max(0, dayNo(c.asOf) - dayNo(x.last)) : null,
          last_price_usd: each$(price), last_cost_usd: each$(lc), margin_pct: price && lc != null ? Math.round(((price - lc) / price) * 100) : null,
          supplier: sup.get(k) ?? null, cost_open: shut.has(k) || null, ...(x.desc ? { _desc: x.desc } : {}), ...(doubt.has(k) ? { _name: doubt.get(k) } : {}), _cite: { file: c.files.invoices, lines: x.n ? x.lines.slice(-3) : x.spare ?? [], of: Math.max(x.n, x.spare?.length ?? 0) },
        };
      });
    },
  },
  prices: {
    means: "Dated prices: each run of one unit price an account paid for one item, from when to when.",
    from: "invoices", date: "to",
    fields: {
      account: F(T, null, "the account"),
      item: F(T, null, "the item"),
      code: F(T, null, "its product code"),
      unit_price_usd: F(N, "$", "the unit price it paid"),
      from: F(D, null, "the first day it paid that price"),
      to: F(D, null, "the last day it paid that price"),
      times: F(N, "count", "how many invoices carry that price"),
      current: F(Y, null, "yes when this is the account's latest price for the item"),
      change_pct: F(N, "%", "against the price it paid before, for the same item (empty for its first price)"),
    },
    rows(c) {
      const by = new Map();
      for (const r of c.papers().bought) {
        if (!(centsEach(r) > 0) || r.when > c.asOf) continue;   // a free line or a credit is no price they pay
        const k = `${r.who}\u0000${r.code ?? r.what}`;
        (by.get(k) ?? by.set(k, []).get(k)).push(r);
      }
      const out = [];
      for (const list of by.values()) {
        list.sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : a.line - b.line));
        let run = null, prev = null;
        const runs = [];
        for (const r of list) {
          if (run && run.price === centsEach(r)) { run.to = r.when; run.lines.push(r.line); run.on.add(r.invoice ?? r.when); continue; }
          if (run) { runs.push(run); prev = run.price; }
          run = { who: r.who, what: r.what, code: r.code ?? null, price: centsEach(r), from: r.when, to: r.when, lines: [r.line], on: new Set([r.invoice ?? r.when]), before: prev };
        }
        if (run) runs.push(run);
        runs.forEach((x, i) => out.push({
          account: x.who, item: x.what, code: x.code, unit_price_usd: each$(x.price), from: x.from, to: x.to, times: x.on.size,
          current: i === runs.length - 1, change_pct: x.before ? Math.round(((x.price - x.before) / x.before) * 1000) / 10 : null,
          _cite: { file: c.files.invoices, lines: x.lines },
        }));
      }
      return out;
    },
  },
  orders: {
    means: "Each order as invoiced: an invoice with something bought on it (or an account's day, where the invoices carry no invoice numbers), with what it came to and when it was due and paid. A credit is no order, and a sum of dollars here takes it off. A bill for freight or a fee alone is no order either: a sum takes it in, and asked for what is open, it is there.",
    from: "invoices", date: "date",
    fields: {
      order: F(T, null, "the invoice number, or the account and day where there is none"),
      account: F(T, null, "the account"),
      date: F(D, null, "the invoice date"),
      total_usd: F(N, "$", "what the invoice came to, less anything returned or taken off on it"),
      returned_usd: F(N, "$", "goods sent back on the same invoice, already off total_usd (0 when nothing was)"),
      credited_usd: F(N, "$", "on a credit, the money given back for no goods (0 on an order)"),
      lines: F(N, "count", "its invoice lines"),
      units: F(N, "units", "the quantity on its lines (lines that carry one)"),
      due: F(D, null, "its due date, where your invoices carry one"),
      paid: F(D, null, "the day it was paid, where your invoices carry one"),
      paid_ahead: F(D, null, "a paid day still to come when the file was sent: not counted"),
      days_to_pay: F(N, "days", "days from the invoice to paid"),
      open: F(Y, null, "yes when it has a balance left, or no paid date where your invoices carry paid dates"),
      left_usd: F(N, "$", "what is left to pay on it: the balance your files give, or all of it while it is open (0 once paid)"),
      days_past_due: F(N, "days", "days after its due date that it was paid, or, still open, to the last day your files say it was unpaid, never to today (0 when on time, or when credits the account has not used cover what is left on it)"),
      past_due_usd: F(N, "$", "what is past due on it: what is left to pay once its due day has gone by, after the credits the account has not used, which come off its oldest due invoice first (0 when nothing is)"),
    },
    rows: (c) => TABLES.orders.papers(c, c.orders()),
    /** The credits, their dollars below zero, and the bills for charges alone: a sum takes them in, and nothing counts or dates by them as orders. */
    back: (c) => TABLES.orders.papers(c, c.papers().apart),
    papers(c, papers) {
      const paidCol = (c.inputs.rows ?? []).some((r) => r.paid || r.paidAhead);
      // what is past due, the account's unused credits off it: the same sum on every screen (lib/past_due.js)
      const { orders, apart } = c.papers(), pastDue = new Map();
      for (const who of papers.keys()) {
        const open = [...(orders.get(who) ?? []), ...(apart.get(who) ?? [])].filter((o) => stillOpen(o, paidCol)), left = (o) => o.left ?? o.cents;
        const late = open.filter((o) => left(o) > 0 && o.due && o.due < c.heldTo(o) && !(o.when > c.asOf)).map((o) => ({ o, due: o.due, date: o.when, left: left(o) }));
        if (late.length) for (const [x, n] of creditsOff(late, -open.reduce((t, o) => t + Math.min(0, left(o)), 0))) pastDue.set(x.o, n);
      }
      const out = [];
      for (const [who, os] of papers) {
        for (const o of os) {
          const paid = o.paid, open = stillOpen(o, paidCol), held = c.heldTo(o), endPaid = paid ?? (open ? held : null);
          out.push({
            order: o.label, account: who, date: o.when, total_usd: cents$(o.cents), returned_usd: cents$(o.returned), credited_usd: cents$(o.credited), lines: o.lines.length, units: o.hasUnits ? o.units : null,
            // a credit is owed by no day
            due: o.cents < 0 && papers !== c.orders() ? null : o.due, paid: o.paid, paid_ahead: o.ahead ?? null, days_to_pay: paid && !(o.when > c.asOf) ? dayNo(paid) - dayNo(o.when) : null, open, left_usd: open ? cents$(o.left ?? o.cents) : open === false ? 0 : null,
            // a credit still open is owed to them, never late
            days_past_due: o.due && endPaid && !(open && !paid && (o.left ?? o.cents) < 0) ? (o.when > c.asOf || (open && pastDue.get(o) === 0) ? 0 : Math.max(0, dayNo(endPaid) - dayNo(o.due))) : null,
            past_due_usd: open == null || !(o.due || pastDue.has(o)) ? null : cents$(pastDue.get(o) ?? 0),
            // the file says so itself, and it isn't read off a paid day left blank
            ...(o.open === true ? { _told: true } : {}), ...(open && held !== c.dueTo ? { _to: held } : {}),
            ...(papers === c.orders() ? {} : { _is: o.cents > 0 ? "fee" : "credit", _for: [...o.says] }), _cite: { file: c.files.invoices, lines: o.lines },
          });
        }
      }
      return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    },
  },
  invoice_lines: {
    means: "Each line of your orders: one item an account bought, with its quantity, price and amount. What came back is in returns, and a sum of dollars or units here takes it off.",
    from: "invoices", date: "date",
    fields: {
      date: F(D, null, "the invoice date"),
      account: F(T, null, "the account"),
      item: F(T, null, "the item"),
      code: F(T, null, "its product code"),
      qty: F(N, "units", "the quantity"),
      unit_price_usd: F(N, "$", "the unit price"),
      amount_usd: F(N, "$", "the line's amount"),
      order: F(T, null, "the invoice number"),
      due: F(D, null, "the due date"),
      paid: F(D, null, "the day it was paid"),
    },
    rows: (c) => c.papers().bought.map((r) => lineOf(c, r)),
    /** Every other line of the invoices: returned, credited, a charge, free or void. A sum takes them in; nothing counts or dates by them. */
    back: (c) => c.papers().others.map((r) => { const o = c.papers().paperOf(r); const is = c.papers().kindOf(r); return { ...lineOf(c, r), _is: is === "off" && o?.credited === 0 ? "less" : is, ...(o && o.label !== r.invoice ? { _on: o.label } : {}) }; }),
  },
  returns: {
    means: "What came back: each line of goods a customer sent back, with the item, how many and how much. It is no order: it comes off what was sold. Money off with no goods back, a discount or a credit, is not here.",
    from: "invoices", date: "date", none: true,   // none: the file can be here and hold none
    fields: {
      date: F(D, null, "the day of the credit, or of the invoice it is on"),
      account: F(T, null, "the account it came back from"),
      item: F(T, null, "the item"),
      code: F(T, null, "its product code"),
      qty: F(N, "units", "how many came back"),
      amount_usd: F(N, "$", "what was given back for it"),
      number: F(T, null, "the credit note's number, or the invoice's where it is on one"),
    },
    rows(c) {
      const { kindOf, others } = c.papers();
      return others.filter((r) => kindOf(r) === "back").map((r) => ({
        date: r.when, account: r.who, item: r.what, code: r.code ?? null, qty: r.qty == null ? null : Math.abs(r.qty), amount_usd: cents$(Math.max(0, -r.cents)),
        number: r.invoice ?? null, _cite: { file: c.files.invoices, lines: [r.line] } }));
    },
  },
  payments: {
    means: "Each invoice paid, from the paid dates on your invoices: how long it took and how it sat against its due date.",
    from: "paid dates", date: "paid",
    fields: {
      account: F(T, null, "the account that paid"),
      order: F(T, null, "the invoice it paid"),
      invoiced: F(D, null, "the invoice date"),
      paid: F(D, null, "the day it was paid"),
      amount_usd: F(N, "$", "what was paid of the invoice"),
      days_to_pay: F(N, "days", "days from the invoice to paid"),
      days_after_due: F(N, "days", "days after its due date that it was paid (below 0 is early)"),
    },
    rows: (c) => TABLES.payments.papers(c, c.orders()),
    /** Credits marked used, which a sum of what was paid takes off since that much never came as money, and charges paid on a bill of their own. */
    back: (c) => TABLES.payments.papers(c, c.papers().apart),
    papers(c, papers) {
      const out = [];
      for (const [who, os] of papers) for (const o of os) {
        // where only some of it was paid, that much of it is a payment
        const day = o.paid ?? o.part;
        if (!day) continue;
        out.push({ account: who, order: o.label, invoiced: o.when, paid: day, amount_usd: cents$(o.cents - (o.left ?? 0)),
          days_to_pay: o.when > c.asOf ? null : dayNo(day) - dayNo(o.when), days_after_due: o.due ? dayNo(day) - dayNo(o.due) : null, _cite: { file: c.files.invoices, lines: o.lines } });
      }
      return out.sort((a, b) => (a.paid < b.paid ? -1 : a.paid > b.paid ? 1 : 0));
    },
  },
  bills: {
    means: "Each line of your supplier bills: what you bought, from whom, at what unit cost.",
    from: "bills", date: "date",
    fields: {
      date: F(D, null, "the bill date"),
      supplier: F(T, null, "the supplier"),
      item: F(T, null, "the item"),
      code: F(T, null, "its product code"),
      qty: F(N, "units", "the quantity"),
      unit_cost_usd: F(N, "$", "the unit cost"),
      amount_usd: F(N, "$", "the line's amount (below 0 for a credit)"),
      credit: F(Y, null, "yes for a credit"),
      bill: F(T, null, "the bill number, where your bills carry one"),
      cost_rounded: F(Y, null, "yes where the unit cost was kept only to the cent and the line's amount shows it had a part of a cent: no rise is read from it"),
      as_billed: F(T, null, "its quantity and price as the bill has them, where they are put in the unit you sell it in here"),
      ahead: F(Y, null, "yes where its date is past today: nobody has been billed that yet, so its price is not one you have paid"),
    },
    rows: (c) => (c.inputs.bills ?? []).filter((b) => inTime(c, b.when)).map((b) => ({
      date: b.when, supplier: b.supplier, item: b.what ?? null, code: b.code ?? null, qty: b.qty ?? null, unit_cost_usd: usdEach(b),
      amount_usd: cents$(b.cents), credit: Boolean(b.credit), bill: b.bill ?? null, cost_rounded: roundedAway(b) || null, as_billed: b.as_billed ?? null, ahead: Boolean(c.inputs.today) && b.when > lastDay(c.inputs.bills, c.inputs.today), _cite: { file: c.files.bills, lines: [b.line] } })),
  },
  stock: {
    means: "Each item's stock: your last count, plus the bills since, less the invoices since, and how long it lasts at its pace.",
    from: "stock count", date: "counted_on",
    fields: {
      item: F(T, null, "the item"),
      code: F(T, null, "its product code"),
      supplier: F(T, null, "who supplies it"),
      on_hand: F(N, "units", "on hand now: the last count, plus bills since, less invoices since"),
      counted_on: F(D, null, "the day of the count it starts from"),
      a_week: F(N, "units", "what it sells a week (in dollars where the invoices carry no quantity)"),
      days_left: F(N, "days", "an estimate: how many days what is on hand lasts, at the pace it sells"),
      running_low: F(Y, null, "yes when what is left may not last until more could arrive, given how long its supplier has taken"),
      trend: F(T, null, "steady, faster, slower or stopped: its last 4 weeks against the 12 before"),
      on_order: F(N, "units", "ordered from its supplier and not yet arrived. Empty where no order of theirs is on file and nobody has said"),
      get order_qty() { return F(N, "units", AMOUNTS.on ? "an estimate: how many to order now, in whole cases (0 while it is not running low)" : "always empty: Hubris gives no amount to order, and the owner says how many"); },
    },
    estimates: ["days_left", "running_low", "order_qty"],
    rows(c) {
      if (!c.inputs.sheet?.length) return [];
      const s = stockOf(c.inputs, { asOf: c.asOf });
      return s.products.filter((p) => p.onHand != null).map((p) => ({
        item: p.what, code: p.code, supplier: p.supplier, on_hand: Math.round(p.onHand), counted_on: p.countDay, a_week: round1(p.perWeek),
        // nobody has said how many are in one box: what is there, and how long it lasts, is not known
        ...(s.came.asks?.has(p.code) ? { days_left: null, running_low: null, ...((s.came.in.get(p.code) ?? []).some((a) => a.day > (p.countDay ?? "")) ? { on_hand: null } : {}) } : { days_left: p.coverDays == null ? null : Math.round(p.coverDays), running_low: Boolean(p.low) }), trend: p.trend, on_order: p.unsaid ? null : p.onOrder ?? null, order_qty: p.orderQty ?? null,
        _cite: { file: c.files.invoices, lines: p.lines.slice(-3), of: p.lines.length } }));
    },
  },
  purchase_orders: {
    means: "Each line of your purchase orders: what you ordered from a supplier, when, and when it arrived.",
    from: "purchase orders", date: "ordered",
    fields: {
      po: F(T, null, "the purchase order number"),
      supplier: F(T, null, "the supplier"),
      item: F(T, null, "the item"),
      code: F(T, null, "its product code"),
      qty: F(N, "units", "the quantity ordered"),
      ordered: F(D, null, "the day it was ordered"),
      received: F(D, null, "the day it arrived"),
      lead_days: F(N, "days", "days from ordered to received"),
      open: F(Y, null, "yes when it has not arrived: not marked in, and not all of it billed"),
      to_come: F(N, "units", "how many are still to come, once what has been billed is taken off"),
      expected: F(D, null, "the day you were told it is coming, as you marked it here"),
      canceled: F(D, null, "the day you marked it canceled here"),
    },
    // one line of their file is one row, in the unit the file counts it in, however many of it have come (lib/came.js)
    rows: (c) => (c.inputs.pos ?? []).filter((p) => !p.rest && inTime(c, countsFrom(p))).map((p) => (p.per || p.asked ? { ...p, qty: (p.asked ?? p.qty) / (p.per ?? 1), to_come: (p.left ?? p.to_come) == null ? p.to_come : (p.left ?? p.to_come) / (p.per ?? 1), ...(p.left > 0 ? { received: null } : {}) } : p)).map((p) => ({
      po: p.po ?? null, supplier: p.supplier, item: p.what ?? null, code: p.code ?? null, qty: p.qty ?? null, ordered: p.ordered, received: p.received ?? null,
      // a bill's day is not the day it came, and nor is the day somebody marked it here: neither says how long it took
      lead_days: p.received && !p.made && !p.mark ? dayNo(p.received) - dayNo(p.ordered) : null, open: !p.received && !p.canceled && p.to_come !== 0, to_come: p.received || p.canceled ? 0 : p.to_come ?? null, expected: p.expected ?? null, canceled: p.canceled ?? null,
      ...(p.mark ? { _mark: p.mark } : {}), _cite: { file: c.files.pos, lines: [p.line] } })),
  },
};

/** What each table needs to fill, said as the file the owner sends. */
const NEEDS = {
  invoices: "your invoice export",
  setup: "your setup (who to reach at each account), from the call with Hagen",
  "paid dates": "an invoice export with a paid-date column",
  bills: "your supplier bills, with a product code and a unit cost",
  "stock count": "a stock count (one line a product, how many on hand and the day counted) and your supplier bills",
  "purchase orders": "your purchase orders, with the day ordered and the day received",
};

/** The files' names and the day the files reach, from the inputs lib/agent_store.js assemble() builds. */
function filesOf(inputs) {
  const f = inputs.files ?? {};
  return { invoices: f.invoices ?? "your invoices", bills: f.bills ?? "your supplier bills", sheet: f.sheet ?? "your stock count", pos: f.pos ?? "your purchase orders", ...(f.receivables ? { owed: f.receivables } : {}) };
}
/** The day a purchase order counts from: the day it was ordered, or for one made in Hubris the day the files then reached (lib/made_orders.js). */
const countsFrom = (p) => p.since ?? p.ordered;
/** The files' last day: the last invoice's, or the last bill's or purchase order's for a business that sent no invoices. */
export const asOfOf = (inputs) => lastDay(inputs?.rows, inputs?.today) || [lastDay(inputs?.bills, inputs?.today), lastDay(inputs?.pos?.map((p) => ({ when: countsFrom(p) })), inputs?.today)].sort().at(-1);
/** Read as of the files' own last day, a bill or an order newer than the last invoice still counts; read as of an earlier day, it has not happened. */
const inTime = (c, day) => Boolean(day) && (day <= c.asOf || c.asOf === asOfOf(c.inputs));

/**
 * The owner's files as they stood at the end of a day: every invoice line, bill,
 * statement line and purchase order dated after it left out, a stock count taken after it left out, and a paid date or
 * a received date after it read as not yet (the invoice was still open that day, the order still on its way). Nothing
 * a reading works out from the result can see past the day.
 */
export function cutAt(inputs, asOf) {
  if (!inputs || !asOf) return inputs;
  const on = (d) => Boolean(d) && String(d).slice(0, 10) <= asOf;
  const after = (d) => Boolean(d) && String(d).slice(0, 10) > asOf;
  return {
    ...inputs,
    rows: (inputs.rows ?? []).filter((r) => on(r.when)).map((r) => (after(r.paid) ? { ...r, paid: null, owing: undefined } : r)),
    bills: inputs.bills == null ? inputs.bills : inputs.bills.filter((b) => on(b.when)),
    statement: inputs.statement == null ? inputs.statement : inputs.statement.filter((s) => on(s.date ?? s.when)),
    sheet: inputs.sheet == null ? inputs.sheet : inputs.sheet.filter((s) => !after(s.counted)),
    pos: inputs.pos == null ? inputs.pos : inputs.pos.filter((p) => on(countsFrom(p))).map((p) => (after(p.received) ? { ...p, received: null } : p)),
  };
}

/**
 * A day to read the files as of, as an assistant sends it: "YYYY-MM-DD", "N days ago" (counted back from the last day in
 * the invoices) or "as_of" (that last day). { asOf, end, first } or { say } (what to fix). The day is inside the
 * invoices' own dates: from the first to the last.
 */
export function asOfFrom(value, inputs) {
  const end = asOfOf(inputs);
  const first = (inputs?.rows ?? []).reduce((m, r) => (r.when && (!m || r.when < m) ? r.when : m), "");
  const v = String(value ?? "").trim();
  if (!ISO.test(v) && !AGO.test(v) && v !== "as_of") return { say: `as_of is a day: YYYY-MM-DD, or "N days ago" (from ${end ? isoOf(dayNo(end)) : "the last day in the invoices"}).` };
  const day = dayValue(v, end);
  if (!Number.isFinite(dayNo(day)) || isoOf(dayNo(day)) !== day) return { say: `as_of: ${JSON.stringify(v)} is not a day on the calendar.` };
  if (day > end || day < first) return { say: `as_of is a day the invoices cover: from ${first} to ${end}.` };
  return { asOf: day, end, first };
}

/** The tables read off the invoice lines alone: the same for two readings that differ in their bills or their setup. */
const FROM_LINES = new Set(["prices", "orders", "invoice_lines", "returns", "payments"]);
/** Every table's rows for these files, each built once, on first use, and shared: read them, never change one. A day before the files' last reads them as they
 *  stood that day (cutAt): no row, paid date or received date after it. */
export function tablesOf(inputs, asOf = asOfOf(inputs)) {
  // a few days' at most: a reading as of a day reads one file as of many
  return remember(inputs, `tables|${asOf}`, partsOf(inputs), () => tablesMade(inputs, asOf), 4);
}
function tablesMade(inputs, asOf) {
  markLines(inputs);
  // what each line is was read from the lines as sent, and goes with a line into its copies: one whose paid day is doubted, one counted in ones (lib/orders.js)
  const marks = marksOf(inputs?.rows);
  const cut = Boolean(inputs && asOf && asOf < asOfOf(inputs));
  const sure = inputs?.rows ? believed(inputs.rows, paidUpTo(inputs, asOfOf(inputs))) : null;
  if (sure && sure !== inputs.rows) inputs = { ...inputs, rows: sure };
  if (cut) inputs = cutAt(inputs, asOf);
  // what a bill covers has come, though nobody marked it in, and is counted once (lib/came.js)
  // and every line of an item counts the same thing, so a box's price is never the price of one
  if (inputs?.pos?.length || inputs?.sheet?.length || inputs?.bills?.length) { const came = cameOf(inputs, asOf, cut ? asOf : null), ones = inOnes(inputs, asOf, cut ? asOf : null); inputs = { ...inputs, came, rows: ones.rows, bills: ones.bills, ...(inputs.pos ? { pos: came.pos } : {}) }; }
  const dueTo = cut ? asOf : dueDay(inputs?.rows, asOf, inputs?.today), heldTo = (o) => { const d = toldTo(o, asOf, inputs?.today); return cut && d > asOf ? asOf : d; }, lines = inputs?.rows, ofLines = (key, make) => remember(lines, `${key}|${asOf}|${dueTo}`, [lines?.length, c.files.invoices, marks], make, 12);
  // an earlier day has left out what came after it (cutAt, above). Read as of the files' own last day, an invoice dated
  // ahead (lib/last_day.js) is still a sale and still owed; what counts days or weeks up to today leaves it out by itself
  let papers = null;
  const c = { inputs: inputs ?? {}, asOf, dueTo, heldTo, files: filesOf(inputs ?? {}), papers: () => (papers ??= papersOf(lines)), orders: () => c.papers().orders };
  const memo = {};
  return { asOf, dueTo, files: c.files, pos: c.inputs.pos, rows: (name) => (memo[name] ??= FROM_LINES.has(name) ? ofLines(name, () => TABLES[name].rows(c)) : TABLES[name].rows(c)),
    /** The category the business's own file gives each item, as written there, by its code or its name: the one on its latest line that has any. */
    categories: () => (memo[" categories"] ??= (() => { const by = new Map(); for (const r of c.inputs.rows ?? []) { const k = r.category && fold(r.code ?? r.what); if (k && !(by.get(k)?.when > r.when)) by.set(k, { when: r.when, said: r.category }); } return new Map([...by].map(([k, x]) => [k, x.said])); })()),
    /** What a sum of a table takes in beside its rows: the credit notes under orders, the returned lines under invoice_lines. None for another table. */
    back: (name) => (TABLES[name].back ? memo[`${name} back`] ??= ofLines(`${name} back`, () => TABLES[name].back(c)) : []) };
}

// what the business no longer says of itself is read by a list kept from before, and listed to nobody
for (const [name, def] of Object.entries(TABLES)) offFields(def.fields, name);

/** Each table: what it is, its fields, its rows and date range; and which files would fill the empty ones. */
export function describeModel(inputs, asOf = asOfOf(inputs)) {
  const t = tablesOf(inputs, asOf);
  const tables = Object.entries(TABLES).map(([name, def]) => {
    const rows = t.rows(name);
    const dates = def.date ? rows.map((r) => r[def.date]).filter(Boolean).sort() : [];
    return {
      table: name, means: def.means, rows: rows.length, ...(dates.length ? { first: dates[0], last: dates.at(-1) } : {}),
      fields: Object.entries(def.fields).map(([field, f]) => ({ field, type: f.type, ...(f.unit ? { unit: f.unit } : {}), means: f.means })),
      ...(def.estimates ? { estimates: def.estimates } : {}),
      ...(rows.length || (def.none && t.rows("invoice_lines").length) ? {} : { needs: NEEDS[def.from] }),
    };
  });
  return { as_of: asOf, files: t.files, tables, missing: tables.filter((x) => x.needs).map((x) => ({ table: x.table, needs: x.needs })) };
}

// ── queries ──
export const OPS = ["=", "!=", ">", ">=", "<", "<=", "contains", "starts_with", "is_empty", "not_empty"];
export const AGGS = ["count", "sum", "avg", "median", "min", "max"];
const OP_SAID = { "=": "is", "!=": "is not", ">": "over", ">=": "at least", "<": "under", "<=": "at most", contains: "contains", starts_with: "starts with", is_empty: "is empty", not_empty: "is not empty" };
const AGG_SAID = { count: "the count", sum: "the sum of", avg: "the average", median: "the median", min: "the least", max: "the most" };
const AGO = /^(\d{1,4}) days? ago$/i;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export const measureName = (m) => (m.op === "count" ? "count" : `${m.op}_${m.field}`);

/** A column's unit in a query's answer: a field's own, or the field a measure sums ("count" has none). */
export function columnUnit(q, col) {
  const fields = TABLES[q.table]?.fields ?? {};
  if (fields[col]) return fields[col].unit ?? null;
  const m = q.measures.find((x) => measureName(x) === col);
  return m && m.op !== "count" ? fields[m.field]?.unit ?? null : null;
}
/** Whether a column of a query's answer holds numbers (a line can be drawn on it). */
export function numberColumn(q, col) {
  const fields = TABLES[q.table]?.fields ?? {};
  if (fields[col]) return fields[col].type === N && (!q.group_by.length && !q.measures.length);
  const m = q.measures.find((x) => measureName(x) === col);
  return Boolean(m) && (m.op === "count" || fields[m.field]?.type === N);
}
const groupParts = (g) => { const [field, by] = String(g).split(":"); return { field, by: by ?? null }; };

/**
 * A query as an assistant sent it, checked against the tables: { query } (tidied) or { say } naming each thing to fix
 * and what is there instead. maxWhere caps the conditions (a kept list takes fewer: lib/own.js). kept: a list a business had on already, which may still
 * read what is listed to nobody now (lib/off_screen.js).
 */
export function checkQuery(raw, { maxWhere = 10, kept = false } = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { say: "A query is an object: { table, where, group_by, measures, sort, fields, limit }." };
  const def = TABLES[raw.table];
  if (!def) return { say: `table is one of ${Object.keys(TABLES).join(", ")}. describe lists each with its fields.` };
  const fields = def.fields;
  const names = Object.keys(fields);
  const problems = [];
  const fieldOk = (f, where) => { if (!fields[f] || (!kept && !names.includes(f))) { problems.push(`${where}: ${JSON.stringify(f)} is not a field of ${raw.table} (its fields: ${names.join(", ")})`); return false; } return true; };

  const where = [];
  const conds = Array.isArray(raw.where) ? raw.where : raw.where == null ? [] : null;
  if (!conds) problems.push("where is a list of conditions");
  else if (conds.length > maxWhere) problems.push(`where takes at most ${maxWhere} conditions`);
  else conds.forEach((w, i) => {
    const at = `where[${i}]`;
    if (!w || typeof w !== "object") { problems.push(`${at}: a condition is { field, op, value }`); return; }
    if (!fieldOk(w.field, at)) return;
    const f = fields[w.field];
    if (!OPS.includes(w.op)) { problems.push(`${at}.op: one of ${OPS.join(", ")}`); return; }
    if (w.op === "is_empty" || w.op === "not_empty") { where.push({ field: w.field, op: w.op }); return; }
    if ((w.op === "contains" || w.op === "starts_with") && f.type !== T) { problems.push(`${at}: ${w.op} takes a text field; ${w.field} is a ${f.type}`); return; }
    if ([">", ">=", "<", "<="].includes(w.op) && (f.type === T || f.type === Y)) { problems.push(`${at}: ${w.op} takes a number or a date; ${w.field} is ${f.type === Y ? "yes/no" : "text"}`); return; }
    let v = w.value;
    if (f.type === N) { v = typeof v === "string" && v.trim() !== "" ? Number(v) : v; if (typeof v !== "number" || !Number.isFinite(v)) { problems.push(`${at}.value: a number, for ${w.field} (${f.unit ?? "a number"})`); return; } }
    else if (f.type === D) { if (typeof v !== "string" || !(ISO.test(v) || AGO.test(v.trim()) || v === "as_of")) { problems.push(`${at}.value: a date as YYYY-MM-DD, "as_of" (the last day in your files) or "N days ago" (from that day)`); return; } v = v.trim(); }
    else if (f.type === Y) { if (v === "yes" || v === "true") v = true; else if (v === "no" || v === "false") v = false; if (typeof v !== "boolean") { problems.push(`${at}.value: true or false (or "yes" or "no"), for ${w.field}`); return; } }
    else { if (typeof v === "number") v = String(v); if (typeof v !== "string" || !v.trim() || v.length > 120) { problems.push(`${at}.value: some text (up to 120 characters), for ${w.field}`); return; } }
    where.push({ field: w.field, op: w.op, value: v });
  });

  const group = [];
  const gs = Array.isArray(raw.group_by) ? raw.group_by : raw.group_by == null ? [] : null;
  if (!gs) problems.push("group_by is a list, e.g. [\"account\"] or [\"date:week\"]");
  else if (gs.length > 3) problems.push("group_by takes at most 3");
  else gs.forEach((g, i) => {
    const { field, by } = groupParts(g);
    if (!fieldOk(field, `group_by[${i}]`)) return;
    const f = fields[field];
    if (by && !(f.type === D && (by === "week" || by === "month"))) { problems.push(`group_by[${i}]: "${field}:${by}": only a date groups by week or month, as "${f.type === D ? field : "date"}:week"`); return; }
    if (f.type === N) { problems.push(`group_by[${i}]: ${field} is a number; group by a text, yes/no or date field, and sum or count the numbers in measures`); return; }
    group.push(by ? `${field}:${by}` : field);
  });

  const measures = [];
  const ms = Array.isArray(raw.measures) ? raw.measures : raw.measures == null ? [] : null;
  if (!ms) problems.push("measures is a list, e.g. [{ \"op\": \"count\" }, { \"op\": \"sum\", \"field\": \"total_usd\" }]");
  else if (ms.length > 6) problems.push("measures takes at most 6");
  else ms.forEach((m, i) => {
    const at = `measures[${i}]`;
    if (!m || !AGGS.includes(m.op)) { problems.push(`${at}.op: one of ${AGGS.join(", ")}`); return; }
    if (m.op === "count") { measures.push({ op: "count" }); return; }
    if (!fieldOk(m.field, at)) return;
    const f = fields[m.field];
    if (!(f.type === N || (f.type === D && (m.op === "min" || m.op === "max")))) { problems.push(`${at}: ${m.op} takes a number field${m.op === "min" || m.op === "max" ? " or a date" : ""}; ${m.field} is ${f.type}`); return; }
    measures.push({ op: m.op, field: m.field });
  });
  if (group.length && !measures.length) measures.push({ op: "count" });
  const grouped = group.length > 0 || measures.length > 0;

  let pick = null;
  if (raw.fields != null) {
    if (!Array.isArray(raw.fields) || raw.fields.length > 12) problems.push("fields is a list of up to 12 field names to show");
    else if (grouped) problems.push("fields picks the columns of rows that are not grouped; with group_by or measures, the columns are the groups and the measures");
    else { pick = []; raw.fields.forEach((f, i) => { if (fieldOk(f, `fields[${i}]`)) pick.push(f); }); }
  }
  const columns = grouped ? [...group, ...measures.map(measureName)] : pick ?? names;

  const sort = [];
  const ss = Array.isArray(raw.sort) ? raw.sort : raw.sort == null ? [] : null;
  if (!ss) problems.push("sort is a list of { by, dir }");
  else if (ss.length > 3) problems.push("sort takes at most 3");
  else ss.forEach((s, i) => {
    if (!s || !((grouped ? columns : names).includes(s.by) || (kept && !grouped && typeof s.by === "string" && Object.hasOwn(fields, s.by)))) { problems.push(`sort[${i}].by: one of ${(grouped ? columns : names).join(", ")}`); return; }
    if (s.dir != null && s.dir !== "asc" && s.dir !== "desc") { problems.push(`sort[${i}].dir: "asc" or "desc"`); return; }
    sort.push({ by: s.by, dir: s.dir ?? "asc" });
  });

  let limit = DEFAULT_ROWS;
  if (raw.limit != null) {
    if (!Number.isInteger(raw.limit) || raw.limit < 1 || raw.limit > MAX_ROWS) problems.push(`limit: a whole number from 1 to ${MAX_ROWS}`);
    else limit = raw.limit;
  }
  if (problems.length) return { say: `The query was not run. Fix these and send it again:\n${problems.map((p) => `- ${p}`).join("\n")}` };
  return { query: { table: raw.table, where, group_by: group, measures, sort, ...(pick ? { fields: pick } : {}), limit } };
}

const AHEAD = /^in (\d{1,4}) days?$/i;
/** The first or last day of this, the last or the next week (Monday to Sunday), month or year, so a kept list moves on with the calendar. */
export const CALENDAR = /^(start|end) of (this|last|next) (week|month|year)$/;
function calendarDay(v, asOf) {
  const [, side, which, unit] = CALENDAR.exec(v), step = { last: -1, this: 0, next: 1 }[which] + (side === "end" ? 1 : 0);
  const [y, m] = asOf.split("-").map(Number), n = dayNo(asOf);
  const first = unit === "week" ? n - ((new Date(`${asOf}T00:00:00Z`).getUTCDay() + 6) % 7) + 7 * step : dayNo(new Date(Date.UTC(unit === "year" ? y + step : y, unit === "year" ? 0 : m - 1 + step, 1)).toISOString().slice(0, 10));
  return isoOf(side === "end" ? first - 1 : first);
}
/** A date value as a day: YYYY-MM-DD, "today" or "as_of" (the files' last day), "N days ago", of a day to come "in N days", or a CALENDAR day. */
export const dayValue = (v, asOf) => (v === "as_of" || v === "today" ? asOf : CALENDAR.test(v) ? calendarDay(v, asOf) : AGO.test(v) ? isoOf(dayNo(asOf) - Number(AGO.exec(v)[1])) : AHEAD.test(v) ? isoOf(dayNo(asOf) + Number(AHEAD.exec(v)[1])) : v);

/** folded: a word folded once for the whole query, since a table says the same names on line after line. */
function matches(row, w, def, asOf, folded = fold) {
  const x = row[w.field];
  const empty = x == null || x === "";
  if (w.op === "is_empty") return empty;
  if (w.op === "not_empty") return !empty;
  if (empty) return w.op === "!=";
  const type = def.fields[w.field].type;
  if (type === T) {
    const a = folded(x), b = folded(w.value);
    // a name the owner joined to another still finds it (lib/resolve.js joinedList): an item goes by its code
    if (w.also && (w.also.includes(a) || (w.field === "item" && row.code && w.also.includes(folded(row.code))))) return w.op !== "!=";
    if (w.op === "=") return a === b;
    if (w.op === "!=") return a !== b;
    if (w.op === "contains") return a.includes(b);
    if (w.op === "starts_with") return a.startsWith(b);
    return false;
  }
  const b = type === D ? dayValue(w.value, asOf) : w.value;
  const cmp = x < b ? -1 : x > b ? 1 : 0;
  return { "=": cmp === 0, "!=": cmp !== 0, ">": cmp > 0, ">=": cmp >= 0, "<": cmp < 0, "<=": cmp <= 0 }[w.op] ?? false;
}

const sorter = (sort) => (a, b) => {
  for (const s of sort) {
    const x = a[s.by] ?? null, y = b[s.by] ?? null;
    if (x === y) continue;
    if (x == null) return 1;
    if (y == null) return -1;
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    if (c) return s.dir === "desc" ? -c : c;
  }
  return 0;
};

/** Many rows' citations as one: each file with its lines, at most MAX_CITED shown and the rest counted. */
function citeOf(rows) {
  const by = new Map();
  for (const r of rows) {
    const c = r._cite;
    if (!c) continue;
    const s = by.get(c.file) ?? by.set(c.file, new Set()).get(c.file);
    for (const l of c.lines ?? []) if (typeof l === "number") s.add(l);
  }
  const files = [...by].map(([file, set]) => { const lines = [...set].sort((a, b) => a - b); return { file, lines: lines.slice(0, MAX_CITED), ...(lines.length > MAX_CITED ? { more: lines.length - MAX_CITED } : {}) }; });
  return files.length === 1 ? files[0] : { files };
}

/** A checked query run on the owner's files. */
export function runQuery(query, inputs, asOf = asOfOf(inputs)) {
  const def = TABLES[query.table];
  const t = tablesOf(inputs, asOf);
  const folds = new Map(), folded = (s) => folds.get(s) ?? folds.set(s, fold(s)).get(s);
  const pass = (r) => query.where.every((w) => matches(r, w, def, asOf, folded)), owing = query.table === "orders" && query.where.some((w) => w.field === "open" && w.op === "=" && w.value === true);
  // a bill for a fee or freight alone is no order, and what is open holds it: it is owed like any other
  const all = [...t.rows(query.table), ...(owing ? t.back(query.table).filter((r) => r._is === "fee") : [])].filter(pass);
  const grouped = query.group_by.length > 0 || query.measures.length > 0;
  // a sum takes off what came back; a count, a day, an average or the most reads only what was bought (lib/orders.js)
  const back = query.measures.some((m) => m.op === "sum") ? t.back(query.table).filter((r) => pass(r) && !(owing && r._is === "fee")) : [];
  let rows;
  if (!grouped) {
    const cols = query.fields ?? Object.keys(def.fields);
    // put in order as they are and only what is shown made a row; by a column that is not shown, they stay as they come
    rows = [...all].sort(sorter(query.sort.filter((s) => cols.includes(s.by)))).slice(0, query.limit).map((r) => ({ ...Object.fromEntries(cols.map((k) => [k, r[k] ?? null])), _r: r }));
  } else {
    const groups = new Map();
    for (const [r, into] of [...all.map((r) => [r, "members"]), ...back.map((r) => [r, "back"])]) {
      const keys = query.group_by.map((g) => { const { field, by } = groupParts(g); const v = r[field]; return v == null ? null : by === "week" ? weekOf(v) : by === "month" ? monthOf(v) : v; });
      const k = JSON.stringify(keys);
      (groups.get(k) ?? groups.set(k, { keys, members: [], back: [] }).get(k))[into].push(r);
    }
    if (!query.group_by.length && !groups.size) groups.set("[]", { keys: [], members: [], back: [] });
    rows = [...groups.values()].map(({ keys, members, back }) => {
      const out = Object.fromEntries(query.group_by.map((g, i) => [g, keys[i]]));
      for (const m of query.measures) {
        const name = measureName(m);
        if (m.op === "count") { out[name] = members.length; continue; }
        const xs = (m.op === "sum" ? [...members, ...back] : members).map((r) => r[m.field]).filter((v) => v != null && v !== "");
        if (!xs.length) { out[name] = null; continue; }
        if (def.fields[m.field].type === D) { const s = [...xs].sort(); out[name] = m.op === "min" ? s[0] : s.at(-1); continue; }
        const sum = xs.reduce((a, b) => a + b, 0);
        const v = m.op === "sum" ? sum : m.op === "avg" ? sum / xs.length : m.op === "median" ? median(xs) : m.op === "min" ? xs.reduce((a, b) => Math.min(a, b)) : xs.reduce((a, b) => Math.max(a, b));
        out[name] = Math.round(v * 100) / 100;
      }
      out._members = [...members, ...back];
      return out;
    });
  }
  if (grouped && query.sort.length) rows.sort(sorter(query.sort));
  const total = grouped ? rows.length : all.length;
  const shown = rows.slice(0, query.limit).map((r) => {
    const { _r, _members, ...rest } = r;
    return { ...rest, cites: citeOf(_members ?? [_r]) };
  });
  const columns = grouped ? [...query.group_by, ...query.measures.map(measureName)] : query.fields ?? Object.keys(def.fields);
  const estimates = (def.estimates ?? []).filter((e) => columns.includes(e) || query.measures.some((m) => m.field === e));
  return { table: query.table, as_of: asOf, grouped, columns, rows: shown, total, matched: all.length, ...(estimates.length ? { estimates } : {}) };
}

const DATE_SAID = { ">": "after", ">=": "on or after", "<": "before", "<=": "on or before", "=": "on", "!=": "not on" };
const valueSaid = (v, type) => (type === D || typeof v !== "string" ? String(v === true ? "yes" : v === false ? "no" : v) : `"${v}"`);
/** One measure in words: "the count", "the sum of total". */
export const aggSaid = (m, called = (f) => f) => (m.op === "count" ? "the count" : `${AGG_SAID[m.op]} ${called(m.field)}`);
/** The query in one plain sentence, e.g. "orders where account contains "joe", by date:month, with the count and the sum of total_usd". */
export function querySaid(q, name = null) {
  const called = (f) => (name ? name(String(f).replace(/:/, " by ")) : f);
  const fields = TABLES[q.table]?.fields ?? {};
  const where = q.where.map((w) => {
    const type = fields[w.field]?.type;
    if (name && typeof w.value === "boolean" && ["=", "!="].includes(w.op)) return `${w.value === (w.op === "=") ? "" : "not "}${called(w.field)}`;
    const op = type === D ? DATE_SAID[w.op] ?? OP_SAID[w.op] : OP_SAID[w.op];
    return `${called(w.field)} ${op}${w.value === undefined ? "" : ` ${valueSaid(w.value, type)}`}`;
  });
  const meas = q.measures.map((m) => aggSaid(m, called));
  const sort = q.sort.map((s) => `${called(s.by)} ${s.dir === "desc" ? "highest" : "lowest"} first`);
  return [
    q.table.replace(/_/g, " "),
    where.length ? `where ${where.join(" and ")}` : "",
    q.group_by.length ? `by ${q.group_by.map(called).join(" and ")}` : "",
    meas.length ? `with ${meas.join(" and ")}` : "",
    sort.length ? `${sort.join(", then ")}` : "",
  ].filter(Boolean).join(", ");
}
