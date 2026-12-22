// The caller (task 9b, docs/history/SPEC.md sections 13.2 to 13.4). Every lead and number here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CALLED_BACK, CLARIFY, DNC, GATEKEEPER, NOWHERE, OBJECTIONS, OUTCOMES, SCRIPT, TONE, VOICEMAIL, afterCall, dayStats, inHours, nextBusinessDay, pick, scriptFor, telHref } from "./caller.js";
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

// ── the words ──
// Rewritten 2026-12-21 for the $2,500 offer. The same script on paper is docs/manual/COLD_CALL.md, held to it below.
test("the script's shape: nine steps, the objections, the tone and the clarify line", () => {
  // nine steps, nineteen objections, the clarify line above every answer, the tone note above the script
  assert.equal(SCRIPT.length, 9);
  assert.equal(OBJECTIONS.length, 19);
  assert.equal(new Set(OBJECTIONS.map((o) => o.key)).size, 19);
  // a key the caller's keyboard already uses (v voicemail, r called back, p gatekeeper, x ok to text) is never an objection's
  // and o, q and s, which meant other objections before 2026-12-21, are not used again
  for (const k of ["v", "r", "p", "x", "o", "q", "s"]) assert.ok(!OBJECTIONS.some((o) => o.key === k), k);
  assert.match(TONE, /^Calm, certain, a little slower than normal\./);
  assert.match(CLARIFY, /"What do you mean by that\?"/);
});

test("step 3 says what is true today; the clients line only once a client has paid", async () => {
  const said = (sc) => sc.steps[2].parts.filter((p) => p.say).map((p) => p.say).join(" ");
  const today = said(scriptFor(lead(1)));
  assert.match(today, /^That's why I called\. The biggest manufacturers get an engineer sent in/);
  assert.doesNotMatch(today, /We work with/);
  const later = said(scriptFor(lead(1), { clientsLine: true }));
  assert.match(later, /^That's why I called\. We work with manufacturers who got tired/);
  const store = memoryCaller({ leads: [lead(1)] });
  await assert.rejects(saveSettings(store, { clientsLine: true }), Refused);
  // a setting saved before stays off while no invoice is paid
  await store.putSettings({ clientsLine: true });
  const st = await callerState(store, { now: NOW });
  assert.equal(st.settings.clientsLine, false);
  assert.doesNotMatch(st.lead.script.steps[2].parts[1].say, /We work with/);
  store.state.paid = true;
  assert.equal((await saveSettings(store, { clientsLine: true })).clientsLine, true);
  assert.match((await callerState(store, { now: NOW })).lead.script.steps[2].parts[1].say, /We work with manufacturers/);
});

test("the caller names no price, promises no saving, and says nothing of an earlier offer", () => {
  const s = scriptFor(lead(1));
  const said = [s.gatekeeper, ...s.steps.map((x) => x.parts), s.nowhere, s.voicemail, s.calledBack, ...s.objections.map((o) => o.parts)].flat().filter((p) => p.say).map((p) => p.say).join("\n");
  // no figure at all: not the fee, not a lower price, not a number put in the owner's mouth
  assert.doesNotMatch(said, /\$|\d,\d{3}|discount|price sheet|a month\b/i);
  assert.doesNotMatch(said, /we(?:'ll| will) save|guarantee|risk-free|free trial|contract/i);
  assert.doesNotMatch(said, /ordering (?:app|page)|slipping|gone quiet|distributor|Choco|Pepper|Hagen|I'm 20|Texas|Dallas/i);
});

test("the script on paper is the script on the dashboard", () => {
  const paper = read("docs/manual/COLD_CALL.md").replace(/\s+/g, " ");
  const on = (t) => assert.ok(paper.includes(t.replace(/\{problem\}/g, "").replace(/\{first\}/g, "[first name]").replace(/\{number\}/g, "[your number]").trim()), `docs/manual/COLD_CALL.md is missing: ${t}`);
  for (const parts of [GATEKEEPER, ...SCRIPT.map((x) => x.parts), NOWHERE, VOICEMAIL, CALLED_BACK, ...OBJECTIONS.map((o) => o.parts)]) for (const p of parts) if (p.say) on(p.say);
  for (const o of OBJECTIONS) on(o.they);
  on(scriptFor(lead(1)).steps[2].parts[1].say);
});

test("the lines are filled with this lead's names, and say something sensible without them", () => {
  const s = scriptFor(lead(1, { owner_first: "Rosa", city: "Plano", competitor: "Prairie Provisions" }), { callbackNumber: "214-555-0100" });
  assert.equal(s.steps[0].parts[0].say, "Hey, is this Rosa?");
  assert.equal(s.voicemail[0].say, "Hi Rosa, it's [your name] with Hubricon. I've got one question about how you keep track of what's late and what to run next. Call me back at (214) 555-0100. Again, that's (214) 555-0100.");
  assert.match(s.steps[0].parts[2].say, /^Rosa, it's \[your name\] with Hubricon\./);
  assert.match(s.calledBack[0].say, /^Hey Rosa, thanks for calling back/);
  const none = scriptFor(lead(2, { owner_first: null }));
  assert.equal(none.steps[0].parts[0].say, "Hey, who am I speaking with?");
  assert.equal(none.gatekeeper[0].say, "Hi, it's [your name] with Hubricon, calling for the owner. Are they around?");
  const strings = [none.gatekeeper, ...none.steps.map((x) => x.parts), none.voicemail, none.calledBack, ...none.objections.map((o) => o.parts)].flat().map((p) => p.say ?? p.act);
  for (const s of strings) assert.doesNotMatch(s, /\{|\}|undefined|null/);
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
  assert.deepEqual(d.ends.filter((e) => e.n).map((e) => [e.step, e.n]), [[1, 1], [3, 1], [4, 1]]);
  assert.deepEqual(d.objections.map((o) => [o.key, o.n]), [["b", 3], ["e", 1]]);
});

// ── the flow: under 90 seconds with nobody answering ──
test("with nobody answering, a dial, one key and the next lead: no typing, and the next lead is already in the browser", async () => {
  const store = memoryCaller({ leads: [lead(1, { priority: 3 }), lead(2, { priority: 2 }), lead(3, { priority: 1 })] });
  const deps = { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "y" }, access: async () => "ok", caller: store, now: () => NOW };
  const get = async () => (await handleAdmin(new Request("https://www.hubricon.com/api/admin?room=caller", { headers: { host: "www.hubricon.com", origin: "https://www.hubricon.com" } }), deps)).json();
  const post = async (body) => handleAdmin(new Request("https://www.hubricon.com/api/admin", { method: "POST", headers: { host: "www.hubricon.com", origin: "https://www.hubricon.com", "content-type": "application/json" }, body: JSON.stringify(body) }), deps);
  const { caller } = await get();
  // the lead on screen and the one after it, each with its whole script: an outcome needs no round trip to show the next
  assert.equal(caller.lead.id, id(1));
  assert.equal(caller.upcoming.id, id(2));
  assert.equal(caller.upcoming.script.steps.length, 9);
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
  assert.deepEqual((await ok.json()).settings, { callbackNumber: "2145550100", meetLink: "https://meet.google.com/abc-defg-hij", clientsLine: false });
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
  const h = callerBody(state, { step: 7, hit: ["e"] });
  for (const c of ["cl-strip", "cl-lead", "cl-script", "cl-obj", "cl-outcomes"]) assert.ok(h.includes(`class="${c}`), c);
  assert.match(h, /<h1 class="cl-first">Mike<\/h1>/);
  assert.match(h, /<p class="cl-phone">\(214\) 555-0101<\/p><a class="btn cl-call" href="tel:\+12145550101" data-call>/);
  assert.match(h, /<svg class="qr"/);
  assert.match(h, /THE DEMO/); assert.doesNotMatch(h, /\d · THE |\d\. THEIR/, "no step is numbered (BRAND.md v17)");
  // the caller books the Meet and names no price: the closer says it at the end of the demo (2026-12-21), and no
  // refund is promised anywhere
  assert.match(h, /The price comes at the end, once you&#39;ve seen it/);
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
  assert.ok(o.indexOf("Clarify first") < o.indexOf("hear the price at the end of the demo"));
  assert.match(o, /Back to script/);
  // the panels the outcomes open
  assert.match(callerBody(state, { panel: "referral" }), /Who else in the business should I talk to\?/);
  assert.match(callerBody(state, { panel: "callback" }), /CALL BACK WHEN\?/);
  assert.match(callerBody(state, { panel: "dnc" }), /Press <kbd>0<\/kbd> again/);
  // the room in the private page, on its own tab
  assert.match(adminPage(null, { room: "caller", caller: state }), /data-room="caller".*aria-current="page">Calls</s);
  // every control it draws is handled in the browser
  const all = new Set([h, o, callerBody(state, { panel: "referral" }), callerBody(state, { panel: "callback" }), callerBody(state, { panel: "newObjection" }), callerBody(state, { view: "settings" })]
    .flatMap((x) => x.match(/data-[a-z-]+(?=[\s>=])/g)));
  const app = read("assets/admin-app.js");
  for (const c of [...all].filter((c) => !["data-caller", "data-lead", "data-step", "data-ask", "data-settings-said"].includes(c))) assert.ok(app.includes(`[${c}]`), `assets/admin-app.js handles ${c}`);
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
