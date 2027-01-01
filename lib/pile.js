/**
 * Everything a business keeps in spreadsheets, read at once (docs/build/ONTOLOGY.md, "Everything at once"). Many files and all their tabs in; out, for each
 * table on them, what it is: one Hubris reads already (sales, bills, a stock count), a list only this business keeps and what each of its columns is, the same
 * again, or nothing to keep, and why. What is on a list is what stands on it: a box that can't be read is left empty and said, and what could be read two ways is
 * asked about, with everything else kept meanwhile. Nothing is guessed and no model is asked.
 *
 *   sortPile(files, { read, answers })              -> { tables, known, asks }. files: [{ name, at, sheets: [{ name, text, marks }] } or { name, ask }], as
 *                                                   lib/formats.js reads them. read: what reads a known kind (lib/owner_route.js readAnyFile). known: what to
 *                                                   give each importer, [{ kind, name, text, ids, picks }]
 *   ownFrom(tables, { ont, answers, had })          -> { kinds, asks }. ont: the map once the known ones are in, for who the customers and items are
 *                                                   had: how the lists already here were read (lib/pile_keep.js)
 *
 * A table: { id, file, at, tab, table, marks, is, say, lines, name }. is: "known" | "own" | "copy" | "nothing" | "asked" | "shut" (a file that won't open).
 * A kind:  { id, spec, rows: [{ row, from: { id, file, tab, line } }], cols: [{ heading, p }], ids, notes, layout, base }
 * An ask:  { id, sort, q, options: [{ v, label }], ids, lines }. Its id is the same for the same files, so an answer finds it again.
 * Pure: no clock, no storage, no network.
 */
import { parseCsv } from "./bank.js";
import { placesOf } from "./built/sheet_tables.js";
import { OVER, UPPER } from "./built/sheet_lines.js";
import { ACROSS, CELL, gridOf, looksTurned, marksFor, turnedOf } from "./built/sheet_ways.js";
import { dayIn, fold, SL } from "./ontology.js";
import { nounOf, partsOf } from "./pile_names.js";
import { goesBy, knownGuess, named as namedAs } from "./pile_known.js";
import { readLists, wayOf } from "./pile_own.js";
import { fromStages, isBoard, withHeads } from "./job_board.js";
import { ABOUT, sealOf } from "./own_sheet.js";

export const oneLine = (c) => String(c ?? "").replace(/\s+/g, " ").trim();
const n = (x) => Number(x).toLocaleString("en-US"), filled = (r) => r.cells.filter(Boolean);
export const count = (x, one, many = `${one}s`) => `${n(x)} ${x === 1 ? one : many}`;
const FIGURE = /^[-$€£(]*\d[\d,./:\s-]*%?\)?$/, DITTO = /^(?:"|''|\u3003|ditto|do\.)$/i;
const csvCell = (c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c), csvOf = (rows) => rows.map((r) => r.map(csvCell).join(",")).join("\n");
/** What a table is called on the screen: its file, and its tab where the file has several. */
export const calledOf = (t) => (t.tab ? `${t.file}, ${t.tab}` : t.file);

/** A pivot, by the words the program that made it writes. */
const PIVOT = /^(?:row labels|column labels|(?:sum|count|average|max|min) of .+|values)$/i;
/** Every line it holds, whatever order its columns stand in. */
const bagOf = (t) => { const order = t.heads.map((h, i) => [fold(h), i]).filter(([h]) => h).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, i]) => i); return t.body.map((r) => order.map((i) => fold(oneLine(r.cells[i]))).join("\u0001")); };
export const layoutOf = (t) => (t.bare ? null : t.heads.filter(Boolean).map((h) => fold(oneLine(h))).sort().join("|"));
/** The same without the columns our own reader adds for the headings that stand over lines. */
const plainLayout = (t) => layoutOf({ ...t, heads: t.heads.filter((h) => h !== OVER && h !== UPPER) });

/** "* yellow = rush", alone on its line, is said of the list and stands on none of it: taken out before the tables are looked for, and kept as a note. */
const LEGEND = /^[^=]{2,40}\s=\s[^=]{2,60}$/;
function withoutLegends(sheet) {
  if (!sheet.text.includes("=")) return { sheet, legends: [] };
  const legends = [], text = sheet.text.split("\n").map((l) => { if (!l.includes(" = ")) return l; const cells = l.split(/[,;\t]/).map((c) => oneLine(c.replace(/^"|"$/g, ""))).filter(Boolean); if (!cells.every((c) => LEGEND.test(c))) return l; legends.push(...cells); return ""; }).join("\n");
  return { sheet: { ...sheet, text }, legends };
}
/** Headings that are half figures ("Customer, Current, 1 - 30, 31 - 60"), under a line or two of what the report is called: the line they stand on, or null. */
function figureHeads(places, sheet) {
  const t = places[0]?.table, own = t?.heads.filter((h) => h && h !== OVER && h !== UPPER) ?? []; if (!t || places.length > 1 || (own.length > 1 && !(own.length === 2 && /:$/.test(own[0])))) return null;
  const rows = parseCsv(sheet.text).slice(0, 9).map((r) => ({ line: r.line, cells: r.cells.map(oneLine) })), at = rows.findIndex((r) => filled(r).length > 2), r = rows[at], next = rows[at + 1];
  return r && next && /\p{L}{3}/u.test(r.cells[0]) && filled(next).length > 2 && filled(r).filter((c) => /\p{L}{2}/u.test(c)).length > 1 && filled(r).length >= filled(next).length * 0.7 && !filled(r).some((c) => /\p{Sc}|\d\.\d\d$/u.test(c)) && new Set(filled(r)).size === filled(r).length ? r.line : null;
}

/** A narrower list under the first after an empty line, with headings and lines of its own from the same few columns: the line it begins on, or null. */
function below(places, sheet) {
  const t = places.find((p) => !p.one)?.table; if (!t || t.way || t.bare) return null;
  const rows = parseCsv(sheet.text).map((r) => ({ line: r.line, cells: r.cells.map(oneLine) })).filter((r) => filled(r).length), start = rows.findIndex((r) => r.line === t.head), wide = t.heads.filter((h) => h && h !== OVER && h !== UPPER).length; if (start < 0) return null;
  for (let i = start + 3; i < rows.length - 1; i += 1) {
    const r = rows[i], block = rows.slice(i), at = r.cells.flatMap((c, k) => (c ? [k] : [])); if (r.line === rows[i - 1].line + 1 || at[0] !== 0 || at.length < 2 || at.length > wide * 0.65 || at.some((k, j) => k !== j)) continue;
    let end = 1; while (end < block.length && block[end].line === block[end - 1].line + 1) end += 1; const lines = block.slice(1, end); if (lines.length < 2 || filled(r).some((c) => /\d/.test(c) || c.length > 30)) continue;
    const before = rows.slice(start + 1, i), fits = lines.every((l) => l.cells[0] && filled(l).length > 1 && l.cells.every((c, k) => !c || at.includes(k)));
    if (fits && before.filter((b) => filled(b).length > at.length).length > before.length * 0.6 && !before.some((b) => at.some((k) => fold(b.cells[k]) === fold(r.cells[k])))) return r.line;
  }
  return null;
}
/** The tables of one sheet: several of one layout on it are one, a grid is read box by box, a list on its side is turned. */
function tablesIn(sheet) {
  let places = placesOf([sheet]); const head = figureHeads(places, sheet);
  if (head) places = placesOf([{ ...sheet, areas: [{ from: 1, to: Infinity, cols: null, head, way: "lines" }] }]);
  const next = head ? null : below(places, sheet); if (next) places = placesOf([{ ...sheet, areas: [{ from: 1, to: next - 1, cols: null, way: "lines" }, { from: next, to: Infinity, cols: null, way: "lines" }] }]);
  const all = places.filter((p) => p.all), joined = new Set(all.map((a) => plainLayout(a.table)));
  const alone = places.filter((p) => !p.all && !p.one && !joined.has(plainLayout(p.table))), one = places.find((p) => p.one);
  // beside it after an empty column, and with nothing of its own that names anything: more columns of the same list
  if (one && alone.length === 2 && alone[1].table.cols) {
    const right = alone[1].table, names = right.body.length > 1 && right.heads.some((h, i) => h && right.body.every((r) => r.cells[i] && !FIGURE.test(r.cells[i])) && new Set(right.body.map((r) => fold(r.cells[i]))).size === right.body.length);
    if (!names) return [one, ...all];
  }
  return [...all, ...alone];
}
/** A box drawn over several lines says the same for each of them, and so does a ditto mark. */
function filledDown(t, marks) {
  const boxes = (marks.boxes ?? []).filter((b) => b.to > b.line);
  if (!boxes.length && !t.body.some((r) => r.cells.some((c) => DITTO.test(c)))) return t;
  const said = boxes.map((b) => [b, t.body.find((r) => r.line === b.line)?.cells[b.col]]), before = [];
  return { ...t, body: t.body.map((r) => {
    const cells = [...r.cells];
    for (const [b, v] of said) if (v && r.line > b.line && r.line <= b.to && !cells[b.col]) cells[b.col] = v;
    cells.forEach((c, i) => { if (DITTO.test(c) && before[i]) cells[i] = before[i]; before[i] = cells[i]; });
    return { ...r, cells };
  }) };
}
/** The first section's name, printed under the headings where every later one stands over them: it goes with the lines beneath it, as the others do. */
function firstSection(t) {
  const over = t.heads.indexOf(OVER), first = t.body.findIndex((r) => r.cells[over]); if (over < 0 || first < 2) return t;
  let name = null; const body = [];
  t.body.forEach((r, i) => { if (i < first && filled(r).length === 1 && r.cells[0]) { name = r.cells[0]; return; } body.push(i < first && name ? { ...r, cells: r.cells.map((c, j) => (j === over ? name : c)) } : r); });
  return name && body.length > 1 ? { ...t, body } : t;
}
/** The way a table is read: its lines as they are, box by box, or turned. */
function readAs(place) {
  const told = withHeads(place.table), staged = told.unheaded ? told : fromStages(told); if (staged !== place.table) return { table: staged.unheaded ? firstSection(filledDown(staged, place.marks)) : staged, marks: staged.staged ? { ...place.marks, colored: [], struck: [], money_cells: [] } : place.marks };
  const grid = place.table.reads === "lines" ? null : gridOf(place.table); if (grid) return { table: grid, marks: marksFor(grid, place.marks) };
  const x = looksTurned(place.table) ? turnedOf(place.table) : null; if (x && x.body.length > 1) return { table: x, marks: marksFor(x, place.marks) };
  return { table: firstSection(filledDown(place.table, place.marks)), marks: place.marks };
}

const COVER = /:$|^(?:contact|phone|email|owner|address|purpose|author|created|revised|version|instructions?|date|file)\b/i;
/** Why a table is nothing to keep, or null. */
function nothingIn(t, tab) {
  const wide = t.body.filter((r) => filled(r).length > 1).length, heads = t.heads.filter(Boolean), note = "It is a note, not a list.";
  if (heads.some((h) => PIVOT.test(h)) || t.above.some((r) => r.cells.some((c) => PIVOT.test(c)))) return "It is a summary of another list, made by a pivot table.";
  if (t.bare || heads.length < 2) return t.body.length > 4 && wide > t.body.length / 2 ? "It has no headings. Write what each column is above it and send it again." : note;
  if (!wide && !t.way) return note;
  // "Prepared by", "Phone" and what stands beside each: a cover, and no list
  if (heads.length === 2 && t.body.length < 9 && [heads[0], ...t.body.map((r) => filled(r)[0] ?? "")].every((c) => COVER.test(c) || ABOUT.test(c))) return note;
  return /^(?:read ?me|cover|instructions?|notes?|about|legend|key)$/i.test(tab ?? "") && t.body.length < 6 ? note : null;
}

/** The table whose lines these figures only add up or count, by one of its columns, or null. */
function addsUp(t, others) {
  if (t.way || t.body.length > 200 || t.body.length < 2) return null;
  const num = (c) => { const v = /^\(?-?\$?\s*-?[\d,]*\.?\d+\)?$/.test(c ?? "") ? Number(c.replace(/[$,()\s]/g, "")) : NaN; return Number.isNaN(v) ? null : v; };
  const side = t.heads.findIndex((h, i) => t.body.every((r) => r.cells[i] && num(r.cells[i]) == null)); if (side < 0) return null;
  const figures = t.heads.map((_, i) => i).filter((i) => i !== side && t.body.some((r) => r.cells[i]));
  if (!figures.length || !figures.every((i) => t.body.every((r) => !r.cells[i] || num(r.cells[i]) != null))) return null;
  const names = new Set(t.body.map((r) => fold(r.cells[side])));
  for (const o of others) {
    if (o.table.way || o.table.body.length <= t.body.length) continue;
    for (let g = 0; g < o.table.heads.length; g += 1) {
      const by = new Map(); for (const r of o.table.body) { const k = fold(r.cells[g] ?? ""); if (names.has(k)) by.set(k, [...(by.get(k) ?? []), r]); }
      if (by.size !== names.size) continue;
      const sums = [(rs) => rs.length, ...o.table.heads.flatMap((_, c) => (c === g ? [] : [(rs) => rs.reduce((s, r) => s + (num(r.cells[c]) ?? 0), 0)]))];
      if (figures.every((i) => sums.some((f) => t.body.every((r) => Math.abs(f(by.get(fold(r.cells[side]))) - (num(r.cells[i]) ?? 0)) < 0.011)))) return o;
    }
  }
  return null;
}

/** What stands over a list is what it is called; right over some of its headings, and not the first, it is a word those share. */
function titleOf(t) {
  if (!t.title || t.titles) return { title: null, over: null };
  const last = t.above.at(-1), lone = last && filled(last).length === 1 && last.cells.findIndex(Boolean) > 0 && t.head != null && last.line >= t.head - 1 && oneLine(filled(last)[0]) === t.title; if (!lone) return { title: t.title, over: null };
  const up = t.above.slice(0, -1).findLast((r) => filled(r).length === 1 && r.cells[0]); return { title: up ? oneLine(up.cells[0]) : null, over: t.title };
}

export function sortPile(files, { read = null, answers = {} } = {}) {
  const tables = [], asks = [];
  files.forEach((f, fi) => {
    const of = { file: f.name, at: f.at ?? null };
    if (f.ask) { tables.push({ id: `${fi}`, ...of, tab: null, is: "shut", say: f.ask, lines: 0 }); return; }
    f.sheets.forEach((s, si) => {
      const { sheet: clean, legends } = withoutLegends(s), tab = f.sheets.length > 1 || !/^(?:sheet ?\d*|)$/i.test(s.name) ? s.name || null : null, places = tablesIn({ ...clean, marks: s.marks ?? {} }), sheet = s.name || null;
      if (!places.length) { tables.push({ id: `${fi}.${si}`, ...of, tab, sheet, is: "nothing", say: "There is nothing on it.", lines: 0 }); return; }
      places.forEach((place, ti) => {
        const { table, marks } = readAs(place), t = { id: `${fi}.${si}.${ti}`, ...of, tab, sheet, alone: places.length === 1, table, marks, lines: table.way === "boxes" ? table.boxes.lines : table.body.length, loose: ti === 0 ? [...legends.map((w) => ({ cells: [w] })), ...place.loose] : [], text: s.text, ...titleOf(table) };
        t.seal = sealOf([t.file, t.tab, ti, table.heads, table.body.length, table.body.slice(0, 40).map((r) => r.cells)]);
        // the shop's own work is told before anything is taken for sales by the prices on it
        t.board = !table.way && (table.staged || isBoard({ unheaded: table.unheaded, heads: table.heads.filter((h) => h !== OVER && h !== UPPER), said: [t.file.replace(/\.\w+$/, ""), t.tab, t.title, ...table.above.flatMap((r) => r.cells)].filter(Boolean).join(" . ") }));
        const no = nothingIn(table, tab); tables.push(no ? { ...t, is: "nothing", say: no } : t);
      });
    });
    for (const h of f.sheets[0]?.marks?.hidden_sheets ?? []) tables.push({ id: `${fi}.h.${h.name}`, ...of, tab: h.name, is: "nothing", say: `It is a hidden tab${h.lines ? ` with ${count(h.lines, "line")}` : ""}. Show it in the file and send it again to keep it.`, lines: h.lines });
  });
  const open = () => tables.filter((t) => !t.is);

  // ── the same again: every line of it is on another ──
  const bags = new Map(open().map((t) => [t, bagOf(t.table)])), byLayout = new Map(), size = (t) => bags.get(t).length;
  for (const t of open()) { const k = layoutOf(t.table); byLayout.set(k, [...(byLayout.get(k) ?? []), t]); }
  const inside = (a, b) => { const has = new Map(); for (const k of bags.get(b)) has.set(k, (has.get(k) ?? 0) + 1); return bags.get(a).every((k) => { const c = has.get(k) ?? 0; has.set(k, c - 1); return c > 0; }); };
  for (const same of byLayout.values()) {
    if (same.length < 2) continue;
    const copied = (t) => partsOf(t.file).copy;
    for (const t of [...same].sort((a, b) => size(a) - size(b) || copied(b) - copied(a))) {
      const of = same.find((o) => o !== t && !o.is && size(o) >= size(t) && inside(t, o));
      // two lines that happen to be on another list are no proof of a copy
      if (of && (size(t) > 2 || size(t) === size(of))) { t.is = "copy"; t.of = of.id; t.say = size(t) === size(of) ? `It is the same as ${calledOf(of)}.` : `Every line of it is on ${calledOf(of)} too.`; }
    }
  }
  for (const t of open()) { const o = addsUp(t.table, open().filter((x) => x !== t && x.file === t.file)); if (o) { t.is = "nothing"; t.of = o.id; t.say = `It adds up ${o.tab && o.tab !== t.tab ? o.tab : calledOf(o)}, so it isn't kept twice.`; } }

  // ── the kinds Hubris reads already, a month a tab as one ──
  const known = [], groups = new Map();
  for (const t of open()) { const g = t.board || t.table.unheaded ? null : knownGuess(t); if (!g) continue; t.guess = g; const k = `${t.id.split(".")[0]}|${g.kind}|${layoutOf(t.table)}`; groups.set(k, [...(groups.get(k) ?? []), t]); }
  for (const ts of groups.values()) {
    const ids = ts.map((t) => t.id), g = ts[0].guess, id = `sales:${ts[0].seal}`, dayId = `day:${id}`, lines = ts.reduce((s, t) => s + t.lines, 0), name = calledOf(ts.length > 1 ? { file: ts[0].file } : ts[0]);
    const ask = (q) => { asks.push({ ids, lines, name, ...q }); for (const t of ts) { t.is = "asked"; t.ask = q.id; } };
    if (answers[id] === "out" || answers[dayId] === "out") { for (const t of ts) { t.is = "nothing"; t.say = "You left it out."; } continue; }
    if (answers[id] === "own") continue;
    if (!g.sure && answers[id] !== "yes") { ask({ id, sort: "sales", q: `Is ${name} what you have invoiced?`, options: [{ v: "yes", label: "Yes, these are sales" }, { v: "own", label: "No, keep it as its own list" }] }); continue; }
    // an importer reads a day month first, and leaves out a line whose day it can't: which way round this file writes them is settled before it sees one
    const days = daysOf(ts), way = answers[dayId] ?? days.way;
    if (days.open && !way) { const m = dayIn(days.open, null), d = dayIn(days.open, "d"); ask({ id: dayId, sort: "day", q: `In ${name}, is ${days.open} ${dayLong(m)} or ${dayLong(d)}?`, options: [{ v: "m", label: dayLong(m) }, { v: "d", label: dayLong(d) }] }); continue; }
    const raw = textOf(ts), plain = way === "d" ? dayFirstText(raw) : raw, picks = answers[dayId] ? { dates: "month" } : null, how = picks ? { picks } : {};
    let text = plain, as = [], got = days.way === "both" ? { kind: null } : read ? read(text, how) : { kind: g.kind, rows: Array.from({ length: lines }) };
    // where its headings are none the importer knows, or it lost lines by them: the same lines under the names it does
    if (read && days.way !== "both" && (got.kind !== g.kind || got.rows.length < lines)) {
      const dayOf = (v) => (SL.test(v) && way === "d" ? dayIn(v, "d") : dayIn(v, null)), open_ = /\b(?:open|on order|coming|not received|outstanding)\b/i.test(name.replace(/_/g, " ")), each = ts.map((t) => namedAs(t, g.kind, { dayOf, nothingCame: open_, said: saidDay(t, g.kind) }));
      if (each.every(Boolean)) { const next = csvOf(each.flatMap((x, i) => (i ? x.rows.slice(1) : x.rows))), again = read(next, how); if (again.kind === g.kind && (got.kind !== g.kind || again.rows.length > got.rows.length)) { text = next; got = again; as = each[0].as; if (each[0].on) for (const t of ts) t.on = each[0].on; if (each[0].none) for (const t of ts) t.none = true; } }
    }
    // its importer can't read it: it is kept as a list of their own, and nothing is lost
    if (got.kind !== g.kind || got.rows.length * 2 < lines) { for (const t of ts) t.unread = unreadSaid(t, g.kind, saidDay(t, g.kind)); continue; }
    if (got.twoWays && !picks) got.twoWays = null;
    known.push({ kind: g.kind, name, text, ids, picks: got.twoWays === null ? { dates: "month" } : picks, lines: got.rows.length, rows: got.rows, as, each: () => ts.map((t) => namedAs(t, g.kind, { dayOf: (v) => (SL.test(v) && way === "d" ? dayIn(v, "d") : dayIn(v, null)), said: saidDay(t, g.kind) })) });
    const short = lines - got.rows.length;
    // a count that also says how few is too few is their own list as well: what a count holds has no place for that
    const both = g.kind === "stock_count" && ts[0].table.heads.some((h) => LEAST_KEPT.test(oneLine(h)));
    for (const t of ts) { t.is = both ? "own" : "known"; t.kind = g.kind; t.as = as; if (short > 0) t.short = `${count(short, "line")} of it ${short === 1 ? "has" : "have"} no day or no amount that can be read, and ${short === 1 ? "isn't" : "aren't"} counted.`; }
  }
  onePicture(known, tables, answers, asks);
  for (const t of open()) { t.is = "own"; if (!t.unread && !t.board && !t.table.unheaded) { const by = goesBy(t); if (by) t.unread = unreadSaid(t, by, saidDay(t, by)); } }
  return { tables, known: known.filter((k) => !k.gone).map(({ gone, each, ...k }) => k), asks };
}
/** Why a list that goes by the name of one Hubris reads is kept as one of their own. */
const SAID = {
  invoices: "It isn't counted as sales: that takes a customer, a day and an amount on each line.", bills: "It isn't counted as bills: that takes a supplier, a day and an amount on each line.", statement: "It isn't read as a bank statement: that takes a day and an amount on each line.",
  receivables: "It isn't read as what each invoice is owed: that takes an invoice number and a day on each line.", purchase_orders: "It isn't read as orders to your suppliers: that takes an order number, a supplier and how many on each line.", stock_count: "It isn't read as a stock count: that takes the item, how many and the day it was counted on each line.",
};
/** What each name an importer can't do without is, in the owner's words. */
const PLAIN = { "Count Date": "the day it was counted", "On Hand": "how many there are", Description: "the item", "Invoice Date": "the day", "Bill Date": "the day", "Order Date": "the day", Date: "the day", Customer: "the customer", Vendor: "the supplier", Supplier: "the supplier", Item: "what was sold", "Line Total": "the amount", Amount: "the amount", "Qty Ordered": "how many", "Invoice Number": "the invoice number", "Open Balance": "what is still owed" };
/** The same, and which of it this very sheet lacks, or which two headings nobody can choose between: a sheet that has all but one of them is not told it has none. */
function unreadSaid(t, kind, said) {
  let more = ""; namedAs(t, kind, { dayOf: (v) => dayIn(v, null) ?? dayIn(v, "d"), said, why: ({ none, name, two }) => {
    more = two ? ` ${andWords(two.slice(0, 4).map((h) => `"${oneLine(h)}"`))} could each be ${PLAIN[name]}.` : none.length ? ` No heading on it says ${none.map((k) => PLAIN[k]).join(" or ")}.` : ""; } });
  return SAID[kind] + more;
}
const andWords = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
/** The one day a title, a tab or a file's name says, or null. */
const oneDay = (words) => { const days = new Set(words.filter(Boolean).flatMap((w) => String(w).replace(/_/g, " ").match(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2},? \d{4}\b|\b\d{4}-\d\d-\d\d\b|(?<![\d/])\d{1,2}\/\d{1,2}\/\d{2,4}(?![\d/])/gi) ?? []).map((d) => (SL.test(d) && dayIn(d, "d") && dayIn(d, null) && dayIn(d, "d") !== dayIn(d, null) ? null : dayIn(d, null) ?? dayIn(d, "d"))).filter(Boolean)); return days.size === 1 ? [...days][0] : null; };
const LEAST_KEPT = /\b(?:re-?order|min(?:imum)?|max(?:imum)?|par)\b(?! ?(?:order|qty to order))/i;
const MONTH_DAY = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2}\b(?!,? ?\d)/gi;
/** The day a name gives with no year ("Count Dec 21"): the last such day before the file was saved, and only one of the half year before it. */
function dayNoYear(words, at) {
  const days = [...new Set(words.filter(Boolean).flatMap((w) => String(w).replace(/_/g, " ").match(MONTH_DAY) ?? []).map((d) => d.toLowerCase()))]; if (days.length !== 1 || !Number.isFinite(at)) return null;
  // saved in the evening here is the next day there, so a day's room
  const year = new Date(at).getUTCFullYear(), on = [year, year - 1].map((y) => dayIn(`${days[0]}, ${y}`, null)).find((d) => d && Date.parse(d) <= at + 864e5);
  return on && at - Date.parse(on) < 183 * 864e5 ? on : null;
}
const andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const titled = (t) => [...t.table.above.flatMap((r) => r.cells), t.title, t.tab, t.file];
/** The day a count was taken, where no line says: its title, tab or name does. */
const saidDay = (t, kind) => oneDay(titled(t)) ?? (kind === "stock_count" ? dayNoYear(titled(t), t.at) : null);
/** What a count, the open orders and what is owed each line go by, and the day that says which is newer. */
const PICTURE = { stock_count: [(r) => fold(r.code), (r) => r.counted, "stock count"], purchase_orders: [(r) => `${fold(r.po ?? "")}|${fold(r.code ?? r.what)}`, (r) => r.ordered, "list of orders to your suppliers"], receivables: [(r) => fold(r.invoice), (r) => r.due, "list of what you are owed"] };
/**
 * A count, open orders and what is owed are each a picture of one moment, and the last one sent takes the place of the one before. So of two in one pile that
 * hold the same lines only the newer goes in, two that hold none of the same go in as one, and two of the same day that differ are asked about.
 */
function onePicture(known, tables, answers, asks) {
  for (const [kind, [by, day, called]] of Object.entries(PICTURE)) {
    const all = known.filter((k) => k.kind === kind).map((k) => { const ts = k.ids.map((id) => tables.find((t) => t.id === id)); return { k, ts, keys: new Set(k.rows.map(by)), day: k.rows.reduce((d, r) => (day(r) > d ? day(r) : d), ""), copy: partsOf(ts[0].file).copy, at: ts[0].at ?? 0, seal: ts[0].seal }; });
    if (all.length < 2) continue;
    all.sort((a, b) => b.day.localeCompare(a.day) || a.copy - b.copy || b.at - a.at); const kept = [];
    for (const x of all) {
      const twin = kept.find((y) => [...x.keys].filter((k) => y.keys.has(k)).length * 2 > Math.min(x.keys.size, y.keys.size)); if (!twin) { kept.push(x); continue; }
      const id = `which:${[twin.seal, x.seal].sort().join(":")}`, said = answers[id], open = twin.day === x.day && twin.copy === x.copy && twin.at === x.at;
      const [win, lose] = said === x.seal ? [x, twin] : [twin, x]; if (win === x) kept[kept.indexOf(twin)] = x;
      lose.k.gone = true; for (const t of lose.ts) { t.is = "copy"; t.of = win.k.ids[0]; t.say = said || open ? `${win.k.name} is used in its place.` : `${win.k.name} is newer, so that one is used.`; }
      if (said === "out") { win.k.gone = true; for (const t of win.ts) { t.is = "nothing"; t.say = "You left it out."; } }
      if (open && !said) asks.push({ ids: [...win.k.ids, ...lose.k.ids], lines: win.k.lines, name: win.k.name, id, sort: "which", q: `${win.k.name} and ${lose.k.name} differ. Which one is right?`, options: [win, lose].map((o) => ({ v: o.seal, label: o.k.name })) });
    }
    if (kept.length < 2) continue;
    const parts = kept.map((x) => x.k.each()), names = parts.every((p) => p.every(Boolean)) ? [...new Set(parts.flat().flatMap((p) => p.rows[0]))] : null, [first, ...rest] = kept;
    if (names) { first.k.text = csvOf([names, ...parts.flat().flatMap((p) => p.rows.slice(1).map((r) => names.map((h) => r[p.rows[0].indexOf(h)] ?? "")))]); first.k.ids = kept.flatMap((x) => x.k.ids); first.k.lines = kept.reduce((s, x) => s + x.k.lines, 0); first.k.rows = kept.flatMap((x) => x.k.rows); first.k.name = andList(kept.map((x) => x.k.name)); }
    for (const x of rest) { x.k.gone = true; if (!names) for (const t of x.ts) { t.is = null; t.unread = `Hubricon keeps one ${called} at a time, and that is ${first.k.name}.`; } }
  }
}
const daysIn = (table) => table.heads.map((_, i) => table.body.map((r) => oneLine(r.cells[i])).filter((v) => SL.test(v) && (dayIn(v, null) || dayIn(v, "d")))).filter((vs) => vs.length);
const daysOf = (ts) => wayOf(ts.map((t) => daysIn(t.table)).reduce((a, cols) => cols.map((vs, i) => [...(a[i] ?? []), ...vs]), []));
const dayFirstText = (text) => csvOf(parseCsv(text).map((r) => r.cells.map((c) => (SL.test(oneLine(c)) && dayIn(oneLine(c), "d")) || oneLine(c))));
export const dayLong = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
/** What an importer is given: the sheet as it stands, the tabs after the first without their headings again, and only its own lines where another table stands beside it. */
function textOf(ts) {
  if (ts.length === 1 && ts[0].alone) return ts[0].text.replace(/\u2028/g, " ");
  const own = (t) => (t.alone ? parseCsv(t.text) : [...t.table.above, { line: t.table.head, cells: (t.table.raw ?? t.table).heads }, ...(t.table.raw ?? t.table).body]);
  return csvOf(ts.flatMap((t, i) => own(t).filter((r) => !i || r.line > t.table.head).map((r) => r.cells.map(oneLine))));
}

export function ownFrom(tables, { ont = null, answers = {}, had = {} } = {}) {
  return readLists(tables.filter((t) => t.is === "own"), { ont, answers, had });
}
export { ACROSS, CELL, nounOf };
