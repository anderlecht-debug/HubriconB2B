/**
 * What one pass reads from a connected QuickBooks (docs/build/LIVE.md; lib/qbo.js asks and lib/live_run.js keeps): all of
 * it the first time and once a week, and in between only what changed or was deleted since the last pass.
 *
 * Its rows are kept as five parts, one a kind, each row under the record it came from, so a record that changes takes
 * its old rows with it. Beside the rows (`other`): each payment and what it settles, and the bills each purchase order
 * came in on, so a payment or a bill that is changed or deleted reaches the invoice or the order it touched.
 *
 *   openBooks({ conn, settings, live, key, how }) -> { books, gone() }      how: { env, fetch, now }
 *   readBooks({ conn, settings, state, live, key, at, how }) -> { asks, puts, state } or { gone: true }
 *     settings: { realm, access, refresh, until }, sealed
 */
import { createHash } from "node:crypto";
import { BOUGHT, SALES, billRows, billsOf, booksOf, keyOf, orderRows, ordersOf, owedOf, paidBy, refreshTokens, revoke, saleRows, stockRows } from "./qbo.js";
import { seal, unseal } from "./live_store.js";

/** Everything is read again this often, for what a list of changes cannot say: a customer or an item renamed. */
const ALL_AGAIN = 7 * 86400_000;
/** Read again this far behind the last pass: a record can be saved a moment after it is stamped. */
const OVERLAP = 10 * 60_000;
/** An access token this near its end is not started on. */
const NEARLY = 5 * 60_000;
const SHRUNK_FROM = 20;
const NAMES = { invoices: "Invoices", receivables: "What is owed", bills: "Bills", purchase_orders: "Purchase orders", stock_count: "Stock on hand" };
export const partOf = (conn, kind) => `${conn.id}/${kind}/${NAMES[kind]}`;

export function openBooks({ conn, settings, live, key, how }) {
  let s = settings, off = false;
  const clock = () => (how.now?.() ?? new Date()).getTime();
  async function renew() {
    let next;
    try { next = await refreshTokens(s.refresh, how); } catch (err) {
      // another pass, or the owner a moment ago, may have a newer one: only the newest is any good
      const now = err.lapsed && (await live.connections(conn.client_id)).find((c) => c.id === conn.id);
      const kept = now && now.sealed !== conn.sealed ? unseal(key, now) : null;
      if (!kept || kept.refresh === s.refresh) throw err;
      conn = now; s = kept;
      return;
    }
    s = { ...s, ...next };
    // turned off while it was being renewed: the new one goes too
    if (!(await live.has(conn.id))) { off = true; await revoke(s.refresh, how); return; }
    const sealed = seal(key, conn, s);
    // saved before it is used: from here the old one opens nothing
    await live.keep(conn.id, { sealed });
    conn = { ...conn, sealed };
  }
  const token = async (refused) => { if (refused || !s.access || s.until - clock() < NEARLY) await renew(); return s.access; };
  return { books: booksOf({ realm: s.realm, token, how }), gone: () => off };
}

/** The day of the last payment on each invoice. pays: { payment id: [day, [keys]] } */
function lastPaid(pays) {
  const out = new Map();
  for (const [when, keys] of Object.values(pays)) if (when) for (const k of keys) if (!(out.get(k) >= when)) out.set(k, when);
  return out;
}

async function everything(books, items, from) {
  const rows = { invoices: [], receivables: [], bills: [], purchase_orders: [] }, owed = [], pays = {}, came = {}, billDay = new Map();
  let since = null;
  const each = async (entity, f) => { const time = await books.all(entity, (xs) => { for (const x of xs) f(x); }); since ??= time; };
  for (const entity of SALES) await each(entity, (x) => {
    rows.invoices.push(...saleRows(entity, x, items, from));
    // only what is needed to say what is owed is held until the payments are in
    if (entity === "Invoice" || entity === "CreditMemo") owed.push([entity, { Id: x.Id, DocNumber: x.DocNumber, TxnDate: x.TxnDate, DueDate: x.DueDate, TotalAmt: x.TotalAmt, Balance: x.Balance, RemainingCredit: x.RemainingCredit, ExchangeRate: x.ExchangeRate, PrivateNote: x.PrivateNote }]);
  });
  await each("Payment", (x) => { pays[x.Id] = paidBy(x); });
  const last = lastPaid(pays);
  for (const [entity, x] of owed) rows.receivables.push(...owedOf(entity, x, last, from));
  for (const entity of BOUGHT) await each(entity, (x) => { rows.bills.push(...billRows(entity, x, items, from)); if (entity === "Bill") billDay.set(String(x.Id), x.TxnDate); });
  await each("PurchaseOrder", (x) => { rows.purchase_orders.push(...orderRows(x, items, billDay, from)); if (billsOf(x).length) came[x.Id] = billsOf(x); });
  return { rows, other: { receivables: { pays }, purchase_orders: { came } }, since };
}

/** The parts a list of changes touches, each with its changed records' rows in place of the old ones. */
async function onlyChanged({ books, news, items, from, held }) {
  const saved = (e) => news.saved[e] ?? [], gone = (e) => news.gone[e] ?? [], touched = (...es) => es.some((e) => saved(e).length || gone(e).length);
  const rows = {}, other = {};
  /** A kind's rows without those of the records named, and with these. */
  const over = async (kind, keys, fresh) => { const out = new Set(keys); rows[kind] = [...(await held(kind)).rows.filter((r) => !out.has(r.src.k)), ...fresh]; };
  const both = (es) => es.flatMap((e) => [...saved(e).map((x) => keyOf(e, x.Id)), ...gone(e).map((id) => keyOf(e, id))]);

  if (touched(...SALES)) await over("invoices", both(SALES), SALES.flatMap((e) => saved(e).flatMap((x) => saleRows(e, x, items, from))));
  if (touched("Invoice", "CreditMemo", "Payment")) {
    const pays = { ...(await held("receivables")).other?.pays }, reach = new Set();
    const drop = (id) => { for (const k of pays[id]?.[1] ?? []) reach.add(k); delete pays[id]; };
    for (const id of gone("Payment")) drop(id);
    for (const p of saved("Payment")) { drop(p.Id); pays[p.Id] = paidBy(p); for (const k of pays[p.Id][1]) reach.add(k); }
    const have = ["Invoice", "CreditMemo"].flatMap((e) => saved(e).map((x) => [e, x])), known = new Set(both(["Invoice", "CreditMemo"]));
    // an invoice paid, or a payment taken back, is asked for again even where QuickBooks doesn't call the invoice changed
    for (const e of ["Invoice", "CreditMemo"]) {
      const ids = [...reach].filter((k) => !known.has(k) && k.startsWith(`${e}:`)).map((k) => k.slice(e.length + 1));
      for (const x of ids.length ? await books.some(e, ids) : []) { have.push([e, x]); known.add(keyOf(e, x.Id)); }
    }
    const last = lastPaid(pays);
    await over("receivables", known, have.flatMap(([e, x]) => owedOf(e, x, last, from)));
    other.receivables = { pays };
  }
  if (touched(...BOUGHT)) await over("bills", both(BOUGHT), BOUGHT.flatMap((e) => saved(e).flatMap((x) => billRows(e, x, items, from))));
  if (touched("PurchaseOrder", "Bill")) {
    const came = { ...(await held("purchase_orders")).other?.came }, named = new Set(both(["PurchaseOrder"])), bills = new Set([...saved("Bill").map((b) => String(b.Id)), ...gone("Bill")]);
    const ids = new Set([...saved("Bill").flatMap(ordersOf), ...Object.entries(came).filter(([, by]) => by.some((b) => bills.has(b))).map(([id]) => id)].filter((id) => !named.has(keyOf("PurchaseOrder", id))));
    const orders = [...saved("PurchaseOrder"), ...(ids.size ? await books.some("PurchaseOrder", ids) : [])];
    if (orders.length || named.size) {
      const billDay = new Map(saved("Bill").map((b) => [String(b.Id), b.TxnDate])), more = new Set(orders.flatMap(billsOf).filter((id) => !billDay.has(id) && !gone("Bill").includes(id)));
      for (const b of more.size ? await books.some("Bill", more) : []) billDay.set(String(b.Id), b.TxnDate);
      for (const id of gone("PurchaseOrder")) delete came[id];
      for (const x of orders) { if (billsOf(x).length) came[x.Id] = billsOf(x); else delete came[x.Id]; }
      await over("purchase_orders", [...named, ...orders.map((x) => keyOf("PurchaseOrder", x.Id))], orders.flatMap((x) => orderRows(x, items, billDay, from)));
      other.purchase_orders = { came };
    }
  }
  return { rows, other, since: news.time };
}

export async function readBooks({ conn, settings, state, live, key, at, how }) {
  const { books, gone } = openBooks({ conn, settings, live, key, how }), from = { c: conn.id, f: conn.name }, items = new Map();
  // the items are read each time: they carry the codes, and what is on hand moves without the item being called changed
  await books.all("Item", (xs) => { for (const x of xs) items.set(String(x.Id), x); });
  if (gone()) return { gone: true };
  const behind = state.since ? new Date(Date.parse(state.since) - OVERLAP).toISOString() : null;
  const news = behind && state.full && Date.parse(at) - Date.parse(state.full) < ALL_AGAIN ? await books.changed(behind) : null;
  const bodies = new Map(), held = async (kind) => { if (!bodies.has(kind)) bodies.set(kind, (await live.body(conn.client_id, partOf(conn, kind))) ?? { rows: [], other: null }); return bodies.get(kind); };
  const got = news ? await onlyChanged({ books, news, items, from, held }) : await everything(books, items, from);
  if (gone()) return { gone: true };
  const counts = { ...state.counts }, since = got.since ?? at;
  got.rows.stock_count = stockRows(items, at.slice(0, 10), from);
  // a company's books half gone at once are believed only when the next pass sees the same
  const lost = news ? [] : Object.entries(got.rows).filter(([k, rows]) => counts[k] >= SHRUNK_FROM && rows.length < counts[k] / 2);
  if (lost.length && !state.shrunk) return { puts: [], state: { ...state, full: null, shrunk: true }, asks: ["More than half of what was in your QuickBooks is gone from it. I've kept what I had, and I'll take it out if it is still gone on the next pass."] };
  const stock = createHash("sha256").update(JSON.stringify(got.rows.stock_count)).digest("hex"), puts = [];
  if (stock === state.stock && news) delete got.rows.stock_count;
  for (const [kind, rows] of Object.entries(got.rows)) {
    const beside = got.other[kind] ?? null, holds = beside && Object.values(beside).some((x) => Object.keys(x).length);
    if (!rows.length && !counts[kind] && !holds) continue;
    puts.push({ source: partOf(conn, kind), conn: conn.id, name: NAMES[kind], kind, at, seen: { table: true }, rows, other: beside });
    counts[kind] = rows.length;
  }
  return { asks: [], puts, state: { since, full: news ? state.full : at, counts, stock } };
}
