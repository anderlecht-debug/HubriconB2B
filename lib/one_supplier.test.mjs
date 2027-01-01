// One supplier under one name, whichever file says it, and a name that could be two asked about.
import { test } from "node:test";
import assert from "node:assert/strict";
import { asHeld, oneSupplier } from "./one_supplier.js";
import { nameProposals } from "./resolve.js";

const po = (supplier) => ({ supplier, po: "P-1", what: "Part", qty: 1, ordered: "2026-05-04" });

test("an order sheet that spells its suppliers another way brings no new ones", () => {
  const held = { pos: [po("KELLER SUPPLY CO"), po("KELLER SUPPLY INC")] };
  const got = asHeld({ kind: "purchase_orders", rows: [po("KELLER SUPPLY CO."), po("KELLER SUPPLY, INC.")] }, held);
  assert.deepEqual(got.rows.map((r) => r.supplier), ["KELLER SUPPLY CO", "KELLER SUPPLY INC"]);
  assert.deepEqual(got.spelled, [["KELLER SUPPLY CO.", "KELLER SUPPLY CO"], ["KELLER SUPPLY, INC.", "KELLER SUPPLY INC"]]);
  assert.deepEqual(asHeld({ kind: "purchase_orders", rows: [po("KELLER SUPPLY")] }, held).rows.map((r) => r.supplier), ["KELLER SUPPLY"], "it could be either, so it is neither");
});

test("the orders and the count go by the name the bills use", () => {
  const got = oneSupplier({ bills: [{ supplier: "NORDEN FASTENER CO." }], pos: [po("NORDEN FASTENER")], sheet: [{ supplier: "Norden Fastener Co", code: "H-1" }, { code: "H-2" }] });
  assert.deepEqual([got.pos[0].supplier, got.sheet.map((r) => r.supplier)], ["NORDEN FASTENER CO.", ["NORDEN FASTENER CO.", undefined]]);
  const as = { bills: [{ supplier: "NORDEN" }], pos: [po("NORDEN")], sheet: null };
  assert.equal(oneSupplier(as).pos, as.pos, "nothing to change, nothing copied");
});

test("a bare name with a Co and an Inc beside it is asked which, however many lines it is on", () => {
  const who = (n, k) => Array.from({ length: k }, () => ({ who: n })), got = nameProposals([...who("Harper Fab", 9), ...who("Harper Fab Co", 1), ...who("Harper Fab Inc.", 2)]);
  const bare = got.filter((p) => p.from === "Harper Fab");
  assert.deepEqual(bare.map((p) => p.to), ["Harper Fab Inc.", "Harper Fab Co"]);
  assert.match(bare[0].why, /it could be Harper Fab Inc\. or Harper Fab Co; 9 lines say only "Harper Fab"/);
  assert.ok(!got.some((p) => p.to === "Harper Fab"), "never the other way round");
});
