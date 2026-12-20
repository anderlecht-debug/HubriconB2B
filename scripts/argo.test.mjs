// Argo's release check (lib/argo.js, scripts/argo.mjs, docs/build/ARGO.md): before a change to the shared parts
// merges, every saved tool is run again, exactly as it was kept, on four invented companies and set beside what it
// showed. A tool that breaks or moved fails here; if it moved on purpose, `node scripts/argo.mjs --accept` records it
// again and the pull request's diff of the record shows what moved.
import { test } from "node:test";
import assert from "node:assert/strict";
import { RECIPES } from "../lib/tool_recipes.js";
import { blockPrint, releaseCheck } from "../lib/argo.js";
import { COMPANIES, companyOf, readRecord, toolsFor, unsaved } from "./argo.mjs";

const rec = readRecord();
const companies = Object.fromEntries(COMPANIES.map((t) => [t, companyOf(t)]));

test("every saved tool, on every invented company, shows what it showed when it was recorded", () => {
  const off = [];
  for (const [t, c] of Object.entries(companies)) for (const f of releaseCheck(toolsFor(rec.tools, c.item), rec.shown[t] ?? {}, c.ont)) if (f.state !== "same") off.push(`${t} · ${f.tool} · ${f.state} · ${f.say}`);
  assert.deepEqual(off, [], `These saved tools would change for a customer. Fix the shared parts, or if the change is on purpose run node scripts/argo.mjs --accept:\n${off.join("\n")}`);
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
