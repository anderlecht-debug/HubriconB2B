// What names a thing still names it once a draft is turned on (docs/build/BUILDER.md, section 3), whatever happened to the thing's name on the way.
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
const who = (role, name) => ({ seat: seatOf({ role }), me: { id: role, name } }), OWNER = who("owner", "Marcus"), SAM = who("warehouse", "Sam"), KINDS = ["press", "ticket", "plan", "run"];
const text = (means, more = {}) => ({ type: "text", means, ...more }), kind = (id, properties, more = {}) => ({ id, name: id[0].toUpperCase() + id.slice(1), plural: `${id[0].toUpperCase()}${id.slice(1)}s`, means: `one ${id} of ours`, properties, ...more });
/** by: what a press goes by; sizes: its choices, and what became of old ones. A plan goes by the press it is for, and a run may come after another run. */
const FLOOR = ({ by = "press", sizes = ["Big", "Small"], renamed = null } = {}) => ({ name: "Floor", does: "What runs where.", open_to: ["warehouse"], checks: [], changes: KINDS.map((k) => ({ kind: k, may: ["add", "edit", "remove"], roles: ["warehouse"] })), adds: [
  kind("press", { press: text("its name"), label: text("what is painted on it"), size: text("how big", { choices: sizes, ...(renamed ? { renamed } : {}) }) }, { key: by }),
  kind("ticket", { ticket: text("its number", { numbered: { from: 100, before: "T-" } }), what: text("what is made") }, { key: "ticket" }),
  kind("plan", { of: text("the press it is for"), says: text("what it says") }, { key: "of", links: { of: "press" } }),
  kind("run", { run: text("which run"), on: text("the press"), ticket: text("the ticket"), after: text("the run before it") }, { key: "run", links: { on: "press", ticket: "ticket", after: "run" }, sheet: { run: "Run", on: "Press" } })] });
const LINKS = { plan: { of: "press" }, run: { on: "press", ticket: "ticket", after: "run" } }, fold = (x) => String(x).trim().toLowerCase();

async function world() {
  const store = newStore(), ask = (p, body) => madeDoor({ built: { store }, clientId: "trial", ...p, at: NOW, load, people: async () => [{ id: "warehouse", name: "Sam", role: "warehouse", sees_costs: false, sees_prices: false }], body });
  const good = async (p, body) => { const r = await ask(p, body); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  const write = async (m, piece = null) => { const f = filesFor(m), c = await checkedNow(store, "trial", piece, f, (await load()).map); assert.deepEqual(c.say ?? [], []); const r = await writeVersion(store, "trial", { piece, was: piece ? (await store.piece("trial", piece)).latest : null, manifest: c.manifest, files: f, said: "", at: NOW.toISOString() }); return { piece: r.piece.id, n: r.version.n }; };
  const rows = async (p, v) => Object.fromEntries((await good(p, { do: "read", ...v, asks: KINDS.map((k) => ({ kind: k, limit: 200 })) })).read.map((r, i) => [KINDS[i], r.rows]));
  const save = (p, v, ...ops) => ask(p, { do: "save", ...v, ops });
  /** What each link names, by the thing's own key: { "run/k/on": key }. In a draft, the very one it named when it was written, there still or not, and nothing that has its name since. */
  const tiesOf = async () => new Map((await store.tried("trial")).filter((e) => !e.gone && e.ties).map((e) => [`${e.kind}/${e.key}`, e.ties]));
  const drafted = (all, ties) => new Map([...points(all)].map(([at, key]) => { const [k, id, p] = at.split("/"), t = ties.get(`${k}/${id}`)?.[p]; return [at, t && !all[LINKS[k][p]].some((x) => x.key === t) ? null : key]; }).filter(([, x]) => x));
  const points = (all) => new Map(KINDS.flatMap((k) => all[k].flatMap((r) => Object.entries(LINKS[k] ?? {}).map(([p, to]) => [`${k}/${r.key}/${p}`, r[p] == null ? null : all[to].find((x) => fold(x.title) === fold(r[p]))?.key ?? null])))).entries().filter(([, x]) => x);
  return { store, ask, good, write, rows, save, points: (all) => new Map(points(all)), inDraft: async (all) => drafted(all, await tiesOf()) };
}
const add = (k, values) => ({ do: "add", kind: k, values });

test("a thing entered, taken out and entered again by the same name keeps that name when the draft goes on, and what stood on it still stands on it", async () => {
  const w = await world(), v = await w.write(FLOOR()), first = (await w.good(OWNER, { do: "save", ...v, ops: [add("press", { press: "Press 1" })] })).saved.rows[0];
  await w.good(OWNER, { do: "save", ...v, ops: [{ do: "remove", kind: "press", key: first.key }] }); await w.good(OWNER, { do: "save", ...v, ops: [add("press", { press: "Press 1" }), ...Array.from({ length: 26 }, (_, i) => add("run", { run: `Run ${i + 1}`, on: "Press 1" })), add("plan", { of: "Press 1" })] });
  await w.good(OWNER, { do: "on", ...v, keep: true, hide_money: [] }); const all = await w.rows(SAM, v); assert.deepEqual(all.press.map((r) => r.title), ["Press 1"]); assert.equal([...w.points(all).keys()].length, 27);
});

test("a number the business gave out meanwhile is given again, and what named it follows", async () => {
  const w = await world(), on = await w.write(FLOOR()); await w.good(OWNER, { do: "on", ...on, hide_money: [] }); const v = await w.write(FLOOR(), on.piece);
  await w.good(OWNER, { do: "save", ...v, ops: [add("ticket", { what: "Tried" }), add("run", { ticket: "T-100" })] }); await w.good(SAM, { do: "save", ...on, ops: [add("ticket", { what: "Real" })] });
  await w.good(OWNER, { do: "on", ...v, keep: true, hide_money: [] }); const all = await w.rows(OWNER, v); assert.deepEqual(all.ticket.map((r) => [r.what, r.title]).sort(), [["Real", "T-100"], ["Tried", "T-101"]]); assert.equal(all.run[0].ticket, "T-101");
});
test("a version that has things go by something else takes what names them along, also when two then go by one name", async () => {
  const w = await world(), v = await w.write(FLOOR()); await w.good(OWNER, { do: "save", ...v, ops: [add("press", { press: "Press 1", label: "A" }), add("press", { press: "Press 2", label: "A" }), ...["Press 1", "Press 2"].flatMap((of) => [add("plan", { of, says: of }), add("run", { run: `On ${of}`, on: of })])] });
  const two = await w.write(FLOOR({ by: "label" }), v.piece), all = await w.rows(OWNER, two); assert.deepEqual([...w.points(all).values()].length, 4); assert.deepEqual(all.run.map((r) => [r.run, r.on]), [["On Press 1", "A"], ["On Press 2", "A 2"]]); assert.deepEqual(all.plan.map((r) => [r.says, r.title]), [["Press 1", "A"], ["Press 2", "A 2"]]);
});
test("what a sheet brought in names is still named when the next version goes by something else again", async () => {
  const w = await world(), v = await w.write(FLOOR()); await w.good(OWNER, { do: "save", ...v, ops: [add("press", { press: "Press 1", label: "A" })] });
  const two = await w.write(FLOOR({ by: "label" }), v.piece), S = { name: "runs.csv", sheets: [{ name: "One", text: "Run,Press\nFirst,A\nSecond,A\n" }] }, l = (await w.good(OWNER, { do: "sheet", ...two, ...S })).look; await w.good(OWNER, { do: "sheet_keep", ...two, ...S, seal: l.seal });
  const three = await w.write(FLOOR(), v.piece); assert.deepEqual((await w.rows(OWNER, three)).run.map((r) => r.on), ["Press 1", "Press 1"]);
});
test("where two come to go by one name, the one that is really there keeps it", async () => {
  const w = await world(), on = await w.write(FLOOR()); await w.good(OWNER, { do: "on", ...on, hide_money: [] }); const p = (await w.good(SAM, { do: "save", ...on, ops: [add("press", { press: "Press 2" })] })).saved.rows[0], v = await w.write(FLOOR(), on.piece);
  await w.good(OWNER, { do: "save", ...v, ops: [{ do: "edit", kind: "press", key: p.key, values: { press: "North" }, was: { press: "Press 2" } }, add("plan", { of: "North", says: "tried" })] }); await w.good(SAM, { do: "save", ...on, ops: [add("plan", { of: "Press 2", says: "real" })] });
  const names = async () => (await w.rows(OWNER, v)).plan.map((r) => [r.says, r.title]).sort(), want = [["real", "North"], ["tried", "North 2"]]; assert.deepEqual(await names(), want); await w.good(OWNER, { do: "on", ...v, keep: true, hide_money: [] }); assert.deepEqual(await names(), want);
});

const SEEDS = Number(process.env.SEEDS ?? (process.env.BUILT_STORE === "postgres" ? 10 : 120));
test("entered, removed, entered again, renamed, given a new version, brought in from a sheet, with others at work in the real one: what a link named in the draft it names once it is on, or it was said before the press", async () => {
  const seen = { links: 0, loose: 0, left: 0, renamed: 0 };
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    let s = seed * 7919; const rnd = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n); }, pick = (xs) => xs[rnd(xs.length)], log = [];
    const w = await world(), live = seed % 2 === 0; let v = await w.write(FLOOR()), on = null, last = {};
    const some = async (p, at, n) => { for (let i = 0; i < n; i += 1) {
      const all = await w.rows(p, at), name = () => pick(["Press 1", "Press 2", "Press 3", "press 1", "North"]), any = (k) => (all[k].length ? pick(all[k]) : null), k = pick(KINDS), r = any(k), what = pick(["add", "add", "add", "remove", "rename", "point"]);
      const op = what === "add" ? add(k, { press: { press: name(), label: pick(["A", "B", "Press 2", null]), size: last.sizes?.[0] ?? "Big" }, ticket: { what: "Brackets" }, plan: { of: any("press")?.title ?? null, says: "x" }, run: { on: any("press")?.title ?? null, ticket: any("ticket")?.title ?? null, after: any("run")?.title ?? null } }[k])
        : !r ? null : what === "remove" ? { do: "remove", kind: k, key: r.key } : what === "rename" ? { press: { do: "edit", kind: "press", key: r.key, values: { [last.by ?? "press"]: name() }, was: { [last.by ?? "press"]: r[last.by ?? "press"] } }, run: { do: "edit", kind: "run", key: r.key, values: { run: `Run ${rnd(9)}` }, was: { run: r.run } } }[k]
          : { run: { do: "edit", kind: "run", key: r.key, values: { on: any("press")?.title ?? null }, was: { on: r.on } }, plan: { do: "edit", kind: "plan", key: r.key, values: { of: any("press")?.title }, was: { of: r.of } } }[k];
      if (!op || (op.values && Object.values(op.values).includes(undefined))) continue;
      const got = await w.save(p, at, op); log.push(`${p.me.name} ${JSON.stringify(op)} ${got.status}`); assert.ok([200, 409, 422].includes(got.status), JSON.stringify(got.body));
    } };
    await some(OWNER, v, 5);
    if (live) { await w.good(OWNER, { do: "on", ...v, keep: true, hide_money: [] }); on = v; await some(SAM, on, 4); v = await w.write(FLOOR(), v.piece); }
    for (let turn = 0; turn < 3; turn += 1) {
      await some(OWNER, v, 4);
      const what = rnd(4), stood = await w.inDraft(await w.rows(OWNER, v)); let same = true;
      if (what === 0) { last = { ...last, by: live ? "press" : last.by === "label" ? "press" : "label" }; v = await w.write(FLOOR(last), v.piece); log.push(`version by ${last.by}`); }
      if (what === 1 && !last.sizes) { last = { ...last, sizes: ["Large", "Small"], renamed: { Big: "Large" } }; v = await w.write(FLOOR(last), v.piece); log.push("version sizes"); }
      if (what === 2) { const all = await w.rows(OWNER, v), S = { name: "runs.csv", sheets: [{ name: "One", text: `Run,Press\n${Array.from({ length: 3 }, (_, i) => `Sheet run ${turn}${i},${all.press[0]?.title ?? "Press 1"}`).join("\n")}\n` }] }, l = (await w.good(OWNER, { do: "sheet", ...v, ...S })).look; await w.ask(OWNER, { do: "sheet_keep", ...v, ...S, seal: l.seal }); log.push("sheet"); same = false; }
      const still = await w.inDraft(await w.rows(OWNER, v)); if (same) assert.deepEqual([...stood].filter(([at, key]) => still.get(at) !== key), [], `seed ${seed}: a new version changed what names what\n${log.join("\n")}`);
      if (live && rnd(2)) await some(SAM, on, 2);
    }
    const draft = await w.rows(OWNER, v), named = await w.inDraft(draft), tried = new Map((await w.store.tried("trial")).map((e) => [`${e.kind}/${e.key}`, e])), real = new Map((await w.store.entries("trial", KINDS)).map((e) => [`${e.kind}/${e.key}`, e]));
    // a real entry nobody touched in the draft goes on naming what it really names
    const really = on ? w.points(await w.rows(OWNER, on)) : new Map();
    const loses = (await w.good(OWNER, { do: "open", piece: v.piece, draft: true })).said.loses.join(" "), count = (re) => { const m = re.exec(loses); return !m ? 0 : m[1] === "One" ? 1 : Number(m[1]); }, said = { loose: count(/(One|\d+) of the things you entered names? something/), left: count(/(One|\d+) things? you entered or changed (?:is|are) left out: there/) + count(/(One|\d+) things? you entered or changed (?:is|are) left out: somebody/) };
    await w.good(OWNER, { do: "on", ...v, keep: true, hide_money: [] });
    const after = await w.rows(OWNER, v), now = new Map((await w.store.entries("trial", KINDS)).map((e) => [`${e.kind}/${e.key}`, e])), out = new Set([...tried].filter(([id, e]) => { const was = real.get(id); return e.gone ? e.base !== null && was && was.rev !== e.base : e.base === null ? !now.has(id) : was?.rev !== e.base || (fold(was.name) !== fold(e.name) && fold(now.get(id).name) === fold(was.name)); }).map(([id]) => id));
    const why = () => `seed ${seed}\n${log.join("\n")}\nsaid: ${loses}\ndraft ${JSON.stringify(draft)}\nafter ${JSON.stringify(after)}`;
    const then = w.points(after), lost = [...named].filter(([at, key]) => { const id = at.split("/").slice(0, 2).join("/"); return !out.has(id) && now.has(id) && then.get(at) !== key && (tried.has(id) || then.get(at) !== really.get(at)); }), gone = [...tried].filter(([id, e]) => !e.gone && !out.has(id) && now.has(id) && Object.entries(e.ties ?? {}).some(([p, key]) => fold(e.row[p] ?? "") && !now.has(`${LINKS[e.kind][p]}/${key}`))).map(([id]) => id), things = new Set([...lost.map(([at]) => at.split("/").slice(0, 2).join("/")), ...gone]).size;   // and one whose thing was taken out since it was named
    assert.equal(things, said.loose, `${things} name something else now, and ${said.loose} were said: ${lost.map(([a]) => a)}\n${why()}`); assert.equal(out.size, said.left, `${out.size} left out, ${said.left} said: ${[...out]}\n${why()}`);
    seen.links += w.points(draft).size; seen.loose += things; seen.left += out.size; seen.renamed += [...now].filter(([id, e]) => tried.get(id) && e.name !== tried.get(id).name).length;
  }
  if (process.env.SAY) console.log(seen); assert.ok(seen.links > SEEDS * 3 && seen.renamed > 0, JSON.stringify(seen));
});
test("a link given as a key is refused, with the name to send: kept, it would name nothing", async () => {
  const w = await world(), v = await w.write(FLOOR()), [press, run] = (await w.good(OWNER, { do: "save", ...v, ops: [add("press", { press: "Press 1" }), add("run", { run: "Run 1" })] })).saved.rows;
  const given = await w.save(OWNER, v, add("run", { run: "Run 2", on: press.key })), changed = await w.save(OWNER, v, { do: "edit", kind: "run", key: run.key, values: { on: press.key }, was: { on: null } });
  for (const r of [given, changed]) { assert.equal(r.status, 422); assert.match(r.body.say, new RegExp(`"${press.key}" is a key\\. Send row\\.title of that press, not row\\.key: "Press 1"`)); }
  // by its name it is taken, and so is a name nothing here has yet
  const ok = await w.good(OWNER, { do: "save", ...v, ops: [add("run", { run: "Run 3", on: "press 1" }), add("run", { run: "Run 4", on: "Press 9" })] }); assert.deepEqual(ok.saved.rows.map((r) => r.on), ["Press 1", "Press 9"]);
});
