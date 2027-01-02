/**
 * A kind of the business's own (lib/ontology.js setup.kinds: a machine, a mold) filled from the sheet the owner already
 * keeps, so nobody types forty machines in again (docs/build/ONTOLOGY.md, "The business's own kinds"). The sheet comes as
 * text, whatever file it was (lib/formats.js reads it in the browser). It is read twice: once to show the owner what would
 * be kept, line by line, and again when they say yes. Nothing is kept by the first, and the second keeps only what the
 * first showed.
 *
 * Which column is which is told by headings that say the same words ("Last serviced (date)" is last serviced). One that
 * only holds the word ("Hours down", "Not leased") is never taken: the owner says. A value that can't be read is left empty
 * and said, never guessed; a line that names nothing is left out and said; one with only a name, or that looks like a total
 * or a note, is shown apart and added only if the owner ticks it.
 *
 *   bestSheet(sheets, kind, ont)            which of a workbook's sheets names the most of the kind, by its place
 *   readSheet(text, kind, ont, { picks, head, grow })   -> { say } or { headings, cols, add, maybe, change, same, blank, stays, left, notes, over, fresh, seal }
 *                                           fresh: { [property]: the values its list doesn't have yet }; grow: read them as on the list
 *   sheetView(got, kind, ont, { name, sheets, which, change, maybe })   what the owner reads before saying yes, as a string
 *   keepSheet(setup, kind, got, { name, change, maybe, day, at, keyProp })  -> { setup, added, changed }
 *   takeOutSheet(setup, kind, ont)          -> { setup, gone, back, stayed }, the last sheet of that kind taken back out
 *   renameInSheet(last, before, after, to)  the last sheet kept, after its kind's properties changed names (lib/own_kind.js)
 * Pure: no clock, no storage, no network.
 */
import { parseCsv } from "./bank.js";
import { article, dayFirst, dayIn, eitherWay, fold, ownValue, roomOf, SL, takenOut } from "./ontology.js";
import { fileChanged, fileOut } from "./line_changes.js";
import { dayShort } from "./ontology_page.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x).toLocaleString("en-US");
const count = (x, one, many = `${one}s`) => `${n(x)} ${x === 1 ? one : many}`;
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const said = (p) => p.replace(/_/g, " ");

/** The words of a heading: "Last Service (date)" and "lastServiceDate" both hold last and service. */
export const wordsOf = (h) => String(h ?? "").replace(/([a-z\d])([A-Z])/g, "$1 $2").toLowerCase().replace(/[^\p{L}\p{N}#]+/gu, " ").trim().split(" ").filter(Boolean)
  .map((w) => (w === "#" || w === "no" || w === "num" || w === "nbr" ? "number" : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
const NAMING = new Set(["name", "number", "id", "code", "tag"]);
/** What a column that names a customer, a supplier or an item is often called. */
const CALLED = { customer: ["customer", "client", "account"], supplier: ["supplier", "vendor"], item: ["item", "part", "product", "sku"] };
/** What a sheet writes where it has nothing to say. */
export const NOTHING = /^(-+|–|—|n\/?a|#n\/a|#ref!|#value!|#div\/0!|#name\?|#null!|#num!)$/i;
export const TOTAL = /^(grand |sub ?)?totals?:?$/i;
/** A name that reads as a line about the sheet and not a thing on it. */
export const ABOUT = /^((grand |sub ?)?totals?|average|avg|sum|count|printed|prepared|updated|page|notes?)\b/i;
const MAX_TEXT = 300;
/** Ways one unit is written: "3 ea" in a column of pieces is 3, and "2 boxes" there is not a number of pieces anyone can be sure of. */
const ONE_UNIT = [["ea", "each", "pc", "pcs", "piece", "unit", "ct", "count"], ["hr", "hour"], ["min", "minute"], ["lb", "pound"], ["ft", "foot", "feet"], ["in", "inch", "inche"], ["gal", "gallon"], ["pallet", "plt"], ["mi", "mile"], ["day"], ["week", "wk"]];
const unitWays = (u) => { const one = u.replace(/s$/, ""), g = ONE_UNIT.find((xs) => xs.includes(u) || xs.includes(one)); return [...new Set([u, one, ...(g ?? []).flatMap((x) => [`${x}s`, x])])].filter(Boolean).sort((a, b) => b.length - a.length); };

/** How well a heading names a property: 4 the same words, 3 the same but for a unit or a word like "name", 0 not. */
function fit(heading, p, def, link) {
  const h = [...new Set(wordsOf(heading))], w = [...new Set(wordsOf(said(p)))];
  if (!h.length) return 0;
  const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  if (same(h, w)) return 4;
  const f = def.fields[p], unit = wordsOf(f.unit === "$" ? "usd" : f.unit ?? ""), extra = new Set([...unit, ...(f.type === "date" ? ["date", "day"] : [])]);
  const bare = (xs) => { const out = xs.filter((x) => !extra.has(x)); return out.length ? out : xs; };
  if (same(bare(h), bare(w))) return 3;
  if (p === def.keyProp) {
    const kind = wordsOf(def.name), rest = h.filter((x) => !kind.includes(x));
    if (rest.length < h.length ? rest.every((x) => NAMING.has(x)) : h.length === 1 && h[0] === "name") return 3;
  }
  if (link && (CALLED[link.to] ?? wordsOf(link.called)).some((c) => h.includes(c)) && h.every((x) => NAMING.has(x) || (CALLED[link.to] ?? wordsOf(link.called)).includes(x))) return 3;
  return 0;
}

/** Each property's column, the surest first. Two columns that fit one property as well as each other, or one column two properties, are left for the owner. */
function columnsFor(headings, kind, ont) {
  const def = ont.kinds[kind], out = {}, taken = new Set();
  const link = (p) => { const l = ont.links[`${kind}__${p}`]; return l ? { to: l.to, called: ont.kinds[l.to].name } : null; };
  const scores = Object.keys(def.fields).map((p) => ({ p, by: headings.map((h) => fit(h, p, def, link(p))) }));
  for (const at of [4, 3]) {
    const want = scores.filter((s) => out[s.p] == null).map((s) => ({ p: s.p, is: s.by.flatMap((x, i) => (x === at && !taken.has(i) ? [i] : [])) })).filter((s) => s.is.length === 1);
    for (const { p, is: [i] } of want) if (want.filter((x) => x.is[0] === i).length === 1) { out[p] = i; taken.add(i); }
  }
  return out;
}

/** The row the columns are named in: a title or a date may sit above it, so it is the one that names the most of the kind. */
function headingRow(lines, kind, ont) {
  let top = 0, named = -1;
  lines.slice(0, 15).forEach((r, i) => { const k = Object.keys(columnsFor(r.cells, kind, ont)).length; if (k > named) { named = k; top = i; } });
  // where none names any, or two rows name one each, the first with more than one box filled: a title fills one
  if (named <= 1) { const i = lines.slice(0, 15).findIndex((r) => r.cells.filter(Boolean).length > 1 && (named <= 0 || Object.keys(columnsFor(r.cells, kind, ont)).length === named)); if (i >= 0) top = i; }
  return { top, named: Math.max(0, named) };
}
export const linesOf = (text) => parseCsv(text).map((r) => ({ line: r.line, cells: r.cells.map((c) => String(c ?? "").trim()) })).filter((r) => r.cells.some(Boolean));

/** Which sheet of a workbook is this kind's: the one whose headings name the most of it, then the longer. */
export function bestSheet(sheets, kind, ont) {
  if (!ont.kinds[kind]?.own) return 0;
  const seen = sheets.map(({ text }, i) => { const lines = linesOf(text); return { i, n: lines.length, named: lines.length > 1 ? headingRow(lines, kind, ont).named : -1 }; });
  return seen.reduce((a, b) => (b.named > a.named || (b.named === a.named && b.n > a.n) ? b : a)).i;
}

/** The first date that could be read either way round, where nothing in its column says which: how it was read, or null. */
export function unsureDay(cells) {
  const c = eitherWay(cells);
  return c ? `was read month first: ${c} is ${dayShort(dayIn(c, null))}. If your sheet writes the day first, change it there and choose it again.` : null;
}

/** One cell as its property reads it: { v }, { empty: true }, or { say }, why it can't be read. */
export function readCell(cell, kind, p, ont, way) {
  const f = ont.kinds[kind].fields[p];
  let v = cell.replace(/\s+/g, " ").trim();
  if (!v || (f.type !== "yes/no" && NOTHING.test(v) && !ont.kinds[kind].choices?.[p]?.some((c) => fold(c) === fold(v)))) return { empty: true };
  if (f.type === "date") {
    if (way === "both" && SL.test(v)) return { say: "this column has some dates day first and some month first" };
    const day = dayIn(v, way);
    return day ? { v: day } : { say: "is not a date I can read" };
  }
  // a loss in brackets, as an accountant and Excel write it
  if (f.type === "number") v = v.replace(/^\(\s*(\$?\s*[\d,]*\.?\d+)\s*\)$/, "-$1");
  // "310 hours" in a column of hours is 310, and a percent says its sign
  if (f.type === "number") { const u = f.unit && f.unit !== "$" ? f.unit.toLowerCase() : null, low = v.toLowerCase().replace(/\.$/, ""); if (low.length < v.length && u) v = v.slice(0, -1); for (const x of u ? unitWays(u) : []) if (low.endsWith(x) && /[\d\s.]$/.test(low.slice(0, -x.length))) { v = v.slice(0, -x.length).trim(); break; } }
  // a price for one of them says so: "$4.50 ea". For a box or a dozen it is another price, and stays unread
  if (f.type === "number" && f.unit === "$") v = v.replace(/(\d)\s*(?:\/\s*|per\s+)?(?:ea|each|apiece|pc|piece)\.?$/i, "$1");
  // "5 10", "1e3" and a percent in a column that is no percent say a number no one can be sure of
  if (f.type === "number" && !/^-?\$?\s*-?(\d+|\d{1,3}([, ]\d{3})+)?(\.\d+)?$/.test(v)) return { say: "is not a number I can read" };
  if (f.type === "yes/no") { if (/^(1|x|✓|✔)$/i.test(v)) v = "yes"; else if (v === "0") v = "no"; }
  // a kind that software brought holds longer notes than one of the business's own (lib/built/sheet.js)
  const most = ont.kinds[kind].longest ?? MAX_TEXT;
  if (f.type === "text" && v.length > most) return { say: `is longer than ${most} characters` };
  // and keeps the lines of a note as they were written
  if (f.type === "text" && ont.kinds[kind].longest && p !== ont.kinds[kind].keyProp && !ont.links[`${kind}__${p}`] && !ont.kinds[kind].choices?.[p] && /[\n\u2028]/.test(cell)) return { v: cell.split(/[\n\u2028]+/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n") };
  if (f.type === "text" && v.length > MAX_TEXT && !ont.links[`${kind}__${p}`] && !ont.kinds[kind].choices?.[p]) return { v };
  const r = ownValue(kind, p, v, ont);
  if (!r.say) return { v: r.v };
  if (f.type === "number") return { say: "is not a number I can read" };
  if (f.type === "yes/no") return { say: "is not a yes or a no" };
  const l = ont.links[`${kind}__${p}`], choices = ont.kinds[kind].choices?.[p];
  return { say: choices ? `is not one of ${choices.join(", ")}` : l ? `is not ${article(ont.kinds[l.to].name.toLowerCase())} in your business` : "can't be read" };
}

/** Properties by name, since the database gives a thing back with them in an order of its own. */
const inOrder = (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
/** A short mark of what a reading holds, so a yes keeps what the owner saw and nothing else. */
export const sealOf = (x) => { let a = 0x811c9dc5, b = 5381; for (const c of JSON.stringify(x, inOrder)) { const k = c.codePointAt(0); a = Math.imul(a ^ k, 0x01000193) >>> 0; b = (Math.imul(b, 33) + k) >>> 0; } return a.toString(36) + b.toString(36); };

/** The most a list to choose from holds, and the longest thing on it (lib/ontology.js checkKind). */
const MAX_LIST = 20, MAX_CHOICE = 40;
/** The map as it would read with new words on the kind's lists: all that reading a cell asks of it. */
const widened = (ont, kind, fresh) => { const def = ont.kinds[kind]; return { things: ont.things, get: ont.get, itemByName: ont.itemByName, links: ont.links, kinds: { ...ont.kinds, [kind]: { ...def, choices: { ...def.choices, ...Object.fromEntries(Object.entries(fresh).map(([p, xs]) => [p, [...def.choices[p], ...xs]])) } } } }; };

/** picks: { [property]: the column's place from 0, or "" for none }, the owner's answer to which column is which. head: the line its headings are on, where the kind was set up from this sheet (lib/own_kind.js). */
export function readSheet(text, kind, ont, { picks = null, head = null, grow = false } = {}) {
  const def = Object.hasOwn(ont.kinds, kind) ? ont.kinds[kind] : null;
  if (!def?.own) return { say: "Only a kind of your own fills from a sheet here." };
  const lines = linesOf(text);
  if (lines.length < 2) return { say: "That sheet has no lines under its headings." };
  const at = Number.isInteger(head) ? lines.findIndex((r) => r.line === head) : -1;
  const { top, named } = at >= 0 && at < lines.length - 1 ? { top: at, named: 1 } : headingRow(lines, kind, ont);
  const width = lines.reduce((m, r) => Math.max(m, r.cells.length), 0), heads = lines[top].cells;
  const headings = Array.from({ length: width }, (_, i) => (!heads[i] ? `Column ${i + 1}, no heading` : heads.indexOf(heads[i]) === heads.lastIndexOf(heads[i]) ? heads[i] : `${heads[i]} (column ${i + 1})`));
  const cols = columnsFor(lines[top].cells, kind, ont);
  for (const [p, i] of Object.entries(picks ?? {})) {
    if (!Object.hasOwn(def.fields, p)) continue;
    delete cols[p];
    if (/^\d{1,4}$/.test(String(i)) && +i < width) { for (const q of Object.keys(cols)) if (cols[q] === +i) delete cols[q]; cols[p] = +i; }
  }
  // software an owner's Claude wrote says its own word for a property (lib/built/sheet.js)
  const body = lines.slice(top + 1), key = def.keyProp, called = (p) => def.called?.[p] ?? said(p);
  const out = { headings, cols, lines: lines.length - 1, add: [], maybe: [], change: [], same: 0, blank: [], stays: [], left: lines.slice(0, top).map((r) => ({ line: r.line, say: `is above the headings: ${r.cells.filter(Boolean).join(", ").slice(0, 80)}` })), notes: [], over: 0, fresh: {} };
  if (!named) out.notes.push(`Line ${n(lines[top].line)} was read as the headings: ${heads.filter(Boolean).slice(0, 6).join(", ")}.`);
  if (cols[key] == null) return { ...out, asks: key, seal: "" };
  const ways = Object.fromEntries(Object.entries(cols).filter(([p]) => def.fields[p].type === "date").map(([p, i]) => [p, dayFirst(body.filter((r) => r.cells[cols[key]] && !ABOUT.test(r.cells[cols[key]])).map((r) => r.cells[i] ?? ""))]));
  for (const [p, w] of Object.entries(ways)) if (w === "d") out.notes.push(`${cap(called(p))} was read day first (31/01/2026).`);
  for (const p of Object.keys(ways)) { const words = unsureDay(body.map((r) => r.cells[cols[p]] ?? "")); if (words) out.notes.push(`${cap(called(p))} ${words}`); }
  const new_ = {}, room = roomOf(ont), seen = new Map(), others = Object.keys(cols).filter((p) => p !== key);
  for (const r of body) {
    const row = {}, blank = [], name = r.cells[cols[key]] ?? "";
    if (TOTAL.test(name)) { out.left.push({ line: r.line, say: "is a total" }); continue; }
    // the headings again, at the top of a second page
    if (heads[cols[key]] && fold(name) === fold(heads[cols[key]])) { out.left.push({ line: r.line, say: "is the headings again" }); continue; }
    for (const [p, i] of Object.entries(cols)) {
      const got = readCell(r.cells[i] ?? "", kind, p, ont, ways[p]);
      if (got.say && def.choices?.[p] && !ont.links[`${kind}__${p}`]) { const v = (r.cells[i] ?? "").replace(/\s+/g, " ").trim(), xs = new_[p] ??= new Map(); if (!xs.has(fold(v))) xs.set(fold(v), v); }
      if (got.say) blank.push({ line: r.line, p, given: r.cells[i].slice(0, 60), say: got.say });
      else if (!got.empty) row[p] = got.v;
    }
    if (row[key] == null) { out.left.push({ line: r.line, say: blank.find((b) => b.p === key)?.say ? `has a name that ${blank.find((b) => b.p === key).say}` : def.called ? `has nothing under ${called(key)}` : `has no ${said(key)}` }); continue; }
    const k = fold(row[key]);
    if (seen.has(k)) { out.left.push({ line: r.line, say: `names ${row[key]} again, after line ${seen.get(k)}` }); continue; }
    seen.set(k, r.line);
    const there = ont.get(kind, row[key]);
    if (!there) {
      const bare = others.length > 0 && others.every((p) => !r.cells[cols[p]]);
      (bare || ABOUT.test(name) ? out.maybe : out.add).push({ line: r.line, row });
    } else {
      // an empty box in the sheet says nothing: what is kept stays, and the owner is told which. Only what this person may see is named
      const empty = others.filter((p) => !(r.cells[cols[p]] ?? "").trim() && there[p] != null && there[p] !== "" && !ont.hides?.(kind, p, there));
      if (empty.length) out.stays.push({ line: r.line, title: there._title, ps: empty.map((p) => ({ p, v: there[p] })) });
      const values = Object.entries(row).filter(([p, v]) => p !== key && !same(there[p], v)).map(([p, v]) => ({ p, was: there[p] ?? null, now: v }));
      if (values.length) out.change.push({ line: r.line, key: there._key, title: there._title, values }); else out.same++;
    }
    out.blank.push(...blank);
  }
  out.over = Math.max(0, out.add.length - room) + Math.max(0, out.maybe.length - Math.max(0, room - out.add.length));
  out.add = out.add.slice(0, room); out.maybe = out.maybe.slice(0, room - out.add.length);
  // words a list doesn't have yet are offered to it, while it stays a list: short ones, and no more than it holds
  for (const [p, xs] of Object.entries(new_)) { const words = [...xs.values()].filter((v) => v.length <= MAX_CHOICE); if (words.length && def.choices[p].length + words.length <= MAX_LIST) out.fresh[p] = words; }
  if (grow && Object.keys(out.fresh).length) return { ...readSheet(text, kind, widened(ont, kind, out.fresh), { picks, head }), fresh: out.fresh, grown: true };
  return { ...out, seal: sealOf([kind, out.add, out.maybe, out.change]) };
}
const same = (a, b) => a === b || (typeof a === "string" && typeof b === "string" && fold(a) === fold(b));

// ── keeping it, and taking it back out ──
/** The things a sheet adds and, where the owner left it ticked, the changes to those already here. */
export function keepSheet(setup, kind, got, { name, change = true, maybe = false, day, at, by: who = null, keyProp }) {
  const list = Array.isArray(setup.entered?.[kind]) ? setup.entered[kind] : [];
  const added = [...got.add, ...(maybe ? got.maybe : [])].map(({ line, row }) => ({ ...row, day, by: "sheet", line, sheet: name }));
  const by = new Map((change ? got.change : []).map((c) => [c.key, c]));
  const next = list.map((r) => { const c = by.get(fold(r?.[keyProp])); return c ? { ...r, ...Object.fromEntries(c.values.map((v) => [v.p, v.now])) } : r; });
  const last = { name, at, ...(who ? { by: who } : {}), added: added.map((r) => [fold(r[keyProp]), sealOf(r)]), changed: [...by.values()].map(({ key, values }) => ({ key, values })) };
  // of the words offered to a list, only the ones on what is kept go on it
  const used = {}, spec = setup.kinds?.[kind], now = [...added, ...[...by.values()].map((c) => Object.fromEntries(c.values.map((v) => [v.p, v.now])))];
  if (got.grown) for (const [p, xs] of Object.entries(got.fresh)) { const on = xs.filter((x) => now.some((r) => r[p] === x)); if (on.length && spec?.properties?.[p]) used[p] = on; }
  const kinds = Object.keys(used).length ? { kinds: { ...setup.kinds, [kind]: { ...spec, properties: { ...spec.properties, ...Object.fromEntries(Object.entries(used).map(([p, xs]) => [p, { ...spec.properties[p], choices: [...spec.properties[p].choices, ...xs] }])) } } } } : {};
  return { setup: { ...fileChanged(setup, kind, last.changed, { by: who, at, name }), ...kinds, entered: { ...(setup.entered ?? {}), [kind]: [...next, ...added] }, own_sheets: { ...(setup.own_sheets ?? {}), [kind]: last } }, added: added.length, changed: by.size, listed: used };
}

/** The last sheet of a kind, out again: what it added goes and what it changed says what it said. Anything changed by hand since stays as it is now. */
export function takeOutSheet(setup, kind, ont) {
  const last = setup?.own_sheets && Object.hasOwn(setup.own_sheets, kind) ? setup.own_sheets[kind] : null, def = ont.kinds[kind];
  if (!last || !def?.own) return null;
  const seals = new Map(last.added), was = new Map(last.changed.map((c) => [c.key, c.values])), stood = last.rows ?? {};
  // what it took off goes back where it stood, unless it is back by now; and where each line stood before
  const mine = (o) => Boolean(o.file) && o.at === last.at, placed = (r, k) => { if (!Object.hasOwn(stood, k)) return r; const [line, sheet, is, put, wrote] = stood[k], x = { ...r }; for (const [p, v] of [["line", line], ["sheet", sheet], ["_is", is], ["_put", put], ["_wrote", wrote]]) if (v == null) delete x[p]; else x[p] = v; return x; };
  let gone = 0, back = 0, stayed = 0;
  // a thing the sheet changed that was taken out since: what it said before waits with it, and nothing of its name on the map is touched
  const outs = new Map(takenOut(setup, kind).map((o) => [fold(o.row[def.keyProp]), o]));
  const waiting = [...takenOut(setup, kind).filter((o) => !mine(o)), ...(last.again ?? [])].map((o) => {
    const vs = was.get(fold(o.row[def.keyProp]));
    if (!vs) return o;
    const row = { ...o.row };
    for (const v of vs) if (same(row[v.p] ?? null, v.now)) { if (v.was == null) delete row[v.p]; else row[v.p] = v.was; }
    back++;
    return { ...o, row };
  });
  const list = (Array.isArray(setup.entered?.[kind]) ? setup.entered[kind] : []).flatMap((r) => {
    const k = fold(r?.[def.keyProp]);
    if (seals.has(k)) { if (sealOf(r) === seals.get(k)) { gone++; return []; } stayed++; return [r]; }
    if (!was.has(k) || (outs.has(k) && !mine(outs.get(k)))) return [placed(r, k)];
    const x = placed(r, k);
    let moved = false;
    for (const v of was.get(k)) if (same(x[v.p] ?? null, v.now)) { if (v.was == null) delete x[v.p]; else x[v.p] = v.was; } else moved = true;
    if (moved) stayed++; else back++;
    return [x];
  });
  const names = new Set(list.map((r) => fold(r?.[def.keyProp]))); for (const o of takenOut(setup, kind).filter((o) => mine(o) && !names.has(fold(o.row[def.keyProp]))).sort((a, b) => a.i - b.i)) { list.splice(o.i ?? list.length, 0, o.row); back++; }
  const { [kind]: _, ...others } = setup.own_sheets;
  return { setup: { ...fileOut(setup, kind, last.at), entered: { ...setup.entered, [kind]: list }, ...(waiting.length || takenOut(setup, kind).length ? { taken_out: { ...setup.taken_out, [kind]: waiting } } : {}), own_sheets: others }, name: last.name, gone, back, stayed };
}

/** The last sheet of a kind once its properties took new names (to: { [old]: new }), so it still comes back out. before and after: the same things, in the same order. */
export function renameInSheet(last, before, after, to, keyProp) {
  // by its name and its seal: one taken out can carry the same name
  const seal = new Map(before.map((r, i) => [`${fold(r?.[keyProp])}|${sealOf(r)}`, sealOf(after[i])]));
  return { ...last, added: last.added.map(([k, s]) => [k, seal.get(`${k}|${s}`) ?? s]), changed: last.changed.map((c) => ({ ...c, values: c.values.map((v) => ({ ...v, p: to[v.p] ?? v.p })) })) };
}

// ── what the owner reads before saying yes ──
const SHOWN = 8, LISTED = 12;
const val = (v, f) => (v == null || v === "" ? "nothing" : v === true ? "yes" : v === false ? "no" : f.type === "date" ? dayShort(v) : typeof v === "number" ? (f.unit === "$" ? `$${v.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : `${v.toLocaleString("en-US", { maximumFractionDigits: 6 })}${f.unit === "%" ? "%" : ""}`) : v);

export function sheetView(got, kind, ont, { name, sheets = [], which = 0, change = true, maybe = false }) {
  const def = ont.kinds[kind], F = def.fields, things = (x) => count(x, def.name.toLowerCase(), def.plural.toLowerCase());
  const used = Object.keys(F).filter((p) => got.cols[p] != null), missing = Object.keys(F).filter((p) => got.cols[p] == null);
  const unused = got.headings.filter((h, i) => !Object.values(got.cols).includes(i) && !h.endsWith(", no heading"));
  const pick = (p) => `<label class="ob-in"><span class="ob-in-l">${esc(cap(said(p)))}</span><select name="${esc(p)}"><option value="">${p === def.keyProp ? "Choose a column" : "Not in this sheet"}</option>${got.headings.map((h, i) => `<option value="${i}"${got.cols[p] === i ? " selected" : ""}>${esc(h)}</option>`).join("")}</select></label>`;
  const columns = (unused.length ? `<p class="fs-say">Not used: ${esc(unused.slice(0, 20).join(", "))}${unused.length > 20 ? ` and ${n(unused.length - 20)} more` : ""}.${missing.length ? ` If one of them is the ${esc(missing.map(said).join(", the ").replace(/, (?=[^,]*$)/, " or "))}, say so here.` : ""}</p>` : "")
    + `<details class="fs-cols"${got.asks || (missing.length && unused.length) ? " open" : ""}><summary>Which column is which</summary><form class="fs-picks" data-own-sheet-picks>${Object.keys(F).map(pick).join("")}</form></details>`;
  const act = (yes) => `<div class="ws-actions">${yes}<button type="button" class="ws-btn" data-own-sheet-stop>${yes ? "Don't keep it" : "Close"}</button></div><p class="ow-note" role="status" aria-live="polite" data-own-sheet-said></p>`;
  const tab = sheets.length > 1 ? `<label class="ob-in fs-tab"><span class="ob-in-l">This file has ${n(sheets.length)} sheets, and only this one is read</span><select data-own-sheet-tab>${sheets.map((s, i) => `<option value="${i}"${i === which ? " selected" : ""}>${esc(s.name || `Sheet ${i + 1}`)}</option>`).join("")}</select></label>` : "";
  const card = (body) => `<section class="ws-card fs" data-own-sheet-view data-seal="${esc(got.seal ?? "")}" tabindex="-1"><header class="ws-card-h"><h2 class="ws-label">${esc(name)}</h2>${got.say ? "" : `<p class="ws-label ws-count">${count(got.lines, "line")}</p>`}</header><div class="fs-b">${tab}${body}</div></section>`;
  if (got.say) return card(`<p class="fs-say">${esc(got.say)}</p>${act("")}`);
  const notes = got.notes.map((x) => `<p class="ob-why">${esc(x)}</p>`).join("");
  if (got.asks) return card(`<p class="fs-say">Which column says the name of each ${esc(def.name.toLowerCase())}?</p>${notes}${columns}${act("")}`);
  const fresh = Object.entries(got.fresh ?? {});
  const adds = got.add.length + (maybe ? got.maybe.length : 0), changes = change ? got.change.length : 0;
  const parts = [adds ? `${things(adds)} to add` : "", got.change.length ? `${things(got.change.length)} already here with something different` : "", got.same ? `${things(got.same)} already here and the same` : "",
    got.left.length ? `${count(got.left.length, "line")} left out` : "", got.maybe.length && !maybe ? `${count(got.maybe.length, "line")} to look at` : ""].filter(Boolean);
  // a long list shows its start, and the rest is one press away: nothing is kept that can't be read here first
  const list = (label, items) => (items.length ? `<h3 class="ws-label fs-l">${esc(label)}</h3><ul class="fs-list">${items.slice(0, LISTED).join("")}</ul>${items.length > LISTED ? `<details class="fs-rest"><summary>See the other ${n(items.length - LISTED)}</summary><ul class="fs-list">${items.slice(LISTED).join("")}</ul></details>` : ""}` : "");
  const num = (p) => (F[p].type === "number" ? ' class="ws-num"' : "");
  const from = (p) => (fold(got.headings[got.cols[p]]) === fold(said(p)) ? "" : ` <span class="fs-from">from ${esc(got.headings[got.cols[p]])}</span>`);
  const grid = (rows) => `<div class="ws-scroll"><table class="ws-table"><thead><tr>${used.map((p) => `<th scope="col"${num(p)}>${esc(cap(said(p)))}${from(p)}</th>`).join("")}</tr></thead><tbody>${rows.map(({ row }) => `<tr>${used.map((p) => (row[p] == null ? `<td${num(p)}><span class="ws-none">No value</span></td>` : `<td${num(p)}>${esc(val(row[p], F[p]))}</td>`)).join("")}</tr>`).join("")}</tbody></table></div>`;
  const table = got.add.length ? `<h3 class="ws-label fs-l">To add</h3>${grid(got.add.slice(0, SHOWN))}${got.add.length > SHOWN ? `<details class="fs-rest"><summary>See the other ${n(got.add.length - SHOWN)}</summary>${grid(got.add.slice(SHOWN))}</details>` : ""}` : "";
  const tick = (what, on, words) => `<label class="fs-tick"><input type="checkbox" data-own-sheet-${what}${on ? " checked" : ""}> ${esc(words)}</label>`;
  const yes = adds || changes ? `<button type="button" class="ws-btn ws-btn-1" data-own-sheet-keep>${adds ? `Add ${things(adds)}${changes ? ` and change ${n(changes)}` : ""}` : `Change ${things(changes)}`}</button>` : "";
  return card(`<p class="fs-say">${esc(parts.join(", ") || "Nothing to add")}. ${yes ? "Nothing is kept until you say so." : "There is nothing here to keep yet."}</p>`
    + (got.over ? `<p class="fs-say">${esc(`${n(got.over)} more won't fit. Write to us to keep more.`)}</p>` : "")
    + notes + table
    + list("Already here, and different", got.change.map((c) => `<li><b>${esc(c.title)}</b>: ${c.values.map((v) => `${esc(said(v.p))} from ${esc(val(v.was, F[v.p]))} to ${esc(val(v.now, F[v.p]))}`).join("; ")}</li>`))
    + (got.change.length ? tick("change", change, got.change.length === 1 ? "Change this one" : `Change these ${n(got.change.length)}`) : "")
    + list("Only a name, or it reads like a total or a note", got.maybe.map((m) => `<li>Line ${n(m.line)}: ${esc(m.row[def.keyProp])}</li>`))
    + (got.maybe.length ? tick("maybe", maybe, got.maybe.length === 1 ? `This is ${article(def.name.toLowerCase())} too: add it` : `These ${n(got.maybe.length)} are ${def.plural.toLowerCase()} too: add them`) : "")
    + list("Left empty, because I can't read it", got.blank.map((b) => `<li>Line ${n(b.line)}, ${esc(said(b.p))}: "${esc(b.given)}" ${esc(b.say)}.</li>`))
    + list("Empty in this sheet, so what is kept stays", got.stays.map((x) => `<li><b>${esc(x.title)}</b>: ${x.ps.map(({ p, v }) => `${esc(said(p))} stays ${esc(val(v, F[p]))}`).join("; ")}</li>`))
    + (fresh.length ? tick("grow", got.grown === true, `Add ${fresh.map(([p, xs]) => `${andList(xs.map((x) => `"${x}"`))} to the list for ${said(p)}`).join(", and ")}`) : "")
    + list("Lines left out", got.left.map((l) => `<li>Line ${n(l.line)} ${esc(l.say)}.</li>`))
    + columns + act(yes));
}
