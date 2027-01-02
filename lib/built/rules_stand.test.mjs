// A rule that looks at what another piece keeps, when that piece changes (lib/built/rules_stand.js), and the list an owner reads before Turn it on (lib/built/listed.js).
// A tannery invented for this: one piece keeps the hides, another what is cut from them.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { newStore } from "../../scripts/trial/built_stores.mjs";
import { seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { checkedNow, madeDoor } from "./door.js";
import { listed } from "./listed.js";
import { keptBy, mapFor } from "./kept.js";
import { filesFor } from "./sample.mjs";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z"), shared = keptBy();
const load = () => mapFor(shared, { store: { stamp: async () => "1" }, clientId: "trial", now: NOW, read: async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup }) }), { map: MAP } = await load();
const OWNER = { seat: seatOf({ role: "owner" }), me: { id: "owner", name: "Ines" } }, T = (means, more = {}) => ({ type: "text", means, ...more }), all = (kind) => ({ kind, may: ["add", "edit", "remove"], roles: [] });
const HIDES = (props = {}, less = []) => ({ name: "Hides", does: "Keeps the hides.", adds: [{ id: "hide", name: "Hide", plural: "Hides", means: "one hide", key: "tag", properties: Object.fromEntries(Object.entries({ tag: T("its tag"), vet: T("the vet's number"), state: T("how it stands", { choices: ["ready", "wet"] }), area: { type: "number", unit: "sq ft", means: "how big" }, ...props }).filter(([p]) => !less.includes(p))) }], changes: [all("hide")] });
const VET = "No cutting a hide the vet hasn't seen.", WET = "No cutting a wet hide.", BIG = "No cutting a small hide.", R = (say, never, more = {}) => ({ kind: "strap", never, say, ...more }), RULES = [R(VET, [{ property: "hide.vet", op: "empty" }]), R(WET, [{ property: "hide.state", op: "=", value: "wet" }]), R(BIG, [{ property: "hide.area", op: "<", value: 4 }])];
const STRAPS = (rules = RULES, more = {}) => ({ name: "Straps", does: "Keeps what is cut.", reads: { hide: ["tag", "vet", "state", "area"] }, adds: [{ id: "strap", name: "Strap", plural: "Straps", means: "one strap", key: "strap", links: { hide: "hide" }, properties: { strap: T("which"), hide: T("the hide it is from") } }], changes: [all("strap")], rules, ...more });

async function world() {
  const store = newStore(); let at = NOW.getTime();
  const ask = (body) => madeDoor({ built: { store }, clientId: "trial", ...OWNER, at: NOW, load, people: async () => [], body }), good = async (body) => { const r = await ask(body); assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 700)); return r.body; };
  const tried = async (m, piece = null) => { const f = filesFor(m), c = await checkedNow(store, "trial", piece, f, MAP); return { c, put: async () => { const r = await store.addVersion("trial", { piece, manifest: c.manifest, files: f, at: new Date(at += 1000).toISOString() }); return { piece: r.piece.id, n: r.version.n }; } }; };
  const on = async (m, piece = null) => { const t = await tried(m, piece); assert.deepEqual(t.c.say ?? [], []); const v = await t.put(); return { ...v, ...(await good({ do: "on", ...v, keep: true, hide_money: [] })) }; };
  const save = (v, kind, values) => ask({ do: "save", piece: v.piece, n: v.n, ops: [{ do: "add", kind, values }] });
  const hides = await on(HIDES()), straps = await on(STRAPS()); for (const [tag, state, vet, area] of [["H1", "ready", "V-1", 20], ["H2", "wet", "V-2", 20]]) assert.equal((await save(hides, "hide", { tag, state, vet, area })).status, 200);
  const rulesOf = async () => (await good({ do: "open", piece: straps.piece })).said.rules;
  return { store, ask, good, tried, on, save, hides, straps, rulesOf };
}

test("another piece calls a choice something else: the rule follows it, both owners' screens say so, and it follows it back", async () => {
  const w = await world(); assert.equal((await w.save(w.straps, "strap", { strap: "A", hide: "H2" })).status, 422);
  const two = HIDES({ state: T("how it stands", { choices: ["ready", "soaking", "drying"], renamed: { wet: "soaking" } }) }), t = await w.tried(two, w.hides.piece); assert.ok(t.c.notes.some((x) => /looks for “soaking” where it looked for “wet”/.test(x)));
  const v = await t.put(), news = (await w.good({ do: "open", piece: v.piece, draft: true })).said.news; assert.ok(news.some((x) => x.includes(`“${WET}” in Straps looks for “soaking”`)), news.join("\n"));
  assert.match((await w.good({ do: "on", ...v, keep: true })).said, /in Straps looks for “soaking” where it looked for “wet”/);
  const r = await w.save(w.straps, "strap", { strap: "A", hide: "H2" }); assert.deepEqual([r.status, r.body.code], [422, "rule"], "the hide is as wet as it was"); assert.equal((await w.save(w.straps, "strap", { strap: "B", hide: "H1" })).status, 200);
  assert.equal((await w.rulesOf())[1].does, "any strap where the state of its hide is “soaking”");
  // and the version before comes back, with the rule
  const look = await w.good({ do: "back", piece: v.piece, look: true }); assert.ok(look.news.some((x) => /looks for “wet” where it looked for “soaking”/.test(x)), look.news.join("\n")); await w.good({ do: "back", piece: v.piece, n: look.n, now: look.now });
  assert.equal((await w.rulesOf())[1].does, "any strap where the state of its hide is “wet”"); assert.equal((await w.save(w.straps, "strap", { strap: "C", hide: "H2" })).status, 422);
});

test("what would leave a rule with nothing to hold doesn't go on, and says which rule of which piece: a choice dropped, a property gone, a unit changed", async () => {
  const w = await world(), say = async (m) => (await w.tried(m, w.hides.piece)).c.say?.join("\n") ?? ""; await w.ask({ do: "undo", piece: w.hides.piece, n: 1 });
  assert.match(await say(HIDES({ state: T("how it stands", { choices: ["ready", "resting"] }) })), /Straps holds the rule “No cutting a wet hide\.” With this on it could never hold: it looks at the state of hides, and it can never be "wet": its choices are "ready", "resting"/);
  assert.match(await say(HIDES({}, ["vet"])), /Straps holds the rule “No cutting a hide the vet hasn't seen\.”[^\n]*the vet's number of hides, which isn't kept any more/);
  assert.match(await say(HIDES({ area: { type: "number", unit: "sq m", means: "how big" } })), /No cutting a small hide|sq m/);
  // written past the check, it is still stopped at the press
  const bad = HIDES({}, ["vet"]), f = filesFor(bad), c = await checkedNow(newStore(), "trial", null, f, MAP), r = await w.store.addVersion("trial", { piece: w.hides.piece, manifest: c.manifest, files: f, at: new Date(NOW.getTime() + 9e6).toISOString() });
  const no = await w.ask({ do: "on", piece: w.hides.piece, n: r.version.n, keep: true }); assert.equal(no.status, 422); assert.match(no.body.say, /can't go on yet\. Straps holds the rule/); assert.equal((await w.good({ do: "open", piece: w.hides.piece })).n, 1);
});

test("a version put back brings rules that hold: one for a choice called something else follows it, and one for what is gone keeps it from coming back", async () => {
  const w = await world(); await w.on(STRAPS([RULES[0]]), w.straps.piece); const two = await w.on(HIDES({ state: T("how it stands", { choices: ["ready", "soaking"], renamed: { wet: "soaking" } }) }), w.hides.piece); assert.doesNotMatch(two.said, /Straps/);
  const back = async () => { const look = await w.ask({ do: "back", piece: w.straps.piece, look: true }); return look.status === 200 ? w.ask({ do: "back", piece: w.straps.piece, n: look.body.n, now: look.body.now }) : look; };
  assert.equal((await back()).status, 200); assert.equal((await w.rulesOf())[1].does, "any strap where the state of its hide is “soaking”"); assert.equal((await w.save(w.straps, "strap", { strap: "D", hide: "H2" })).status, 422);
  await w.on(STRAPS([RULES[0]]), w.straps.piece); for (const [a, b] of [["soaking", "resting"], ["resting", "done"]]) await w.on(HIDES({ state: T("how it stands", { choices: ["ready", b], renamed: { [a]: b } }) }), w.hides.piece); const no = await back(); assert.equal(no.status, 422); assert.match(no.body.say, /can't come back as it was\. Its rule “No cutting a wet hide\.” could never hold/);
});

test("a piece that a rule looks at is taken out: the owner is told what can't be held meanwhile, there and on the piece with the rule", async () => {
  const w = await world(), asked = await w.ask({ do: "out", piece: w.hides.piece }); assert.equal(asked.status, 409); assert.match(asked.body.ask, /^Straps reads hides from this one\./); const { said } = await w.good({ do: "out", piece: w.hides.piece, sure: true }); assert.match(said, /While it is out, Straps can't hold its rule “No cutting a wet hide\.”/); assert.match((await w.rulesOf())[1].off, /nothing keeps any more/);
});

test("a rule is told by what it does and never by what its writer calls it alone, and a change to it says what it was and what it is", async () => {
  const w = await world(), rules = await w.rulesOf(); assert.deepEqual(rules.map((r) => r.does), ["any strap where the vet's number of its hide is empty", "any strap where the state of its hide is “wet”", 'any strap where "how big" of its hide is under 4 sq ft']);
  const v = await (await w.tried(STRAPS([RULES[0], R(WET, [...RULES[1].never, { property: "strap", op: "=", value: "none" }]), RULES[2]]), w.straps.piece)).put(), news = (await w.good({ do: "open", piece: v.piece, draft: true })).said.news.join("\n");
  assert.match(news, /“No cutting a wet hide\.” is another one now\. It was: [^\n]*where the state of its hide is “wet”\. It is now: [^\n]*“wet”, and its strap is “none”\./);
  const no = (await w.tried(STRAPS([R(WET, [{ property: "hide.state", op: "=", value: "damp" }])]), w.straps.piece)).c.say.join("\n"); assert.match(no, /it can never be "damp"/, "a rule that could never hold isn't taken to begin with");
});

test("what is no part of a rule goes quiet with a word, and stops nothing: what another piece shows, and its line on Today", async () => {
  const w = await world(), WETS = { count: true, kind: "hide", by: "strap", where: [{ property: "state", op: "=", value: "wet" }], op: ">", value: 0 }, tied = (state) => { const m = HIDES({ strap: T("the strap it is for"), ...(state ? { state } : {}) }, state ? ["vet"] : []); m.adds[0].links = { strap: "strap" }; m.reads = { strap: ["strap"] }; return m; };
  await w.on(STRAPS([RULES[2]]), w.straps.piece); await w.on(tied(), w.hides.piece); await w.on(STRAPS([RULES[2]], { reads: { hide: ["tag", "vet", "state", "area", "strap"] }, today: [{ kind: "strap", when: [WETS], title: "{strap} has a wet hide" }] }), w.straps.piece);
  const t = await w.tried(tied(T("how it stands", { choices: ["ready", "resting"] })), w.hides.piece); const notes = [...(t.c.notes ?? [])].join("\n");
  assert.match(notes, /Straps shows the vet's number of hides, which this doesn't keep any more/); assert.match(notes, /Straps has a line on Today that goes quiet with this: it looks at the state of hides, and it can never be "wet"/);
});

test("sixty alike are one line, and what is unlike them stands in sight before it: another price, one from another choice, one with money in its words", () => {
  const def = { name: "Order", plural: "Orders", key: "no", properties: { no: T("its number"), price: { type: "number", unit: "$", means: "what we charge" }, state: T("where", { choices: ["Open", "Held", "Done"] }), note: T("a note") } }, defs = new Map([["order", def]]), said = (x) => x;
  const x = (i, values, more = {}) => ({ id: `order/${i}`, kind: "order", name: `R${i}`, did: "changed", values, ...more }), done = (was) => ({ p: "state", was, now: "Done" }), many = Array.from({ length: 60 }, (_, i) => x(i, [done("Open")]));
  const got = listed([...many, x(90, [{ p: "price", was: 1200, now: 12 }]), x(91, [done("Held")]), x(92, [{ p: "note", was: null, now: "they still owe $400" }, done("Open")])], defs, said);
  assert.deepEqual([got.n, got.alike.length, got.alike[0].ids.length, got.alike[0].says.n], [63, 1, 60, "60"]); assert.deepEqual(got.of.map((y) => y.name), ["R90", "R92", "R91"]); assert.ok(got.of.every((y) => !y.fold));
  // a price among six hundred new ones is never cut, and never behind a press
  const all_ = listed([...Array.from({ length: 600 }, (_, i) => x(i, [{ p: "no", was: null, now: `N${i}`, fresh: true }], { did: "added" })), x(999, [{ p: "price", was: 5, now: 6 }])], defs, said); assert.equal(all_.of[0].name, "R999"); assert.equal(all_.of.length, 500); assert.equal(all_.of.filter((y) => !y.fold).length, 41);
  // the same change to money, over and over, is still told one by one
  assert.equal(listed(many.map((y) => ({ ...y, values: [{ p: "price", was: 10, now: 1 }] })), defs, said).alike, undefined);
});
