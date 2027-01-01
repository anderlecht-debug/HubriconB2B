// Which bigger asks a sentence names (lib/takes.js): software shown for them comes first (lib/own_propose.js), and none for a question a list answers. Every sentence is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { plansIn } from "./takes.js";

test("an owner's own words for each kind of bigger ask are heard as that kind", () => {
  for (const [id, said] of [["schedule", "I spend my Sundays figuring out what runs on which press"], ["job_cost", "we lose money on half our jobs and I find out in March"], ["quote", "estimating takes me all night"],
    ["machine", "I want to know why the oven stops"], ["deliveries", "drivers lose the signed papers"], ["retype", "My drivers write changes on paper and I retype them every night"],
    ["know_how", "Joe is the only guy who knows how to set up the old lathe"], ["send", "text customers automatically when they owe us"]]) assert.equal(plansIn(said)[0], id, said);
});

test("a question a list answers is no bigger ask", () => {
  for (const said of ["who owes me money", "what are we spending on diesel per truck", "which trucks have registration running out next month", "how many quotes did we win", "which quotes did nobody follow up on", "bid 40 jobs last quarter, no clue how many i got",
    "stock runs out and the line stops", "the valve line went down 20 percent", "sales of the hose line are down", "remind me automatically when a bill is due", "what is scheduled to arrive from suppliers",
    "i spend hours estimating how much stock to order", "customers want to order online", "our website is ugly", "let customers order from our site themselves", ""]) assert.deepEqual(plansIn(said).filter((x) => !["not_ours", "not_in_files"].includes(x)), [], said);
});
