/**
 * The ways one table of a sheet can be read (docs/build/BUILDER.md, section 9). Most lists have a line for each thing. A price list has sizes down the side
 * and quantities across the top, and each of its boxes is one price. And some have their headings down the side, with a column for each thing.
 *
 *   gridOf(table, { asked })   the same table with one entry for each filled box: what stands at the side of it, ACROSS and CELL as its three sorts of
 *                              column. Null where nothing at its top looks like that; asked: the owner says it is one, so its longest run is taken
 *   turnedOf(table)            the same table with one entry for each column, or null
 *   marksFor(table, marks)     what lib/formats.js saw on the sheet, told by the lines of such a table
 * An entry of these stands on no line of its own. It has a number far above any line, and `from` says which box or column it is.
 * Pure.
 */
import { NOTHING, TOTAL } from "../own_sheet.js";
import { knownAs, topOf } from "./sheet_heads.js";
import { OVER } from "./sheet_lines.js";

/** A mapping names one of our own three columns however it is written: "heading above each line", "what each box says". */
export const ownName = (h) => (/^(?:the )?headings? (?:above|over) (?:each|the) lines?$/i.test(h) ? OVER : /^(?:the )?headings? (?:across|along|at|on) the top$/i.test(h) ? ACROSS : /^what (?:is in )?each box(?: holds| says)?$/i.test(h) ? CELL : h);
export const ACROSS = "The heading across the top", CELL = "What each box holds";
const BOXES = 1_000_000, COLUMNS = 9_990_000, SUM = /^(?:avg|average|sum|all|year|week)\.?$/i, oneLine = (c) => String(c ?? "").replace(/\s+/g, " ").trim();
export const LETTER = (i) => (i >= 26 ? LETTER(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
/** Where a line of a table stands on the sheet, in words: a table made of several has lines of its own numbering. */
export const lineSaid = (f, line) => (!f ? `line ${line.toLocaleString("en-US")}` : f.said ?? `${f.tab}, line ${f.line.toLocaleString("en-US")}`);
const boxAt = (line, i) => BOXES + line * 100 + i;
const sort = (c) => (!c || NOTHING.test(c) ? null : /^[-$(]*\d[\d,./:\s-]*%?\)?$/.test(c) ? "figure" : "words");

/** The columns that stand under one sort of heading: { tops: [i], sides: [i], totals: [i] }, or null. */
function split(t, asked) {
  const { heads, body } = t, width = Math.max(heads.length, ...body.map((r) => r.cells.length)), over = Object.values(t.place ?? {}), all = Array.from({ length: width }, (_, i) => i).filter((i) => heads[i] && !over.includes(i)), totals = all.filter((i) => TOTAL.test(heads[i]) || SUM.test(heads[i]));
  const plain = all.filter((i) => !totals.includes(i)), of = (is) => plain.filter((i) => topOf(heads[i])?.is === is), runs = ["figure", "month", "weekday"].map(of).filter((xs) => xs.length > (asked ? 1 : 2) || (xs.length === 2 && topOf(heads[xs[0]]).is === "figure" && t.grid === true));
  let tops = runs.sort((a, b) => b.length - a.length)[0] ?? null;
  if (tops && topOf(heads[tops[0]]).is === "figure" && !asked && !tops.every((i, k) => !k || topOf(heads[i]).n > topOf(heads[tops[k - 1]]).n)) tops = null;
  // they say it is one, and its top is words: "Gloss, Matte, Kraft". The columns at the end that all hold the same sort of thing
  if (!tops && asked) { const is = plain.map((i) => { const s = new Set(body.map((r) => sort(r.cells[i])).filter(Boolean)); return s.size === 1 ? [...s][0] : null; }); let k = plain.length - 1; while (k > 1 && is[k - 1] === is.at(-1)) k -= 1; if (plain.length > 2) tops = plain.slice(Math.max(1, k)); }
  if (!tops || tops.length < 2) return null;
  const sides = Array.from({ length: width }, (_, i) => i).filter((i) => !tops.includes(i) && !totals.includes(i) && (over.includes(i) || body.some((r) => r.cells[i])));
  return sides.length ? { tops, sides, totals } : null;
}
export function gridOf(t, { asked = false } = {}) {
  if (t.bare || !t.body.length) return null;
  const s = split(t, asked); if (!s) return null;
  const { tops, sides, totals } = s; if (Math.max(...tops) > 99 || t.body.at(-1).line > 80_000) return null;
  const from = new Map(), body = [], left = [...(t.left ?? [])], top = (i) => oneLine(t.heads[i]);
  for (const r of t.body) {
    const cells = tops.filter((i) => r.cells[i]);
    if (!cells.length) left.push({ line: r.line, sort: "none", say: "has nothing in any of its boxes" });
    for (const i of cells) { const at = boxAt(r.line, i); from.set(at, { line: r.line, col: i, said: `${lineSaid(t.from?.get(r.line), r.line)}, under ${top(i)}`, ...(t.from ? { tab: t.from.get(r.line)?.tab } : {}) }); body.push({ line: at, cells: [...sides.map((k) => r.cells[k] ?? ""), top(i), r.cells[i]] }); }
  }
  if (!body.length) return null;
  // "Size \\ Qty" in the corner names the side and the top at once
  const corner = sides.length === 1 ? /^(.+?)\s*[\\/|]\s*(.+)$/.exec(t.heads[sides[0]] ?? "") : null, both = corner && knownAs(corner[1]) && knownAs(corner[2]) ? corner : null, place = Object.fromEntries(Object.entries(t.place ?? {}).map(([k, i]) => [k, sides.indexOf(i)]));
  return { ...t, raw: undefined, way: "boxes", heads: [...sides.map((i) => (both ? both[1] : t.heads[i] ?? "")), ACROSS, CELL], aka: [...sides.map(() => ""), both?.[2] ?? t.across ?? "", t.title ?? ""], body, left: left.sort((a, b) => a.line - b.line), from, boxes: { sides, tops, totals, lines: new Set([...from.values()].map((x) => x.line)).size }, ...(t.place ? { place } : {}), rows: t.body, cols: t.cols };
}
/** Whether the headings run down the side: words lists are headed with, and beside each the same sort of thing all the way along, which down a column it isn't. */
export function looksTurned(t) {
  const x = turnedOf(t); if (!x || x.body.length > 40 || x.heads.length < 3 || x.heads.filter(knownAs).length * 3 < x.heads.length * 2) return false;
  const along = x.heads.map((_, i) => new Set(x.body.map((r) => sort(r.cells[i])).filter(Boolean))), down = x.body.map((r) => new Set(r.cells.map(sort).filter(Boolean))), raw = t.raw ?? t;
  return along.every((s) => s.size < 2) && down.every((s) => s.size > 1) && !(raw.heads.filter(knownAs).length * 2 > raw.heads.filter(Boolean).length);
}
export function turnedOf(t) {
  const raw = t.raw ?? t, rows = [...raw.above, ...(raw.head == null ? [] : [{ line: raw.head, cells: raw.heads }]), ...raw.body].filter((r) => r.cells.filter(Boolean).length > 1 || raw.body.includes(r)), width = Math.max(0, ...rows.map((r) => r.cells.length)), used = Array.from({ length: width }, (_, i) => i).filter((i) => rows.some((r) => r.cells[i]));
  if (raw.from || used.length < 2 || rows.length < 2 || rows.length > 60) return null;
  const [side, ...rest] = used, from = new Map(), above = raw.above.filter((r) => !rows.includes(r));
  const body = rest.map((i) => { const at = COLUMNS + i; from.set(at, { col: i, said: `column ${LETTER(i)}` }); return { line: at, cells: rows.map((r) => r.cells[i] ?? "") }; });
  return { ...raw, raw: undefined, way: "columns", bare: false, under: undefined, place: undefined, heads: rows.map((r) => oneLine(r.cells[side])), head: rows[0].line, last: raw.body.at(-1).line, above, body, left: [], over: [], unsure: [], settings: [], from, rows, turned: { lines: rows.map((r) => r.line) } };
}
export function marksFor(t, marks) {
  if (!t.way) return marks;
  const xs = [...t.from], box = t.way === "boxes", cellCol = t.heads.length - 1, on = (l, c) => (box ? xs.filter(([, f]) => f.line === l && (f.col === c || t.boxes.sides.includes(c))).map(([at, f]) => [at, f.col === c ? cellCol : t.boxes.sides.indexOf(c)]) : xs.filter(([, f]) => f.col === c && t.turned.lines.includes(l)).map(([at]) => [at, t.turned.lines.indexOf(l)]));
  const lines = (ls, cs) => xs.filter(([, f]) => (box && (ls ?? []).includes(f.line)) || (cs ?? []).includes(f.col)).map(([at]) => at), out = { hidden_sheets: marks.hidden_sheets };
  out.hidden = lines(marks.hidden, marks.hidden_cols); out.struck = lines(marks.struck); out.colored = lines(marks.colored);
  for (const k of ["struck_cells", "unworked", "money_cells"]) out[k] = (marks[k] ?? []).flatMap(([l, c]) => on(l, c));
  // one box at the side over several lines is over every box of those lines
  out.boxes = box ? (marks.boxes ?? []).filter((b) => t.boxes.sides.includes(b.col)).flatMap((b) => { const mine = xs.filter(([, f]) => f.line >= b.line && f.line <= b.to).map(([at]) => at); return mine.length ? [{ line: mine[0], to: mine.at(-1), col: t.boxes.sides.indexOf(b.col) }] : []; }) : [];
  return out;
}
