// Today leads with what the owner can't see from their chair (docs/build/FDE.md, "Ready on day one", 2026-12-13): an
// account still ordering but no longer buying an item it bought again and again (lib/attack.js item_stopped) is first on
// Today, then a late account, then a quiet one; before, Today listed moves by when each was made. On Henderson Supply's
// invented files with one more invented account, Elm Street Grill (scripts/fixtures/elm_street.mjs).
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { elmStreet } from "../scripts/fixtures/elm_street.mjs";
import { importInvoices } from "./importer.js";
import { handleArrival } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { ownerView } from "./owner.js";
import { ownerPage } from "./owner_page.js";
import { RANK, coming } from "./owner_calls.js";

const { files, golden } = build();
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
const at = T0.toISOString();
// the old moves' machinery, kept on for its own tests until that code is taken out (lib/agent.js OWN_MOVES)
const setup = { ...JSON.parse(files[`${PREFIX}setup.json`]), steps: { opened_at: at }, own_moves: true };
const HENDERSON = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
async function rig(rows) {
  const store = memoryStore({ clients: { h: { setup, invoices: { name: `${PREFIX}invoice-lines.csv`, rows, at } } } });
  await handleArrival({ store, clientId: "h", kind: "file", now: T0 });
  return store;
}
const NEXT_MORNING = new Date("2026-12-01T14:00:00Z");
const viewOf = async (store) => ownerView({ inputs: await store.inputs("h"), calls: await store.calls("h"), record: await store.record("h"), log: await store.recent("h"), owner: { name: "Dale" }, now: NEXT_MORNING });

test("Today leads with the item an account stopped buying: first in the moves, and the line names it", async () => {
  const store = await rig([...HENDERSON, ...elmStreet()]);
  const calls = await store.calls("h");
  const stopped = calls.find((c) => c.kind === "item_stopped");
  assert.ok(stopped, calls.map((c) => c.kind).join(", "));
  assert.equal(stopped.find.who, "Elm Street Grill");
  assert.match(stopped.find.detail, /^Elm Street Grill still orders from you, but hasn't bought fryer oil since Oct 12\./);
  const v = await viewOf(store);
  assert.equal(v.state, "live");
  const waiting = calls.filter((c) => c.state === "needs_yes" && c !== stopped).length;
  assert.equal(v.line, `Elm Street Grill still orders from you, but stopped buying fryer oil.${waiting ? ` ${waiting} more move${waiting === 1 ? " waits" : "s wait"} for your yes.` : ""}`);
  assert.equal(v.action, null, "its move is right under the line");
  // the moves, in Today's order: a yes waiting first, and within each, an item stopped, then late, then quiet, then the rest
  const ranks = (ms) => ms.map((m) => RANK[m.kind] ?? 3);
  const yes = v.calls.coming.filter((m) => m.needsYes), going = v.calls.coming.filter((m) => !m.needsYes);
  for (const group of [yes, going]) assert.deepEqual(ranks(group), [...ranks(group)].sort((a, b) => a - b), group.map((m) => m.kind).join(", "));
  // and on the page it is first of all, above WAITING FOR YOUR YES, its reason open, with its own answer
  const home = ownerPage(v, { room: "home", width: 1120, height: 780 });
  const lead = home.indexOf('<p class="ow-tag" id="ow-lead-h">STOPPED BUYING AN ITEM · 1</p>');
  assert.ok(lead > 0 && lead < home.indexOf("WAITING FOR YOUR YES"), "first on Today");
  const first = home.slice(lead, home.indexOf("WAITING FOR YOUR YES"));
  assert.ok(first.includes(`data-move="${stopped.id}"`));
  assert.ok(first.includes('<details class="ow-why" open>'), "its reason is open");
  assert.ok(first.includes(stopped.state === "needs_yes" ? 'data-answer="yes"' : 'data-answer="stop"'));
  assert.ok(!home.slice(home.indexOf("WAITING FOR YOUR YES")).includes(`data-move="${stopped.id}"`), "listed once");
  // without the invented account, Today is as it was: the late account leads, and no such section
  const plain = await viewOf(await rig(HENDERSON));
  assert.match(plain.line, new RegExp(`^${golden.slipping.account} is \\d+ days late on its usual order\\.`));
  assert.ok(!ownerPage(plain, { room: "home" }).includes("STOPPED BUYING AN ITEM"));
});

test("before, Today sorted by when a move was made; now by what the owner can't see, then the oldest, then the most expected", () => {
  const c = (id, kind, state, issued, high = 100) => ({ id, kind, state, issued_at: issued, band: [10, high], evidence: { account: id }, action_text: id });
  const out = coming([c("cross", "cross_sell", "coming_up", "2026-11-30T10:00:00Z"), c("quiet", "lapsed", "coming_up", "2026-11-30T12:00:00Z"),
    c("late", "slipping", "coming_up", "2026-11-30T13:00:00Z"), c("item", "item_stopped", "coming_up", "2026-11-30T14:00:00Z"),
    c("price", "stale_price", "needs_yes", "2026-11-30T09:00:00Z"), c("item2", "item_stopped", "needs_yes", "2026-11-30T15:00:00Z"),
    c("small", "cross_sell", "coming_up", "2026-11-30T10:00:00Z", 50), c("big", "cross_sell", "coming_up", "2026-11-30T10:00:00Z", 900)], { now: T0 });
  assert.deepEqual(out.map((m) => m.id), ["item2", "price", "item", "late", "quiet", "big", "cross", "small"]);
  assert.deepEqual(out.filter((m) => m.lead).map((m) => m.id), ["item2", "item"]);
});
