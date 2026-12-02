// The call log after the call: the steps from a yes on the phone to the PMF bar, their due days,
// the evening PMF line, and the clearing of old calls that must never change a count that decides.
// Every lead, call and step here is MADE UP (555-01xx numbers are reserved for fiction).
// Every test pins its own days: none reads today's clock.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GOLIVE_DEADLINE_DAYS, LATER_MAX, PMF_BAR, STEPS, addDays, addMonth, archive, callbacksBy, dialsOf, dueBy,
  entry, fromCsv, funnel, leadFacts, merge, owners, pmf, queue, readList, stepEntry, toCsv,
} from "./call_log.js";
import { GOLIVE_DEADLINE_DAYS as CHECKOUT_DEADLINE } from "./checkout.js";

const at = (iso, h = 10, m = 0) => new Date(`${iso}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`);
const lead = (n, name = `MADE-UP owner ${n}`) => ({ key: `21455501${String(n).padStart(2, "0")}`, name });
const nextOf = (log, key) => owners(log).find((o) => o.key === key)?.next ?? null;

test("the go-live deadline is the one checkout uses", () => {
  assert.equal(GOLIVE_DEADLINE_DAYS, CHECKOUT_DEADLINE);
  assert.equal(PMF_BAR, 3);
});

test("calendar days: n days on, and a month on that never runs past the month's end", () => {
  assert.equal(addDays("2026-12-25", 14), "2027-01-08");
  assert.equal(addMonth("2026-12-10"), "2027-01-10");
  assert.equal(addMonth("2027-01-31"), "2027-02-28");
  assert.equal(addMonth("2028-01-31"), "2028-02-29");
});

test("each step's due day: text check the next day, money at 14 days, go-live at 7 (deadline 14), renewal a month on", () => {
  const a = lead(1);
  let log = [entry(a, "heard", at("2026-12-01"), { opener: "A" }), stepEntry(a, "texted", "yes", at("2026-12-01", 10, 5))];
  assert.deepEqual(nextOf(log, a.key), { step: "sent", due: "2026-12-02", deadline: null });
  log.push(stepEntry(a, "sent", "yes", at("2026-12-02"), { who: "MADE-UP customer Rivera" }));
  assert.equal(nextOf(log, a.key).due, "2026-12-15", "14 days after the link");
  log.push(stepEntry(a, "money", "yes", at("2026-12-15"), { who: "MADE-UP Rivera paid $640" }));
  assert.deepEqual(nextOf(log, a.key), { step: "saved", due: "2026-12-15", deadline: null }, "ask for the card the day money comes in");
  log.push(stepEntry(a, "saved", "yes", at("2026-12-15", 11)));
  assert.deepEqual(nextOf(log, a.key), { step: "live", due: "2026-12-22", deadline: "2026-12-29" });
  log.push(stepEntry(a, "live", "yes", at("2026-12-20")));
  assert.deepEqual(nextOf(log, a.key), { step: "renewed", due: "2027-01-20", deadline: null });
  log.push(stepEntry(a, "renewed", "yes", at("2027-01-20")));
  assert.equal(nextOf(log, a.key), null, "renewed: nothing more is due");
});

test("a card saved on the call goes straight to go-live, and every owner past the card has a due day", () => {
  const b = lead(2);
  const log = [entry(b, "card", at("2026-12-03"), { opener: "B" })];
  assert.deepEqual(nextOf(log, b.key), { step: "live", due: "2026-12-10", deadline: "2026-12-17" });
  const due = dueBy(log, "2026-12-18");
  assert.equal(due.length, 1);
  assert.equal(due[0].late, 8);
  assert.equal(due[0].pastDeadline, true, "past day 14 the row says the card will not be charged");
});

test("a yes with no name is a no, a no ends the chain, and three 'couldn't reach him' end it as not reached", () => {
  const c = lead(3), d = lead(4), e = lead(5);
  const log = [
    stepEntry(c, "texted", "yes", at("2026-12-01")), stepEntry(c, "sent", "yes", at("2026-12-02"), { who: "  " }),
    stepEntry(d, "texted", "yes", at("2026-12-01")), stepEntry(d, "sent", "no", at("2026-12-02"), { words: "MADE-UP: didn't get to it" }),
    stepEntry(e, "texted", "yes", at("2026-12-01")),
    ...[2, 3, 4].map((day) => stepEntry(e, "sent", "later", at(`2026-12-0${day}`))),
  ];
  assert.equal(owners(log).find((o) => o.key === c.key).steps.sent.result, "no");
  assert.equal(nextOf(log, c.key), null);
  assert.equal(nextOf(log, d.key), null);
  assert.deepEqual(nextOf(log, e.key), { step: "sent", notReached: true });
  const p = pmf(log);
  assert.equal(p.steps.find((s) => s.id === "sent").n, 0, "no named text, no count");
  assert.equal(p.notReached, 1);
  assert.equal(LATER_MAX, 3);
});

test("'couldn't reach him' moves the check to the next day; a later answer corrects an earlier one", () => {
  const f = lead(6);
  const log = [stepEntry(f, "texted", "yes", at("2026-12-01")), stepEntry(f, "sent", "later", at("2026-12-02"))];
  assert.equal(nextOf(log, f.key).due, "2026-12-03");
  assert.deepEqual(dueBy(log, "2026-12-02"), []);
  log.push(stepEntry(f, "sent", "no", at("2026-12-03")), stepEntry(f, "sent", "yes", at("2026-12-03", 15), { who: "MADE-UP Patel" }));
  assert.equal(nextOf(log, f.key).step, "money");
});

test("due today: the oldest first, then the closest to money", () => {
  const g = lead(7), h = lead(8), i = lead(9);
  const log = [
    stepEntry(g, "texted", "yes", at("2026-12-01")),
    entry(h, "card", at("2026-11-24")),
    stepEntry(i, "texted", "yes", at("2026-11-30")),
  ];
  assert.deepEqual(dueBy(log, "2026-12-02").map((x) => [x.name, x.step, x.due]), [
    [h.name, "live", "2026-12-01"], [i.name, "sent", "2026-12-01"], [g.name, "sent", "2026-12-02"],
  ]);
});

test("the PMF line counts only what was logged: renewed n of 3, and the owners at each step", () => {
  const log = [];
  for (let n = 10; n < 16; n++) log.push(entry(lead(n), n < 14 ? "heard" : "no_answer", at("2026-12-01", 9 + (n - 10))));
  log.push(stepEntry(lead(10), "texted", "yes", at("2026-12-01", 11)), stepEntry(lead(11), "texted", "yes", at("2026-12-01", 12)));
  log.push(stepEntry(lead(10), "sent", "yes", at("2026-12-02"), { who: "MADE-UP Ortiz" }));
  log.push(entry(lead(12), "card", at("2026-12-01", 13)), stepEntry(lead(12), "live", "yes", at("2026-12-05")), stepEntry(lead(12), "renewed", "yes", at("2027-01-05")));
  const p = pmf(log);
  assert.equal(p.renewed, 1);
  assert.equal(p.bar, 3);
  assert.deepEqual(Object.fromEntries(p.steps.map((s) => [s.id, s.n])), { reached: 4, texted: 2, sent: 1, money: 0, card: 1, live: 1, renewed: 1 });
  assert.deepEqual(STEPS.map((s) => s.id), ["texted", "sent", "money", "saved", "live", "renewed"]);
});

test("a step is never a dial: steps change neither who comes next nor the dial counts", () => {
  const leads = [lead(20), lead(21), lead(22)];
  const dials = [entry(leads[0], "heard", at("2026-12-01", 9)), entry(leads[1], "no_answer", at("2026-12-01", 9, 5))];
  const steps = [stepEntry(leads[0], "texted", "yes", at("2026-12-01", 9, 2)), stepEntry(leads[2], "texted", "yes", at("2026-12-01", 9, 3))];
  for (const t of [at("2026-12-01", 9, 30), at("2026-12-01", 12)]) {
    assert.deepEqual(queue(leads, [...dials, ...steps], t).map((l) => l.key), queue(leads, dials, t).map((l) => l.key));
  }
  const withSteps = funnel([...dials, ...steps]), without = funnel(dials);
  assert.equal(withSteps.dials, 2);
  assert.deepEqual(withSteps.steps, without.steps);
  assert.equal(dialsOf([...dials, ...steps]).length, 2);
});

test("an owner's no after the call keeps his words for the evening", () => {
  const j = lead(23);
  const f = funnel([entry(j, "heard", at("2026-12-01")), stepEntry(j, "texted", "yes", at("2026-12-01")), stepEntry(j, "sent", "no", at("2026-12-02"), { words: "MADE-UP: my wife does the billing" })]);
  assert.ok(f.words.some((w) => w.words.includes("my wife does the billing") && w.stage === "sent: no"));
});

test("a gatekeeper's 'he is in at 2' puts the lead back at 2, and the morning lists it", () => {
  const k = lead(24), l = lead(25);
  const log = [entry(k, "gatekeeper", at("2026-12-01", 9), { callback: at("2026-12-01", 14).toISOString(), callbackLabel: "Today 2pm" }), entry(l, "no_answer", at("2026-12-01", 12))];
  assert.deepEqual(queue([k, l], log, at("2026-12-01", 13)).map((x) => x.key), [], "not before 2, and the other is resting");
  assert.deepEqual(queue([k, l], log, at("2026-12-01", 14, 1)).map((x) => x.key), [k.key, l.key], "the callback first");
  const cbs = callbacksBy([k, l], log, "2026-12-01");
  assert.deepEqual(cbs.map((c) => [c.lead.key, c.gatekeeper]), [[k.key, true]]);
  log.push(entry(k, "reached", at("2026-12-01", 14, 2), { reason: "Too busy" }));
  assert.deepEqual(callbacksBy([k, l], log, "2026-12-01"), [], "answered: gone from the list");
});

// Seeded so the run is the same every time.
function seeded(seed) { return () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31); }

test("clearing old calls, then importing the export back, gives the counts of the whole log: nothing lost, nothing twice", () => {
  const rnd = seeded(7);
  const leads = Array.from({ length: 300 }, (_, n) => ({ key: `972555${String(n).padStart(4, "0")}`, name: `MADE-UP ${n}` }));
  const stages = ["no_answer", "no_answer", "no_answer", "gatekeeper", "bad_number", "reached", "heard", "heard", "opened", "card"];
  const log = [];
  for (let n = 0; n < 2000; n++) {
    const l = leads[Math.floor(rnd() * leads.length)];
    const day = addDays("2026-09-01", Math.floor(rnd() * 90));
    const stage = stages[Math.floor(rnd() * stages.length)];
    const extra = { opener: "ABC"[Math.floor(rnd() * 3)] };
    if (stage === "heard" && rnd() < 0.4) extra.amount = Math.round(rnd() * 6000);
    if (stage === "heard" && rnd() < 0.2) extra.callback = at(addDays(day, 1), 9).toISOString();
    log.push(entry(l, stage, at(day, 8 + Math.floor(rnd() * 10), Math.floor(rnd() * 60)), extra));
    if (stage === "opened" && rnd() < 0.7) log.push(stepEntry(l, "texted", "yes", at(day, 19)));
  }
  const now = at("2026-11-30", 20);
  const { keep, dropped, cleared } = archive(log, null, now, 30);
  assert.ok(dropped > 100, `old rings go (${dropped})`);
  const whole = funnel(log);
  assert.deepEqual(funnel(keep, { cleared }), whole, "every count stays, the dials and the answer rate too");
  assert.deepEqual(pmf(keep), pmf(log));
  for (const t of [now, at("2026-12-01", 10), at("2026-12-03", 15)]) {
    assert.deepEqual(queue(leads, keep, t, cleared).map((l) => l.key), queue(leads, log, t).map((l) => l.key));
  }
  const back = merge(keep, fromCsv(toCsv(log, leads)));
  assert.equal(back.length, log.length, "the import adds each cleared call once");
  assert.deepEqual(funnel(back), whole);
  assert.deepEqual(funnel(back, { cleared }), whole, "the rings brought back are not counted twice");
  assert.deepEqual(queue(leads, back, now, cleared).map((l) => l.key), queue(leads, log, now).map((l) => l.key));
});

test("a step goes out as CSV and comes back the same; a row with an unknown step or result is dropped", () => {
  const m = lead(26);
  const s = stepEntry(m, "money", "yes", at("2026-12-15"), { who: "MADE-UP Nguyen, $1,200" });
  const back = fromCsv(toCsv([s]));
  assert.equal(back.length, 1);
  assert.deepEqual([back[0].kind, back[0].step, back[0].result, back[0].who, back[0].day], ["step", "money", "yes", s.who, "2026-12-15"]);
  const bad = toCsv([{ ...s, id: "x1", step: "maybe" }, { ...s, id: "x2", result: "sure" }]);
  assert.equal(fromCsv(bad).length, 0);
  assert.throws(() => stepEntry(m, "maybe", "yes"), /Not a step/);
});

test("the list's own columns say who to ask for, where, and why: the sourcing tool's columns and plain ones", () => {
  const src = readList([
    "rank,phone,business,licence_holder,why_this_one,answer_tier,need_tier,county,phone_type",
    "1,(214) 555-0130,MADE-UP Arctic Air,MADE-UP Dale Pruitt,one licence; owner is the licence holder,high,mid,Dallas,landline",
  ].join("\n"));
  assert.equal(src.nameCol, "business");
  assert.deepEqual(leadFacts(src.leads[0]), { ask: "MADE-UP Dale Pruitt", place: "Dallas", why: "one licence; owner is the licence holder" });
  const plain = readList("Business Name,Owner,Phone,City\nMADE-UP Cool Air,MADE-UP Owner 1,214-555-0131,Mesquite\n");
  assert.deepEqual(leadFacts(plain.leads[0]), { ask: "MADE-UP Owner 1", place: "Mesquite", why: "" });
});

test("red team: a later 'no' takes a card back, a renewal counts only on a go-live, and an answer is never a dial", () => {
  const a = lead(40), b = lead(41);
  const log = [
    entry(a, "heard", at("2026-12-01")), stepEntry(a, "saved", "yes", at("2026-12-02")), stepEntry(a, "saved", "no", at("2026-12-02", 15)),
    entry(b, "card", at("2026-12-01")), stepEntry(b, "live", "no", at("2026-12-08")), stepEntry(b, "renewed", "yes", at("2027-01-08")),
  ];
  assert.equal(nextOf(log, a.key), null, "no card, no go-live due");
  const p = Object.fromEntries(pmf(log).steps.map((s) => [s.id, s.n]));
  assert.deepEqual([p.card, p.live, p.renewed], [1, 0, 0]);
  assert.equal(funnel(log, { from: "2026-12-01" }).dials, 2);
});

test("red team: after clearing, the dials, the answer rate and the hours are the whole log's", () => {
  const a = lead(42), b = lead(43);
  const log = [entry(a, "no_answer", at("2026-09-01", 9)), entry(a, "no_answer", at("2026-09-01", 12)), entry(a, "heard", at("2026-09-02")),
    entry(b, "no_answer", at("2026-11-20", 9)), entry(b, "reached", at("2026-11-20", 12))];
  const { keep, cutDay, cleared } = archive(log, null, at("2026-11-30", 20), 30);
  assert.equal(cutDay, "2026-10-31");
  assert.equal(keep.length, 3, "both old rings go; the old owner call stays");
  assert.deepEqual(funnel(keep, { cleared }), funnel(log));
});
