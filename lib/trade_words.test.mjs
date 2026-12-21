// lib/trade_words.js: what a person means by the words they type.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { meets, nameWords, reader, stem } from "./trade_words.js";

const NAMES = ["Hex cap screws, 1/2-13 x 2, grade 8, box of 50", "Hex cap screws, 3/8-16 x 1-1/2, box of 100", "Threaded rod, 3/8-16 x 6 ft", "Drywall, 1/2 in, 4x8", "Circuit breaker, 20 amp", "Hydraulic hose, 50 ft", "Harlow Machine"];
const words = NAMES.map(nameWords), read = reader(words);
const find = (q) => { const m = read(q); return m ? NAMES.filter((_, i) => meets(m, words[i])) : []; };

test("another word for it, with every part of what was typed met", () => {
  assert.deepEqual(find("bolts"), NAMES.slice(0, 2));
  assert.deepEqual(find("1/2 bolts"), NAMES.slice(0, 1), "never 1-1/2");
  assert.deepEqual(find("half inch bolts"), NAMES.slice(0, 1));
  assert.deepEqual(find("all thread"), [NAMES[2]]);
  assert.deepEqual(find("blue bolts"), [], "a word nobody has is not passed over");
});

test("a unit, a plural, one word or two", () => {
  assert.deepEqual(find("20a breakers"), [NAMES[4]]);
  assert.deepEqual(find("dry wall"), [NAMES[3]]);
  assert.deepEqual(["batteries", "ties", "boxes", "glass", "hoodies", "hoodie"].map(stem), ["battery", "tie", "box", "glass", "hoody", "hoody"]);
});

test("a slip is read only when the word as typed is nowhere, and is said", () => {
  const m = read("hydrolic hose");
  assert.deepEqual(find("hydrolic hose"), [NAMES[5]]);
  assert.deepEqual({ ...meets(m, words[5]), as: null }, { said: "hydrolic", as: null, slipped: true });
  assert.deepEqual(find("harlo machine"), [NAMES[6]]);
  assert.deepEqual(find("tank"), []);
});

test("the book is words only: lower case, no figure that could be anyone's price, nothing repeated", () => {
  const b = JSON.parse(readFileSync(new URL("../data/trade_words.json", import.meta.url), "utf8"));
  const all = [...b.same.flat(), ...Object.entries(b.covers).flat(2)];
  for (const w of all) { assert.equal(w, w.toLowerCase().trim()); assert.doesNotMatch(w, /\$|\d{3}/); }
  for (const g of [...b.same, ...Object.values(b.covers)]) assert.equal(new Set(g).size, g.length, g.join());
});
