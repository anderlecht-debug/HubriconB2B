// Free text sorted into groups (scripts/trial/groups_bench.mjs), against answers written by an agent that never saw the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runGroups, tally } from "./groups_bench.mjs";

test("on the half not looked at, three names in four go where a person put them and few go somewhere else", () => {
  for (const kind of ["item", "customer"]) {
    const t = tally(runGroups().filter((r) => r.kind === kind && r.unseen));
    assert.ok(t.right >= t.of * 0.75, `${kind} ${JSON.stringify(t)}`);
    assert.ok(t.wrong <= t.of * 0.1, `${kind} ${JSON.stringify(t)}`);
  }
});
