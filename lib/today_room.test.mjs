// The private page's Today, Calls, practice, rehearsal and Argo's look at what is live: what each says from the rows, and
// what never leaves the server.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adminView } from "./admin.js";
import { adminPage } from "./admin_page.js";
import { handleAdmin } from "./admin_route.js";
import { liveCheck, releaseSaid, switchesOf } from "./argo_live.js";
import { probeProduct } from "./argo_probe.js";
import { callsRoom, callsView, rankPeople } from "./calls_room.js";
import { OBJECTIONS } from "./caller.js";
import { PEOPLE, afterPractice, practiceState, throwOne } from "./practice.js";
import { figuresFor } from "./demo.js";
import { EXAMPLE_ANSWERS, practiceFile, rehearseLink } from "./rehearse.js";
import { todayRoom, todayView } from "./today_room.js";
import { TRADES } from "./trades.js";

const NOW = new Date("2026-12-22T16:00:00Z");
const person = (id, name, week = {}, today = {}) => ({ id, name, numbers: 300, called: 0, talked: 0, booked: 0, ...today, week: { called: 0, talked: 0, booked: 0, ...week }, link: `https://x.example/team#${id}` });
const teams = (people, left = 9000) => ({ day: "2026-12-22", perDay: 300, left: left ? [{ state: "TX", name: "Texas", numbers: left }] : [], teams: [{ id: "t", name: "Dana's team", lead: "Dana Cole", people, numbers: people.length * 300 }] });
const today = (x = {}) => todayView({ view: adminView({}, { now: NOW }), ...x }, { now: NOW });
const called = (tv, x = {}) => callsView({ days: [{ day: "2026-12-22", dials: 12, pickups: 4, conversations: 2, meets: 0 }], recent: [{ lead_id: "l", rep_id: "a", at: "2026-12-22T15:00:00Z", outcome: "voicemail" }], leads: [{ id: "l", business: "Bluff Gear" }], reps: [{ id: "a", name: "Ana" }], ...x }, tv, { now: NOW });

test("Today says the one next thing, and each step is crossed off by what happened", () => {
  assert.equal(today().next.key, "team");
  assert.equal(today({ teams: teams([], 0) }).next.key, "people");
  assert.match(today({ teams: teams([], 0) }).next.say, /Add Dana Cole's people yourself/);
  const on = [person("a", "Ana")], none = { ...teams(on, 0) };
  none.teams[0].numbers = 0;
  assert.equal(today({ teams: none, calls: callsView({}, none, { now: NOW }) }).next.key, "lists");
  assert.equal(today({ teams: teams(on), calls: callsView({}, teams(on), { now: NOW }) }).next.key, "links");
  assert.equal(today({ teams: teams(on), calls: called(teams(on)) }).next.key, "booked");
  const coming = { coming: [{ id: "m", business: "Bluff Gear", at: "2026-12-23T16:00:00Z", by: "Ana" }], past: [] };
  assert.equal(today({ teams: teams(on), calls: called(teams(on)), demos: coming }).next.key, "held");
  assert.equal(today({ teams: teams(on), calls: called(teams(on)), demos: { coming: [], past: [{ state: "held", at: "2026-12-21T16:00:00Z" }] } }).next.key, "client");
  // a client who has paid ends the path; one with no call list still means the list is what is next
  const paid = todayView({ view: adminView({ clients: [{ id: "c", company_name: "X", status: "active", created_at: "2026-12-01T00:00:00Z" }], invoices: [{ client_id: "c", status: "paid", amount_due: 2500, issued_at: "2026-12-02T00:00:00Z" }] }, { now: NOW }) }, { now: NOW });
  assert.deepEqual([paid.next, paid.steps], [null, []]);
  assert.doesNotMatch(todayRoom(paid), /data-path/);
  const h = todayRoom(today());
  assert.match(h, /Next: add your first team\./);
  assert.equal((h.match(/class="ow-action"/g) ?? []).length, 1, "one button to press");
  assert.match(todayRoom(null), /Reading the day/);
});

test("Today's alerts: numbers running out for everyone who calls, a call back missed, a demo with nothing saved", () => {
  const on = [person("a", "Ana"), person("b", "Ben")], tv = teams(on, 700), says = (x) => today(x).alerts.map((a) => a.say);
  assert.deepEqual(says({ teams: tv, calls: callsView({}, tv, { now: NOW }) }), ["700 new numbers are left, about a day for 2 people."]);
  assert.deepEqual(says({ teams: teams(on, 9000), calls: callsView({}, teams(on, 9000), { now: NOW }) }), []);
  assert.deepEqual(says(), [], "with no team and no list there is nothing to run out of");
  const calls = called(teams(on), { callbacks: [{ business: "Pike", rep_id: "a", callback_at: "2026-12-22T15:00:00Z" }, { business: "Vela", callback_at: "2026-12-22T19:00:00Z" }] });
  assert.deepEqual(says({ teams: teams(on), calls, demos: { coming: [], past: [{ business: "Bluff Gear", state: null, at: "2026-12-21T16:00:00Z" }, { business: "Old", state: null, at: "2026-12-10T16:00:00Z" }] } }),
    ["One owner asked for a call back at a time that has passed.", "Bluff Gear's demo was due and nothing is saved from it."]);
});

test("Calls: who is doing best first, whose call each was, and what owners push back with", () => {
  const tv = teams([person("a", "Ana", { called: 90, talked: 9 }), person("b", "Ben", { called: 40, talked: 5, booked: 1 }), person("c", "Cal", { called: 90, talked: 12 })]);
  assert.deepEqual(rankPeople(tv).map((p) => p.name), ["Ben", "Cal", "Ana"]);
  const v = called(tv, { recent: [{ lead_id: "l", rep_id: "a", at: "2026-12-22T15:00:00Z", outcome: "voicemail", note: "<b>front desk</b>" }, { lead_id: "l", at: "2026-12-22T14:00:00Z", outcome: "meet_booked" }, { lead_id: "z", rep_id: "gone", at: "2026-12-22T13:00:00Z", outcome: "dnc" }],
    events: [{ kind: "call_logged", occurred_at: "2026-12-20T15:00:00Z", payload: { objections: ["a", "e"] } }, { kind: "call_logged", occurred_at: "2026-12-19T15:00:00Z", payload: { objections: ["e"] } }, { kind: "call_logged", occurred_at: "2026-10-01T15:00:00Z", payload: { objections: ["b"] } }] });
  assert.deepEqual(v.recent.map((r) => [r.who, r.business]), [["Ana", "Bluff Gear"], ["You", "Bluff Gear"], ["Someone who left", "A number"]]);
  assert.deepEqual(v.said.map((s) => [s.said, s.n]), [["How much is it?", 2], ["Send me some info.", 1]]);
  const h = callsRoom(v);
  assert.ok(!h.includes("<b>front desk</b>") && h.includes("&lt;b&gt;front desk"));
  assert.match(callsRoom(callsView()), /Nobody has called yet/);
});

test("Calls: the figures at the top are the rows added up, a number called twice is one call, and a call back keeps its story", () => {
  const people = [person("a", "Ana", { called: 5, talked: 2, booked: 1 }, { called: 2, talked: 1, booked: 1 })];
  const tv = { ...teams(people), days: [{ day: "2026-12-21", called: 3, talked: 1, booked: 0 }, { day: "2026-12-22", called: 2, talked: 1, booked: 1 }] };
  const mark = (rep_id, lead_id, at, outcome, picked_up = false) => ({ rep_id, lead_id, at, outcome, picked_up });
  const v = callsView({ days: [{ day: "2026-12-21", dials: 9, pickups: 9, conversations: 1, meets: 0 }, { day: "2026-12-22", dials: 9, pickups: 9, conversations: 9, meets: 9 }],
    others: [mark(null, "x", "2026-12-22T15:00:00Z", "no_answer"), mark(null, "x", "2026-12-22T15:01:00Z", "callback", true), mark("gone", "y", "2026-12-21T15:00:00Z", "no_answer")],
    reps: [{ id: "gone", name: "Bo" }], callbacks: [{ business: "Pike", rep_id: null, set_by: "gone", callback_at: "2027-01-26T16:00:00Z" }, { business: "Vela", rep_id: null, set_by: null, callback_at: "2026-12-22T19:00:00Z" }] }, tv, { now: NOW });
  assert.deepEqual([v.today, v.week], [{ day: "2026-12-22", dials: 3, talked: 2, conversations: 2, booked: 1 }, { dials: 7, talked: 3, conversations: 3, booked: 1 }]);
  const rows = [...v.people, ...v.others];
  assert.deepEqual(rows.map((r) => [r.name, r.called, r.week.called]), [["Ana", 2, 5], ["You", 1, 1], ["People who left", 0, 1]]);
  assert.equal(rows.reduce((n, r) => n + r.week.called, 0), v.week.dials);
  assert.deepEqual(v.callbacks.map((c) => [c.who, c.when]), [["Nobody yet: Bo left", "Tue, Jan 26, 10:00 AM"], ["You", "Tue 1:00 PM"]]);
  // his own call is not the team having its links
  const mine = callsView({ days: [{ day: "2026-12-22", dials: 1 }], recent: [{ lead_id: "x", at: "2026-12-22T15:00:00Z", outcome: "no_answer" }], others: [mark(null, "x", "2026-12-22T15:00:00Z", "no_answer")] }, teams([person("a", "Ana")]), { now: NOW });
  assert.equal(today({ teams: teams([person("a", "Ana")]), calls: mine }).next.key, "links");
});

test("a practice call: numbers nobody has, no way to dial, the flow as it stands, and the day counted as a real one", () => {
  for (const p of PEOPLE) {
    assert.match(p.phone, /^\(\d{3}\) 555-01\d\d$/);
    assert.ok(TRADES[p.trade], p.trade);
    for (const k of p.throws) assert.ok(OBJECTIONS.some((o) => o.key === k), k);
  }
  let s = practiceState();
  const h = adminPage(null, { room: "practice", practice: s });
  assert.doesNotMatch(h, /tel:|sms:|<svg class="qr/);
  assert.match(h, /Nobody is called and nothing is saved/);
  s = afterPractice(s, { outcome: "meet_booked", step: "demo" }); s = afterPractice(s, { outcome: "no_answer" });
  assert.deepEqual([s.today.dials, s.today.pickups, s.today.conversations, s.today.meets, s.lead.business], [2, 1, 1, 1, PEOPLE[2].business]);
  // what this owner is like first, then the rest, and never one already thrown while there is another
  const hit = [];
  for (let i = 0; i < OBJECTIONS.length; i++) hit.push(throwOne(s, hit, () => 0.99));
  assert.deepEqual(hit.slice(0, 3), PEOPLE[2].throws);
  assert.equal(new Set(hit).size, OBJECTIONS.length);
  assert.ok(throwOne(s, hit));
  assert.match(readFileSync(new URL("../assets/admin-app.js", import.meta.url), "utf8"), /if \(st\.practice\) \{\s+rooms\.practice = afterPractice[\s\S]{0,400}return;\s+\}/, "an outcome is never sent");
});

test("a rehearsal: its address carries who it is for, and its counts are the shape a real file leaves", () => {
  assert.equal(rehearseLink({ business: "A & B", first: "", trade: "metals", file: true }), "/demo?practice=1&for=A+%26+B&trade=metals&file=1");
  const f = figuresFor({ figures: practiceFile(NOW) });
  assert.equal(f.own, true);
  assert.ok(f.map.first < f.map.last && f.map.last < "2026-12-22");
  assert.deepEqual(Object.keys(EXAMPLE_ANSWERS).sort(), ["ai", "bend", "gaps", "tool", "toolMonthly", "wish"]);
});

test("Argo's check of what is live: right on the made-up business, and each part it breaks is named", () => {
  assert.deepEqual(probeProduct().filter((c) => !c.ok), []);
  const broke = (x) => probeProduct(x).filter((c) => !c.ok).map((c) => c.key);
  assert.ok(broke({ readInvoices: () => ({ rows: [] }) }).includes("invoices"));
  assert.ok(broke({ readBills: () => { throw new Error("x"); } }).includes("bills"));
  assert.ok(broke({ mapOf: () => { throw new Error("x"); } }).includes("map"));
  assert.deepEqual(broke({ book: { gone_quiet: { inputs: { nope: { required: true } } }, nope: { inputs: {} } } }), ["tools"]);
});

test("what is switched on is said as set or not set: no value of any setting is ever in it", async () => {
  const secret = "sk_test_SECRETVALUE", env = { SUPABASE_URL: "https://SECRETVALUE", SUPABASE_SERVICE_ROLE_KEY: "SECRETVALUE", STRIPE_TEST_SECRET_KEY: secret, STRIPE_CHECKOUT_PRICE_ID: "price_SECRETVALUE", CHECKOUT_TOKEN_SECRET: "SECRETVALUE", RESEND_API_KEY: "SECRETVALUE",
    VAPID_PUBLIC_KEY: "SECRETVALUE", VAPID_PRIVATE_KEY: "SECRETVALUE", HUBRIS_BUILDER: "on", ANTHROPIC_API_KEY: "SECRETVALUE", FOUNDER_EMAIL: "SECRETVALUE", VERCEL_GIT_COMMIT_SHA: "abcdef0123", VERCEL_GIT_COMMIT_MESSAGE: "Merge pull request #9 from x/y\n\nThe page says what to do next (#9)" };
  const states = (e) => switchesOf(e).map((s) => s.state).join(" ");
  assert.equal(states({}), "off off off off off off");
  assert.equal(states(env), "test test on on on off");
  assert.equal(states({ ...env, TEST_MODE: "off", STRIPE_SECRET_KEY: "made_up_value" }), "on on on on on off");
  const ask = (gate) => handleAdmin(new Request("https://www.hubricon.com/api/admin?check=1", { headers: { host: "www.hubricon.com" } }), { env, access: async () => gate, now: () => NOW, reach: { database: async () => {}, stripe: async () => { throw new Error("SECRETVALUE refused"); } } });
  for (const gate of ["signin", "none"]) assert.ok([401, 403].includes((await ask(gate)).status));
  const quiet = console.error; console.error = () => {};
  const body = await (await ask("ok")).text(); console.error = quiet;
  assert.ok(!body.includes("SECRETVALUE"));
  const { check } = JSON.parse(body);
  assert.deepEqual(check.release, { id: "abcdef0", what: "The page says what to do next" });
  assert.deepEqual(check.checks.slice(-2).map((c) => [c.key, c.ok]), [["database", true], ["stripe", false]]);
  assert.equal(releaseSaid(""), null);
  // the software an owner's own AI writes: on only with its tables there, and told plainly when they aren't
  const soft = async (software) => (await liveCheck({ probe: () => [], reach: { software } })).switches.find((s) => s.key === "software");
  assert.equal((await soft(async () => "on")).state, "on"); assert.match((await soft(async () => "no tables")).said, /^You switched it on, but the database has nowhere to keep it yet/); assert.equal((await soft(async () => "no tables")).state, "off"); assert.equal((await soft(async () => { throw new Error("x"); })).state, "off");
  assert.equal((await liveCheck({ probe: () => [] })).release.id, "local");
});
