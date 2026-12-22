// The address an owner is sent to join their call (/join/<demo>): straight on to the room when there is one, and in
// every other case a page in the site's look that says when their call is and what to do. Never a bare line of text,
// and never a word about our own settings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SOON_MINUTES, handleJoin, joinState, whenOf } from "./join.js";
import { meetRoom } from "./meet.js";

const ID = "00000000-0000-4000-a000-000000000001", ROOM = "https://meet.google.com/abc-defg-hij", MAIL = "hagen.simmons@hubricon.com";
const AT = "2026-12-23T20:00:00.000Z";                               // 2:00 PM in Chicago, 3:00 PM in New York
const at = (iso) => () => new Date(iso);
const call = (over = {}) => ({ room: null, at: AT, tz: "America/New_York", moved: false, cancelled: false, site: true, ...over });
const press = async (c, now, { check = false } = {}) => {
  const errors = console.error; console.error = () => {};
  try {
    const r = await handleJoin(new Request(`https://www.hubricon.com/api/book?join=${ID}${check ? "&check=1" : ""}`), { room: c instanceof Error ? async () => { throw c; } : async () => c, now: at(now), contact: MAIL });
    return { status: r.status, to: r.headers.get("location"), type: r.headers.get("content-type"), cache: r.headers.get("cache-control"), html: r.status === 302 ? "" : await r.text() };
  } finally { console.error = errors; }
};
const words = (html) => html.replace(/<(script|style|head|svg)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const CASES = {
  early: [call(), "2026-12-22T16:00:00Z"], soon: [call(), "2026-12-23T19:50:00Z"], late: [call(), "2026-12-23T20:04:00Z"],
  moved: [call({ moved: true }), "2026-12-22T16:00:00Z"], cancelled: [call({ cancelled: true }), "2026-12-22T16:00:00Z"],
  over: [call(), "2026-12-23T23:01:00Z"], lost: [null, "2026-12-22T16:00:00Z"], failed: [new Error("no database"), "2026-12-22T16:00:00Z"],
};

test("a call with a room goes straight on, whenever it is pressed", async () => {
  for (const now of ["2026-12-20T16:00:00Z", "2026-12-23T19:59:00Z", "2026-12-23T22:59:00Z"]) assert.deepEqual([(await press(call({ room: ROOM }), now)).status, (await press(call({ room: ROOM }), now)).to], [302, ROOM], now);
});

test("a room is never opened for a call that is cancelled or long over", async () => {
  for (const [c, now] of [[call({ room: ROOM, cancelled: true }), "2026-12-23T19:59:00Z"], [call({ room: ROOM }), "2026-12-23T23:01:00Z"]]) assert.equal((await press(c, now)).to, null);
});

test("every other case is a page in the site's look, in words of its own", async () => {
  const heads = new Set();
  for (const [name, [c, now]] of Object.entries(CASES)) {
    const r = await press(c, now), said = words(r.html);
    assert.match(r.type, /^text\/html/, name);
    assert.equal(r.cache, "no-store", name);
    assert.equal(r.status, name === "failed" ? 503 : name === "lost" ? 404 : 200, name);
    for (const part of [/^<!doctype html>/, /<title>Hubricon\.com<\/title>/, /name="viewport" content="width=device-width/, /name="robots" content="noindex/, /name="referrer" content="no-referrer"/, /\/assets\/hubricon\.css/, /\/assets\/book\.css/]) assert.match(r.html, part, name);
    assert.ok(r.html.includes(`mailto:${MAIL}`), `${name}: how to reach us`);
    assert.doesNotMatch(said, /google|meet link|settings|admin|closer|isn't set|undefined|null|\$|!|[‒–—―]/i, `${name}: ${said}`);
    heads.add(r.html.match(/<h1[^>]*>([^<]+)/)[1]);
  }
  assert.equal(heads.size, Object.keys(CASES).length, [...heads].join(" | "));
});

test("it says when their call is, on their own clock, wherever there is a call to speak of", async () => {
  assert.deepEqual(whenOf(AT, "America/New_York"), { day: "Wednesday, December 23", clock: "3:00 PM", said: "Wednesday, December 23 at 3:00 PM", zone: "Eastern Time" });
  assert.equal(whenOf(AT, "Mars/Olympus").clock, "2:00 PM", "an unknown zone is read as ours, never an error");
  for (const name of ["early", "soon", "late", "moved", "cancelled", "over"]) assert.match(words((await press(...CASES[name])).html), /Wednesday, December 23 at 3:00 PM/, name);
});

test("each case says what to do", async () => {
  const say = async (name) => words((await press(...CASES[name])).html);
  assert.match(await say("early"), /You're in the right place\..*lets you in here/);
  assert.match(await say("moved"), /Your call was moved\..*new time/);
  assert.match(await say("soon"), /Your call starts soon\..*Stay on this page.*write to/);
  assert.match(await say("late"), /Sorry to keep you waiting\..*Write to us/);
  assert.match(await say("cancelled"), /This call was cancelled\..*Book a new time/);
  assert.match(await say("over"), /time has passed\..*Book a new time/);
  assert.match(await say("lost"), /We couldn't find your call\..*Book a call/);
  assert.match(await say("failed"), /Your call didn't load\..*Nothing about your call has changed.*Try again/);
  // booked on the site, the email carries the way to move it; booked on a call there is only the address to write to
  assert.match(await say("early"), /Reschedule.*confirmation email/);
  assert.doesNotMatch(words((await press(call({ site: false }), "2026-12-22T16:00:00Z")).html), /confirmation email/);
});

test("a page that is waiting looks again by itself, and has a button to the same address for a browser that doesn't", async () => {
  for (const [name, [c, now]] of Object.entries(CASES)) {
    const { html } = await press(c, now), waits = ["early", "moved", "soon", "late", "failed"].includes(name);
    assert.equal(/src="\/assets\/join\.js"/.test(html), waits, name);
    assert.equal(/<noscript><meta http-equiv="refresh"/.test(html), waits, name);
    assert.equal(html.includes(`href="/join/${ID}"`), waits, name);
  }
  const look = async (c, now) => { const r = await press(c, now, { check: true }); return [r.status, JSON.parse(r.html)]; };
  assert.deepEqual(await look(...CASES.early), [200, { state: "early" }]);
  assert.deepEqual(await look(call({ room: ROOM }), "2026-12-22T16:00:00Z"), [200, { state: "room" }], "it says there is a room, never which");
  assert.deepEqual(await look(...CASES.failed), [503, { state: "failed" }]);
});

test("where one state ends and the next begins", () => {
  const s = (iso, c = call()) => joinState(c, new Date(iso));
  assert.equal(SOON_MINUTES, 15);
  assert.deepEqual(["2026-12-23T19:44:59Z", "2026-12-23T19:45:00Z", "2026-12-23T19:59:59Z", "2026-12-23T20:00:00Z", "2026-12-23T23:00:00Z", "2026-12-23T23:00:01Z"].map((x) => s(x)), ["early", "soon", "soon", "late", "late", "over"]);
  assert.equal(s("2026-12-23T23:00:01Z", call({ cancelled: true })), "cancelled");
});

test("what is in the address is never written on the page as it came", async () => {
  const r = await handleJoin(new Request(`https://www.hubricon.com/api/book?join=${encodeURIComponent('"><script>alert(1)</script>')}`), { room: async () => { throw new Error("x"); }, contact: MAIL });
  assert.doesNotMatch(await r.text(), /alert\(1\)/);
});

test("the page reads the same styles and icons as the rest of the funnel", async () => {
  const shell = readFileSync(new URL("../book/confirmed.html", import.meta.url), "utf8"), { html } = await press(...CASES.early);
  const links = (s) => [...s.matchAll(/<link rel="(?:icon|apple-touch-icon|stylesheet|preconnect)"[^>]*>/g)].map((m) => m[0]);
  assert.deepEqual(links(html), links(shell));
});

test("a Google Meet link is taken however Google gives it, and nothing else is", () => {
  for (const s of [ROOM, "meet.google.com/abc-defg-hij", " https://meet.google.com/abc-defg-hij ", "http://meet.google.com/abc-defg-hij/", `${ROOM}?authuser=0`, `${ROOM}?authuser=1&hs=179&pli=1`, "https://Meet.Google.com/ABC-defg-hij", `${ROOM}\n`]) assert.equal(meetRoom(s), ROOM, JSON.stringify(s));
  for (const s of ["", null, "abc", "https://meet.google.com/new", "https://meet.google.com/landing", "https://meet.google.com/", "https://zoom.us/j/123", "https://meet.google.com.evil.example/abc-defg-hij", "https://evil.example/?x=https://meet.google.com/abc-defg-hij", "javascript:alert(1)", "https://meet.google.com/abc-defg-hijk"]) assert.equal(meetRoom(s), null, String(s));
});
