// Every word that carries meaning is in what was built, or the owner is told which is not (docs/build/BUILD.md, "Nothing wrong in silence").
// The asks are in scripts/trial/whole_asks.json: 40 written before the check was, a tester's 17, and 24 written after it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { leftOut } from "./accounted.js";
import { lastDay } from "./last_day.js";
import { heardAs } from "./took.js";
import { appOf } from "../scripts/trial/serve.mjs";

const ASKS = JSON.parse(readFileSync(new URL("../scripts/trial/whole_asks.json", import.meta.url)));
const files = {};
const inputsOf = async (key) => (files[key] ??= await (async () => { const app = await appOf({ key }); return app.store.inputs(app.id); })());
const answer = async ({ at, words }) => { const inputs = await inputsOf(at); return heardAs({ id: "x", words, at: "2026-06-10" }, { inputs, asOf: lastDay(inputs.rows, inputs.today) }); };

test("81 asks: what is offered as the answer is the one asked for, and every other says what it left out, asks, or offers nothing", async () => {
  const silent = [];
  for (const a of ASKS) {
    const g = await answer(a), offered = (g.name || g.software) && !g.guess && !g.left?.length && !(g.software?.sure < 0.6) && !g.waits;
    if (a.builds) assert.deepEqual([g.name, Boolean(offered)], [a.builds, true], a.words);
    else if (offered) silent.push(`${a.words}: ${g.name ?? g.software.name}`);
    if (a.left) assert.ok(g.left?.some((x) => x.includes(a.left)), `${a.words}: ${JSON.stringify(g.left)}`);
  }
  assert.deepEqual(silent, []);
});

test("an ordinary worry their files can't answer builds nothing and claims nothing", async () => {
  for (const at of ["ashgrove", "corvale"]) {
    const g = await answer({ at, words: "I lie awake over the lease on the building." });
    assert.equal(g.name ?? null, null); assert.equal(g.software ?? null, null);
    assert.equal(g.state, "heard", JSON.stringify(g).slice(0, 300));
  }
});

test("what a built thing says is held to the ask word by word: the number and its side, the stretch, the name, the not", () => {
  const over = { said: "Past due. customers with invoices more than 30 days past their due day, the most owed first.", every: ["day"] };
  assert.deepEqual(leftOut("customers more than 30 days past due", over), []);
  for (const [words, left] of [["customers more than 60 days past due", ["more than 60 days"]], ["customers less than 30 days past due", ["less than 30 days"]], ["customers past due last month", ["last month"]], ["customers past due in Ohio", ["in Ohio"]], ["customers past due since May", ["since May"]]]) assert.deepEqual(leftOut(words, over), left, words);
  // a word nobody foresaw is met by nothing
  assert.deepEqual(leftOut("past due invoices with a flurble", over), ["with a flurble"]);
  // how they do it today is story; the same clause with a number in it is not
  assert.deepEqual(leftOut("customers past due, I keep it all in a notebook", over), []);
  assert.deepEqual(leftOut("customers past due, I only care over $900", over), ["only care over $900"]);
  // a number in words is that number, however many words it takes
  const big = { said: "Big last orders. customers whose last order was over $2,500.", every: ["day"] };
  assert.deepEqual(leftOut("customers whose last order was over two thousand five hundred dollars", big), []);
  assert.deepEqual(leftOut("customers whose last order was over twenty-five hundred dollars", big), []);
  assert.deepEqual(leftOut("customers whose last order was over five hundred dollars", big), ["over five hundred dollars"]);
});

test("what happened once, told before a question about the same thing, is story; a name that narrows the question is not", () => {
  const up = { said: "Suppliers that went up. suppliers whose prices went up, and on which items.", every: ["day"] }, asks = "Which suppliers went up on me, and on what?";
  assert.deepEqual(leftOut(`Norden put fasteners up again and I only saw it when the bill came. ${asks}`, up), []);
  for (const first of ["Norden matters most.", "Focus on Norden.", "Norden only.", "Norden went up 9 percent.", "Only the ones in Ohio went up."]) assert.notDeepEqual(leftOut(`${first} ${asks}`, up), [], first);
  assert.notDeepEqual(leftOut("Norden put fasteners up again. Which of their prices went up?", up), [], "their is Norden's");
});
