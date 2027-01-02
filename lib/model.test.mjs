// lib/model.js on small invented rows whose answers are counted by hand: the tables, a query's filters, groups and
// measures, its citations, and the checks that refuse a query the data does not have. Every account and figure here is
// invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TABLES, checkQuery, describeModel, querySaid, runQuery, tablesOf, weekOf } from "./model.js";

// Ann orders every Monday in November 2026 ($100, then $120); Bo once on Wed Nov 4 ($300, two lines), paid 40 days later
const row = (line, who, when, what, cents, extra = {}) => ({ line, who, when, what, code: what.slice(0, 3).toUpperCase(), qty: 1, unitCents: cents, cents, invoice: `${who}-${when}`, ...extra });
const ROWS = [
  row(2, "Ann", "2026-11-02", "Flour", 10000), row(3, "Ann", "2026-11-09", "Flour", 10000),
  row(4, "Ann", "2026-11-16", "Flour", 12000), row(5, "Ann", "2026-11-23", "Flour", 12000), row(6, "Ann", "2026-11-30", "Flour", 12000),
  row(7, "Bo", "2026-11-04", "Flour", 20000, { due: "2026-12-04", paid: "2026-12-14" }), row(8, "Bo", "2026-11-04", "Salt", 10000, { due: "2026-12-04", paid: "2026-12-14" }),
];
const IN = { rows: ROWS, files: { invoices: "invented.csv" } };
const run = (q, how) => { const c = checkQuery(q, how); assert.ok(c.query, c.say); return runQuery(c.query, IN, "2026-11-30"); };

test("orders: one an invoice, with its total and its lines", () => {
  const r = run({ table: "orders", fields: ["order", "account", "date", "total_usd", "lines"], sort: [{ by: "date" }] });
  assert.deepEqual(r.rows.map(({ cites, ...x }) => x), [
    { order: "Ann-2026-11-02", account: "Ann", date: "2026-11-02", total_usd: 100, lines: 1 },
    { order: "Bo-2026-11-04", account: "Bo", date: "2026-11-04", total_usd: 300, lines: 2 },
    { order: "Ann-2026-11-09", account: "Ann", date: "2026-11-09", total_usd: 100, lines: 1 },
    { order: "Ann-2026-11-16", account: "Ann", date: "2026-11-16", total_usd: 120, lines: 1 },
    { order: "Ann-2026-11-23", account: "Ann", date: "2026-11-23", total_usd: 120, lines: 1 },
    { order: "Ann-2026-11-30", account: "Ann", date: "2026-11-30", total_usd: 120, lines: 1 },
  ]);
  assert.deepEqual(r.rows[1].cites, { file: "invented.csv", lines: [7, 8] });
});

test("group, count, sum, median, by week (named by its Monday) and by month; one total row with no group", () => {
  const by = run({ table: "orders", group_by: ["account"], measures: [{ op: "count" }, { op: "sum", field: "total_usd" }, { op: "median", field: "total_usd" }], sort: [{ by: "sum_total_usd", dir: "desc" }] });
  assert.deepEqual(by.rows.map(({ cites, ...x }) => x), [
    { account: "Ann", count: 5, sum_total_usd: 560, median_total_usd: 120 },
    { account: "Bo", count: 1, sum_total_usd: 300, median_total_usd: 300 },
  ]);
  assert.deepEqual(by.rows[0].cites.lines, [2, 3, 4, 5, 6]);
  const weeks = run({ table: "invoice_lines", group_by: ["date:week"], measures: [{ op: "sum", field: "amount_usd" }], sort: [{ by: "date:week" }] });
  assert.deepEqual(weeks.rows.map((x) => [x["date:week"], x.sum_amount_usd]), [["2026-11-02", 400], ["2026-11-09", 100], ["2026-11-16", 120], ["2026-11-23", 120], ["2026-11-30", 120]]);
  assert.equal(weekOf("2026-11-08"), "2026-11-02", "a Sunday belongs to the week of the Monday before");
  const month = run({ table: "invoice_lines", group_by: ["date:month"], measures: [{ op: "count" }] });
  assert.deepEqual(month.rows.map(({ cites, ...x }) => x), [{ "date:month": "2026-11", count: 7 }]);
  const all = run({ table: "invoice_lines", measures: [{ op: "sum", field: "amount_usd" }, { op: "max", field: "date" }] });
  assert.deepEqual(all.rows.map(({ cites, ...x }) => x), [{ sum_amount_usd: 860, max_date: "2026-11-30" }]);
});

test("filters: text ignores case, dates take N days ago from the files' last day, numbers given as text; the limit and the total", () => {
  assert.deepEqual(run({ table: "invoice_lines", where: [{ field: "item", op: "=", value: "salt" }] }).rows.map((x) => x.account), ["Bo"]);
  assert.equal(run({ table: "orders", where: [{ field: "date", op: ">=", value: "14 days ago" }] }).total, 3, "Nov 16, 23 and 30");
  assert.equal(run({ table: "orders", where: [{ field: "total_usd", op: ">", value: "110" }] }).total, 4);
  assert.equal(run({ table: "orders", where: [{ field: "due", op: "is_empty" }] }).total, 5);
  const top = run({ table: "orders", sort: [{ by: "total_usd", dir: "desc" }], limit: 2 });
  assert.deepEqual([top.rows.length, top.total, top.rows[0].total_usd], [2, 6, 300]);
});

test("accounts: rhythm, spend against its usual, and days past its usual gap, counted by hand", () => {
  const r = run({ table: "accounts", fields: ["account", "orders", "usual_gap_days", "days_since_order", "days_past_usual", "spend_usd", "items"] }, { kept: true });
  assert.match(checkQuery({ table: "accounts", fields: ["account", "usual_gap_days"] }).say, /"usual_gap_days" is not a field of accounts/, "for a list an owner already keeps, and for no new question (docs/build/GAPS.md)");
  assert.deepEqual(r.rows.map(({ cites, ...x }) => x), [
    { account: "Ann", orders: 5, usual_gap_days: 7, days_since_order: 0, days_past_usual: -7, spend_usd: 560, items: 1 },
    { account: "Bo", orders: 1, usual_gap_days: null, days_since_order: 26, days_past_usual: null, spend_usd: 300, items: 2 },
  ]);
});

test("a query the data does not have is refused, each problem named; a kept list's cap on conditions", () => {
  assert.match(checkQuery({ table: "orderz" }).say, /^table is one of accounts, items/);
  const say = checkQuery({ table: "orders", where: [{ field: "date", op: "contains", value: "x" }, { field: "date", op: ">", value: "last week" }], measures: [{ op: "sum", field: "account" }], fields: ["order"], limit: 0 }).say;
  assert.match(say, /- where\[0\]: contains takes a text field; date is a date/);
  assert.match(say, /- where\[1\]\.value: a date as YYYY-MM-DD, "as_of" .* or "N days ago"/);
  assert.match(say, /- measures\[0\]: sum takes a number field; account is text/);
  assert.match(say, /- limit: a whole number from 1 to 200/);
  assert.match(checkQuery({ table: "orders", measures: [{ op: "count" }], fields: ["order"] }).say, /- fields picks the columns of rows that are not grouped/);
  const seven = Array.from({ length: 7 }, () => ({ field: "date", op: "not_empty" }));
  assert.ok(checkQuery({ table: "orders", where: seven }).query);
  assert.match(checkQuery({ table: "orders", where: seven }, { maxWhere: 6 }).say, /where takes at most 6 conditions/);
});

test("describe counts each table and names the file that fills an empty one; a query reads back as one sentence", () => {
  const d = describeModel(IN, "2026-11-30");
  assert.deepEqual(d.tables.map((t) => [t.table, t.rows]), [["accounts", 2], ["items", 2], ["prices", 4], ["orders", 6], ["invoice_lines", 7], ["returns", 0], ["payments", 1], ["bills", 0], ["stock", 0], ["purchase_orders", 0]]);
  assert.deepEqual(d.missing.map((m) => m.table), ["bills", "stock", "purchase_orders"]);
  // Ann's flour went from $100 to $120: two dated prices, the later one current, up 20%
  const ann = run({ table: "prices", where: [{ field: "account", op: "=", value: "Ann" }], fields: ["unit_price_usd", "from", "to", "times", "current", "change_pct"] }, { kept: true });
  assert.match(checkQuery({ table: "prices", fields: ["change_pct"] }).say, /"change_pct" is not a field of prices/, "a price going up is not told to anybody who did not already keep a list of it");
  assert.deepEqual(ann.rows.map(({ cites, ...x }) => x), [
    { unit_price_usd: 100, from: "2026-11-02", to: "2026-11-09", times: 2, current: false, change_pct: null },
    { unit_price_usd: 120, from: "2026-11-16", to: "2026-11-30", times: 3, current: true, change_pct: 20 },
  ]);
  assert.ok(Object.values(TABLES).every((t) => Object.keys(t.fields).length >= 4 && t.means.endsWith(".")));
  const q = checkQuery({ table: "orders", where: [{ field: "account", op: "contains", value: "ann" }, { field: "date", op: ">=", value: "28 days ago" }], group_by: ["date:week"], measures: [{ op: "sum", field: "total_usd" }], sort: [{ by: "sum_total_usd", dir: "desc" }] }).query;
  assert.equal(querySaid(q), 'orders, where account contains "ann" and date on or after 28 days ago, by date:week, with the sum of total_usd, sum_total_usd highest first');
});

test("how often a silence this long comes, on each account's own rhythm: a steady weekly buyer three weeks quiet is rare, a lumpy one is not", () => {
  const day = (n) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);
  const orders = (who, days) => days.map((n, i) => ({ line: i + 2, who, when: day(n), what: "Flour", cents: 1000 }));
  const rows = [...orders("Steady", [0, 7, 14, 21, 28, 35, 42, 49]), ...orders("Lumpy", [0, 4, 24, 27, 49]), ...orders("New", [60, 67]), { line: 99, who: "Clock", when: day(70), what: "Flour", cents: 1 }];
  const got = runQuery(checkQuery({ table: "accounts", fields: ["account", "gap_this_long_pct"] }, { kept: true }).query, { rows, files: { invoices: "x.csv" } }, day(70));
  const of = Object.fromEntries(got.rows.map((r) => [r.account, r.gap_this_long_pct]));
  assert.ok(of.Steady < 5, `steady: ${of.Steady}`);
  assert.ok(of.Lumpy > 10, `lumpy: ${of.Lumpy}`);
  assert.equal(of.New, null, "too few gaps to say");
});

test("an item's price is the one most of its customers now pay, not the last customer's, and its margin is on that", () => {
  const sale = (line, who, when, unitCents, cents = unitCents) => ({ line, who, invoice: `P${line}`, when, code: "HCS", what: "Cap screws", qty: 1, unitCents, cents });
  const rows = [
    // three who left long ago at an old price; three who pay $32.65; one on an old sheet; one charged more, last of all
    ...["Gone A", "Gone B", "Gone C", "Gone D"].map((w, i) => sale(i + 2, w, "2025-01-10", 2800)),
    sale(10, "Ann", "2026-05-01", 3095), sale(11, "Ann", "2026-06-01", 3265), sale(12, "Bo", "2026-06-02", 3265), sale(13, "Cy", "2026-05-20", 3265),
    sale(14, "Dee", "2026-06-03", 3095), sale(15, "Eve", "2026-06-05", 3440), sale(16, "Cy", "2026-06-05", 0), sale(17, "Bo", "2026-06-05", 3440, -3440),
  ];
  const bill = (line, when, unitCents, code = "HCS") => ({ line, supplier: "NORDEN", when, code, what: "Cap screws", qty: 1, unitCents, cents: unitCents });
  const read = (bills) => runQuery({ table: "items", where: [], group_by: [], measures: [], sort: [], fields: ["last_price_usd", "last_cost_usd", "margin_pct"], limit: 5 }, { rows, bills }).rows[0];
  const pick = ({ last_price_usd: p, last_cost_usd: c, margin_pct: m }) => [p, c, m];
  assert.deepEqual(pick(read([bill(2, "2026-05-18", 2382), bill(3, "2026-06-01", 2511)])), [32.65, 25.11, 23]);
  assert.deepEqual(pick(read([bill(2, "2026-06-01", 2511, "hcs"), bill(3, "2026-05-18", 2382)])), [32.65, 25.11, 23], "the latest bill by its day, however the file is sorted or the code is typed");
});

test("days past due are counted to the last day in the files, the day everything else is counted to, whatever was paid after it", () => {
  const inv = (line, who, when, due, paid) => ({ line, who, invoice: `D${line}`, when, due, paid, what: "Bolts", qty: 1, unitCents: 100, cents: 100 });
  const late = (rows) => Object.fromEntries(runQuery({ table: "orders", where: [], group_by: [], measures: [], sort: [], fields: ["order", "days_past_due"], limit: 9 }, { rows }).rows.map((r) => [r.order, r.days_past_due]));
  const rows = [inv(2, "Ann", "2026-05-01", "2026-05-31", null), inv(3, "Bo", "2026-05-06", "2026-06-05", null), inv(4, "Bo", "2026-05-02", "2026-06-01", "2026-06-07"), inv(5, "Cy", "2026-06-05", "2026-07-05", null)];
  assert.deepEqual(late(rows), { D2: 5, D3: 0, D4: 6, D5: 0 });
  assert.equal(late([...rows, inv(6, "Cy", "2026-06-04", "2026-07-04", "2027-06-06")]).D2, 5, "a payment dated a year ahead moves nothing");
  assert.equal(late(rows.map((r) => ({ ...r, paid: r.paid && "2026-06-02" }))).D2, 5, "nor does one before it");
});

test("a free sample on a bill is no cost, a return is no price they pay, and a paid day years ahead is not paid", () => {
  const read = (table, fields, inputs) => runQuery({ table, where: [], group_by: [], measures: [], sort: [], fields, limit: 9 }, inputs).rows;
  const sale = (line, when, more = {}) => ({ line, who: "Ann", invoice: `S${line}`, when, what: "Bolts", code: "B", qty: 1, unitCents: 500, cents: 500, ...more });
  const bill = (line, when, unitCents, supplier) => ({ line, supplier, when, code: "B", what: "Bolts", qty: 1, unitCents, cents: unitCents });
  const rows = [sale(2, "2026-05-01"), sale(3, "2026-05-08"), sale(4, "2026-05-09", { qty: -1, unitCents: 400, cents: -400 }), sale(5, "2026-05-09", { unitCents: 0, cents: 0 })];
  const [item] = read("items", ["last_price_usd", "last_cost_usd", "supplier"], { rows, bills: [bill(2, "2026-05-01", 300, "Norden"), bill(3, "2026-05-05", 0, "Rush")] });
  assert.deepEqual([item.last_price_usd, item.last_cost_usd, item.supplier], [5, 3, "Norden"]);
  assert.deepEqual(read("prices", ["unit_price_usd", "current"], { rows }).map((r) => [r.unit_price_usd, r.current]), [[5, true]]);
  const due = [sale(2, "2026-05-01", { due: "2026-05-02", paid: "2062-05-03" }), sale(3, "2026-05-08", { due: "2026-06-08", paid: "2026-05-09" })];
  const [slip] = read("orders", ["open", "days_past_due", "days_to_pay"], { rows: due });
  assert.deepEqual([slip.open, slip.days_past_due, slip.days_to_pay], [true, 6, null]);
  assert.equal(read("accounts", ["open_usd"], { rows: due })[0].open_usd, 5);
});

test("a table is built once for one reading of the files, and again when any part of them is another", () => {
  const rows = [{ line: 2, who: "Ann", when: "2026-11-02", what: "Flour", code: "FL", cents: 1000, unitCents: 1000 }], inputs = { rows };
  const t = tablesOf(inputs, "2026-11-30");
  assert.equal(tablesOf(inputs, "2026-11-30").rows("orders"), t.rows("orders"), "the same rows, not worked out twice");
  // a bill arrives: the item's cost is there, and the orders, which no bill changes, are the ones already built
  const withBill = { rows, bills: [{ line: 2, supplier: "Mill", when: "2026-11-01", what: "Flour", code: "FL", unitCents: 600, cents: 600 }] };
  assert.equal(t.rows("items")[0].last_cost_usd, null);
  assert.equal(tablesOf(withBill, "2026-11-30").rows("items")[0].last_cost_usd, 6);
  assert.equal(tablesOf(withBill, "2026-11-30").rows("orders"), t.rows("orders"));
  // the setup changed on the same object, a line pushed onto the same list, another name for the file, an earlier day
  inputs.setup = { accounts: [{ name: "Ann", kind: "Bakery" }] };
  assert.equal(tablesOf(inputs, "2026-11-30").rows("accounts")[0].kind, "Bakery");
  rows.push({ line: 3, who: "Bo", when: "2026-11-09", what: "Flour", code: "FL", cents: 2000, unitCents: 2000 });
  assert.equal(tablesOf(inputs, "2026-11-30").rows("orders").length, 2);
  assert.equal(tablesOf({ ...inputs, files: { invoices: "other.csv" } }, "2026-11-30").rows("orders")[0]._cite.file, "other.csv");
  assert.deepEqual(tablesOf(inputs, "2026-11-05").rows("orders").map((o) => o.account), ["Ann"]);
});

test("a query put in order by a column it does not show stays as the rows come, as it always has", () => {
  const { query } = checkQuery({ table: "orders", fields: ["account"], sort: [{ by: "total_usd", dir: "desc" }] });
  const rows = [["Ann", 100], ["Bo", 900], ["Cy", 500]].map(([who, cents], i) => ({ line: i + 2, who, when: `2026-11-0${i + 1}`, what: "Flour", cents }));
  assert.deepEqual(runQuery(query, { rows }).rows.map((r) => r.account), ["Ann", "Bo", "Cy"]);
});

test("work priced by the job has a usual price in the middle of what was last paid, and a price many share stays the price", () => {
  const sold = (prices) => { const rows = prices.map((cents, i) => ({ line: i + 2, when: `2026-05-${String(i + 1).padStart(2, "0")}`, who: `Shop ${i}`, order: `${i}`, what: "Mural", qty: 1, unitCents: cents, cents })); return runQuery({ table: "items", where: [], group_by: [], measures: [], sort: [], fields: ["last_price_usd"], limit: 5 }, { rows, asOf: "2026-05-31" }).rows[0].last_price_usd; };
  assert.equal(sold([900000, 2400000, 1100000, 3100000, 100000]), 11000);
  assert.equal(sold([900000, 2400000, 1200000, 3100000]), 18000);
  assert.equal(sold([500, 500, 700, 800, 900]), 5);
  assert.equal(sold([500, 700]), 7);
  assert.equal(sold([72547, 124190, 124201, 250000]), 1241.96);
});
