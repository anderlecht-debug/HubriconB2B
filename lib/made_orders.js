/**
 * The purchase orders made in Hubris (lib/paperwork.js keeps them in setup.paperwork.orders), laid beside the owner's own
 * purchase orders, so what is on its way is counted once and the same shortage is not ordered twice.
 *
 *   withMade(inputs)        the inputs with each line made here added to pos, in the rows lib/stock.js and lib/model.js
 *                           read: { line, paper, at, made, po, supplier, code, what, qty, ordered, since, received, lapsed? }
 *   madeOrders(setup)       the orders kept, oldest first
 *   lapsesOn(order)         the day after which one that never came is no longer relied on
 *
 * Hubris never hears that an order was sent, so what became of it is read from the files that follow:
 *   - their own purchase orders carry it (its number, or the same item from the same supplier within a week): theirs is
 *     the one counted, and ours steps aside;
 *   - the supplier bills it after the day it was made: what was billed has arrived, the oldest order first, once what was
 *     already on its way from an earlier order of theirs is taken out;
 *   - neither, twice the supplier's usual days later (at least 30): it stays on the map as not arrived, and running low
 *     stops counting on it.
 * since: a purchase order is made today, on files that end some days ago. It counts from the files' last day then, or a
 * shortage it covers would show again until the next export.
 *
 * Pure: no clock, no storage, no network.
 */
import { businessKey } from "./importer.js";
import { idKey } from "./paper.js";
import { joinedRows } from "./resolve.js";
import { lastDay } from "./last_day.js";

/** Far above an export's own line numbers and a paper's (lib/paper_rows.js), so each line stays one key. */
const LINE_BASE = 1_000_000_000;
/** An owner types an order into their own system the day they send it, or some days after. */
const TYPED_WITHIN = 7;
const LAPSE_DAYS = 30;
/** A supplier's bill for an order comes by two weeks after the goods: a later one is for something else. */
const BILLED_WITHIN = 14;

const plusDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const word = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

export const madeOrders = (setup) => (Array.isArray(setup?.paperwork?.orders) ? setup.paperwork.orders : []).filter((o) => o && Number.isInteger(o.n) && Array.isArray(o.lines) && o.lines.every((l) => l && typeof l === "object") && typeof o.supplier === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.day));
export const lapsesOn = (o) => plusDays(o.day, Math.max(LAPSE_DAYS, Math.ceil(2 * (o.lead_days ?? 0))));

/** The same item: its code where both carry one, else its name. */
const sameItem = (l, r) => (l.code && r.code ? word(l.code) === word(r.code) : word(l.what) === word(r.what) || (l.code && word(l.code) === word(r.what)));

/** Rows found by supplier and item without reading every one (a big business has 50,000 bills): those sameItem can say yes to, in the order given. */
function shelf(rows, whoOf) {
  const by = new Map(), put = (k, i) => { const l = by.get(k); if (l) l.push(i); else by.set(k, [i]); };
  rows.forEach((r, i) => { const w = whoOf(r); if (r.code) put(`${w}|c|${word(r.code)}`, i); put(`${w}|n|${word(r.what)}`, i); });
  return (who, l) => {
    const c = l.code ? word(l.code) : null, at = [c && by.get(`${who}|c|${c}`), by.get(`${who}|n|${word(l.what)}`), c && by.get(`${who}|n|${c}`)].filter(Boolean);
    return at.length < 2 ? at[0] ?? [] : [...new Set(at.flat())].sort((a, b) => a - b);
  };
}

export function withMade(inputs) {
  const orders = madeOrders(inputs?.setup).filter((o) => !o.back);
  if (!orders.length) return inputs;
  // two names the owner said are one supplier or one item are one here too
  const all = orders.flatMap((o) => o.lines.map((l, at) => ({ o, at: at + 1, l, row: { supplier: o.supplier, code: l.code ?? null, what: l.item ?? l.what } })));
  const read = joinedRows({ setup: inputs.setup, rows: inputs.rows, bills: inputs.bills ?? [], pos: [...(inputs.pos ?? []), ...all.map((x) => x.row)] });
  const theirs = read.pos.slice(0, inputs.pos?.length ?? 0);
  all.forEach((x, i) => { x.row = read.pos[theirs.length + i]; x.who = businessKey(x.row.supplier); x.left = x.l.qty; });
  const keys = new Map(), whoOf = (r) => keys.get(r.supplier) ?? keys.set(r.supplier, businessKey(r.supplier)).get(r.supplier);
  const theirsOf = shelf(theirs, whoOf);
  const numberOf = (supplier, po) => `${whoOf({ supplier })}|${idKey(po)}`, numbers = new Set();
  const typed = new Set();   // each line of theirs stands for one of ours
  // the orders told by their number first, so a line of one never stands for another order too
  const mine = new Set(all.map((x) => numberOf(x.row.supplier, x.o.po)));
  for (const p of theirs) if (p.po && mine.has(numberOf(p.supplier, p.po))) { numbers.add(numberOf(p.supplier, p.po)); typed.add(p); }
  const onFile = (x) => {
    if (numbers.has(numberOf(x.row.supplier, x.o.po))) return true;
    const hit = theirsOf(x.who, x.row).map((i) => theirs[i]).find((p) => !typed.has(p) && sameItem(x.row, p) && p.ordered >= x.o.day && p.ordered <= plusDays(x.o.day, TYPED_WITHIN));
    if (hit) typed.add(hit);
    return Boolean(hit);
  };
  const ours = all.filter((x) => !onFile(x));
  const bills = read.bills.filter((b) => !b.credit && b.qty > 0).map((b) => ({ b, who: whoOf(b), left: b.qty })).sort((x, y) => (x.b.when < y.b.when ? -1 : x.b.when > y.b.when ? 1 : 0));
  const billsOf = shelf(bills.map((x) => x.b), whoOf);
  const take = (who, row, after, want, until = "9999") => {
    let left = want, day = null;
    for (const i of billsOf(who, row)) {
      const x = bills[i];
      if (!(left > 0)) break;
      if (x.left > 0 && x.b.when > after && x.b.when <= until && sameItem(row, x.b)) { const n = Math.min(left, x.left); x.left -= n; left -= n; day = x.b.when; }
    }
    return { left, day };
  };
  // their own orders of the same items take their bills first, each from the day it was ordered
  const before = (day) => plusDays(day, -1), ordered = new Set(ours.flatMap((x) => theirsOf(x.who, x.row).filter((i) => sameItem(x.row, theirs[i]))));
  const same = theirs.filter((p, i) => ordered.has(i) && p.qty > 0 && p.received).sort((a, b) => (a.ordered < b.ordered ? -1 : a.ordered > b.ordered ? 1 : 0));
  for (const p of same) take(whoOf(p), p, before(p.ordered), p.qty, plusDays(p.received, BILLED_WITHIN));
  const end = lastDay(inputs.rows, inputs.today);
  const rows = ours.flatMap((x) => {
    const { left, day } = take(x.who, x.row, x.o.day, x.l.qty), got = x.l.qty - left;
    const row = (qty, received, k) => ({ line: LINE_BASE + x.o.n * 1000 + x.at * 2 + k, paper: `purchase order ${x.o.po}, made in Hubris`, at: x.at, made: x.o.n, po: x.o.po, supplier: x.o.supplier, code: x.l.code ?? null, what: x.l.item ?? x.l.what, qty,
      ordered: x.o.day, since: x.o.since && x.o.since < x.o.day ? x.o.since : x.o.day, received, ...(!received && lapsesOn(x.o) < end ? { lapsed: true } : {}) });
    // part of it came: what came and what is still to come are two lines
    return [...(got > 0 ? [row(got, day, 0)] : []), ...(left > 0 ? [row(left, null, 1)] : [])];
  });
  if (!rows.length) return inputs;
  return { ...inputs, pos: [...(inputs.pos ?? []), ...rows].sort((a, b) => (a.ordered < b.ordered ? -1 : a.ordered > b.ordered ? 1 : 0)) };
}
