import test from "node:test";
import assert from "node:assert/strict";
import { hoursBetween, isTime, msOf, stampAt, timeOf, timeWords } from "./time.js";

const zone = "America/Chicago", now = Date.parse("2026-06-05T19:30:40Z"), of = (v, more) => timeOf(v, { zone, now, day: "2026-06-05", ...more });
test("what somebody types is the time on their wall", () => {
  for (const v of ["now", "Now", "14:30", "2:30 pm", "2:30PM", "2:30 p.m.", "2026-06-05T14:30", "2026-06-05 14:30", "2026-06-05T14:30:22", "2026-06-05T19:30Z", "2026-06-05T15:30-04:00"]) assert.equal(of(v), "2026-06-05T14:30-05:00", v);
  assert.equal(of("12 am"), "2026-06-05T00:00-05:00"); assert.equal(of("12:05 pm"), "2026-06-05T12:05-05:00"); assert.equal(of("2026-01-05T08:00"), "2026-01-05T08:00-06:00");
  for (const v of ["", "soon", "25:00", "13 pm", "14:75", "2026-02-30T10:00", "2026-06-05", 14, null, "2026-06-05T24:00"]) assert.equal(of(v), null, String(v));
  assert.equal(timeWords("2026-06-05T00:05-05:00"), "12:05 am"); assert.equal(timeWords("2026-06-05T12:00-05:00"), "12:00 pm");
});
test("hours between two: past midnight, and over both changes of the clocks", () => {
  const h = (a, b) => hoursBetween(of(a), of(b));
  assert.equal(h("2026-06-05T22:00", "2026-06-06T06:15"), 8.25);
  assert.equal(h("2026-03-07T22:00", "2026-03-08T06:00"), 7, "the night the clocks go forward");
  assert.equal(h("2026-10-31T22:00", "2026-11-01T06:00"), 9, "the night they go back");
  assert.equal(hoursBetween(of("14:30"), null), null);
  // the hour that comes twice: typed, it is the first; pressed as it happens, it is whichever it was
  assert.equal(of("2026-11-01T01:30"), "2026-11-01T01:30-05:00"); assert.equal(of("now", { now: Date.parse("2026-11-01T07:30Z") }), "2026-11-01T01:30-06:00");
  assert.ok(msOf("2026-11-01T01:30-05:00") < msOf("2026-11-01T01:10-06:00"), "in the order they happened, not as they are spelled");
  assert.match(of("2026-03-08T02:30").say, /no 2:30 am that day/);
});
test("other places: ahead of UTC, half an hour off, and no change at all", () => {
  for (const [z, v, kept] of [["Asia/Kolkata", "2026-06-05T08:00", "2026-06-05T08:00+05:30"], ["Pacific/Auckland", "2026-01-05T08:00", "2026-01-05T08:00+13:00"], ["America/Phoenix", "2026-07-05T08:00", "2026-07-05T08:00-07:00"], ["Europe/London", "2026-01-05T08:00", "2026-01-05T08:00+00:00"]]) { assert.equal(timeOf(v, { zone: z, now, day: "2026-06-05" }), kept); assert.ok(isTime(kept)); }
  // every half hour of a year comes back as it went in
  for (let ms = Date.parse("2026-01-01T00:00Z"); ms < Date.parse("2027-01-01T00:00Z"); ms += 1800000) assert.equal(msOf(stampAt(ms, zone)), ms);
});
