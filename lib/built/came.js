/**
 * Who put a thing there (docs/build/BUILDER.md, section 3). The server says it from the way the thing came in, on the entry itself, and nothing a piece
 * sends has any part in it:
 *
 *   nothing            the owner or somebody of theirs, by hand; `by` says who
 *   { way: "sheet", name }     a spreadsheet of the owner's
 *   { way: "claude" }          their own Claude trying things out, through software_examples. sent: what it called one that got another name
 *   { way: "code" }            in a draft, the piece's own code, with nothing in it that a person typed: a press says yes to a button, not to what it made
 *   and self: true             in a draft, one the business really has that the piece's own code changed, with nothing in the change that a person typed
 *   and changed: true          somebody changed it by hand since: from there on it is theirs
 *
 * What their Claude put in is an example. It, and what the piece's code made, stand in a draft alone: never on Today, in a reminder or in a file.
 *
 *   isExample(e), wayOf(e)     made up by either; "typed", "sheet", "example" (their Claude's) or "added" (the code's)
 *   isTheirs(e)                typed, or from a sheet of theirs: what "keep" keeps
 *   exampleIn(tried, kinds)    their Claude's examples among what was tried, of these kinds; addedIn: what the code made
 *   cameOf(tried)              what the owner reads before clearing or turning on: { typed, sheets: [{ name, n }], examples, began: { n, names },
 *                              added: { n, made, of: [{ id, name, did: "added" | "changed" | "removed" }] } }. made: those of them that are new
 *   pointed({ theirs, examples, manifests })    examples that something of theirs names: [{ id: "press/k1", name, one, by: [name], n, with: [id], and: [name] }].
 *                              added: true on one the code made.
 *                              with: the examples that one names in turn, which would have to stay beside it
 * Pure: no clock, no storage.
 */
import { fold } from "../trade_words.js";

export const CLAUDE = "Your Claude", AN_EXAMPLE = Object.freeze({ way: "claude" });
const idOf = (e) => `${e.kind}/${e.key}`;
export const isExample = (e) => ["claude", "code"].includes(e?.came?.way) && e.came.changed !== true;
export const wayOf = (e) => (e.came?.self || (isExample(e) && e.came.way === "code") ? "added" : isExample(e) ? "example" : e.came?.way === "sheet" && e.came.changed !== true ? "sheet" : "typed");
export const isTheirs = (e) => ["typed", "sheet"].includes(wayOf(e));
const madeIn = (way) => (tried, kinds) => tried.filter((e) => !e.gone && isExample(e) && e.came.way === way && kinds.includes(e.kind));
export const exampleIn = madeIn("claude"), addedIn = madeIn("code");
/** Changed by hand: what was an example, or a line of a sheet, is theirs from here on, and still says where it began. */
export const asTheirs = ({ came, ...e }) => { const { self, sent, ...from } = came ?? {}; return Object.keys(from).length ? { ...e, came: { ...from, changed: true } } : e; };
const MOST_ADDED = 200;

export function cameOf(tried) {
  const stand = tried.filter((e) => !e.gone || (e.base != null && !isExample(e))), of = (way) => stand.filter((e) => wayOf(e) === way), sheets = new Map(), began = of("typed").filter((e) => e.came?.way === "claude" && !e.gone);
  for (const e of of("sheet")) sheets.set(e.came.name, (sheets.get(e.came.name) ?? 0) + 1);
  const added = of("added"), did = (e) => (e.gone ? "removed" : e.base != null ? "changed" : "added");
  return { typed: of("typed").length, sheets: [...sheets].map(([name, n]) => ({ name, n })), examples: of("example").length, began: { n: began.length, names: began.slice(0, 5).map((e) => e.name) },
    added: { n: added.length, made: added.filter((e) => did(e) === "added").length, of: added.slice(0, MOST_ADDED).map((e) => ({ id: idOf(e), name: e.name, did: did(e) })) } };
}

export function pointed({ theirs, examples, manifests }) {
  const defs = new Map(manifests.flatMap((m) => m.adds.map((k) => [k.id, k]))), names = (xs) => new Map(xs.map((e) => [`${e.kind}/${fold(e.name)}`, e])), made = names(examples), own = names(theirs.filter((e) => !e.gone)), by = new Map();
  /** The examples a thing names: the one it was tied to (lib/built/bridge.js), or by name where nothing of theirs goes by it. */
  const byId = new Map(examples.map((e) => [idOf(e), e])), named = (e) => Object.entries(defs.get(e.kind)?.links ?? {}).flatMap(([p, to]) => { if (e.row[p] == null) return []; if (e.ties?.[p]) return byId.get(`${to}/${e.ties[p]}`) ?? []; const at = `${to}/${fold(String(e.row[p]))}`; return made.has(at) && !own.has(at) ? [made.get(at)] : []; });
  for (const e of theirs) if (!e.gone) for (const x of new Set(named(e))) (by.get(idOf(x)) ?? by.set(idOf(x), { x, by: [] }).get(idOf(x))).by.push(e.name);
  const all = (x) => { const out = new Map(), walk = (y) => { for (const z of named(y)) if (z !== x && !out.has(idOf(z))) { out.set(idOf(z), z); walk(z); } }; walk(x); return [...out.values()]; };
  return [...by].map(([id, { x, by: who }]) => { const more = all(x); return { id, name: x.name, ...(wayOf(x) === "added" ? { added: true } : {}), one: defs.get(x.kind).name.toLowerCase(), by: who.slice(0, 5), n: who.length, with: more.map(idOf), and: more.map((y) => y.name) }; });
}
