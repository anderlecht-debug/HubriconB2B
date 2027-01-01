/**
 * FOR TESTS ONLY: nothing under api/ loads this, and lib/mcp/server.test.mjs holds that. The two tools that tried and proposed a list through
 * the connector until 2026-12-29. No list is offered to anybody now, but one proposed before still waits in an owner's
 * app, is turned on, changed or refused there, and stays on: the tests of that put one in front of an owner the way
 * it was, by handing LISTS_BEFORE to handleMcp as `more`.
 *
 *   try_list    work a list out on the owner's own files and say what it shows, keeping nothing
 *   keep_list   propose it: a draft in the owner's app (lib/ai_draft.js), a new list or a new version of the one of that name
 */
import { mapShape } from "../ontology.js";
import { doubtNotes, readsIn } from "../line_names.js";
import { LIST_READINGS, MAX_OWN, MEASURES, WEEKDAYS, mapOf, namedLists, ownResult, ownSaid, readOwn, sameList, toolOf, workedOf } from "../own.js";
import { hubrisOf, listKind } from "./data.js";
import { ToolError } from "./protocol.js";
import { day, join, table } from "./report.js";
import { cited, whereSaid } from "../cite.js";
import { aiText, plainWords } from "../ai_words.js";
import { inLast } from "../last_day.js";
import { filesHeld, namesKnown } from "../ai_read_back.js";
import { ofAi, quoted } from "../worked_out.js";
import { ask, same } from "./lists.js";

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
  const doubts = r.needs ? [] : doubtNotes(mapOf(h.inputs, h.asOf), readsIn({ ...o, tool: toolOf(o, h.inputs) })).map((x) => x.text);
  const text = r.needs ? `It needs ${r.needs} before it can show anything.${/in Your business$/.test(r.needs) ? "" : " The owner sends one from Settings, like the invoices."}`
    : r.total ? table(["Who", "Today", "Where"], today.map((x) => [x.who, x.says, whereSaid(x, named ? undefined : (_, lines) => lines)]))
      + (r.total > r.rows.length ? `\n\nAnd ${r.total - r.rows.length} more; Today shows the first ${r.rows.length}.` : "") + (doubts.length ? `\n\nNot sure yet, so say it with these: ${doubts.join(" ")}` : "")
    : `Nothing today, as of ${day(dayOf(o, h))}.`;
  return { text, data: { name: o.name, said: ownSaid(o, mapShape(h.setup)), kind: listKind(o), shows: o.every === 0 ? "only when opened" : o.every === "day" ? "every morning" : WEEKDAYS[o.every], today, count: r.total, needs: r.needs, ...(doubts.length ? { doubts } : {}) } };
}

const PIECES = ["tool", "measure", "query", "reading"], GO_WITH = { op: "a measure", value: "a measure", item: "a measure", accounts: "a measure", line: "a query or a reading" };
const byWords = (args) => !PIECES.some((k) => args[k] != null);
/** Words are never turned into a list here: there is none ready-made, so the assistant puts the pieces together itself. */
const NO_PIECES = "Send the pieces of the list with the owner's words: a tool, a query, a measure or a reading.";

/** A list as try_list and keep_list take it, so the one tried is the one kept, whatever the words would pick later. */
function piecesOf({ item, item_named: _shown, made_at: _at, every, ...o }) {
  const filled = (v) => v != null && !(typeof v === "object" && !Object.keys(v).length);
  const trim = (x) => Object.fromEntries(Object.entries(x).filter(([, v]) => filled(v)));
  return { ...trim(o), ...(o.query ? { query: trim(o.query) } : {}), ...(item ? { item: item.code } : {}), every: every === "day" ? "day" : WEEKDAYS[every].toLowerCase() };
}

/**
 * The list as the owner's assistant sent it, checked against the owner's own files.
 * `clash`: the name was not given and the owner already keeps another list by it, which keeping this would replace.
 */
async function readIt(ctx, given) {
  const h = await hubrisOf(ctx), args = plainWords(given, namesKnown(filesHeld(h)));   // no quote mark, line break or hidden character of its comes in, but in a name their files hold
  const loose = Object.keys(GO_WITH).filter((k) => args[k] != null);
  if (byWords(args)) throw new ToolError(loose.length ? `${loose[0]} goes with ${GO_WITH[loose[0]]}: name one.` : NO_PIECES);
  const { recipe: _r, inputs: _i, ...given2 } = args, name = String(args.name ?? "").trim(), raw = { ...given2, ...(name ? { name } : {}) };
  // a tool is named already; the name is put on once the rest has passed, so what is refused is what is wrong
  const own_name = !raw.name && args.tool != null;
  const r = readOwn(own_name ? { ...raw, name: "List" } : raw, { rows: h.inputs.rows, map: mapShape(h.setup) });
  if (r.say) throw new ToolError(r.say);
  const own = { ...r.own, made_at: ctx.now().toISOString() };
  if (own_name) own.name = `${toolOf(own, h.inputs).name}${own.item_named ? `: ${own.item_named}` : ""}`.slice(0, 60).trim();
  return { h, own, clash: !name && namedLists(h.inputs.own).some((o) => same(o.name, own.name) && !sameList(o, own)) };
}
// ===================================================================== try_list --
export async function tryList(ctx, args = {}) {
  const { h, own, clash } = await readIt(ctx, args);
  const s = shown(own, h), worked = workedOf({ ...own, ai: ofAi(own) }, h.inputs, h.asOf);
  // a composed tool can be 4 KB and the assistant has it already: only what else it needs is said back
  const { tool: _tool, ...pieces } = piecesOf(own);
  return { text: join(`## Tried, not kept: ${aiText(own.name)}`, `${s.data.said} On ${h.business}'s own files, as of ${day(dayOf(own, h))}.`, s.text,
    clash ? `The owner already keeps another list called ${aiText(own.name)}: proposing this one asks to replace it. Give it a name of its own to keep both.` : "",
    worked ? `How each figure you made up is worked out: ${worked} The owner reads this beside it, so say it with the figure.` : "",
    `Tell the owner what it lists and how each figure is worked out. If they want it, keep_list with ${own.tool ? "the same tool and " : ""}these pieces: ${JSON.stringify(pieces)}`),
  data: { kept: false, ...s.data, ...(worked ? { worked } : {}), pieces } };
}

// ==================================================================== keep_list --
/** Checked exactly as try_list tries it, then put in front of the owner as a draft: on once they say yes in the app, and never before. */
export async function keepList(ctx, args = {}) {
  const { h, own, clash } = await readIt(ctx, args);
  if (clash) throw new ToolError(`Nothing was proposed: the owner already keeps another list called ${aiText(own.name)}. Give this one a name of its own, or that name to replace it.`);
  const s = shown(own, h), kept = namedLists(h.inputs.own), was = kept.find((o) => same(o.name, own.name)) ?? null, worked = workedOf({ ...own, ai: ofAi(own, was) }, h.inputs, h.asOf);
  if (was && sameList(was, own) && (was.every ?? "day") === (own.every ?? "day")) return { text: join(`## Already on: ${quoted(was)}`, `${s.data.said} The owner has this list already, so there is nothing to ask them.`, "### What it shows today", s.text), data: { kept: true, waiting: false, ...s.data } };
  if (!was && kept.length >= MAX_OWN) throw new ToolError(`Nothing was proposed: ${h.business} keeps ${MAX_OWN} lists, the most there is room for. The owner takes one out in Hubris first.`);
  const { made_at: _at, ...plain } = own, w = await ask(ctx, h, "keep_list", was?.name ?? own.name, plain, s.data.count ?? 0);
  return { text: join(`## ${w.already ? "Already waiting" : "Waiting"} for the owner's yes: ${aiText(own.name)} (${w.ref})`, `${s.data.said} It is not on yet. ${was ? `It would replace the ${quoted(was)} they have, which is kept as the version before.` : `Once they turn it on it shows on their Today ${when(own.every)}, worked out from their own files each time.`}`,
    "### What it would show today", s.text, worked ? `Beside its rows the owner reads how each figure you made up is worked out, and that the names are yours: ${worked} Where that is not what a figure is called, change it and propose the list again.` : "", `The owner sees it in their app with your words, what it reads and what it shows, and turns it on, changes it first or says no: ${w.page}. Tell them it is there. describe says which, once they have.`),
  data: { kept: false, waiting: true, proposal: w.ref, replaces: Boolean(was), page: w.page, ...s.data, ...(worked ? { worked } : {}) } };
}

/** A schema without its descriptions: a list's query is described once, on query itself, to keep tools/list small. */
const bare = (s) => (Array.isArray(s) ? s.map(bare) : s && typeof s === "object"
  ? Object.fromEntries(Object.entries(s).filter(([k]) => k !== "description").map(([k, v]) => [k, k === "enum" ? v : bare(v)])) : s);

/** A list from the ready parts: one of a measure, a query or a reading, with the days it shows. */
export const LIST_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string", minLength: 1, maxLength: 60, description: "Short, e.g. \"Fryer oil watch\"." },
    asked: { type: "string", minLength: 1, maxLength: 300, description: "The owner's own words." },
    every: { type: "string", enum: ["day", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"], description: "\"day\" (each morning, the default) or a weekday." },
    // the query's own schema is query's, declared once on tools/list; lib/own.js readOwn checks a list's query with
    // lib/model.js checkQuery (fields, ops, types, at most 6 conditions, 2 KB) and keeps only what that rebuilds
    query: { type: "object", description: "A query exactly as the query block takes it (at most 6 conditions): its rows are the list." },
    reading: { type: "string", enum: Object.keys(LIST_READINGS), description: "running_low needs a stock count." },
    line: {
      type: "object", description: "With a query or reading: only rows over or under value. field: a number column of the query (a measure's too, e.g. sum_total_usd), or a reading's own (running_low: days_left; supplier_rises: rise_pct, more_a_year_usd).",
      properties: { field: { type: "string", maxLength: 60 }, op: { type: "string", enum: ["over", "under"] }, value: { type: "number" } },
      required: ["field", "op", "value"], additionalProperties: false,
    },
    measure: { type: "string", enum: Object.keys(MEASURES), description: "A ready measure, with op and value. Accounts: spend_change_pct is the last 4 weeks against usual, in %; days_since_item needs item (accounts that bought it 3+ times); item_fit_pct needs item (never bought it; % of their buying its buyers share). Items: days_of_stock needs a stock count." },
    op: { type: "string", enum: ["over", "under"], description: "With measure. \"Spends 20% less\" is spend_change_pct under -20." },
    value: { type: "number", description: "With measure: the line, in its unit (days, % or dollars)." },
    item: { type: "string", maxLength: 120, description: "For an item measure: the item as the invoices name it, or its code." },
    accounts: { type: "array", maxItems: 20, items: { type: "string", maxLength: 120 }, description: "With an account measure: only these accounts." },
  },
  required: ["name", "asked"],
  additionalProperties: false,
};

/**
 * What try_list takes, described: the owner's words with a composed tool or one of the parts above.
 * keep_list takes the same, bare. What is wrong in a tool is named by the check (lib/own.js readOwn).
 */
export const TRY_SCHEMA = {
  type: "object",
  properties: {
    ...LIST_SCHEMA.properties,
    tool: { type: "object", description: "A tool (lib/tool.js)." },
  },
  required: ["asked"],
  additionalProperties: false,
};

export const EXAMPLE = { name: "Big this quarter", of: "customer", where: [{ property: "quarter_usd", op: ">", value: 5000 }], blocks: [
  { id: "s", block: "calculation", name: "quarter_usd", unit: "$", formula: { sum: { path: ["places"], property: "total_usd", where: [{ property: "date", op: ">=", value: inLast(90) }] } } },
  { id: "r", block: "table", show: ["account", "quarter_usd"], sort: [{ by: "quarter_usd", dir: "desc" }] }] };

export const LISTS_BEFORE = [
  {
    name: "try_list",
    title: "Try a list",
    description: "Try a list on the owner's files and say what it shows today, keeping nothing. Give the owner's own words in asked, a name, and one of tool, query, reading or measure. Read it back; on their yes, keep_list with its pieces.",
    inputSchema: TRY_SCHEMA,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: (args, ctx) => tryList(ctx, args),
  },
  {
    name: "keep_list",
    title: "Propose a list",
    description: "Propose a list, with the pieces try_list answers, once the owner has heard it read back. It waits in the signed-in Hubricon app, and only the owner's yes there turns it on. With the name of a list they have, it is a new version of it. It only shows: nothing is sent or charged.",
    inputSchema: bare(TRY_SCHEMA),
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: (args, ctx) => keepList(ctx, args),
  },
];
