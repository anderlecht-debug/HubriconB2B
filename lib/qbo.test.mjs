// QuickBooks Online, read only (lib/qbo.js, lib/live_books.js, lib/owner_live.js), through POST /api/owner and the hourly
// pass, on an invented company answered in memory (lib/qbo_fakes.mjs). Nothing here reaches Intuit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { handleOwner, readAnyFile } from "./owner_route.js";
import { readLive } from "./live_run.js";
import { memoryStore } from "./agent_store.js";
import { memoryLiveStore, supabaseLiveStore, unseal } from "./live_store.js";
import { mayInSitting } from "./sitting.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { NOT_YOURS, ROLES } from "./access.js";
import { srcSaid } from "./cite.js";
import { API, REVOKE, TOKENS, booksOf, mayLeave, orderRows, saleRows } from "./qbo.js";
import { QBO_ENV, REALM, fakeIntuit, make } from "./qbo_fakes.mjs";

const KEY = Buffer.alloc(32, 7).toString("base64url"), { item, ref, sale, payment, bought } = make;
const BOLT = ref(1, "Bolt"), PLATE = ref(2, "Steel:Plate"), ITEMS = [item(1, "Bolt", { Sku: "B1", QtyOnHand: 340, PrefVendorRef: ref(9, "Norden Fastener") }), item(2, "Plate", { FullyQualifiedName: "Steel:Plate", QtyOnHand: 12 }), item(3, "Delivery", { Type: "Service" })];
const BOOKS = () => ({ Item: ITEMS,
  Invoice: [sale(1, "Acme Fabrication", "2026-10-05", [[BOLT, 100, 0.25]], { DueDate: "2026-11-04", Balance: 0 }), sale(2, "Birch Joinery", "2026-11-10", [[BOLT, 40, 0.25], [PLATE, 2, 80, "Quarter inch, cut"]], { DueDate: "2026-12-10" })],
  Payment: [payment(50, "2026-10-30", 1)],
  Bill: [bought(70, "Norden Fastener", "2026-10-20", [[BOLT, 500, 0.1]])],
  PurchaseOrder: [bought(80, "Norden Fastener", "2026-10-08", [[BOLT, 500, 0.1]], { DocNumber: "PO-1", POStatus: "Closed", LinkedTxn: [{ TxnId: "70", TxnType: "Bill" }] }), bought(81, "Norden Fastener", "2026-12-01", [[BOLT, 900, 0.1]], { DocNumber: "PO-2", POStatus: "Open" })] });

function world({ books = BOOKS(), env = {}, people = [], users = { t1: "c1" }, files = {} } = {}) {
  const w = { at: Date.parse("2026-12-21T15:00:00Z") }, now = () => new Date(w.at);
  const intuit = fakeIntuit({ now, books }), store = memoryStore({ clients: { c1: files, c2: {} } }), live = memoryLiveStore();
  const settings = { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x", HUBRIS_LIVE: "on", LIVE_KEY: KEY, ...QBO_ENV, ...env };
  const db = fakeDb({ clients: [{ id: "c1", company_name: "Invented Works" }, { id: "c2", company_name: "Other Works" }], client_users: Object.entries(users).map(([t, client_id]) => ({ user_id: `u-${t}`, client_id })),
    business_people: people.map((role) => ({ id: role, client_id: "c1", user_id: role, email: `${role}@invented.example`, name: role, role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices, removed_at: null })) },
  { sessions: { ...Object.fromEntries(Object.keys(users).map((t) => [t, { id: `u-${t}`, email: `${t}@invented.example` }])), ...Object.fromEntries(people.map((role) => [role, { id: role, email: `${role}@invented.example` }])) } });
  Object.assign(w, { intuit, store, live, settings, reach: { fetch: intuit.fetch } });
  w.call = async (body, { query = "", token = "t1" } = {}) => {
    const r = await handleOwner(new Request(`https://www.hubricon.com/api/owner${query}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }),
      { env: settings, db, makeStore: () => store, makeLive: () => live, reach: w.reach, now });
    return { status: r.status, data: await r.json() };
  };
  w.go = async (o) => new URL((await w.call({ live: { do: "quickbooks" } }, o)).data.go);
  w.back = (more, o) => w.call({ live: { do: "quickbooks_back", ...more } }, o);
  w.connect = async () => w.back({ state: (await w.go()).searchParams.get("state"), code: intuit.code(), realmId: REALM });
  /** An hour goes by and the job runs. */
  w.hour = async (hours = 1) => { w.at += hours * 3600_000; intuit.sent.length = 0; return (await readLive({ store, live, key: KEY, env: settings, read: readAnyFile, now, reach: w.reach }))[0]; };
  w.held = () => store.inputs("c1");
  return w;
}
const said = (r) => assert.equal(r.status, 200, JSON.stringify(r.data).slice(0, 300)) ?? r.data;

test("connected: invoices, payments, bills, items and purchase orders become the rows an export gives", async () => {
  const w = world(), r = said(await w.connect());
  assert.match(r.said, /^QuickBooks is connected\. .* I read your books: .*3 lines of invoices/);
  assert.deepEqual(r.live.list.map((c) => [c.kind, c.name, c.said]), [["quickbooks", "QuickBooks, Invented Works", null]]);
  const got = await w.held(), [first, bolts, plate] = got.rows;
  assert.deepEqual([first.who, first.when, first.what, first.code, first.qty, first.unitCents, first.cents, first.invoice, first.due, first.paid], ["Acme Fabrication", "2026-10-05", "Bolt", "B1", 100, 25, 2500, "1001", "2026-11-04", "2026-10-30"]);
  assert.deepEqual([bolts.paid, bolts.open, bolts.left, plate.what, plate.cents], [undefined, true, 17000, "Steel:Plate", 16000]);
  assert.deepEqual(got.bills.map((b) => [b.supplier, b.when, b.code, b.qty, b.cents, b.bill]), [["NORDEN FASTENER", "2026-10-20", "B1", 500, 5000, "S-70"]]);
  assert.deepEqual(got.pos.map((p) => [p.po, p.ordered, p.received, p.qty]), [["PO-1", "2026-10-08", "2026-10-20", 500], ["PO-2", "2026-12-01", null, 900]]);
  assert.deepEqual(got.sheet.map((s) => [s.code, s.onHand, s.counted, s.supplier]), [["B1", 340, "2026-12-21", "NORDEN FASTENER"], ["Steel:Plate", 12, "2026-12-21", null]]);
  assert.equal(srcSaid(first.src), "QuickBooks, Invented Works, invoice 1001");
});

test("only reads are ever sent: a write of any kind is stopped before it leaves", async () => {
  const w = world(); said(await w.connect());
  w.intuit.save("Invoice", sale(3, "Acme Fabrication", "2026-12-20", [[BOLT, 10, 0.25]])); w.intuit.remove("Payment", 50);
  const all = [...w.intuit.sent]; await w.hour(); all.push(...w.intuit.sent); await w.hour(24 * 8); all.push(...w.intuit.sent);
  w.intuit.sent.length = 0; said(await w.call({ live: { do: "off", id: [...w.live.all.keys()][0] } })); all.push(...w.intuit.sent);
  assert.ok(all.length > 25, `${all.length}`);
  for (const s of all) {
    if (s.method === "POST") assert.ok([TOKENS, REVOKE].includes(s.at), s.at);
    else assert.ok(s.method === "GET" && s.body === null && (s.query === null ? s.at.endsWith("/cdc") : /^SELECT /.test(s.query)), JSON.stringify(s));
    assert.doesNotMatch(s.address, /account\b|deposit|transfer|bank/i);
  }
  const at = `${API.production}/v3/company/${REALM}`;
  for (const [address, init] of [[`${at}/invoice`, { method: "POST", body: "{}" }], [`${at}/invoice?operation=delete`, { method: "POST" }], [`${at}/batch`, { method: "POST" }], [`${at}/query?query=select+*+from+Invoice`, { method: "POST" }],
    [`${at}/invoice/1`, {}], [`${at}/query?query=delete+from+Invoice`, {}], [`${at}/query?query=select+1;+drop`, {}], [`${at}/query?query=select+1`, { body: "x" }], [`${at}/cdc`, { method: "PUT" }], [`${at}/cdc`, { method: "DELETE" }],
    [`https://example.com/v3/company/1/query?query=select+1`, {}], [`${at}/../../../x/query?query=select+1`, {}], [`${TOKENS}?x=1`, { method: "POST" }], ["https://example.com/", { method: "POST" }]]) assert.equal(mayLeave(address, init), false, `${init.method} ${address}`);
  await assert.rejects(booksOf({ realm: REALM, token: async () => "x", how: { env: QBO_ENV, fetch: () => assert.fail("sent") } }).all("Account", () => {}), /not read/);
  // one door: nothing else in these files reaches the network
  for (const f of ["qbo.js", "live_books.js", "owner_live.js"]) assert.equal((readFileSync(new URL(f, import.meta.url), "utf8").match(/\bfetch\)?\(/g) ?? []).length, f === "qbo.js" ? 1 : 0, f);
  assert.deepEqual(readdirSync(new URL(".", import.meta.url)).filter((f) => f.endsWith(".js") && f !== "qbo.js" && /api\.intuit\.com/.test(readFileSync(new URL(f, import.meta.url), "utf8"))), []);
});

test("a company larger than one page is read whole, each record once", async () => {
  const many = Array.from({ length: 2300 }, (_, i) => sale(i + 1, `Customer ${i % 40}`, "2026-09-01", [[BOLT, 1, 0.25]]));
  const w = world({ books: { Item: ITEMS, Invoice: many } }); said(await w.connect());
  assert.equal((await w.held()).rows.length, 2300);
  assert.deepEqual(w.intuit.sent.filter((s) => /^SELECT \* FROM Invoice/.test(s.query)).map((s) => s.query), [1, 1001, 2001].map((n) => `SELECT * FROM Invoice STARTPOSITION ${n} MAXRESULTS 1000`));
});

test("a very large company is left to the hourly pass", async () => {
  const w = world({ books: { Invoice: Array.from({ length: 4100 }, (_, i) => sale(i + 1, "Acme", "2026-09-01", [[BOLT, 1, 1]])) } }), r = said(await w.connect());
  assert.match(r.said, /There are 4,100 papers in it, so the first read comes within the hour\.$/);
  assert.equal(w.intuit.sent.some((s) => /^SELECT \* FROM Invoice/.test(s.query)), false);
  assert.equal((await w.hour()).ok, true);
  assert.equal((await w.held()).rows.length, 4100);
});

test("each hour only what changed: an invoice edited, one deleted, one voided, a payment made and one taken back", async () => {
  const w = world(); said(await w.connect());
  const quiet = await w.hour();
  assert.deepEqual([quiet.ok, quiet.changed], [true, {}]);
  assert.ok(!w.intuit.sent.some((s) => /FROM (Invoice|Payment|Bill|PurchaseOrder)/.test(s.query ?? "")), "nothing but the items and the list of changes was asked for");
  // edited: fewer bolts. New: one more, paid the same hour, though QuickBooks says nothing of the invoice changing
  w.intuit.save("Invoice", sale(2, "Birch Joinery", "2026-11-10", [[BOLT, 30, 0.25]], { DueDate: "2026-12-10" }));
  w.intuit.save("Invoice", sale(3, "Acme Fabrication", "2026-12-20", [[BOLT, 10, 0.25]]));
  await w.hour();
  assert.deepEqual((await w.held()).rows.map((r) => [r.invoice, r.qty, r.open ?? false]), [["1001", 100, false], ["1002", 30, true], ["1003", 10, true]]);
  w.at += 30 * 60_000;
  const three = sale(3, "Acme Fabrication", "2026-12-20", [[BOLT, 10, 0.25]], { Balance: 0 });
  w.intuit.save("Invoice", three); w.at += 20 * 60_000; w.intuit.save("Payment", payment(51, "2026-12-21", 3));
  await w.hour();
  assert.equal((await w.held()).rows.at(-1).paid, "2026-12-21");
  // the first payment is deleted: its invoice is owed again
  w.intuit.save("Invoice", sale(1, "Acme Fabrication", "2026-10-05", [[BOLT, 100, 0.25]], { DueDate: "2026-11-04" })); w.intuit.remove("Payment", 50);
  await w.hour();
  assert.deepEqual([(await w.held()).rows[0].paid, (await w.held()).rows[0].left], [undefined, 2500]);
  w.intuit.remove("Invoice", 2); w.intuit.save("Invoice", { ...three, TotalAmt: 0, Balance: 0, PrivateNote: "Voided", Line: three.Line.map((l) => ({ ...l, Amount: 0 })) });
  await w.hour();
  assert.deepEqual((await w.held()).rows.map((r) => r.invoice), ["1001"], "the deleted one and the voided one are gone");
});

test("credits, refunds, discounts, bundles and another currency", async () => {
  const w = world({ books: { Item: ITEMS, Invoice: [sale(1, "Acme", "2026-10-05", [[BOLT, 100, 1]], { DocNumber: "1001", Line: [{ Amount: 10, DetailType: "DiscountLineDetail", DiscountLineDetail: {} }, { DetailType: "GroupLineDetail", Amount: 0, GroupLineDetail: { Line: [{ Id: "8", Amount: 5, DetailType: "SalesItemLineDetail", SalesItemLineDetail: { ItemRef: ref(3, "Delivery"), Qty: 1, UnitPrice: 5 } }] } }] })],
    CreditMemo: [sale(2, "Acme", "2026-10-09", [[BOLT, 20, 1]], { DocNumber: "CM1001", RemainingCredit: 5 })], RefundReceipt: [sale(3, "Birch", "2026-10-10", [[BOLT, 2, 1]])], SalesReceipt: [sale(4, "Birch", "2026-10-08", [[BOLT, 7, 1]])],
    VendorCredit: [bought(5, "Norden", "2026-10-11", [[BOLT, 10, 0.1]])] } });
  said(await w.connect());
  const { rows, bills } = await w.held();
  assert.deepEqual(rows.map((r) => [r.invoice, r.what, r.qty ?? null, r.cents]), [["1001", "Bolt", 100, 10000], ["1001", "Discount", null, -1000], ["1001", "Delivery", 1, 500], ["1004", "Bolt", 7, 700], ["CM1001", "Bolt", -20, -2000], ["1003", "Bolt", -2, -200]]);
  assert.equal(rows.find((r) => r.invoice === "1004").paid, "2026-10-08", "paid at the counter");
  assert.deepEqual([rows[0].left, rows[4].left], [9000, -500], "a credit left to use is not the invoice of a like number");
  assert.deepEqual(bills.map((b) => [b.cents, b.credit, b.qty]), [[-100, true, -10]]);
  assert.equal(saleRows("Invoice", { ...sale(1, "A", "2026-01-02", [[BOLT, 1, 10]]), ExchangeRate: 1.25 }, new Map(), {})[0].cents, 1250);
  assert.deepEqual(orderRows(bought(1, "N", "2026-01-02", [[BOLT, 1, 1]], { POStatus: "Closed" }), new Map(), new Map(), {}), [], "closed by hand: not waited for");
});

test("a purchase order arrives when its bill is entered, and waits again when that bill is deleted", async () => {
  const w = world(); said(await w.connect());
  const two = (more) => bought(81, "Norden Fastener", "2026-12-01", [[BOLT, 900, 0.1]], { DocNumber: "PO-2", ...more });
  w.intuit.save("PurchaseOrder", two({ POStatus: "Closed", LinkedTxn: [{ TxnId: "71", TxnType: "Bill" }] })); w.intuit.save("Bill", bought(71, "Norden Fastener", "2026-12-18", [[BOLT, 900, 0.1]], { LinkedTxn: [{ TxnId: "81", TxnType: "PurchaseOrder" }] }));
  await w.hour();
  assert.deepEqual((await w.held()).pos.map((p) => p.received), ["2026-10-20", "2026-12-18"]);
  w.intuit.save("PurchaseOrder", two({ POStatus: "Open" })); w.intuit.remove("Bill", 71);
  await w.hour();
  assert.deepEqual([(await w.held()).pos.map((p) => p.received), (await w.held()).bills.length], [["2026-10-20", null], 1]);
});

test("the login: renewed each hour, the new one kept sealed at once, and never in an answer or a log", async () => {
  const w = world(), r = said(await w.connect()), one = w.intuit.token();
  await w.hour(); await w.hour();
  assert.equal(w.intuit.refreshed, 2);
  const [conn] = await w.live.connections("c1");
  assert.notEqual(w.intuit.token(), one);
  assert.deepEqual([unseal(KEY, conn).refresh, unseal(KEY, conn).realm], [w.intuit.token(), REALM]);
  for (const x of [r, conn, await w.store.recent("c1", 50), (await w.call(null, { query: "?live=1" })).data, w.live.begun]) assert.doesNotMatch(JSON.stringify(x), /made-up-(access|refresh|code|app)/);
  // saved before it is used: Intuit fails right after, and the next pass still gets in
  w.intuit.answer = (u) => (u.pathname.endsWith("/query") ? new Response("", { status: 503 }) : null);
  assert.match((await w.hour()).said, /isn't answering right now/);
  w.intuit.answer = null;
  assert.equal((await w.hour()).ok, true);
  // refused in the middle of the hour: one new token, and the read goes on
  w.at += 60_000; w.intuit.expire();
  assert.equal((await w.hour(0)).ok, true);
});

test("two passes at once: the one with the older token reads with the newer", async () => {
  const w = world(); said(await w.connect()); w.at += 2 * 3600_000;
  const stale = (await w.live.connections("c1"))[0];
  await w.hour(0);
  const old = { ...w.live, connections: (() => { let first = true; return async (c) => { if (first) { first = false; return [stale]; } return w.live.connections(c); }; })() };
  const [r] = await readLive({ store: w.store, live: old, key: KEY, env: w.settings, read: readAnyFile, now: () => new Date(w.at), reach: w.reach });
  assert.equal(r.ok, true, r.said);
});

test("taken out inside QuickBooks: said in words, what it brought stays, and connecting again carries on", async () => {
  const w = world(); said(await w.connect()); const before = (await w.held()).rows;
  w.intuit.lapse();
  const r = await w.hour();
  assert.deepEqual([r.ok, r.said], [false, "QuickBooks no longer lets me in. Press Connect QuickBooks and say yes again. What it brought before is still here."]);
  assert.deepEqual((await w.held()).rows, before);
  const again = said(await w.connect());
  assert.match(again.said, /^QuickBooks lets me in again/);
  assert.deepEqual([w.live.all.size, again.live.list[0].said, (await w.held()).rows.length], [1, null, before.length]);
});

test("turned off: our login is deleted, Intuit is told, and what it brought stays", async () => {
  const w = world(), { live } = said(await w.connect()), token = w.intuit.token(), before = (await w.held()).rows.length;
  const r = said(await w.call({ live: { do: "off", id: live.list[0].id } }));
  assert.match(r.said, /^Off\. My way into QuickBooks, Invented Works is deleted, and I told QuickBooks to close it too\. What it brought stays here\.$/);
  assert.deepEqual([w.live.all.size, w.intuit.revoked, (await w.held()).rows.length], [0, [token], before]);
  assert.equal(await w.hour(), undefined);
  // Intuit out of reach: off all the same, and said
  const x = world(), id = said(await x.connect()).live.list[0].id;
  x.intuit.answer = () => { throw new Error("no network"); };
  assert.match(said(await x.call({ live: { do: "off", id } })).said, /couldn't reach QuickBooks to say so.*under Apps/);
  assert.equal(x.live.all.size, 0);
});

test("the way back opens once, for the person and business it was given to, for ten minutes", async () => {
  const w = world({ users: { t1: "c1", t2: "c2", t3: "c1" } }), away = await w.go(), state = away.searchParams.get("state"), yes = () => ({ state, code: w.intuit.code(), realmId: REALM });
  assert.deepEqual([away.origin + away.pathname, away.searchParams.get("redirect_uri"), away.searchParams.get("scope")], ["https://appcenter.intuit.com/connect/oauth2", QBO_ENV.QBO_REDIRECT_URI, "com.intuit.quickbooks.accounting"]);
  assert.ok(!JSON.stringify([...w.live.begun]).includes(state), "only its hash is kept");
  for (const token of ["t2", "t3"]) assert.equal((await w.back(yes(), { token })).status, 422, "another business, or another person of the same one");
  assert.equal((await w.back({ ...yes(), state: "guessed" })).status, 422);
  assert.equal((await w.back({ code: w.intuit.code(), realmId: REALM })).status, 422);
  assert.equal(w.intuit.sent.length, 0, "nothing was asked of Intuit for any of them");
  assert.equal((await w.back(yes())).status, 200);
  const again = await w.back(yes());
  assert.deepEqual([again.status, again.data.say], [422, "That way back from QuickBooks was used already, or it ran out. Nothing was kept. Press Connect QuickBooks again."]);
  const late = (await w.go()).searchParams.get("state"); w.at += 10 * 60_000;
  assert.equal((await w.back({ state: late, code: w.intuit.code(), realmId: REALM })).status, 422);
  // said no at Intuit, or came back with something else
  for (const more of [{ error: "access_denied" }, { code: w.intuit.code(), realmId: "1/../2" }, { realmId: REALM }]) assert.match((await w.back({ state: (await w.go()).searchParams.get("state"), ...more })).data.say, /didn't connect it, so nothing was kept/);
});

test("books that can't be opened are kept nowhere, and the yes is handed back", async () => {
  const w = world(); w.intuit.answer = (u) => (u.pathname.endsWith("/query") ? new Response("{}", { status: 403 }) : null);
  const r = await w.connect();
  assert.equal(r.status, 422); assert.match(r.data.say, /Someone who can see all of them there needs to press Connect QuickBooks\. Nothing was kept\.$/);
  assert.deepEqual([w.live.all.size, w.intuit.revoked.length], [0, 1]);
});

test("hidden and refused until live connections are on, LIVE_KEY is set and Intuit's keys are all set", async () => {
  for (const env of [{ HUBRIS_LIVE: "" }, { LIVE_KEY: "" }, { QBO_CLIENT_ID: "" }, { QBO_CLIENT_SECRET: "" }, { QBO_REDIRECT_URI: "" }]) {
    const w = world({ env });
    assert.notEqual((await w.call(null, { query: "?live=1" })).data.live?.quickbooks, true, JSON.stringify(env));
    for (const body of [{ do: "quickbooks" }, { do: "quickbooks_back", state: "x", code: "y", realmId: "1" }]) assert.equal((await w.call({ live: body })).status, 400, JSON.stringify(env));
    assert.equal(w.intuit.sent.length, 0);
  }
  // keys taken away later: what is connected waits, untouched
  const w = world(); said(await w.connect()); w.settings.QBO_CLIENT_SECRET = "";
  assert.equal(await w.hour(), undefined);
  assert.equal((await w.live.connections("c1"))[0].said, null);
});

test("only the owner: nobody they added sees it or uses it, and a setup sitting can't", async () => {
  const w = world({ people: ["manager", "sales", "office", "warehouse"] });
  for (const token of ["manager", "sales", "office", "warehouse"]) for (const [body, query] of [[null, "?live=1"], [{ live: { do: "quickbooks" } }], [{ live: { do: "quickbooks_back", state: "x" } }], [{ live: { do: "off", id: "x" } }]]) {
    const r = await w.call(body, { token, query });
    assert.deepEqual([r.status, r.data.say], [403, NOT_YOURS], token);
  }
  assert.equal(mayInSitting("POST", "https://x/api/owner", { live: { do: "quickbooks" } }), false);
});

test("a week on, all of it is read again; so it is when a list of changes comes back full", async () => {
  const w = world(); said(await w.connect());
  // a customer renamed: QuickBooks doesn't call their invoices changed
  const renamed = sale(1, "Acme Fabrication Inc", "2026-10-05", [[BOLT, 100, 0.25]], { DueDate: "2026-11-04", Balance: 0 });
  w.at += 60 * 60_000 * 24 * 7; await w.hour(0);
  assert.ok(w.intuit.sent.some((s) => /FROM Invoice STARTPOSITION 1 /.test(s.query ?? "")));
  for (let i = 100; i < 1200; i++) w.intuit.save("Invoice", sale(i, "Acme", "2026-12-01", [[BOLT, 1, 1]]));
  w.intuit.save("Invoice", renamed); w.intuit.remove("Invoice", 2);
  await w.hour();
  assert.equal((await w.held()).rows.length, 1101);
});

test("books half emptied at once are believed only when the next pass sees the same", async () => {
  const w = world({ books: { Invoice: Array.from({ length: 30 }, (_, i) => sale(i + 1, "Acme", "2026-09-01", [[BOLT, 1, 1]])) } }); said(await w.connect());
  w.at += 8 * 86400_000; for (let i = 1; i <= 25; i++) w.intuit.remove("Invoice", i);
  assert.match((await w.hour()).said, /More than half .* I've kept what I had/);
  assert.equal((await w.held()).rows.length, 30);
  assert.equal((await w.hour()).said, null);
  assert.equal((await w.held()).rows.length, 5);
});

test("an export the owner sent before is not counted twice, and one sent after joins", async () => {
  const text = "Invoice No,Invoice Date,Customer,Product,Qty,Unit Price,Amount\n1001,2026-10-05,Acme Fabrication,Bolt,100,0.25,25.00\n900,2026-01-05,Acme Fabrication,Bolt,60,0.25,15.00\n";
  const w = world(); assert.equal((await w.call({ file: { name: "old.csv", text } })).status, 200);
  said(await w.connect());
  assert.deepEqual((await w.held()).rows.map((r) => r.invoice), ["900", "1001", "1002", "1002"]);
});

test("the database: a state is taken in one statement, only for its own person, and old ones are cleared", async () => {
  const seen = [], q = new Proxy({}, { get: (_t, k) => (k === "then" ? (ok) => ok({ data: [{ id: "h" }], error: null }) : (...a) => { seen.push([k, ...a]); return q; }) });
  const live = supabaseLiveStore({ from: (t) => { seen.push(["from", t]); return q; } });
  assert.equal(await live.take("h", { client_id: "c1", user_id: "u" }, "2026-12-21T00:00:00Z"), true);
  assert.deepEqual(seen, [["from", "hubris_live_starts"], ["delete"], ["eq", "id", "h"], ["eq", "client_id", "c1"], ["eq", "user_id", "u"], ["gt", "until", "2026-12-21T00:00:00Z"], ["select", "id"]]);
});

// ── QuickBooks beside a file the owner uploads: the four faults of a folder beside uploads (docs/build/LIVE.md), each put to it ──
const LINE = "Customer,Date,Invoice,Item,Code,Qty,Price,Amount\n", up = (w, text, name = "mine.csv") => w.call({ file: { name, text: LINE + text } });
const total = async (w, who) => (await w.held()).rows.filter((r) => r.who === who).reduce((t, r) => t + r.cents, 0);
/** Another file of theirs, about somebody the books don't have, so that nothing here is taken for the books' own export run again. */
const OTHERS = "Cedar Yard,2026-10-12,C-1,Rope,R1,5,10,50\nCedar Yard,2026-10-19,C-2,Rope,R1,6,10,60\nCedar Yard,2026-11-02,C-3,Rope,R1,7,10,70\n";

test("an upload beside QuickBooks: the books stand over it, whichever came first and however late it is sent", async () => {
  const old = "Acme Fabrication,2026-10-05,1001,Bolt,B1,90,0.25,22.50\n" + OTHERS;
  const after = world(); said(await after.connect()); said(await up(after, old));
  const before = world(); said(await up(before, old)); said(await before.connect());
  for (const w of [after, before]) { assert.equal(await total(w, "Acme Fabrication"), 2500, "100 bolts, as QuickBooks has it"); assert.equal(await total(w, "Cedar Yard"), 18000, "and what only the file holds is kept"); }
});

test("a sale in both counts once: with no number on the file, a figure corrected since, or the same number under other letters", async () => {
  for (const line of ["Acme Fabrication,2026-10-05,,Bolt,B1,100,0.25,25.00\n", "Acme Fabrication,2026-10-05,,Bolt,B1,90,0.25,22.50\n", "Acme Fabrication,2026-10-05,SO1001,Bolt,B1,100,0.25,25.00\n"]) {
    for (const first of [true, false]) {
      const w = world(); if (first) said(await w.connect()); said(await up(w, line + OTHERS)); if (!first) said(await w.connect());
      assert.equal(await total(w, "Acme Fabrication"), 2500, `${line} ${first ? "sent after" : "sent before"}`); assert.equal(await total(w, "Cedar Yard"), 18000);
    }
  }
});

test("a second order the same day under a number of its own is a second order, and one number half a year on is another invoice", async () => {
  const w = world(); said(await w.connect());
  said(await up(w, "Acme Fabrication,2026-10-05,7001,Bolt,B1,100,0.25,25.00\nAcme Fabrication,2026-04-01,1001,Bolt,B1,10,0.25,2.50\n" + OTHERS));
  assert.equal(await total(w, "Acme Fabrication"), 2500 + 2500 + 250);
});

test("only a file that says at least four fifths of what the books say, on the days they cover, is taken for the books' own export: the rest of it goes, as an invoice deleted since does", async () => {
  const same = "Acme Fabrication,2026-10-05,1001,Bolt,B1,100,0.25,25.00\nBirch Joinery,2026-11-10,1002,Bolt,B1,40,0.25,10.00\nBirch Joinery,2026-11-10,1002,Steel:Plate,Steel:Plate,2,80,160.00\n", gone = "Cedar Yard,2026-10-12,1009,Bolt,B1,5,10,50\n";
  const w = world(), books = BOOKS(); books.Invoice.push(sale(3, "Acme Fabrication", "2026-10-20", [[BOLT, 8, 0.25]]), sale(4, "Acme Fabrication", "2026-10-27", [[BOLT, 9, 0.25]]));
  const x = world({ books }); said(await x.connect());
  said(await up(x, same + "Acme Fabrication,2026-10-20,1003,Bolt,B1,8,0.25,2\nAcme Fabrication,2026-10-27,1004,Bolt,B1,9,0.25,2.25\n" + gone)); assert.equal(await total(x, "Cedar Yard"), 0);
  said(await w.connect()); said(await up(w, same + gone)); assert.equal(await total(w, "Cedar Yard"), 5000, "three lines of four are not enough to say so");
});

test("QuickBooks is offered by itself: a storage folder and a database are not there, and not answered, until their own setting is on", async () => {
  const w = world(), shown = said(await w.call(null, { query: "?live=1" })).live;
  assert.deepEqual(shown, { list: [], quickbooks: true });
  for (const live of [{ do: "on", folder: { address: "s3.example.com" } }, { do: "look", database: { address: "db.example.com" } }, { do: "database", ticket: "x", tables: ["y"] }]) assert.equal((await w.call({ live })).status, 400, live.do);
  assert.deepEqual(said(await world({ env: { HUBRIS_LIVE_OTHER: "on" } }).call(null, { query: "?live=1" })).live, { list: [], quickbooks: true, others: true });
});
