import { test } from "node:test";
import assert from "node:assert/strict";
import { SEEN, picturesIn, shownOf } from "./seen.js";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAA=", shot = (more = {}) => ({ of: "the screen", src: PNG, width: 1392, height: 800, ...more });
test("only what is a picture is taken from a screen, and only so much of it", () => {
  assert.deepEqual(picturesIn([shot({ extra: 1 })]), [shot()]);
  for (const src of ["data:image/svg+xml;base64,iVBORw0KGgo", "data:text/html;base64,iVBORw0KGgoAAAA=", "https://example.com/a.png", "data:image/png;base64,PHN2Zz4=", `${PNG}\n`, null]) assert.deepEqual(picturesIn([shot({ src })]), [], String(src));
  for (const more of [{ width: 0 }, { width: 4001 }, { height: "800" }]) assert.deepEqual(picturesIn([shot(more)]), []);
  for (const xs of [null, "x", {}, [null, 3]]) assert.deepEqual(picturesIn(xs), []);
  assert.equal(picturesIn(Array(40).fill(shot())).length, SEEN.most); assert.equal(picturesIn([shot({ of: "a\nb".repeat(200) })])[0].of.includes("\n"), false);
  assert.equal(picturesIn(Array(4).fill(shot({ src: `data:image/png;base64,iVBORw0KGgo${"A".repeat(1_000_000)}` }))).length, 2);
});
test("an answer shows as many as it has room for, says which, and the next answer goes on from there", () => {
  const all = Array.from({ length: 12 }, (_, i) => shot({ of: `part ${i + 1}` })), one = shownOf(all), two = shownOf(all, one.last + 1);
  assert.equal(one.first, 1); assert.ok(one.last > 4 && one.last < 12); assert.ok(one.shown.length * (1392 * 800) / 750 <= SEEN.tokens); assert.equal(one.shown[0].says, "Picture 1 of 12: part 1"); assert.deepEqual([one.shown[0].type, one.shown[0].data], ["image/png", "iVBORw0KGgoAAAA="]);
  assert.equal(shownOf(all, 1, 3500).shown.length, 2, "long words leave less room"); assert.equal(shownOf(all, 1, -5000).shown.length, 1, "and always for one");
  assert.equal(two.first, one.last + 1); assert.equal(two.last, 12); assert.deepEqual(shownOf(all, 13).shown, []); assert.deepEqual(shownOf([]).shown, []);
});
