// The booking funnel, end to end: the requests the pages make (assets/book.js), in order, against the real handler
// (lib/book.js) with the in-memory store and a sender that keeps what it is handed and sends nothing. A qualified
// applicant is sent times in the same conversation, books, and is confirmed; one under the minimum is never sent a
// time; a booking is moved and cancelled by its own link; and no word a visitor reads names a person or an invented
// business. Every visitor, address and number here is invented, and the day is fixed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CONSENT, handleBook } from "./book.js";
import { KEYS, bookMail, bookingConfig, compose } from "./book_mail.js";
import { demoFor, memoryCaller } from "./caller_data.js";
import { answersOf, readAnswers, withApplied } from "./demo.js";
import { founderAlerts } from "./founder_push.js";
import { meetToken, readMeetToken } from "./meet_token.js";
import { linksOf } from "./book.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const NOW = new Date("2026-12-04T16:00:00Z");   // a Friday, 10:00 in the host's zone
const LINK = "https://meet.google.com/abc-defg-hij";
// what the visitor is given: our own address, which opens the room of whoever runs the call (lib/meet.js joinLink)
const JOIN = "https://www.hubricon.com/join/00000000-0000-4000-a000-000000000001";
const SECRET = "a-test-secret", CRON = "cron-secret";
const base = bookingConfig();
const ISO = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** One visitor's world: a store, a clock that can be moved, a sender that only keeps, and every answer the server gave. */
function world({ config = base, env = { FOUNDER_EMAIL: "founder@example.com" } } = {}) {
  const store = memoryCaller({ settings: { meetLink: LINK } });
  const w = { store, now: NOW, emails: [], texts: [], said: [], told: 0 };
  const mail = bookMail({ config, env, sendEmail: async (m) => { w.emails.push(m); return { ok: true }; }, sendSms: async (m) => { w.texts.push(m); return { ok: true }; } });
  let n = 0;
  w.post = async (body, { ip = `203.0.113.${++n}`, headers = {} } = {}) => {
    const res = await handleBook(new Request("https://www.hubricon.com/api/book", { method: "POST", headers, body: JSON.stringify(body) }), {
      store, config, mail, now: () => w.now, ip, cronSecret: CRON, hagen: async () => { w.told++; },
      meetOf: (t, now) => readMeetToken(SECRET, t, { now }), tokenOf: (m) => meetToken(SECRET, { id: m.id, startsAt: m.starts_at }) });
    const text = await res.text();
    w.said.push(text);
    return { status: res.status, data: JSON.parse(text) };
  };
  w.kinds = () => store.state.events.map((e) => e.kind);
  return w;
}
const CONTACT = { first: "Rosa", email: "rosa@example.com", phone: "(214) 555-0101", business: "Trinity Produce Co.", website: "trinityproduce.example", tz: "America/Chicago", src: "yt-f02" };
const PAIN = "Every Monday I go through invoices by hand to see who stopped ordering.";
const SCREENS = (revenue, industry = "wholesale") => [{ industry }, { revenue }, { team: "11_50" }, { pain: PAIN }, { software: "Accounting software and an ordering app, about $600 a month" }];
/** The application as the page sends it: screen 1, each screen after it, then everything again with the box as it stands. */
async function apply(w, { revenue = "1m_5m", industry = "wholesale", consent = false, contact = CONTACT } = {}) {
  const first = await w.post({ apply: contact });
  assert.equal(first.status, 200);
  const id = first.data.application.id;
  for (const screen of SCREENS(revenue, industry)) assert.equal((await w.post({ apply: { id, ...screen } })).status, 200);
  const all = Object.assign({}, contact, ...SCREENS(revenue, industry), { start: "month" });
  return { id, first, last: await w.post({ apply: { id, ...all, consent, done: true } }) };
}

test("(a) a qualified applicant is sent times in the same conversation, books, and one confirmation email is handed to the sender", async () => {
  const w = world();
  const { id, first, last } = await apply(w, { consent: true });
  // screen 1 alone saved the application, so a half-finished one can be followed up
  assert.deepEqual(first.data, { application: { id }, sms: false });
  assert.equal(w.kinds()[0], "application_started");
  assert.deepEqual(w.store.state.events[0].payload, { application: id, business: "Trinity Produce Co.", source: "site", src: "yt-f02" });
  // the last screen: decided on the server, and answered with the times, with no reload and no second request
  assert.equal(last.status, 200);
  assert.equal(last.data.qualified, true);
  assert.equal(last.data.business, "Trinity Produce Co.");
  assert.equal(last.data.pain, PAIN, "their own answer comes back, to stand above the calendar");
  assert.deepEqual(last.data.days, { shown: 3, max: 5 });
  assert.equal(last.data.video, null, "no video is named, so the slot draws nothing");
  assert.equal(last.data.times[0].at, "2026-12-04T19:00:00.000Z");
  const days = new Set(last.data.times.map((t) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date(t.at))));
  assert.equal(days.size, 5, "five business days at most");
  assert.deepEqual(Object.keys(last.data.times[0]), ["at"], "a time is its instant: the page says it in the visitor's own zone");
  const app = w.store.state.applications[0];
  assert.equal(app.status, "qualified");
  assert.deepEqual([app.first_name, app.email, app.phone, app.business, app.website, app.industry, app.revenue, app.team, app.pain, app.start_when, app.tz, app.source_code],
    ["Rosa", "rosa@example.com", "2145550101", "Trinity Produce Co.", "trinityproduce.example", "wholesale", "1m_5m", "11_50", PAIN, "month", "America/Chicago", "yt-f02"]);
  assert.deepEqual([app.consent_email, app.consent_sms, app.consent_text], [true, false, CONSENT.email], "texts are off, so the box they ticked was the email one");
  assert.deepEqual(w.kinds(), ["application_started", "application_submitted", "application_qualified"]);
  assert.equal(w.emails.length, 0, "nothing is sent for an application");

  // the booking
  const at = last.data.times[5].at;
  const booked = await w.post({ book: { application: id, at, tz: "America/Chicago" } });
  assert.equal(booked.status, 200);
  const b = booked.data.booked;
  // what /book/confirmed needs: the time, the way in, the calendar three ways, the booking's own token
  assert.equal(b.at, at);
  assert.equal(b.minutes, 20);
  assert.deepEqual([b.first, b.business, b.email, b.link, b.moved, b.sms, b.reminders, b.video, b.contact], ["Rosa", "Trinity Produce Co.", "rosa@example.com", JOIN, false, false, true, null, "hagen.simmons@hubricon.com"]);
  assert.match(b.token, /^[A-Za-z0-9_-]{64}$/);
  assert.match(b.calendar.ics, /BEGIN:VEVENT[\s\S]*DTSTART:20261207T170000Z[\s\S]*END:VEVENT/);
  assert.match(b.calendar.google, /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/);
  assert.match(b.calendar.outlook, /^https:\/\/outlook\.live\.com\/calendar\//);
  assert.ok(b.calendar.ics.includes(`https://www.hubricon.com/book?move=${b.token}`));
  const [m] = w.store.state.meets;
  assert.equal(readMeetToken(SECRET, b.token, { now: w.now }), m.id, "the token opens this booking and no other");
  assert.deepEqual([m.source, m.application_id, m.starts_at, m.meet_link, m.email, m.phone, m.tz, m.reminders_ok, m.ok_to_text, m.tools_said, m.created_at],
    ["site", id, at, LINK, "rosa@example.com", "2145550101", "America/Chicago", true, false, "Accounting software and an ordering app, about $600 a month", NOW.toISOString()]);
  assert.deepEqual([w.store.state.applications[0].status, w.store.state.applications[0].meet_id], ["booked", m.id]);

  // one confirmation email, to the visitor, with the reschedule link; no text, since texts are off
  assert.equal(w.emails.length, 1);
  assert.deepEqual([w.emails[0].kind, w.emails[0].to, w.emails[0].subject], ["confirm_email", "rosa@example.com", "You're booked: Monday, December 7 at 11:00 AM CST"]);
  assert.ok(w.emails[0].text.includes(`https://www.hubricon.com/book?move=${b.token}`));
  assert.ok(w.emails[0].text.includes(`https://www.hubricon.com/start?meet=${b.token}`), "and the booking's own link for an invoice export");
  assert.equal(w.texts.length, 0);

  // the pipeline entry the founder's alert reads, and the alert sent at once
  const ev = w.store.state.events.at(-1);
  assert.equal(ev.kind, "meet_booked");
  assert.deepEqual(ev.payload, { business: "Trinity Produce Co.", city: null, meet: m.id, starts_at: at, source: "site", application: id, industry: "wholesale", revenue: "1m_5m", team: "11_50", start: "month", pain: PAIN,
    said: { industry: "Wholesale or distribution", revenue: "$1 million to $5 million", team: "11 to 50", start: "Within a month", software: "Accounting software and an ordering app, about $600 a month" } });
  assert.equal(w.told, 1);
  assert.equal(founderAlerts({ events: [ev] }, { now: NOW })[0].url, `/admin#meet=${m.id}`);

  // the booked time is gone for the next visitor; the same application cannot book twice
  const next = await apply(w, { contact: { ...CONTACT, email: "ana@example.com", business: "Next Up Foods" } });
  assert.ok(!next.last.data.times.some((t) => t.at === at));
  const taken = await w.post({ book: { application: next.id, at } });
  assert.equal(taken.status, 409);
  assert.equal(taken.data.say, "That time was just taken. Pick another.");
  assert.ok(taken.data.times.length > 0 && !taken.data.times.some((t) => t.at === at), "with the times still open");
  const again = await w.post({ book: { application: id, at: last.data.times[7].at } });
  assert.equal(again.status, 409);
  assert.equal(again.data.booked.at, at, "a second press is answered with the booking they have");
  assert.equal(w.store.state.meets.length, 1);
  assert.equal(w.emails.length, 1);

  // /book/confirmed opened later from the email's link: the same booking, by its token
  const seen = await w.post({ booking: { token: b.token } });
  assert.deepEqual([seen.status, seen.data.booked.at, seen.data.booked.business, seen.data.booked.token], [200, at, "Trinity Produce Co.", b.token]);
  assert.equal((await w.post({ booking: { token: `${b.token.slice(0, 20)}${b.token[20] === "A" ? "B" : "A"}${b.token.slice(21)}` } })).status, 404, "a changed token opens nothing");
});

test("(a) a text goes out only when texts are on AND the box was ticked with a number", async () => {
  const on = { ...base, sms: { enabled: true } };
  const book = async (w, opts) => { const { id, first, last } = await apply(w, opts); const r = await w.post({ book: { application: id, at: last.data.times[0].at } }); return { first, booked: r.data.booked }; };

  const yes = world({ config: on });
  const a = await book(yes, { consent: true });
  assert.equal(a.first.data.sms, true, "the page is told texts are on, so the box says so");
  assert.deepEqual(yes.emails.map((m) => m.kind), ["confirm_email"]);
  assert.deepEqual(yes.texts.map((m) => [m.kind, m.to]), [["confirm_sms", "2145550101"]]);
  assert.match(yes.texts[0].body, /^Hubricon: your call is booked for Fri, Dec 4 at 1:00 PM CST\. Need a new time\? https:\/\/www\.hubricon\.com\/book\?move=[A-Za-z0-9_-]{64} Reply STOP to end texts\.$/);
  assert.equal(a.booked.sms, true, "and /book/confirmed says to watch for a text as well");
  assert.deepEqual([yes.store.state.applications[0].consent_sms, yes.store.state.applications[0].consent_text, yes.store.state.meets[0].ok_to_text], [true, CONSENT.sms, true]);
  assert.equal(yes.store.state.applications[0].consent_at, NOW.toISOString());

  const unticked = world({ config: on });
  const u = await book(unticked, { consent: false });
  assert.deepEqual([unticked.emails.length, unticked.texts.length, u.booked.sms, u.booked.reminders], [1, 0, false, false], "the box left alone: the confirmation by email, and no text, ever");
  assert.deepEqual([unticked.store.state.applications[0].consent_email, unticked.store.state.applications[0].consent_sms, unticked.store.state.applications[0].consent_text, unticked.store.state.meets[0].ok_to_text], [false, false, null, false]);

  const noNumber = world({ config: on });
  await book(noNumber, { consent: true, contact: { ...CONTACT, phone: "" } });
  assert.deepEqual([noNumber.emails.length, noNumber.texts.length, noNumber.store.state.meets[0].ok_to_text], [1, 0, false]);

  // ticked while texts were off (the box said email only), and texts turned on afterwards: still no text
  const before = world({ config: base });
  const { id, last } = await apply(before, { consent: true });
  const later = bookMail({ config: on, env: {}, sendEmail: async () => ({ ok: true }), sendSms: async (m) => { before.texts.push(m); return { ok: true }; } });
  const res = await handleBook(new Request("https://www.hubricon.com/api/book", { method: "POST", body: JSON.stringify({ book: { application: id, at: last.data.times[0].at } }) }),
    { store: before.store, config: on, mail: later, now: () => NOW, ip: "203.0.113.200", tokenOf: (m) => meetToken(SECRET, { id: m.id, startsAt: m.starts_at }) });
  assert.equal(res.status, 200);
  assert.equal(before.texts.length, 0, "they never said yes to a text");
});

test("(b) an applicant under a minimum, when one is set, is never sent a time: not on the last screen, not by asking, not by booking", async () => {
  const w = world({ config: { ...base, min_annual_revenue_usd: 250000 } });
  const { id, last } = await apply(w, { revenue: "under_250k", consent: true });
  assert.equal(last.status, 200);
  assert.deepEqual(last.data, { qualified: false, go: "/book/not-a-fit" });
  assert.equal(w.store.state.applications[0].status, "not_qualified");
  assert.equal(w.store.state.applications[0].pain, PAIN, "the application is saved, for the day the minimum changes");
  assert.deepEqual(w.kinds(), ["application_started", "application_submitted", "application_not_qualified"]);
  // asking for the times, and trying a time that is in fact open
  const ask = await w.post({ times: { application: id } });
  assert.deepEqual([ask.status, ask.data.go], [403, "/book/not-a-fit"]);
  const tried = await w.post({ book: { application: id, at: "2026-12-04T19:00:00.000Z" } });
  assert.deepEqual([tried.status, tried.data.go], [403, "/book/not-a-fit"]);
  assert.equal(w.store.state.meets.length, 0);
  assert.equal(w.emails.length + w.texts.length, 0);
  assert.equal(w.told, 0);
  // not one answer in the whole conversation carried a time
  assert.ok(w.said.length >= 9);
  for (const answer of w.said) { assert.doesNotMatch(answer, ISO); assert.ok(!("times" in JSON.parse(answer)), answer); }

  // nor does an application that was never finished, one that does not exist, or a request with none at all
  const half = world();
  const { data } = await half.post({ apply: CONTACT });
  assert.equal((await half.post({ times: { application: data.application.id } })).status, 403);
  assert.equal((await half.post({ book: { application: data.application.id, at: "2026-12-04T19:00:00.000Z" } })).status, 403);
  assert.equal((await half.post({ times: { application: "00000000-0000-4000-b000-000000000099" } })).status, 404);
  assert.equal((await half.post({ times: {} })).status, 404);
  assert.equal((await half.post({ apply: { id: data.application.id, ...Object.assign({}, ...SCREENS("1m_5m")), done: true } })).status, 422, "the last screen without its answer decides nothing");
  for (const answer of half.said) assert.doesNotMatch(answer, ISO);
  assert.equal(half.store.state.meets.length, 0);

  // the minimum is the settings' own: raised, the same answers no longer qualify
  const strict = world({ config: { ...base, min_annual_revenue_usd: 5000000 } });
  assert.deepEqual((await apply(strict, { revenue: "1m_5m" })).last.data, { qualified: false, go: "/book/not-a-fit" });
  assert.equal((await apply(strict, { revenue: "5m_20m", contact: { ...CONTACT, email: "b@example.com" } })).last.data.qualified, true);
});

test("(c) a booking is moved by its own link, and cancelled by it: each writes its event, and the time opens again", async () => {
  const w = world();
  const { id, last } = await apply(w, { consent: true });
  const first = last.data.times[0].at;
  const { data: { booked } } = await w.post({ book: { application: id, at: first } });
  const [m] = w.store.state.meets;

  // /book?move=<token>: the open times, without the one they hold
  w.now = new Date("2026-12-04T16:30:00Z");
  const open = await w.post({ times: { token: booked.token } });
  assert.deepEqual([open.status, open.data.move, open.data.current.at, open.data.business], [200, true, first, "Trinity Produce Co."]);
  assert.ok(!open.data.times.some((t) => t.at === first));
  const same = await w.post({ move: { token: booked.token, at: first } });
  assert.deepEqual([same.status, same.data.say], [409, "That is the time you already have. Pick another, or keep it."]);
  const to = open.data.times.find((t) => t.at === "2026-12-08T16:00:00.000Z").at;
  const moved = await w.post({ move: { token: booked.token, at: to } });
  assert.equal(moved.status, 200);
  assert.deepEqual([moved.data.booked.at, moved.data.booked.moved], [to, true]);
  assert.equal(w.store.state.meets.length, 1, "the same booking, at a new time");
  assert.deepEqual([m.starts_at, m.moved_at], [to, w.now.toISOString()]);
  assert.equal(readMeetToken(SECRET, moved.data.booked.token, { now: w.now }), m.id);
  const ev = w.store.state.events.at(-1);
  assert.equal(ev.kind, "call_rescheduled");
  assert.deepEqual(ev.payload, { business: "Trinity Produce Co.", meet: m.id, from: first, starts_at: to, source: "site" });
  // the visitor is confirmed at the new time, once; the founder is told
  assert.deepEqual(w.emails.map((x) => [x.kind, x.to, x.subject]), [
    ["confirm_email", "rosa@example.com", "You're booked: Friday, December 4 at 1:00 PM CST"],
    ["confirm_email", "rosa@example.com", "Your call is moved: Tuesday, December 8 at 10:00 AM CST"],
    ["notice_moved", "founder@example.com", "A call was moved: Trinity Produce Co."],
  ]);
  // the time they left is open again, and the one they took is not
  const other = await apply(w, { contact: { ...CONTACT, email: "ana@example.com", business: "Next Up Foods" } });
  assert.ok(other.last.data.times.some((t) => t.at === first) && !other.last.data.times.some((t) => t.at === to));
  assert.equal((await w.post({ move: { token: booked.token, at: "2026-12-06T16:00:00.000Z" } })).status, 409, "a Sunday is not a time");
  assert.equal((await w.post({ move: { token: "x".repeat(64), at: to } })).status, 404);

  // cancel, from /book/confirmed
  w.now = new Date("2026-12-05T15:00:00Z");
  const cancelled = await w.post({ cancel: { token: moved.data.booked.token } });
  assert.deepEqual([cancelled.status, cancelled.data], [200, { cancelled: true, application: id }], "with the application, so the page can offer its times again");
  assert.equal(m.cancelled_at, w.now.toISOString());
  assert.equal(w.store.state.events.at(-1).kind, "call_cancelled");
  assert.deepEqual(w.store.state.events.at(-1).payload, { business: "Trinity Produce Co.", meet: m.id, starts_at: to, source: "site" });
  assert.deepEqual([w.emails.at(-1).kind, w.emails.at(-1).to, w.emails.at(-1).subject], ["notice_cancelled", "founder@example.com", "A call was cancelled: Trinity Produce Co."]);
  assert.deepEqual((await w.post({ cancel: { token: moved.data.booked.token } })).data, { cancelled: true }, "pressed twice, it is still just cancelled");
  assert.equal(w.kinds().filter((k) => k === "call_cancelled").length, 1);
  assert.deepEqual((await w.post({ booking: { token: moved.data.booked.token } })).data, { cancelled: true }, "the booking's link now says so");
  assert.equal((await w.post({ move: { token: moved.data.booked.token, at: first } })).status, 404, "a cancelled call cannot be moved");
  assert.equal((await w.post({ cancel: { token: "nope" } })).status, 404);
  // the time is open again, nothing more is ever sent for it, and they can book again without a second form
  w.now = new Date("2026-12-07T16:00:00Z");
  const before = w.emails.length;
  const pass = await w.post({ task: "reminders" }, { headers: { "x-booking-secret": CRON } });
  assert.deepEqual([pass.status, pass.data.sent], [200, []]);
  assert.equal(w.emails.length, before);
  assert.deepEqual([w.store.state.applications[0].status, w.store.state.applications[0].meet_id], ["qualified", null]);
  const back = await w.post({ times: { application: id } });
  assert.ok(back.data.times.some((t) => t.at === to));
  assert.equal((await w.post({ book: { application: id, at: to } })).status, 200);
  assert.equal(w.store.state.meets.filter((x) => !x.cancelled_at).length, 1);
});

test("a move that loses its time to someone else in the same second says so, and keeps the call it had", async () => {
  const w = world(), ip = { ip: "198.51.100.77" };
  const { id, last } = await apply(w);
  const [first, , to] = last.data.times.map((t) => t.at);
  const { data: { booked } } = await w.post({ book: { application: id, at: first } }, ip);
  const real = w.store.putMeet;
  w.store.putMeet = async () => { throw new Error('duplicate key value violates unique constraint "meets_site_time_once"'); };
  const lost = await w.post({ move: { token: booked.token, at: to } }, ip);
  assert.deepEqual([lost.status, lost.data.say], [409, "That time was just taken. Pick another."]);
  assert.ok(lost.data.times.length > 0, "with the times still open");
  w.store.putMeet = real;
  assert.equal((await w.post({ booking: { token: booked.token } }, ip)).data.booked.at, first);
});

test("the reminders: sent by the scheduler's pass, once each, and a no-show follow-up only after the explicit mark", async () => {
  const w = world({ config: { ...base, sms: { enabled: true } } });
  const { id, last } = await apply(w, { consent: true });
  const at = "2026-12-08T16:00:00.000Z";
  const { data: { booked } } = await w.post({ book: { application: id, at } });
  const [m] = w.store.state.meets;
  const pass = (headers = { "x-booking-secret": CRON }) => w.post({ task: "reminders" }, { headers });
  const kinds = () => [...w.emails, ...w.texts].map((x) => x.kind);
  assert.deepEqual(kinds(), ["confirm_email", "confirm_sms"], "the confirmation went with the booking itself");
  assert.equal((await pass({})).status, 401, "the pass needs its secret");
  assert.deepEqual((await pass()).data, { checked: 1, sent: [] }, "a pass right after the booking sends nothing twice");

  w.now = new Date("2026-12-07T16:02:00Z");
  assert.deepEqual((await pass()).data, { checked: 1, sent: [{ meet: m.id, key: "day_before_email" }] });
  assert.deepEqual((await pass({ authorization: `Bearer ${CRON}` })).data.sent, [], "the next pass does not send it again");
  w.now = new Date("2026-12-08T14:05:00Z");
  assert.deepEqual((await pass()).data.sent, [{ meet: m.id, key: "morning_sms" }]);
  w.now = new Date("2026-12-08T15:47:00Z");
  assert.deepEqual((await pass()).data.sent, [{ meet: m.id, key: "soon_sms" }]);
  assert.deepEqual((await pass()).data.sent, []);
  assert.deepEqual(kinds(), ["confirm_email", "day_before_email", "confirm_sms", "morning_sms", "soon_sms"]);
  assert.ok(w.texts.at(-1).body.includes(`Join: ${JOIN}`), "the last text carries the way in");
  for (const x of [...w.emails, ...w.texts]) assert.ok((x.body ?? x.text).includes(`https://www.hubricon.com/book?move=`), `${x.kind}: the reschedule link`);

  // the call passes. Nothing knows whether they came, so nothing is sent
  w.now = new Date("2026-12-08T17:00:00Z");
  assert.deepEqual((await pass()).data.sent, []);
  // the mark, by the call's id, behind the same secret: one follow-up, with the link to pick a new time
  assert.equal((await w.post({ task: "no_show", meet: m.id })).status, 401);
  const marked = await w.post({ task: "no_show", meet: m.id }, { headers: { "x-booking-secret": CRON } });
  assert.deepEqual(marked.data, { marked: true, sent: ["no_show_email"] });
  assert.equal(m.no_show_at, w.now.toISOString());
  assert.equal(w.store.state.events.at(-1).kind, "call_no_show");
  assert.deepEqual([w.emails.at(-1).kind, w.emails.at(-1).subject], ["no_show_email", "We missed you. Pick a new time."]);
  const rebook = w.emails.at(-1).text.match(/https:\/\/www\.hubricon\.com\/book\?move=([A-Za-z0-9_-]{64})/)[1];
  // then nothing more, however many passes run, and however often it is marked
  w.now = new Date("2026-12-09T15:00:00Z");
  assert.deepEqual((await pass()).data.sent, []);
  assert.deepEqual((await w.post({ task: "no_show", meet: m.id }, { headers: { "x-booking-secret": CRON } })).data.sent, []);
  assert.equal(w.emails.filter((x) => x.kind === "no_show_email").length, 1);
  assert.equal((await w.post({ task: "no_show", meet: "00000000-0000-4000-a000-000000000099" }, { headers: { "x-booking-secret": CRON } })).status, 404);
  assert.equal((await w.post({ task: "sweep" }, { headers: { "x-booking-secret": CRON } })).status, 400);

  // the rebook link picks a new time for the same booking, which is then confirmed and reminded like any other
  const open = await w.post({ times: { token: rebook } });
  assert.equal(open.status, 200);
  const again = await w.post({ move: { token: rebook, at: open.data.times.at(-1).at } });
  assert.equal(again.status, 200);
  assert.deepEqual([m.no_show_at, m.starts_at], [null, open.data.times.at(-1).at]);
  assert.equal(w.emails.at(-2).subject.startsWith("Your call is moved: "), true);
  assert.equal(booked.token.length, 64);
  assert.ok(last.data.times.length > 0);
});

test("(d) no page, email or text a visitor reads names a person, an invented business or another company, or carries a dash", async () => {
  const BANNED = [/Hagen/, /Simmons/, /Henderson Supply/, /Acme Foods/, /invented example/i, /Dallas/, /Texas/, /\bHS\b/, /[—–]|&mdash;|&ndash;/];
  const OTHERS = /QuickBooks|Xero|Cin7|Shopify|HubSpot|Choco|Palantir|Google Meet|Zoom|Calendly|ChatGPT|Gemini|Claude\b/;
  const HYPE = /\b(revolutionary|seamless|best-in-class|cutting-edge|game-changing|next-generation|innovative|world-class|powerful|robust|leverage|unlock|empower|streamline)/i;
  // the one mailbox the funnel writes from and gives as its contact is an address, not a name (the founder,
  // 2026-12-15); the name itself, in any case, stays out of everything a visitor reads
  const clean = (what, raw) => {
    const text = raw.split("hagen.simmons@hubricon.com").join("");
    assert.doesNotMatch(text, /hagen|simmons/i, what);
    for (const re of BANNED) assert.doesNotMatch(text, re, what);
    assert.doesNotMatch(text, OTHERS, what);
    assert.doesNotMatch(text, HYPE, what);
    assert.doesNotMatch(text, /\b(made|makes) you \$/, `${what}: a month brings sales or savings, it does not "make" a sum`);
  };
  // the pages as served, and the script and the sheet that draw them
  for (const f of ["book.html", "book/confirmed.html", "book/not-a-fit.html", "assets/book.js", "assets/book.css", "data/booking.json"]) clean(f, read(f));
  for (const f of ["book.html", "book/confirmed.html", "book/not-a-fit.html"]) {
    const main = read(f).slice(read(f).indexOf("<main"), read(f).indexOf("</main>"));
    assert.doesNotMatch(main.replace(/>Google Calendar<\/a>|>Outlook<\/a>|>Apple or other \(\.ics\)<\/a>/g, ">"), /Google|Outlook|Apple|Microsoft/, `${f}: a calendar's own name on its own button, and nowhere else`);
    assert.doesNotMatch(main, /type="file"/, `${f}: no upload in the booking flow`);
  }
  // every message there is, composed every way it can be
  const links = [linksOf("T".repeat(64), base.site), linksOf(null)];
  const meets = [{}, { moved_at: "2026-12-05T16:00:00.000Z" }, { meet_link: null }, { first_name: null }, { tz: "America/Los_Angeles" }].map((over) => ({ id: "00000000-0000-4000-a000-000000000001", business: "Trinity Produce Co.",
    first_name: "Rosa", email: "rosa@example.com", phone: "2145550101", tz: "America/Chicago", starts_at: "2026-12-08T16:00:00.000Z", created_at: NOW.toISOString(), meet_link: LINK, ok_to_text: true, reminders_ok: true, ...over }));
  let composed = 0;
  for (const key of KEYS) for (const meet of meets) for (const l of links) for (const now of [NOW, new Date("2026-12-08T06:00:00Z")]) {
    const m = compose(key, meet, { now, links: l, contact: base.contact_email });
    clean(key, m.body ?? `${m.subject}\n${m.text}\n${m.html}`.replaceAll(LINK, ""));
    composed++;
  }
  assert.equal(composed, KEYS.length * meets.length * links.length * 2);
  // and everything that was actually said and sent in a whole conversation: booked, moved, missed, cancelled, turned away
  const w = world({ config: { ...base, sms: { enabled: true }, video: { call_url: "https://media.example/call.mp4", before_call_url: "https://media.example/before.mp4" } } });
  const { id, last } = await apply(w, { consent: true });
  const { data: { booked } } = await w.post({ book: { application: id, at: last.data.times[0].at } });
  await w.post({ move: { token: booked.token, at: last.data.times[8].at } });
  await w.post({ task: "no_show", meet: w.store.state.meets[0].id }, { headers: { "x-booking-secret": CRON } });
  await w.post({ cancel: { token: booked.token } });
  await w.post({ book: { application: id, at: "2026-12-01T16:00:00.000Z" } });
  assert.equal((await apply(w, { industry: "health", contact: { ...CONTACT, email: "other@example.com" } })).last.data.qualified, false);
  await w.post({ apply: { first: "", email: "x", business: "" } });
  await w.post({ at: "2026-12-04T19:00:00.000Z" });
  assert.ok(w.emails.length >= 4 && w.texts.length >= 2);
  for (const m of w.emails.filter((x) => !x.kind.startsWith("notice_"))) clean(`sent ${m.kind}`, `${m.subject}\n${m.text}\n${m.html}`.replaceAll(LINK, ""));
  for (const m of w.texts) clean(`sent ${m.kind}`, m.body.replaceAll(LINK, ""));
  for (const answer of w.said) clean("an answer from the server", answer.replaceAll(LINK, "").replaceAll(encodeURIComponent(LINK), ""));
  assert.match(booked.calendar.ics, /SUMMARY:Hubricon: your 20-minute call/);
});


test("(e) the deck for a booked call opens on what the visitor wrote when they applied, and never overwrites the call", async () => {
  const w = world();
  const { id, last } = await apply(w);
  assert.equal((await w.post({ book: { application: id, at: last.data.times[0].at } })).status, 200);
  const meet = w.store.state.meets[0];
  const deck = await demoFor(w.store, meet.id);
  assert.deepEqual(deck.applied, { pain: PAIN, software: "Accounting software and an ordering app, about $600 a month" });
  // their words answer the discovery's own questions, so nobody is asked twice
  const opened = withApplied({}, deck.applied);
  assert.deepEqual(opened, { gaps: PAIN, tool: "Accounting software and an ordering app, about $600 a month" });
  assert.ok(readAnswers(answersOf(opened)), "and they save to the learning room as typed answers do");
  // what was typed on the call stays; a call booked by phone has no application and changes nothing
  assert.deepEqual(withApplied({ gaps: "They said it differently on the call." }, deck.applied).gaps, "They said it differently on the call.");
  assert.deepEqual(withApplied({ tool: "x" }, null), { tool: "x" });
  // a long answer is cut at a word so it still saves
  const long = withApplied({}, { pain: "word ".repeat(120) }).gaps;
  assert.ok(long.length <= 300 && long.endsWith("..."));
});
