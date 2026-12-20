/**
 * QuickBooks Online, read only: the first connection to what a customer already runs (docs/foundation/COMPANY.md,
 * "After": read-only connections, accounting first, each turned on by the owner and cut any day; never the bank, never
 * a write). It reads a company's invoices, the payments against them and its supplier bills, and turns them into the
 * same rows an export gives (lib/importer.js importInvoices, importBills), so everything built on a file works on a
 * connection unchanged. It fills what most exports leave out: the day each invoice was paid.
 *
 * Off until both are true: HUBRIS_QBO=on, and the app's keys (QBO_CLIENT_ID, QBO_CLIENT_SECRET, QBO_REDIRECT_URI) are
 * set. Registering the app with Intuit and adding those keys is Hagen's yes (docs/build/HAGEN.md). Where the tokens are
 * kept between syncs is a table still to add (a migration, also his yes); this file holds none.
 *
 * Intuit grants one scope for accounting, com.intuit.quickbooks.accounting, and it allows writes. So "never a write"
 * is held here: the only request this file makes to a company is a GET of the query endpoint with a SELECT (readOnly),
 * and anything else throws before it is sent.
 *
 *   enabled(env)                                   true when the switch and the keys are all set
 *   authorizeUrl({ clientId, redirectUri, state }) where the owner is sent to say yes
 *   exchangeCode({ code, env, fetch })             -> tokens { access_token, refresh_token, expires_in, ... }
 *   refreshTokens({ refreshToken, env, fetch })    -> new tokens
 *   readAll({ realmId, accessToken, entity, since, fetch, base })   every entity of one kind, paged, read only
 *   invoiceRows(invoices, payments)                -> rows as importInvoices gives them, each with its paid day
 *   billRows(bills)                                -> rows as importBills gives them
 *   syncQuickBooks({ realmId, accessToken, fetch, base })           -> { invoices, bills, notes }
 */

export const AUTHORIZE = "https://appcenter.intuit.com/connect/oauth2";
export const TOKENS = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer";
export const API = { production: "https://quickbooks.api.intuit.com", sandbox: "https://sandbox-quickbooks.api.intuit.com" };
export const SCOPE = "com.intuit.quickbooks.accounting";
/** The most entities Intuit returns to one query. */
export const PAGE = 1000;
/** A safety stop: never more than this many pages of one kind in one sync. */
export const MAX_PAGES = 200;
/** The query API's minor version this reader was written against. */
export const MINOR_VERSION = 75;
/** The name a connection's rows go under, where a file's name would. */
export const SOURCE = "QuickBooks (connected, read only)";

export const enabled = (env = {}) => env.HUBRIS_QBO === "on" && Boolean(env.QBO_CLIENT_ID && env.QBO_CLIENT_SECRET && env.QBO_REDIRECT_URI);

export function authorizeUrl({ clientId, redirectUri, state }) {
  if (!clientId || !redirectUri || !state) throw new Error("authorizeUrl needs a client id, a redirect URI and a state");
  const q = new URLSearchParams({ client_id: clientId, scope: SCOPE, redirect_uri: redirectUri, response_type: "code", state });
  return `${AUTHORIZE}?${q}`;
}

async function tokenCall(body, env, fetchFn) {
  if (!enabled(env)) throw new Error("QuickBooks is off: HUBRIS_QBO and the app's keys are not all set");
  const basic = Buffer.from(`${env.QBO_CLIENT_ID}:${env.QBO_CLIENT_SECRET}`).toString("base64");
  const res = await fetchFn(TOKENS, { method: "POST", headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body: new URLSearchParams(body).toString() });
  if (!res.ok) throw new Error(`QuickBooks refused the token request (${res.status})`);
  return res.json();
}
export const exchangeCode = ({ code, env, fetch: f = fetch }) => tokenCall({ grant_type: "authorization_code", code, redirect_uri: env.QBO_REDIRECT_URI }, env, f);
export const refreshTokens = ({ refreshToken, env, fetch: f = fetch }) => tokenCall({ grant_type: "refresh_token", refresh_token: refreshToken }, env, f);

/** The one request made to a company: a GET of its query endpoint with a SELECT. Anything else throws, unsent. */
export function readOnly(url, init = {}) {
  const u = new URL(url), q = u.searchParams.get("query") ?? "";
  const ok = (init.method ?? "GET") === "GET" && init.body == null && Object.values(API).includes(u.origin)
    && /^\/v3\/company\/[^/]+\/query$/.test(u.pathname) && /^\s*select\s/i.test(q) && !/;/.test(q);
  if (!ok) throw new Error("QuickBooks is read only here: only a SELECT on the query endpoint is sent");
  return [url, { ...init, method: "GET" }];
}

const ENTITIES = new Set(["Invoice", "Payment", "Bill", "CreditMemo", "VendorCredit"]);
const day = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s ?? "")) ? String(s) : null);

/** Every entity of one kind, a page at a time, changed on or after `since` (a YYYY-MM-DD day) when given. */
export async function readAll({ realmId, accessToken, entity, since = null, fetch: f = fetch, base = API.production }) {
  if (!ENTITIES.has(entity)) throw new Error(`Not read: ${entity}`);
  if (!/^\d+$/.test(String(realmId ?? ""))) throw new Error("A QuickBooks company id is digits");
  const where = day(since) ? ` WHERE MetaData.LastUpdatedTime >= '${since}'` : "";
  const out = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const query = `SELECT * FROM ${entity}${where} STARTPOSITION ${page * PAGE + 1} MAXRESULTS ${PAGE}`;
    const url = `${base}/v3/company/${realmId}/query?${new URLSearchParams({ query, minorversion: String(MINOR_VERSION) })}`;
    const res = await f(...readOnly(url, { headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" } }));
    if (!res.ok) throw new Error(`QuickBooks refused the ${entity} query (${res.status})`);
    const got = (await res.json())?.QueryResponse?.[entity] ?? [];
    out.push(...got);
    if (got.length < PAGE) return out;
  }
  return out;
}

const cents = (n) => (Number.isFinite(Number(n)) ? Math.round(Number(n) * 100) : null);
const name = (ref) => String(ref?.name ?? "").replace(/\s+/g, " ").trim();
/** An item as a file names it: the item's name as its code, and the line's own words where it has them. */
const itemOf = (d, line) => ({ code: name(d?.ItemRef) || null, what: String(line.Description ?? "").replace(/\s+/g, " ").trim() || name(d?.ItemRef) });

/**
 * The day each invoice was paid in full: the last payment against it, once its balance is nothing. An invoice still
 * owing has no paid day, as an export of it would show.
 */
function paidDays(invoices, payments) {
  const last = new Map();
  for (const p of payments ?? []) {
    const when = day(p.TxnDate);
    if (!when) continue;
    for (const l of p.Line ?? []) for (const t of l.LinkedTxn ?? []) {
      if (t.TxnType !== "Invoice") continue;
      if (!last.has(t.TxnId) || last.get(t.TxnId) < when) last.set(t.TxnId, when);
    }
  }
  const out = new Map();
  for (const inv of invoices ?? []) if (Number(inv.Balance) === 0 && last.has(String(inv.Id))) out.set(String(inv.Id), last.get(String(inv.Id)));
  return out;
}

/** Invoices as importInvoices gives an export's rows: one row a sold line, numbered in order, citing the invoice. */
export function invoiceRows(invoices = [], payments = []) {
  const paid = paidDays(invoices, payments), rows = [];
  const sorted = [...invoices].sort((a, b) => (String(a.TxnDate) < String(b.TxnDate) ? -1 : String(a.TxnDate) > String(b.TxnDate) ? 1 : Number(a.Id) - Number(b.Id)));
  for (const inv of sorted) {
    const when = day(inv.TxnDate), who = name(inv.CustomerRef);
    if (!when || !who) continue;
    for (const l of inv.Line ?? []) {
      if (l.DetailType !== "SalesItemLineDetail") continue;   // subtotals, discounts and group headers are not sales
      const d = l.SalesItemLineDetail ?? {}, c = cents(l.Amount);
      if (c == null) continue;
      const row = { line: rows.length + 1, who, when, ...itemOf(d, l), cents: c, invoice: String(inv.DocNumber ?? inv.Id), source: SOURCE, cite: `invoice ${inv.DocNumber ?? inv.Id}, line ${l.LineNum ?? l.Id}` };
      if (inv.CustomerRef?.value != null) row.whoNo = String(inv.CustomerRef.value);
      if (Number.isFinite(Number(d.Qty))) row.qty = Number(d.Qty);
      if (cents(d.UnitPrice) != null) row.unitCents = cents(d.UnitPrice);
      if (day(inv.DueDate)) row.due = inv.DueDate;
      if (paid.has(String(inv.Id))) row.paid = paid.get(String(inv.Id));
      if (!row.code) delete row.code;
      rows.push(row);
    }
  }
  return rows;
}

/** Supplier bills (and credits) as importBills gives an export's rows: a credit is a negative line. */
export function billRows(bills = [], credits = []) {
  const rows = [];
  const all = [...bills.map((b) => [b, 1]), ...credits.map((b) => [b, -1])].sort(([a], [b]) => (String(a.TxnDate) < String(b.TxnDate) ? -1 : String(a.TxnDate) > String(b.TxnDate) ? 1 : 0));
  for (const [b, sign] of all) {
    const when = day(b.TxnDate), supplier = name(b.VendorRef).toUpperCase();
    if (!when || !supplier) continue;
    for (const l of b.Line ?? []) {
      const item = l.DetailType === "ItemBasedExpenseLineDetail" ? l.ItemBasedExpenseLineDetail ?? {} : null;
      const acct = l.DetailType === "AccountBasedExpenseLineDetail" ? l.AccountBasedExpenseLineDetail ?? {} : null;
      if (!item && !acct) continue;
      const c = cents(l.Amount);
      if (c == null) continue;
      const it = item ? itemOf(item, l) : { code: null, what: String(l.Description ?? "").trim() || name(acct.AccountRef) };
      rows.push({ line: rows.length + 1, supplier, when, code: it.code, what: it.what, qty: item && Number.isFinite(Number(item.Qty)) ? Number(item.Qty) : null,
        unitCents: item ? cents(item.UnitPrice) : null, cents: sign * c, credit: sign < 0, source: SOURCE, cite: `${sign < 0 ? "credit" : "bill"} ${b.DocNumber ?? b.Id}, line ${l.LineNum ?? l.Id}` });
    }
  }
  return rows;
}

/** One sync: every invoice, payment, bill and supplier credit, read only, turned into a file's rows. */
export async function syncQuickBooks({ realmId, accessToken, fetch: f = fetch, base = API.production }) {
  // everything, every time: the rows replace the last sync's whole, as a new export replaces the last file
  const read = (entity) => readAll({ realmId, accessToken, entity, fetch: f, base });
  const [invoices, payments, bills, credits] = [await read("Invoice"), await read("Payment"), await read("Bill"), await read("VendorCredit")];
  const inv = invoiceRows(invoices, payments), bil = billRows(bills, credits);
  const notes = [];
  if (invoices.length && !inv.length) notes.push("Your invoices have no item lines, so nothing on them could be read as a sale.");
  if (inv.length) notes.push(`${inv.filter((r) => r.paid).length} of ${inv.length} invoice lines carry the day they were paid.`);
  return { invoices: inv, bills: bil, notes };
}
