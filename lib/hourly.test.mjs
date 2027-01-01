// The hourly pass (lib/hourly.js): what goes out in an hour goes out once, however many passes run in it, one failure
// never stops the rest, and Vercel's schedule is the one that starts it (api/hourly.js, vercel.json).
//   npm test
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { handKept } from "../scripts/trial/hand_kept.mjs";
import { importInvoices } from "./importer.js";
import { memoryStore } from "./agent_store.js";
import { deliverToHagen, memoryFounderStore } from "./founder_push.js";
import { deliverPushes } from "./owner_push.js";
import { remind } from "./book_reminders.js";
import { hourlyPass, MINUTES } from "./hourly.js";
import { bookMail, bookingConfig } from "./book_mail.js";
import { newVapidKeys, sendPush } from "./push.js";
import { createECDH, randomBytes } from "node:crypto";
import { POST } from "../api/hourly.js";

const { files, golden } = build();
const opened = `${golden.fixed_day}T15:00:00Z`;   // Monday Nov 30: Today opened
const rows = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
// it keeps its loaned gauges by hand, so its first morning has something missing to say
const setup = handKept({ ...JSON.parse(files[`${PREFIX}setup.json`]), steps: { opened_at: opened } }, { rows, day: "2026-11-30" });
const client = (name) => ({ setup, invoices: { name: "invoice-lines.csv", rows, at: opened }, contact: { email: `${name}@invented.example`, business: name } });
const DEC1_8AM = new Date("2026-12-01T14:00:00Z");   // 8:00 in Dallas, the first morning after
const pushes = async (store, id) => (await store.recent(id, 400)).filter((l) => l.what === "first_morning").length;

test("two passes in one hour, Vercel's and the backup: each client's morning goes out once", async () => {
  const store = memoryStore({ clients: { a: client("a"), b: client("b") } }), said = [];
  const go = () => hourlyPass({ store, founder: memoryFounderStore(), now: DEC1_8AM, say: (l) => said.push(l) });
  assert.deepEqual(await go(), { ran: 2, failed: [] });
  assert.deepEqual(await go(), { ran: 2, failed: [] });
  for (const id of ["a", "b"]) assert.equal(await pushes(store, id), 1, id);
  assert.deepEqual(said.filter((l) => l.startsWith("Mornings:")).map((l) => l.match(/(\d+) first-morning/)[1]), ["2", "0"]);
});

test("two passes at the very same moment, and one whose log line was lost: still once", async () => {
  const store = memoryStore({ clients: { a: client("a") } }), go = (s = store) => hourlyPass({ store: s, now: DEC1_8AM });
  await Promise.all([go(), go()]);
  const sent = () => store.outbox.filter((e) => e.type === "push" && e.body.kind === "first_morning").length;
  assert.equal(sent(), 1);
  const lost = memoryStore({ clients: { a: client("a") } }), log = lost.log.bind(lost); let fails = true;
  lost.log = async (l) => { if (fails && l.what === "first_morning") { fails = false; throw new Error("not written"); } return log(l); };
  assert.deepEqual((await go(lost)).failed, ["a"], "a client whose morning failed is named, so the pass isn't called a good one");
  await go(lost);
  assert.equal(lost.outbox.filter((e) => e.type === "push" && e.body.kind === "first_morning").length, 1);
  assert.equal(await pushes(lost, "a"), 1, "and the next pass writes the line");
});

test("what waits for an owner and for Hagen is sent by the pass, and the same thing broken all day is told once", async () => {
  const mails = [], env = { RESEND_API_KEY: "invented", FOUNDER_EMAIL: "founder@invented.example", TEST_MODE: "off" }, real = globalThis.fetch;
  globalThis.fetch = async (_url, o) => { mails.push(JSON.parse(o.body)); return new Response("{\"id\":\"x\"}", { status: 200 }); };
  try {
    const store = memoryStore({ clients: { a: client("a") } }), founder = memoryFounderStore({ clients: [{ id: "a", company_name: "Invented" }], outbox: [] });
    for (let h = 0; h < 3; h++) {
      const now = new Date(DEC1_8AM.getTime() + h * 3600000);
      founder.outbox.push({ id: `o${h}`, client_id: "a", type: "founder", at: now.toISOString(), body: { broken: "the bills file could not be read" } });
      await hourlyPass({ store, founder, now, env });
    }
    assert.equal(mails.filter((m) => /Still kept by hand/.test(m.subject)).length, 1, mails.map((m) => m.subject).join(" | "));
    assert.equal(mails.filter((m) => /A connection broke/.test(m.subject)).length, 1);
    const now = new Date(DEC1_8AM.getTime() + 3 * 3600000);
    founder.outbox.push({ id: "other", client_id: "a", type: "founder", at: now.toISOString(), body: { broken: "the invoices have no dates" } });
    await hourlyPass({ store, founder, now, env });
    assert.equal(mails.filter((m) => /A connection broke/.test(m.subject)).length, 2, "a second thing broken that day is told too");
  } finally { globalThis.fetch = real; }
});

test("a mail service that hangs loses nothing: what it never took goes out once it is well", async () => {
  // it ends only when the sender gives up, as a held connection does
  const env = { RESEND_API_KEY: "invented", FOUNDER_EMAIL: "founder@invented.example", TEST_MODE: "off" }, real = globalThis.fetch, mails = [], signals = [], limit = AbortSignal.timeout.bind(AbortSignal);
  const quick = mock.method(AbortSignal, "timeout", (ms) => { assert.ok(ms <= 15000); return limit(40); });
  const alive = setInterval(() => {}, 50);
  globalThis.fetch = (_url, o) => new Promise((_, no) => { signals.push(o.signal); o.signal?.addEventListener("abort", () => no(o.signal.reason)); setTimeout(() => no(new Error("held too long")), 2000); });
  try {
    const store = memoryStore({ clients: { a: client("a") } }), founder = memoryFounderStore({ clients: [{ id: "a", company_name: "Invented" }], outbox: [{ id: "o", client_id: "a", type: "founder", at: DEC1_8AM.toISOString(), body: { broken: "the bills file" } }] });
    assert.deepEqual((await hourlyPass({ store, founder, now: DEC1_8AM, env })).failed, [], "no step had to be left behind");
    // looked at here and not in the fetch above, where a sender would take the complaint for a failed send
    assert.ok(signals.length === 2 && signals.every((s) => s?.aborted), "each email has a limit of its own, and it ended the wait");
    globalThis.fetch = async (_url, o) => { mails.push(JSON.parse(o.body).subject); return new Response("{}", { status: 200 }); };
    await hourlyPass({ store, founder, now: new Date(DEC1_8AM.getTime() + 3600000), env });
    assert.deepEqual([/Still kept by hand/, /A connection broke/].map((w) => mails.filter((m) => w.test(m)).length), [1, 1], mails.join(" | "));
  } finally { globalThis.fetch = real; quick.mock.restore(); clearInterval(alive); }
});

test("a push and a text have the same limit as an email", async () => {
  const signals = [], fetchFn = async (_url, o) => { signals.push(o.signal); return new Response("{}", { status: 201 }); }, ecdh = createECDH("prime256v1"); ecdh.generateKeys();
  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/invented", keys: { p256dh: ecdh.getPublicKey("base64url"), auth: randomBytes(16).toString("base64url") } };
  assert.equal((await sendPush(sub, { title: "t" }, { vapid: { ...newVapidKeys(), subject: "https://www.hubricon.com" }, fetchFn })).ok, true);
  const env = { TEST_MODE: "off", SMS_PROVIDER_URL: "https://sms.example/send", SMS_PROVIDER_KEY: "k", SMS_FROM: "+12145550000" }, now = new Date("2026-12-01T14:00:00Z");
  const meet = { id: "m", starts_at: "2026-12-01T18:00:00Z", created_at: now.toISOString(), tz: "America/Chicago", phone: "2145550101", ok_to_text: true };
  const store = { claimMessage: async () => true, releaseMessage: async () => {} };
  assert.deepEqual(await bookMail({ config: { ...bookingConfig(), sms: { enabled: true } }, env, fetchFn }).run(store, meet, now), ["confirm_sms"]);
  assert.ok(signals.length === 2 && signals.every((s) => s instanceof AbortSignal));
});

test("each message keeps one name however many times it is tried, so one taken late is not sent twice", async () => {
  // Resend as its documentation has it: a name it took is not sent again, and other words under it are refused
  const env = { RESEND_API_KEY: "invented", FOUNDER_EMAIL: "founder@invented.example", TEST_MODE: "off" }, real = globalThis.fetch, took = new Map(), inbox = []; let lost = true;
  globalThis.fetch = async (_url, o) => {
    const name = o.headers["idempotency-key"];
    if (took.has(name)) return took.get(name) === o.body ? new Response("{}", { status: 200 }) : new Response("{\"name\":\"invalid_idempotent_request\"}", { status: 409 });
    if (name) took.set(name, o.body); inbox.push(JSON.parse(o.body).subject);
    if (lost) throw new Error("the connection dropped after it was taken");
    return new Response("{}", { status: 200 });
  };
  try {
    const store = memoryStore({ clients: { a: client("a") } }), founder = memoryFounderStore({ clients: [{ id: "a", company_name: "Invented" }], outbox: [{ id: "o", client_id: "a", type: "founder", at: DEC1_8AM.toISOString(), body: { broken: "the bills file" } }] });
    const claimed = new Set(), calls = { claimMessage: async (c) => !claimed.has(c.kind) && Boolean(claimed.add(c.kind)), releaseMessage: async (c) => { claimed.delete(c.kind); } };
    const meet = { id: "m", starts_at: "2026-12-02T18:00:00Z", created_at: DEC1_8AM.toISOString(), tz: "America/Chicago", email: "v@invented.example", first_name: "Rosa" };
    const go = (now, token) => hourlyPass({ store, founder, now, env, remind: async () => ({ status: 200, sent: await bookMail({ env }).run(calls, meet, now, { token }) }) });
    await go(DEC1_8AM, "ONE");
    assert.deepEqual([inbox.length, store.delivered.size, founder.claimed.size, claimed.size], [3, 0, 0, 0], "all three were taken, and none is known to be");
    lost = false; await go(new Date(DEC1_8AM.getTime() + 3600000), "TWO");
    assert.deepEqual([inbox.length, founder.claimed.size, claimed.size], [3, 1, 1], inbox.join(" | "));
    assert.equal(store.delivered.size, 1);
  } finally { globalThis.fetch = real; }
});

test("the steps fit in the time Vercel gives the pass, with room for a Home begun at the end", () => {
  const given = Number(readFileSync(new URL("../api/hourly.js", import.meta.url), "utf8").match(/maxDuration: (\d+)/)[1]);
  assert.ok(Object.values(MINUTES).reduce((a, b) => a + b, 0) * 60 <= given - 20);
});

test("a step that sends takes on no new message in its last minute and a quarter", async () => {
  // reading what waits takes all but a minute of the step
  const real = Date.now; let jump = 0; Date.now = () => real() + jump;
  const slow = (o, name, most) => { const f = o[name].bind(o); o[name] = async (...a) => { const got = await f(...a); jump += (most - 1) * 60000; return got; }; };
  const env = { RESEND_API_KEY: "invented", FOUNDER_EMAIL: "founder@invented.example", TEST_MODE: "off" }, fetchWas = globalThis.fetch; let sent = 0, left = null;
  globalThis.fetch = async () => { sent++; return new Response("{}", { status: 200 }); };
  try {
    const store = memoryStore({ clients: { a: client("a") } }), founder = memoryFounderStore({ outbox: [{ id: "o", client_id: "a", type: "founder", at: DEC1_8AM.toISOString(), body: { broken: "x" } }] });
    slow(store, "waiting", MINUTES.alerts); slow(founder, "sources", MINUTES.hagen);
    await hourlyPass({ store, founder, now: DEC1_8AM, env, remind: async ({ until }) => { left = until - Date.now(); return { status: 200 }; } });
    assert.equal(sent, 0); assert.equal(store.delivered.size + founder.claimed.size, 0);
    assert.ok(Math.abs(left - (MINUTES.reminders - 1.25) * 60000) < 2000, `${left}`);
  } finally { Date.now = real; globalThis.fetch = fetchWas; }
  assert.match(readFileSync(new URL("../api/hourly.js", import.meta.url), "utf8"), /remind: \(\{ until \}\) => remind\(\{[^\n]*\buntil\b[^\n]*\}\)/, "Vercel's pass hands the reminders their time");
});

test("a pass out of time marks nothing as sent: what is left waits for the next one", async () => {
  const store = memoryStore({ clients: { a: client("a") } }), founder = memoryFounderStore({ outbox: [{ id: "o", client_id: "a", type: "founder", at: DEC1_8AM.toISOString(), body: { broken: "x" } }] });
  await store.emit({ client_id: "a", at: DEC1_8AM.toISOString(), type: "push", body: { title: "t", body: "b", kind: "k" } });
  const o = { now: DEC1_8AM, until: 0, env: {}, fetchFn: () => assert.fail("nothing may be sent") };
  assert.equal((await deliverPushes({ store, ...o })).waiting, 1); assert.equal(store.delivered.size, 0);
  assert.equal((await deliverToHagen({ store: founder, ...o })).waiting, 1); assert.equal(founder.claimed.size, 0);
  let ran = 0; const mail = { run: async () => { ran++; return []; } }, meets = { meetsAround: async () => [{ id: "m", starts_at: DEC1_8AM.toISOString() }] };
  await remind({ store: meets, env: {}, now: DEC1_8AM, mail, until: 0 }); assert.equal(ran, 0);
  await remind({ store: meets, env: {}, now: DEC1_8AM, mail }); assert.equal(ran, 1);
});

test("Home is given its time and no more, by a clock that moves", async () => {
  const store = memoryStore({ clients: { a: client("a") } }), wrong = [], h = { client_id: "a", who: "u1", basis: {}, opened: DEC1_8AM.toISOString() };
  store.homesOpened = async () => { await new Promise((r) => setTimeout(r, 5)); return [h, h]; };
  const real = Date.now; let jump = 0; Date.now = () => real() + jump;
  const opened = store.homesOpened; store.homesOpened = async (...a) => { const got = await opened(...a); jump = 10 * 60000; return got; };
  try { await hourlyPass({ store, now: DEC1_8AM, wrong: (l) => wrong.push(l) }); } finally { Date.now = real; }
  assert.equal(wrong.filter((l) => /no time left in this pass/.test(l)).length, 2, wrong.join(" | "));
});

test("a step that hangs is named and left behind, and what comes after it still runs", async () => {
  const store = memoryStore({ clients: { a: client("a") } }), said = [];
  const r = await hourlyPass({ store, now: DEC1_8AM, minute: 200, remind: () => new Promise(() => {}), say: (s) => said.push(s), wrong: (s) => said.push(s) });
  assert.deepEqual(r.failed, ["The booking reminders"]);
  assert.ok(said.some((s) => /reminders: not finished in/.test(s)) && said.some((s) => /^Home:/.test(s)), said.join(" | "));
});

test("a step that fails is named, and every other step still runs", async () => {
  const store = memoryStore({ clients: { a: client("a") } }), wrong = [];
  const res = await hourlyPass({ store, now: DEC1_8AM, wrong: (l) => wrong.push(l),
    remind: async () => ({ status: 503, say: "no store" }) });
  assert.ok(res.failed.includes("The booking reminders"), "a pass that sent no reminder says so");
  assert.ok(wrong.some((l) => l === "The booking reminders: status 503: no store"));
  assert.equal(await pushes(store, "a"), 1, "the client's morning still went out");
  let reminded = false;
  const down = { ...store, clients: async () => { throw new Error("the database did not answer"); } };
  const out = await hourlyPass({ store: down, now: DEC1_8AM, remind: async () => { reminded = true; return { status: 200 }; } });
  assert.ok(reminded, "bookings are reminded even when no client could be read");
  assert.deepEqual(out.failed.slice(0, 2), ["The clients' runs", "The mornings"]);
});

test("the pass makes Home ready for whoever opened it lately, and one that can't be made never fails the pass", async () => {
  const store = memoryStore({ clients: { a: client("a") } }), said = [], wrong = [];
  store.homesFrom = 1;
  const small = () => ({ zone: "America/Chicago", greets: { name: null, zone: null }, received: {}, told: false, owner: { name: "Dana", userId: "u1" }, seat: null });
  const nov30 = new Date("2026-11-30T16:00:00Z").toISOString();
  await store.keepHome("a", "u1", { key: "an old one", basis: small(), view: "{}", at: nov30, opened: nov30 });
  await hourlyPass({ store, now: DEC1_8AM, say: (l) => said.push(l), wrong: (l) => wrong.push(l) });
  assert.ok(said.includes("Home: 1 ready."), said.concat(wrong).join("\n"));
  const kept = await store.homes("a", "u1");
  assert.ok(kept.some((c) => c.key !== "an old one"), "a new one stands in its place");
  store.homesOpened = async () => { throw new Error("no such table"); };
  const res = await hourlyPass({ store, now: DEC1_8AM, wrong: (l) => wrong.push(l) });
  assert.deepEqual(res.failed, []);
  assert.ok(wrong.some((l) => /Home not made ready: no such table/.test(l)));
});

test("Vercel's schedule starts it every hour, privately; anybody else is turned away", async () => {
  const v = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.deepEqual(v.schedules.hourly, { schedule: "47 * * * *", function: "api/hourly" });
  assert.deepEqual(v.functions["api/hourly.js"].experimentalTriggers, [{ type: "schedule/v1beta" }], "no public address");
  assert.match(readFileSync(new URL("../api/hourly.js", import.meta.url), "utf8"), /maxDuration: 800/);
  assert.equal((await POST(new Request("https://www.hubricon.com/api/hourly", { method: "POST" }))).status, 404);
});
