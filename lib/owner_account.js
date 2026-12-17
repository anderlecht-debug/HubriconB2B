/**
 * The Accounts (docs/history/SPEC.md section 10.4, task 7d): one account's page, the tree zoomed in on
 * its branch. A pure function of the client's own files, calls and Record; it reads no clock but the
 * `now` handed in, and only this client's rows.
 *
 *   accountView({ name, inputs, calls, record, tree, owner, now }) -> {
 *     name, state, branch: { start, end, orders, expected, calls, bud, months },
 *     see,        two or three sentences from Hubris about this account
 *     facts,      label and figure: yearly value (the blue), usual gap, usual order, margin after
 *                 freight, days to pay against terms, the date its prices last changed
 *     share,      the prepared message in full, and the share button's two doors (lib/outreach.js)
 *     contact,    the phone and email on file
 *     coming      any planned move for this account, with "Stop this" (lib/owner_calls.js)
 *   } or null for a name that is not one of this client's accounts.
 */
import { ordersOf } from "./firstrun.js";
import { costsFrom } from "./defense.js";
import { messageFor, shareLinks } from "./outreach.js";
import { coming } from "./owner_calls.js";

const DAY = 86400000;
const dayNo = (d) => Math.floor(Date.parse(`${String(d).slice(0, 10)}T00:00:00Z`) / DAY);
const isoOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const said = (iso) => `${SHORT[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };

/** The note shared with an account that has no call open: a friendly check-in, one ask, nothing claimed. */
export function checkIn({ business, owner } = {}) {
  const sign = [String(owner ?? "").trim().split(/\s+/)[0], business].filter(Boolean).join(", ");
  return `Hi, it's ${sign}. Anything you need on your next order? Reply here and I'll set it up.`;
}

/** The orders Hubris expected and did not see: each usual gap after the last order, up to today. */
export function expectedOrders(acc, asOf, max = 6) {
  if (!acc.gap || !["slipping", "lost"].includes(acc.state)) return [];
  const out = [];
  for (let k = 1; out.length < max; k++) {
    const d = dayNo(acc.last) + Math.round(acc.gap * k);
    if (d > dayNo(asOf)) break;
    out.push(isoOf(d));
  }
  return out;
}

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

export function accountView({ name, inputs, calls = [], record = null, tree, owner = {}, now = new Date() }) {
  const acc = tree?.accounts?.find((a) => a.name === name);
  if (!acc || !inputs) return null;
  const rows = (inputs.rows ?? []).filter((r) => r.who === name);
  const setup = inputs.setup ?? owner.setup ?? {};
  const asOf = tree.asOf;
  const os = ordersOf(rows).get(name) ?? [];
  const lines = new Map();
  for (const r of rows) lines.set(r.line, r);

  // the branch: every order with its items, the orders expected and missed, the calls sealed
  const orders = os.map((o) => ({
    when: o.when, cents: o.cents, money: usd(o.cents), said: said(o.when),
    items: o.lines.map((l) => lines.get(l)).filter(Boolean).map((r) => ({ what: r.what, qty: r.qty ?? null, money: usd(r.cents) })),
  }));
  const expected = expectedOrders(acc, asOf).map((d) => ({ when: d, said: said(d) }));
  const mine = calls.filter((c) => (c.evidence?.account ?? c.find?.who) === name);
  const sealedCalls = mine.filter((c) => c.state !== "stopped").map((c) => ({
    id: c.id, sealed: c.issued_at.slice(0, 10), move: c.action_text,
    status: c.state === "landed" || c.state === "missed" ? c.state : null,
    fingerprint: record?.entries?.find((e) => e.entry_key === `called:${c.id}`)?.leaf ?? null,
  }));
  const start = orders[0]?.when ?? asOf;

  // what Hubris sees
  const late = acc.state === "slipping" ? dayNo(asOf) - dayNo(acc.last) - acc.gap : 0;
  const quiet = dayNo(asOf) - dayNo(acc.last);
  const last3 = orders.slice(-3).map((o) => o.cents);
  const shrank = last3.length === 3 && last3[0] > last3[1] && last3[1] > last3[2] && last3[2] <= last3[0] * 0.9;
  const grew = last3.length === 3 && last3[0] < last3[1] && last3[1] < last3[2] && last3[2] >= last3[0] * 1.1;
  const trend = shrank ? `its last three orders shrank from ${usd(last3[0])} to ${usd(last3[2])}` : grew ? `its last three orders grew from ${usd(last3[0])} to ${usd(last3[2])}` : null;
  const see = [];
  if (acc.gap) see.push(`${name} orders every ${acc.gap} days.`);
  if (acc.state === "slipping") see.push(`It is ${late} day${late === 1 ? "" : "s"} late${trend ? `, and ${trend}` : ""}.`);
  else if (acc.state === "lost") see.push(`Nothing since ${said(acc.last)}, ${quiet} days.${trend ? ` Before that, ${trend}.` : ""}`);
  else if (acc.state === "won_back") see.push(`It came back on ${said(acc.back ?? acc.last)} after a quiet spell.${trend ? ` Since then ${trend}.` : ""}`);
  else see.push(`Its last order came on ${said(acc.last)}, on rhythm.${trend ? ` ${trend[0].toUpperCase()}${trend.slice(1)}.` : ""}`);
  const open = mine.find((c) => ["coming_up", "needs_yes", "out"].includes(c.state));
  // "A reorder reminder…" reads on inside a sentence as "a reorder reminder…"; a name keeps its capital
  const lower = (s) => (/^[A-Z][a-z ]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
  if (open) see.push(open.state === "out" ? `It went out: ${lower(open.action_text)}` : `Coming up: ${lower(open.action_text)}`);

  // the facts
  const year = os.filter((o) => dayNo(asOf) - dayNo(o.when) < 365);
  const facts = [{ key: "year", label: "YEARLY VALUE", figure: usd(acc.yearCents), money: true }];
  if (acc.gap) facts.push({ key: "gap", label: "USUAL GAP", figure: `${acc.gap} days` });
  if (year.length) facts.push({ key: "size", label: "USUAL ORDER", figure: usd(median(year.map((o) => o.cents))) });
  const cost = inputs.bills ? costsFrom(inputs.bills) : null;
  const a = (setup.accounts ?? []).find((x) => x.name === name) ?? {};
  const perMinute = setup.delivery?.cost_per_drive_minute_usd;
  if (cost && year.length) {
    const margin = (o) => o.lines.map((l) => lines.get(l)).reduce((s, r) => {
      const c = r?.qty && r.unitCents != null && r.code ? cost(r.code, r.when) : null;
      return s + (c == null ? 0 : r.qty * (r.unitCents - c));
    }, 0);
    const known = year.filter((o) => o.lines.some((l) => { const r = lines.get(l); return r?.code && cost(r.code, r.when) != null; }));
    if (known.length) {
      const drive = a.drive_minutes && perMinute ? Math.round(a.drive_minutes * (setup.delivery.round_trip ? 2 : 1) * perMinute * 100) : 0;
      const m = median(known.map((o) => margin(o) - drive));
      facts.push({ key: "margin", label: drive ? "MARGIN AFTER FREIGHT" : "MARGIN", figure: `${m < 0 ? "−" : ""}${usd(Math.abs(m))} an order` });
    }
  }
  const paidDays = os.filter((o) => o.paid).slice(-6).map((o) => dayNo(o.paid) - dayNo(o.when));
  if (paidDays.length) {
    const terms = a.terms_days ?? median(os.filter((o) => o.due).map((o) => dayNo(o.due) - dayNo(o.when)));
    facts.push({ key: "pay", label: "DAYS TO PAY", figure: `${Math.round(median(paidDays))} days${terms ? `, terms ${terms}` : ""}` });
  }
  const byCode = new Map();
  for (const r of rows) if (r.code && r.unitCents != null) byCode.set(r.code, [...(byCode.get(r.code) ?? []), r]);
  let changed = null;
  for (const rs of byCode.values()) {
    rs.sort((x, y) => (x.when < y.when ? -1 : 1));
    for (let i = 1; i < rs.length; i++) if (rs[i].unitCents !== rs[i - 1].unitCents && (!changed || rs[i].when > changed)) changed = rs[i].when;
  }
  facts.push({ key: "price", label: "PRICES LAST CHANGED", figure: changed ? said(changed) : `Not since ${said(start)}` });

  // what the owner can do
  const shareFind = mine.filter((c) => ["coming_up", "needs_yes", "out"].includes(c.state) && ["slipping", "lapsed", "cross_sell"].includes(c.kind)).at(-1)?.find;
  const text = shareFind ? messageFor(shareFind, { business: setup.business ?? owner.business, owner: owner.name ?? setup.owner }) : checkIn({ business: setup.business ?? owner.business, owner: owner.name ?? setup.owner });
  const links = shareLinks(text, { phone: a.phone ?? null });

  return {
    name, state: acc.state, initials: acc.initials,
    branch: { start, end: asOf, orders, expected, calls: sealedCalls, bud: acc.bud ?? null, months: months(start, asOf), frayed: acc.state === "slipping" || acc.state === "lost", lost: acc.state === "lost" },
    see: see.join(" "),
    facts,
    contact: { phone: a.phone || null, email: a.email || null },
    share: { label: `Send to ${name}`, text, sms: links.sms, mail: links.mail },
    coming: coming(mine, { now, setup: inputs?.setup ?? owner.setup ?? {} }),
  };
}
