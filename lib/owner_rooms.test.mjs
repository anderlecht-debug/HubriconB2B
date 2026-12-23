// The owner app's two tabs (Hagen, 2026-12-19, "Yes." to "Today, for what's happening, and Build, for what Hubris has
// made for the business"), Settings behind the person's initial; no ordering, no Ask
// box, no Bookings anywhere in the app; Build shows each list the owner built with their own AI, in their own words,
// with Take it out; and nothing on Today counts dollars toward a month (the month's count left on 2026-12-21).
// On Henderson Supply's invented files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importPurchaseOrders, importStockSheet } from "./stock.js";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { readStatement } from "./bank.js";
import { handleArrival } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { ROOMS, ownerView } from "./owner.js";
import { builtRoom, ownerPage } from "./owner_page.js";
import { aiView, dropOwn, itemWords, yoursView } from "./owner_yours.js";
import { HELD, RECALLED, readOwn } from "./own.js";
import { keepVersion } from "./argo.js";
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
const viewOf = async (store, now = T0, more = {}) => ownerView({ inputs: await store.inputs("h"), log: await store.recent("h"), owner: { name: "Dale" }, now, ...more });
const text = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&");

test("exactly three tabs, Today, Build and Your business, on every page of the app, and Settings in the menu", async () => {
  assert.deepEqual(ROOMS, [{ key: "home", name: "Today" }, { key: "built", name: "Build" }, { key: "business", name: "Your business" }]);
  const v = await viewOf(await read());
  for (const room of ["home", "built", "yours", "record", "wiring", "account"]) {
    const html = ownerPage({ ...v, account: v.account ?? null }, { room, width: 1120, height: 780 });
    assert.deepEqual([...html.matchAll(/<a class="ow-tab(?: is-here)?" [^>]*>([^<]+)<\/a>/g)].map((m) => m[1]), ["Today", "Build", "Your business"], room);
    assert.equal((html.match(/<form class="ow-find" role="search" data-business-search/g) ?? []).length, 1, `${room}: one search box, in the bar`);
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
    for (const room of v.state === "setup" ? ["home"] : ["home", "built", "wiring", ...(v.account ? ["account"] : [])]) {
      const html = ownerPage(v, { room, width: 1120, height: 780 });
      for (const re of GONE) assert.doesNotMatch(html, re, `${v.state} ${room}: ${html.match(re)?.[0]}`);
    }
  }
  const app = readFileSync(new URL("../app.html", import.meta.url), "utf8");
  for (const re of GONE) assert.doesNotMatch(app, re);
});

test("Today is what is open, their own lists and the week's work, each a folder; the customers and the tree are on Your business", async () => {
  const v = await viewOf(await read({ own: { name: "Your own", rows: OWN, at } }), T0, { owner: { name: "Dale", started_at: "2026-10-01T12:00:00.000Z" } });
  const html = ownerPage(v, { room: "home", width: 1120, height: 780 });
  // nothing Hubris would do on its own waits on Today (Hagen, 2026-12-19: "Only what owners name or keep"), and no line
  // counts dollars toward a month (Hagen, 2026-12-21: "Everything from the old offer needs to be obliterated")
  assert.ok(!html.includes('<section class="ow-waiting"'));
  assert.ok(!html.includes("data-month") && !html.includes("brought in this month"));
  assert.equal(v.month, undefined);
  const order = ['data-td-folder="open"', 'data-td-folder="handled"', ...OWN.map((o) => `data-td-folder="list:${o.name}"`), 'data-td-folder="card:orders"', "data-tp-middle", "data-tp-right"];
  const where = order.map((s) => html.indexOf(s));
  assert.ok(where.every((i) => i > 0), JSON.stringify(where));
  assert.deepEqual([...where].sort((a, b) => a - b), where, "in that order");
  const root = ownerPage({ ...v, businessMap: { html: "" } }, { room: "business", root: true, width: 1120, height: 780 });
  for (const s of ['aria-labelledby="ws-customers-h"', '<figure class="ow-tree"']) assert.ok(!html.includes(s) && root.includes(s), s);
  // what was built is its own tab, Build (2026-12-19): each list a row with the words it came from and the state it is in
  assert.ok(!html.includes("data-record"));
  for (const old of ["record", "yours"]) assert.equal(ownerPage(v, { room: old, width: 1120 }), ownerPage(v, { room: "built", width: 1120 }), `#${old} opens Build`);
  const said = text(ownerPage(v, { room: "built", width: 1120 })).replace(/\s+/g, " ");
  assert.match(said, /Fryer oil watch “Every Monday,[^”]*” \d+ .*? Every Monday Running/, said.slice(0, 900));
});

test("Build shows each saved list in the owner's own words and what it found on their latest files, and opens it on its own screen", async () => {
  const v = await viewOf(await read({ own: { name: "Your own", rows: OWN, at } }));
  assert.deepEqual(v.yours.lists.map((l) => [l.name, l.asked]), OWN.map((o) => [o.name, o.asked]));
  const html = ownerPage(v, { room: "built", width: 1120 });
  assert.ok(html.includes('class="ow-tab is-here" href="#built"'));
  for (const o of OWN) {
    assert.ok(html.includes(`<p class="bt-w">“${o.asked.replace(/'/g, "&#39;")}”</p>`), o.name);
    assert.ok(html.includes(`<a href="#business?build=${o.name.replace(/ /g, "+")}">${o.name}</a>`), o.name);
  }
  const fryer = v.yours.lists.find((l) => l.name === "Fryer oil watch");
  assert.ok(fryer.total > 0 && html.includes(`<b>${fryer.total}</b><span class="bt-first">${fryer.rows[0].who}`), "what it shows on their latest files");
  // Try next (paste into your AI) is gone: what is ready is kept with a tap, here (2026-12-13)
  assert.ok(!("tryNext" in v.yours) && !html.includes("TRY NEXT") && !html.includes("data-copy="));
  // the two kept ones are not proposed again; the lists ready are the rest, each opening where it is turned on
  const names = v.yours.proposed.map((p) => p.name);
  assert.ok(!names.includes("Fryer oil watch") && !names.includes("Spending less"), names.join(", "));
  for (const p of v.yours.proposed) assert.ok(html.includes(`<tr data-built-row="${p.name}" data-state="ready"`) && html.includes(`href="#business?build=${encodeURIComponent(p.name).replace(/%20/g, "+").replace(/'/g, "%27")}"`), p.name);
  assert.doesNotMatch(text(html), /!/);
});

test("Build with nothing kept: the box to say it in, three lists ready, each on a row with today's names, and one line offering the owner's AI", async () => {
  const v = await viewOf(await read());
  const html = builtRoom(v);
  assert.match(html, /What do you still do by hand\?/);
  assert.match(html, /<textarea[^>]*data-gap-words/, "the box to say it in");
  assert.ok(!html.includes("data-own-drop") && !html.includes("data-copy="));
  assert.equal((html.match(/data-state="ready"/g) ?? []).length, 3);
  // the first: who buys the item most accounts buy again and again and hasn't in twice the gap most of them keep, by name
  // the first: what Hubris found in the files, offered as a list to keep instead of a price it would raise itself
  const [prices] = v.yours.proposed;
  assert.equal(prices.from, "found");
  assert.equal(prices.asked, "Whose prices haven't moved while my cost went up?");
  assert.ok(prices.total > 0 && html.includes(`<b>${prices.total}</b><span class="bt-first">${prices.rows[0].who}`));
  assert.match(prices.rows[0].says, /has paid \$/, "its row says the price itself, on the build's own screen");
  // the owner's own AI: one line, offered, never needed, and the way to it is Settings
  assert.match(html, /<p class="ow-note yr-ai-l">Use Claude, ChatGPT or another AI\? <a href="#wiring">Connect it in Settings<\/a> and build lists with it in your own words\. Nothing here needs it\.<\/p>/);
  assert.ok(!html.includes("data-mcp-open"), "no connect button in Built: Settings has it");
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
  clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson" }, { id: B, company_name: "Other Foods", contact_name: "Pat" }],
  client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }],
}, { sessions: { "tok-a": { id: "ua" }, "tok-b": { id: "ub" } } });
const call = (deps, token, body) => handleOwner(new Request("https://www.hubricon.com/api/owner", {
  method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }), deps);

test("the route: Take it out removes one list, for its own business only", async () => {
  const old = setup;
  const store = memoryStore({ clients: { [A]: henderson({ setup: old, own: { name: "Your own", rows: OWN, at } }), [B]: henderson({ setup: { ...old, business: "Other Foods" }, own: { name: "Your own", rows: OWN, at } }) } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  const deps = { env: ENV, db: db(), makeStore: () => store, now: () => T0 };
  const { view } = await (await call(deps, "tok-a")).json();
  assert.equal(view.month, undefined, "no month is counted");
  // Take it out: gone from Build and from Today, its words kept in the log, the other business untouched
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
  assert.deepEqual([again.status, (await again.json()).say], [404, "That one isn't in Build any more."]);
  assert.equal((await call(deps, "tok-a", { own: { do: "save", name: "x" } })).status, 400);
  assert.deepEqual(dropOwn(OWN, "nope"), { say: "That one isn't in Build any more." });
  // the Ask box is gone: nothing answers it, and no question is logged
  const ask = await call(deps, "tok-a", { ask: "who is slipping?" });
  assert.deepEqual([ask.status, (await ask.json()).say], [400, "Not here."]);
  assert.ok(!store.logs.some((l) => l.what === "asked"));
});

test("Argo in Build and on Today: a changed list puts back its earlier version; one this release can't work out is recalled or held, never dropped", async () => {
  // the owner's AI changed Spending less (a deeper line); Built offers the version before it back
  const changed = keepVersion(OWN, { ...OWN[1], asked: "Who's spending half as much?", value: -50 }, "2026-11-30T10:00:00.000Z").list;
  const gone = { name: "Old reading", asked: "A reading this release no longer has", reading: "no_such_reading", every: "day" };
  const broken = { ...OWN[0], measure: "no_such_measure", versions: [{ ...OWN[0], replaced_at: "2026-11-30T09:00:00.000Z" }] };
  const store = memoryStore({ clients: { [A]: henderson({ setup, own: { name: "Your own", rows: [broken, changed[1], gone], at } }) } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  const deps = { env: ENV, db: db(), makeStore: () => store, now: () => T0 };
  const { view } = await (await call(deps, "tok-a")).json();
  const byName = Object.fromEntries(view.yours.lists.map((l) => [l.name, l]));
  assert.deepEqual(Object.keys(byName).sort(), ["Fryer oil watch", "Old reading", "Spending less"], "none is dropped");
  assert.equal(byName["Old reading"].held, HELD);
  assert.equal(byName["Fryer oil watch"].recalled, RECALLED, "the version before its change is shown");
  assert.equal(byName["Spending less"].earlier, true);
  assert.equal(byName["Old reading"].earlier, false, "nothing to put back, so no button");
  const page = ownerPage(view, { room: "built" });
  assert.match(page, /data-built-row="Old reading" data-state="stuck"/);
  assert.ok(page.includes("Shown from the version before its last change."));
  // each one's own screen has what can be done with it, and says why one is held
  const open = async (name) => (await (await handleOwner(new Request(`https://www.hubricon.com/api/owner?business=${encodeURIComponent(`build=${name}`)}`, { headers: { authorization: "Bearer tok-a" } }), deps)).json()).html;
  assert.match(await open("Spending less"), /<div class="ar-back">.*data-own-back="Spending less" data-own-ver="[0-9a-f]{12}">Put it back</);
  const verOf = async (name) => (await open(name)).match(/data-own-ver="([^"]+)"/)?.[1];
  const held = await open("Old reading");
  assert.ok(held.includes("couldn&#39;t be worked out on today&#39;s files") && !held.includes("data-own-back") && held.includes('data-bs-off="Old reading"'));
  // and Today says the same of it, with the others still worked
  const old = view.lists.find((l) => l.name === "Old reading");
  assert.ok(old.held && !old.rows.length && view.lists.length === 3);
  // Argo's reported state on that run: one recalled, one held
  const argo = store.logs.find((l) => l.what === "argo").detail;
  assert.deepEqual(argo.lists.map((l) => [l.name, l.state]).sort(), [["Fryer oil watch", "recalled"], ["Old reading", "held"], ["Spending less", argo.lists.find((l) => l.name === "Spending less").state]]);
  assert.equal(argo.held, 1);
  // Put back: Spending less is as it was kept, the replaced version logged
  const seen = await verOf("Spending less"), r = await call(deps, "tok-a", { own: { do: "put_back", name: "spending less", ver: seen } });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).said, "Put back: Spending less, as it was before its last change.");
  const now = (await store.inputs(A)).own.find((o) => o.name === "Spending less");
  assert.equal(now.value, -30); assert.deepEqual(now.versions.map((v) => v.value), [-50], "the one it replaced is kept");
  assert.equal(store.logs.find((l) => l.what === "own_put_back").detail.gone.value, -50);
  // the same press again, from the screen as it was: one version back, never two
  const twice = await call(deps, "tok-a", { own: { do: "put_back", name: "Spending less", ver: seen } }), told = await twice.json();
  assert.equal(twice.status, 409);
  assert.match(told.say, /changed after your screen was drawn, so nothing was put back/);
  assert.ok(told.view, "and the page is drawn again as it is now");
  assert.equal((await call(deps, "tok-a", { own: { do: "put_back", name: "Spending less" } })).status, 409, "nor from a page that does not say what it showed");
  assert.equal((await store.inputs(A)).own.find((o) => o.name === "Spending less").value, -30);
  await call(deps, "tok-a", { own: { do: "put_back", name: "Spending less", ver: await verOf("Spending less") } });
  assert.equal((await store.inputs(A)).own.find((o) => o.name === "Spending less").value, -50, "and a second tap brings it back");
  const none = await call(deps, "tok-a", { own: { do: "put_back", name: "Old reading" } });
  assert.deepEqual([none.status, (await none.json()).say], [404, "Old reading has no earlier version that works today, so it stays as it is."]);
});
