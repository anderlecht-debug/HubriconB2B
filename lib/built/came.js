/**
 * Who put a thing there (docs/build/BUILDER.md, section 3). The server says it from the way the thing came in, on the entry itself, and nothing a piece
 * sends has any part in it:
 *
 *   nothing            the owner or somebody of theirs, by hand; `by` says who
 *   { way: "sheet", name }     a spreadsheet of the owner's
 *   { way: "claude" }          their own Claude trying things out, through software_examples, or the piece's own code in a draft with nobody pressing
 *   and changed: true          somebody changed it by hand since: from there on it is theirs
 *
 * What their Claude put in is an example. It stands in a draft alone: never on Today, in a reminder, in a file or with a number of the business's own.
 *
 *   isExample(e), wayOf(e)     "typed", "sheet" or "example"
 *   exampleIn(tried, kinds)    the examples among what was tried, of these kinds
 *   cameOf(tried)              what the owner reads before clearing or turning on: { typed, sheets: [{ name, n }], examples, began: { n, names } }
 *   pointed({ theirs, examples, manifests })    examples that something of theirs names: [{ id: "press/k1", name, one, by: [name], n, with: [id], and: [name] }].
 *                              with: the examples that one names in turn, which would have to stay beside it
 * Pure: no clock, no storage.
 */
import { fold } from "../trade_words.js";

export const CLAUDE = "Your Claude", AN_EXAMPLE = Object.freeze({ way: "claude" });
const idOf = (e) => `${e.kind}/${e.key}`;
export const isExample = (e) => e?.came?.way === "claude" && e.came.changed !== true;
export const wayOf = (e) => (isExample(e) ? "example" : e.came?.way === "sheet" && e.came.changed !== true ? "sheet" : "typed");
export const exampleIn = (tried, kinds) => tried.filter((e) => !e.gone && isExample(e) && kinds.includes(e.kind));
/** Changed by hand: what was an example, or a line of a sheet, is theirs from here on, and still says where it began. */
export const handled = (came) => (came ? { came: { ...came, changed: true } } : {});
export const asTheirs = (e) => ({ ...e, ...handled(e.came) });

export function cameOf(tried) {
  const stand = tried.filter((e) => !e.gone || (e.base != null && !isExample(e))), of = (way) => stand.filter((e) => wayOf(e) === way), sheets = new Map(), began = of("typed").filter((e) => e.came?.way === "claude" && !e.gone);
  for (const e of of("sheet")) sheets.set(e.came.name, (sheets.get(e.came.name) ?? 0) + 1);
  return { typed: of("typed").length, sheets: [...sheets].map(([name, n]) => ({ name, n })), examples: of("example").length, began: { n: began.length, names: began.slice(0, 5).map((e) => e.name) } };
}

export function pointed({ theirs, examples, manifests }) {
  const defs = new Map(manifests.flatMap((m) => m.adds.map((k) => [k.id, k]))), names = (xs) => new Map(xs.map((e) => [`${e.kind}/${fold(e.name)}`, e])), made = names(examples), own = names(theirs.filter((e) => !e.gone)), by = new Map();
  /** The examples a thing names, where nothing of theirs goes by that name. */
  const named = (e) => Object.entries(defs.get(e.kind)?.links ?? {}).map(([p, to]) => `${to}/${fold(String(e.row[p] ?? ""))}`).filter((at) => made.has(at) && !own.has(at)).map((at) => made.get(at));
  for (const e of theirs) if (!e.gone) for (const x of new Set(named(e))) (by.get(idOf(x)) ?? by.set(idOf(x), { x, by: [] }).get(idOf(x))).by.push(e.name);
  const all = (x) => { const out = new Map(), walk = (y) => { for (const z of named(y)) if (z !== x && !out.has(idOf(z))) { out.set(idOf(z), z); walk(z); } }; walk(x); return [...out.values()]; };
  return [...by].map(([id, { x, by: who }]) => { const more = all(x); return { id, name: x.name, one: defs.get(x.kind).name.toLowerCase(), by: who.slice(0, 5), n: who.length, with: more.map(idOf), and: more.map((y) => y.name) }; });
}
