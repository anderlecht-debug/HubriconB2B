// What the owner asked for and the software written for it, tied. Everything here is invented.
import test from "node:test";
import assert from "node:assert/strict";
import { answerFor } from "./requests.js";

const asked = [{ text: "Keep the job board", request: "g1" }], piece = (more = {}) => ({ id: "p1", name: "Job board", on: 2, draft: null, taken_out_at: null, asked, ...more });
const want = { id: "g1", words: "Keep the job board" }, change = { id: "g2", words: "Put the done ones away", change: "p1" }, OUT = { on: null, draft: 3, taken_out_at: "2026-06-10T12:00:00.000Z" };

test("software that was taken out answers nothing, though a newer version of it was still to be tried", () => {
  assert.deepEqual(answerFor([piece()], want), { id: "p1", name: "Job board", on: true });
  assert.equal(answerFor([piece(OUT)], want), null, "so what it was built for is missing again, with Build it");
  assert.equal(answerFor([piece({ on: null, draft: 1 })], want).on, false, "one not turned on yet is there to try");
});

test("a change asked of software that was taken out waits for nobody until it is put back", () => {
  const said = [...asked, { text: change.words, request: "g2" }];
  assert.equal(answerFor([piece()], change), null, "asked and not written yet");
  assert.equal(answerFor([piece({ draft: 3, asked: said })], change).newer, true, "written, and there to try");
  for (const a of [asked, said]) assert.deepEqual(answerFor([piece({ ...OUT, asked: a })], change), { id: "p1", name: "Job board", on: true, out: true });
});
