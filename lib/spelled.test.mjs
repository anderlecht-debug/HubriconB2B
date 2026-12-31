import test from "node:test";
import assert from "node:assert/strict";
import { said } from "./own_kind.js";
import { spelled } from "./spelled.js";
import { propSaid } from "./tool.js";

test("a heading's own spelling comes back from its id, and a plain id is only spaced", () => {
  for (const [id, words] of [["what_we_re_building", "what we're building"], ["who_s_on_it", "who's on it"], ["don_t_ship_before", "don't ship before"], ["customer_s_po", "customer's po"],
    ["due_back", "due back"], ["size_s", "size s"], ["can_type", "can type"], ["it_status", "it status"], ["section_t", "section t"], ["re_order_at", "re order at"]]) assert.equal(spelled(id), words, id);
});
test("a list's page, its form and a board all say it that way", () => {
  assert.equal(propSaid("what_we_re_building"), "what we're building"); assert.equal(said("what_we_re_building"), "what we're building"); assert.equal(propSaid("price_usd"), "price");
});
