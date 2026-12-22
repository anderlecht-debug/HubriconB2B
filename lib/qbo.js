/**
 * QuickBooks Online, read only (docs/build/LIVE.md): what is asked of Intuit, and how its records become the rows an
 * export gives (lib/importer.js, lib/bill_import.js, lib/stock.js, lib/receivables_import.js). What is read when, and
 * what is kept, is lib/live_books.js. Never the bank: no account, deposit, transfer or balance is asked for.
 *
 * Intuit has one permission for the books, and it allows writing. So reading only is held here: every request of any
 * kind goes through send(), and mayLeave() lets five out and throws on anything else before it is sent:
 *   GET  a company's query address, with a SELECT        GET  a company's list of what changed (cdc)
 *   POST the token address (a code or a refresh token)   POST the revoke address
 *
 * From Intuit's documents, read 2026-12-22 (developer.intuit.com): an access token lasts an hour. A refresh token lasts
 * 100 days from its last use and five years at most, and its value changes about daily: the newest one is the only good
 * one, so it is saved before anything is read with it. A query answers 1,000 records at most and is paged. The list of
 * changes reaches 30 days back, holds 1,000 records at most, and names deleted ones. Minor version 75 is the oldest served.
 *
 *   quickbooksOn(env)                              the app's keys are all set (lib/owner_live.js liveOn is asked as well)
 *   authorizeUrl(env, state)                       where the owner says yes
 *   exchangeCode(code, how), refreshTokens(refresh, how)  -> { access, refresh, until }      revoke(token, how)
 *   booksOf({ realm, token, how })                 -> { company, count, all, some, changed }  how: { env, fetch, now }
 *   saleRows, billRows, orderRows, owedOf, paidBy, stockRows       records to rows
 */
import { LiveError } from "./live_net.js";

export const AUTHORIZE = "https://appcenter.intuit.com/connect/oauth2";
export const TOKENS = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer";
export const REVOKE = "https://developer.api.intuit.com/v2/oauth2/tokens/revoke";
export const API = { production: "https://quickbooks.api.intuit.com", sandbox: "https://sandbox-quickbooks.api.intuit.com" };
export const SCOPE = "com.intuit.quickbooks.accounting";
/** The most records Intuit gives to one question. */
export const PAGE = 1000;
/** Past this many pages of one kind the read is refused, said, and never cut short in silence. */
const MAX_PAGES = 500;
const TIMEOUT_MS = 50_000;

/** What is read. Sales and what was given back, the payments against them, what was bought, and what is on order. */
export const SALES = ["Invoice", "SalesReceipt", "CreditMemo", "RefundReceipt"], BOUGHT = ["Bill", "VendorCredit"];
export const WATCHED = [...SALES, "Payment", ...BOUGHT, "PurchaseOrder"];
const READS = new Set([...WATCHED, "Item", "CompanyInfo"]);

export const quickbooksOn = (env) => Boolean(env?.QBO_CLIENT_ID && env.QBO_CLIENT_SECRET && env.QBO_REDIRECT_URI);

/** lapsed: Intuit no longer lets us in, and only the owner can put that right. */
export class BooksError extends LiveError { constructor(say, { lapsed = false } = {}) { super(say); this.lapsed = lapsed; } }
export const LAPSED = "QuickBooks no longer lets me in. Press Connect QuickBooks and say yes again. What it brought before is still here.";
const SILENT = "QuickBooks isn't answering right now. I'll try again within the hour.";

export function authorizeUrl(env, state) {
  if (!quickbooksOn(env) || !state) throw new Error("QuickBooks needs the app's keys and a state");
  return `${AUTHORIZE}?${new URLSearchParams({ client_id: env.QBO_CLIENT_ID, scope: SCOPE, redirect_uri: env.QBO_REDIRECT_URI, response_type: "code", state })}`;
}

export function mayLeave(address, init = {}) {
  const u = new URL(address), method = init.method ?? "GET";
  if (method === "POST") return u.href === TOKENS || u.href === REVOKE;
  if (method !== "GET" || init.body != null || !Object.values(API).includes(u.origin) || u.username || u.password) return false;
  const part = u.pathname.match(/^\/v3\/company\/\d+\/(query|cdc)$/)?.[1];
  return part === "cdc" || (part === "query" && u.searchParams.getAll("query").length === 1 && /^select\s[^;]*$/i.test(u.searchParams.get("query")));
}

async function send(how, address, init = {}) {
  if (!mayLeave(address, init)) throw new Error("not sent: only reads are sent to QuickBooks");
  try { return await (how.fetch ?? fetch)(address, { ...init, redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) }); } catch { throw new BooksError(SILENT); }
}

const post = ({ env }, type, body) => ({ method: "POST", body, headers: { authorization: `Basic ${Buffer.from(`${env.QBO_CLIENT_ID}:${env.QBO_CLIENT_SECRET}`).toString("base64")}`, "content-type": type, accept: "application/json" } });

async function tokens(how, asked) {
  const r = await send(how, TOKENS, post(how, "application/x-www-form-urlencoded", new URLSearchParams(asked).toString()));
  if (r.status === 429 || r.status >= 500) throw new BooksError(SILENT);
  const got = await r.json().catch(() => ({}));
  if (got.error === "invalid_grant") throw new BooksError(LAPSED, { lapsed: true });
  // our own keys refused, or an answer that is not one: nothing of it is said, since it can hold a token
  if (!r.ok || typeof got.access_token !== "string" || typeof got.refresh_token !== "string") throw new Error(`QuickBooks refused a token request (${r.status})`);
  return { access: got.access_token, refresh: got.refresh_token, until: (how.now?.() ?? new Date()).getTime() + (Number(got.expires_in) || 3600) * 1000 };
}
export const exchangeCode = (code, how) => tokens(how, { grant_type: "authorization_code", code, redirect_uri: how.env.QBO_REDIRECT_URI });
export const refreshTokens = (refresh, how) => tokens(how, { grant_type: "refresh_token", refresh_token: refresh });

/** Tells Intuit to forget the yes. true once it says it has. */
export async function revoke(token, how) {
  try { return (await send(how, REVOKE, post(how, "application/json", JSON.stringify({ token })))).ok; } catch { return false; }
}

/** One company's books. token(refused): the access token to read with, a new one where the last was refused. */
export function booksOf({ realm, token, how }) {
  if (!/^\d+$/.test(String(realm ?? ""))) throw new Error("a QuickBooks company is named by digits");
  const base = `${how.env.QBO_SANDBOX === "on" ? API.sandbox : API.production}/v3/company/${realm}`;
  async function get(part, asked) {
    const address = `${base}/${part}?${new URLSearchParams({ ...asked, minorversion: "75" })}`;
    const ask = async (refused) => send(how, address, { headers: { authorization: `Bearer ${await token(refused)}`, accept: "application/json" } });
    let r = await ask(false);
    if (r.status === 401) r = await ask(true);
    if (r.status === 401) throw new BooksError(LAPSED, { lapsed: true });
    if (r.status === 403) throw new BooksError("QuickBooks won't show me all of your books. Someone who can see all of them there needs to press Connect QuickBooks.");
    if (r.status === 429) throw new BooksError("QuickBooks asked me to slow down. I'll read it again within the hour.");
    if (r.status >= 500) throw new BooksError(SILENT);
    const got = r.ok ? await r.json().catch(() => null) : null;
    if (!got || got.Fault || got.fault || got.QueryResponse?.Fault) throw new Error(`QuickBooks could not answer a ${part} (${r.status})`);
    return got;
  }
  const query = async (what, entity, rest = "") => {
    if (!READS.has(entity)) throw new Error(`not read: ${entity}`);
    return get("query", { query: `SELECT ${what} FROM ${entity}${rest}` });
  };
  return {
    async company() { const [c] = (await query("*", "CompanyInfo")).QueryResponse?.CompanyInfo ?? []; return words(c?.CompanyName) || null; },
    async count(entity) { return Number((await query("COUNT(*)", entity)).QueryResponse?.totalCount) || 0; },
    /** Every record of one kind, a page at a time: each(records). -> the moment Intuit gave the first page. */
    async all(entity, each) {
      let time = null;
      const met = new Set(), where = entity === "Item" ? " WHERE Active IN (true, false)" : "";
      for (let page = 0; ; page++) {
        if (page === MAX_PAGES) throw new BooksError("There is more in your QuickBooks than I can read in one go. Write to us and we'll set it up with you.");
        const got = await query("*", entity, `${where} STARTPOSITION ${page * PAGE + 1} MAXRESULTS ${PAGE}`), xs = got.QueryResponse?.[entity] ?? [];
        time ??= got.time ?? null;
        // a record saved while the pages are turned can come on two of them
        const fresh = xs.filter((x) => !met.has(x.Id) && met.add(x.Id));
        if (fresh.length) await each(fresh);
        if (xs.length < PAGE) return time;
      }
    },
    /** These records, by their ids. One that is gone is not in the answer. */
    async some(entity, ids) {
      const out = [], mine = [...ids].filter((id) => /^\d+$/.test(id));
      for (let i = 0; i < mine.length; i += 100) out.push(...((await query("*", entity, ` WHERE Id IN (${mine.slice(i, i + 100).map((id) => `'${id}'`).join(", ")}) MAXRESULTS ${PAGE}`)).QueryResponse?.[entity] ?? []));
      return out;
    },
    /** What changed since a moment: { time, saved: { Invoice: [..] }, gone: { Invoice: [ids] } }, or null when the list was cut short. */
    async changed(since) {
      const got = await get("cdc", { entities: WATCHED.join(","), changedSince: since }), saved = {}, gone = {};
      let n = 0;
      for (const part of (got.CDCResponse ?? []).flatMap((x) => x.QueryResponse ?? [])) {
        if (part.Fault) throw new Error("QuickBooks could not answer a cdc");
        for (const entity of WATCHED) for (const x of part[entity] ?? []) { n++; if (x.status === "Deleted") (gone[entity] ??= []).push(String(x.Id)); else (saved[entity] ??= []).push(x); }
      }
      return n >= PAGE ? null : { time: got.time ?? null, saved, gone };
    },
  };
}

// ---------------------------------------------------------------------------------------- records to rows --
const words = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const day = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s ?? "")) ? s : null);
const num = (n) => (n == null || n === "" || !Number.isFinite(Number(n)) ? null : Number(n));
/** Dollars in the owner's own currency, as cents. rate: what one of the paper's own is worth, where it is in another. */
const cents = (n, rate) => (num(n) == null ? null : Math.round(num(n) * rate * 100) || 0);
const rateOf = (x) => (num(x.ExchangeRate) > 0 ? num(x.ExchangeRate) : 1);
/** A voided paper stays in QuickBooks at nothing, with the word at the top of its note. */
const voided = (x) => /^\s*voided\b/i.test(x.PrivateNote ?? "") && !num(x.TotalAmt);
export const keyOf = (entity, id) => `${entity}:${id}`;
const CALLED = { Invoice: "invoice", SalesReceipt: "sales receipt", CreditMemo: "credit memo", RefundReceipt: "refund", Bill: "bill", VendorCredit: "supplier credit", PurchaseOrder: "purchase order" };
/** Where a row came from. k: the record, so it can be replaced; t: what the owner would call it. */
const srcOf = (from, entity, x) => ({ ...from, k: keyOf(entity, x.Id), t: `${CALLED[entity]} ${words(x.DocNumber) || `of ${x.TxnDate}`}` });

/** A paper's lines, with the lines inside a bundle in its place. */
const linesOf = (x) => (x.Line ?? []).flatMap((l) => (l.DetailType === "GroupLineDetail" ? l.GroupLineDetail?.Line ?? [] : [l]));

/** The item on a line as an export writes it: its name, and its code where it has one. items: id -> Item */
function itemOf(d, line, items) {
  const ref = d.ItemRef ?? {}, it = items.get(String(ref.value));
  const what = words(it?.FullyQualifiedName ?? ref.name ?? it?.Name) || (ref.value === "SHIPPING_ITEM_ID" ? "Shipping" : "") || words(line.Description) || "No item named";
  return { what, code: words(it?.Sku) || null };
}
/** What one costs, in cents, and to the part of a cent where it has one. */
function priceOf(d, rate) {
  const c = cents(d.UnitPrice, rate), whole = num(d.UnitPrice);
  return { unitCents: c, ...(rate === 1 && c != null && Math.abs(whole * 100 - c) > 1e-6 ? { unitExact: whole } : {}) };
}

/** A sale's lines, as an invoice export has them. What was given back is a line under zero, and so is a discount. */
export function saleRows(entity, x, items, from) {
  const when = day(x.TxnDate), who = words(x.CustomerRef?.name), sign = entity === "CreditMemo" || entity === "RefundReceipt" ? -1 : 1, rate = rateOf(x), rows = [];
  if (!when || !who || voided(x)) return rows;
  const said = { who, when, ...(words(x.DocNumber) ? { invoice: words(x.DocNumber) } : {}), ...(entity === "Invoice" && day(x.DueDate) ? { due: x.DueDate } : {}), ...(entity === "SalesReceipt" ? { paid: when } : {}) };
  for (const l of linesOf(x)) {
    const c = cents(l.Amount, rate);
    if (c == null) continue;
    if (l.DetailType === "DiscountLineDetail" && c) rows.push({ line: rows.length + 1, ...said, what: "Discount", cents: -sign * c, src: srcOf(from, entity, x) });
    if (l.DetailType !== "SalesItemLineDetail") continue;
    const d = l.SalesItemLineDetail ?? {}, { what, code } = itemOf(d, l, items), qty = num(d.Qty), { unitCents, unitExact } = priceOf(d, rate);
    rows.push({ line: rows.length + 1, ...said, what, cents: sign * c, ...(code ? { code } : {}), ...(qty != null ? { qty: sign * qty } : {}), ...(unitCents != null ? { unitCents } : {}), ...(unitExact ? { unitExact } : {}), src: srcOf(from, entity, x) });
  }
  return rows;
}

/** A supplier's bill, or its credit under zero, as a bill export has it. */
export function billRows(entity, x, items, from) {
  const when = day(x.TxnDate), supplier = words(x.VendorRef?.name).toUpperCase(), sign = entity === "VendorCredit" ? -1 : 1, rate = rateOf(x), rows = [];
  if (!when || !supplier || voided(x)) return rows;
  for (const l of linesOf(x)) {
    const item = l.DetailType === "ItemBasedExpenseLineDetail", c = cents(l.Amount, rate);
    if (c == null || (!item && l.DetailType !== "AccountBasedExpenseLineDetail")) continue;
    const d = l[l.DetailType] ?? {}, { what, code } = item ? itemOf(d, l, items) : { what: words(l.Description) || words(d.AccountRef?.name) || "No item named", code: null }, qty = item ? num(d.Qty) : null;
    rows.push({ line: rows.length + 1, supplier, when, code, what, qty: qty == null ? null : sign * qty, unitCents: item ? cents(d.UnitPrice, rate) : null, cents: sign * c, credit: sign * c < 0,
      ...(words(x.DocNumber) ? { bill: words(x.DocNumber) } : {}), src: srcOf(from, entity, x) });
  }
  return rows;
}

/** The bills a purchase order came in on. */
export const billsOf = (po) => [po, ...(po.Line ?? [])].flatMap((x) => x.LinkedTxn ?? []).filter((t) => t.TxnType === "Bill").map((t) => String(t.TxnId));
/** And the purchase orders a bill brought in. */
export const ordersOf = (bill) => [bill, ...(bill.Line ?? [])].flatMap((x) => x.LinkedTxn ?? []).filter((t) => t.TxnType === "PurchaseOrder").map((t) => String(t.TxnId));

/**
 * A purchase order as an export has it. It arrived on the day of the last bill it came in on, once QuickBooks calls it
 * closed. One closed by hand with no bill is not waited for and never came, so it is left out. billDay: bill id -> day
 */
export function orderRows(x, items, billDay, from) {
  const ordered = day(x.TxnDate), supplier = words(x.VendorRef?.name).toUpperCase(), rows = [], closed = x.POStatus === "Closed";
  const came = billsOf(x).map((id) => billDay.get(id)).filter(Boolean).sort().at(-1) ?? null;
  if (!ordered || !supplier || (closed && !came)) return rows;
  for (const l of linesOf(x)) {
    if (l.DetailType !== "ItemBasedExpenseLineDetail") continue;
    const d = l.ItemBasedExpenseLineDetail ?? {}, { what, code } = itemOf(d, l, items);
    rows.push({ line: rows.length + 1, po: words(x.DocNumber) || null, supplier, code, what, qty: num(d.Qty), ordered, received: closed ? came : null, src: srcOf(from, "PurchaseOrder", x) });
  }
  return rows;
}

/** A payment as [its day, the invoices and credits it settles]. */
export const paidBy = (p) => [day(p.TxnDate), [...new Set((p.Line ?? []).flatMap((l) => l.LinkedTxn ?? []).filter((t) => t.TxnType === "Invoice" || t.TxnType === "CreditMemo").map((t) => keyOf(t.TxnType, t.TxnId)))]];

/** What is owed on an invoice, or left of a credit, as a receivables export says it. lastPaid: key -> the day of its last payment */
export function owedOf(entity, x, lastPaid, from) {
  const invoice = words(x.DocNumber), credit = entity === "CreditMemo", rate = rateOf(x), of = cents(x.TotalAmt, rate), left = cents(credit ? x.RemainingCredit ?? x.Balance : x.Balance, rate);
  if (!invoice || voided(x) || left == null) return [];
  const open = left !== 0, sign = credit ? -1 : 1;
  // settled with no payment to show for it (a journal entry, a credit): paid, on a day QuickBooks doesn't say
  const paid = open || credit ? null : lastPaid.get(keyOf(entity, x.Id)) ?? null;
  return [{ line: 1, invoice, ...(credit ? { credit: true } : {}), due: credit ? null : day(x.DueDate), paid, open, ...(open ? { left: sign * left, of: sign * of } : {}), src: srcOf(from, entity, x) }];
}

/** What is on hand today, of the items QuickBooks keeps count of. */
export const stockRows = (items, today, from) => [...items.values()].filter((i) => i.Type === "Inventory" && i.Active !== false && num(i.QtyOnHand) != null).map((i, n) => {
  const what = words(i.FullyQualifiedName ?? i.Name);
  return { line: n + 1, code: words(i.Sku) || what, what, supplier: words(i.PrefVendorRef?.name).toUpperCase() || null, onHand: num(i.QtyOnHand), counted: today, casePack: null, minOrder: null, quotedLead: null, src: { ...from, k: keyOf("Item", i.Id), t: `item ${what}` } };
});
