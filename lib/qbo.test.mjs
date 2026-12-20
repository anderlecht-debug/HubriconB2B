// QuickBooks Online, read only. Every company, invoice and token here is invented; nothing reaches Intuit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { API, PAGE, SOURCE, authorizeUrl, billRows, enabled, exchangeCode, invoiceRows, readAll, readOnly, syncQuickBooks } from "./qbo.js";
import { ownResult, readOwn } from "./own.js";

const ENV = { HUBRIS_QBO: "on", QBO_CLIENT_ID: "cid", QBO_CLIENT_SECRET: "secret", QBO_REDIRECT_URI: "https://hubricon.com/app/connect/quickbooks" };
const INVOICES = [
  { Id: "11", DocNumber: "1001", TxnDate: "2026-10-01", DueDate: "2026-10-31", Balance: 0, CustomerRef: { value: "7", name: "Harlan  Fab" },
    Line: [{ Id: "1", LineNum: 1, Amount: 94, DetailType: "SalesItemLineDetail", Description: "Hex bolts, box of 100", SalesItemLineDetail: { ItemRef: { value: "3", name: "HB-100" }, Qty: 10, UnitPrice: 9.4 } },
      { Amount: 94, DetailType: "SubTotalLineDetail", SubTotalLineDetail: {} }] },
  { Id: "12", DocNumber: "1002", TxnDate: "2026-10-03", DueDate: "2026-11-02", Balance: 40, CustomerRef: { value: "8", name: "Ridge Tool" },
    Line: [{ Id: "1", LineNum: 1, Amount: 115, DetailType: "SalesItemLineDetail", SalesItemLineDetail: { ItemRef: { value: "4", name: "WSH-25" }, Qty: 100, UnitPrice: 1.15 } }] },
];
const PAYMENTS = [
  { Id: "p1", TxnDate: "2026-10-20", Line: [{ Amount: 50, LinkedTxn: [{ TxnId: "11", TxnType: "Invoice" }] }] },
  { Id: "p2", TxnDate: "2026-10-28", Line: [{ Amount: 44, LinkedTxn: [{ TxnId: "11", TxnType: "Invoice" }] }] },
  { Id: "p3", TxnDate: "2026-10-29", Line: [{ Amount: 75, LinkedTxn: [{ TxnId: "12", TxnType: "Invoice" }] }] },
];
const BILLS = [{ Id: "b1", DocNumber: "S-77", TxnDate: "2026-09-15", VendorRef: { name: "Bolt Supply" },
  Line: [{ Id: "1", Amount: 610, DetailType: "ItemBasedExpenseLineDetail", ItemBasedExpenseLineDetail: { ItemRef: { name: "HB-100" }, Qty: 100, UnitPrice: 6.1 } },
    { Id: "2", Amount: 45, DetailType: "AccountBasedExpenseLineDetail", Description: "Freight", AccountBasedExpenseLineDetail: { AccountRef: { name: "Freight in" } } }] }];
const CREDITS = [{ Id: "c1", DocNumber: "CR-2", TxnDate: "2026-09-20", VendorRef: { name: "Bolt Supply" },
  Line: [{ Id: "1", Amount: 30, DetailType: "ItemBasedExpenseLineDetail", ItemBasedExpenseLineDetail: { ItemRef: { name: "HB-100" }, Qty: 5, UnitPrice: 6 } }] }];

test("off until the switch and every key are set", () => {
  assert.equal(enabled({}), false);
  assert.equal(enabled({ ...ENV, HUBRIS_QBO: "off" }), false);
  assert.equal(enabled({ ...ENV, QBO_CLIENT_SECRET: "" }), false);
  assert.equal(enabled(ENV), true);
});

test("the owner is sent to Intuit with the accounting scope and a state, and the code is exchanged with the app's keys", async () => {
  const u = new URL(authorizeUrl({ clientId: "cid", redirectUri: ENV.QBO_REDIRECT_URI, state: "s1" }));
  assert.equal(u.origin + u.pathname, "https://appcenter.intuit.com/connect/oauth2");
  assert.deepEqual(Object.fromEntries(u.searchParams), { client_id: "cid", scope: "com.intuit.quickbooks.accounting", redirect_uri: ENV.QBO_REDIRECT_URI, response_type: "code", state: "s1" });
  let seen;
  const tokens = await exchangeCode({ code: "abc", env: ENV, fetch: async (url, init) => { seen = { url, init }; return { ok: true, json: async () => ({ access_token: "a", refresh_token: "r", expires_in: 3600 }) }; } });
  assert.equal(tokens.access_token, "a");
  assert.equal(seen.url, "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer");
  assert.equal(seen.init.headers.Authorization, `Basic ${Buffer.from("cid:secret").toString("base64")}`);
  assert.equal(seen.init.body, `grant_type=authorization_code&code=abc&redirect_uri=${encodeURIComponent(ENV.QBO_REDIRECT_URI)}`);
  await assert.rejects(exchangeCode({ code: "abc", env: {}, fetch: async () => assert.fail("sent while off") }), /QuickBooks is off/);
});

test("never a write: only a SELECT on the query endpoint is ever sent", () => {
  const q = (query) => `${API.production}/v3/company/123/query?${new URLSearchParams({ query })}`;
  assert.deepEqual(readOnly(q("SELECT * FROM Invoice"))[1].method, "GET");
  for (const [url, init] of [[q("SELECT * FROM Invoice"), { method: "POST" }], [q("SELECT * FROM Invoice"), { body: "{}" }], [`${API.production}/v3/company/123/invoice`, {}],
    [q("DELETE FROM Invoice"), {}], [q("SELECT * FROM Invoice; DROP"), {}], [`https://example.com/v3/company/123/query?query=SELECT`, {}]])
    assert.throws(() => readOnly(url, init), /read only/);
});

test("every page is read, and no more", async () => {
  const asked = [];
  const many = Array.from({ length: PAGE }, (_, i) => ({ Id: String(i) }));
  const got = await readAll({ realmId: "123", accessToken: "a", entity: "Invoice", fetch: async (url, init) => {
    asked.push(new URL(url).searchParams.get("query"));
    assert.equal(init.headers.Authorization, "Bearer a");
    return { ok: true, json: async () => ({ QueryResponse: { Invoice: asked.length === 1 ? many : [{ Id: "x" }] } }) };
  } });
  assert.equal(got.length, PAGE + 1);
  assert.deepEqual(asked, [`SELECT * FROM Invoice STARTPOSITION 1 MAXRESULTS ${PAGE}`, `SELECT * FROM Invoice STARTPOSITION ${PAGE + 1} MAXRESULTS ${PAGE}`]);
  await assert.rejects(readAll({ realmId: "12 OR 1=1", accessToken: "a", entity: "Invoice", fetch: async () => assert.fail() }), /digits/);
  await assert.rejects(readAll({ realmId: "123", accessToken: "a", entity: "Employee", fetch: async () => assert.fail() }), /Not read/);
});

test("invoices become an export's rows, with the day each was paid in full", () => {
  const rows = invoiceRows(INVOICES, PAYMENTS);
  assert.deepEqual(rows.map(({ source: _s, ...r }) => r), [
    { line: 1, who: "Harlan Fab", whoNo: "7", when: "2026-10-01", code: "HB-100", what: "Hex bolts, box of 100", cents: 9400, invoice: "1001", qty: 10, unitCents: 940, due: "2026-10-31", paid: "2026-10-28", cite: "invoice 1001, line 1" },
    { line: 2, who: "Ridge Tool", whoNo: "8", when: "2026-10-03", code: "WSH-25", what: "WSH-25", cents: 11500, invoice: "1002", qty: 100, unitCents: 115, due: "2026-11-02", cite: "invoice 1002, line 1" },
  ]);
  assert.ok(rows.every((r) => r.source === SOURCE));
});

test("bills become an export's rows, a supplier's credit a negative line", () => {
  assert.deepEqual(billRows(BILLS, CREDITS).map(({ source: _s, cite: _c, ...r }) => r), [
    { line: 1, supplier: "BOLT SUPPLY", when: "2026-09-15", code: "HB-100", what: "HB-100", qty: 100, unitCents: 610, cents: 61000, credit: false },
    { line: 2, supplier: "BOLT SUPPLY", when: "2026-09-15", code: null, what: "Freight", qty: null, unitCents: null, cents: 4500, credit: false },
    { line: 3, supplier: "BOLT SUPPLY", when: "2026-09-20", code: "HB-100", what: "HB-100", qty: 5, unitCents: 600, cents: -3000, credit: true },
  ]);
});

test("a sync reads the four kinds and its rows work where a file's do: the paying-late list fills from paid days", async () => {
  const by = { Invoice: INVOICES, Payment: PAYMENTS, Bill: BILLS, VendorCredit: CREDITS };
  const r = await syncQuickBooks({ realmId: "123", accessToken: "a", fetch: async (url) => {
    const entity = new URL(url).searchParams.get("query").match(/FROM (\w+)/)[1];
    return { ok: true, json: async () => ({ QueryResponse: { [entity]: by[entity] } }) };
  } });
  assert.equal(r.invoices.length, 2);
  assert.equal(r.bills.length, 3);
  assert.deepEqual(r.notes, ["1 of 2 invoice lines carry the day they were paid."]);
  const { own } = readOwn({ name: "Slow to pay", asked: "Who's paying slower than they usually do?", reading: "slow_payers", every: 5 }, { rows: r.invoices });
  assert.ok(own, "the list reads on a connection's rows");
  assert.equal(ownResult(own, { rows: r.invoices, bills: r.bills }, "2026-12-01").needs ?? null, null);
});
