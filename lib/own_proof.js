/**
 * What a kept list brought, read off the owner's own files (docs/build/PROVING.md, round four). Hagen, 2026-12-19: a
 * month counts anything the engineer built, and a result counts in every month it keeps paying off. This is the rule
 * that reads such a result. It is pure. The agent (lib/agent.js runAgent, steps 6d and 7) seals what each kept list shows
 * on the owner's Record as a call of kind BUILT, one for a list and a month, and grades it from this rule once the month
 * is over; a graded call is what the month's line (lib/owner_month.js) and the charge (engine golive.month_proof)
 * already count, so neither has a rule of its own for what was built.
 *
 * Two kinds of result are read, because each is a price on a document, and a price does not come and go by itself the
 * way an order does:
 *
 *   cost    a supplier's cost of an item, under what it was when a kept list first showed that it had gone up: on the
 *           bills of the days asked for, the difference times what was bought, and never below what the item cost
 *           before the rise the list showed. A credit note is not a cost.
 *   price   a price an account pays, moved up since a kept list of prices first showed the account. On the invoices of
 *           the days asked for, for each item: the part of the rise that is more than the owner's other accounts' prices
 *           for that item rose over the same days, and no more than the account was behind those accounts when it last
 *           paid the old price; times what was bought. So a price that only rose with everyone's reads nothing, and so
 *           does a row for an account that was never behind, or an item fewer than MIN_OTHERS others buy. An account
 *           that since the move buys under KEPT_BUYING of what it bought before, on the items moved, reads nothing.
 *           Of what the account paid extra, PRICE_COUNTS is counted.
 *
 * What is not read, and why (round four measured each on invented companies that answer back):
 *   an account's orders after a list showed it   most accounts on such a list order again anyway; read off the orders
 *                                                that followed, 22 of 30 months reached $1,000 with nothing made
 *   an item bought for the first time            the list picks the accounts likeliest to start buying it by themselves
 *   cash that came sooner                        small, and it needs paid dates most exports leave out
 * So a list that watches for an account leaving is credited nothing here, whatever it brought. That is the measure
 * still missing, and it is said wherever this count is shown.
 *
 * Nothing here knows what the owner did. It knows only what a list showed and when, and what the files say since. So
 * it reads a cost that fell for a reason of its own (a material that got cheaper) as the list's, up to the rise the
 * list showed. And it cannot see the units an account stopped buying over a higher price: one account's orders are too
 * uneven to show a few units in a hundred. (The first version of this rule took them off item by item, against the
 * weeks before: on an invented company it read one true move as nothing for six months, off the days the orders fell
 * on.) So a price moved is counted at PRICE_COUNTS of what the account paid extra, which is an assumption and not a
 * measurement. The invented companies give back half a rise in units, by their own assumed rate (scripts/trial/world.mjs
 * priceElasticity): counted whole, the rule read the moves there at a third to a half more than they added to sales,
 * and counted 2 months of 60 that had not reached $1,000; at half it counted none of those. Where a move loses no
 * units, counted whole it reads a little under what the move brought, and at half under half of it
 * (docs/build/PROVING.md, "The rule that counts a month"). An account that left altogether after its price moved is
 * not taken off what the others brought.
 *
 *   kindOf(own)                                   "cost", "price" or null: what a kept list's rows can be read for
 *   rowsShown(own, rows, inputs)                  a list's rows (ownResult's) on those files -> rows that can be read later
 *   shownBy(list, inputs, day, { max })           -> those rows for every kept list, on the files up to `day`
 *   firstShown(seen, rows, day)                   -> seen, with each row new to it stamped with `day` (the first day shown)
 *   builtProof({ shown, inputs, from, to })       -> { cents, parts: [{ list, kind, who, cents, says, lines }] } for the
 *                                                    days from `from` up to and not including `to` (ISO days); a
 *                                                    price part also has `paid_cents`, the whole of what was paid extra
 *   builtMonth({ shown, inputs, startedAt, k })   -> { k, from, to, cents, parts }: month `k` from the charge at signing
 *   filesUpTo(inputs, day)                        the files as they stood at the end of `day`
 *
 * And the same rule as the Record keeps it (docs/build/FDE.md, "What a kept list brought, on the Record"):
 *   sealedRows(calls)                             firstShown's list, read back from the BUILT calls already sealed: a
 *                                                 row's first day is the day it was first sealed, and nothing else
 *   builtToSeal({ calls, own, inputs, today, window, max })   what a run has to seal today, for the month `window`
 *   builtCall(b, { clientId, id, at, key, file }) one of those as a call, ready for sealCalled (lib/calls.js)
 *   readBuilt({ call, calls, inputs, claimed })   a BUILT call's month read off the files, or null until they reach
 *                                                 READ_AFTER_DAYS past the month's last day
 *   builtSoFar({ calls, inputs, from, to })       the same reading for days not yet over, for the month's line
 */
import { isList, ownResult } from "./own.js";
import { MONTH_DAYS } from "./checkout.js";

const DAY = 86400000;
const dayNo = (iso) => Math.round(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY);
const iso = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const said = (day) => `${SHORT[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8, 10))}`;
const sum = (xs, f) => xs.reduce((s, x) => s + f(x), 0);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const keyOf = (r) => r.code ?? r.what;
const byWhen = (a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0);
/** How far back another account's last price for an item still says what it pays. */
export const GOING_DAYS = 180;
/** Fewer other accounts than this buying an item, and nothing says what the item goes for: nothing is read. */
export const MIN_OTHERS = 3;
/** An account buying under this share of what it bought before its price moved, on the items moved: nothing is read. */
export const KEPT_BUYING = 0.5;
/** The share of what an account paid extra at a moved price that is counted: an assumption, said above, and Hagen's to change. */
export const PRICE_COUNTS = 0.5;

/** The kind of the call that carries a kept list's month on the Record (lib/agent.js). */
export const BUILT = "built";
/** A month is read once the invoices reach this many days past its last day: by then the owner's other accounts have
 *  bought again, and what they paid says how far everyone's prices moved (seven days read the same as thirty on the
 *  invented companies, and the month's own last day read 6% less: docs/build/PROVING.md). */
export const READ_AFTER_DAYS = 7;

/** What a kept list's rows can be read for: a supplier's cost that came down, a price moved, or nothing. */
export function kindOf(own) {
  if (!isList(own)) return null;
  if (own.reading === "supplier_rises") return "cost";
  if (own.reading === "stale_prices" || own.query?.table === "prices") return "price";
  return null;
}

/** The files as they stood at the end of `day`. */
export const filesUpTo = (inputs, day) => ({ ...inputs, rows: (inputs.rows ?? []).filter((r) => r.when <= day), bills: (inputs.bills ?? []).filter((b) => b.when <= day) });

const billsOf = (inputs) => (inputs.bills ?? []).filter((b) => !b.credit && b.qty && b.unitCents != null && keyOf(b));

/**
 * A list's rows, as ownResult gave them on `inputs`, made into rows that can be read later whatever the files' line
 * numbers are by then: a price row is its account; a cost row is the supplier and item its bills name, and what the
 * item cost before the rise (the lowest cost on the bills the row points at).
 */
export function rowsShown(own, rows, inputs) {
  const kind = kindOf(own);
  if (!kind) return [];
  if (kind === "price") return rows.map((r) => ({ list: own.name, kind, who: r.who }));
  const byLine = new Map(billsOf(inputs).map((b) => [b.line, b]));
  return rows.flatMap((r) => {
    const named = (r.lines ?? []).map((l) => byLine.get(l)).filter(Boolean).sort(byWhen);
    if (!named.length) return [];
    const last = named.at(-1);
    return [{ list: own.name, kind, who: r.who, supplier: last.supplier, item: keyOf(last), floorCents: Math.min(...named.map((b) => b.unitCents)) }];
  });
}

/** What the kept lists of those two kinds show on the files up to `day`. `max` is how many rows of each (Today shows MAX_SHOWN). */
export function shownBy(list, inputs, day, { max = Infinity } = {}) {
  const own = (Array.isArray(list) ? list : []).filter((o) => kindOf(o) && (!o.made_at || String(o.made_at).slice(0, 10) <= day));
  if (!own.length) return [];
  const then = filesUpTo(inputs, day), asOf = then.rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  if (!asOf) return [];
  return own.flatMap((o) => rowsShown(o, ownResult(o, then, asOf, { max }).rows, then));
}

/** `seen` with each row not already in it added, stamped with the day it was first shown. A row is its list and who. */
export function firstShown(seen = [], rows = [], day) {
  const have = new Set(seen.map((s) => `${s.list}|${s.who}`)), out = [...seen];
  for (const r of rows) if (!have.has(`${r.list}|${r.who}`)) { have.add(`${r.list}|${r.who}`); out.push({ ...r, day }); }
  return out;
}

/** One line of a file, as a call claims it ("Once"): an invoice line as lib/agent.js lineKey writes it, a bill line by its file. */
export const lineKeyOf = (kind, r) => (kind === "cost" ? `bills|${r.line}` : `${r.source ?? "invoices"}|${r.line ?? `${r.invoice}|${r.code ?? r.what}|${r.when}|${r.cents}`}`);

const lastAtOrBefore = (rows, day) => rows.reduce((m, r) => (r.when <= day && (!m || r.when >= m.when) ? r : m), null);
const days = (from, to) => `from ${said(from)} to ${said(iso(dayNo(to) - 1))}`;

function costPart(s, bills, from, to) {
  const of = bills.filter((b) => keyOf(b) === s.item && b.supplier === s.supplier), was = lastAtOrBefore(of, s.day);
  if (!was || !(was.unitCents > s.floorCents)) return null;
  const read = of.filter((b) => b.when >= from && b.when < to && b.when > s.day && b.unitCents < was.unitCents);
  const cents = sum(read, (b) => (was.unitCents - Math.max(b.unitCents, s.floorCents)) * b.qty);
  if (cents <= 0) return null;
  return { list: s.list, kind: "cost", who: s.who, cents, rows: read,
    says: `${s.who} cost you ${usd(cents)} less than at the cost it had gone up to, on what you bought ${days(from, to)}.` };
}

/** Each other account's last price for an item at or before `day`, no older than GOING_DAYS: Map who -> row. */
function othersAt(item, who, day) {
  const from = iso(dayNo(day) - GOING_DAYS), last = new Map();
  for (const r of item) { if (r.when > day) break; if (r.who !== who && r.when > from) last.set(r.who, r); }
  return last;
}

function pricePart(s, ix, from, to) {
  const start = from > s.day ? from : iso(dayNo(s.day) + 1);
  if (start >= to) return null;
  let paid = 0;
  const read = [], moves = [];
  for (const k of ix.items.get(s.who) ?? []) {
    const item = ix.byItem.get(k), own = item.filter((r) => r.who === s.who), was = lastAtOrBefore(own, s.day);
    if (!was) continue;   // first bought after the list showed the account: not a price moved
    const movedAt = own.find((r) => r.when > s.day && r.when < to && r.unitCents > was.unitCents);
    if (!movedAt) continue;
    // what the others paid the last time this account paid the old price, and how far under them it was
    const then = othersAt(item, s.who, was.when);
    if (then.size < MIN_OTHERS) continue;
    const behind = median([...then.values()].map((r) => r.unitCents)) - was.unitCents;
    if (behind <= 0) continue;
    moves.push({ own, was, movedAt });
    for (const r of own) {
      if (r.when < start || r.when >= to || r.unitCents <= was.unitCents) continue;
      // how the same others' prices moved from then to the day of this invoice: each one's first price on or after it
      const ratios = [];
      for (const [who, p0] of then) { const p1 = item.find((x) => x.who === who && x.when >= r.when); if (p1) ratios.push(p1.unitCents / p0.unitCents); }
      if (ratios.length < MIN_OTHERS) continue;
      const more = Math.min(r.unitCents - Math.round(was.unitCents * Math.max(1, median(ratios))), behind);
      if (more > 0) { paid += more * r.qty; read.push(r); }
    }
  }
  if (paid <= 0) return null;
  // what it has bought of the items moved since the first of them moved, against as many days before, at the old prices
  const first = moves.reduce((m, x) => (x.movedAt.when < m ? x.movedAt.when : m), to), since = iso(2 * dayNo(first) - dayNo(to));
  const at = (lo, hi) => sum(moves, (x) => sum(x.own.filter((r) => r.when >= lo && r.when < hi), (r) => r.qty) * x.was.unitCents);
  if (at(first, to) < at(since, first) * KEPT_BUYING) return null;
  const cents = Math.round(paid * PRICE_COUNTS);
  return { list: s.list, kind: "price", who: s.who, cents, paid_cents: paid, rows: read,
    says: `${s.who} paid ${usd(paid)} more at the prices moved since this list showed it, on what it bought ${days(start, to)}. ${usd(cents)} of it is counted: a higher price loses some units, and one account's orders cannot show how many.` };
}

/**
 * What the rows the kept lists have shown brought inside the days `from` up to `to`. `shown` is firstShown's list: each
 * row once, with the first day a list showed it. A bill or an invoice line is read for one row only: where two lists
 * showed the same thing, the first to show it has it. `claimed` is the lines another call already read (lineKeyOf): a
 * row that would read one of them reads nothing, and each part then names its own lines the same way (`keys`).
 */
export function builtProof({ shown = [], inputs = {}, from, to, claimed = null } = {}) {
  const bills = billsOf(inputs).sort(byWhen);
  const rows = (inputs.rows ?? []).filter((r) => r.qty && r.unitCents != null && keyOf(r) && r.who).sort(byWhen);
  const ix = { byItem: new Map(), items: new Map() };
  for (const r of rows) {
    const k = keyOf(r);
    if (!ix.byItem.has(k)) ix.byItem.set(k, []);
    ix.byItem.get(k).push(r);
    if (!ix.items.has(r.who)) ix.items.set(r.who, new Set());
    ix.items.get(r.who).add(k);
  }
  const parts = [], used = new Set();
  for (const s of [...shown].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))) {
    if (!s.day || s.day >= to) continue;
    const p = s.kind === "cost" ? costPart(s, bills, from, to) : s.kind === "price" ? pricePart(s, ix, from, to) : null;
    if (!p || p.rows.some((r) => used.has(r) || claimed?.has(lineKeyOf(p.kind, r)))) continue;
    for (const r of p.rows) used.add(r);
    parts.push({ list: p.list, kind: p.kind, who: p.who, cents: p.cents, ...(p.paid_cents != null ? { paid_cents: p.paid_cents } : {}), says: p.says, lines: p.rows.map((r) => r.line),
      ...(claimed ? { keys: p.rows.map((r) => lineKeyOf(p.kind, r)) } : {}) });
  }
  return { cents: sum(parts, (p) => p.cents), parts };
}

/** Month `k` (from 1) of the months that run MONTH_DAYS from the charge at signing, read by builtProof. */
export function builtMonth({ shown = [], inputs = {}, startedAt, k } = {}) {
  const s = dayNo(startedAt), from = iso(s + (k - 1) * MONTH_DAYS), to = iso(s + k * MONTH_DAYS);
  return { k, from, to, ...builtProof({ shown, inputs, from, to }) };
}

// ── the same rule as the Record keeps it: what each kept list showed is sealed, and read month by month ──

const rowKey = (list, who) => `${list}|${who}`;
const byIssued = (a, b) => (a.issued_at < b.issued_at ? -1 : a.issued_at > b.issued_at ? 1 : a.id < b.id ? -1 : 1);
const builtOf = (calls) => calls.filter((c) => c.kind === BUILT && c.evidence?.list && Array.isArray(c.evidence.rows) && c.evidence.window).sort(byIssued);
const lastDayOf = (window) => iso(dayNo(window.to) - 1);

/**
 * Every row a BUILT call has sealed, each once, as its first seal wrote it. This is firstShown's list read back from
 * the Record: the first day a list showed a row is the day the row was first sealed, so it cannot be moved afterwards
 * without the Record showing it.
 */
export function sealedRows(calls = []) {
  const seen = new Set(), out = [];
  for (const c of builtOf(calls)) for (const r of c.evidence.rows) {
    const k = rowKey(c.evidence.list, r.who);
    if (seen.has(k) || !r.day) continue;
    seen.add(k);
    out.push({ list: c.evidence.list, kind: c.evidence.reads, ...r });
  }
  return out;
}

/**
 * What a run has to seal today for the month `window` ({ from, to }, ISO days, `to` not included): for each list with
 * rows to read, one call carrying every row sealed for it so far and the rows it shows for the first time today; and
 * where the list already has its call for the month, a call with only the rows new today, so a row is sealed the day
 * it is first shown. A list the owner no longer keeps shows nothing new, and what it showed while kept is still read.
 * `own` is the kept lists; `max` how many rows of each Today shows. Returns [{ list, reads, window, rows, n }]: `n` is
 * how many calls the list already has for the month.
 */
export function builtToSeal({ calls = [], own = [], inputs = {}, today, window, max = Infinity } = {}) {
  const sealed = sealedRows(calls), have = new Set(sealed.map((s) => rowKey(s.list, s.who)));
  const fresh = firstShown([], shownBy(own, inputs, today, { max }), today).filter((r) => !have.has(rowKey(r.list, r.who)));
  const lists = new Map();
  const of = (r) => { const k = `${r.kind}|${r.list}`; if (!lists.has(k)) lists.set(k, { list: r.list, reads: r.kind, carried: [], fresh: [] }); return lists.get(k); };
  for (const s of sealed) of(s).carried.push(s);
  for (const r of fresh) of(r).fresh.push(r);
  const out = [];
  for (const x of lists.values()) {
    const n = builtOf(calls).filter((c) => c.evidence.list === x.list && c.evidence.reads === x.reads && c.evidence.window.from === window.from).length;
    const rows = (n ? x.fresh : [...x.carried, ...x.fresh]).map(({ list: _list, kind: _kind, ...r }) => r);
    if (rows.length) out.push({ list: x.list, reads: x.reads, window: { from: window.from, to: window.to }, rows, n });
  }
  return out;
}

/** What a BUILT call says it will count, before any of it is read. */
const promiseOf = ({ list, reads, window }) => {
  const span = `from ${said(window.from)} to ${said(lastDayOf(window))}`;
  return reads === "cost" ? `Count what your list "${list}" saved you ${span}: a supplier's cost that came down after the list showed it had gone up.`
    : `Count what your list "${list}" brought in ${span}: a price that moved up after the list showed the account.`;
};

/**
 * One of builtToSeal's as a call, ready to be sealed (lib/calls.js sealCalled): no dollar range, since nothing is
 * promised; the rows and the first day of each in its evidence, which the seal fingerprints. It goes out at once,
 * because nothing is sent to anyone.
 */
export function builtCall(b, { clientId, id, at, key, file = null }) {
  return {
    id: String(id), client_id: String(clientId), channel: "hubris", module: BUILT, kind: BUILT, action_text: promiseOf(b),
    expected_impact_usd: null, band: null, mandate: "kept_list", issued_at: at, grade: b.reads === "cost" ? "direct" : "price_realised", dedupe_key: key,
    evidence: { rule: b.reads === "cost" ? "BUILT_COST" : "BUILT_PRICE", file, lines: [], list: b.list, reads: b.reads, window: b.window, rows: b.rows, delta_p5: null, delta_p95: null },
  };
}

const partsOf = ({ calls, inputs, from, to, claimed }) => builtProof({ shown: sealedRows(calls), inputs, from, to, claimed: claimed ?? new Set() }).parts;

/**
 * A BUILT call's month, read off the files: null until the invoices reach READ_AFTER_DAYS past the month's last day,
 * then { cents, parts, lines, files_to, says }. Every sealed row of every list is read together, so a line two lists
 * showed goes to the first, whichever call is read first; this call has the parts of its own rows. `claimed` is the
 * lines other calls already read; `lines` is what this one read, to be claimed in turn.
 */
export function readBuilt({ call, calls = [], inputs = {}, claimed = new Set() } = {}) {
  const { list, reads, window, rows } = call.evidence;
  const filesTo = (inputs.rows ?? []).reduce((m, r) => (r.when > m ? r.when : m), "");
  if (!(filesTo >= iso(dayNo(lastDayOf(window)) + READ_AFTER_DAYS))) return null;
  const mine = new Set(rows.map((r) => rowKey(list, r.who)));
  const parts = partsOf({ calls, inputs, from: window.from, to: window.to, claimed }).filter((p) => p.list === list && p.kind === reads && mine.has(rowKey(p.list, p.who)));
  const cents = sum(parts, (p) => p.cents), n = rows.length, span = `from ${said(window.from)} to ${said(lastDayOf(window))}`;
  const says = cents > 0 ? `${parts.length} of the ${n} row${n === 1 ? "" : "s"} this list had shown brought ${usd(cents)} ${span}, on your files as they stood on ${said(filesTo)}.`
    : `None of the ${n} row${n === 1 ? "" : "s"} this list had shown ${reads === "cost" ? "cost you less" : "paid a price moved up"} ${span}, on your files as they stood on ${said(filesTo)}.`;
  return { cents, parts: parts.map(({ keys: _keys, ...p }) => p), lines: parts.flatMap((p) => p.keys), files_to: filesTo, says };
}

/**
 * What the sealed rows have brought in the days `from` up to `to`, on the files as they stand: the month's line shows
 * it while the month's calls are still out. It is the same reading the calls get once the month is over, taken early,
 * so it can go up or down until then.
 */
export function builtSoFar({ calls = [], inputs = {}, from, to } = {}) {
  const claimed = new Set(calls.flatMap((c) => c.claimed_lines ?? []));
  const parts = partsOf({ calls, inputs, from, to, claimed }).map(({ keys: _keys, ...p }) => p);
  return { cents: sum(parts, (p) => p.cents), parts };
}
