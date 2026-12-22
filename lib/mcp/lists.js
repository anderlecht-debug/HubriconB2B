/**
 * The owner's own lists, through the connector (docs/build/OWN.md; docs/build/FDE.md, "The connector's building blocks
 * (2026-12-12)"): the owner tells their own assistant what they want to keep an eye on, in their own words. The
 * assistant sends only those words (`asked`) and Hubris picks the list (lib/own_propose.js proposeForGaps), the same one
 * the app would propose for them; or it gives the pieces itself: a recipe with its inputs, a tool composed from the map
 * (both in map's answer with build), a measure with a line, a query, or a shared reading. It tries it, reads it back,
 * and keeps it once the owner says that's what they meant. It then shows on the owner's Today on the days they chose.
 * Three tools:
 *
 *   try_list    work a list out on the owner's own files and say what it shows, keeping nothing (read only)
 *   keep_list   keep it on the owner's Today, replacing one of the same name, which it keeps as its earlier version (lib/argo.js keepVersion; at most AI_LISTS through this connector, 10 rows each)
 *   drop_list   take one away, by its name
 *
 * Every figure is worked out by lib/own.js from the files the database hands over for the key's own client only
 * (mcp_hubris). Keeping writes the owner's list and nothing else (mcp_own_swap,
 * supabase/migrations/20261222000004_mcp_own_swap.sql): no message, seal, charge or change to the owner's books.
 */
import { mapShape } from "../ontology.js";
import { MAX_OWN, WEEKDAYS, mapOf, namedLists, ownResult, ownSaid, readOwn, sameList, toolOf } from "../own.js";
import { AI_LISTS, keepVersion, trimmed } from "../argo.js";
import { proposeForGaps } from "../own_propose.js";
import { RECIPES } from "../tool_recipes.js";
import { hubrisOf, listKind } from "./data.js";
import { ToolError } from "./protocol.js";
import { day, join, table } from "./report.js";
import { cited, whereSaid } from "../cite.js";

const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const when = (every) => (every === 0 ? "never, only when they open it" : every === "day" ? "every morning" : `every ${WEEKDAYS[every]}`);
// every entry as stored, whatever it is: a save replaces them all, so leaving one out deletes it
const storedOf = (h) => (Array.isArray(h.inputs.own) ? h.inputs.own : []);

/** What a composed tool waits for when the files hold none of its kind of thing: said in place of an empty list. */
function toolNeeds(o, h) {
  const of = o.tool.of, map = mapOf(h.inputs, h.asOf), k = map.describe().kinds.find((x) => x.kind === of), def = map.kinds[of];
  return k.count ? null : def.from === "entered" ? `${def.plural.toLowerCase()}, added in Your business` : k.needs ?? null;
}

/** The day a list stands on: today for what the owner enters by hand, else the files' last day. */
const dayOf = (o, h) => (o.tool ? mapOf(h.inputs, h.asOf).dayOf(o.tool.of) : h.asOf);

/** One list and what it shows today, as text and as data: the text carries every row and figure the data holds. */
function shown(o, h) {
  const got = ownResult(o, h.inputs, h.asOf, { files: true }), r = o.tool && !got.total && !got.needs ? { ...got, needs: toolNeeds(o, h) } : got;
  // each row's lines, and how many more (the text shows the same); its file or table is named once a connection brought any
  const at = r.rows.map((x) => cited({ file: x.file ?? h.inputs.files.invoices, lines: x.lines }, h.inputs)), named = at.some((c) => c.files);
  const today = r.rows.map(({ who, value, says }, i) => { const { file, ...c } = at[i]; return { who, value, says, ...(named && !c.files ? { file } : {}), ...c }; });
  if (got.much) throw new ToolError(`Nothing was kept. ${got.much}`);
  const text = r.needs ? `It needs ${r.needs} before it can show anything.${/in Your business$/.test(r.needs) ? "" : " The owner sends one from Settings, like the invoices."}`
    : r.total ? table(["Who", "Today", "Where"], today.map((x) => [x.who, x.says, whereSaid(x, named ? undefined : (_, lines) => lines)]))
      + (r.total > r.rows.length ? `\n\nAnd ${r.total - r.rows.length} more; Today shows the first ${r.rows.length}.` : "")
    : `Nothing today, as of ${day(dayOf(o, h))}.`;
  return { text, data: { name: o.name, said: ownSaid(o, mapShape(h.setup)), kind: listKind(o), shows: o.every === 0 ? "only when opened" : o.every === "day" ? "every morning" : WEEKDAYS[o.every], today, count: r.total, needs: r.needs } };
}

/** Below this the owner is asked whether Hubris heard them right: the line lib/ai_build.js SURE draws in the app (held
 *  equal by lib/mcp/lists.test.mjs; importing it here would be a circle, since ai_build reads server.js's schema). */
export const SURE = 0.6;
const PIECES = ["recipe", "tool", "measure", "query", "reading"], GO_WITH = { inputs: "a recipe", op: "a measure", value: "a measure", item: "a measure", accounts: "a measure", line: "a query or a reading" };
const BOOK = "call map with build true for the recipe book and how to compose a tool";

/** A list as try_list and keep_list take it, so the one tried is the one kept, whatever the words would pick later. */
function piecesOf({ item, item_named: _shown, made_at: _at, every, ...o }) {
  const filled = (v) => v != null && !(typeof v === "object" && !Object.keys(v).length);
  const trim = (x) => Object.fromEntries(Object.entries(x).filter(([, v]) => filled(v)));
  return { ...trim(o), ...(o.query ? { query: trim(o.query) } : {}), ...(item ? { item: item.code } : {}), every: every === "day" ? "day" : WEEKDAYS[every].toLowerCase() };
}

/** The list Hubris picks from the owner's words alone, as pieces, and how sure it is that it heard them right. */
function fromWords(asked, h) {
  const p = proposeForGaps({ inputs: h.inputs, asOf: h.asOf, gaps: [{ id: "asked", words: asked }] })[0];
  if (!p) throw new ToolError(`These words alone do not pick a list. For the pieces, ${BOOK}, then try_list with a recipe or a tool. If nothing there shows what the owner asked, send their words to ask_for_a_part.`);
  return { pieces: piecesOf(p.own), sure: Math.round(p.sure * 100) / 100 };
}

/** A recipe's inputs, a yes or no read as one: "no" as text would otherwise count as given, which is yes. */
function recipeInputs({ recipe: id, inputs = {} }) {
  if (!Object.hasOwn(RECIPES, id)) throw new ToolError(`There is no recipe "${id}". The recipes: ${Object.keys(RECIPES).join(", ")}. For what each shows and takes, ${BOOK}.`);
  return Object.fromEntries(Object.entries(inputs).map(([k, v]) => {
    if (RECIPES[id].inputs[k]?.type !== "yes/no" || v == null || typeof v === "boolean") return [k, v];
    if (!/^(?:yes|no|true|false)$/i.test(v)) throw new ToolError(`${k} is yes or no: ${RECIPES[id].inputs[k].means}.`);
    return [k, /^(?:yes|true)$/i.test(v)];
  }));
}

/**
 * The list as the owner's assistant sent it, or as the owner's words pick it, checked against the owner's own files.
 * `clash`: the name was not given and the owner already keeps another list by it, which keeping this would replace.
 */
async function readIt(ctx, args) {
  const loose = Object.keys(GO_WITH).filter((k) => args[k] != null), words = !PIECES.some((k) => args[k] != null);
  if (words && loose.length) throw new ToolError(`${loose[0]} goes with ${GO_WITH[loose[0]]}: name one, or send only the owner's words in asked and Hubris picks the list.`);
  const inputs = args.recipe != null ? { inputs: recipeInputs(args) } : {};
  const h = await hubrisOf(ctx);
  const heard = words ? fromWords(args.asked, h) : null, name = String(args.name ?? "").trim();
  const raw = { ...(heard?.pieces ?? args), ...inputs, ...(name ? { name } : {}), ...(args.every ? { every: args.every } : {}) };
  // a recipe or a tool is named already; the name is put on once the rest has passed, so what is refused is what is wrong
  const own_name = !raw.name && (args.recipe != null || args.tool != null);
  const r = readOwn(own_name ? { ...raw, name: "List" } : raw, { rows: h.inputs.rows, map: mapShape(h.setup) });
  if (r.say) throw new ToolError(r.say);
  const own = { ...r.own, made_at: ctx.now().toISOString() };
  if (own_name) own.name = `${toolOf(own, h.inputs).name}${own.item_named ? `: ${own.item_named}` : ""}`.slice(0, 60).trim();
  return { h, own, sure: heard?.sure ?? 1, clash: !name && namedLists(h.inputs.own).some((o) => same(o.name, own.name) && !sameList(o, own)) };
}
const unsure = (sure) => `Hubris is not sure it heard this right (${sure} out of 1). Ask the owner whether this list is what they meant`;

/** Saves the lists worked out from h. False when someone changed them since h was read: nothing was written. */
async function save(ctx, h, list) {
  // the database takes at most AI_LISTS from an assistant (mcp_own_swap); the app keeps up to MAX_OWN, and says so
  if (list.length > AI_LISTS) throw new ToolError(`${h.business} keeps ${namedLists(h.inputs.own).length} of its own lists. Through you it can change them only while it keeps ${AI_LISTS} or fewer, so nothing was changed. In Built, in the owner app, the owner adds, changes and takes out as many as ${MAX_OWN} by hand.`);
  const out = await ctx.saveOwn(list, h.ownAt);
  if (out?.refused) throw new ToolError("That is more than Hubricon takes from an assistant at once, so nothing was kept. Take a list away with drop_list first.");
  if (out == null) throw new ToolError("This key is not active, so nothing was kept.");
  return !out.changed;
}

/** Works a change out on the owner's lists, again from the start when a person saved theirs meanwhile (null). */
async function untilSaved(work) {
  for (let n = 0; n < 8; n++) { const r = await work(); if (r) return r; }
  throw new ToolError("The owner's lists were being changed at the same moment, so nothing was kept. Try again.");
}

// ===================================================================== try_list --
export async function tryList(ctx, args = {}) {
  const { h, own, sure, clash } = await readIt(ctx, args);
  const s = shown(own, h);
  // a composed tool can be 4 KB and the assistant has it already: only what else it needs is said back
  const { tool: _tool, ...pieces } = piecesOf(own);
  return { text: join(`## Tried, not kept: ${own.name}`, `${s.data.said} On ${h.business}'s own files, as of ${day(dayOf(own, h))}.`, s.text,
    sure < SURE ? `${unsure(sure)} before keeping it.` : "",
    clash ? `The owner already keeps another list called ${own.name}: keeping this one replaces it. Give it a name of its own to keep both.` : "",
    `Read it back to the owner in those words. If it is what they meant, keep_list with ${own.tool ? "the same tool and " : ""}these pieces: ${JSON.stringify(pieces)}`),
  data: { kept: false, ...s.data, pieces, ...(sure < SURE ? { sure } : {}) } };
}

// ==================================================================== keep_list --
export const keepList = (ctx, args = {}) => untilSaved(() => keepOnce(ctx, args));
async function keepOnce(ctx, args) {
  const { h, own, sure, clash } = await readIt(ctx, args);
  if (sure < SURE) throw new ToolError(`Nothing was kept. ${unsure(sure)}: "${ownSaid(own, mapShape(h.setup))}" If it is, keep_list with these pieces: ${JSON.stringify(piecesOf(own))}`);
  if (clash) throw new ToolError(`Nothing was kept: the owner already keeps another list called ${own.name}. Give this one a name of its own, or that name to replace it.`);
  const s = shown(own, h);
  // a list of the same name is replaced, and kept as its earlier version (Argo, lib/argo.js keepVersion), so one step in
  // Built puts it back
  const { list, replaced, same: already } = keepVersion(storedOf(h), own, ctx.now().toISOString());
  if (!already && !(await save(ctx, h, list))) return null;
  return { text: join(`## ${already ? "Already kept" : replaced ? "Changed" : "Kept"}: ${own.name}`, `${s.data.said} It shows on the owner's Today ${when(own.every)}, worked out from their own files each time.`,
    "### What it shows today", s.text, "Nothing is sent: it shows on Today, and the owner decides. describe lists every list kept; drop_list takes one away."), data: { kept: true, replaced, ...s.data } };
}

// ==================================================================== drop_list --
export const dropList = (ctx, args = {}) => untilSaved(() => dropOnce(ctx, args));
async function dropOnce(ctx, { name }) {
  const h = await hubrisOf(ctx);
  const list = namedLists(h.inputs.own);
  const gone = list.find((o) => same(o.name, name));
  if (!gone) throw new ToolError(list.length ? `No list is called "${String(name ?? "").slice(0, 60)}". Kept: ${list.map((o) => o.name).join(", ")}.` : "No list is kept yet.");
  const kept = trimmed(storedOf(h).filter((o) => !same(o?.name, name)));
  if (!(await save(ctx, h, kept))) return null;
  const left = kept.length;
  return { text: `Taken away: ${gone.name}. It no longer shows on the owner's Today. Lists still kept: ${left}.`, data: { dropped: gone.name, left } };
}
