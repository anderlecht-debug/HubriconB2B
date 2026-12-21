// First-run mode (docs/history/SPEC.md section 7.1, task 2b), on Henderson Supply: it finds what the
// fixture planted, ranks it by dollars, stacks it into one yearly range and the weekly cost of
// waiting, and stops at the $12,000 bar. Expected answers come from golden.json, never typed here.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { firstRun } from "./firstrun.js";
import { RULES } from "./rules.js";

const { files, golden } = build();
const rows = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
const t0 = performance.now();
const run = firstRun(rows, { file: `${PREFIX}invoice-lines.csv` });
const ms = performance.now() - t0;
const of = (kind, who) => run.finds.find((f) => f.kind === kind && f.who === who);

test("first run reads Henderson in seconds, adds up no dollar estimate, and puts the most at stake first", () => {
  assert.ok(ms < 10000, `${Math.round(ms)} ms`);
  assert.equal(run.accounts, golden.counts.accounts);
  assert.deepEqual(Object.keys(run).sort(), ["accounts", "asOf", "finds"], "no total, no week's cost, no bar for a demo");
  const stakes = run.finds.map((f) => f.stakeCents);
  assert.deepEqual(stakes, [...stakes].sort((a, b) => b - a));
});

test("it finds what was planted: slipping, lost, prices left behind and the slow payer, and not the healthy or the won back", () => {
  const acme = of("slipping", golden.slipping.account);
  assert.ok(acme, "Acme is slipping");
  // the two facts an owner checks in their own books: how often it orders, and how long since it last did
  const s = golden.slipping;
  assert.match(acme.detail, new RegExp(`^Acme Foods orders every ${s.median_gap_days} days, about \\$[\\d,]+ each time\\. Its last order came ${s.median_gap_days + s.days_late} days ago\\.`));
  assert.equal(acme.rule, "SLIPPING_LATE");
  assert.ok(of("lapsed", golden.lost.account), "Blue Door is lapsed");
  for (const a of golden.old_prices.accounts) assert.ok(of("stale_price", a.account), `${a.account} is on old prices`);
  assert.ok(of("slow_payer", golden.slow_payer.account), "Northside pays late");
  for (const who of [golden.healthy.account, golden.won_back.account]) assert.ok(!run.finds.some((f) => f.who === who && f.kind !== "stale_price"), `${who} is not flagged`);
});

test("a slow payer's days read as a person says them: whole days as they are, a half day as about the next one", () => {
  assert.match(of("slow_payer", golden.slow_payer.account).detail, /pays in \d+ days on 30-day terms\./);
  // six invoices on 30-day terms, three paid in 58 days and three in 59: the middle is 58.5
  const day = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
  const csv = ["Invoice No,Invoice Date,Customer,Customer No,Product Code,Product,Qty,Unit Price,Line Amount,Terms,Due Date,Paid Date"];
  for (let i = 0; i < 6; i++) {
    const w = day("2026-03-02", 14 * i);
    csv.push(`${60001 + i},${w},Made-Up Late Co,C-9001,BOX10,"Boxes, 10 ct",4,50.00,200.00,Net 30,${day(w, 30)},${day(w, i % 2 ? 59 : 58)}`);
  }
  const late = firstRun(importInvoices(csv.join("\n")).rows).finds.find((f) => f.kind === "slow_payer");
  assert.equal(late.detail.split(".")[0], "Made-Up Late Co pays in about 59 days on 30-day terms");
});

test("every find has the one shape, with its rule's sentence and the lines it rests on", () => {
  for (const f of run.finds) {
    for (const k of ["kind", "who", "evidence", "stakeCents", "move", "rule", "says"]) assert.ok(f[k] != null, `${f.kind} ${f.who}: ${k}`);
    for (const k of ["worth", "assumption", "grade"]) assert.equal(f[k], undefined, `${f.kind} ${f.who}: no ${k}`);
    assert.ok(f.evidence.lines.length > 0 && f.evidence.lines.every(Number.isInteger));
    assert.equal(f.says, RULES[f.rule].says);
    assert.ok(f.stakeCents > 0);
  }
});

