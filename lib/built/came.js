/**
 * Who put a thing there (docs/build/BUILDER.md, section 3). The server says it from the way the thing came in, on the entry itself, and nothing a piece
 * sends has any part in it:
 *
 *   nothing            the owner or somebody of theirs, by hand; `by` says who
 *   { way: "sheet", name }     a spreadsheet of the owner's
 *   { way: "claude" }          their own Claude trying things out, through software_examples. sent: what it called one that got another name
 *   { way: "press" }           in a draft, written by the piece itself close after a person's press, with nothing in it that they typed
 *   { way: "code" }            in a draft, saved by the piece with nobody near it: nothing typed, and no press just before
 *   and changed: true          somebody typed something into it since: from there on it is theirs
 *   and of: { property: [[how, value, tie]] }    in a draft, how each value of it came to stand there, oldest first: "r" as it stood before, "t" typed,
 *                              "s" from a sheet, "p" written by the piece after a press, "c" written by it with nobody near. A later one takes the place
 *                              of what is no more a person's than itself, so what a person did is always still there underneath what code did after them
 *   and out: "p" | "c"         in a draft, how it was taken out
 *
 * What their Claude put in is an example. It, and what the piece's code made with nobody near, stand in a draft alone: never on Today, in a reminder or in a file.
 *
 *   isExample(e), wayOf(e)     made up by either; "typed", "sheet", "pressed", "example" (their Claude's) or "added" (the code's, with nobody near)
 *   isTheirs(e)                typed, from a sheet of theirs, or after a press of theirs: what starts ticked at Turn it on
 *   laid(of, p, { w, value, had, tie })    `of` with one more value written, and what it stood on
 *   exampleIn(tried, kinds)    their Claude's examples among what was tried, of these kinds; addedIn: what the code made
 *   cameOf(tried, key)         what the owner reads before clearing or turning on: { typed, sheets: [{ name, n }], examples, began: { n, names }, pressed: { n, of },
 *                              added: { n, made, of }, real: { n, of } }. of: [{ id, kind, name, did: "added" | "changed" | "filled" | "removed", since: it was entered in here, values: [{ p, was, now }] }].
 *                              made: those of them that are new. real: what they typed, or their sheet brought, over something the business really has
 *   chosen(tried, { keep, began, pressed, added, key })    what goes on of it and what is left: { stays: [entry], left: [{ id, do: "add" | "set" | "remove", kind, key, name, ... }] }.
 *                              pressed, added: "all" or the ids ticked. key(kind): the property a thing goes by
 *   broughtBack({ left, rows, key })    the left ones over what really stands now: { stays, moved: [name] }. One whose value somebody changed since is not touched
 *   pointed({ theirs, examples, manifests })    examples that something of theirs names: [{ id: "press/k1", name, one, by: [name], n, with: [id], and: [name] }].
 *                              added: true on one the code made.
 *                              with: the examples that one names in turn, which would have to stay beside it
 * Pure: no clock, no storage.
 */
import { fold } from "../trade_words.js";

export const CLAUDE = "Your Claude", AN_EXAMPLE = Object.freeze({ way: "claude" });
const idOf = (e) => `${e.kind}/${e.key}`;
export const isExample = (e) => ["claude", "code"].includes(e?.came?.way) && e.came.changed !== true;
const waysIn = (e) => new Set(Object.values(e.came?.of ?? {}).flatMap((xs) => xs.map((x) => x[0])));
export function wayOf(e) {
  if (isExample(e)) return e.came.way === "code" ? "added" : "example";
  const sheet = e.came?.way === "sheet" && e.came.changed !== true, ws = waysIn(e);
  // of one the business really has, only what was done to it in here counts
  if (e.base != null && (ws.size || e.came?.out)) return e.gone && e.came?.out ? (e.came.out === "c" ? "added" : "pressed") : ws.has("s") && sheet ? "sheet" : ws.has("t") || ws.has("s") ? "typed" : ws.has("p") ? "pressed" : "added";
  return sheet ? "sheet" : e.came?.way === "press" && e.came.changed !== true ? "pressed" : "typed";
}
export const isTheirs = (e) => ["typed", "sheet", "pressed"].includes(wayOf(e));
const madeIn = (way) => (tried, kinds) => tried.filter((e) => !e.gone && isExample(e) && e.came.way === way && kinds.includes(e.kind));
export const exampleIn = madeIn("claude"), addedIn = madeIn("code");
/** Typed into: what was an example, a line of a sheet, or the piece's own, is theirs from here on, and still says where it began. */
export const asTheirs = ({ came, ...e }) => { const { sent, of, out, ...from } = came ?? {}, now = { ...(Object.keys(from).length ? { ...from, changed: true } : {}), ...(of ? { of } : {}) }; return Object.keys(now).length ? { ...e, came: now } : e; };
/** Once it is real, how each value came to be tried is nobody's business any more. */
const settled = ({ came, ...e }) => { const { sent, of, out, ...from } = came ?? {}; return from.way && from.way !== "press" ? { ...e, came: isExample({ came }) ? { ...from, changed: true } : from } : e; };

const RANK = { c: 0, p: 1, t: 2, s: 2 };
export function laid(of, p, { w, value, had = null, tie = null }) {
  const xs = (of?.[p] ?? [["r", had]]).map((x) => [...x]), { [p]: _, ...rest } = of ?? {}; if (tie) xs.at(-1)[2] = tie;
  while (xs.length && xs.at(-1)[0] !== "r" && RANK[xs.at(-1)[0]] <= RANK[w]) xs.pop();
  if (!xs.length || (xs.at(-1)[1] ?? null) !== (value ?? null)) xs.push([w, value ?? null]);
  return xs.length === 1 && xs[0][0] === "r" ? rest : { ...rest, [p]: xs };
}
const wrote = (e, ws, key) => Object.entries(e.came?.of ?? {}).flatMap(([p, xs]) => { const i = xs.findLastIndex((x) => ws.includes(x[0])); return i < 0 || (i === 0 && p === key(e.kind)) ? [] : [{ p, was: i ? xs[i - 1][1] ?? null : null, now: xs[i][1] ?? null, ...(i ? {} : { fresh: true }) }]; });
const whole = (e) => e.base == null && ["added", "pressed"].includes(wayOf(e)), any = () => null;

export function cameOf(tried, key = any) {
  const sheets = new Map(), typed = [], began = [], pressed = [], added = [], real = []; let examples = 0;
  for (const e of tried) {
    const way = wayOf(e), its = (did, values = []) => ({ id: idOf(e), kind: e.kind, name: e.name, did, ...(e.base == null && did !== "added" ? { since: true } : {}), values }); if (way === "example") { if (!e.gone) examples += 1; continue; }
    if (e.gone) { if (e.came?.out && (e.base != null || !whole(e))) (e.came.out === "c" ? added : pressed).push(its("removed")); else if (e.base != null) typed.push(e); continue; }
    if (whole(e)) { (way === "added" ? added : pressed).push(its("added", Object.entries(e.row).filter(([, v]) => v != null).map(([p, v]) => ({ p, was: null, now: v, fresh: true })))); if (way === "added") continue; }
    else if (way === "sheet") sheets.set(e.came.name, (sheets.get(e.came.name) ?? 0) + 1); else if (way === "typed") { typed.push(e); if (e.came?.way === "claude" && e.base == null) began.push(e); }
    const did = (vs) => (vs.every((v) => v.fresh) ? "filled" : "changed"), p = whole(e) ? [] : wrote(e, ["p"], key), c = wrote(e, ["c"], key), t = e.base != null ? wrote(e, ["t", "s"], key) : [];
    if (p.length) pressed.push(its(did(p), p)); if (c.length) added.push(its(did(c), c)); if (t.length) real.push(its("changed", t));
  }
  // what is done to something the business really has comes first
  const rank = (x) => (x.since ? 4 : 0) + ["removed", "changed", "filled", "added"].indexOf(x.did), first = (xs) => ({ n: xs.length, of: [...xs].sort((a, b) => rank(a) - rank(b)).slice(0, MOST_ADDED) });
  return { typed: typed.length, sheets: [...sheets].map(([name, n]) => ({ name, n })), examples, began: { n: began.length, names: began.slice(0, 5).map((e) => e.name) }, pressed: first(pressed), added: { made: added.filter((x) => x.did === "added").length, ...first(added) }, real: first(real) };
}
const MOST_ADDED = 500;

export function chosen(tried, { keep = false, began, pressed = [], added = [], key = any }) {
  const on = (xs) => (id) => xs === "all" || xs.includes(id), P = on(pressed), C = on(added), stays = [], left = [];
  for (const e of tried) {
    const way = wayOf(e), id = idOf(e), real = e.base != null, at = { id, kind: e.kind, key: e.key, name: e.name }, ours = (w) => (w === "c" ? C(id) : P(id)); if (way === "example") continue;
    const theirs = e.came?.way === "claude" && !real && ["keep", "leave"].includes(began) ? began === "keep" : keep === true, all = whole(e); let x = e;
    if (!real && !(all ? ours(way === "added" ? "c" : "p") : theirs)) { if (!e.gone) left.push({ ...at, do: "add", entry: settled(e) }); continue; }
    if (e.gone) {
      if (!e.came?.out ? theirs || !real : ours(e.came.out)) { if (real) stays.push(settled(e)); continue; }
      if (all) continue; if (real) left.push({ ...at, do: "remove" }); x = { ...e, gone: false };
    }
    const may = { r: true, t: theirs || all, s: theirs || all, p: all || P(id), c: way === "added" && all ? true : C(id) }, row = { ...x.row }, ties = { ...x.ties }, off = {}; let stood = 0;
    const of = Object.entries(x.came?.of ?? {});
    for (const [p, xs] of of) {
      const i = xs.findLastIndex((y) => may[y[0]]); if (i >= 0 && xs[i][0] === "r") stood += 1; if (i === xs.length - 1 || (i < 0 && p === key(x.kind))) continue;
      const [, v = null, tie] = xs[i] ?? []; off[p] = [v, x.row[p] ?? null, ...(x.ties?.[p] ? [x.ties[p]] : [])]; row[p] = v; if (tie) ties[p] = tie; else delete ties[p];
    }
    if (Object.keys(off).length) left.push({ ...at, do: "set", values: off, ...(x.books ? { books: x.books } : {}) });
    if (real && (of.length || x !== e ? stood === of.length : !theirs)) continue;
    const name = off[key(x.kind)] ? off[key(x.kind)][0] : x.name; stays.push(settled({ ...x, name, row, ...(x.ties ? { ties } : {}) }));
  }
  return { stays, left };
}

export function broughtBack({ left, rows, key = any }) {
  const stand = new Map(rows.map((e) => [idOf(e), e])), out = new Map(), moved = [];
  for (const x of left) {
    const now = out.get(x.id) ?? (stand.has(x.id) ? { ...stand.get(x.id), base: stand.get(x.id).rev } : null);
    if (x.do === "add") { if (now) moved.push(x.name); else out.set(x.id, { ...x.entry, base: null }); continue; }
    if (!now || now.gone) { moved.push(x.name); continue; }
    if (x.do === "remove") { out.set(x.id, { ...now, gone: true }); continue; }
    if (Object.entries(x.values).some(([p, [was]]) => (now.row[p] ?? null) !== was)) { moved.push(now.name); continue; }
    const row = { ...now.row }, ties = { ...now.ties }; for (const [p, [, v, tie]] of Object.entries(x.values)) { row[p] = v; if (tie) ties[p] = tie; }
    out.set(x.id, { ...now, name: row[key(x.kind)] ?? now.name, row, ...(Object.keys(ties).length ? { ties } : {}), ...(x.books ? { books: [...new Set([...(now.books ?? []), ...x.books])] } : {}) });
  }
  return { stays: [...out.values()], moved };
}

export function pointed({ theirs, examples, manifests }) {
  const defs = new Map(manifests.flatMap((m) => m.adds.map((k) => [k.id, k]))), names = (xs) => new Map(xs.map((e) => [`${e.kind}/${fold(e.name)}`, e])), made = names(examples), own = names(theirs.filter((e) => !e.gone)), by = new Map();
  /** The examples a thing names: the one it was tied to (lib/built/bridge.js), or by name where nothing of theirs goes by it. */
  const byId = new Map(examples.map((e) => [idOf(e), e])), named = (e) => Object.entries(defs.get(e.kind)?.links ?? {}).flatMap(([p, to]) => { if (e.row[p] == null) return []; if (e.ties?.[p]) return byId.get(`${to}/${e.ties[p]}`) ?? []; const at = `${to}/${fold(String(e.row[p]))}`; return made.has(at) && !own.has(at) ? [made.get(at)] : []; });
  for (const e of theirs) if (!e.gone) for (const x of new Set(named(e))) (by.get(idOf(x)) ?? by.set(idOf(x), { x, by: [] }).get(idOf(x))).by.push(e.name);
  const all = (x) => { const out = new Map(), walk = (y) => { for (const z of named(y)) if (z !== x && !out.has(idOf(z))) { out.set(idOf(z), z); walk(z); } }; walk(x); return [...out.values()]; };
  return [...by].map(([id, { x, by: who }]) => { const more = all(x); return { id, name: x.name, ...(wayOf(x) === "added" ? { added: true } : {}), one: defs.get(x.kind).name.toLowerCase(), by: who.slice(0, 5), n: who.length, with: more.map(idOf), and: more.map((y) => y.name) }; });
}
