// The Forest's deeper views (docs/history/SPEC.md section 12, task 8b): the infrastructure column, Money, Learning
// and the activity log, from rows, on a fixed day.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { activityLog, argoView, columnsView, learningView, moneyView, LOG_ROWS } from "./forest_rooms.js";
import { activityRoom, argoRoom, forestPage, learningRoom, moneyRoom, FOREST_ROOMS } from "./forest_page.js";
import { forestView } from "./forest.js";
import { handleForest } from "./forest_route.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const NOW = new Date("2026-12-04T16:00:00Z");
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222", C = "33333333-3333-4333-8333-333333333333";

// An invented business on a fixed day
const ROWS = {
  clients: [
    { id: A, company_name: "Henderson Supply", created_at: "2026-09-01T00:00:00Z", status: "active", stripe_customer_id: "cus_a" },
    { id: B, company_name: "Knox Street Café", created_at: "2026-11-20T00:00:00Z", status: "active", stripe_customer_id: "cus_b" },
    { id: C, company_name: "Cedar Creek", created_at: "2026-10-01T00:00:00Z", status: "active", stripe_customer_id: "cus_c" },
  ],
  invoices: [
    { client_id: A, status: "paid", amount_due: 2500, issued_at: "2026-12-01T15:00:00Z" },
    { client_id: A, status: "paid", amount_due: 2500, issued_at: "2026-11-01T15:00:00Z" },
    { client_id: B, status: "paid", amount_due: 2500, issued_at: "2026-12-01T15:00:00Z" },
    { client_id: C, status: "open", amount_due: 2500, issued_at: "2026-11-20T15:00:00Z" },          // two weeks open
    { client_id: C, status: "paid", amount_due: 2500, issued_at: "2026-10-20T15:00:00Z" },
  ],
  events: [
    { kind: "self_serve_paused", client_id: B, payload: { resumes_at: "2026-12-30T00:00:00Z" }, occurred_at: "2026-11-30T15:00:00Z" },
    { kind: "self_serve_cancel_requested", client_id: C, payload: {}, occurred_at: "2026-12-03T15:00:00Z" },
    { kind: "exit_answer", client_id: C, note: "We closed the second warehouse.", payload: { why: "We closed the second warehouse." }, occurred_at: "2026-12-03T15:01:00Z" },
    { kind: "demo_done", prospect_id: "p1", payload: { business: "Pecan Valley Foods", answers: [{ question: "How do your buyers order today?", answer: "Texts to my cell, mostly after 9pm." }] }, occurred_at: "2026-12-02T15:00:00Z" },
    { kind: "call_logged", prospect_id: "p2", payload: { business: "Gulf Coast Ice", objection: "We already have a rep for that." }, occurred_at: "2026-12-03T15:00:00Z" },
  ],
  inputs: [
    { client_id: A, kind: "invoices", updated_at: "2026-12-03T15:00:00Z" },
    { client_id: B, kind: "invoices", updated_at: "2026-11-01T15:00:00Z" },   // stale
    { client_id: C, kind: "statement", updated_at: "2026-11-30T15:00:00Z" },
    { client_id: C, kind: "setup", updated_at: "2026-09-01T15:00:00Z" },      // not a file that goes stale
  ],
  mcp: [{ client_id: A, at: "2026-12-02T15:00:00Z", method: "tools/call", tool: "readings" }, { client_id: A, at: "2026-12-03T15:00:00Z", method: "tools/list" },
    { client_id: B, at: "2026-11-20T15:00:00Z", method: "tools/list" }],
  log: [
    { client_id: A, at: "2026-12-04T15:00:00Z", what: "found", detail: { finds: 3 } },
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

test("Infrastructure: the files and their own AI across every client this month", () => {
  const c = columnsView(ROWS, { now: NOW });
  assert.deepEqual(Object.keys(c), ["infrastructure"]);
  assert.deepEqual(Object.fromEntries(c.infrastructure.map((r) => [r.k, r.v])), { "Files fresh": "2 of 3", "Their own AI": "2 requests from 1" });
});

test("Money: MRR from the clients paying and not paused; six months billed", () => {
  const m = moneyView(ROWS, { now: NOW });
  // Henderson pays; Knox Street paid but is paused; Cedar Creek paid in October
  assert.equal(m.paying, 2);
  assert.equal(m.mrr, "$5,000");
  assert.deepEqual(m.months.map((x) => x.label), ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
  assert.deepEqual(m.months.at(-1), { key: "2026-12", label: "Dec", billedCents: 500_000, billed: "$5,000" });
  assert.equal(m.months.at(-2).billedCents, 500_000);
});

test("Money: pauses and cancellations with the exit answer, failed payments, cost per client", () => {
  const m = moneyView(ROWS, { now: NOW });
  assert.deepEqual(m.exits.map((e) => [e.name, e.what, e.said]), [["Cedar Creek", "Cancelled", "We closed the second warehouse."], ["Knox Street Café", "Paused", null]]);
  assert.deepEqual(m.failed.map((f) => [f.name, f.amount, f.state]), [["Cedar Creek", "$2,500", "Open past a week"]]);
  // Henderson: 30 minutes at $150 an hour ($75) and 1M input + 0.2M output tokens at $5 and $25 ($10)
  assert.deepEqual(m.costs.map((c) => [c.name, c.cost, c.minutes]), [["Henderson Supply", "$85", 30], ["Knox Street Café", "$0", 0], ["Cedar Creek", "$0", 0]]);
  assert.match(m.rateSaid, /\$150 an hour \(a placeholder until he sets his own\)/);
});

test("Learning: the buyers' own words", () => {
  const l = learningView(ROWS);
  assert.deepEqual(l.discovery, [{ at: "2026-12-02T15:00:00Z", who: "Pecan Valley Foods", question: "How do your buyers order today?", answer: "Texts to my cell, mostly after 9pm." }]);
  assert.deepEqual(l.objections.map((o) => [o.who, o.said]), [["Gulf Coast Ice", "We already have a rep for that."]]);
});

test("the activity log: every action, MCP request and funnel event, newest first, searchable", () => {
  const all = activityLog(ROWS);
  assert.equal(all.rows[0].line, "Found 3 things.");
  assert.ok(all.rows.every((r, i) => i === 0 || Date.parse(all.rows[i - 1].at) >= Date.parse(r.at)));
  assert.ok(all.rows.some((r) => r.kind === "mcp" && r.line === "Their AI asked through the MCP: readings."));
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
  assert.deepEqual(FOREST_ROOMS.map((r) => r.key), ["forest", "money", "learning", "argo", "caller"]);
  const money = forestPage(null, { room: "money", money: moneyView(ROWS, { now: NOW }) });
  assert.match(money, /data-room="money"/);
  assert.match(money, />MRR</);
  assert.match(money, /<q>We closed the second warehouse\.<\/q>/);
  assert.match(money, /class="is-billed" style="width:100\.0%"/);
  const learning = learningRoom(learningView(ROWS));
  assert.match(learning, /<q>Texts to my cell, mostly after 9pm\.<\/q>/);
  // empty, each section says in the future tense what will show there
  const quiet = learningRoom(learningView({}));
  assert.equal((quiet.match(/will show here/g) ?? []).length, 2);
  const log = activityRoom(activityLog(ROWS, { q: "knox" }));
  assert.match(log, /data-log-search/);
  assert.match(log, /value="knox"/);
  // before the figures arrive, the room's frame is drawn, never a blank
  assert.match(moneyRoom(null), /Reading the money/);
  // the Forest's own page carries the infrastructure column and the way into the full log
  const page = forestPage({ ...forestView(ROWS, { now: NOW }), columns: columnsView(ROWS, { now: NOW }) }, { width: 1120 });
  assert.ok(page.includes(">INFRASTRUCTURE<"));
  for (const k of ["ATTACK", "DEFENSE", "PROVEN"]) assert.ok(!page.includes(k), k);
  assert.match(page, /href="#activity"/);
  assert.match(page, /href="#money"/);
});

test("the door serves each room, behind the same gate", async () => {
  const deps = (gate) => ({ env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "k" }, access: async () => gate, now: () => NOW,
    rows: async () => ROWS, money: async () => ({ usage: ROWS.usage, time: ROWS.time, config: ROWS.config }), log: async () => ({ log: ROWS.log, mcp: ROWS.mcp }) });
  const get = (q, gate = "ok") => handleForest(new Request(`https://www.hubricon.com/api/forest${q}`, { headers: { authorization: "Bearer t" } }), deps(gate));
  assert.equal((await (await get("?room=money")).json()).money.mrr, "$5,000");
  assert.equal((await (await get("?room=learning")).json()).learning.objections[0].said, "We already have a rep for that.");
  assert.ok((await (await get("?room=activity&q=knox")).json()).log.rows.every((r) => r.name === "Knox Street Café"));
  assert.equal((await (await get("")).json()).view.columns.infrastructure[0].v, "2 of 3");
  for (const q of ["?room=money", "?room=learning", "?room=activity"]) assert.equal((await get(q, "none")).status, 403);
});

test("the browser draws each room and searches the log through the server", () => {
  const app = read("assets/forest-app.js");
  for (const r of ["money", "learning", "activity"]) assert.ok(app.includes(`"${r}"`), r);
  assert.match(app, /\[data-log-search\]/);
  assert.match(app, /room=activity&q=/);
});

test("Argo: every client with its release and files, each kept list on it, the ones needing a look first", async () => {
  const at = (h) => new Date(NOW.getTime() - h * 3600000).toISOString();
  const argo = [
    { client_id: A, at: at(30), detail: { release: "abc1234", files_to: "2026-12-03", lists: [{ name: "Old run", state: "shows", total: 9 }] } },
    { client_id: A, at: at(1), detail: { release: "def5678", files_to: "2026-12-03", held: 1, recalled: 0,
      lists: [{ name: "Gone quiet", state: "shows", total: 2 }, { name: "Fryer oil", state: "held", total: 0, why: "this release does not know its kind (reading nope)" }, { name: "Late payers", state: "needs", total: 0, why: "an invoice export with paid dates" }] } },
    { client_id: B, at: at(24 * 5), detail: { release: "abc1234", files_to: "2026-11-01", lists: [{ name: "Spending <less>", state: "recalled", total: 3, why: "x" }] } },
  ];
  const clients = [...ROWS.clients, { id: "left", company_name: "Gone Foods", status: "churned" }];
  const v = argoView({ clients, inputs: [{ client_id: B, kind: "invoices", updated_at: at(24 * 30) }, { client_id: A, kind: "invoices", updated_at: at(24) }], argo }, { now: NOW });
  assert.deepEqual(v.businesses.map((b) => [b.business, b.release, b.held, b.recalled, b.silent, b.stale]),
    [["Henderson Supply", "def5678", 1, 0, false, false], ["Knox Street Café", "abc1234", 0, 1, true, true], ["Cedar Creek", null, 0, 0, false, false]], "one that left is not shown; one never run is");
  assert.deepEqual(v.businesses[0].lists.map((l) => l.state), ["held", "needs", "shows"]);
  assert.deepEqual(v.releases, [{ release: "abc1234", businesses: 1 }, { release: "def5678", businesses: 1 }]);
  assert.deepEqual([v.held, v.recalled, v.silent], [1, 1, 1]);
  const page = forestPage(null, { room: "argo", argo: v });
  assert.match(page, /data-room="argo"/);
  assert.match(page, /HENDERSON SUPPLY[\s\S]*Fryer oil[\s\S]*held: this release does not know its kind/);
  assert.match(page, /waits for an invoice export with paid dates/);
  assert.match(page, /No word since Nov 29, on release abc1234\. Invoices to Nov 1\. A file is due\./);
  assert.match(page, /CEDAR CREEK<\/h2><p class="fo-quiet">Its agent has not run yet\./);
  assert.ok(page.includes("Spending &lt;less&gt;") && !page.includes("<less>"));
  assert.match(argoRoom(argoView({})), /Each business shows here after its agent's first run\./);
  assert.deepEqual(activityLog({ clients, log: [{ ...argo[1], what: "argo" }] }).rows.map((r) => r.line), ["Checked 3 kept lists: 1 can't be worked out as kept."]);
  // a run that failed after the last good one says so, and a business that sent a file and was never heard from is silent
  const failing = argoView({ clients, inputs: [{ client_id: B, kind: "invoices", updated_at: at(24 * 5) }], argo: [argo[1], { client_id: A, what: "broken", at: at(0.5), detail: { error: "x" } }] }, { now: NOW });
  assert.deepEqual(failing.businesses.slice(0, 2).map((b) => [b.business, Boolean(b.broken), b.silent]), [["Henderson Supply", true, false], ["Knox Street Café", false, true]]);
  assert.match(argoRoom(failing), /RUNS FAILED[\s\S]*Its run on Dec 4 failed, so this is from before it\./);
  assert.equal(argoView({ clients, argo: [{ client_id: A, what: "broken", at: at(2), detail: {} }, argo[1]] }, { now: NOW }).broken, 0, "one that has worked since is not failing");
  // the route: behind the same gate as every room, and 503 where Argo isn't wired
  const deps = (gate, wired = true) => ({ env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "k" }, access: async () => gate, now: () => NOW,
    rows: async () => ROWS, argo: wired ? async () => ({ argo }) : null });
  const get = (gate, wired) => handleForest(new Request("https://www.hubricon.com/api/forest?room=argo", { headers: { authorization: "Bearer t" } }), deps(gate, wired));
  assert.equal((await (await get("ok")).json()).argo.held, 1);
  assert.equal((await get("none")).status, 403);
  assert.equal((await get("ok", false)).status, 503);
});
