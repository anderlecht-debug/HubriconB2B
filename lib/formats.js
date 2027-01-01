/**
 * Any file a business's system exports, as the plain rows every importer here already reads (docs/build/ONTOLOGY.md,
 * "Any export, whatever its format"). The importers read comma-separated text. This turns the other ways systems save
 * the same rows into that text, so each importer is written once and none knows what a workbook is:
 *
 *   Excel        .xlsx and .xlsm, dates as the days they are, a sheet a month read as one, a hidden sheet left alone
 *   JSON         a list of records however deep it sits, an invoice's own lines each made a row with the invoice's facts
 *   XML          the same, and Excel's older XML workbook; a web page saved with an .xls name (many systems do this)
 *   text         as it came, in whichever alphabet it was saved in (UTF-8, UTF-16, Windows)
 *   a .zip       with one file in it
 *
 * What it is comes from the bytes, never from the name. The line of a row stays the line of the sheet, so a figure can
 * still name the line it rests on; a record's line is its place in the list, counted from 2 (line 1 names the columns).
 * It runs in the owner's browser or in Node, with no package: nothing is sent anywhere to be converted.
 *
 *   readFile(bytes) -> { text, notes, format }   or { ask }, one sentence on what to send instead
 *   readFile(bytes, { apart: true }) -> { sheets: [{ name, text }], notes, format }   each sheet by itself, a percent as shown;
 *                                          clocks: true (or "gaps", which keeps an empty column and an empty tab too, lib/pile.js), for a reader that says to the owner what their own eyes saw: the time of day a cell
 *                                          shows beside its day, a line break in a cell (as U+2028), and `marks` on a sheet that has any:
 *                                          { hidden, struck, colored: [line], hidden_cols: [column], struck_cells, unworked, money_cells: [[line, column]],
 *                                          boxes: [{ line, to, col }] a figure in one box over several lines, hidden_sheets: [{ name, lines }] }
 */
import { parseCents, parseDate } from "./bank.js";
import { COLUMN_NAMES, norm } from "./importer.js";

/** The most a file may unpack to: a workbook that grows past this is refused, never opened. */
export const MAX_UNPACKED = 150_000_000;
const MAX_DEPTH = 60;

/** A sentence for the owner, thrown from anywhere below and handed back as the ask. */
class Ask extends Error {}
const ASK = {
  empty: "This file is empty.",
  damaged: "This file is damaged or only half downloaded. Export it again and send the new one.",
  old: "This is the older kind of Excel file (.xls). Open it in Excel, choose File, then Save As, pick Excel Workbook (.xlsx), and send the new one.",
  locked: "This file has a password on it. Open it, take the password off, save it, and send that one.",
  pdf: "This is a PDF, which is a picture of the report and not its rows. Open the same report where you made it, export it to Excel or CSV instead of PDF, and send that.",
  numbers: "This is a Numbers file. Open it in Numbers, choose File, then Export To, then Excel, and send the file it makes.",
  ods: "This is an OpenDocument file. Open it, choose Save As, pick Excel (.xlsx), and send that one.",
  image: "This is a picture. Hubris needs the rows behind it: export the report to Excel or CSV and send that.",
  words: "This is a document, not a spreadsheet. Export the report to Excel or CSV and send that.",
  big: "This file is larger than I take in one go. Send it as two files, each covering part of the dates.",
  many: "This .zip holds more than one file. Open it, and send the files inside it: you can choose them all together.",
  unknown: "I can't read this kind of file. Send it as Excel, CSV, JSON or XML.",
  norows: "I found no rows in this file.",
};

// ----------------------------------------------------------------- out: the text --
const cellOf = (v, breaks = " ") => {
  const said = String(v ?? ""), s = (/[\r\n]/.test(said) ? said.replace(/\s*[\r\n]+\s*/g, breaks) : said).trim();
  return /[",;\t|]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/**
 * Rows of cells as comma-separated text, one line a row (a line break inside a cell is a space), every row as wide. A
 * column with nothing in it from top to bottom is not written: one stray cell far out would make every line that long.
 */
function csvOf(rows, { breaks = " ", cols = usedCols(rows) } = {}) {
  return `${rows.map((r) => (r?.some((c) => String(c ?? "").trim()) ? cols.map((i) => cellOf(r[i], breaks)).join(",") : "")).join("\n")}\n`;
}
function usedCols(rows) { const used = new Set(); for (const r of rows) r?.forEach((c, i) => { if (String(c ?? "").trim()) used.add(i); }); return [...used].sort((a, b) => a - b); }

// ------------------------------------------------------------------------- text --
function decode(bytes) {
  const [a, b] = bytes;
  if (a === 0xff && b === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (a === 0xfe && b === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  // two-byte text saved without its mark: every other byte of plain English is a zero
  const head = bytes.subarray(0, 400);
  let even = 0, odd = 0;
  head.forEach((x, i) => { if (x === 0) i % 2 ? odd++ : even++; });
  if (odd > head.length * 0.3 && !even) return new TextDecoder("utf-16le").decode(bytes);
  if (even > head.length * 0.3 && !odd) return new TextDecoder("utf-16be").decode(bytes);
  if (even + odd) throw new Ask(ASK.unknown);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); }
}

// -------------------------------------------------------------------------- zip --
async function inflate(bytes, room) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > room) { reader.cancel().catch(() => {}); throw new Ask(ASK.big); }
      parts.push(value);
    }
  } catch (err) { throw err instanceof Ask ? err : new Ask(ASK.damaged); }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** A zip's files by name, each unpacked only when asked for, all of them together under MAX_UNPACKED. */
function unzip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Ask(ASK.damaged);
  const files = new Map();
  let room = MAX_UNPACKED;
  try {
    let at = v.getUint32(end + 16, true);
    for (let i = v.getUint16(end + 10, true); i > 0; i--) {
      if (v.getUint32(at, true) !== 0x02014b50) throw new Ask(ASK.damaged);
      const nameLen = v.getUint16(at + 28, true);
      const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen)).replace(/\\/g, "/");
      files.set(name, { locked: v.getUint16(at + 8, true) & 1, method: v.getUint16(at + 10, true), packed: v.getUint32(at + 20, true), at: v.getUint32(at + 42, true) });
      at += 46 + nameLen + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
  } catch { throw new Ask(ASK.damaged); }
  return {
    names: [...files.keys()],
    async read(name) {
      const f = files.get(name);
      if (!f) return null;
      if (f.locked) throw new Ask(ASK.locked);
      if (f.at + 30 > bytes.length) throw new Ask(ASK.damaged);
      const from = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true);
      const raw = bytes.subarray(from, from + f.packed);
      if (f.method !== 0 && f.method !== 8) throw new Ask(ASK.unknown);
      const out = f.method === 0 ? raw : await inflate(raw, room);
      room -= out.length;
      if (room < 0) throw new Ask(ASK.big);
      return out;
    },
  };
}

// -------------------------------------------------------------------------- xml --
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", lsquo: "\u2018", rsquo: "\u2019", ldquo: "\u201c", rdquo: "\u201d", ndash: "\u2013", mdash: "\u2014", hellip: "\u2026", bull: "\u2022", trade: "\u2122", euro: "\u20ac" };
// and the names a web page has for the letters and signs from 160 to 255, in their order
("nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest "
  + "Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig "
  + "agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml")
  .split(" ").forEach((name, i) => { NAMED[name] = i ? String.fromCharCode(160 + i) : " "; });
/** Entities a file names by number or by a name every web page knows. One a file defines for itself is left as it is. */
const plain = (s) => (s.includes("&") ? s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, d, h, n) => {
  if (n) return (Object.hasOwn(NAMED, n) ? NAMED[n] : null) ?? (Object.hasOwn(NAMED, n.toLowerCase()) ? NAMED[n.toLowerCase()] : all);
  const code = d ? Number(d) : parseInt(h, 16);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
}) : s);
const attrsOf = (s) => {
  const out = {};
  for (const [, k, a, b] of s.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[k.replace(/^.*:/, "")] = plain(a ?? b);
  return out;
};

/** An XML text as a tree: { name, attrs, kids, text }. No outside file is ever fetched and no entity it defines is used. */
function xmlTree(text) {
  const root = { name: "", attrs: {}, kids: [], text: "" }, stack = [root];
  const rx = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE(?:[^>[]|\[[\s\S]*?\])*>|<\/([^\s>]+)\s*>|<([^\s/>!?]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let at = 0;
  for (let m; (m = rx.exec(text)); at = rx.lastIndex) {
    if (m.index !== at) throw new Ask(ASK.damaged);
    const top = stack[stack.length - 1];
    if (m[1] != null) top.text += m[1];
    else if (m[6] != null) top.text += plain(m[6]);
    else if (m[2]) { if (stack.length < 2 || top.name !== m[2].replace(/^.*:/, "")) throw new Ask(ASK.damaged); stack.pop(); }
    else if (m[3]) {
      const el = { name: m[3].replace(/^.*:/, ""), attrs: attrsOf(m[4]), kids: [], text: "" };
      top.kids.push(el);
      if (!m[5]) { stack.push(el); if (stack.length > MAX_DEPTH) throw new Ask(ASK.unknown); }
    }
  }
  if (at !== text.length || stack.length !== 1) throw new Ask(ASK.damaged);
  return root;
}

/** The tree as the objects JSON would have held: what repeats anywhere under one kind of parent is a list everywhere. */
function objectsOf(root) {
  const lists = new Set();
  const look = (el, path) => {
    const seen = new Set();
    for (const k of el.kids) { const p = `${path}/${k.name}`; if (seen.has(k.name)) lists.add(p); seen.add(k.name); look(k, p); }
  };
  look(root, "");
  const make = (el, path) => {
    const said = el.text.trim();
    if (!el.kids.length && !Object.keys(el.attrs).length) return said;
    const out = { ...el.attrs };
    if (said && !el.kids.length) out[SELF] = said;
    for (const k of el.kids) {
      const p = `${path}/${k.name}`, v = make(k, p);
      if (lists.has(p)) (Array.isArray(out[k.name]) ? out[k.name] : (out[k.name] = [])).push(v); else out[k.name] = v;
    }
    return out;
  };
  return make(root, "");
}
/** An element's own words, where it also carries attributes. */
const SELF = "#";

// ---------------------------------------------------------------------- records --
const isRec = (v) => v != null && typeof v === "object" && !Array.isArray(v);
const recList = (v) => Array.isArray(v) && v.length > 0 && v.filter(isRec).length >= v.length / 2;
/** Lists inside a record that are what it sold, and lists that are something else about it. */
const LINES = /line|item|detail|product|row|entr|part|good|position|article|service|labou?r/i;
const BESIDE = /pay|tax|address|contact|note|comment|histor|discount|attach|tag|ship|link|refund|return/i;
/** Lists of sales, and lists that look like them and are not. */
const SALES = /invoice|sale|transaction|receipt/i;
const NOT_YET = /quote|quotation|estimate|proposal|draft|void|template|purchase/i;
/** What only wraps an invoice's own facts and says nothing of its own ("header", "attributes"). */
const WRAP = /^(?:header|fields|attributes|properties|data|record|info|body|document|general|invoice)$|(?:details?|header|info|lines?|items?|rows?|entry)$/i;
const singular = (s) => s.replace(/ies$/i, "y").replace(/(?<=[^s])s$/i, "");
/** A name that says nothing without what it is a name of. */
const BARE = new Set(["name", "id", "no", "number", "num", "code", "value", "type", "title", "text", "key", "ref", "displayname", "fullname"]);
const words = (k) => String(k).replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_.\-]+/g, " ").replace(/\s+/g, " ").trim();

/** One record's own facts, nested ones included: [path, value]. Lists of records inside it are left to the caller. */
function factsOf(rec, path = [], out = []) {
  for (const [k, v] of Object.entries(rec)) {
    if (isRec(v)) { if (path.length < 6) factsOf(v, [...path, k], out); }
    else if (Array.isArray(v)) { if (v.length && !v.some((x) => x != null && typeof x === "object")) out.push([[...path, k], v.join(", ")]); }
    else out.push([[...path, k], v == null ? "" : typeof v === "number" ? numberSaid(v) : String(v)]);
  }
  return out;
}

/** Records kept under their own numbers ({ "1001": {...}, "1002": {...} }) as the list they are, each with its number. */
function byNumber(v) {
  const keys = isRec(v) ? Object.keys(v) : [];
  return keys.length > 0 && keys.every((k) => /\d/.test(k) && isRec(v[k])) ? keys.map((k) => ({ number: k, ...v[k] })) : null;
}
/** Every list of records inside a value, with where it sits and the record around it; it does not look inside a list. */
function listsIn(v, path = [], around = [], out = []) {
  const kept = byNumber(v);
  if (kept || recList(v)) out.push({ path, list: kept ?? v, around });
  else if (isRec(v) && path.length < 8) for (const [k, x] of Object.entries(v)) listsIn(x, [...path, k], [...around, v], out);
  return out;
}

const last = (path) => String(path[path.length - 1] ?? "");
/** The names a list's records use, to tell two lists of the same thing from two lists of different things. */
const fieldsOf = (list) => new Set(list.slice(0, 50).flatMap((r) => (isRec(r) ? Object.keys(r) : [])));
const alike = (a, b) => { const x = fieldsOf(a), y = fieldsOf(b), both = [...x].filter((k) => y.has(k)).length; return both / (x.size + y.size - both || 1); };

/**
 * The lists inside a list's records that hold what each sold (an invoice's lines): paths, the main one first and any
 * laid out like it after (an invoice's products and its services). beside: the others, by name, for the owner to be told.
 */
function linesIn(list) {
  const by = new Map();
  for (const rec of list.slice(0, 2000)) if (isRec(rec)) for (const l of listsIn(rec)) {
    const key = l.path.join("\u0000"), at = by.get(key) ?? by.set(key, { path: l.path, n: 0, list: l.list }).get(key);
    at.n += l.list.length;
  }
  const all = [...by.values()].filter((l) => !BESIDE.test(last(l.path)));
  all.sort((a, b) => LINES.test(last(b.path)) - LINES.test(last(a.path)) || b.n - a.n);
  const like = all.filter((l) => l === all[0] || (LINES.test(last(l.path)) && alike(all[0].list, l.list) >= 0.5));
  return { paths: like.map((l) => l.path), beside: all.filter((l) => !like.includes(l)).map((l) => last(l.path)) };
}
const at = (rec, path) => path.reduce((v, k) => (isRec(v) ? v[k] : undefined), rec);
/** A record's lines. One line written as a thing by itself, not as a list of one, is still a line. */
const linesOf = (rec, paths) => paths.flatMap((p) => { const v = at(rec, p); return Array.isArray(v) ? v.filter(isRec) : isRec(v) ? byNumber(v) ?? [v] : []; });

/** A customer's invoices, each with its own lines, as the invoices: the customer's facts on each, under the customer's name. */
function opened(c) {
  const mid = linesIn(c.list).paths[0];
  if (!mid || LINES.test(last(mid))) return c;
  const inner = c.list.flatMap((r) => linesOf(r, [mid])), under = linesIn(inner).paths[0];
  if (!under || !LINES.test(last(under))) return c;
  const kind = singular(last(c.path)) || "group";
  // a fact whose name says nothing alone, or that the invoice has under the same name, keeps the customer's name with it
  const both = (r, l) => {
    const own = Object.entries(r).filter(([, v]) => v == null || typeof v !== "object"), under = ([k]) => BARE.has(norm(k)) || k in l;
    return { ...l, ...Object.fromEntries(own.filter((f) => !under(f))), [kind]: Object.fromEntries(own.filter(under)) };
  };
  return { ...c, path: [...c.path, ...mid], list: c.list.flatMap((r) => linesOf(r, [mid]).map((l) => both(r, l))) };
}

/**
 * What a column is called: its own name, with what it belongs to where its own name says nothing alone, and with all it
 * sits inside where that is something else about the invoice (a payment's date is not the invoice's).
 */
function labelOf(path, inList) {
  const p = path.filter((k) => k !== SELF);
  const own = p[p.length - 1] ?? "value";
  if (!BARE.has(norm(own))) return p.filter((k, i) => i === p.length - 1 || !WRAP.test(words(k).replace(/ ref$/i, ""))).map(words).join(" ");
  // "Ref" is how some systems end the name of a thing they point to: CustomerRef.name is the customer's name
  const of = p.length > 1 ? words(p[p.length - 2]).replace(/ ref$/i, "") : inList;
  return of ? `${of} ${words(own)}` : words(own);
}
const SUMS = new Set([...COLUMN_NAMES.cents, ...COLUMN_NAMES.qty, ...COLUMN_NAMES.unitCents]);

/** Records as rows of cells: one row a record, or one a line where each record lists its lines. */
function tableOf(value) {
  if (Array.isArray(value) && value.length > 1 && value.every(Array.isArray)) return { rows: value.map((r) => r.map((c) => (c != null && typeof c === "object" ? "" : c))), notes: [] };
  const found = listsIn(value).map((l) => {
    const c = opened(l), { paths, beside } = linesIn(c.list);
    return { ...c, lines: paths.length ? paths : null, beside, n: paths.length ? c.list.reduce((s, r) => s + (linesOf(r, paths).length || 1), 0) : c.list.length };
  });
  if (!found.length) return null;
  // the list that is called sales, then the one with the most in it, and never quotes while there is another
  const fit = (c) => (c.path.some((k) => SALES.test(k)) ? 1 : 0) - (c.path.some((k) => NOT_YET.test(k)) ? 2 : 0);
  let best = found.reduce((a, b) => (fit(b) > fit(a) || (fit(b) === fit(a) && b.n > a.n) ? b : a));
  // the same list kept in parts (a branch's invoices, then another's) is one
  const parts = found.filter((c) => c === best || (last(c.path) === last(best.path) && c.path.length === best.path.length && alike(c.list, best.list) >= 0.5));
  const rest = [...new Set([...found.filter((c) => !parts.includes(c)).map((c) => last(c.path)), ...best.beside])].filter(Boolean).map((k) => words(k).toLowerCase());
  if (parts.length > 1) best = { ...best, list: parts.flatMap((c) => c.list), path: [last(best.path)], around: [] };
  // one invoice by itself, its lines the only list there is: the invoice around them is the record
  if (!best.lines && LINES.test(last(best.path))) {
    const depth = best.around.findLastIndex((r) => factsOf(r).some(([p]) => p.length === 1 && [...COLUMN_NAMES.when, ...COLUMN_NAMES.invoice].includes(norm(p[0]))));
    if (depth >= 0) best = { ...best, path: best.path.slice(0, depth), list: [best.around[depth]], lines: [best.path.slice(depth)] };
  }
  const kind = singular(words(best.path[best.path.length - 1] ?? ""));
  const lineName = best.lines ? singular(words(last(best.lines[0]))) : "";
  // cols: each fact's place, the line's own first, so where both have a "date" the line's keeps the name
  const cols = new Map(), rows = [];
  const put = (cells, facts, line) => { for (const [p, v] of facts) {
    const key = `${line ? "l" : "r"}\u0000${p.join("\u0000")}`;
    let c = cols.get(key);
    if (!c) cols.set(key, c = { path: p, line, i: cols.size });
    cells[c.i] = v;
  } };
  let left = 0;
  for (const rec of best.list) {
    if (!isRec(rec)) { left++; continue; }
    const each = best.lines ? linesOf(rec, best.lines) : [];
    // a line written as a thing by itself is on its row as the line, not again as the invoice's facts
    const facts = factsOf(rec).filter(([p]) => !best.lines?.some((l) => l.every((k, i) => p[i] === k)));
    if (!each.length) { const cells = []; put(cells, facts, false); rows.push(cells); continue; }
    for (const l of each) { const cells = []; put(cells, factsOf(l), true); put(cells, facts, false); rows.push(cells); }
  }
  const taken = new Set(), names = [];
  for (const c of [...cols.values()].sort((a, b) => b.line - a.line || a.i - b.i)) {
    let name;
    if (c.line) {
      name = labelOf(c.path, LINES.test(lineName) && ["name", "title", "code", "number", "no"].includes(norm(c.path[c.path.length - 1])) ? "item" : lineName);
    } else {
      name = labelOf(c.path, kind);
      // the invoice's own total is not the amount of each of its lines
      if (best.lines && SUMS.has(norm(name))) name = `document ${name}`;
    }
    if (taken.has(norm(name))) name = c.path.filter((k) => k !== SELF).map(words).join(" ");
    if (taken.has(norm(name)) && !c.line) name = `document ${name}`;
    for (let k = 2, base = name; taken.has(norm(name)); k++) name = `${base} ${k}`;
    taken.add(norm(name));
    names[c.i] = name;
  }
  const notes = [];
  if (left) notes.push(`${left} entr${left === 1 ? "y that names no fields was" : "ies that name no fields were"} left out.`);
  if (rest.length) notes.push(`I read ${last(best.path) ? `the list called ${words(last(best.path)).toLowerCase()}` : "the main list"} and left ${listed(rest)}. Send a list as its own file if I should read it too.`);
  return { rows: [names, ...rows], notes };
}

/** A number as a person would type it: no exponent, and none of the dust a machine leaves on a sum (0.30000000000000004). */
function numberSaid(n) {
  if (!Number.isFinite(n)) return "";
  if (Number.isSafeInteger(n)) return String(n);
  if (Number.isInteger(n)) return Math.abs(n) < 1e21 ? BigInt(n).toString() : String(n);
  const s = String(Number(n.toPrecision(15)));
  return /e/i.test(s) ? n.toFixed(10).replace(/\.?0+$/, "") : s;
}

// ----------------------------------------------------------------------- sheets --
const wide = (s) => { let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const COLS_MAX = 16384;

/** Whether a cell's format shows a day (a time of day alone is not one). */
function showsDay(id, code) {
  if (code == null) return (id >= 14 && id <= 17) || id === 22 || (id >= 27 && id <= 36) || (id >= 50 && id <= 58);
  const f = code.replace(/"[^"]*"|\\.|\[[^\]]*\]|_.|\*./g, "");
  return /[dy]/i.test(f) || /mmm/i.test(f);
}
/** A day as Excel counts it, from the last days of 1899 (or 1904, on an old Mac's workbook). */
function dayFrom(serial, from1904) {
  const d = Math.floor(serial) + (from1904 ? 1462 : 0);
  if (d < 61 || d > 110000) return null;   // before March 1900 the count itself is wrong by a day
  return new Date(Date.UTC(1899, 11, 30) + d * 86400000).toISOString().slice(0, 10);
}

const NUMBERS = new Set([...COLUMN_NAMES.invoice, ...COLUMN_NAMES.whoNo, ...COLUMN_NAMES.code]);
/**
 * A cell drawn down over several lines says the same of each. A figure is said once, since a sum over three lines is not
 * each line's: a number goes down only under a heading that says it numbers something (an invoice, a customer).
 */
function spread(rows, c, from, to, marks = null) {
  const v = rows[from]?.[c];
  if (v == null || v === "") return;
  if (parseCents(v) != null || /[$\u20ac\u00a3]/.test(v)) { if (!rows.slice(0, from).some((r) => NUMBERS.has(norm(r?.[c])))) { if (to > from) marks?.boxes.push({ r: from, to, c }); return; } }
  for (let r = from + 1; r <= to; r++) if (rows[r] && !rows[r][c]) rows[r][c] = v;
}

/** What a sheet shows an eye and its values don't say, gathered by row and column from 0 while it is read. */
const newMarks = () => ({ hidden: new Set(), cols: new Set(), struck: new Map(), colored: new Set(), unworked: [], money: [], boxes: [] });
/** Whether a number's format shows it as money: a currency's own sign or letters in it. [$-409] is a place, and no currency. */
const showsMoney = (id, code) => (code == null ? [5, 6, 7, 8, 42, 44].includes(id) : /\[\$[^\]-]/.test(code) || /\p{Sc}|\b(?:usd|cad|aud|nzd|eur|gbp|chf|sek|nok|dkk|pln|czk|mxn|brl|inr|jpy|cny|zar|kr)\b/iu.test(code.replace(/\[[^\]]*\]/g, " ")));
const strike = (marks, r, c) => (marks.struck.get(r) ?? marks.struck.set(r, new Set()).get(r)).add(c);
/** The same by line, and by the columns the text has: what is empty from top to bottom isn't written. Nothing to say: undefined. */
function marksOf(m, rows, cols) {
  if (!m) return undefined;
  const at = new Map(cols.map((c, i) => [c, i])), has = (r) => rows[r]?.some((c) => String(c ?? "").trim()), full = (r) => rows[r].reduce((n, c) => n + (String(c ?? "").trim() ? 1 : 0), 0);
  // a line is struck through where its first box is, or half of its boxes are; fewer, and each struck box says so by itself
  const all = [...m.struck].filter(([r, cs]) => has(r) && (cs.size * 2 >= full(r) || cs.has(rows[r].findIndex((c) => String(c ?? "").trim())))).map(([r]) => r), lines = (rs) => [...rs].filter(has).map((r) => r + 1).sort((a, b) => a - b);
  const out = { hidden: lines(m.hidden), struck: lines(all), colored: lines(m.colored), hidden_cols: [...m.cols].filter((c) => at.has(c)).map((c) => at.get(c)),
    struck_cells: [...m.struck].filter(([r]) => has(r) && !all.includes(r)).flatMap(([r, cs]) => [...cs].map((c) => [r + 1, at.get(c)])), unworked: m.unworked.map(([r, c]) => [r + 1, at.get(c)]), money_cells: m.money.filter(([r, c]) => at.has(c) && has(r)).map(([r, c]) => [r + 1, at.get(c)]), boxes: m.boxes.filter((b) => at.has(b.c)).map((b) => ({ line: b.r + 1, to: b.to + 1, col: at.get(b.c) })) };
  const some = Object.fromEntries(Object.entries(out).filter(([, xs]) => xs.length)); return Object.keys(some).length ? some : undefined;
}

async function workbookSheets(zip, { percents = false, clocks = false } = {}) {
  const xml = async (name) => { const b = await zip.read(name); return b ? new TextDecoder().decode(b) : null; };
  const find = (s, tag) => [...s.matchAll(new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*?)/?>`, "g"))].map(([, a]) => attrsOf(a));
  const home = zip.names.find((n) => /(^|\/)workbook\.xml$/i.test(n));
  const dir = home.replace(/[^/]*$/, ""), book = await xml(home);
  const rels = new Map(find((await xml(`${dir}_rels/${home.slice(dir.length)}.rels`)) ?? "", "Relationship").map((r) => [r.Id, r.Target]));
  const target = (t) => (t.startsWith("/") ? t.slice(1) : `${dir}${t}`.replace(/[^/]+\/\.\.\//g, ""));
  const from1904 = /^(1|true)$/i.test(find(book, "workbookPr")[0]?.date1904 ?? "");

  const pieces = (s) => [...s.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, "").matchAll(/<(?:\w+:)?t\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?t>)/g)].map(([, t]) => plain(t ?? "")).join("")
    // the format writes a character it has no place for by its number: _x000D_ is a return, _x005F_ the mark itself
    .replace(/_x([0-9a-f]{4})_/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  const shared = [...((await xml(`${dir}sharedStrings.xml`)) ?? "").matchAll(/<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g)].map(([, s]) => pieces(s ?? "")), OUT = /<(?:\w+:)?strike\b(?![^>]*val="(?:0|false)")/;
  const sharedStruck = clocks ? [...((await xml(`${dir}sharedStrings.xml`)) ?? "").matchAll(/<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g)].map(([, s]) => OUT.test(s ?? "")) : [];

  const looks = (await xml(`${dir}styles.xml`)) ?? "";
  const each = (block, tag) => [...(looks.match(new RegExp(`<(?:\\w+:)?${block}\\b[\\s\\S]*?</(?:\\w+:)?${block}>`))?.[0] ?? "").matchAll(new RegExp(`<(?:\\w+:)?${tag}\\b[^>]*?(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${tag}>)`, "g"))].map(([, s]) => s ?? "");
  const fonts = clocks ? each("fonts", "font").map((s) => OUT.test(s)) : [], fills = clocks ? each("fills", "fill").map((s) => /patternType="(?!none|gray125)/.test(s) && !/<(?:\w+:)?fgColor\b[^>]*(?:rgb="(?:FF|00)?FFFFFF"|theme="0"(?![^>]*tint))/i.test(s) && !/^\s*<(?:\w+:)?patternFill[^>]*\/>\s*$/.test(s)) : [];
  const codes = new Map(find(looks, "numFmt").map((f) => [Number(f.numFmtId), f.formatCode ?? ""]));
  const formats = find(looks.match(/<(?:\w+:)?cellXfs\b[\s\S]*?<\/(?:\w+:)?cellXfs>/)?.[0] ?? "", "xf").map((x) => {
    const id = Number(x.numFmtId ?? 0), code = codes.get(id);
    // a number shown as a code: its leading zeros, and the letters its format writes before it ("INV-"00000)
    const [, lead = "", zeros = ""] = String(code ?? "").match(/^((?:"[^"]*"|\\.|[-/#] ?)*)(0+)$/) ?? [];
    const before = lead.replace(/"([^"]*)"|\\(.)/g, "$1$2");
    return { struck: fonts[Number(x.fontId ?? 0)] ?? false, colored: fills[Number(x.fillId ?? 0)] ?? false, day: showsDay(id, code), money: showsMoney(id, code), clock: id === 22 || /h/i.test(String(code ?? "").replace(/"[^"]*"|\\.|\[\$[^\]]*\]/g, "")), percent: id === 9 || id === 10 || /%/.test(String(code ?? "").replace(/"[^"]*"|\\./g, "")), zeros: zeros.length > 1 ? zeros.length : 0, before: /[a-z]/i.test(before) && (zeros.length > 1 || /[-/#]$/.test(before)) ? before : "" };
  });

  // a cell as nearly every system writes it: where it is, its format, its kind, and one value
  const CELL = /^ r="([A-Z]+)\d+"(?: s="(\d+)")?(?: t="(\w+)")? ?$/, days = new Map();
  const day = (x) => { if (!days.has(x)) days.set(x, dayFrom(x, from1904)); return days.get(x); };
  let since = performance.now();
  const sheets = [];
  for (const s of find(book, "sheet")) {
    const body = rels.has(s.id) ? await xml(target(rels.get(s.id))) : null;
    if (!body || !/<(?:\w+:)?sheetData\b/.test(body)) continue;   // a chart on a sheet of its own
    const rows = [], marks = clocks ? newMarks() : null;
    if (marks) for (const x of find(body.slice(0, body.search(/<(?:\w+:)?sheetData\b/)), "col")) if (/^(1|true)$/i.test(x.hidden ?? "") || x.width === "0") for (let c = Number(x.min) - 1; c < Math.min(Number(x.max), COLS_MAX) && c >= 0; c++) marks.cols.add(c);
    let r = -1;
    for (const [, ra, rb] of body.matchAll(/<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
      const n = Number(attrsOf(ra).r);
      r = n > 0 && n <= 1048576 ? n - 1 : r + 1;
      // a long sheet is read a moment at a time, so the page it is read in goes on answering
      if (performance.now() - since > 40) { await new Promise((done) => { setTimeout(done); }); since = performance.now(); }
      if (!rb) continue;
      if (marks && /\bhidden="(1|true)"|\bht="0"/.test(ra)) marks.hidden.add(r);
      const cells = [];
      let c = -1;
      for (const [, ca, cb] of rb.matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const usual = CELL.exec(ca), a = usual ? { s: usual[2], t: usual[3] } : attrsOf(ca), col = usual ? usual[1] : (a.r ?? "").match(/^[A-Z]+/)?.[0];
        c = col ? wide(col) : c + 1;
        if (!cb || c >= COLS_MAX) continue;
        // a formula that failed, or was never worked out, says so: left blank it would read as "same as the line above"
        const only = cb.startsWith("<v>") && cb.indexOf("<", 3) === cb.length - 4;
        const never = !only && /<(?:\w+:)?f\b/.test(cb) && !/<(?:\w+:)?v\b/.test(cb);
        const v = plain(only ? cb.slice(3, -4) : cb.match(/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/)?.[1] ?? "");
        const look = formats[Number(a.s ?? 0)];
        let out;
        if (marks) { if (look?.struck || (a.t === "s" ? sharedStruck[Number(v)] : a.t === "inlineStr" && OUT.test(cb))) strike(marks, r, c); if (look?.colored) marks.colored.add(r); if (never) marks.unworked.push([r, c]); }
        if (never) out = "#N/A";
        else if (a.t === "s") out = shared[Number(v)] ?? "";
        else if (a.t === "inlineStr") out = pieces(cb);
        else if (a.t === "e") out = v || "#N/A";
        else if (a.t === "b") out = v === "1" ? "TRUE" : "FALSE";
        else if (a.t === "str" || a.t === "d" || v === "" || !Number.isFinite(Number(v))) out = v;
        else {
          const x = Number(v); if (look?.money) marks?.money.push([r, c]);
          out = (look?.day && day(x)) || numberSaid(x);
          // the time a cell shows beside its day, to the minute, for a reader that asked for it
          if (clocks && look?.day && look.clock && day(x)) { const at = Math.min(1439, Math.round((x % 1) * 1440)); out += ` ${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`; }
          // 0.12 shown as 12% is 12%, for a reader that asked for them as shown
          if (percents && look?.percent) out = `${numberSaid(Number((x * 100).toPrecision(12)))}%`;
          // a code shown with its leading zeros is kept with them
          if ((look?.zeros || look?.before) && Number.isInteger(x) && x >= 0) out = `${look.before}${out.padStart(look.zeros, "0")}`;
        }
        if (out !== "") cells[c] = out;
      }
      if (cells.length) rows[r] = cells;
    }
    for (const { ref } of find(body, "mergeCell")) {
      const [, a, ra, , rb] = String(ref ?? "").match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/) ?? [];
      if (a && wide(a) < COLS_MAX) spread(rows, wide(a), Number(ra) - 1, Math.min(Number(rb), rows.length) - 1, marks);
    }
    sheets.push({ name: s.name ?? "", hidden: /hidden/i.test(s.state ?? ""), rows: Array.from(rows), marks });
  }
  return sheets;
}

/** Excel's XML workbook of 2003, which many older systems still write under an .xls name. */
function sheets2003(root) {
  const all = (el, name) => el.kids.filter((k) => k.name === name), looks = new Map(all(root.kids.find((k) => k.name === "Workbook"), "Styles").flatMap((s) => all(s, "Style")).map((s) => [s.attrs.ID, { struck: all(s, "Font").some((f) => f.attrs.StrikeThrough === "1"), colored: all(s, "Interior").some((f) => f.attrs.Color && !/^#fff(fff)?$/i.test(f.attrs.Color)), money: all(s, "NumberFormat").some((f) => /currency/i.test(f.attrs.Format ?? "") || showsMoney(0, f.attrs.Format ?? null)) }]));
  return all(root.kids.find((k) => k.name === "Workbook"), "Worksheet").map((ws) => {
    const rows = [], down = [], marks = newMarks();
    { let c = -1; for (const col of all(ws, "Table").flatMap((t) => all(t, "Column"))) { c = Number(col.attrs.Index) > 0 ? Number(col.attrs.Index) - 1 : c + 1; const to = Math.min(c + (Number(col.attrs.Span) || 0), COLS_MAX); if (col.attrs.Hidden === "1") for (let i = c; i <= to; i++) marks.cols.add(i); c = to; } }
    let r = -1;
    for (const row of all(ws, "Table").flatMap((t) => all(t, "Row"))) {
      r = Number(row.attrs.Index) > 0 && Number(row.attrs.Index) <= 1048576 ? Number(row.attrs.Index) - 1 : r + 1;
      if (row.attrs.Hidden === "1") marks.hidden.add(r);
      const cells = [];
      let c = -1;
      for (const cell of all(row, "Cell")) {
        c = Number(cell.attrs.Index) > 0 && Number(cell.attrs.Index) <= COLS_MAX ? Number(cell.attrs.Index) - 1 : c + 1;
        const d = cell.kids.find((k) => k.name === "Data");
        const said = (el) => el.text + el.kids.map(said).join(""), look = looks.get(cell.attrs.StyleID ?? row.attrs.StyleID);
        if (d && look?.struck) strike(marks, r, c); if (d && look?.colored) marks.colored.add(r); if (d?.attrs.Type === "Number" && look?.money) marks.money.push([r, c]);
        if (d) cells[c] = d.attrs.Type === "DateTime" ? said(d).slice(0, 10) : d.attrs.Type === "Number" ? numberSaid(Number(said(d))) : said(d);
        if (Number(cell.attrs.MergeDown) > 0) down.push([c, r, r + Number(cell.attrs.MergeDown)]);
        c += Number(cell.attrs.MergeAcross) || 0;
      }
      if (cells.length) rows[r] = cells;
    }
    for (const [c, from, to] of down) spread(rows, c, from, Math.min(to, rows.length - 1), marks);
    return { name: ws.attrs.Name ?? "", hidden: all(ws, "WorksheetOptions").some((o) => all(o, "Visible").some((v) => /hidden/i.test(v.text))), rows: Array.from(rows), marks };
  });
}

/** A web page's tables, each a sheet: what a system that "exports to Excel" by writing HTML sends. */
function pageSheets(text) {
  const clean = text.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, "");
  return [...clean.matchAll(/<table\b[^>]*>((?:(?!<table\b)[\s\S])*?)<\/table>/gi)].map(([, t], i) => ({ name: `Table ${i + 1}`, hidden: false, ...rowsOfTable(t) }));
}
function rowsOfTable(t) {
  const rows = t.split(/<tr\b[^>]*>/i).slice(1).map(() => []), taken = rows.map(() => new Set()), down = [], marks = newMarks();
  [...t.matchAll(/<tr\b([^>]*)>/gi)].forEach(([, a], r) => { if (/display\s*:\s*none|\shidden\b/i.test(a)) marks.hidden.add(r); });
  t.split(/<tr\b[^>]*>/i).slice(1).forEach((tr, r) => {
    let c = 0;
    for (const [, a, said] of tr.matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)(?=<\/t[dh]>|<t[dh]\b|<\/tr>|$)/gi)) {
      while (taken[r].has(c)) c++;
      const span = Object.fromEntries(Object.entries(attrsOf(a.replace(/(\w+)\s*=\s*(\d+)/g, '$1="$2"'))).map(([k, v]) => [k.toLowerCase(), Number(v)]));
      const across = Math.min(span.colspan || 1, 100), to = Math.min(r + (span.rowspan === 0 ? rows.length : span.rowspan || 1), rows.length) - 1;
      rows[r][c] = plain(said.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
      if (rows[r][c] && (/line-through/i.test(a) || /<(s|strike|del)\b/i.test(said))) strike(marks, r, c);
      for (let y = r; y <= to; y++) for (let x = c; x < c + across; x++) taken[y].add(x);
      if (to > r) down.push([c, r, to]);
      c += across;
    }
  });
  for (const [c, r, to] of down) spread(rows, c, r, to, marks);
  return { rows, marks };
}

/** The row a sheet names its columns in: the first of its first 15 with three or more cells, none of them a value. */
function headAt(rows) {
  for (let r = 0, seen = 0; r < rows.length && seen < 15; r++) {
    const cells = (rows[r] ?? []).filter((c) => String(c ?? "").trim());
    if (!cells.length) continue;
    seen++;
    if (cells.length >= 3 && cells.every((c) => parseCents(c) == null && !parseDate(c))) return r;
  }
  return -1;
}
const NEED = ["when", "cents", "who", "what"];
const listed = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** A workbook's one table: the sheet that names the most of what an importer needs, and every sheet laid out like it. */
function oneSheet(sheets) {
  const held = sheets.map((s) => { const head = headAt(s.rows); return { ...s, head, n: s.rows.filter((r, i) => i > head && r?.length).length }; }).filter((s) => s.n > 0);
  const seen = held.filter((s) => !s.hidden), use = seen.length ? seen : held;
  if (!use.length) throw new Ask(ASK.norows);
  const names = (s) => (s.rows[s.head] ?? []).map(norm);
  const score = (s) => { const h = names(s); return NEED.filter((k) => COLUMN_NAMES[k].some((x) => h.includes(x))).length; };
  // two that name as much: the one called sales, then the longer
  const fit = (s) => score(s) * 2 + (SALES.test(s.name) ? 1 : 0);
  const most = (xs) => xs.reduce((a, b) => (fit(b) > fit(a) || (fit(b) === fit(a) && b.n > a.n) ? b : a));
  // a sheet of purchases or quotes gives way to one called sales, even where the sales go by names never seen before
  const top = most(use), sold = NOT_YET.test(top.name) ? use.filter((s) => SALES.test(s.name) && !NOT_YET.test(s.name) && s.head >= 0 && s.rows.slice(s.head + 1, s.head + 20).some((r) => r?.some((c) => parseDate(c)))) : [];
  const best = sold.length ? most(sold) : top;
  // laid out the same: the same names, in any order (a name used twice can't be moved, so then the order must match too)
  const once = (s) => { const h = names(s).filter(Boolean); return new Set(h).size === h.length; };
  const key = (s) => (once(s) ? names(s).filter(Boolean).sort() : names(s)).join("|");
  const alikeTo = best.head < 0 ? [best] : use.filter((s) => s.head >= 0 && key(s) === key(best));
  // a sheet whose every line is on another sheet too (the months, beside one sheet of the whole year) is not read twice
  const first = alikeTo[0], place = names(first);
  const bodyOf = (s) => {
    const from = names(s), to = once(s) ? from.map((h) => (h ? place.indexOf(h) : -1)) : from.map((_, i) => i);
    return s === first ? s.rows.slice(s.head + 1) : Array.from(s.rows.slice(s.head + 1), (r) => { const out = []; r?.forEach((c, i) => { if (to[i] >= 0) out[to[i]] = c; }); return out; });
  };
  const said = (s) => { const n = new Map(); for (const r of bodyOf(s)) if (r?.some((c) => parseDate(c))) { const k = Array.from(r, (c) => String(c ?? "").trim()).join("\u0000").replace(/\u0000+$/, ""); n.set(k, (n.get(k) ?? 0) + 1); } return n; };
  const same = [], twice = [];
  for (const s of alikeTo.length > 1 ? alikeTo.map((s) => ({ s, lines: said(s) })).sort((a, b) => b.s.n - a.s.n) : []) {
    const inOther = s.lines.size && same.some((o) => [...s.lines].every(([k, n]) => (o.lines.get(k) ?? 0) >= n));
    (inOther ? twice : same).push(s);
  }
  const read = alikeTo.length > 1 ? alikeTo.filter((s) => same.some((x) => x.s === s)) : alikeTo;
  const rows = [...first.rows.slice(0, first.head + 1)];
  for (const s of read) for (const r of bodyOf(s)) rows.push(r);
  const notes = [], rest = use.filter((s) => !alikeTo.includes(s));
  if (twice.length) notes.push(`Every line on ${listed(alikeTo.filter((s) => twice.some((x) => x.s === s)).map((s) => s.name))} is on another sheet too, so it was read once.`);
  if (read.length > 1) notes.push(`${read.length} sheets laid out the same way were read as one: ${listed(read.map((s) => s.name))}.`);
  if (rest.length) notes.push(`I read ${read.length > 1 ? "those sheets" : `the sheet ${read[0].name}`} and left ${listed(rest.map((s) => s.name))}. Send a sheet as its own file if I should read it too.`);
  return { text: csvOf(rows), notes };
}

/** Every sheet a person can see, each as its own text with its own line numbers, for a reader that chooses among them (lib/own_sheet.js). */
function eachSheet(sheets, shown = false) {
  const held = sheets.filter((s) => s.rows.some((r) => r?.some((c) => String(c ?? "").trim()))), seen = held.filter((s) => !s.hidden), use = seen.length ? seen : held;
  if (!use.length) throw new Ask(ASK.norows);
  if (!shown) return { sheets: use.map((s) => ({ name: s.name ?? "", text: csvOf(s.rows) })), notes: [] };
  // "gaps": one empty column stays where some stood, since what stands after it is often another table, and a tab with nothing on it is there by its name
  const colsOf = (rows) => { const used = usedCols(rows); return shown === "gaps" ? used.flatMap((c, i) => (i && c > used[i - 1] + 1 ? [c - 1, c] : [c])) : used; };
  const out = use.map((s) => { const cols = colsOf(s.rows), marks = marksOf(s.marks, s.rows, cols); return { name: s.name ?? "", text: csvOf(s.rows, { breaks: "\u2028", cols }), ...(marks ? { marks } : {}) }; }), away = held.filter((s) => !use.includes(s));
  if (away.length) out[0].marks = { ...out[0].marks, hidden_sheets: away.map((s) => ({ name: s.name ?? "", lines: s.rows.filter((r) => r?.some((c) => String(c ?? "").trim())).length })) };
  if (shown === "gaps") for (const s of sheets) if (!held.includes(s) && !s.hidden) out.push({ name: s.name ?? "", text: "" });
  return { sheets: out, notes: [] };
}

// ------------------------------------------------------------------- the one door --
const fromRecords = (value, format) => {
  const t = tableOf(value);
  if (!t || t.rows.length < 2) throw new Ask(ASK.norows);
  return { text: csvOf(t.rows), notes: t.notes, format };
};

function fromText(text, tableFrom) {
  const start = text.trimStart().slice(0, 2000);
  if (!start) throw new Ask(ASK.empty);
  if (/^[[{]/.test(start)) {
    let value;
    try { value = JSON.parse(text); } catch {
      // one record a line, as some systems stream them
      try { value = text.split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l)); } catch { value = undefined; }
    }
    if (value !== undefined) return fromRecords(value, "json");
    // a file that opens like JSON, names its first field and does not close was cut short
    if (/^[[{]\s*(?:[[{]\s*)?"[^"]*"\s*:/.test(start)) throw new Ask(ASK.damaged);
  } else if (/^<(?:!doctype html|html|table|head|body|meta|style|div)\b/i.test(start.replace(/^(?:<\?[\s\S]*?\?>|<!--[\s\S]*?-->|\s)+/, ""))) {
    return { ...tableFrom(pageSheets(text)), format: "html" };
  } else if (/^<[?!\w]/.test(start)) {
    const root = xmlTree(text.trim());
    if (root.kids.some((k) => k.name === "Workbook")) return { ...tableFrom(sheets2003(root)), format: "excel" };
    return fromRecords(objectsOf(root), "xml");
  }
  return { text, notes: [], format: "text" };
}

/** Whether an old kind of file names a part this way: its names are written two bytes a letter. */
function holds(bytes, name) {
  const want = [...name].flatMap((c) => [c.charCodeAt(0), 0]);
  for (let i = bytes.indexOf(want[0]); i >= 0; i = bytes.indexOf(want[0], i + 1)) if (want.every((b, k) => bytes[i + k] === b)) return true;
  return false;
}

async function open(bytes, { apart = false, clocks = false, inZip = false } = {}) {
  const tableFrom = apart ? (s) => eachSheet(s, clocks) : oneSheet;
  if (!bytes.length) throw new Ask(ASK.empty);
  const is = (...sig) => sig.every((b, i) => bytes[i] === b);
  // a workbook with a password is kept inside the old kind of file, under this name
  if (is(0xd0, 0xcf, 0x11, 0xe0)) throw new Ask(holds(bytes, "EncryptedPackage") ? ASK.locked : ASK.old);
  if (is(0x25, 0x50, 0x44, 0x46)) throw new Ask(ASK.pdf);   // %PDF
  if (is(0xff, 0xd8, 0xff) || is(0x89, 0x50, 0x4e, 0x47) || is(0x47, 0x49, 0x46, 0x38) || (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70)) throw new Ask(ASK.image);
  if (!is(0x50, 0x4b, 0x03, 0x04)) return fromText(decode(bytes), tableFrom);
  const zip = unzip(bytes);
  if (zip.names.some((n) => /(^|\/)workbook\.xml$/i.test(n))) return { ...tableFrom(await workbookSheets(zip, { percents: apart, clocks })), format: "excel" };
  const files = zip.names.filter((n) => !n.endsWith("/") && !/(^|\/)(__MACOSX\/|\.)/.test(n));
  const readable = files.filter((n) => /\.(csv|tsv|txt|xlsx|xlsm|xls|json|xml)$/i.test(n));
  if (files.some((n) => /\.iwa$|(^|\/)Index\.zip$/i.test(n))) throw new Ask(ASK.numbers);
  if (files.includes("content.xml") && files.includes("mimetype")) throw new Ask(ASK.ods);
  if (files.some((n) => /^(word|ppt)\//i.test(n))) throw new Ask(ASK.words);
  if (inZip || !readable.length || files.some((n) => /^(mimetype|\[Content_Types\]\.xml)$/i.test(n) || /\.iwa$/i.test(n))) throw new Ask(ASK.unknown);
  if (readable.length > 1) throw new Ask(ASK.many);
  return open(await zip.read(readable[0]), { apart, clocks, inZip: true });
}

export async function readFile(data, { apart = false, clocks = false } = {}) {
  try {
    const got = await open(data instanceof Uint8Array ? data : new Uint8Array(data), { apart, clocks });
    return apart && !got.sheets ? { sheets: [{ name: "", text: got.text }], notes: got.notes, format: got.format } : got;
  } catch (err) {
    if (err instanceof Ask) return { ask: err.message };
    console.error("formats:", err?.message ?? err);
    return { ask: ASK.damaged };
  }
}
