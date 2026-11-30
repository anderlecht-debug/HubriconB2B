// money_moves, money_on_the_table, the owner's own price changes and the seal example, through the
// real request handler with the fake database (lib/mcp/fixtures.mjs) and the made-up year of
// invoices (scripts/fixtures/mcp/MADE-UP-shop-year-with-a-raise.csv, scripts/fixtures/mcp/make.mjs).
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ABSENCE, CLAIM, OTHERS } from "../../scripts/lib/says-what-it-is.mjs";
import * as bank from "../bank.js";
import { moneyOnTable, readCustomers } from "../money.js";
import { SlidingWindow } from "../ratelimit.js";
import { handleMcp } from "./routes.js";
import { ENV, KEY_A, KEY_B, fakeDb } from "./fixtures.mjs";
import { priceSteps, stepText } from "./moves.js";
import { exampleSealAnswer, sampleRecord } from "./record.js";
import { check } from "./move.js";

const YEAR = readFileSync(new URL("../../scripts/fixtures/mcp/MADE-UP-shop-year-with-a-raise.csv", import.meta.url), "utf8");
const NOW = () => new Date("2026-12-01T15:00:00Z");
let n = 0;
async function tool(name, args = {}, { key = KEY_A, db = fakeDb() } = {}) {
  const res = await handleMcp(new Request("https://www.hubricon.com/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}`, "mcp-protocol-version": "2025-06-18" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: args } }),
  }), { env: ENV, makeDb: () => db, now: NOW, limiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), ipLimiter: new SlidingWindow({ limit: 1000, windowMs: 60_000 }), onError: () => {} });
  const j = await res.json();
  return { ...j.result, text: j.result.content.map((c) => c.text).join("\n") };
}

test("money_on_the_table gives what lib/money.js gives, with a text for each, and sends nothing", async () => {
  const r = await tool("money_on_the_table", { csv: YEAR, owner_name: "Sam", business: "Sam's A/C", file_name: "year.csv" });
  const t = moneyOnTable(readCustomers(YEAR), { today: NOW() });
  assert.equal(r.structuredContent.owed_usd, t.owedCents / 100);
  assert.equal(r.structuredContent.quiet_usd_a_year, t.quietCents / 100);
  assert.deepEqual(r.structuredContent.owed.map((o) => o.customer), t.owed.map((o) => o.customer));
  assert.match(r.text, /\*\*\$1,285 is past due\*\*, from 6 customers\./);
  assert.match(r.text, /"Hi Made-up Customer 300, it's Sam from Sam's A\/C\. Just a reminder about the \$310 for the refrigerant recharge on February 9\./);
  assert.match(r.text, /nothing was stored, and Hubricon sends nothing/);
  assert.equal(r.structuredContent.sent, false);
});

test("money_on_the_table on a file with no customer column says what it needs", async () => {
  const r = await tool("money_on_the_table", { csv: "Date,Description,Amount\n2026-01-05,A/C tune-up,89.00\n" });
  assert.equal(r.isError, true);
  assert.match(r.text, /needs your invoicing software's export of invoices with the customer's name on each/);
});

test("the owner's own raise is read from the invoices, with the jobs before and after", () => {
  const steps = priceSteps(bank.readInvoices(YEAR));
  const tune = steps.find((s) => /tune/i.test(s.job));
  assert.ok(tune, JSON.stringify(steps));
  assert.deepEqual([tune.from_cents, tune.to_cents, tune.since, tune.days], [8900, 9900, "2026-04-01", 90]);
  assert.ok(tune.before.jobs > 0 && tune.after.jobs > 0);
  // read against the other jobs in the same weeks, whose price did not move: the season taken out as far as they carry it
  assert.match(stepText(tune), /^A\/C tune-up went from \$89 to \$99 \(\+11%\) on Apr 1, 2026\. In the 90 days before: \d+ jobs.*Your other jobs, whose price did not move, went from \d+ to \d+ in the same weeks.*A read from your own invoices, not a forecast\.$/);
  assert.equal(typeof tune.against_other_jobs_pct, "number");
  // a job at one price all year has no step to read
  assert.equal(steps.filter((s) => /maintenance/i.test(s.job)).length, 0);
});

test("a price that dipped after its rise is not called a raise that held", () => {
  const csv = ["Date,Job,Total", ...["2026-01-05", "2026-01-12", "2026-01-19", "2026-02-02"].map((d) => `${d},Tune-up,89.00`),
    ...["2026-03-02", "2026-03-09"].map((d) => `${d},Tune-up,99.00`), "2026-03-16,Tune-up,89.00", "2026-03-23,Tune-up,99.00"].join("\n");
  assert.equal(priceSteps(bank.readInvoices(csv)).length, 0);
});

test("money_moves ranks every move by dollars, and each ready proposal passes the referee's rules and goes through propose_move", async () => {
  const db = fakeDb();
  const r = await tool("money_moves", { invoices_csv: YEAR }, { db });
  const moves = r.structuredContent.moves;
  assert.deepEqual(moves.map((m) => m.kind), ["money owed", "regulars gone quiet", "a raise", "a bill that rose", "a bill that rose"]);
  assert.match(r.text, /Your files support 5 moves: \$2,660\.40 a year at the middle of their ranges, plus \$1,285 owed to you now\. Ranked by what each could bring in the next 12 months/);
  // every range can be missed: a bill's call is the whole rise, owed runs from the recent invoices, a raise from break-even
  const byKind = Object.fromEntries(moves.map((m) => [m.kind, m.proposal]));
  assert.deepEqual([byKind["money owed"].low_usd, byKind["money owed"].expected_usd, byKind["money owed"].high_usd], [330, 330, 1285]);
  assert.equal(byKind["money owed"].grade.on, "your next invoicing export: the balance left on these invoices");
  assert.deepEqual([byKind["a raise"].low_usd, byKind["a raise"].expected_usd], [0, 74.2]);
  assert.equal(byKind["a raise"].move, "Raise A/C tune-up from $99 to $106.");
  const roseCall = moves.find((m) => m.kind === "a bill that rose").proposal;
  assert.equal(roseCall.low_usd, roseCall.high_usd);
  assert.match(r.text, /\*\*Your own last raise:\*\* A\/C tune-up went from \$89 to \$99/);
  for (const m of moves) {
    assert.ok(m.proposal, `${m.what} has a proposal`);
    assert.deepEqual(check(structuredClone(m.proposal), "2026-12-01"), m.proposal, m.what);
    const sent = await tool("propose_move", m.proposal, { db });
    assert.ok(!sent.isError, `${m.what}: ${sent.text}`);
  }
  assert.equal(db.proposals.length, 5);
  // a bill that rose rests on the uploaded statement's own lines, and says it was checked against them
  const rose = await tool("propose_move", moves.find((m) => m.kind === "a bill that rose").proposal, { db });
  assert.match(rose.text, /Checked against your files: bank statement lines/);
});

test("money_moves without the customer export says what it did not look at, and still ranks the rest", async () => {
  const r = await tool("money_moves");
  assert.deepEqual(r.structuredContent.moves.map((m) => m.kind), ["a raise", "a bill that rose", "a bill that rose"]);
  assert.match(r.text, /Not looked at: money owed and regulars gone quiet: pass your invoicing export with customer names as invoices_csv/);
  const b = await tool("money_moves", {}, { key: KEY_B });
  assert.match(b.text, /Your files on hand support no move yet/);
});

test("this_week names the biggest money move in the files, apart from the reading's own", async () => {
  const r = await tool("this_week", { today: "2026-12-01" });
  assert.match(r.text, /### The biggest money move in your files\n\n\*\*A\/C tune-up: \$89 → \$96, at 10\.6 a month on your invoices\*\*: \$890\.40 a year \(estimate\)/);
  assert.match(r.text, /A proposal for it is ready/);
});

test("the seal example is the sample /verify carries, labelled invented, and catches one edited figure", () => {
  const sample = sampleRecord();
  assert.match(sample.sample, /Invented for hubricon\.com\/verify/);
  const holds = exampleSealAnswer();
  assert.equal(holds.data.status, "holds");
  assert.match(holds.text, /An invented example: the sample Record on hubricon\.com\/verify, invented for that page to show how a check reads\. Your own Record is checked with check_seal without example\./);
  const broken = exampleSealAnswer({ changeAFigure: true });
  assert.equal(broken.data.status, "broken");
  assert.match(broken.text, /entry 1's expected dollars, \$412\.37 → \$512\.37/);
  assert.match(broken.text, /its words no longer hash to its seal/);
});

test("check_seal example through the handler never touches the owner's Record", async () => {
  const db = fakeDb();
  const r = await tool("check_seal", { example: true, change_a_figure: true }, { db });
  assert.match(r.text, /## The seal check on an invented example: it does NOT hold/);
  assert.ok(!db.calls.some((c) => c.name === "mcp_record" || c.name === "mcp_global"));
});

test("every new answer says what it is: no absence announced, no claim it cannot back", async () => {
  const outs = [
    await tool("money_on_the_table", { csv: YEAR, owner_name: "Sam" }), await tool("money_moves", { invoices_csv: YEAR }),
    await tool("money_moves", {}, { key: KEY_B }), await tool("check_seal", { example: true }), await tool("check_seal", { example: true, change_a_figure: true }),
    await tool("this_week", { today: "2026-12-01" }),
  ];
  for (const o of outs) {
    for (const [name, rx] of [["ABSENCE", ABSENCE], ["CLAIM", CLAIM], ["OTHERS", OTHERS]]) {
      const m = rx.exec(o.text);
      assert.equal(m, null, `${name}: "${m && o.text.slice(Math.max(0, m.index - 60), m.index + 60)}"`);
    }
  }
});
