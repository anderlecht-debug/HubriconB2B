// The held-back twin (Hagen, 2026-12-13: "Build it") and "Once" across kinds, on Henderson Supply, an invented
// example, with the twin's house rule turned on (the sample itself runs with it off). About one account in four of
// the kinds in HOLD_BACK is held back by a draw from its call's own fingerprint: sealed like any call, sent nothing
// for 30 days, measured, credited nothing; a win of that kind is then credited above the held-back accounts that
// came back anyway. The rows added here are made up, for the test only.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { verifyBundle } from "../assets/verify.js";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importBills, importInvoices } from "./importer.js";
import { readStatement } from "./bank.js";
import { cautiousRate, creditWins } from "./attack.js";
import { callFromFind, emptyRecord, sealCalled } from "./calls.js";
import { HELD, HOLD_BACK, callId, findAll, heldGroup, holdBackDraw, lineKey, measure, measureHeld, runAgent } from "./agent.js";
import { memoryStore } from "./agent_store.js";

const { files, golden } = build();
const DAY = 86400000;
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
const later = (days) => new Date(T0.getTime() + days * DAY);
globalThis.fetch = () => { throw new Error("the agent sent something"); };
const henderson = (holdBack = true) => {
  const setup = JSON.parse(files[`${PREFIX}setup.json`]);
  setup.house_rules = { ...setup.house_rules, hold_back: holdBack };
  return {
    setup,
    invoices: { name: `${PREFIX}invoice-lines.csv`, rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows },
    bills: { name: `${PREFIX}supplier-bills.csv`, rows: importBills(files[`${PREFIX}supplier-bills.csv`]).rows },
    statement: { name: `${PREFIX}bank-statement.csv`, rows: readStatement(files[`${PREFIX}bank-statement.csv`]).rows },
  };
};
const inputsOf = () => { const h = henderson(); return { setup: h.setup, rows: h.invoices.rows, bills: h.bills.rows, statement: h.statement.rows, files: {} }; };
let line = 700000;

test("the draw is the call's own fingerprint: anyone can redo it, and it holds back about one in four", () => {
  const id = callId("henderson", "slipping:Acme Foods", "2026-11-30");
  const redo = parseInt(createHash("sha256").update(`hold-back|${id}`).digest("hex").slice(0, 13), 16) / 16 ** 13;
  assert.equal(holdBackDraw(id), redo);
  assert.equal(holdBackDraw(id), holdBackDraw(id), "the same call, the same draw");
  assert.notEqual(holdBackDraw(id), holdBackDraw(callId("henderson", "slipping:Acme Foods", "2026-12-01")), "another day, another draw");
  let held = 0;
  const n = 8000;
  for (let i = 0; i < n; i++) if (holdBackDraw(callId(`c${i % 40}`, `slipping:Account ${i}`, "2026-12-01")) < HOLD_BACK.share) held++;
  assert.ok(Math.abs(held / n - 0.25) < 0.015, `${held} of ${n} held back`);
  assert.deepEqual(HOLD_BACK.kinds, ["slipping", "lapsed", "item_stopped", "slow_payer"]);
});

test("a held-back account is sealed with its draw, and gets no note for 30 days", async () => {
  const store = memoryStore({ clients: { henderson: henderson() } });
  const first = await runAgent({ store, clientId: "henderson", trigger: "file", now: T0 });
  const calls = [...store.callsById.values()];
  const held = calls.filter((c) => c.state === HELD);
  assert.deepEqual(held.map((c) => c.dedupe_key).sort(), ["lapsed:Blue Door Catering", "slipping:Acme Foods"], "Henderson's draws hold back two");
  assert.deepEqual(first.heldBack.sort(), held.map((c) => c.id).sort());
  const record = store.records.get("henderson");
  assert.equal(verifyBundle(record).status, "ok");
  for (const c of held) {
    // the seal records which account was held back and the number that decided it, inside the evidence it hashes
    const hb = c.evidence.hold_back;
    assert.deepEqual(hb, { held: true, draw: Math.floor(holdBackDraw(c.id) * 1e6) / 1e6, share: 0.25, seed: `hold-back|${c.id}`, days: 30 });
    assert.ok(hb.draw < 0.25);
    assert.deepEqual(record.evidence[c.id].before.hold_back, hb);
    const entry = record.entries.find((e) => e.entry_key === `called:${c.id}`);
    assert.equal(entry.document.expected_usd, "0.00", "a held-back account is expected to earn nothing: it is the comparison");
    assert.match(entry.document.action_text, /^Hold .+ back on purpose: no note for 30 days/);
    assert.ok(store.outbox.some((e) => e.type === "feed" && e.body.call === c.id && /^Held back on purpose: no note to .+ for 30 days, so you only pay for what beats the accounts left alone\.$/.test(e.body.line)));
  }
  // every other drawn call is sealed with its draw too, at or above a quarter
  const drawn = calls.filter((c) => c.evidence.hold_back && !c.evidence.hold_back.held);
  assert.ok(drawn.length > 0);
  for (const c of drawn) assert.ok(c.evidence.hold_back.draw >= 0.25 && HOLD_BACK.kinds.includes(c.kind), c.dedupe_key);
  // the stop window passes and the moves go out: nothing at all goes to a held-back account
  await runAgent({ store, clientId: "henderson", now: later(1.5) });
  const sent = store.outbox.filter((e) => e.type === "send");
  assert.ok(sent.length > 0, "the other moves went out");
  for (const c of held) assert.ok(!sent.some((e) => e.body.to === c.evidence.account), `nothing sent to ${c.evidence.account}`);
  assert.ok(held.every((c) => store.callsById.get(c.id).out_at), "its 30 days start when the moves beside it go out");
  // a move planned for a held-back account in those days waits; it is never sent while the account is held
  const acme = held.find((c) => c.evidence.account === "Acme Foods");
  const f = findAll(inputsOf(), golden.fixed_day).finds.find((x) => x.kind === "cross_sell") ?? { kind: "cross_sell", worth: { low: 0, high: 0 } };
  const planted = { ...callFromFind({ ...f, who: "Acme Foods", move: "Offer Acme Foods fryer oil.", evidence: { file: "x", lines: [] } },
    { clientId: "henderson", directiveId: "planted", issuedAt: later(2).toISOString() }), state: "coming_up", find: { ...f, who: "Acme Foods" } };
  store.callsById.set("planted", planted);
  store.records.set("henderson", sealCalled(store.records.get("henderson"), planted, later(2).toISOString()));
  // its 30 days run from when the moves beside it went out (day 1.5), so a note on day 31 would still land inside them
  for (const d of [4, 10, 20, 31]) await runAgent({ store, clientId: "henderson", now: later(d) });
  assert.equal(store.callsById.get("planted").state, "coming_up", "still waiting");
  assert.ok(!store.outbox.some((e) => e.type === "send" && e.body.to === acme.evidence.account), "Acme hears nothing while held back");
  // once its days are over, it goes
  await runAgent({ store, clientId: "henderson", now: later(32) });
  assert.equal(store.callsById.get("planted").state, "out");
});

test("a house rule turns holding back off: every account gets its note, and nothing is drawn", async () => {
  const store = memoryStore({ clients: { henderson: henderson(false) } });
  const res = await runAgent({ store, clientId: "henderson", trigger: "file", now: T0 });
  const calls = [...store.callsById.values()];
  assert.deepEqual(res.heldBack, []);
  assert.ok(!calls.some((c) => c.state === HELD || c.evidence.hold_back));
  assert.equal(calls.find((c) => c.dedupe_key === "slipping:Acme Foods").state, "needs_yes");
});

test("a held-back account is measured on its own, sealed, and credited nothing", async () => {
  const store = memoryStore({ clients: { henderson: henderson() } });
  await runAgent({ store, clientId: "henderson", trigger: "file", now: T0 });
  await runAgent({ store, clientId: "henderson", now: later(1.5) });
  const acme = [...store.callsById.values()].find((c) => c.dedupe_key === "slipping:Acme Foods");
  const from = acme.out_at.slice(0, 10);
  // Acme comes back on its own on Dec 12, and the file reaches past its 30 days
  const usual = store.inputsOf.henderson.invoices.rows.filter((r) => r.who === "Acme Foods" && r.when === "2026-11-12");
  const back = usual.map((r) => ({ ...r, line: line++, when: "2026-12-12", invoice: "HELD-BACK-1" }));
  const end = { who: "Joe's Diner", when: "2027-01-05", code: "SAL04", what: "Salsa, 1 gal, 4 ct", qty: 1, unitCents: 4940, cents: 4940, invoice: "END", line: line++ };
  assert.ok(from < "2026-12-12");
  // not yet: the files stop short of its 30 days
  assert.equal(measureHeld(acme, { rows: store.inputsOf.henderson.invoices.rows }), null);
  store.inputsOf.henderson.invoices.rows.push(...back, end);
  const res = await runAgent({ store, clientId: "henderson", trigger: "file", now: later(33) });
  const after = store.callsById.get(acme.id);
  assert.ok(res.compared.includes(acme.id));
  assert.equal(after.state, HELD, "it stays held back: never landed, never missed");
  assert.deepEqual(after.held_result, { came_back: true, cents: back.reduce((s, r) => s + r.cents, 0), days: null });
  assert.equal(after.credited_cents, undefined, "credited nothing");
  const m = store.records.get("henderson").entries.find((e) => e.entry === "measured" && e.document.directive_id === acme.id);
  assert.equal(m.document.status, HELD);
  assert.equal(verifyBundle(store.records.get("henderson")).status, "ok");
  // and it is never measured twice
  const again = await runAgent({ store, clientId: "henderson", now: later(34) });
  assert.ok(!again.compared.includes(acme.id));
});

test("a win is credited above the held-back accounts once five are measured, and the Record says which was used", () => {
  const inputs = inputsOf();
  const slip = findAll(inputs, golden.fixed_day).finds.find((x) => x.kind === "slipping" && x.who === "Acme Foods");
  const out = "2026-12-04T15:00:00Z";
  const call = { ...callFromFind(slip, { clientId: "henderson", directiveId: "moved", issuedAt: out }), out_at: out, find: slip };
  // Acme returns on Dec 10 and the file reaches Jan 7
  const usual = inputs.rows.filter((r) => r.who === "Acme Foods" && r.when === "2026-11-12");
  const world = { ...inputs, rows: [...inputs.rows, ...usual.map((r) => ({ ...r, line: line++, when: "2026-12-10", invoice: "BACK" })),
    { who: "Joe's Diner", when: "2027-01-07", code: "SAL04", what: "Salsa", qty: 1, unitCents: 4940, cents: 4940, invoice: "END", line: line++ }] };
  const sold = usual.reduce((s, r) => s + r.cents, 0);
  const heldCall = (i, cameBack) => ({ id: `held-${i}`, kind: "slipping", state: HELD, held_result: { came_back: cameBack, cents: 0, days: null } });
  // four held back: too few to compare, so the account's own history decides, at the cautious end, as before
  const four = [heldCall(1, true), heldCall(2, false), heldCall(3, false), heldCall(4, false)];
  const own = measure(call, world, [], { held: four });
  assert.equal(own.basis.basis, "history");
  assert.match(own.says, /of quiet spells in your own files that ended with no reminder/);
  // five held back, one came back: credited above the cautious end of 1 in 5
  const five = [...four, heldCall(5, false)];
  assert.deepEqual(heldGroup(five, "slipping"), { spells: 5, back: 1, ids: ["held-1", "held-2", "held-3", "held-4", "held-5"] });
  const m = measure(call, world, [], { held: five });
  const want = creditWins([{ cents: sold }], { spells: 5, back: 1 }, { basis: "held_back" });
  assert.equal(m.cents, want.cents);
  assert.equal(m.cents, Math.floor((sold * (1 - cautiousRate({ spells: 5, back: 1 }))) / 100) * 100);
  assert.match(m.says, /^Credited above the \d+% of the accounts held back from this kind of note that came back anyway \(1 of 5, taken at the cautious end\): \$[\d,]+\.$/);
  assert.deepEqual(m.basis, { basis: "held_back", rate: Math.round(cautiousRate({ spells: 5, back: 1 }) * 10000) / 10000, spells: 5, back: 1, held_back: five.map((c) => c.id) });
  // held-back accounts of another kind are not this kind's comparison
  assert.equal(measure(call, world, [], { held: five.map((c) => ({ ...c, kind: "lapsed" })) }).basis.basis, "history");
});

test("one account, a reminder and a cross-sell, one order: credited once, to the older call", async () => {
  const h = henderson(false);
  const inputs = inputsOf();
  const { finds } = findAll(inputs, golden.fixed_day);
  const slip = finds.find((x) => x.kind === "slipping" && x.who === "Acme Foods");
  const cs0 = finds.find((x) => x.kind === "cross_sell");
  const cs = { ...cs0, who: "Acme Foods", item: "TOM10", product: "Diced tomatoes, #10, 6 ct", move: "Offer Acme Foods diced tomatoes." };
  const out = "2026-12-02T15:00:00Z";
  const a = { ...callFromFind(slip, { clientId: "henderson", directiveId: "a-slip", issuedAt: "2026-11-30T15:00:00Z" }), state: "out", out_at: out, find: slip };
  const b = { ...callFromFind(cs, { clientId: "henderson", directiveId: "b-cross", issuedAt: "2026-12-01T15:00:00Z" }), state: "out", out_at: out, find: cs };
  // one order on Dec 15, with $600 of the offered tomatoes in it; the file reaches Jan 5
  const order = [
    { who: "Acme Foods", whoNo: "C-1001", when: "2026-12-15", code: "TOM10", what: "Diced tomatoes, #10, 6 ct", qty: 20, unitCents: 3000, cents: 60000, invoice: "ONCE-1", line: line++ },
    { who: "Acme Foods", whoNo: "C-1001", when: "2026-12-15", code: "FRY35", what: "Fryer oil, 35 lb jug", qty: 40, unitCents: 4530, cents: 181200, invoice: "ONCE-1", line: line++ },
    { who: "Joe's Diner", whoNo: "C-1002", when: "2027-01-05", code: "SAL04", what: "Salsa, 1 gal, 4 ct", qty: 1, unitCents: 4940, cents: 4940, invoice: "ONCE-END", line: line++ },
  ];
  h.invoices.rows.push(...order);
  const store = memoryStore({ clients: { henderson: h } });
  // the newer call first in the store: the run still grades the older one first
  store.callsById.set(b.id, b); store.callsById.set(a.id, a);
  store.records.set("henderson", sealCalled(sealCalled(emptyRecord("henderson"), a, a.issued_at), b, b.issued_at));
  const res = await runAgent({ store, clientId: "henderson", now: new Date("2027-01-03T16:00:00Z") });
  assert.deepEqual(res.graded, ["a-slip", "b-cross"], "oldest first");
  const ga = store.callsById.get("a-slip"), gb = store.callsById.get("b-cross");
  assert.ok(ga.credited_cents > 0, "the reminder is credited");
  const tomato = lineKey(order[0]);
  assert.ok(ga.claimed_lines.includes(tomato), "the order's lines are the reminder's");
  assert.equal(gb.credited_cents, 0, "the cross-sell counts nothing from the same order");
  assert.equal(gb.measured.says, "Acme Foods has not bought diced tomatoes since the call.");
  assert.deepEqual(gb.claimed_lines, []);
  // the order's $2,412 was counted by one call only
  const counted = [ga, gb].flatMap((c) => c.claimed_lines);
  assert.equal(counted.filter((k) => k === tomato).length, 1);
  assert.equal(verifyBundle(store.records.get("henderson")).status, "ok");
});
