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
import { aiSaid, quoted, withAi } from "./worked_out.js";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { checkTool, runTool } from "./tool.js";
import { SHARED } from "./ontology.js";
import { dueOn, isList, keptResult, misfit, namedLists, versionsOf, workOut } from "./own.js";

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
  else if (block === "board") says = r.columns.map((c) => `${c.rest ? `${c.rest} more` : c.at ?? "none"} ${c.n}`).join(", ") || "no columns";
  else if (block === "calendar") says = `${r.span} of ${r.from}, ${r.total} things, ${r.undated.n} with no day`;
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

/**
 * A kept list's print on one business's files, of what an owner reads and no mark kept for ourselves: { blocks } or { breaks }. The blocks: "list" (its sentence and its
 * first 50 rows), "today" (how many rows Today shows, and the days of a week it shows on), and one for each other view
 * of the files given, { name: { inputs, asOf } }: the same files some months on, or in their first weeks, where the
 * rules about accounts long gone and buyers too new to judge decide.
 */
export function listPrint(o, inputs, asOf, views = {}) {
  const blocks = {};
  for (const [name, v] of Object.entries({ list: { inputs, asOf }, ...views })) {
    const { shown: r, why } = workOut(o, v.inputs, v.asOf, { max: 50 });
    if (why) return { breaks: why };
    blocks[name] = { says: r.needs ? `needs ${r.needs}` : `${r.total} rows${r.rows.length ? `, first ${r.rows[0].who}: ${r.rows[0].says}` : ""}`, digest: digestOf({ said: r.said, rows: r.rows.map(({ at, ...row }) => row), total: r.total, needs: r.needs }) };
  }
  const days = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"].filter((d) => dueOn(o, d));
  const today = `${keptResult(o, inputs, asOf).rows.length} rows, ${days.length === 7 ? "every day" : `on ${days.join(", ")}`}`;
  return { blocks: { ...blocks, today: { says: today, digest: digestOf(today) } } };
}

/**
 * The map itself on one business's files, so a fault in a property no recipe shows is found too: for each kind of
 * thing, one block a property (how many have it, the numbers' sum, and a digest of every value), one a link, and one for
 * the lines of file it rests on; and one for the names the owner joined ({ kind: { spelling: name } }).
 */
export function mapPrint(ont, kinds, linksOf, names = {}) {
  const blocks = {};
  for (const kind of kinds) {
    const all = ont.things(kind);
    const props = [...new Set(all.flatMap(Object.keys))];
    for (const p of props) {
      const xs = all.map((x) => x[p] ?? null), nums = xs.filter((x) => typeof x === "number");
      blocks[`${kind}.${p}`] = { says: `${xs.filter((x) => x != null).length} of ${all.length}${nums.length ? `, adding to ${short(nums.reduce((a, b) => a + b, 0))}` : ""}`, digest: digestOf(xs) };
    }
    for (const { link } of linksOf(kind)) {
      const n = all.map((x) => ont.linked(x, link).length);
      blocks[`${kind} ${link}`] = { says: `${n.reduce((a, b) => a + b, 0)} links`, digest: digestOf(n) };
    }
    // the lines of the owner's own files the screen shows a number rests on, for the first few of each kind
    const from = all.slice(0, 25).map((x) => ont.source(x));
    blocks[`${kind} lines`] = { says: `${from.reduce((n, s) => n + s.lines.length, 0)} lines of file`, digest: digestOf(from) };
  }
  // every other spelling the owner joined, and what it reaches
  const joined = Object.entries(names).flatMap(([kind, m]) => Object.keys(m).map((n) => [kind, n, ont.get(kind, n)?._key ?? null]));
  blocks.names = { says: `${joined.filter(([, , k]) => k != null).length} of ${joined.length} joined names reach their thing`, digest: digestOf([joined, ont.joined, ont.proposals]) };
  return { blocks };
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

/**
 * How one business's kept lists stand on its own files, exactly as the owner sees them (lib/own.js keptResult). Names
 * and counts only, never a row of the owner's data, so the log can carry it to the private page:
 *
 *   { files_to, held, recalled, lists: [{ name, state, total, why? }] }
 *
 * A list's state: "shows" (rows today), "quiet" (nobody past its line today), "needs" (a file it reads is missing,
 * why names it), "recalled" (its latest version cannot be worked out, an earlier one is shown) or "held" (no version
 * of it can be); why says what failed.
 */
export function listHealth(list, inputs, asOf) {
  const lists = namedLists(list).map((o) => {
    const r = keptResult(o, inputs, asOf), whose = aiSaid(o) ? { ai: true } : {};
    if (r.held || r.recalled) return { name: o.name, ...whose, state: r.held ? "held" : "recalled", total: r.total, why: workOut(o, inputs, asOf).why };
    if (r.needs) return { name: o.name, ...whose, state: "needs", total: 0, why: r.needs };
    return { name: o.name, ...whose, state: r.total ? "shows" : "quiet", total: r.total };
  });
  const n = (state) => lists.filter((l) => l.state === state).length;
  return { files_to: asOf || null, held: n("held"), recalled: n("recalled"), lists };
}

// ── Versions: a kept list's history, and putting the last good one back (Apollo's rollback, one list at a time) ──

/** How many earlier versions a kept list carries. */
export const MAX_VERSIONS = 3;
/**
 * The most a business's lists take with their versions. The database refuses a save over 64 KB (mcp_own_swap), and it
 * counts its own spacing, so the oldest versions go first and a new list is never refused for the sake of an old one.
 * That save takes at most AI_LISTS lists; past them only the app saved, and since 2026-12-22 it saves them all (lib/mcp/lists.js), with room for every tool's own.
 */
export const MAX_KEPT_BYTES = 48 * 1024;
export const AI_LISTS = 12;
const roomFor = (list) => (list.length > AI_LISTS ? 8 : 1) * MAX_KEPT_BYTES;
const bytesOf = (x) => Buffer.byteLength(JSON.stringify(x), "utf8");
export function trimmed(list) {
  let out = list;
  while (bytesOf(out) > roomFor(out)) {
    const old = out.filter((o) => o?.versions?.length).sort((a, b) => String(a.versions[0]?.replaced_at ?? "").localeCompare(String(b.versions[0]?.replaced_at ?? "")))[0];
    if (!old) return out;
    out = out.map((o) => (o === old ? { ...bare(o), ...(o.versions.length > 1 ? { versions: o.versions.slice(1) } : {}) } : o));
  }
  return out;
}
const sameName = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const bare = ({ versions: _v, ...o }) => o;
/** What a list asks for, without the days and marks around it: the same list kept again is not a new version. */
const asks = ({ versions: _v, made_at: _m, changed_at: _c, put_back_at: _p, proposed: _q, group: _g, ai: _i, ...o }) => o;

/**
 * A list kept under a name: a new one joins, and one that replaces a list of the same name carries the one it replaced
 * as its newest earlier version, with the day it was replaced (two of one name become one, both kept as versions). The
 * same list kept again changes nothing. Every other entry stays as it was stored. { list, kept, replaced, same }
 */
export function keepVersion(list = [], made, at = null) {
  const all = Array.isArray(list) ? list : [], own = withAi(made, all);   // what their AI made up or said in it stays theirs (lib/worked_out.js)
  const twins = all.filter((o) => sameName(o?.name, own.name)), prev = twins[0];
  if (!prev) return { list: trimmed([...all, own]), kept: own, replaced: false, same: false };
  if (twins.length === 1 && isDeepStrictEqual(asks(prev), asks(own))) return { list: all, kept: prev, replaced: false, same: true };
  const was = twins.reverse().flatMap((o) => [...versionsOf(o), { ...bare(o), ...(at ? { replaced_at: at } : {}) }]);
  const kept = { ...bare(own), ...(prev.made_at ? { made_at: prev.made_at } : {}), ...(String(prev.proposed ?? "").startsWith("g:") ? { proposed: prev.proposed } : {}), ...(prev.group && !own.group ? { group: prev.group } : {}), ...(at ? { changed_at: at } : {}), versions: was.slice(-MAX_VERSIONS) };
  return { list: trimmed(all.filter((o) => o === prev || !twins.includes(o)).map((o) => (o === prev ? kept : o))), kept, replaced: true, same: false };
}

/** The earlier version "Put back" would restore: the newest this release can work out, or null. */
const works = (v, map) => { try { return isList(v, map) && !misfit(v, map); } catch { return false; } };
export const earlierOf = (o, map = SHARED) => versionsOf(o).filter((v) => works(v, map)).at(-1) ?? null;

/**
 * The list named, back to its newest earlier version that this release can work out: the very one shown while a list is
 * recalled, and never one that would be held. The version it replaces is kept behind the others, so putting back again
 * goes one further back and in the end comes round to it: nothing the owner had is lost to a tap. map: the shape of the
 * business's map (lib/ontology.js mapShape), which says what a list of its own kinds of thing may read.
 * { list, back, gone } or { say }.
 *
 * versionOf(o): which version of a list is on, as a short mark a screen carries beside its button. A press names the one it was
 * looking at, so two presses at once, or a page left open, never go back past a version nobody on that screen had seen.
 */
export const versionOf = ({ group: _g, ...o }) => createHash("sha256").update(JSON.stringify(o)).digest("hex").slice(0, 12);
export const isOnScreen = (list, name, ver) => (Array.isArray(list) ? list : []).some((o) => sameName(o?.name, name) && versionOf(o) === ver);
export function putBack(list = [], name = "", at = null, map = SHARED) {
  const all = Array.isArray(list) ? list : [];
  const twins = all.filter((o) => sameName(o?.name, name)), cur = twins.find((o) => earlierOf(o, map)) ?? twins[0];
  if (!cur) return { say: "That one isn't in Hubris any more." };
  const last = earlierOf(cur, map);
  if (!last) return { say: `${quoted(cur)} has no earlier version that works today, so it stays as it is.` };
  const { replaced_at: _r, group: _g, ...was } = last;   // where it is on the shelf is not part of a version
  const versions = [{ ...bare(cur), ...(at ? { replaced_at: at } : {}) }, ...versionsOf(cur).filter((v) => v !== last)];
  const back = { ...was, name: cur.name, asked: was.asked ?? cur.asked, ...(cur.group ? { group: cur.group } : {}), ...(at ? { put_back_at: at } : {}), versions };
  return { list: all.map((o) => (o === cur ? back : o)), back, gone: bare(cur) };
}
