// The store study (/case-study, and the home page's proof): Hubricon's engine on a real retailer's
// published orders, called before and measured after. Held to the engine as it is today, to the
// data's licence, and to the rule that nothing published identifies a customer.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const sha = (p) => createHash("sha256").update(readFileSync(new URL(p, root))).digest("hex");
const ss = JSON.parse(read("data/store-study.json"));
const rerun = "run: cd engine && uv run --with openpyxl python scripts/store_case_study.py && cd .. && node scripts/build-pages.mjs";

test("every call was made by the engine as it is today", () => {
  for (const [file, hash] of Object.entries(ss.engine)) assert.equal(hash, sha(file), `${file} changed since the store study was run; ${rerun}`);
  const py = read("engine/scripts/store_case_study.py");
  for (const call of ["clv.run(", "clv.bgnbd_fit(", "clv.expected_repeats(", "forecast.run(", "seasonality.indices("]) assert.ok(py.includes(call), `the study calls ${call}`);
  assert.match(py, /clv\.CALIBRATION_SHARE/, "the cut-off is the engine's own rule, not a date picked after the fact");
});

test("the calls are what the data says: the engine's own verdict, and the misses kept", () => {
  const c = ss.customers;
  assert.equal(c.engine_verdict.status, "ok");
  assert.ok(Math.abs(c.engine_verdict.calibration.actual_over_predicted - c.ratio) < 1e-3, "the page's ratio is the engine's own calibration");
  assert.ok(Math.abs(c.measured / c.called - c.ratio) < 1e-3);
  assert.equal(c.path.called.length, c.path.weeks.length);
  const s = ss.slipping;
  assert.equal(s.named, s.named_came_back + s.named_did_not);
  assert.equal(s.regulars, s.named + s.steady);
  const d = ss.demand;
  assert.equal(d.quarter.called, d.calls.reduce((t, x) => t + x.called, 0));
  assert.equal(d.quarter.measured, d.calls.reduce((t, x) => t + x.measured, 0));
  for (const x of d.calls) assert.ok(x.called_on < `${x.month}-01`, `${x.month} was called before it began`);
  assert.match(ss.not_published, /elasticity/, "what was not published, and why, is on file");
});

test("the source is cited as its licence asks, and nothing names a customer", () => {
  assert.equal(ss.source.licence, "CC BY 4.0");
  assert.match(ss.source.doi, /10\.24432\/C5CG6D/);
  assert.equal(ss.label, "Modeled on published data.", "the label says what the study is: modeled on published data");
  const raw = read("data/store-study.json");
  assert.doesNotMatch(raw, /Customer ID|customer_key|"cust"|\b1[2-8]\d{3}\.0\b/, "no customer number reaches a published file");
  const page = read("case-study.html");
  assert.match(page, /CC BY 4\.0/);
  assert.match(page, /Chen, D\., 2012/);
});

test("the hit count counts the calls, never their sum as a call (red team N6)", async () => {
  const { storeCalls } = await import("./pages-v2.mjs");
  const S = storeCalls(ss);
  assert.equal(S.calls.length, 1 + ss.demand.calls.length, "repeat orders, and one call a month");
  assert.equal(S.hits, S.calls.filter((r) => S.hit(r.called, r.measured)).length, "the summed months are not counted as a call");
  assert.ok(!S.calls.includes(S.total));
  const page = read("case-study.html");
  assert.ok(page.includes(`Two of four calls landed within 10%, and the two misses stay on the record. <b>Summed, the three months came ${S.summedApart} apart.</b>`));
  assert.doesNotMatch(page, /of five calls|five calls/i);
});

test("the store study says it is a backtest, never a call made in 2011 (red team R31), and books no call (N7)", () => {
  const page = read("case-study.html"), home = read("index.html");
  assert.doesNotMatch(page, /the call, made on|Called on<\/th>|· called (Aug|Sep|Oct) \d/);
  assert.doesNotMatch(home, /called \d+ weeks out/);
  assert.match(page, /A backtest\. Dashed: the engine's call, from only the orders/);
  assert.match(page, /A backtest\. For each of September, October and November 2011, the engine was given only the orders up to the end of the month before/);
  // the study's counters left the home page on 2026-11-30; where its repeat orders are stated, it is as a backtest
  assert.doesNotMatch(home, /held-out weeks/, "the home page states no figure of the study");
  assert.match(page, /held-out weeks of repeat orders/);
  assert.doesNotMatch(page, /On the call we open/);
});
