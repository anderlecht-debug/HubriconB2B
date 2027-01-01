// Software opens for the business's owner alone until one setting says it may be shared (lib/built/alone.js, live.js): asked here over the real route and
// the real connector, as each role an owner can give, of a piece that names them all everywhere it can.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf, listen } from "../../scripts/trial/serve.mjs";
import { assistant } from "../../scripts/trial/connector.mjs";
import { newStore } from "../../scripts/trial/built_stores.mjs";
import { GIVEN } from "../access.js";
import { aloneFiles, aloneIn, mayShare, ownerOnly } from "./alone.js";
import { SETTING, SHARING, isShared, liveBuilt } from "./live.js";
import { reminderPushes, reminderWords, remindersToday } from "./remind_run.js";

const T = (means, more = {}) => ({ type: "text", means, ...more }), DAY = { type: "date", means: "a day" }, EVERYBODY = ["manager", "sales", "office", "warehouse"];
const M = { name: "Truck washes", does: "Keeps when each truck is washed.", adds: [{ id: "wash", name: "Wash", plural: "Washes", means: "one wash", key: "wash", properties: { wash: T("which truck"), due: DAY, cost: { type: "number", unit: "$", means: "what it cost us" }, rate: { type: "number", unit: "per wash", means: "the rate" } }, signs: { seen: { means: "somebody looked", roles: EVERYBODY, locks: true } } }],
  reads: { item: ["item", "last_cost_usd"] }, changes: [{ kind: "wash", may: ["add", "edit", "remove"], roles: EVERYBODY }], open_to: EVERYBODY, rules: [{ kind: "wash", never: [{ property: "cost", op: ">", value: 900 }], say: "A wash can't cost over 900.", ask: ["office"] }],
  today: [{ kind: "wash", when: [{ property: "due", op: "empty" }], title: "{wash} has no day" }], reminders: [{ kind: "wash", before: 6, date: "due", says: "Wash it", to: ["owner", "sales", "office", "warehouse", "manager"] }], checks: [] };
const FILES = { "manifest.json": JSON.stringify(M), "index.html": "<main id=out></main>", "app.js": 'const { rows } = await hub.read({ kind: "wash" }); document.querySelector("#out").textContent = `${rows.length} washes, $1,250.00 last year`; hub.changed(() => {});' };

const store = newStore({ sharing: false }), app = await appOf({ built: store }), { server, url } = await listen(app, 0), base = url.replace(/\/$/, ""), ai = assistant(await app.connect(base)); await ai.start(); test.after(() => server.close());
const come = async (path) => { const cookie = (await fetch(`${base}${path}`)).headers.get("set-cookie").split(";")[0], ask = async (body) => { const r = await fetch(`${base}/api/owner`, body ? { method: "POST", headers: { "content-type": "application/json", cookie, origin: base, "sec-fetch-site": "same-origin" }, body: JSON.stringify(body) } : { headers: { cookie } }); return { status: r.status, data: await r.json() }; }; return { ask, made: (made) => ask({ made }) }; };
const owner = await come("/"), staff = Object.fromEntries(await Promise.all(GIVEN.map(async (r) => [r, await come(`/as/${r}`)])));
const wrote = await ai.use("software_write", { files: FILES, asked: "Keep when each truck is washed, for all of us." }), piece = /piece (p\d+)/.exec(wrote.says)?.[1];

test("one setting, and nothing but on, lets a piece be shared; without it every store is the owner's alone", async () => {
  for (const v of [undefined, "", "off", "true", "1", "ON", " on"]) assert.equal(isShared({ [SHARING]: v }), false, String(v)); assert.equal(isShared({ [SHARING]: "on" }), true);
  const db = { from: () => ({ select: () => ({ limit: async () => ({ error: null }) }) }) }, live = (more) => liveBuilt({ env: { [SETTING]: "on", ...more }, db, seen: new Map() });
  assert.equal(mayShare((await live({})).store), false); assert.equal(mayShare((await live({ [SHARING]: "on" })).store), true); assert.equal(mayShare(newStore()), true); assert.equal(mayShare({}), false, "one that doesn't say is closed");
});
test("their Claude is told the software is for the owner alone, what it wrote of anybody else counts for nothing, and it is a version all the same", async () => {
  assert.ok(piece, wrote.says); assert.match(wrote.says, /opens for the owner alone for now, so whoever else the manifest names is left out/); assert.doesNotMatch(wrote.says, /Closed by itself|may be money|everybody who opens it/);
  const { manifest } = await store.version(app.id, piece, 1); assert.deepEqual([manifest.open_to, manifest.changes[0].roles, manifest.adds[0].signs.seen.roles, manifest.rules[0].ask, manifest.reminders[0].to], [[], [], [], [], ["owner"]]);
  assert.deepEqual((await store.kept.version(app.id, piece, 1)).manifest.open_to, [], "nor is it kept, to come alive later");
  const guide = (await ai.use("build_guide")).says; assert.match(guide, /for the owner alone/); assert.doesNotMatch(guide, /open_to|"roles"|"warehouse"|"office"|"sales"|"manager"/);
});
test("nobody but the owner can open, read, list, run or be reminded by it, whatever its manifest or an older version says", async () => {
  // what an earlier day with sharing on left behind: the manifest as it was written, somebody let in, and a reminder that goes to all of them
  const real = store.kept, { files } = await real.version(app.id, piece, 1); await real.addVersion(app.id, { piece, was: 1, manifest: { ...M, not: [], looks: [] }, files, at: "2026-06-04T15:00:00Z" });
  assert.equal((await owner.made({ do: "on", piece, n: 2 })).status, 200); const p = await real.piece(app.id, piece), all = (await app.store.people?.(app.id)) ?? [], ids = GIVEN.map((r) => `staff-${r}`);
  const version = (await real.version(app.id, piece, 2)).manifest; await real.commit(app.id, { piece: { id: piece, rev: p.rev, set: { hide_money: [], let_in: ids.map((id, i) => ({ id, role: GIVEN[i], costs: true, prices: true, of: ["costs:item.last_cost_usd"], at: "2026-06-04T15:00:00Z" })), remind_to: {} } }, version: { piece, n: 2, set: { manifest: { ...version, open_to: EVERYBODY, changes: M.changes, reminders: version.reminders.map((r) => ({ ...r, to: ["owner", ...EVERYBODY] })) } } } });
  assert.equal((await owner.made({ do: "save", piece, n: 2, ops: [{ do: "add", kind: "wash", values: { wash: "Truck 4", due: "2026-06-20", cost: 40 } }] })).status, 200);
  assert.deepEqual((await real.version(app.id, piece, 2)).manifest.open_to, EVERYBODY, "it still stands there");
  for (const role of GIVEN) {
    const { ask, made } = staff[role]; assert.deepEqual((await made({ do: "list" })).data, { pieces: [] }, role); assert.deepEqual((await made({ do: "reminders" })).data, { reminders: { on: [], today: [] } }, role);
    for (const n of [undefined, 1, 2]) for (const body of [{ do: "open" }, { do: "open", draft: true }, { do: "open", as: "sales" }, { do: "read", asks: { kind: "wash" } }, { do: "read", asks: { kind: "item" } }, { do: "history", kind: "wash" }, { do: "save", ops: [{ do: "add", kind: "wash", values: { wash: "x" } }] }, { do: "undo", save: "s1" }, { do: "file", file: { rows: [] } }, { do: "today" }, { do: "done", rule: "x", key: "x" }, { do: "sheet", name: "x", sheets: [] }, { do: "sheet_keep" }, { do: "sheet_out", save: "s1" }, { do: "hand", name: "x", sheets: [] }, { do: "handed" }, { do: "look" }, { do: "report", report: {} }, { do: "failed", what: "error", said: "x" }, { do: "on" }, { do: "out" }, { do: "back" }, { do: "let", people: [`staff-${role}`] }, { do: "remind_to", to: {} }]) {
      const r = await made({ ...body, piece, ...(n ? { n } : {}) }); assert.ok([403, 404].includes(r.status), `${role} ${body.do} ${n}: ${r.status}`); assert.doesNotMatch(JSON.stringify(r.data), /Truck|wash/i, `${role} ${body.do}`);
    }
    // the app itself has no word of it, on the first screen or at its address
    const first = (await ask()).data; assert.equal(first.made, undefined, role); assert.doesNotMatch(JSON.stringify(first), /Truck washes|data-made|piece=/, role);
    const at = await ask({ business: { at: `#business?piece=${piece}` } }); assert.doesNotMatch(JSON.stringify(at.data), /data-made|Truck washes/, role);
  }
  // no alert is written for any of them and none written before goes out
  const people = GIVEN.map((role) => ({ id: `staff-${role}`, role, name: role, email: `${role}@invented.example`, user_id: `staff-${role}`, sees_costs: true, sees_prices: true })), out = [], setup = { rows: { ...(await app.store.input(app.id, "setup"))?.rows, time_zone: "UTC" } }, held = { people: async () => people, input: async () => setup, emitOnce: async (e) => { out.push(e.body.to); return true; } }, now = new Date("2026-06-14T07:30:00Z");
  const told = await reminderPushes({ store: held, built: { store }, now }); assert.deepEqual(told.failed, []); assert.deepEqual(out, ["owner"]);
  for (const to of ids) assert.ok((await reminderWords({ store: held, built: { store }, event: { client_id: app.id, body: { to, day: "2026-06-14" } }, now })).drop, to); assert.equal((await reminderWords({ store: held, built: { store }, event: { client_id: app.id, body: { to: "owner", day: "2026-06-14" } }, now })).drop, undefined);
});
test("the owner reads nothing about staff, hidden prices or who may read what, before it goes on or after", async () => {
  const next = await ai.use("software_write", { piece, edits: [{ file: "app.js", old: "last year", new: "this year" }] }); assert.ok(next.ok, next.says);
  for (const draft of [true, false]) {
    const { status, data } = await owner.made({ do: "open", piece, ...(draft ? { draft } : {}) }); assert.equal(status, 200); assert.equal(data.alone, true); assert.deepEqual(data.said.open, ["You"]); assert.equal(data.said.typed ?? null, null); assert.deepEqual([data.said.figures, data.said.ask, data.said.money, data.said.staff], [[], [], [], null]); assert.equal(data.said.beside, undefined); assert.equal(data.said.cash, undefined);
    assert.deepEqual([data.said.shut.people ?? [], data.said.shut.staff, data.said.shut.closes, data.team.people, data.team.roles, data.roles], [[], [], [], [], [], []]); assert.doesNotMatch(JSON.stringify({ ...data, files: null }), /Manager|Sales\b|Office|Warehouse/);
  }
  const n = (await store.piece(app.id, piece)).draft, on = await owner.made({ do: "on", piece, n }); assert.equal(on.status, 200, JSON.stringify(on.data)); assert.equal(on.data.said, "Truck washes is on.", "no question stands in the way, money in its code or not");
  const today = await remindersToday({ built: { store }, clientId: app.id, setup: (await app.store.input(app.id, "setup")).rows, now: new Date("2026-06-14T07:30:00Z"), who: { id: "owner", seat: { role: "owner", costs: true, prices: true, full: true } }, people: [] }); assert.equal(today.today.length, 1); assert.doesNotMatch(JSON.stringify(today), /Nobody hears|Choose who/);
});
test("who may see the money in it is left unanswered and nobody stays let in, so sharing turned on later asks about all of it", async () => {
  const p = await store.kept.piece(app.id, piece); assert.equal(p.hide_money ?? null, null); assert.deepEqual(p.let_in ?? [], []);
  assert.deepEqual((await store.kept.version(app.id, piece, p.on)).manifest.open_to, [], "a version written meanwhile opens to nobody");
});
test("whatever stands in a manifest, broken or not, nobody but the owner is left in it", () => {
  for (const m of [null, 7, [], {}, { open_to: "sales" }, { changes: 3, adds: [null, { signs: [] }, { signs: { a: null } }], rules: [null], reminders: "x" }]) assert.doesNotThrow(() => aloneIn(m)); assert.deepEqual(aloneIn({ open_to: "sales" }), { open_to: [] });
  assert.deepEqual(aloneFiles({ "manifest.json": "{" }), { files: { "manifest.json": "{" }, said: false }); assert.equal(aloneFiles({ "manifest.json": JSON.stringify({ name: "x", open_to: [], reminders: [{ to: ["owner"] }] }) }).said, false);
  assert.equal(ownerOnly(newStore()).open().sharing, false, "another server on it is no way round");
});
