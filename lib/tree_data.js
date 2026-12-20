/**
 * What the Tapestry draws, read from the client's own files (docs/history/SPEC.md section 10.2). Every
 * part of the picture comes from a row: a branch is an account in the invoices, a leaf one of its
 * orders, an acorn a kept list's reading the account was on (lib/own_proof.js BUILT), a bud a cross-sell Hubris found, a root a file or a
 * connection, a grey root a tool still charging on the bank statement, a plaque a tool taken over,
 * a stepping stone a booking. lib/tree.js draws it; this file only reads.
 *
 *   treeFrom({ rows, bills, statement, setup, calls, bookings, asOf, places }) -> tree
 *   placeAccounts(accounts, places) -> { [name]: { limb, slot } }
 *
 * An account's place is stored the first time it is seen and never recomputed (pass the stored
 * places back in); a new account takes the next free slot, at the top and the tips, so the tree
 * grows upward and an owner comes to know where each account sits.
 */
import { attack } from "./attack.js";
import { toolsOnStatement } from "./defense.js";
import { ordersOf } from "./firstrun.js";

export const PER_LIMB = 8;
export const MAX_LIMBS = 9;
const DAY = 86400000;
const dayNo = (d) => Date.parse(`${d}T00:00:00Z`) / DAY;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const MONTHS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
const SHORT = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** Two letters for a medallion: the first letters of the first two words that start with a letter. */
export const initials = (name) => String(name).split(/\s+/).filter((w) => /^\p{L}/u.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

/** Oldest first; a stored place is kept, and a new account takes the next slot after the last one used. */
export function placeAccounts(accounts, places = {}) {
  const out = { ...places };
  let next = Object.values(out).reduce((m, p) => Math.max(m, p.limb * PER_LIMB + p.slot + 1), 0);
  for (const a of [...accounts].sort((x, y) => (x.first < y.first ? -1 : x.first > y.first ? 1 : x.name.localeCompare(y.name)))) {
    if (out[a.name]) continue;
    out[a.name] = { limb: Math.floor(next / PER_LIMB), slot: next % PER_LIMB };
    next++;
  }
  return out;
}

export function treeFrom({ rows = [], bills = null, statement = null, setup = {}, calls = [], bookings = [], asOf = null, places = {}, files = {} } = {}) {
  const end = asOf ?? rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  const yearAgo = dayNo(end) - 365;
  const a = rows.length ? attack({ rows, setup, asOf: end }) : { finds: [], states: {} };
  const orders = ordersOf(rows);
  const buds = new Map(a.finds.filter((x) => x.kind === "cross_sell").map((x) => [x.who, x.product]));
  const accounts = [];
  for (const [name, os] of orders) {
    const year = os.filter((o) => dayNo(o.when) > yearAgo);
    const state = { "won back": "won_back" }[a.states[name]] ?? a.states[name] ?? "healthy";
    const gaps = os.slice(1).map((o, i) => dayNo(o.when) - dayNo(os[i].when));
    const gap = median(gaps.slice(-12)) || 30;
    const last = os[os.length - 1].when;
    // a won-back account's return: its first order after the longest quiet spell
    let back = null;
    if (state === "won_back") {
      let longest = 0;
      for (let i = 1; i < os.length; i++) { const g = dayNo(os[i].when) - dayNo(os[i - 1].when); if (g > longest) { longest = g; back = os[i].when; } }
    }
    accounts.push({
      name, initials: initials(name), first: os[0].when, last, gap,
      yearCents: year.reduce((s, o) => s + o.cents, 0),
      orders: year.map((o) => ({ when: o.when, cents: o.cents })),
      ordered30: os.some((o) => dayNo(end) - dayNo(o.when) <= 30),
      state,
      // the orders a slipping account should have placed since its last one
      missed: state === "slipping" ? Math.max(1, Math.floor((dayNo(end) - dayNo(last)) / gap) - 1) : 0,
      back,
      calls: calls.filter((c) => c.account === name).map((c) => ({ sealed: c.sealed, status: c.outcome, list: c.list ?? null, made: c.made_usd ?? 0 })),
      bud: buds.get(name) ?? null,
    });
  }
  const tools = setup.tools ?? [];
  const charging = statement && tools.length ? toolsOnStatement(statement, tools.filter((t) => !t.taken_over), end).finds.map((x) => x.who) : [];
  const said = (d) => `${SHORT[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
  const roots = [];
  if (rows.length) roots.push({ key: "invoices", label: "INVOICE EXPORT", money: false, file: files.invoices ?? null });
  if (bills?.length) roots.push({ key: "bills", label: "SUPPLIER BILLS", money: false, file: files.bills ?? null });
  if (statement?.length) roots.push({ key: "bank", label: "BANK STATEMENT", money: true, file: files.statement ?? null });
  for (const c of setup.connections ?? []) {
    if (c.kind === "ordering_page") roots.push({ key: "ordering_page", label: "ORDERING PAGE", money: true, since: c.since });
    if (c.kind === "llm") roots.push({ key: "llm", label: "CHATGPT OR CLAUDE", money: false, since: c.since });
  }
  for (const t of tools.filter((x) => x.taken_over)) {
    roots.push({ key: `tool:${t.name}`, label: t.name.toUpperCase(), money: false, plaque: { name: t.name.toUpperCase(), on: said(t.taken_over), monthly: t.monthly_usd } });
  }
  const grey = tools.filter((t) => !t.taken_over && charging.includes(t.name)).map((t) => ({ key: `tool:${t.name}`, label: `${t.name.toUpperCase()} · $${t.monthly_usd}/MO`, monthly: t.monthly_usd }));
  const first = rows.reduce((m, r) => (!m || r.when < m ? r.when : m), "");
  return {
    business: setup.business ?? "",
    span: first ? `FILES FROM ${MONTHS[+first.slice(5, 7) - 1]} ${first.slice(0, 4)}` : "",
    asOf: end,
    label: setup.label ?? null,
    accounts,
    places: placeAccounts(accounts, places),
    roots,
    grey,
    stones: bookings.filter((b) => b.date >= end).sort((x, y) => (x.date + (x.time ?? "") < y.date + (y.time ?? "") ? -1 : 1)).map((b) => ({ date: b.date, account: b.account })),
    paused: Boolean(setup.paused),
  };
}
