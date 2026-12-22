// What a bigger ask takes (docs/build/GAPS.md): a plan for the asks it knows, none for a question a list answers, and
// never one for what we don't do. Every sentence is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PLANS, planFor } from "./takes.js";

test("an owner's own words for each kind of ask bring its plan", () => {
  for (const [id, said] of [["schedule", "I spend my Sundays figuring out what runs on which press"], ["job_cost", "we lose money on half our jobs and I find out in March"], ["quote", "estimating takes me all night"],
    ["machine", "I want to know why the oven stops"], ["deliveries", "drivers lose the signed papers"], ["retype", "My drivers write changes on paper and I retype them every night"],
    ["know_how", "Joe is the only guy who knows how to set up the old lathe"], ["send", "text customers automatically when they owe us"]]) assert.equal(planFor(said)?.id, id, said);
});

test("a question a list answers, or something nobody here builds, gets no plan", () => {
  for (const said of ["who owes me money", "what are we spending on diesel per truck", "which trucks have registration running out next month", "how many quotes did we win", "which quotes did nobody follow up on", "bid 40 jobs last quarter, no clue how many i got",
    "stock runs out and the line stops", "the valve line went down 20 percent", "sales of the hose line are down", "remind me automatically when a bill is due", "what is scheduled to arrive from suppliers",
    "i spend hours estimating how much stock to order", "customers want to order online", "our website is ugly", "let customers order from our site themselves", ""]) assert.equal(planFor(said), null, said);
});

test("each plan says what it does, what it takes from both sides, and marks what is already in", () => {
  for (const p of PLANS) { assert.ok(p.would && p.yours.length && p.ours.length, p.id); assert.doesNotMatch(JSON.stringify(p), /[\u2013\u2014!]|\brecords?\b|\bdays?\b.{0,12}\b(?:ready|done)\b/i, p.id); }
  const have = (inputs, map) => planFor("which jobs made money", { inputs, map }).yours.filter((y) => y.have).map((y) => y.what);
  assert.deepEqual(have({}), []);
  assert.deepEqual(have({ bills: [{}], setup: { entered: { job: [{}] } } }), ["Your jobs, with what you charged", "Your supplier bills"]);
});
