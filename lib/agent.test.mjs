// The agent (docs/history/SPEC.md section 7.8, task 5d), on Henderson Supply: a file arriving runs it at once; what
// it finds is offered, never sealed or sent as a move of its own; what a kept list shows is sealed before anything is
// read off it and the Record passes the verifier; and one client's failure never stops another's run.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyBundle } from "../assets/verify.js";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { readStatement } from "./bank.js";
import { readOwn } from "./own.js";
import { BUILT } from "./own_proof.js";
import { callId, handleArrival, rank, runAgent, runAll } from "./agent.js";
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
  assert.deepEqual([res.sealed, res.graded, res.built], [[], [], []]);
  assert.equal(store.callsById.size, 0);
  assert.ok(!store.outbox.some((e) => e.type === "send" || e.type === "feed" || e.type === "push"), "no note queued, nothing pushed");
  // what it found is in the log, the file's states reach the tree, and the run ends as every run does
  assert.ok(store.logs.find((l) => l.what === "found").detail.finds > 0);
  assert.equal(store.outbox.find((e) => e.type === "tree").body.states[golden.slipping.account], "slipping");
  assert.equal(store.logs[0].what, "read");
  assert.equal(store.logs.at(-1).what, "done");
});

test("what a kept list shows is sealed before anything is read off it, and the Record verifies", async () => {
  const store = memoryStore({ clients: { henderson: henderson() } });
  const res = await runAgent({ store, clientId: "henderson", trigger: "file", now: T0 });
  assert.ok(res.built.length > 0, "the list of suppliers that went up shows a row");
  assert.deepEqual(res.sealed, res.built, "and nothing else is sealed");
  assert.ok([...store.callsById.values()].every((c) => c.kind === BUILT && c.state === "out"));
  const v = verifyBundle(store.records.get("henderson"));
  assert.equal(v.status, "ok", JSON.stringify(v.problems));
  assert.ok(!store.outbox.some((e) => e.type === "send"), "nothing is sent to anyone");
});

test("the same file again seals nothing twice, and a call's id is the same for the same key and day", async () => {
  const store = memoryStore({ clients: { henderson: henderson() } });
  const first = await runAgent({ store, clientId: "henderson", trigger: "file", now: T0 });
  const again = await runAgent({ store, clientId: "henderson", trigger: "order", now: new Date(T0.getTime() + 3600000) });
  assert.deepEqual(again.sealed, []);
  assert.equal(store.records.get("henderson").entries.length, first.sealed.length);
  assert.equal(callId("henderson", "built:x", "2026-11-30"), callId("henderson", "built:x", "2026-11-30"));
  assert.notEqual(callId("henderson", "built:x", "2026-11-30"), callId("other", "built:x", "2026-11-30"));
  // ranked largest first, one per account and kind
  const r = rank([{ kind: "x", who: "a", worth: { low: 1, high: 2 } }, { kind: "x", who: "a", worth: { low: 5, high: 9 } }, { kind: "y", who: "b", worth: { low: 3, high: 4 } }]);
  assert.deepEqual(r.map((f) => [f.kind, f.worth.high]), [["x", 9], ["y", 4]]);
});

test("one client's failure does not stop another's: each runs on its own, and the broken one reaches the Forest", async () => {
  const store = memoryStore({ clients: { a: henderson(), b: henderson(), c: henderson() }, failOn: { b: "the bank connection is broken" } });
  const res = await runAll({ store, now: T0 });
  assert.equal(res.ran, 3);
  assert.deepEqual(res.failed, [{ clientId: "b", error: "the bank connection is broken" }]);
  for (const id of ["a", "c"]) {
    assert.ok(res.results.find((r) => r.clientId === id).ok);
    assert.equal(verifyBundle(store.records.get(id)).status, "ok");
  }
  assert.equal(store.records.get("b"), undefined);
  assert.deepEqual(store.outbox.filter((e) => e.type === "forest"), [{ client_id: "b", at: T0.toISOString(), type: "forest", body: { broken: "the bank connection is broken" } }]);
  // every row names its own client: nothing of a, b or c is written under another
  for (const id of ["a", "c"]) {
    assert.ok([...store.callsById.values()].filter((x) => x.client_id === id).every((x) => store.records.get(id).entries.some((e) => e.document.directive_id === x.id)));
  }
  // a store that cannot even log the failure still lets the others run
  const worse = memoryStore({ clients: { a: henderson(), b: henderson() }, failOn: { a: "down" } });
  worse.log = async (e) => { if (e.client_id === "a") throw new Error("log down too"); };
  const r2 = await runAll({ store: worse, now: T0 });
  assert.deepEqual(r2.failed.map((f) => f.clientId), ["a"]);
  assert.ok(r2.results.find((r) => r.clientId === "b").ok);
});

test("two runs for one client at once: one seals, the other stops and tells nobody about calls it never kept", async () => {
  const store = memoryStore({ clients: { henderson: henderson() } });
  const [x, y] = await Promise.all([
    runAgent({ store, clientId: "henderson", trigger: "file", now: T0 }),
    runAgent({ store, clientId: "henderson", trigger: "order", now: T0 }),
  ]);
  assert.deepEqual([x.stopped, y.stopped].sort(), [false, true]);
  const kept = x.stopped ? y : x;
  assert.equal(store.records.get("henderson").entries.length, kept.sealed.length);
  assert.equal(store.logs.filter((l) => l.what === "sealed").length, kept.sealed.length, "one log line per call kept, none for the stopped run");
  assert.equal(store.logs.filter((l) => l.what === "stopped").length, 1);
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
  assert.equal(body.sealed.length, store.records.get(ID).entries.length, "sealed before the response came back");
  const broken = await handleAgentPost(post({ client_id: "00000000-0000-4000-8000-000000000002", kind: "file" }), deps);
  assert.equal(broken.status, 500);
  assert.match((await broken.json()).error, /no files for client/);
});

test("the Supabase store keeps each client's rows apart and saves the Record only over the head it read", async () => {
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
  await s.putCall({ id: "h-1", client_id: "c1", dedupe_key: "k", state: "coming_up", issued_at: "2026-11-30T00:00:00Z", updated_at: "x" });
  await s.putCall({ id: "h-1", client_id: "c1", dedupe_key: "k", state: "out", issued_at: "2026-11-30T00:00:00Z", updated_at: "y" });
  assert.deepEqual((await s.calls("c1")).map((c) => c.state), ["out"]);
  assert.deepEqual(await s.calls("c2"), []);
  const genesis = (await import("./calls.js")).emptyRecord("c1").head;
  assert.equal(await s.record("c1"), null);
  assert.equal(await s.putRecord("c1", { head: "h1" }, genesis), true);
  assert.equal(await s.putRecord("c1", { head: "h2" }, "h1"), true);
  assert.equal(await s.putRecord("c1", { head: "h3" }, "h1"), false, "another run moved the head: this one stops");
  assert.deepEqual(await s.record("c1"), { head: "h2" });
  db.fail["hubris_log.insert"] = "down";
  await assert.rejects(s.log({ client_id: "c1" }), /writing the log: down/);
});
