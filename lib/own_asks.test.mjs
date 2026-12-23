/**
 * The asks no recipe answers (lib/own_asks.js), the way typed words are read (lib/own_intents.js spelled), and what a gap
 * nothing was built from offers next (lib/owner_gaps.js nearOf, lib/built_page.js). On the proving ground's wholesaler.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { COMPANIES } from "../scripts/trial/companies.mjs";
import { inputsOf } from "../scripts/trial/ear.mjs";
import { planWiring } from "./build_map.js";
import { planScreen } from "./build_page.js";
import { askCard, needAction } from "./built_page.js";
import { ontologyOf } from "./ontology.js";
import { spelled } from "./own_intents.js";
import { proposeForGaps } from "./own_propose.js";
import { triesFor } from "./own_tries.js";
import { gapsView, meanGap, sayGap } from "./owner_gaps.js";

const { inputs, asOf } = inputsOf(COMPANIES.ashgrove);
const at = "2026-06-01T12:00:00Z";
const listsOf = (words, more = {}) => proposeForGaps({ inputs, asOf, gaps: [{ id: "g", words, ...more }] });
const bought = (code) => new Set(inputs.rows.filter((r) => r.code === code).map((r) => r.who));
const codeOf = (word) => inputs.rows.find((r) => r.what.toLowerCase().includes(word)).code;

test("who buys one item and not another is only those customers", () => {
  const [p] = listsOf("who buys gloves but not safety glasses from us"), gloves = bought(codeOf("gloves")), glasses = bought(codeOf("safety glasses"));
  assert.match(p.name, /^Buys .*gloves, no safety glasses$/);
  assert.ok(p.total > 0 && p.rows.every((r) => gloves.has(r.who) && !glasses.has(r.who)));
});

test("an ask about items or the whole business is never answered with customers or suppliers", () => {
  const named = (w) => listsOf(w)[0]?.name;
  assert.equal(named("which items make me the most money"), "Items that make the most");
  assert.equal(named("what sells best"), "Best sellers");
  assert.equal(named("my dead stock, stuff that hasnt moved in 6 months"), "Not sold in 180 days");
  assert.equal(named("I dont know my margins on anything honestly"), "Margin on each item");
  const [months] = listsOf("are we busier than last year");
  assert.equal(months.name, "Sales month by month");
  assert.match(months.rows[0].who, new RegExp(`${asOf.slice(0, 4)}`), "this month is first");
});

test("typed in a hurry, it is the same ask; the owner's words stay as typed", () => {
  assert.equal(spelled("whos behind on there bills"), "who's behind on their bills");
  const [p] = listsOf("who havent orderd in a while that usualy does");
  assert.deepEqual([p.own.recipe, p.asked], ["gone_quiet", "who havent orderd in a while that usualy does"]);
});

test("two asks in one breath are two lists, and keeping one leaves the other ready", () => {
  const words = "people owe me money and I have to call them every friday, also I never know whose stopped ordering", [a, b] = listsOf(words);
  assert.deepEqual([a.own.recipe, a.own.inputs.by, b.own.recipe], ["late_invoices", "customer", "gone_quiet"]);
  const v = gapsView({ gaps: [{ id: "g", words, at }], inputs, asOf, own: [{ ...a.own, proposed: a.key }] });
  assert.deepEqual([v.gaps[0].state, v.ready.map((p) => p.key)], ["built", [b.key]]);
});

test("who to call is worth the most first, and the long gone are not on it", () => {
  const [p] = listsOf("who do I call this week"), last = (who) => inputs.rows.filter((r) => r.who === who).reduce((m, r) => (r.when > m ? r.when : m), "");
  const spent = p.rows.map((r) => r.value);
  assert.deepEqual(spent, [...spent].sort((x, y) => y - x));
  assert.ok(p.rows.every((r) => (Date.parse(asOf) - Date.parse(last(r.who))) / 86400000 <= 180));
});

test("a price mistyped at a tenth, or last paid a year ago, is not one left behind; the rest are held to the usual price", () => {
  const rows = inputs.rows.map((r) => ({ ...r })), slip = rows.findLast((r) => r.unitCents > 1000);
  slip.unitCents = Math.round(slip.unitCents / 10);
  const [p] = proposeForGaps({ inputs: { ...inputs, rows }, asOf, gaps: [{ id: "g", words: "whos paying the old price still" }] });
  assert.ok(p.total > 0 && !p.rows.some((r) => r.who.startsWith(slip.who) && r.who.includes(slip.what)));
  assert.match(p.rows[0].says, /others usually pay \$/);
});

test("words nothing answers are offered no list that leaves out their point, and the owner's own pick is held up beside them", () => {
  const { list } = sayGap([], "who do I need to talk to about money", at), [g] = gapsView({ gaps: list, inputs, asOf }).gaps;
  assert.equal(g.state, "heard"); assert.equal(g.check, undefined);
  assert.ok(!(g.near ?? []).some((x) => x.kind === "list"), JSON.stringify(g.near));
  assert.match(askCard({ list: [g] }), /Say it another way/);
  const picked = meanGap(list, g.id, "late"), after = gapsView({ gaps: picked.list, inputs, asOf }).gaps[0];
  assert.deepEqual([after.state, after.near, after.words], ["ready", undefined, "who do I need to talk to about money"]);
  assert.equal(after.check.name, after.name); assert.ok(after.left.length, "and what it leaves out is said");
  assert.ok(meanGap(list, g.id, "__proto__").say, "a key of ours, never the request's own");
  // nothing of ours is near it: another way to say it, never silence
  const [none] = gapsView({ gaps: sayGap([], "the delivery drivers forget to get signatures", at).list, inputs, asOf }).gaps;
  assert.equal(none.near, undefined);
  // it is bigger than a list, so what it takes is said (lib/takes.js)
  assert.equal(none.plan.id, "deliveries");
  assert.doesNotMatch(askCard({ list: [none] }), /Say it another way/, "its own screen asks that (lib/build_page.js planScreen)");
  assert.match(planScreen({ w: planWiring(none.plan, { inputs, ont: ontologyOf(inputs, asOf) }), words: none.words, plan: none.plan, id: none.id }), /Say it another way/);
  const [late] = gapsView({ gaps: sayGap([], "which vendor is always late delivering", at).list, inputs, asOf }).gaps;
  assert.match(late.waits, /purchase orders/);
});

test("each example is about their own business and has somebody on it", () => {
  const tries = triesFor({ inputs, asOf });
  assert.ok(tries.length >= 2);
  for (const t of tries) assert.ok(listsOf(t)[0].total > 0, t);
  assert.ok(!triesFor({ inputs, asOf, gaps: [{ words: tries[0] }] }).includes(tries[0]), "one they have said is not offered again");
});

test("a list that waits offers what it waits on", () => {
  assert.match(needAction("a stock count"), /data-upload[^]*Send a stock count/);
  assert.match(needAction("a quote logged on a customer's page in Your business"), /href="#business\?thing=customer"/);
  assert.equal(needAction(null), "");
});
