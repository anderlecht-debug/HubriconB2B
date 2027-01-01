/**
 * The separate tables on an owner's sheet, found before any heading is matched (docs/build/BUILDER.md, section 9). A shop lays things out side by side
 * and one under another: the orders, and a price list after an empty column; the open jobs, and what was shipped below. Each is a table of its own, one
 * is read at a time, the others are named, and a heading is never taken from another table.
 *
 *   tablesOf(text)      [{ title, bare, heads, under, head, above, body, cols: [first, last] | null, one }]: a table beside another keeps its columns
 *                       where they stand, with nothing in the ones that aren't its own. one: all of what stands side by side as one list, for the
 *                       owner to pick where an empty column is only that. Never read unless they do
 *   placesOf(sheets)    every table of a workbook, in order: { name, table, others }, and the same list on several tabs as one. Its lines are sorted
 *                       here, once (lib/built/sheet_lines.js): `table.body` is the entries alone, whoever counts them
 *   nameOf(table)       "Item to Price, lines 1 to 5"
 *
 * What the owner says of a sheet comes before all of it: `areas` on a sheet are the tables as they drew them, [{ from, to, cols, head, way }]. head: the line
 * the headings stand on, 0 for none, left out where it is ours to find. way: "lines", "boxes" or "columns", what one entry is (./sheet_ways.js). What is in
 * none of them, or of ours, is `loose` on each place of that sheet, so nothing on it goes unsaid.
 * Pure: no clock, no storage, no network.
 */
import { fold } from "../ontology.js";
import { ABOUT, linesOf } from "../own_sheet.js";
import { gridHeadAt, groupsOver, headAt, unitsIn } from "./sheet_heads.js";
import { OVER, sortLines } from "./sheet_lines.js";
import { settingsIn } from "./sheet_parts.js";

const n = (x) => x.toLocaleString("en-US"), andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
export const filled = (r) => r.cells.filter(Boolean), BREAK = "\u2028", oneLine = (c) => String(c ?? "").replace(/\s+/g, " ").trim();   // BREAK: how lib/formats.js writes a line break inside a cell
const figure = (c) => /^[-$(]*\d[\d,./:\s-]*%?\)?$/.test(c), wordsOnly = (cells) => cells.every((c) => !/\d/.test(c));

/** A heading over two rows ("Last" over "Date" and "By") said on the second: null where the row under the headings is not more of them. */
function twoRows(rows, h) {
  const [a, b, under] = [rows[h], rows[h + 1], rows[h + 2]], lead = a.cells.findIndex(Boolean);
  if (!b || !under || b.line !== a.line + 1 || !wordsOnly(filled(b)) || wordsOnly(filled(under))) return null;
  // the second row is headings where the first column says nothing new under its own, or says the same (a box drawn over both)
  if ((b.cells[lead] && b.cells[lead] !== a.cells[lead]) || !under.cells[lead] || filled(b).length < 2) return null;
  let over = "";
  return Array.from({ length: Math.max(a.cells.length, b.cells.length) }, (_, i) => { const x = a.cells[i] ?? "", y = b.cells[i] ?? ""; if (x) over = x; return !y || y === x ? x : `${x || over} ${y}`.trim(); });
}
/** Rows, the first of them a title or the headings, as one table. head: the line of the headings, where the owner said it, and 0 for none. */
function tableOf(rows, title = null, head = undefined) {
  // a last line that is all words, under lines with figures in them, is one of the lines: the headings stand further up
  let at = head !== undefined ? rows.findIndex((r) => r.line === head) : rows.length > 1 ? headAt(rows) : -1; if (head === undefined && at > 1 && at === rows.length - 1) { const up = headAt(rows.slice(0, -1)); if (up >= 0 && up < at - 1 && filled(rows[up]).length > 1 && wordsOnly(filled(rows[up])) && rows.slice(up + 1, at).some((r) => filled(r).some(figure))) at = up; }
  const grid = at >= 0 && gridHeadAt(rows.slice(at)) === 0, up = at > 0 && !grid ? groupsOver(rows, at) : null, two = at >= 0 && !grid && !up && !(rows[at + 1] && unitsIn(rows[at + 1])) ? twoRows(rows, at) : null, bare = at < 0, above = bare ? [] : rows.slice(0, up ? at - 1 : at);
  let top = bare ? 0 : at + (two ? 2 : 1); const units = !bare && rows[top + 1] && unitsIn(rows[top]) ? rows[top] : null; if (units) top += 1;
  // "Quantity" over the figures of a grid says what they are, and the title stands over that
  const single = (r) => { const f = r ? filled(r) : []; return f.length === 1 && !figure(f[0]) && !settingsIn(f) ? oneLine(f[0]) : null; }, last = above.at(-1), across = grid && single(last) && last.cells.findIndex(Boolean) > 0 ? single(last) : null, over = single(across ? above.at(-2) : last);
  return { title: title ?? over, bare, heads: (bare ? [] : up ?? two ?? rows[at].cells).map(oneLine), ...(two || up ? { under: rows[at + (two ? 1 : 0)].cells.map(oneLine) } : {}), ...(grid ? { grid } : {}), ...(across ? { across } : {}), ...(units ? { units } : {}), head: bare ? null : rows[at + (two ? 1 : 0)].line, above, body: rows.slice(top), rows };
}

// ── one under another ──
/**
 * Is this row the headings of another table? Words alone, as a line of the first can be, are not enough: it has to say none of what its columns hold, and
 * to have two of five signs: a title of its own above it, figures or days under a word, another width, a word the first is headed with, words where the
 * first holds nothing but figures. tight: no empty line stands above it, so the last two and the figures are all wanted.
 */
function opensAnother(rows, i, first, title, tight) {
  const row = rows[i], cells = row ? filled(row) : [], under = rows.slice(i + 1, i + 4);
  if (cells.length < 2 || !under.length || cells.some(figure) || first.bare) return false;
  const known = new Set(first.heads.filter(Boolean).map(fold)), says = cells.some((c) => known.has(fold(oneLine(c)))); if (tight && (!says || !wordsOnly(cells))) return false;
  if (row.cells.every((c, k) => oneLine(c) === (first.heads[k] ?? "")) || (cells.length === known.size && cells.every((c) => known.has(fold(oneLine(c)))))) return false;   // the same headings again, on a second page
  if (new Set(cells.map(fold)).size !== cells.length || row.cells.some((c, k) => c && first.body.some((r) => fold(r.cells[k]) === fold(c)))) return false;
  const figures = row.cells.some((c, k) => c && under.some((r) => figure(r.cells[k] ?? ""))), odd = row.cells.filter((c, k) => { if (!c) return false; const vs = first.body.map((r) => r.cells[k]).filter(Boolean); return vs.length > 0 && vs.every(figure); }).length > 0;
  // where names stand alone over the lines of the first, one more of them is no title of another table
  const parted = title && first.body[0] && filled(first.body[0]).length === 1 && first.heads.filter(Boolean).length > 1;
  if (parted && !wordsOnly(cells)) return false;   // "Nov 2026" and "10M" under one more name are its first line, and no headings
  return tight ? figures && odd : [Boolean(title) && !parted, figures, cells.length !== first.heads.filter(Boolean).length, says, odd].filter(Boolean).length > 1;
}
function stacked(rows) {
  const out = []; let i = 0, waiting = [];   // a line or two above the first table: what the sheet is, for when
  const headed = (b, j) => { const one = filled(b[j]); return b.length > j + 1 && one.length === 1 && !figure(one[0]) && !ABOUT.test(one[0]); };
  /** Where in a block a grid opens, under nothing but what it is called: the line it is called on, or -1. */
  const gridIn = (block) => { const g = gridHeadAt(block.slice(0, 5)); return g >= 0 && block.slice(0, g).every((r) => filled(r).length === 1) ? g : -1; };
  const settle = (from) => { const t = out.at(-1); if (t.bare) return; for (let j = Math.max(from, 1); j < t.body.length; j += 1) { if (headed(t.body, j) && gridIn(t.body.slice(j)) > 0) { const rest = t.body.splice(j); t.rows = t.rows.filter((r) => r.line < rest[0].line); out.push(tableOf(rest)); settle(1); return; } const at = headed(t.body, j) && opensAnother(t.body, j + 1, t, true, true) ? j + 1 : j; if (!opensAnother(t.body, at, { ...t, body: t.body.slice(0, j) }, at > j, true)) continue; const rest = t.body.splice(j); t.rows = t.rows.filter((r) => r.line < rest[0].line); open(rest, at > j); return; } };
  const open = (block, titled) => { out.push(tableOf(block.slice(titled ? 1 : 0), titled ? oneLine(filled(block[0])[0]) : null)); if (titled) { out.at(-1).above.unshift(block[0]); out.at(-1).rows = block; } settle(1); };
  for (let k = 1; k <= rows.length; k += 1) {
    if (k < rows.length && rows[k].line === rows[k - 1].line + 1) continue;
    const block = rows.slice(i, k), last = out.at(-1); i = k;
    if (!last) { const wide = block.some((r) => filled(r).length > 1) || rows.every((r) => filled(r).length < 2); if (wide || k === rows.length) { const all = [...waiting, ...block], h = k < rows.length && filled(all.at(-1)).length > 1 ? headAt([...all, ...rows.slice(k, k + 4)]) : -1; out.push(h === all.length - 1 ? tableOf(all, null, all[h].line) : tableOf(all)); settle(1); } else waiting = [...waiting, ...block]; continue; }
    // headings by themselves, and their lines after an empty one
    const more = () => { const from = last.body.length; last.body.push(...block); last.rows = [...last.rows, ...block]; settle(from); };
    if (!last.body.length && !last.bare) { more(); continue; }
    if (gridIn(block) >= 0) { out.push(tableOf(block)); settle(1); continue; }
    const titled = headed(block, 0); if (opensAnother(block, titled ? 1 : 0, last, titled, false)) open(block, titled); else more();
  }
  // a name by itself, with an empty line above it and under it, is what the next one is called and no line of the one before
  out.forEach((t, k) => {
    const up = out[k - 1]; if (!up || t.title || t.above.length) return; const r = up.body.at(-1), f = r && up.body.length > 1 ? filled(r) : [];
    if (f.length !== 1 || settingsIn(f) || figure(f[0]) || ABOUT.test(f[0]) || f[0].split(/\s+/).length > 6 || r.line - up.body.at(-2).line < 2 || r.line > t.rows[0].line - 2) return;
    up.body.pop(); up.rows = up.rows.filter((x) => x !== r); t.title = oneLine(f[0]); t.above.unshift(r); t.rows = [r, ...t.rows];
  });
  return out;
}

// ── side by side ──
const within = (rows, [a, b]) => rows.map((r) => ({ line: r.line, cells: r.cells.slice(0, b + 1).map((c, i) => (i >= a ? c : "")) })).filter((r) => r.cells.some(Boolean));
/**
 * The runs of columns that stand by themselves, with an empty one between: [[first, last]], or null where it is all one. An empty column in lines that have
 * no headings anywhere is only a box nobody filled, and a remark or two beside a list, under no heading, is no table.
 */
function aside(rows) {
  const width = Math.max(0, ...rows.map((r) => r.cells.length)), used = Array.from({ length: width }, (_, i) => rows.some((r) => r.cells[i])), runs = []; used.forEach((u, i) => { if (!u) return; if (used[i - 1]) runs.at(-1)[1] = i; else runs.push([i, i]); });
  if (runs.length < 2) return null;
  const parts = runs.map((run) => { const own = within(rows, run), at = own.length > 1 ? headAt(own) : -1; return { run, own, at, head: at >= 0 ? own[at].line : null, cells: own.reduce((t, r) => t + filled(r).length, 0) }; }), main = parts.filter((p) => p.at >= 0).sort((x, y) => y.cells - x.cells)[0];
  if (!main) return null;
  // one column by itself after the gap is more of the list, unless its heading is one the list has already or it goes on where the list has ended
  const known = main.own[main.at].cells.filter(Boolean).map((c) => fold(oneLine(c))), alone = (p) => known.includes(fold(oneLine(p.own[0].cells[p.run[0]]))) || p.own.at(-1).line > main.own.at(-1).line;
  const stands = (p) => p === main || (p.own.length > 1 && (p.run[1] > p.run[0] || (p.own[0].line === main.head && alone(p)))), out = [];
  for (const p of parts) if (stands(p)) out.push({ run: [...p.run], sure: true }); else if (out.length) out.at(-1).run[1] = p.run[1]; else out.push({ run: [...p.run], sure: false });
  if (out[0] && !out[0].sure && out[1]) { out[1].run[0] = out[0].run[0]; out.shift(); }
  return out.length > 1 ? out.map((x) => x.run) : null;
}
/** Two tables with no empty column between: the one on the right goes on under the other, and one of its headings, or what stands under one, is the other's too. */
function touching(t) {
  if (t.bare || t.body.length < 3) return null;
  const width = t.heads.length, last = t.body.at(-1), start = last.cells.findIndex(Boolean); if (start < 2 || start > width - 2) return null;
  const tail = t.body.findLastIndex((r) => r.cells.slice(0, start).some(Boolean)) + 1, top = t.body.slice(0, tail);
  if (!top.length || !t.body.slice(tail).every((r) => r.cells[start]) || top.some((r) => !r.cells[0]) || !t.heads[start]) return null;
  const left = t.heads.slice(0, start).filter(Boolean).map(fold), twice = t.heads.slice(start).some((h) => h && left.includes(fold(h))), col = (rows, i) => rows.map((r) => fold(r.cells[i] ?? ""));
  const shared = !twice && t.heads.slice(0, start).some((_, i) => { const a = col(top, i), b = col(top, start), names = new Set(a.filter((x) => x && !/^[\d.,$-]+$/.test(x))), hits = b.filter((x) => names.has(x)); return hits.length * 2 >= b.length && hits.length > 0 && a.some((x, k) => x !== b[k]); });
  return twice || shared ? [[0, start - 1], [start, width - 1]] : null;
}
function split(rows, deep = 0) {
  if (!rows.length) return [];
  const runs = deep < 4 ? aside(rows) : null;
  if (runs) {
    const parts = runs.map((run) => split(within(rows, run), deep + 1).map((t) => ({ ...t, cols: t.cols ?? run }))), whole = stacked(rows), heads = parts.map((p) => p[0]?.heads.filter(Boolean).map(fold) ?? []), same = parts.every((p) => p.length === 1 && p[0].body.length && p[0].head === parts[0][0].head && p[0].body.at(-1).line === parts[0][0].body.at(-1).line);
    // each as long as the other, and no heading twice: an empty column may be only that, so they can say it is one list
    return [...parts.flat(), ...(same && whole.length === 1 && new Set(heads.flat()).size === heads.flat().length ? [{ ...whole[0], one: true }] : [])];
  }
  const ts = stacked(rows), out = ts.flatMap((t) => (ts.length > 1 && deep < 4 && aside(t.rows) ? split(t.rows, deep + 1) : [t]));
  return out.flatMap((t) => { const runs_ = t.one || deep > 3 ? null : touching(t); return runs_ ? runs_.map((run) => ({ ...tableOf(within(t.rows, run)), cols: run })) : [t]; });
}
const tidyOf = ({ rows, ...t }) => ({ cols: null, one: false, ...t });
export function tablesOf(text) { return split(linesOf(text)).filter((t) => t.body.length).map(tidyOf); }
/** The tables of a sheet as the owner drew them. One with nothing under its headings stays, so the place each has among them is the same. */
function drawn(lines, areas) {
  return areas.flatMap((a, area) => { const rows = lines.filter((r) => r.line >= a.from && r.line <= a.to), own = a.cols ? within(rows, a.cols) : rows; if (!own.length) return []; const t = tidyOf(tableOf(own, null, a.head)); return t.body.length ? [{ ...t, cols: a.cols ?? null, area, ...(a.way ? { reads: a.way } : {}) }] : []; });
}
/** Boxes of a sheet that no table of it has, by line. */
function looseIn(lines, tables) {
  const by = new Map(); for (const t of tables) for (const line of linesIn(t)) by.set(line, [...(by.get(line) ?? []), t.cols]);
  return lines.flatMap((r) => { const has = by.get(r.line) ?? [], cells = r.cells.map((c, i) => (c && !has.some((x) => !x || (i >= x[0] && i <= x[1])) ? c : "")); return cells.some(Boolean) ? [{ line: r.line, cells }] : []; });
}

export const spanOf = (t) => ({ from: t.head ?? (t.raw ?? t).body[0].line, to: t.last ?? (t.raw ?? t).body.at(-1).line });
const LETTER = (i) => (i >= 26 ? LETTER(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
const headsOf = (t) => t.heads.filter(Boolean), lead = (t) => t.title ?? (headsOf(t).length > 1 ? `${headsOf(t)[0]} to ${headsOf(t).at(-1)}` : headsOf(t).length ? headsOf(t)[0] : !t.cols ? "" : t.cols[0] === t.cols[1] ? `column ${LETTER(t.cols[0])}` : `columns ${LETTER(t.cols[0])} to ${LETTER(t.cols[1])}`);
export const nameOf = (t) => { const s = spanOf(t); return `${lead(t) ? `${lead(t)}, ` : ""}${s.from === s.to ? `line ${n(s.from)}` : `lines ${n(s.from)} to ${n(s.to)}`}${t.one ? ", as one list" : ""}`; };
/** Every line of the sheet that is part of a table. */
export const linesIn = (t) => [...t.above.map((r) => r.line), ...(t.head == null ? [] : [t.head, ...(t.under ? [t.head - 1] : [])]), ...(t.units ? [t.units.line] : []), ...(t.rows ?? (t.raw ?? t).body).map((r) => r.line)];
/** Do they stand side by side, or one under the other? */
export const besides = (a, b) => { const x = spanOf(a), y = spanOf(b); return x.from <= y.to && y.from <= x.to; };

/** Lines of the text that hold something and start no line of the sheet: the rest of a box with line breaks in it. [[the line it is part of, this one]] */
function ranOn(text, lines) {
  if (!text.includes('"')) return [];
  const starts = new Set(lines.map((l) => l.line)), out = []; let at = null;
  text.replace(/\r\n?/g, "\n").split("\n").forEach((l, i) => { if (starts.has(i + 1)) at = i + 1; else if (at && /[^\s,;|"]/.test(l)) out.push([at, i + 1]); });
  return out;
}
const layoutOf = (t) => (t.bare ? null : t.heads.filter(Boolean).map(fold).sort().join("|"));
/**
 * The same list kept on several tabs, a month on each, as one table. Its lines are numbered anew, and `from` says which line of which tab each one is.
 * A tab whose every line is on another is not read twice.
 */
function together(places) {
  const cellsOf = (x) => x.table.body.map((r) => r.cells.join(BREAK)), bags = places.map((x) => { const m = new Map(); for (const k of cellsOf(x)) m.set(k, (m.get(k) ?? 0) + 1); return m; });
  const within = (a, b) => [...bags[a]].every(([k, c]) => (bags[b].get(k) ?? 0) >= c), twice = places.filter((_, i) => places.some((_, j) => j !== i && within(i, j) && (!within(j, i) || j < i))), use = places.filter((x) => !twice.includes(x));
  if (use.length < 2) return null;
  const one = use.every((x) => x.sheet === use[0].sheet), beside = one && use.every((x) => x.table.cols) && besides(use[0].table, use[1].table), names_ = new Map(), heads = use[0].table.heads, from = new Map(), above = [], body = [], again = [], marks = {}; let line = 0;
  for (const x of use) {
    const place = x.table.heads.map((h) => (h ? heads.findIndex((g) => fold(g) === fold(h)) : -1)), at = new Map(), take = (r) => { line += 1; at.set(r.line, line); from.set(line, { tab: x.tab, line: r.line, ...(one ? { said: `line ${n(r.line)}${beside ? `, columns ${LETTER(x.table.cols[0])} to ${LETTER(x.table.cols[1])}` : ""}` } : {}) }); return line; };
    names_.set(x, line + 1);
    for (const r of x.table.above) above.push({ line: take(r), cells: r.cells });
    const h = take({ line: x.table.head }); if (x !== use[0]) again.push(h);
    for (const r of x.table.body) { const cells = []; r.cells.forEach((c, i) => { if (place[i] >= 0) cells[place[i]] = c; else if (c) cells[heads.length + i] = c; }); body.push({ line: take(r), cells: Array.from(cells, (c) => c ?? "") }); }
    for (const k of ["hidden", "struck", "colored"]) (marks[k] ??= []).push(...(x.marks[k] ?? []).filter((l) => at.has(l)).map((l) => at.get(l)));
    for (const k of ["struck_cells", "unworked", "money_cells"]) (marks[k] ??= []).push(...(x.marks[k] ?? []).filter(([l, c]) => at.has(l) && place[c] >= 0).map(([l, c]) => [at.get(l), place[c]]));
    (marks.boxes ??= []).push(...(x.marks.boxes ?? []).filter((b) => at.has(b.line) && place[b.col] >= 0).map((b) => ({ line: at.get(b.line), to: Math.max(...[...at].filter(([l]) => l <= b.to).map(([, v]) => v)), col: place[b.col] })));
    marks.hidden_cols = [...new Set([...(marks.hidden_cols ?? []), ...(x.marks.hidden_cols ?? []).map((c) => place[c]).filter((c) => c >= 0)])];
  }
  marks.hidden_sheets = use[0].marks.hidden_sheets;
  // what stands over each of several on one sheet is on no line of theirs: it is a column like the name over a section
  const titles = one && use.every((x) => x.table.title) && new Set(use.map((x) => x.table.title)).size > 1 ? use.map((x) => ({ from: names_.get(x), words: x.table.title })) : null;
  const names = use.map((x) => x.tab), said = names.length > 6 ? `${names.slice(0, 5).join(", ")} and ${names.length - 5} more` : andList(names);
  const drawn_ = one ? { name: `${andList(use.slice(0, 4).map((x) => nameOf(x.table)))}${use.length > 4 ? ` and ${use.length - 4} more` : ""}, read as one`, tab: use[0].tab, same: use[0].sheet } : { name: `${said}, read as one`, tab: null };
  return { all: true, sheet: null, ...drawn_, marks, others: [], loose: [], ran: [], given: line, lines: null, table: { title: null, bare: false, heads, head: from.size && above.length ? [...from].find(([, f]) => f.line === use[0].table.head && f.tab === use[0].tab)[0] : 1, above, body, from, again, ...(use[0].table.grid ? { grid: true } : {}), ...(titles ? { titles } : {}) },
    notes: one ? [`${use.length} tables on this sheet have the same headings and are read as one.${titles ? "" : " What stands over each isn't kept."}`] : [`${use.length} sheets laid out the same way are read as one: ${said}. What a sheet is called isn't kept.`, ...(twice.length ? [`Every line of ${andList(twice.map((x) => x.tab))} is on another sheet too, so ${twice.length === 1 ? "it is" : "they are"} read once.`] : [])] };
}
/** Several tables of one sheet read as one, with the name that stands over each of them on its lines. */
export function namedOver(t) {
  if (!t.titles || t.place) return t; const width = Math.max(t.heads.length, ...t.body.map((r) => r.cells.length)), over = (line) => t.titles.findLast((x) => x.from <= line);
  return { ...t, heads: [...Array.from({ length: width }, (_, i) => t.heads[i] ?? ""), OVER], body: t.body.map((r) => ({ line: r.line, cells: [...Array.from({ length: width }, (_, i) => r.cells[i] ?? ""), over(r.line)?.words ?? ""] })), place: { over: width }, over: t.titles.map((x, k) => ({ line: x.from, words: x.words, n: t.body.filter((r) => over(r.line) === x).length, above: true })).filter((x) => x.n) };
}
export function placesOf(sheets) {
  const out = sheets.flatMap(({ name, text, marks = {}, areas = null }, i) => {
    const lines = linesOf(text), ts = areas?.length ? drawn(lines, areas) : tablesOf(text), loose = looseIn(lines, ts.filter((t) => !t.one)), ran = ranOn(text, lines), many = ts.filter((t) => !t.one).length > 1;
    return ts.map((table) => ({ sheet: i, table, one: table.one, tab: name || `Sheet ${i + 1}`, marks, ran, rows: lines, loose, said: Boolean(areas?.length), given: lines.length, lines: lines.map((l) => l.line), others: table.one ? [] : ts.filter((x) => x !== table && !x.one), either: !table.one && ts.some((x) => x.one), notes: [], name: [name, many ? nameOf(table) : ""].filter(Boolean).join(": ") || "This sheet" }));
  });
  // the same headings on each of several sheets, once on each: first as one, and each by itself after it
  const alike = new Map(); for (const x of out) { const heads = x.table.heads.filter(Boolean).map(fold), k = x.one || x.said || new Set(heads).size !== heads.length ? null : layoutOf(x.table); if (k?.includes("|")) alike.set(k, [...(alike.get(k) ?? []), x]); }
  const all = [...[...alike.values()].filter((xs) => xs.length > 1 && [1, xs.length].includes(new Set(xs.map((x) => x.sheet)).size)).map(together).filter(Boolean), ...out];
  const sorted = new Map(); for (const x of all) sorted.set(x.table, namedOver(sortLines(x.table)));
  for (const x of all) { x.table = sorted.get(x.table); x.others = x.others.map((o) => sorted.get(o) ?? o); }
  return all;
}
