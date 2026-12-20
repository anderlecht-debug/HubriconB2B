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
import { importInvoices } from "./importer.js";
import { importBills } from "./bill_import.js";
import { readStatement } from "./bank.js";
import { cautiousShare, creditWins, orderSeries, quietComeBackRate, shareStats, stateOf } from "./attack.js";
import { callFromFind, emptyRecord, sealCalled } from "./calls.js";
import { HELD, HOLD_BACK, callId, findAll, heldGroup, holdBackDraw, lineKey, measure, measureHeld, runAgent, settleCohorts } from "./agent.js";
import { memoryStore } from "./agent_store.js";

const { files, golden } = build();
const DAY = 86400000;
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
const later = (days) => new Date(T0.getTime() + days * DAY);
globalThis.fetch = () => { throw new Error("the agent sent something"); };
const henderson = (holdBack = true) => {
  const setup = JSON.parse(files[`${PREFIX}setup.json`]);
  setup.house_rules = { ...setup.house_rules, hold_back: holdBack };
  setup.own_moves = true; // the old moves' machinery, kept on for its own tests (lib/agent.js OWN_MOVES)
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
  const { share, ...rest } = after.held_result;
  assert.deepEqual(rest, { came_back: true, cents: back.reduce((s, r) => s + r.cents, 0), days: null });
  assert.ok(share > 0, "and what it ordered over its usual 30 days, the share the calls beside it are measured against");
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
  // each held-back account's share: what it ordered with no note over its usual 30 days (measureHeld)
  const heldCall = (i, share) => ({ id: `held-${i}`, kind: "slipping", state: HELD, held_result: { came_back: share > 0, cents: 0, days: null, share } });
  // four held back: too few to compare, so every such moment in the client's own files decides, at the cautious end
  const four = [heldCall(1, 0.9), heldCall(2, 0), heldCall(3, 0), heldCall(4, 0)];
  const own = measure(call, world, [], { held: four });
  assert.equal(own.basis.basis, "history");
  assert.match(own.says, /Accounts in its state in your own files \(\d+ times\) ordered/);
  // five held back, one came back with 90% of its usual month: the expected share is the cautious end of those five
  const five = [...four, heldCall(5, 0)];
  assert.deepEqual(heldGroup(five, "slipping"), { spells: 5, back: 1, ids: ["held-1", "held-2", "held-3", "held-4", "held-5"] });
  const m = measure(call, world, [], { held: five });
  const st = shareStats([0.9, 0, 0, 0, 0]);
  assert.equal(m.expected, Math.ceil(cautiousShare(st) * m.basis.usual_cents));
  assert.equal(m.actual, sold);
  assert.equal(m.cents, sold - m.expected);
  assert.match(m.says, /^Acme Foods ordered \$[\d,]+ in the 30 days since the call\. The 5 accounts held back from this kind of note ordered 18% of their usual 30 days with no note; at the cautious end, \d+% of its usual \$[\d,]+ is \$[\d,]+ it might have ordered anyway\.$/);
  assert.equal(m.basis.basis, "held_back");
  assert.deepEqual(m.basis.held_back, five.map((c) => c.id), "the Record names the accounts it was measured against");
  // held-back accounts of another kind are not this kind's comparison
  assert.equal(measure(call, world, [], { held: five.map((c) => ({ ...c, kind: "lapsed" })) }).basis.basis, "history");
});

// ---------------------------------------------------------------- the cohort (2026-12-13) --
// The estimation scientist's finding: crediting (1 - rate) of each returner's orders, and nothing against the accounts
// that did not return, pays a note that did nothing r(1 - r) of an account's orders. A note that does nothing must be
// credited about $0. A made-up store: 120 accounts ordering at their own rhythm, with now and then a long gap; on day
// 400 every account between 1.5 and 3 of its usual gaps late gets a reminder. In the null world the 30 days after go on
// exactly as before; in the other, each reminded account places one extra usual order in the 30 days.
function store(seed, effect) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const iso = (n) => new Date(Date.UTC(2026, 0, 1) + n * DAY).toISOString().slice(0, 10);
  const T = 400, END = 432, rows = [], noted = [];
  for (let i = 0; i < 120; i++) {
    const G = [7, 10, 14, 21][Math.floor(r() * 4)], V = 50000 + Math.floor(r() * 250000), days = [];
    for (let d = Math.floor(r() * G); d <= END;) { days.push(d); d += Math.max(1, Math.round(G * (r() < 0.12 ? 2 + r() * 3 : 0.7 + r() * 0.6))); }
    const before = days.filter((d) => d <= T);
    const gaps = before.slice(1).map((d, j) => d - before[j]).slice(-12).sort((x, y) => x - y);
    const usual = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0;
    const late = usual && before.length >= 3 && (T - before.at(-1)) / usual >= 1.5 && (T - before.at(-1)) / usual < 3;
    for (const d of days) rows.push({ who: `A${i}`, when: iso(d), code: "X", what: "Paper towels", qty: 1, unitCents: V, cents: V, invoice: `A${i}-${d}`, line: line++ });
    if (late) { noted.push(`A${i}`); if (effect) rows.push({ who: `A${i}`, when: iso(T + 5), code: "X", what: "Paper towels", qty: 1, unitCents: V, cents: V, invoice: `A${i}-x`, line: line++ }); }
  }
  rows.push({ who: "Z", when: iso(END), code: "X", what: "Paper towels", qty: 1, unitCents: 100, cents: 100, invoice: "Z", line: line++ });
  const out = `${iso(T)}T15:00:00Z`;
  const calls = noted.map((who) => {
    const c = { id: who, kind: "slipping", out_at: out, issued_at: out, state: "due", evidence: { account: who }, find: { kind: "slipping", who }, band: null, cap_cents: 10 ** 9 };
    const m = measure(c, { rows }, []);
    return { ...c, excess_cents: m.excess, noise_cents: m.noise, actual: m.actual };
  });
  const credited = settleCohorts(calls, { at: "2027-06-01T00:00:00Z" }).reduce((s, x) => s + x.credited, 0);
  // the old way, for the record: (1 - rate) of each returner's orders, at the rate read from the client's own files
  const old = calls.reduce((s, c) => {
    const [ser] = orderSeries(rows, out.slice(0, 10), c.id), st = stateOf(ser, Date.parse(`${out.slice(0, 10)}T00:00:00Z`) / DAY);
    return s + creditWins([{ cents: c.actual }], quietComeBackRate(rows.filter((x) => x.when <= out.slice(0, 10)), Math.round(st.ratio * st.gap), out.slice(0, 10))).cents;
  }, 0);
  return { credited, old, orders: calls.reduce((s, c) => s + c.actual, 0), n: calls.length };
}

test("a cohort of reminders that did nothing is credited about $0, where crediting (1 - rate) a returner paid for noise", () => {
  let zero = 0, credited = 0, orders = 0, old = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    const w = store(seed, false);
    assert.ok(w.n >= 10, `seed ${seed}: ${w.n} reminded`);
    if (w.credited === 0) zero++;
    credited += w.credited; orders += w.orders; old += w.old;
  }
  // measured 2026-12-13: 11 of 12 cohorts credited $0, and $1,889 of $528,599 of orders in all (0.4%); the old way $64,172 (12%)
  assert.ok(zero >= 10, `${zero} of 12 null cohorts credited $0`);
  assert.ok(credited < orders * 0.01, `credited $${credited / 100} of $${orders / 100} that came anyway`);
  assert.ok(old > orders * 0.08, `the old way credited $${old / 100}`);
});

test("a cohort of reminders that did bring orders is credited, at the cautious end", () => {
  let paid = 0, credited = 0, brought = 0;
  for (const seed of [1, 2, 3, 6, 8, 9, 11, 12]) {
    const w = store(seed, true), n = store(seed, false);
    if (w.credited > 0) paid++;
    credited += w.credited; brought += w.orders - n.orders;
  }
  // measured 2026-12-13: 8 of 8 credited, $133,359 of the $217,789 the reminders brought (61%): cautious, never generous
  assert.ok(paid >= 7, `${paid} of 8 cohorts with a real effect were credited`);
  assert.ok(credited > brought * 0.3 && credited < brought, `credited $${credited / 100} of the $${brought / 100} the reminders brought`);
});

test("a month's calls of a kind settle together, once the month is over and none is still out", () => {
  const c = (id, excess, extra = {}) => ({ id, kind: "lapsed", issued_at: "2026-12-03T15:00:00Z", state: "due", band: [10, 2000], excess_cents: excess, noise_cents: 0, ...extra });
  // in the month: nothing settles
  assert.deepEqual(settleCohorts([c("a", 50000)], { at: "2026-12-20T00:00:00Z" }), []);
  // one still out: it waits, until day 75 at the latest
  assert.deepEqual(settleCohorts([c("a", 50000), c("b", 0, { state: "out", excess_cents: undefined })], { at: "2027-01-05T00:00:00Z" }), []);
  assert.equal(settleCohorts([c("a", 50000), c("b", 0, { state: "out", excess_cents: undefined })], { at: "2027-02-20T00:00:00Z" }).length, 1);
  // two that made $500 and $300, one that fell $600 short: $200 in total, shared $125 and $75, the short one $0
  const s = settleCohorts([c("a", 50000), c("b", 30000), c("x", -60000)], { at: "2027-01-05T00:00:00Z" });
  assert.deepEqual(s.map((x) => [x.call.id, x.credited, x.landed]), [["a", 12500], ["b", 7500], ["x", 0]].map(([id, cr]) => [id, cr, cr > 0]));
  assert.ok(s.every((x) => x.sum === 20000 && x.total === 20000));
  // each at most its promise: $5,000 made counts $2,000
  assert.equal(settleCohorts([c("a", 500000)], { at: "2027-01-05T00:00:00Z" })[0].credited, 200000);
  // a shortfall in total credits nobody
  assert.ok(settleCohorts([c("a", 10000), c("x", -60000)], { at: "2027-01-05T00:00:00Z" }).every((x) => x.credited === 0));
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
  // measured oldest first, then each settled with its month's calls of its kind (December is over by Jan 3)
  assert.deepEqual(store.logs.filter((l) => l.what === "measured").map((l) => l.detail.call), ["a-slip", "b-cross"], "oldest first");
  assert.deepEqual([...res.graded].sort(), ["a-slip", "b-cross"]);
  const ga = store.callsById.get("a-slip"), gb = store.callsById.get("b-cross");
  const tomato = lineKey(order[0]);
  assert.ok(ga.claimed_lines.includes(tomato), "the order's lines are the reminder's");
  assert.equal(ga.measured.basis.excess_cents, ga.excess_cents, "the reminder's grade: the order less what Acme's state orders with no note");
  assert.equal(gb.credited_cents, 0, "the cross-sell counts nothing from the same order");
  assert.match(gb.measured.says, /^Acme Foods has not bought diced tomatoes since the call\./);
  assert.deepEqual(gb.claimed_lines, []);
  // the order's $2,412 was counted by one call only
  const counted = [ga, gb].flatMap((c) => c.claimed_lines);
  assert.equal(counted.filter((k) => k === tomato).length, 1);
  assert.equal(verifyBundle(store.records.get("henderson")).status, "ok");
});
