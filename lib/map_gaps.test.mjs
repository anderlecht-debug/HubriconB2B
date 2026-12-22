// Gaps on the map (docs/build/GAPS.md): each true to the files, each with something to do, and a list offered only when
// that list shows the very thing the gap is about. Every business and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gapsCard } from "./gaps_card.js";
import { EACH, HANDLED, MOST, buildsOf, gapsOf, handleGap, proven, restingOf } from "./map_gaps.js";
import { NEVER_SAY } from "./owner.js";
import { joinAnswer } from "./owner_business.js";
import { ownResult, readOwn } from "./own.js";
import { importBills } from "./bill_import.js";
import { importInvoices } from "./importer.js";
import { World } from "../scripts/trial/world.mjs";
import { COMPANIES } from "../scripts/trial/companies.mjs";
import { runGaps } from "../scripts/trial/gaps_bench.mjs";

const company = Object.values(COMPANIES).find((c) => c.key === "ashgrove"), world = new World(company, { seed: 101 });
world.advanceTo(55);
const f = world.files(56, "full"), INPUTS = { rows: importInvoices(f.invoices).rows, bills: importBills(f.bills).rows, setup: {} }, GAPS = gapsOf({ inputs: INPUTS });

test("each gap names one thing, says what to do and what is at stake, and no kind crowds the rest out", () => {
  assert.ok(GAPS.length >= 4 && GAPS.length <= MOST, `${GAPS.length}`);
  for (const g of GAPS) {
    assert.ok(g.title && g.says && g.act && g.stake && g.worth > 0, JSON.stringify(g).slice(0, 300));
    assert.doesNotMatch([g.title, g.says, g.act, g.before, g.stake, g.build?.said].join(" "), /undefined|null|NaN|[\u2013\u2014!]|\brecords?\b/i);
    if (NEVER_SAY instanceof RegExp) assert.doesNotMatch([g.title, g.act, g.stake].join(" "), NEVER_SAY);
  }
  for (const [k, l] of Map.groupBy(GAPS, (g) => g.kind)) assert.ok(l.length <= EACH, k);
  assert.equal(new Set(GAPS.map((g) => g.id)).size, GAPS.length, "two gaps on one supplier or customer are told apart");
  const calls = GAPS.filter((g) => ["unpaid", "quiet", "dropped"].includes(g.kind)).map((g) => g.on.key);
  assert.equal(new Set(calls).size, calls.length, "one call for one customer");
});

test("a list is offered only when, worked out on these files, it shows what the gap is about", () => {
  const offered = GAPS.filter((g) => g.build);
  assert.ok(offered.length);
  for (const g of offered) assert.ok(ownResult(g.build.own, INPUTS, INPUTS.rows.reduce((m, r) => (r.when > m ? r.when : m), ""), { max: 1000 }).total > 0, g.title);
  const [g] = offered;
  assert.equal(proven(g.build.own, "Somebody Else Entirely", INPUTS, "2026-12-01"), null, "a list that misses it is not offered");
  assert.equal(proven({ name: "x", recipe: "no_such" }, g.on.title, INPUTS, "2026-12-01"), null);
  const keys = buildsOf(GAPS).map((b) => b.key);
  assert.equal(new Set(keys).size, keys.length, "one list however many gaps ask for it");
  assert.ok(buildsOf(GAPS).every((b) => b.when && readOwn(b.own, { rows: INPUTS.rows }).own), "and Keep can take each");
});

test("a list already kept is said, not offered again", () => {
  const b = buildsOf(GAPS)[0], after = gapsOf({ inputs: INPUTS, kept: [b.own] });
  assert.ok(!buildsOf(after).some((x) => x.key === b.key));
  assert.ok(after.some((g) => g.built === b.name));
});

test("one handled is put away, stays away for four weeks, and comes back when asked, or in time", () => {
  const g = GAPS.find((x) => !x.answer), r = joinAnswer(INPUTS, { key: HANDLED(g.id), yes: true });
  assert.equal(r.log.what, "gap_handled");
  assert.deepEqual([r.log.detail.on, r.log.detail.act], [g.on.title, g.act], "what was decided is in the log");
  const inputs = { ...INPUTS, setup: r.setup }, left = gapsOf({ inputs });
  assert.ok(!left.some((x) => x.id === g.id));
  if (["unpaid", "quiet", "dropped"].includes(g.kind)) assert.ok(!left.some((x) => ["unpaid", "quiet", "dropped"].includes(x.kind) && x.on.key === g.on.key), "nor another reason to make the same call");
  const at = r.setup.handled[0].at, on = (n) => new Date(Date.parse(at) + n * 86400000).toISOString().slice(0, 10);
  assert.deepEqual([restingOf(r.setup, on(27)).length, restingOf(r.setup, on(28)).length], [1, 0]);
  assert.ok(gapsOf({ inputs: { ...inputs, setup: joinAnswer(inputs, { key: HANDLED("again"), yes: true }).setup } }).some((x) => x.id === g.id));
  assert.ok(handleGap(INPUTS, HANDLED("again")).say, "nothing to bring back");
  assert.ok(handleGap(INPUTS, HANDLED("quiet|nobody|")).say, "a key of nobody's button");
});

test("the card draws every word as words, and offers no answer to somebody who can't give one", () => {
  const html = gapsCard(GAPS.map((g, i) => (i ? g : { ...g, title: "<script>x</script>" })), { handled: 2 });
  assert.ok(html.includes("&lt;script&gt;x") && !html.includes("<script>"));
  assert.ok(html.includes("You've handled 2") && html.includes("Show them again"));
  assert.ok(!gapsCard(GAPS, { handled: 2, may: false }).includes("I've handled this") && !gapsCard(GAPS, { handled: 2, may: false }).includes("gap|again"));
  assert.match(gapsCard([], { handled: 1 }), /Nothing needs you/);
  assert.equal(gapsCard([]), "");
});

test("no invoices, no gaps", () => assert.deepEqual([gapsOf({}), gapsOf({ inputs: { rows: [] } })], [[], []]));

// what gaps_bench.mjs reads over more companies and mornings, held here on one of each. Floors under what it measured on
// 2026-12-22 (quiet 84%, dropped 90%, costs 82%); a list that misses its own gap is never let through
test("the gaps are true in the invented world, and every list offered holds its gap", () => {
  const all = Object.values(COMPANIES).flatMap((c) => runGaps({ company: c, seed: 202, days: [28, 112] })), judged = all.filter((g) => g.truth != null);
  assert.ok(judged.length >= 10);
  assert.ok(judged.filter((g) => g.truth).length / judged.length >= 0.75, `${judged.filter((g) => g.truth).length} of ${judged.length}`);
  assert.ok(all.filter((g) => g.offered).every((g) => g.holds));
});
