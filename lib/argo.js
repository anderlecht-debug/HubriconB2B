/**
 * Argo's release check: the first piece of Argo, the delivery layer (docs/build/ARGO.md). Every customer's tools are data
 * (lib/tool.js) sitting on one set of shared parts (lib/ontology.js, lib/tool.js). A change to the shared parts
 * reaches every customer at once when Hagen merges it, so before it merges, every saved tool is checked again and run
 * again on the business it serves, and set beside what it showed before the change:
 *
 *   same     the tool still passes its check and every block shows what it showed
 *   moved    the tool still passes, but a block shows something else (a number, a row, a slice)
 *   breaks   the shared parts refuse the saved tool, or running it fails
 *
 * A saved tool is never rebuilt by the check: it is run exactly as it was kept, the way an owner's kept tool will be,
 * so a change to a part that a saved tool names shows up here and not on an owner's screen.
 *
 *   blockPrint(result)                 one block's result as { says, digest }: a short line a person reads in a
 *                                      diff, and a digest of everything it showed
 *   printOf(tool, ont)                 { blocks: { id: print } } or { breaks: what failed }
 *   releaseCheck(saved, recorded, ont) [{ tool, state, say }] for one business: saved is { id: spec }, recorded is
 *                                      { id: printOf(...) } from before the change
 *
 * Pure: no clock, no storage, no network. While Hubricon has no customers, the businesses are the invented companies
 * of scripts/fixtures/ and the saved tools are the recipe book's (scripts/argo.mjs). Customer data never goes into
 * git, so a customer's saved tools are checked where they are kept, by the same function.
 */
import { createHash } from "node:crypto";
import { checkTool, runTool } from "./tool.js";

const digestOf = (x) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);
const short = (v) => (typeof v === "number" ? String(Math.round(v * 100) / 100) : v == null ? "none" : String(v));

export function blockPrint(r) {
  const { block, id, ...shown } = r;
  let says;
  if (r.figures) says = r.figures.map((f) => `${f.label} ${short(f.value)}`).join(", ");
  else if (Array.isArray(r.rows)) says = `${r.total} rows${r.rows.length ? `, first ${r.rows[0].key ?? r.rows[0].title ?? ""}` : ""}`;
  else if (r.slices) says = `${r.slices.length} slices of ${short(r.total)}`;
  else if (r.groups) says = `${r.groups.length} groups${r.across ? ` by ${r.across.length}` : ""}, in all ${(r.across ? [r.all.total] : r.all.values).map(short).join(", ")}`;
  else if (r.bars) says = `${r.bars.length} bars`;
  else if (block === "schedule" && Array.isArray(r.days)) says = `${r.days.length} days, ${r.days.reduce((n, d) => n + d.things.length, 0)} things`;
  else if ("worked_out" in r) says = `worked out for ${r.worked_out} of ${r.of_total}`;
  else says = block;
  return { says, digest: digestOf(shown) };
}

export function printOf(tool, ont) {
  const c = checkTool(tool, ont);
  if (!c.tool) return { breaks: `its check refuses it: ${c.say}` };
  let out;
  try { out = runTool(c.tool, ont); } catch (e) { return { breaks: `running it fails: ${e.message}` }; }
  const blocks = {};
  for (const b of out.blocks) blocks[b.id] = blockPrint(b);
  return { blocks };
}

export function releaseCheck(saved, recorded, ont) {
  const found = [];
  for (const [id, spec] of Object.entries(saved)) {
    const was = recorded[id], now = printOf(spec, ont);
    if (now.breaks) { found.push({ tool: id, state: "breaks", say: now.breaks }); continue; }
    if (!was) { found.push({ tool: id, state: "moved", say: "nothing was recorded for it" }); continue; }
    const moved = [];
    for (const k of new Set([...Object.keys(was.blocks ?? {}), ...Object.keys(now.blocks)])) {
      const a = was.blocks?.[k], b = now.blocks[k];
      if (!a || !b) moved.push(`${k}: ${a ? "gone" : "new"}`);
      else if (a.digest !== b.digest) moved.push(`${k}: was "${a.says}", now "${b.says}"`);
    }
    found.push(moved.length ? { tool: id, state: "moved", say: moved.join("; ") } : { tool: id, state: "same", say: "" });
  }
  return found;
}
