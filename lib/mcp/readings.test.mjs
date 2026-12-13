// The connector's reads of the owner's data (docs/build/FDE.md, "The connector's building blocks (2026-12-12)"):
// describe, query and readings, through POST /mcp with the fake database of lib/mcp/fixtures.mjs. Client A holds
// Henderson Supply's made-up files, client B an invented distributor whose every name carries MARKER_B. Every figure
// names its source; one client never reads another's; the ordering page's orders are not read. Every business and
// figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleMcp } from "./routes.js";
import { NO_RANGE } from "../rules.js";
import { SlidingWindow } from "../ratelimit.js";
import { ENV, KEY_A, KEY_B, MARKER_B, fakeDb } from "./fixtures.mjs";
import { ABSENCE, CLAIM, OTHERS } from "../../scripts/lib/says-what-it-is.mjs";

const NOW = () => new Date("2026-11-30T18:00:00Z");   // noon in Dallas
let n = 0;

async function ask(name, args = {}, { key = KEY_A, db = fakeDb() } = {}) {
  const res = await handleMcp(new Request("https://www.hubricon.com/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18", authorization: `Bearer ${key}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: args } }),
  }), { env: ENV, makeDb: () => db, now: NOW, limiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }),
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
  assert.deepEqual(data.tables.map((t) => t.table), ["accounts", "items", "prices", "orders", "invoice_lines", "payments", "bills", "stock", "purchase_orders"]);
  const by = Object.fromEntries(data.tables.map((t) => [t.table, t]));
  assert.equal(by.accounts.rows, 40);
  assert.equal(by.invoice_lines.rows, 7195, "every line of the invoice file");
  assert.deepEqual([by.invoice_lines.first, by.invoice_lines.last], ["2025-06-02", "2026-11-30"]);
  assert.deepEqual(by.orders.fields, { text: ["order", "account"], dates: ["date", "due", "paid"], "yes/no": ["open"], numbers: ["total_usd", "lines", "units", "days_to_pay", "days_past_due"] });
  assert.deepEqual(by.invoice_lines.units, { qty: "units" }, "a unit only where the name does not say it");
  assert.deepEqual(by.stock.estimates, ["days_left", "running_low"]);
  assert.deepEqual(data.missing, [], "Henderson sent every file");
  assert.match(text, /- \*\*accounts\*\* \(40 rows, Jun 9, 2026 to Nov 30, 2026\): Each account you invoice\. text: account, number, kind; dates: first_order, last_order; numbers: terms_days, orders/);
  assert.match(text, /A field ending _usd is dollars, _pct a percent/);
  assert.match(text, /### The owner's lists \(0 of 12\)\nNone kept yet\./);
  assert.equal(data.caps.rows_a_query_returns, 200);
  assert.ok(text.length < 3200, `short: ${text.length} characters`);
  assert.deepEqual(db.calls.filter((c) => c.name === "mcp_hubris").map((c) => Object.keys(c.args)), [["p_token_hash"]], "one read, by the key's hash");
  // one table in full: each field's type, unit and meaning
  const orders = await ask("describe", { table: "orders" });
  assert.equal(orders.isError, false, orders.text);
  assert.match(orders.text, /^## orders at Henderson Supply, as of Nov 30, 2026\n\nEach order as invoiced: one an invoice/);
  assert.match(orders.text, /- total_usd \(number, \$\): what the order came to/);
  assert.deepEqual(orders.data.fields.find((f) => f.field === "total_usd"), { field: "total_usd", type: "number", unit: "$", means: "what the order came to" });
  const stock = await ask("describe", { table: "stock" });
  assert.match(stock.text, /days_left and running_low are estimates: say so/);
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
test("readings: slipping and lapsed accounts, each with what Hubris sees, its worth as an estimate, any call out on it and its lines", async () => {
  const { status, text, data, isError } = await ask("readings", { which: ["slipping", "lapsed"] });
  assert.equal(status, 200);
  assert.equal(isError, false, text);
  assert.match(text, /^## Readings at Henderson Supply/);
  assert.match(text, /As of Nov 30, 2026, the last day in henderson-invoices\.csv\. From your invoices and supplier bills\./);
  assert.deepEqual(data.slipping.accounts.map((s) => [s.account, s.state]), [["Acme Foods", "slipping"]]);
  assert.deepEqual(data.lapsed.accounts.map((s) => [s.account, s.state]), [["Blue Door Catering", "lost"]]);
  const acme = data.slipping.accounts[0];
  assert.match(acme.what_hubris_sees, /^Acme Foods orders every \d+ days, about \$[\d,]+ each time\. Its last order came \d+ days ago\./);
  // a late account carries no dollar range (lib/rules.js NO_RANGE, the estimation scientist, 2026-12-13); a lost one keeps its estimate
  assert.deepEqual(acme.worth_a_year, { low_usd: null, high_usd: null, label: "No range", assumption: NO_RANGE });
  const blue = data.lapsed.accounts[0];
  assert.equal(blue.worth_a_year.label, "Estimate");
  assert.ok(blue.worth_a_year.low_usd > 0 && blue.worth_a_year.high_usd >= blue.worth_a_year.low_usd);
  assert.deepEqual([acme.call.state, acme.call.said], ["out", "out"], "the call already out on it");
  assert.equal(data.lapsed.accounts[0].call, null);
  assert.ok(acme.evidence.lines.length > 0 && acme.evidence.file === "henderson-invoices.csv");
  assert.match(text, /\| Acme Foods \| .+ \| A reorder reminder to Acme Foods, with its usual order attached\. \(call h-acme-1: out\) \| lines [\d, ]+(and \d+ more)? of henderson-invoices\.csv \|/);
  assert.ok(text.includes(`| Acme Foods | `) && text.includes(" | No range | "), "no range in the table for a late account");
  assert.ok(text.includes(NO_RANGE), "and how it counts instead, said once");
  assert.deepEqual(data.slipping.won_back, ["Marigold Café"]);
  assert.match(text, /Every worth and every running-low day is an estimate/);
});

test("readings: prices left behind from the bills, slow payers from the paid dates; each says what it needs where a file is missing", async () => {
  const { text, data, isError } = await ask("readings", { which: ["stale_prices", "slow_payers"] });
  assert.equal(isError, false, text);
  assert.deepEqual(data.stale_prices.accounts.map((s) => s.account), ["Cedar Creek Café", "Pecan Street Kitchen", "Trinity Taqueria"]);
  assert.ok(data.stale_prices.accounts.every((s) => s.cost_rose_pct > 0 && s.worth_a_year.label === "Estimate" && s.rule === "STALE_PRICE_COST"));
  assert.match(text, /Costs from henderson-bills\.csv\./);
  assert.deepEqual(data.slow_payers.accounts.map((s) => s.account), ["Northside Grill"], "the planted slow payer");
  const b = await ask("readings", { which: ["stale_prices", "slow_payers"] }, { key: KEY_B });
  assert.equal(b.isError, false);
  assert.deepEqual([b.data.stale_prices.accounts, b.data.slow_payers.accounts], [[], []]);
  assert.match(b.text, /supplier bills' unit costs against the invoices' unit prices/);
  assert.match(b.text, /carries no paid date yet/);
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
  assert.match(text, /never billed/);
  const b = await ask("readings", { which: ["stock"] }, { key: KEY_B });
  assert.deepEqual(b.data.stock.running_low, []);
  assert.equal(b.data.stock.needs.length, 3);
});

test("readings: one account in full, by a unique part of its name; its orders are its invoices, never the ordering page's", async () => {
  const { text, data, isError } = await ask("readings", { which: ["account"], account: "acme" });
  assert.equal(isError, false, text);
  assert.equal(data.account.account, "Acme Foods");
  assert.match(text, /### Acme Foods\n\nAcme Foods orders every \d+ days\. It is \d+ days late/);
  for (const label of ["Yearly value", "Usual gap", "Usual order", "Prices last changed"]) assert.match(text, new RegExp(`\\| ${label} \\|`), label);
  assert.match(text, /#### Its last 10 orders of \d+/, "10 by default");
  assert.equal(data.account.orders.length, 10);
  assert.match(text, /\d+ more orders, older: raise limit \(up to 200\) to see them\./);
  const twelve = await ask("readings", { which: ["account"], account: "acme", limit: 12 });
  assert.equal(twelve.data.account.orders.length, 12);
  assert.match(twelve.text, /#### Its last 12 orders/);
  assert.equal((await ask("readings", { which: ["account"], account: "acme", limit: 500 })).isError, true, "200 at most");
  assert.match(text, /#### Calls on Acme Foods\n- Nov 30, 2026: A reorder reminder to Acme Foods/);
  // Joe's Diner placed two orders on the ordering page (fixtures ordersA): the connector reads neither
  const joe = await ask("readings", { which: ["account"], account: "Joe's Diner" });
  assert.equal(joe.data.account.account, "Joe's Diner");
  assert.ok(!joe.data.account.orders.some((o) => o.when === "2026-11-26"), "the ordering page's Nov 26 order is not on its branch: Joe's invoices hold none that day");
  for (const table of ["orders", "invoice_lines"]) {
    const page = await ask("query", { table, where: [{ field: "order", op: "starts_with", value: "ORDER-" }] });
    assert.equal(page.data.total, 0, `no ordering-page order in ${table}`);
  }
  const none = await ask("readings", { which: ["account"], account: "Nobody's Café" });
  assert.equal(none.isError, true);
  assert.match(none.text, /No account named "Nobody's Café" in henderson-invoices\.csv\./);
  const unnamed = await ask("readings", { which: ["account"] });
  assert.equal(unnamed.isError, true);
  assert.match(unnamed.text, /name it in account/);
});

test("readings as of a day, and hindsight: the file cut back 90 days by default, who the rules named then and what each did after", async () => {
  const db = fakeDb();
  const { text, data, isError } = await ask("readings", { which: ["hindsight"] }, { db });
  assert.equal(isError, false, text);
  assert.match(text, /^## Readings at Henderson Supply\n\nAs of Sep 1, 2026, 90 days before the last day in henderson-invoices\.csv \(Nov 30, 2026\): only rows up to Sep 1, 2026 are read, and hindsight then reads the days after\.\n\n### Hindsight on your own file: Sep 1, 2026 to Nov 30, 2026\n\n\*\*Of the 2 accounts the rules named on Sep 1, 2026 \(1 slipping, 1 lapsed\), 1 \(50%\) had not ordered again by Nov 30, 2026; of the 34 steady accounts, every one ordered again\.\*\* Had not ordered again, by kind: lapsed, 1 of 1 \(100%\); slipping, 0 of 1 \(0%\)\.\n/);
  assert.match(text, /\| Blue Door Catering \| lapsed \| 14 days \| 84 days \| No order by Nov 30, 2026 \| line 4035 of henderson-invoices\.csv \|/);
  assert.match(text, /\| Marigold Café \| slipping: late on its rhythm \| 10 days \| 29 days \| Ordered again: 5 orders, the first 41 days after \| lines \d+, \d+ of henderson-invoices\.csv \|/);
  assert.match(text, /Hindsight reads who ordered again after the day, from the invoices alone\. It measures no win-back, and no dollar is credited or promised\.$/);
  assert.doesNotMatch(text, /\$|Estimate|worth/i, "no dollar, no worth: counts, days and dates only");
  assert.deepEqual([data.as_of, data.last_day, data.hindsight.as_of, data.hindsight.through, data.hindsight.label], ["2026-09-01", "2026-11-30", "2026-09-01", "2026-11-30", "Hindsight on your own file"]);
  assert.deepEqual(data.hindsight.named, { accounts: 2, stopped: 1, came_back: 1, came_back_after_a_note: 0, slipping: { named: 1, stopped: 0 }, lapsed: { named: 1, stopped: 1 } });
  assert.deepEqual(data.hindsight.steady, { accounts: 34, stopped: 0, kept_ordering: 34 });
  assert.equal(db.calls.filter((c) => c.name === "mcp_hubris").length, 1, "one read");
  // a day asked for, as a date or N days ago, and with it the other readings as of that day
  const oct = await ask("readings", { which: ["hindsight", "slipping"], as_of: "60 days ago" });
  assert.equal(oct.data.hindsight.as_of, "2026-10-01");
  assert.equal(oct.data.as_of, "2026-10-01");
  assert.deepEqual(oct.data.slipping.accounts.map((a) => a.account), ["Marigold Café"], "slipping as of Oct 1, not Nov 30");
  assert.equal((await ask("readings", { which: ["slipping"], as_of: "2026-10-01" })).text, (await ask("readings", { which: ["slipping"], as_of: "60 days ago" })).text);
  // refused, each with what to send instead: a day that is not one, before any file is read; a day outside the invoices;
  // hindsight without two weeks after its day
  const fresh = fakeDb();
  const bad = await ask("readings", { which: ["slipping"], as_of: "last Tuesday" }, { db: fresh });
  assert.equal(bad.isError, true);
  assert.match(bad.text, /as_of is a day: YYYY-MM-DD, or "N days ago"/);
  assert.equal(fresh.calls.filter((c) => c.name === "mcp_hubris").length, 0, "refused before any file is read");
  assert.match((await ask("readings", { which: ["slipping"], as_of: "2027-01-04" })).text, /as_of is a day the invoices cover: from 2025-06-02 to 2026-11-30\./);
  const close = await ask("readings", { which: ["hindsight"], as_of: "5 days ago" });
  assert.equal(close.isError, true);
  assert.match(close.text, /Hindsight needs at least 14 days after as_of to read what happened: a day on or before Nov 16, 2026, or "90 days ago"\./);
  // client B's own file: none of A's accounts
  const b = await ask("readings", { which: ["hindsight"] }, { key: KEY_B });
  assert.equal(b.isError, false, b.text);
  assert.match(b.text, /On Sep 1, 2026 the rules named no account; of the 2 steady accounts, every one ordered again by Nov 30, 2026\./);
  assert.doesNotMatch(JSON.stringify(b.data) + b.text, /Henderson|Acme|Blue Door|Marigold/);
});

test("a business with no invoices on file is told what to send; before the migration, that the part is not switched on", async () => {
  for (const [name, args] of [["describe", {}], ["query", { table: "accounts" }], ["readings", { which: ["slipping"] }]]) {
    const r = await ask(name, args, { db: fakeDb({ hubris: false }) });
    assert.equal(r.isError, true, name);
    assert.match(r.text, /invoice export/, name);
  }
  const missing = await ask("describe", {}, { db: fakeDb({ newMissing: true }) });
  assert.equal(missing.isError, true);
  assert.match(missing.text, /not switched on yet/);
});

test("the migration hands over only the key's own client's rows, to the service role only", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261204000010_mcp_hubris.sql", import.meta.url), "utf8");
  assert.match(sql, /create or replace function public\.mcp_hubris\(p_token_hash text\)/);
  assert.match(sql, /v_client uuid := private\.mcp_client\(p_token_hash\);/);
  assert.match(sql, /security definer\s+set search_path = ''/);
  for (const t of ["hubris_inputs i", "hubris_calls c", "hubris_orders o"]) {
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
  const asks = [["describe", {}], ["query", { table: "accounts", limit: 200 }], ["query", { table: "invoice_lines", limit: 200 }], ["readings", { which: ["slipping", "lapsed", "stale_prices", "slow_payers", "stock"] }]];
  for (const [name, args] of asks) {
    const a = await ask(name, args, { key: KEY_A, db });
    assert.ok(!JSON.stringify(a.json).includes(MARKER_B), `${name}: client B's data reached client A`);
    const b = await ask(name, args, { key: KEY_B, db });
    assert.doesNotMatch(JSON.stringify(b.json), A_NAMES, `${name}: client A's data reached client B`);
  }
  const mine = await ask("readings", { which: ["slipping", "lapsed"] }, { key: KEY_B, db });
  assert.ok([...mine.data.slipping.accounts, ...mine.data.lapsed.accounts].some((s) => s.account === `${MARKER_B} Grill`), "B's own account is there for B");
  const theirs = await ask("readings", { which: ["account"], account: "Acme Foods" }, { key: KEY_B, db });
  assert.equal(theirs.isError, true);
  assert.doesNotMatch(theirs.text.replace('"Acme Foods"', ""), A_NAMES);
  assert.doesNotMatch(theirs.text, /Close:/);
});

test("every read says what it is: no absence announced, no claim it cannot back", async () => {
  const db = fakeDb();
  const answers = [];
  for (const key of [KEY_A, KEY_B]) {
    for (const [name, args] of [["describe", {}], ["query", { table: "accounts", limit: 200 }], ["readings", { which: ["slipping", "lapsed", "stale_prices", "slow_payers", "stock"] }],
      ["readings", { which: ["hindsight", "slipping", "lapsed"], limit: 200 }], ["readings", { which: ["hindsight"], as_of: "2026-06-01" }],
      ["readings", { which: ["account"], account: key === KEY_A ? "Acme Foods" : "Grill" }], ["readings", { which: ["account"], account: "Nobody" }]]) {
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
