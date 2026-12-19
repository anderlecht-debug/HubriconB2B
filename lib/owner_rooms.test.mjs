// The owner app cut to three rooms (docs/history/SPEC.md section 10, 2026-12-12). Hagen: "I want it to be clutter-free.
// Not a ton of tabs, 3 max. And just as simple and easy as possible." Today, Yours and the Record as tabs since
// 2026-12-18, Settings behind the person's initial; no ordering, no Ask
// box, no Bookings anywhere in the app; Yours shows each list the owner built with their own AI, in their own words,
// with Take it out; and Today's one line for the month comes from the month proof (engine golive.month_proof).
// On Henderson Supply's invented files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importPurchaseOrders, importStockSheet } from "./stock.js";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importBills, importInvoices } from "./importer.js";
import { readStatement } from "./bank.js";
import { handleArrival } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { ROOMS, ownerView } from "./owner.js";
import { monthLine, ownerPage, yoursRoom } from "./owner_page.js";
import { PROVEN_CENTS, monthOf, monthProof } from "./owner_month.js";
import { aiView, dropOwn, itemWords, yoursView } from "./owner_yours.js";
import { readOwn } from "./own.js";
import { handleOwner } from "./owner_route.js";

const { files, golden } = build();
const DAY = 86400000;
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
const setup = JSON.parse(files[`${PREFIX}setup.json`]);
const at = T0.toISOString();
const ROWS = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
const henderson = (extra = {}) => ({
  setup,
  invoices: { name: `${PREFIX}invoice-lines.csv`, rows: ROWS, at },
  bills: { name: `${PREFIX}supplier-bills.csv`, rows: importBills(files[`${PREFIX}supplier-bills.csv`]).rows, at },
  statement: { name: `${PREFIX}bank-statement.csv`, rows: readStatement(files[`${PREFIX}bank-statement.csv`]).rows, at },
  stock_count: { name: `${PREFIX}stock-count.csv`, rows: importStockSheet(files[`${PREFIX}stock-count.csv`]).rows, at },
  purchase_orders: { name: `${PREFIX}purchase-orders.csv`, rows: importPurchaseOrders(files[`${PREFIX}purchase-orders.csv`]).rows, at },
  ...extra,
});
// two lists the owner built with their own AI, as the connector saves them (lib/mcp/own.js through lib/own.js readOwn)
const OWN = [
  { name: "Fryer oil watch", asked: "Every Monday, show me anyone who buys fryer oil and hasn't in two weeks", measure: "days_since_item", op: "over", value: 14, item: "fryer oil", every: "monday" },
  { name: "Spending less", asked: "Who's spending a lot less with me than usual?", measure: "spend_change_pct", op: "under", value: -30, every: "day" },
].map((raw) => ({ ...readOwn(raw, { rows: ROWS }).own, made_at: "2026-11-29T16:00:00.000Z" }));

async function read(extra) {
  const store = memoryStore({ clients: { h: henderson(extra) } });
  await handleArrival({ store, clientId: "h", kind: "file", now: T0 });
  return store;
}
const viewOf = async (store, now = T0, more = {}) => ownerView({ inputs: await store.inputs("h"), calls: await store.calls("h"), record: await store.record("h"), log: await store.recent("h"), owner: { name: "Dale" }, now, ...more });
const text = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&");

test("exactly three tabs, named Today, Yours and Record, on every page of the app, and Settings in the menu", async () => {
  assert.deepEqual(ROOMS, [{ key: "home", name: "Today" }, { key: "yours", name: "Yours" }, { key: "record", name: "Record" }]);
  const v = await viewOf(await read());
  for (const room of ["home", "yours", "record", "wiring", "account"]) {
    const html = ownerPage({ ...v, account: v.account ?? null }, { room, width: 1120, height: 780 });
    assert.deepEqual([...html.matchAll(/<a class="ow-tab(?: is-here)?" [^>]*>([^<]+)<\/a>/g)].map((m) => m[1]), ["Today", "Yours", "Record"], room);
    assert.deepEqual([...html.matchAll(/<a class="ow-menu-i(?: is-here)?" [^>]*><b>([^<]+)<\/b>/g)].map((m) => m[1]), ["Settings"], room);
  }
  // on a phone the same three tabs, drawn along the bottom by the stylesheet
  const phone = ownerPage(v, { room: "home", width: 366, height: 700, phone: true });
  assert.equal((phone.match(/class="ow-tab(?: is-here)?"/g) ?? []).length, 3);
});

test("no ordering, no Ask bar and no Bookings anywhere in the app's HTML", async () => {
  const store = await read({ own: { name: "Your own", rows: OWN, at } });
  const views = [await viewOf(store), await viewOf(store, new Date(T0.getTime() + 12 * DAY)),
    ownerView({ inputs: null, owner: { setup: { ...setup, steps: { opened_at: at } } }, now: T0 }),
    ownerView({ inputs: null, owner: { setup: { business: setup.business, steps: {} } }, now: T0 }),
    ownerView({ inputs: { ...(await store.inputs("h")), setup: { business: setup.business, steps: {} } }, owner: { name: "Dale" }, now: T0 }),
    { ...(await viewOf(store, T0, { account: golden.slipping.account })) }];
  const GONE = [/ask-bar|data-ask|Ask Hubris|ask-mic|SpeechRecognition|Ask out loud/i, /ordering page|data-ordering|data-order-|Repeat last order|op-form/i,
    /Bookings|data-booking|Add a booking|au-path/, /data-paste|Type it up|Paste it|AN ORDER BY TEXT/, /postal address/i, /data-find|GO TO AN ACCOUNT/, /data-takeover|Take this over/, /Scorecard|Activity/];
  for (const v of views) {
    for (const room of v.state === "setup" ? ["home"] : ["home", "yours", "record", "wiring", ...(v.account ? ["account"] : [])]) {
      const html = ownerPage(v, { room, width: 1120, height: 780 });
      for (const re of GONE) assert.doesNotMatch(html, re, `${v.state} ${room}: ${html.match(re)?.[0]}`);
    }
  }
  const app = readFileSync(new URL("../app.html", import.meta.url), "utf8");
  for (const re of GONE) assert.doesNotMatch(app, re);
});

test("Today, top to bottom: the sentence, their own lists, what's low, the customers, then the tree; the Record is its own tab", async () => {
  const v = await viewOf(await read({ own: { name: "Your own", rows: OWN, at } }), T0, { owner: { name: "Dale", started_at: "2026-10-01T12:00:00.000Z" } });
  const html = ownerPage(v, { room: "home", width: 1120, height: 780 });
  // nothing Hubris would do on its own waits on Today (Hagen, 2026-12-19: "Only what owners name or keep"); the month's
  // line is back, counted from what the owner's kept lists brought, and a list of quiet accounts brings nothing to count
  assert.ok(!html.includes('<section class="ow-waiting"'));
  assert.ok(html.includes('<section class="ow-month" data-month aria-label="This month"><p class="ow-month-l"><b class="ow-money">$0</b> of $1,000 proven this month so far.</p>'));
  assert.equal(v.month.reading, undefined, "no list of costs or prices is kept here, so none is being read");
  const order = ['<p class="ow-line" data-live>', 'data-own aria-labelledby="ow-own-h"', 'data-stock aria-labelledby="ow-stock-h"', 'aria-labelledby="ws-customers-h"',
    '<h2 class="ow-tree-h">Your customers</h2>', '<figure class="ow-tree"'];
  const where = order.map((s) => html.indexOf(s));
  assert.ok(where.every((i) => i > 0), JSON.stringify(where));
  assert.deepEqual([...where].sort((a, b) => a - b), where, "in that order");
  // the Record left the foot of Today for its own tab (2026-12-18)
  assert.ok(!html.includes("data-record"));
  const record = ownerPage(v, { room: "record", width: 1120 });
  assert.ok(record.includes('data-built aria-labelledby="rc-built-h"'), "the Record: what was built for the owner");
  const said = text(record).replace(/\s+/g, " ");
  assert.ok(said.includes("BUILT FOR YOU · 2 Two things built for you, each kept by you. Fryer oil watch · kept Nov 29, 2026 You asked: “Every Monday,"), said.slice(0, 600));
});

test("on the old moves, Today's month line comes from the month proof: the month from the charge at signing, and the calls made in it", async () => {
  // the old moves' machinery (lib/agent.js OWN_MOVES), kept on here until that code and its billing are taken out
  const store = await read({ setup: { ...setup, own_moves: true } });
  const started = "2026-10-01T12:00:00.000Z";
  const v = await viewOf(store, T0, { owner: { name: "Dale", started_at: started } });
  const proof = monthProof({ calls: await store.calls("h"), startedAt: started, now: T0 });
  assert.deepEqual(v.month, proof, "the view's line is the month proof, as is");
  assert.ok(ownerPage(v, { room: "home" }).includes(monthLine(proof)), "drawn as it is");
  // month 3 runs Nov 30 12:00 to Dec 30: the first file's calls, sealed Nov 30 at 15:00, are in it and none is graded yet
  assert.equal(proof.k, 3);
  assert.deepEqual([proof.start, proof.end], ["2026-11-30T12:00:00.000Z", "2026-12-30T12:00:00.000Z"]);
  assert.equal(proof.cents, 0);
  assert.equal(proof.pending, (await store.calls("h")).length);
  assert.deepEqual(proof.line, { money: "$0", rest: " of $1,000 proven this month so far." });
  assert.equal(proof.note, `This month runs Nov 30 to Dec 29. It is charged only once it reaches $1,000 on your own numbers. ${proof.pending} of this month's moves aren't graded yet.`);
  assert.equal(PROVEN_CENTS, JSON.parse(readFileSync(new URL("../data/offer.json", import.meta.url), "utf8")).proven_to_charge_usd * 100, "the offer's own figure");
  // the blue is the money alone
  assert.match(monthLine(proof), /^<section class="ow-month" data-month aria-label="This month"><p class="ow-month-l"><b class="ow-money">\$0<\/b> of \$1,000 proven this month so far\.<\/p>/);
});

test("the month proof counts as the engine's does: made in the month, graded landed, at its credit; an order on an ordering page counts nothing", () => {
  const start = "2026-11-02T12:00:00.000Z";
  const now = new Date("2026-12-10T12:00:00Z");   // month 2: Dec 2 12:00 to Jan 1 12:00
  const call = (id, issued, state, cents = 0, measured = true) => ({ id, issued_at: issued, state, credited_cents: cents, ...(measured ? { measured: { at: "2026-12-09T00:00:00Z" } } : {}) });
  const calls = [
    call("in-landed", "2026-12-03T15:00:00Z", "landed", 64000),
    call("in-landed-2", "2026-12-04T15:00:00Z", "landed", 41000),
    call("in-missed", "2026-12-03T16:00:00Z", "missed", 0),
    call("in-out", "2026-12-05T15:00:00Z", "out"),
    call("in-waiting", "2026-12-06T15:00:00Z", "needs_yes"),
    call("before", "2026-11-28T15:00:00Z", "landed", 90000),              // month 1's, graded in December: not this month's
    call("unmeasured", "2026-12-03T15:00:00Z", "landed", 5000, false),    // no measurement on file: counts nothing
  ];
  const orders = [{ at: "2026-12-04T15:00:00Z" }, { at: "2026-12-05T15:00:00Z", note: "Typed by Hubris from a message" }, { at: "2026-11-29T15:00:00Z" }];
  const p = monthProof({ calls, orders, setup: { order_entry: { minutes_per_order: 6, hourly_usd: 30 } }, startedAt: start, now });
  assert.equal(p.k, 2);
  assert.equal(p.cents, 64000 + 41000, "two landed calls; the order placed on the page counts nothing, as in the charge (engine golive.month_proof)");
  assert.equal(p.pending, 2, "out and waiting: not graded yet");
  assert.deepEqual(p.line, { money: "$1,050", rest: " of $1,000 proven this month so far." });
  // the first month is paid at signing, and says so
  const first = monthProof({ calls, startedAt: start, now: new Date("2026-11-20T12:00:00Z") });
  assert.equal(first.k, 1);
  assert.equal(first.note, "Your first month is paid. From Dec 2, a month is charged only once it has brought you $1,000 in sales or savings.");
  assert.equal(first.cents, 90000, "month 1's own call");
  // before a card is on file there is no such month: the calendar month, and no fee named
  const none = monthProof({ calls, now });
  assert.equal(none.k, null);
  assert.deepEqual(none.line, { money: "$1,050", rest: " proven in December so far." });
  assert.doesNotMatch(none.note, /\$1,000|charged/);
  assert.deepEqual(monthOf(new Date("2026-12-10T12:00:00Z"), "2027-01-01T00:00:00Z"), monthOf(new Date("2026-12-10T12:00:00Z")), "a start in the future is no month yet");
});

test("Yours shows each saved list in the owner's own words, what it showed on their latest files, and Take it out", async () => {
  const v = await viewOf(await read({ own: { name: "Your own", rows: OWN, at } }));
  assert.deepEqual(v.yours.lists.map((l) => [l.name, l.asked]), OWN.map((o) => [o.name, o.asked]));
  const html = ownerPage(v, { room: "yours", width: 1120 });
  assert.ok(html.includes('class="ow-tab is-here" href="#yours"'));
  for (const o of OWN) {
    assert.ok(html.includes(`<p class="yr-asked">You asked: “${o.asked.replace(/'/g, "&#39;")}”</p>`), o.name);
    assert.ok(html.includes(`<button class="ow-save" type="button" data-own-drop="${o.name}">Take it out</button>`), o.name);
  }
  const fryer = v.yours.lists.find((l) => l.name === "Fryer oil watch");
  assert.ok(fryer.total > 0 && html.includes(`<p class="ow-tag">LAST SHOWN · ${fryer.total}</p>`), "what it shows on their latest files");
  assert.ok(html.includes("From your own invoices, to Nov 30."));
  // Try next (paste into your AI) is gone: what is ready is kept with a tap, here (2026-12-13)
  assert.ok(!("tryNext" in v.yours) && !html.includes("TRY NEXT") && !html.includes("data-copy="));
  // the two kept ones are not proposed again; the lists ready are the rest, each with Keep
  const names = v.yours.proposed.map((p) => p.name);
  assert.ok(!names.includes("Fryer oil watch") && !names.includes("Spending less"), names.join(", "));
  for (const p of v.yours.proposed) assert.ok(html.includes(`<button class="ow-yes" type="button" data-own-keep="${p.key}">Keep</button>`), p.key);
  assert.doesNotMatch(text(html), /!/);
});

test("Yours with nothing kept: three lists ready, each with today's names and Keep, and one line offering the owner's AI", async () => {
  const v = await viewOf(await read());
  const html = yoursRoom(v);
  assert.match(html, /<h1 class="ow-greeting">Yours<\/h1><p class="ow-line">Three lists are ready for you, worked out on your own invoices\. Keep the ones you want, and each shows on Today\.<\/p>/);
  assert.ok(!html.includes("data-own-drop") && !html.includes("data-copy="));
  assert.equal((html.match(/data-own-keep="/g) ?? []).length, 3);
  assert.ok(html.includes('<p class="ow-tag" id="yr-ready-h">READY FOR YOU · 3</p>'));
  // the first: who buys the item most accounts buy again and again and hasn't in twice the gap most of them keep, by name
  // the first: what Hubris found in the files, offered as a list to keep instead of a price it would raise itself
  const [prices] = v.yours.proposed;
  assert.equal(prices.from, "found");
  assert.equal(prices.asked, "Whose prices haven't moved while my cost went up?");
  assert.ok(prices.total > 0 && html.includes(`<p class="ow-tag">TODAY · ${prices.total}</p>`));
  assert.ok(html.includes(`<li><b>${prices.rows[0].who}</b>: `));
  // the owner's own AI: one line, offered, never needed, and the way to it is Settings
  assert.match(html, /<p class="ow-note yr-ai-l">Use Claude, ChatGPT or another AI\? <a href="#wiring">Connect it in Settings<\/a> and ask for more lists in your own words\. Nothing here needs it\.<\/p>/);
  assert.ok(!html.includes("data-mcp-open"), "no connect button in Yours: Settings has it");
});

test("the owner's words for an item; the connection says when it was last used, never what was asked", async () => {
  assert.equal(itemWords("Fryer oil, 35 lb jug"), "fryer oil");
  assert.equal(itemWords("BBQ sauce, 1 gal"), "BBQ sauce");
  // the connector's log (time and tool) through the store
  const store = memoryStore({ clients: { h: { mcp_log: [
    { at: "2026-12-01T16:04:00.000Z", method: "tools/call", tool: "slipping_accounts" }, { at: "2026-12-02T15:12:00.000Z", method: "tools/call", tool: "my_own" },
    { at: "2026-12-02T15:13:00.000Z", method: "tools/list", tool: null }] } } });
  assert.equal(await store.llmState("h"), null, "no key made yet");
  await store.log({ client_id: "h", at: "2026-12-01T16:00:00.000Z", trigger: "owner", what: "mcp_key", detail: {} });
  const s = await store.llmState("h");
  assert.deepEqual(s, { on: true, made: "2026-12-01T16:00:00.000Z", since: "2026-12-01T16:04:00.000Z", last: { at: "2026-12-02T15:12:00.000Z", tool: "my_own" } });
  assert.equal(aiView(s).said, "Connected. Last used Dec 2 at 9:12 AM, when it read yours.");
  assert.equal(aiView({ on: true, made: "x", since: null, last: null }).said, "Your key is made. Your AI hasn't used it yet.");
  assert.equal(aiView({ on: true, last: { at: "2026-12-02T15:12:00.000Z", tool: "a_tool_named_later" } }).said, "Connected. Last used Dec 2 at 9:12 AM.", "a tool it doesn't know is said by its time alone");
  await store.log({ client_id: "h", at: "2026-12-03T10:00:00.000Z", trigger: "owner", what: "mcp_off", detail: {} });
  assert.deepEqual(await store.llmState("h"), { on: false });
  assert.equal(aiView({ on: false }).said, "Not connected yet.");
  assert.deepEqual(yoursView({ own: [], inputs: null, asOf: null, llm: null }).lists, []);
});

// ── the route ──
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" };
const db = () => fakeDb({
  clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson", retainer_started_at: "2026-10-01T12:00:00.000Z" }, { id: B, company_name: "Other Foods", contact_name: "Pat" }],
  client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }],
}, { sessions: { "tok-a": { id: "ua" }, "tok-b": { id: "ub" } } });
const call = (deps, token, body) => handleOwner(new Request("https://www.hubricon.com/api/owner", {
  method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }), deps);

test("the route: the month counts from the card's charge, and Take it out removes one list, for its own business only", async () => {
  // the month counts the old moves (lib/agent.js OWN_MOVES), kept on here until that code and its billing are taken out
  const old = { ...setup, own_moves: true };
  const store = memoryStore({ clients: { [A]: henderson({ setup: old, own: { name: "Your own", rows: OWN, at } }), [B]: henderson({ setup: { ...old, business: "Other Foods" }, own: { name: "Your own", rows: OWN, at } }) } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  const deps = { env: ENV, db: db(), makeStore: () => store, now: () => T0 };
  const { view } = await (await call(deps, "tok-a")).json();
  assert.equal(view.month.k, 3, "from retainer_started_at, the charge at signing");
  assert.equal((await (await call(deps, "tok-b")).json()).view.month, null, "no card on file and nothing counted: no month can be charged, so no line is drawn");
  // Take it out: gone from Yours and from Today, its words kept in the log, the other business untouched
  const r = await call(deps, "tok-a", { own: { do: "drop", name: "spending LESS" } });
  assert.equal(r.status, 200);
  const out = await r.json();
  assert.equal(out.said, "Taken out: Spending less. It no longer shows on Today.");
  assert.deepEqual(out.view.yours.lists.map((l) => l.name), ["Fryer oil watch"]);
  assert.ok(!ownerPage(out.view, { room: "home" }).includes("Spending less"));
  assert.deepEqual((await store.inputs(A)).own.map((o) => o.name), ["Fryer oil watch"]);
  assert.deepEqual((await store.inputs(B)).own.map((o) => o.name), ["Fryer oil watch", "Spending less"], "another business's lists are its own");
  const logged = store.logs.find((l) => l.what === "own_dropped");
  assert.equal(logged.client_id, A);
  assert.deepEqual(logged.detail.own, OWN[1], "what it was, kept");
  // one that isn't there, or a request that isn't a drop
  const again = await call(deps, "tok-a", { own: { do: "drop", name: "Spending less" } });
  assert.deepEqual([again.status, (await again.json()).say], [404, "That one isn't in Yours any more."]);
  assert.equal((await call(deps, "tok-a", { own: { do: "save", name: "x" } })).status, 400);
  assert.deepEqual(dropOwn(OWN, "nope"), { say: "That one isn't in Yours any more." });
  // the Ask box is gone: nothing answers it, and no question is logged
  const ask = await call(deps, "tok-a", { ask: "who is slipping?" });
  assert.deepEqual([ask.status, (await ask.json()).say], [400, "Not here."]);
  assert.ok(!store.logs.some((l) => l.what === "asked"));
});
