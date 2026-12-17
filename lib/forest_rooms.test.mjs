// The Forest's deeper views (docs/history/SPEC.md section 12, task 8b): the three columns, Money, Learning
// and the activity log, from rows, on a fixed day.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { activityLog, columnsView, learningView, moneyView, LOG_ROWS } from "./forest_rooms.js";
import { activityRoom, forestPage, learningRoom, moneyRoom, FOREST_ROOMS } from "./forest_page.js";
import { forestView } from "./forest.js";
import { handleForest } from "./forest_route.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const NOW = new Date("2026-12-04T16:00:00Z");
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222", C = "33333333-3333-4333-8333-333333333333";
const landed = (client_id, kind, cents, at) => ({ client_id, kind, state: "landed", credited_cents: cents, issued_at: at, measured: { at } });

// An invented business on a fixed day
const ROWS = {
  clients: [
    { id: A, company_name: "Henderson Supply", created_at: "2026-09-01T00:00:00Z", status: "active", stripe_customer_id: "cus_a" },
    { id: B, company_name: "Knox Street Café", created_at: "2026-11-20T00:00:00Z", status: "active", stripe_customer_id: "cus_b" },
    { id: C, company_name: "Cedar Creek", created_at: "2026-10-01T00:00:00Z", status: "active", stripe_customer_id: "cus_c" },
  ],
  calls: [
    landed(A, "slipping", 120_000, "2026-12-02T15:00:00Z"),
    landed(A, "lapsed", 90_000, "2026-12-03T15:00:00Z"),
    landed(A, "cross_sell", 40_000, "2026-12-01T15:00:00Z"),
    landed(B, "cross_sell", 12_000, "2026-12-01T15:00:00Z"),
    landed(B, "stale_price", 30_000, "2026-12-02T15:00:00Z"),
    landed(C, "tool", 7_900, "2026-12-02T15:00:00Z"),
    landed(C, "rebate", 50_000, "2026-11-10T15:00:00Z"),                                          // last month
    { client_id: C, kind: "price_creep", state: "coming_up", issued_at: "2026-12-03T15:00:00Z" },  // found, not fixed
  ],
  invoices: [
    { client_id: A, status: "paid", amount_due: 1000, issued_at: "2026-12-01T15:00:00Z" },
    { client_id: A, status: "paid", amount_due: 1000, issued_at: "2026-11-01T15:00:00Z" },
    { client_id: B, status: "paid", amount_due: 1000, issued_at: "2026-12-01T15:00:00Z" },
    { client_id: C, status: "open", amount_due: 1000, issued_at: "2026-11-20T15:00:00Z" },          // two weeks open
    { client_id: C, status: "paid", amount_due: 1000, issued_at: "2026-10-20T15:00:00Z" },
  ],
  events: [
    { kind: "self_serve_paused", client_id: B, payload: { resumes_at: "2026-12-30T00:00:00Z" }, occurred_at: "2026-11-30T15:00:00Z" },
    { kind: "self_serve_cancel_requested", client_id: C, payload: {}, occurred_at: "2026-12-03T15:00:00Z" },
    { kind: "exit_answer", client_id: C, note: "We closed the second warehouse.", payload: { why: "We closed the second warehouse." }, occurred_at: "2026-12-03T15:01:00Z" },
    { kind: "order_placed", client_id: A, occurred_at: "2026-12-02T15:00:00Z" },
    { kind: "demo_done", prospect_id: "p1", payload: { business: "Pecan Valley Foods", answers: [{ question: "How do your buyers order today?", answer: "Texts to my cell, mostly after 9pm." }] }, occurred_at: "2026-12-02T15:00:00Z" },
    { kind: "call_logged", prospect_id: "p2", payload: { business: "Gulf Coast Ice", objection: "We already have a rep for that." }, occurred_at: "2026-12-03T15:00:00Z" },
    { kind: "ordering_stuck", client_id: A, payload: { step: "Delivery day" }, occurred_at: "2026-12-03T15:00:00Z" },
    { kind: "ordering_stuck", client_id: A, payload: { step: "Delivery day" }, occurred_at: "2026-12-03T16:00:00Z" },
    { kind: "ordering_stuck", client_id: B, payload: { step: "Sign in" }, occurred_at: "2026-12-03T17:00:00Z" },
  ],
  inputs: [
    { client_id: A, kind: "invoices", updated_at: "2026-12-03T15:00:00Z" },
    { client_id: B, kind: "invoices", updated_at: "2026-11-01T15:00:00Z" },   // stale
    { client_id: C, kind: "statement", updated_at: "2026-11-30T15:00:00Z" },
    { client_id: C, kind: "setup", updated_at: "2026-09-01T15:00:00Z" },      // not a file that goes stale
  ],
  mcp: [{ client_id: A, at: "2026-12-02T15:00:00Z", method: "tools/call", tool: "what_changed" }, { client_id: A, at: "2026-12-03T15:00:00Z", method: "tools/list" },
    { client_id: B, at: "2026-11-20T15:00:00Z", method: "tools/list" }],
  log: [
    { client_id: A, at: "2026-12-04T15:00:00Z", what: "graded", detail: { state: "landed", credited_cents: 120_000 } },
    { client_id: B, at: "2026-12-04T14:00:00Z", what: "broken", detail: {} },
  ],
  usage: [
    { client_id: A, occurred_at: "2026-12-02T15:00:00Z", service: "anthropic", unit: "input_tokens", quantity: 1_000_000, item: "claude-opus-5" },
    { client_id: A, occurred_at: "2026-12-02T15:00:00Z", service: "anthropic", unit: "output_tokens", quantity: 200_000, item: "claude-opus-5" },
  ],
  time: [{ client_id: A, occurred_on: "2026-12-02", minutes: 30 }, { client_id: B, occurred_on: "2026-11-28", minutes: 60 }],
  config: { "founder.hourly_rate_usd": { value: 150, basis: "placeholder" }, "rate.anthropic.claude-opus-5.input_usd_per_mtok": { value: 5, basis: "placeholder" },
    "rate.anthropic.claude-opus-5.output_usd_per_mtok": { value: 25, basis: "placeholder" } },
};

test("Attack, Defense and Infrastructure: what Hubris did for every client this month", () => {
  const c = columnsView(ROWS, { now: NOW });
  const v = (col) => Object.fromEntries(c[col].map((r) => [r.k, r.v]));
  assert.deepEqual(v("attack"), { "Accounts saved": "1", "Accounts won back": "1", "Cross-sell": "$520" });
  // found: the stale price, the tool and the price creep sealed this month that sit on defense; fixed: the one landed
  assert.deepEqual(v("defense"), { "Leaks found": "2", "Leaks fixed": "1", "Dollars kept": "$300" });
  assert.deepEqual(v("infrastructure"), { "Files fresh": "2 of 3", "Tools taken over": "1", "Ordering page orders": "1", "Their own AI": "2 requests from 1" });
});

test("Money: MRR from the clients paying and not paused; six months of proven against billed", () => {
  const m = moneyView(ROWS, { now: NOW });
  // Henderson pays; Knox Street paid but is paused; Cedar Creek paid in October
  assert.equal(m.paying, 2);
  assert.equal(m.mrr, "$2,000");
  assert.deepEqual(m.months.map((x) => x.label), ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
  assert.deepEqual(m.months.at(-1), { key: "2026-12", label: "Dec", provenCents: 299_900, billedCents: 200_000, proven: "$2,999", billed: "$2,000" });
  assert.equal(m.months.at(-2).provenCents, 50_000);
});

test("Money: pauses and cancellations with the exit answer, failed payments, cost per client", () => {
  const m = moneyView(ROWS, { now: NOW });
  assert.deepEqual(m.exits.map((e) => [e.name, e.what, e.said]), [["Cedar Creek", "Cancelled", "We closed the second warehouse."], ["Knox Street Café", "Paused", null]]);
  assert.deepEqual(m.failed.map((f) => [f.name, f.amount, f.state]), [["Cedar Creek", "$1,000", "Open past a week"]]);
  // Henderson: 30 minutes at $150 an hour ($75) and 1M input + 0.2M output tokens at $5 and $25 ($10)
  assert.deepEqual(m.costs.map((c) => [c.name, c.cost, c.minutes]), [["Henderson Supply", "$85", 30], ["Knox Street Café", "$0", 0], ["Cedar Creek", "$0", 0]]);
  assert.match(m.rateSaid, /\$150 an hour \(a placeholder until he sets his own\)/);
});

test("Learning: the buyers' own words, and where they stop ordering, most often first", () => {
  const l = learningView(ROWS);
  assert.deepEqual(l.discovery, [{ at: "2026-12-02T15:00:00Z", who: "Pecan Valley Foods", question: "How do your buyers order today?", answer: "Texts to my cell, mostly after 9pm." }]);
  assert.deepEqual(l.objections.map((o) => [o.who, o.said]), [["Gulf Coast Ice", "We already have a rep for that."]]);
  assert.deepEqual(l.stuck, [{ step: "Delivery day", n: 2 }, { step: "Sign in", n: 1 }]);
});

test("the activity log: every action, MCP request and funnel event, newest first, searchable", () => {
  const all = activityLog(ROWS);
  assert.equal(all.rows[0].line, "A call landed: $1,200 proven.");
  assert.ok(all.rows.every((r, i) => i === 0 || Date.parse(all.rows[i - 1].at) >= Date.parse(r.at)));
  assert.ok(all.rows.some((r) => r.kind === "mcp" && r.line === "Their AI asked through the MCP: what changed."));
  assert.ok(all.rows.some((r) => r.line === "Asked to cancel."));
  const knox = activityLog(ROWS, { q: "knox" });
  assert.ok(knox.rows.length >= 2 && knox.rows.every((r) => r.name === "Knox Street Café"));
  assert.deepEqual(activityLog(ROWS, { q: "henderson mcp" }).rows.map((r) => r.kind), ["mcp", "mcp"]);
  assert.equal(activityLog(ROWS, { q: "nothing like this" }).total, 0);
  const many = activityLog({ log: Array.from({ length: 300 }, (_, i) => ({ client_id: A, at: new Date(NOW.getTime() - i * 60000).toISOString(), what: "done", detail: {} })) });
  assert.equal(many.rows.length, LOG_ROWS);
  assert.equal(many.total, 300);
});

test("the rooms on the page, and the rail lists exactly the rooms built", () => {
  assert.deepEqual(FOREST_ROOMS.map((r) => r.key), ["forest", "money", "learning", "caller"]);
  const money = forestPage(null, { room: "money", money: moneyView(ROWS, { now: NOW }) });
  assert.match(money, /data-room="money"/);
  assert.match(money, />MRR</);
  assert.match(money, /<q>We closed the second warehouse\.<\/q>/);
  assert.match(money, /class="is-proven" style="width:100\.0%"/);
  const learning = learningRoom(learningView(ROWS));
  assert.match(learning, /<q>Texts to my cell, mostly after 9pm\.<\/q>/);
  // empty, each section says in the future tense what will show there
  const quiet = learningRoom(learningView({}));
  assert.equal((quiet.match(/will show here/g) ?? []).length, 3);
  const log = activityRoom(activityLog(ROWS, { q: "knox" }));
  assert.match(log, /data-log-search/);
  assert.match(log, /value="knox"/);
  // before the figures arrive, the room's frame is drawn, never a blank
  assert.match(moneyRoom(null), /Reading the money/);
  // the Forest's own page carries the three columns and the way into the full log
  const page = forestPage({ ...forestView(ROWS, { now: NOW }), columns: columnsView(ROWS, { now: NOW }) }, { width: 1120 });
  for (const k of ["ATTACK", "DEFENSE", "INFRASTRUCTURE"]) assert.ok(page.includes(`>${k}<`), k);
  assert.match(page, /href="#activity"/);
  assert.match(page, /href="#money"/);
});

test("the door serves each room, behind the same gate", async () => {
  const deps = (gate) => ({ env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "k" }, access: async () => gate, now: () => NOW,
    rows: async () => ROWS, money: async () => ({ usage: ROWS.usage, time: ROWS.time, config: ROWS.config }), log: async () => ({ log: ROWS.log, mcp: ROWS.mcp }) });
  const get = (q, gate = "ok") => handleForest(new Request(`https://www.hubricon.com/api/forest${q}`, { headers: { authorization: "Bearer t" } }), deps(gate));
  assert.equal((await (await get("?room=money")).json()).money.mrr, "$2,000");
  assert.equal((await (await get("?room=learning")).json()).learning.stuck[0].step, "Delivery day");
  assert.ok((await (await get("?room=activity&q=knox")).json()).log.rows.every((r) => r.name === "Knox Street Café"));
  assert.equal((await (await get("")).json()).view.columns.attack[0].v, "1");
  for (const q of ["?room=money", "?room=learning", "?room=activity"]) assert.equal((await get(q, "none")).status, 403);
});

test("the browser draws each room and searches the log through the server", () => {
  const app = read("assets/forest-app.js");
  for (const r of ["money", "learning", "activity"]) assert.ok(app.includes(`"${r}"`), r);
  assert.match(app, /\[data-log-search\]/);
  assert.match(app, /room=activity&q=/);
});
