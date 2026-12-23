// The hourly pass (lib/hourly.js): what goes out in an hour goes out once, however many passes run in it, one failure
// never stops the rest, and Vercel's schedule is the one that starts it (api/hourly.js, vercel.json).
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { memoryStore } from "./agent_store.js";
import { memoryFounderStore } from "./founder_push.js";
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
  assert.equal((await POST(new Request("https://www.hubricon.com/api/hourly", { method: "POST" }))).status, 404);
});
