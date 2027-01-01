// The booking funnel's rules (lib/book.js) and its pages (book.html, book/confirmed.html, book/not-a-fit.html), held
// to the settings in data/booking.json. Every visitor, address and number here is invented, and the day is fixed.
// The whole conversation, end to end, is lib/book_funnel.test.mjs; what is sent and when is lib/book_mail.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CONSENT, DAYS_MAX, DAYS_SHOWN, HOURS, NOT_A_FIT, PAGE_TIMES, PAIN_MIN, REQUIRED, bookTimes, calendarOf, daysOf, handleBook, isHoliday, keptOf, linksOf, qualifies, readFields, readKept } from "./book.js";
import { bookingConfig } from "./book_mail.js";
import { MEET_MINUTES } from "./meet.js";
import { importInvoices } from "./importer.js";
import { memoryCaller } from "./caller_data.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const NOW = new Date("2026-12-04T16:00:00Z");   // a Friday, 10:00 in the host's zone
const config = bookingConfig();
const PAGES = ["book.html", "book/confirmed.html", "book/not-a-fit.html"];
const css = () => read("assets/book.css").replace(/\/\*[\s\S]*?\*\//g, "");
const decode = (s) => s.replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ");

test("the open times: this afternoon's hours an hour out, then the next weekday's, none taken", () => {
  assert.deepEqual(bookTimes(NOW).map((t) => t.label), ["1:00 PM today", "2:00 PM today", "3:00 PM today", "4:00 PM today", "10:00 AM Monday", "11:00 AM Monday"]);
  assert.equal(bookTimes(NOW)[0].at, "2026-12-04T19:00:00.000Z");
  assert.deepEqual(bookTimes(new Date("2026-12-05T16:00:00Z")).map((t) => t.day), ["Mon", "Mon", "Mon", "Mon", "Mon", "Mon"], "a Saturday offers Monday");
  const taken = ["2026-12-04T19:10:00.000Z"];
  assert.ok(!bookTimes(NOW, { taken }).some((t) => t.at === "2026-12-04T19:00:00.000Z"), "a call within 20 minutes takes the time");
});

test("the page's times carry their dates, and never run past five business days", () => {
  const page = bookTimes(NOW, { max: PAGE_TIMES });
  assert.equal(page.length, PAGE_TIMES);
  assert.deepEqual([...new Set(page.map((t) => t.date))].slice(0, 5), ["Fri, Dec 4", "Mon, Dec 7", "Tue, Dec 8", "Wed, Dec 9", "Thu, Dec 10"]);
  assert.deepEqual(page.slice(0, 6), bookTimes(NOW), "the soonest six are the same six");
  assert.equal(page[0].dayKey, "2026-12-04");
  // a part day today still counts as a day: five days, not five days' worth of hours
  const five = daysOf(bookTimes(NOW, { max: PAGE_TIMES + HOURS.length }));
  assert.deepEqual([...new Set(five.map((t) => t.date))], ["Fri, Dec 4", "Mon, Dec 7", "Tue, Dec 8", "Wed, Dec 9", "Thu, Dec 10"]);
  assert.equal(five.length, 4 + 4 * HOURS.length);
  assert.equal(new Set(daysOf(five, 3).map((t) => t.dayKey)).size, 3);
  assert.deepEqual([DAYS_SHOWN, DAYS_MAX], [3, 5]);
});

test("no call is offered on New Year's Day, July 4, Thanksgiving or Christmas Day", () => {
  const daysFrom = (iso) => [...new Set(bookTimes(new Date(iso), { max: PAGE_TIMES }).map((t) => t.dayKey))];
  assert.deepEqual(daysFrom("2026-12-23T14:00:00Z").slice(0, 3), ["2026-12-23", "2026-12-24", "2026-12-28"], "Christmas Day 2026 is a Friday");
  assert.ok(!daysFrom("2026-12-30T14:00:00Z").includes("2027-01-01"));
  assert.ok(!daysFrom("2027-11-22T14:00:00Z").includes("2027-11-25"));
  assert.deepEqual(["2027-11-18", "2027-11-25", "2029-11-22", "2029-11-29", "2028-07-04", "2026-12-24"].map(isHoliday), [false, true, true, false, true, false]);
});

test("the settings: three days shown, five at most, and no minimum: every size of shop is offered a call (Hagen, 2026-12-21)", () => {
  assert.equal(config.days_shown, DAYS_SHOWN);
  assert.equal(config.days_max, DAYS_MAX);
  assert.equal(config.min_annual_revenue_usd, 0);
  for (const r of config.revenue_ranges) assert.equal(qualifies({ industry: "manufacturing", revenue: r.id }, config), true, r.label);
  assert.deepEqual(config.revenue_ranges.map((r) => r.min_usd), [...config.revenue_ranges.map((r) => r.min_usd)].sort((a, b) => a - b), "the ranges run upward");
  assert.equal(config.contact_email, "hagen.simmons@hubricon.com");
  assert.equal(config.sms.enabled, false, "texts stay off until a provider is set up");
  assert.deepEqual([config.video.call_url, config.video.before_call_url], ["", ""], "no video is named until one is recorded");
});

test("who qualifies: a range whose lower bound is at or above the minimum, and nobody else", () => {
  const at = (min) => config.revenue_ranges.filter((r) => qualifies({ industry: "manufacturing", revenue: r.id }, { ...config, min_annual_revenue_usd: min })).map((r) => r.id);
  assert.deepEqual(at(250000), ["250k_1m", "1m_5m", "5m_20m", "over_20m"]);
  assert.deepEqual(at(1000000), ["1m_5m", "5m_20m", "over_20m"]);
  assert.deepEqual(at(500000), ["1m_5m", "5m_20m", "over_20m"], "a range that starts under the minimum does not qualify, though it reaches past it");
  assert.deepEqual(at(0), config.revenue_ranges.map((r) => r.id));
  assert.equal(qualifies({ industry: "manufacturing", revenue: "made_up" }, config), false);
  assert.equal(qualifies({}, config), false);
  assert.equal(qualifies({ industry: "manufacturing", revenue: "over_20m" }, { ...config, min_annual_revenue_usd: undefined }), false, "no minimum set: nobody is sent a time");
});

test("which trades are offered a call: the ones we sell to, and one that fits no name on the list", () => {
  const taken = config.industries.filter((x) => qualifies({ industry: x.id, revenue: "over_20m" }, config)).map((x) => x.id);
  assert.deepEqual(taken, ["wholesale", "manufacturing", "food", "other"]);
  assert.equal(qualifies({ revenue: "over_20m" }, config), false, "no trade given");
  assert.ok(config.industries.every((x) => typeof x.serve === "boolean"), "each one is decided, never left out by accident");
});

test("an application's fields are checked one by one, each refused in the words the page shows", () => {
  const ok = readFields({ first: "  Rosa ", email: "rosa@example.com", phone: "(214) 555-0101", business: "Trinity  Produce Co.", website: "trinityproduce.example", industry: "wholesale",
    revenue: "1m_5m", team: "11_50", pain: "Every Monday I go through invoices by hand.", software: "", start: "month", tz: "America/Denver", src: "yt-f02" }, config).patch;
  assert.deepEqual(ok, { first_name: "Rosa", email: "rosa@example.com", phone: "2145550101", business: "Trinity Produce Co.", website: "trinityproduce.example", industry: "wholesale",
    revenue: "1m_5m", team: "11_50", pain: "Every Monday I go through invoices by hand.", software: null, start_when: "month", tz: "America/Denver", source_code: "yt-f02" });
  // only what is sent is read, so each screen sends its own
  assert.deepEqual(readFields({ team: "solo" }, config), { patch: { team: "solo" } });
  assert.deepEqual(readFields({}, config), { patch: {} });
  const say = (a) => { const r = readFields(a, config); return [r.status, r.field, r.say]; };
  assert.deepEqual(say({ first: " " }), [422, "first", "What's your first name?"]);
  assert.deepEqual(say({ email: "rosa" }), [422, "email", "That email doesn't look right."]);
  assert.deepEqual(say({ phone: "555-0101" }), [422, "phone", "That number needs 10 digits. Leave it empty to skip it."]);
  assert.deepEqual(readFields({ phone: "" }, config), { patch: { phone: null } }, "the number is optional");
  assert.deepEqual(readFields({ phone: "+1 214 555 0101" }, config), { patch: { phone: "2145550101" } });
  assert.deepEqual(say({ business: "" }), [422, "business", "What's your business called?"]);
  assert.deepEqual(say({ website: "not a site" }), [422, "website", "That website doesn't look right. Leave it empty if you have none."]);
  assert.deepEqual(readFields({ website: "" }, config), { patch: { website: null } }, "the website is optional");
  assert.deepEqual(say({ revenue: "lots" }), [422, "revenue", "Pick your yearly revenue."]);
  assert.deepEqual(say({ industry: "x" }), [422, "industry", "Pick what your business does."]);
  assert.deepEqual(say({ team: 12 }), [422, "team", "Pick your team size."]);
  assert.deepEqual(say({ start: "someday" }), [422, "start", "Pick when you would want to start."]);
  assert.deepEqual(say({ pain: "too short" }), [422, "pain", "Tell us in a sentence what you want gone."]);
  assert.equal("x".repeat(PAIN_MIN).length, 10);
  assert.deepEqual(readFields({ tz: "Mars/Olympus", src: "Not A Code" }, config), { patch: { source_code: null } }, "an unknown zone is left out, and a source that is not a code is dropped");
  assert.deepEqual(REQUIRED.map(([k]) => k), ["first_name", "email", "business", "industry", "revenue", "team", "pain", "start_when"], "the software answer, the number and the website are optional");
});

test("the visitor's calendar: their own copy, with the way in and the way to move it, and nobody's name", () => {
  const meet = { id: "00000000-0000-4000-a000-000000000001", business: "Trinity Produce Co.", first_name: "Rosa", email: "rosa@example.com", starts_at: "2026-12-04T19:00:00.000Z", meet_link: "https://meet.google.com/abc-defg-hij" };
  const links = linksOf("TOKEN", config.site);
  assert.deepEqual(links, { move: "https://www.hubricon.com/book?move=TOKEN", manage: "https://www.hubricon.com/book/confirmed?m=TOKEN", file: "https://www.hubricon.com/start?meet=TOKEN&add=file" });
  assert.deepEqual(linksOf(null), { move: null, manage: null, file: null });
  const cal = calendarOf(meet, { now: NOW, links });
  assert.match(cal.ics, /DTSTART:20261204T190000Z\r\nDTEND:20261204T192000Z/);
  assert.match(cal.ics, /SUMMARY:Hubricon: your 20-minute call/);
  assert.match(cal.ics, /LOCATION:https:\/\/www\.hubricon\.com\/join\/00000000-0000-4000-a000-000000000001/);
  assert.ok(cal.ics.includes("https://www.hubricon.com/book?move=TOKEN"), "the calendar entry carries the way to move it");
  for (const c of [cal.ics.replace(/\\n/g, "\n"), decodeURIComponent(cal.google), decodeURIComponent(cal.outlook)]) assert.ok(c.includes(`Join the video call here when it starts: https://www.hubricon.com/join/${meet.id}`), "the way in, and when it is for");
  assert.ok(!cal.ics.includes("ATTENDEE") && !cal.ics.includes("rosa@example.com"), "their copy: no guest on it");
  assert.match(cal.google, /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE&text=Hubricon%3A%20your%2020-minute%20call&dates=20261204T190000Z\/20261204T192000Z&details=/);
  assert.match(cal.outlook, /^https:\/\/outlook\.live\.com\/calendar\/0\/deeplink\/compose\?path=%2Fcalendar%2Faction%2Fcompose&rru=addevent&subject=Hubricon%3A%20your%2020-minute%20call&startdt=2026-12-04T19%3A00%3A00\.000Z&enddt=2026-12-04T19%3A20%3A00\.000Z/);
  assert.equal(calendarOf({ ...meet, meet_link: null }, { now: NOW }).ics, calendarOf(meet, { now: NOW }).ics, "the way in is the same before any room is set");
});

test("the endpoint: POST only, closed without a store or its settings, and an old request shape books nothing", async () => {
  const store = memoryCaller({});
  const post = (body, deps = {}) => handleBook(new Request("https://www.hubricon.com/api/book", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }), { store, config, now: () => NOW, ip: "198.51.100.1", ...deps });
  assert.equal((await handleBook(new Request("https://www.hubricon.com/api/book"), { store, config })).status, 405);
  assert.equal((await post({ apply: { first: "Rosa" } }, { store: null })).status, 503);
  assert.equal((await post({ apply: { first: "Rosa" } }, { config: null })).status, 503);
  assert.equal((await post("{not json")).status, 400);
  // a time with no application behind it (the page before the funnel, or a script): sent to the application
  const old = await post({ at: "2026-12-04T19:00:00.000Z", first: "Rosa", business: "Trinity Produce Co.", email: "rosa@example.com" });
  assert.equal(old.status, 400);
  assert.deepEqual(await old.json(), { say: "Booking starts with a short application at hubricon.com/book.", go: "/book" });
  assert.equal(store.state.meets.length, 0);
  // a field no person sees, filled in: refused, and nothing is saved
  assert.equal((await post({ apply: { first: "Rosa", email: "rosa@example.com", business: "Trinity Produce Co.", fax: "x" } })).status, 400);
  assert.equal(store.state.applications.length, 0);
  // the scheduler's tasks need the secret, whichever header carries it
  assert.equal((await post({ task: "reminders" })).status, 401);
  assert.equal((await post({ task: "reminders" }, { cronSecret: "s3cret" })).status, 401);
  const withSecret = (headers) => handleBook(new Request("https://www.hubricon.com/api/book", { method: "POST", headers, body: JSON.stringify({ task: "reminders" }) }), { store, config, now: () => NOW, cronSecret: "s3cret" });
  assert.equal((await withSecret({ "x-booking-secret": "s3cret" })).status, 200);
  assert.equal((await withSecret({ authorization: "Bearer s3cret" })).status, 200);
  assert.equal((await withSecret({ "x-booking-secret": "s3cres" })).status, 401);
});

test("too many bookings tried from one address wait", async () => {
  const store = memoryCaller({});
  let last;
  for (let i = 0; i < 9; i++) last = await handleBook(new Request("https://www.hubricon.com/api/book", { method: "POST", body: JSON.stringify({ book: { application: "00000000-0000-4000-b000-000000000099", at: "x" } }) }), { store, config, now: () => NOW, ip: "198.51.100.9" });
  assert.equal(last.status, 429);
  assert.equal((await last.json()).say, "Too many tries. Wait a little and try again.");
});

// ── the drop path, as before: a file added to a booked call from its own link (/start?meet=<token>) ──
const henderson = () => importInvoices(read("scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv")).rows;

test("what a call keeps of a dropped file: counts and two dates, never a row, a name or a dollar", () => {
  const k = keptOf(henderson());
  assert.deepEqual(Object.keys(k).sort(), ["accounts", "asOf", "map"]);
  assert.ok(!/evidence|lines|low|high|finds|\$/.test(JSON.stringify(k)), "no line of the file and no figure in dollars leaves the browser");
  assert.deepEqual(readKept(k), k, "what the page sends reads back unchanged");
  assert.equal(readKept({ ...k, map: "40" }), null, "a map that is not one fails");
  assert.deepEqual(Object.keys(readKept({ ...k, rows: [1, 2] })).sort(), Object.keys(k).sort(), "anything else is dropped");
});

test("a drop is still noted through the same endpoint, with no settings needed", async () => {
  const store = memoryCaller({});
  let told = 0;
  const res = await handleBook(new Request("https://www.hubricon.com/api/book", { method: "POST", body: JSON.stringify({ drop: { accounts: 40, lines: 7195 } }) }),
    { store, hagen: async () => { told++; }, now: () => NOW, ip: "198.51.100.3" });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { noted: true });
  assert.equal(store.state.events[0].kind, "file_dropped");
  assert.equal(told, 1, "the founder's alert goes out at once");
});

// ── the pages ──
test("every page of the funnel: the tab says Hubricon.com, nothing is indexed, and the shell is the shared one", () => {
  for (const f of PAGES) {
    const page = read(f);
    assert.match(page, /<title>Hubricon\.com<\/title>/, f);
    assert.match(page, /<meta property="og:title" content="Hubricon\.com">/, f);
    assert.match(page, /<meta name="twitter:title" content="Hubricon\.com">/, f);
    assert.match(page, /<meta name="robots" content="noindex, nofollow">/, f);
    assert.match(page, /<meta name="referrer" content="no-referrer">/, `${f}: a booking's token never rides a referrer`);
    for (const block of ["head-shell", "nav-funnel", "foot"]) assert.ok(page.includes(`<!-- build:${block} -->`) && page.includes(`<!-- /build:${block} -->`), `${f}: build:${block}`);
    assert.ok(!page.includes("<!-- build:nav -->"), `${f}: the funnel's quiet header, nothing to click away to`);
    // the layout is its own sheet, after the house one, and keeps no palette
    assert.match(page, /<link rel="stylesheet" href="\/assets\/hubricon\.css">\n<!-- \/build:head-shell -->\n<link rel="stylesheet" href="\/assets\/book\.css">/, f);
    assert.match(page, /<script type="module" src="\/assets\/site\.js"><\/script>\n<script defer src="\/_vercel\/insights\/script\.js"><\/script>/, `${f}: the site's own analytics`);
    assert.equal((page.match(/<h1\b/g) ?? []).length >= 1, true, f);
    assert.ok(page.includes(`${MEET_MINUTES} minute`) || f.endsWith("not-a-fit.html"), `${f}: the call's length is lib/meet.js's`);
  }
  assert.doesNotMatch(css(), /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i, "assets/book.css: colours belong in /assets/hubricon.css");
});

test("step 1: one panel, one form: a question for a headline, every field drawn at once, who to follow up with first", () => {
  const page = read("book.html"), words = decode(page);
  assert.match(words, /<h1 id="bk-h1">Interested in solving your problems with Hubricon\?<\/h1>/);
  assert.match(page, /<b>20 minutes with our team\. Nothing charged\.<\/b> <span data-fill="value">[^<]+<\/span>/, "what the demo shows, never the price (2026-12-21: the price comes at the end of the call)");
  assert.match(page, /<p class="bk-crumb">Book a demo <span aria-hidden="true">\/<\/span> <span id="bk-crumb-t">Application<\/span><\/p>/);
  const form = page.match(/<form class="bk-form" id="bk-form" novalidate>([\s\S]*?)<\/form>/)[1];
  // who to follow up with first, then the four choices, then their own words, then the reminders box
  const names = [...new Set([...form.matchAll(/\bname="([a-z_]+)"/g)].map(([, n]) => n))];
  assert.deepEqual(names, ["first", "email", "phone", "business", "website", "fax", "industry", "revenue", "team", "start", "pain", "software", "consent"]);
  for (const n of ["first", "email", "business", "industry", "revenue", "team", "start", "pain"]) assert.match(form, new RegExp(`name="${n}"[^>]*\\brequired\\b`), `${n} is asked for`);
  for (const n of ["phone", "website", "software"]) assert.doesNotMatch(form, new RegExp(`name="${n}"[^>]*\\brequired\\b`), `${n} may be left empty`);
  assert.equal((form.match(/<label class="bk-row[ "]/g) ?? []).length, 11, "one row a field; the field no person sees is not one");
  assert.ok(decode(form).includes("What are you doing by hand, or paying for software that doesn't fit, that you want gone?"));
  assert.ok(form.includes("What software do you pay for today, and roughly how much a month?"));
  assert.ok(form.includes("If this is a fit, when would you want to start?"));
  // every option on the page is an option the server knows, with the same words, in the same order
  const options = (name) => [...form.match(new RegExp(`<select name="${name}" required>([\\s\\S]*?)</select>`))[1].matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g)].map(([, id, label]) => ({ id, label: decode(label) }));
  assert.deepEqual(options("industry"), config.industries.map(({ id, label }) => ({ id, label })));
  assert.deepEqual(options("revenue"), config.revenue_ranges.map(({ id, label }) => ({ id, label })));
  assert.deepEqual(options("team"), config.team_ranges);
  assert.deepEqual(options("start"), config.start_options);
  // nothing is picked for them: each list opens on an empty choice that cannot be sent
  assert.equal((form.match(/<option value="" selected disabled>/g) ?? []).length, 4);
  assert.doesNotMatch(page, /<input[^>]*\bchecked\b/);
  assert.equal((form.match(/\bselected\b/g) ?? []).length, 4, "and no real option is chosen for them");
  assert.equal((form.match(/class="btn\b/g) ?? []).length, 1, "one button: Submit");
  // the invoice upload is gone from the booking flow, and so is everything it claimed
  assert.doesNotMatch(page, /type="file"|read in (this|your) browser|invoice export/i);
});

test("the script keeps the server's order: who to follow up with is saved alone, then the whole form is sent with done", () => {
  const app = read("assets/book.js");
  assert.match(app, /const CONTACT = \["first", "email", "phone", "business", "website"\];/);
  assert.match(app, /post\(\{ apply: \{ \.\.\.read\(CONTACT\), tz: ZONE, src: sourceCode\(\) \|\| undefined, fax: field\("fax"\)\.value \|\| undefined \} \}\)/, "the first request: contact only, no id");
  assert.match(app, /post\(\{ apply: \{ id: state\.id, \.\.\.state\.answers, tz: ZONE, consent: field\("consent"\)\.checked, done: true \} \}\)/, "the last: everything, with the box as it stands");
  assert.match(app, /if \(n === "pain" && v\.length < 10\)/, "the same short-answer rule as the server (PAIN_MIN)");
  assert.equal(PAIN_MIN, 10);
  assert.match(app, /state\.sms !== smsShown && field\("consent"\)\.checked/, "texts turned on after the box was ticked: they read the new words first");
});

test("the reminders box: unticked, in plain words, with the way to the privacy page", () => {
  const page = read("book.html");
  const box = page.match(/<label class="bk-consent">[\s\S]*?<\/label>/)[0];
  assert.match(box, /<input type="checkbox" name="consent" id="bk-consent">/, "never ticked for them");
  assert.ok(box.includes(`<span data-consent="email">${CONSENT.email}</span>`), "the words kept with the application are the words on the page");
  assert.ok(box.includes(`<span data-consent="sms" hidden>${CONSENT.sms}</span>`), "the text wording shows only once texts are on");
  assert.match(page, /<p class="bk-consent-note">[^<]*<a href="\/privacy">[^<]+<\/a><\/p>/);
  assert.match(read("assets/book.js"), /consent: field\("consent"\)\.checked/, "the box is sent as it stands");
});

test("step 2 is on the same page: their own answers above the times, a video slot that draws nothing, one button", () => {
  const page = read("book.html"), app = read("assets/book.js");
  const step2 = page.match(/<section id="bk-book"[\s\S]*?<\/section>/)[0];
  assert.match(step2, /^<section id="bk-book" aria-labelledby="bk-book-h" hidden>/, "hidden until the server says the application qualifies");
  assert.ok(decode(step2).includes(`We'll map what Hubricon builds first for <b id="bk-map-biz">`));
  assert.match(step2, /<div class="bk-video" id="bk-video" hidden><\/div>/, "the video slot: nothing until a video is named");
  assert.equal((step2.match(/class="btn\b/g) ?? []).length, 1);
  assert.doesNotMatch(step2, /<input|data-at=|\d{4}-\d{2}-\d{2}T/, "no time is on the page until the server sends one");
  assert.match(app, /crumb\(moving \? "Move your call" : "Pick a time"\)/);
  assert.match(app, /Intl\.DateTimeFormat\(\)\.resolvedOptions\(\)\.timeZone/, "the visitor's own zone, found by the browser");
  assert.match(app, /`Your time zone: \$\{zoneName\}`/, "and named");
  assert.match(app, /slice\(0, more \? days\.max : days\.shown\)/, "three days first, five at most: the server's own numbers");
  assert.doesNotMatch(app, /from "\/lib\/book\.js"/, "the page works out no time itself");
  assert.doesNotMatch(app, /target = "_blank"[^\n]*assign|window\.open/, "no new tab");
  for (const name of ["book_view", "application_started", "application_submitted", "application_qualified", "application_not_qualified", "call_booked", "call_rescheduled", "call_cancelled"]) assert.ok(app.includes(`"${name}"`), `${name} is counted`);
  assert.match(app, /import \{ sourceCode, track \} from "\/assets\/site\.js";/, "with the site's own analytics");
});

test("every control the script reads is on its page", () => {
  const app = read("assets/book.js"), all = PAGES.map(read).join("\n");
  for (const id of new Set(app.match(/#bk-[a-z0-9-]+/g))) assert.ok(all.includes(`id="${id.slice(1)}"`), `a page has ${id}`);
  const apply = app.slice(app.indexOf('if (page === "apply")'), app.indexOf('if (page === "confirmed")')), done = app.slice(app.indexOf('if (page === "confirmed")'));
  for (const id of new Set(apply.match(/#bk-[a-z0-9-]+/g))) assert.ok(read("book.html").includes(`id="${id.slice(1)}"`), `book.html has ${id}`);
  for (const id of new Set(done.match(/#bk-[a-z0-9-]+/g))) assert.ok(read("book/confirmed.html").includes(`id="${id.slice(1)}"`), `book/confirmed.html has ${id}`);
  assert.match(read("book.html"), /<script type="module" src="\/assets\/book\.js"><\/script>/);
  assert.match(read("book/confirmed.html"), /<script type="module" src="\/assets\/book\.js"><\/script>/);
});

test("the panel: the site dimmed behind it and nothing there to press, a crumb, a way back, and nothing else to click away to", () => {
  for (const f of PAGES) {
    const page = read(f);
    const behind = page.match(/<div class="bk-behind" aria-hidden="true">([\s\S]*?)\n  <\/div>/)[1];
    assert.doesNotMatch(behind, /<a\b|<button|<input|<video/, `${f}: the page behind is a picture, not a page`);
    assert.match(behind, /<img class="bk-behind-img" src="\/assets\/broll\/aisle\.jpg" alt=""/, `${f}: the home page's own footage`);
    const panel = page.slice(page.indexOf('<div class="bk-panel">'), page.indexOf("</main>"));
    assert.match(panel, /<a class="bk-close" href="\/"/, `${f}: one way out, home`);
    assert.match(panel, /<p class="bk-crumb">Book a demo <span aria-hidden="true">\/<\/span> /, `${f}: where they are`);
    assert.match(page, /<body class="site night x-page bk-page bk-drawer-page"/, `${f}: the site's header and footer stay out of the panel's way`);
  }
  assert.match(css(), /\.bk-drawer-page > \.topbar, \.bk-drawer-page > \.nav, \.bk-drawer-page > \.site-foot \{ display: none; \}/);
});

test("the fault of the old page cannot come back: nothing in the funnel's sheet is positioned over anything else", () => {
  // The old sidebar pinned a card (position: sticky) that had a list after it in the same column, and the list's rows
  // were position: relative, so once the card stuck the list scrolled up through it and was painted on top.
  const sheet = css();
  assert.doesNotMatch(sheet, /position:\s*(absolute|fixed|relative)/, "no rule lifts anything out of the flow or over its neighbours");
  assert.doesNotMatch(sheet, /z-index|overflow:\s*hidden;[^}]*position/, "and nothing is patched with a stacking order");
  const pinned = [...sheet.matchAll(/([^{}]+)\{[^{}]*position:\s*sticky[^{}]*\}/g)].map(([, sel]) => sel.trim());
  assert.deepEqual(pinned, [".bk-behind"], "one pinned thing: the dimmed page behind the panel, a whole grid cell with nothing after it");
  for (const f of PAGES) assert.doesNotMatch(read(f).slice(read(f).indexOf("<main")), /style="[^"]*position/, `${f}: no position set inline`);
});

test("step 3: booked, the calendar, the checklist, the short answers, and links that move or cancel the booking", () => {
  const page = read("book/confirmed.html"), words = decode(page), app = read("assets/book.js");
  assert.match(page, /<p class="bk-crumb">Book a demo <span aria-hidden="true">\/<\/span> <span>Confirmed<\/span><\/p>/);
  assert.match(words, /<h1 id="bk-done-h">You're booked\.<\/h1>/);
  assert.match(page, /<p class="bk-when" id="bk-when"><\/p>/, "the date and the time, in their zone, from the booking itself");
  for (const [id, label] of [["bk-cal-google", "Google Calendar"], ["bk-cal-outlook", "Outlook"], ["bk-cal-ics", "Apple or other (.ics)"]]) assert.ok(page.includes(`id="${id}"`) && page.includes(`>${label}</a>`), label);
  const list = page.match(/<ol class="bk-check">[\s\S]*?<\/ol>/)[0];
  const items = [...list.matchAll(/<li( id="[a-z-]+")?( hidden)?>([\s\S]*?)<\/li>/g)].map(([, , hidden, body]) => ({ hidden: Boolean(hidden), text: decode(body.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim() }));
  assert.deepEqual(items.map((i) => i.text), [
    "Be on time. The call is 20 minutes.",
    "Watch the short video below. It shows what happens on the call.",
    "Have your numbers ready: the software you use, and the jobs your team still does by hand.",
    "Optional: add your invoice export, so the call runs on your real numbers.",
    "Watch for an email and a text confirming your time.",
  ]);
  assert.deepEqual(items.map((i) => i.hidden), [false, true, false, true, false], "the video's line waits for a video, the export's for the booking's own link");
  assert.match(list, /<span id="bk-check-text" hidden> and a text<\/span>/, "a text is named only when one is coming");
  assert.match(app, /\$\("#bk-file-link"\)\.href = `\/start\?meet=\$\{own\}&add=file`/, "the export goes to the booking's own link, which asks for no card before the call");
  assert.match(app, /\$\("#bk-check-text"\)\.hidden = !b\.sms/);
  assert.match(app, /filmed = video\(b\.video\); \$\("#bk-check-video"\)\.hidden = !filmed;/);
  assert.doesNotMatch(page, /read in (this|your) browser|never uploaded/i, "no claim about where a file is read");
  // the three doubts, each answered with what is true in the code
  const doubts = [...page.matchAll(/<div class="bk-doubt">\s*<h3>([^<]+)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map(([, q, a]) => [decode(q), decode(a.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim()]);
  assert.deepEqual(doubts.map(([q]) => q), ["What if it doesn't work for my business?", "Is my data safe?", "Do I have to switch everything at once?"]);
  assert.doesNotMatch(page, /data-fill="(?:offer_fee|proven|promise|charge_line)"|\$\d/, "no price before the call (2026-12-21)");
  assert.match(doubts[1][1], /^We never sign in to your bank or your accounting software\. Hubricon reads only the files you send it\./);
  assert.match(page, /<a href="\/your-data">/);
  assert.equal(doubts[2][1], "No. It starts from one file, the invoice export your books already make. Nothing else changes on day one.");
  assert.doesNotMatch(page, /review|testimonial|stars|rated/i, "no reviews section");
  // reschedule and cancel are on the page, and work from the booking's token
  assert.match(page, /<a class="bk-link" id="bk-move" href="\/book">Reschedule<\/a>/);
  assert.match(page, /<button class="bk-link" type="button" id="bk-cancel"[^>]*>Cancel this call<\/button>/);
  assert.match(app, /\$\("#bk-move"\)\.href = `\/book\?move=\$\{own\}`/);
  assert.match(app, /post\(\{ cancel: \{ token: b\.token \} \}\)/);
  assert.match(app, /post\(moving \? \{ move: \{ token: moving, at: picked \} \}/);
  assert.equal((page.match(/class="btn\b/g) ?? []).length, 2, "the only solid buttons are on the cancelled and not-found screens, one each");
});

test("not a fit: why, what happens to the application, an address to write to, and nothing to buy", () => {
  const page = read("book/not-a-fit.html"), words = decode(page);
  assert.match(words, /Today we take on manufacturers, wholesalers and makers of any size\. The business type you picked falls outside that\. That is the only reason\./);
  assert.match(words, /<b>Your application is saved\.<\/b>/);
  assert.equal((page.match(/content="Hubricon takes on manufacturers, wholesalers and makers of any size\. Your application is saved\."/g) ?? []).length, 3, "what a shared link shows says the same");
  assert.doesNotMatch(page, /set size|we will write to you/i);
  assert.doesNotMatch(words, /we'll write to you|we'll email you/i, "privacy.html says an application is written to only about its call");
  assert.match(page, /<a href="mailto:hagen\.simmons@hubricon\.com">hagen\.simmons@hubricon\.com<\/a>/);
  assert.doesNotMatch(page.slice(page.indexOf("<main"), page.indexOf("</main>")), /class="btn\b|\$\d|data-fill|bk-slot|href="\/book"/, "no price, no button, no calendar, no way round");
  assert.equal(NOT_A_FIT, "/book/not-a-fit");
});

test("the map's shape a booking keeps is counts and two days, checked; anything else in it is dropped", async () => {
  const { readKept, mapOf } = await import("./book.js");
  const base = { accounts: 2, asOf: "2026-11-30" };
  const map = mapOf([{ who: "Acme", when: "2026-01-02", what: "Oil", cents: 100, invoice: "1" }, { who: "Bolt Co", when: "2026-02-03", what: "Oil", cents: 200, invoice: "2", paid: "2026-02-20" }]);
  assert.deepEqual(map, { customer: 2, item: 1, order: 2, order_line: 2, price: 2, payment: 1, first: "2026-01-02", last: "2026-02-03" });
  assert.deepEqual(readKept({ ...base, map: { ...map, who: "Acme", customer: 2 } }).map, map, "a name slipped in is dropped");
  assert.equal(readKept({ ...base, map: { customer: "lots" } }), null, "no count of customers, nothing kept");
  assert.equal(readKept(base), null, "no map, nothing kept");
});
