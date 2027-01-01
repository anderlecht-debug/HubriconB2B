/**
 * The Accounts (docs/history/SPEC.md section 10.4, task 7d): one account's page, the tree zoomed in on
 * its branch. A pure function of the client's own files; it reads no clock but the `now` handed in, and
 * only this client's rows.
 *
 *   accountView({ name, inputs, tree, owner, now }) -> {
 *     name, branch: { start, end, orders, months },
 *     see,        how many orders are in the files, and the last
 *     facts,      label and figure: yearly value (the blue), usual order, margin after
 *                 freight, days to pay against terms, the date its prices last changed
 *     contact,    the phone and email on file
 *   } or null for a name that is not one of this client's accounts.
 */
import { papersOf } from "./orders.js";
import { costsFrom } from "./defense.js";
import { inOnes } from "./came.js";
import { termsOf } from "./customer_list.js";
import { centsEach } from "./unit_cost.js";

const DAY = 86400000;
const dayNo = (d) => Math.floor(Date.parse(`${String(d).slice(0, 10)}T00:00:00Z`) / DAY);
const isoOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const said = (iso) => `${SHORT[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };

/** The months from the first order to today, for the ruler under the branch. */
function months(start, end) {
  const out = [];
  let y = +start.slice(0, 4), m = +start.slice(5, 7);
  while (`${y}-${String(m).padStart(2, "0")}` <= end.slice(0, 7)) {
    const iso = `${y}-${String(m).padStart(2, "0")}-01`;
    if (iso >= start) out.push({ when: iso, label: m === 1 ? String(y) : SHORT[m - 1].toUpperCase() });
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}

export function accountView({ name, inputs, tree, owner = {}, now = new Date() }) {
  const acc = tree?.accounts?.find((a) => a.name === name);
  if (!acc || !inputs) return null;
  const rows = (inputs.rows ?? []).filter((r) => r.who === name && !(r.when > tree.asOf));
  const setup = inputs.setup ?? owner.setup ?? {};
  const asOf = tree.asOf;
  const { orders: theirs, bought } = papersOf(rows), os = theirs.get(name) ?? [];
  const lines = new Map();
  for (const r of rows) lines.set(r.line, r);

  // the branch: every order with its items, and the orders expected and missed
  const orders = os.map((o) => ({
    when: o.when, cents: o.cents, money: usd(o.cents), said: said(o.when),
    items: o.lines.map((l) => lines.get(l)).filter(Boolean).map((r) => ({ what: r.what, qty: r.qty ?? null, money: usd(r.cents) })),
  }));
  const start = orders[0]?.when ?? asOf;

  // what the files say of them, and no word on whether they are late or have stopped (docs/build/GAPS.md)
  const see = `${orders.length === 1 ? "One order" : `${orders.length.toLocaleString("en-US")} orders`} in your files${orders.length ? `, the last on ${said(acc.last)}` : ""}.`;

  // the facts
  const year = os.filter((o) => dayNo(asOf) - dayNo(o.when) < 365);
  const facts = [{ key: "year", label: "Yearly value", figure: usd(acc.yearCents), money: true }];
  if (year.length) facts.push({ key: "size", label: "Usual order", figure: usd(median(year.map((o) => o.cents))) });
  const cost = inputs.bills ? costsFrom(inOnes(inputs).bills) : null;
  const a = (setup.accounts ?? []).find((x) => x.name === name) ?? {};
  const perMinute = setup.delivery?.cost_per_drive_minute_usd;
  if (cost && year.length) {
    const margin = (o) => o.lines.map((l) => lines.get(l)).reduce((s, r) => {
      const c = r?.qty && r.unitCents != null && r.code ? cost(r.code, r.when) : null;
      return s + (c == null ? 0 : r.qty * (centsEach(r) - c));
    }, 0);
    const known = year.filter((o) => o.lines.some((l) => { const r = lines.get(l); return r?.code && cost(r.code, r.when) != null; }));
    if (known.length) {
      const drive = a.drive_minutes && perMinute ? Math.round(a.drive_minutes * (setup.delivery.round_trip ? 2 : 1) * perMinute * 100) : 0;
      const m = median(known.map((o) => margin(o) - drive));
      facts.push({ key: "margin", label: drive ? "Margin after freight" : "Margin", figure: `${m < 0 ? "−" : ""}${usd(Math.abs(m))} an order` });
    }
  }
  const paidDays = os.filter((o) => o.paid && o.paid >= o.when && o.paid <= asOf).slice(-6).map((o) => dayNo(o.paid) - dayNo(o.when));
  if (paidDays.length) {
    const terms = termsOf(setup, name) ?? median(os.filter((o) => o.due).map((o) => dayNo(o.due) - dayNo(o.when)));
    facts.push({ key: "pay", label: "Days to pay", figure: `${Math.round(median(paidDays))} days${terms == null ? "" : terms ? `, terms ${terms}` : ", due on receipt"}` });
  }
  const byCode = new Map();
  for (const r of bought) if (r.code && r.unitCents != null) byCode.set(r.code, [...(byCode.get(r.code) ?? []), r]);
  let changed = null;
  for (const rs of byCode.values()) {
    rs.sort((x, y) => (x.when < y.when ? -1 : 1));
    for (let i = 1; i < rs.length; i++) if (centsEach(rs[i]) !== centsEach(rs[i - 1]) && (!changed || rs[i].when > changed)) changed = rs[i].when;
  }
  facts.push({ key: "price", label: "Prices last changed", figure: changed ? said(changed) : `Not since ${said(start)}` });

  return {
    name, initials: acc.initials,
    branch: { start, end: asOf, orders, expected: [], bud: null, months: months(start, asOf), frayed: false, lost: false },
    see,
    facts,
    contact: { phone: a.phone || null, email: a.email || null },
  };
}
