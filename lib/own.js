/**
 * Your own (docs/build/OWN.md, task 18): what an owner asks Hubris to keep an eye on, in their own words, built on
 * top of what every business gets. Hagen, 2026-12-12: "We allow them to create whatever they need atop of our
 * template, so it can be perfect for their business." The owner says it to their own Claude or ChatGPT with
 * Hubricon connected; their assistant turns the words into one of these, reads it back, and saves it through the
 * connector (lib/mcp/own.js). It shows on the owner's Today on the days they chose (lib/owner_page.js ownCard).
 *
 * Maths for money, words for words (SPEC section 3): the assistant only picks the pieces; every figure is worked out
 * here, the same way every time, from the owner's own invoices, stock count and supplier bills. Nothing here sends,
 * seals, charges or changes an account. Pure: no clock, no storage, no network.
 *
 *   MEASURES                    what can be watched: each one's subject (an account or an item), its unit, and how
 *                               the watch is said
 *   readOwn(raw, { rows })      a watch as an assistant sent it, checked and with its item and accounts matched to the
 *                               invoices: { own } or { say } (what to fix, in plain words)
 *   ownSaid(o)                  the watch in one plain sentence: "Every Monday: accounts that buy Fryer oil and have had
 *                               none of it in over 14 days."
 *   ownResult(o, inputs, asOf)  what it shows today: { rows: [{ who, value, says, lines }], total, needs }
 *   dueOn(o, iso)               whether it shows on that day
 *   ownView(list, inputs, asOf) Today's card: the watches due that day, each with its result; the others named
 *   MAX_OWN, MAX_SHOWN          at most 12 watches a business; at most 10 rows each
 */
import { productSales, stock } from "./stock.js";

export const MAX_OWN = 12;
export const MAX_SHOWN = 10;
const DAY = 86400000;
const dayNo = (iso) => Math.floor(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY);
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDay = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
export const WEEKDAYS = [null, "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const isoWeekday = (iso) => ((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;

// ── the owner's orders, by account: one order an invoice (or a day, where the export has no invoice numbers) ──
function ordersBy(rows, asOf) {
  const by = new Map();
  for (const r of rows) {
    if (!r.who || !r.when || r.when > asOf) continue;
    const a = by.get(r.who) ?? new Map();
    const key = r.invoice ? `i:${r.invoice}` : `d:${r.when}`;
    const o = a.get(key) ?? { when: r.when, cents: 0, lines: [], due: r.due ?? null, paid: r.paid ?? null };
    o.cents += r.cents ?? 0;
    o.lines.push(r.line);
    if (r.when < o.when) o.when = r.when;
    a.set(key, o);
    by.set(r.who, a);
  }
  return new Map([...by].map(([who, a]) => [who, [...a.values()].sort((x, y) => (x.when < y.when ? -1 : 1))]));
}
const lastLines = (orders, n = 3) => orders.slice(-n).flatMap((o) => o.lines);

/**
 * What can be watched. Each: of (an account or an item), unit, needs (an item named, or a stock count), said(op, n,
 * o) the watch in words, and rows(inputs, asOf, o) each subject's value with one sentence and the lines it rests on.
 * op is "over" (the value above n) or "under" (below n).
 */
export const MEASURES = {
  days_since_order: {
    of: "account", unit: "days",
    said: (op, n) => (op === "over" ? `accounts with no order in over ${plural(n, "day")}` : `accounts that ordered in the last ${plural(n, "day")}`),
    rows: ({ rows }, asOf) => [...ordersBy(rows, asOf)].map(([who, os]) => {
      const last = os.at(-1), v = dayNo(asOf) - dayNo(last.when);
      return { who, value: v, says: `Last order ${v === 0 ? "today" : `${plural(v, "day")} ago`}, on ${shortDay(last.when)}, ${usd(last.cents)}.`, lines: last.lines };
    }),
  },
  days_past_usual: {
    of: "account", unit: "days", signed: true,
    said: (op, n) => (op === "over" ? `accounts more than ${plural(n, "day")} past their own usual gap between orders` : `accounts within ${plural(n, "day")} of their usual gap between orders`),
    rows: ({ rows }, asOf) => [...ordersBy(rows, asOf)].filter(([, os]) => os.length >= 4).map(([who, os]) => {
      const gaps = os.slice(-9).map((o, i, a) => (i ? dayNo(o.when) - dayNo(a[i - 1].when) : null)).filter((g) => g != null);
      const usual = Math.round(median(gaps)), since = dayNo(asOf) - dayNo(os.at(-1).when), v = since - usual;
      return { who, value: v, says: `Usually orders every ${plural(usual, "day")}. Last order ${plural(since, "day")} ago${v > 0 ? `, ${plural(v, "day")} past that` : ""}.`, lines: lastLines(os) };
    }),
  },
  spend_change_pct: {
    of: "account", unit: "%",
    said: (op, n) => (n < 0 && op === "under" ? `accounts spending ${-n}% or more below their usual 4 weeks` : op === "over" ? `accounts spending more than ${n}% above their usual 4 weeks` : `accounts spending below ${n}% of their usual change`),
    rows: ({ rows }, asOf) => [...ordersBy(rows, asOf)].map(([who, os]) => {
      const end = dayNo(asOf);
      const recent = os.filter((o) => end - dayNo(o.when) < 28), before = os.filter((o) => end - dayNo(o.when) >= 28 && end - dayNo(o.when) < 112);
      const base = before.reduce((s, o) => s + o.cents, 0) / 3, now = recent.reduce((s, o) => s + o.cents, 0);
      if (before.length < 2 || base <= 0) return null;
      const v = Math.round(((now - base) / base) * 100);
      return { who, value: v, says: `${usd(now)} in the last 4 weeks, against about ${usd(base)} in a usual 4 weeks before (${v > 0 ? "+" : ""}${v}%).`, lines: [...recent, ...before.slice(-2)].flatMap((o) => o.lines) };
    }).filter(Boolean),
  },
  days_to_pay: {
    of: "account", unit: "days",
    said: (op, n) => (op === "over" ? `accounts that take over ${plural(n, "day")} to pay` : `accounts that pay inside ${plural(n, "day")}`),
    rows: ({ rows }, asOf) => [...ordersBy(rows, asOf)].map(([who, os]) => {
      const paid = os.filter((o) => o.paid && o.paid >= o.when && o.paid <= asOf).slice(-6);
      if (paid.length < 3) return null;
      const v = Math.round(median(paid.map((o) => dayNo(o.paid) - dayNo(o.when))));
      const terms = median(paid.filter((o) => o.due).map((o) => dayNo(o.due) - dayNo(o.when)));
      return { who, value: v, says: `Pays in about ${plural(v, "day")}${terms != null ? ` on ${Math.round(terms)}-day terms` : ""}, over its last ${paid.length} paid invoices.`, lines: paid.flatMap((o) => o.lines) };
    }).filter(Boolean),
  },
  last_order_usd: {
    of: "account", unit: "$",
    said: (op, n) => (op === "over" ? `accounts whose last order was over $${n.toLocaleString("en-US")}` : `accounts whose last order was under $${n.toLocaleString("en-US")}`),
    rows: ({ rows }, asOf) => [...ordersBy(rows, asOf)].map(([who, os]) => {
      const last = os.at(-1);
      return { who, value: Math.round(last.cents / 100), says: `Last order ${usd(last.cents)}, on ${shortDay(last.when)}.`, lines: last.lines };
    }),
  },
  days_since_item: {
    of: "account", unit: "days", needs: "item",
    // "Fryer oil, 35 lb jug," closes its own comma, so the sentence reads on past it
    said: (op, n, o) => { const it = `${o.item.what}${o.item.what.includes(",") ? "," : ""}`; return op === "over" ? `accounts that buy ${it} with none of it in over ${plural(n, "day")}` : `accounts that bought ${it} in the last ${plural(n, "day")}`; },
    rows: ({ rows }, asOf, o) => {
      const by = new Map();
      for (const r of rows) {
        if (!r.who || !r.when || r.when > asOf || (r.code ?? r.what) !== o.item.code) continue;
        const x = by.get(r.who) ?? { days: new Set(), last: r.when, lines: [] };
        x.days.add(r.when);
        if (r.when >= x.last) { x.last = r.when; x.lines.push(r.line); }
        by.set(r.who, x);
      }
      return [...by].filter(([, x]) => x.days.size >= 3).map(([who, x]) => {
        const v = dayNo(asOf) - dayNo(x.last);
        return { who, value: v, says: `Last bought it ${v === 0 ? "today" : `${plural(v, "day")} ago`}, on ${shortDay(x.last)}. ${plural(x.days.size, "order")} of it in your invoices.`, lines: x.lines.slice(-3) };
      });
    },
  },
  item_pace_change_pct: {
    of: "item", unit: "%",
    said: (op, n) => (n < 0 && op === "under" ? `items selling ${-n}% or more slower than before` : op === "over" ? `items selling more than ${n}% faster than before` : `items whose pace changed by under ${n}%`),
    rows: ({ rows }, asOf) => productSales(rows, { asOf }).filter((p) => p.beforePerWeek > 0).map((p) => {
      const v = Math.round(((p.recentPerWeek - p.beforePerWeek) / p.beforePerWeek) * 100);
      const each = (n) => (p.unit === "units" ? `${Math.round(n).toLocaleString("en-US")} a week` : `${usd(n * 100)} a week`);
      return { who: p.what, value: v, says: `${each(p.recentPerWeek)} lately, against ${each(p.beforePerWeek)} before (${v > 0 ? "+" : ""}${v}%).`, lines: p.lines.slice(-3) };
    }),
  },
  days_of_stock: {
    of: "item", unit: "days", needs: "count",
    said: (op, n) => (op === "under" ? `items that run out within ${plural(n, "day")} at their pace` : `items with over ${plural(n, "day")} on hand at their pace`),
    rows: (inputs, asOf) => stock({ rows: inputs.rows, bills: inputs.bills, sheet: inputs.sheet, pos: inputs.pos, asOf }).products
      .filter((p) => p.coverDays != null).map((p) => {
        const v = Math.round(p.coverDays);
        return { who: p.what, value: v, says: `About ${plural(Math.round(p.onHand), "unit")} on hand: ${plural(v, "day")} at its pace${p.supplier ? `, from ${p.supplier}` : ""}.`, lines: p.lines.slice(-3) };
      }),
  },
};

const tidy = (s, max) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");
const fold = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** The item a word names, from the invoices: one item, or the items it could be, or none. */
export function itemNamed(word, rows) {
  const want = fold(word);
  if (!want) return { say: "Name the item as the invoices write it, or its code." };
  const items = new Map();
  for (const r of rows) { const code = r.code ?? r.what; if (code && !items.has(code)) items.set(code, { code, what: r.what ?? code }); }
  const all = [...items.values()];
  const exact = all.filter((i) => fold(i.code) === want || fold(i.what) === want);
  const hits = exact.length ? exact : all.filter((i) => want.split(" ").every((w) => ` ${fold(i.what)} `.includes(` ${w}`) || fold(i.code) === w));
  if (hits.length === 1) return { item: hits[0] };
  if (!hits.length) return { say: `No item on the invoices matches "${tidy(word, 60)}". Name it as the invoices write it, or its code.` };
  return { say: `"${tidy(word, 60)}" could be ${hits.slice(0, 6).map((i) => `${i.what} (${i.code})`).join(", ")}${hits.length > 6 ? `, and ${hits.length - 6} more` : ""}. Ask the owner which one.` };
}

/** The accounts named, each matched to one account on the invoices. */
function accountsNamed(list, rows) {
  const names = [...new Set(rows.map((r) => r.who).filter(Boolean))];
  const out = [];
  for (const w of list) {
    const want = fold(w);
    const exact = names.filter((n) => fold(n) === want);
    const hits = exact.length ? exact : names.filter((n) => fold(n).includes(want));
    if (hits.length !== 1) return { say: hits.length ? `"${tidy(w, 60)}" could be ${hits.slice(0, 5).join(", ")}. Ask the owner which one.` : `No account on the invoices matches "${tidy(w, 60)}".` };
    out.push(hits[0]);
  }
  return { accounts: [...new Set(out)] };
}

/**
 * A watch as an assistant sent it: { name, asked, measure, op, value, item?, accounts?, every }. Checked, with its item
 * and accounts matched to the invoices; { say } names the one thing to fix.
 */
export function readOwn(raw = {}, { rows = [] } = {}) {
  const name = tidy(raw.name, 60), asked = tidy(raw.asked, 300);
  const m = MEASURES[raw.measure];
  if (!name) return { say: "Give it a short name the owner will know it by, e.g. \"Fryer oil watch\"." };
  if (!asked) return { say: "Give the owner's own words for what they asked, as they said them." };
  if (!m) return { say: `measure is one of ${Object.keys(MEASURES).join(", ")}.` };
  if (raw.op !== "over" && raw.op !== "under") return { say: "op is \"over\" or \"under\"." };
  const value = Number(raw.value);
  if (!Number.isFinite(value) || Math.abs(value) > 1e7) return { say: "value is the number the watch compares against." };
  if (m.unit === "days" && (value < (m.signed ? -730 : 0) || value > 730 || !Number.isInteger(value))) return { say: `A number of days is a whole number from ${m.signed ? -730 : 0} to 730.` };
  const named = WEEKDAYS.findIndex((d) => d && typeof raw.every === "string" && d.toLowerCase() === raw.every.trim().toLowerCase());
  const every = raw.every == null || raw.every === "day" ? "day" : named > 0 ? named : Number(raw.every);
  if (every !== "day" && !(Number.isInteger(every) && every >= 1 && every <= 7)) return { say: "every is \"day\" (each morning) or one weekday, e.g. \"monday\"." };
  const own = { name, asked, measure: raw.measure, op: raw.op, value, every };
  if (m.needs === "item") {
    if (!raw.item) return { say: `${raw.measure} watches one item: give item, as the invoices name it.` };
    const it = itemNamed(raw.item, rows);
    if (it.say) return { say: it.say };
    own.item = it.item;
  }
  const list = Array.isArray(raw.accounts) ? raw.accounts.map((a) => tidy(a, 120)).filter(Boolean).slice(0, 20) : [];
  if (list.length) {
    if (m.of !== "account") return { say: `${raw.measure} watches items, so it takes no accounts.` };
    const a = accountsNamed(list, rows);
    if (a.say) return { say: a.say };
    own.accounts = a.accounts;
  }
  return { own };
}

const whenSaid = (every) => (every === "day" ? "Every morning" : `Every ${WEEKDAYS[every]}`);
/** The watch in one plain sentence. */
export function ownSaid(o) {
  const m = MEASURES[o.measure];
  const what = m.said(o.op, o.value, o);
  const only = o.accounts?.length ? ` Only ${o.accounts.length <= 3 ? o.accounts.join(", ").replace(/, ([^,]*)$/, " and $1") : `these ${o.accounts.length} accounts`}.` : "";
  return `${whenSaid(o.every)}: ${what}.${only}`;
}

export const dueOn = (o, iso) => o.every === "day" || isoWeekday(iso) === o.every;

/** What a watch shows today, from the owner's own files: the rows past its line, the furthest first. */
export function ownResult(o, inputs, asOf) {
  const m = MEASURES[o.measure];
  if (!m || !asOf) return { rows: [], total: 0, needs: null };
  if (m.needs === "count" && !inputs.sheet?.length) return { rows: [], total: 0, needs: "a stock count" };
  let rows = m.rows(inputs, asOf, o);
  if (o.accounts?.length) rows = rows.filter((r) => o.accounts.includes(r.who));
  rows = rows.filter((r) => (o.op === "over" ? r.value > o.value : r.value < o.value))
    .sort((a, b) => (o.op === "over" ? b.value - a.value : a.value - b.value) || a.who.localeCompare(b.who));
  return { rows: rows.slice(0, MAX_SHOWN), total: rows.length, needs: null };
}

/** Today's card: the watches due on the day the files reach, each with what it shows; the rest named with their day. */
export function ownView(list, inputs, asOf, { today = asOf } = {}) {
  const own = Array.isArray(list) ? list.filter((o) => MEASURES[o?.measure]) : [];
  if (!own.length || !inputs) return null;
  const due = own.filter((o) => dueOn(o, today)).map((o) => ({ name: o.name, asked: o.asked, said: ownSaid(o), ...ownResult(o, inputs, asOf) }));
  const later = own.filter((o) => !dueOn(o, today)).map((o) => ({ name: o.name, when: whenSaid(o.every) }));
  return { due, later, from: `From your own invoices, to ${shortDay(asOf)}.` };
}
