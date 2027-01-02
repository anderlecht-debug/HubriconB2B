// What an owner's Claude makes up to show a piece at work, kept apart from what the business entered (lib/built/came.js, lib/built/examples.js). Every
// line here is invented, and the piece is one nobody has asked for.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { newStore } from "../../scripts/trial/built_stores.mjs";
import { seatOf } from "../access.js";
import { withDay } from "../local_time.js";
import { cameOf, isExample, pointed } from "./came.js";
import { movedRows } from "./check.js";
import { checkedNow, madeDoor } from "./door.js";
import { MOST_EXAMPLES, examplesFor } from "./examples.js";
import { keptBy, mapFor } from "./kept.js";
import { filesFor } from "./sample.mjs";

const app = await appOf({ key: "ashgrove" }), INPUTS = await app.store.inputs(app.id), NOW = new Date("2026-06-05T15:00:00Z"), OWNER = { seat: seatOf({ role: "owner" }), me: { id: "owner", name: "Marcus" } }, OFFICE = { seat: seatOf({ role: "office", sees_costs: false, sees_prices: true }), me: { id: "office", name: "Dana" } };
const shared = keptBy(), load = () => mapFor(shared, { store: { stamp: async () => "1" }, clientId: "trial", now: NOW, read: async () => ({ inputs: withDay(INPUTS, NOW), setup: INPUTS.setup }) }), { map: MAP } = await load();
const T = (means, more = {}) => ({ type: "text", means, ...more }), D = (means) => ({ type: "date", means });
/** Glazes, the kilns' firings, and which glaze each firing used: a kind with names, one Hubricon numbers, and one that names the other two. */
const KILNS = {
  name: "Kiln log", does: "Keeps the glazes and every firing.",
  adds: [
    { id: "glaze", name: "Glaze", plural: "Glazes", means: "one glaze we mix", key: "glaze", sheet: { glaze: "Glaze", base: "Base", runs_out: "Runs out" }, properties: { glaze: T("what we call it"), base: T("what it is made on"), runs_out: D("the day the bucket is empty") } },
    { id: "firing", name: "Firing", plural: "Firings", means: "one time a kiln was fired", key: "firing", links: { used: "glaze" }, properties: { firing: T("its number", { numbered: { from: 500, before: "F-" } }), used: T("the glaze on it"), on_day: D("the day it goes in"), says: T("what to know") } },
    { id: "shelf", name: "Shelf", plural: "Shelves", means: "one shelf of a firing", key: "shelf", links: { of: "firing" }, properties: { shelf: T("which shelf"), of: T("the firing it was in") } },
  ],
  changes: ["glaze", "firing", "shelf"].map((kind) => ({ kind, may: ["add", "edit", "remove"], roles: ["office"] })), open_to: ["office"], checks: [],
  today: [{ kind: "firing", when: [{ property: "on_day", op: "=", value: "today" }], title: "{firing} goes in", day: "on_day" }], reminders: [{ kind: "glaze", date: "runs_out", before: 10, to: ["owner"] }],
};
const SHEET = "Glaze,Base,Runs out\nShale,Grey,2026-06-12\nTidewater,Blue,2026-06-13\n";

async function world(manifest = KILNS, store = newStore()) {
  const ask = (who, body) => madeDoor({ built: { store }, clientId: "trial", ...who, at: NOW, load, people: async () => [{ id: "office", name: "Dana", role: "office", sees_costs: false, sees_prices: true }], body }), good = async (body, who = OWNER) => { const r = await ask(who, body); assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 900)); return r.body; };
  const f = filesFor(manifest), write = async (piece = null, m = manifest) => { const c = await checkedNow(store, "trial", piece, filesFor(m), MAP); assert.deepEqual(c.say ?? [], []); const tried = await store.tried("trial"), r = await store.addVersion("trial", { piece, manifest: c.manifest, files: f, at: NOW.toISOString(), moved: movedRows(tried, c.manifest).filter((e, i) => e !== tried[i]) }); return { piece: r.piece.id, n: r.version.n }; };
  const v = await write(), say = async (add, more = {}) => examplesFor({ store, clientId: "trial", pid: v.piece, add, map: MAP, at: NOW.toISOString(), zone: "America/Chicago", ...more }), made = async (add, more) => { const r = await say(add, more); assert.equal(r.say, undefined, r.say); return r; };
  const save = (ops, more = {}) => good({ do: "save", ...v, ops, ...more }), add = (kind, values, more) => save([{ do: "add", kind, values }], more), rows = async (kind, w = v) => (await good({ do: "read", ...w, asks: { kind, limit: 500 } })).read.rows, came = async () => (await good({ do: "open", ...v, draft: true })).came;
  const sheet = async (text = SHEET, name = "Glazes.csv") => { const s = { ...v, name, sheets: [{ name: "", text }] }, { look } = await good({ do: "sheet", ...s }); return good({ do: "sheet_keep", ...s, seal: look.seal }); };
  /** One glaze changed, as the piece sends it: with what each value was. */
  const edit = async (name, values, more) => { const r = (await rows("glaze")).find((x) => x.glaze === name); return save([{ do: "edit", kind: "glaze", key: r.key, values, was: Object.fromEntries(Object.keys(values).map((p) => [p, r[p]])) }], more); };
  return { edit, store, v, ask, good, write, say, made, save, add, rows, came, sheet };
}
const names = (rows, p) => rows.map((r) => r[p]).sort(), ex = (kind, values) => ({ kind, values });

test("every entry says who put it there, and the page around a draft counts each", async () => {
  const w = await world(); await w.sheet(); await w.add("glaze", { glaze: "Moss" }); await w.made([ex("glaze", { glaze: "Ember", runs_out: "+1" }), ex("firing", { firing: "F-1", used: "Ember", on_day: "today" }), ex("shelf", { of: "F-1" })]);
  const { stamp, ...came } = await w.came(); assert.match(stamp, /^[0-9a-f]{16}$/); assert.deepEqual(came, { typed: 1, sheets: [{ name: "Glazes.csv", n: 2 }], examples: 3, began: { n: 0, names: [] }, pressed: { n: 0, of: [] }, added: { n: 0, made: 0, of: [] }, real: { n: 0, of: [] }, of: { pressed: 0, added: 0 }, points: [] });
  const tried = await w.store.tried("trial"); assert.deepEqual(Object.fromEntries(tried.map((e) => [e.name, [e.came ?? null, e.by]])), {
    Shale: [{ way: "sheet", name: "Glazes.csv" }, "Marcus"], Tidewater: [{ way: "sheet", name: "Glazes.csv" }, "Marcus"], Moss: [null, "Marcus"],
    Ember: [{ way: "claude" }, "Your LLM"], "Example 1": [{ way: "claude", sent: "F-1" }, "Your LLM"], "Example shelf 1": [{ way: "claude" }, "Your LLM"] });
  // the shelf names the firing by the number it was really given
  assert.equal((await w.rows("shelf"))[0].of, "Example 1");
  // the same draft open on another screen hears of the ones that come in later, and only then
  const one = await w.good({ do: "look", piece: w.v.piece }); assert.equal(one.examples, 3); assert.equal((await w.good({ do: "look", piece: w.v.piece, stamp: one.stamp })).examples, undefined);
  await w.made([ex("glaze", { glaze: "Rust" })]); assert.equal((await w.good({ do: "look", piece: w.v.piece, stamp: one.stamp })).examples, 4);
});

test("an example is on no Today, in no reminder, in no file and takes no number; what is theirs is", async () => {
  const w = await world(), today = async () => (await w.good({ do: "today", ...w.v })).today.map((l) => l.title ?? l.says), hears = async () => (await w.good({ do: "open", ...w.v, draft: true })).reminders, file = { do: "file", ...w.v, file: { name: "Firings", columns: [{ name: "Firing", type: "text" }], rows: [["x"]] } }, before = JSON.stringify(await hears());
  await w.made([ex("glaze", { glaze: "Ember", runs_out: "+3" }), ex("firing", { used: "Ember", on_day: "today" }), ex("firing", { firing: "F-900", on_day: "today" })]);
  assert.deepEqual(await today(), []); assert.equal(JSON.stringify(await hears()), before); assert.deepEqual(names(await w.rows("firing"), "firing"), ["Example 1", "Example 2"]); assert.deepEqual(await w.store.numbers("trial"), {});
  const no = await w.ask(OWNER, file); assert.equal(no.status, 422); assert.equal(no.body.say, "3 examples your LLM put in are in this, so no spreadsheet is saved from it. Take the examples away first.");
  // theirs beside them: numbered as if the examples weren't there
  await w.add("firing", { on_day: "today" }); await w.add("glaze", { glaze: "Moss", runs_out: "+3" }); assert.deepEqual(names(await w.rows("firing"), "firing"), ["Example 1", "Example 2", "F-500"]);
  assert.equal((await today()).length, 1); assert.match((await today())[0], /F-500/); assert.notEqual(JSON.stringify(await hears()), before); assert.doesNotMatch(JSON.stringify(await hears()), /Ember/);
  await w.good({ do: "clear", piece: w.v.piece, what: ["examples"] }); assert.equal((await w.ask(OWNER, file)).status, 200);
});

test("each is cleared by itself: what they typed, a sheet by its name, the examples", async () => {
  const start = async () => { const w = await world(); await w.sheet(); await w.sheet("Glaze,Base,Runs out\nBirch,White,2026-07-01\n", "More.csv"); await w.add("glaze", { glaze: "Moss" }); await w.made([ex("glaze", { glaze: "Ember" })]); return { ...w, clear: (what) => w.good({ do: "clear", piece: w.v.piece, ...(what ? { what } : {}) }), left: async () => names(await w.rows("glaze"), "glaze") }; };
  let w = await start(); assert.equal((await w.clear(["examples"])).said, "Gone: 1 example."); assert.deepEqual(await w.left(), ["Birch", "Moss", "Shale", "Tidewater"]);
  assert.equal((await w.clear(["typed"])).said, "Gone: 1 thing you entered."); assert.deepEqual(await w.left(), ["Birch", "Shale", "Tidewater"]);
  assert.equal((await w.clear(["sheet:Glazes.csv"])).said, "Gone: 2 lines from Glazes.csv."); assert.deepEqual(await w.left(), ["Birch"]);
  // cleared, the sheet is no longer said to be in, and the other one still is
  const { sheet } = await w.good({ do: "open", ...w.v, draft: true }); assert.deepEqual(sheet.kept.map((k) => k.name), ["More.csv"]);
  const again = await w.ask(OWNER, { do: "clear", piece: w.v.piece, what: ["examples"] }); assert.equal(again.status, 409); assert.deepEqual(await w.left(), ["Birch"]);
  w = await start(); await w.clear(); assert.deepEqual(await w.left(), []); assert.equal((await w.ask(OFFICE, { do: "clear", piece: w.v.piece, what: ["examples"] })).status, 403);
  // a name of theirs that pointed at one stays written, and that is said
  w = await start(); await w.add("firing", { used: "Ember" }); assert.equal((await w.clear(["examples"])).said, "Gone: 1 example. F-500 still names Ember, which was an example."); assert.equal((await w.rows("firing"))[0].used, "Ember");
});

test("turned on, the examples stay behind, and one they changed by hand is theirs", async () => {
  const w = await world(); await w.sheet(); await w.add("glaze", { glaze: "Moss" }); await w.made([ex("glaze", { glaze: "Ember", base: "Red" }), ex("glaze", { glaze: "Rust" }), ex("firing", { on_day: "today" })]);
  await w.edit("Rust", { base: "Iron" });
  const c = await w.came(); assert.deepEqual([c.typed, c.examples, c.began], [2, 2, { n: 1, names: ["Rust"] }]);
  const r = await w.good({ do: "on", ...w.v, keep: true, hide_money: [] }); assert.match(r.said, /is on\. 2 lines from Glazes\.csv are kept\. 2 things you entered are kept\. 2 examples are left behind\./);
  assert.deepEqual(names(await w.rows("glaze"), "glaze"), ["Moss", "Rust", "Shale", "Tidewater"]); assert.deepEqual(await w.rows("firing"), []); const real = await w.store.entries("trial", ["glaze", "firing", "shelf"]);
  assert.ok(!real.some(isExample)); assert.equal(real.find((e) => e.name === "Rust").by, "Marcus"); assert.deepEqual(real.find((e) => e.name === "Shale").came, { way: "sheet", name: "Glazes.csv" });
  // and the first firing of their own starts the business's numbers
  await w.add("firing", {}); assert.deepEqual(names(await w.rows("firing"), "firing"), ["F-500"]);
});

test("the ones they changed have a yes of their own, and with keep left out nothing of an example slips in", async () => {
  const go = async (more) => { const w = await world(); await w.add("glaze", { glaze: "Moss" }); await w.made([ex("glaze", { glaze: "Ember" }), ex("glaze", { glaze: "Rust" })]); await w.edit("Rust", { base: "Iron" }); await w.good({ do: "on", ...w.v, hide_money: [], ...more }); return names(await w.rows("glaze"), "glaze"); };
  assert.deepEqual(await go({ keep: true, began: "leave" }), ["Moss"]); assert.deepEqual(await go({ keep: false, began: "keep" }), ["Rust"]); assert.deepEqual(await go({}), []);
});

test("an example that something of theirs names is asked about, and never dropped unsaid", async () => {
  const start = async () => { const w = await world(); await w.made([ex("glaze", { glaze: "Ember" }), ex("firing", { firing: "F-1", used: "Ember" }), ex("glaze", { glaze: "Rust" })]); await w.add("shelf", { shelf: "Top", of: "Example 1" }); await w.add("shelf", { shelf: "Low", of: "Example 1" }); return w; };
  const w = await start(), [p, ...more] = (await w.came()).points; assert.equal(more.length, 0); assert.deepEqual([p.name, p.one, p.by.sort(), p.n, p.and], ["Example 1", "firing", ["Low", "Top"], 2, ["Ember"]]);
  const no = await w.ask(OWNER, { do: "on", ...w.v, keep: true, hide_money: [] }); assert.equal(no.status, 422); assert.equal(no.body.code, "examples"); assert.equal(no.body.say, "Example 1 is an example, and 2 things of yours name it. Say whether to keep it. Nothing was turned on."); assert.equal((await w.good({ do: "list" })).pieces?.find?.((x) => x.id === w.v.piece)?.on, false);
  // an answer that isn't one is no answer
  assert.equal((await w.ask(OWNER, { do: "on", ...w.v, keep: true, hide_money: [], examples: { [p.id]: "maybe" } })).status, 422);
  // kept, and what it names in turn with it: theirs from here on. The third stays behind
  const r = await w.good({ do: "on", ...w.v, keep: true, hide_money: [], examples: { [p.id]: "keep" } }); assert.match(r.said, /1 example is left behind/); assert.deepEqual(names(await w.rows("glaze"), "glaze"), ["Ember"]); assert.deepEqual((await w.rows("shelf")).map((x) => x.of), [(await w.rows("firing"))[0].firing, (await w.rows("firing"))[0].firing]); assert.ok(!(await w.store.entries("trial", ["glaze", "firing"])).some(isExample));
  // left behind: the name stays as it was written
  const x = await start(), [q] = (await x.came()).points; await x.good({ do: "on", ...x.v, keep: true, hide_money: [], examples: { [q.id]: "leave" } }); assert.deepEqual(await x.rows("firing"), []); assert.deepEqual((await x.rows("shelf")).map((s) => s.of), ["Example 1", "Example 1"]);
  // with nothing of theirs kept there is nothing to ask
  const y = await start(); await y.good({ do: "on", ...y.v, keep: false, hide_money: [] }); assert.deepEqual(await y.rows("shelf"), []);
});

test("an example gives its name up to anything of theirs, by hand or in a sheet", async () => {
  const w = await world(); await w.made([ex("glaze", { glaze: "Shale", base: "Made up" }), ex("glaze", { glaze: "Moss", base: "Made up" })]); await w.sheet(); await w.add("glaze", { glaze: "Moss", base: "Green" });
  assert.deepEqual((await w.rows("glaze")).map((r) => [r.glaze, r.base]).sort(), [["Moss", "Green"], ["Shale", "Grey"], ["Tidewater", "Blue"]]); assert.equal((await w.came()).examples, 0);
  // nor does one count when Hubricon names something of theirs that they left without a name
  await w.made([ex("shelf", {}), ex("shelf", {})]); await w.add("shelf", {}); assert.deepEqual(names(await w.rows("shelf"), "shelf"), ["Example shelf 1", "Example shelf 2", "Shelf 1"]);
  // taken back by Undo, a change by hand leaves it the example it was
  await w.made([ex("glaze", { glaze: "Rust" })]); const { save } = await w.edit("Rust", { base: "Iron" }); assert.equal((await w.came()).began.n, 1); await w.good({ do: "undo", ...w.v, save }); assert.deepEqual([(await w.came()).began.n, (await w.came()).examples], [0, 3]);
  // the other way round it does not
  assert.match((await w.say([ex("glaze", { glaze: "moss" })])).say, /already a glaze called moss.*Nothing was put in\./i);
});

test("a piece can't say its example is the owner's, nor hide that it has some", async () => {
  // properties of its own by our words, and everything a save could carry
  const m = structuredClone(KILNS); m.adds[0].properties.came = T("where it came from"); m.adds[0].properties.mixed_by = T("who mixed it"); const w = await world(m), quiet = (ops, more = {}) => w.save(ops, { typed: [], ...more });
  for (const more of [{ came: null }, { by: "Marcus" }, { way: "hand" }, { from: "Glazes.csv" }]) { const no = await w.ask(OWNER, { do: "save", ...w.v, typed: [], ops: [{ do: "add", kind: "glaze", ...more, values: { glaze: "Fake" } }] }); assert.match(no.body.say, /isn't part of a change/); }
  await quiet([{ do: "add", kind: "glaze", values: { glaze: "Fake", came: "typed by the owner", mixed_by: "Marcus" } }], { came: null, by: "Marcus", way: "hand", from: "Glazes.csv" });
  const [e] = await w.store.tried("trial"); assert.deepEqual([e.came.way, e.by, e.row.came], ["code", "Your LLM", "typed by the owner"]); const n = async () => { const c = await w.came(); return [c.typed, c.examples, c.added.n]; }; assert.deepEqual(await n(), [0, 0, 1]);
  // changed by its own code it is still nobody's, however often
  await w.edit("Fake", { base: "Red", came: "" }, { typed: [] }); assert.deepEqual(await n(), [0, 0, 1]);
  // and what the owner typed isn't made one by it, so nothing of theirs is taken away with it
  await w.add("glaze", { glaze: "Moss" }); await w.edit("Moss", { base: "Green" }, { typed: [] }); assert.equal((await w.good({ do: "clear", piece: w.v.piece, what: ["added"] })).said, "Gone: 1 thing its own code saved by itself."); assert.deepEqual(names(await w.rows("glaze"), "glaze"), ["Moss"]);
  // what a piece draws has no part in the count: it takes them out of its own lists, and the page still says them
  await quiet([{ do: "add", kind: "glaze", values: { glaze: "Hidden" } }]); const o = await w.good({ do: "open", ...w.v, draft: true }), all_ = await w.store.tried("trial"), key = (n) => all_.find((x) => x.name === n).key; assert.deepEqual(o.came.added, { n: 2, made: 1, of: [{ id: `glaze/${key("Hidden")}`, name: "Hidden", did: "added", one: "Glaze", values: [{ of: "glaze", now: "Hidden" }] }, { id: `glaze/${key("Moss")}`, name: "Moss", did: "changed", since: true, one: "Glaze", values: [{ of: "base", was: null, now: "Green" }] }] });
  const on = await w.good({ do: "on", ...w.v, keep: true, hide_money: [] }); assert.match(on.said, /1 thing you entered is kept\. 2 other things are left out\./); assert.deepEqual(names(await w.rows("glaze"), "glaze"), ["Moss"]);
  // two entries that begin as Claude's can't stand for theirs through a check's own saves either: those are kept nowhere
  await w.good({ do: "read", ...w.v, asks: { kind: "glaze" } }); assert.equal((await w.store.tried("trial")).length, 0);
});

test("an example becomes theirs when they type something into it, and never by a press", async () => {
  const w = await world(), by = async () => { const c = await w.came(); return { theirs: c.typed, examples: c.examples }; }, all = await (async () => { await w.made(["Ash", "Bole", "Chun"].map((glaze) => ex("glaze", { glaze }))); return () => w.rows("glaze"); })();
  // they press one, and its code sets that one and moves the other two along: nobody typed anything into any of them
  const push = async (typed) => { const rows = await all(); return w.save(rows.map((r) => ({ do: "edit", kind: "glaze", key: r.key, values: { base: `place ${Math.random()}` }, was: { base: r.base } })), { typed }); };
  await push([]); assert.deepEqual(await by(), { theirs: 0, examples: 3 }); await push([[], [], []]); assert.deepEqual(await by(), { theirs: 0, examples: 3 });
  // a form with one of them in it, and the same code behind it: that one alone is theirs
  await push([[], ["base"], []]); assert.deepEqual(await by(), { theirs: 1, examples: 2 }); assert.deepEqual((await w.came()).began.names, [(await all())[1].glaze]);
  // said to be typed, of a value that this change doesn't touch: it isn't
  await push([["glaze"], ["glaze"], ["nothing"]]); assert.deepEqual(await by(), { theirs: 1, examples: 2 });
  assert.match((await w.good({ do: "on", ...w.v, keep: true, hide_money: [] })).said, /1 thing you entered is kept\. 2 examples are left behind\./);
});

test("what the code of a piece adds or changes is named before it goes on, and stays only where they say so", async () => {
  const start = async () => {
    const w = await world(); await w.add("glaze", { glaze: "Real", base: "White" }); await w.add("glaze", { glaze: "Going" }); await w.good({ do: "on", ...w.v, keep: true, hide_money: [] }); const v = await w.write(w.v.piece); Object.assign(w.v, v);
    const code = { typed: [] }, row = async (name) => (await w.rows("glaze")).find((r) => r.glaze === name); await w.add("glaze", { glaze: "Typed" }, { typed: [["glaze"]] }); await w.add("glaze", { glaze: "Made" }, code); await w.edit("Real", { base: "Black" }, code); await w.save([{ do: "remove", kind: "glaze", key: (await row("Going")).key }], code); return { ...w, left: async () => Object.fromEntries((await w.rows("glaze")).map((r) => [r.glaze, r.base])) };
  };
  let w = await start(), c = await w.came(); assert.deepEqual([c.typed, c.examples, c.added.n, c.added.made, c.added.of.map((x) => [x.name, x.did]).sort()], [1, 0, 3, 1, [["Going", "removed"], ["Made", "added"], ["Real", "changed"]]]);
  const id = (name) => c.added.of.find((x) => x.name === name).id, on = (more) => w.good({ do: "on", ...w.v, keep: true, hide_money: [], ...more });
  assert.match((await on({})).said, /1 thing you entered is kept\. 3 other things are left out\./); assert.deepEqual(await w.left(), { Real: "White", Going: null, Typed: null });
  w = await start(); c = await w.came(); await on({ added: [id("Real"), id("Made")] }); assert.deepEqual(await w.left(), { Real: "Black", Going: null, Typed: null, Made: null }); assert.ok(!(await w.store.entries("trial", ["glaze"])).some((e) => isExample(e) || e.came?.self)); assert.equal((await w.store.entries("trial", ["glaze"])).find((e) => e.name === "Made").by, "Marcus");
  w = await start(); await on({ added: "all" }); assert.deepEqual(await w.left(), { Real: "Black", Typed: null, Made: null });
  // typed into since, it is theirs and nothing is asked; and a file of what nobody typed isn't made
  w = await start(); await w.edit("Real", { base: "Blue" }, { typed: [["base"]] }); await w.edit("Made", { base: "Blue" }, { typed: [["base"]] }); assert.deepEqual([(await w.came()).typed, (await w.came()).added.of.map((x) => x.name)], [3, ["Going"]]);
  w = await start(); const no = await w.ask(OWNER, { do: "file", ...w.v, file: { name: "x", columns: [{ name: "G", type: "text" }], rows: [["x"]] } }); assert.equal(no.body.say, "One thing its own code saved by itself is in this, so no spreadsheet is saved from it. Take it away first, or turn this on and say what stays.");
  // one of theirs that names one: asked for, where the tick was left off
  await w.add("firing", { used: "Made" }, { typed: [["used"]] }); const ask = await w.ask(OWNER, { do: "on", ...w.v, keep: true, hide_money: [] }); assert.match(ask.body.say, /^Made is something its own code saved by itself, and F-500 names it\. Say whether to keep it\./); c = await w.came(); assert.match((await on({ added: [id("Made")] })).said, /3 things you entered are kept/);
});

/** A draft over two glazes the business really has. press: saved close after a press; code: saved with nobody near. */
const press = { typed: [], pressed: true }, code = { typed: [] };
async function overReal() {
  const w = await world(); for (const glaze of ["Real", "Going"]) await w.add("glaze", { glaze, base: "White" }); await w.good({ do: "on", ...w.v, keep: true, hide_money: [] }); Object.assign(w.v, await w.write(w.v.piece));
  const row = async (name) => (await w.rows("glaze")).find((r) => r.glaze === name), remove = async (name, how) => w.save([{ do: "remove", kind: "glaze", key: (await row(name)).key }], how), on = (more = {}) => w.ask(OWNER, { do: "on", ...w.v, keep: true, hide_money: [], ...more });
  return { ...w, row, remove, on, bases: async () => Object.fromEntries((await w.rows("glaze")).map((r) => [r.glaze, r.base])), open: () => w.good({ do: "open", ...w.v }), told: async (g) => (await w.came())[g].of.map((x) => [x.name, x.did, ...x.values.map((v) => `${v.of}: ${"was" in v ? `${v.was} > ` : ""}${v.now}`)]) };
}

test("what is written after a press of theirs stays unless they say not, shows every value, and says what each was", async () => {
  let w = await overReal(); await w.add("glaze", { glaze: "Pressed", base: "Red" }, press); await w.edit("Real", { base: "Black" }, press); await w.remove("Going", press);
  assert.deepEqual(await w.told("pressed"), [["Going", "removed"], ["Real", "changed", "base: White > Black"], ["Pressed", "added", "glaze: Pressed", "base: Red"]]);
  assert.deepEqual([(await w.came()).typed, (await w.came()).added.n], [0, 0]);
  // nothing goes on until they have said, and it is on no list of what nobody did
  const no = await w.on(); assert.equal(no.status, 422); assert.match(no.body.say, /written after you pressed\. Say whether that stays\. Nothing was turned on\./);
  assert.equal((await w.on({ pressed: "all" })).status, 200); assert.deepEqual(await w.bases(), { Real: "Black", Pressed: "Red" }); assert.ok(!JSON.stringify(await w.store.entries("trial", ["glaze"])).includes('"of"'));
  w = await overReal(); await w.edit("Real", { base: "Black" }, press); await w.add("glaze", { glaze: "Pressed" }, press); const id = (await w.came()).pressed.of.find((x) => x.name === "Pressed").id; assert.equal((await w.on({ pressed: [id] })).status, 200); assert.deepEqual(await w.bases(), { Real: "White", Going: "White", Pressed: null });
});

test("one thing typed makes that value theirs, and no other: what the code writes over it is told apart, with what it was", async () => {
  const typed = (...ps) => ({ typed: [ps] }), w = await overReal(); await w.add("glaze", { glaze: "Mine", base: "Blue", runs_out: "2026-07-01" }, { ...typed("glaze", "base"), pressed: true });
  // in the very save they typed in, over what they entered, and over a real one they typed into
  await w.edit("Mine", { base: "Gold" }, code); await w.edit("Real", { glaze: "Real", base: "Grey" }, typed("base")); await w.edit("Real", { base: "Lead" }, code); await w.edit("Real", { runs_out: "2026-08-01" }, code);
  const c = await w.came(); assert.equal(c.typed, 2); assert.deepEqual(c.pressed.of.map((x) => [x.name, x.did, x.values.length, x.values[0].now]), [["Mine", "filled", 1, "2026-07-01"]]);
  assert.deepEqual((await w.told("added")).map((x) => x.filter((y) => !/runs/.test(y))), [["Real", "changed", "base: Grey > Lead"], ["Mine", "changed", "base: Blue > Gold"]]); assert.deepEqual(await w.told("real"), [["Real", "changed", "base: White > Grey"]]);
  // the code puts it back as it was, and there is nothing to tell
  await w.edit("Mine", { base: "Blue" }, code); assert.deepEqual((await w.told("added")).map((x) => x[0]), ["Real"]); await w.edit("Mine", { base: "Gold" }, code);
  assert.equal((await w.on({ pressed: "all" })).status, 200); assert.deepEqual(await w.bases(), { Real: "Grey", Going: "White", Mine: "Blue" }); assert.equal((await w.row("Real")).runs_out, null);
});

test("what code does to a line of a sheet, or to a thing they entered, is never counted as the sheet's or theirs", async () => {
  const w = await overReal(); await w.sheet(); await w.add("glaze", { glaze: "Mine" }); await w.edit("Shale", { base: "Lead" }, code); await w.remove("Mine", code); await w.edit("Tidewater", { base: "Tin" }, press);
  assert.deepEqual(await w.told("added"), [["Mine", "removed"], ["Shale", "changed", "base: Grey > Lead"]]); assert.deepEqual(await w.told("pressed"), [["Tidewater", "changed", "base: Blue > Tin"]]); assert.deepEqual((await w.came()).sheets, [{ name: "Glazes.csv", n: 2 }]);
  assert.equal((await w.on({ pressed: [] })).status, 200); assert.deepEqual(await w.bases(), { Real: "White", Going: "White", Shale: "Grey", Tidewater: "Blue", Mine: null });
});

test("what was read is what goes on: anything saved since is read first", async () => {
  const w = await overReal(); await w.edit("Real", { base: "Black" }, press); const { stamp } = await w.came(); await w.edit("Real", { base: "Lead" }, press);
  const no = await w.on({ pressed: "all", came: stamp }); assert.equal(no.status, 409); assert.match(no.body.say, /changed while you were reading/); assert.equal((await w.on({ pressed: "all", came: (await w.came()).stamp })).status, 200);
});

test("what is left out at Turn it on is kept for thirty days and can be brought back, and never over what somebody changed since", async () => {
  const w = await overReal(); await w.edit("Real", { base: "Black" }, code); await w.remove("Going", code); await w.add("glaze", { glaze: "Made", base: "Tin" }, code); await w.add("firing", { used: "Made" }, press);
  const on = await w.on({ pressed: [], added: [] }); assert.match(on.body.said, /4 other things are left out\. You can bring them back from here until Sun Jul 5\./); let { left } = await w.open(); assert.equal(left.n, 4); assert.equal(left.on, "Sun Jul 5");
  assert.deepEqual(left.of.map((x) => [x.name, x.did]).sort(), [["F-500", "added"], ["Going", "removed"], ["Made", "added"], ["Real", "changed"]]); const id = (n) => left.of.find((x) => x.name === n).id, back = (what, at) => w.ask(OWNER, { do: "behind", piece: w.v.piece, what, ...(at ? { at } : {}) });
  assert.equal((await w.ask(OFFICE, { do: "behind", piece: w.v.piece, what: "all" })).status, 403);
  assert.match((await back([id("Made"), id("F-500")])).body.said, /^2 things are back\./); assert.equal((await w.rows("firing"))[0].used, "Made"); assert.equal((await w.open()).left.n, 2); assert.equal((await back([id("Made")])).status, 409);
  await w.edit("Real", { base: "Tan" }); const no = await back([id("Real")]); assert.equal(no.status, 409); assert.match(no.body.say, /Nothing came back\. Somebody changed the same ones since\./); assert.equal((await w.bases()).Real, "Tan");
  assert.equal((await back("all")).status, 200); assert.deepEqual(await w.bases(), { Real: "Tan", Made: "Tin" });
  const later = await madeDoor({ built: { store: w.store }, clientId: "trial", ...OWNER, at: new Date("2026-07-06T15:00:00Z"), load, people: async () => [], body: { do: "open", ...w.v } }); assert.equal(later.body.left, null);
});

test("a link in a draft follows the very thing it named, whatever that is called since, and never goes to another of its name", async () => {
  // on already, with one glaze; a new version is tried, and in it a firing is entered on that glaze
  const start = async () => { const w = await world(); await w.add("glaze", { glaze: "Shale" }); await w.good({ do: "on", ...w.v, keep: true, hide_money: [] }); const live = { ...w.v }; Object.assign(w.v, await w.write(w.v.piece)); await w.add("firing", { used: "Shale" }); const staff = async (op) => { const { read } = await w.good({ do: "read", ...live, asks: { kind: "glaze" } }), r = read.rows.find((x) => x.glaze === op.of); return w.good({ do: "save", ...live, ops: [op.to ? { do: "edit", kind: "glaze", key: r.key, values: { glaze: op.to }, was: { glaze: r.glaze } } : op.add ? { do: "add", kind: "glaze", values: { glaze: op.add } } : { do: "remove", kind: "glaze", key: r.key }] }); }; return { ...w, staff, on: () => w.good({ do: "on", ...w.v, keep: true, hide_money: [] }), used: async () => (await w.rows("firing"))[0].used, linked: async () => (await w.good({ do: "read", ...w.v, asks: { kind: "firing", linked: { used: ["glaze"] } } })).read.rows[0].linked.used.map((x) => x.glaze), loses: async () => (await w.good({ do: "open", ...w.v, draft: true })).said.loses.join(" ") }; };
  let w = await start(); await w.staff({ of: "Shale", to: "Slate" }); assert.deepEqual([await w.used(), await w.linked()], ["Slate", ["Slate"]]); assert.doesNotMatch((await w.on()).said, /names? something/); assert.equal(await w.used(), "Slate");
  // and where the old name went to something else meanwhile
  w = await start(); await w.staff({ of: "Shale", to: "Slate" }); await w.staff({ add: "Shale" }); assert.deepEqual([await w.used(), await w.linked()], ["Slate", ["Slate"]]); await w.on(); assert.equal(await w.used(), "Slate");
  // gone, with another by its name: nothing takes its place unsaid
  w = await start(); await w.staff({ of: "Shale" }); await w.staff({ add: "Shale" }); assert.deepEqual(await w.linked(), []); assert.match(await w.loses(), /One of the things you entered names something that is left out or isn't there any more/); assert.match((await w.on()).said, /1 of them names something that was left out, or isn't there any more\./);
  // an Undo in the draft puts the link back as it was, to the same one
  w = await start(); await w.add("glaze", { glaze: "Moss" }); const [f] = await w.rows("firing"), { save } = await w.save([{ do: "edit", kind: "firing", key: f.key, values: { used: "Moss" }, was: { used: "Shale" } }]); await w.staff({ of: "Shale", to: "Slate" }); assert.equal(await w.used(), "Moss"); await w.good({ do: "undo", ...w.v, save }); assert.equal(await w.used(), "Slate");
  assert.ok(!(await w.store.entries("trial", ["glaze", "firing"])).some((e) => "ties" in e));
});

test("what is cleared is said where something still names it, and nothing new takes that name over", async () => {
  const w = await world(), clear = async (what) => (await w.good({ do: "clear", piece: w.v.piece, what })).said, linked = async () => (await w.good({ do: "read", ...w.v, asks: { kind: "firing", linked: { used: ["glaze"] } } })).read.rows[0].linked.used;
  await w.sheet(); await w.add("firing", { used: "Shale" }); assert.equal((await linked()).length, 1); assert.equal(await clear(["sheet:Glazes.csv"]), "Gone: 2 lines from Glazes.csv. F-500 still names Shale, which is gone."); await w.add("glaze", { glaze: "Shale" }); assert.deepEqual(await linked(), []);
  // an example numbered again after the first was cleared
  await w.made([ex("firing", {})]); await w.add("shelf", { shelf: "Top", of: "Example 1" }); assert.match(await clear(["examples"]), /Top still names Example 1, which was an example\./); await w.made([ex("firing", {})]); assert.deepEqual(names(await w.rows("firing"), "firing"), ["Example 2", "F-500"]); assert.deepEqual((await w.came()).points, []);
});

test("an example keeps a name of its own, and where it can't, that is said and what names it follows", async () => {
  const w = await world(), r = await w.made([ex("firing", { firing: "Test firing" }), ex("shelf", { shelf: "Top", of: "Test firing" }), ex("firing", { firing: "F-900" }), ex("shelf", { shelf: "Mid", of: "F-900" }), ex("firing", { firing: "77" })]);
  assert.deepEqual(r.rows.map((x) => [x.name, x.sent ?? null]), [["Test firing", null], ["Top", null], ["Example 1", "F-900"], ["Mid", null], ["Example 2", "77"]]);
  await w.made([ex("shelf", { shelf: "Low", of: "F-900" }), ex("shelf", { shelf: "End", of: "Test firing" })]); assert.deepEqual(Object.fromEntries((await w.rows("shelf")).map((x) => [x.shelf, x.of])), { Top: "Test firing", Mid: "Example 1", Low: "Example 1", End: "Test firing" });
  // kept as theirs, it takes the next number of the business, and says nothing of what it was sent as
  await w.add("shelf", { shelf: "Mine", of: "Test firing" }); const [p] = (await w.came()).points; await w.good({ do: "on", ...w.v, keep: true, hide_money: [], examples: { [p.id]: "keep" } }); assert.deepEqual([names(await w.rows("firing"), "firing"), (await w.rows("shelf")).map((x) => x.of)], [["F-500"], ["F-500"]]);
});

test("another piece's draft that shows the kind counts them too, and can take them away", async () => {
  const w = await world(); await w.made([ex("glaze", { glaze: "Ember" })]);
  const reader = { name: "Glaze wall", does: "Shows the glazes.", adds: [], reads: { glaze: ["glaze", "base"] }, changes: [], open_to: [], checks: [] }, v = await w.write(null, reader);
  assert.equal((await w.good({ do: "open", ...v, draft: true })).came.examples, 1); await w.good({ do: "clear", piece: v.piece, what: ["examples"] }); assert.deepEqual(await w.store.tried("trial"), []);
});

test("examples go only into a draft, only of what the piece keeps, and only so many", async () => {
  const w = await world(); assert.match((await w.say([ex("order", { order: "1" })])).say, /Examples are of what this piece keeps: glaze, firing, shelf\. order isn't one\./); assert.match((await w.say([ex("glaze", { nothing: "x" })])).say, /^add\[0\]: .*Nothing was put in\.$/);
  assert.match((await w.say([ex("glaze", { glaze: "One" }), ex("glaze", { runs_out: "soon" })])).say, /add\[1\]/); assert.deepEqual(await w.store.tried("trial"), []);
  for (let i = 0; i < MOST_EXAMPLES.stand; i += 25) await w.made(Array.from({ length: 25 }, () => ex("glaze", {}))); assert.match((await w.say([ex("glaze", {})])).say, /at most 100 examples, and 100 are in it/);
  assert.deepEqual([(await w.made([ex("glaze", { glaze: "New" })], { clear: true })).cleared, (await w.rows("glaze")).length], [100, 1]);
  await w.add("glaze", { glaze: "Moss" }); await w.good({ do: "on", ...w.v, keep: true, hide_money: [] }); const no = await w.say([ex("glaze", { glaze: "Late" })]); assert.match(no.say, /no draft, and examples go only into one/); assert.match((await w.say([], { pid: "p99", clear: true })).say, /There is no piece p99/);
  // a live piece's own code saves as whoever has it open: there is no example on one
  await w.add("glaze", { glaze: "Live" }, { typed: [] }); assert.ok(!(await w.store.entries("trial", ["glaze"])).some(isExample)); assert.deepEqual(names(await w.rows("glaze"), "glaze"), ["Live", "Moss"]);
});

test("a sheet is offered on the piece it fits, and on no other", async () => {
  const w = await world(), other = { name: "Van log", does: "Keeps the vans.", adds: [{ id: "van", name: "Van", plural: "Vans", means: "one van", key: "van", sheet: { van: "Van", plate: "Plate" }, properties: { van: T("what we call it"), plate: T("its plate") } }], changes: [{ kind: "van", may: ["add"], roles: [] }], open_to: [], checks: [] }, v = await w.write(null, other);
  await w.good({ do: "hand", name: "Glazes.csv", sheets: [{ name: "", text: SHEET }] }); const seen = async (x) => (await w.good({ do: "open", ...x, draft: true })).sheet.handed.map((s) => [s.name, s.fits, s.waits]);
  assert.deepEqual([await seen(w.v), await seen(v)], [[["Glazes.csv", true, true]], [["Glazes.csv", false, false]]]);
});

test("changed or gone, each is counted as what it is", () => {
  const e = (name, more = {}) => ({ kind: "glaze", key: name, name, row: { glaze: name }, ...more }), c = cameOf([e("a", { came: { way: "claude" } }), e("b", { came: { way: "claude", changed: true } }), e("c", { came: { way: "sheet", name: "S", changed: true } }), e("d", { gone: true }), e("f", { gone: true, base: 2 })]);
  assert.deepEqual(c, { typed: 3, sheets: [], examples: 1, began: { n: 1, names: ["b"] }, pressed: { n: 0, of: [] }, added: { n: 0, made: 0, of: [] }, real: { n: 0, of: [] } });
  // where something of theirs goes by the same name, that is what is meant
  const theirs = [e("Ember"), { kind: "firing", key: "f", name: "F", row: { used: "ember" } }]; assert.deepEqual(pointed({ theirs, examples: [e("Ember", { key: "x", came: { way: "claude" } })], manifests: [KILNS] }), []); assert.equal(pointed({ theirs: theirs.slice(1), examples: [e("Ember", { came: { way: "claude" } })], manifests: [KILNS] })[0].name, "Ember");
});
