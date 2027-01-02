// A list that one piece of software keeps now is read by every other one as it stands there (lib/built/now_on.js). Every shop, sheet and name here is invented.
import test from "node:test";
import assert from "node:assert/strict";
import { newStore } from "../../scripts/trial/built_stores.mjs";
import { seatOf, veil } from "../access.js";
import { ontologyOf } from "../ontology.js";
import { readAnyFile } from "../owner_route.js";
import { ownFrom, sortPile } from "../pile.js";
import { keepLists } from "../pile_keep.js";
import { madeDoor, writeVersion } from "./door.js";
import { checkFiles } from "./check.js";
import { fillFromMap } from "./fill.js";
import { mapNow } from "./now_on.js";

const DAY = "2026-06-10", NOW = new Date(`${DAY}T15:00:00.000Z`), ID = "trial", OWNER = { seat: seatOf({ role: "owner" }), me: { id: "owner", name: "Ines" } }, OLA = { id: "w", name: "Ola", role: "warehouse", sees_costs: false, sees_prices: false }, FLOOR = { seat: seatOf(OLA), me: { id: "w", name: "Ola" } };
const CREW = "Call,Site,Goes on,Crew,Van\nC-1,Ash Mill,2026-06-12,Ronnie,Van 1\nC-2,Bay Dairy,2026-06-12,Deb,Van 2\nC-3,Cy Farms,2026-06-19,Ronnie,Van 1\nC-4,Dell Works,2026-06-22,Arturo,Van 3\n", LIST = "crew_call";
const T = (means) => ({ type: "text", means }), CALL = { id: "call_out", name: "Call out", plural: "Call outs", means: "one crew out", key: "call", sheet: { call: "Call", site: "Site", goes_on: "Goes on", crew: "Crew" }, properties: { call: T("its number"), site: T("where"), goes_on: { type: "date", means: "the day" }, crew: T("who goes") } };

async function shop() {
  const { tables } = sortPile([{ name: "Crew calls.csv", at: null, sheets: [{ name: "", text: CREW, marks: {} }] }], { read: readAnyFile }), { setup } = keepLists({}, ownFrom(tables, { ont: ontologyOf({ setup: {} }) }).kinds, { at: NOW.toISOString(), day: DAY }), map = ontologyOf({ setup, today: DAY }), store = newStore();
  assert.deepEqual(Object.keys(setup.kinds), [LIST]);
  const on = async (manifest) => {
    const files = { "manifest.json": JSON.stringify({ changes: [], reads: {}, adds: [], open_to: ["warehouse"], ...manifest }), "index.html": "<main></main>", "app.js": "// nothing" }, c = checkFiles(files, { map }); assert.deepEqual(c.say ?? [], []);
    const { piece, version } = await writeVersion(store, ID, { piece: null, was: null, manifest: c.manifest, files, said: "", at: NOW.toISOString(), asked: [] }); await fillFromMap({ built: { store }, clientId: ID, pid: piece.id, map, setup, me: OWNER.me, at: NOW });
    const ask = async (body, who = OWNER) => { const r = await madeDoor({ built: { store }, clientId: ID, ...who, at: NOW, load: async () => ({ map, setup, as: (seat) => veil(map, seat) }), people: async () => [OLA], body: { piece: piece.id, n: version.n, ...body } }); assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 500)); return r.body; };
    await ask({ do: "on", keep: true }); return { ask, read: async (who, kind = LIST) => (await ask({ do: "read", asks: { kind, sort: "call" } }, who)).read };
  };
  const board = await on({ name: "Board", does: "Shows who goes.", reads: { [LIST]: ["call", "site", "goes_on", "crew", "van"] } });
  return { on, board, ask: () => mapNow({ store, clientId: ID, map, piles: setup.pile, seat: OWNER.seat, day: DAY }) };
}
const planner = (more = {}) => ({ name: "Planner", does: "Keeps the crews.", adds: [CALL], changes: [{ kind: "call_out", may: ["add", "edit", "remove"], roles: [] }], ...more });
const said = (got) => got.rows.map((r) => `${r.call} ${r.crew ?? "nobody"} ${r.van ?? "-"}`);

test("who goes is what the planner says, on the board beside it too: changed, emptied, added and taken out", async () => {
  const { on, board } = await shop(); assert.deepEqual(said(await board.read()), ["C-1 Ronnie Van 1", "C-2 Deb Van 2", "C-3 Ronnie Van 1", "C-4 Arturo Van 3"]);
  const plan = await on(planner()), rows = (await plan.read(OWNER, "call_out")).rows, key = (c) => rows.find((r) => r.call === c).key, kept = (await board.read()).rows.map((r) => r.key);
  await plan.ask({ do: "save", ops: [{ do: "edit", kind: "call_out", key: key("C-1"), was: { crew: "Ronnie" }, values: { crew: "Hector" } }, { do: "edit", kind: "call_out", key: key("C-2"), was: { crew: "Deb" }, values: { crew: "" } }, { do: "remove", kind: "call_out", key: key("C-4") }, { do: "add", kind: "call_out", values: { call: "C-5", site: "Elm Yard", goes_on: "2026-06-25", crew: "Lenny" } }] });
  for (const who of [OWNER, FLOOR]) assert.deepEqual(said(await board.read(who)), ["C-1 Hector Van 1", "C-2 nobody Van 2", "C-3 Ronnie Van 1", "C-5 Lenny -"]);
  const now = await board.read(); assert.equal(now.rows[0].key, kept[0], "what links to a line still finds it"); assert.equal(now.from.file, "Planner"); assert.deepEqual((await board.ask({ do: "open" })).older, []);
});

test("somebody the planner isn't open to is told the list is the file's", async () => {
  const { on, board } = await shop(); await on(planner({ open_to: ["office"] }));
  assert.deepEqual((await board.ask({ do: "open" }, FLOOR)).older, ["Crew calls are kept in software now that isn't open to you. This still shows them as the file had them."]); assert.deepEqual((await board.ask({ do: "open" })).older, []);
});

test("the owner's AI reads the same, and what only the software keeps, and is told where it is kept", async () => {
  const { on, ask } = await shop(); assert.equal((await ask()).things(LIST)[0].crew, "Ronnie");
  const plan = await on(planner({ adds: [CALL, { id: "card", name: "Card", plural: "Cards", means: "one card somebody holds", key: "who", properties: { who: T("who"), good_til: { type: "date", means: "the last day" } } }], changes: ["call_out", "card"].map((kind) => ({ kind, may: ["add", "edit", "remove"], roles: [] })) })), { rows } = await plan.read(OWNER, "call_out");
  await plan.ask({ do: "save", ops: [{ do: "edit", kind: "call_out", key: rows.find((r) => r.call === "C-1").key, was: { crew: "Ronnie" }, values: { crew: "Hector" } }, { do: "add", kind: "card", values: { who: "Hector", good_til: "2026-09-01" } }] });
  const now = await ask(); assert.equal(now.things(LIST).find((r) => r.call === "C-1").crew, "Hector"); assert.equal(now.get(LIST, "C-1").crew, "Hector"); assert.match(now.said(LIST), /^Kept in Planner now/);
  assert.deepEqual(now.things("card").map((r) => [r.who, r.good_til]), [["Hector", "2026-09-01"]]); assert.equal(now.kinds.card.plural, "Cards"); assert.deepEqual(now.linksOf("card"), []);
});
