// Counterexamples to the caller's hidden assumptions (Hagen, 2026-12-11: "Hunt down every hidden assumption in our
// plan and test it with counterexamples"). Every lead and number here is invented; every number is a 555 one. The
// ones marked "fixed" had Hagen dial a number twice or book a Meet already gone before the fix of the same day.
import { test } from "node:test";
import assert from "node:assert/strict";
import { afterCall, digits, fillText, inHours, pick, shownPhone, telHref } from "./caller.js";
import { meetTimes, message } from "./meet.js";
import { memoryCaller, saveCall } from "./caller_data.js";

const NOW = new Date("2026-12-04T14:30:00Z");   // Friday, 8:30 in Dallas, 7:30 in El Paso
const ID = "00000000-0000-4000-8000-000000000001";
const lead = (o) => ({ id: ID, qualified: true, status: "new", tz: "America/Chicago", business: "Trinity Produce", phone: "2145550100", priority: 0, attempts: 0, pickups: 0, ...o });

test("fixed: two leads on one number are one call, never the same phone twice in a row", () => {
  const rows = [lead({ id: "a", business: "Alamo Produce" }), lead({ id: "b", business: "Brazos Produce", phone: "+1 (214) 555-0100" }), lead({ id: "c", business: "Cedar Meats", phone: "2145550199" })];
  assert.deepEqual(pick(rows, { now: NOW }).map((r) => r.id), ["a", "c"]);
  // a callback due on the number wins it over a new lead on the same line
  const due = lead({ id: "d", status: "callback", callback_at: "2026-12-04T14:00:00Z", phone: "214-555-0199" });
  assert.deepEqual(pick([...rows, due], { now: NOW }).map((r) => r.id), ["d", "a"]);
});

test("the same lead is never called twice in one day after no answer or a voicemail", () => {
  for (const outcome of ["no_answer", "voicemail"]) {
    const { lead: patch } = afterCall(lead({}), { outcome }, { now: NOW });
    assert.equal(patch.status, "callback");
    assert.equal(patch.callback_at, "2026-12-07T15:00:00.000Z", outcome);   // Monday, 9:00 in Dallas
    assert.deepEqual(pick([lead({ ...patch })], { now: new Date("2026-12-04T20:00:00Z") }), []);
  }
});

test("El Paso keeps Mountain time: no call before 8 there, and the Meet is 2 and 4 there", () => {
  const ep = lead({ tz: "America/Denver", phone: "9155550100" });
  assert.equal(inHours(ep, NOW), false);                         // 7:30 in El Paso, though 8:30 in Dallas
  assert.deepEqual(pick([ep], { now: NOW }), []);
  assert.equal(inHours(ep, new Date("2026-12-04T15:00:00Z")), true);
  assert.deepEqual(meetTimes(new Date("2026-12-04T15:00:00Z"), "America/Denver").map((t) => [t.at, t.label]),
    [["2026-12-04T21:00:00.000Z", "2:00 PM today"], ["2026-12-04T23:00:00.000Z", "4:00 PM today"]]);
  const text = message({ meet: { first_name: "Rosa", starts_at: "2026-12-04T21:00:00Z", tz: "America/Denver", meet_link: "https://meet.google.com/aaa-bbbb-ccc", phone: "9155550100" }, okToText: true, now: NOW }).text;
  assert.match(text, /for 2:00 PM today/);
});

test("fixed: a Meet at a time already past for the lead is refused", async () => {
  const store = memoryCaller({ leads: [lead({ owner_first: "Rosa" })] });
  const past = new Date(NOW.getTime() - 30 * 60e3).toISOString();
  await assert.rejects(saveCall(store, ID, { outcome: "meet_booked", meet: { at: past } }, { now: NOW }), /Pick a time/);
  assert.equal(store.state.meets.length, 0);
  // one starting as the call ends still books
  const done = await saveCall(store, ID, { outcome: "meet_booked", meet: { at: new Date(NOW.getTime() - 60e3).toISOString() } }, { now: NOW });
  assert.equal(store.state.meets.length, 1);
  assert.ok(done.booked);
});

test("a number with +1 is the same ten digits; one with an extension is never dialled as another number", () => {
  assert.equal(digits("+1 (214) 555-0100"), "2145550100");
  assert.equal(telHref("+1 214.555.0100"), "tel:+12145550100");
  assert.equal(digits("214-555-0100 x12"), null);
  assert.equal(telHref("214-555-0100 x12"), null);
  assert.equal(shownPhone("214-555-0100 x12"), "214-555-0100 x12");   // shown as given, with no tap to dial
});

test("a lead with no first name is never asked for by a made-up one", () => {
  assert.equal(fillText("Hey, is this {first}?", lead({ owner_first: null })), "Hey, who am I speaking with?");
  assert.equal(fillText("Hi, it's [your name] with Hubricon, calling for {first}. Are they around?", lead({ owner_first: "  " })), "Hi, it's [your name] with Hubricon, calling for the owner. Are they around?");
});
