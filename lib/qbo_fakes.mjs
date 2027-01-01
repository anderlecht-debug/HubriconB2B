/**
 * An invented company's QuickBooks, answered in memory the way Intuit's public documents say (lib/qbo.js), for the tests
 * and for the browser journey. Nothing here reaches Intuit. It answers only what a read needs, keeps every request it is
 * sent, and rotates the refresh token each time one is used, so a login that is not saved again stops working.
 *
 *   fakeIntuit({ now, books }) -> { fetch, code(), sent, save(entity, record), remove(entity, id), lapse(), ... }
 *     books: { Invoice: [..], .. }      code(): what Intuit would send an owner back with, once they say yes
 */
import { API, REVOKE, TOKENS } from "./qbo.js";

export const REALM = "9130000000000001";
export const QBO_ENV = { QBO_CLIENT_ID: "made-up-app", QBO_CLIENT_SECRET: "made-up-app-secret", QBO_REDIRECT_URI: "https://www.hubricon.com/app" };

const ref = (value, name) => ({ value: String(value), name });
/** A line sold: [item, qty, price, words]. */
const sold = ([item, qty, price, said], i) => ({ Id: String(i + 1), LineNum: i + 1, Amount: Math.round(qty * price * 100) / 100, ...(said ? { Description: said } : {}), DetailType: "SalesItemLineDetail", SalesItemLineDetail: { ItemRef: item, Qty: qty, UnitPrice: price } });
const totalOf = (lines) => Math.round(lines.reduce((t, l) => t + (l.DetailType === "SubTotalLineDetail" ? 0 : l.DetailType === "DiscountLineDetail" ? -l.Amount : l.Amount), 0) * 100) / 100;
/** The records as Intuit writes them, from the least a test has to say. */
export const make = {
  item: (Id, Name, more = {}) => ({ Id: String(Id), Name, FullyQualifiedName: Name, Active: true, Type: "Inventory", ...more }),
  ref,
  sale: (Id, who, TxnDate, lines, more = {}) => { const Line = [...lines.map(sold), ...(more.Line ?? [])], TotalAmt = totalOf(Line); return { Id: String(Id), DocNumber: String(1000 + Number(Id)), TxnDate, CustomerRef: ref(`c-${who}`, who), TotalAmt, Balance: TotalAmt, ...more, Line: [...Line, { Amount: TotalAmt, DetailType: "SubTotalLineDetail", SubTotalLineDetail: {} }] }; },
  payment: (Id, TxnDate, ...invoices) => ({ Id: String(Id), TxnDate, TotalAmt: 0, Line: invoices.map((x) => ({ Amount: 0, LinkedTxn: [{ TxnId: String(x), TxnType: "Invoice" }] })) }),
  bought: (Id, supplier, TxnDate, lines, more = {}) => { const Line = lines.map(([item, qty, price], i) => ({ Id: String(i + 1), Amount: Math.round(qty * price * 100) / 100, DetailType: "ItemBasedExpenseLineDetail", ItemBasedExpenseLineDetail: { ItemRef: item, Qty: qty, UnitPrice: price } })); return { Id: String(Id), DocNumber: `S-${Id}`, TxnDate, VendorRef: ref(`v-${supplier}`, supplier), TotalAmt: totalOf(Line), Line, ...more }; },
};

export function fakeIntuit({ now = () => new Date(), books = {}, company = "Invented Works", realm = REALM } = {}) {
  const held = {}, gone = [], codes = new Set(), live = new Map(), w = { sent: [], refreshed: 0, revoked: [], answer: null, realm };
  const stamp = () => now().toISOString(), json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  let made = 0, refresh = null;
  w.save = (entity, x) => { (held[entity] ??= new Map()).set(String(x.Id), { ...structuredClone(x), MetaData: { LastUpdatedTime: stamp() } }); };
  w.remove = (entity, id) => { held[entity]?.delete(String(id)); gone.push({ entity, Id: String(id), at: stamp() }); };
  w.code = () => { const code = `made-up-code-${++made}`; codes.add(code); return code; };
  /** The owner took Hubricon out inside QuickBooks. */
  w.lapse = () => { refresh = null; live.clear(); };
  w.expire = () => live.clear();
  w.token = () => refresh;
  for (const [entity, xs] of Object.entries(books)) for (const x of xs) w.save(entity, x);
  const grant = () => { const access = `made-up-access-${++made}`; refresh = `made-up-refresh-${++made}`; live.set(access, now().getTime() + 3600_000); return json({ token_type: "bearer", access_token: access, refresh_token: refresh, expires_in: 3600, x_refresh_token_expires_in: 8640000 }); };

  function query(q) {
    const m = q.match(/^SELECT (\*|COUNT\(\*\)) FROM (\w+)(?: WHERE (.+?))?(?: STARTPOSITION (\d+))?(?: MAXRESULTS (\d+))?$/);
    if (!m) return json({ Fault: { type: "ValidationFault", Error: [{ Message: "Error parsing query" }] } }, 400);
    const [, what, entity, where, start = 1, most = 100] = m;
    if (entity === "CompanyInfo") return json({ QueryResponse: { CompanyInfo: [{ Id: "1", CompanyName: company }] }, time: stamp() });
    let xs = [...(held[entity]?.values() ?? [])];
    if (entity === "Item" && !/Active IN \(true, false\)/.test(where ?? "")) xs = xs.filter((x) => x.Active !== false);
    const ids = where?.match(/^Id IN \((.+)\)$/)?.[1].split(", ").map((x) => x.replace(/'/g, ""));
    if (ids) xs = xs.filter((x) => ids.includes(x.Id));
    if (what !== "*") return json({ QueryResponse: { totalCount: xs.length }, time: stamp() });
    const page = xs.slice(start - 1, start - 1 + Math.min(1000, Number(most)));
    return json({ QueryResponse: page.length ? { [entity]: page, startPosition: Number(start), maxResults: page.length } : {}, time: stamp() });
  }
  function changes(q) {
    const since = Date.parse(q.get("changedSince"));
    if (now().getTime() - since > 30 * 86400_000) return json({ Fault: { type: "ValidationFault" } }, 400);
    let left = 1000;
    const parts = q.get("entities").split(",").map((entity) => {
      const xs = [...[...(held[entity]?.values() ?? [])].filter((x) => Date.parse(x.MetaData.LastUpdatedTime) >= since),
        ...gone.filter((g) => g.entity === entity && Date.parse(g.at) >= since).map((g) => ({ domain: "QBO", status: "Deleted", Id: g.Id, MetaData: { LastUpdatedTime: g.at } }))].slice(0, left);
      left -= xs.length;
      return xs.length ? { [entity]: xs, startPosition: 1, maxResults: xs.length } : {};
    });
    return json({ CDCResponse: [{ QueryResponse: parts }], time: stamp() });
  }
  w.fetch = async (address, init = {}) => {
    const u = new URL(address), method = init.method ?? "GET";
    w.sent.push({ method, address: String(address), at: `${u.origin}${u.pathname}`, query: u.searchParams.get("query"), body: init.body ?? null });
    const said = w.answer?.(u, init);
    if (said) return said;
    if (method === "POST") {
      if (init.headers.authorization !== `Basic ${Buffer.from(`${QBO_ENV.QBO_CLIENT_ID}:${QBO_ENV.QBO_CLIENT_SECRET}`).toString("base64")}`) return json({ error: "invalid_client" }, 401);
      if (u.href === REVOKE) { const { token } = JSON.parse(init.body); w.revoked.push(token); if (token === refresh) w.lapse(); return new Response("", { status: 200 }); }
      const asked = new URLSearchParams(init.body);
      if (u.href !== TOKENS) return json({}, 404);
      if (asked.get("grant_type") === "authorization_code") return codes.delete(asked.get("code")) && asked.get("redirect_uri") === QBO_ENV.QBO_REDIRECT_URI ? grant() : json({ error: "invalid_grant" }, 400);
      if (asked.get("refresh_token") !== refresh || !refresh) return json({ error: "invalid_grant" }, 400);
      w.refreshed++;
      return grant();
    }
    if (u.origin !== API.production || method !== "GET") return json({}, 404);
    if (!((live.get((init.headers.authorization ?? "").replace("Bearer ", "")) ?? 0) > now().getTime())) return json({ fault: { type: "AUTHENTICATION" } }, 401);
    const part = u.pathname.replace(`/v3/company/${realm}/`, "");
    return part === "query" ? query(u.searchParams.get("query")) : part === "cdc" ? changes(u.searchParams) : json({}, 404);
  };
  return w;
}
