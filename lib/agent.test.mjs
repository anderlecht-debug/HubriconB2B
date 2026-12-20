// The agent (docs/history/SPEC.md section 7.8, task 5d), on Henderson Supply: a file arriving runs it at
// once, every call is sealed before anything is done about it and the Record passes the verifier,
// the house rules decide what waits for a yes, nothing is sent from here, what is due is graded on
// the client's own files, and one client's failure never stops another's run.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyBundle } from "../assets/verify.js";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { readStatement } from "./bank.js";
import { MEASURE_AFTER_DAYS, NO_OWN_MOVES, OWN_MOVES, STOP_WINDOW_HOURS, callId, feedLineOut, handleArrival, moveOf, rank, runAgent, runAll } from "./agent.js";
import { memoryStore, supabaseStore } from "./agent_store.js";
import { handleAgentPost } from "./agent_route.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { messageFor } from "./outreach.js";

const { files, golden } = build();
// the old moves' machinery, kept on for its own tests until that code is taken out (lib/agent.js OWN_MOVES)
const henderson = () => ({
  setup: { ...JSON.parse(files[`${PREFIX}setup.json`]), own_moves: true },
  invoices: { name: `${PREFIX}invoice-lines.csv`, rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows },
  bills: { name: `${PREFIX}supplier-bills.csv`, rows: importBills(files[`${PREFIX}supplier-bills.csv`]).rows },
  statement: { name: `${PREFIX}bank-statement.csv`, rows: readStatement(files[`${PREFIX}bank-statement.csv`]).rows },
});
const DAY = 86400000;
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
const later = (days) => new Date(T0.getTime() + days * DAY);
// nothing here may reach the network: the agent queues, it never sends
globalThis.fetch = () => { throw new Error("the agent sent something"); };

test("a file arriving runs the agent at once: every find sealed before its action, and the Record verifies", async () => {
  const store = memoryStore({ clients: { henderson: henderson() } });
  const res = await handleArrival({ store, clientId: "henderson", kind: "file", now: T0 });
  assert.equal(res.ok, true);
  assert.equal(res.trigger, "file");
  assert.ok(res.sealed.length >= 10, `${res.sealed.length} calls sealed`);
  const record = store.records.get("henderson");
  assert.equal(record.entries.length, res.sealed.length);
  assert.ok(record.entries.every((e) => e.entry === "called"));
  const v = verifyBundle(record);
  assert.equal(v.status, "ok", JSON.stringify(v.problems));
  // the planted answers are among the calls, sealed with the account they act on
  const keys = [...store.callsById.values()].map((c) => c.dedupe_key);
  for (const k of [`slipping:${golden.slipping.account}`, "tool:Fresho", "rebate:GULF COAST POULTRY"]) assert.ok(keys.includes(k), k);
  // every step is in the log, in order, and the tree has each account's state
  assert.deepEqual([...new Set(store.logs.map((l) => l.what))], ["read", "found", "sealed", "held", "done"].filter((w) => store.logs.some((l) => l.what === w)));
  assert.equal(store.logs[0].what, "read");
  assert.equal(store.logs.at(-1).what, "done");
  assert.equal(store.outbox.find((e) => e.type === "tree").body.states[golden.slipping.account], "slipping");
  // each with its range, or for a reminder to a late account, how it counts instead (lib/rules.js NO_RANGE)
  assert.ok(store.outbox.filter((e) => e.type === "feed").every((e) => /^I called it: .+ (?:Expected \$[\d,]+ to \$[\d,]+ in the next 30 days\.|No dollar range: it counts only above what late accounts order with no note, and at most its usual 30 days\.)$/.test(e.body.line)));
  assert.ok(store.outbox.some((e) => e.type === "feed" && /^I called it: A reorder reminder to Acme Foods.+No dollar range/.test(e.body.line)), "the late account has no range");
  assert.equal(store.outbox.filter((e) => e.type === "send").length, 0, "a call is not acted on inside its stop window");
});

test("no move of its own: a file is read and what it found is offered, nothing sealed or sent, and a move planned before is stopped", async () => {
  // Hagen, 2026-12-19, on a card: "Only what owners name or keep"
  assert.equal(OWN_MOVES, false);
  const plain = () => { const h = henderson(); const { own_moves: _o, ...setup } = h.setup; return { ...h, setup }; };
  const store = memoryStore({ clients: { henderson: plain() } });
  const res = await runAgent({ store, clientId: "henderson", trigger: "file", now: T0 });
  assert.deepEqual([res.sealed, res.called, res.held], [[], [], []]);
  assert.equal(store.callsById.size, 0);
  assert.ok(!store.outbox.some((e) => e.type === "send" || e.type === "feed"), "no note queued, no call in the feed");
  const offered = store.logs.find((l) => l.what === "offered");
  assert.ok(offered.detail.finds > 0 && offered.detail.why === NO_OWN_MOVES);
  // the file's states still reach the tree, and the run ends as every run does
  assert.ok(store.outbox.some((e) => e.type === "tree"));
  assert.ok(store.logs.some((l) => l.what === "done"));
  // a client whose moves were planned before the change: none goes out, each is stopped and says why
  const before = memoryStore({ clients: { henderson: henderson() } });
  await runAgent({ store: before, clientId: "henderson", trigger: "file", now: T0 });
  const planned = [...before.callsById.values()].filter((c) => c.state === "coming_up" || c.state === "needs_yes");
  assert.ok(planned.length > 0);
  before.inputsOf.henderson.setup = plain().setup;
  await runAgent({ store: before, clientId: "henderson", trigger: "catch_up", now: later(1.5) });
  for (const c of planned) assert.deepEqual([before.callsById.get(c.id).state, before.callsById.get(c.id).why], ["stopped", NO_OWN_MOVES], c.action_text);
  assert.equal(before.outbox.filter((e) => e.type === "send").length, 0, "nothing went out");
  assert.equal(before.logs.filter((l) => l.what === "call_stopped").length, planned.length);
});

test("the same file again calls nothing twice, and a call's id is the same for the same find and day", async () => {
  const store = memoryStore({ clients: { henderson: henderson() } });
  const first = await runAgent({ store, clientId: "henderson", trigger: "file", now: T0 });
  const again = await runAgent({ store, clientId: "henderson", trigger: "order", now: new Date(T0.getTime() + 3600000) });
  assert.deepEqual(again.sealed, []);
  assert.equal(store.records.get("henderson").entries.length, first.sealed.length);
  assert.equal(callId("henderson", "tool:Fresho", "2026-11-30"), callId("henderson", "tool:Fresho", "2026-11-30"));
  assert.notEqual(callId("henderson", "tool:Fresho", "2026-11-30"), callId("other", "tool:Fresho", "2026-11-30"));
  // ranked largest first, one per account and kind
  const r = rank([{ kind: "x", who: "a", worth: { low: 1, high: 2 } }, { kind: "x", who: "a", worth: { low: 5, high: 9 } }, { kind: "y", who: "b", worth: { low: 3, high: 4 } }]);
  assert.deepEqual(r.map((f) => [f.kind, f.worth.high]), [["x", 9], ["y", 4]]);
});

test("the house rules decide: a top account or a raise over the cap needs a yes, and the owner is told", async () => {
  const store = memoryStore({ clients: { henderson: henderson() } });
  await runAgent({ store, clientId: "henderson", trigger: "file", now: T0 });
  const calls = [...store.callsById.values()];
  const acme = calls.find((c) => c.dedupe_key === `slipping:${golden.slipping.account}`);
  assert.equal(acme.state, "needs_yes", "Acme Foods is one of the top five accounts");
  assert.match(acme.why, /heads-up before contacting any of my top 5 accounts/);
  assert.ok(store.outbox.some((e) => e.type === "push" && e.body.call === acme.id && e.body.title === "Needs your yes"));
  const tool = calls.find((c) => c.dedupe_key === "tool:Fresho");
  assert.equal(tool.state, "coming_up", "taking over a tool contacts no buyer");
  assert.equal(moveOf({ kind: "stale_price", who: "x", raisePct: 9 }).raisePct, 9);
  const raises = calls.filter((x) => x.kind === "stale_price");
  assert.ok(raises.length > 0);
  for (const c of raises) if (c.find.raisePct > 5) assert.equal(c.state, "needs_yes", `${c.dedupe_key}: a ${c.find.raisePct}% raise is over the 5% cap`);
});

test("a planned move nobody stopped is called after its window: its message queued, never sent from here", async () => {
  const store = memoryStore({ clients: { henderson: henderson() } });
  await runAgent({ store, clientId: "henderson", trigger: "file", now: T0 });
  const early = await runAgent({ store, clientId: "henderson", trigger: "catch_up", now: new Date(T0.getTime() + (STOP_WINDOW_HOURS - 1) * 3600000) });
  assert.deepEqual(early.called, [], "still inside the stop window");
  const res = await runAgent({ store, clientId: "henderson", trigger: "catch_up", now: later(1.5) });
  assert.ok(res.called.length > 0);
  for (const id of res.called) assert.equal(store.callsById.get(id).state, "out");
  assert.ok([...store.callsById.values()].filter((c) => c.state === "needs_yes").every((c) => !res.called.includes(c.id)), "a call waiting for a yes is never acted on");
  const sends = store.outbox.filter((e) => e.type === "send");
  assert.ok(sends.length > 0 && sends.every((e) => /^Hi, it's Henderson Supply\./.test(e.body.words)), "the message is the owner's, queued for the owner app");
  assert.ok(!sends.some((e) => store.callsById.get(e.body.call).kind === "tool"), "taking over a tool messages nobody");
  // each message is the one written for its own kind: a small drop or a price is never sent as a reorder reminder
  for (const e of sends) {
    const c = store.callsById.get(e.body.call);
    assert.equal(e.body.words, messageFor(c.find, { business: "Henderson Supply" }), `${c.kind}: its own note`);
    if (c.kind !== "slipping") assert.doesNotMatch(e.body.words, /usual order hasn't come in/, `${c.kind} is not a reorder reminder`);
  }
});

// The setup holds no owner's name unless the owner typed one; the client's row does (contact_name), and the note a
// buyer gets is the owner's, so it signs with their first name.
test("a queued note signs with the owner's first name from the client's row", async () => {
  const store = memoryStore({ clients: { henderson: { ...henderson(), contact: { email: null, business: "Henderson Supply", name: "Dale" } } } });
  await runAgent({ store, clientId: "henderson", trigger: "file", now: T0 });
  await runAgent({ store, clientId: "henderson", trigger: "catch_up", now: later(1.5) });
  const sends = store.outbox.filter((e) => e.type === "send");
  assert.ok(sends.length > 0 && sends.every((e) => /^Hi, it's Dale, Henderson Supply\./.test(e.body.words)), JSON.stringify(sends.map((e) => e.body.words)));
});

test("what is due is graded on the client's own files and sealed; a call whose files end too soon waits", async () => {
  const inputs = henderson();
  const store = memoryStore({ clients: { henderson: inputs } });
  await runAgent({ store, clientId: "henderson", trigger: "file", now: T0 });
  await runAgent({ store, clientId: "henderson", trigger: "catch_up", now: later(1.5) });
  // a month on: Fresho stopped charging (the statement runs on with no charge), nothing else changed
  for (const [d, x, c] of [["2026-12-15", "TRINITY INDUSTRIAL PARK RENT", -320000], ["2027-01-02", "TRINITY INDUSTRIAL PARK RENT", -320000]]) {
    store.inputsOf.henderson.statement.rows.unshift({ line: 9000, date: d, description: x, cents: c });
  }
  const res = await runAgent({ store, clientId: "henderson", trigger: "catch_up", now: later(1.5 + MEASURE_AFTER_DAYS + 1) });
  const tool = [...store.callsById.values()].find((c) => c.dedupe_key === "tool:Fresho");
  assert.ok(res.graded.includes(tool.id));
  assert.equal(tool.state, "landed");
  assert.equal(tool.credited_cents, 49900, "a month of Fresho, credited at the promise and never above it");
  assert.ok(store.outbox.some((e) => e.type === "push" && e.body.title === "A call landed" && e.body.call === tool.id));
  const waiting = [...store.callsById.values()].filter((c) => c.state === "due");
  assert.ok(waiting.length > 0 && waiting.every((c) => res.waiting.includes(c.id)));
  const v = verifyBundle(store.records.get("henderson"));
  assert.equal(v.status, "ok", JSON.stringify(v.problems));
  assert.equal(v.measured, res.graded.length);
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
  assert.equal(store.outbox.filter((e) => e.type === "feed").length, kept.sealed.length, "one feed line per call kept, none for the stopped run");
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

test("once a call is out, the feed says who does it: a buyer's note is quoted, and a rebate or a supplier's price is the owner's to send", () => {
  const c = (kind) => ({ kind, action_text: "Claim 2026 Q3's volume rebate from GULF COAST POULTRY.", evidence: { account: "Joe's Diner" } });
  assert.equal(feedLineOut(c("rebate"), null), "Yours to send: Claim 2026 Q3's volume rebate from GULF COAST POULTRY.");
  assert.match(feedLineOut(c("price_creep"), null), /^Yours to send: /);
  assert.match(feedLineOut(c("slipping"), null), /^On it: /);
  assert.equal(feedLineOut(c("slipping"), "Hi"), `Yours to send to Joe's Diner: "Hi"`);
});
