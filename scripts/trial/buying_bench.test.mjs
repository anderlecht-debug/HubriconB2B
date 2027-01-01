/** The buying bench (scripts/trial/buying_bench.mjs) runs what the screen shows, and a week's look ahead still earns its place. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { World } from "./world.mjs";
import { ASHGROVE, CORVALE } from "./companies.mjs";
import { runBuying, screenOn } from "./buying_bench.mjs";

for (const company of [ASHGROVE, CORVALE]) test(`${company.business}: the screen orders what the bench orders, and less is sold short than before it looked a week ahead`, () => {
  const s = screenOn(new World(company, { seed: 101 }).advanceTo(0), 2);
  assert.ok(s.lines.size > 5);
  assert.deepEqual([...s.lines].sort(), [...s.alone].sort());
  const [r] = runBuying({ company, seed: 101, shelves: [2] });
  assert.equal(r.week.asked, r.day.asked);
  assert.ok(r.week.short < r.day.short / 1.5, `${r.week.short} of ${r.week.asked}, against ${r.day.short}`);
  assert.ok(r.week.odd < r.week.lines * 0.2, `${r.week.odd} of ${r.week.lines} pointed at`);
});
