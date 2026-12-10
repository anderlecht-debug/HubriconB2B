// Booking a Meet from the site (task 10a, docs/build/SPEC.md section 14.3). The file is Henderson Supply's,
// an invented business; every visitor, address and number here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HONEST_NOTE, PAGE_TIMES, QUESTIONS, bookTimes, clears, handleBook, keptOf, readBooking, readKept, stonesOf } from "./book.js";
import { importInvoices } from "./importer.js";
import { firstRun } from "./firstrun.js";
import { memoryCaller } from "./caller_data.js";
import { founderAlerts } from "./founder_push.js";
import { handleForest } from "./forest_route.js";
import { drawPath } from "./tree.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const NOW = new Date("2026-12-04T16:00:00Z");   // Friday, 10:00 in Dallas
const henderson = () => firstRun(importInvoices(read("scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv")).rows, { file: "invoices.csv" });
const LINK = "https://meet.google.com/abc-defg-hij";

test("the open times: this afternoon's hours an hour out, then the next weekday's, none taken", () => {
  assert.deepEqual(bookTimes(NOW).map((t) => t.label), ["1:00 PM today", "2:00 PM today", "3:00 PM today", "4:00 PM today", "10:00 AM Monday", "11:00 AM Monday"]);
  assert.equal(bookTimes(NOW)[0].at, "2026-12-04T19:00:00.000Z");
  assert.deepEqual(bookTimes(new Date("2026-12-05T16:00:00Z")).map((t) => t.day), ["Mon", "Mon", "Mon", "Mon", "Mon", "Mon"], "a Saturday offers Monday");
  const taken = ["2026-12-04T19:10:00.000Z"];
  assert.ok(!bookTimes(NOW, { taken }).some((t) => t.at === "2026-12-04T19:00:00.000Z"), "a Meet within 20 minutes takes the time");
  // they draw as The Audience's stones, today's on the strip
  const svg = drawPath(stonesOf(bookTimes(NOW)), { width: 1040, height: 400 });
  assert.equal((svg.match(/class="au-stone"/g) ?? []).length, 6);
  assert.match(svg, /data-booking="2026-12-04T19:00:00.000Z" data-today/);
  assert.match(svg, />TODAY</);
});

test("what a booking keeps of the file: the totals and the finds, never a row", () => {
  const r = henderson();
  const k = keptOf(r);
  assert.deepEqual(Object.keys(k).sort(), ["accounts", "asOf", "finds", "high", "low", "waitingWeeklyCents"]);
  assert.equal(k.low, r.total.low);
  assert.equal(k.high, r.total.high);
  for (const f of k.finds) assert.deepEqual(Object.keys(f).sort(), ["detail", "high", "kind", "low", "who"]);
  assert.ok(!JSON.stringify(k).includes("evidence") && !JSON.stringify(k).includes("lines"), "no line of the file leaves the browser");
  assert.deepEqual(readKept(k), k, "what the page sends reads back unchanged");
  assert.equal(readKept({ ...k, low: "28000" }), null, "a figure that is not a figure fails");
  assert.equal(readKept({ ...k, finds: [{ ...k.finds[0], kind: "made_up" }] }), null);
  assert.deepEqual(Object.keys(readKept({ ...k, rows: [1, 2] })).sort(), Object.keys(k).sort(), "anything else is dropped");
  assert.ok(clears(k), "Henderson's file clears the $12,000 bar");
});

const body = (over = {}) => ({ at: "2026-12-04T19:00:00.000Z", figures: keptOf(henderson()), accounts: 140, tools: "QuickBooks and Fresho",
  first: "Rosa", business: "Trinity Produce Co.", city: "Plano", email: "rosa@example.com", phone: "(214) 555-0101", okToText: true, tz: "America/Chicago", ...over });

test("the page's times carry their dates, five weekdays and more, and any of them books", () => {
  const page = bookTimes(NOW, { max: PAGE_TIMES });
  assert.equal(page.length, PAGE_TIMES);
  assert.deepEqual([...new Set(page.map((t) => t.date))].slice(0, 5), ["Fri, Dec 4", "Mon, Dec 7", "Tue, Dec 8", "Wed, Dec 9", "Thu, Dec 10"]);
  assert.deepEqual(page.slice(0, 6), bookTimes(NOW), "the soonest six are the same six /start offers");
  assert.equal(page[0].dayKey, "2026-12-04");
  const thursday = page.find((t) => t.date === "Thu, Dec 10" && t.when === "3:00 PM");
  assert.ok(readBooking(body({ at: thursday.at }), { now: NOW }).booking, "a time five weekdays out books");
});
test("a booking is checked: a file under the bar gets the honest note and no booking; no file books", () => {
  const k = keptOf(henderson());
  const small = { ...k, low: 300000, high: 900000 };
  assert.deepEqual(readBooking(body({ figures: small }), { now: NOW }), { status: 422, say: HONEST_NOTE, honest: true });
  // with no file at hand the visitor books anyway, and the Meet carries no figures
  assert.equal(readBooking(body({ figures: null }), { now: NOW }).booking.figures, null);
  assert.equal(readBooking(body({ figures: undefined }), { now: NOW }).booking.figures, null);
  assert.equal(readBooking(body({ figures: { low: "lots" } }), { now: NOW }).say, "Your file's figures didn't come through. Drop it again, or book without it.");
  const gone = readBooking(body({ at: "2026-12-04T18:00:00.000Z" }), { now: NOW });
  assert.equal(gone.status, 409);
  assert.equal(gone.times.length, PAGE_TIMES, "a time that isn't open comes back with the open ones the page offers");
  assert.equal(readBooking(body({ email: "rosa" }), { now: NOW }).say, "That email doesn't look right.");
  assert.equal(readBooking(body({ accounts: "lots" }), { now: NOW }).say, QUESTIONS.accounts);
  // the two questions are optional: left empty, they book with nothing said
  const said = readBooking(body({ accounts: null, tools: " " }), { now: NOW }).booking;
  assert.deepEqual([said.accounts_said, said.tools_said], [null, null]);
  assert.equal(readBooking(body({ website: "x" }), { now: NOW }).status, 400);
  const { booking } = readBooking(body({ phone: "", okToText: true }), { now: NOW });
  assert.equal(booking.ok_to_text, false, "no text without a number");
  assert.equal(readBooking(body({ tz: "Mars/Olympus" }), { now: NOW }).booking.tz, "America/Chicago");
});

test("booking from the site writes the Meet, the pipeline entry and Hagen's alert, and opens in the Forest", async () => {
  const store = memoryCaller({ settings: { meetLink: LINK } });
  let told = 0;
  const post = (b, ip = "203.0.113.7") => handleBook(new Request("https://www.hubricon.com/api/book", { method: "POST", body: JSON.stringify(b) }), { store, hagen: async () => { told++; }, now: () => NOW, ip });
  const res = await post(body());
  assert.equal(res.status, 200);
  const { booked } = await res.json();
  assert.equal(booked.label, "1:00 PM today");
  assert.match(booked.ics, /DTSTART:20261204T190000Z/);
  assert.match(booked.ics, /LOCATION:https:\/\/meet\.google\.com\/abc-defg-hij/);
  assert.ok(!booked.ics.includes("ATTENDEE"), "their copy of the invite");
  assert.equal(told, 1, "Hagen is told at once");
  const [m] = store.state.meets;
  assert.equal(m.source, "site");
  assert.equal(m.accounts_said, 140);
  assert.equal(m.tools_said, "QuickBooks and Fresho");
  assert.equal(m.phone, "2145550101");
  assert.equal(m.meet_link, LINK);
  assert.deepEqual(m.figures, keptOf(henderson()));
  const ev = store.state.events.find((e) => e.kind === "meet_booked");
  assert.deepEqual(ev.payload, { business: "Trinity Produce Co.", city: "Plano", meet: m.id, starts_at: "2026-12-04T19:00:00.000Z", source: "site", low: m.figures.low, high: m.figures.high });
  // the same time again is gone
  assert.equal((await post(body({ business: "Next Up Foods" }), "203.0.113.8")).status, 409);

  // Hagen's push names the number and opens the booked panel
  const [alert] = founderAlerts({ events: [{ ...ev, id: 7 }] }, { now: NOW });
  assert.equal(alert.body, "Trinity Produce Co. booked a Meet on the site: $28,000 to $61,000 a year in their file.");
  assert.equal(alert.url, `/forest#meet=${m.id}`);
  const deps = { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "y" }, access: async () => "ok", caller: store, now: () => NOW };
  const got = await (await handleForest(new Request(`https://www.hubricon.com/api/forest?meet=${m.id}`, { headers: { authorization: "Bearer t" } }), deps)).json();
  assert.equal(got.booked.meet.source, "site");
  assert.match(got.booked.invite.google, /add=rosa%40example\.com/);
  assert.match(got.booked.message.sms, /^sms:\+12145550101&body=Hi%20Rosa/, "the text is prepared, since they said yes to it");
  assert.equal(got.booked.demo, `/demo?meet=${m.id}`);
  assert.deepEqual(got.booked.meet.figures, m.figures);
});

test("a booking with no file is saved with no figures, and Hagen's push says the call runs on the sample", async () => {
  const store = memoryCaller({ settings: { meetLink: LINK } });
  const res = await handleBook(new Request("https://www.hubricon.com/api/book", { method: "POST", body: JSON.stringify(body({ figures: null })) }),
    { store, hagen: async () => {}, now: () => NOW, ip: "203.0.113.20", tokenOf: (x) => `token-for-${x.id}` });
  assert.equal(res.status, 200);
  const [m] = store.state.meets;
  assert.equal(m.figures, null);
  // the done page gets the Meet's token, so a file added there goes onto this Meet (lib/meet_token.js)
  assert.equal((await res.json()).booked.token, `token-for-${m.id}`);
  const ev = store.state.events.find((e) => e.kind === "meet_booked");
  assert.equal(ev.payload.low, null);
  const [alert] = founderAlerts({ events: [{ ...ev, id: 8 }] }, { now: NOW });
  assert.equal(alert.body, "Trinity Produce Co. booked a Meet on the site, with no file: the call runs on their trade's sample.");
});

test("too many tries from one address wait", async () => {
  const store = memoryCaller({});
  let last;
  for (let i = 0; i < 6; i++) last = await handleBook(new Request("https://www.hubricon.com/api/book", { method: "POST", body: JSON.stringify(body({ email: "x" })) }), { store, now: () => NOW, ip: "198.51.100.9" });
  assert.equal(last.status, 429);
  assert.equal((await handleBook(new Request("https://www.hubricon.com/api/book"), { store })).status, 405);
});

test("the page: its questions, what it keeps, and every control its script reads", () => {
  const page = read("book.html"), app = read("assets/book.js");
  assert.ok(page.includes(QUESTIONS.accounts) && page.includes(QUESTIONS.tools));
  assert.match(page, /The file is read here, in your browser\. Hagen sees your answers and, if you add one, only the totals and the accounts it names\./);
  // the file is optional: it is not on the list of what is still needed, and the step says so
  assert.match(page, /<span class="bk-tag">Optional<\/span>/);
  assert.doesNotMatch(page, /Still needed: [^<]*invoice export/);
  assert.doesNotMatch(app, /\["file", "your invoice export"\]/);
  assert.match(page, /<script type="module" src="\/assets\/book\.js"><\/script>/);
  assert.match(page, /<meta name="robots" content="noindex, nofollow">/);
  for (const id of app.match(/#bk-[a-z-]+/g)) assert.ok(page.includes(`id="${id.slice(1)}"`), `book.html has ${id}`);
  for (const name of ["accounts", "tools", "first", "business", "city", "email", "phone", "okToText", "website"]) assert.ok(page.includes(`name="${name}"`), name);
  // the file is read here; only keptOf's figures are posted
  assert.match(app, /importInvoices\(text\)/);
  assert.match(app, /figures: kept/);
  assert.ok(!/rows:/.test(app.slice(app.indexOf("const body ="))), "no row is posted");
  assert.match(app, /HONEST_NOTE/);
  // on a phone the export is usually on another computer: the page mails its own link, with the time picked, and a
  // link opened later picks that time again only while it is still open, and says so when it is not
  assert.match(page, /<a id="bk-away" href="mailto:\?subject=Book%20my%20Hubricon%20call">email yourself this page<\/a>/);
  assert.match(app, /const wanted = asked && times\.find\(\(t\) => t\.at === asked\);/);
  assert.match(app, /"The time in your link was taken\. Pick another\."/);
  // the layout is its own sheet, after the house one, and keeps no palette
  assert.match(page, /<link rel="stylesheet" href="\/assets\/hubricon\.css">\n<link rel="stylesheet" href="\/assets\/book\.css">/);
  assert.doesNotMatch(read("assets/book.css").replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i, "assets/book.css: colours belong in /assets/hubricon.css");
});

test("before a file, the page shows what it will show, on Henderson Supply's invoices, labelled, every figure the reader's own", () => {
  const page = read("book.html");
  const eg = page.match(/<div class="bk-eg"[\s\S]*?<\/div>/)[0];
  assert.match(eg, /<span class="label label-box">An invented example<\/span> Henderson Supply, a&nbsp;made&#8209;up distributor\./);
  // the figures are what /book itself shows for that file: the total, then the biggest three, rounded to the hundred
  const r = henderson();
  const usd = (c) => `$${Math.floor(c / 100).toLocaleString("en-US")}`;
  const usd100 = (c) => `$${(Math.floor(c / 10000) * 100).toLocaleString("en-US")}`;
  assert.ok(eg.includes(`<p class="bk-eg-total"><span class="money">${usd(r.total.low)} to ${usd(r.total.high)}</span> a year</p>`), "the total is the file's");
  const rows = [...eg.matchAll(/<li><b>([^<]+)<\/b><span>[^<]+<\/span><span class="money">([^<]+)<\/span><\/li>/g)].map(([, who, range]) => [who, range]);
  assert.deepEqual(rows, r.finds.slice(0, 3).map((f) => [f.who, `${usd100(f.worth.low)} to ${usd100(f.worth.high)}`]));
});
