// What a booked call is sent, and when (lib/book_mail.js): the schedule, the words, and the sender. Every visitor,
// address and number here is invented, every day is fixed, and nothing is sent: the senders are fakes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { linksOf } from "./book.js";
import { DEFAULT_FROM, KEYS, bookMail, bookingConfig, compose, composeNotice, schedule, whenSaid } from "./book_mail.js";
import { memoryCaller } from "./caller_data.js";

const config = bookingConfig();
const BOOKED = "2026-12-04T16:00:00.000Z";                 // a Friday, 10:00 in Chicago
const START = "2026-12-08T16:00:00.000Z";                  // the Tuesday after, 10:00 in Chicago
const at = (iso) => new Date(iso);
const meet = (over = {}) => ({ id: "00000000-0000-4000-a000-000000000001", business: "Trinity Produce Co.", first_name: "Rosa", email: "rosa@example.com", phone: "2145550101",
  tz: "America/Chicago", starts_at: START, created_at: BOOKED, meet_link: "https://meet.google.com/abc-defg-hij", ok_to_text: true, reminders_ok: true, source: "site", ...over });
const keys = (m, when, opts) => schedule(m, at(when), opts).map((x) => x.key);
const LINKS = linksOf("TOKEN", config.site);

test("the schedule: the confirmation at once, the day before by email, the morning and the last 15 minutes by text", () => {
  const on = { sms: true };
  assert.deepEqual(schedule(meet(), at(BOOKED), on), [{ key: "confirm_email", channel: "email", slot: START }, { key: "confirm_sms", channel: "sms", slot: START }]);
  assert.deepEqual(keys(meet(), "2026-12-04T16:00:59.000Z", on), ["confirm_email", "confirm_sms"], "within a minute of booking");
  assert.deepEqual(keys(meet(), "2026-12-04T18:00:00.000Z", on), [], "two hours on, a confirmation never sent is not sent late");
  assert.deepEqual(keys(meet(), "2026-12-07T15:59:00.000Z", on), [], "a minute before the day before: nothing yet");
  assert.deepEqual(keys(meet(), "2026-12-07T16:00:00.000Z", on), ["day_before_email"]);
  assert.deepEqual(keys(meet(), "2026-12-08T03:00:00.000Z", on), ["day_before_email"], "still owed overnight, if no pass ran");
  // the morning of: 8:00 on their own clock (14:00 UTC in Chicago in December), until an hour before the call
  assert.deepEqual(keys(meet(), "2026-12-08T13:59:00.000Z", on), ["day_before_email"]);
  assert.deepEqual(keys(meet(), "2026-12-08T14:00:00.000Z", on), ["morning_sms"], "from two hours before, the day-before email is no longer sent");
  assert.deepEqual(keys(meet(), "2026-12-08T15:00:00.000Z", on), [], "inside the last hour the morning text would only crowd the next one");
  assert.deepEqual(keys(meet(), "2026-12-08T15:44:00.000Z", on), []);
  assert.deepEqual(keys(meet(), "2026-12-08T15:45:00.000Z", on), ["soon_sms"], "15 minutes before");
  assert.deepEqual(keys(meet(), "2026-12-08T15:59:00.000Z", on), ["soon_sms"]);
  assert.deepEqual(keys(meet(), START, on), [], "once the call starts, nothing");
  assert.deepEqual(keys(meet(), "2026-12-09T16:00:00.000Z", on), [], "and nothing after it, unless it is marked a no-show");
  // their own morning: a visitor in Los Angeles hears at 8:00 there, which is the call's own hour, so not at all
  assert.deepEqual(keys(meet({ tz: "America/Los_Angeles" }), "2026-12-08T15:00:00.000Z", on), []);
  assert.deepEqual(keys(meet({ tz: "America/New_York" }), "2026-12-08T13:00:00.000Z", on), ["day_before_email", "morning_sms"], "8:00 in New York");
  assert.deepEqual(keys(meet({ tz: "Mars/Olympus" }), "2026-12-08T14:00:00.000Z", on), ["morning_sms"], "an unknown zone falls back to the host's");
  assert.ok(schedule(meet(), at("2026-12-08T15:50:00.000Z"), on).every((m) => KEYS.includes(m.key)));
});

test("a call booked close in is not reminded of what it was just told", () => {
  const on = { sms: true };
  // booked on the morning of the call, for that afternoon
  const same = meet({ created_at: "2026-12-08T15:00:00.000Z", starts_at: "2026-12-08T19:00:00.000Z" });
  assert.deepEqual(keys(same, "2026-12-08T15:00:30.000Z", on), ["confirm_email", "confirm_sms"]);
  assert.deepEqual(keys(same, "2026-12-08T17:30:00.000Z", on), [], "no day-before email and no morning text: the confirmation was this morning");
  assert.deepEqual(keys(same, "2026-12-08T18:50:00.000Z", on), ["soon_sms"]);
  // a call moved to a new time is confirmed again, for the new time, and reminded from there
  const moved = meet({ moved_at: "2026-12-05T16:00:00.000Z", starts_at: "2026-12-09T16:00:00.000Z" });
  assert.deepEqual(schedule(moved, at("2026-12-05T16:00:10.000Z"), on).map((m) => [m.key, m.slot]), [["confirm_email", "2026-12-09T16:00:00.000Z"], ["confirm_sms", "2026-12-09T16:00:00.000Z"]]);
  assert.deepEqual(keys(moved, "2026-12-08T16:00:00.000Z", on), ["day_before_email"]);
});

test("a text is only ever due for someone who ticked the box, with a number, while texts are on", () => {
  const soon = "2026-12-08T15:50:00.000Z", morning = "2026-12-08T14:30:00.000Z";
  assert.deepEqual(keys(meet(), soon, { sms: true }), ["soon_sms"]);
  assert.deepEqual(keys(meet(), soon, { sms: false }), [], "texts off: no text");
  assert.deepEqual(keys(meet(), soon), [], "texts are off unless the sender says they are on");
  assert.deepEqual(keys(meet({ ok_to_text: false }), soon, { sms: true }), [], "the box not ticked: no text");
  assert.deepEqual(keys(meet({ ok_to_text: "yes" }), soon, { sms: true }), [], "only a true yes counts");
  assert.deepEqual(keys(meet({ phone: null }), soon, { sms: true }), [], "no number: no text");
  assert.deepEqual(keys(meet({ phone: "555" }), morning, { sms: true }), []);
  assert.deepEqual(keys(meet({ ok_to_text: false }), BOOKED, { sms: true }), ["confirm_email"], "the confirmation still comes by email");
  // the day-before email is a reminder too: it needs the box. The confirmation does not.
  assert.deepEqual(keys(meet({ reminders_ok: false, ok_to_text: false }), "2026-12-07T16:00:00.000Z", { sms: true }), []);
  assert.deepEqual(keys(meet({ reminders_ok: false, ok_to_text: false }), BOOKED, { sms: true }), ["confirm_email"]);
  assert.deepEqual(keys(meet({ email: null }), BOOKED, { sms: true }), ["confirm_sms"]);
});

test("a cancelled call is owed nothing; a no-show is owed one follow-up, and only once it is marked", () => {
  const on = { sms: true };
  for (const when of [BOOKED, "2026-12-07T16:00:00.000Z", "2026-12-08T14:00:00.000Z", "2026-12-08T15:50:00.000Z"]) assert.deepEqual(keys(meet({ cancelled_at: "2026-12-04T17:00:00.000Z" }), when, on), []);
  // nothing guesses who showed: a call that simply passed is sent nothing
  assert.deepEqual(keys(meet(), "2026-12-08T17:00:00.000Z", on), []);
  const missed = meet({ no_show_at: "2026-12-08T16:30:00.000Z" });
  assert.deepEqual(schedule(missed, at("2026-12-08T16:30:00.000Z"), on), [{ key: "no_show_email", channel: "email", slot: "once" }], "one follow-up, by email, whether or not the box was ticked");
  assert.deepEqual(keys(meet({ no_show_at: "2026-12-08T16:30:00.000Z", reminders_ok: false, ok_to_text: false }), "2026-12-08T16:31:00.000Z", on), ["no_show_email"]);
  assert.deepEqual(keys(missed, "2026-12-16T16:30:00.000Z", on), [], "a week on, it is too late to send");
  assert.deepEqual(keys(meet({ no_show_at: "2026-12-08T16:30:00.000Z", cancelled_at: "2026-12-08T16:40:00.000Z" }), "2026-12-08T16:45:00.000Z", on), []);
  assert.deepEqual(schedule(null, at(BOOKED)), []);
  assert.deepEqual(schedule(meet({ starts_at: "soon" }), at(BOOKED)), []);
});

test("the words: every message carries the way to reschedule, in the visitor's own time, signed by the company", () => {
  const now = at("2026-12-07T16:00:00.000Z");
  const all = KEYS.map((k) => [k, compose(k, meet(), { now, links: LINKS, contact: config.contact_email })]);
  for (const [k, m] of all) {
    const words = m.body ?? `${m.subject}\n${m.text}\n${m.html}`;
    assert.ok(words.includes("https://www.hubricon.com/book?move=TOKEN"), `${k}: the reschedule link`);
    assert.doesNotMatch(words, /undefined|null|\[object/, k);
    if (m.body) assert.match(m.body, /^Hubricon: /, `${k}: a text says who it is from first`);
    else { assert.ok(m.text.endsWith("Hubricon\nhagen.simmons@hubricon.com"), `${k}: signed by the company`); assert.match(m.html, /<a href="mailto:hagen\.simmons@hubricon\.com"/); }
  }
  const by = Object.fromEntries(all);
  assert.equal(whenSaid(START, "America/Chicago"), "Tuesday, December 8 at 10:00 AM CST");
  assert.equal(by.confirm_email.subject, "You're booked: Tuesday, December 8 at 10:00 AM CST");
  assert.match(by.confirm_email.text, /^Hi Rosa,\n\nYour 20-minute call with our team is booked for Tuesday, December 8 at 10:00 AM CST\.\n\nJoin on Tue, Dec 8 at 10:00 AM CST: https:\/\/www\.hubricon\.com\/join\/00000000-0000-4000-a000-000000000001\n/);
  assert.match(by.confirm_email.text, /Nothing is charged for the call\./);
  assert.match(by.confirm_email.text, /1\. Be on time\. The call is 20 minutes\.\n2\. Have your numbers ready: [^\n]+\n3\. Optional: add your invoice export, so the call runs on your real numbers\. https:\/\/www\.hubricon\.com\/start\?meet=TOKEN/);
  assert.match(by.confirm_email.text, /To cancel, open your booking: https:\/\/www\.hubricon\.com\/book\/confirmed\?m=TOKEN/);
  assert.equal(by.day_before_email.subject, "Your Hubricon call is tomorrow at 10:00 AM CST");
  assert.match(by.day_before_email.text, /A reminder: your 20-minute call with our team is tomorrow, Tuesday, December 8 at 10:00 AM CST\./);
  assert.equal(compose("day_before_email", meet(), { now: at("2026-12-08T06:30:00.000Z"), links: LINKS }).subject, "Your Hubricon call is today at 10:00 AM CST", "sent after midnight, it says today");
  assert.match(by.day_before_email.text, /Join on Tue, Dec 8 at 10:00 AM CST: https/, "the button says when it is for: an email is read days before the call as well as at it");
  assert.equal(by.confirm_sms.body, "Hubricon: your call is booked for Tue, Dec 8 at 10:00 AM CST. Need a new time? https://www.hubricon.com/book?move=TOKEN Reply STOP to end texts.");
  assert.equal(by.morning_sms.body, "Hubricon: your 20-minute call is today at 10:00 AM CST. Need a new time? https://www.hubricon.com/book?move=TOKEN");
  assert.equal(by.soon_sms.body, "Hubricon: your call starts in 15 minutes. Join: https://www.hubricon.com/join/00000000-0000-4000-a000-000000000001 Need a new time? https://www.hubricon.com/book?move=TOKEN");
  assert.equal(by.no_show_email.subject, "We missed you. Pick a new time.");
  assert.match(by.no_show_email.text, /We had a call set for Tuesday, December 8 at 10:00 AM CST and didn't connect\.\n\n[^\n]+pick a new time here: https:\/\/www\.hubricon\.com\/book\?move=TOKEN\n\nThis is the only note we'll send about it\./);
  // in their own zone, a moved call, and a call with no link yet
  assert.equal(compose("confirm_email", meet({ tz: "America/Los_Angeles", moved_at: BOOKED }), { now, links: LINKS }).subject, "Your call is moved: Tuesday, December 8 at 8:00 AM PST");
  assert.match(compose("confirm_sms", meet({ moved_at: BOOKED }), { now, links: LINKS }).body, /^Hubricon: your call is moved to Tue, Dec 8 at 10:00 AM CST\./);
  assert.match(compose("confirm_email", meet({ meet_link: null }), { now, links: LINKS }).text, /Join on Tue, Dec 8 at 10:00 AM CST: https:\/\/www\.hubricon\.com\/join\//);
  assert.match(compose("soon_sms", meet({ meet_link: null }), { now, links: LINKS }).body, /starts in 15 minutes\. Join: https:\/\/www\.hubricon\.com\/join\/\S+ Need a new time\?/);
  // with no token to seal a link (CHECKOUT_TOKEN_SECRET not set), the way to reschedule is still said
  const bare = compose("confirm_email", meet(), { now, links: linksOf(null), contact: config.contact_email });
  assert.match(bare.text, /Need a different time\? Reply to this email and we'll move it\./);
  assert.doesNotMatch(bare.text, /Optional: add your invoice export|To cancel, open your booking/);
  assert.match(compose("morning_sms", meet(), { now, links: linksOf(null), contact: config.contact_email }).body, /Need a new time\? Email hagen\.simmons@hubricon\.com$/);
  assert.throws(() => compose("made_up", meet(), { now, links: LINKS }), /no such message/);
});

test("nothing a visitor typed as prose is mailed: a first name made of letters, or none", () => {
  const now = at(BOOKED);
  const said = (first) => compose("confirm_email", meet({ first_name: first, business: "FREE MONEY at evil.example" }), { now, links: LINKS });
  assert.match(said("Rosa").text, /^Hi Rosa,/);
  assert.match(said("Mary-Jo O'Neil").text, /^Hi Mary-Jo O'Neil,/);
  assert.match(said("José").text, /^Hi José,/);
  assert.match(said("D’Andre").text, /^Hi D’Andre,/, "a phone types the curly apostrophe");
  for (const bad of ["Visit evil.example/win now", "Rosa <script>", "http://x.example", "x".repeat(60), "", null, "Rosa\nBcc: all@example.com"]) {
    const m = said(bad);
    assert.match(m.text, /^Hi,\n/, String(bad));
    assert.ok(!`${m.subject}${m.text}${m.html}`.includes("evil.example"), "neither the name nor the business they typed rides the email");
  }
  for (const k of KEYS) { const m = compose(k, meet({ business: "FREE MONEY at evil.example" }), { now, links: LINKS }); assert.ok(!JSON.stringify(m).includes("evil.example"), k); }
});

test("the sender: each message once, claimed before it is sent; a send that fails is tried again by the next pass", async () => {
  const store = memoryCaller({});
  const sent = [], texts = [];
  let fail = false;
  const mail = bookMail({ config: { ...config, sms: { enabled: true } }, env: {}, sendEmail: async (m) => { if (fail) return { ok: false, error: "down" }; sent.push(m); return { ok: true }; }, sendSms: async (m) => { texts.push(m); return { ok: true }; } });
  assert.equal(mail.smsOn, true);
  const m = meet();
  assert.deepEqual(await mail.run(store, m, at(BOOKED), { token: "TOKEN" }), ["confirm_email", "confirm_sms"]);
  assert.deepEqual(sent.map((x) => [x.kind, x.to, x.subject]), [["confirm_email", "rosa@example.com", "You're booked: Tuesday, December 8 at 10:00 AM CST"]]);
  assert.deepEqual(texts.map((x) => [x.kind, x.to]), [["confirm_sms", "2145550101"]]);
  assert.ok(sent[0].text.includes("https://www.hubricon.com/book?move=TOKEN") && sent[0].html.includes("https://www.hubricon.com/book?move=TOKEN"));
  // the same pass again, and a second pass a minute later: nothing more
  assert.deepEqual(await mail.run(store, m, at(BOOKED), { token: "TOKEN" }), []);
  assert.deepEqual(await mail.run(store, m, at("2026-12-04T16:01:00.000Z"), { token: "TOKEN" }), []);
  assert.equal(sent.length + texts.length, 2);
  assert.deepEqual(store.state.messages, [{ meet_id: m.id, kind: "confirm_email", slot: START, channel: "email" }, { meet_id: m.id, kind: "confirm_sms", slot: START, channel: "sms" }]);
  // the day before, with the mail down: nothing is recorded as sent, so the next pass sends it
  fail = true;
  assert.deepEqual(await mail.run(store, m, at("2026-12-07T16:00:00.000Z"), { token: "TOKEN" }), []);
  assert.equal(store.state.messages.length, 2);
  fail = false;
  assert.deepEqual(await mail.run(store, m, at("2026-12-07T16:05:00.000Z"), { token: "TOKEN" }), ["day_before_email"]);
  assert.deepEqual(await mail.run(store, m, at("2026-12-07T16:10:00.000Z"), { token: "TOKEN" }), []);
  assert.deepEqual(await mail.run(store, m, at("2026-12-08T15:46:00.000Z"), { token: "TOKEN" }), ["soon_sms"]);
  assert.equal(texts.at(-1).body, "Hubricon: your call starts in 15 minutes. Join: https://www.hubricon.com/join/00000000-0000-4000-a000-000000000001 Need a new time? https://www.hubricon.com/book?move=TOKEN");
});

test("texts stay off until the settings and the provider's variables are both there", () => {
  const env = { SMS_PROVIDER_URL: "https://sms.example/send", SMS_PROVIDER_KEY: "k", SMS_FROM: "+12145550000" };
  assert.equal(bookMail({ config, env }).smsOn, false, "data/booking.json has texts off");
  assert.equal(bookMail({ config: { ...config, sms: { enabled: true } }, env: {} }).smsOn, false, "on in the settings, but no provider");
  assert.equal(bookMail({ config: { ...config, sms: { enabled: true } }, env: { ...env, SMS_FROM: "" } }).smsOn, false);
  assert.equal(bookMail({ config: { ...config, sms: { enabled: true } }, env }).smsOn, true);
});

test("the real senders: from Hubricon, quiet with no key, and to the founder alone while TEST_MODE is on", async () => {
  const calls = [];
  const fetchFn = async (url, init) => { calls.push({ url, ...init, body: JSON.parse(init.body) }); return new Response(JSON.stringify({ id: "m1" }), { status: 200 }); };
  const live = { ...config, sms: { enabled: true } };
  const sms = { SMS_PROVIDER_URL: "https://sms.example/send", SMS_PROVIDER_KEY: "sk", SMS_FROM: "+12145550000" };
  const run = async (env, now = BOOKED) => { const store = memoryCaller({}); const sent = await bookMail({ config: live, env, fetchFn }).run(store, meet(), at(now), { token: "TOKEN" }); return { sent, claimed: store.state.messages.length }; };
  assert.equal(DEFAULT_FROM, "Hubricon <hagen.simmons@hubricon.com>");

  // no RESEND_API_KEY: nothing is sent, nothing throws, nothing is recorded as sent
  assert.deepEqual(await run({}), { sent: [], claimed: 0 });
  assert.equal(calls.length, 0);

  // TEST_MODE on (the default): the email goes to FOUNDER_EMAIL with the visitor named in the subject, the text to FOUNDER_PHONE
  assert.deepEqual(await run({ RESEND_API_KEY: "re_x", FOUNDER_EMAIL: "founder@example.com", FOUNDER_PHONE: "(972) 555-0100", ...sms }), { sent: ["confirm_email", "confirm_sms"], claimed: 2 });
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  assert.equal(calls[0].headers.authorization, "Bearer re_x");
  assert.deepEqual(calls[0].body.to, ["founder@example.com"]);
  assert.equal(calls[0].body.subject, "[TEST, meant for rosa@example.com] You're booked: Tuesday, December 8 at 10:00 AM CST");
  assert.equal(calls[0].body.from, "Hubricon <hagen.simmons@hubricon.com>");
  assert.equal(calls[0].body.reply_to, "hagen.simmons@hubricon.com");
  assert.equal(calls[1].url, "https://sms.example/send");
  assert.equal(calls[1].headers.authorization, "Bearer sk");
  assert.equal(calls[1].body.to, "+19725550100");
  assert.equal(calls[1].body.from, "+12145550000");
  assert.match(calls[1].body.body, /^\[TEST, meant for 2145550101\] Hubricon: your call is booked for/);

  // TEST_MODE on with no founder address or number: nothing leaves at all
  calls.length = 0;
  assert.deepEqual(await run({ RESEND_API_KEY: "re_x", ...sms }), { sent: [], claimed: 0 });
  assert.equal(calls.length, 0);

  // live: to the visitor, from the address in BOOKING_EMAIL_FROM
  assert.deepEqual(await run({ TEST_MODE: "off", RESEND_API_KEY: "re_x", BOOKING_EMAIL_FROM: "Hubricon <hello@hubricon.com>", ...sms }), { sent: ["confirm_email", "confirm_sms"], claimed: 2 });
  assert.deepEqual(calls[0].body.to, ["rosa@example.com"]);
  assert.equal(calls[0].body.subject, "You're booked: Tuesday, December 8 at 10:00 AM CST");
  assert.equal(calls[0].body.from, "Hubricon <hello@hubricon.com>");
  assert.equal(calls[0].body.reply_to, "hello@hubricon.com");
  assert.equal(calls[1].body.to, "+12145550101");
  assert.match(calls[1].body.body, /^Hubricon: your call is booked for/);

  // the provider answering no is a send that failed: let go, for the next pass
  const down = async () => new Response("{}", { status: 500 });
  const store = memoryCaller({});
  assert.deepEqual(await bookMail({ config: live, env: { TEST_MODE: "off", RESEND_API_KEY: "re_x", ...sms }, fetchFn: down }).run(store, meet(), at(BOOKED), { token: "TOKEN" }), []);
  assert.equal(store.state.messages.length, 0);
});

test("the founder's notice of a moved or cancelled call goes to FOUNDER_EMAIL, and nowhere without one", async () => {
  const sent = [];
  const sendEmail = async (m) => { sent.push(m); return { ok: true }; };
  assert.deepEqual(await bookMail({ config, env: {}, sendEmail }).notice("cancelled", meet()), { ok: false, error: "FOUNDER_EMAIL not set" });
  await bookMail({ config, env: { FOUNDER_EMAIL: "founder@example.com" }, sendEmail }).notice("moved", meet(), { was: "2026-12-07T16:00:00.000Z" });
  await bookMail({ config, env: { FOUNDER_EMAIL: "founder@example.com" }, sendEmail }).notice("cancelled", meet());
  assert.deepEqual(sent.map((m) => [m.to, m.kind, m.subject, m.text]), [
    ["founder@example.com", "notice_moved", "A call was moved: Trinity Produce Co.", "Trinity Produce Co. moved their call from Monday, December 7 at 10:00 AM CST to Tuesday, December 8 at 10:00 AM CST."],
    ["founder@example.com", "notice_cancelled", "A call was cancelled: Trinity Produce Co.", "Trinity Produce Co. cancelled their call on Tuesday, December 8 at 10:00 AM CST. The time is open again."],
  ]);
  assert.match(composeNotice("moved", meet({ business: "A <b>B</b>" })).html, /A &lt;b&gt;B&lt;\/b&gt;/);
});
