// The rosette (docs/history/SPEC.md section 9.3, task 5): the same seal always draws the same rosette,
// a changed call draws a different one, a landed call carries the blue thread and a missed one is ink.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { rosette, rosetteParams } from "./rosette.js";

const seal = (doc) => createHash("sha256").update(JSON.stringify(doc)).digest("hex");
const call = { account: "Acme Foods", move: "A reorder reminder to Acme Foods", low_usd: 1800, high_usd: 2400, sealed: "2026-11-04T09:02:00Z" };

test("the same seal always draws the same rosette", () => {
  assert.equal(rosette(seal(call)), rosette(seal({ ...call })));
});

test("any change to the call draws a completely different rosette", () => {
  const a = rosetteParams(seal(call)), b = rosetteParams(seal({ ...call, high_usd: 2401 }));
  assert.notDeepEqual(a, b);
  assert.notEqual(rosette(seal(call)), rosette(seal({ ...call, high_usd: 2401 })));
});

test("a landed call carries the blue thread; a missed one stays ink", () => {
  const fp = seal(call);
  assert.match(rosette(fp, { landed: true }), /var\(--blue/);
  assert.doesNotMatch(rosette(fp, { landed: false }), /var\(--blue/);
  assert.match(rosette(fp), /var\(--ink/);
});

test("it is drawn only from a fingerprint, and a title makes it readable", () => {
  assert.throws(() => rosette("not a seal"));
  assert.match(rosette(seal(call), { title: "Called: Acme <reorders>" }), /<title>Called: Acme &lt;reorders&gt;<\/title>/);
});
