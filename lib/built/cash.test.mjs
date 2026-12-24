// Money in a column of the owner's sheet that nothing in the software calls money (docs/build/BUILDER.md, section 9): said, asked about, and hidden until
// the owner answers, from whoever may not see costs and prices.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { newStore } from "../../scripts/trial/built_stores.mjs";
import { seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { checkedNow, madeDoor, writeVersion } from "./door.js";
import { keptBy, mapFor } from "./kept.js";
import { filesFor } from "./sample.mjs";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z"), shared = keptBy();
const load = () => mapFor(shared, { store: { stamp: async () => "1" }, clientId: "trial", now: NOW, read: async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup }) });
const who = (role, name) => ({ seat: seatOf({ role }), me: { id: role, name } }), OWNER = who("owner", "Marcus"), SAM = who("warehouse", "Sam"), text = (means, more = {}) => ({ type: "text", means, ...more });
const YARD = (more = {}) => ({ name: "Yard", does: "What stands in the yard.", open_to: ["warehouse"], checks: [], changes: [{ kind: "load", may: ["add", "edit", "remove"], roles: ["warehouse"] }],
  adds: [{ id: "load", name: "Load", plural: "Loads", means: "one load on the yard", key: "tag", properties: { tag: text("its tag"), bay: text("where it stands"), terms: text("how it goes out"), pallets: { type: "number", unit: "pallets", means: "how many pallets" }, leaves: { type: "date", means: "the day it leaves" } }, sheet: { tag: "Tag", bay: "Bay", terms: "Terms", pallets: "Pallets", leaves: "Leaves" } }], ...more });
const SHEET = "Tag,Bay,Terms,Pallets,Leaves\nL1,North 4,$61.25 a pallet,12,2026-06-09\nL2,South 2,prepaid,8,after the $940 deposit\n", PLAIN = "Tag,Bay,Terms,Pallets,Leaves\nL1,North 4,net 30,12,2026-06-09\nL2,Dock 12,2 stops 555-0142,8,week 24\n";
async function world({ people = [{ id: "warehouse", name: "Sam", role: "warehouse", sees_costs: false, sees_prices: false }] } = {}) {
  const store = newStore(), ask = (p, body) => madeDoor({ built: { store }, clientId: "trial", ...p, at: NOW, load, people: async () => people, body }), good = async (p, body) => { const r = await ask(p, body); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const write = async (m, piece = null) => { const f = filesFor(m), c = await checkedNow(store, "trial", piece, f, (await load()).map); assert.deepEqual(c.say ?? [], []); const r = await writeVersion(store, "trial", { piece, was: piece ? (await store.piece("trial", piece)).latest : null, manifest: c.manifest, files: f, said: "", at: NOW.toISOString() }); return { piece: r.piece.id, n: r.version.n, notes: c.notes }; };
  const bring = async (p, v, csv, more = {}, marks = null) => { const S = { name: "yard.csv", sheets: [{ name: "", text: csv, ...(marks ? { marks } : {}) }], ...more }, l = (await good(p, { do: "sheet", piece: v.piece, n: v.n, ...S })).look; await good(p, { do: "sheet_keep", piece: v.piece, n: v.n, ...S, seal: l.seal }); return l; };
  const all = async (p, v, more = {}) => { const at = { piece: v.piece, n: v.n, ...more }; return JSON.stringify([await good(p, { do: "read", ...at, asks: [{ kind: "load" }, { kind: "load", group: { by: "bay", count: true } }] }), await good(p, { do: "history", ...at, kind: "load" }), await good(p, { do: "sheet_words", ...at })]); };
  return { store, ask, good, write, bring, all, open: (p, v, more = {}) => good(p, { do: "open", piece: v.piece, ...more }) };
}
const MONEY = /61\.25|940/;

test("money a sheet brings into a draft is said with who could read it, asked about at Turn it on, and kept from them unless the owner says it is none", async () => {
  const w = await world(), v = await w.write(YARD()), l = await w.bring(OWNER, v, SHEET); assert.deepEqual(l.cash.map((x) => [x.id, x.eg, x.line, x.n]), [["load.terms", "$61.25 a pallet", 2, 1], ["load.leaves/words", "after the $940 deposit", 3, 1]]); assert.deepEqual(l.could, ["Sam"]);
  const { said } = await w.open(OWNER, v, { draft: true }); assert.deepEqual(said.ask.map((x) => [x.id, x.eg, x.money, x.could]), [["load.terms", "$61.25 a pallet", true, ["Sam"]], ["load.leaves/words", "after the $940 deposit", true, ["Sam"]]]); assert.deepEqual(said.typed.ids, ["load.terms"]);
  assert.doesNotMatch(await w.all(OWNER, v, { as: "warehouse" }), MONEY); assert.match(await w.all(OWNER, v), MONEY);
  await w.good(OWNER, { do: "on", piece: v.piece, n: v.n, keep: true, hide_money: ["warehouse"], let: [{ id: "warehouse", of: ["role:warehouse:load.terms"] }] }); assert.doesNotMatch(await w.all(SAM, v), MONEY); assert.match(await w.all(SAM, v), /North 4/); assert.match(await w.all(OWNER, v), MONEY);
  // and in the next version, without being asked again as if it were new
  const two = await w.write(YARD({ does: "What stands there." }), v.piece); assert.match(two.notes.join(" "), /brought money into load\.terms/); assert.doesNotMatch(await w.all(OWNER, two, { as: "warehouse" }), MONEY);
});
test("what the owner says is no money is seen by everybody it is open to, and stays that in the next version", async () => {
  const w = await world(), v = await w.write(YARD()); await w.bring(OWNER, v, SHEET); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n, keep: true, plain: ["load.terms", "load.leaves/words"] }); const seen = await w.all(SAM, v); assert.match(seen, /61\.25/); assert.match(seen, /940/);
  const two = await w.write(YARD({ does: "What stands there." }), v.piece), { said } = await w.open(OWNER, two, { draft: true }); assert.deepEqual(said.ask.map((x) => x.money), [false, false]); assert.match(await w.all(OWNER, two, { as: "warehouse" }), /61\.25/); assert.doesNotMatch(two.notes.join(" "), /brought money|figure of money/);
  assert.equal((await w.ask(OWNER, { do: "on", piece: two.piece, n: two.n, plain: ["load.bay"] })).status, 422);
});
test("on one that is on, whoever brings the sheet, it is hidden until the owner answers, and nothing else closes", async () => {
  const w = await world(), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); const l = await w.bring(SAM, v, SHEET); assert.ok(l.cash.every((x) => x.staff)); assert.deepEqual(l.could, []);
  const seen = await w.all(SAM, v); assert.doesNotMatch(seen, MONEY); assert.match(seen, /North 4/); const { said } = await w.open(OWNER, v); assert.deepEqual(said.cash.map((x) => [x.id, x.eg, x.could]), [["load.terms", "$61.25 a pallet", ["Sam"]], ["load.leaves/words", "after the $940 deposit", ["Sam"]]]);
  assert.equal((await w.ask(SAM, { do: "cash", piece: v.piece, answers: { "load.terms": "show" } })).status, 403); assert.equal((await w.open(SAM, v)).said, undefined);
  await w.good(OWNER, { do: "cash", piece: v.piece, answers: { "load.terms": "show", "load.leaves/words": "hide" } }); const after = await w.all(SAM, v); assert.match(after, /61\.25/); assert.doesNotMatch(after, /940/); assert.equal((await w.open(OWNER, v)).said.cash, undefined);
  assert.equal((await w.ask(OWNER, { do: "cash", piece: v.piece, answers: { "load.terms": "hide" } })).status, 409);
});
test("the owner's own sheet on one that is on has its tick there: hidden unless they untick it", async () => {
  for (const show of [false, true]) { const w = await world(), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); const l = await w.bring(OWNER, v, SHEET, show ? { cash: { "load.terms": "show" } } : {}); assert.deepEqual(l.cash.map((x) => x.hide), [!show, true]); const seen = await w.all(SAM, v); assert.equal(/61\.25/.test(seen), show); assert.doesNotMatch(seen, /940/); assert.equal((await w.open(OWNER, v)).said.cash, undefined); }
});
test("a number the spreadsheet shows as money is money with no sign beside it, in a count and in words", async () => {
  const w = await world(), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n });
  const l = await w.bring(SAM, v, "Tag,Bay,Terms,Pallets,Leaves\nL1,North 4,3377.21,4417.33,2026-06-09\nL2,South 2,prepaid,8,2026-06-10\n", {}, { money_cells: [[2, 2], [2, 3]] }); assert.deepEqual(l.cash.map((x) => [x.p, x.shown]), [["terms", true], ["pallets", true]]);
  const seen = await w.all(SAM, v); assert.doesNotMatch(seen, /3377|4417/); assert.match(seen, /North 4/); assert.match(await w.all(OWNER, v), /4417\.33/);
});
test("counts, days, terms, telephone numbers and places are no money, and nobody is asked", async () => {
  const w = await world(), v = await w.write(YARD()), l = await w.bring(OWNER, v, PLAIN); assert.deepEqual(l.cash, []); const { said } = await w.open(OWNER, v, { draft: true }); assert.deepEqual([said.ask, said.typed], [[], null]); assert.match(await w.all(OWNER, v, { as: "warehouse" }), /net 30/);
});
test("money in the name each one goes by can't be hidden, so it is said", async () => {
  const w = await world(), v = await w.write(YARD()), l = await w.bring(OWNER, v, "Tag,Bay\nOak $450,North 4\nElm,South 2\n"); assert.deepEqual(l.cash, []); assert.match(l.notes.join(" "), /what each load goes by, and it has money in it: "Oak \$450"/);
});
