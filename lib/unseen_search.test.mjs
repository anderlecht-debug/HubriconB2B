// A search by somebody who isn't shown every list says so, in the same words whether or not what they looked for stands on one (lib/ontology_search.js unseenIn),
// over the real route. A kiln repair shop: every name, number and day is invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop, wordsOf } from "../scripts/trial/kept_shop.mjs";

const rows = (head, line) => `${head}\n${Array.from({ length: 12 }, (_, i) => line(i).join(",")).join("\n")}\n`;
const QUOTES = (day) => rows("Quote,Customer,Amount,Asked on", (i) => [`K-${300 + i}`, ["Fern Pottery", "Lowell Clay", "Abbey Studio"][i % 3], 1200 + i * 35, day(-i - 1)]);
const SHELVES = (day) => rows("Shelf,Kiln,Size,Checked on", (i) => [`SH-${10 + i}`, ["Big", "Small"][i % 2], ["Half", "Full"][i % 2], day(-i - 1)]);
const BURNERS = (day) => rows("Burner,Kiln,Labor rate,Checked on", (i) => [`BN-${10 + i}`, ["Big", "Small"][i % 2], 80 + i, day(-i - 1)]);
const find = async (s, q, as = "") => wordsOf(await s.screen(`q=${encodeURIComponent(q)}`, as)), same = (said, q) => said.replaceAll(q, "it");

test("sales, office and the warehouse are told some lists are hidden from them, in the same words whether the name exists or not", async () => {
  const s = await keptShop((day) => ({ "kiln quotes.csv": QUOTES(day), "kiln shelves.csv": SHELVES(day) }));
  for (const as of ["sales", "office", "warehouse"]) {
    const is = await find(s, "K-305", as), not = await find(s, "K-999", as);
    assert.equal(same(is, "K-305"), same(not, "K-999"), as); assert.doesNotMatch(is, /in your business|quote/i);
    assert.match(is, /Nothing you can see here matches “K-305”\. Some lists are hidden for your role, and it may be on one of them\. The owner can change that in Settings, under Your people\./);
    assert.equal(same(await find(s, "Fern Pottery", as), "Fern Pottery"), same(await find(s, "Gorse Pottery", as), "Gorse Pottery"), as);
    assert.match(await find(s, "SH-12", as), /1 found for “SH-12”/);
  }
});

test("whoever sees all of it is told that nothing in the business matches", async () => {
  const s = await keptShop((day) => ({ "kiln quotes.csv": QUOTES(day) }));
  for (const as of ["", "manager"]) { const said = await find(s, "K-999", as); assert.match(said, /Nothing in your business matches “K-999”\./); assert.doesNotMatch(said, /hidden/); }
});

test("where no list is hidden whole but some of its boxes are, that is what is said", async () => {
  const s = await keptShop((day) => ({ "burners.csv": BURNERS(day) })), said = await find(s, "K-999", "sales");
  assert.match(said, /Nothing you can see here matches “K-999”\. Some of what is kept here is hidden for your role, and it may be there\./);
});

test("a manager is told where the owner's software keeps lists that aren't open to them, and the owner isn't", async () => {
  const s = await keptShop((day) => ({ "kiln shelves.csv": SHELVES(day) }));
  await s.build({ name: "Glaze log", adds: [{ id: "glaze", name: "Glaze", plural: "Glazes", means: "a glaze we mix", key: "code", properties: { code: { type: "text", means: "its code" } } }] });
  await s.made({ do: "save", piece: (await s.store.pieces(s.app.id))[0].id, n: 1, ops: [{ do: "add", kind: "glaze", values: { code: "GZ-7" } }] });
  const is = await find(s, "GZ-7", "manager"), not = await find(s, "GZ-8", "manager"); assert.equal(same(is, "GZ-7"), same(not, "GZ-8"));
  assert.match(is, /Nothing you can see here matches “GZ-7”\. Some lists are kept in the owner's software, which isn't open to you, and it may be on one of them\. The owner can open it to you\./);
  assert.match(await find(s, "GZ-7"), /1 found/); assert.match(await find(s, "GZ-8"), /Nothing in your business matches/);
});
