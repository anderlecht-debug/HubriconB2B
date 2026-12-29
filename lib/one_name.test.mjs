/** Two names that may be one customer are a reason to ask, and never more (lib/one_name.js). */
import test from "node:test";
import assert from "node:assert/strict";
import { mayBeOne } from "./one_name.js";
test("a short form of a name may be it; two different names are not", () => {
  assert.ok(mayBeOne("Larkmoor H.S.", "Larkmoor High School"));
  for (const [a, b] of [["Larkmoor High School", "Orrin Valley Schools"], ["Ash Tool", "Bay Tool"]]) assert.ok(!mayBeOne(a, b), `${a} / ${b}`);
});
