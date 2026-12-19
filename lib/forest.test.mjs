// The Forest (docs/history/SPEC.md section 12, task 8a): its figures from rows, its door, its page.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { forestView, isSlipping, monthOf, activityLine, FEE_CENTS, FIRST_PROVEN_CENTS, MONTH_DAYS } from "./forest.js";
import { forestPage, viewingStrip, FOREST_ROOMS } from "./forest_page.js";
import { handleForest } from "./forest_route.js";
import { drawForest, drawStage } from "./tree.js";
import { memoryStore } from "./agent_store.js";
import { BUILT } from "./own_proof.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
// a fixed day: 4 December 2026, 10:00 in Texas
const NOW = new Date("2026-12-04T16:00:00Z");
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333", D = "44444444-4444-4444-8444-444444444444", E = "55555555-5555-4555-8555-555555555555";
const call = (client_id, state, cents, at) => ({ client_id, state, credited_cents: cents, issued_at: at, updated_at: at, measured: { at } });

// An invented business: five clients, one of them gone, at every stage
const ROWS = {
  clients: [
    { id: A, company_name: "Henderson Supply", created_at: "2026-09-01T00:00:00Z", status: "active", stripe_customer_id: "cus_a" },
    { id: B, company_name: "Knox Street Café", created_at: "2026-11-20T00:00:00Z", status: "active", stripe_customer_id: "cus_b" },
    { id: C, company_name: "Cedar Creek", created_at: "2026-10-01T00:00:00Z", status: "active", stripe_customer_id: "cus_c" },
    { id: D, company_name: "Lone Star Paper", created_at: "2026-10-15T00:00:00Z", status: "active", stripe_customer_id: "cus_d" },
    { id: E, company_name: "Gone Goods", created_at: "2026-08-01T00:00:00Z", status: "churned", stripe_customer_id: "cus_e" },
  ],
  calls: [
    call(A, "landed", 300_000, "2026-11-10T15:00:00Z"),          // last month
    call(A, "landed", 457_600, "2026-12-02T15:00:00Z"),          // this month
    call(B, "landed", 20_000, "2026-12-01T15:00:00Z"),           // a sapling: $200 lifetime
    call(C, "landed", 150_000, "2026-11-01T15:00:00Z"),
    call(C, "landed", 81_200, "2026-12-03T15:00:00Z"),
    call(C, "missed", 0, "2026-11-25T15:00:00Z"),
    call(C, "missed", 0, "2026-11-28T15:00:00Z"),               // last three graded: landed, missed, missed
    call(D, "landed", 120_000, "2026-11-05T15:00:00Z"),
    call(E, "landed", 999_900, "2026-12-01T15:00:00Z"),          // churned: still counted in the month's proof
    // graded at 11pm on 30 November in Texas, which is already 1 December in UTC: November's
    call(A, "landed", 5_000, "2026-12-01T05:00:00Z"),
  ],
  invoices: [
    { client_id: A, status: "paid", amount_due: 1000, issued_at: "2026-12-01T15:00:00Z" },
    { client_id: C, status: "open", amount_due: 1000, issued_at: "2026-12-03T15:00:00Z" },
    { client_id: D, status: "void", amount_due: 1000, issued_at: "2026-12-02T15:00:00Z" },
    { client_id: A, status: "paid", amount_due: 1000, issued_at: "2026-11-01T15:00:00Z" },
  ],
  events: [
    { id: 1, kind: "meet_booked", prospect_id: "p1", occurred_at: "2026-12-01T15:00:00Z" },
    { id: 2, kind: "meet_booked", prospect_id: "p2", occurred_at: "2026-12-02T15:00:00Z" },
    { id: 3, kind: "demo_done", prospect_id: "p2", occurred_at: "2026-12-03T15:00:00Z" },
    { id: 4, kind: "meet_booked", prospect_id: "p0", occurred_at: "2026-10-01T15:00:00Z" },   // too old
    { id: 5, kind: "self_serve_paused", client_id: D, payload: { resumes_at: "2026-12-20T00:00:00Z" }, occurred_at: "2026-11-20T15:00:00Z" },
    { id: 6, kind: "ordering_fallback", client_id: A, occurred_at: "2026-12-03T15:00:00Z" },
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
    { client_id: A, at: "2026-12-04T15:00:00Z", what: "graded", detail: { state: "landed", credited_cents: 457_600 } },
    { client_id: B, at: "2026-12-04T14:00:00Z", what: "broken", detail: { error: "x" } },
  ],
  cash: 1_240_000,
};

test("the north star: this month's proven dollars beside what was billed, in Hagen's month", () => {
  const v = forestView(ROWS, { now: NOW });
  assert.equal(v.month, "December");
  assert.equal(v.provenCents, 457_600 + 20_000 + 81_200 + 999_900);
  assert.equal(v.proven, "$15,587");
  // issued this month and neither a draft nor void
  assert.equal(v.billed, "$2,000");
  assert.equal(v.cash, "$12,400");
  assert.equal(forestView({ ...ROWS, cash: null }, { now: NOW }).cash, null);
  assert.equal(monthOf("2026-12-01T05:00:00Z"), "2026-11");
});

test("every client a tree, oldest first; a sapling, a slipping one, a paused one; a churned client gone", () => {
  const v = forestView(ROWS, { now: NOW });
  assert.deepEqual(v.trees.map((t) => t.name), ["Henderson Supply", "Cedar Creek", "Lone Star Paper", "Knox Street Café"]);
  const t = Object.fromEntries(v.trees.map((x) => [x.name, x]));
  assert.equal(t["Henderson Supply"].proven, "$4,576");
  assert.equal(t["Knox Street Café"].sapling, true);
  assert.equal(t["Henderson Supply"].sapling, false);
  assert.equal(t["Cedar Creek"].slipping, true);
  assert.equal(t["Lone Star Paper"].paused, true);
  assert.equal(t["Lone Star Paper"].proven, "$0");
  // a pause that has run out is over
  assert.equal(forestView(ROWS, { now: new Date("2026-12-21T00:00:00Z") }).trees.find((x) => x.id === D).paused, false);
});

test("the pipeline: booked, demoed, signed (the first $1,000 paid at signing, 2026-12-06), first $1,000 proven, paying", () => {
  const v = forestView(ROWS, { now: NOW });
  assert.deepEqual(Object.fromEntries(v.pipeline.map((s) => [s.key, s.count])), { booked: 1, demoed: 1, card: 1, first: 2, paying: 1 });
  assert.deepEqual(v.pipeline.map((s) => s.label), ["Booked", "Demoed", "Signed", "First $1,000", "Paying"]);
  assert.equal(FIRST_PROVEN_CENTS, 100_000);
  // the fee and the days the demo says aloud are the offer's (data/offer.json, held to the checkout by build-pages)
  const offer = JSON.parse(readFileSync(new URL("../data/offer.json", import.meta.url), "utf8"));
  assert.equal(FEE_CENTS, offer.monthly_fee_usd * 100);
  assert.equal(MONTH_DAYS, offer.month_days);
});

test("slipping: two of the last three graded calls in sixty days missed", () => {
  const c = (state, day) => call(A, state, 0, `2026-12-0${day}T12:00:00Z`);
  assert.equal(isSlipping([c("missed", 1), c("missed", 2), c("landed", 3)], NOW), true);
  assert.equal(isSlipping([c("missed", 1), c("landed", 2), c("landed", 3)], NOW), false);
  // a missed call older than the window does not count
  assert.equal(isSlipping([call(A, "missed", 0, "2026-09-01T00:00:00Z"), c("missed", 2), c("landed", 3)], NOW), false);
  // a kept list's month that counted nothing is not a missed call (lib/own_proof.js BUILT): nothing was sent
  const list = (state, day) => ({ ...c(state, day), kind: BUILT });
  assert.equal(isSlipping([list("missed", 1), list("missed", 2), c("landed", 3)], NOW), false);
  assert.equal(isSlipping([c("missed", 1), c("missed", 2), list("landed", 3), list("landed", 4)], NOW), true);
  const v = forestView(ROWS, { now: NOW });
  assert.deepEqual(v.slipping.map((s) => s.name), ["Cedar Creek"]);
});

test("alerts, worst first, each with its client and the button to the fix", () => {
  const v = forestView(ROWS, { now: NOW });
  assert.deepEqual(v.alerts.map((a) => a.say), [
    "Knox Street Café's last file didn't go through.",
    "Henderson Supply's buyers used the ordering fallback once this week.",
    "Cedar Creek missed two of its last three calls.",
    "Knox Street Café's invoice export is 14 days old.",
  ]);
  for (const a of v.alerts) assert.ok(a.client && a.fix);
  assert.equal(v.healthy, false);
  assert.equal(v.health, "One client's last file didn't go through. One client is slipping.");
});

test("the five-second answer when all is well, and before the first client", () => {
  const calm = forestView({ clients: ROWS.clients.slice(0, 1), calls: ROWS.calls.filter((c) => c.client_id === A) }, { now: NOW });
  assert.equal(calm.health, "Every client is healthy today.");
  assert.equal(calm.healthy, true);
  const empty = forestView({}, { now: NOW });
  assert.equal(empty.health, "The first tree is planted when the first card is saved.");
  assert.equal(empty.proven, "$0");
  assert.deepEqual(empty.trees, []);
});

test("the activity tail: newest first, in words", () => {
  const v = forestView(ROWS, { now: NOW });
  assert.deepEqual(v.activity.map((a) => `${a.name}: ${a.line}`), ["Henderson Supply: A call landed: $4,576 proven.", "Knox Street Café: A file didn't go through."]);
  assert.equal(activityLine({ what: "found", detail: { finds: 3, worth_high_cents: 120_000 } }), "Found 3 things worth up to $1,200.");
  assert.equal(activityLine({ what: "read", detail: { invoice_lines: 1204 } }), "Read 1,204 invoice lines.");
  // the owner's own LLM (task 13): the key made and turned off, never the key itself
  assert.equal(activityLine({ what: "mcp_key", detail: {} }), "The owner made a key for their LLM.");
  assert.equal(activityLine({ what: "mcp_off", detail: { keys: 1 } }), "The owner turned their LLM's key off.");
});

// ── the door ──
const env = { SUPABASE_URL: "https://x", SUPABASE_SERVICE_ROLE_KEY: "k" };
const req = (query = "", { token = "t", method = "GET" } = {}) => new Request(`https://www.hubricon.com/api/forest${query}`, { method, headers: token ? { authorization: `Bearer ${token}` } : {} });
const deps = (gate, extra = {}) => ({ env, access: async () => gate, rows: async () => ROWS, makeStore: () => memoryStore({ clients: { [A]: { contact: { business: "Henderson Supply", name: "Mike", email: "m@x" } } } }), now: () => NOW, ...extra });

test("the door: a founder with two-factor sees the Forest; nobody else sees any of it", async () => {
  const ok = await handleForest(req(), deps("ok"));
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).view.proven, "$15,587");
  // a client's own owner, or any other account: refused, and nothing is read
  let read = false;
  const none = await handleForest(req(), deps("none", { rows: async () => { read = true; return ROWS; } }));
  assert.equal(none.status, 403);
  assert.deepEqual(await none.json(), { say: "This page is Hagen's." });
  assert.equal(read, false);
  // Hagen without his second factor: asked for the code, and nothing is read
  const half = await handleForest(req(), deps("second_factor", { rows: async () => { read = true; return ROWS; } }));
  assert.equal(half.status, 401);
  assert.equal((await half.json()).need, "code");
  assert.equal(read, false);
  assert.equal((await handleForest(req("", { token: null }), deps("ok"))).status, 401);
  assert.equal((await (await handleForest(req(), deps("expired"))).json()).need, "signin");
  // the gate could not be asked (its migration not applied yet): closed, not open
  assert.equal((await handleForest(req(), deps(null))).status, 503);
  assert.equal((await handleForest(req(), { ...deps("ok"), env: {} })).status, 503);
  assert.equal((await handleForest(req("", { method: "POST" }), deps("ok"))).status, 405);
});

test("a tree opens that client's own screens, read-only, and only a real client", async () => {
  const res = await handleForest(req(`?client=${A}`), deps("ok"));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body.viewing, { client: A, business: "Henderson Supply" });
  assert.equal(body.view.business, "Henderson Supply");
  assert.equal((await handleForest(req(`?client=${B}`), deps("ok"))).status, 404);
  assert.equal((await handleForest(req("?client=../../etc"), deps("ok"))).status, 404);
  assert.equal((await handleForest(req(`?client=${A}`), deps("none"))).status, 403);
});

test("the database decides: founders table, two-factor, and only signed-in users may ask", () => {
  const sql = read("supabase/migrations/20261204000003_founders.sql");
  assert.match(sql, /create table if not exists public\.founders/);
  assert.match(sql, /alter table public\.founders enable row level security/);
  assert.doesNotMatch(sql, /create policy/i, "no policy: only the service role and the function read it");
  assert.match(sql, /security definer/);
  assert.match(sql, /auth\.jwt\(\) ->> 'aal'/);
  assert.match(sql, /'aal2'/);
  assert.match(sql, /revoke all on function public\.forest_access\(\) from public, anon/);
  assert.match(sql, /grant execute on function public\.forest_access\(\) to authenticated/);
  const api = read("api/forest.js");
  assert.match(api, /rpc\("forest_access"\)/);
  assert.match(api, /Authorization: `Bearer \$\{token\}`/, "the gate is asked with the session's own token");
});

// ── the page ──
test("the page: the north star in the band, three figures, the forest, alerts, calls and the tail", () => {
  const v = forestView(ROWS, { now: NOW });
  const h = forestPage(v, { width: 1120 });
  assert.match(h, /<div class="hb-band fo-star"><p class="fo-proven"><span class="ow-money">\$15,587<\/span> proven for clients in December<\/p><p class="fo-billed">\$2,000 billed<\/p>/);
  for (const k of ["CASH", "PIPELINE", "SLIPPING", "ALERTS", "TODAY'S CALLS", "ACTIVITY"]) assert.ok(h.includes(`>${k}<`), k);
  assert.equal((h.match(/class="fo-tree"/g) ?? []).length, 4);
  assert.ok(h.includes(`href="#client=${A}"`));
  assert.equal((h.match(/class="fo-fix"/g) ?? []).length, 4, "every alert one tap from its fix");
  assert.match(h, /data-start-calling disabled>Start calling/);
  // the rail lists only the rooms built so far
  assert.deepEqual(FOREST_ROOMS.map((r) => r.key), ["forest", "money", "learning", "caller"]);
  assert.match(viewingStrip("Henderson Supply"), /Viewing as Henderson Supply.*Back to the Forest/);
  // no red and no green, ever (section 9.2)
  assert.doesNotMatch(h, /#(?:e5|d9|c0|ff0000|00ff00|16a34a|dc2626)|red|green/i);
});

test("the forest wraps in rows on a desktop and is one sideways row on a phone or past 60 trees", () => {
  const trees = (n) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, name: `Client ${i}`, proven: "$0", sapling: true }));
  assert.ok(drawForest(trees(12), { width: 760 }).height > 200, "rows wrap");
  const phone = drawForest(trees(12), { width: 360, phone: true });
  assert.ok(phone.width > 360 && phone.height < 200, "one row, wider than the phone");
  const many = drawForest(trees(61), { width: 1120 });
  assert.ok(many.height < 200, "past 60, one row");
  const page = forestPage({ ...forestView({}, { now: NOW }), trees: trees(61) }, { width: 1120 });
  assert.match(page, /data-forest-search/);
  for (let i = 0; i < 5; i++) assert.match(drawStage(i), /^<svg class="fo-stage"/);
});

test("the browser handles every control the page draws, and the app installs", () => {
  const v = forestView(ROWS, { now: NOW });
  const page = forestPage({ ...v, trees: Array.from({ length: 61 }, (_, i) => ({ id: `c${i}`, name: `C${i}`, proven: "$0" })) }, { width: 1120 }) + viewingStrip("X");
  const app = read("assets/forest-app.js");
  const all = [...new Set(page.match(/data-[a-z-]+(?=[\s>=])/g))];
  // with no call list yet, Start calling is drawn disabled, so it needs no handler
  assert.ok(all.includes("data-start-calling") && /data-start-calling disabled/.test(page));
  const controls = all.filter((c) => !["data-client", "data-state", "data-stage", "data-room", "data-alerts", "data-calling", "data-activity", "data-health", "data-start-calling"].includes(c));
  assert.ok(controls.length >= 2);
  for (const c of controls) assert.ok(app.includes(`[${c}]`) || app.includes(`"${c}"`), `assets/forest-app.js handles ${c}`);
  const html = read("forest.html");
  assert.ok(html.includes('rel="manifest" href="/forest.webmanifest"') && html.includes('src="/assets/forest-app.js"'));
  const m = JSON.parse(read("forest.webmanifest"));
  assert.equal(m.start_url, "/forest");
  assert.equal(m.display, "standalone");
  assert.match(app, /factors/, "two-factor in the browser");
  assert.match(app, /setInterval\(/, "live without a refresh");
  assert.match(app, /from "\/assets\/forest-session\.js";/, "the Forest's session, shared with the demo");
  assert.match(read("assets/forest-session.js"), /hubricon_forest_session/, "Hagen's session kept apart from any owner's");
});

test("its own address, and never crawled", () => {
  const v = JSON.parse(read("vercel.json"));
  const r = v.redirects.find((x) => x.has?.some((h) => h.type === "host" && h.value === "forest.hubricon.com"));
  assert.ok(r && r.source === "/" && r.destination === "/forest");
  assert.match(read("robots.txt"), /^Disallow: \/forest$/m);
});

test("the call list's buffer: under five days of new leads, the Forest warns (task 9a)", () => {
  // no list yet: the panel says where the buffer will show, and nothing warns
  const none = forestView(ROWS, { now: NOW });
  assert.equal(none.calling, null);
  assert.ok(!none.alerts.some((a) => /call list/.test(a.say)));
  const low = forestView({ ...ROWS, list: { leads: 1200 } }, { now: NOW });
  assert.equal(low.calling.bufferDays, 4);
  const warn = low.alerts.find((a) => /call list/.test(a.say));
  assert.equal(warn.say, "The call list holds 4 days of new leads. The nightly refill adds 300.");
  assert.equal(warn.client, null);
  const page = forestPage(low);
  assert.match(page, /4 days on the list\. Under five: build more\./);
  assert.match(page, /<li class="fo-alert"><p>The call list holds 4 days of new leads\. The nightly refill adds 300\.<\/p><\/li>/);
  // with a list, Start calling opens the caller (task 9b), and the day's calls are counted from its log
  assert.match(page, /<a class="btn" href="#caller" data-start-calling>Start calling<\/a>/);
  assert.deepEqual({ ...low.calling, bufferDays: undefined }, { dials: 0, pickups: 0, conversations: 0, meets: 0, bufferDays: undefined, ready: true });
  const called = forestView({ ...ROWS, list: { leads: 1200, attempts: [
    { at: "2026-12-04T15:00:00Z", outcome: "no_answer", picked_up: false }, { at: "2026-12-04T15:05:00Z", outcome: "meet_booked", picked_up: true, step: 8 },
    { at: "2026-12-04T15:09:00Z", outcome: "not_interested", picked_up: true, step: 0 }, { at: "2026-12-03T15:00:00Z", outcome: "meet_booked", picked_up: true } ] } }, { now: NOW });
  assert.deepEqual([called.calling.dials, called.calling.pickups, called.calling.conversations, called.calling.meets], [3, 2, 1, 1]);
  const full = forestView({ ...ROWS, list: { leads: 3000 } }, { now: NOW });
  assert.equal(full.calling.bufferDays, 10);
  assert.ok(!full.alerts.some((a) => /call list/.test(a.say)));
});
