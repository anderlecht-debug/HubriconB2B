// A Meet booked on a call shows the prospect's own figures (docs/history/SPEC.md section 14, "Done means"): the file
// link Hagen texts is the Meet's own, a file dropped on it puts /start's figures on that Meet, and its demo shows
// them as theirs. Henderson Supply's file and every lead, address and secret here are invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LIVE_DAYS, START, meetFileLink, meetSecret, meetToken, readMeetToken } from "./meet_token.js";
import { EXPORT_LINK, message, personalise } from "./meet.js";
import { handleBook } from "./book.js";
import { dropNotice, foundModel } from "./found.js";
import { importInvoices } from "./importer.js";
import { memoryCaller } from "./caller_data.js";
import { bookedPanel } from "./caller_page.js";
import { handleAdmin } from "./admin_route.js";
import { founderAlerts } from "./founder_push.js";
import { BEATS, figuresFor } from "./demo.js";
import { demoStage, presenterStrip } from "./demo_page.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const SECRET = "meet-link-test-secret-not-a-real-one";
const ENV = { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "y", CHECKOUT_TOKEN_SECRET: SECRET };
const NOW = new Date("2026-12-04T16:00:00Z");   // Friday, 10:00 in Dallas
const MEET_AT = "2026-12-04T20:00:00.000Z";
const ID = "00000000-0000-4000-a000-000000000001";
const LINK = "https://meet.google.com/abc-defg-hij";
const LEAD = { id: "00000000-0000-4000-8000-000000000001", tz: "America/Chicago", business: "Trinity Produce Co.", owner_name: "Rosa Delgado", owner_first: "Rosa",
  phone: "2145550101", city: "Plano", qualified: true, status: "new", priority: 0, attempts: 0, pickups: 0 };
const found = () => foundModel(importInvoices(read("scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv")).rows, { file: "invoices.csv" });

test("the Meet's file link: sealed, so the id never shows, and it opens back to that Meet", () => {
  assert.equal(meetSecret(ENV), SECRET, "sealed with the secret the upload links already use");
  const link = meetFileLink(SECRET, { id: ID, starts_at: MEET_AT });
  assert.ok(link.startsWith(`${START}?meet=`));
  assert.equal(START, EXPORT_LINK, "the same /start, with the Meet tied to it");
  const token = new URL(link).searchParams.get("meet");
  assert.match(token, /^[A-Za-z0-9_-]{64}$/);
  assert.equal(readMeetToken(SECRET, token, { now: NOW }), ID, "it round-trips");
  for (const raw of [ID, ID.replace(/-/g, ""), Buffer.from(ID.replace(/-/g, ""), "hex").toString("base64url").slice(0, 16)]) assert.ok(!link.includes(raw), "no raw id in the link");
  assert.notEqual(meetToken(SECRET, { id: ID, startsAt: MEET_AT }), meetToken(SECRET, { id: ID, startsAt: MEET_AT }), "each sealing is fresh");
  // without the secret, the text still carries a working link: the bare /start, not tied
  assert.equal(meetFileLink(null, { id: ID, starts_at: MEET_AT }), EXPORT_LINK);
});

test("a forged, changed or expired token is ignored", () => {
  const token = meetToken(SECRET, { id: ID, startsAt: MEET_AT });
  const flip = (t, i) => t.slice(0, i) + (t[i] === "A" ? "B" : "A") + t.slice(i + 1);
  for (const i of [0, 20, 40, 63]) assert.equal(readMeetToken(SECRET, flip(token, i), { now: NOW }), null, `a change at ${i}`);
  assert.equal(readMeetToken("another-secret", token, { now: NOW }), null, "sealed with another secret");
  assert.equal(readMeetToken(null, token, { now: NOW }), null, "no secret, nothing opens");
  for (const bad of ["", ID, "x".repeat(64), `${token}A`, token.slice(0, 63), 42, null]) assert.equal(readMeetToken(SECRET, bad, { now: NOW }), null, String(bad));
  const lastDay = new Date(Date.parse(MEET_AT) + LIVE_DAYS * 86400e3 - 1000), after = new Date(Date.parse(MEET_AT) + LIVE_DAYS * 86400e3 + 1000);
  assert.equal(readMeetToken(SECRET, token, { now: lastDay }), ID, "it works until a week after the Meet");
  assert.equal(readMeetToken(SECRET, token, { now: after }), null, "and not after");
});

test("the text Hagen sends carries the Meet's own link; without a secret, the bare /start as before", () => {
  const meet = { id: ID, business: "Trinity Produce Co.", first_name: "Rosa", starts_at: MEET_AT, meet_link: LINK, phone: "2145550101", tz: "America/Chicago" };
  const own = message({ meet, okToText: true, now: NOW, fileLink: meetFileLink(SECRET, meet) });
  assert.match(own.text, /drop your export here before then and I'll have your numbers ready: https:\/\/hubricon\.com\/start\?meet=[A-Za-z0-9_-]{64}$/);
  assert.equal(own.fileLink, own.text.split(": ").pop());
  assert.equal(decodeURIComponent(own.sms.split("&body=")[1]), own.text);
  assert.ok(message({ meet, okToText: true, now: NOW }).text.endsWith(`ready: ${EXPORT_LINK}`));
});

test("a file dropped on the Meet's link puts its figures on that Meet, on no other, and its demo shows them as theirs", async () => {
  const other = "00000000-0000-4000-a000-000000000009";
  const store = memoryCaller({ leads: [LEAD, { ...LEAD, id: "00000000-0000-4000-8000-000000000002", phone: "2145550102", business: "Next Up Foods" }], settings: { meetLink: LINK },
    meets: [] });
  const deps = { env: ENV, access: async () => "ok", caller: store, now: () => NOW };
  const admin = (body, q = "") => handleAdmin(new Request(`https://www.hubricon.com/api/admin${q}`, body
    ? { method: "POST", headers: { host: "www.hubricon.com", origin: "https://www.hubricon.com" }, body: JSON.stringify(body) } : { headers: { host: "www.hubricon.com", origin: "https://www.hubricon.com" } }), deps);
  const book = (body, ip) => handleBook(new Request("https://www.hubricon.com/api/book", { method: "POST", body: JSON.stringify(body) }),
    { store, now: () => NOW, ip, meetOf: (t, now) => readMeetToken(meetSecret(ENV), t, { now }) });

  // a Meet booked on a call: its text carries its own link, and the caller's panel says so
  const { booked } = await (await admin({ call: { lead: LEAD.id, outcome: "meet_booked", step: 8, okToText: true, meet: { at: MEET_AT, email: "rosa@example.com" } } })).json();
  store.state.meets.push({ id: other, business: "Someone Else Supply", starts_at: MEET_AT, figures: null, source: "call" });
  const token = new URL(booked.message.fileLink).searchParams.get("meet");
  assert.equal(readMeetToken(SECRET, token, { now: NOW }), booked.meet.id);
  assert.ok(booked.message.text.includes(booked.message.fileLink));
  const panel = bookedPanel(booked);
  assert.ok(panel.includes(booked.message.fileLink.replace(/&/g, "&amp;")), "the caller shows the Meet's own link, in the text to copy");
  assert.match(panel, /The file link is this Meet's own: a file dropped on it puts their figures on this demo\./);
  assert.match(panel, /and the sample's figures until they drop their file on the link\./);
  assert.doesNotMatch(panel, /THEIR FILE, BEFORE THE CALL/);

  // before a drop: the demo counts nothing, and says their map fills from their file
  const before = (await (await admin(null, `?demo=${booked.meet.id}`)).json()).demo;
  assert.equal(before.figures, null);
  const sample = JSON.parse(read("assets/demo-henderson.json"));
  const view = personalise(sample, before);
  const ctx = (demo) => ({ view, answers: {}, figures: figuresFor(demo, view.demo.found), width: 1120, height: 773, phone: false });
  const mapAt = BEATS.findIndex((b) => b.shows === "map");
  assert.ok(mapAt > 0);
  assert.match(demoStage(mapAt, ctx(before)), /<span class="wk-tag is-line">Fills from your file<\/span>/);
  assert.equal((demoStage(mapAt, ctx(before)).match(/class="wk-map-n is-live"/g) || []).length, 0);
  assert.match(presenterStrip(mapAt, ctx(before)), /No file from them: their map says it fills from their file\. No sample company is on screen\./);

  // a forged token is ignored quietly: the drop is noted as any other, and no Meet changes
  const m = found();
  const forged = dropNotice(m, { meet: token.slice(0, 10) + (token[10] === "A" ? "B" : "A") + token.slice(11) });
  assert.deepEqual(await (await book(forged, "203.0.113.31")).json(), { noted: true });
  assert.ok(store.state.meets.every((x) => x.figures == null), "a forged token writes nothing");
  assert.equal(store.state.events.at(-1).payload.meet, undefined);

  // the drop from the Meet's link: /start's counts, onto that Meet alone
  const notice = dropNotice(m, { meet: token });
  assert.deepEqual(notice.drop.figures, m.kept);
  const res = await book(notice, "203.0.113.32");
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { noted: true });
  const mine = store.state.meets.find((x) => x.id === booked.meet.id);
  assert.deepEqual(mine.figures, m.kept);
  assert.equal(store.state.meets.find((x) => x.id === other).figures, null, "no other Meet");
  assert.ok(!/evidence|lines|low|high|finds/.test(JSON.stringify(mine.figures)), "never a row of the file, and no figure in dollars");
  const ev = store.state.events.at(-1);
  assert.equal(ev.kind, "file_dropped");
  assert.equal(ev.payload.meet, booked.meet.id);
  assert.ok(!JSON.stringify(ev).includes(token), "the token is not kept");
  // Hagen's alert opens that Meet's booked panel
  const alert = founderAlerts({ events: [{ ...ev, id: 7 }] }, { now: NOW }).find((a) => a.key === "file_dropped:7");
  assert.equal(alert.url, `/admin#meet=${booked.meet.id}`);
  assert.match(alert.body, /^Invoices added to a booked Meet: .* Its demo shows them\.$/);
  // the demo of that Meet is handed the counts (what its map draws from them is the demo's own, lib/demo.js figuresFor)
  const after = (await (await admin(null, `?demo=${booked.meet.id}`)).json()).demo;
  assert.deepEqual(after.figures, m.kept);
  const f = figuresFor(after, view.demo.found);
  assert.equal(f.own, true);
  const stage = demoStage(mapAt, ctx(after));
  assert.match(stage, /<span class="wk-tag is-blue">From the file you sent<\/span>/);
  assert.match(stage, new RegExp(`<text x="54" y="43" class="wk-map-c">${m.kept.map.customer}</text>`), "their customers, counted on their own map");
  assert.doesNotMatch(stage, /invented example|Fills from your file<\/span><\/div>/i);
  assert.ok(presenterStrip(mapAt, ctx(after)).includes("Their own file: the counts on their map are theirs."));
  // and the booked panel, opened again from the alert, shows the range before the call
  const again = (await (await admin(null, `?meet=${booked.meet.id}`)).json()).booked;
  const panel2 = bookedPanel(again);
  assert.match(panel2, /THEIR FILE, BEFORE THE CALL/);
  assert.match(panel2, /and the figures from their own file\./);
  assert.doesNotMatch(panel2, /They said:/, "a Meet booked on a call has no site answers");
});

test("/start without a Meet's link sends what it sent before", () => {
  const m = found();
  assert.deepEqual(Object.keys(dropNotice(m).drop).sort(), ["accounts", "lines"]);
  assert.deepEqual(dropNotice(m, { meet: "not a token" }), dropNotice(m), "anything that is not a token is dropped in the browser");
});
