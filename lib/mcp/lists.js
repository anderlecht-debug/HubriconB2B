/**
 * The owner's own lists, through the connector (docs/build/OWN.md; docs/build/FDE.md, "The connector's building blocks
 * (2026-12-12)"): the owner tells their own assistant what they want to keep an eye on, in their own words. The
 * assistant sends only those words (`asked`) and Hubris picks the list (lib/own_propose.js proposeForGaps), the same one
 * the app would propose for them; or it gives the pieces itself: a recipe with its inputs, a tool composed from the map
 * (both in map's answer with build), a measure with a line, a query, or a shared reading. It tries it, reads it back,
 * and proposes it once the owner says that's what they meant. It waits in the app, and only the owner's yes there turns it on.
 * Three tools:
 *
 *   try_list    work a list out on the owner's own files and say what it shows, keeping nothing (read only)
 *   keep_list   propose it: a draft in the owner's app (lib/ai_draft.js), a new list or a new version of the one of that name
 *   drop_list   propose taking one out, by its name
 *
 * Every figure is worked out by lib/own.js from the files the database hands over for the key's own client only
 * (mcp_hubris). Until 2026-12-22 keep_list turned a list on by itself, on a yes said to the assistant that Hubricon could not
 * see. Now both leave a proposal (mcp_change_propose, supabase/migrations/20261221000002_connector_proposals.sql) and write nothing else.
 */
import { mapShape } from "../ontology.js";
import { MAX_OWN, WEEKDAYS, mapOf, namedLists, ownResult, ownSaid, readOwn, sameList, toolOf } from "../own.js";
import { firstThatFits } from "../covers.js";
import { closestTo } from "../owner_gaps.js";
import { INTENTS, fold } from "../own_intents.js";
import { proposeForGaps } from "../own_propose.js";
import { RECIPES } from "../tool_recipes.js";
import { hubrisOf, listKind } from "./data.js";
import { APP } from "./objects.js";
import { ToolError } from "./protocol.js";
import { day, join, table } from "./report.js";
import { cited, whereSaid } from "../cite.js";

const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const when = (every) => (every === 0 ? "never, only when they open it" : every === "day" ? "every morning" : `every ${WEEKDAYS[every]}`);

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

/**
 * The list Hubris picks from the owner's words alone, as pieces, how sure it is that it heard them right, and what in the words
 * the list does not cover (lib/covers.js, the rule the app holds a typed ask to): one that runs against the words is not picked.
 */
function fromWords(asked, h) {
  // words that mean two lists as readily: the owner says which, here as in the app
  const either = closestTo(asked, { inputs: h.inputs, software: false }).filter((x) => x.either);
  if (either.length > 1) throw new ToolError(`These words could mean either of ${either.length} lists, and only the owner can say which: ${either.map((x) => `${x.name} ("${x.shows.split(" Beside each:")[0]}"), asked for as "${x.asked}"`).join("; or ")}. Ask them, then try_list with the question of the one they pick.`);
  // the question of the one they picked is ours, and means that list
  const picked = INTENTS.find((i) => i.list && fold(i.asked) === fold(asked));
  if (picked) return { pieces: { ...picked.list, asked }, sure: 1, left: [], took: [] };
  const { p, left, took, stop } = firstThatFits(asked, proposeForGaps({ inputs: h.inputs, asOf: h.asOf, gaps: [{ id: "asked", words: asked }] }), { inputs: h.inputs, map: mapShape(h.setup) });
  if (stop) throw new ToolError(`These words alone do not pick a list: none of ours shows this part: "${stop}". For the pieces, ${BOOK}, then try_list with a recipe or a tool. If nothing there shows it, send their words to ask_for_a_part.`);
  if (!p) throw new ToolError(`These words alone do not pick a list. For the pieces, ${BOOK}, then try_list with a recipe or a tool. If nothing there shows what the owner asked, send their words to ask_for_a_part.`);
  // a list with none of their words in it is a guess however sure the ear is
  return { pieces: piecesOf(p.own), sure: Math.round((p.guess ? Math.min(p.sure, SURE - 0.01) : p.sure) * 100) / 100, left, took };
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
  return { h, own, sure: heard?.sure ?? 1, left: heard?.left ?? [], took: heard?.took ?? [], clash: !name && namedLists(h.inputs.own).some((o) => same(o.name, own.name) && !sameList(o, own)) };
}
const readAs = (took) => (took.length ? `Hubris took ${took.map((t) => `"${t.said}" to mean ${t.as}`).join(", and ")}. Say so when you read it back.` : "");
const uncovered = (left) => (left.length ? `In the owner's words and not in this list: ${left.map((x) => `"${x}"`).join(", ")}. Tell them so.` : "");
const unsure = (sure) => `Hubris is not sure it heard this right (${sure} out of 1). Ask the owner whether this list is what they meant`;

/** Leaves it in the owner's app, waiting for their yes (lib/ai_draft.js). Nothing here writes the owner's lists: this connector has no way to. */
async function ask(ctx, h, action, name, args) {
  const out = await ctx.saveProposal({ action, target: { kind: "list", key: name, title: name }, args, why: null });
  if (out?.refused === "said_no") throw new ToolError(`Not proposed: the owner said no to this same ${action === "drop_list" ? "request" : "list"} on ${day(String(out.decided_at ?? "").slice(0, 10))}. Ask them what they would change, then propose that.`);
  if (out?.refused === "full") throw new ToolError(`Not proposed: ${out.cap} things already wait for the owner's yes. Ask them to answer those first: ${APP}#home`);
  if (out?.refused === "daily_cap") throw new ToolError(`Not proposed: ${out.cap} a day is the most. Propose it tomorrow.`);
  if (!out?.id) throw new ToolError("This key is not active, so nothing was proposed.");
  return { ref: String(out.id).slice(0, 8), already: Boolean(out.already), page: action === "drop_list" ? `${APP}#home` : `${APP}#business?${new URLSearchParams({ build: `ai:${out.id}` })}` };
}

// ===================================================================== try_list --
export async function tryList(ctx, args = {}) {
  const { h, own, sure, left, took, clash } = await readIt(ctx, args);
  const s = shown(own, h);
  // a composed tool can be 4 KB and the assistant has it already: only what else it needs is said back
  const { tool: _tool, ...pieces } = piecesOf(own);
  return { text: join(`## Tried, not kept: ${own.name}`, `${s.data.said} On ${h.business}'s own files, as of ${day(dayOf(own, h))}.`, s.text,
    sure < SURE ? `${unsure(sure)} before proposing it.` : "", readAs(took), uncovered(left),
    clash ? `The owner already keeps another list called ${own.name}: proposing this one asks to replace it. Give it a name of its own to keep both.` : "",
    `Read it back to the owner in those words. If it is what they meant, keep_list with ${own.tool ? "the same tool and " : ""}these pieces: ${JSON.stringify(pieces)}`),
  data: { kept: false, ...s.data, pieces, ...(sure < SURE ? { sure } : {}), ...(took.length ? { took } : {}), ...(left.length ? { left } : {}) } };
}

// ==================================================================== keep_list --
/** Checked exactly as try_list tries it, then put in front of the owner as a draft: on once they say yes in the app, and never before. */
export async function keepList(ctx, args = {}) {
  const { h, own, sure, left, took, clash } = await readIt(ctx, args);
  if (sure < SURE) throw new ToolError(`Nothing was proposed. ${unsure(sure)}: "${ownSaid(own, mapShape(h.setup))}" If it is, keep_list with these pieces: ${JSON.stringify(piecesOf(own))}`);
  if (clash) throw new ToolError(`Nothing was proposed: the owner already keeps another list called ${own.name}. Give this one a name of its own, or that name to replace it.`);
  const s = shown(own, h), kept = namedLists(h.inputs.own), was = kept.find((o) => same(o.name, own.name)) ?? null;
  if (was && sameList(was, own) && (was.every ?? "day") === (own.every ?? "day")) return { text: join(`## Already on: ${was.name}`, `${s.data.said} The owner has this list already, so there is nothing to ask them.`, "### What it shows today", s.text), data: { kept: true, waiting: false, ...s.data } };
  if (!was && kept.length >= MAX_OWN) throw new ToolError(`Nothing was proposed: ${h.business} keeps ${MAX_OWN} lists, the most there is room for. The owner takes one out in Build first.`);
  const { made_at: _at, ...plain } = own, w = await ask(ctx, h, "keep_list", was?.name ?? own.name, plain);
  return { text: join(`## ${w.already ? "Already waiting" : "Waiting"} for the owner's yes: ${own.name} (${w.ref})`, `${s.data.said} It is not on yet. ${was ? `It would replace the ${was.name} they have, which is kept as the version before.` : `Once they turn it on it shows on their Today ${when(own.every)}, worked out from their own files each time.`}`,
    readAs(took), uncovered(left), "### What it would show today", s.text, `The owner sees it in their app with your words, what it reads and what it shows, and turns it on, changes it first or says no: ${w.page}. Tell them it is there. describe says which, once they have.`),
  data: { kept: false, waiting: true, proposal: w.ref, replaces: Boolean(was), page: w.page, ...s.data, ...(took.length ? { took } : {}), ...(left.length ? { left } : {}) } };
}

// ==================================================================== drop_list --
export async function dropList(ctx, { name } = {}) {
  const h = await hubrisOf(ctx), list = namedLists(h.inputs.own), gone = list.find((o) => same(o.name, name));
  if (!gone) throw new ToolError(list.length ? `No list is called "${String(name ?? "").slice(0, 60)}". Kept: ${list.map((o) => o.name).join(", ")}.` : "No list is kept yet.");
  const w = await ask(ctx, h, "drop_list", gone.name, {});
  return { text: `${w.already ? "Already waiting" : "Waiting"} for the owner's yes: take out ${gone.name} (${w.ref}). It stays on until they say so in their app: ${w.page}`, data: { dropped: false, waiting: true, proposal: w.ref, name: gone.name, page: w.page } };
}
