// Hubris shown in each lead's own trade (Hagen, 2026-12-07: "making hubris for them. Trained for them and built for
// them"): scripts/fixtures/trades.mjs tells Henderson Supply's invented story in other trades, scripts/demo-view.mjs
// writes each to assets/, and lib/trades.js says which one a lead sees.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PROFILES } from "./fixtures/trades.mjs";
import { build } from "./fixtures/henderson/make.mjs";
import { TRADES, demoFile, tradeOf } from "../lib/trades.js";
import { personalise } from "../lib/meet.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const sampleOf = (trade) => read(TRADES[trade].file.slice(1));

test("a lead's trade comes from its category; a trade with no sample yet shows Henderson Supply's", () => {
  assert.equal(tradeOf({ category: "industrial supplies" }), "industrial");
  assert.equal(tradeOf({ category: " Industrial Machinery " }), "industrial");
  assert.equal(tradeOf({ category: "meat" }), "food");
  assert.equal(tradeOf({ category: "jewelry" }), null);
  assert.equal(tradeOf({}), null);
  assert.equal(tradeOf(null), null);
  assert.equal(demoFile("industrial"), "/assets/demo-industrial.json");
  for (const none of [null, undefined, "", "jewelry", "__proto__", "constructor", "toString"]) assert.equal(demoFile(none), "/assets/demo-henderson.json", String(none));
});

test("every category a trade claims is one the list engine writes", () => {
  const engine = read("engine/src/hubricon_engine/leads/criteria.py");
  const seen = new Map();
  for (const [trade, t] of Object.entries(TRADES)) {
    for (const c of t.categories) {
      assert.ok(engine.includes(`"${c}"`), `${trade}: "${c}" is not a category criteria.py writes`);
      assert.ok(!seen.has(c), `"${c}" is claimed by ${seen.get(c)} and ${trade}`);
      seen.set(c, trade);
    }
  }
});

test("each trade's sample tells the whole story, in its own products and customers", () => {
  for (const [trade, P] of Object.entries(PROFILES)) {
    const { golden } = build(P);
    const v = JSON.parse(sampleOf(trade));
    assert.equal(v.business, P.business, trade);
    assert.equal(golden.label, "An invented example", trade);
    assert.deepEqual(v.demo.made, { trade, business: P.business, owner: P.owner });
    // what Hubris finds in the sample's invoices before it has any other file: the planted story, by name
    const found = v.demo.found.finds.map((f) => `${f.kind}:${f.who}`);
    assert.ok(found.includes(`slipping:${golden.slipping.account}`), `${trade}: ${found}`);
    assert.ok(found.includes(`lapsed:${golden.lost.account}`), `${trade}: ${found}`);
    assert.ok(found.includes(`slow_payer:${golden.slow_payer.account}`), `${trade}: ${found}`);
    for (const a of golden.old_prices.accounts) assert.ok(found.includes(`stale_price:${a.account}`), `${trade}: ${a.account} ${found}`);
    // the ordering page is the healthy buyer's, and suggests what its neighbours buy and it never has
    assert.equal(v.demo.order.account, golden.healthy.account);
    assert.equal(v.demo.order.suggestion?.item, P.cross, `${trade}: ${JSON.stringify(v.demo.order.suggestion)}`);
    assert.equal(v.demo.order.suggestion.says, `Places like yours also order ${P.crossWord}.`);
    assert.equal(golden.healthy[`buys_${P.crossWord.replace(/ /g, "_")}`], false);
  }
});

test("no trade's sample carries another trade's business, owner or products", () => {
  for (const [trade] of Object.entries(PROFILES)) {
    const text = sampleOf(trade);
    for (const [other, Q] of Object.entries(PROFILES)) {
      if (other === trade) continue;
      assert.ok(!text.includes(Q.business), `${trade} names ${Q.business}`);
      assert.ok(!new RegExp(`\\b${Q.owner}\\b`).test(text), `${trade} names ${Q.owner}`);
      for (const [, name] of Q.products) assert.ok(!text.includes(name), `${trade} sells ${other}'s ${name}`);
      for (const a of Q.planted) assert.ok(!text.includes(a.name), `${trade} has ${other}'s ${a.name}`);
    }
  }
});

test("the prospect's names replace each trade's own sample names, all the way down", () => {
  for (const [trade, P] of Object.entries(PROFILES)) {
    const view = personalise(JSON.parse(sampleOf(trade)), { business: "Trinity Ceramic Supply", first: "Sherry", city: "Dallas" });
    const text = JSON.stringify(view);
    assert.ok(!text.includes(P.business), `${trade}: ${P.business} is left`);
    assert.ok(!new RegExp(`\\b${P.owner}\\b`).test(text), `${trade}: ${P.owner} is left`);
    assert.ok(text.includes("Trinity Ceramic Supply") && /\bSherry\b/.test(text), trade);
    assert.deepEqual(view.sample, { city: "Dallas", business: "Trinity Ceramic Supply" });
  }
});
