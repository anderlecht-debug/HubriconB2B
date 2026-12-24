/**
 * What an assistant reads before it builds a list the owner's words alone did not pick: the recipe book
 * (lib/tool_recipes.js) and how a tool is composed (lib/tool.js), added to map's answer when it is called with
 * { build: true }. It is asked for, never carried on a card: a card is resent to the owner's assistant on every turn,
 * and most gaps are built from the owner's words with neither (lib/mcp/lists.js).
 *
 * Every name here is read off the code that checks it (RECIPES, BLOCKS, the map's own shape), so the book cannot offer a
 * recipe, block, property or link that try_list would then refuse.
 *
 *   recipesSaid(), toolSaidHow()   the book and the grammar as text; Hubris's own builder reads the same (lib/ai_build.js)
 *   withBuild(answer, { build })   map's answer as it is, or with the book added
 *   EXAMPLE                        the one composed tool shown; lib/mcp/lists.test.mjs runs it
 */
import { inLast } from "../last_day.js";
import { SHARED, SHEETS } from "../ontology.js";
import { MAX_TOOL_BYTES } from "../own.js";
import { BLOCKS, MAX_BLOCKS, MAX_ROWS, MAX_WHERE } from "../tool.js";
import { RECIPES } from "../tool_recipes.js";
import { join } from "./report.js";

export const EXAMPLE = { name: "Big this quarter", of: "customer", where: [{ property: "quarter_usd", op: ">", value: 5000 }], blocks: [
  { id: "sum", block: "calculation", name: "quarter_usd", unit: "$", formula: { sum: { path: ["places"], property: "total_usd", where: [{ property: "date", op: ">=", value: inLast(90) }] } } },
  { id: "rows", block: "table", show: ["account", "quarter_usd"], sort: [{ by: "quarter_usd", dir: "desc" }] }] };

const inputSaid = (n, s) => `${n} (${s.type}${s.required ? ", needed" : s.default != null ? `, ${s.default === true ? "yes" : s.default === false ? "no" : s.default} by default` : ""}): ${s.means}`;
const recipes = () => Object.entries(RECIPES).map(([id, r]) => ({ recipe: id, shows: r.means, inputs: Object.entries(r.inputs).map(([n, s]) => inputSaid(n, s)) }));

// the blocks a list on Today is made of are given in full; the rest only draw the tool's own screen
const SCREEN = { figures: "figures: [{label, measure, where?}]", pie: "by, measure?", bar: "x, by?, measure?, bucket? week|month", pivot: "rows: [1 or 2 groups], column?: a group across, measures?; a group is a property or {property: a date, bucket: week|month|quarter|year}", details: "show?, actions?", schedule: "date, days_ahead?, days_back?", board: "by: a word or yes/no, show? up to 4, sort?, measure?", calendar: "date, show? up to 4, span? month|week", form: "action", connection: "" };
const GRAMMAR = [
  `A tool is {name, of: a kind, where?, any?, blocks}, at most ${MAX_BLOCKS} blocks and ${MAX_TOOL_BYTES / 1024} KB. It needs one table, pivot, board or calendar block: its rows are the list. On a board (a column a value) and a calendar people move things by hand, if Hubris keeps the value.`,
  `where: at most ${MAX_WHERE} of {property, op, value}, all met. any: the same, one enough (an "or"). op: = != > >= < <= contains is_empty not_empty. A date's value: YYYY-MM-DD, "today", "90 days ago" or "in 14 days".`,
  "Every block has its own id (a-z, 0-9, _) and block, one of these:",
  `table: show (1 to 8 properties), sort? [{by, dir: asc|desc}], limit? (up to ${MAX_ROWS}), fill? (which of show the owner types in and saves together, for what no file says: ${Object.entries(SHEETS).map(([k, ps]) => `${k} ${ps.join(", ")}`).join("; ")}; show then starts with account, item or supplier).`,
  "calculation: name, unit? ($ % days units count), of? (another kind), and formula or rank {by, dir?}. It adds a number to each thing, used by name in where, table and later formulas.",
  "formula: {property}, {number}, {days_since: a date}, {op, a, b} with op + - * / pct (a against b, in %) or (b where a is empty), or {sum|avg|min|max|first|count: {path: [links], property, where?}} over linked things; count takes no property, and may take per (a link) to count what those lead to, each once: the orders an item is on are {count: {path: [places, has_line], where, per: has_line}}, since one order can have two lines of it; a where value there may be {outer: a property of the first thing}.",
  "check: days (\"every day\" or a weekday it shows on Today).",
  `Own screen: ${Object.keys(BLOCKS).filter((b) => b in SCREEN).map((b) => `${b}${SCREEN[b] ? ` (${SCREEN[b]})` : ""}`).join(", ")}. measure: {op: count|sum|avg|min|max, property}.`,
];
const kinds = (map) => Object.keys(map.kinds).map((kind) => ({ of: kind,
  properties: Object.entries(map.propertiesOf(kind)).map(([p, d]) => (d.type === "date" ? `${p}*` : p)).join(", "),
  links: map.linksOf(kind).map((l) => `${l.link} > ${l.to}`).join(", ") }));

export const recipesSaid = () => recipes().map((r) => `- ${r.recipe}: ${r.shows}${r.inputs.length ? ` Inputs: ${r.inputs.join("; ")}.` : ""}`).join("\n");
export const toolSaidHow = () => [...GRAMMAR.map((l) => `- ${l}`), `Example: ${JSON.stringify(EXAMPLE)}`].join("\n");
/** Each kind a tool may be composed of: every map's, or with a business's own shape (lib/ontology.js mapShape), its own too. */
export const kindsSaid = (map = SHARED) => kinds(map).map((k) => `- ${k.of}: ${k.properties}. Links: ${k.links}.`).join("\n");

export function withBuild(answer, { build = false } = {}, map = SHARED) {
  if (!build) return answer;
  const book = recipes(), made_of = kinds(map);
  const text = join(answer.text,
    "## Building a list", "First, try_list with only asked, the owner's own words. If none it shows is the one, give it one of these.",
    "### Recipes: recipe, inputs {name: value}\nAn item: its name or code.",
    recipesSaid(), "### A tool from the map: tool", toolSaidHow(), "### Each kind's properties (* a date) and links", kindsSaid(map));
  // the properties' meanings and the interfaces are map's own answer, without build: neither is needed to compose
  const { as_of, kinds: ks } = answer.data;
  return { text, data: { as_of, kinds: ks.map(({ kind, count, state }) => ({ kind, count, state })), recipes: book, tool: { grammar: GRAMMAR, example: EXAMPLE, made_of } } };
}
