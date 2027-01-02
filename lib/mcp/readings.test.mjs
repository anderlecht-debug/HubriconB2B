// The connector's reads of the owner's data (docs/build/FDE.md, "The connector's building blocks (2026-12-12)"):
// describe, query and readings, through POST /mcp with the fake database of lib/mcp/fixtures.mjs. Client A holds
// Henderson Supply's made-up files, client B an invented distributor whose every name carries MARKER_B. Every figure
// names its source; one client never reads another's; the ordering page's orders are not read. Every business and
// figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleMcp } from "./routes.js";
import { SlidingWindow } from "../ratelimit.js";
import { ENV, KEY_A, KEY_B, MARKER_B, fakeDb } from "./fixtures.mjs";
import { ABSENCE, CLAIM, OTHERS } from "../../scripts/lib/says-what-it-is.mjs";
import { AMOUNTS } from "../order_amounts.js";
import { hashKey } from "./keys.js";
import { assemble } from "../agent_store.js";
import { importBills } from "../bill_import.js";
import { importInvoices } from "../importer.js";
import { gapsNow } from "../gaps_now.js";
import { lastDay } from "../last_day.js";
import { withDay } from "../local_time.js";
import { ontologyOf } from "../ontology.js";
import { COMPANIES } from "../../scripts/trial/companies.mjs";
import { World } from "../../scripts/trial/world.mjs";
import { handKept } from "../../scripts/trial/hand_kept.mjs";
import { FOUND } from "../../scripts/trial/old_findings.mjs";

// what is held here is the amounts to order, which are off until they are switched on
AMOUNTS.on = true;

const NOW = () => new Date("2026-11-30T18:00:00Z");   // noon in Dallas
let n = 0;

async function ask(name, args = {}, { key = KEY_A, db = fakeDb(), now = null } = {}) {
  const res = await handleMcp(new Request("https://www.hubricon.com/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18", authorization: `Bearer ${key}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: args } }),
  }), { env: ENV, makeDb: () => db, now: now ? () => now : NOW, limiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }),
    ipLimiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), onError: (err) => { throw err; } });
  const json = await res.json();
  const r = json.result;
  return { status: res.status, json, text: r?.content?.[0]?.text ?? "", data: r?.structuredContent ?? null, isError: Boolean(r?.isError), db };
}

// ===================================================================== describe --
test("describe: each table in a line (rows, days covered, fields by type), what is missing, and the lists kept; short, with one table in full on request", async () => {
  const { text, data, isError, db } = await ask("describe");
  assert.equal(isError, false, text);
  assert.match(text, /^## Henderson Supply, as Hubricon holds it/);
  assert.match(text, /From the owner's own files, to Nov 30, 2026: henderson-invoices\.csv, henderson-bills\.csv, henderson-stock-count\.csv and henderson-purchase-orders\.csv\./);
  assert.deepEqual(data.tables.map((t) => t.table), ["accounts", "items", "prices", "orders", "invoice_lines", "returns", "payments", "bills", "stock", "purchase_orders"]);
  const by = Object.fromEntries(data.tables.map((t) => [t.table, t]));
  assert.equal(by.accounts.rows, 40);
  assert.equal(by.invoice_lines.rows, 7195, "every line of the invoice file");
  assert.deepEqual([by.invoice_lines.first, by.invoice_lines.last], ["2025-06-02", "2026-11-30"]);
  assert.deepEqual(by.orders.fields, { text: ["order", "account"], dates: ["date", "due", "paid", "paid_ahead"], "yes/no": ["open"], numbers: ["total_usd", "returned_usd", "credited_usd", "lines", "units", "days_to_pay", "left_usd"] });
  assert.deepEqual(by.invoice_lines.units, { qty: "units" }, "a unit only where the name does not say it");
  assert.deepEqual(by.stock.estimates, ["days_left", "running_low", "order_qty"]);
  assert.deepEqual(data.missing, [], "Henderson sent every file");
  assert.match(text, /- \*\*accounts\*\* \(40 rows, Jun 9, 2026 to Nov 30, 2026\): Each account you invoice\. text: account, number, kind; dates: first_order, last_order; numbers: terms_days, orders/);
  assert.match(text, /A field ending _usd is dollars, _pct a percent/);
  assert.doesNotMatch(text, /list/i, "no list is offered or counted for a business that keeps none");
  assert.equal(data.caps.rows_a_query_returns, 200);
  assert.ok(text.length < 3200, `short: ${text.length} characters`);
  assert.deepEqual(db.calls.filter((c) => c.name === "mcp_hubris").map((c) => Object.keys(c.args)), [["p_token_hash"]], "one read, by the key's hash");
  // one table in full: each field's type, unit and meaning
  const orders = await ask("describe", { table: "orders" });
  assert.equal(orders.isError, false, orders.text);
  assert.match(orders.text, /^## orders at Henderson Supply, as of Nov 30, 2026\n\nEach order as invoiced: an invoice with something bought on it/);
  assert.match(orders.text, /- total_usd \(number, \$\): what the invoice came to, less anything returned or taken off on it/);
  assert.deepEqual(orders.data.fields.find((f) => f.field === "total_usd"), { field: "total_usd", type: "number", unit: "$", means: "what the invoice came to, less anything returned or taken off on it" });
  const stock = await ask("describe", { table: "stock" });
  assert.match(stock.text, /days_left, running_low and order_qty are estimates: say so/);
  assert.equal((await ask("describe", { table: "secrets" })).isError, true);
  // client B sent invoices only: describe says which tables are empty and what fills each, in one line
  const b = await ask("describe", {}, { key: KEY_B });
  assert.deepEqual(b.data.missing.map((m) => m.table), ["payments", "bills", "stock", "purchase_orders"]);
  assert.match(b.text, /Missing: payments \(needs an invoice export with a paid-date column\); bills \(needs [^)]+\); stock \(needs a stock count[^)]*\)/);
  assert.match((await ask("describe", { table: "stock" }, { key: KEY_B })).text, /0 rows\. Empty until the owner sends a stock count/);
});

// ======================================================================== query --
test("query: who bought fryer oil in the last 90 days, most first; each row cites its invoice lines", async () => {
  const { text, data, isError } = await ask("query", { table: "invoice_lines", where: [{ field: "item", op: "contains", value: "fryer oil" }, { field: "date", op: ">=", value: "90 days ago" }],
    group_by: ["account"], measures: [{ op: "count" }, { op: "sum", field: "qty" }], sort: [{ by: "sum_qty", dir: "desc" }], limit: 3 });
  assert.equal(isError, false, text);
  assert.match(text, /^## Invoice lines, where item contains "fryer oil" and date on or after 90 days ago, by account, with the count and the sum of qty, sum_qty highest first/);
  assert.deepEqual(data.columns, ["account", "count", "sum_qty"]);
  assert.equal(data.rows.length, 3);
  assert.ok(data.total > 3, "more accounts than the limit");
  assert.equal(data.rows[0].account, "Irving Family Restaurant");
  assert.ok(data.rows[0].sum_qty >= data.rows[1].sum_qty && data.rows[1].sum_qty >= data.rows[2].sum_qty, "most first");
  assert.equal(data.rows[0].cites.file, "henderson-invoices.csv");
  assert.ok(data.rows[0].cites.lines.length > 0 && data.rows[0].cites.lines.every(Number.isInteger));
  assert.match(text, /\| Irving Family Restaurant \| 18 \| 280 \| lines [\d, ]+(and \d+ more)? \|/);
  assert.match(text, /more past the limit of 3: raise limit/);
});

test("query: by month, a sum and a median of order totals; a total across every row; a date field picked by week", async () => {
  const months = await ask("query", { table: "orders", group_by: ["date:month"], measures: [{ op: "sum", field: "total_usd" }, { op: "median", field: "total_usd" }], sort: [{ by: "date:month", dir: "desc" }], limit: 2 });
  assert.equal(months.isError, false, months.text);
  assert.deepEqual(months.data.rows.map((r) => r["date:month"]), ["2026-11", "2026-10"]);
  assert.ok(months.data.rows[0].sum_total_usd > 100000 && months.data.rows[0].median_total_usd > 0);
  assert.match(months.text, /\| 2026-11 \| \$[\d,]+ \| \$[\d,]+ \|/);
  const all = await ask("query", { table: "payments", measures: [{ op: "count" }, { op: "median", field: "days_to_pay" }] });
  assert.equal(all.data.rows.length, 1);
  assert.equal(all.data.rows[0].count, all.data.matched);
  const weeks = await ask("query", { table: "orders", where: [{ field: "account", op: "=", value: "acme foods" }], group_by: ["date:week"], measures: [{ op: "count" }], sort: [{ by: "date:week", dir: "desc" }], limit: 1 });
  assert.match(weeks.data.rows[0]["date:week"], /^2026-\d\d-\d\d$/);
  assert.equal(new Date(`${weeks.data.rows[0]["date:week"]}T12:00:00Z`).getUTCDay(), 1, "a week is named by its Monday");
});

test("query: rows not grouped, the fields picked; yes/no and numbers given as text; an estimate column is said to be one", async () => {
  const low = await ask("query", { table: "stock", where: [{ field: "running_low", op: "=", value: "yes" }], fields: ["item", "on_hand", "days_left"] });
  assert.equal(low.isError, false, low.text);
  assert.deepEqual(low.data.rows.map(({ cites, ...r }) => r), [{ item: "Fryer oil, 35 lb jug", on_hand: 90, days_left: 4 }]);
  assert.deepEqual(low.data.estimates, ["days_left"]);
  assert.match(low.text, /days_left is an estimate: say so when you pass it on\./);
  const big = await ask("query", { table: "accounts", where: [{ field: "spend_usd", op: ">", value: "100000" }], fields: ["account", "spend_usd"], sort: [{ by: "spend_usd", dir: "desc" }] });
  assert.ok(big.data.rows.length >= 1 && big.data.rows.every((r) => r.spend_usd > 100000));
});

test("query: 10 rows unless limit asks for more (up to 200); the text says how many are left and how to see them", async () => {
  const ten = await ask("query", { table: "accounts", fields: ["account", "spend_usd"], sort: [{ by: "spend_usd", dir: "desc" }] });
  assert.equal(ten.data.rows.length, 10);
  assert.equal(ten.data.total, 40);
  assert.match(ten.text, /30 more past the limit of 10: raise limit \(up to 200\), or narrow where\./);
  const all = await ask("query", { table: "accounts", fields: ["account"], limit: 200 });
  assert.equal(all.data.rows.length, 40);
  assert.equal((all.text.match(/^\| (?!account \||---)/gm) ?? []).length, 40, "every row it returns is in the text");
});

test("query: a bad query is refused with every problem named, before any file is read", async () => {
  const db = fakeDb();
  const bad = await ask("query", { table: "orders", where: [{ field: "colour", op: "=", value: "red" }, { field: "total_usd", op: "contains", value: "9" }], group_by: ["total_usd"], sort: [{ by: "nope" }] }, { db });
  assert.equal(bad.isError, true);
  assert.match(bad.text, /^The query was not run\. Fix these and send it again:/);
  assert.match(bad.text, /- where\[0\]: "colour" is not a field of orders \(its fields: order, account, date, total_usd/);
  assert.match(bad.text, /- where\[1\]: contains takes a text field; total_usd is a number/);
  assert.match(bad.text, /- group_by\[0\]: total_usd is a number; group by a text, yes\/no or date field/);
  assert.match(bad.text, /- sort\[0\]\.by: one of /);
  assert.deepEqual(db.calls.map((c) => c.name), ["mcp_auth"], "the owner's files were not read for a query that cannot run");
  // the schema itself refuses a table that is not one, and a limit over 200
  const schema = await ask("query", { table: "secrets", limit: 1000 });
  assert.equal(schema.isError, true);
  assert.match(schema.text, /^query was not run\. Fix these and call it again:\n- table: one of "accounts"/);
  assert.match(schema.text, /- limit: at most 200/);
  // SQL is not a query
  const sql = await ask("query", { table: "orders", where: [{ field: "account", op: "=", value: "x'; drop table clients; --" }] });
  assert.equal(sql.isError, false, "a value is only ever compared, never run");
  assert.equal(sql.data.total, 0);
});

// ===================================================================== readings --
/** A shop with one customer that has always paid in 12 days and now has an invoice out for 60. */
const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const LATE = { name: "a late payer", now: new Date("2026-06-15T18:00:00Z"), files: [{ kind: "invoices", filename: "invoices.csv", rows: ["Harbor Mill", "Tern Works"].flatMap((who, k) => [...Array(12)].map((_, i) => {
  const when = plus("2025-12-18", i * 14 + k * 6), late = k === 0 && i >= 8;
  return { line: k * 12 + i + 2, who, when, what: "Steel shelf", code: "SH1", qty: 4, cents: 40000 + i, order: `${k + 1}${String(i).padStart(3, "0")}`, due: plus(when, 14), paid: late || when > "2026-05-25" ? null : plus(when, 12) };
})) }] };

// The owner's Claude said "every account pays as usual" while the screen said a customer was behind (2026-12-29). The
// connector's answer is held here to what the map, setup and Today draw of the same files: the same gaps, the same words.
const WORLDS = [["ashgrove", 101], ["corvale", 101], ["corvale", 7]].map(([key, seed]) => {
  const w = new World(Object.values(COMPANIES).find((c) => c.key === key), { seed }); w.advanceTo(55);
  const f = w.files(56, "full"), rows = importInvoices(f.invoices).rows, end = lastDay(rows);
  return { name: `${key} ${seed}`, now: new Date(`${end}T18:00:00Z`), files: [{ kind: "invoices", filename: "invoices.csv", rows }, { kind: "bills", filename: "bills.csv", rows: importBills(f.bills).rows }] };
});
const dbOf = (inputs) => { const db = fakeDb(); const rpc = db.rpc.bind(db); db.rpc = async (name, args) => (name === "mcp_hubris" ? { data: { inputs }, error: null } : rpc(name, args)); return db; };
test("readings: the gaps are the screen's own, word for word, on Henderson and on four invented companies; none is about a customer, a payment or a price", async () => {
  for (const [name, files, how] of [["Henderson", null, {}], ...[...WORLDS, LATE].map((w) => [w.name, w.files, { now: w.now }])]) {
    const held = files ?? (await fakeDb().rpc("mcp_hubris", { p_token_hash: hashKey(KEY_A) })).data.inputs, first = Object.fromEntries(held.map((x) => [x.kind, x]));
    const day = lastDay(first.invoices.rows), sheet = { kind: "setup", rows: handKept(first.setup?.rows ?? {}, { rows: first.invoices.rows, day }) };
    for (const sent of [held, [...held.filter((x) => x.kind !== "setup"), sheet]]) {
      const said = await ask("readings", { which: ["gaps"], limit: 200 }, { ...how, db: dbOf(sent) }); assert.equal(said.isError, false, said.text);
      const inputs = withDay(assemble(Object.fromEntries(sent.map((x) => [x.kind, x])), []), how.now ?? NOW()), ont = ontologyOf(inputs);
      const screen = gapsNow({ inputs, ont, today: inputs.today }).map((g) => `${g.title} | ${g.says}`), got = said.data.gaps.gaps.map((g) => `${g.title} | ${g.says}`);
      assert.deepEqual(got, screen, `${name}: the connector and the screen say the same, once each`);
      assert.equal(got.length, sent === held ? 0 : 1, `${name}: the sheet kept by hand, and nothing where none was sent`);
      for (const g of got) assert.ok(said.text.includes(g.split(" | ")[0]), g);
      for (const re of FOUND) assert.doesNotMatch(said.text, re, name);
      assert.doesNotMatch(said.text, /healthy|usual rhythm|as fast as it usually|kept up with your costs/i, name);
    }
  }
});

test("readings: a sales export alone claims nothing and says what to ask; what is gone can't be asked for", async () => {
  const b = await ask("readings", { which: ["gaps"] }, { key: KEY_B });
  assert.equal(b.isError, false, b.text);
  assert.match(b.text, /The owner hasn't said what is missing, and no list kept by hand is in what they sent\. Ask what they still do by hand, and claim nothing\./);
  assert.deepEqual(b.data.gaps.gaps, []);
  for (const gone of ["slipping", "lapsed", "stale_prices", "slow_payers", "account"]) assert.equal((await ask("readings", { which: [gone] })).isError, true, gone);
});

test("readings: stock, from the count and the purchase orders: what's running low, the measured lead time, the draft order", async () => {
  const golden = JSON.parse(readFileSync(new URL("../../scripts/fixtures/henderson/golden.json", import.meta.url), "utf8")).stock;
  const { text, data, isError } = await ask("readings", { which: ["stock"] });
  assert.equal(isError, false, text);
  assert.match(text, /### Stock\n\nOn hand starts from henderson-stock-count\.csv/);
  assert.deepEqual(data.stock.running_low.map((l) => [l.product, l.supplier, l.days_left]), [["Fryer oil, 35 lb jug", golden.running_low.supplier, golden.running_low.days_on_hand]]);
  assert.equal(data.stock.running_low[0].label, "Estimate");
  assert.match(data.stock.drafts[0].text, /^Purchase order for LONE STAR OILS\n\nHenderson Supply would like to order:\n- \d+ × Fryer oil, 35 lb jug \(FRY35\)/);
  const oil = data.stock.lead_times.find((t) => t.supplier === golden.lead_time.supplier);
  assert.equal(oil.measured, true);
  assert.match(text, /an estimate of when a product runs out/); assert.doesNotMatch(text, /billed\./, "no word of an offer that is gone");
  const b = await ask("readings", { which: ["stock"] }, { key: KEY_B });
  assert.deepEqual(b.data.stock.running_low, []);
  assert.equal(b.data.stock.needs.length, 3);
});

// what the readings that went held and is still so, whichever way it is asked
test("readings: the accounts planted in Henderson's files are no finding any more, and are read where a customer is asked for; an order on the ordering page is in no table", async () => {
  const { text } = await ask("readings", { which: ["gaps"], limit: 200 });
  assert.match(text, /^## Readings at Henderson Supply/); assert.match(text, /As of Nov 30, 2026, the last day in henderson-invoices\.csv\. From your invoices and supplier bills\./);
  for (const who of ["Acme Foods", "Blue Door Catering"]) assert.ok(!text.includes(who), who);
  // what a customer owes is a plain fact of theirs, said where the customer is read
  assert.match((await ask("objects", { kind: "customer", key: "northside grill" })).text, /terms_days[^]*days_to_pay: 57[^]*Not paid yet, 8 in all/);
  assert.doesNotMatch(text, /Worth a year|Estimate\)|No range|Each estimate holds|Calls on/);
  const joe = await ask("objects", { kind: "customer", key: "joe's diner" }); assert.equal(joe.isError, false, joe.text); assert.doesNotMatch(joe.text, /2026-11-26|Nov 26/, "his order there is not on his invoices");
  for (const table of ["orders", "invoice_lines"]) assert.equal((await ask("query", { table, where: [{ field: "order", op: "starts_with", value: "ORDER-" }] })).data.total, 0, table);
  const none = await ask("objects", { kind: "customer", key: "nobody's café" }); assert.equal(none.isError, true);
});

test("readings as of a day: the files cut back to it, and a day that is not one refused", async () => {
  // a day asked for, as a date or N days ago, and with it the other readings as of that day
  const oct = await ask("readings", { which: ["gaps"], as_of: "60 days ago" });
  assert.equal(oct.data.as_of, "2026-10-01");
  assert.deepEqual(oct.data.gaps.gaps, [], "and nobody gone quiet by then either");
  assert.equal((await ask("readings", { which: ["gaps"], as_of: "2026-10-01" })).text, (await ask("readings", { which: ["gaps"], as_of: "60 days ago" })).text);
  // refused, each with what to send instead: a day that is not one, before any file is read; a day outside the invoices
  const fresh = fakeDb();
  const bad = await ask("readings", { which: ["gaps"], as_of: "last Tuesday" }, { db: fresh });
  assert.equal(bad.isError, true);
  assert.match(bad.text, /as_of is a day: YYYY-MM-DD, or "N days ago"/);
  assert.equal(fresh.calls.filter((c) => c.name === "mcp_hubris").length, 0, "refused before any file is read");
  assert.match((await ask("readings", { which: ["gaps"], as_of: "2027-01-04" })).text, /as_of is a day the invoices cover: from 2025-06-02 to 2026-11-30\./);
  // a reading retired with the offer it served is refused by name, like any other that is not there (2026-12-29)
  assert.equal((await ask("readings", { which: ["hindsight"] })).isError, true);
});

test("a business with no invoices on file is told what to send; before the migration, that the part is not switched on", async () => {
  // what is missing needs none: they may have said it, or sent the sheet they work from
  const none = await ask("readings", { which: ["gaps"] }, { db: fakeDb({ hubris: false }) });
  assert.equal(none.isError, false, none.text); assert.match(none.text, /no invoices are in yet\./); assert.deepEqual(none.data.gaps.gaps, []);
  for (const [name, args] of [["describe", {}], ["query", { table: "accounts" }], ["readings", { which: ["stock"] }]]) {
    const r = await ask(name, args, { db: fakeDb({ hubris: false }) });
    assert.equal(r.isError, true, name);
    assert.match(r.text, /Nothing of this business is on file yet\. .*the spreadsheets they work from, and an export of their invoices/, name);
  }
  const missing = await ask("describe", {}, { db: fakeDb({ newMissing: true }) });
  assert.equal(missing.isError, true);
  assert.match(missing.text, /not switched on yet/);
});

test("the migration hands over only the key's own client's rows, to the service role only", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261221000010_mcp_hubris_no_calls.sql", import.meta.url), "utf8");
  assert.match(sql, /create or replace function public\.mcp_hubris\(p_token_hash text\)/);
  assert.match(sql, /v_client uuid := private\.mcp_client\(p_token_hash\);/);
  assert.match(sql, /security definer\s+set search_path = ''/);
  for (const t of ["hubris_inputs i", "hubris_orders o"]) {
    const alias = t.split(" ")[1];
    assert.match(sql, new RegExp(`from public\\.${t.replace(" ", "\\s+")}\\s+where ${alias}\\.client_id = v_client`), t);
  }
  assert.ok(sql.includes("revoke execute on function public.mcp_hubris(text) from public, anon, authenticated;"));
  assert.ok(sql.includes("grant execute on function public.mcp_hubris(text) to service_role;"));
  assert.doesNotMatch(sql, /insert\s+into|update\s+public|delete\s+from/i, "reading changes nothing");
});

test("one client cannot read another's data through describe, query or readings", async () => {
  const db = fakeDb();
  const A_NAMES = /Henderson|Acme|Joe's Diner|Cedar Creek|Blue Door/;
  const asks = [["describe", {}], ["query", { table: "accounts", limit: 200 }], ["query", { table: "invoice_lines", limit: 200 }], ["readings", { which: ["gaps", "stock"] }]];
  for (const [name, args] of asks) {
    const a = await ask(name, args, { key: KEY_A, db });
    assert.ok(!JSON.stringify(a.json).includes(MARKER_B), `${name}: client B's data reached client A`);
    const b = await ask(name, args, { key: KEY_B, db });
    assert.doesNotMatch(JSON.stringify(b.json), A_NAMES, `${name}: client A's data reached client B`);
  }
  const mine = await ask("query", { table: "accounts", limit: 200 }, { key: KEY_B, db });
  assert.ok(mine.text.includes(`${MARKER_B} Grill`), "B's own account is there for B");
  const theirs = await ask("objects", { kind: "customer", key: "acme foods" }, { key: KEY_B, db });
  assert.equal(theirs.isError, true);
  assert.doesNotMatch(theirs.text.replace('"acme foods"', ""), A_NAMES);
  assert.doesNotMatch(theirs.text, /Nearest:/);
});

test("every read says what it is: no absence announced, no claim it cannot back", async () => {
  const db = fakeDb();
  const answers = [];
  for (const key of [KEY_A, KEY_B]) {
    for (const [name, args] of [["describe", {}], ["query", { table: "accounts", limit: 200 }], ["readings", { which: ["gaps", "stock"] }],
      ["readings", { which: ["gaps"], limit: 200 }], ["readings", { which: ["gaps"], as_of: "2026-06-01" }]]) {
      const a = await ask(name, args, { key, db });
      answers.push(`${a.text}\n${JSON.stringify(a.data)}`);
    }
  }
  answers.push((await ask("describe", {}, { db: fakeDb({ hubris: false }) })).text);
  for (const s of answers) {
    for (const [name, rx] of [["ABSENCE", ABSENCE], ["CLAIM", CLAIM], ["OTHERS", OTHERS]]) {
      const m = rx.exec(s);
      assert.equal(m, null, `${name}: "${m && s.slice(Math.max(0, m.index - 60), m.index + 60)}"`);
    }
  }
});
