// Built with many tools in it (lib/shelf.js): found by a word, in the owner's own groups, and a group never lost to a
// change. Every business and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { seatOf } from "./access.js";
import { memoryStore } from "./agent_store.js";
import { AI_LISTS, MAX_KEPT_BYTES, keepVersion, putBack } from "./argo.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { MAX_OWN, readOwn } from "./own.js";
import { mondayLists, newOnLists } from "./owner_mornings.js";
import { builtRoom, ownCard } from "./owner_page.js";
import { ownerView } from "./owner.js";
import { businessScreen } from "./owner_business.js";
import { handleOwner } from "./owner_route.js";
import { shapeAnswer, shapeOf } from "./shape.js";
import { groupAnswer } from "./shelf.js";

const ROWS = Array.from({ length: 30 }, (_, i) => ({ line: i + 2, who: `Shop ${i % 5}`, when: `2026-11-${String(1 + (i % 30)).padStart(2, "0")}`, what: "Valve body", code: "VB", qty: 1, unitCents: 1000 + i, cents: 1000 + i, invoice: String(900 + i) }));
const one = (i, more = {}) => ({ name: `Tool ${i}`, asked: `Who is over ${i}?`, measure: "last_order_usd", op: "over", value: i % 7, every: "day", ...more });
const many = (n) => Array.from({ length: n }, (_, i) => one(i));
const at = (own, setup = {}) => ({ rows: ROWS, bills: null, sheet: null, files: { invoices: "invented.csv" }, setup, own });
const NOW = new Date("2026-11-30T16:00:00Z");
const view = (own) => ownerView({ inputs: at(own, { steps: { opened_at: "2026-11-01T00:00:00Z" } }), owner: { name: "Ada", business: "Marlow" }, now: NOW });

test("Built past a few tools has a box to look through them, and every group under its name", () => {
  const few = builtRoom(view(many(6)));
  assert.doesNotMatch(few, /data-shelf-find|class="bt-g"/);
  const own = many(MAX_OWN).map((o, i) => (i < 4 ? { ...o, group: i % 2 ? "Money" : "The floor" } : o)), html = builtRoom(view(own));
  assert.equal(html.match(/data-shelf-says=/g).length, MAX_OWN);
  assert.match(html, /Look through your 60/);
  assert.deepEqual([...html.matchAll(/<tr class="bt-g"><th[^>]*>(.*?)<\/th>/g)].map((m) => m[1]), ["Money", "The floor", "In no group"]);
  assert.match(html, /data-shelf-says="tool 1 who is over 1 [^"]*money"/);
  // each opens its own screen, which holds everything that can be done with it
  assert.equal(html.match(/<a href="#business\?build=Tool/g).length, MAX_OWN);
  const screen = businessScreen(at(own), { build: "Tool 3" });
  for (const what of ['data-own-drop="Tool 3"', "shape=Tool+3", "from=copy%3ATool+3", "tool=Tool+3", 'data-shelf-put="Tool 3"', 'value="Money"']) assert.ok(screen.includes(what), what);
  assert.doesNotMatch(builtRoom(view(many(9).map((o) => ({ ...o, group: '"><img src=x>' })))), /<img src=x/);
});

test("Today shows the first eight in full, those with someone on them first, and a line for each of the rest", () => {
  const own = [...Array.from({ length: 10 }, (_, i) => one(100 + i, { value: 9000 })), ...many(10)], html = ownCard(view(own).own);
  assert.equal(html.match(/class="ow-draft-card"/g).length, 8);
  assert.match(html, /12 more lists today/);
  assert.ok(html.indexOf("Tool 0") < html.indexOf("Tool 100"));
  for (const o of own) assert.ok(html.includes(`>${o.name}<`), o.name);
});

test("a tool goes in one group, out of it, and keeps it through a change, a copy, a new name and a version put back", () => {
  const own = many(3), put = (list, name, group) => groupAnswer(at(list), { name, group }).list;
  let list = put(own, "tool 1", "  Money ");
  assert.deepEqual(list.map((o) => o.group), [undefined, "Money", undefined]);
  assert.equal(put(list, "Tool 2", "MONEY")[2].group, "Money", "one group, however it is typed");
  assert.match(groupAnswer(at(list), { name: "Tool 1", group: "money" }).say, /in Money already/);
  const open = shapeOf(at(list), "Tool 1"), AT = { at: "2026-12-01T10:00:00Z" };
  list = shapeAnswer(at(list), { do: "keep", ...open, form: { ...open.form, name: "Mine", value: "3" } }, AT).list;
  assert.deepEqual([list[1].name, list[1].value, list[1].group], ["Mine", 3, "Money"]);
  // put in another group since: the earlier version comes back to where the tool is now
  list = putBack(put(list, "Mine", "Selling"), "Mine", AT.at).list;
  assert.deepEqual([list[1].value, list[1].group], [1, "Selling"]);
  assert.equal(put(list, "Mine", "")[1].group, undefined);
  // the same tool kept again through the owner's assistant, which knows no groups
  const again = keepVersion(list, { ...one(1), name: "Mine", value: 5 }, AT.at);
  assert.equal(again.kept.group, "Selling");
  assert.equal(readOwn({ ...one(1), group: "x".repeat(90) }).own.group.length, 40);
  for (const bad of [null, {}, { name: 7 }, { name: "__proto__", group: {} }]) assert.equal(groupAnswer(at(own), bad).say, "That one isn't in Built any more.");
  assert.match(groupAnswer(at(own), { name: "Tool 1", group: "x" }, { seat: seatOf({ role: "sales" }) }).say, /Your role doesn't include/);
});

test("with more tools than an assistant may save, each still keeps the version before it", () => {
  const fat = (i) => ({ ...one(i), asked: "x".repeat(300), note: "y".repeat(1500) }), full = Array.from({ length: MAX_OWN }, (_, i) => fat(i));
  const r = keepVersion(full, { ...fat(5), value: 99 }, "2026-12-01T10:00:00Z");
  assert.ok(JSON.stringify(r.list).length > MAX_KEPT_BYTES);
  assert.equal(r.kept.versions.length, 1);
  assert.equal(AI_LISTS, 12);
});

test("an alert on a morning names a dozen lists at most and says how many more there are", () => {
  const inputs = at(many(40), { steps: { opened_at: "2026-11-01T00:00:00Z" }, time_zone: "America/Chicago" });
  const push = mondayLists({ inputs, now: NOW });
  assert.match(push.body, /And 28 more\./);
  assert.ok(push.body.length < 1500, push.body.length);
  assert.equal(Object.keys(newOnLists({ inputs, now: NOW }).look.lists).length, 40, "every one is looked at");
});

test("through the owner's page: a group is saved on the lists as they are, logged, and refused to who may not build", async () => {
  const A = "c0000000-0000-4000-8000-00000000000a", store = memoryStore({ clients: { [A]: { setup: {}, invoices: { name: "invented.csv", rows: ROWS, at: "2026-11-30T09:00:00Z" } } } });
  await store.putInput(A, "own", { name: "Your own", rows: many(8), at: "2026-11-30T09:00:00Z" });
  const db = fakeDb({ clients: [{ id: A, company_name: "Marlow", contact_name: "Ada" }], client_users: [{ user_id: "ua", client_id: A }], business_people: [] },
    { users: [{ id: "ua", email: "ada@marlow.example" }], sessions: { "tok-ua": { id: "ua", email: "ada@marlow.example" } } });
  const post = async (body) => { const r = await handleOwner(new Request("https://www.hubricon.com/api/owner", { method: "POST", headers: { authorization: "Bearer tok-ua", "content-type": "application/json" }, body: JSON.stringify(body) }), { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, db, makeStore: () => store, now: () => NOW }); return { status: r.status, data: await r.json() }; };
  const r = await post({ shape: { do: "group", name: "Tool 3", group: "Money" } });
  assert.deepEqual([r.status, r.data.said, r.data.view.yours.lists[3].group], [200, "Tool 3 is in Money.", "Money"], r.data.say);
  assert.equal((await store.recent(A)).at(-1).what, "own_shaped");
  assert.equal((await post({ shape: { do: "group", name: "Nope", group: "Money" } })).status, 422);
});
