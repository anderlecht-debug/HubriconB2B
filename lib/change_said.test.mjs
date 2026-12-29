/** A change said out loud (lib/change_said.js), on the invented wholesaler's files: what it moves, and what it says it did not do. */
import test from "node:test";
import assert from "node:assert/strict";
import { changeSaid } from "./change_said.js";
import { knobsOf } from "./knobs.js";
import { readOwn } from "./own.js";
import { keepsMargin } from "./row_work.js";
import { ontologyOf } from "./ontology.js";
import { priceSaid } from "./build_stage.js";
import { OWNER_ID, picksOf } from "./work.js";
import { appOf } from "../scripts/trial/serve.mjs";
import { SENTENCES, UNSEEN, scored } from "../scripts/trial/change_bench.mjs";

const app = await appOf({ key: "ashgrove", lists: true }), inputs = await app.store.inputs(app.id);
const own = readOwn({ name: "The list", asked: "a list", recipe: "supplier_rises", inputs: { pct: 1 } }, { rows: inputs.rows }).own;
const people = [{ id: "p1", name: "Dana Invented", role: "manager", sees_costs: true, sees_prices: true }, { id: "p2", name: "Priya Invented", role: "office", sees_costs: false, sees_prices: true }];
const picks = picksOf(own, inputs, { me: { id: OWNER_ID, name: "Marcus" }, people }), knobs = knobsOf(own, { inputs, picks, who: OWNER_ID });
const say = (words) => changeSaid(words, { own, as: {}, knobs, inputs, picks });

test("a sentence with three changes in it is answered as one plain sentence", () => {
  const r = say("only the ones that cost me over $300, and send it to my manager every Friday");
  assert.deepEqual(r.as, { every: "5", who: "p1", over: 300 });
  assert.equal(r.heard, "Now it shows the ones that cost you more than $300 and goes to Dana Invented every Friday.");
  assert.equal(r.missed, undefined);
});
test("the part that was not done is said beside the part that was", () => {
  assert.match(say("only over ten percent for the ones we sell to Halvorsen").missed, /halvorsen/);
  assert.match(say("over 5 percent but under 10 percent").missed, /10/);
  const r = say("over 5 percent and send it to the office");
  assert.deepEqual(r.as, { pct: 5 });
  assert.match(r.missed, /Priya Invented's role doesn't open this list/);
  assert.match(say("over 5 percent and send it to Bob").missed, /Bob isn't on your people/);
});
test("the sentences that land keep landing", async () => {
  for (const some of [SENTENCES, UNSEEN]) assert.deepEqual((await scored(some)).filter((x) => !x.right).map((x) => x.words), []);
});
test("the price offered keeps the margin they had, from their own invoices", () => {
  const ont = { linked: (_, link) => (link === "bill_item" ? [{ unit_cost_usd: 10, date: "2026-04-01" }, { unit_cost_usd: 12, date: "2026-05-10" }] : [{ unit_price_usd: 15, date: "2026-03-20" }, { unit_price_usd: 15, date: "2026-03-10" }, { unit_price_usd: 18, date: "2026-02-20" }, { unit_price_usd: 99, date: "2026-05-20" }]) };
  assert.deepEqual(keepsMargin(ont, { last_cost_usd: 12 }, 10), { was: 15, then: 10, keep: 18 });
  assert.equal(keepsMargin(ont, { last_cost_usd: 9 }, 10), null);
  const real = ontologyOf(inputs), x = real.things("item").find((i) => i.code === "GLS-CLR"), k = keepsMargin(real, x, 19.3);
  assert.ok(Math.abs((k.keep - x.last_cost_usd) / k.keep - (k.was - 19.3) / k.was) < 0.002, JSON.stringify(k));
});
test("a price below cost, or far from what they charge, says so in a few words", () => {
  const at = { cost: 20.97, sell: 25.75 };
  assert.equal(priceSaid("19", at), "That's below the $20.97 it costs you.");
  assert.equal(priceSaid("99.50", at), "That's 286% more than the $25.75 you charge now.");
  assert.equal(priceSaid("27.98", at), "");
});
