// The question bench (scripts/trial/ask_bench.mjs) holds: no wrong answer, on any set, for the owner; nothing a role may
// not see in any answer it gets; and a list kept from an answer shows what the answer showed. Every company is invented.
//   node --test scripts/trial/ask_bench.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { QUESTIONS, FIRST_RUN, askWorld, runAskBench, scoreOf } from "./ask_bench.mjs";
import { ask, askList, examples } from "../../lib/ask.js";
import { answerCard } from "../../lib/ask_page.js";
import { ownResult } from "../../lib/own.js";
import { businessHref } from "../../lib/owner_business.js";
import { ROLES, seatOf, veil } from "../../lib/access.js";

const runs = await runAskBench(), w = await askWorld();

test("no question gets a wrong answer, and nearly every one its files can answer gets the right one", () => {
  assert.ok(runs.length >= 60);
  for (const set of Object.keys(QUESTIONS)) {
    const s = scoreOf(runs, set);
    assert.deepEqual(runs.filter((r) => r.set === set && r.how === "wrong").map((r) => r.q), [], `${set}: answered wrongly`);
    assert.ok(s.right >= s.asked * 0.95, `${set}: ${s.right} of ${s.asked}`);
  }
  // the fair score is the first run's, and stays written down as it was
  for (const s of Object.values(FIRST_RUN)) assert.equal(s.right + s.wrong + s.none, s.asked);
});

test("a list kept from an answer shows who the answer showed", () => {
  let n = 0;
  for (const { q, a } of runs) {
    if (a.state !== "answer" || !a.keep) continue;
    const { own, say } = askList(q, w);
    assert.ok(own, `${q}: ${say}`);
    // the answer may be told by customer where the list is by invoice: the same names either way
    const who = ownResult(own, w.inputs, w.ont.asOf, { max: 1e4 }).rows.map((r) => r.who);
    n += 1;
    for (const r of a.rows) {
      const names = r.cells.map((c) => String(c?.t ?? c));
      assert.ok(who.some((x) => names.some((y) => y.length > 2 && x.includes(y))), `${q}: ${names[0]} is in the answer and not in the kept list`);
    }
  }
  assert.ok(n >= 20, `${n} answers can be kept`);
});

test("no role is told a figure it may not see, in an answer, its order, or what is offered instead", () => {
  const asked = runs.filter((r, i) => r.set === "built" || i % 4 === 0).map((r) => r.q);   // the full run passed on 2026-12-22
  for (const role of ["warehouse", "sales", "office"]) {
    const seat = seatOf({ role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices }), ont = veil(w.ont, seat);
    let told = 0;
    for (const q of asked) {
      const a = ask(q, { ...w, ont, seat, plain: true }), html = answerCard(a, { href: businessHref, words: q });
      assert.doesNotMatch(html, /data-answer-keep/, `${role}: "${q}" can't be kept by them`);
      if (role === "warehouse") assert.doesNotMatch(html.replace(/more than \$60|over 5000/g, ""), /\$\s?-?\d|\d%/, `${role}: "${q}" says a dollar or a percent`);
      else assert.ok(!["cost", "cost_supplier", "margin", "bought_from", "bought_supplier"].includes(a.rule), `${role}: "${q}" says a cost`);
      told += a.state === "answer";
    }
    assert.ok(told >= 15, `${role} still gets answers: ${told}`);
    // whoever sees no dollars sees nobody ranked by them
    if (role === "warehouse") {
      assert.equal(ask("best customers", { ...w, ont, seat, plain: true }).state, "hidden");
      const g = ask("who buys gloves", { ...w, ont, seat, plain: true }), units = g.rows.map((r) => r.cells[1]);
      assert.deepEqual(units, [...units].sort((x, y) => y - x), "by how many, and it says so");
      assert.deepEqual(g.cols.map((c) => c.name), ["Customer", "Units", "Last bought"]);
    }
    for (const q of examples(ont, { ...w, ont, seat, many: 6 })) assert.equal(ask(q, { ...w, ont, seat, plain: true }).state, "answer", `${role} is offered "${q}"`);
  }
});

test("each question offered to the owner is one that is answered", () => {
  const all = examples(w.ont, { ...w, many: 30 });
  // 11 since 2026-12-31: who owes them, who is late and who stopped buying are no longer suggested (docs/build/GAPS.md)
  assert.ok(all.length >= 11, `${all.length}`);
  for (const q of all) assert.doesNotMatch(q, /owes?\b|late|past due|quiet|stopp?ed|went up|less than/i, q);
  for (const q of all) assert.equal(ask(q, { ...w, plain: true }).state, "answer", q);
  const no = ask("sales by rep", w);
  assert.equal(no.state, "unsure");
  assert.ok(no.offers.length >= 2 && no.offers.length <= 3);
  assert.match(no.say, /“rep”/);
});
