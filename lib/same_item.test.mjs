// Whether two names are one item (lib/same_item.js; docs/build/ONTOLOGY.md, "One item under two names").
import { test } from "node:test";
import assert from "node:assert/strict";


test("two codes that differ are two items, on a sheet and on a bill; one written another way is still one", async () => {
  const { twoCodes } = await import("./same_item.js"), { shortNames } = await import("./short_names.js"), { twinProposals } = await import("./resolve.js");
  for (const [a, b] of [["TUB-1", "TUB-12"], ["HK5", "HK50"], ["BR-10", "BR-10-4"]]) {
    assert.ok(twoCodes(a, b), `${a} ${b}`);
    assert.deepEqual(shortNames([b, "TUB-58"], new Map([[a, 10]]), { askOnly: true }), { joined: [], asks: [] }, `${a} on a sheet, ${b} on the invoices`);
    const rows = [1, 2, 3].map((i) => ({ line: i, who: "Ash", when: `2026-05-0${i}`, what: b, qty: 1, cents: 500, unitCents: 500 }));
    assert.deepEqual(twinProposals(rows, [{ line: 1, supplier: "Mill", when: "2026-04-01", what: a, qty: 1, cents: 300, unitCents: 300 }]), [], `${a} on a bill`);
  }
  for (const [a, b] of [["HX-10B", "HX10B"], ["WWR-035", "WWR-35"], ["Hinge 10", "Hinge 12"]]) assert.ok(!twoCodes(a, b), `${a} ${b}`);
});

test("the s on a number is how many there are, never quoted as what one name says and the other doesn't", async () => {
  const { differs, readName } = await import("./same_item.js"), said = differs(readName("Acetylene 145s"), readName("Acetylene 145 cf")); assert.doesNotMatch(said, /“s”/, said);
});
