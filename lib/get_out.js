/**
 * Get anything out (docs/build/OUT.md): what a screen of the owner app shows, whole, as a spreadsheet to download or a
 * page to print. A screen stops at so many rows; a file carries every one. Both are made from the map as this person
 * sees it (lib/access.js veil, lib/access_lists.js), so what is hidden on their screen is not in their file.
 *
 *   listOut(inputs, { tool, filter }, { seat, ont, proposals })   a built list: { name, said, asOf, filtered, figures, tables },
 *                              { say } where it can't be worked out, or null where it is not theirs or not there
 *   kindOut(ont, kind, { sheet })   every one of a kind with all it has, or one view of its fill-in sheet, the same way
 *   fileOf(out, { business, part, words })   the spreadsheet: { name, bytes, parts }; words: those only their AI wrote. A business with more lines than one
 *                              download holds gets them in parts, each asked for by its number
 *   paperOf(outs, { title, said, business, asOf, notes })   lists as the page that prints (lib/document_page.js)
 *   outRow(params, { print })  the buttons a screen carries
 *
 * A table: { columns: [{ label, type, unit }], rows: [[value]], foot }. foot, a grid's totals, is printed and left out of
 * the file, where a total among the rows would be added up twice. Pure: no clock, no storage, no network.
 */
import { lateSaid } from "./past_due.js";
import { listFor } from "./access_lists.js";
import { sheetRows } from "./bulk_edit.js";
import { doubtNotes, readsIn } from "./line_names.js";
import { mapShape } from "./ontology.js";
import { everyOf } from "./ontology_page.js";
import { needSaid } from "./onboarding_page.js";
import { HELD, RECALLED, mapOf, namedLists, ownResult, ownSaid, toolOf, workingOf } from "./own.js";
import { businessHref } from "./owner_business.js";
import { staffNeed } from "./staff_page.js";
import { TooMuch, calledIn, measureSaid, propSaid, runTool } from "./tool.js";
import { said } from "./ai_gate.js";
import { bare, inQuotes } from "./ai_words.js";
import { aiSaid, calledBy, quoted, workedSaid } from "./worked_out.js";
import { groupName, pivotName } from "./tool_page.js";
import { printed } from "./document_page.js";
import { xlsxBytes } from "./xlsx.js";
import { wordFor } from "./owner_words.js";
import { ownUnit } from "./unit_said.js";
import { inBox } from "./day_time.js";
import { lastDay as lastOf } from "./last_day.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const n = (x) => x.toLocaleString("en-US");
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const daySaid = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
export const lastDay = (inputs) => lastOf(inputs?.rows, inputs?.today) || null;

/**
 * How much one download holds, in bytes as they pack: 10 for a cell, and more for one with long words (a character past
 * the twentieth packs to about half of what it takes). Under the 4.5 MB a Vercel function may answer with.
 */
const PART = 4_000_000;
const weighs = (r) => r.reduce((s, v) => s + 10 + (typeof v === "string" && v.length > 20 ? Buffer.byteLength(v) * 0.6 - 10 : 0), 0);
/** Rows of one list on a printed page. The file has every one. */
export const PRINT_ROWS = 500;
const MUCH = "This one looks through too much of your files to put every row in one file. Filter it, then try again.";

// ── a built list ──
/** Two columns of one name (a customer's last order, the day and the dollars) say which is which, and a number in a unit of their own says it in its heading, so the cell stays a number. */
const apart = (columns) => columns.map((c) => ((c.unit && columns.some((x) => x !== c && x.label === c.label)) || (c.type === "number" && ownUnit(c.unit, c.label)) ? { ...c, label: `${c.label} (${c.unit})` } : c));
/** What a list shows, without how often it is looked at: on a page or a file, that is today's. */
const shows = (said) => cap(String(said ?? "").replace(/^Every (morning|(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day): /, ""));
/** In a file nobody reads a line over the table, so a figure their AI made up says what it is in its own heading; paper has it over the table. */
const madeUp = (label, p, worked = [], screen = null) => { const w = worked.find((x) => x.name === p); return w ? { label: `${calledBy([w], p, label)} (${w.says})`, screen: screen ?? calledBy([w], p, label) } : { label, ...(screen ? { screen } : {}) }; };
const figureSaid = (label, worked = []) => { const w = worked.find((x) => !x.name && x.words === bare(label).replace(/^“|”$/g, "")); return w ? `${label} (${w.says})` : label; };
/** A grid as plain rows: each group (and the one under it) on a line of its own, then its figures. */
function gridOf(b, worked) {
  const by = b.by.map((g) => ({ label: `${cap(g.called ?? propSaid(g.property))}${g.bucket ? ` (by ${g.bucket})` : ""}`, type: g.bucket === "month" ? "month" : g.bucket === "week" ? "date" : "text", unit: null }));
  const figure = (m, label) => ({ ...madeUp(label, m.property, worked), type: "number", unit: m.unit });
  const measures = b.across ? [...b.across.map((c) => figure(b.measures[0], groupName(c, b.column))), figure(b.measures[0], "Total")] : b.measures.map((m) => figure(m, cap(measureSaid(m).replace(/^the /, ""))));
  // a period is kept as its own day, so it sorts; one still going, or no value, is said in words
  const at = (g, i) => (g.at != null && !g.rest && !g.so_far && by[i].type !== "text" ? g.at : groupName(g, b.by[i]));
  const cells = (x) => (b.across ? [...x.values, x.total] : x.values), two = b.by.length > 1;
  const rows = b.groups.flatMap((g) => (!two ? [[at(g, 0), ...cells(g)]] : g.under?.length ? g.under.map((u) => [at(g, 0), at(u, 1), ...cells(u)]) : [[at(g, 0), null, ...cells(g)]]));
  return { columns: [...by, ...measures], rows, names: by.length, foot: ["Total", ...(two ? [null] : []), ...cells(b.all)] };
}

/** A tool's table as a file has it. title: the heading for each thing's own name, when no column says it already. kind: what
 *  a row is, so paper can head a column as its screen does (paperOf) while the file keeps the field's own name. */
function tableOf(b, title, kind, worked) {
  const named = title && !b.columns.some((_, i) => b.rows.every((x) => x.values[i] === x.title));
  return { columns: apart([...(named ? [{ label: title, type: "text", unit: null }] : []), ...b.columns.map((c) => ({ ...madeUp(cap(propSaid(c.property)), c.property, worked, wordFor(kind, c.property)), type: c.type, unit: c.unit }))]),
    rows: b.rows.map((x) => (named ? [x.title, ...x.values] : x.values)) };
}

/** A list that is a tool on the map: its figures, and every row of its tables and grids under the filters on. */
function fromTool(tool, ont, filter, said) {
  const has = new Set(tool.filters ?? []), on = Object.fromEntries(Object.entries(filter).filter(([k]) => has.has(k)));
  // a board or a calendar with no table beside it comes out as rows: each card, the column or the day it stands on, and what it shows
  const cards = tool.blocks.some((b) => b.block === "table" || b.block === "pivot") ? null : tool.blocks.find((b) => b.block === "board" || b.block === "calendar"), stands = cards?.by ?? cards?.date;
  const whole = cards ? { ...tool, blocks: [...tool.blocks, { id: "cards", block: "table", show: [...new Set([stands, ...cards.show])], sort: cards.sort?.length ? cards.sort : [{ by: stands, dir: "asc" }], limit: 1 }] } : tool;
  let r;
  try { r = runTool(whole, ont, { filter: on, whole: true }); } catch (err) { if (err instanceof TooMuch) return { say: MUCH }; throw err; }
  // what a grid counts, as its screen heads it; and only the filters that are on are said
  const grids = r.blocks.filter((b) => b.block === "pivot").map((b) => `${pivotName(b)}.`), can = (say) => `, filtered by ${(tool.filters ?? []).map(say).join(", ")}`;
  return { name: tool.name, said: [shows(String(said ?? "").replace(can((p) => calledIn(tool, p)), "").replace(can(propSaid), "")), ...grids].join(" "), asOf: ont.asOf, filtered: Object.entries(on).map(([k, v]) => `${calledIn(tool, k)}: ${v}`),
    figures: r.blocks.filter((b) => b.block === "figures").flatMap((b) => b.figures),
    tables: r.blocks.filter((b) => b.block === "table" || b.block === "pivot").map((b) => (b.block === "pivot" ? gridOf(b, r.worked)
      : tableOf(b, cards ? cap(ont.kinds[tool.of].name) : null, tool.of, r.worked))), ...(r.worked ? { worked: r.worked } : {}) };
}

/** A measure, a query or a reading: each figure in a column of its own in the file; on paper, as its screen says it. */
function fromRows(name, r, said, asOf) {
  const lines = (x) => [...new Set((x.lines ?? []).filter((l) => typeof l === "number"))].sort((a, b) => a - b).join(", ") + (x.more ? ` and ${n(x.more)} more` : "");
  const who = { label: "Who", type: "text", unit: null }, says = { label: "Today", type: "text", unit: null }, from = { label: "Lines of the file", type: "text", unit: null };
  return { name, said: shows(said), asOf, filtered: [], figures: [],
    tables: [{ columns: [who, ...r.columns, says, from], rows: r.rows.map((x) => [x.who, ...x.cells, x.says, lines(x)]) }],
    paper: [{ columns: [who, says], rows: r.rows.map((x) => [x.who, x.says]) }] };
}

/** What its screen says over the list goes out with it: that this is the version before its last change, that its name is their AI's, and the names on their invoices nobody has said for sure. */
const noted = (out, recalled, own, ...more) => { const notes = [recalled, own && aiSaid(own) ? `“${own.name}” is your AI's name for it.` : "", ...more.flat()].filter(Boolean); return notes.length && !out.say ? { ...out, notes, ...(own && aiSaid(own) && out.name === own.name ? { name: quoted(own) } : {}) } : out; };
/** The names on their invoices nobody has said for sure that its rows rest on (lib/line_names.js). */
const rests = (ont, spec) => (ont ? [lateSaid(ont, spec, daySaid), ...doubtNotes(ont, readsIn(spec)).map((x) => x.text)] : []);

export function listOut(inputs, { tool: name, filter = {} }, { seat, ont = null }) {
  const asOf = lastDay(inputs), kept = namedLists(inputs?.own).find((o) => same(o.name, name));
  if (!seat.full) {
    const l = kept && asOf ? listFor(kept, inputs, asOf, { ont, seat, max: Infinity, whole: true }) : null;
    if (!l) return null;
    if (l.result.needs) return { name: l.name, say: staffNeed(l.result.needs) };
    return noted(l.tool ? fromTool({ ...l.tool, name: l.name }, ont, filter, l.said) : fromRows(l.name, l.result, l.said, asOf), l.recalled, kept, rests(ont, { ...kept, tool: l.tool }));
  }
  const now = kept ? asOf && workingOf(kept, inputs, asOf) : null;
  if (!now) return kept ? { name: kept.name, say: asOf ? HELD : needSaid("invoices with a date on each") } : null;
  const o = { ...now, name: kept.name }, said = ownSaid(o, mapShape(inputs.setup)), tool = toolOf(o, inputs);
  const r = ownResult(o, inputs, asOf, tool ? { max: 1 } : { max: Infinity, whole: true });
  if (r.needs) return { name: o.name, say: needSaid(r.needs) };
  return noted(tool ? fromTool({ ...tool, name: o.name }, mapOf(inputs, asOf), filter, said) : fromRows(o.name, r, said, asOf), kept && now !== kept ? RECALLED : null, o, rests(mapOf(inputs, asOf), { ...o, tool }));
}

// ── every one of a kind ──
/** What each kind's figures rest on: the days somebody ordered, what came back, what is sold. */
export const ON_KIND = { customer: { orders: true, back: true }, order: { orders: true }, return: { back: true }, item: { sold: true }, order_line: { sold: true } };
export function kindOut(ont, kind, { sheet = null } = {}) {
  const def = ont.kinds[kind], pf = ont.propertiesOf(kind);
  if (ont.hides?.(kind)) return null;
  const column = (p) => ({ property: p, label: cap(propSaid(p)), type: pf[p].type, unit: pf[p].unit === "count" ? "count" : pf[p].unit ?? null });
  const view = sheet ? sheetRows(ont, kind, sheet.blank) : null;
  const props = view ? [...new Set([view.name, ...view.cols, ...view.sets])] : Object.keys(pf);
  const columns = props.filter((p) => !ont.hides?.(kind, p)).map(column), things = view ? view.shown : everyOf(ont, kind).rows;
  const on = ON_KIND[kind] ? doubtNotes(ont, ON_KIND[kind]).map((x) => x.text) : [];
  return { ...(on.length ? { notes: on } : {}), name: view ? `${def.plural} to fill in` : def.plural, said: cap(def.means), asOf: ont.asOf, filtered: view && sheet.blank ? [`no ${propSaid(sheet.blank)}`] : [], figures: [],
    tables: [{ columns: apart(columns), rows: things.map((x) => columns.map((c) => inBox(x, c.property) ?? null)) }] };
}

// ── the file ──
const tidy = (s) => String(s ?? "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim();

/** Every table cut so no piece is past what one download holds, then the pieces put into as few files as hold them. */
function filesIn(tables) {
  const files = [[]];
  let room = PART;
  for (const t of tables) {
    let at = 0;
    do {
      let to = at;
      for (let w; to < t.rows.length && ((w = weighs(t.rows[to])) <= room || (to === at && !files.at(-1).length)); to++) room -= w;
      // no room for even one of its rows beside what is there: it starts the next file
      if (to === at && at < t.rows.length) { files.push([]); room = PART; continue; }
      files.at(-1).push({ ...t, rows: t.rows.slice(at, to) });
      at = to;
      if (at < t.rows.length) { files.push([]); room = PART; }
    } while (at < t.rows.length);
  }
  return files;
}

/** The words only their AI wrote, in quotes in every cell as they are on every screen (lib/ai_gate.js). */
function quotedIn(out, words) {
  const known = new Map(), q = (v) => { if (typeof v !== "string") return v; if (!known.has(v)) known.set(v, said(v, words)); return known.get(v); };
  return { ...out, name: q(out.name), said: q(out.said), filtered: out.filtered?.map(q), notes: out.notes?.map(q), figures: out.figures?.map((f) => ({ ...f, label: q(f.label) })),
    tables: out.tables.map((t) => ({ ...t, ...(t.name ? { name: q(t.name) } : {}), columns: t.columns.map((c) => ({ ...c, label: q(c.label) })), rows: t.rows.map((r) => r.map(q)) })) };
}

export function fileOf(given, { business = "", part = 1, words = [] } = {}) {
  const out = quotedIn(given, words);
  const tables = out.tables.map((t) => ({ ...t, name: t.name ?? out.name })), files = filesIn(tables), here = files[part - 1];
  if (!here) return { say: "There is no more of it to download." };
  const text = { type: "text", unit: null };
  const about = [["Business", business], ["What this is", out.name], ["What it shows", out.said], ...(out.filtered?.length ? [["Only", out.filtered.join("; ")]] : []),
    ["Rows", n(tables.reduce((s, t) => s + t.rows.length, 0)) + (files.length > 1 ? `, in ${files.length} files. This is file ${part}` : "")],
    ...(out.figures ?? []).map((f) => [inQuotes(figureSaid(f.label, out.worked)), printed(f.value, { type: "number", unit: f.unit }) || "None"]),
    ...(out.asOf ? [["The files' last day", daySaid(out.asOf)]] : []), ...(out.notes ?? []).map((x) => ["Note", x])].filter(([, v]) => v);
  return { name: `${tidy([business, [out.name, ...(out.filtered ?? [])].join(", "), out.asOf].filter(Boolean).join(" ").replace(/[“”]/g, "")).slice(0, 140).replace(/[\ud800-\udbff]$/, "")}${files.length > 1 ? `, part ${part} of ${files.length}` : ""}.xlsx`, parts: files.length,
    bytes: xlsxBytes([...here, { name: "About this file", columns: [{ label: "About this file", ...text }, { label: "", ...text }], rows: about }]) };
}

// ── the page that prints ──
/** Columns that fit across a sheet turned on its side. */
const ACROSS = 9;
/** A table wider than the sheet as several, one under another, each starting with what names its rows. */
function sheets(t) {
  const names = t.names ?? 1, each = ACROSS - names;
  if (t.columns.length <= ACROSS) return [t];
  const pieces = Math.ceil((t.columns.length - names) / each);
  return Array.from({ length: pieces }, (_, i) => {
    const pick = (r) => [...r.slice(0, names), ...r.slice(names + i * each, names + (i + 1) * each)];
    // how many rows there are in all is said once, under the last
    return { ...t, ...(i < pieces - 1 ? { total: t.rows.length } : {}), columns: pick(t.columns), rows: t.rows.map(pick), ...(t.foot ? { foot: pick(t.foot) } : {}) };
  });
}

export function paperOf(outs, { title, business = "", asOf = null, notes = [], rows: most = PRINT_ROWS, alone = false }) {
  const cut = [], blocks = outs.map((o) => {
    const name = alone ? "" : o.name;
    if (o.say) return { block: "list", name, said: o.say, figures: [], tables: [] };
    const tables = (o.paper ?? o.tables).map((t) => ({ ...t, columns: t.columns.map(({ screen, ...c }) => ({ ...c, label: screen ?? c.label })), total: t.rows.length, rows: t.rows.slice(0, most), ...(t.foot && t.rows.length > most ? { foot: [`Total of all ${n(t.rows.length)}`, ...t.foot.slice(1)] } : {}) }));
    if (tables.some((t) => t.total > most)) cut.push(o.name);
    return { block: "list", name, said: [o.said, ...(o.filtered.length ? [`Only ${o.filtered.join("; ")}.`] : []), workedSaid(o.worked), ...(o.notes ?? [])].filter(Boolean).join(" "), figures: o.figures, tables: tables.flatMap(sheets) };
  });
  const short = cut.length ? [`${alone ? "It has" : `${cut.join(", ")}: there are`} more rows than print here. The spreadsheet has every one.`] : ["Every row is on it."];
  return { document: title, title, number: null, business, as_of: asOf, thing: null, blocks, wide: blocks.some((b) => b.tables.some((t) => t.columns.length > 7)),
    notes: [...(business ? [] : ["Your business's name isn't on file, so the top of the page has no name on it."]), ...short, ...notes] };
}

// ── the buttons ──
const DOWNLOAD = (params) => `<button type="button" class="ws-btn" data-download="${esc(businessHref({ ...params, file: 1 }).replace(/^#business\?/, ""))}">Download as a spreadsheet</button>`;
export const outRow = (params, { print = false, before = "", row = true } = {}) => {
  const both = `${before}${DOWNLOAD(params)}${print ? `<a class="ws-btn" href="${esc(businessHref({ ...params, print: 1 }))}">Print</a>` : ""}<span class="ow-note" role="status" aria-live="polite" data-download-said></span>`;
  return row ? `<p class="ob-docs">${both}</p>` : both;
};
/** A list's address with the filters on it, as its buttons carry it. */
export const listAt = (name, filter = {}) => ({ tool: name, ...Object.fromEntries(Object.entries(filter).map(([k, v]) => [`f.${k}`, v])) });
