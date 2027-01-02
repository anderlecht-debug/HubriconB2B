import test from "node:test";
import assert from "node:assert/strict";
import { byHand } from "./by_hand.js";
import { said } from "./own_kind.js";
import { lettered, spelled } from "./spelled.js";
import { propSaid } from "./tool.js";

test("a heading's own spelling comes back from its id, and a plain id is only spaced", () => {
  for (const [id, words] of [["what_we_re_building", "what we're building"], ["who_s_on_it", "who's on it"], ["don_t_ship_before", "don't ship before"], ["customer_s_po", "customer's po"],
    ["rec_d", "rec'd"], ["ok_d_on", "ok'd on"], ["what_s_in_it", "what's in it"], ["parts_rec_d", "parts rec'd"], ["grade_d", "grade d"], ["due_back", "due back"], ["size_s", "size s"], ["can_type", "can type"], ["it_status", "it status"], ["section_t", "section t"], ["re_order_at", "re order at"]]) assert.equal(spelled(id), words, id);
});
test("a list's page, its form and a board all say it that way", () => {
  assert.equal(propSaid("what_we_re_building"), "what we're building"); assert.equal(said("what_we_re_building"), "what we're building"); assert.equal(propSaid("price_usd"), "price"); assert.equal(lettered(spelled("ok_d_on")), "OK'd on");
});
test("what is missing says a heading with an apostrophe the way the owner wrote it", () => {
  const day = { kinds: { crate: { own: true, name: "crate", plural: "Crates", keyProp: "crate", fields: { crate: { type: "text" }, customer_s_day: { type: "date" } } } }, propertiesOf: (k) => day.kinds[k].fields, linksOf: () => [], linked: () => [],
    things: () => [{ _key: "C-1", crate: "C-1", customer_s_day: "2026-01-05" }, { _key: "C-2", crate: "C-2", customer_s_day: "2026-02-05" }] };
  const [gap] = byHand({ inputs: { setup: { pile: { crate: { files: ["Crates.xlsx"] } } }, rows: [] }, ont: day, today: "2026-03-01" });
  assert.match(gap.words.join(" "), /customer's day/); assert.doesNotMatch(JSON.stringify(gap), /customer s day/);
});
