// lib/mcp/move.js takes a move exactly as the engine's referee.check does: every case in
// lib/mcp/move.golden.json (written by engine/scripts/move_golden.py) gives the same tidied move
// or the same problems, word for word.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MoveError, check, gradeKey, round2 } from "./move.js";

const golden = JSON.parse(readFileSync(new URL("./move.golden.json", import.meta.url), "utf8"));

test("every golden case: the engine's answer, word for word", () => {
  assert.ok(golden.cases.length >= 30);
  for (const c of golden.cases) {
    if (c.ok) {
      assert.deepEqual(check(structuredClone(c.input), golden.today), c.move, c.name);
    } else {
      assert.throws(() => check(structuredClone(c.input), golden.today), (err) => {
        assert.ok(err instanceof MoveError, c.name);
        assert.deepEqual(err.problems, c.problems, c.name);
        return true;
      }, c.name);
    }
  }
});

test("grade words are read the way grades.parse reads them", () => {
  assert.equal(gradeKey("price realised"), "price_realised");
  assert.equal(gradeKey("Price-Realised"), "price_realised");
  assert.equal(gradeKey("forecast_check"), "forecast_check");
  assert.equal(gradeKey("unmeasurable"), "none");
  assert.equal(gradeKey("whatever"), null);
});

test("money rounds the way Python's round(x, 2) does", () => {
  assert.equal(round2(240.004), 240);
  assert.equal(round2(199.995), 200);
  assert.equal(round2(2.675), 2.67);
  assert.equal(round2(1.005), 1);
  assert.equal(round2(0.125), 0.12);
  assert.equal(round2(0.375), 0.38);
  assert.equal(round2(1050), 1050);
});
