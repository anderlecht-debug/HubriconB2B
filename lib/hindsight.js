/**
 * The hindsight test (docs/build/FDE.md, "The hindsight test", accepted from the offer architect and the red team,
 * 2026-12-13): the owner's own invoice file cut back to a day (DEFAULT_BACK days before its last day unless asked), the
 * same rules the readings run (lib/attack.js: slipping, lapsed, an item stopped) given only what the file knew that day,
 * then what the file shows after it: who stopped, who came back, who kept ordering. It shows how the rules read lapsing
 * on the owner's own history. It is hindsight, and says so: it reads who ordered again, measures no win-back, and no
 * dollar is credited or promised. No dollar figure is in it at all: counts, days and dates only.
 *
 *   hindsight(inputs, { asOf, calls, limit })  what the rules named on asOf and what each named account did after,
 *                                              the steady accounts beside them, and the summary line
 *   summaryOf(h)                               "Of the 12 accounts the rules named on Sep 1, 2026 (8 slipping, 4 lapsed),
 *                                              7 (58%) had not ordered again by Nov 30, 2026; of the 40 steady accounts,
 *                                              5 (13%) had not."
 *   kindsSaid(h)                               lapsed and slipping apart, when the rules named both
 *   afterSaid(row, end) / itemsSaid(h)         one named account's days after the cutoff, and the item line, in words
 *   demoHindsight(inputs, { back, shown })     what the demo's hindsight screen draws, worked out once on a sample
 *
 * Who counts: a regular is an account with the RULES' own minimum before the day (3 or more orders that are not credits,
 * with a gap between them, lib/firstrun.js); named is a regular the rules call slipping or lapsed that day; steady is
 * every other regular. Stopped is no order (a credit is not one) after the day, to the file's last day. A note from
 * Hubricon that went out on the account after the day is shown beside it, so a comeback after a note is never said to be
 * one with no note. Pure: no clock, no storage, no network. Nothing here sends, seals, charges or changes an account.
 */
import { attack } from "./attack.js";
import { ordersRead } from "./firstrun.js";
import { isBought } from "./orders.js";
import { asOfOf, cutAt } from "./model.js";
import { LABEL, SAYS, daySaid } from "./hindsight_words.js";

export { LABEL, SAYS, daySaid };

/** The days the file is cut back by when no day is asked for. */
export const DEFAULT_BACK = 90;
/** The fewest days after the cutoff a hindsight reads: fewer and "stopped" says little. */
export const MIN_AFTER = 14;
export const NAMED_AS = { SLIPPING_LATE: "slipping: late on its rhythm", SLIPPING_LESS: "slipping: ordering less", LAPSED: "lapsed" };

const DAY = 86400000;
const dayNo = (iso) => Math.floor(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0);
const num = (n) => n.toLocaleString("en-US");
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const accountOf = (c) => c?.evidence?.account ?? c?.find?.who ?? null;
/** A call whose note went out (lib/calls.js STATES: sealed is "called"; sent is "out", then "due", "landed" or "missed"). */
const WENT_OUT = new Set(["out", "due", "landed", "missed"]);
const issuedOn = (c) => String(c?.out_at ?? c?.issued_at ?? "").slice(0, 10);

/**
 * What the rules named on asOf, from the files cut back to it, and what each named account did after it, to the file's
 * last day. calls: Hubricon's calls (only their account and day are read). limit: the named accounts listed (the rest
 * counted in `more`); the counts always cover every one.
 */
export function hindsight(inputs, { asOf, calls = [], limit = 10 } = {}) {
  const end = asOfOf(inputs);
  const file = inputs?.files?.invoices ?? "your invoices";
  const cut = cutAt(inputs, asOf);
  const before = ordersRead(cut.rows ?? []);
  // an order has something bought on it (lib/orders.js); an account with only a credit is left out here
  const sold = (os) => os ?? [];
  const rows = (cut.rows ?? []).filter((r) => sold(before.get(r.who)).length);
  const { finds } = attack({ rows, setup: cut.setup ?? null, asOf, file });
  const later = ordersRead((inputs?.rows ?? []).filter((r) => r.when && String(r.when).slice(0, 10) > asOf && String(r.when).slice(0, 10) <= end));

  const named = new Map();
  for (const f of finds) if ((f.kind === "slipping" || f.kind === "lapsed") && !named.has(f.who)) named.set(f.who, f);
  const regulars = [...before].filter(([, os]) => {
    const s = sold(os);
    return s.length >= 3 && median(s.slice(1).map((o, i) => dayNo(o.when) - dayNo(s[i].when))) > 0;
  }).map(([who]) => who);

  const facts = (who) => {
    const os = sold(before.get(who));
    const last = os.at(-1);
    const after = sold(later.get(who));
    const next = after[0] ?? null;
    // a note counts when it went out after the day and before the account's next order (or at all, for one that stopped)
    const note = calls.filter((c) => WENT_OUT.has(c?.state) && accountOf(c) === who && issuedOn(c) > asOf && issuedOn(c) <= (next?.when ?? end)).map(issuedOn).sort()[0] ?? null;
    return {
      usual_gap_days: Math.round(median(os.slice(1).map((o, i) => dayNo(o.when) - dayNo(os[i].when)))),
      quiet_days: dayNo(asOf) - dayNo(last.when), last_order: last.when,
      orders_after: after.length, next_order: next?.when ?? null, days_to_next: next ? dayNo(next.when) - dayNo(asOf) : null,
      stopped: !after.length, note_after: note,
      cites: { file, lines: [...new Set([last.lines.at(-1), ...(next ? [next.lines[0]] : [])])].filter(Number.isInteger) },
    };
  };

  const all = [...named.values()].map((f) => {
    const x = facts(f.who);
    return { account: f.who, named: f.kind, rule: f.rule, named_as: NAMED_AS[f.rule] ?? f.kind, ...x,
      outcome: x.stopped ? "stopped" : x.note_after ? "came back after a note" : "came back" };
  }).sort((a, b) => Number(b.stopped) - Number(a.stopped) || (a.named === b.named ? 0 : a.named === "lapsed" ? -1 : 1)
    || b.quiet_days - a.quiet_days || a.account.localeCompare(b.account));
  const steady = regulars.filter((who) => !named.has(who)).sort((a, b) => a.localeCompare(b));
  const steadyStopped = steady.filter((who) => !sold(later.get(who)).length);

  // an account that still ordered but had stopped one item it bought again and again: did it buy that item again
  const stoppedOne = finds.filter((f) => f.kind === "item_stopped"), theirs = new Map(stoppedOne.map((f) => [f.who, []]));
  if (theirs.size) for (const r of inputs?.rows ?? []) theirs.get(r.who)?.push(r);
  const items = stoppedOne.map((f) => {
    const again = theirs.get(f.who).filter((r) => (r.code ?? r.what) === f.item && isBought(r)
      && String(r.when).slice(0, 10) > asOf && String(r.when).slice(0, 10) <= end).sort((a, b) => (a.when < b.when ? -1 : 1))[0] ?? null;
    return { account: f.who, item: f.product, bought_again: again?.when ?? null };
  }).sort((a, b) => a.account.localeCompare(b.account));

  const count = (kind) => {
    const xs = all.filter((r) => r.named === kind);
    return { named: xs.length, stopped: xs.filter((r) => r.stopped).length };
  };
  const shown = all.slice(0, limit);
  return {
    label: LABEL, says: SAYS, file, as_of: asOf, through: end, days_after: dayNo(end) - dayNo(asOf),
    named: { accounts: all.length, stopped: all.filter((r) => r.stopped).length, came_back: all.filter((r) => r.outcome === "came back").length,
      came_back_after_a_note: all.filter((r) => r.outcome === "came back after a note").length, slipping: count("slipping"), lapsed: count("lapsed") },
    steady: { accounts: steady.length, stopped: steadyStopped.length, kept_ordering: steady.length - steadyStopped.length },
    items: { named: items.length, not_bought_again: items.filter((i) => !i.bought_again).length, accounts: items },
    accounts: shown, more: all.length - shown.length,
    steady_stopped: steadyStopped,
  };
}

/** The one line that leads every hindsight answer. */
export function summaryOf(h) {
  const on = daySaid(h.as_of), by = daySaid(h.through);
  const n = h.named.accounts, s = h.steady.accounts;
  const kinds = [h.named.slipping.named ? `${num(h.named.slipping.named)} slipping` : "", h.named.lapsed.named ? `${num(h.named.lapsed.named)} lapsed` : ""].filter(Boolean).join(", ");
  // "7 (58%) had not ordered again by Nov 30", or, when every one did, "every one ordered again by Nov 30"
  const out = (stopped, of, again) => (stopped ? `${num(stopped)} (${pct(stopped, of)}%) had not${again ? ` ordered again by ${by}` : ""}` : `every one ordered again${again ? ` by ${by}` : ""}`);
  const steadySaid = (again) => `of the ${s === 1 ? "one steady account" : `${num(s)} steady accounts`}, ${out(h.steady.stopped, s, again)}`;
  if (!n && !s) return `On ${on} no account had the 3 orders the rules need, so hindsight has nothing to read.`;
  if (!n) return `On ${on} the rules named no account; ${steadySaid(true)}.`;
  const head = `Of the ${n === 1 ? "one account" : `${num(n)} accounts`} the rules named on ${on} (${kinds}), ${out(h.named.stopped, n, true)}`;
  return `${head}${s ? `; ${steadySaid(!h.named.stopped)}` : ""}.`;
}

/**
 * Each kind the rules named, apart, when they named both: the two can read lapsing very differently on one file (on the
 * store study's public data, 54% of the accounts named lapsed had not ordered again, and 7% of those named slipping).
 */
export function kindsSaid(h) {
  const { slipping: sl, lapsed: la } = h.named;
  if (!sl.named || !la.named) return "";
  const one = (k, x) => `${k}, ${num(x.stopped)} of ${num(x.named)} (${pct(x.stopped, x.named)}%)`;
  return `Had not ordered again, by kind: ${one("lapsed", la)}; ${one("slipping", sl)}.`;
}

/** One named account's days after the cutoff, in words. */
export function afterSaid(r, end) {
  if (r.stopped) return `No order by ${daySaid(end)}`;
  const said = `Ordered again: ${plural(r.orders_after, "order")}, the first ${plural(r.days_to_next, "day")} after`;
  return r.note_after ? `${said}; a note from Hubricon went out ${daySaid(r.note_after)}` : said;
}

/**
 * What the demo's hindsight screen draws (lib/demo_page.js hindsightStage), worked out once on a sample's files when its
 * screens are made (scripts/demo-view.mjs): the file cut back `back` days, the summary, the counts, and the first
 * `shown` named accounts without their lines (the demo shows no row of a file). Counts, days and dates only.
 */
export function demoHindsight(inputs, { back = DEFAULT_BACK, shown = 4 } = {}) {
  const end = asOfOf(inputs);
  const asOf = new Date((dayNo(end) - back) * DAY).toISOString().slice(0, 10);
  const h = hindsight(inputs, { asOf, limit: shown });
  return {
    as_of: h.as_of, through: h.through, days_after: h.days_after, summary: summaryOf(h), named: h.named, steady: h.steady,
    accounts: h.accounts.map(({ account, named, named_as, usual_gap_days, quiet_days, orders_after, days_to_next, stopped }) =>
      ({ account, named, named_as, usual_gap_days, quiet_days, orders_after, days_to_next, stopped })),
    more: h.more,
  };
}

/** The item line, or "" when no account had stopped an item that day. */
export function itemsSaid(h) {
  const k = h.items.named;
  if (!k) return "";
  return `Of the ${k === 1 ? "one account" : `${k} accounts`} that still ordered but had stopped buying one item on ${daySaid(h.as_of)}, ${h.items.not_bought_again} had not bought it again by ${daySaid(h.through)}: `
    + `${h.items.accounts.map((i) => `${i.account} (${i.item}, ${i.bought_again ? `again ${daySaid(i.bought_again)}` : "not again"})`).join("; ")}.`;
}
