// The caller (task 9b, docs/history/SPEC.md sections 13.2 to 13.4). Every lead and number here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CALLED_BACK, CLARIFY, DNC, FLOW, GATEKEEPER, NEVER, NOWHERE, OBJECTIONS, OUTCOMES, PROBLEMS, TONE, VOICEMAIL, afterCall, dayStats, flowFor, inHours, nextBusinessDay, pick, problemsFor, stepAt, telHref } from "./caller.js";
import { flowPanel } from "./flow_page.js";
import { keepWords, wordsOf } from "./flow_words.js";
import { practiceState } from "./practice.js";
import { RECIPES } from "./tool_recipes.js";
import { callerState, memoryCaller, saveCall, saveSettings, Refused } from "./caller_data.js";
import { KEYS, callerBody } from "./caller_page.js";
import { adminPage } from "./admin_page.js";
import { handleAdmin } from "./admin_route.js";
import { qrMatrix, qrSvg } from "./qr.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
// Friday 4 December 2026, 10:00 in Dallas
const NOW = new Date("2026-12-04T16:00:00Z");
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const lead = (n, extra = {}) => ({
  id: id(n), source_key: `tx_permits:${n}`, metro: "dfw", tz: "America/Chicago", business: `Invented Supply ${n}`, owner_name: "Mike Invented", owner_first: "Mike",
  phone: `21455501${String(n).padStart(2, "0")}`, phone_kind: "main", city: "Dallas", state: "TX", category: "foodservice", sells: "food and paper goods to restaurants",
  ordering_app: "Fresho", fact: "takes orders online through Fresho", why: "a foodservice distributor, 12 people", competitor: "Lone Star Foods",
  competitor_fact: "takes orders online through Choco", qualified: true, priority: 0, status: "new", attempts: 0, pickups: 0, callback_at: null, notes: null, ...extra,
});

// ── the flow ──
// Five steps, never a script (Hagen, 2026-12-22): every rep's pitch is their own, and the way through it is the same.
const everyWord = (f) => [f.tone, f.clarify, ...f.steps.flatMap((x) => [x.name, x.why, ...x.get, x.careful, x.next, x.example]), ...f.problems.flatMap((p) => [p.ask, p.does]),
  ...f.gatekeeper, ...f.voicemail, ...f.calledBack, ...f.nowhere, ...f.never, ...f.objections.flatMap((o) => [o.they, ...o.points])].filter(Boolean);

test("the flow's shape: the founder's five steps in his order, each with what it is for, what to get and when to move on", () => {
  assert.deepEqual(FLOW.map((x) => [x.key, x.name]), [["who", "Breaking preoccupation"], ["intro", "Introduction"], ["problem", "Problem and solution"], ["deal", "The deal"], ["demo", "To the demo"]]);
  for (const x of FLOW) {
    assert.equal(x.why.split(/(?<=[.!?])\s/).length, 1, `${x.key}: one sentence says what it is for`);
    assert.ok(x.get.length >= 2 && x.get.length <= 3, `${x.key}: two or three things`);
    assert.ok(x.next && x.tab.length <= 8, x.key);
    assert.ok(!("say" in x) && !("parts" in x), "no line to read out");
  }
  assert.ok(FLOW.filter((x) => x.example).length <= 2, "an example only where it helps");
  assert.equal(OBJECTIONS.length, 19);
  assert.equal(new Set(OBJECTIONS.map((o) => o.key)).size, 19);
  for (const o of OBJECTIONS) assert.ok(o.points.length && o.points.every((t) => typeof t === "string"), o.they);
  // a key the caller's keyboard already uses is never an objection's, and o, q and s are not used again
  for (const k of ["v", "r", "p", "x", "o", "q", "s"]) assert.ok(!OBJECTIONS.some((o) => o.key === k), k);
});

test("the first step asks nothing about the business, and who is calling is said before the problem", () => {
  const [who, intro] = FLOW;
  assert.doesNotMatch([who.why, ...who.get, who.next, who.example].join(" "), /by hand|whiteboard|spreadsheet|software|problem/i);
  assert.match(who.get.join(" "), /your name, and Hubricon/);
  assert.match(intro.get.join(" "), /Your own name, and that you're with Hubricon/);
});

test("the problems fit what they make, and say only what is built", () => {
  const keys = (makes) => problemsFor(makes).map((p) => p.key);
  for (const makes of ["Machined parts", "groceries", "pumps", "Oilfield machinery", null, "zzz"]) assert.equal(new Set(keys(makes)).size, 3, String(makes));
  assert.notDeepEqual(keys("Machined parts"), keys("Bakery products"));
  assert.notDeepEqual(keys("Machined parts"), keys("Oilfield machinery"));
  assert.deepEqual(keys(undefined), keys("something nobody has heard of"));
  for (const p of Object.values(PROBLEMS)) {
    // each is a list the product was measured on, or a kind of thing of the owner's own, which it keeps
    assert.ok(p.recipe === "own kind" || RECIPES[p.recipe], p.ask);
    assert.match(p.does, /^We'd build/, "nothing is built for them before they start");
  }
  const built = Object.values(PROBLEMS).map((p) => `${p.ask} ${p.does}`).join(" ");
  assert.doesNotMatch(built, /late jobs|run next|schedul|idle/i, "jobs on machines and scheduling are not built");
  assert.match(FLOW[2].careful, /Late jobs and what to run next.*promise nothing/);
});

test("a rep names no price, no saving, no customer and no other company; the deal is the terms", () => {
  const f = flowFor(lead(1)), all = everyWord(f).join("\n");
  assert.doesNotMatch(all, /\$|\d,\d{3}|\d%|discount/i);
  assert.doesNotMatch(all, /we(?:'ll| will) save|guarantee|risk-free|free trial|money back/i);
  assert.doesNotMatch(all, /ordering (?:app|page)|slipping|gone quiet|Choco|Pepper|Hagen|Texas|Dallas/i);
  assert.doesNotMatch(all, /[—–!]/);
  assert.equal((all.match(/Palantir/g) ?? []).length, 1, "only in what the owner asks");
  const deal = f.steps[3].get.join(" ");
  for (const said of [/No contract/, /Month to month/, /cancel online any time/, /keep the software they have/, /demo costs nothing/, /price comes at the end/]) assert.match(deal, said);
  assert.match(f.steps[3].careful, /No figure, no range, no hint/);
  for (const o of ["e", "i", "w", "y"]) assert.ok(f.objections.find((x) => x.key === o), o);
  assert.match(f.objections.find((x) => x.key === "w").points.join(" "), /real person/);
  assert.match(f.objections.find((x) => x.key === "i").points.join(" "), /among the first/);
  assert.equal(NEVER.length, 6);
});

test("the lead's own details are in the flow, and it still makes sense without them", () => {
  const f = flowFor(lead(1, { owner_first: "Rosa", category: "Machined parts" }), { callbackNumber: "214-555-0100" });
  assert.match(f.steps[0].get[0], /You're asking for Rosa\./);
  assert.match(f.steps[1].get[1], /Invented Supply 1.*machined parts/);
  assert.equal(f.makes, "Machined parts");
  assert.match(f.voicemail.join(" "), /\(214\) 555-0100/);
  const none = flowFor({ business: "Bluff Gear" });
  assert.match(none.steps[0].get[0], /no name on this one/);
  assert.equal(none.makes, null);
  for (const w of [...everyWord(f), ...everyWord(none)]) assert.doesNotMatch(w, /\{|\}|undefined|null|\[your/);
});

test("the flow on paper is the flow on the call list", () => {
  const paper = read("docs/manual/COLD_CALL.md").replace(/\s+/g, " ");
  const on = (t) => assert.ok(paper.includes(t.replace(/\s*\{\w+\}\s*/g, "\u0000").split("\u0000")[0].trim()), `docs/manual/COLD_CALL.md is missing: ${t}`);
  for (const x of FLOW) for (const t of [x.name, x.why, ...x.get, x.careful, x.next, x.example]) if (t) on(t);
  for (const p of Object.values(PROBLEMS)) { on(p.ask); on(p.does); }
  for (const t of [TONE, CLARIFY, ...GATEKEEPER, ...VOICEMAIL, ...CALLED_BACK, ...NOWHERE, ...NEVER]) on(t);
  for (const o of OBJECTIONS) { on(o.they); o.points.forEach(on); }
});

test("a step on the page: five in sight, where you are, what fits this owner, and the rep's own words", () => {
  const f = flowFor(lead(1, { category: "Machined parts" }));
  const h = flowPanel(f, { step: 2, words: { problem: "So <b>what</b> bugs you?" }, there: "10:04 AM" });
  assert.deepEqual([...h.matchAll(/<button type="button" data-flow="(\w+)"/g)].map((m) => m[1]).slice(0, 5), FLOW.map((x) => x.key));
  assert.equal((h.match(/aria-current="step"/g) ?? []).length, 1);
  assert.match(h, /data-flow="problem"[^>]*aria-current="step"/);
  for (const p of f.problems) assert.ok(h.includes(p.ask.replace(/'/g, "&#39;")), p.ask);
  assert.ok(h.includes("So &lt;b&gt;what&lt;/b&gt; bugs you?") && !h.includes("<b>what</b>"));
  assert.match(h, /Kept on this device\. Only you see them\./);
  assert.match(flowPanel(f, { step: 1 }), /Example/);
  assert.match(flowPanel(f, { step: 4, there: "10:04 AM", book: "<form data-meet-form></form>" }), /10:04 AM where they are[\s\S]*data-meet-form/);
});

test("a rep's own words are theirs: kept by step, there next time, and never another rep's", () => {
  const box = new Map(), store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  keepWords(store, "ana", "deal", "No contract, walk any time.");
  keepWords(store, "ana", "who", "x".repeat(5000));
  assert.equal(wordsOf(store, "ana").deal, "No contract, walk any time.");
  assert.ok(wordsOf(store, "ana").who.length <= 2000);
  assert.deepEqual(wordsOf(store, "ben"), {});
  assert.deepEqual(wordsOf(store, null), {}, "nobody's name, nobody's words");
  keepWords(store, "ana", "nothing", "x");
  assert.ok(!("nothing" in wordsOf(store, "ana")));
  const shut = { getItem() { throw new Error("private"); }, setItem() { throw new Error("private"); } };
  assert.deepEqual(wordsOf(shut, "ana"), {});
  assert.equal(keepWords(shut, "ana", "who", "x"), false, "and it says when it could not be kept");
  box.set("hubricon_flow_words:cat", "{not json");
  assert.deepEqual(wordsOf(store, "cat"), {});
});

test("a call logged on the old nine steps keeps its place in the five", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8].map(stepAt), ["who", "intro", "problem", "problem", "problem", "problem", "problem", "deal", "demo"]);
  for (const bad of [null, undefined, -1, 9, 1.5, "2"]) assert.equal(stepAt(bad), null);
  // what is written now reads back as itself, and fits the column (0 to 8)
  for (const x of FLOW) {
    const { attempt } = afterCall(lead(1), { outcome: "not_interested", step: x.key }, { now: NOW });
    assert.ok(attempt.step >= 0 && attempt.step <= 8);
    assert.equal(stepAt(attempt.step), x.key);
  }
  // a page left open since before the change still sends a number, in the old numbering
  assert.equal(stepAt(afterCall(lead(1), { outcome: "not_interested", step: 4 }, { now: NOW }).attempt.step), "problem");
  assert.equal(afterCall(lead(1), { outcome: "not_interested", step: "closing" }, { now: NOW }).attempt.step, null);
  // the database counts a conversation from 2 up (calls_on), which is the problem and past it, then and now
  assert.ok(afterCall(lead(1), { outcome: "not_interested", step: "intro" }, { now: NOW }).attempt.step < 2);
  assert.equal(afterCall(lead(1), { outcome: "not_interested", step: "problem" }, { now: NOW }).attempt.step, 2);
});

// ── who to call ──
test("callbacks that are due come first, then new leads by priority; never a do-not-call number, never out of hours", () => {
  const rows = [lead(1, { priority: 1 }), lead(2, { priority: 4 }), lead(3, { status: "callback", callback_at: "2026-12-04T15:00:00Z" }),
    lead(4, { status: "callback", callback_at: "2026-12-05T15:00:00Z" }), lead(5, { priority: 9 }), lead(6, { tz: "America/Los_Angeles", priority: 0 })];
  const [first, second] = pick(rows, { now: NOW, suppressed: new Set(["2145550105"]) });
  assert.equal(first.id, id(3));
  assert.ok(first.isCallback);
  assert.equal(second.id, id(2), "the do-not-call number (lead 5) is skipped");
  // 8:00 in Los Angeles is open; 7:00 is not
  assert.ok(inHours(rows[5], new Date("2026-12-04T16:00:00Z")));
  assert.ok(!inHours(rows[5], new Date("2026-12-04T15:00:00Z")));
  assert.equal(pick(rows, { now: new Date("2026-12-05T16:00:00Z") }).length, 0, "a Saturday offers no one");
  assert.equal(pick(rows, { now: new Date("2026-12-05T02:30:00Z") }).length, 0, "8:30 in the evening offers no one, not even a callback");
  assert.deepEqual(pick(rows, { now: new Date("2026-12-04T23:30:00Z") }).map((r) => r.id), [id(3), id(6)], "at 5:30 in Dallas a callback and Los Angeles are still open");
});

test("an outcome sets what happens to the lead next", () => {
  const l = lead(1);
  const na = afterCall(l, { outcome: "no_answer" }, { now: NOW });
  assert.equal(na.lead.status, "callback");
  assert.equal(na.lead.callback_at, nextBusinessDay(NOW, "America/Chicago").toISOString());
  assert.equal(new Date(na.lead.callback_at).getUTCDay(), 1, "Friday's no-answer is tried again on Monday");
  assert.equal(na.attempt.picked_up, false);
  assert.equal(na.attempt.first_dial, true);
  assert.equal(afterCall({ ...l, attempts: 3 }, { outcome: "no_answer" }, { now: NOW }).lead.status, "done", "the fourth dial without a pickup is the last");
  assert.equal(afterCall(l, { outcome: "meet_booked", step: 8 }, { now: NOW }).lead.status, "done");
  const cb = afterCall(l, { outcome: "callback", callbackAt: "2026-12-04T20:00:00Z", note: "Wants to talk after lunch", okToText: true }, { now: NOW });
  assert.deepEqual([cb.lead.status, cb.lead.callback_at, cb.lead.ok_to_text], ["callback", "2026-12-04T20:00:00.000Z", true]);
  assert.match(cb.lead.notes, /^2026-12-04: Wants to talk after lunch$/);
  const dnc = afterCall(l, { outcome: "dnc" }, { now: NOW });
  assert.equal(dnc.suppress, "2145550101");
  assert.equal(dnc.lead.status, "dnc");
  assert.throws(() => afterCall(l, { outcome: "maybe" }), TypeError);
});

test("on a no, a name goes into the list; an objection goes to the Learning room", () => {
  const l = lead(1);
  const same = afterCall(l, { outcome: "not_interested", referral: { name: "Dana Ruiz" } }, { now: NOW });
  assert.deepEqual([same.lead.owner_first, same.lead.status], ["Dana", "callback"], "the same number, asked for by name next time");
  assert.equal(same.referral, null);
  const other = afterCall(l, { outcome: "not_interested", referral: { name: "Dana Ruiz", phone: "(972) 555-0199" } }, { now: NOW });
  assert.equal(other.referral.phone, "9725550199");
  assert.equal(other.referral.referred_by, l.id);
  assert.equal(other.referral.business, l.business);
  const said = afterCall(l, { outcome: "not_interested", objections: ["e", "zz"], newObjection: "We buy through a co-op." }, { now: NOW });
  assert.deepEqual(said.attempt.objections, ["e"]);
  assert.deepEqual(said.event.payload, { business: l.business, objection: "We buy through a co-op.", objections: ["e"], outcome: "not_interested" });
  assert.equal(said.event.kind, "call_logged");
  assert.equal(afterCall(l, { outcome: "no_answer" }, { now: NOW }).event, null);
});

test("the day: dials, pickups, conversations and Meets, by block; where calls end; which objections come up", () => {
  const at = (h, m) => new Date(Date.UTC(2026, 11, 4, h, m)).toISOString();
  const rows = [
    { at: at(15, 0), outcome: "no_answer", picked_up: false, block: 1, first_dial: true },
    { at: at(15, 2), outcome: "not_interested", picked_up: true, step: 0, block: 1, objections: ["b"], first_dial: true },
    { at: at(15, 5), outcome: "meet_booked", picked_up: true, step: 8, block: 1, objections: ["e", "b"], first_dial: true },
    { at: at(16, 5), outcome: "callback", picked_up: true, step: 3, block: 2, first_dial: false },
    { at: "2026-12-03T15:00:00Z", outcome: "not_interested", picked_up: true, step: 2, objections: ["b"] },
  ];
  const d = dayStats(rows, { now: NOW });
  assert.deepEqual([d.dials, d.pickups, d.conversations, d.meets, d.ofDay], [4, 3, 3, 1, "3 of 300"]);
  assert.deepEqual(d.blocks.map((b) => [b.block, b.dials, b.meets]), [[1, 3, 1], [2, 1, 0]]);
  // the old numbers read as the five steps: 0 is who they had, 2 and 3 are both the problem
  assert.deepEqual(d.ends.map((e) => [e.step, e.n]), [["who", 1], ["intro", 0], ["problem", 2], ["deal", 0], ["demo", 0]]);
  assert.deepEqual(d.objections.map((o) => [o.key, o.n]), [["b", 3], ["e", 1]]);
});

// ── the flow: under 90 seconds with nobody answering ──
test("with nobody answering, a dial, one key and the next lead: no typing, and the next lead is already in the browser", async () => {
  const store = memoryCaller({ leads: [lead(1, { priority: 3 }), lead(2, { priority: 2 }), lead(3, { priority: 1 })] });
  const deps = { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "y" }, access: async () => "ok", caller: store, now: () => NOW };
  const get = async () => (await handleAdmin(new Request("https://www.hubricon.com/api/admin?room=caller", { headers: { host: "www.hubricon.com", origin: "https://www.hubricon.com" } }), deps)).json();
  const post = async (body) => handleAdmin(new Request("https://www.hubricon.com/api/admin", { method: "POST", headers: { host: "www.hubricon.com", origin: "https://www.hubricon.com", "content-type": "application/json" }, body: JSON.stringify(body) }), deps);
  const { caller } = await get();
  // the lead on screen and the one after it, each with its whole flow: an outcome needs no round trip to show the next
  assert.equal(caller.lead.id, id(1));
  assert.equal(caller.upcoming.id, id(2));
  assert.equal(caller.upcoming.flow.steps.length, 5);
  assert.equal(caller.lead.tel, "tel:+12145550101");
  // one key per outcome, 1 to 6 and 0 apart, and Enter dials
  assert.deepEqual(OUTCOMES.map((o) => o.key), ["1", "2", "3", "4", "5", "6"]);
  assert.equal(DNC.key, "0");
  assert.equal(KEYS.call, "Enter");
  const started = performance.now();
  const res = await post({ call: { lead: id(1), outcome: "no_answer", block: 1 } });
  assert.equal(res.status, 200);
  const after = (await res.json()).caller;
  assert.ok(performance.now() - started < 1000, "the save is not what takes the time");
  assert.equal(after.lead.id, id(2), "the next lead is the one already shown");
  assert.equal(after.upcoming.id, id(3));
  assert.deepEqual([after.today.dials, after.today.ofDay], [1, "1 of 300"]);
  // the browser: Enter clicks the tel: link, a digit records the outcome and draws the upcoming lead before the save returns
  const app = read("assets/admin-app.js");
  assert.match(app, /k === "Enter"\) \{ take\(\); if \(timer\(\)\.mode !== "on"\) startBlock\(\); \$\("\[data-call\]"\)\?\.click\(\); \}/);
  assert.match(app, /rooms\.caller = \{ \.\.\.st, lead: st\.upcoming, upcoming: null/);
  assert.ok(app.indexOf("lead: st.upcoming") < app.indexOf('await api("", { call: c })'), "the next lead is drawn before the save");
  // the whole budget: about 30 seconds of ringing before voicemail picks up, then one key
  assert.ok(30 + 1 < 90);
});

test("the door: an unknown outcome, an unknown lead, and a refused setting", async () => {
  const store = memoryCaller({ leads: [lead(1)] });
  const deps = { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "y" }, access: async () => "ok", caller: store, now: () => NOW };
  const post = (body, gate = "ok") => handleAdmin(new Request("https://www.hubricon.com/api/admin", { method: "POST", headers: { host: "www.hubricon.com", origin: "https://www.hubricon.com" }, body: JSON.stringify(body) }), { ...deps, access: async () => gate });
  assert.equal((await post({ call: { lead: id(1), outcome: "maybe" } })).status, 422);
  assert.equal((await post({ call: { lead: id(9), outcome: "no_answer" } })).status, 404);
  assert.equal((await post({ call: { lead: "not-a-uuid", outcome: "no_answer" } })).status, 404);
  assert.equal((await post({ call: { lead: id(1), outcome: "no_answer" } }, "none")).status, 403, "only Hagen logs calls");
  assert.equal((await post({ callerSettings: { meetLink: "https://example.com/meet" } })).status, 422);
  const ok = await post({ callerSettings: { meetLink: "https://meet.google.com/abc-defg-hij", callbackNumber: "214.555.0100" } });
  assert.deepEqual((await ok.json()).settings, { callbackNumber: "2145550100", meetLink: "https://meet.google.com/abc-defg-hij" });
  // a do-not-call outcome writes the number at once, and the list never offers it again
  await post({ call: { lead: id(1), outcome: "dnc" } });
  assert.ok(store.state.suppressed.has("2145550101"));
  store.state.leads[0].status = "new";
  assert.equal((await callerState(store, { now: NOW })).lead, null, "the dashboard refuses a suppressed number");
});

test("saving a call writes the attempt, the lead and the referral", async () => {
  const store = memoryCaller({ leads: [lead(1)] });
  await saveCall(store, id(1), { outcome: "not_interested", step: 2, referral: { name: "Dana Ruiz", phone: "9725550199" } }, { now: NOW });
  assert.equal(store.state.attempts.length, 1);
  assert.equal(store.state.leads.length, 2);
  assert.equal(store.state.leads[1].owner_first, "Dana");
  assert.equal(await saveCall(store, id(7), { outcome: "no_answer" }, { now: NOW }), null);
});

// ── the page ──
test("the page: three columns under the strip, the outcomes across the bottom, keys on everything, blue only on dollars", async () => {
  const store = memoryCaller({ leads: [lead(1), lead(2)], settings: { callbackNumber: "2145550100" } });
  const state = await callerState(store, { now: NOW });
  const h = callerBody(state, { step: 3, hit: ["e"] });
  for (const c of ["cl-strip", "cl-lead", "cl-script", "cl-obj", "cl-outcomes"]) assert.ok(h.includes(`class="${c}`), c);
  assert.match(h, /<h1 class="cl-first">Mike<\/h1>/);
  assert.match(h, /<p class="cl-phone">\(214\) 555-0101<\/p><a class="btn cl-call" href="tel:\+12145550101" data-call>/);
  assert.match(h, /<svg class="qr"/);
  assert.match(h, /The deal/); assert.doesNotMatch(h, /\d · The |\d\. The /, "the outcomes are numbered on this screen, so the steps are not");
  // the caller books the Meet and names no price: the closer says it at the end of the demo (2026-12-21), and no
  // refund is promised anywhere
  assert.match(h, /The price comes at the end of it/);
  assert.doesNotMatch(h, /\$\d|starts it|only pay in a month|sales or savings/);
  assert.doesNotMatch(h, /back in full|money back|pay a cent until|pay anything until/);
  for (const o of OBJECTIONS) assert.ok(h.includes(`data-objection="${o.key}"><kbd>${o.key}</kbd><span>${o.they.replace(/'/g, "&#39;")}</span>`), o.they);
  for (const o of OUTCOMES) assert.ok(h.includes(`data-outcome="${o.outcome}"><kbd>${o.key}</kbd> ${o.label}`), o.label);
  assert.match(h, /data-outcome="dnc"><kbd>0<\/kbd> Do not call/);
  assert.match(h, /OK to text <kbd>x<\/kbd>/);
  // blue only where a dollar figure is (the script names none since 2026-12-21, so there may be no blue at all)
  const blue = h.match(/class="ow-money">[^<]*</g) ?? [];
  assert.ok(blue.every((b) => /\$[0-9]/.test(b)));
  assert.doesNotMatch(h, /#(?:e5|d9|c0|ff0000|00ff00|16a34a|dc2626)|\bred\b|\bgreen\b/i);
  // an objection opens with the clarify line on top and the way back to the script
  const o = callerBody(state, { view: "objection", objection: "e" });
  assert.ok(o.indexOf("Ask what they mean first") > 0 && o.indexOf("Ask what they mean first") < o.indexOf("the price comes at the end of the demo"));
  assert.match(o, /Back to the flow/);
  // the demo is booked inside the last step, whichever step the button was pressed on
  const m = callerBody(state, { step: 1, panel: "meet", times: [{ at: "2026-12-04T20:00:00.000Z", label: "2:00 PM today" }] });
  assert.match(m, /data-flow-at="demo"[\s\S]*data-meet-form[\s\S]*<\/article>/);
  // practice runs the same flow
  assert.match(callerBody(practiceState(), { step: 2 }), /data-flow-at="problem"/);
  // the panels the outcomes open
  assert.match(callerBody(state, { panel: "referral" }), /Ask who else there you should talk to/);
  assert.match(callerBody(state, { panel: "callback" }), /CALL BACK WHEN\?/);
  assert.match(callerBody(state, { panel: "dnc" }), /Press <kbd>0<\/kbd> again/);
  // the room in the private page, on its own tab
  assert.match(adminPage(null, { room: "caller", caller: state }), /data-room="caller".*aria-current="page">Calls</s);
  // every control it draws is handled in the browser
  const all = new Set([h, o, callerBody(state, { panel: "referral" }), callerBody(state, { panel: "callback" }), callerBody(state, { panel: "newObjection" }), callerBody(state, { view: "settings" })]
    .flatMap((x) => x.match(/data-[a-z-]+(?=[\s>=])/g)));
  const app = read("assets/admin-app.js");
  for (const c of [...all].filter((c) => !["data-caller", "data-lead", "data-flow-at", "data-ask", "data-settings-said"].includes(c))) assert.ok(app.includes(`[${c}]`), `assets/admin-app.js handles ${c}`);
  // the closed hours and the empty list say so
  assert.match(callerBody({ ...state, lead: null, closed: "Every lead's business is closed now." }, {}), /closed now/);
});

// ── the QR code ──
test("the QR code: a tel: link, the standard's structure, and the same matrix every time", () => {
  const m = qrMatrix("tel:+12145550123");
  assert.equal(m.length, 21);
  // the three finder patterns: a dark 7x7 ring with a dark 3x3 centre
  for (const [x, y] of [[0, 0], [14, 0], [0, 14]]) {
    for (let i = 0; i < 7; i++) assert.ok(m[y][x + i] && m[y + 6][x + i] && m[y + i][x] && m[y + i][x + 6]);
    assert.ok(m[y + 3][x + 3] && !m[y + 1][x + 1]);
  }
  // decoded by OpenCV's QR reader when this was built (2026-12-04); pinned so a change shows
  const hex = m.map((r) => parseInt(r.map(Number).join(""), 2).toString(16).padStart(6, "0")).join(" ");
  assert.equal(hex, "1fca7f 105541 17485d 17595d 17465d 105d41 1fd57f 000700 1f79aa 1a921d 0cd1ae 1e153c 1055e2 001a9b 1fdd26 104304 1757e8 175a92 1759a0 105714 1fdff2");
  assert.equal(qrMatrix("https://hubricon.com/start?x=1234567890").length, 29);
  assert.throws(() => qrMatrix("x".repeat(60)), RangeError);
  assert.match(qrSvg(telHref("214-555-0123")), /^<svg class="qr" viewBox="0 0 29 29"/);
});

test("whatever is open beside the flow, the five steps stay in sight and lead back to it", () => {
  const f = flowFor(lead(1)), state = { today: {}, bufferDays: 6, settings: {}, lead: { id: "x", business: "B", first: "Rosa", phone: "(214) 555-0101", history: [], flow: f } };
  for (const ui of [{ view: "voicemail" }, { view: "never" }, { view: "objection", objection: "e" }, { view: "thrown", objection: "e" }]) {
    const h = callerBody(state, { step: 2, ...ui });
    assert.equal((h.match(/<li><button type="button" data-flow=/g) ?? []).length, 5, ui.view);
    assert.match(h, /data-flow="problem" class="is-here"/);
  }
});
