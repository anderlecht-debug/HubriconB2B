/**
 * A list's name says what its rule says (docs/build/BUILD.md, "A name follows its rule"). Moved from 20 to 10, "Top 20 customers" is
 * "Top 10 customers". One we named follows by itself; one they named stays theirs, and is said and offered.
 *
 *   nameAfter(name, was, now, inputs)   the name with what was moved put right in it, or the same name where it holds nothing that moved
 *   isOurs(name)                        whether it is a name we give a list, whatever numbers are in it
 *   nameFollows({ list, kept, was, setup, inputs })   a list just kept with something moved on it, its name put right where it was ours
 *   nameClash(own, inputs)              { from, to, holds } where a kept list's name still says what an earlier version of it was, or null
 *   movedTo(setup, from, to)            the setup with what is kept by a list's name under its new one: the report, the work on its rows, what
 *                                       was asked of it and the rules on it
 *
 * Pure.
 */
import { INTENTS } from "./own_intents.js";
import { knobsOf } from "./knobs.js";
import { itemWords } from "./own_propose.js";
import { RECIPES } from "./tool_recipes.js";

const objects = (xs) => (Array.isArray(xs) ? xs.filter((x) => x && typeof x === "object") : []);
const fold = (s) => String(s ?? "").trim().toLowerCase();
const DAYS = { day: 1, week: 7, month: 30, quarter: 90, year: 365 };
const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const WORDS = new Map([...SMALL.map((w, i) => [w, i]), ...TENS.flatMap((t, i) => [[t, (i + 2) * 10], ...SMALL.slice(1, 10).map((o, j) => [`${t}-${o}`, (i + 2) * 10 + j + 1])]), ["a hundred", 100]]);
const WORD = [...WORDS.keys()].sort((a, b) => b.length - a.length).join("|");
/** Every number a name says: in figures or words, with what it counts beside it. */
const FIGURE = new RegExp(`(\\$?)\\b(\\d[\\d,]*(?:\\.\\d+)?)(k\\b)?(%?)|\\b(${WORD})\\b(?=( percent)?)`, "gi");
const PERIOD = /\b(?:(this|the last|the past|last|past) )?(?:(\d+|an?|one|two|three|four|six) )?(week|month|quarter|year)s?\b/gi;

const figuresIn = (name) => [...name.matchAll(FIGURE)].map((m) => ({
  at: m.index, length: m[0].length, money: m[1] === "$", percent: m[4] === "%" || Boolean(m[6]),
  days: /^ ?days?\b/i.test(name.slice(m.index + m[0].length)), value: m[5] ? WORDS.get(m[5].toLowerCase()) : Number(m[2].replace(/,/g, "")) * (m[3] ? 1000 : 1),
}));
const plural = (n) => `${n} ${n === 1 ? "day" : "days"}`;

/** One number of the rule, moved: its place in the name takes the new one. */
function swapped(name, a, b, unit) {
  const fits = (f) => (unit === "days" ? f.days || !(f.percent || f.money) : unit === "%" ? f.percent || !(f.days || f.money) : unit === "$" ? f.money || !(f.days || f.percent) : !f.days && !f.percent && !f.money);
  const best = (f) => (unit === "days" ? f.days : unit === "%" ? f.percent : unit === "$" ? f.money : true);
  const hits = figuresIn(name).filter((f) => f.value === a && fits(f)), f = hits.find(best) ?? hits[0];
  if (f) {
    const end = f.at + f.length, head = name.slice(0, f.at);
    if (unit === "$" && !b) return (head.replace(/,? ?(?:for |of )?(?:over|above|more than|at least|under|below)? ?$/i, "") + name.slice(end)).trim();
    const rest = f.days ? name.slice(end).replace(/^( ?)days?\b/i, (_, s) => `${s}${b === 1 ? "day" : "days"}`) : name.slice(end);
    return `${head}${f.money ? "$" : ""}${b.toLocaleString("en-US")}${name.slice(f.at, end).endsWith("%") ? "%" : ""}${rest}`;
  }
  if (unit !== "days") return name;
  for (const m of name.matchAll(PERIOD)) {
    const n = m[2] ? (/^an?$/i.test(m[2]) ? 1 : WORDS.get(m[2].toLowerCase()) ?? Number(m[2])) : m[1] ? 1 : null;
    if (n == null || n * DAYS[m[3].toLowerCase()] !== a) continue;
    const lead = /^this/i.test(m[0]) ? "in the last " : /^(?:the )?(?:last|past)/i.test(m[0]) ? `${m[1]} ` : "";
    return `${name.slice(0, m.index)}${lead}${plural(b)}${name.slice(m.index + m[0].length)}`;
  }
  return name;
}

const built = (own) => { try { return own.recipe ? RECIPES[own.recipe].build(own.inputs ?? {}).name : null; } catch { return null; } };
const shortOf = (code, inputs) => (code == null ? null : itemWords((inputs?.rows ?? []).find((r) => (r.code ?? r.what) === code)?.what ?? String(code)).slice(0, 34).trim());
const ofItem = (own) => own?.inputs?.item ?? own?.item ?? null;
const one = (w) => fold(w).replace(/^(?:each|every|only) /, "");

export function nameAfter(name, was, now, inputs = null, most = 60) {
  let out = String(name ?? "");
  const before = built(was), after = built(now);
  if (before && after && before !== after && fold(out) === fold(before)) return after;
  const a = new Map(knobsOf(was, { inputs }).map((k) => [k.id, k])), b = new Map(knobsOf(now, { inputs }).map((k) => [k.id, k]));
  for (const [id, k] of a) {
    const to = b.get(id);
    if (["order", "every", "who"].includes(id) || k.kind === "off") continue;
    if (k.kind === "slide") {
      const x = k.value, y = to?.value ?? (id === "over" ? 0 : null);
      if (y == null || x === y || !x) continue;
      const next = swapped(out, x, y, k.unit);
      // "in the last 30 days" is kept as under 31
      out = next === out && k.unit !== "$" && k.on?.op === "<" ? swapped(out, x - 1, y - 1, k.unit) : next;
      continue;
    }
    if (!to || to.value === k.value) continue;
    const x = Number(k.value), y = Number(to.value);
    if (id === "days" && x && y) { out = swapped(out, x, y, "days"); continue; }
    if (id === "weeks" && x && y) { const next = swapped(out, x, y, null); out = next === out ? out.replace(new RegExp(`\\b${x} weeks?\\b`), `${y} weeks`) : next; continue; }
    const p = one(k.options.find((o) => o.v === k.value)?.name), q = one(to.options.find((o) => o.v === to.value)?.name);
    if (p && q && !/ /.test(p + q)) out = out.replace(new RegExp(`\\b${p.replace(/[^a-z]/g, "")}(s?)\\b`, "i"), `${q}$1`);
  }
  const i = shortOf(ofItem(was), inputs), j = shortOf(ofItem(now), inputs);
  if (i && j && i !== j && fold(out).includes(fold(i))) { const at = fold(out).indexOf(fold(i)); out = out.slice(0, at) + j + out.slice(at + i.length); }
  return out.replace(/\s+/g, " ").trim().slice(0, most);
}

const shape = (s) => fold(s).replace(/\d[\d,.]*/g, "#").replace(/\bdays?\b/g, "days");
const lists = (x) => (x && typeof x === "object" ? [...(x.list?.name ? [x.list.name] : []), ...Object.entries(x).filter(([k]) => k !== "list").flatMap(([, v]) => lists(v))] : []);
let ours = null;
/** Names our builder makes with a number of theirs or an item in it (lib/own_propose.js). */
const MADE = [/^top accounts down #%$/, /^spending #% (?:less|more)$/, /^# days past their usual$/, /^(?:who is )?over # days past due$/, /^over # days to pay$/, /^pays inside # days$/, /^suppliers up over #%$/, /^ordered in the last # days$/, /^no order in # days$/,
  /^opened in the last # days$/, /^(?:top #|biggest) (?:customers|items|suppliers)(?:, # days)?$/, /^under #% margin$/, /^no .+ in # days$/, /^bought .+, last # days$/, /^not buying .+$/, /^sales by (?:customer|item), month by month$/];
export function isOurs(name) {
  ours ??= new Set([...lists(INTENTS), ...Object.keys(RECIPES).flatMap((r) => [{}, { by: "customer" }, { by: "item" }, { materials: true }, { mistakes_only: false }].map((inputs) => built({ recipe: r, inputs })))].filter(Boolean).map(shape));
  return ours.has(shape(name)) || MADE.some((p) => p.test(shape(name)));
}

export function nameClash(own, inputs = null) {
  for (const v of objects(own?.versions).toReversed()) {
    let to = own.name;
    try { to = nameAfter(own.name, v, own, inputs); } catch { continue; }
    if (fold(to) !== fold(own.name) && to) return { from: own.name, to };
  }
  return null;
}

export function movedTo(setup, from, to) {
  if (!setup || fold(from) === fold(to)) return setup;
  const is = (x) => fold(x) === fold(from), out = { ...setup };
  if (Array.isArray(setup.report?.lists) && setup.report.lists.some(is)) out.report = { ...setup.report, lists: setup.report.lists.map((x) => (is(x) ? to : x)) };
  for (const k of ["row_work", "changes_asked"]) if (objects(setup[k]).some((x) => is(x.list))) out[k] = setup[k].map((x) => (is(x?.list) ? { ...x, list: to } : x));
  if (objects(setup.rules).some((r) => is(r.list?.name))) out.rules = setup.rules.map((r) => (is(r?.list?.name) ? { ...r, list: { ...r.list, name: to } } : r));
  return Object.keys(out).every((k) => out[k] === setup[k]) ? setup : out;
}

/**
 * A list just kept with something moved on it, its name put right where the name was ours. list: the owner's lists with `kept` in it; was: the
 * list as it stood. { list, kept, setup, renamed, clash }: renamed is the name it has now where it changed, clash is nameClash where the name is theirs
 */
export function nameFollows({ list, kept, was, setup, inputs }) {
  let to = kept.name;
  try { to = nameAfter(kept.name, was, kept, inputs); } catch { return { list, kept, setup, renamed: null, clash: null }; }
  const said = new Set(objects(setup?.gaps).map((g) => fold(g.words))), theirs = said.has(fold(kept.asked)) || String(kept.proposed ?? "").startsWith("ai:");
  let asked = kept.asked;
  if (asked && !theirs) try { asked = nameAfter(asked, was, kept, inputs, 300); } catch { /* the question stays as it was put */ }
  const mine = isOurs(kept.name) && !String(kept.proposed ?? "").startsWith("ai:"), changes = fold(to) !== fold(kept.name) && to;
  const name = changes && mine ? freeName(to, objects(list).filter((o) => o !== kept)) : kept.name;
  if (name === kept.name && asked === kept.asked) return { list, kept, setup, renamed: null, clash: changes ? { from: kept.name, to } : null };
  const next = { ...kept, name, ...(asked ? { asked } : {}), ...(kept.tool?.name && fold(kept.tool.name) === fold(kept.name) ? { tool: { ...kept.tool, name } } : {}) };
  return { list: list.map((o) => (o === kept ? next : o)), kept: next, setup: name === kept.name ? setup : movedTo(setup, kept.name, name), renamed: name === kept.name ? null : name, clash: changes && !mine ? { from: kept.name, to } : null };
}
/** A name nobody else on the list has: "Top 10 customers", then "Top 10 customers 2". */
export function freeName(name, others) { const taken = new Set(others.map((o) => fold(o.name))); for (let i = 1; ; i++) { const n = i === 1 ? name : `${name} ${i}`; if (!taken.has(fold(n))) return n; } }
