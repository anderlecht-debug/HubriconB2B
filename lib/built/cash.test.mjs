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
import { notedOf, noteIn, noteOf } from "./manifest.js";
import { filesFor } from "./sample.mjs";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z"), shared = keptBy();
const load = () => mapFor(shared, { store: { stamp: async () => "1" }, clientId: "trial", now: NOW, read: async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup }) });
const who = (role, name) => ({ seat: seatOf({ role }), me: { id: role, name } }), OWNER = who("owner", "Marcus"), SAM = who("warehouse", "Sam"), text = (means, more = {}) => ({ type: "text", means, ...more });
const YARD = (more = {}) => ({ name: "Yard", does: "What stands in the yard.", open_to: ["warehouse"], checks: [], changes: [{ kind: "load", may: ["add", "edit", "remove"], roles: ["warehouse"] }],
  adds: [{ id: "load", name: "Load", plural: "Loads", means: "one load on the yard", key: "tag", properties: { tag: text("its tag"), bay: text("where it stands"), terms: text("how it goes out"), pallets: { type: "number", unit: "pallets", means: "how many pallets" }, leaves: { type: "date", means: "the day it leaves" } }, sheet: { tag: "Tag", bay: "Bay", terms: "Terms", pallets: "Pallets", leaves: "Leaves" } }], ...more });
const SHEET = "Tag,Bay,Terms,Pallets,Leaves\nL1,North 4,$61.25 a pallet,12,2026-06-09\nL2,South 2,prepaid,8,after the $940 deposit\n", PLAIN = "Tag,Bay,Terms,Pallets,Leaves\nL1,North 4,net 30,12,2026-06-09\nL2,Dock 12,2 stops 555-0142,8,week 24\n";
async function world({ people = [{ id: "warehouse", name: "Sam", role: "warehouse", sees_costs: false, sees_prices: false }] } = {}) {
  // each press is a little later than the one before, as they are
  let clock = NOW.getTime(); const store = newStore(), ask = (p, body) => madeDoor({ built: { store }, clientId: "trial", ...p, at: new Date(clock += 1000), load, people: async () => people, body }), good = async (p, body) => { const r = await ask(p, body); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const write = async (m, piece = null) => { const f = filesFor(m), c = await checkedNow(store, "trial", piece, f, (await load()).map); assert.deepEqual(c.say ?? [], []); const r = await writeVersion(store, "trial", { piece, was: piece ? (await store.piece("trial", piece)).latest : null, manifest: c.manifest, files: f, said: "", at: NOW.toISOString() }); return { piece: r.piece.id, n: r.version.n, notes: c.notes }; };
  const bring = async (p, v, csv, more = {}, marks = null) => { const S = { name: "yard.csv", sheets: [{ name: "", text: csv, ...(marks ? { marks } : {}) }], ...more }, l = (await good(p, { do: "sheet", piece: v.piece, n: v.n, ...S })).look; await good(p, { do: "sheet_keep", piece: v.piece, n: v.n, ...S, seal: l.seal }); return l; };
  // all: every word somebody is given, but for the random ids, whose digits can happen to be a figure looked for here
  const all = async (p, v, more = {}) => { const at = { piece: v.piece, n: v.n, ...more }; return JSON.stringify([await good(p, { do: "read", ...at, asks: [{ kind: "load" }, { kind: "load", group: { by: "bay", count: true } }] }), await good(p, { do: "history", ...at, kind: "load" }), await good(p, { do: "sheet_words", ...at })]).replace(/\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/g, "its id"); };
  return { store, ask, good, write, bring, all, open: (p, v, more = {}) => good(p, { do: "open", piece: v.piece, ...more }),
    /** Hidden money closes the piece to who may not see it: its code, run by somebody who does, could copy it. The owner opens it to them by name, with that left out. */
    lets: async (v) => { const shut = (await good(OWNER, { do: "open", piece: v.piece })).said.shut.people.filter((p) => !p.open); for (const p of shut) assert.equal((await ask(SAM, { do: "open", piece: v.piece })).status, 403); if (shut.length) await good(OWNER, { do: "let", piece: v.piece, people: shut.map((p) => ({ id: p.id, of: p.of })) }); return shut.length; } };
}
const MONEY = /61\.25|940/;

test("money a sheet brings into a draft is said with who could read it, asked about at Turn it on, and kept from them unless the owner says it is none", async () => {
  const w = await world(), v = await w.write(YARD()), l = await w.bring(OWNER, v, SHEET); assert.deepEqual(l.cash.map((x) => [x.id, x.eg, x.line, x.n]), [["load.terms/boxes", "$61.25 a pallet", 2, 1], ["load.leaves/words", "after the $940 deposit", 3, 1]]); assert.deepEqual(l.could, ["Sam"]);
  const { said } = await w.open(OWNER, v, { draft: true }); assert.deepEqual(said.ask.map((x) => [x.id, x.eg, x.money, x.could]), [["load.terms/boxes", "$61.25 a pallet", true, ["Sam"]], ["load.leaves/words", "after the $940 deposit", true, ["Sam"]]]); assert.equal(said.typed, null);
  assert.doesNotMatch(await w.all(OWNER, v, { as: "warehouse" }), MONEY); assert.match(await w.all(OWNER, v), MONEY);
  await w.good(OWNER, { do: "on", piece: v.piece, n: v.n, keep: true, plain: [] }); assert.doesNotMatch(await w.all(SAM, v), MONEY); assert.match(await w.all(SAM, v), /North 4.*prepaid|prepaid.*North 4/); assert.match(await w.all(OWNER, v), MONEY);
  // and in the next version, without being asked again as if it were new
  const two = await w.write(YARD({ does: "What stands there." }), v.piece); assert.match(two.notes.join(" "), /brought money into some boxes of load\.terms/); assert.doesNotMatch(await w.all(OWNER, two, { as: "warehouse" }), MONEY);
});
test("what the owner says is no money is seen by everybody it is open to, and stays that in the next version", async () => {
  const w = await world(), v = await w.write(YARD()); await w.bring(OWNER, v, SHEET); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n, keep: true, plain: ["load.terms/boxes", "load.leaves/words"] }); const seen = await w.all(SAM, v); assert.match(seen, /61\.25/); assert.match(seen, /940/);
  const two = await w.write(YARD({ does: "What stands there." }), v.piece), { said } = await w.open(OWNER, two, { draft: true }); assert.deepEqual(said.ask.map((x) => x.money), [false, false]); assert.match(await w.all(OWNER, two, { as: "warehouse" }), /61\.25/); assert.doesNotMatch(two.notes.join(" "), /brought money|figure of money/);
  assert.equal((await w.ask(OWNER, { do: "on", piece: two.piece, n: two.n, plain: ["load.bay"] })).status, 422);
});
test("on one that is on, whoever brings the sheet, it is hidden until the owner answers, and nothing else closes", async () => {
  const w = await world(), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); const l = await w.bring(SAM, v, SHEET); assert.ok(l.cash.every((x) => x.staff)); assert.deepEqual(l.could, []);
  const seen = await w.all(SAM, v); assert.doesNotMatch(seen, MONEY); assert.match(seen, /North 4/); const { said } = await w.open(OWNER, v); assert.deepEqual(said.cash.map((x) => [x.id, x.eg, x.could]), [["load.terms/boxes", "$61.25 a pallet", ["Sam"]], ["load.leaves/words", "after the $940 deposit", ["Sam"]]]);
  assert.equal((await w.ask(SAM, { do: "cash", piece: v.piece, answers: { "load.terms/boxes": "show" } })).status, 403); assert.equal((await w.open(SAM, v)).said, undefined);
  await w.good(OWNER, { do: "cash", piece: v.piece, answers: { "load.terms/boxes": "show", "load.leaves/words": "hide" } }); const after = await w.all(SAM, v); assert.match(after, /61\.25/); assert.doesNotMatch(after, /940/); assert.deepEqual((await w.open(OWNER, v)).said.cash.map((x) => [x.id, x.state, x.from]), [["load.terms/boxes", "shown", []], ["load.leaves/words", "hidden", ["Sam"]]]);
  assert.equal((await w.ask(OWNER, { do: "cash", piece: v.piece, answers: { "load.bay": "hide" } })).status, 409);
});
test("the owner's own sheet on one that is on has its tick there: hidden unless they untick it", async () => {
  for (const show of [false, true]) { const w = await world(), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); const l = await w.bring(OWNER, v, SHEET, show ? { cash: { "load.terms/boxes": "show" } } : {}); assert.deepEqual(l.cash.map((x) => x.hide), [!show, true]); const seen = await w.all(SAM, v); assert.equal(/61\.25/.test(seen), show); assert.doesNotMatch(seen, /940/); assert.deepEqual((await w.open(OWNER, v)).said.cash.map((x) => x.state), [show ? "shown" : "hidden", "hidden"]); }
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

// ── the heading says it ──
const HEADS = [["Unit cost", "7319.42", "81"], ["Price", "7319.42 net", "call"], ["Quote ($)", "45", "60"], ["Amount USD", "45", "7319"], ["Sell price each", "7319.42", "12"], ["What we pay a day", "7319", "450"], ["Shop rate", "95", "110"]];
test("bare figures under a heading that says money are money, in a count and in words, and the whole column is hidden from who may not see it", async () => {
  for (const [head, a, b] of HEADS) for (const to of ["Pallets", "Terms"]) {
    const w = await world(), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); const p = to.toLowerCase(), S = { picks: { tag: 0, bay: 1, [p]: 2 } };
    const l = await w.bring(SAM, v, `Tag,Bay,${head}\nL1,North 4,${a}\nL2,South 2,${b}\n`, S); assert.deepEqual(l.cash.map((x) => [x.id, x.col]), [[`load.${p}`, true]], `${head} into ${to}`); assert.equal(await w.lets(v), 1, "closed to Sam until the owner opens it");
    const seen = await w.all(SAM, v), rows = (await w.good(SAM, { do: "read", piece: v.piece, n: v.n, asks: [{ kind: "load" }] })).read[0].rows; assert.match(seen, /North 4/); assert.doesNotMatch(seen, new RegExp(`"(?:${p})":"?(?:${a}|${b})`), head); assert.doesNotMatch(seen, /7319/); assert.ok(rows.every((r) => r[p] == null));
    const { said } = await w.open(OWNER, v); assert.deepEqual(said.cash.map((x) => [x.id, x.state, x.from]), [[`load.${p}`, "open", ["Sam"]]]);
  }
});
test("a bare price is seen by nobody who may not see it, brought into a draft or one that is on, placed by its name or by hand, in the first sheet or the next after the first was shown", async () => {
  for (const [head] of HEADS) for (const p of ["pallets", "terms"]) for (const draft of [false, true]) for (const hand of [false, true]) {
    const way = `${head} into ${p}, ${draft ? "draft" : "on"}, ${hand ? "by hand" : "by name"}`, w = await world(), base = YARD(), v = await w.write(YARD({ adds: [{ ...base.adds[0], sheet: { tag: "Tag", bay: "Bay", ...(hand ? {} : { [p]: head }) } }] })), S = hand ? { picks: { tag: 0, bay: 1, [p]: 2 } } : {}, on = async () => { const { said } = await w.open(OWNER, v, { draft: true }); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n, keep: true, plain: [], ...(said.typed ? { hide_money: ["warehouse"], let: said.shut.staff.filter((x) => !x.open).map((x) => ({ id: x.id, of: said.typed.ids.map((id) => `role:${x.role}:${id}`) })) } : {}) }); };   // as the screen sends it, with the ticks it starts with
    const rows = async (as) => (as === SAM && (await w.lets(v)), Object.fromEntries((await w.good(as, { do: "read", piece: v.piece, n: v.n, asks: [{ kind: "load" }] })).read[0].rows.map((r) => [r.tag, r[p]]))), sheet = (a, b, x, y) => `Tag,Bay,${head}\n${a},North 4,${x}\n${b},South 2,${y}\n`;
    if (!draft) await on(); await w.bring(draft ? OWNER : SAM, v, sheet("L1", "L2", 45, 60), { ...S, name: "one.csv" }); if (draft) await on();
    assert.deepEqual(await rows(SAM), { L1: null, L2: null }, way); assert.deepEqual(Object.values(await rows(OWNER)).map(Number), [45, 60], way);
    const ids = (await w.open(OWNER, v)).said.cash.map((x) => x.id); assert.ok(ids.length, way); await w.good(OWNER, { do: "cash", piece: v.piece, answers: Object.fromEntries(ids.map((id) => [id, "show"])) }); assert.deepEqual(Object.values(await rows(SAM)).map(Number), [45, 60], way);
    await w.bring(SAM, v, sheet("L3", "L4", 52, 71), { ...S, name: "two.csv" }); const now = await rows(SAM); assert.deepEqual([Number(now.L1), Number(now.L2), now.L3, now.L4], [45, 60, null, null], `${way}, second sheet`); assert.ok((await w.open(OWNER, v)).said.cash.some((x) => x.state === "open"), `${way}, asked again`);
  }
});
test("a heading found lower down, down the side, under the headings or over a price list counts too", async () => {
  const SHEETS = [["Yard price sheet for June\n\nTag,Bay,Unit cost\nL1,North 4,7319.42\nL2,South 2,7319\n", { tag: 0, bay: 1, terms: 2 }], ["Tag,L1,L2,L3\nBay,North 4,South 2,South 3\nUnit cost,7319.42,7319,7319.10\n", { tag: 0, bay: 1, terms: 2 }], ["Tag,Bay,Each\n,,$\nL1,North 4,7319\nL2,South 2,7319\n", { tag: 0, bay: 1, terms: 2 }]];
  for (const [csv, picks] of SHEETS) for (const own of [false, true]) { const w = await world(), v = await w.write(YARD({ adds: [{ ...YARD().adds[0], sheet: { tag: "Tag", bay: "Bay", terms: csv.includes("Each") ? "Each" : "Unit cost" } }] })); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); const l = await w.bring(SAM, v, csv, own ? { picks } : {}); assert.ok(l.count >= 2 || l.add.length >= 2, csv); assert.deepEqual(l.cash.map((x) => [x.id, x.col]), [["load.terms", true]], csv); await w.lets(v); assert.doesNotMatch(await w.all(SAM, v), /7319/); }
  const GRID = "Price list 2026\n\nSize,Oak,Elm,Ash\n2x4,4.25,3.10,5.60\n2x6,6.75,4.90,7.20\n1x8,3.75,2.90,4.20\n", K = { id: "load", name: "Price", plural: "Prices", means: "what one size of one wood is", key: "tag", properties: { tag: text("its tag"), bay: text("the size"), terms: text("the wood"), note: text("what the box says") }, sheet: { bay: "Size", terms: "The heading across the top", note: "What each box holds" } };
  const w = await world(), v = await w.write(YARD({ adds: [K] })); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); const l = await w.bring(SAM, v, GRID); assert.deepEqual([l.add.length, l.cash.map((x) => [x.id, x.col])], [9, [["load.note", true]]]); await w.lets(v); assert.doesNotMatch(await w.all(SAM, v), /4\.25|7\.20/);
});
test("a heading with a word like a price's in it, over anything else, asks nothing and hides nothing", async () => {
  for (const [head, a, b] of [["Quote no", "1042", "1043"], ["Quoted by", "Lou 2", "Dana"], ["Scrap rate", "2.50", "3.75"], ["Paid", "yes", "6/12/2026"], ["Cost center", "410", "420"], ["Hours billed", "7.50", "8.25"], ["Total weight", "12.50", "9.75"], ["Euro pallets", "4", "6"]]) { const w = await world(), v = await w.write(YARD()), l = await w.bring(OWNER, v, `Tag,Bay,${head}\nL1,North 4,${a}\nL2,South 2,${b}\n`, { picks: { tag: 0, bay: 1, terms: 2 } }); assert.deepEqual(l.cash, [], head); assert.match(await w.all(OWNER, v, { as: "warehouse" }), new RegExp(a.replace(/\//g, ".")), head); }
});

test("a heading that may be money or a count, over figures to the cent, hides those figures and none that stood there", async () => {
  const w = await world(), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); await w.good(SAM, { do: "save", piece: v.piece, n: v.n, ops: [{ do: "add", kind: "load", values: { tag: "OLD", pallets: 5 } }] });
  const l = await w.bring(SAM, v, "Tag,Bay,Amount\nL1,North 4,7319.42\nL2,South 2,412.80\n", { picks: { tag: 0, bay: 1, pallets: 2 } }); assert.deepEqual(l.cash.map((x) => [x.id, x.n]), [["load.pallets/boxes", 2]]); const seen = await w.all(SAM, v); assert.match(seen, /"pallets":5/); assert.doesNotMatch(seen, /7319|412/);
});

// ── only some boxes say it ──
const NOTES = "Tag,Bay,Terms,Pallets\nL1,North 4,12 cad drawings,4\nL2,South 2,Rack 5,8\nL3,South 3,$73.19 agreed with Lou,6\nL4,South 4,2 EUR pallets,2\n";
test("one box with a price in it hides that box, and the rest of the column is read and written as before", async () => {
  const w = await world(), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); const l = await w.bring(OWNER, v, NOTES); assert.deepEqual(l.cash.map((x) => [x.id, x.n, x.eg]), [["load.terms/boxes", 1, "$73.19 agreed with Lou"]]);
  const at = { piece: v.piece, n: v.n }, rows = async (p) => Object.fromEntries((await w.good(p, { do: "read", ...at, asks: [{ kind: "load" }] })).read[0].rows.map((r) => [r.tag, r])), by = await rows(SAM); assert.deepEqual(["L1", "L2", "L3", "L4"].map((t) => by[t].terms), ["12 cad drawings", "Rack 5", null, "2 EUR pallets"]); assert.deepEqual(by.L3["hidden here"], ["terms"]); assert.doesNotMatch(await w.all(SAM, v), /73\.19/);
  // staff go on writing notes, on a new one, over an ordinary one, and on the one whose note they can't see
  const save = (p, ops) => w.ask(p, { do: "save", ...at, ops }); assert.equal((await save(SAM, [{ do: "add", kind: "load", values: { tag: "L5", terms: "call first" } }, { do: "edit", kind: "load", key: by.L2.key, values: { terms: "Rack 6" }, was: { terms: "Rack 5" } }, { do: "edit", kind: "load", key: by.L3.key, values: { bay: "North 9", terms: null }, was: { bay: "South 3", terms: null } }])).status, 200);
  const now = await rows(OWNER); assert.deepEqual([now.L2.terms, now.L3.bay, now.L3.terms, now.L5.terms], ["Rack 6", "North 9", "$73.19 agreed with Lou", "call first"]); const no = await save(SAM, [{ do: "edit", kind: "load", key: by.L3.key, values: { terms: "mine" }, was: { terms: null } }]); assert.notEqual(no.status, 200); assert.match(JSON.stringify(no.body), /Your role doesn't see that value/); assert.equal((await rows(OWNER)).L3.terms, "$73.19 agreed with Lou");
  // a price written over the price is one; words written over it are words
  await w.good(OWNER, { do: "save", ...at, ops: [{ do: "edit", kind: "load", key: by.L3.key, values: { terms: "81.40" }, was: { terms: "$73.19 agreed with Lou" } }] }); assert.equal((await rows(SAM)).L3.terms, null); assert.doesNotMatch(await w.all(SAM, v), /81\.40|73\.19/);
  await w.good(OWNER, { do: "save", ...at, ops: [{ do: "edit", kind: "load", key: by.L3.key, values: { terms: "ask Lou" }, was: { terms: "81.40" } }] }); assert.equal((await rows(SAM)).L3.terms, null); assert.doesNotMatch(await w.all(SAM, v), /81\.40|73\.19/);
});

// ── the answer can be changed, and speaks of the sheet it was given for ──
test("what the owner says can be changed either way at any time, and by nobody else", async () => {
  for (const col of [false, true]) { const w = await world(), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); await w.bring(SAM, v, col ? "Tag,Bay,Price\nL1,North 4,61.25\n" : "Tag,Bay,Terms\nL1,North 4,$61.25\n", { picks: { tag: 0, bay: 1, terms: 2 } });
    const id = col ? "load.terms" : "load.terms/boxes", say = (a) => w.good(OWNER, { do: "cash", piece: v.piece, answers: { [id]: a } }), stands = async () => { await w.lets(v); const x = (await w.open(OWNER, v)).said.cash[0]; return [x.id, x.state, x.from, /61\.25/.test(await w.all(SAM, v))]; };
    assert.deepEqual(await stands(), [id, "open", ["Sam"], false]); await say("hide"); assert.deepEqual(await stands(), [id, "hidden", ["Sam"], false]); await say("show"); assert.deepEqual(await stands(), [id, "shown", [], true]); await say("hide"); assert.deepEqual(await stands(), [id, "hidden", ["Sam"], false]); await say("show"); assert.deepEqual(await stands(), [id, "shown", [], true]);
    assert.equal((await w.ask(SAM, { do: "cash", piece: v.piece, answers: { [id]: "hide" } })).status, 403); }
});
test("a new sheet that brings money asks again, whatever was said of the one before, and leaves what was said of that", async () => {
  for (const col of [false, true]) { const w = await world(), v = await w.write(YARD()), csv = (t, x) => `Tag,Bay,${col ? "Price" : "Terms"}\n${t},North 4,${col ? "" : "$"}${x}\n`, S = { picks: { tag: 0, bay: 1, terms: 2 } }; await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); await w.bring(SAM, v, csv("L1", "61.25"), { ...S, name: "one.csv" }); await w.good(OWNER, { do: "cash", piece: v.piece, answers: { [col ? "load.terms" : "load.terms/boxes"]: "show" } });
    const l = await w.bring(SAM, v, csv("L2", "9417.33"), { ...S, name: "two.csv" }); assert.deepEqual(l.cash.map((x) => x.id), ["load.terms/boxes"]); const seen = await w.all(SAM, v); assert.match(seen, /61\.25/); assert.doesNotMatch(seen, /9417/); assert.deepEqual((await w.open(OWNER, v)).said.cash.map((x) => [x.id, x.state]), [...(col ? [["load.terms", "shown"]] : []), ["load.terms/boxes", "open"]]);
    await w.good(OWNER, { do: "cash", piece: v.piece, answers: { "load.terms/boxes": "hide" } }); const after = await w.all(SAM, v); assert.match(after, /61\.25/); assert.doesNotMatch(after, /9417/); await w.good(OWNER, { do: "cash", piece: v.piece, answers: { "load.terms/boxes": "show" } }); assert.match(await w.all(SAM, v), /9417/);
    // the same sheet again brings nothing new, and asks nothing
    assert.deepEqual((await w.good(SAM, { do: "sheet", piece: v.piece, n: v.n, ...S, name: "two.csv", sheets: [{ name: "", text: csv("L2", "9417.33") }] })).look.cash, []); }
});
test("what is hidden stays hidden through the next version and back to the one before", async () => {
  const w = await world(), v = await w.write(YARD()); await w.bring(OWNER, v, NOTES); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n, keep: true, plain: ["load.terms/boxes"] }); assert.match(await w.all(SAM, v), /73\.19/);
  const two = await w.write(YARD({ does: "What stands there." }), v.piece); await w.good(OWNER, { do: "on", piece: v.piece, n: two.n, plain: ["load.terms/boxes"] }); await w.good(OWNER, { do: "cash", piece: v.piece, answers: { "load.terms/boxes": "hide" } }); assert.doesNotMatch(await w.all(SAM, two), /73\.19/);
  await w.good(OWNER, { do: "back", piece: v.piece, n: v.n, now: two.n }); const seen = await w.all(SAM, v); assert.doesNotMatch(seen, /73\.19/); assert.match(seen, /12 cad drawings/); assert.deepEqual((await w.open(OWNER, v)).said.cash.map((x) => x.state), ["hidden"]);
  // shown to everybody, and the tick put back at Turn it on: hidden again
  { const w = await world(), v = await w.write(YARD()); await w.bring(OWNER, v, NOTES); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n, keep: true, plain: ["load.terms/boxes"] }); const next = await w.write(YARD({ does: "What stands there." }), v.piece); assert.deepEqual((await w.open(OWNER, next, { draft: true })).said.ask.map((x) => x.money), [false]); await w.good(OWNER, { do: "on", piece: v.piece, n: next.n, plain: [] }); assert.doesNotMatch(await w.all(SAM, next), /73\.19/); }
  // and a third asks with the tick as they left it
  const three = await w.write(YARD({ does: "All that stands there." }), v.piece); assert.deepEqual((await w.open(OWNER, three, { draft: true })).said.ask.map((x) => [x.id, x.money]), [["load.terms/boxes", true]]); await w.good(OWNER, { do: "on", piece: v.piece, n: three.n, plain: [] }); assert.doesNotMatch(await w.all(SAM, three), /73\.19/);
});
test("the name of the tab speaks for a price list, and a number the owner said is none of money is left alone under its own heading", async () => {
  const K = { id: "load", name: "Price", plural: "Prices", means: "what one size of one wood is", key: "tag", properties: { tag: text("its tag"), bay: text("the size"), terms: text("the wood"), note: text("what the box says") }, sheet: { bay: "Size", terms: "The heading across the top", note: "What each box holds" } }, GRID = "Size,Oak,Elm,Ash\n2x4,4.25,3.10,5.60\n2x6,6.75,4.90,7.20\n1x8,3.75,2.90,4.20\n";
  for (const [tab, n] of [["Prices", 1], ["Hours", 0]]) { const w = await world(), v = await w.write(YARD({ adds: [K] })), l = (await w.good(OWNER, { do: "sheet", piece: v.piece, n: v.n, name: "shop.xlsx", sheets: [{ name: tab, text: GRID }, { name: "Notes to self", text: "" }] })).look; assert.deepEqual([l.add.length, l.cash.length], [9, n], tab); }
  // and the name over a table speaks for a column of figures with no heading of its own
  for (const [title, n] of [["Price list 2026", 1], ["Pallet count", 0]]) { const w = await world(), v = await w.write(YARD()), l = await w.bring(OWNER, v, `${title}\n\nTag,Bay,\nL1,North 4,45\nL2,South 2,60\nL3,South 3,75\n`, { picks: { tag: 0, bay: 1, terms: 2 } }); assert.deepEqual([l.add.length, l.cash.length], [3, n], title); }
  const w = await world(), rated = YARD({ adds: [{ ...YARD().adds[0], properties: { ...YARD().adds[0].properties, pallets: { type: "number", unit: "of 10", means: "the charge left in it, out of ten" } }, sheet: { ...YARD().adds[0].sheet, pallets: "Charge" } }] }), v = await w.write(rated); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n, plain: ["load.pallets"] });
  assert.deepEqual((await w.bring(OWNER, v, "Tag,Bay,Charge\nL1,North 4,7\nL2,South 2,9\n")).cash, []); assert.match(await w.all(SAM, v), /"pallets":7/); assert.deepEqual((await w.bring(OWNER, v, "Tag,Bay,Unit cost\nL8,North 4,7\nL9,South 2,9\n", { name: "b.csv", picks: { tag: 0, bay: 1, pallets: 2 } })).cash.map((x) => x.id), ["load.pallets"]);
});
test("a box that is hidden is said to be, in a read of a few properties too; what was in it is in no history, and comes back hidden when a change is taken back", async () => {
  const w = await world(), v = await w.write(YARD()), at = { piece: v.piece, n: v.n }; await w.good(OWNER, { do: "on", ...at }); await w.bring(SAM, v, "Tag,Bay,Terms,Pallets\nL1,North 4,3377.21,4417\nL2,South 2,prepaid,8\n", {}, { money_cells: [[2, 2], [2, 3]] });
  const one = async (p, more = {}) => (await w.good(p, { do: "read", ...at, asks: [{ kind: "load", where: [{ property: "tag", op: "=", value: "L1" }], ...more }] })).read[0].rows[0], r = await one(SAM, { fields: ["bay", "terms"] }); assert.deepEqual([r.bay, r.terms, r["hidden here"]], ["North 4", null, ["terms"]]); assert.equal((await one(OWNER))["hidden here"], undefined); assert.equal((await one(SAM, { fields: ["bay"] }))["hidden here"], undefined);
  const s = await w.good(OWNER, { do: "save", ...at, ops: [{ do: "edit", kind: "load", key: r.key, values: { pallets: 5120, terms: "by the door" }, was: { pallets: 4417, terms: "3377.21" } }] }); assert.deepEqual([(await one(SAM)).pallets, (await one(SAM)).terms], [null, null]); assert.doesNotMatch(await w.all(SAM, v), /4417|5120|3377/);
  await w.good(OWNER, { do: "undo", ...at, save: s.save }); assert.equal((await one(OWNER)).terms, "3377.21"); assert.deepEqual([(await one(SAM)).pallets, (await one(SAM)).terms], [null, null]); assert.doesNotMatch(await w.all(SAM, v), /4417|5120|3377/);
});
test("two sheets waiting are answered together, and the owner's own tick speaks of their own sheet alone", async () => {
  const w = await world(), v = await w.write(YARD()), S = (t, x) => `Tag,Bay,Terms\n${t},North 4,$${x}\n`; await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); await w.bring(SAM, v, S("L1", "61.25"), { name: "one.csv" });
  await w.bring(OWNER, v, S("L2", "9417.33"), { name: "two.csv", cash: { "load.terms/boxes": "show" } }); let seen = await w.all(SAM, v); assert.match(seen, /9417/); assert.doesNotMatch(seen, /61\.25/); assert.deepEqual((await w.open(OWNER, v)).said.cash.map((x) => x.state), ["open"]);
  await w.bring(SAM, v, S("L3", "888.10"), { name: "three.csv" }); await w.good(OWNER, { do: "cash", piece: v.piece, answers: { "load.terms/boxes": "hide" } }); seen = await w.all(SAM, v); assert.match(seen, /9417/); assert.doesNotMatch(seen, /61\.25|888/); assert.deepEqual((await w.open(OWNER, v)).said.cash.map((x) => x.state), ["some"]);
});
test("a sheet that guesses at a hidden box is answered the same whether it is right or wrong", async () => {
  const w = await world(), v = await w.write(YARD()), S = (x, bay = "North 4") => ({ do: "sheet", piece: v.piece, n: v.n, name: "guess.csv", sheets: [{ name: "", text: `Tag,Bay,Terms\nL1,${bay},${x}\nL2,South 2,prepaid\n` }] }); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); await w.bring(OWNER, v, "Tag,Bay,Terms\nL1,North 4,$61.25\nL2,South 2,prepaid\n");
  const told = async (x) => { const { seal, ...l } = (await w.good(SAM, S(x))).look; return JSON.stringify(l).replaceAll(x, "X"); }, right = await told("$61.25"), wrong = await told("$99.75"); assert.equal(right, wrong); assert.doesNotMatch(right, /61\.25/);
  // what it may change comes in, and the box they can't see stays
  const l = (await w.good(SAM, S("$99.75", "North 9"))).look; await w.good(SAM, { ...S("$99.75", "North 9"), do: "sheet_keep", change: true, seal: l.seal }); const all = await w.all(OWNER, v); assert.match(all, /North 9/); assert.match(all, /61\.25/); assert.doesNotMatch(all, /99\.75/);
});

// ── what is hidden stays hidden wherever it goes ──
const COPIES = ["agreed $7,319 with Ana", "copied: agreed $7,319 with Ana, call first", "agreed 7,319 with Ana", "7319 net", "Ana 7319.00", "7,319"], ORDINARY = ["blue tote", "call Ana first", "12 cad drawings", "7319 pcs", "PO 7319", "555-7319", "7319 Elm St", "4 of 9", "Rack 45", "45", "week 24", "agreed with Ana", "drawing 7319-B", "due 6/10/2026"];
const NOTED = "Tag,Bay,Terms,Pallets\nJ1,North 4,\"agreed $7,319 with Ana\",4\nJ2,South 2,blue tote,9\n";
const WALL = (more = {}) => ({ name: "Wall", does: "What goes on the wall.", open_to: ["warehouse"], checks: [], reads: { load: ["tag", "terms"] }, changes: [{ kind: "wall", may: ["add", "edit"], roles: ["warehouse"] }], adds: [{ id: "wall", name: "Wall item", plural: "Wall items", means: "one line on the wall", key: "line", properties: { line: text("its line"), memo: text("what it says"), cap: { type: "number", unit: "pieces", means: "how many fit" } } }], ...more });
const row_ = async (w, as, v, kind, name) => { const r = (await w.good(as, { do: "read", piece: v.piece, n: v.n, asks: [{ kind }] })).read[0].rows; return r.find((x) => x.title === name); }, save_ = (w, as, v, ops, hands = ops.map((o) => Object.keys(o.values ?? {})), how) => w.ask(as, { do: "save", piece: v.piece, n: v.n, ops, hands, ...(how ? { how } : {}) });   // typed by a person, unless it is said what of it was
test("a copy of a hidden box is hidden, in the same kind and in another piece's, its history too, and the owner is asked where it went", async () => {
  const w = await world(), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); await w.bring(OWNER, v, NOTED); const two = await w.write(WALL()); await w.good(OWNER, { do: "on", piece: two.piece, n: two.n });
  for (const [i, says] of COPIES.entries()) {
    assert.equal((await save_(w, OWNER, v, [{ do: "add", kind: "load", values: { tag: `C${i}`, bay: "Dock", terms: says } }])).status, 200); assert.equal((await save_(w, OWNER, two, [{ do: "add", kind: "wall", values: { line: `W${i}`, memo: says } }])).status, 200);
    const a = await row_(w, SAM, v, "load", `C${i}`), b = await row_(w, SAM, two, "wall", `W${i}`); assert.deepEqual([a.bay, a.terms, a["hidden here"]], ["Dock", null, ["terms"]], says); assert.deepEqual([b.memo, b["hidden here"]], [null, ["memo"]], says); assert.equal((await row_(w, OWNER, two, "wall", `W${i}`)).memo, says);
  }
  assert.doesNotMatch(await w.all(SAM, v), /7,?319/); assert.doesNotMatch(JSON.stringify(await w.good(SAM, { do: "history", piece: two.piece, n: two.n, kind: "wall" })), /7,?319/);
  const cash = (await w.open(OWNER, two)).said.cash; assert.deepEqual(cash.map((x) => [x.id, x.n, x.from]), [["wall.memo/boxes", COPIES.length, ["Sam"]]]); await w.good(OWNER, { do: "cash", piece: two.piece, answers: { "wall.memo/boxes": "show" } }); assert.equal((await row_(w, SAM, two, "wall", "W0")).memo, COPIES[0]); assert.equal((await row_(w, SAM, v, "load", "C0")).terms, null);
});
test("ordinary words and counts beside hidden money are read as they are, by whoever writes them, and nobody is told that a guess was right", async () => {
  const w = await world(), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); await w.bring(OWNER, v, NOTED); const two = await w.write(WALL()); await w.good(OWNER, { do: "on", piece: two.piece, n: two.n });
  for (const [i, says] of ORDINARY.entries()) { await save_(w, OWNER, two, [{ do: "add", kind: "wall", values: { line: `W${i}`, memo: says, cap: [45, 4, 5000, 7300, 2026][i % 5] } }]); const r = await row_(w, SAM, two, "wall", `W${i}`); assert.deepEqual([r.memo, r.cap, r["hidden here"]], [says, [45, 4, 5000, 7300, 2026][i % 5], undefined], says); }
  await save_(w, SAM, two, [{ do: "add", kind: "wall", values: { line: "G1", memo: "agreed $7,319 with Ana" } }, { do: "add", kind: "wall", values: { line: "G2", memo: "agreed $8,888 with Ana" } }]); assert.deepEqual([(await row_(w, SAM, two, "wall", "G1")).memo, (await row_(w, SAM, two, "wall", "G2")).memo], ["agreed $7,319 with Ana", "agreed $8,888 with Ana"]);
});
test("a whole thing copied keeps its hidden boxes hidden, a small number too, and a figure of a hidden column is one anywhere", async () => {
  const w = await world(), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); await w.bring(OWNER, v, "Tag,Bay,Terms,Pallets,Leaves\nJ1,North 4,call first,45,2026-06-10\nJ2,South 2,prepaid,9,2026-06-11\n", {}, { money_cells: [[2, 3]] });
  await save_(w, OWNER, v, [{ do: "add", kind: "load", values: { tag: "J1-COPY", bay: "North 4", terms: "call first", pallets: 45, leaves: "2026-06-12" } }, { do: "add", kind: "load", values: { tag: "J3", bay: "South 9", terms: "net 30", pallets: 45 } }]);
  assert.deepEqual([(await row_(w, SAM, v, "load", "J1")).pallets, (await row_(w, SAM, v, "load", "J1-COPY")).pallets, (await row_(w, SAM, v, "load", "J3")).pallets], [null, null, 45]);
  const u = await world(), x = await u.write(YARD()); await u.good(OWNER, { do: "on", piece: x.piece, n: x.n }); await u.bring(OWNER, x, "Tag,Bay,Price\nJ1,North 4,7319.42\nJ2,South 2,45\n", { picks: { tag: 0, bay: 1, terms: 2 } }); const two = await u.write(WALL()); await u.good(OWNER, { do: "on", piece: two.piece, n: two.n, keep: true, plain: [] });
  await save_(u, OWNER, two, [{ do: "add", kind: "wall", values: { line: "1", memo: "Birch, 7,319 or so", cap: 7319 } }, { do: "add", kind: "wall", values: { line: "2", memo: "45", cap: 45 } }]); await u.lets(two); const seen = await u.good(SAM, { do: "read", piece: two.piece, n: two.n, asks: [{ kind: "wall" }] }); assert.deepEqual(seen.read[0].rows.map((r) => [r.line, r.memo, r.cap]), [["1", null, null], ["2", "45", 45]]);
});
test("a hidden box written over stays hidden until it is emptied or the owner says otherwise, and a name can't carry the figure", async () => {
  const w = await world(), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); await w.bring(OWNER, v, NOTED); const key = (await row_(w, OWNER, v, "load", "J1")).key; let was = "agreed $7,319 with Ana";
  for (const says of ["agreed 7,319 with Ana", "7319 net", "seven thousand and some, ask Ana", "ask Ana"]) { assert.equal((await save_(w, OWNER, v, [{ do: "edit", kind: "load", key, values: { terms: says }, was: { terms: was } }])).status, 200); was = says; assert.equal((await row_(w, SAM, v, "load", "J1")).terms, null, says); }
  await save_(w, OWNER, v, [{ do: "edit", kind: "load", key, values: { terms: null }, was: { terms: was } }]); await save_(w, OWNER, v, [{ do: "edit", kind: "load", key, values: { terms: "call first" }, was: { terms: null } }]); assert.equal((await row_(w, SAM, v, "load", "J1")).terms, "call first"); assert.doesNotMatch(await w.all(SAM, v), /7,?319|seven thousand/);
  await w.bring(OWNER, v, NOTED.replace("J1", "J8")); const no = await save_(w, OWNER, v, [{ do: "add", kind: "load", values: { tag: "Ana $7,319" } }]); assert.equal(no.status, 422); assert.match(no.body.say, /hidden from people who may not see costs and prices/); assert.equal((await save_(w, OWNER, v, [{ do: "add", kind: "load", values: { tag: "7319" } }])).status, 200);
});
test("what a draft copies of a hidden box is hidden there, asked about at Turn it on, and hidden once it is on", async () => {
  const w = await world(), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); await w.bring(OWNER, v, NOTED); const two = await w.write(WALL()), at = { piece: two.piece, n: two.n };
  await w.good(OWNER, { do: "save", ...at, ops: [{ do: "add", kind: "wall", values: { line: "1", memo: "agreed $7,319 with Ana" } }], typed: [["line", "memo"]], pressed: true }); assert.equal((await w.good(OWNER, { do: "read", ...at, as: "warehouse", asks: [{ kind: "wall" }] })).read[0].rows[0].memo, null);
  assert.deepEqual((await w.open(OWNER, two, { draft: true })).said.ask.map((x) => [x.id, x.money]), [["wall.memo/boxes", true]]); await w.good(OWNER, { do: "on", ...at, keep: true, plain: [] }); assert.equal((await row_(w, SAM, two, "wall", "1")).memo, null);
});

// ── a heading that may be money is asked about, once ──
const ASKED = ["Balance due", "Bid", "Estimate", "PO value", "Freight", "Amount", "Total", "Net", "GP", "Loss", "Contract", "Precio", "Unit", "Zorb"], COUNT = ["Pallets", "Doors", "Stops", "Qty shipped", "On hand", "Weight", "Total pieces", "Hours", "Job", "PO number", "Drops per truck", "Lead time days"];
test("whole figures under a heading that isn't plainly a count are hidden, whoever brings them and wherever they go, and a count is read as it is", async () => {
  for (const to of ["pallets", "terms"]) for (const [heads, money] of [[ASKED, true], [COUNT, false]]) for (const head of heads) {
    const w = await world(), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); const l = await w.bring(SAM, v, `Tag,Bay,${head}\nL1,North 4,7319\nL2,South 2,45\n`, { picks: { tag: 0, bay: 1, [to]: 2 } });
    assert.deepEqual([(await row_(w, SAM, v, "load", "L1"))[to], (await row_(w, SAM, v, "load", "L2"))[to]].map((x) => (x == null ? null : Number(x))), money ? [null, null] : [7319, 45], `${head} into ${to}`); assert.deepEqual([l.counts, l.cash.length], [[], money ? 1 : 0], head);
    assert.deepEqual((await w.open(OWNER, v)).said.cash?.map((x) => [x.id, x.maybe, x.state]) ?? [], money ? [[`load.${to}/boxes`, true, "open"]] : [], head);
  }
});
test("whoever brings a sheet as the owner is given every column of figures with our reading ticked, and what they say once holds for that heading", async () => {
  const w = await world(), v = await w.write(YARD()), S = { picks: { tag: 0, bay: 1, terms: 2, pallets: 3 } }, csv = (t, x, y, h = "Amount") => `Tag,Bay,${h},Pallets\n${t},North 4,${x},${y}\n`; await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); const look = async (as, text, more = {}) => (await w.good(as, { do: "sheet", piece: v.piece, n: v.n, name: "a.csv", sheets: [{ name: "", text }], ...S, ...more })).look, ticks = (l) => [l.cash, l.counts].map((xs) => xs.map((x) => [x.id, x.of, x.hide]));
  assert.deepEqual(ticks(await look(OWNER, csv("L1", 14, 6))), [[["load.terms/boxes", "Amount", true]], [["load.pallets/boxes", "Pallets", false]]]);
  // a count that is money after all, and money that is a count
  await w.bring(OWNER, v, csv("L1", 14, 6), { ...S, cash: { "load.terms/boxes": "show", "load.pallets/boxes": "hide" } }); const r = await row_(w, SAM, v, "load", "L1"); assert.deepEqual([r.terms, r.pallets], ["14", null]);
  const next = await look(OWNER, csv("L2", 15, 7), { name: "b.csv" }); assert.deepEqual(ticks(next), [[["load.pallets/boxes", "Pallets", true]], [["load.terms/boxes", "Amount", false]]]); await w.bring(SAM, v, csv("L2", 15, 7), { ...S, name: "b.csv" }); const s = await row_(w, SAM, v, "load", "L2"); assert.deepEqual([s.terms, s.pallets], ["15", null]);
  // under another heading it is another question, and the line above the piece changes what they said
  await w.bring(SAM, v, csv("L3", 16, 8, "Balance due"), { ...S, name: "c.csv" }); assert.equal((await row_(w, SAM, v, "load", "L3")).terms, null); await w.good(OWNER, { do: "cash", piece: v.piece, answers: { "load.terms/boxes": "hide" } }); assert.equal((await row_(w, SAM, v, "load", "L3")).terms, null); assert.equal((await row_(w, SAM, v, "load", "L2")).terms, "15");
});
test("where everybody may see money nothing is asked of a sheet, and in a draft what the owner unticks is no money", async () => {
  const S = { do: "sheet", name: "a.csv", sheets: [{ name: "", text: "Tag,Bay,Amount,Pallets\nL1,North 4,14,6\n" }], picks: { tag: 0, bay: 1, terms: 2, pallets: 3 } };
  { const w = await world({ people: [{ id: "warehouse", name: "Sam", role: "warehouse", sees_costs: true, sees_prices: true }] }), v = await w.write(YARD()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); const { look } = await w.good(OWNER, { piece: v.piece, n: v.n, ...S }); assert.deepEqual([look.could, look.counts, look.cash.map((x) => x.hide)], [[], [], [undefined]]); await w.bring(OWNER, v, S.sheets[0].text, { picks: S.picks }); assert.equal((await w.open(OWNER, v)).said.cash, undefined); }
  for (const show of [false, true]) { const w = await world(), v = await w.write(YARD()); await w.bring(OWNER, v, S.sheets[0].text, { picks: S.picks, ...(show ? { cash: { "load.terms/boxes": "show" } } : {}) }); assert.deepEqual((await w.open(OWNER, v, { draft: true })).said.ask.map((x) => [x.id, x.maybe, x.money]), [["load.terms/boxes", true, !show]]); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n, keep: true, plain: show ? ["load.terms/boxes"] : [] }); assert.equal((await row_(w, SAM, v, "load", "L1")).terms, show ? "14" : null); }
});

// ── what is said to be hidden is, and what the code wrote near hidden money is hidden until the owner says ──
test("Show and Hide cover every figure of a heading that was asked about, sheet after sheet, and the answer says how many boxes and what it leaves", async () => {
  const w = await world(), v = await w.write(YARD()), S = { picks: { tag: 0, bay: 1, pallets: 2 } }, say = async (a) => (await w.good(OWNER, { do: "cash", piece: v.piece, answers: { "load.pallets/boxes": a } })).said, sees = async () => (await w.good(SAM, { do: "read", piece: v.piece, n: v.n, asks: [{ kind: "load", sort: "tag" }] })).read[0].rows.map((r) => r.pallets);
  await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); await w.bring(OWNER, v, "Tag,Bay,Amount\nA1,North 4,7319\nA2,South 2,4200\n", { ...S, name: "one.csv" }); assert.match(await say("show"), /Sam can see 2 boxes of pallets on loads\./);
  await w.bring(OWNER, v, "Tag,Bay,Amount\nC1,North 4,6173\nC2,South 2,5150\n", { ...S, name: "two.csv" }); await w.bring(SAM, v, "Tag,Bay,Amount\nD1,North 4,6174\n", { ...S, name: "three.csv" }); assert.deepEqual(await sees(), [7319, 4200, 6173, 5150, 6174]); assert.deepEqual((await w.open(OWNER, v)).said.cash.map((x) => [x.state, x.n]), [["shown", 5]], "asked once");
  assert.match(await say("hide"), /^Hidden from Sam: 5 boxes of pallets on loads\.$/); assert.deepEqual(await sees(), [null, null, null, null, null]);
  await save_(w, OWNER, v, [{ do: "add", kind: "load", values: { tag: "E1", pallets: 12 } }]); await say("show"); const left = await say("hide"); assert.match(left, /Hidden from Sam: 5 boxes of pallets on loads\. 1 more box there isn't covered and can still be seen: \u201c12\u201d\./); assert.deepEqual(await sees(), [null, null, null, null, null, 12]);
});
test("in a draft too: what the owner unticked is covered when they hide it later", async () => {
  const w = await world(), v = await w.write(YARD()); await w.bring(OWNER, v, "Tag,Bay,Amount\nA1,North 4,7319\n", { picks: { tag: 0, bay: 1, pallets: 2 }, cash: { "load.pallets/boxes": "show" } }); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n, keep: true, plain: ["load.pallets/boxes"] }); assert.equal((await row_(w, SAM, v, "load", "A1")).pallets, 7319);
  await w.good(OWNER, { do: "cash", piece: v.piece, answers: { "load.pallets/boxes": "hide" } }); assert.equal((await row_(w, SAM, v, "load", "A1")).pallets, null);
});
test("a figure and its copy that come in together are hidden together, in one sheet and in one save", async () => {
  const JOB = (more = {}) => YARD({ adds: [{ ...YARD().adds[0], properties: { tag: text("its tag"), bay: text("where it stands"), terms: text("how it goes out"), line: text("the line on the board"), rate: text("what it says there"), pallets: { type: "number", unit: "pallets", means: "how many" } }, sheet: { tag: "Tag", bay: "Bay", terms: "Notes", line: "Line", rate: "Price", pallets: "Pallets" }, ...more }] });
  const w = await world(), v = await w.write(JOB()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n });
  await w.bring(OWNER, v, "Tag,Bay,Price,Line,Notes,Pallets\nA1,North 4,$7319.42,Birch 7319.42 Friday,quoted 7319.42 to Ana,4\nA2,South 2,$6200,Cedar 6200,deal at 6200,12\nA3,Dock,$45,Fir,quoted 45 to Ana,45\nA4,Dock,$75,Oak,4 of 9 in,9\nA5,Dock,,See A1,said 7319.42,7\n"); await w.lets(v);
  const r = async (t) => { const x = await row_(w, SAM, v, "load", t); return [x.rate, x.line, x.terms, x.pallets]; };
  assert.deepEqual([await r("A1"), await r("A2"), await r("A3"), await r("A4"), await r("A5")], [[null, null, null, 4], [null, null, null, 12], [null, "Fir", null, 45], [null, "Oak", "4 of 9 in", 9], [null, "See A1", null, 7]]);
  // one save: the price, and what the code wrote with it, in two kinds at once
  const two = await world(), x = await two.write(YARD({ adds: [{ ...YARD().adds[0], properties: { ...YARD().adds[0].properties, fee: { type: "number", unit: "$", means: "what we pay for it" } } }, WALL().adds[0]], changes: [...YARD().changes, ...WALL().changes] })); await two.good(OWNER, { do: "on", piece: x.piece, n: x.n, hide_money: ["warehouse"] }); await two.lets(x);
  await save_(two, OWNER, x, [{ do: "add", kind: "load", values: { tag: "C1", bay: "Dale", fee: 8431.75, terms: "C1 Dale 8431.75", pallets: 6 } }, { do: "add", kind: "wall", values: { line: "S1", memo: "half is 4215.88", cap: 8432 } }], [["tag", "bay", "fee", "pallets"], ["line"]]);
  const c = await row_(two, SAM, x, "load", "C1"), s = await row_(two, SAM, x, "wall", "S1"); assert.deepEqual([c.bay, c.fee, c.terms, c.pallets], ["Dale", null, null, 6]); assert.deepEqual([s.line, s.memo, s.cap], ["S1", null, null]);
});
const TWO = (more = {}) => YARD({ adds: [{ ...YARD().adds[0] }, { id: "trip", name: "Trip", plural: "Trips", means: "one trip", key: "trip", links: { load: "load" }, properties: { trip: text("its name"), load: text("the load"), bay: text("where from"), left: { type: "number", unit: "pallets", means: "how many are left" }, says: text("what the board says"), goes: { type: "date", means: "the day it goes" }, step: { type: "text", means: "where it is", choices: ["Open", "Gone"] }, sure: { type: "yes/no", means: "whether it is sure" } }, ...more }], changes: ["load", "trip"].map((kind) => ({ kind, may: ["add", "edit", "remove"], roles: ["warehouse"] })) });
test("made from something that holds a hidden price: what the code wrote is hidden whatever it says, and the job, the bay, the day, the step and what was typed are not", async () => {
  const w = await world(), v = await w.write(TWO()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); await w.bring(OWNER, v, "Tag,Bay,Terms,Pallets\nJ1,North 4,\"agreed $7,500 with Ana\",4\nJ2,South 2,blue tote,9\n"); const V = { load: "J1", bay: "North 4", goes: "2026-06-12", step: "Open", sure: true };
  await save_(w, OWNER, v, [{ do: "add", kind: "trip", values: { trip: "T1", ...V, left: 3750, says: "3750 now, 3750 later" } }], [["trip"]]); let t = await row_(w, SAM, v, "trip", "T1"); assert.deepEqual([t.load, t.bay, t.goes, t.step, t.sure, t.left, t.says, t["hidden here"]], ["J1", "North 4", "2026-06-12", "Open", true, null, null, ["left", "says"]]);
  await save_(w, OWNER, v, [{ do: "add", kind: "trip", values: { trip: "T2", ...V, left: 3, says: "call Ana" } }], [["trip", "left", "says"]]); t = await row_(w, SAM, v, "trip", "T2"); assert.deepEqual([t.left, t.says], [3, "call Ana"], "typed");
  await save_(w, OWNER, v, [{ do: "add", kind: "trip", values: { trip: "T3", ...V, load: "J2", bay: "South 2", left: 7, says: "two of nine" } }], [["trip"]]); t = await row_(w, SAM, v, "trip", "T3"); assert.deepEqual([t.left, t.says], [7, "two of nine"], "nothing hidden near it"); await save_(w, SAM, v, [{ do: "add", kind: "trip", values: { trip: "T4", ...V, left: 5, says: "from Sam" } }], [[]]); t = await row_(w, SAM, v, "trip", "T4"); assert.deepEqual([t.left, t.says], [5, "from Sam"], "whoever can't see it can't have copied it");
  // said in groups, and one press gives a group back for good: a copy of the price itself stays hidden
  const got = (await w.open(OWNER, v)).said; assert.ok(got.cash.every((x) => !x.made)); assert.deepEqual(got.beside.ask.filter((x) => x.n).map((x) => [x.id, x.n, x.state]), [["trip.left/made", 1, "open"], ["trip.says/made", 1, "open"]]); await w.good(OWNER, { do: "cash", piece: v.piece, answers: { "trip.left/made": "show" } });
  await save_(w, OWNER, v, [{ do: "add", kind: "trip", values: { trip: "T5", ...V, left: 6 } }, { do: "add", kind: "trip", values: { trip: "T6", ...V, left: 7500 } }], [["trip"], ["trip"]]); assert.deepEqual([(await row_(w, SAM, v, "trip", "T5")).left, (await row_(w, SAM, v, "trip", "T6")).left], [6, null]); await w.good(OWNER, { do: "cash", piece: v.piece, answers: { "trip.left/made": "hide" } }); assert.equal((await row_(w, SAM, v, "trip", "T5")).left, null, "Hide covers what came after Show");
  assert.doesNotMatch(JSON.stringify(await w.good(SAM, { do: "history", piece: v.piece, n: v.n, kind: "trip" })).replace(/"key":"[^"]*"/g, ""), /3750|7500/);
});

// ── one question, asked once: which of what its code writes beside prices may they read ──
const ticks = (b) => Object.fromEntries(b.ask.map((x) => [x.id, x.read ? "show" : "hide"])), PRICED = "Tag,Bay,Terms,Pallets\nJ1,North 4,\"agreed $7,500 with Ana\",4\nJ2,South 2,agreed $45,9\n";
test("when software holds hidden money the owner is asked once which of what its code writes beside it they may read, counts ticked and words not, and what repeats a price stays hidden", async () => {
  const w = await world(), v = await w.write(TWO()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); assert.equal((await w.open(OWNER, v)).said.beside, undefined, "nothing hidden, nothing asked"); await w.bring(OWNER, v, PRICED); const { beside } = (await w.open(OWNER, v)).said;
  assert.deepEqual([beside.who, beside.as.map((x) => x.name)], [["Sam"], ["Sam"]]); assert.deepEqual(beside.ask.map((x) => [x.id, x.read, x.state]), [["load.bay/made", false, "open"], ["load.terms/made", false, "open"], ["load.pallets/made", true, "open"], ["trip.bay/made", false, "open"], ["trip.left/made", true, "open"], ["trip.says/made", false, "open"]]);
  const trip = (t, x, hands = []) => save_(w, OWNER, v, [{ do: "add", kind: "trip", values: { trip: t, load: "J1", ...x } }], [["trip", ...hands]]), r = async (t) => { const x = await row_(w, SAM, v, "trip", t); return [x.left, x.says]; };
  await trip("T1", { left: 3, says: "call Ana" }); assert.deepEqual(await r("T1"), [null, null], "until it is answered"); assert.match((await w.good(OWNER, { do: "cash", piece: v.piece, answers: ticks(beside) })).said, /Sam may read 2 of these\. 4 stay hidden/); assert.deepEqual(await r("T1"), [3, null]);
  await trip("T2", { left: 5, says: "call Lou" }); await trip("T3", { left: 7500 }); await trip("T4", { load: "J2", left: 45 }); await trip("T5", { load: "J2", left: 44 }); assert.deepEqual([await r("T2"), await r("T3"), await r("T4"), await r("T5")], [[5, null], [null, null], [null, null], [44, null]]);
  await trip("T6", { left: 7500.004 }); await trip("T7", { left: -7500 }); assert.deepEqual([await r("T6"), await r("T7")], [[null, null], [null, null]], "the same to the cent, or below zero");
  // theirs to change again, before its code has written there and after
  await w.good(OWNER, { do: "cash", piece: v.piece, answers: { "trip.left/made": "hide", "trip.says/made": "show", "load.bay/made": "show" } }); assert.deepEqual(await r("T2"), [null, "call Lou"]); await trip("T8", { load: "J2", says: "take 45 along" }); await trip("T9", { load: "J2", says: "take 44 along" }); assert.deepEqual([(await r("T8"))[1], (await r("T9"))[1]], [null, "take 44 along"], "words the owner ticked, that say the price"); assert.deepEqual((await w.open(OWNER, v)).said.beside.ask.map((x) => x.state), ["show", "hide", "show", "hide", "hide", "show"]);
  assert.equal((await w.ask(OWNER, { do: "cash", piece: v.piece, answers: { "trip.goes/made": "show" } })).status, 409); assert.equal((await w.ask(SAM, { do: "cash", piece: v.piece, answers: { "trip.left/made": "show" } })).status, 403);
});
test("what the owner said of what its code writes holds in the next version, and only a property that is new is asked about", async () => {
  const w = await world(), v = await w.write(TWO()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); await w.bring(OWNER, v, PRICED); await w.good(OWNER, { do: "cash", piece: v.piece, answers: ticks((await w.open(OWNER, v)).said.beside) });
  const trip = TWO().adds[1], next = await w.write(TWO({ properties: { ...trip.properties, crew: { type: "number", unit: "people", means: "how many go with it" } } }), v.piece), { beside } = (await w.open(OWNER, next, { draft: true })).said;
  assert.deepEqual(beside.ask.filter((x) => x.state === "open").map((x) => [x.id, x.read]), [["trip.crew/made", true]]); assert.deepEqual(beside.ask.filter((x) => x.state === "show").map((x) => x.id), ["load.pallets/made", "trip.left/made"]);
  await w.good(OWNER, { do: "on", piece: next.piece, n: next.n, keep: true, plain: [], beside: { "trip.crew/made": "show" } }); await save_(w, OWNER, next, [{ do: "add", kind: "trip", values: { trip: "T1", load: "J1", left: 3, crew: 2, says: "x y" } }], [["trip"]]); const r = await row_(w, SAM, next, "trip", "T1"); assert.deepEqual([r.left, r.crew, r.says], [3, 2, null]); assert.ok((await w.open(OWNER, next)).said.beside.ask.every((x) => x.state !== "open"));
  // the version before, put back, keeps what was said since
  const back = await w.good(OWNER, { do: "back", piece: v.piece, look: true }); await w.good(OWNER, { do: "back", piece: v.piece, n: back.n, now: back.now }); assert.equal((await w.open(OWNER, v)).said.beside.ask.find((x) => x.id === "trip.left/made").state, "show");
});
const FEE = () => { const m = TWO(); m.adds[0] = { ...m.adds[0], properties: { ...m.adds[0].properties, fee: { type: "number", unit: "$", means: "what we pay for it" } } }; return m; };
test("the press that opens it to somebody carries the answer, and before it the owner sees it as they would", async () => {
  const w = await world(), v = await w.write(FEE()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n, hide_money: ["warehouse"] }); await save_(w, OWNER, v, [{ do: "add", kind: "load", values: { tag: "J1", bay: "North 4", fee: 7500 } }, { do: "add", kind: "trip", values: { trip: "T1", load: "J1", left: 3, says: "half is 3750" } }], [["tag", "bay", "fee"], ["trip"]]);
  const { said } = await w.open(OWNER, v), [p] = said.shut.people; assert.equal(p.open, false); assert.deepEqual(said.beside.as.map((x) => [x.id, x.open]), [["warehouse", false]]); assert.equal((await w.ask(SAM, { do: "open", piece: v.piece })).status, 403);
  // as Sam, before Sam is let in: what the server would give them, and nothing is kept from there
  const as = { piece: v.piece, n: v.n, as: "warehouse" }, seen = await w.good(OWNER, { do: "open", piece: v.piece, as: "warehouse" }); assert.deepEqual([seen.as, seen.me.name, seen.me.role, seen.me.sees_costs, seen.said, seen.can], [{ id: "warehouse", name: "Sam" }, "Sam", "warehouse", false, undefined, undefined]);
  const rows = async (who, at) => (await w.good(who, { do: "read", ...at, asks: [{ kind: "load" }, { kind: "trip" }] })).read.map((x) => x.rows.map(({ key: _, ...r }) => r)); const before = await rows(OWNER, as); assert.deepEqual([before[0][0].fee, before[0][0].bay, before[1][0].left, before[1][0].says], [null, "North 4", null, null]); assert.doesNotMatch(JSON.stringify([before, await w.good(OWNER, { do: "history", ...as, kind: "trip" })]), /7500|3750/);
  for (const body of [{ do: "save", ops: [{ do: "add", kind: "load", values: { tag: "Z" } }] }, { do: "undo", save: "s1" }, { do: "sheet", name: "x", sheets: [] }, { do: "sheet_keep" }, { do: "sheet_out", save: "s1" }]) { const r = await w.ask(OWNER, { ...as, ...body }); assert.equal(r.status, 403, body.do); assert.match(r.body.say, /You are looking at this as Sam/); }
  assert.equal((await w.ask(SAM, { do: "read", piece: v.piece, n: v.n, as: "owner", asks: [{ kind: "load" }] })).status, 403); assert.equal((await w.ask(OWNER, { do: "open", piece: v.piece, as: "nobody" })).status, 404);
  await w.good(OWNER, { do: "let", piece: v.piece, people: [{ id: p.id, of: p.of }], beside: ticks(said.beside) }); const after = await rows(SAM, { piece: v.piece, n: v.n }); assert.deepEqual([after[0][0].fee, after[1][0].left, after[1][0].says], [null, 3, null]); assert.deepEqual(await rows(OWNER, as), after, "the same as Sam reads");
  assert.equal((await w.ask(SAM, { ...as, do: "save", ops: [{ do: "add", kind: "trip", values: { trip: "T9" } }], hands: [["trip"]] })).status, 200, "theirs alone: from anybody else it is no view at all");
  // in one press with Turn it on
  const y = await world(), x = await y.write(FEE()), ask = (await y.open(OWNER, x, { draft: true })).said.beside; assert.deepEqual(ask.ask.filter((q) => q.read).map((q) => q.id), ["load.pallets/made", "trip.left/made"]); await y.good(OWNER, { do: "on", piece: x.piece, n: x.n, hide_money: ["warehouse"], beside: ticks(ask) }); assert.ok((await y.open(OWNER, x)).said.beside.ask.every((q) => q.state !== "open"));
});
test("nobody is asked where nothing is hidden or everybody may see money", async () => {
  const w = await world({ people: [{ id: "warehouse", name: "Sam", role: "warehouse", sees_costs: true, sees_prices: true }] }), v = await w.write(FEE()); assert.equal((await w.open(OWNER, v, { draft: true })).said.beside, undefined); const two = await world(), x = await two.write(TWO()); assert.equal((await two.open(OWNER, x, { draft: true })).said.beside, undefined);
});
test("a bare number in a name that is a hidden price of that thing, or of what it is made from or named after, is refused", async () => {
  const w = await world(), v = await w.write(FEE()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n, hide_money: ["warehouse"] }); await w.lets(v); const S = (p, ops, hands) => w.ask(p, { do: "save", piece: v.piece, n: v.n, ops, hands }), add = (kind, values) => [{ do: "add", kind, values }];
  assert.equal((await S(OWNER, add("load", { tag: "J1", fee: 7500 }), [["tag", "fee"]])).status, 200);
  for (const [kind, x] of [["load", { tag: "K1 7500", fee: 7500 }], ["load", { tag: "K1-7500", fee: 7500 }], ["load", { tag: "Oak 45", fee: 45 }], ["load", { tag: "J1 7500" }], ["load", { tag: "J1-7500" }], ["trip", { trip: "Run 7500", load: "J1" }], ["trip", { trip: "Run 7\u2009500", load: "J1" }], ["trip", { trip: "Run 7 500", load: "J1" }]]) { const r = await S(OWNER, add(kind, x), [Object.keys(x)]); assert.equal(r.status, 422, JSON.stringify(x)); assert.match(r.body.say, /Leave it out of the name/); }
  for (const [kind, x] of [["load", { tag: "K2 7501", fee: 7500 }], ["load", { tag: "Bay 12", fee: 12 }], ["load", { tag: "PO 9100" }], ["trip", { trip: "Run 8", load: "J1" }]]) assert.equal((await S(OWNER, add(kind, x), [Object.keys(x)])).status, 200, JSON.stringify(x));
  assert.equal((await S(SAM, add("load", { tag: "J1 7500" }), [["tag"]])).status, 200, "whoever can't see it is never told a guess was right");
});
test("words that say again, whole and to the letter, what they read already on the thing it is made from or names are theirs to read; part of one, words of anything else, a number and what repeats a price are not", async () => {
  const w = await world(), m = TWO(); m.adds[1] = { ...m.adds[1], links: { load: "load", part: "yardpart" }, properties: { ...m.adds[1].properties, part: text("what is on it") } }; m.adds.push({ id: "yardpart", name: "Part", plural: "Parts", means: "one part", key: "part", properties: { part: text("its number"), item: text("what it is"), per: { type: "number", unit: "pieces", means: "how many in one" } } }); m.changes.push({ kind: "yardpart", may: ["add", "edit"], roles: ["warehouse"] });
  const v = await w.write(m); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); await w.bring(OWNER, v, PRICED); for (const [part, item, per] of [["P1", "blue tote", 6], ["P2", "red crate", 8], ["P3", "take 45 along", 2], ["P4", "green bin", 3], ["P5", "steel rack", 3]]) await save_(w, OWNER, v, [{ do: "add", kind: "yardpart", values: { part, item, per } }]);
  let i = 0; const says = async (x) => { const trip = `T${i += 1}`; assert.equal((await save_(w, OWNER, v, [{ do: "add", kind: "trip", values: { trip, load: "J1", part: "P1", ...x } }], [["trip"]])).status, 200); const r = await row_(w, SAM, v, "trip", trip); return [r.says, r.left]; };
  assert.deepEqual(await says({ says: "blue tote", left: 6 }), ["blue tote", null]); assert.deepEqual(await says({ says: "North 4" }), ["North 4", null], "of the priced thing itself");
  for (const x of ["blue", "blue tote, late", "Blue Tote", "red crate", "call Ana"]) assert.deepEqual(await says({ says: x }), [null, null], x);
  assert.equal((await row_(w, SAM, v, "yardpart", "P3")).item, "take 45 along"); assert.deepEqual(await says({ load: "J2", part: "P3", says: "take 45 along" }), [null, null], "a repeat of the price is one wherever else it stands");
  assert.deepEqual(await says({ part: "P4", says: "green bin" }), ["green bin", null]);
  // where a piece shows them what was written and not where it came from, it is new to them there
  const board = await w.write({ name: "Board", does: "What the board says.", open_to: ["warehouse"], checks: [], adds: [], changes: [], reads: { trip: ["trip", "says"] } }); await w.good(OWNER, { do: "on", piece: board.piece, n: board.n }); assert.deepEqual(await says({ part: "P5", says: "steel rack" }), [null, null]);
});

// ── where each value came from is kept as it is written, and who reads it is decided when it is read ──
const FEED = async (more = {}) => {
  const w = await world(), v = await w.write(FEE()), S = (ops, hands = ops.map(() => ["trip", "tag"]), as = OWNER) => save_(w, as, v, ops, hands), say = (answers) => w.good(OWNER, { do: "cash", piece: v.piece, answers }).then((r) => r.said);
  await w.good(OWNER, { do: "on", piece: v.piece, n: v.n, hide_money: ["warehouse"], beside: { ...ticks((await w.open(OWNER, v, { draft: true })).said.beside), ...more } }); await w.lets(v); assert.equal((await S([{ do: "add", kind: "load", values: { tag: "J1", bay: "North 4", fee: 85 } }], [["tag", "bay", "fee"]])).status, 200);
  const add = async (trip, values, hands = [], as = OWNER) => { assert.equal((await S([{ do: "add", kind: "trip", values: { trip, ...values } }], [["trip", ...hands]], as)).status, 200); return got(trip); }, got = async (trip) => { const r = await row_(w, SAM, v, "trip", trip); return [r.says, r.left]; };
  const edit = async (trip, values) => { const r = await row_(w, OWNER, v, "trip", trip); assert.equal((await S([{ do: "edit", kind: "trip", key: r.key, values, was: Object.fromEntries(Object.keys(values).map((p) => [p, r[p]])) }], [[]])).status, 200); return got(trip); };
  return { w, v, S, say, add, got, edit, past: async () => JSON.stringify(await w.good(SAM, { do: "history", piece: v.piece, n: v.n, kind: "trip" })) };
};
test("what the code writes where the owner left no tick is hidden wherever it writes it, near a price or not; what a person typed there and what Sam's own screen wrote are read", async () => {
  const { w, v, add, got, edit, say, past } = await FEED(); assert.deepEqual(await add("L1", { says: "Load J1 taken in at 85", left: 3 }), [null, 3], "a log line in a save of its own"); assert.deepEqual(await add("L2", { says: "call Ana" }), [null, null]);
  assert.deepEqual(await add("L3", { says: "goes at 85 each" }, ["says"]), ["goes at 85 each", null], "typed"); assert.deepEqual(await add("L4", { says: "from Sam's screen" }, [], SAM), ["from Sam's screen", null]);
  // written first and linked later; emptied, and written again while nothing linked it
  await add("N1", { says: "85 flat" }); assert.deepEqual(await edit("N1", { load: "J1" }), [null, null]); await edit("N1", { load: null }); await edit("N1", { says: null }); assert.deepEqual(await edit("N1", { says: "eighty five, 85" }), [null, null]); assert.deepEqual(await edit("N1", { load: "J1" }), [null, null]); assert.doesNotMatch(await past(), /85 flat|five, 85/);
  // nothing asked again, and one press gives back all that stands, but for what repeats the price where that is known
  assert.ok((await w.open(OWNER, v)).said.beside.ask.every((x) => x.state !== "open")); assert.equal((await w.open(OWNER, v)).said.beside.ask.find((x) => x.id === "trip.says/made").n, 3); await say({ "trip.says/made": "show" }); assert.deepEqual([(await got("L1"))[0], (await got("L2"))[0]], ["Load J1 taken in at 85", "call Ana"]); await say({ "trip.says/made": "hide" }); assert.deepEqual(await got("L2"), [null, null]);
});
test("what was saved before where a value came from was kept counts as its code's own", async () => {
  const { w, got, say } = await FEED(); await w.store.commit("trial", { expect: [{ kind: "trip", key: "old1", rev: null }], puts: [{ kind: "trip", key: "old1", name: "O1", row: { trip: "O1", says: "from before", left: 6 }, by: "Marcus", day: "2026-06-01", made_at: "2026-06-01T10:00:00Z", gone: false }] });
  assert.deepEqual(await got("O1"), [null, 6]); await say({ "trip.says/made": "show" }); assert.deepEqual(await got("O1"), ["from before", 6]);
});
test("a price typed once and saved in two places was typed in one of them", async () => {
  const { S, w, v } = await FEED(); assert.equal((await S([{ do: "add", kind: "load", values: { tag: "J2", fee: 45, pallets: 45 } }], [["tag", "pallets"]])).status, 200); assert.equal((await row_(w, SAM, v, "load", "J2")).pallets, null);
  await S([{ do: "add", kind: "load", values: { tag: "J3", fee: 46, pallets: 46 } }], [["tag", "fee", "pallets"]]); assert.equal((await row_(w, SAM, v, "load", "J3")).pallets, 46, "in two boxes");
});
const SHOWN = async () => {
  const w = await world(), v = await w.write(TWO()); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n }); await w.bring(OWNER, v, NOTED); const say = (answers) => w.good(OWNER, { do: "cash", piece: v.piece, answers }).then((r) => r.said);
  const trip = async (name, x) => { assert.equal((await save_(w, OWNER, v, [{ do: "add", kind: "trip", values: { trip: name, ...x } }], [["trip"]])).status, 200); return got(name); }, got = async (name) => { const r = await row_(w, SAM, v, "trip", name); return [r.says, r.left]; };
  return { w, v, say, trip, got, past: async () => JSON.stringify(await w.good(SAM, { do: "history", piece: v.piece, n: v.n, kind: "trip" })) };
};
test("what was copied while a price was shown is hidden with it when the owner hides it, history too, and shown with it again", async () => {
  const { w, v, say, trip, got, past } = await SHOWN(); assert.match(await say({ "load.terms/boxes": "show" }), /^Sam can see 1 box of terms on loads\.$/);
  await trip("T1", { load: "J1", says: "J1, agreed $7,319 with Ana", left: 7319 }); assert.deepEqual(await got("T1"), ["J1, agreed $7,319 with Ana", 7319]); await trip("T2", { load: "J1", says: "half of it, 3660" }); await trip("T3", { load: "J2", says: "nothing to do with it" });
  const r = await row_(w, OWNER, v, "trip", "T1"); await save_(w, OWNER, v, [{ do: "edit", kind: "trip", key: r.key, values: { says: "gone out" }, was: { says: r.says } }], [["says"]], [{ says: "own" }]); assert.match(await past(), /agreed \$7,319/, "shown just now");
  assert.equal(await say({ "load.terms/boxes": "hide" }), "Hidden from Sam: 1 box of terms on loads, and 2 boxes elsewhere written from it: left on trips and says on trips."); assert.deepEqual([await got("T1"), await got("T2"), await got("T3")], [["gone out", null], [null, null], ["nothing to do with it", null]]); assert.doesNotMatch(await past(), /agreed|half of it/);
  assert.match(await say({ "load.terms/boxes": "show" }), /^Sam can see 1 box of terms on loads, and 2 boxes elsewhere written from it: /); assert.deepEqual([await got("T1"), await got("T2")], [["gone out", 7319], ["half of it, 3660", null]]);
  // answered, and hidden: ticked or not, a copy goes with the price
  await say({ "load.terms/boxes": "hide" }); await say(ticks((await w.open(OWNER, v)).said.beside)); assert.deepEqual([(await got("T1"))[1], (await got("T2"))[0], (await got("T3"))[0]], [null, null, null]); assert.match(await say({ "load.terms/boxes": "show" }), /and 1 box elsewhere that repeats it: left on trips\. 1 more box elsewhere written from it stays hidden: says on trips\./); assert.deepEqual([await got("T1"), await got("T2")], [["gone out", 7319], [null, null]]);
});
test("copies in another list, taken back or taken out, go with the price as well, and the press says where they are", async () => {
  const { w, say, trip, v, past } = await SHOWN(), wall = await w.write(WALL()); await w.good(OWNER, { do: "on", piece: wall.piece, n: wall.n }); await say({ "load.terms/boxes": "show" }); await trip("T1", { says: "7,319 net", bay: "7,319 flat", left: 7319 }); for (const [as, line] of [[OWNER, "1"], [SAM, "2"]]) await save_(w, as, wall, [{ do: "add", kind: "wall", values: { line, memo: "7,319 to Ana" } }], [["line"]]);
  const r = await row_(w, OWNER, v, "trip", "T1"), { save } = await w.good(OWNER, { do: "save", piece: v.piece, n: v.n, ops: [{ do: "edit", kind: "trip", key: r.key, values: { says: "gone" }, was: { says: r.says } }], hands: [["says"]] }); await w.good(OWNER, { do: "undo", piece: v.piece, n: v.n, save });
  assert.equal(await say({ "load.terms/boxes": "hide" }), "Hidden from Sam: 1 box of terms on loads, and 5 boxes elsewhere that repeat it: where from on trips, left on trips, says on trips and more."); const t = await row_(w, SAM, v, "trip", "T1"); assert.deepEqual([t.bay, t.left, t.says, (await row_(w, SAM, wall, "wall", "1")).memo, (await row_(w, SAM, wall, "wall", "2")).memo], [null, null, null, null, null]);
  await save_(w, OWNER, v, [{ do: "remove", kind: "trip", key: r.key }]); assert.doesNotMatch(await past() + JSON.stringify(await w.good(SAM, { do: "history", piece: wall.piece, n: wall.n, kind: "wall" })), /7,319/); assert.deepEqual((await w.open(OWNER, wall)).said.cash.map((x) => [x.id, x.state, x.n]), [["wall.memo/boxes", "hidden", 2]]);
});
test("the copies in one place are the owner's to show by themselves, and that speaks of those there are, until the price is hidden again", async () => {
  const { w, v, say, trip, got } = await SHOWN(), at = "trip.left/boxes", state = async () => (await w.open(OWNER, v)).said.cash.filter((x) => x.id === at).map((x) => [x.state, x.n]); await say({ "load.terms/boxes": "show" }); await trip("T1", { left: 7319 }); await say({ "load.terms/boxes": "hide" }); assert.deepEqual([await got("T1"), await state()], [[null, null], [["hidden", 1]]]);
  await say({ [at]: "show" }); assert.deepEqual([await got("T1"), await state()], [[null, 7319], [["shown", 1]]]); assert.doesNotMatch(await w.all(SAM, v), /7,?319/, "the price itself stays hidden"); await trip("T2", { load: "J1", left: 7319 }); assert.deepEqual([await got("T1"), await got("T2")], [[null, 7319], [null, null]], "written since");
  // written over by hand it stays hidden, until somebody who sees it empties it
  const over = async (left, was) => { const { key } = await row_(w, OWNER, v, "trip", "T2"); await save_(w, OWNER, v, [{ do: "edit", kind: "trip", key, values: { left }, was: { left: was } }], [["left"]]); return got("T2"); }; assert.deepEqual([await over(12, 7319), await over(null, 12), await over(13, null), await over(7319, 13)], [[null, null], [null, null], [null, 13], [null, null]]);
  await say({ "load.terms/boxes": "show" }); await say({ "load.terms/boxes": "hide" }); assert.deepEqual([await got("T1"), await got("T2")], [[null, null], [null, null]]);
});
test("what Sam's own screen wrote is theirs to read while nothing more is hidden: shown prices could be in it", async () => {
  const { w, v, say } = await SHOWN(), sams = async (trip, says) => { await save_(w, SAM, v, [{ do: "add", kind: "trip", values: { trip, says } }], [["trip"]]); }, reads = async (...xs) => Promise.all(xs.map(async (x) => (await row_(w, SAM, v, "trip", x)).says)); await sams("T0", "in at six"); await say(ticks((await w.open(OWNER, v)).said.beside)); await sams("T1", "out by noon"); assert.deepEqual(await reads("T0", "T1"), ["in at six", "out by noon"]);
  await say({ "load.terms/boxes": "show" }); await sams("T2", "seven three nineteen"); assert.deepEqual(await reads("T1", "T2"), ["out by noon", "seven three nineteen"]); await say({ "load.terms/boxes": "hide" }); assert.deepEqual(await reads("T2"), [null]); await sams("T3", "back at four"); assert.deepEqual(await reads("T3"), ["back at four"]);
});
test("money a later version hides again takes its copies with it, whatever was said of them before", async () => {
  const { w, v, add, got, say } = await FEED(), next = async (does, hide_money) => { const x = await w.write({ ...FEE(), does }, v.piece); await w.good(OWNER, { do: "on", piece: x.piece, n: x.n, hide_money }); v.n = x.n; await w.lets(v); return got("T1"); };
  assert.deepEqual(await add("T1", { load: "J1", left: 85 }), [null, null]); await say({ "trip.left/boxes": "show" }); assert.deepEqual(await got("T1"), [null, 85]); assert.deepEqual([await next("Shown.", []), await next("Hidden again.", ["warehouse"])], [[null, 85], [null, null]]);
});
test("in a draft too: what was typed or brought by a sheet is read once it is on, and what the code wrote is not", async () => {
  const w = await world(), v = await w.write(FEE()); await w.bring(OWNER, v, "Tag,Bay,Terms,Pallets\nS1,Dock 9,call first,4\n"); for (const [trip, hands] of [["T1", ["trip", "says"]], ["T2", ["trip"]]]) await w.good(OWNER, { do: "save", piece: v.piece, n: v.n, draft: true, ops: [{ do: "add", kind: "trip", values: { trip, says: "by the gate" } }], typed: [hands], hands: [hands], pressed: true });
  await w.good(OWNER, { do: "on", piece: v.piece, n: v.n, keep: true, pressed: "all", plain: [], hide_money: ["warehouse"], beside: ticks((await w.open(OWNER, v, { draft: true })).said.beside) }); await w.lets(v); const s1 = await row_(w, SAM, v, "load", "S1"); assert.deepEqual([s1.bay, s1.terms, (await row_(w, SAM, v, "trip", "T1")).says, (await row_(w, SAM, v, "trip", "T2")).says], ["Dock 9", "call first", "by the gate", null]);
});
test("a box written over all day keeps a bounded number of notes, and what repeats a price there is hidden still", async () => {
  const had = Array.from({ length: 200 }, (_, i) => noteOf("left", i, "t")), more = noteIn(had, "left", 7319, "cload.fee:abc"); assert.deepEqual([noteIn(had, "left", 5000, "t"), more, noteIn([...had, ...more], "left", 7320, "cload.fee:abd"), noteIn(had.slice(1), "left", 5000, "t").length], [[], ["by:left:*:cload.fee"], [], 1]); assert.deepEqual(notedOf({ books: [...had, ...more], row: { left: 12345 } }, "left").c, ["load.fee"]);
});
test("money in a piece nobody else opens is hidden from whoever another piece shows its lines to, and so is what its code wrote beside it", async () => {
  const w = await world(), m = { ...FEE(), open_to: [] }; m.changes = m.changes.map((c) => ({ ...c, roles: [] })); const v = await w.write(m); await w.good(OWNER, { do: "on", piece: v.piece, n: v.n });
  const board = await w.write({ name: "Board", does: "What goes out.", open_to: ["warehouse"], checks: [], adds: [], changes: [], reads: { trip: ["trip", "says"], load: ["tag", "fee"] } }); await w.good(OWNER, { do: "on", piece: board.piece, n: board.n }); await w.lets(board);
  await save_(w, OWNER, v, [{ do: "add", kind: "load", values: { tag: "J1", fee: 85 } }]); await save_(w, OWNER, v, [{ do: "add", kind: "trip", values: { trip: "T1", load: "J1", says: "half is 42.5" } }], [["trip", "load"]]);
  assert.equal((await row_(w, SAM, board, "load", "J1")).fee, null); assert.equal((await row_(w, SAM, board, "trip", "T1")).says, null);
});
