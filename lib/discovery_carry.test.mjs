// The demo's answers, carried to the client (lib/discovery_carry.js; docs/build/FDE.md, "Ready on day one"): saved on
// the Meet as a "demo_done" event, matched at card-saved time to the business the pay link names, written for the client
// as "demo_carried", and read by the owner app, where Yours proposes lists from them. Every business, answer and row here
// is invented. Runs on fakes: no Stripe, no database, no email leaves.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { CARRIED, CARRY_DAYS, carryDiscovery, demoFor } from "./discovery_carry.js";
import { provisionSelfServe } from "./provision.js";
import { supabaseStore } from "./agent_store.js";
import { answersOf, payLink } from "./demo.js";
import { businessFromSlug, checkoutParams } from "./checkout.js";
import { ENV, fakeDb, fakeResend, paidSession } from "./checkout_fakes.mjs";
import { proposeLists } from "./own_propose.js";

const NOW = new Date("2026-12-14T16:00:00Z");
const DAY = 86400000;
const ANSWERS = answersOf({ tool: "Fresho", gaps: "I chase late payments by phone every Friday.", wish: "Tell me when someone stops ordering their usual." });
const demo = (business, daysAgo, answers = ANSWERS, meet = `meet-${business}`) => ({ kind: "demo_done", note: null, payload: { business, city: "Dallas", meet, answers },
  occurred_at: new Date(NOW.getTime() - daysAgo * DAY).toISOString() });

test("the demo for the pay link's business: the newest in the last 30 days, the same words whatever the capitals", () => {
  const events = [demo("Trinity Produce Co.", 9, ANSWERS, "old"), demo("TRINITY PRODUCE CO", 2, ANSWERS, "new"), demo("Trinity Produce Company", 1), demo("Other Foods", 0)];
  assert.equal(demoFor(events, "Trinity Produce Co", NOW).payload.meet, "new");
  assert.equal(demoFor(events, "Nobody Foods", NOW), null);
  assert.equal(demoFor([demo("Trinity Produce Co", CARRY_DAYS + 1)], "Trinity Produce Co", NOW), null, "older than 30 days");
  assert.equal(demoFor([demo("Trinity Produce Co", 1, [{ question: "Not one of ours", answer: "x" }])], "Trinity Produce Co", NOW), null, "only the demo's own questions");
  assert.equal(demoFor(events, "", NOW), null);
  // the business the link carries is the one the presenter typed, as its slug turns back into words
  const link = payLink({ business: "Trinity Produce Co." });
  assert.equal(link, "https://hubricon.com/pay/trinity-produce-co");
  assert.equal(demoFor(events, businessFromSlug("trinity-produce-co"), NOW).payload.meet, "new");
  assert.equal(checkoutParams({ base: "https://www.hubricon.com", route: "tree", prospect: { business: "Trinity Produce Co" } }).metadata.hubricon_business, "Trinity Produce Co");
});

const session = (business) => paidSession({ metadata: { hubricon_plan: "self_serve", hubricon_platform: "any", hubricon_route: "tree", ...(business ? { hubricon_business: business } : {}) } });

test("a card saved on the pay link carries that business's demo answers to the new client, once", async () => {
  const db = fakeDb({ funnel_events: [demo("Trinity Produce Co", 0), demo("Other Foods", 0, answersOf({ gaps: "MARKER-OTHER" }))] });
  const mail = fakeResend();
  const out = await provisionSelfServe({ db, session: session("Trinity Produce Co"), env: ENV, now: NOW, welcome: true, fetchImpl: mail.fetchImpl });
  assert.equal(out.ok, true);
  assert.equal(out.discovery, true);
  const carried = db.store.funnel_events.filter((e) => e.kind === CARRIED);
  assert.equal(carried.length, 1);
  assert.equal(carried[0].client_id, out.clientId);
  assert.deepEqual(carried[0].payload, { meet: "meet-Trinity Produce Co", business: "Trinity Produce Co", answers: ANSWERS });
  assert.ok(!JSON.stringify(carried).includes("MARKER-OTHER"), "another business's answers never travel");
  // the card-saved page asks again (and the webhook may retry): nothing new is carried
  const again = await provisionSelfServe({ db, session: session("Trinity Produce Co"), env: ENV, now: NOW });
  assert.equal(again.discovery, false);
  assert.equal(db.store.funnel_events.filter((e) => e.kind === CARRIED).length, 1);
  // the owner app reads them back for this client, and Yours proposes from them
  const heard = await supabaseStore(db).discovery(out.clientId);
  assert.deepEqual(heard, ANSWERS);
  const rows = ["2026-10-01", "2026-10-08", "2026-10-15", "2026-10-22", "2026-10-29", "2026-11-05"].map((when, i) => ({ who: "Joe's Grill", when, what: "Fryer oil, 35 lb jug", code: "FRY35", cents: 4500, line: i + 1, invoice: `i${i}` }));
  const ps = proposeLists({ inputs: { rows }, asOf: "2026-12-01", discovery: heard });
  assert.equal(ps[0].key, "p:late", "what they said they still do by hand leads");
  assert.match(ps[0].why, /^On the call you said you still do this by hand: “I chase late payments by phone every Friday\.”/);
});

test("nothing is carried when the link named no business, or no demo was for it, and a read that fails never stops the setup", async () => {
  const none = fakeDb({ funnel_events: [demo("Trinity Produce Co", 0)] });
  const a = await provisionSelfServe({ db: none, session: session(null), env: ENV, now: NOW });
  assert.deepEqual([a.ok, a.discovery], [true, false]);
  const other = await provisionSelfServe({ db: fakeDb({ funnel_events: [demo("Trinity Produce Co", 0)] }), session: session("Lone Star Produce"), env: ENV, now: NOW });
  assert.deepEqual([other.ok, other.discovery], [true, false]);
  const broken = fakeDb({ funnel_events: [demo("Trinity Produce Co", 0)] });
  broken.fail["funnel_events.select"] = "the connection dropped";
  const b = await provisionSelfServe({ db: broken, session: session("Trinity Produce Co"), env: ENV, now: NOW });
  assert.deepEqual([b.ok, b.discovery], [true, false], "the client is still set up");
  assert.deepEqual(await carryDiscovery({ db: broken, clientId: "x", session: session("Trinity Produce Co"), now: NOW }), { carried: false, why: "the connection dropped" });
  // a setup row is never written for it: a client with no file stays out of the agent's hourly pass
  assert.ok(!(none.store.hubris_inputs ?? []).length);
});
