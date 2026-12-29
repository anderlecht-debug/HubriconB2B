// Hubris's ear (lib/ear.js), held where it is: docs/build/PROVING.md, "The ear", quotes these counts. The kept sentences
// were written apart from it and are read only here and in scripts/trial/ear.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { INTENTS } from "../../lib/own_intents.js";
import { hears, teach } from "../../lib/ear.js";
import { SURE_ENOUGH } from "../../lib/own_propose.js";
import { COMPANIES } from "./companies.mjs";
import { KEPT, TAUGHT, count, hear, inputsOf } from "./ear.mjs";

const { said } = JSON.parse(readFileSync(new URL("../../data/ear.json", import.meta.url), "utf8"));
const flat = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

test("every sentence the ear is taught is under a list there is, or none, and is taught once", () => {
  for (const k of Object.keys(said)) assert.ok(k === "none" || INTENTS.some((x) => x.key === k), k);
  for (const x of INTENTS) assert.ok(said[x.key]?.length, `${x.key} is taught`);
  const all = Object.values(said).flat().map(flat);
  assert.equal(new Set(all).size, all.length);
});

test("no kept sentence was ever taught", () => {
  const taught = new Set(Object.values(said).flat().map(flat));
  assert.deepEqual(KEPT.filter(([, , words]) => taught.has(flat(words))).map(([, , w]) => w), []);
});

test("sentences it was never shown: most get the list that was meant, few get another, and what no list serves gets none", () => {
  const files = { a: inputsOf(COMPANIES.ashgrove) }, rows = hear(KEPT, files);
  const meant = count(rows.filter((r) => r.meant)), none = count(rows.filter((r) => !r.meant));
  assert.deepEqual([meant.said, none.said], [72, 28]);
  assert.ok(meant.right >= 45, `${meant.right} of 72 right`);
  // a list the words did not mean is never claimed more than once here; a guess is called one and asked about (lib/owner_gaps.js closest)
  assert.ok(rows.filter((r) => r.as === "another" && !r.guess).length <= 1, "claimed another thing");
  assert.ok(meant.another <= 8, `${meant.another} of 72 another thing, guesses among them`);
  assert.ok(none.right >= 26, `${none.right} of 28 heard as nothing`);
});

test("the sentences it was looked at with are all heard", () => {
  const files = { a: inputsOf(COMPANIES.ashgrove), c: inputsOf(COMPANIES.corvale) };
  assert.deepEqual(hear(TAUGHT, files).filter((r) => r.as !== "right").map((r) => [r.words, r.meant, r.got]), []);
});

test("the same words are heard the same way each time, and what it never met is not heard as sure", () => {
  const again = teach(said), words = "He drags his feet every single month before he pays";
  assert.deepEqual(again(words), hears(words));
  const odd = hears("Zebra marmalade perpendicular");
  assert.ok(odd.key === null || odd.sure < SURE_ENOUGH, JSON.stringify(odd));
});
