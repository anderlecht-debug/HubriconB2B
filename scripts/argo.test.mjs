// Argo's release check (lib/argo.js, scripts/argo.mjs, docs/build/ARGO.md): before a change to the shared parts
// merges, every saved tool is run again, exactly as it was kept, on four invented companies and set beside what it
// showed. A tool that breaks or moved fails here; if it moved on purpose, `node scripts/argo.mjs --accept` records it
// again and the pull request's diff of the record shows what moved.
import { test } from "node:test";
import assert from "node:assert/strict";
import { RECIPES } from "../lib/tool_recipes.js";
import { MAX_KEPT_BYTES, MAX_VERSIONS, blockPrint, keepVersion, listHealth, listPrint, putBack, releaseCheck } from "../lib/argo.js";
import { misfit } from "../lib/own.js";
import { TABLES } from "../lib/model.js";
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
  assert.equal(r.back.versions.length, MAX_VERSIONS - 1);
  assert.equal(r.gone.every, w.every);
  assert.match(putBack([a], "Watch").say, /no earlier version/);
  assert.match(putBack([a], "Nope").say, /isn't in Built/);
  assert.equal(keepVersion([a], { ...a, name: "Other" }).replaced, false);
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
