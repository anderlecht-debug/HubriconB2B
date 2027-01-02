/**
 * The screen where an owner sets up a kind of thing only their business has (a machine, a mold, a truck route) with no
 * engineer: what it is called, what is kept on each one, and which of those names it (docs/build/ONTOLOGY.md, "The
 * business's own kinds"). They may start from a sheet they already keep: each heading becomes a line of the form, with
 * what goes in it worked out from the values under it, and the owner checks it before anything is kept.
 *
 * What is kept is setup.kinds, checked by lib/ontology.js defineKind like a kind an engineer adds. A change never loses
 * what was entered: a new name for a property takes its values along, one taken off keeps them out of sight and says so
 * first, and a change that would stop a list the owner keeps is refused with the list's name. A kind taken off the map
 * waits in setup.kinds_off with everything entered on it, and can be put back. What is filled in follows a new type only
 * where every one of them reads as it; otherwise nothing changes, and the ones that don't are named.
 *
 *   kindScreen(inputs, ont, { thing, draft, called, href, seat, me, readers })   the form: a new kind, one read from a sheet, or one of theirs to change; called: what a gap named (lib/owner_gaps.js)
 *   guessKind(sheets, ont, { name, which })           -> { say } or { draft }, a kind read off a sheet of theirs
 *   typeFromName(name)                                -> "date" | "number" | "yes/no" | null, what goes in a property by what it is called; null when unsure
 *   kindAnswer(inputs, asked, { day, at, seat, me, readers })      -> { draft, which, head }, { say }, { ask, drops } or { setup, log, shown, said, picks }
 * readers, me: what the owner sent, or what their own software reads (readers, lib/stands_on.js), is only theirs to take off, rename or retype.
 * Pure: no clock, no storage, no network.
 */
import { article, dayFirst, eitherWay, fold, defineKind, heldRows, kindId, mapShape, MAX_OWN_LINKS, MAX_OWN_PROPERTIES, mayTake, ontologyOf, ownId, takenOut, THINGS } from "./ontology.js";
import { NOT_YOURS, veil } from "./access.js";
import { countSaid } from "./counts_said.js";
import { onMap, renamePile } from "./pile_keep.js";
import { propsMoved } from "./line_changes.js";
import { ABOUT, linesOf, NOTHING, readCell, renameInSheet, sealOf, TOTAL, unsureDay, wordsOf } from "./own_sheet.js";
import { checkTool } from "./tool.js";
import { tile } from "./icons.js";
import { toolBar } from "./tool_page.js";
import { dayShort } from "./ontology_page.js";
import { renameInRules } from "./rule_rename.js";
import { spelled } from "./spelled.js";
import { ownersAlone, readBy, warned } from "./stands_on.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x).toLocaleString("en-US");
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const low = (w) => w.toLowerCase();
export const said = (p) => spelled(p);
const tidy = (v, max) => (["string", "number"].includes(typeof v) ? String(v).replace(/\s+/g, " ").trim().slice(0, max) : "");
const has = (o, k) => typeof k === "string" && o != null && Object.hasOwn(o, k);
const andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const things = (x, spec) => `${n(x)} ${low(x === 1 ? spec.name : spec.plural)}`;
const listOf = (setup, id) => (Array.isArray(setup?.entered?.[id]) ? setup.entered[id] : []);
/** More than one of them: machine, machines. */
/** "Shelf" and "shelves", "foreman" and "foremen": the words whose many is no s on the end, and the other way round. */
const MANY = [["shelf", "shelves"], ["half", "halves"], ["calf", "calves"], ["loaf", "loaves"], ["leaf", "leaves"], ["hoof", "hooves"], ["scarf", "scarves"], ["knife", "knives"], ["life", "lives"], ["thief", "thieves"], ["foot", "feet"], ["tooth", "teeth"], ["child", "children"], ["person", "people"], ["man", "men"]];
const turned = (name, from, to) => { for (const x of MANY) { const at = name.length - x[from].length; if (at >= 0 && low(name).endsWith(x[from]) && (at === 0 || !/\p{L}/u.test(name[at - 1]) || ["man", "shelf"].includes(x[0]))) { const end = name.slice(at); return name.slice(0, at) + (end === end.toUpperCase() ? x[to].toUpperCase() : end[0] + x[to].slice(1)); } } return null; };
export const plain = (name) => { const w = low(name); return (/(?:human|german|roman)$/.test(w) ? null : turned(name, 0, 1)) ?? (/[^aeiou]y$/.test(w) ? `${name.slice(0, -1)}ies` : /(s|x|z|ch|sh)$/.test(w) ? `${name}es` : `${name}s`); };
export const single = (name) => (/(?:speci|regi|o)men$/i.test(name) && !/women$/i.test(name) ? null : turned(name, 1, 0)) ?? (/ies$/i.test(name) && name.length > 4 ? `${name.slice(0, -3)}y` : /(sses|xes|ches|shes)$/i.test(name) ? name.slice(0, -2) : /[^s]s$/i.test(name) && name.length > 3 ? name.slice(0, -1) : name);

// ── what goes in a property, as the form says it ──
const SAYS = { text: "Words", number: "A number", date: "A day", "yes/no": "Yes or no", choices: "One of a list" };
/** What a property can name: a customer, a supplier, an item, or another kind of the business's own. */
const namesable = (ont, self) => ["customer", "supplier", "item", ...Object.keys(ont.kinds).filter((k) => ont.kinds[k].own && k !== self)];
const typeOf = (spec, p) => { const l = (spec.links ?? []).find((x) => x.by === p), f = spec.properties[p]; return l ? `to:${l.to}` : f.choices ? "choices" : f.type; };
const splitList = (v) => { const s = typeof v === "string" ? v.slice(0, 2000) : ""; return s.split(s.includes("\n") ? /\n/ : /,/).map((x) => tidy(x, 40)).filter(Boolean); };
const UNIT_SAID = { usd: "$", dollar: "$", dollars: "$", percent: "%", pct: "%" };

/** A kind's properties in the order they were set up. */
const inOrder = (spec) => { const ps = Object.keys(spec.properties); return [...(spec.order ?? []).filter((p) => ps.includes(p)), ...ps.filter((p) => !spec.order?.includes(p))].map((p) => [p, spec.properties[p]]); };
/** One of the business's own kinds as the form shows it. */
const draftOf = (id, spec) => ({ id, name: spec.name, plural: spec.plural, means: spec.means, key: inOrder(spec).findIndex(([p]) => p === spec.key),
  rows: inOrder(spec).map(([p, f]) => ({ was: p, name: cap(said(p)), type: typeOf(spec, p), unit: f.unit ?? "", choices: f.choices ?? [], means: f.means === `its ${said(p)}` ? "" : f.means })) });

// ── what goes in a property, by what it is called ──
const set = (s) => new Set(s.split(" "));
/** What is done to a thing or falls due on it, after "last" or "next": the day it was, or will be. */
const EVENTS = set("service servicing pm inspection calibration cleaning maintenance visit test testing check checkup audit due repair rebuild sharpening certification renewal review treatment change use tuneup greasing tested done");
const MEASURES = set("cost costs price amount rent fee fees balance deposit hours hrs miles mileage odometer gallons pounds lbs tons tonnage weight length width height diameter quantity qty cavities capacity percent pct minutes psi rpm hp horsepower volts voltage amps amperage temperature cycles shots pallets headcount wattage");
/** Beside any of these a word above says something else: a cost center, a price list, who last serviced it. */
const NOT_THAT = set("center code id number no list type class by who whom name sheet note notes status where what why how reading operator driver tech technician or and range grade category zone tag color colour");
const ON_A_DAY = /(bought|purchased|serviced|cleaned|inspected|calibrated|issued|renewed|hired|started|signed|delivered|received|paid|opened|closed|retired|tested) on$|(good|valid|leased|rented|insured|certified|covered) (until|till|through|thru)$|\bsince$/;
const IS_IT = set("leased insured bonded certified refrigerated taxable active");
/** What goes in a property, from its name alone: "Permit expires" a day, "Hours run" a number. null where the name could be either. */
export function typeFromName(name) {
  const w = low(typeof name === "string" ? name : "").replace(/[^\p{L}\p{N}?$%#]+/gu, " ").trim(), bare = w.replace(/[?$%#]/g, " ").replace(/\s+/g, " ").trim(), all = bare.split(" ");
  if (!bare) return null;
  if (/^(how many|number of|count of|days (until|since|to|between|left))\b/.test(bare)) return "number";
  if (/\b(shop|open|opening|business|office|store|working) hours\b|^hours open$|\bhours of operation\b/.test(bare)) return null;
  const odd = all.some((x) => NOT_THAT.has(x)), counts = !odd && all.some((x) => MEASURES.has(x));
  // "Hours at last service" is the hours; "Last price" and "Rent due" could be either
  if (counts && /^\S+ (at|since|until|to|before) /.test(bare)) return "number";
  const ahead = /^(last|next)$/.test(all[0]) && all.length > 1 && all.length <= 5 && (EVENTS.has(all.at(-1)) || /[a-z]{2,}ed$/.test(all.at(-1)));
  const day = !odd && (all.includes("date") && !/\bto date\b/.test(bare) || ahead || /^(expires|expiry|expiration|renews|due)$/.test(all.at(-1)) && !/^(past|amount|over)$/.test(all.at(-2) ?? "") || /\b(warranty|lease|contract|permit|license|rental) (ends|starts|runs out)$/.test(bare)) || !/\b(by|who)\b/.test(bare) && ON_A_DAY.test(bare);
  if (day && counts) return null;
  if (day) return "date";
  if (w.endsWith("?") || (all.length > 1 && /^(is|has|can|does|are)$/.test(all[0]) && !odd) || (all.length === 1 && IS_IT.has(bare)) || /^(under warranty|in service|in use|out of service)$/.test(bare)) return "yes/no";
  return counts ? "number" : null;
}

// ── a kind read off a sheet ──
const VALUE = /^[-$€£(]*\d[\d,./:\s-]*%?\)?$/;
const YES = /^(y|yes|n|no|true|false|x|✓|✔)$/i;
/** The number of a thing, as a sheet heads it: "Part", "Job no". "Parts" over dollars is a cost. */
const NUMBERED = /\b(part|item|drawing|job|order|invoice|account)\b/i;
const YEAR = /^(19|20)\d\d$/;
/** Words of a heading over numbers that count nothing: a serial, a phone, a year. They are kept as words, as written. */
const NAMES = new Set(["number", "id", "code", "tag", "serial", "phone", "zip", "po", "sku", "model", "year", "asset"]);
/** Something each one has that is not what it is called by, unless there is nothing else. */
const SECOND = new Set(["serial", "phone", "zip", "po", "year", "model", "email", "address", "fax", "vin", "note", "comment"]);
const UNITS = ["hours", "hrs", "days", "weeks", "months", "years", "minutes", "miles", "tons", "lbs", "pounds", "kg", "feet", "ft", "inches", "gallons", "amps", "volts", "hp", "psi", "rpm"];
const DOLLARS = /\b(usd|dollars?|costs?|prices?|rent|paid)\b/i;
const FILE = /^(sheet|book|workbook|tab|table|export|data|list|untitled|copy)\s*\d*$/i;
const MOST = 0.9;
/** A heading that says who: next week's sheet will name someone new, so what is under it is never a closed list. */
const WHO = set("operator driver tech technician by who mechanic foreman person employee contact inspector welder machinist supervisor assigned assignee salesperson rep helper installer staff worker");
const FIRST = set("aaron adam al alan alex alejandro amanda amy ana andre andrea andrew andy angel angela ann anna anne anthony antonio art ashley barb barbara ben beth bill bob brad brandon brenda brian bruce carl carla carlos carmen carol cathy charles charlie chris christina christine cindy clara connie craig dan daniel danny dave david dawn deb debbie dennis diana diane diego don donna doug earl ed eddie eduardo edward elena emily emma eric erica ernesto felipe fernando francisco frank fred gabriel gary george gerald gina glen gloria greg hank harold heather hector henry jack jacob jake james jamie jan jane janet jason javier jeff jen jenny jeremy jerry jesse jesus jill jim jimmy joan joe joel john johnny jon jorge jose joseph josh juan juana judy julia julie julio justin karen kate kathy keith kelly ken kenny kevin kim kyle larry laura lee leo leon linda lisa lou louis lucas lucy luis luke manny manuel marcos marcus maria marie mario mark martha martin mary matt maya megan mia michael michelle miguel mike nancy nate nathan nick nicole noah nora norm olga omar oscar pablo pam pat patricia patrick paul pedro pete peter phil priya rachel rafael ralph ramon randy ray rebecca ricardo rich rick rita rob robert roberto roger ron rosa roy ruben russ ruth ryan sal sally sam sandra sandy sara sarah scott sean sergio shawn sofia stan stephanie steve steven stu sue susan tammy ted teresa terry tim tina todd tom tommy tony tracy travis tyler vic victor vince wade walt wanda wayne wendy will william zach");
/** Most of them people: "Jose", "Maria Lopez", "J. Smith". */
const people = (values) => values.filter((v) => /^\p{Lu}\.? \p{Lu}[\p{Ll}'’-]+$/u.test(v) || (/^[\p{L}.'’ -]+$/u.test(v) && v.split(" ").length <= 3 && FIRST.has(fold(v).split(" ")[0]))).length >= values.length * 0.6;
/** What to call values of a type, where one of them can't be read as it. */
const READ = { number: ["a number", "numbers"], date: ["a day", "days"] };

function unitOf(heading, values) {
  const u = heading.match(/\(([^)]{1,20})\)\s*$/)?.[1].trim();
  if (u) return UNIT_SAID[low(u)] ?? u;
  const most = (f) => values.length > 0 && values.filter(f).length >= values.length * MOST;
  if (most((v) => /^-?\$|^\$/.test(v))) return "$";
  if (most((v) => /%$/.test(v)) || /\b(percent|pct)\b|%/i.test(heading)) return "%";
  const tail = values[0]?.match(/\d\s*([a-z]{1,12})$/i)?.[1];
  if (tail && most((v) => low(v).endsWith(low(tail)))) return low(tail);
  const w = low(heading).split(/[^a-z]+/).find((x) => UNITS.includes(x));
  return w ?? (DOLLARS.test(heading) || values.some((v) => /^\$/.test(v)) ? "$" : "");
}

/** What goes in a column, from its values: read by the same reader that will fill it (lib/own_sheet.js), so the two agree. */
export function kindOfValues(heading, values, ont) {
  const said_ = values.filter((v) => v && !NOTHING.test(v)), seen = new Map();
  for (const v of said_) seen.set(fold(v), (seen.get(fold(v)) ?? 0) + 1);
  if (said_.every((v) => YES.test(v))) return { type: "yes/no" };
  // the ones that can't be read as this; a few plain words among them ("never", "down") don't make a column of days words, but "15A" does
  const odd = (type, unit = null) => { const o = { kinds: { x: { name: "x", fields: { v: { type, unit, means: "" } } } }, links: {} }, way = type === "date" ? dayFirst(said_) : null; return said_.filter((v) => readCell(v, "x", "v", o, way).say); };
  const reads = (type, unit) => { const o = odd(type, unit), few = o.length <= said_.length * (1 - MOST), plain_ = o.length <= said_.length / 3 && o.every((v) => !/\d/.test(v)); return few || plain_ ? { type, ...(type === "number" ? { unit } : {}), ...(o.length ? { odd: [...new Set(o)] } : {}) } : null; };
  const words = wordsOf(heading), number = !words.some((w) => NAMES.has(w)) && !(NUMBERED.test(heading) && said_.every((v) => /^\d+$/.test(v))) && !said_.some((v) => /^0\d/.test(v)) && !said_.every((v) => YEAR.test(v));
  const num = number && reads("number", unitOf(heading, said_));
  if (num) return num;
  const day = !said_.every((v) => /^\d+$/.test(v)) && reads("date");
  if (day) return day;
  if (seen.size >= 2) for (const to of namesable(ont, null)) {
    const found = said_.filter((v) => (to === "item" ? ont.itemByName(v) : ont.get(to, v))).length;
    if (found >= said_.length * MOST) return { type: `to:${to}` };
  }
  if (said_.length >= 8 && seen.size >= 2 && seen.size <= 6 && [...seen.values()].every((c) => c > 1) && said_.every((v) => v.length <= 40) && !words.some((w) => WHO.has(w)) && !people([...new Map(said_.map((v) => [fold(v), v])).values()])) return { type: "choices", choices: [...new Map(said_.map((v) => [fold(v), v])).values()] };
  return { type: "text" };
}

/** Which row holds the headings: the first as wide as most, with no figure or day in it. A title above fills one box. */
export function headingsAt(lines) {
  // "Machine, 2024, 2025" is headings too: every figure in it a year, and the first box a word
  const top = lines.slice(0, 15).map((r) => { const f = r.cells.filter(Boolean), figures = f.filter((c) => VALUE.test(c)); return figures.length && !(figures.length > 1 && figures.every((c) => YEAR.test(c)) && !VALUE.test(f[0]) && new Set(figures).size === figures.length) ? 0 : f.length; }), most = Math.max(...top);
  return most ? top.findIndex((f) => f >= most * 0.75) : -1;
}

export function guessKind(sheets, ont, { name = "", which = null } = {}) {
  const read = sheets.map(({ text }) => linesOf(text)), sized = read.map((l) => (l.length > 1 && headingsAt(l) >= 0 ? l.length : 0));
  const at = Number.isInteger(which) && sheets[which] ? which : sized.indexOf(Math.max(...sized)), lines = read[at], more = { name, sheets: sheets.map((s, i) => s.name || `Sheet ${i + 1}`), which: at };
  let top = lines.length > 1 ? headingsAt(lines) : -1;
  if (top < 0) return { say: "I can't find a line of headings in that sheet with things listed under it. Write what each column is above it, or fill this in by hand.", from: more };
  let heads = lines[top].cells;
  // headings written over two rows ("Last" over "Serviced"): the second has no figure in it and nothing under the first column
  const two = lines[top + 1], under = lines[top + 2];
  if (two && under && heads[0] && !two.cells[0] && under.cells[0] && two.cells.every((c) => !/\d/.test(c)) && under.cells.some((c) => /\d/.test(c))) { heads = heads.map((h, i) => `${h} ${two.cells[i] ?? ""}`.trim()); top++; }
  // a total, an average or a note under the list is not one of them
  const first = (r) => r.cells.find(Boolean) ?? "", about = (r) => r.cells.some((c) => TOTAL.test(c)) || ABOUT.test(first(r));
  const rest = lines.slice(top + 1).filter((r) => !r.cells.every((c, i) => c === (heads[i] ?? ""))), listed = rest.filter((r) => !about(r)), body = listed.length ? listed : rest.filter((r) => !r.cells.some((c) => TOTAL.test(c))), notes = [];
  if (!body.length) return { say: "That sheet has headings and nothing under them to read.", from: more };
  const width = body.reduce((m, r) => Math.max(m, r.cells.length), heads.length);
  const cols = [], bare = [], empty = [];
  for (let i = 0; i < width; i++) {
    const values = body.map((r) => r.cells[i] ?? "");
    // a list's first column is often left without a heading, since the names under it say what it is
    const heading = heads[i] || (i === 0 && values.filter((v) => /\p{L}/u.test(v)).length >= values.length * MOST ? "Name" : "");
    if (/^(#|no\.?|nr\.?|line)$/i.test(heading) && values.length > 1 && values.every((v, k) => +v === k + 1)) { notes.push(`${heading} only counts the lines, so it is left out.`); continue; }
    if (!heading) { if (values.some(Boolean)) bare.push(i + 1); continue; }
    if (!values.some((v) => v && !NOTHING.test(v))) { empty.push(heading); continue; }
    cols.push({ i, heading, values, ...kindOfValues(heading, values, ont) });
  }
  if (!cols.length) return { say: "That sheet has headings and nothing under them to read.", from: more };
  if (cols.length > MAX_OWN_PROPERTIES) notes.push(`Only the first ${MAX_OWN_PROPERTIES} columns are here, as many as a kind keeps.`);
  cols.splice(MAX_OWN_PROPERTIES);
  // its links beyond what a kind holds are kept as words
  cols.filter((c) => c.type.startsWith("to:")).slice(MAX_OWN_LINKS).forEach((c) => { c.type = "text"; });
  // what names each one: words filled on all but a line or so and never twice, the first such column, since that is where a
  // list starts; a heading that says name, or says what the tab or the file is called, comes before it
  const tabs = [sheets[at].name ?? "", name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_-]+/g, " ").trim()].map((x) => single(x.trim())).filter((x) => x && x.length <= 40 && !FILE.test(x) && kindId(x));
  const full = body.filter((r) => r.cells.filter(Boolean).length > 1), many = full.length || body.length;
  const named = (c) => { const f = (full.length ? full : body).map((r) => r.cells[c.i] ?? "").filter((v) => v && !NOTHING.test(v)).map(fold); return many - f.length <= Math.max(many >= 4 ? 1 : 0, many * 0.05) && new Set(f).size >= f.length * 0.95; };
  const second = (c) => wordsOf(c.heading).some((w) => SECOND.has(w)), counts = (c) => /^(#|no\.?|nr\.?|line)$/i.test(c.heading) && c.values.filter(Boolean).every((v) => /^\d+$/.test(v));
  const score = (c) => (named(c) ? 8 : 0) + (wordsOf(c.heading).includes("name") || tabs.some((t) => wordsOf(c.heading).includes(wordsOf(t).at(-1))) ? 4 : 0) - (second(c) || counts(c) ? 5 : 0) - (["date", "yes/no", "number", "choices"].includes(c.type) ? 12 : 0);
  const key = cols.reduce((a, b) => (score(b) > score(a) ? b : a));
  if (!named(key)) notes.push(`Some lines have the same ${low(key.heading)}, or none. Pick what is different on each one, or those lines are left out.`);
  key.type = "text"; key.choices = null; key.unit = ""; key.odd = null;
  for (const c of cols) {
    if (c.odd) notes.push(`${cap(c.heading)}: ${andList(c.odd.slice(0, 3).map((v) => `"${v.slice(0, 30)}"`))}${c.odd.length > 3 ? ` and ${n(c.odd.length - 3)} more` : ""} can't be read as ${READ[c.type][c.odd.length > 1 ? 1 : 0]}, so ${c.odd.length > 1 ? "they" : "it"} would be left empty. Choose Words to keep ${c.odd.length > 1 ? "them" : "it"}.`);
    const either = c.type === "date" ? unsureDay(c.values) : null;
    if (either) notes.push(`${cap(c.heading)} ${either}`);
    const dot = c.type === "number" && c.values.filter(Boolean).length > 1 && c.values.filter((v) => v && !NOTHING.test(v)).every((v) => /^\d{1,3}\.\d{3}$/.test(v)) ? c.values.find(Boolean) : null;
    if (dot) notes.push(`${cap(c.heading)}: ${dot} was read as ${+dot}, not ${n(+dot.replace(".", ""))}.`);
  }
  if (top > 0) notes.push(`Line ${n(lines[top].line)} was read as the headings.`);
  if (bare.length) notes.push(`Column ${andList(bare.map(n))} has no heading, so it is left out.`);
  if (empty.length) notes.push(`Nothing is under ${andList(empty.slice(0, 8))}${empty.length > 8 ? ` and ${n(empty.length - 8)} more` : ""}, so ${empty.length === 1 ? "it is" : "they are"} left out.`);
  // its name: the key's own heading ("Machine name"), unless that says a serial or a phone, then the tab's, then the file's
  const fromKey = second(key) || counts(key) ? "" : low(key.heading).replace(/\([^)]*\)/g, " ").split(/[^\p{L}\p{N}]+/u).filter((w) => w && !["name", "number", "no", "nr", "num", "id", "code", "tag", "the"].includes(w)).join(" ");
  const called = [single(fromKey), ...tabs].find((x) => x && x.length <= 40 && !FILE.test(x) && kindId(x) && /\p{L}/u.test(x)) ?? "";
  const seen = new Set();
  const rows = cols.map((c) => {
    const bare_ = c.heading.replace(/\([^)]*\)\s*$/, "").trim() || c.heading, plain_ = said(kindId(bare_)) || `column ${c.i + 1}`;
    // a name starts with a letter: "2025" is in 2025, "2nd op" the 2nd op
    const base = /^\d/.test(bare_) ? `${YEAR.test(bare_) ? "in" : "the"} ${said(kindId(`a ${bare_}`)).slice(2)}` : plain_;
    let p = ["day", "by", "line", "sheet"].includes(base) || kindId(base) in {} ? `${called ? low(called) : "its"} ${base}` : base;
    for (let k = 2; seen.has(kindId(p)); k++) p = `${base.slice(0, 36)} ${k}`;
    seen.add(kindId(p));
    return { name: kindId(bare_) === kindId(p) && bare_.length <= 40 ? cap(bare_) : cap(p), type: c.type, unit: c.unit ?? "", choices: c.choices ?? [], means: "", col: c.i, from: c.heading, eg: [...new Set(c.values.filter((v) => v && !NOTHING.test(v)))].slice(0, 3).map((v) => v.slice(0, 40)) };
  });
  return { draft: { name: called && cap(called), plural: called && plain(cap(called)), means: "", key: cols.indexOf(key), rows, notes, from: { ...more, lines: body.length, head: lines[top].line } } };
}

// ── the form ──
const BLANK = ["its name or its number", "hours run", "last serviced"].map((hint) => ({ name: "", type: "text", hint }));
const input = (label, name, value, { max = 40, hint = "", extra = "" } = {}) => `<label class="ob-in"><span class="ob-in-l">${esc(label)}</span><input type="text" name="${name}" value="${esc(value)}" maxlength="${max}"${hint ? ` placeholder="${esc(hint)}"` : ""} autocomplete="off"${extra}></label>`;

/** held: the heading is the owner's (ownersAlone): what it is called and what goes in it are read and not written, and nothing takes it off. */
function rowHtml(r, { ont, self, isKey, fixed, held = false }) {
  const only = held ? " readonly" : "";
  const to = namesable(ont, self), one = (k) => cap(article(low(ont.kinds[k].name)));
  const option = (v, words) => `<option value="${esc(v)}"${r.type === v ? " selected" : ""}>${esc(words)}</option>`;
  const list = r.choices ?? [];
  return `<li class="ok-row" data-kind-row${r.was ? ` data-was="${esc(r.was)}"` : ""}${r.col != null ? ` data-col="${r.col}"` : ""}>`
    + input("Called", "name", r.name, { hint: r.hint, extra: only })
    + `<label class="ob-in"><span class="ob-in-l">What goes in it</span><select name="type"${held ? " disabled data-held" : ""}>${Object.entries(SAYS).map(([v, w]) => option(v, w)).join("")}<optgroup label="One you already have">${to.map((k) => option(`to:${k}`, one(k))).join("")}</optgroup></select></label>`
    + `<div class="ok-more"><div data-for="number"${r.type === "number" ? "" : " hidden"}>${input("Counted in", "unit", r.unit ?? "", { max: 20, hint: held ? "" : "counted in hours, $, tons", extra: only })}</div>`
    + `<div data-for="choices"${r.type === "choices" ? "" : " hidden"}><label class="ob-in"><span class="ob-in-l">The list, one on a line</span><textarea name="choices" placeholder="the list, one on a line"${only} rows="${Math.min(6, Math.max(3, list.length))}">${esc(list.join("\n") + (list.length === 1 ? "\n" : ""))}</textarea></label></div></div>`
    + input("What it means", "means", r.means ?? "", { max: 200, hint: "if it isn't plain" })
    + `<div class="ok-end">${fixed ? (isKey ? `<span class="om-tag">Names each one</span>` : "") : `<label class="fs-tick"><input type="radio" name="key"${isKey ? " checked" : ""}> Names each one</label>`}${held || (fixed && isKey) ? "" : `<button type="button" class="yr-gap-x" data-kind-less>Take off</button>`}</div>`
    + (r.from ? `<p class="ob-why ok-eg">From ${esc(r.from)}: ${esc(r.eg.join(", "))}</p>` : "") + `</li>`;
}

/** The form as it stands. draft: a kind read off a sheet, or null for a blank one, or the one named by thing. */
export function kindScreen(inputs, ont, { thing = null, draft = null, called = "", href = () => "#", seat = null, me = null, readers = [] } = {}) {
  const setup = inputs.setup ?? {}, spec = thing && ont.kinds[thing]?.own ? setup.kinds?.[thing] : null;
  if (thing && !spec) return `<p class="ws-empty">Only a kind of your own can be changed here.</p>`;
  const d = spec ? draftOf(thing, spec) : draft ?? { name: cap(called), plural: called && plain(cap(called)), means: "", key: 0, rows: BLANK }, kept = spec ? listOf(setup, thing).length : 0;
  const ctx = { ont, self: thing, fixed: spec ? heldRows(setup, thing).length > 0 : false }, off = spec ? [] : Object.entries(setup.kinds_off ?? {}).filter(([id]) => !has(setup.kinds, id));
  const head = spec ? `Change what you keep on ${low(spec.plural)}` : "Add a kind of your own";
  const no = spec && seat ? ownersAlone({ setup, kind: thing, seat, me, readers }) : null, on = spec ? readBy(readers, thing) : [];
  const lead = spec ? `${kept ? `${cap(things(kept, spec))} ${kept === 1 ? "is" : "are"} kept here. ` : ""}A new name takes what is kept along with it.` : "Machines, molds, trucks: whatever your business runs on that isn't on your map yet. Hubris can then keep it, search it and build on it.";
  const start = spec ? "" : `<div class="ws-actions ok-start"><label class="ws-btn${draft ? "" : " ws-btn-1"}"><input type="file" accept=".xlsx,.xlsm,.csv,.tsv,.txt,.xls,.json,.xml" data-kind-sheet hidden><span>${draft ? "Use another spreadsheet" : "Start from a spreadsheet you keep"}</span></label>${draft ? "" : `<span class="ob-why">or fill it in below</span>`}</div>`;
  const tab = d.from?.sheets.length > 1 ? `<label class="ob-in fs-tab"><span class="ob-in-l">This file has ${n(d.from.sheets.length)} sheets, and only this one is read</span><select data-kind-tab>${d.from.sheets.map((s, i) => `<option value="${i}"${i === d.from.which ? " selected" : ""}>${esc(s)}</option>`).join("")}</select></label>` : "";
  const read = d.from ? `<p class="fs-say">${esc(`${d.from.name}: ${n(d.from.lines)} ${d.from.lines === 1 ? "line" : "lines"} read. Check what Hubris made of it. Nothing is kept until you say so.`)}</p>` : "";
  return `<div class="ok"><p class="om-back"><a href="${esc(href(spec ? { thing } : {}))}">← ${esc(spec ? spec.plural : "Poneglyph")}</a></p>${toolBar({ tile: tile("thing"), name: head, says: lead })}${start}`
    + `<p class="ow-note" role="status" aria-live="polite" data-kind-line></p>`
    + `<form class="ws-card ok-f" data-kind-form${spec ? ` data-id="${esc(thing)}" data-seal="${esc(sealOf(spec))}"` : ""} data-lines="${d.rows.length}" novalidate><div class="fs-b">${tab}${read}${(d.notes ?? []).map((x) => `<p class="ob-why">${esc(x)}</p>`).join("")}`
    + `<div class="ok-top">${input("What do you call one?", "kind_name", d.name, { hint: "Machine", extra: no ? " readonly" : "" })}${input("And more than one?", "kind_plural", d.plural, { hint: "Machines", extra: no ? " readonly" : "" })}${input("What is it, in your words?", "kind_means", d.means, { max: 300, hint: d.name ? "in a sentence, as you would tell someone new" : "Each machine on the shop floor" })}</div>`
    + `<h2 class="ws-label fs-l">What you keep on each one</h2><ul class="ok-rows" data-kind-rows>${d.rows.map((r, i) => rowHtml(r, { ...ctx, isKey: i === d.key, held: Boolean(no) })).join("")}</ul>`
    + `<template data-kind-blank>${rowHtml({ name: "", type: "text" }, { ...ctx, isKey: false })}</template>`
    + `<div class="ws-actions"><button type="button" class="ws-btn" data-kind-more>Add another</button></div>`
    + `<p class="ob-why">Money, and a number that doesn't say what it counts, shows only to people who see your costs and prices. A quantity shows to everyone.</p>`
    + `<div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">${spec ? "Keep these changes" : "Put it on your map"}</button><a class="ws-btn" href="${esc(href(spec ? { thing } : {}))}" data-kind-cancel>Cancel</a></div><p class="ow-note" role="status" aria-live="polite" data-kind-said></p></div></form>`
    + (no ? `<p class="ob-why ok-off">${esc(`${no.replace(/, so only the owner can do that\.$/, "")}. You can change what any of its lines says, and add to it. Only the owner can take ${low(spec.plural)} off the map, take out a line${no.startsWith("The owner sent") ? " of that file" : ""}, or change the headings here. Each change you make to a line is kept with your name, and the owner can put it back.`)}</p>`
      : spec ? `<p class="ob-why ok-off"><button type="button" class="yr-gap-x" data-kind-off="${esc(thing)}" data-sure="${esc(`Take ${low(spec.plural)} off your map? ${warned(on, "nothing to show until you put it back. ")}${kept ? "Everything on it is kept, and" : "It"} comes back if you put it back.`)}">Take ${esc(low(spec.plural))} off your map</button></p>` : "")
    + off.map(([id, o]) => `<p class="ob-why ok-off">${esc(o.spec.plural)} ${listOf(setup, id).length ? `(${n(listOf(setup, id).length)} kept) ` : ""}came off your map. <button type="button" class="yr-gap-x" data-kind-back="${esc(id)}">Put it back</button></p>`).join("") + `</div>`;
}

// ── the owner's answer ──
/** Every word a list is built from: the things, links and values it names, and the words in its sums. Not what it is called. */
function wordsIn(x, out = new Set()) {
  if (typeof x === "string") { out.add(fold(x)); for (const w of x.match(/[a-z][a-z0-9_]*/g) ?? []) out.add(w); }
  else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) if (Array.isArray(x) || !["name", "words", "label", "title", "asked"].includes(k)) wordsIn(v, out);
  return out;
}
/**
 * The lists of the owner's that work on the map as it is and would not, or would mean something else, on the map as it
 * would be. moved: what a list of this kind may not lean on (id: the kind; props whose name now says something else or
 * nothing; values no longer on a list to choose from).
 */
function broken(inputs, setup, moved = null) {
  const now = mapShape(inputs.setup), then = mapShape(setup);
  const leans = (tool) => { const w = wordsIn(tool); return [...w].some((x) => x === moved.id || x.startsWith(`${moved.id}__`) || now.links[x]?.to === moved.id) && moved.words.some((x) => w.has(x)); };
  return (Array.isArray(inputs.own) ? inputs.own : []).filter((o) => o?.tool && checkTool(o.tool, now).tool && (!checkTool(o.tool, then).tool || (moved?.words.length && leans(o.tool)))).map((o) => o.name);
}
const stops = (names) => ({ say: `${names.length === 1 ? `Your list ${names[0]} is` : `Your lists ${andList(names.slice(0, 5))}${names.length > 5 ? ` and ${n(names.length - 5)} more` : ""} are`} built on this and would stop working or show something else, so nothing was changed. Take ${names.length === 1 ? "it" : "them"} off Built first, or leave that part as it is.` });

/** What the form says, as a spec (lib/ontology.js checkKind), with each property's old name and its sheet's column. */
function specOf(asked, old, ont, self) {
  const name = tidy(asked.name, 40), rows = (Array.isArray(asked.rows) ? asked.rows : []).slice(0, MAX_OWN_PROPERTIES + 1).filter((r) => r && typeof r === "object");
  if (!name) return { say: "Say what you call one of them, such as Machine." };
  if (!kindId(name)) return { say: `"${name}" can't be a name here: use the letters a to z, and numbers.` };
  if (!tidy(asked.means, 300)) return { say: `Say what ${article(low(name))} is, in your own words.` };
  if (rows.length > MAX_OWN_PROPERTIES) return { say: `A kind keeps at most ${MAX_OWN_PROPERTIES} things on each one. Take some off.` };
  const properties = {}, links = [], to = {}, picks = {};
  let key = null;
  for (const r of rows) {
    const called = tidy(r.name, 40), p = kindId(called), type = typeof r.type === "string" && r.type ? r.type : has(old?.properties, r.was) ? typeOf(old, r.was) : r.key === true ? "text" : typeFromName(called) ?? "text";
    if (!called) { if (r.was || r.key === true) return { say: r.key === true ? `Say what names each ${low(name)}, such as its name or its number.` : "One line has no name. Name it, or take it off." }; if (r.unit || r.choices || r.means) return { say: "One line has no name. Name it, or take it off." }; continue; }
    if (!p) return { say: `"${called}" can't be a name here: use the letters a to z, and numbers.` };
    if (has(properties, p)) return { say: `Two lines are both called ${said(p)}.` };
    const was = has(old?.properties, r.was) ? r.was : null, before = was ? old.properties[was] : null, link = type.startsWith("to:") ? type.slice(3) : null;
    const choices = type === "choices" ? splitList(r.choices) : null, unit = tidy(r.unit, 20), wrote = tidy(r.means, 200);
    if (choices && choices.length < 2) return { say: `Write the list ${low(called)} is chosen from, one on a line.` };
    if (choices && new Set(choices.map(fold)).size > 20) return { say: `The list for ${low(called)} has more than 20 on it. Make it words, or shorten the list.` };
    if (link && !namesable(ont, self).includes(link)) return { say: `${cap(low(called))} names something that isn't on your map any more. Choose again what goes in it.` };
    if (!link && !has(SAYS, type)) return { say: `Say what goes in ${low(called)}.` };
    properties[p] = { type: link || choices ? "text" : type, means: wrote && wrote !== (was && `its ${said(was)}`) ? wrote : `its ${said(p)}`, ...(type === "number" && unit ? { unit: UNIT_SAID[low(unit)] ?? unit } : {}), ...(choices ? { choices: [...new Map(choices.map((c) => [fold(c), c])).values()] } : {}) };
    if (link) {
      const l = was ? (old.links ?? []).find((x) => x.by === was && x.to === link) : null;
      links.push({ by: p, to: link, says: l?.says ?? (low(said(p)) === low(ont.kinds[link]?.name ?? link) ? "names" : low(said(p)).slice(0, 40)), back: l?.back ?? "is on" });
      // a list kept beside a link by the engineer who set it up stays with it
      if (l && before.choices) properties[p].choices = before.choices;
    }
    if (was) to[was] = p;
    if (Number.isInteger(r.col) && r.col >= 0) picks[p] = r.col;
    if (r.key === true) { if (!link && type !== "text" && type !== "choices") return { say: `${cap(low(called))} names each ${low(name)}, so what goes in it is words.` }; key = p; }
  }
  if (!Object.keys(properties).length) return { say: `Say at least one thing you keep on each ${low(name)}: what names it.` };
  if (!key) return { say: `Say which line names each ${low(name)}, such as its name or its number.` };
  const title = old && to[old.title] ? to[old.title] : key;
  // a new name with the old name's plural left beside it: the plural goes with it
  const plural = tidy(asked.plural, 40), stale = old && old.name !== name && plural === old.plural && plural === plain(old.name);
  if (links.length > MAX_OWN_LINKS) return { say: `At most ${MAX_OWN_LINKS} of these can name something already on your map. Make the rest words.` };
  return { given: { name, plural: plural && !stale ? plural : plain(name), means: asked.means, properties, key, title, links }, to, picks };
}

const IN_WORDS = { text: "words", number: "numbers", date: "days", "yes/no": "yes or no" }, ONE = { number: "a number", date: "a day", "yes/no": "yes or no" };
// "007" is a code, and a number longer than a computer counts to would change: neither comes back from being a number
const codeLike = (w, f) => f.type === "number" && (/^\s*0\d/.test(w) || w.replace(/\D/g, "").length > 15);
const typed = (v, type) => (type === "number" ? typeof v === "number" : type === "yes/no" ? typeof v === "boolean" : type === "date" ? typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) : typeof v === "string");
/**
 * What is filled in, turned into the type its property now says, where every one of them reads as it: { setup }, or
 * { say } naming the ones that don't, or { ask, drops } where the days could be read two ways. setup: the kind as it was,
 * under its new names (kinds, entered, taken out, its last sheet); sure: what the owner has already said yes to.
 */
function retyped(setup, id, spec, sure) {
  const old = setup.kinds?.[id];
  let next = setup;
  for (const [p, f] of Object.entries(spec.properties)) {
    const was = has(old?.properties, p) ? old.properties[p].type : null, held = heldRows(next, id).filter((r) => r?.[p] != null && r[p] !== "");
    if (!was || was === f.type || (was !== "date" && held.every((r) => typed(r[p], f.type)))) continue;
    const word = (v) => (typeof v === "boolean" ? (v ? "yes" : "no") : was === "date" && typed(v, "date") ? dayShort(v) : String(v));
    const all = held.map((r) => word(r[p])), way = f.type === "date" ? dayFirst(all) : null, o = { kinds: { x: { name: "x", fields: { v: { type: f.type, unit: f.unit ?? null, means: "" } } } }, links: {} };
    // a count is not a day, nor a day a count, whatever a reader could make of it
    const turn = (v) => (f.type === "text" ? word(v) : f.type === "date" && was !== "text" ? null : codeLike(word(v), f) ? null : readCell(word(v), "x", "v", o, way).v ?? null);
    const no = held.filter((r) => turn(r[p]) == null);
    if (no.length) {
      const out = new Set(takenOut(next, id).map((x) => x.row)), named = no.slice(0, 3).map((r) => `"${word(r[p]).slice(0, 40)}" on ${r[old.key]}${out.has(r) ? ", which you took out" : ""}`);
      return { say: `${cap(said(p))} is already filled in with ${IN_WORDS[was]}, so it can't become ${IN_WORDS[f.type]}: ${n(no.length)} of ${n(held.length)} can't be read as ${ONE[f.type]} (${andList(named)}${no.length > 3 ? `, and ${n(no.length - 3)} more` : ""}). Nothing was changed. Correct ${no.length === 1 ? "it" : "them"} first, or add another with a new name instead.` };
    }
    const two = f.type === "date" && way == null ? eitherWay(all) : null, yes = `day:${p}`;
    if (two && !sure.has(yes)) return { ask: `${cap(said(p))} would become days, read month first: ${two} is ${dayShort(turn(two))}. Is that right? If yours put the day first, cancel and nothing changes.`, drops: [...sure, yes] };
    const re = (r) => (r?.[p] == null || r[p] === "" ? r : { ...r, [p]: turn(r[p]) }), before = heldRows(next, id), list = listOf(next, id).map(re), outs = takenOut(next, id).map((x) => ({ ...x, row: re(x.row) }));
    const last = has(next.own_sheets, id) ? renameInSheet(next.own_sheets[id], before, [...list, ...outs.map((x) => x.row)], {}, old.key) : null;
    next = { ...next, entered: { ...(next.entered ?? {}), [id]: list }, ...(outs.length ? { taken_out: { ...next.taken_out, [id]: outs } } : {}),
      ...(last ? { own_sheets: { ...next.own_sheets, [id]: { ...last, changed: last.changed.map((c) => ({ ...c, values: c.values.flatMap((v) => {
        // what the sheet found there can't be said in the new type: taking the sheet out leaves the value as it is now
        if (v.p !== p) return [v];
        const was = v.was == null ? v.was : turn(v.was), now = v.now == null ? v.now : turn(v.now);
        return (v.was != null && was == null) || (v.now != null && now == null) ? [] : [{ ...v, was, now }];
      }) })) } } } : {}) };
  }
  return { setup: next };
}

/** The properties that were there and now go by another name, hold another sort of thing, or are gone. A new one, or more to choose from, changes nothing that reads it. */
const changedIn = (old, now, to) => Object.entries(old.properties).filter(([p, f]) => {
  const x = to[p] === p ? now.properties[p] : null, link = (s, q) => (s.links ?? []).find((l) => l.by === q)?.to ?? null;
  return !x || x.type !== f.type || (f.unit && x.unit !== f.unit) || link(old, p) !== link(now, p) || Boolean(x.choices) !== Boolean(f.choices) || (f.choices ?? []).some((c) => !x.choices.some((y) => fold(y) === fold(c)));
}).map(([p]) => p);

/** A name two kinds would share would leave the owner, and Hubris, guessing which is meant. */
function taken(ont, setup, id, spec) {
  const mine = [spec.name, spec.plural].map(fold);
  const hit = Object.entries(ont.kinds).find(([k, d]) => k !== id && (d.own || !d.entered) && [d.name, d.plural].some((w) => mine.includes(fold(w))));
  const off = Object.entries(setup.kinds_off ?? {}).find(([k, o]) => k !== id && [o.spec.name, o.spec.plural].some((w) => mine.includes(fold(w))));
  if (!hit && off) return { say: `You took ${low(off[1].spec.plural)} off your map${listOf(setup, off[0]).length ? `, and ${things(listOf(setup, off[0]).length, off[1].spec)} are still kept` : ""}. Put them back at the foot of "Add a kind of your own", or call this something else.` };
  return hit ? { say: hit[1].own ? `You already keep ${low(hit[1].plural)}. Open that one to change it, or call this something else.` : `${hit[1].plural} are already on your map. Call this something else.` } : null;
}

export function kindAnswer(inputs, asked, { day = null, at = null, seat, me = null, readers = [] }) {
  if (!onMap(inputs)) return { say: "Send your invoices first." };
  if (!seat.full || !mayTake(seat.role, "add")) return { say: NOT_YOURS };
  const setup = inputs.setup ?? {}, ont = veil(ontologyOf(inputs), seat), id = has(setup.kinds, asked?.id) ? asked.id : null;
  const logged = (what, detail) => ({ what, detail: { ...detail, who: seat.role, day } });
  if (asked.do === "look") {
    const sheets = (Array.isArray(asked.sheets) ? asked.sheets : []).slice(0, 200).map((x) => ({ name: typeof x?.name === "string" ? x.name.slice(0, 60) : "", text: typeof x?.text === "string" ? x.text : "" }));
    if (!sheets.length) return { say: "That file is empty." };
    const g = guessKind(sheets, ont, { name: tidy(asked.file, 200) || "Your sheet", which: asked.which }), far = asked.so_far ?? {};
    if (g.say) return g.from.sheets.length > 1 && asked.which == null ? { say: `${g.say} It has ${n(g.from.sheets.length)} sheets.` } : { say: g.say };
    // what the owner already wrote is theirs, and stays
    for (const [k, max] of [["name", 40], ["plural", 40], ["means", 300]]) if (tidy(far[k], max)) g.draft[k] = tidy(far[k], max);
    if (tidy(far.name, 40) && !tidy(far.plural, 40)) g.draft.plural = plain(g.draft.name);
    return { draft: g.draft, which: g.draft.from.which, head: g.draft.from.head };
  }
  const only = id ? ownersAlone({ setup, kind: id, seat, me: me?.id, readers }) : null;
  if (asked.do === "off") {
    if (!id) return { say: "That kind isn't on your map any more." };
    if (only) return { say: only, status: 403 };
    const spec = setup.kinds[id], tied = Object.values(setup.kinds).filter((s) => (s.links ?? []).some((l) => l.to === id));
    if (tied.length) return { say: `${andList(tied.map((s) => s.plural))} name ${low(spec.plural)}, so ${low(spec.plural)} can't come off yet. Change ${low(tied[0].plural)} first.` };
    const { [id]: _, ...kinds } = setup.kinds, next = { ...setup, kinds, kinds_off: { ...(setup.kinds_off ?? {}), [id]: { spec, at, ...(me ? { by: me } : {}) } } }, lost = broken(inputs, next);
    if (lost.length) return stops(lost);
    return { setup: next, log: logged("kind_off", { kind: id, spec, kept: listOf(setup, id).length }), did: `took ${spec.plural} off the map`, shown: {}, said: `${spec.plural} came off your map. Put them back any time from "Add a kind of your own".` };
  }
  // whether a number of theirs is a count or dollars: it opens the number to the team, so it is the owner's to say
  if (asked.do === "count") {
    if (seat.role && seat.role !== "owner") return { say: "Only the owner can say what the team may see.", status: 403 };
    const r = countSaid(setup, { id, p: typeof asked.p === "string" ? asked.p.slice(0, 2000) : "", money: asked.money === true }); if (r.say) return r;
    return { setup: r.setup, log: logged("kind_counted", { kind: id, names: r.names, money: asked.money === true }), did: `said what ${andList(r.names)} on ${r.plural} ${r.names.length === 1 ? "is" : "are"}`, shown: { thing: id }, said: asked.money === true ? `${andList(r.names)} ${r.names.length === 1 ? "is" : "are"} in dollars. Only people who see costs and prices see ${r.names.length === 1 ? "it" : "them"}.` : `Your team can see ${andList(r.names)} now.` };
  }
  if (asked.do === "back") {
    const spec = has(setup.kinds_off, asked.id) ? setup.kinds_off[asked.id].spec : null;
    if (!spec || has(setup.kinds, asked.id)) return { say: "That one isn't waiting to be put back any more." };
    const away = (spec.links ?? []).map((l) => l.to).find((to) => to !== asked.id && !has(ont.kinds, to));
    if (away) return { say: has(setup.kinds_off, away) ? `${spec.plural} name ${low(setup.kinds_off[away].spec.plural)}, which are off your map too. Put ${low(setup.kinds_off[away].spec.plural)} back first.` : `${spec.plural} name something that isn't on your map any more, so they can't go back as they were.` };
    const clash = taken(ont, setup, asked.id, spec), r = clash ?? defineKind(setup, { ...spec, id: asked.id });
    if (r.say) return { say: said(r.say) };
    const { [asked.id]: _, ...off } = setup.kinds_off, kept = listOf(setup, asked.id).length;
    return { setup: { ...r.setup, kinds_off: off }, log: logged("kind_back", { kind: asked.id }), did: `put ${spec.plural} back on the map`, shown: { thing: asked.id }, said: `${spec.plural} are back on your map${kept ? `, with ${things(kept, spec)}` : ""}.` };
  }
  const old = id ? setup.kinds[id] : null;
  if (asked?.id && !old) return { say: "That kind isn't on your map any more. Open Poneglyph again." };
  if (old && asked.seal !== sealOf(old)) return { say: `Someone changed ${low(old.plural)} since you opened this. Open it again to see it as it is now.` };
  const s = specOf(asked, old, ont, id);
  if (s.say) return s;
  // a kind keeps its id through a new name, so what it was called first may be wanted by another; one off the map keeps
  // its own too, with everything on it. Two of one name are refused below
  let as = id ?? ownId(s.given.name);
  if (!id) for (let k = 2; (has(setup.kinds, as) || has(setup.kinds_off, as)) && k < 200; k++) as = `${ownId(s.given.name).slice(0, 36)}_${k}`;
  if (!has(THINGS, as)) { const clash = taken(ont, setup, id, s.given); if (clash) return clash; }
  // what was entered goes with a new name; one taken off keeps its values, out of sight
  const list = listOf(setup, as), renamed = Object.entries(s.to).filter(([a, b]) => a !== b), held = heldRows(setup, as), filled = (p, of = list) => of.filter((r) => r?.[p] != null && r[p] !== "").length;
  for (const [, b] of renamed) if (!has(s.to, b) && filled(b, held)) return { say: `What ${said(b)} held is still kept under that name, so nothing else can take it. Call this one something else.` };
  const rename = (r) => { const x = Object.fromEntries(Object.entries(r).filter(([p]) => !has(s.to, p) || s.to[p] === p)); for (const [a, b] of renamed) if (r[a] !== undefined) x[b] = r[a]; return x; }, moved = list.map(rename), outs = takenOut(setup, as).map((o) => ({ ...o, row: rename(o.row) }));
  const last = has(setup.own_sheets, as) ? setup.own_sheets[as] : null;
  const from = renamed.length ? { ...propsMoved(setup, as, Object.fromEntries(renamed)), entered: { ...(setup.entered ?? {}), [as]: moved }, ...(last ? { own_sheets: { ...setup.own_sheets, [as]: renameInSheet(last, held, [...moved, ...outs.map((o) => o.row)], s.to, old.key) } } : {}), ...(outs.length ? { taken_out: { ...setup.taken_out, [as]: outs } } : {}), ...(setup.pile ? { pile: renamePile(setup.pile, as, s.to) } : {}),
    // checked under its new names, against what each held before
    kinds: { ...setup.kinds, [as]: { ...old, key: s.to[old.key] ?? old.key, properties: Object.fromEntries(Object.entries(old.properties).filter(([p]) => has(s.to, p)).map(([p, f]) => [s.to[p], f])) } } } : setup;
  if (old && held.length && s.to[old.key] !== s.given.key) return { say: `${cap(said(old.key))} is what names each ${low(old.name)} you have kept, so it has to stay that way.` };
  const sure = new Set((Array.isArray(asked.drops) ? asked.drops : []).filter((x) => typeof x === "string")), t = old ? retyped(from, as, s.given, sure) : { setup: from };
  if (!t.setup) return t;
  const r = defineKind(t.setup, { ...s.given, id: as });
  if (r.say) return { say: said(r.say) };
  const chosen = old ? Object.entries(old.properties).flatMap(([p, f]) => { const left = r.setup.kinds[as].properties[s.to[p]]?.choices; return f.choices && left ? f.choices.filter((c) => !left.some((x) => fold(x) === fold(c))).map(fold) : []; }) : [];
  const lost = broken(inputs, r.setup, old ? { id: as, words: [...Object.keys(old.properties).filter((p) => s.to[p] !== p), ...chosen] } : null);
  if (lost.length) return stops(lost);
  // what the owner's software finds by its name, and by what goes in it: under another it finds nothing
  const moved_ = old ? changedIn(old, r.setup.kinds[as], s.to) : [], hit = readBy(readers, as, moved_);
  if (only && (moved_.length || ["name", "plural"].some((k) => r.setup.kinds[as][k] !== old[k]))) return { say: only, status: 403 };
  if (hit.length && !sure.has("software")) return { ask: `${warned(hit, "less to show, or something else, until your LLM changes it too").replace(" on it, and", ` on ${andList(moved_.filter((p) => readBy(hit, as, [p]).length).map(said))}, and`)}. Change it anyway?`, drops: [...sure, "software"] };
  const drops = old ? Object.keys(old.properties).filter((p) => !has(s.to, p) && filled(p)) : [];
  if (drops.some((p) => !sure.has(p))) return { ask: `${drops.map((p) => `${cap(said(p))} is filled in on ${things(filled(p), old)}.`).join(" ")} Take ${drops.length === 1 ? "it" : "them"} off? What is filled in stays out of sight, and comes back if you add ${drops.length === 1 ? "it" : "them"} again with the same name.`, drops: [...new Set([...sure, ...drops])] };
  const spec = r.setup.kinds[as];
  if (old && sealOf(spec) === sealOf(old)) return { say: "Nothing here is different yet." };
  // the rules that read what was renamed read it under its new name
  if (renamed.length && r.setup.rules) r.setup = { ...r.setup, rules: renameInRules(r.setup.rules, as, s.to) };
  return { setup: r.setup, picks: s.picks,
    log: logged(old ? "kind_changed" : "kind_added", { kind: as, spec, ...(old ? { was: old, renamed: Object.fromEntries(renamed), drops } : {}) }), did: old ? `changed what is kept on ${spec.plural}` : `put ${spec.plural} on the map`, shown: { thing: as },
    said: old ? `Kept. ${spec.plural} are changed on your map.` : `${spec.plural} are on your map now.` };
}
