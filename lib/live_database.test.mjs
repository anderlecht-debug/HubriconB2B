// The read-only database (lib/live_database.js), against a real Postgres started for this file, over real TLS. Skipped,
// and says so, on a machine with no Postgres; CI's runner has one.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import { findTables, inReadOnly, openDatabase } from "./live_database.js";
import { memoryLiveStore, seal } from "./live_store.js";
import { readLive } from "./live_run.js";
import { memoryStore } from "./agent_store.js";
import { readAnyFile } from "./owner_route.js";

// Debian and Ubuntu keep it by version; other machines (Arch, Fedora, Homebrew) put initdb on the path
const home = "/usr/lib/postgresql", v = existsSync(home) ? readdirSync(home).sort((a, b) => b - a)[0] : null;
const bin = v ? path.join(home, v, "bin") : (process.env.PATH ?? "").split(path.delimiter).find((d) => d && existsSync(path.join(d, "initdb")));
const skip = !bin || !existsSync(path.join(bin, "initdb")) ? "no Postgres on this machine" : false;
const KEY = Buffer.alloc(32, 7).toString("base64url");
let dir, port, admin, ca;

// Postgres refuses to run as root, which a container often is
const root = process.getuid?.() === 0;
const as = (cmd, args) => (root ? execFileSync("runuser", ["-u", "postgres", "--", cmd, ...args], { stdio: "pipe", cwd: "/" }) : execFileSync(cmd, args, { stdio: "pipe" }));

before(async () => {
  if (skip) return;
  dir = mkdtempSync(path.join(os.tmpdir(), "live-pg-"));
  if (root) execFileSync("chown", ["postgres", dir]);
  as(path.join(bin, "initdb"), ["-D", `${dir}/d`, "-U", "admin", "-A", "trust", "-E", "UTF8", "--no-sync"]);
  as("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "3650", "-keyout", `${dir}/d/k.pem`, "-out", `${dir}/d/c.pem`, "-subj", "/CN=db.example.com", "-addext", "subjectAltName=DNS:db.example.com"]);
  as("chmod", ["600", `${dir}/d/k.pem`]);
  ca = execFileSync("cat", [`${dir}/d/c.pem`], { encoding: "utf8" });
  port = await new Promise((ok) => { const s = createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
  as(path.join(bin, "pg_ctl"), ["-D", `${dir}/d`, "-w", "-l", `${dir}/d/log`, "-o", `-p ${port} -c listen_addresses=127.0.0.1 -c unix_socket_directories= -c ssl=on -c ssl_cert_file=c.pem -c ssl_key_file=k.pem -c fsync=off`, "start"]);
  admin = new pg.Client({ host: "127.0.0.1", port, user: "admin", database: "postgres" });
  await admin.connect();
  await admin.query("create role reader login; create role writer login");
});
after(async () => {
  if (skip) return;
  await admin?.end();
  try { as(path.join(bin, "pg_ctl"), ["-D", `${dir}/d`, "-m", "immediate", "stop"]); } catch { /* never started */ }
  rmSync(dir, { recursive: true, force: true });
});

const settings = (over = {}) => ({ host: "db.example.com", port, database: "postgres", user: "reader", password: "x", ca, tables: [{ table: "sales", key: "id", changed: "updated_at" }], ...over });
const here = { resolve: async () => ({ address: "127.0.0.1", family: 4 }) };

async function fresh(over = {}, columns = "updated_at timestamptz default now()") {
  await admin.query(`drop table if exists sales cascade; create table sales (id int primary key, customer text, invoice_no text, invoice_date date, product text, amount numeric(12,4), ${columns}); grant select on sales to reader, writer`);
  const conn = { id: "d1", client_id: "c1", kind: "database", name: "your database" }, store = memoryStore({ clients: { c1: {} } });
  const live = memoryLiveStore([{ ...conn, sealed: seal(KEY, conn, settings(over)) }]), sent = [];
  let at = Date.parse("2026-12-02T00:00:00Z");
  const reach = { openDatabase: async (s) => { const db = await openDatabase(s, here), run = db.query.bind(db); db.query = async (...a) => { const r = await run(...a); sent.push({ sql: a[0].text ?? a[0], rows: r?.rowCount ?? 0 }); return r; }; return db; } };
  return { store, live, sent, tomorrow: () => { at += 86400_000; },
    pass: async () => { sent.length = 0; at += 3600_000; return (await readLive({ store, live, key: KEY, read: readAnyFile, reach, now: () => new Date(at) }))[0]; },
    fetched: () => sent.filter((s) => /^fetch/.test(s.sql)).reduce((n, s) => n + s.rows, 0),
    lines: async () => (await store.input("c1", "invoices"))?.rows ?? [] };
}
const many = (n, ago = "3 days") => admin.query(`insert into sales select g, 'Acme ' || g % 7, 'INV-' || g / 2, date '2026-01-01' + g % 300, 'Bolt, "M8"' || chr(10) || 'zinc', g + 0.25, now() - interval '${ago}' - g * interval '1 hour' from generate_series(1, ${n}) g`);

test("the first read takes the table, the next only the rows that changed", { skip }, async () => {
  const s = await fresh();
  await many(6000);
  assert.deepEqual((await s.pass()).changed, { invoices: { added: 6000, removed: 0 } });
  assert.equal((await s.lines()).reduce((n, r) => n + r.cents, 0), (6000 * 6001) / 2 * 100 + 6000 * 25);
  const before = (await s.lines()).find((r) => r.src.k === "42");
  assert.equal(before.when, "2026-02-12");
  await admin.query("update sales set amount = 1, updated_at = now() where id = 42; insert into sales values (6001, 'Bell', 'INV-9', '2026-12-01', 'Nut', 5, now())");
  assert.deepEqual((await s.pass()).changed, { invoices: { added: 2, removed: 1 } });
  assert.equal(s.fetched(), 5, "the two rows, and the three stamped in the two hours behind the mark, not 6,001");
  assert.equal((await s.lines()).filter((r) => r.invoice === "INV-21").length, 2, "the other line of the same invoice stays");
  assert.deepEqual((await s.pass()).changed, {}, "the rows met again behind the mark are no news");
});

test("a row stamped before the last read but saved after it is not missed", { skip }, async () => {
  const s = await fresh();
  await many(10, "0 days");
  await s.pass();
  await admin.query("insert into sales values (99, 'Late', 'L', '2026-12-01', 'Nut', 5, now() - interval '40 minutes')");
  assert.equal((await s.pass()).changed.invoices.added, 1);
});

test("a row stamped in the future does not hide what is saved before that day", { skip }, async () => {
  const s = await fresh();
  await many(10);
  await admin.query("insert into sales values (98, 'Typo', 'T', '2026-12-01', 'Nut', 5, '2099-01-01')");
  await s.pass();
  await admin.query("insert into sales values (99, 'Acme', 'N', '2026-12-01', 'Nut', 5, now())");
  assert.deepEqual((await s.pass()).changed, { invoices: { added: 1, removed: 0 } });
});

test("a deleted row goes on the next pass; a table suddenly emptied is asked about first", { skip }, async () => {
  const s = await fresh();
  await many(40);
  await s.pass();
  await admin.query("delete from sales where id = 7");
  assert.deepEqual((await s.pass()).changed, { invoices: { added: 0, removed: 1 } });
  await admin.query("delete from sales where id > 5");
  const r = await s.pass();
  assert.deepEqual(r.changed, {});
  assert.match(r.said, /has lost 34 of the 39 rows/);
  assert.equal((await s.pass()).changed.invoices.removed, 34);
});

test("with no column that says what changed, the table is read whole and only a difference is news", { skip }, async () => {
  const s = await fresh({ tables: [{ table: "public.sales", key: "id" }] });
  await many(30);
  await s.pass();
  assert.deepEqual((await s.pass()).changed, {});
  await admin.query("delete from sales where id = 3");
  assert.deepEqual((await s.pass()).changed, { invoices: { added: 0, removed: 1 } });
});

test("an invoice edited by deleting its line and adding it again is counted once, and so is a table refilled under new keys", { skip }, async () => {
  const s = await fresh();
  await many(30);
  await s.pass();
  await admin.query("delete from sales where id = 30; insert into sales values (31, 'Acme 2', 'INV-15', '2026-01-31', 'Bolt', 80, now())");
  assert.deepEqual((await s.pass()).changed, { invoices: { added: 1, removed: 1 } });
  await admin.query("update sales set id = id + 1000, updated_at = now()");
  assert.deepEqual((await s.pass()).changed, {});
  assert.equal((await s.lines()).length, 30);
});

test("a row saved with an old stamp, or changed without a new one, is found", { skip }, async () => {
  const s = await fresh();
  await many(10, "0 days");
  await s.pass();
  await admin.query("insert into sales values (99, 'Till', 'T', '2026-12-01', 'Nut', 7, now() - interval '9 days')");
  assert.equal((await s.pass()).changed.invoices.added, 1);
  await admin.query("update sales set amount = 8 where id = 99");
  s.tomorrow();
  assert.deepEqual((await s.pass()).changed, { invoices: { added: 1, removed: 1 } });
});

test("two rows alike on one invoice are two, and a credits table leaves the invoice it credits", { skip }, async () => {
  const s = await fresh({ tables: [{ table: "sales", key: "id", changed: "updated_at" }, { table: "credits", key: "id" }] });
  await admin.query("drop table if exists credits; create table credits (like sales); grant select on credits to reader");
  await admin.query("insert into sales values (1, 'Acme', '100', '2026-11-01', 'Bolt', 500, now()), (2, 'Bell', '99', '2026-11-01', 'Nut', 300, now()), (3, 'Acme', '100', '2026-11-01', 'Bolt', 500, now()); insert into credits values (1, 'Acme', '100', '2026-11-09', 'Bolt', -50, now())");
  await s.pass();
  assert.equal((await s.lines()).reduce((n, r) => n + r.cents, 0), 125000);
});

test("a sale in the evening is dated in the business's own time zone", { skip }, async () => {
  const s = await fresh({ timezone: "America/Chicago" });
  await many(1);
  await admin.query("alter table sales alter invoice_date type timestamptz using '2026-11-30 19:30-06'");
  await s.pass();
  assert.equal((await s.lines())[0].when, "2026-11-30");
  assert.match((await (await fresh({ timezone: "Texas" })).pass()).said, /doesn't know that time zone/);
});

test("a login that can write is refused, by a table, a column or its own standing", { skip }, async () => {
  const s = await fresh({ user: "writer" });
  await many(5);
  await admin.query("grant update (product) on sales to writer");
  let r = await s.pass();
  assert.match(r.said, /can change public\.sales/);
  assert.equal(s.fetched(), 0);
  await admin.query("revoke update (product) on sales from writer");
  assert.equal((await s.pass()).ok, true);
  r = await (await fresh({ user: "admin" })).pass();
  assert.match(r.said, /I only take one that can read/);
});

test("every statement it sends is a read, inside a read-only transaction", { skip }, async () => {
  const s = await fresh();
  await many(5);
  await s.pass(); s.tomorrow(); await s.pass();
  assert.match(s.sent[0].sql, /^begin .*read only$/);
  assert.equal(s.sent.at(-1).sql, "rollback");
  for (const { sql } of s.sent) assert.match(sql, /^(begin|set local datestyle|select|declare|fetch|close|rollback)\b/);
});

test("a certificate for another name, or one nobody vouches for, is refused", { skip }, async () => {
  await assert.rejects(openDatabase(settings({ host: "other.example.com" }), here), /couldn't connect/);
  await assert.rejects(openDatabase(settings({ ca: undefined }), here), /couldn't connect/);
  await assert.rejects(openDatabase(settings({ host: "127.0.0.1" })), /private network/);
});

test("settings it can't trust are said in words", { skip }, async () => {
  const say = async (t, columns) => { const s = await fresh({ tables: [t] }, columns); await many(10); return (await s.pass()).said; };
  assert.match(await say({ table: "sales; drop table sales", key: "id" }), /can't see a table/);
  assert.match(await say({ table: "sales", key: 'id" or 1=1' }), /has no column/);
  assert.match(await say({ table: "sales", key: "customer", changed: "updated_at" }), /isn't one of a kind/);
  assert.match(await say({ table: "sales", key: "id", changed: "amount" }), /isn't a date and time/);
  const s = await fresh();
  await many(5);
  await admin.query("update sales set updated_at = null where id = 2");
  assert.match((await s.pass()).said, /have nothing in updated_at/);
});

test("stamps with no time zone, and dates kept as day-first words", { skip }, async () => {
  const s = await fresh({}, "updated_at timestamp default localtimestamp");
  await many(10);
  await admin.query("alter table sales alter invoice_date type text using '05/11/2026'");
  await s.pass();
  assert.equal((await s.lines())[0].when, "2026-05-11");
  await admin.query("insert into sales values (50, 'Acme', 'X', '25/11/2026', 'Nut', 5, localtimestamp)");
  await s.pass();
  assert.deepEqual([...new Set((await s.lines()).map((r) => r.when))], ["2026-11-05", "2026-11-25"], "the whole table is read again the right way round");
});

test("a look finds what can be read, how to tell its rows apart and what marks a change, and says what it left out", { skip }, async () => {
  await admin.query(`create schema shop; grant usage on schema shop to reader; set search_path = shop;
    create table "Sales Lines" ("Id" int primary key, "customer" text, "invoiceNo" text, "invoiceDate" date, product text, amount numeric(12,2), "createdAt" timestamptz default now(), "updatedAt" timestamptz default now());
    insert into "Sales Lines" select g, 'Acme ' || g % 7, 'INV-' || g / 2, date '2026-01-01' + g % 300, 'Bolt', 5 from generate_series(1, 500) g;
    create view sold as select "Id" as line_id, customer, "invoiceNo" as invoice_no, "invoiceDate" as invoice_date, product, amount from "Sales Lines";
    create view no_id as select customer, "invoiceNo" as invoice_no, "invoiceDate" as invoice_date, product, amount from "Sales Lines";
    create view broken as select "Id", customer, 1 / ("Id" - 1) as amount, "invoiceDate" as invoice_date from "Sales Lines";
    create table stamped_by_half (id int primary key, customer text, invoice_no text, invoice_date date, product text, amount numeric, modified_on timestamp);
    insert into stamped_by_half values (1, 'Acme', 'A', '2026-01-01', 'Nut', 5, now()), (2, 'Bell', 'B', '2026-01-02', 'Nut', 5, null);
    create table bills (bill_id int not null unique, supplier text, bill_no text, bill_date text, item text, qty int, unit_cost numeric, amount numeric, last_modified timestamptz default now());
    insert into bills select g, 'Mill Metals', 'B-' || g, '25/11/2026', 'Bar', 2, 3, 6 from generate_series(1, 5) g;
    create table bank (id int primary key, date date, description text, debit numeric, credit numeric, balance numeric);
    insert into bank values (1, '2026-11-02', 'CHECK 1041', 120, null, 880), (2, '2026-11-03', 'DEPOSIT', null, 400, 1280);
    create table empty_one (id int primary key, customer text);
    create table hidden (like bills); insert into hidden select * from bills;
    grant select on all tables in schema shop to reader; revoke select on hidden from reader; reset search_path; drop table if exists sales cascade`);
  const db = await openDatabase(settings(), here), sent = [], run = db.query.bind(db);
  db.query = (...a) => { sent.push((a[0].text ?? a[0]).trim()); return run(...a); };
  try {
    const r = await inReadOnly(db, () => findTables(db, { read: readAnyFile }));
    const found = Object.fromEntries(r.found.filter((t) => t.table.startsWith("shop.")).map((t) => [t.table.slice(5), [t.kind, t.key, t.changed, t.n]]));
    assert.deepEqual(found, { "Sales Lines": ["invoices", "Id", "updatedAt", 500], sold: ["invoices", "line_id", null, 500], stamped_by_half: ["invoices", "id", null, 2], bills: ["bills", "bill_id", "last_modified", 5] });
    assert.deepEqual(r.found.find((t) => t.table === "shop.bills").like, ["MILL METALS"]);
    const left = Object.fromEntries(r.left.map((t) => [t.table, t.why]));
    assert.match(left["shop.no_id"], /no one column tells its rows apart/);
    assert.equal(left["shop.broken"], "it wouldn't open", "and the look went on after it");
    assert.doesNotMatch(JSON.stringify(r), /bank|hidden|empty_one/);
    for (const sql of sent) assert.match(sql, /^(begin|set local|savepoint|select|rollback)\b/);
    // what was found is what the hourly pass reads by
    const conn = { id: "d1", client_id: "c1", kind: "database", name: "your database" }, store = memoryStore({ clients: { c1: {} } });
    const live = memoryLiveStore([{ ...conn, sealed: seal(KEY, conn, settings({ tables: r.found.filter((t) => ["shop.Sales Lines", "shop.bills"].includes(t.table)) })) }]);
    const [pass] = await readLive({ store, live, key: KEY, read: readAnyFile, reach: { openDatabase: (s) => openDatabase(s, here) }, now: () => new Date("2026-12-02T00:00:00Z") });
    assert.deepEqual([pass.said, pass.changed], [null, { invoices: { added: 500, removed: 0 }, bills: { added: 5, removed: 0 } }]);
    assert.equal((await store.input("c1", "bills")).rows[0].when, "2026-11-25", "day-first words read the right way round");
  } finally { await db.end(); await admin.query("drop schema shop cascade"); }
});

test("a look that runs out of time says how many it didn't reach", { skip }, async () => {
  await admin.query("create table if not exists one_more (id int); grant select on one_more to reader");
  const db = await openDatabase(settings(), here);
  try { assert.ok((await inReadOnly(db, () => findTables(db, { read: readAnyFile, until: 0 }))).more >= 1); } finally { await db.end(); }
});

test("why it won't open names the box to put right", { skip }, async () => {
  const field = (over) => openDatabase(settings(over), here).then(() => "opened", (e) => e.field);
  assert.deepEqual([await field({ ca: undefined }), await field({ host: "other.example.com" }), await field({ database: "nope" }), await field({ port: 1 })], ["ca", "address", "name", "address"]);
});
