// The Wiring (docs/history/SPEC.md section 10.7, task 7f), on Henderson Supply's made-up files: below
// ground, each source a root with a plate that says its health in one sentence, a stale one with a
// button to send the new file, a broken one with "Fix this", a grey tool with "Take this over" and its
// two sentences; the house rules edited in place; and YOUR PLAN, where a card is updated, a month paused
// or the plan cancelled in two clicks with the one exit question (section 5). Only the owner's own plan.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { readStatement } from "./bank.js";
import { handleArrival } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb, fakeStripe } from "./checkout_fakes.mjs";
import { NEVER_SAY, ownerView } from "./owner.js";
import { planView } from "./owner_wiring.js";
import { handleOwner } from "./owner_route.js";
import { ownerPage, planPanel } from "./owner_page.js";
import { drawWiring } from "./tree.js";

const { files, golden } = build();
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
const DAY = 86400000;
const setup = { ...JSON.parse(files[`${PREFIX}setup.json`]), business: "Henderson Supply", steps: { opened_at: T0.toISOString() } };
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const henderson = () => ({
  setup,
  invoices: { name: `${PREFIX}invoice-lines.csv`, rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, at: T0.toISOString() },
  bills: { name: `${PREFIX}supplier-bills.csv`, rows: importBills(files[`${PREFIX}supplier-bills.csv`]).rows, at: T0.toISOString() },
  statement: { name: `${PREFIX}bank-statement.csv`, rows: readStatement(files[`${PREFIX}bank-statement.csv`]).rows, at: T0.toISOString() },
});
globalThis.fetch = () => { throw new Error("nothing here may reach the network"); };
const text = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"');

async function read() {
  const store = memoryStore({ clients: { [A]: henderson() } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  return store;
}
const viewAt = async (store, now, log = null) => ownerView({ inputs: await store.inputs(A), calls: await store.calls(A), record: await store.record(A), log: log ?? await store.recent(A), owner: { name: "Dale" }, now });

test("each source is a root with its plate: live, stale with the new file to send, broken with Fix this", async () => {
  const store = await read();
  const live = (await viewAt(store, new Date(T0.getTime() + DAY))).wiring;
  const inv = live.roots.find((r) => r.key === "invoices");
  assert.equal(inv.name, "INVOICE EXPORT");
  assert.match(inv.said, /^Live\. Last file yesterday, [\d,]+ lines\.$/);
  assert.equal(inv.fix, null);
  const stale = (await viewAt(store, new Date(T0.getTime() + 12 * DAY))).wiring.roots.find((r) => r.key === "invoices");
  assert.equal(stale.health, "stale");
  assert.match(stale.said, /^Stale\. Last file 12 days ago/);
  assert.equal(stale.fix.label, "Send the new file");
  const at = new Date(T0.getTime() + DAY);
  const brokenLog = [...await store.recent(A), { client_id: A, at: at.toISOString(), trigger: "file", what: "broken", detail: {} }];
  const inputs = await store.inputs(A);
  inputs.received.invoices = at.toISOString();
  const broken = ownerView({ inputs, calls: await store.calls(A), record: await store.record(A), log: brokenLog, owner: {}, now: at }).wiring.roots.find((r) => r.key === "invoices");
  assert.equal(broken.health, "broken");
  assert.equal(broken.fix.label, "Fix this");
  const svg = drawWiring([{ key: "invoices", health: "stale" }, { key: "bills", health: "broken" }, { key: "tool:Fresho", health: "grey" }], { width: 900 });
  assert.equal(svg, drawWiring([{ key: "invoices", health: "stale" }, { key: "bills", health: "broken" }, { key: "tool:Fresho", health: "grey" }], { width: 900 }), "the same sources draw the same ground");
  assert.match(svg, /data-root="invoices" data-health="stale"><path [^>]*stroke-dasharray="7 5"/);
  assert.equal((svg.match(/data-root="bills" data-health="broken">(<path [^>]*\/>){4}<\/g>/g) ?? []).length, 1, "snapped: three strands to the break, and the end below it");
  assert.match(svg, /data-root="add" data-health="add"><path [^>]*stroke-dasharray="1.5 4"/);
});

test("Settings offers no tool to take over (the three rooms of 2026-12-12); one taken over keeps its plaque", async () => {
  const v = await viewAt(await read(), T0);
  // "Take this over" went with the three rooms: no grey root offered for it, and nothing on the page asks
  assert.ok(!v.wiring.roots.some((r) => r.takeOver || r.key === "tool:Fresho"), "no tool offered to take over");
  const page = ownerPage(v, { room: "wiring", width: 1120 });
  for (const gone of ["Save $499 a month", "Take this over", "Hubris could do it instead", "data-takeover"]) assert.ok(!page.includes(gone), gone);
  const dunwell = v.wiring.roots.find((r) => r.key === "tool:Dunwell");
  assert.match(dunwell.said, /^Taken over in [A-Z][a-z]{2} \d{4}\. Its \$79 a month stopped\.$/);
});

test("the page: one line each, the owner's AI, their files and how old, the rules in place, and the plan", async () => {
  const v = await viewAt(await read(), T0);
  const plan = planView({ client: { status: "live", stripe_subscription_id: "sub_1" }, sub: { status: "active", current_period_end: Date.parse("2027-01-12T12:00:00Z") / 1000 }, card: { brand: "visa", last4: "4242" } });
  const page = ownerPage(v, { room: "wiring", width: 1120, plan });
  // Settings opens from the company menu behind the person's initial since 2026-12-18, so it is marked there
  assert.ok(page.includes('class="ow-menu-i is-here" href="#wiring"'));
  assert.deepEqual([...page.matchAll(/<li class="st-row" data-(?:st="([a-z]+)"|(plan)|(alerts))/g)].map((m) => m[1] ?? m[2] ?? m[3]), ["ai", "files", "rules", "plan", "signin", "alerts"]);
  // the files Hubris reads, each a plate with how old it is, and one button to send another
  const files = v.wiring.roots.filter((r) => ["invoices", "bills", "bank"].includes(r.key));
  assert.equal(files.length, 3);
  assert.equal((page.match(/class="wr-plate"/g) ?? []).length, files.length);
  for (const r of files) assert.ok(page.includes(`<p class="wr-said">${r.said}</p>`), r.key);
  assert.ok(page.includes('<input type="file" accept=".csv,.txt,text/csv,text/plain" data-upload hidden><span>Send a file</span>'));
  // the rules, a line that opens in place, each number saved as it changes
  assert.match(page, /<details class="st-fold"><summary><span class="st-h"><span class="st-k">Your rules<\/span><span class="st-v">Four limits Hubris keeps\. It asks you before it goes past any of them\.<\/span><\/span><span class="ow-fold-go">Change<\/span><\/summary><form data-wiring-rules>/);
  for (const r of v.wiring.rules) assert.ok(page.includes(`name="${r.key}" value="${r.n}"`));
  assert.ok(page.includes(">Visa ending 4242<") && page.includes("Next charge Jan 12, 2027."));
  assert.ok(page.includes(">Update card<") && page.includes(">Pause for a month<") && page.includes(">Cancel<"));
  assert.ok(page.includes("<form class=\"wr-exit\" data-plan-exit hidden><label for=\"exit-why\">What didn't work for you?</label>"), "the second click, and the one question");
  assert.doesNotMatch(text(page), NEVER_SAY, text(page).match(NEVER_SAY)?.[0]);
  assert.doesNotMatch(text(page), /!/);
  // before the plan is read, the panel says it is reading, never blank
  assert.match(ownerPage(v, { room: "wiring" }), /data-plan><p class="ow-tag">YOUR PLAN<\/p><p class="ow-note">Reading your plan\.<\/p>/);
});

test("the plan says where it stands: waiting for the first $1,000, live, paused, ending, ended", () => {
  const v = (client, sub = null) => planView({ client, sub, card: null });
  const waiting = v({ status: "pending" });
  assert.equal(waiting.next, "After your first month, charged only for a month that's brought you $1,000 in sales or savings.");
  assert.deepEqual(waiting.can, { card: true, pause: false, cancel: true }, "nothing is charged yet, so there is nothing to pause");
  const paused = v({ status: "live", stripe_subscription_id: "s" }, { status: "active", pause_collection: { behavior: "void", resumes_at: Date.parse("2027-01-04T00:00:00Z") / 1000 } });
  assert.equal(paused.next, "Paused until Jan 4, 2027.");
  assert.equal(paused.can.pause, false);
  const ending = v({ status: "live", stripe_subscription_id: "s" }, { status: "active", cancel_at_period_end: true, current_period_end: Date.parse("2027-01-12T00:00:00Z") / 1000 });
  assert.equal(ending.next, "Ends Jan 12, 2027. Nothing more is charged.");
  assert.equal(ending.can.cancel, false);
  assert.equal(v({ status: "churned" }).state, "ended");
  assert.match(planPanel(null), /No card on file for this business yet/);
});

// ── the route ──
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service", SITE_URL: "https://www.hubricon.com" };
const db = (status = "live", sub = "sub_live1") => fakeDb({
  clients: [
    { id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson", plan: "self_serve", status, stripe_customer_id: "cus_a", stripe_subscription_id: sub },
    { id: B, company_name: "Other Foods", contact_name: "Pat", plan: "self_serve", status: "pending", stripe_customer_id: "cus_b", stripe_subscription_id: null },
  ],
  client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }],
  funnel_events: [],
}, { sessions: { "tok-a": { id: "ua" }, "tok-b": { id: "ub" } } });
const call = (deps, token, method, body, q = "") => handleOwner(new Request(`https://www.hubricon.com/api/owner${q}`, {
  method, headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined,
}), deps);

test("the route: the plan is read, a card page opened, a month paused, and a cancel keeps the exit answer", async () => {
  const store = await read();
  const stripe = fakeStripe();
  const d = db();
  const deps = { env: ENV, db: d, makeStore: () => store, makeStripe: () => stripe, now: () => T0 };
  const got = await (await call(deps, "tok-a", "GET", null, "?plan=1")).json();
  assert.equal(got.plan.state, "live");
  assert.equal(got.plan.fee, "$1,000 a month");
  const card = await (await call(deps, "tok-a", "POST", { plan: { do: "card" } })).json();
  assert.match(card.url, /^https:\/\/billing\.stripe\.test\//);
  const portal = stripe.calls.find((c) => c[0] === "portal.create")[1];
  assert.equal(portal.customer, "cus_a", "this owner's own customer, never another's");
  assert.equal(portal.flow_data.type, "payment_method_update");
  assert.equal(portal.return_url, "https://www.hubricon.com/app#wiring");
  const paused = await call(deps, "tok-a", "POST", { plan: { do: "pause" } });
  assert.equal(paused.status, 200);
  const upd = stripe.calls.find((c) => c[0] === "subscriptions.update");
  assert.equal(upd[1], "sub_live1");
  assert.equal(upd[2].pause_collection.behavior, "void");
  assert.equal(upd[2].pause_collection.resumes_at, Math.floor(T0.getTime() / 1000) + 30 * 86400);
  const cancelled = await (await call(deps, "tok-a", "POST", { plan: { do: "cancel", why: "Too busy in the slow season." } })).json();
  assert.match(cancelled.said, /^Cancelled\. Nothing more is charged/);
  assert.ok(stripe.calls.some((c) => c[0] === "subscriptions.update" && c[2].cancel_at_period_end === true));
  const exit = d.store.funnel_events.find((e) => e.kind === "exit_answer");
  assert.equal(exit.client_id, A);
  assert.equal(exit.payload.why, "Too busy in the slow season.");
});

test("the route: before go-live there is nothing to pause, and a cancel removes the saved card; Take this over is no longer asked", async () => {
  const store = await read();
  store.inputsOf[B] = henderson();
  const stripe = fakeStripe({ cards: ["pm_b1"] });
  const d = db();
  const deps = { env: ENV, db: d, makeStore: () => store, makeStripe: () => stripe, now: () => T0 };
  assert.equal((await call(deps, "tok-b", "POST", { plan: { do: "pause" } })).status, 409);
  const out = await (await call(deps, "tok-b", "POST", { plan: { do: "cancel", why: "" } })).json();
  // the founder, 2026-12-12: a cancel charges nothing more, a month not yet decided included, and refunds nothing
  assert.equal(out.said, "Cancelled. Nothing more is charged. The saved card is removed. What Hubris built, and the proof of it, are yours " +
    "to download, today and after.");
  assert.equal(d.store.clients.find((c) => c.id === B).status, "churned");
  assert.equal(d.store.clients.find((c) => c.id === A).status, "live", "the other business is untouched");
  assert.ok(d.store.funnel_events.some((e) => e.kind === "exit_answer" && e.client_id === B), "an empty answer is kept too");
  // "Take this over" went with the three rooms (2026-12-12): asked anyway, it is not here, and nothing is kept
  const take = await call(deps, "tok-a", "POST", { takeover: "Fresho" });
  assert.equal(take.status, 400);
  assert.equal((await take.json()).say, "Not here.");
  assert.ok(!store.logs.some((l) => l.what === "takeover_asked"));
  // with no Stripe the plan says so in plain words and changes nothing
  const none = await (await call({ ...deps, makeStripe: null }, "tok-a", "GET", null, "?plan=1")).json();
  assert.equal(none.plan, null);
  assert.match(none.say, /Nothing changed/);
});
