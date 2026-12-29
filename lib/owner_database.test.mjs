// The owner's screen for a database (lib/owner_live.js "look" and "database", docs/build/LIVE.md), through POST /api/owner,
// on an invented shop's tables answered in memory (lib/live_database_fakes.mjs). Nothing leaves the process.
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleOwner } from "./owner_route.js";
import { memoryStore } from "./agent_store.js";
import { memoryLiveStore, unseal } from "./live_store.js";
import { databaseOf, liveList } from "./owner_live.js";
import { databasePanel, splitLine } from "./owner_live_page.js";
import { fakeDatabase, shopTables } from "./live_database_fakes.mjs";
import { fakeDb } from "./checkout_fakes.mjs";
import { NOT_YOURS, ROLES } from "./access.js";
import { LiveError } from "./live_net.js";
import { mayInSitting } from "./sitting.js";

const KEY = Buffer.alloc(32, 7).toString("base64url"), GIVEN = { address: "db.shop.example", name: "shop", user: "reader", password: "right", timezone: "America/Chicago" };
const SALES = "public.sales_lines", HEADS = "public.invoices", STAFF = ["manager", "sales", "office", "warehouse"];

function world({ on = true, ...how } = {}) {
  const store = memoryStore({ clients: { c1: {}, c2: {} } }), live = memoryLiveStore(), base = fakeDatabase({ tables: shopTables(), ...how });
  const people = STAFF.map((role) => ({ id: role, client_id: "c1", user_id: role, email: `${role}@shop.example`, name: role, role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices, removed_at: null }));
  const db = fakeDb({ clients: [{ id: "c1", company_name: "Invented Shop" }, { id: "c2", company_name: "Other Shop" }], client_users: [{ user_id: "u1", client_id: "c1" }, { user_id: "u2", client_id: "c2" }], business_people: people },
    { sessions: { t1: { id: "u1", email: "one@shop.example" }, t2: { id: "u2", email: "two@shop.example" }, ...Object.fromEntries(STAFF.map((r) => [r, { id: r, email: `${r}@shop.example` }])) } });
  const w = { store, live, base, at: Date.parse("2026-12-22T15:00:00Z") };
  w.call = async (body, { token = "t1", query = "" } = {}) => {
    w.at += 1000;
    const r = await handleOwner(new Request(`https://www.hubricon.com/api/owner${query}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }),
      { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x", HUBRIS_LIVE: on ? "on" : "", HUBRIS_LIVE_OTHER: "on", LIVE_KEY: KEY }, db, makeStore: () => store, makeLive: () => live, reach: { openDatabase: base.openDatabase }, now: () => new Date(w.at) });
    return { status: r.status, data: await r.json() };
  };
  w.look = (given = {}, o) => w.call({ live: { do: "look", database: { ...GIVEN, ...given } } }, o);
  w.keep = (ticket, tables, o) => w.call({ live: { do: "database", ticket, tables } }, o);
  w.lines = async (kind = "invoices") => (await store.input("c1", kind))?.rows ?? [];
  return w;
}

test("a look finds the tables, says them in the owner's words, and keeps nothing", async () => {
  const w = world(), r = await w.look();
  assert.equal(r.status, 200, r.data.say);
  assert.deepEqual(r.data.tables.map((t) => [t.table, t.kind, t.n, t.yes]), [[SALES, "Invoices", 24, true], [HEADS, "Invoices", 12, false]], "the fullest of a kind is ticked, the same invoices again are not");
  assert.deepEqual(r.data.tables[0].like, ["Database Test Fabrication", "Marlow Test Works"]);
  assert.match(r.data.note, /2 others are about something else/);
  assert.doesNotMatch(JSON.stringify(r.data), /bank_feed|staff|"right"|reader|db\.shop/, "never the bank, nor the login");
  assert.deepEqual([w.live.all.size, (await w.lines()).length, (await w.store.recent("c1", 9)).length], [0, 0, 0]);
});

test("said yes to: kept sealed, read there and then, and in no answer and no log", async () => {
  const w = world(), { ticket } = (await w.look()).data, r = await w.keep(ticket, [SALES]);
  assert.equal(r.status, 200, r.data.say);
  assert.equal(r.data.said, "It's on. I look every hour and read only what changed. I read its one table: 24 lines of invoices.");
  assert.equal((await w.lines()).length, 24);
  assert.ok(r.data.view, "the app is given what it now shows");
  const [conn] = await w.live.connections("c1");
  assert.deepEqual([conn.kind, conn.name], ["database", "shop database"]);
  assert.deepEqual(unseal(KEY, conn), { host: "db.shop.example", port: 5432, database: "shop", user: "reader", password: "right", timezone: "America/Chicago", tables: [{ table: SALES, key: "id" }] });
  for (const x of [r.data.live, r.data.said, { ...conn, sealed: "" }, await w.store.recent("c1", 50), (await w.call(null, { query: "?live=1" })).data]) assert.doesNotMatch(JSON.stringify(x), /"right"|reader|db\.shop/);
  assert.ok(w.base.sent.every((sql) => /^(begin|set local|select|savepoint|declare|fetch|close|rollback)\b/.test(sql)), "only reads were sent");
});

test("one that won't open, or whose login can change something, is kept nowhere and says why beside its box", async () => {
  const w = world(), no = await w.look({ password: "wrong" });
  assert.deepEqual([no.status, no.data], [422, { field: "password", say: "The database refused that login. Nothing was kept." }]);
  const writer = world({ writes: SALES }), r = await writer.look();
  assert.deepEqual([r.status, r.data.say], [422, "That login can change public.sales_lines. I only take one that can read and nothing else. Nothing was kept."]);
  assert.equal(writer.base.sent.filter((s) => / from "public"/.test(s)).length, 0, "and not one of its rows was read");
  const own = await world({ refuse: (s) => (s.ca ? null : Object.assign(new LiveError("its certificate is its own."), { field: "ca" })) }).look();
  assert.equal(own.data.field, "ca");
  assert.deepEqual([w.live.all.size, writer.live.all.size], [0, 0]);
});

test("a login that stopped working, or began to write, between the look and the yes keeps nothing", async () => {
  let gone = false;
  const w = world({ refuse: () => (gone ? new LiveError("The database refused that login.") : null) }), { ticket } = (await w.look()).data;
  gone = true;
  const r = await w.keep(ticket, [SALES]);
  assert.deepEqual([r.status, r.data.again, r.data.say, w.live.all.size], [422, true, "The database refused that login. Nothing was kept.", 0]);
});

test("the yes is good for ten minutes, for that person and business, and only for tables that were found", async () => {
  const w = world(), { ticket } = (await w.look()).data;
  assert.equal((await w.keep(ticket, [SALES], { token: "t2" })).status, 422, "another business's owner");
  assert.equal((await w.keep(`${ticket.slice(0, -4)}AAAA`, [SALES])).status, 422, "changed on the way");
  assert.equal((await w.keep(undefined, [SALES])).status, 422);
  assert.equal((await w.keep(ticket, ["public.bank_feed", "public.staff"])).data.say, "Tick at least one for me to read.");
  w.at += 10 * 60_000;
  assert.match((await w.keep(ticket, [SALES])).data.say, /took too long/);
  assert.equal(w.live.all.size, 0);
});

test("the same database again is the same connection, and a table left out this time goes", async () => {
  const w = world();
  await w.keep((await w.look()).data.ticket, [HEADS]);
  assert.equal((await w.lines()).length, 12);
  const r = await w.keep((await w.look()).data.ticket, [SALES]);
  assert.match(r.data.said, /^Changed\./);
  assert.equal(w.live.all.size, 1);
  assert.equal((await w.lines()).length, 24, "the lines alone, not the invoices' totals beside them");
});

test("turned off: the login is gone and what it brought stays", async () => {
  const w = world(), { live } = (await w.keep((await w.look()).data.ticket, [SALES])).data;
  const r = await w.call({ live: { do: "off", id: live.list[0].id } });
  assert.match(r.data.said, /^Off\. My copy of the login to shop database is deleted/);
  assert.deepEqual([w.live.all.size, (await w.lines()).length], [0, 24]);
});

test("nothing in it to read: said, with what would help, and nothing kept", async () => {
  const { "public.staff": staff } = shopTables(), w = world({ tables: { "public.staff": staff } }), r = await w.look();
  assert.equal(r.status, 422);
  assert.match(r.data.say, /nothing in it reads as invoices, bills, orders, stock or what customers owe on its own\. Whoever looks after the database can add a view/);
});

test("switched off, or anyone but the owner: turned away, and no database is opened", async () => {
  const off = world({ on: false });
  assert.equal((await off.look()).status, 400);
  const w = world();
  for (const token of STAFF) for (const live of [{ do: "look", database: GIVEN }, { do: "database", ticket: "x", tables: [] }]) {
    const r = await w.call({ live }, { token });
    assert.deepEqual([r.status, r.data.say], [403, NOT_YOURS], `${token} ${live.do}`);
  }
  for (const what of ["look", "database"]) assert.equal(mayInSitting("POST", "https://x/api/owner", { live: { do: what } }), false);
  assert.equal(off.base.opened.length + w.base.opened.length, 0);
});

test("a whole line pasted is taken apart, a box filled in stands over it, and none of it is said back", () => {
  const whole = "postgresql://reader:p%40ss@db.shop.example:6543/shop?sslmode=require";
  assert.deepEqual(splitLine(whole), { address: "db.shop.example:6543", name: "shop", user: "reader", password: "p@ss" });
  assert.equal(splitLine("db.shop.example"), null);
  const { settings } = databaseOf({ address: whole, user: "other" });
  assert.deepEqual([settings.host, settings.port, settings.database, settings.user, settings.password], ["db.shop.example", 6543, "shop", "other", "p@ss"]);
  for (const [x, field] of [[{ address: "" }, "address"], [{ address: "postgresql://a:pw@" }, "address"], [{ address: "localhost" }, "address"], [{ address: "db.shop.example:99999" }, "address"], [{ name: "" }, "name"], [{ user: "" }, "user"], [{ password: "" }, "password"], [{ ca: "hello" }, "ca"], [{ name: "a\nb" }, "name"]]) {
    const r = databaseOf({ ...GIVEN, ...x });
    assert.equal(r.field, field, JSON.stringify(x)); assert.doesNotMatch(r.say, /pw/);
  }
});

test("the screen: what a table is called is never markup, a password is never drawn back, the certificate asked for only when it is needed", () => {
  const found = { tables: [{ table: "<img src=x>", kind: "Invoices", n: 1, like: ["<b>"], yes: true }], note: "<i>" };
  assert.doesNotMatch(databasePanel([], { found }), /<img|<i>|as <b>/);
  const open = databasePanel([], { open: true, typed: { password: "shh", address: '"><i>' } });
  assert.doesNotMatch(open, /shh|"><i>|db-ca/);
  assert.match(databasePanel([], { open: true, wrong: { field: "ca", say: "Paste it" } }), /<textarea id="db-ca"/);
  assert.doesNotMatch(databasePanel(liveList([{ id: "1", kind: "database", name: "<img>", said: "<b>", state: {} }])), /<img>|"><b><\/p>/);
});
