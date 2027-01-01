// The day the files run to (lib/last_day.js): one invoice dated ahead must not move it, must not be lost, and no file in
// lib/ may work the day out by itself. Every row here is invented. Days are pinned, so this never depends on the clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { aheadOf, lastDay, linesTo } from "./last_day.js";
import { ask as askFiles } from "./ask.js";
import { unseenOf } from "./unseen.js";
import { gapsOf } from "./map_gaps.js";
import { asOfOf, cutAt, tablesOf } from "./model.js";
import { ontologyOf } from "./ontology.js";
import { withDay } from "./local_time.js";
import { pathOf } from "./onboarding.js";
import { recipe } from "./tool_recipes.js";
import { checkTool, runTool } from "./tool.js";
import { thingTop } from "./thing_top.js";
import { treeFrom } from "./tree_data.js";
import { trendOf } from "./trend.js";

const DAY = 86400000, TODAY = "2026-12-21", STRAY = "2027-01-20", back = (n) => new Date(Date.parse(TODAY) - n * DAY).toISOString().slice(0, 10);
const SHOPS = Array.from("ABCDEFGHIJKLMNOPQRST", (c) => `Shop ${c}`);
let line = 1;
const sale = (who, when, qty = 10, more = {}) => ({ line: ++line, invoice: `N${line}`, who, when, code: "BOLT", what: "Bolt", qty, unitCents: 500, cents: qty * 500, due: new Date(Date.parse(when) + 30 * DAY).toISOString().slice(0, 10), open: false, left: 0, ...more });
const by = (rows) => [...rows].sort((a, b) => a.when.localeCompare(b.when));
/** Twenty shops that each order every week, today included: nobody is late. */
const WEEKLY = SHOPS.flatMap((who, i) => Array.from({ length: 31 }, (_, k) => sale(who, back(k * 7), 10 + i)));
const AHEAD = sale("Shop A", STRAY, 10, { open: true, left: 5000 });
const files = (rows, today = TODAY) => ({ rows: by(rows), bills: [], setup: {}, own: [], ...(today ? { today } : {}) });
const CLEAN = files(WEEKLY), TYPED = files([...WEEKLY, AHEAD]);

test("the last day is the latest on the lines, and one typed ahead of tomorrow does not move it", () => {
  assert.equal(lastDay(CLEAN.rows, TODAY), TODAY);
  assert.equal(lastDay(TYPED.rows, TODAY), TODAY);
  assert.deepEqual(aheadOf(TYPED.rows, TODAY).map((r) => r.line), [AHEAD.line]);
  assert.deepEqual([lastDay([], TODAY), lastDay(null), aheadOf(null, TODAY).length], ["", "", 0]);
  // no clock given, and every line still to come: the latest there is
  assert.equal(lastDay(TYPED.rows), STRAY);
  assert.equal(lastDay([AHEAD], TODAY), STRAY);
});

test("an old file is read as of its own last day, never the clock's", () => {
  const old = WEEKLY.filter((r) => r.when <= back(100)), last = old.reduce((m, r) => (r.when > m ? r.when : m), "");
  assert.equal(lastDay(old, TODAY), last);
  assert.equal(asOfOf(files(old)), last);
  assert.equal(linesTo(old, last), old, "the same list, so what was worked out from it is kept");
});

test("an owner ahead of our clock enters today's invoice while it is still yesterday here: it is not in the future", () => {
  // 9 in the morning of Dec 22 in Auckland is still Dec 21 where the server reads the day
  const theirs = withDay({ rows: by([...WEEKLY, sale("Shop A", "2026-12-22")]), setup: {} }, new Date("2026-12-21T20:00:00Z"));
  assert.equal(theirs.today, TODAY);
  assert.equal(asOfOf(theirs), "2026-12-22");
  assert.equal(aheadOf(theirs.rows, theirs.today).length, 0);
});

test("one invoice dated ahead makes nobody late: not on the first-day screen, on Today, or in a list", () => {
  assert.deepEqual(pathOf({ inputs: CLEAN }).gaps, []);
  assert.deepEqual(pathOf({ inputs: TYPED }).gaps, []);
  assert.deepEqual(unseenOf({ inputs: TYPED, asOf: asOfOf(TYPED) }), []);
  assert.deepEqual(gapsOf({ inputs: TYPED, ont: ontologyOf(TYPED), today: TODAY }).map((g) => g.title), []);
  assert.deepEqual(treeFrom({ rows: TYPED.rows, asOf: asOfOf(TYPED) }).accounts.filter((a) => a.state !== "healthy").map((a) => a.name), []);
  const quiet = runTool(recipe("gone_quiet", { days: 7 }).tool, ontologyOf(TYPED)).blocks.find((b) => b.block === "table");
  assert.equal(quiet.total, 0);
});

test("the owner is told of it while they are getting started", () => {
  const said = (inputs) => pathOf({ inputs }).map.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.match(said(CLEAN), /620 invoice lines read/);
  assert.doesNotMatch(said(CLEAN), /dated ahead/);
  assert.match(said(TYPED), /621 invoice lines read.* 1 line is dated ahead, Jan 20, 2027\./);
  // more than one day is said as the days they run over, never as one
  assert.match(said(files([...WEEKLY, AHEAD, sale("Shop B", "2027-02-01")])), /2 lines are dated ahead, Jan 20, 2027 to Feb 1, 2027\./);
});

test("an invoice dated ahead is still a sale and still owed, and is never late, never a day below nothing", () => {
  const ont = ontologyOf(TYPED), a = ont.get("customer", "shop a"), was = ontologyOf(CLEAN).get("customer", "shop a"), o = ont.things("order").find((x) => x.date === STRAY);
  assert.equal(a.spend_usd, was.spend_usd + 50);
  assert.equal(a.orders, was.orders + 1);
  assert.equal(a.open_usd, 50);
  assert.deepEqual([o.open, o.left_usd, o.days_past_due, o.days_to_pay], [true, 50, 0, null]);
  // a due day already gone on it is a slip like its own
  const odd = ontologyOf(files([...WEEKLY, { ...AHEAD, due: back(40) }])).things("order").find((x) => x.date === STRAY);
  assert.equal(odd.days_past_due, 0);
  const paid = ontologyOf(files([...WEEKLY, { ...AHEAD, paid: back(0), open: false, left: 0 }]));
  assert.equal(paid.things("order").find((x) => x.date === STRAY).days_to_pay, null);
  // every count of days on the map is the one it was, and none is under nothing
  for (const p of ["last_order", "days_since_order", "usual_gap_days", "days_past_usual", "gap_this_long_pct"]) assert.equal(a[p], was[p], p);
  for (const kind of ["customer", "item", "order"]) for (const x of ont.things(kind)) for (const p of ["days_since_order", "days_since_sold", "days_to_pay"]) assert.ok(!(x[p] < 0), `${kind} ${p}`);
  assert.deepEqual([ont.things("item")[0].last_sold, ont.things("item")[0].days_since_sold], [TODAY, 0]);
});

test("a customer or an item met only on an invoice dated ahead is on the map, with no day below nothing", () => {
  const ont = ontologyOf(files([...WEEKLY, sale("Newcomer", STRAY, 3, { code: "NUT", what: "Nut" })]));
  assert.deepEqual([ont.get("customer", "newcomer").days_since_order, ont.get("item", "nut").days_since_sold, ont.get("item", "nut").sales_usd], [0, 0, 15]);
});

test("it is in no last 4 weeks, no last year and no trend, as if it had happened", () => {
  const big = files([...WEEKLY, sale("Shop A", STRAY, 5000)]), ont = ontologyOf(big), was = ontologyOf(CLEAN);
  for (const p of ["last_4_weeks_usd", "usual_4_weeks_usd", "spend_change_pct"]) assert.equal(ont.get("customer", "shop a")[p], was.get("customer", "shop a")[p], p);
  const year = (o) => runTool(checkTool({ name: "x", of: "customer", where: [], filters: [], blocks: [{ block: "calculation", id: "y", name: "year_usd", unit: "$", formula: { sum: { path: ["places"], property: "total_usd", where: [{ property: "date", op: ">=", value: "365 days ago" }] } } }, { id: "rows", block: "table", show: ["account", "year_usd"], sort: [{ by: "account", dir: "asc" }], limit: 20 }] }).tool, o).blocks.at(-1).rows.map((r) => r.values);
  assert.deepEqual(year(ont), year(was));
  // nor where the total also asks for the thing's own name: what one customer bought of an item in the last year
  const own = (o) => runTool(checkTool({ name: "x", of: "price", where: [], filters: [], blocks: [{ block: "calculation", id: "y", name: "year_units", unit: "units", formula: { sum: { path: ["price_item", "line_item"], property: "qty", where: [{ property: "account", op: "=", value: { outer: "account" } }, { property: "date", op: ">=", value: "365 days ago" }] } } }, { id: "rows", block: "table", show: ["account", "year_units"], sort: [{ by: "account", dir: "asc" }], limit: 20 }] }).tool, o).blocks.at(-1).rows.map((r) => r.values);
  assert.deepEqual(own(ont), own(was));
  for (const [kind, key] of [["customer", "shop a"], ["item", "bolt"]]) assert.deepEqual(trendOf(ont, kind, key), trendOf(was, kind, key));
});

test("read as of an earlier day, everything after it is gone, the invoice dated ahead with it", () => {
  const day = back(30), cut = cutAt(TYPED, day);
  assert.ok(cut.rows.every((r) => r.when <= day));
  const t = tablesOf(TYPED, day), ont = ontologyOf(TYPED, day);
  for (const [table, field] of [["invoice_lines", "date"], ["orders", "date"]]) assert.ok(t.rows(table).length && t.rows(table).every((r) => r[field] <= day), table);
  assert.ok(ont.things("order").every((o) => o.date <= day));
  assert.equal(ont.get("customer", "shop a").open_usd, 0, "not owed that day: it was not there");
  // and as of the present it is kept
  assert.equal(tablesOf(TYPED, asOfOf(TYPED)).rows("orders").filter((o) => o.date === STRAY).length, 1);
});

test("what is owed and what was sold agree on Today, the customer's page and the search box", () => {
  const ont = ontologyOf(TYPED), whole = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const page = whole(thingTop(ont, ont, "customer", "shop a")), ask = (words) => { const a = askFiles(words, { inputs: TYPED, ont, day: TODAY }); return a.say.map((x) => (typeof x === "string" ? x : x.t)).join(""); };
  // owed: the map, the page and the search box all hold the one invoice
  assert.equal(ont.get("customer", "shop a").open_usd, 50);
  assert.match(page, /Not paid yet \$50\.00 1 invoice Last ordered/);
  assert.match(page, /Dated ahead: check the day on it/);
  assert.doesNotMatch(page, /past due|not due yet/i, "what is open is a plain fact: nobody is said to be late since 2026-12-31");
  assert.match(ask("what does shop a owe me"), /\$50/);
  // sold in the last year: Today's table, the page and the search box all leave it out
  const year = treeFrom({ rows: TYPED.rows, asOf: asOfOf(TYPED) }).accounts.find((a) => a.name === "Shop A").yearCents / 100;
  assert.equal(year, 31 * 50);
  assert.match(page, /Last 12 months \$1,550/);
  assert.match(ask("how much did shop a buy in the last 12 months"), /\$1,550/);
  // and the page's last order is one that happened
  assert.match(page, /Last ordered Dec 21, 2026/);
  assert.doesNotMatch(page, /-\d+ days?/);
});

/**
 * A file that finds the latest invoice day by itself will read one typed ahead as today. What may stay, and why: each of
 * these is the newest of something else.
 */
const OWN_NEWEST = {
  "last_day.js": "this is where it is worked out",
  "tree.js": "one customer's newest order, drawn as a leaf",
  "tree_events.js": "one customer's newest order, to say a new one came",
  "map_gaps.js": "the last time one customer bought one item, of the lines up to the last day",
  "came.js": "a supplier's newest bill, to see that the bills go on as long as the count does",
  "units.js": "one item's sales, to see that they cover the months its orders do",
  "orders.js": "the last day something was bought on one invoice, so what was written on it later is told apart",
  "onboarding.js": "the dates on the file as they were sent, for the owner to check",
};
const BY_ITSELF = [
  /\(?(\w+)\.when > (\w+)\s*\?\s*\1\.when\s*:\s*\2\b/,                       // reduce((m, r) => (r.when > m ? r.when : m))
  /if \(\s*(\w+)\.when > (\w+)\s*\)\s*\2 = \1\.when/,                         // for (...) if (r.when > to) to = r.when
  /if \([^)]*\bwhen > (\w+)\s*\)\s*\1 = when\b/,                              // the same, taken apart
  /=>\s*\w+\.when\)(?:\)\])?\s*\.sort\(\)\s*\.at\(-1\)/,                      // map((r) => r.when).sort().at(-1)
  /Math\.max\(\s*\.\.\.[^;]*?\.map\(\(?\w+\)?\s*=>\s*(?:dayNo|Date\.parse)\(\w+\.when\)/,                       // Math.max(...rows.map((r) => dayNo(r.when)))
];
test("no file in lib/ works out the latest invoice day by itself: it asks lib/last_day.js", () => {
  const dir = new URL("./", import.meta.url), found = [];
  for (const name of [...readdirSync(dir), ...readdirSync(new URL("mcp/", dir)).map((n) => `mcp/${n}`)]) {
    if (!name.endsWith(".js")) continue;
    const lines = readFileSync(new URL(name, dir), "utf8").split("\n");
    lines.forEach((l, i) => { if (!/^\s*(?:\*|\/\/)/.test(l) && BY_ITSELF.some((re) => re.test(l)) && !Object.hasOwn(OWN_NEWEST, name)) found.push(`lib/${name}:${i + 1} works out the last day by itself. Use lastDay(rows, inputs.today) from lib/last_day.js, or list the file in OWN_NEWEST with why it is something else.`); });
  }
  assert.deepEqual(found, []);
  for (const l of ['const asOf = rows.reduce((m, r) => (r.when > m ? r.when : m), "");', "for (const r of rows) if (r.when > last) last = r.when;", "const end = rows.map((r) => r.when).sort().at(-1);", "const end = Math.max(...rows.map((r) => dayNo(r.when)));"]) assert.ok(BY_ITSELF.some((re) => re.test(l)), l);
});
