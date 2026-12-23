// The hourly pass (lib/hourly.js): what goes out in an hour goes out once, however many passes run in it, one failure
// never stops the rest, and Vercel's schedule is the one that starts it (api/hourly.js, vercel.json).
//   npm test
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { memoryStore } from "./agent_store.js";
import { deliverToHagen, memoryFounderStore } from "./founder_push.js";
import { deliverPushes } from "./owner_push.js";
import { remind } from "./book_reminders.js";
import { hourlyPass } from "./hourly.js";
import { POST } from "../api/hourly.js";

const { files, golden } = build();
const opened = `${golden.fixed_day}T15:00:00Z`;   // Monday Nov 30: Today opened
const setup = { ...JSON.parse(files[`${PREFIX}setup.json`]), steps: { opened_at: opened } };
const rows = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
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
    assert.equal(mails.filter((m) => /Your lists are ready/.test(m.subject)).length, 1, mails.map((m) => m.subject).join(" | "));
    assert.equal(mails.filter((m) => /A connection broke/.test(m.subject)).length, 1);
    const now = new Date(DEC1_8AM.getTime() + 3 * 3600000);
    founder.outbox.push({ id: "other", client_id: "a", type: "founder", at: now.toISOString(), body: { broken: "the invoices have no dates" } });
    await hourlyPass({ store, founder, now, env });
    assert.equal(mails.filter((m) => /A connection broke/.test(m.subject)).length, 2, "a second thing broken that day is told too");
  } finally { globalThis.fetch = real; }
});

test("a mail service that hangs loses nothing: what it never took goes out once it is well", async () => {
  // it ends only when the sender gives up, as a held connection does
  const env = { RESEND_API_KEY: "invented", FOUNDER_EMAIL: "founder@invented.example", TEST_MODE: "off" }, real = globalThis.fetch, mails = [], limit = AbortSignal.timeout.bind(AbortSignal);
  const quick = mock.method(AbortSignal, "timeout", (ms) => { assert.ok(ms <= 15000); return limit(40); });
  const alive = setInterval(() => {}, 50);
  globalThis.fetch = (_url, o) => new Promise((_, no) => { assert.ok(o.signal, "every send has a limit of its own"); o.signal.addEventListener("abort", () => no(o.signal.reason)); });
  try {
    const store = memoryStore({ clients: { a: client("a") } }), founder = memoryFounderStore({ clients: [{ id: "a", company_name: "Invented" }], outbox: [{ id: "o", client_id: "a", type: "founder", at: DEC1_8AM.toISOString(), body: { broken: "the bills file" } }] });
    assert.deepEqual((await hourlyPass({ store, founder, now: DEC1_8AM, env })).failed, [], "no step had to be left behind");
    globalThis.fetch = async (_url, o) => { mails.push(JSON.parse(o.body).subject); return new Response("{}", { status: 200 }); };
    await hourlyPass({ store, founder, now: new Date(DEC1_8AM.getTime() + 3600000), env });
    assert.deepEqual([/Your lists are ready/, /A connection broke/].map((w) => mails.filter((m) => w.test(m)).length), [1, 1], mails.join(" | "));
  } finally { globalThis.fetch = real; quick.mock.restore(); clearInterval(alive); }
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
