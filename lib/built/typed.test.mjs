// What a person typed beside what a piece saves (assets/typed.js): the rule that makes a thing in a draft the owner's.
import test from "node:test";
import assert from "node:assert/strict";
import { typing } from "../../assets/typed.js";

const box = (id, name, value, more = {}) => ({ id, name, value, says: null, on: null, pick: false, form: true, ...more }), of = (ops, ...boxes) => { const t = typing(); for (const b of boxes) t.heard(b); return t.of(ops).typed; };
const add = (values) => ({ do: "add", kind: "kiln", values }), edit = (values, was = {}) => ({ do: "edit", kind: "kiln", key: "k", values, was });

test("a value is a person's where it is what they put in a box, however it was written there", () => {
  assert.deepEqual(of([add({ kiln: "Big Bertha", holds: 1200, lit_at: "2026-06-05T14:30-05:00", on_gas: true, state: "firing" })], box(1, "a", " Big  bertha "), box(2, "b", "$1,200"), box(3, "c", "2026-06-05T14:30"), box(4, "on_gas", "on", { on: true, pick: true }), box(5, "state", "f", { says: "Firing", pick: true })), [["kiln", "holds", "lit_at", "on_gas", "state"]]);
  assert.deepEqual(of([add({ kiln: "Big Bertha" })]), [[]]); assert.deepEqual(of([add({ kiln: "Big Bertha" })], box(1, "a", "Little Bertha")), [[]]);
  // sent along with a change and no change itself
  assert.deepEqual(of([edit({ kiln: "Bertha", shelf: 4 }, { kiln: "Bertha", shelf: 3 })], box(1, "kiln", "Bertha")), [[]]);
});

test("one box says so of one change, the one it was filled in for", () => {
  const cards = [1, 2, 3].map((n) => edit({ place: n }, { place: n + 1 }));
  assert.deepEqual(of([...cards, edit({ kiln: "Bertha", shelf: 2 }, { kiln: "Ada", shelf: 1 })], box(1, "kiln", "Bertha"), box(2, "shelf", "2")), [[], [], [], ["kiln", "shelf"]]);
  assert.deepEqual(of([add({ kiln: "Bertha" }), add({ kiln: "Bertha" })], box(1, "kiln", "Bertha")), [["kiln"], []]);
  const t = typing(), one = [add({ kiln: "Bertha" })]; t.heard(box(1, "kiln", "Bertha")); const first = t.of(one); assert.deepEqual([first.typed, t.of(one).typed], [[["kiln"]], [[]]]);
  // refused, and saved again as it stands
  first.back(); assert.deepEqual(t.of(one).typed, [["kiln"]]);
});

test("a pick, a tick or a small number says little by itself", () => {
  // a card put in second place is not what somebody typed as a quantity, nor is one moved to what a list is narrowed to
  assert.deepEqual(of([edit({ place: 2 })], box(1, "shelf", "2")), [[]]); assert.deepEqual(of([edit({ state: "waiting" })], box(1, "state", "waiting", { pick: true, form: false })), [[]]);
  assert.deepEqual(of([edit({ state: "waiting" })], box(1, "state", "waiting", { pick: true })), [["state"]]); assert.deepEqual(of([edit({ place: 2 })], box(1, "place", "2")), [["place"]]);
  assert.deepEqual(of([{ do: "remove", kind: "kiln", key: "k" }, null], box(1, "kiln", "x")), [[], []]);
});
