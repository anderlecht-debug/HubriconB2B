// The agent (docs/history/SPEC.md section 7.8, task 5d), on Henderson Supply: a file arriving runs it at once; what
// it finds is offered, never sealed or sent as a move of its own, and nothing is sealed or counted in dollars (the
// proof went on 2026-12-21); and one client's failure never stops another's run.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { readStatement } from "./bank.js";
import { readOwn } from "./own.js";
import { handleArrival, rank, runAgent, runAll, runSaid, releaseOf } from "./agent.js";
import { memoryStore, supabaseStore } from "./agent_store.js";
import { handleAgentPost } from "./agent_route.js";
import { fakeDb } from "./checkout_fakes.mjs";

const { files, golden } = build();
const rows = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
// a list the owner keeps: the suppliers whose prices went up (Henderson's files plant one)
const COSTS = { ...readOwn({ name: "Suppliers that went up", asked: "Which suppliers went up on me lately?", reading: "supplier_rises", every: "monday" }, { rows }).own, made_at: "2026-11-29T12:00:00.000Z" };
const henderson = ({ kept = true } = {}) => ({
  setup: JSON.parse(files[`${PREFIX}setup.json`]),
  invoices: { name: `${PREFIX}invoice-lines.csv`, rows },
  bills: { name: `${PREFIX}supplier-bills.csv`, rows: importBills(files[`${PREFIX}supplier-bills.csv`]).rows },
  statement: { name: `${PREFIX}bank-statement.csv`, rows: readStatement(files[`${PREFIX}bank-statement.csv`]).rows },
  ...(kept ? { own: { name: "Your own", rows: [COSTS] } } : {}),
});
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
// nothing here may reach the network: the agent queues, it never sends
globalThis.fetch = () => { throw new Error("the agent sent something"); };

test("a file arriving runs the agent at once: what it found is offered, nothing of its own sealed or sent", async () => {
  // Hagen, 2026-12-19, on a card: "Only what owners name or keep"
  const store = memoryStore({ clients: { henderson: henderson({ kept: false }) } });
  const res = await handleArrival({ store, clientId: "henderson", kind: "file", now: T0 });
  assert.equal(res.ok, true);
  assert.equal(res.trigger, "file");
  assert.ok(res.finds > 0);
  assert.equal("callsById" in store || "records" in store, false, "the store keeps no calls and no Record");
  assert.ok(!store.outbox.some((e) => e.type === "send" || e.type === "feed" || e.type === "push"), "no note queued, nothing pushed");
  // what it found is in the log, the file's states reach the tree, and the run ends as every run does
  assert.ok(store.logs.find((l) => l.what === "found").detail.finds > 0);
  assert.equal(store.outbox.find((e) => e.type === "tree").body.states[golden.slipping.account], "slipping");
  assert.equal(store.logs[0].what, "read");
  assert.equal(store.logs.at(-1).what, "done");
});

test("a kept list changes nothing the agent writes: no seal, no grade, nothing sent; finds are ranked largest first", async () => {
  const store = memoryStore({ clients: { henderson: henderson() } });
  const res = await runAgent({ store, clientId: "henderson", trigger: "file", now: T0 });
  assert.deepEqual(Object.keys(res).sort(), ["clientId", "finds", "trigger"]);
  assert.deepEqual(store.logs.map((l) => l.what), ["read", "month_rows", "found", "argo", "done"]);
  assert.ok(!store.outbox.some((e) => e.type === "send"), "nothing is sent to anyone");
  // Argo's reported state: each kept list by name, its state and count, under this release, and none of its rows
  const argo = store.logs.find((l) => l.what === "argo").detail;
  assert.equal(argo.release, releaseOf(process.env));
  assert.ok(argo.lists.length > 0 && argo.lists.every((l) => ["shows", "quiet", "needs", "held"].includes(l.state) && typeof l.name === "string"));
  assert.equal(argo.held, 0);
  assert.doesNotMatch(JSON.stringify(argo), /"says"|"who"|"lines"/, "no row of the owner's data is logged");
  // ranked largest first, one per account and kind
  const r = rank([{ kind: "x", who: "a", stakeCents: 2 }, { kind: "x", who: "a", stakeCents: 9 }, { kind: "y", who: "b", stakeCents: 4 }]);
  assert.deepEqual(r.map((f) => [f.kind, f.stakeCents]), [["x", 9], ["y", 4]]);
});

test("Argo's state is written once a day and on a change, not on every hourly pass, and the hourly job can print every run", async () => {
  const store = memoryStore({ clients: { a: henderson(), b: henderson() }, failOn: { b: "down" } });
  const argo = () => store.logs.filter((l) => l.client_id === "a" && l.what === "argo");
  const hour = (n) => new Date(T0.getTime() + n * 3600000);
  // the database gives a stored object's keys back in its own order: that is not a change
  const recent = store.recent; store.recent = async (...x) => (await recent(...x)).map((l) => ({ ...l, detail: Object.fromEntries(Object.entries(l.detail).reverse()) }));
  const runs = [await runAll({ store, now: T0 }), await runAll({ store, now: hour(1) }), await runAll({ store, now: hour(2) })];
  assert.equal(argo().length, 1, "nothing new, nothing written");
  await store.putInput("a", "own", { name: "Your own", rows: [{ name: "Gone", asked: "x", reading: "gone_reading", every: "day" }], at: hour(3).toISOString() });
  await runAll({ store, now: hour(3) });
  assert.deepEqual([argo().length, argo().at(-1).detail.held], [2, 1], "a list this release can't work out is written at once");
  await runAll({ store, now: hour(24) });
  assert.equal(argo().length, 3, "and once each day, so a silent business shows");
  assert.deepEqual(runs[0].results.map(runSaid), [`a: ${runs[0].results[0].finds} found`, "b: FAILED: down"]);
  assert.deepEqual([releaseOf({ VERCEL_GIT_COMMIT_SHA: "abcdef0123" }), releaseOf({ GITHUB_SHA: "1234567890" }), releaseOf({})], ["abcdef0", "1234567", "local"]);
});

test("one client's failure does not stop another's: each runs on its own, and the broken one reaches the private page", async () => {
  const store = memoryStore({ clients: { a: henderson(), b: henderson(), c: henderson() }, failOn: { b: "the bank connection is broken" } });
  const res = await runAll({ store, now: T0 });
  assert.equal(res.ran, 3);
  assert.deepEqual(res.failed, [{ clientId: "b", error: "the bank connection is broken" }]);
  for (const id of ["a", "c"]) assert.ok(res.results.find((r) => r.clientId === id).ok);
  assert.deepEqual(store.outbox.filter((e) => e.type === "founder"), [{ client_id: "b", at: T0.toISOString(), type: "founder", body: { broken: "the bank connection is broken" } }]);
  // every log line names its own client
  for (const id of ["a", "c"]) assert.deepEqual(store.logs.filter((l) => l.client_id === id).map((l) => l.what), ["read", "month_rows", "found", "argo", "done"]);
  // a store that cannot even log the failure still lets the others run
  const worse = memoryStore({ clients: { a: henderson(), b: henderson() }, failOn: { a: "down" } });
  worse.log = async (e) => { if (e.client_id === "a") throw new Error("log down too"); };
  const r2 = await runAll({ store: worse, now: T0 });
  assert.deepEqual(r2.failed.map((f) => f.clientId), ["a"]);
  assert.ok(r2.results.find((r) => r.clientId === "b").ok);
});

const ID = "00000000-0000-4000-8000-000000000001";
const ENV = { HUBRIS_AGENT_SECRET: "s3cret", SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "k" };
const post = (body, auth = "Bearer s3cret") => new Request("https://www.hubricon.com/api/hubris", { method: "POST", headers: { authorization: auth, "content-type": "application/json" }, body: JSON.stringify(body) });

test("POST /api/hubris runs the client's agent inside the request, and only for the shared secret", async () => {
  const store = memoryStore({ clients: { [ID]: henderson() } });
  const deps = { env: ENV, makeStore: () => store, now: () => T0 };
  assert.equal((await handleAgentPost(post({ client_id: ID, kind: "file" }), { ...deps, env: { ...ENV, HUBRIS_AGENT_SECRET: "" } })).status, 503);
  assert.equal((await handleAgentPost(post({ client_id: ID, kind: "file" }, "Bearer wrong"), deps)).status, 401);
  assert.equal((await handleAgentPost(post({ client_id: ID, kind: "file" }, ""), deps)).status, 401);
  assert.equal((await handleAgentPost(post({ client_id: "henderson", kind: "file" }), deps)).status, 400);
  assert.equal((await handleAgentPost(post({ client_id: ID, kind: "sms" }), deps)).status, 400);
  const res = await handleAgentPost(post({ client_id: ID, kind: "order" }), deps);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.ok(body.finds > 0, "what the run found came back with the response");
  const broken = await handleAgentPost(post({ client_id: "00000000-0000-4000-8000-000000000002", kind: "file" }), deps);
  assert.equal(broken.status, 500);
  assert.match((await broken.json()).error, /no files for client/);
});

test("the Supabase store keeps each client's rows apart", async () => {
  const db = fakeDb({ hubris_inputs: [
    { client_id: "c1", kind: "setup", name: null, rows: { business: "One" } },
    { client_id: "c1", kind: "invoices", name: "one.csv", rows: [{ who: "A", when: "2026-11-01", cents: 100, line: 2 }] },
    { client_id: "c2", kind: "invoices", name: "two.csv", rows: [{ who: "B", when: "2026-11-01", cents: 200, line: 2 }] },
  ] });
  const s = supabaseStore(db);
  assert.deepEqual(await s.clients(), ["c1", "c2"]);
  const one = await s.inputs("c1");
  assert.deepEqual([one.setup, one.rows.map((r) => r.who), one.files.invoices], [{ business: "One" }, ["A"], "one.csv"]);
  assert.deepEqual((await s.inputs("c2")).rows.map((r) => r.who), ["B"]);
  await assert.rejects(s.inputs("c3"), /no files for client c3/);
  for (const gone of ["calls", "putCall", "record", "putRecord"]) assert.equal(s[gone], undefined, `${gone}: the sealed calls went on 2026-12-21`);
  db.fail["hubris_log.insert"] = "down";
  await assert.rejects(s.log({ client_id: "c1" }), /writing the log: down/);
});
