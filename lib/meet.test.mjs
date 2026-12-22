// Meet booked (task 9c, docs/history/SPEC.md section 13.2): the invite, the prepared message, the personalised
// demo and the pipeline entry. Every lead, address and link here is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EXPORT_LINK, invite, meetTimes, message, personalise } from "./meet.js";
import { flowFor } from "./caller.js";
import { bookedOf, memoryCaller } from "./caller_data.js";
import { bookedPanel, callerBody } from "./caller_page.js";
import { adminView } from "./admin.js";
import { adminPage } from "./admin_page.js";
import { handleAdmin } from "./admin_route.js";
import { ownerPage } from "./owner_page.js";
import { demoView } from "../scripts/demo-view.mjs";
import { PROFILES } from "../scripts/fixtures/trades.mjs";
import { TRADES } from "./trades.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const NOW = new Date("2026-12-04T16:00:00Z");   // Friday, 10:00 in Dallas
const LEAD = { id: "00000000-0000-4000-8000-000000000001", tz: "America/Chicago", business: "Trinity Produce Co.", owner_name: "Rosa Delgado", owner_first: "Rosa",
  phone: "2145550101", city: "Plano", qualified: true, status: "new", priority: 0, attempts: 0, pickups: 0, sells: "fresh produce to restaurants" };
const LINK = "https://meet.google.com/abc-defg-hij";
const JOIN = "https://www.hubricon.com/join/m1";   // what the owner is sent (lib/meet.js joinLink)

test("the times offered: 2 and 4 this afternoon where the lead is, else the next weekday's", () => {
  assert.deepEqual(meetTimes(NOW).map((t) => t.label), ["2:00 PM today", "4:00 PM today"]);
  assert.deepEqual(meetTimes(NOW).map((t) => t.at), ["2026-12-04T20:00:00.000Z", "2026-12-04T22:00:00.000Z"]);
  assert.deepEqual(meetTimes(new Date("2026-12-04T21:00:00Z")).map((t) => t.label), ["4:00 PM today", "10:00 AM Monday"]);
  assert.deepEqual(meetTimes(new Date("2026-12-05T16:00:00Z")).map((t) => t.label), ["10:00 AM Monday", "2:00 PM Monday"]);
  // 2 PM in Los Angeles is 22:00 UTC
  assert.equal(meetTimes(NOW, "America/Los_Angeles")[0].at, "2026-12-04T22:00:00.000Z");
});

test("the invite: a calendar file and a Google Calendar link with the guest and the Meet link", () => {
  const meet = { id: "m1", business: "Trinity Produce Co.", first_name: "Rosa", starts_at: "2026-12-04T20:00:00.000Z", meet_link: LINK, email: "rosa@example.com" };
  const { ics, google } = invite({ meet, now: NOW });
  for (const line of ["BEGIN:VEVENT", "UID:m1@hubricon.com", "DTSTART:20261204T200000Z", "DTEND:20261204T202000Z", `LOCATION:${JOIN}`,
    "SUMMARY:Hubricon: Trinity Produce Co.'s numbers", "ATTENDEE;CN=Rosa;RSVP=TRUE:mailto:rosa@example.com", "END:VCALENDAR"]) assert.ok(ics.includes(`${line}\r\n`), line);
  const u = new URL(google);
  assert.equal(u.origin + u.pathname, "https://calendar.google.com/calendar/render");
  assert.deepEqual([u.searchParams.get("action"), u.searchParams.get("dates"), u.searchParams.get("add"), u.searchParams.get("location")],
    ["TEMPLATE", "20261204T200000Z/20261204T202000Z", "rosa@example.com", JOIN]);
  assert.ok(!invite({ meet: { ...meet, email: null }, now: NOW }).ics.includes("ATTENDEE"));
  // a Meet with no figures: the invite Hagen sends carries the file link (lib/caller_data.js); one with figures does not
  const bare = new URL(bookedOf(meet, { now: NOW }).invite.google).searchParams.get("details");
  assert.ok(bare.endsWith(`\nBefore the call, add your invoice export here and Hagen has your own numbers open: ${EXPORT_LINK}`), bare);
  const had = new URL(bookedOf({ ...meet, figures: { accounts: 40, asOf: "2026-11-30", map: { customer: 40 } } }, { now: NOW }).invite.google).searchParams.get("details");
  assert.ok(!had.includes(EXPORT_LINK), "a Meet that came with figures needs no file link");
});

test("the message: the Meet link and the file link, texted from Hagen's phone only with consent", () => {
  const meet = { id: "m1", business: "Trinity Produce Co.", first_name: "Rosa", starts_at: "2026-12-04T20:00:00.000Z", meet_link: LINK, phone: "2145550101", tz: "America/Chicago" };
  const yes = message({ meet, okToText: true, now: NOW });
  assert.equal(yes.text, `Hi Rosa, it's Hagen with Hubricon. Here's the Google Meet for 2:00 PM today: ${JOIN}\nIf you can, drop your export here before then and I'll have your numbers ready: ${EXPORT_LINK}`);
  assert.ok(yes.sms.startsWith("sms:+12145550101&body=Hi%20Rosa"));
  assert.equal(decodeURIComponent(yes.sms.split("&body=")[1]), yes.text);
  const no = message({ meet, okToText: false, now: NOW });
  assert.equal(no.sms, null, "no text link without a yes to \"Can I text you the link?\"");
  assert.match(no.say, /Can I text you the link\?/);
  assert.ok(message({ meet: { ...meet, meet_link: null }, okToText: true, now: NOW }).needsLink);
});

test("Meet booked produces the invite, the prepared message, the personalised demo and the pipeline entry", async () => {
  const store = memoryCaller({ leads: [LEAD, { ...LEAD, id: "00000000-0000-4000-8000-000000000002", phone: "2145550102", business: "Next Up Foods" }], settings: { meetLink: LINK } });
  const deps = { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "y" }, access: async () => "ok", caller: store, now: () => NOW };
  const post = (body) => handleAdmin(new Request("https://www.hubricon.com/api/admin", { method: "POST", headers: { host: "www.hubricon.com", origin: "https://www.hubricon.com" }, body: JSON.stringify(body) }), deps);
  const get = (q) => handleAdmin(new Request(`https://www.hubricon.com/api/admin${q}`, { headers: { host: "www.hubricon.com", origin: "https://www.hubricon.com" } }), deps);

  assert.equal((await post({ call: { lead: LEAD.id, outcome: "meet_booked" } })).status, 422, "a Meet needs a time");
  assert.equal((await post({ call: { lead: LEAD.id, outcome: "meet_booked", meet: { at: "2026-12-04T20:00:00Z", email: "not an email" } } })).status, 422);
  assert.equal(store.state.attempts.length, 0, "a refused Meet writes nothing");

  const res = await post({ call: { lead: LEAD.id, outcome: "meet_booked", step: 8, okToText: true, meet: { at: "2026-12-04T20:00:00.000Z", email: "rosa@example.com" } } });
  assert.equal(res.status, 200);
  const { caller, booked } = await res.json();
  // the invite
  assert.match(booked.invite.ics, /DTSTART:20261204T200000Z/);
  assert.match(booked.invite.google, /add=rosa%40example\.com/);
  // the prepared message, with the Meet link, for Hagen to send
  assert.match(booked.message.text, /^Hi Rosa, it's Hagen with Hubricon\. Here's the Google Meet for 2:00 PM today: https:\/\/www\.hubricon\.com\/join\/[0-9a-f-]{36}\n/);
  assert.match(booked.message.sms, /^sms:\+12145550101&body=/);
  // the pipeline entry: a meet_booked event the private page counts as Booked
  const ev = store.state.events.find((e) => e.kind === "meet_booked");
  assert.deepEqual(ev.payload, { business: "Trinity Produce Co.", city: "Plano", lead: LEAD.id, meet: booked.meet.id, starts_at: "2026-12-04T20:00:00.000Z" });
  assert.equal(adminView({ events: [{ ...ev, id: 1 }] }, { now: NOW }).pipeline.find((s) => s.key === "booked").count, 1);
  assert.equal(store.state.leads[0].status, "done");
  assert.equal(caller.lead.business, "Next Up Foods", "the next lead is ready behind it");
  // the personalised demo
  assert.equal(booked.demo, `/demo?meet=${booked.meet.id}`);
  const demo = await (await get(`?demo=${booked.meet.id}`)).json();
  // a Meet booked on a call carries no file's figures until a file is dropped on its own link (lib/meet_token.test.mjs);
  // until then the demo shows the sample's (lib/demo.js figuresFor)
  // this lead's list engine row names no category, so no trade's sample fits and the demo is Henderson Supply's
  assert.deepEqual(demo.demo, { business: "Trinity Produce Co.", first: "Rosa", city: "Plano", startsAt: "2026-12-04T20:00:00.000Z", figures: null, trade: null });
  assert.equal(booked.trade, null);
  assert.equal((await get("?demo=00000000-0000-4000-8000-000000000999")).status, 404);
  const sample = JSON.parse(read("assets/demo-henderson.json"));
  const view = personalise(sample, demo.demo);
  const page = ownerPage(view, { room: "home", width: 1120, height: 770 });
  assert.ok(page.includes("Trinity Produce Co."));
  assert.ok(!page.includes("Henderson Supply"), "the sample business's name is replaced everywhere");
  assert.ok(!/\bDale\b/.test(JSON.stringify(view)), "and the sample owner's");
  assert.deepEqual(view.sample, { city: "Plano", business: "Trinity Produce Co." });
  // the one place the browser draws the sample says it is sample data
  const app = read("assets/demo-app.js");
  assert.match(app, /SAMPLE DATA\$\{v\.sample\.city/);
  // it fetches the lead's trade's sample (lib/trades.js), Henderson's when the trade has none
  assert.match(app, /import \{ TRADES, demoFile \} from "\/lib\/trades\.js";/);
  assert.match(app, /sample = await fetch\(demoFile\(trade\)\)/);
});

test("the demo's sample screens, one for each trade, are made fresh", async () => {
  assert.deepEqual(Object.keys(PROFILES), Object.keys(TRADES), "every trade lib/trades.js names has a profile, and no more");
  for (const [trade, P] of Object.entries(PROFILES)) {
    assert.equal(read(TRADES[trade].file.slice(1)), await demoView(P), `${TRADES[trade].file} is stale: run node scripts/demo-view.mjs`);
  }
});

test("the caller's Meet panel and the booked screen: keys and controls the browser handles", async () => {
  const state = { today: {}, bufferDays: 6, settings: {}, lead: { id: "x", business: "Trinity Produce Co.", first: "Rosa", phone: "(214) 555-0101", history: [],
    flow: flowFor({ business: "Trinity Produce Co.", owner_first: "Rosa" }) } };
  const panel = callerBody(state, { panel: "meet", times: meetTimes(NOW) });
  assert.match(panel, /<kbd>1<\/kbd> 2:00 PM today/);
  assert.match(panel, /<kbd>2<\/kbd> 4:00 PM today/);
  assert.match(panel, /data-meet-email/);
  const b = { meet: { id: "m1", business: "Trinity Produce Co.", first: "Rosa", city: "Plano", startsAt: "2026-12-04T20:00:00.000Z", tz: "America/Chicago", email: null, link: LINK },
    invite: invite({ meet: { id: "m1", business: "Trinity Produce Co.", starts_at: "2026-12-04T20:00:00.000Z", meet_link: LINK }, now: NOW }),
    message: message({ meet: { business: "Trinity Produce Co.", first_name: "Rosa", starts_at: "2026-12-04T20:00:00.000Z", meet_link: LINK, phone: "2145550101" }, okToText: false, now: NOW }),
    demo: "#demo=m1" };
  const done = callerBody(state, { booked: b });
  for (const k of ["THE INVITE", "THE TEXT, FROM YOUR PHONE", "THE DEMO", "Open in Google Calendar", "Open the demo", "In the pipeline as Booked"]) assert.ok(done.includes(k), k);
  assert.doesNotMatch(done, /\d · THE /, "no step is numbered (BRAND.md v17)");
  assert.ok(!done.includes("data-text"), "no text link without consent");
  assert.match(done, /data-booked-next>Next lead/);
  assert.doesNotMatch(adminPage(null, { room: "demos", booked: b }), /data-booked-next/, "opened from the demos, there is no next lead to go to");
  assert.match(bookedPanel({ ...b, message: { ...b.message, sms: "sms:+12145550101&body=x", say: null } }), /data-text>Text it/);
  const app = read("assets/admin-app.js");
  const links = ["data-caller", "data-booked", "data-invite", "data-text", "data-demo", "data-present", "data-message", "data-ask", "data-lead", "data-flow-at"];
  for (const c of new Set([...panel.match(/data-[a-z-]+(?=[\s>=])/g), ...done.match(/data-[a-z-]+(?=[\s>=])/g)])) {
    if (!links.includes(c)) assert.ok(app.includes(`[${c}]`), `assets/admin-app.js handles ${c}`);
  }
  assert.match(app, /k === "6"\) \{ take\(\); openMeet\(\); \}/);
});

test("a business whose name ends in a full stop gets one full stop, never two", () => {
  const view = { demo: { made: { business: "Henderson Supply", owner: "Dale" } }, note: "Hi, it's Dale, Henderson Supply. Your usual order.", page: "Henderson Supply's page" };
  const got = personalise(view, { business: "Trinity Produce Co.", first: "Rosa" });
  assert.equal(got.note, "Hi, it's Rosa, Trinity Produce Co. Your usual order.");
  assert.equal(got.page, "Trinity Produce Co.'s page");
  assert.equal(personalise(view, { business: "Acme Foods" }).note, "Hi, it's Dale, Acme Foods. Your usual order.");
});
