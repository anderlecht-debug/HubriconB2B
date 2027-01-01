// How a run's time is counted while its page is in sight and behind another window (assets/in-sight.js). In a real browser: scripts/verify/built_screen.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sightClock } from "../../assets/in-sight.js";

function page() {
  let t = 0; const due = [], doc = new EventTarget(); doc.hidden = false;
  const go = async (ms) => { const end = t + ms; for (;;) { await new Promise(setImmediate); due.sort((a, b) => a.at - b.at); if (!due.length || due[0].at > end) break; const x = due.shift(); t = x.at; x.f(); } t = end; };
  return { doc, go, clock: sightClock({ doc, now: () => t, later: (f, ms) => due.push({ f, at: t + ms }) }), hide: (is) => { doc.hidden = is; doc.dispatchEvent(new Event("visibilitychange")); } };
}
test("ten seconds are ten in sight, twenty behind another window, and what was half and half is counted as each was", async () => {
  for (const [hidden, still, over] of [[[false], 9900, 200], [[true], 19900, 200], [[true, false], 5900, 200]]) {
    const p = page(); let done = false; p.hide(hidden[0]); p.clock.limit(10000).then(() => { done = true; });
    if (hidden.length > 1) { await p.go(8000); p.hide(hidden[1]); }   // 8 seconds hidden are 4 of the 10
    await p.go(still); await new Promise(setImmediate); assert.equal(done, false, `${hidden}: not yet`); await p.go(over); await new Promise(setImmediate); assert.equal(done, true, `${hidden}: over`); assert.equal(p.clock.slowed(0), hidden[0]);
  }
});
test("a limit nobody waits for any more ends", async () => {
  const p = page(); let over = false, done = false; p.clock.limit(10000, () => over).then(() => { done = true; }); over = true; await p.go(600); await new Promise(setImmediate); assert.equal(done, true);
});
