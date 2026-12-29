// What a person typed beside what a piece saves (assets/typed.js): the rule that makes a thing in a draft the owner's.
import test from "node:test";
import assert from "node:assert/strict";
import { hand, typing } from "../../assets/typed.js";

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

test("what follows a press closely is told from what doesn't, and nothing the code does stretches one press", () => {
  const h = hand(); assert.equal(h.near(0), false); h.pressed(1000); assert.equal(h.near(1000), true); assert.equal(h.near(2900), true); assert.equal(h.near(3000), false); assert.equal(h.near(60000), false);
  // a read that takes its time, then the save it was for
  h.pressed(10000); let back = h.asked(10050); assert.equal(h.near(13000), true); back(13000); assert.equal(h.near(14900), true); assert.equal(h.near(15000), false);
  // always something on its way: it ends all the same
  h.pressed(20000); for (let t = 20000; t < 24900; t += 100) { back = h.asked(t); back(t + 99); } assert.equal(h.near(24900), true); assert.equal(h.near(25000), false);
  // asked before the press, or after it was over, it stops no clock
  h.pressed(30000); assert.equal(h.near(33000), false); back = h.asked(33000); assert.equal(h.near(33001), false); back(33002); assert.equal(h.near(33003), false);
  const g = hand(); back = g.asked(0); g.pressed(100); assert.equal(g.near(2100), false); back(2200); assert.equal(g.near(2200), false);
  // the next press is a new one
  g.pressed(9000); assert.equal(g.near(9100), true);
});

test("where a price could have been copied, a box says so of one value: the one it is named as, or the first there is no other box for", () => {
  const hands = (ops, ...boxes) => { const t = typing(); for (const b of boxes) t.heard(b); return t.of(ops).hands; };
  assert.deepEqual(hands([add({ left: 85, price: 85, who: "Birch" })], box(1, "who", "Birch"), box(2, "price", "85")), [["price", "who"]]); assert.deepEqual(hands([add({ left: 85, price: 85 })], box(1, "left", "85"), box(2, "price", "85")), [["left", "price"]]);
  assert.deepEqual(hands([add({ price: 85 }), add({ says: "85" })], box(1, "a", "85")), [["price"], []]); assert.deepEqual(hands([edit({ left: 85, price: 85 }, { left: 85, price: 80 })], box(1, "a", "85")), [["price"]], "sent along, and not changed");
});

test("what stands in a box is the person's where every letter of it is; what the piece put there, before they came or since, is not", () => {
  /** One box, as the frame tells of it: what stood there, what of that was selected, what went in and what stands there now. */
  const how = (value, steps, was, more = {}) => { const t = typing(); for (const [stood, at, put, now, x] of steps) t.heard(box(1, "says", now, { stood, at, put, ...more, ...x })); const r = t.of([was === undefined ? add({ says: value }) : edit({ says: value }, { says: was })]); return [r.how[0].says, r.hands[0].includes("says")]; };
  const typed = (...letters) => letters.map((c, i) => [letters.slice(0, i).join(""), [i, i], c, letters.slice(0, i + 1).join("")]);
  assert.deepEqual(how("Ana", typed("A", "n", "a")), ["own", true]); assert.deepEqual(how("Call Ana", [["", [0, 0], "Call Ana", "Call Ana"]]), ["own", true], "pasted");
  // over what is kept there: added to, or all of it chosen and written afresh
  const held = "Birch owes 850"; assert.deepEqual(how(`${held}!`, [[held, [14, 14], "!", `${held}!`]], held), ["over", true]); assert.deepEqual(how("B", [[held, [0, 14], "B", "B"]], held), ["own", true]);
  // put there by the piece: before they typed, between two letters, and as they typed
  assert.deepEqual(how(`${held}!`, [[held, [14, 14], "!", `${held}!`]]), ["mixed", false]); assert.deepEqual(how("A owes 850n", [["", [0, 0], "A", "A"], ["A owes 850", [10, 10], "n", "A owes 850n"]]), ["mixed", false]); assert.deepEqual(how("A owes 850", [["", [0, 0], "A", "A owes 850"]]), ["mixed", false]);
  // emptied by the piece, or by them, it starts again
  assert.deepEqual(how("A", [[held, [14, 14], "!", `${held}!`], ["", [0, 0], "A", "A"]]), ["own", true]); assert.deepEqual(how("A", [[held, [0, 14], null, ""], ["", [0, 0], "A", "A"]], held), ["own", true]);
  // their own words written another way are theirs; a figure in them changed is not
  assert.deepEqual(how("Ana!", [["", [0, 0], "ana", "ana"], ["Ana", [3, 3], "!", "Ana!"]]), ["own", true]); assert.deepEqual(how("851!", [["", [0, 0], "850", "850"], ["851", [3, 3], "!", "851!"]]), ["mixed", false]);
  // said as they left the box, with nothing put in: what turned up there is the piece's
  assert.deepEqual(how(held, [["", null, null, held, { change: true }]]), ["mixed", false]);
  // an arrow on a number, over what is kept there
  assert.deepEqual(how(41, [["40", null, null, "41"]], 40, { number: true }), ["over", true]); assert.deepEqual(how(850, [["40", null, null, "850"]], 40, { number: true }), ["mixed", false]);
  assert.deepEqual(how("firing", [[undefined, null, null, "firing"]], undefined, { pick: true }), ["pick", true]); assert.deepEqual(how("Ana", [[undefined, null, null, "Ana"]]), ["over", true], "a page that doesn't say how it came there");
});

test("a box says how one value was put in, once: a small number typed in one save is nobody's in the next, until the box is filled again or the save was refused", () => {
  const t = typing(), one = [add({ left: 41 })], b = box(1, "left", "41", { form: false, stood: "", at: [0, 0], put: "41" }), hands = () => { const r = t.of(one); return [r.hands[0], r.back]; }; t.heard(b);
  const [first, back] = hands(); assert.deepEqual([first, hands()[0]], [["left"], []]); back(); assert.deepEqual(hands()[0], ["left"]); assert.deepEqual(hands()[0], []); t.heard(b); assert.deepEqual(hands()[0], ["left"]);
});
