// What a press draws is what a fresh look at the same address draws (lib/owner_route.js drawnOn): with software on, its lists stay on the map and say where they
// are kept, whatever was pressed. A rope and rigging loft: every name, number and day is invented.
import assert from "node:assert/strict";
import { test } from "node:test";
import { keptShop, wordsOf } from "../scripts/trial/kept_shop.mjs";

const csv = (head, n, line) => `${head}\n${Array.from({ length: n }, (_, i) => line(i).join(",")).join("\n")}\n`, WHO = ["Ada", "Bruno", "Cleo"];
const shop = async () => {
  const s = await keptShop((day) => ({
    "slings.csv": csv("Sling,Kind,Kept by,Check by", 12, (i) => [`SL-${10 + i}`, ["Wire", "Web"][i % 2], WHO[i % 3], day(i + 2)]),
    "spools.csv": csv("Spool,Rope,Feet", 9, (i) => [`SP-${10 + i}`, ["Nylon", "Poly"][i % 2], 100 + i]),
    "hooks.csv": csv("Hook,Size,Kept by", 8, (i) => [`HK-${10 + i}`, ["Small", "Big"][i % 2], WHO[i % 3]]) }));
  const [slings, spools, hooks] = [await s.kindOf("slings.csv"), await s.kindOf("spools.csv"), await s.kindOf("hooks.csv")];
  await s.build({ name: "Sling board", adds: [{ id: "sling_now", name: "Sling", plural: "Slings", means: "one sling", key: "sling", sheet: { sling: "Sling", kind: "Kind", kept_by: "Kept by", check_by: "Check by" }, properties: { sling: { type: "text", means: "its tag" }, kind: { type: "text", means: "what it is" }, kept_by: { type: "text", means: "who keeps it" }, check_by: { type: "date", means: "when it is checked" } } }] });
  return { ...s, slings, spools, hooks };
};
/** One look beside another: everything but what is only ever said once, by the answer to a press. */
const same = (a, b, what) => assert.equal(wordsOf(a), wordsOf(b), what);

test("a list taken off the map leaves the software's lists on it, and the count says how many are there", async () => {
  const s = await shop(), before = await s.screen(), keeps = /data-kind="sling_now"|kept in Sling board|Sling board/; assert.match(before, keeps); assert.match(wordsOf(before), /29 lines on your map, 3 lists of your own\./);
  const r = await s.good({ define: { do: "off", id: s.hooks } }), fresh = await s.screen(); same(r.html, fresh, "off"); assert.match(r.html, keeps);
  assert.match(wordsOf(fresh), /21 lines on your map, 2 lists of your own\./);
  const back = await s.good({ define: { do: "back", id: s.hooks } }); assert.match(wordsOf(await s.screen()), /29 lines on your map, 3 lists of your own\./); assert.match(back.html, /Hook/);
});

test("every other press that answers with a screen answers with the one a fresh look gives", async () => {
  const s = await shop(), at = (p) => new URLSearchParams(p).toString();
  const change = await s.good({ act: { name: "change", kind: s.slings, key: "sl-10", args: { "-seen": /name="-seen" value="([^"]*)"/.exec(await s.screen(at({ thing: s.slings, key: "sl-10" })))[1], kept_by: "Dov" }, today: s.today } });
  same(change.html, await s.screen(at({ thing: s.slings, key: "sl-10" })), "a line changed"); assert.match(wordsOf(change.html), /Sling board/);
  const out = await s.good({ act: { name: "take_out", kind: s.slings, key: "sl-11", args: {}, today: s.today } }); same(out.html, await s.screen(at({ thing: s.slings })), "a line taken out"); assert.match(wordsOf(out.html), /Sling board/);
  const note = await s.good({ memory: { do: "note", words: "Dov splices on Fridays" } }); same(note.html, await s.screen(at({ told: 1 })), "a note kept");
});
