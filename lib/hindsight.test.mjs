// The hindsight test (lib/hindsight.js; docs/build/FDE.md, "The hindsight test"): the owner's own file cut back to a day,
// the same rules run on what it knew that day, then what the file shows after. Held here: a reading as of a day reads no
// row, paid date, received date or call after it; the after-the-cutoff facts on Henderson Supply's made-up file, worked
// out again by hand from its lines; the labels; no dollar anywhere in it; and lean answers. Every business, account and
// figure here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { importPurchaseOrders, importStockSheet } from "./stock.js";
import { findAll } from "./agent.js";
import { TABLES, asOfFrom, cutAt, describeModel, runQuery, tablesOf } from "./model.js";
import { DEFAULT_BACK, LABEL, SAYS, afterSaid, demoHindsight, hindsight, itemsSaid, kindsSaid, summaryOf } from "./hindsight.js";
import { readings } from "./mcp/readings.js";
import { ABSENCE, CLAIM, OTHERS } from "../scripts/lib/says-what-it-is.mjs";

const henderson = (p) => readFileSync(new URL(`../scripts/fixtures/henderson/MADE-UP-henderson-${p}`, import.meta.url), "utf8");
const ROWS = importInvoices(henderson("invoice-lines.csv")).rows;
const INPUTS = {
  setup: JSON.parse(henderson("setup.json")), rows: ROWS, bills: importBills(henderson("supplier-bills.csv")).rows, statement: null,
  sheet: importStockSheet(henderson("stock-count.csv")).rows, pos: importPurchaseOrders(henderson("purchase-orders.csv")).rows, own: [],
  files: { invoices: "henderson-invoices.csv", bills: "henderson-bills.csv", sheet: "henderson-stock-count.csv", pos: "henderson-purchase-orders.csv" },
};
const D = "2026-09-01";
const END = "2026-11-30";
const days = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

/**
 * Henderson's files with everything after D changed: every line after it moved to an invented account with an invented
 * amount, every paid and received date after it moved, every bill after it repriced, and a note out on an account after
 * it. A reading as of D that reads nothing after D says the same on both.
 */
function poisoned(inputs) {
  return {
    ...inputs,
    rows: inputs.rows.map((r) => (r.when > D ? { ...r, who: "Poison Grill", whoNo: "P-1", cents: 9_999_900, qty: 999, unitCents: 1 } : r.paid > D ? { ...r, paid: "2026-11-29" } : r)),
    bills: inputs.bills.map((b) => (b.when > D ? { ...b, unitCents: 1, cents: 1 } : b)),
    pos: inputs.pos.map((p) => (p.ordered > D ? { ...p, qty: 1 } : p.received > D ? { ...p, received: "2026-11-29" } : p)),
    sheet: inputs.sheet.map((s) => (s.counted > D ? { ...s, onHand: 1 } : s)),
  };
}

test("as of a day, nothing after it is read: the model's tables, the finds and the readings say the same when every later row is changed", async () => {
  const cut = cutAt(INPUTS, D);
  assert.ok(cut.rows.length < ROWS.length && cut.rows.every((r) => r.when <= D), "every invoice line on or before the day");
  assert.ok(cut.rows.every((r) => !r.paid || r.paid <= D), "a paid date after the day reads as not yet paid");
  assert.ok(cut.rows.some((r) => r.paid === null), "and some invoices were still open that day");
  assert.ok(cut.bills.every((b) => b.when <= D) && cut.pos.every((p) => p.ordered <= D && (!p.received || p.received <= D)));
  assert.deepEqual(cut.sheet, [], "Henderson's stock was counted on Nov 2, after the day");
  assert.equal(ROWS.length, importInvoices(henderson("invoice-lines.csv")).rows.length, "the owner's own rows are left as they were");

  // the data model, table by table
  const bad = poisoned(INPUTS);
  for (const table of Object.keys(TABLES)) {
    const q = { table, where: [], group_by: [], measures: [], sort: [], limit: 200 };
    assert.deepEqual(runQuery(q, bad, D), runQuery(q, INPUTS, D), `${table}: the same rows as of ${D}`);
  }
  assert.deepEqual(describeModel(bad, D), describeModel(INPUTS, D));
  // and the changes are real: read to the last day, every table but stock differs (Henderson's count is after the day)
  // and returns, which Henderson has none of: read on two of its own, one each side of the day
  const back = { ...INPUTS, rows: [...ROWS, ...[D, END].map((when, i) => ({ ...ROWS[0], line: 900_000 + i, when, qty: -1, cents: -500, invoice: `CM${i}` }))] }, returned = (day) => tablesOf(back, day).rows("returns").map((r) => r.date);
  assert.deepEqual([returned(D), returned(END)], [[D], [D, END]], "a return after the day is not read as of the day");
  for (const table of Object.keys(TABLES).filter((t) => t !== "stock" && t !== "returns")) {
    assert.notDeepEqual(tablesOf(bad, END).rows(table), tablesOf(INPUTS, END).rows(table), `${table}: the changes after the day show when read to the last day`);
  }
  const lines = runQuery({ table: "invoice_lines", where: [], group_by: [], measures: [{ op: "max", field: "date" }], sort: [], limit: 1 }, INPUTS, D);
  assert.equal(lines.rows[0].max_date, D);
  const open = runQuery({ table: "orders", where: [{ field: "open", op: "=", value: true }], group_by: [], measures: [{ op: "count" }], sort: [], limit: 1 }, INPUTS, D);
  assert.ok(open.rows[0].count > 0, "an order paid after the day is open as of it");

  // the rules
  const strip = (all) => all.finds.map(({ evidence, ...f }) => f);
  assert.deepEqual(strip(findAll(cutAt(bad, D), D)), strip(findAll(cutAt(INPUTS, D), D)));

  // the readings, through the connector's own block, on both: every reading but hindsight, which reads after the day on purpose
  const ctxOf = (inputs, calls = []) => ({ client: { company_name: "Henderson Supply" }, now: () => new Date("2026-11-30T18:00:00Z"), hubris: async () => ({
    inputs: [{ kind: "setup", rows: inputs.setup }, { kind: "invoices", name: inputs.files.invoices, rows: inputs.rows }, { kind: "bills", name: inputs.files.bills, rows: inputs.bills },
      { kind: "stock_count", name: inputs.files.sheet, rows: inputs.sheet }, { kind: "purchase_orders", name: inputs.files.pos, rows: inputs.pos }], calls }) });
  const later = [{ id: "c-late", state: "out", issued_at: "2026-10-01T15:00:00Z", action_text: "A reorder reminder.", evidence: { account: "Marigold Café" } }];
  const which = ["slipping", "lapsed", "stale_prices", "slow_payers", "stock"];
  const a = await readings(ctxOf(INPUTS), { which, as_of: D, limit: 200 });
  const b = await readings(ctxOf(bad, later), { which, as_of: D, limit: 200 });
  assert.equal(b.text, a.text);
  assert.deepEqual(b.data, a.data);
  assert.notEqual((await readings(ctxOf(bad, later), { which, limit: 200 })).text, (await readings(ctxOf(INPUTS), { which, limit: 200 })).text, "read to the last day, they differ");
  assert.match(a.text, /As of Sep 1, 2026, 90 days before the last day in henderson-invoices\.csv \(Nov 30, 2026\): only rows up to Sep 1, 2026 are read\./);
  assert.doesNotMatch(a.text, /Poison|c-late/);
  const acct = (ctx) => readings(ctx, { which: ["account"], account: "Marigold", as_of: D });
  assert.equal((await acct(ctxOf(bad, later))).text, (await acct(ctxOf(INPUTS))).text, "one account in full, as of the day");
  // as_of reads days the invoices cover
  assert.deepEqual(asOfFrom("90 days ago", INPUTS), { asOf: D, end: END, first: "2025-06-02" });
  assert.match(asOfFrom("2027-01-01", INPUTS).say, /from 2025-06-02 to 2026-11-30/);
  assert.match(asOfFrom("2026-02-30", INPUTS).say, /not a day on the calendar/);
  assert.match(asOfFrom("last spring", INPUTS).say, /YYYY-MM-DD, or "N days ago"/);
});

/** Henderson's orders by account, worked out by hand: one an invoice, its date, credits left out. */
function byHand(rows) {
  const inv = new Map();
  for (const r of rows) { const k = `${r.who}|${r.invoice}`; const o = inv.get(k) ?? { who: r.who, when: r.when, cents: 0 }; o.cents += r.cents; inv.set(k, o); }
  const by = new Map();
  for (const o of inv.values()) if (o.cents > 0) by.set(o.who, [...(by.get(o.who) ?? []), o.when].sort());
  return by;
}

test("on Henderson's file cut back 90 days: who the rules named, and what each did after, as the lines show it", () => {
  const h = hindsight(INPUTS, { asOf: D });
  assert.equal(h.as_of, D);
  assert.equal(h.through, END);
  assert.equal(h.days_after, 90);
  assert.equal(summaryOf(h), "Of the 2 accounts the rules named on Sep 1, 2026 (1 slipping, 1 lapsed), 1 (50%) had not ordered again by Nov 30, 2026; of the 34 steady accounts, every one ordered again.");
  const by = byHand(ROWS);
  const before = (who) => by.get(who).filter((d) => d <= D), after = (who) => by.get(who).filter((d) => d > D);
  // the regulars, by hand: three orders or more before the day
  const regulars = [...by.keys()].filter((who) => before(who).length >= 3);
  assert.equal(h.named.accounts + h.steady.accounts, regulars.length);
  assert.equal(h.steady.stopped, regulars.filter((who) => !h.accounts.some((r) => r.account === who) && !after(who).length).length);
  assert.deepEqual(h.steady_stopped, []);
  assert.deepEqual(h.accounts.map((r) => [r.account, r.named, r.outcome]), [["Blue Door Catering", "lapsed", "stopped"], ["Marigold Café", "slipping", "came back"]]);
  for (const r of h.accounts) {
    const b = before(r.account), a = after(r.account);
    const gaps = b.slice(1).map((d, i) => days(b[i], d)).sort((x, y) => x - y);
    const mid = gaps.length % 2 ? gaps[(gaps.length - 1) / 2] : (gaps[gaps.length / 2 - 1] + gaps[gaps.length / 2]) / 2;
    assert.equal(r.last_order, b.at(-1), `${r.account}: its last order before the day`);
    assert.equal(r.quiet_days, days(b.at(-1), D), `${r.account}: days quiet on the day`);
    assert.equal(r.usual_gap_days, Math.round(mid), `${r.account}: its usual gap`);
    assert.equal(r.orders_after, a.length, `${r.account}: its orders after the day`);
    assert.equal(r.next_order, a[0] ?? null, `${r.account}: its next order`);
    assert.equal(r.days_to_next, a.length ? days(D, a[0]) : null);
    assert.equal(r.stopped, !a.length);
    assert.ok(r.cites.lines.every((l) => ROWS.some((x) => x.line === l && x.who === r.account)), `${r.account}: its lines are its own`);
  }
  const [blue, marigold] = h.accounts;
  assert.deepEqual([blue.last_order, blue.quiet_days, blue.usual_gap_days, blue.orders_after], ["2026-06-09", 84, 14, 0]);
  assert.deepEqual([marigold.last_order, marigold.next_order, marigold.days_to_next, marigold.orders_after], ["2026-08-03", "2026-10-12", 41, 5]);
  assert.equal(afterSaid(blue, END), "No order by Nov 30, 2026");
  assert.equal(afterSaid(marigold, END), "Ordered again: 5 orders, the first 41 days after");
  assert.equal(itemsSaid(h), "", "no account had stopped one item on Sep 1");
  assert.equal(kindsSaid(h), "Had not ordered again, by kind: lapsed, 1 of 1 (100%); slipping, 0 of 1 (0%).", "each kind apart, when both were named");
});

test("a note from Hubricon that went out after the day, before the comeback, is said beside it; a draft waiting for a yes is not a note", () => {
  const calls = [
    { state: "out", issued_at: "2026-10-01T15:00:00Z", evidence: { account: "Marigold Café" } },
    { state: "needs_yes", issued_at: "2026-09-20T15:00:00Z", evidence: { account: "Blue Door Catering" } },
    { state: "out", issued_at: "2026-08-20T15:00:00Z", evidence: { account: "Blue Door Catering" } },
  ];
  const h = hindsight(INPUTS, { asOf: D, calls });
  const [blue, marigold] = h.accounts;
  assert.equal(marigold.note_after, "2026-10-01");
  assert.equal(marigold.outcome, "came back after a note");
  assert.equal(afterSaid(marigold, END), "Ordered again: 5 orders, the first 41 days after; a note from Hubricon went out Oct 1, 2026");
  assert.equal(blue.note_after, null, "a draft waiting for a yes went nowhere, and a note before the day is not after it");
  assert.deepEqual([h.named.came_back, h.named.came_back_after_a_note], [0, 1]);
  // a note after the account had already come back is not why it came back
  const late = hindsight(INPUTS, { asOf: D, calls: [{ state: "landed", issued_at: "2026-11-01T15:00:00Z", evidence: { account: "Marigold Café" } }] });
  assert.equal(late.accounts[1].outcome, "came back");
});

/** An invented wholesaler: fifteen accounts weekly until they stop, at different weeks before the day, and five weekly to the end. */
function invented() {
  const rows = [];
  let line = 2;
  const weekly = (who, from, to) => {
    for (let d = Date.parse(`${from}T00:00:00Z`); d <= Date.parse(`${to}T00:00:00Z`); d += 7 * 86400000) {
      rows.push({ line: line++, who, when: new Date(d).toISOString().slice(0, 10), what: "Flour, 50 lb", code: "FL50", qty: 4, unitCents: 2500, cents: 10000, invoice: `I-${line}` });
    }
  };
  for (let i = 0; i < 15; i++) weekly(`Quiet Diner ${String(i + 1).padStart(2, "0")}`, "2026-01-05", new Date(Date.parse("2026-06-01T00:00:00Z") - i * 7 * 86400000).toISOString().slice(0, 10));
  for (let i = 0; i < 5; i++) weekly(`Steady Grill ${i + 1}`, "2026-01-05", "2026-11-30");
  return { rows: rows.sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0)), files: { invoices: "invented-invoices.csv" } };
}

test("lean: the summary first, 10 named accounts unless asked, and how many more", async () => {
  const inputs = invented();
  const h = hindsight(inputs, { asOf: D });
  assert.equal(h.named.accounts, 15);
  assert.equal(h.accounts.length, 10);
  assert.equal(h.more, 5);
  assert.equal(summaryOf(h), "Of the 15 accounts the rules named on Sep 1, 2026 (15 lapsed), 15 (100%) had not ordered again by Nov 30, 2026; of the 5 steady accounts, every one ordered again.");
  assert.equal(kindsSaid(h), "", "one kind named: said once, in the summary");
  const ctx = { client: { company_name: "Invented Wholesale" }, now: () => new Date("2026-11-30T18:00:00Z"),
    hubris: async () => ({ inputs: [{ kind: "invoices", name: inputs.files.invoices, rows: inputs.rows }], calls: [] }) };
  const r = await readings(ctx, { which: ["hindsight"] });
  const section = r.text.split("### ")[1];
  assert.match(section, /^Hindsight on your own file: Sep 1, 2026 to Nov 30, 2026\n\n\*\*Of the 15 accounts the rules named on Sep 1, 2026/, "the summary leads");
  assert.equal((section.match(/^\| Quiet Diner/gm) || []).length, 10);
  assert.match(section, /5 more named accounts: raise limit \(up to 200\) to see them\./);
  assert.equal(r.data.hindsight.accounts.length, 10);
  assert.equal(r.data.hindsight.more, 5);
  assert.equal((await readings(ctx, { which: ["hindsight"], limit: 15 })).data.hindsight.more, 0);
  assert.ok(r.text.length < 2600, `short: ${r.text.length} characters`);
});

test("it says what it is, and holds no dollar: counts, days and dates only", async () => {
  const h = hindsight(INPUTS, { asOf: D });
  assert.equal(h.label, LABEL);
  assert.equal(LABEL, "Hindsight on your own file");
  assert.equal(h.says, SAYS);
  assert.match(SAYS, /measures no win-back, and no dollar is credited or promised/);
  const demo = demoHindsight(INPUTS);
  assert.equal(demo.as_of, D, `${DEFAULT_BACK} days back by default`);
  for (const [name, v] of [["hindsight", h], ["demo", demo]]) {
    const s = JSON.stringify(v);
    assert.doesNotMatch(s, /\$|_usd|cents|worth|spend/i, `${name}: no dollar figure`);
  }
  assert.doesNotMatch(JSON.stringify(demo), /lines|henderson/i, "the demo's copy carries no line of the file");
  for (const s of [summaryOf(h), SAYS, LABEL, ...h.accounts.map((r) => afterSaid(r, END))]) {
    for (const rx of [ABSENCE, CLAIM, OTHERS]) assert.doesNotMatch(s, rx, s);
  }
});
