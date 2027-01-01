// Argo's release check (lib/argo.js, scripts/argo.mjs, docs/build/ARGO.md): before a change to the shared parts
// merges, every saved tool is run again, exactly as it was kept, on four invented companies and set beside what it
// showed. A tool that breaks or moved fails here; if it moved on purpose, `node scripts/argo.mjs --accept` records it
// again and the pull request's diff of the record shows what moved.
import { test } from "node:test";
import assert from "node:assert/strict";
import { RECIPES } from "../lib/tool_recipes.js";
import { MAX_KEPT_BYTES, MAX_VERSIONS, blockPrint, earlierOf, keepVersion, listHealth, listPrint, putBack, releaseCheck } from "../lib/argo.js";
import { misfit } from "../lib/own.js";
import { AGGS, OPS, TABLES } from "../lib/model.js";
import { proposeLists } from "../lib/own_propose.js";
import { COMPANIES, checkAll, companyOf, listsFor, readRecord, toolsFor, unsaved } from "./argo.mjs";

const rec = readRecord();
const companies = Object.fromEntries(COMPANIES.map((t) => [t, companyOf(t)]));

test("every saved tool and kept list, on every invented company, shows what it showed when it was recorded", () => {
  const off = checkAll(rec, companies);
  assert.deepEqual(off, [], `These saved things would change for a customer. Fix the shared parts, or if the change is on purpose run node scripts/argo.mjs --accept:\n${off.join("\n")}`);
});

test("every list Built offers, every reading and every measure is kept on every company, so a new one joins the check", () => {
  for (const [t, c] of Object.entries(companies)) {
    const missing = Object.keys(listsFor(c)).filter((n) => !rec.lists?.[t]?.saved?.[n]);
    assert.deepEqual(missing, [], `${t}: run node scripts/argo.mjs --accept to keep them`);
    // asked of Build itself, not of listsFor: the first three it offers, one of the company's own items among them
    for (const p of proposeLists({ inputs: c.inputs, asOf: c.asOf })) assert.deepEqual(rec.lists[t].saved[p.name], JSON.parse(JSON.stringify({ ...p.own, proposed: p.key })), `${t}: ${p.name}, as Built keeps it`);
    assert.ok(Object.values(rec.lists[t].saved).some((o) => o.item && o.proposed), `${t}: an item watch Built offers`);
  }
});

test("a kept list this release can't work out breaks the check, a query on a renamed field too; an item or account that left the files doesn't", () => {
  const { inputs, asOf } = companies.food, { saved, shown } = rec.lists.food;
  const [name, item] = Object.entries(saved).find(([, o]) => o.item);
  assert.equal(misfit(item), null, name);
  assert.match(misfit({ ...item, measure: "gone_measure" }), /does not know its kind \(measure gone_measure\)/);
  assert.match(misfit({ name: "x", asked: "y", reading: "gone_reading", every: "day" }), /reading gone_reading/);
  const query = Object.values(saved).find((o) => o.query?.fields);
  assert.match(misfit({ ...query, query: { ...query.query, fields: ["account", "gone_field"] } }), /gone_field/);
  // the owner's news, not the release's: the item and the account have left the invoices
  assert.equal(misfit({ ...item, item: { code: "OLD1", what: "An item nobody sells now" } }), null);
  assert.equal(misfit({ ...Object.values(saved).find((o) => o.measure === "days_since_order"), accounts: ["A closed account"] }), null);
  const [b] = releaseCheck({ [name]: { ...item, measure: "gone_measure" } }, shown, (o) => listPrint(o, inputs, asOf));
  assert.equal(b.state, "breaks");
});

test("the kept queries read every field of every table, so no field changes unseen", () => {
  for (const [t, def] of Object.entries(TABLES)) {
    const read = new Set(Object.values(rec.lists.food.saved).filter((o) => o.query?.table === t).flatMap((o) => [...(o.query.fields ?? []), ...(o.query.group_by ?? [])]));
    assert.deepEqual(Object.keys(def.fields).filter((f) => !read.has(f)), [], `${t}: run node scripts/argo.mjs --accept`);
  }
});

test("the kept queries ask every condition, sum, sort and line a list can, so no shared part of a query changes unseen", () => {
  for (const [t] of Object.entries(companies)) {
    const own = Object.values(rec.lists[t].saved), qs = own.map((o) => o.query).filter(Boolean);
    assert.deepEqual(OPS.filter((op) => !qs.some((q) => q.where.some((w) => w.op === op))), [], t);
    assert.deepEqual(AGGS.filter((op) => !qs.some((q) => q.measures.length === 1 && q.measures[0].op === op)), [], t);
    for (const by of ["date:week", "date:month"]) assert.ok(qs.some((q) => q.group_by.includes(by)), by);
    for (const dir of ["asc", "desc"]) assert.ok(qs.some((q) => q.sort.some((s) => s.dir === dir)), dir);
    for (const op of ["over", "under"]) { assert.ok(own.some((o) => o.line?.op === op), op); assert.ok(own.some((o) => o.measure && o.op === op), op); }
    assert.ok(own.some((o) => o.accounts?.length) && own.some((o) => o.every !== "day"));
  }
});

test("reported state: each kept list's state as the owner sees it, recalled where an earlier version still works", () => {
  const { inputs, asOf } = companies.food;
  const shows = Object.values(rec.lists.food.saved).find((o) => o.reading === "lapsed");
  const needs = { name: "Stock", asked: "running low", reading: "running_low", every: "day" };
  const broken = { ...shows, name: "Changed", reading: "gone_reading", versions: [{ ...shows, name: "Changed" }] };
  const held = { name: "Held", asked: "x", reading: "gone_reading", every: "day" };
  const h = listHealth([shows, needs, broken, held, null, "junk"], { ...inputs, sheet: [] }, asOf);
  assert.deepEqual(h.lists.map((l) => [l.name, l.state]), [[shows.name, "shows"], ["Stock", "needs"], ["Changed", "recalled"], ["Held", "held"]]);
  assert.deepEqual([h.held, h.recalled, h.files_to], [1, 1, asOf]);
  assert.ok(h.lists[2].total > 0, "the count is the earlier version's, which is what the owner sees");
  assert.doesNotMatch(JSON.stringify(h), /"who"|"says"|"lines"/, "names, states and counts only");
  assert.deepEqual(listHealth(undefined, inputs, asOf).lists, []);
});

test("versions: a list replaced under its name keeps what it replaced, at most a few, and one step puts the last back", () => {
  const a = { name: "Watch", asked: "w", reading: "lapsed", every: "day", made_at: "2026-11-01T00:00:00Z" };
  let list = keepVersion([], a, "2026-11-01T00:00:00Z").list;
  for (let i = 1; i <= MAX_VERSIONS + 2; i++) list = keepVersion(list, { ...a, every: i % 7 + 1, made_at: `2026-11-0${i + 1}T00:00:00Z` }, `2026-11-0${i + 1}T00:00:00Z`).list;
  const w = list[0];
  assert.equal(list.length, 1);
  assert.equal(w.versions.length, MAX_VERSIONS);
  assert.equal(w.made_at, a.made_at, "kept since the day it was first kept");
  assert.ok(w.versions.every((v) => !v.versions), "an earlier version carries no history of its own");
  const r = putBack(list, "watch", "2026-12-01T00:00:00Z");
  assert.equal(r.back.every, w.versions.at(-1).every);
  assert.equal(r.gone.every, w.every);
  // nothing is lost to a tap: putting back again goes one further back, and in the end comes round to where it began
  const seen = [w.every, r.back.every];
  let l = r.list;
  while (seen.length < MAX_VERSIONS + 2) { l = putBack(l, "Watch", "2026-12-01T00:00:00Z").list; seen.push(l[0].every); }
  assert.equal(new Set(seen).size, MAX_VERSIONS + 1); assert.equal(seen.at(-1), w.every);
  assert.match(putBack([a], "Watch").say, /no earlier version/);
  // the same list kept again is the same list
  assert.deepEqual([keepVersion([a], { ...a, made_at: "2026-12-01T00:00:00Z" }).same, keepVersion([a], { ...a, made_at: "2026-12-01T00:00:00Z" }).list], [true, [a]]);
  assert.match(putBack([a], "Nope").say, /isn't in Hubris/);
  assert.equal(keepVersion([a], { ...a, name: "Other" }).replaced, false);
});

test("put back never brings back a version this release can't work out, and odd stored shapes are left as they are", () => {
  const a = { name: "Watch", asked: "w", reading: "lapsed", every: "day" }, broken = { ...a, reading: "gone_reading" };
  // a release broke it, the owner's AI mended it: the broken one is not offered back
  const mended = keepVersion([broken], a, "2026-12-01T00:00:00Z").list;
  assert.equal(earlierOf(mended[0]), null);
  assert.match(putBack(mended, "Watch").say, /no earlier version that works today/);
  // recalled past a broken newer version: what is put back is the one on screen
  const r = putBack([{ ...broken, versions: [{ ...a, every: 1 }, { ...broken, every: 2 }] }], "Watch");
  assert.equal(r.back.every, 1); assert.equal(misfit(r.back), null);
  // versions that aren't lists, and one with no name
  assert.match(putBack([{ ...a, versions: [null, "x", 3] }], "Watch").say, /no earlier version/);
  assert.equal(putBack([{ ...a, versions: [{ reading: "lapsed", every: 2, asked: "w" }] }], "Watch").say, `Watch has no earlier version that works today, so it stays as it is.`);
  // two of one name become one, both kept as versions; an entry with no name, or that is no list, stays as it was
  const odd = [null, "Old thing", { asked: "no name" }, a, { ...a, every: 1 }];
  const k = keepVersion(odd, { ...a, every: 3 }, "2026-12-01T00:00:00Z").list;
  assert.deepEqual(k.slice(0, 3), odd.slice(0, 3));
  assert.deepEqual([k.length, k[3].every, k[3].versions.map((v) => v.every).sort()], [4, 3, [1, "day"]]);
  assert.deepEqual(putBack([a, { ...a, versions: [{ ...a, every: 5 }] }], "watch").list.map((o) => o.every), ["day", 5], "of two, the one that has an earlier version");
});

test("every recipe in the book is saved, so a new one joins the check", () => {
  const missing = Object.keys(unsaved(rec.tools, Object.values(companies).map((c) => c.item)));
  assert.deepEqual(missing, [], "run node scripts/argo.mjs --accept to save them");
  for (const id of Object.keys(RECIPES)) assert.ok(Object.keys(rec.tools).some((k) => k.split("@")[0] === id), id);
});

test("the check tells a saved tool the parts now refuse from one whose numbers moved", () => {
  const { item, ont } = companies.food, tools = toolsFor(rec.tools, item), shown = rec.shown.food;
  const id = Object.keys(tools).find((k) => tools[k].blocks.some((b) => b.block === "table"));
  const broken = structuredClone(tools[id]); broken.blocks.find((b) => b.block === "table").show = ["no_such_property"];
  const [b] = releaseCheck({ [id]: broken }, shown, ont);
  assert.equal(b.state, "breaks"); assert.match(b.say, /check refuses it/);
  const tampered = structuredClone(shown[id]), k = Object.keys(tampered.blocks)[0]; tampered.blocks[k].digest = "0".repeat(16);
  const [m] = releaseCheck({ [id]: tools[id] }, { [id]: tampered }, ont);
  assert.equal(m.state, "moved"); assert.match(m.say, new RegExp(`^${k}: was`));
  assert.equal(releaseCheck({ [id]: tools[id] }, shown, ont)[0].state, "same");
});

test("a block's print is a line a person reads and a digest of everything it showed", () => {
  const a = blockPrint({ block: "figures", id: "f", figures: [{ label: "Owed", value: 12.345 }] });
  assert.equal(a.says, "Owed 12.35");
  assert.notEqual(a.digest, blockPrint({ block: "figures", id: "f", figures: [{ label: "Owed", value: 12.34 }] }).digest);
});

test("versions never push a business's lists past what the database takes: the oldest earlier versions go first", () => {
  const big = (n, at) => ({ name: `List ${n}`, asked: at + "a".repeat(280), query: { table: "accounts", where: Array.from({ length: 6 }, () => ({ field: "kind", op: "contains", value: "b".repeat(110) })) }, every: "day", made_at: at });
  let list = [];
  for (let round = 0; round <= MAX_VERSIONS; round++) for (let n = 0; n < 12; n++) list = keepVersion(list, big(n, `2026-12-0${round + 1}T00:00:${String(n).padStart(2, "0")}Z`), `2026-12-0${round + 1}T00:00:${String(n).padStart(2, "0")}Z`).list;
  assert.equal(list.length, 12, "no list is lost");
  assert.ok(Buffer.byteLength(JSON.stringify(list)) <= MAX_KEPT_BYTES);
  const kept = list.flatMap((o) => (o.versions ?? []).map((v) => v.replaced_at));
  assert.ok(kept.length > 0 && kept.every((x) => x > "2026-12-02T00:00:11Z"), `the newest are what stays: ${kept[0]}`);
});
