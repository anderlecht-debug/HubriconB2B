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
import { isList, ownResult, readOwn } from "./own.js";

const digestOf = (x) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);
const short = (v) => (typeof v === "number" ? String(Math.round(v * 100) / 100) : v == null ? "none" : String(v));

export function blockPrint(r) {
  const { block, id, ...shown } = r;
  let says;
  if (r.figures) says = r.figures.map((f) => `${f.label} ${short(f.value)}`).join(", ");
  else if (Array.isArray(r.rows)) says = `${r.total} rows${r.rows.length ? `, first ${r.rows[0].key ?? r.rows[0].title ?? ""}` : ""}`;
  else if (r.slices) says = `${r.slices.length} slices of ${short(r.total)}`;
  else if (r.bars) says = `${r.bars.length} bars`;
  else if (block === "schedule" && Array.isArray(r.days)) says = `${r.days.length} days, ${r.days.reduce((n, d) => n + d.things.length, 0)} things`;
  else if ("worked_out" in r) says = `worked out for ${r.worked_out} of ${r.of_total}`;
  else says = block;
  return { says, digest: digestOf(shown) };
}

export function printOf(tool, ont) {
  const c = checkTool(tool);
  if (!c.tool) return { breaks: `its check refuses it: ${c.say}` };
  let out;
  try { out = runTool(c.tool, ont); } catch (e) { return { breaks: `running it fails: ${e.message}` }; }
  const blocks = {};
  for (const b of out.blocks) blocks[b.id] = blockPrint(b);
  return { blocks };
}

/**
 * Whether this release can still work out a kept list exactly as it was kept: { own } or { breaks }. A list whose kind
 * (a measure, a query's table, a reading) the release no longer knows, or that its own check now refuses, breaks;
 * today's Today would otherwise drop it or show it empty and say nothing.
 */
export function listStands(o, rows = []) {
  if (!o || typeof o !== "object") return { breaks: "it is not a list" };
  if (!isList(o)) return { breaks: `this release does not know its kind (${o.measure ? `measure ${o.measure}` : o.reading ? `reading ${o.reading}` : o.query ? `table ${o.query.table}` : "none given"})` };
  // a kept list holds its item as matched ({ code, what }); its check reads the item as the invoices write it
  const r = readOwn(o.item && typeof o.item === "object" ? { ...o, item: o.item.code ?? o.item.what } : o, { rows });
  return r.own ? { own: o } : { breaks: `its check refuses it: ${r.say}` };
}

/** A kept list's print on one business's files: { blocks: { list: { says, digest } } } or { breaks }. */
export function listPrint(o, inputs, asOf) {
  const s = listStands(o, inputs?.rows ?? []);
  if (s.breaks) return s;
  let r;
  try { r = ownResult(o, inputs, asOf, { max: 50 }); } catch (e) { return { breaks: `working it out fails: ${e.message}` }; }
  const says = r.needs ? `needs ${r.needs}` : `${r.total} rows${r.rows.length ? `, first ${r.rows[0].who}` : ""}`;
  return { blocks: { list: { says, digest: digestOf(r) } } };
}

/**
 * Every kept thing of one business, set beside what it showed before the change. saved is { id: spec }; print turns
 * one spec into a print (printOf on a map, listPrint on the files), or pass the map itself for tools.
 */
export function releaseCheck(saved, recorded, print) {
  const printer = typeof print === "function" ? print : (spec) => printOf(spec, print);
  const found = [];
  for (const [id, spec] of Object.entries(saved)) {
    const was = recorded[id], now = printer(spec);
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

// ── Reported state: each business's kept lists, on its own files, every run (Apollo's reported state) ──

/** Files older than this many days, counted from the day of the run, are stale. */
export const STALE_DAYS = 14;
const dayNo = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86400000);

/**
 * How one business's kept lists stand on its own files today. Names and counts only, never a row of the owner's data,
 * so the log can carry it to the Forest:
 *
 *   { files_to, days_old, stale, lists: [{ name, state, total, why? }], held }
 *
 * A list's state: "shows" (rows today), "quiet" (nobody past its line today), "needs" (a file it reads is missing,
 * why names it), "recalled" (its latest version cannot be worked out, an earlier one is shown) or "held" (no version
 * of it can be: why says what failed). held counts the held lists.
 */
export function listHealth(list, inputs, asOf, { today = asOf } = {}) {
  const kept = Array.isArray(list) ? list.filter((o) => o && typeof o === "object") : [];
  const lists = kept.map((o) => {
    const name = typeof o.name === "string" ? o.name : "(no name)";
    const s = listStands(o, inputs?.rows ?? []);
    if (s.breaks) {
      // recalled: an earlier version still works out and is what the owner sees (lib/own.js keptResult)
      const back = [...(Array.isArray(o.versions) ? o.versions : [])].reverse().find((v) => !listStands(v, inputs?.rows ?? []).breaks);
      return { name, state: back ? "recalled" : "held", total: 0, why: s.breaks };
    }
    let r;
    try { r = ownResult(o, inputs, asOf); } catch (e) { return { name, state: "held", total: 0, why: `working it out fails: ${e.message}` }; }
    if (r.needs) return { name, state: "needs", total: 0, why: r.needs };
    return { name, state: r.total ? "shows" : "quiet", total: r.total };
  });
  const daysOld = asOf && today ? dayNo(today) - dayNo(asOf) : null;
  return { files_to: asOf || null, days_old: daysOld, stale: daysOld != null && daysOld > STALE_DAYS, lists, held: lists.filter((l) => l.state === "held").length };
}

// ── Versions: a kept list's history, and putting the last good one back (Apollo's rollback, one list at a time) ──

/** How many earlier versions a kept list carries (the stored list is capped at 64 KB for 12 lists). */
export const MAX_VERSIONS = 3;
const sameName = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const bare = ({ versions: _v, ...o }) => o;

/**
 * A list kept under a name: a new one joins, and one that replaces a list of the same name carries the one it replaced
 * as its newest earlier version, with the day it was replaced. { list, kept, replaced }
 */
export function keepVersion(list = [], own, at = null) {
  const all = Array.isArray(list) ? list : [];
  const prev = all.find((o) => sameName(o?.name, own.name));
  if (!prev) return { list: [...all, own], kept: own, replaced: false };
  const versions = [...(Array.isArray(prev.versions) ? prev.versions : []), { ...bare(prev), ...(at ? { replaced_at: at } : {}) }].slice(-MAX_VERSIONS);
  const kept = { ...bare(own), ...(prev.made_at ? { made_at: prev.made_at } : {}), ...(at ? { changed_at: at } : {}), versions };
  return { list: all.map((o) => (o === prev ? kept : o)), kept, replaced: true };
}

/** The list named, back to its newest earlier version; the version it replaces goes. { list, back, gone } or { say }. */
export function putBack(list = [], name = "", at = null) {
  const all = Array.isArray(list) ? list : [];
  const cur = all.find((o) => sameName(o?.name, name));
  if (!cur) return { say: "That one isn't in Built any more." };
  const versions = Array.isArray(cur.versions) ? cur.versions : [];
  if (!versions.length) return { say: `${cur.name} has no earlier version to put back.` };
  const { replaced_at: _r, ...last } = versions.at(-1);
  const back = { ...last, ...(versions.length > 1 ? { versions: versions.slice(0, -1) } : {}), ...(at ? { put_back_at: at } : {}) };
  return { list: all.map((o) => (o === cur ? back : o)), back, gone: bare(cur) };
}
