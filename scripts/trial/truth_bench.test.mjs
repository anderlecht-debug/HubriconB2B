// Every figure and day on the first screens is true of the files (scripts/trial/truth_bench.mjs). The bench itself runs over
// more invented companies; here the four trades, the planted mistakes and one company are held at none wrong, and the
// sentences a tester once caught are held to be caught.
//   node --test scripts/trial/truth_bench.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { ownResult, readOwn } from "../../lib/own.js";
import { businesses, planted, readScreens, wrongIn } from "./truth_bench.mjs";

const said = (w) => w.map((x) => `${x.at}, ${x.about}: "${x.says}" (${x.why})`);

test("nothing on the first screen, Today or a kept list is untrue of the files it came from", () => {
  let read = 0;
  for (const f of businesses([911], [100])) {
    if (f.name.startsWith("corvale")) continue;
    const { wrong, count } = readScreens(f);
    assert.deepEqual(said(wrong), [], f.name);
    assert.ok(count.first > 3 && count.today > 3 && count.lists > 50, `${f.name}: ${JSON.stringify(count)}`);
    read += count.first + count.today + count.lists;
  }
  assert.ok(read > 2000, `${read} texts read`);
});

test("what was planted is said as it is, and what nobody can know is not said", () => {
  const f = planted(), says = (own) => ownResult(readOwn({ name: "x", asked: "x", ...own }, f.inputs).own, f.inputs, f.end, { max: 200 }).rows.map((r) => `${r.who}: ${r.says}`);
  const rises = says({ recipe: "supplier_rises" }), reading = says({ reading: "supplier_rises" }), all = [...rises, ...reading, ...says({ recipe: "cost_up_price_not" })].join("\n");
  assert.ok(rises.some((r) => /^Acme Bolt · Zinc screws, no\. 8: \$0\.0345 then, \$0\.0352 now \(up 2%\)\./.test(r)), rises.join("\n"));
  assert.ok(rises.some((r) => /^Acme Bolt · Shim packs, brass: \$3\.00 then, \$3\.30 now \(up 10%\)\./.test(r)), "one supplier under two names");
  assert.doesNotMatch(all, /Rush Supply|Cheap Supply/, "a dearer supplier raised nothing");
  assert.doesNotMatch(all, /Eye hooks/, "a cost kept only to the cent moved nobody knows how far");
  assert.doesNotMatch(all, /Dec 28|\$9\.00 now/, "a bill typed for next month has not happened");
});

test("the sentences a tester caught are caught", () => {
  const f = planted(), about = (code, supplier = "ACME BOLT") => ({ code, supplier }), caught = (text, c = {}) => assert.ok(wrongIn(text, f, c).length, text);
  caught("$0.03 then, $0.04 now (up 33%).", about("zs-8"));
  caught("$0.0345 then, $0.0352 now (up 33%).", about("zs-8"));
  caught("$0.0345 then, $0.0352 now (up 2%). You've paid $5,600 more for it since Nov 10.", about("zs-8"));
  caught("$0.0345 then, $0.0352 now (up 2%). You've paid $56 more for it since Nov 2.", about("zs-8"));
  caught("Rush Supply raised cotter pins 67% on Nov 22.");
  caught("Rush Supply raised cotter pins");
  caught("$0.04 then, $0.05 now (up 1.6%).", about("ey-4"));
  caught("Worth about $60,856 a year.");
  caught(`${f.rows.at(-1).who}'s prices have not moved in over a year while your costs rose 6%.`);
  // and what is true of the same lines is not
  assert.deepEqual(wrongIn("$0.0345 then, $0.0352 now (up 2%). You've paid $56 more for it since Nov 10.", f, about("zs-8")), []);
});
