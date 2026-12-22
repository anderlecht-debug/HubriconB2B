// The owner's words for a field (lib/owner_words.js), a percent on a list (lib/tool_page.js), and the More button (lib/acts_row.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { wordFor } from "./owner_words.js";
import { shown } from "./tool_page.js";
import { moreOf } from "./acts_row.js";

test("a field a list works out is named only where the word is true on every kind", () => {
  assert.equal(wordFor("customer", "usual_gap_days"), "Usually orders every");
  assert.equal(wordFor("price", "usual_usd"), null, "on a price list it is what everyone usually pays, not this customer");
  assert.equal(wordFor("customer", "toString"), null);
});

test("a percent is said to a tenth, and nothing short of 100 reads as all of it", () => {
  assert.deepEqual([18.27, -50.4, -32, 0, 99.97, 100, 940.53, -0.01].map((v) => shown(v, { unit: "%" })), ["18.3%", "-50.4%", "-32%", "0%", "99.9%", "100%", "941%", "0%"]);
});

test("More goes ahead of three buttons or more, and never one or two", () => {
  assert.equal(moreOf("<a>1</a><button>2</button>"), "");
  assert.match(moreOf("<a>1</a><button>2</button><summary>3</summary>"), /act-more/);
});
