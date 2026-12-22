// Hagen's private page: its figures from rows, its door, its page.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import * as admin from "./admin.js";
import { adminView, monthOf, activityLine, FEE_CENTS } from "./admin.js";
import { adminPage, viewingStrip, ADMIN_ROOMS } from "./admin_page.js";
import { handleAdmin } from "./admin_route.js";
import { founderSession } from "./admin_data.js";
import { COOKIE } from "./sign_in_server.js";
import * as tree from "./tree.js";
import { memoryStore } from "./agent_store.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
// a fixed day: 4 December 2026, 10:00 in Texas
const NOW = new Date("2026-12-04T16:00:00Z");
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333", D = "44444444-4444-4444-8444-444444444444", E = "55555555-5555-4555-8555-555555555555";

// An invented business: five clients, one of them gone, at every stage
const ROWS = {
  clients: [
    { id: A, company_name: "Henderson Supply", created_at: "2026-09-01T00:00:00Z", status: "active", stripe_customer_id: "cus_a" },
    { id: B, company_name: "Knox Street Café", created_at: "2026-11-20T00:00:00Z", status: "active", stripe_customer_id: "cus_b" },
    { id: C, company_name: "Cedar Creek", created_at: "2026-10-01T00:00:00Z", status: "active", stripe_customer_id: "cus_c" },
    { id: D, company_name: "Lone Star Paper", created_at: "2026-10-15T00:00:00Z", status: "active", stripe_customer_id: "cus_d" },
    { id: E, company_name: "Gone Goods", created_at: "2026-08-01T00:00:00Z", status: "churned", stripe_customer_id: "cus_e" },
  ],
  invoices: [
    { client_id: A, status: "paid", amount_due: 2500, issued_at: "2026-12-01T15:00:00Z" },
    { client_id: C, status: "open", amount_due: 2500, issued_at: "2026-12-03T15:00:00Z" },
    { client_id: D, status: "void", amount_due: 2500, issued_at: "2026-12-02T15:00:00Z" },
    { client_id: A, status: "paid", amount_due: 2500, issued_at: "2026-11-01T15:00:00Z" },
    // issued at 11pm on 30 November in Texas, which is already 1 December in UTC: November's
    { client_id: C, status: "paid", amount_due: 2500, issued_at: "2026-12-01T05:00:00Z" },
  ],
  events: [
    { id: 1, kind: "meet_booked", prospect_id: "p1", occurred_at: "2026-12-01T15:00:00Z" },
    { id: 2, kind: "meet_booked", prospect_id: "p2", occurred_at: "2026-12-02T15:00:00Z" },
    { id: 3, kind: "demo_done", prospect_id: "p2", occurred_at: "2026-12-03T15:00:00Z" },
    { id: 4, kind: "meet_booked", prospect_id: "p0", occurred_at: "2026-10-01T15:00:00Z" },   // too old
    { id: 5, kind: "self_serve_paused", client_id: D, payload: { resumes_at: "2026-12-20T00:00:00Z" }, occurred_at: "2026-11-20T15:00:00Z" },
  ],
  inputs: [
    { client_id: A, kind: "invoices", updated_at: "2026-12-03T15:00:00Z" },
    { client_id: B, kind: "invoices", updated_at: "2026-11-20T15:00:00Z" },   // 14 days: stale
    { client_id: B, kind: "setup", updated_at: "2026-11-01T15:00:00Z" },      // setup is never stale
  ],
  runs: [
    { client_id: A, at: "2026-12-01T15:00:00Z", what: "broken" },
    { client_id: A, at: "2026-12-03T15:00:00Z", what: "done" },     // mended since
    { client_id: B, at: "2026-12-04T14:00:00Z", what: "broken" },
  ],
  log: [
    { client_id: A, at: "2026-12-04T15:00:00Z", what: "found", detail: { finds: 3 } },
    { client_id: B, at: "2026-12-04T14:00:00Z", what: "broken", detail: { error: "x" } },
  ],
  cash: 1_240_000,
};

test("the north star: what was billed this month, in Hagen's month; nothing proven is counted", () => {
  const v = adminView(ROWS, { now: NOW });
  assert.equal(v.month, "December");
  // issued this month and neither a draft nor void
  assert.equal(v.billed, "$5,000");
  assert.equal(v.billedCents, 500_000);
  assert.equal("proven" in v || "provenCents" in v || "slipping" in v, false, "the proven north star went on 2026-12-21");
  for (const gone of ["isSlipping", "SLIP_WINDOW_DAYS", "BUILT_KIND", "gradedAt"]) assert.equal(admin[gone], undefined, gone);
  // the old demo's three constants went with it (PR 298): nothing in the private page counts by a proven month
  assert.doesNotMatch(read("lib/admin.js"), /FIRST_PROVEN_CENTS|MONTH_DECIDED_DAY|MONTH_DAYS/);
  assert.equal(v.cash, "$12,400");
  assert.equal(adminView({ ...ROWS, cash: null }, { now: NOW }).cash, null);
  assert.equal(monthOf("2026-12-01T05:00:00Z"), "2026-11");
});

test("every client, oldest first; paying, signed, paused, and their files; a churned client gone", () => {
  const v = adminView(ROWS, { now: NOW });
  assert.deepEqual(v.clients.map((t) => t.name), ["Henderson Supply", "Cedar Creek", "Lone Star Paper", "Knox Street Café"]);
  const t = Object.fromEntries(v.clients.map((x) => [x.name, x]));
  assert.equal(t["Henderson Supply"].stage, "paying");
  assert.equal(t["Knox Street Café"].stage, "card");
  assert.equal(t["Lone Star Paper"].paused, true);
  assert.deepEqual(Object.keys(t["Henderson Supply"]).sort(), ["files", "id", "joined", "name", "paused", "pausedUntil", "stage"]);
  assert.deepEqual(v.clients.map((c) => c.files.say), ["Fresh", "None yet", "None yet", "Due: invoice export, 14 days old"]);
  // a pause that has run out is over
  assert.equal(adminView(ROWS, { now: new Date("2026-12-21T00:00:00Z") }).clients.find((x) => x.id === D).paused, false);
});

test("the pipeline: booked, demoed, signed, paying", () => {
  const v = adminView(ROWS, { now: NOW });
  assert.deepEqual(Object.fromEntries(v.pipeline.map((s) => [s.key, s.count])), { booked: 1, demoed: 1, card: 2, paying: 2 });
  assert.deepEqual(v.pipeline.map((s) => s.label), ["Booked", "Demoed", "Signed", "Paying"]);
  // the fee is the offer's (data/offer.json, held to the checkout by build-pages)
  const offer = JSON.parse(readFileSync(new URL("../data/offer.json", import.meta.url), "utf8"));
  assert.equal(FEE_CENTS, offer.monthly_fee_usd * 100);
});

test("alerts, worst first, each with its client and the button to the fix", () => {
  const v = adminView(ROWS, { now: NOW });
  assert.deepEqual(v.alerts.map((a) => a.say), [
    "Knox Street Café's last file didn't go through.",
    "Knox Street Café's invoice export is 14 days old.",
  ]);
  for (const a of v.alerts) assert.ok(a.client && a.fix);
  assert.equal(v.healthy, false);
  assert.equal(v.health, "One client's last file didn't go through.");
});

test("the five-second answer when all is well, and before the first client", () => {
  const calm = adminView({ clients: ROWS.clients.slice(0, 1), invoices: ROWS.invoices.filter((i) => i.client_id === A) }, { now: NOW });
  assert.equal(calm.health, "Every client is healthy today.");
  assert.equal(calm.healthy, true);
  const empty = adminView({}, { now: NOW });
  assert.equal(empty.health, "No clients yet. The first shows here when they pay.");
  assert.equal(empty.billed, "$0");
  assert.deepEqual(empty.clients, []);
});

test("the activity tail: newest first, in words", () => {
  const v = adminView(ROWS, { now: NOW });
  assert.deepEqual(v.activity.map((a) => `${a.name}: ${a.line}`), ["Henderson Supply: Found 3 things.", "Knox Street Café: A file didn't go through."]);
  assert.equal(activityLine({ what: "found", detail: { finds: 3, worth_high_cents: 120_000 } }), "Found 3 things.", "no dollar on a find");
  assert.equal(activityLine({ what: "read", detail: { invoice_lines: 1204 } }), "Read 1,204 invoice lines.");
  // the owner's own LLM (task 13): the key made and turned off, never the key itself
  assert.equal(activityLine({ what: "mcp_key", detail: {} }), "The owner made a key for their LLM.");
  assert.equal(activityLine({ what: "mcp_off", detail: { keys: 1 } }), "The owner turned their LLM's key off.");
});

// ── the door ──
const env = { SUPABASE_URL: "https://x", SUPABASE_SERVICE_ROLE_KEY: "k" };
const req = (query = "", { method = "GET", headers = {}, body } = {}) => new Request(`https://www.hubricon.com/api/admin${query}`, { method, headers: { host: "www.hubricon.com", ...headers }, body });
const deps = (gate, extra = {}) => ({ env, access: async () => gate, rows: async () => ROWS, makeStore: () => memoryStore({ clients: { [A]: { contact: { business: "Henderson Supply", name: "Mike", email: "m@x" } } } }), now: () => NOW, ...extra });

test("the door: a founder signed in sees the page; nobody else sees any of it", async () => {
  const ok = await handleAdmin(req(), deps("ok"));
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).view.billed, "$5,000");
  // a client's own owner, or any other account: refused, and nothing is read
  let read = false;
  const rows = async () => { read = true; return ROWS; };
  const none = await handleAdmin(req(), deps("none", { rows }));
  assert.equal(none.status, 403);
  assert.deepEqual(await none.json(), { say: "This page is Hagen's." });
  // no session, or one that has ended: asked to sign in
  const out = await handleAdmin(req(), deps("signin", { rows }));
  assert.equal(out.status, 401);
  assert.equal((await out.json()).need, "signin");
  // who is asking could not be read, or an answer nobody knows: closed, not open
  assert.equal((await handleAdmin(req(), deps("ok", { rows, access: async () => { throw new Error("database away"); } }))).status, 503);
  assert.equal((await handleAdmin(req(), deps(null, { rows }))).status, 403);
  assert.equal(read, false);
  assert.equal((await handleAdmin(req(), { ...deps("ok"), env: {} })).status, 503);
  const own = { origin: "https://www.hubricon.com" };
  assert.equal((await handleAdmin(req("", { method: "POST", headers: own }), deps("ok"))).status, 405);
  // a write from any other site, or from nowhere, never rides on the cookie
  for (const headers of [{}, { origin: "https://evil.example" }, { ...own, "sec-fetch-site": "cross-site" }]) {
    assert.equal((await handleAdmin(req("", { method: "POST", headers }), deps("ok"))).status, 403);
  }
});

test("a client opens their own screens, read-only, and only a real client", async () => {
  const res = await handleAdmin(req(`?client=${A}`), deps("ok"));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body.viewing, { client: A, business: "Henderson Supply" });
  assert.equal(body.view.business, "Henderson Supply");
  assert.equal((await handleAdmin(req(`?client=${B}`), deps("ok"))).status, 404);
  assert.equal((await handleAdmin(req("?client=../../etc"), deps("ok"))).status, 404);
  assert.equal((await handleAdmin(req(`?client=${A}`), deps("none"))).status, 403);
});

test("who may open it: Hubricon's own sign-in names the person, and only a row in founders lets them in", async () => {
  const HAGEN = "99999999-9999-4999-8999-999999999999";
  const live = { id: "s1", user_id: HAGEN, expires_at: "2026-12-04T20:00:00Z", last_seen_at: NOW.toISOString() };
  let asked = null;
  const db = (founders) => ({ from: (table) => ({ select: () => ({ eq: (col, id) => ({ limit: async () => { asked = [table, col, id]; return founders === null ? { error: { message: "away" } } : { data: founders.filter((f) => f === id) }; } }) }) }) });
  const signIn = (s) => ({ sessionByHash: async () => s, touchSession: async () => {} });
  const cookie = { cookie: `${COOKIE}=${"a".repeat(43)}` };
  assert.equal(await founderSession(db([HAGEN]), signIn(live), req("", { headers: cookie }), NOW), "ok");
  assert.deepEqual(asked, ["founders", "user_id", HAGEN]);
  // an owner's own session, good for their business, opens nothing here
  assert.equal(await founderSession(db([HAGEN]), signIn({ ...live, user_id: A }), req("", { headers: cookie }), NOW), "none");
  assert.equal(await founderSession(db([]), signIn(live), req("", { headers: cookie }), NOW), "none", "an empty table lets nobody in");
  // no cookie, a session that has run out, one signed out; and the old Bearer token is worth nothing
  assert.equal(await founderSession(db([HAGEN]), signIn(live), req(), NOW), "signin");
  assert.equal(await founderSession(db([HAGEN]), signIn(live), req("", { headers: { authorization: "Bearer t" } }), NOW), "signin");
  assert.equal(await founderSession(db([HAGEN]), signIn({ ...live, expires_at: "2026-12-04T15:00:00Z" }), req("", { headers: cookie }), NOW), "signin");
  assert.equal(await founderSession(db([HAGEN]), signIn({ ...live, ended_at: "2026-12-04T15:00:00Z" }), req("", { headers: cookie }), NOW), "signin");
  await assert.rejects(founderSession(db(null), signIn(live), req("", { headers: cookie }), NOW), /who may open/);
  const sql = read("supabase/migrations/20261204000003_founders.sql");
  assert.match(sql, /alter table public\.founders enable row level security/);
  assert.doesNotMatch(sql, /create policy/i, "no policy: only the service role reads it");
  assert.match(read("api/admin.js"), /access: \(request, now\) => founderSession\(db, supabaseSignInStore\(db\), request, now\)/);
});

// ── the page ──
test("the page: the figures, every client in a table, alerts, calls and the tail", () => {
  const h = adminPage(adminView(ROWS, { now: NOW }));
  for (const [k, v] of [["Billed in December", "$5,000"], ["In Stripe", "$12,400"], ["Demos booked", 1], ["Demos held", 1], ["Signed", 2], ["Paying", 2]]) {
    assert.ok(h.includes(`<p class="ws-label">${k}</p><p class="ws-figure-v">${v}</p>`), k);
  }
  for (const k of ["Clients", "Alerts", "Today's calls", "Activity"]) assert.ok(h.includes(`<h2 class="ws-label">${k.replace("'", "&#39;")}</h2>`), k);
  assert.doesNotMatch(h, /proven|SLIPPING|\$1,000/);
  assert.equal((h.match(/<tr data-client=/g) ?? []).length, 4);
  assert.ok(h.includes(`href="#client=${A}"`));
  assert.match(h, /Paused until Dec 19/);
  assert.equal((h.match(/class="hq-fix"/g) ?? []).length, 2, "every alert one tap from its fix");
  assert.doesNotMatch(h, /Start calling/, "no list, nothing to call");
  assert.deepEqual(ADMIN_ROOMS.map((r) => r.name), ["Clients", "Money", "Demos", "Calls", "Teams", "Argo"]);
  assert.match(viewingStrip("Henderson Supply"), /Viewing as Henderson Supply.*Back to all clients/);
  // before the first client, nothing is blank and nothing is made up
  const none = adminPage(adminView({}, { now: NOW }));
  assert.match(none, /No clients yet\. The first shows here when they pay\./);
  assert.match(none, /Not read/);
  assert.match(none, /Nothing needs you\./);
});

test("past twenty clients the table gains a search, and never before", () => {
  const some = (n) => adminPage({ ...adminView({}, { now: NOW }), clients: Array.from({ length: n }, (_, i) => ({ id: `c${i}`, name: `Client ${i}`, joined: "2026-12-01T00:00:00Z", stage: "card", files: { due: false, say: "Fresh" } })) });
  assert.match(some(21), /data-client-search/);
  assert.doesNotMatch(some(20), /data-client-search/);
});

test("the browser handles every control the page draws, signs in with Hubricon's own sign-in, and installs", () => {
  const v = adminView({ ...ROWS, list: { leads: 3000 } }, { now: NOW });
  const page = adminPage({ ...v, clients: Array.from({ length: 21 }, (_, i) => ({ ...v.clients[0], id: `c${i}` })) }) + viewingStrip("X");
  const app = read("assets/admin-app.js");
  const all = [...new Set(page.match(/data-[a-z-]+(?=[\s>=])/g))];
  // where things are, and a plain link
  const places = ["data-client", "data-room", "data-alerts", "data-calling", "data-activity", "data-health", "data-start-calling"];
  const controls = all.filter((c) => !places.includes(c));
  for (const c of ["data-sign-out", "data-menu", "data-admin-home", "data-client-search", "data-push"]) assert.ok(controls.includes(c), c);
  for (const c of controls) assert.ok(app.includes(`[${c}]`) || app.includes(`"${c}"`), `assets/admin-app.js handles ${c}`);
  const html = read("admin.html");
  assert.ok(html.includes('rel="manifest" href="/admin.webmanifest"') && html.includes('src="/assets/admin-app.js"') && html.includes('content="noindex"'));
  // the sign-in screen is the owner app's, id for id, so assets/sign-in.js drives both
  const ids = [...read("assets/sign-in.js").matchAll(/\$\("#([a-z-]+)[ "]/g)].map((m) => m[1]);
  assert.ok(ids.length > 8);
  for (const id of ids) assert.ok(html.includes(`id="${id}"`), `#${id}`);
  const m = JSON.parse(read("admin.webmanifest"));
  assert.equal(m.start_url, "/admin");
  assert.equal(m.display, "standalone");
  assert.match(app, /mountSignIn\(/);
  assert.match(app, /setInterval\(/, "live without a refresh");
  for (const f of ["assets/admin-app.js", "assets/admin-api.js"]) assert.doesNotMatch(read(f), /access_token|supabase|authorization/i, `${f} holds nothing that signs anyone in`);
});

test("the older founder page is gone: its files, its address, its drawings and its way in", () => {
  for (const f of ["forest.html", "forest.webmanifest", "api/forest.js", "assets/forest-app.js", "assets/forest-session.js", "lib/forest.js", "lib/forest_page.js"]) assert.ok(!existsSync(new URL(`../${f}`, import.meta.url)), f);
  assert.equal(tree.drawForest, undefined);
  assert.equal(tree.drawStage, undefined);
  for (const f of ["vercel.json", "robots.txt", "sw.js", "assets/hubricon.css", "assets/owner.css", "assets/admin.css", "assets/demo-app.js", "lib/founder_push.js", "lib/agent.js"]) assert.doesNotMatch(read(f), /forest/i, f);
  assert.match(read("robots.txt"), /^Disallow: \/admin$/m);
  assert.match(read("supabase/migrations/20261222000002_private_page.sql"), /drop function if exists public\.forest_access\(\)/);
});

test("the call list's buffer: under five days of new leads, the page warns", () => {
  // no list yet: the panel says where the buffer will show, and nothing warns
  const none = adminView(ROWS, { now: NOW });
  assert.equal(none.calling, null);
  assert.ok(!none.alerts.some((a) => /call list/.test(a.say)));
  const low = adminView({ ...ROWS, list: { leads: 1200 } }, { now: NOW });
  assert.equal(low.calling.bufferDays, 4);
  const warn = low.alerts.find((a) => /call list/.test(a.say));
  assert.equal(warn.say, "The call list holds 4 days of new leads. The nightly refill adds 300.");
  assert.equal(warn.client, null);
  const page = adminPage(low);
  assert.match(page, /4 days of new leads on the list\./);
  assert.match(page, /<li class="hq-alert"><p>The call list holds 4 days of new leads\. The nightly refill adds 300\.<\/p><\/li>/);
  // with a list, Start calling opens the calls room, and the day's calls are counted from its log
  assert.match(page, /<a class="ow-action" href="#caller" data-start-calling>Start calling<\/a>/);
  assert.deepEqual({ ...low.calling, bufferDays: undefined }, { dials: 0, pickups: 0, conversations: 0, meets: 0, bufferDays: undefined, ready: true });
  const called = adminView({ ...ROWS, list: { leads: 1200, attempts: [
    { at: "2026-12-04T15:00:00Z", outcome: "no_answer", picked_up: false }, { at: "2026-12-04T15:05:00Z", outcome: "meet_booked", picked_up: true, step: 8 },
    { at: "2026-12-04T15:09:00Z", outcome: "not_interested", picked_up: true, step: 0 }, { at: "2026-12-03T15:00:00Z", outcome: "meet_booked", picked_up: true } ] } }, { now: NOW });
  assert.deepEqual([called.calling.dials, called.calling.pickups, called.calling.conversations, called.calling.meets], [3, 2, 1, 1]);
  const full = adminView({ ...ROWS, list: { leads: 3000 } }, { now: NOW });
  assert.equal(full.calling.bufferDays, 10);
  assert.ok(!full.alerts.some((a) => /call list/.test(a.say)));
});
