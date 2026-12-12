// The hero's phone, drawn the same in the page and the browser (lib/hero_phone.js), and the photos it brings.
//   node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { firstIn, phoneScreen } from "./hero_phone.js";
import { orderScreen } from "./order_page.js";

const order = JSON.parse(readFileSync(new URL("../assets/demo-henderson.json", import.meta.url), "utf8")).demo.order;
const items = (o) => o.last.lines.map((l) => `${l.item} ${l.qty}`);

test("a product the visitor picks comes first in the last order, and the total is summed again", () => {
  // in the order already: moved up, nothing else changes
  const moved = firstIn(order, "BEN10");
  assert.deepEqual(items(moved), ["BEN10 2", "SAL04 3", "TOR12 2", "POT50 4", "EGG15 3"]);
  assert.equal(moved.last.total, order.last.total);
  // the suggestion, never ordered: added once
  const added = firstIn(order, "FRY35");
  assert.deepEqual(items(added).slice(0, 2), ["FRY35 1", "SAL04 3"]);
  assert.equal(added.last.total, order.last.total + 4530);
  // a product the sample does not sell: the sample as it was, and the sample itself is never changed
  assert.equal(firstIn(order, "NOPE"), order);
  assert.deepEqual(items(order), ["SAL04 3", "TOR12 2", "POT50 4", "EGG15 3", "BEN10 2"]);
  assert.match(phoneScreen(added), /<p class="hp-in-n">6 lines, typed and priced\.<\/p>/);
});

test("a photo is drawn only where the view brings one; a client's page draws its pack and fetches no image", () => {
  assert.doesNotMatch(orderScreen(order), /<img\b/);
  const html = orderScreen({ ...order, photos: { SAL04: "/assets/sku/food-sal04.webp" } });
  assert.equal((html.match(/<img\b/g) || []).length, 2, "salsa in the last order and in the usuals, and nothing else");
  assert.match(html, /<span class="or-pic or-photo" aria-hidden="true"><img src="\/assets\/sku\/food-sal04\.webp" alt=""/);
  // its landmarks are plain boxes, so the page that holds it keeps one h1 and one main
  assert.doesNotMatch(phoneScreen(order), /<(h1|h2|main|header|footer|section)\b|\sid="/);
});

test("the browser can load it: it imports only the ordering page's screens", () => {
  const src = readFileSync(new URL("./hero_phone.js", import.meta.url), "utf8");
  assert.deepEqual([...src.matchAll(/from "([^"]+)"/g)].map(([, m]) => m), ["./order_page.js"]);
});
