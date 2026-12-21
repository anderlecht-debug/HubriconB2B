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
  old: "This is an older Excel file, or one with a password on it. Open it in Excel, save it as .xlsx with no password, and send that.",
  big: "This file is larger than I take in one go. Send it as two files, each covering part of the dates.",
  many: "This .zip holds more than one file. Send them one at a time.",
  unknown: "I can't read this kind of file. Send it as Excel, CSV, JSON or XML.",
  norows: "I found no rows in this file.",
};

// ----------------------------------------------------------------- out: the text --
const cellOf = (v) => {
  const s = String(v ?? "").replace(/[\r\n]+/g, " ").trim();
  return /[",;\t|]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** Rows of cells as comma-separated text, one line a row (a line break inside a cell is a space), every row as wide. */
function csvOf(rows) {
  let width = 0;
  for (const r of rows) if (r && r.length > width) width = r.length;
  return `${rows.map((r) => (r?.some((c) => String(c ?? "").trim()) ? Array.from({ length: width }, (_, i) => cellOf(r[i])).join(",") : "")).join("\n")}\n`;
}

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
      if (f.locked) throw new Ask(ASK.old);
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
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
/** Entities a file names by number or by the five names XML has. One a file defines for itself is left as it is. */
const plain = (s) => (s.includes("&") ? s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, d, h, n) => {
  if (n) return NAMED[n.toLowerCase()] ?? all;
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
const LINES = /line|item|detail|product|row|entr|part|good|position|article/i;
const BESIDE = /pay|tax|address|contact|note|comment|histor|discount|attach|tag|ship|link/i;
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

/** Every list of records inside a value, with where it sits and the record around it; it does not look inside a list. */
function listsIn(v, path = [], around = [], out = []) {
  if (recList(v)) out.push({ path, list: v, around });
  else if (isRec(v) && path.length < 8) for (const [k, x] of Object.entries(v)) listsIn(x, [...path, k], [...around, v], out);
  return out;
}

/** The list inside a list's records that holds what each sold (an invoice's lines), by its path, or null. */
function linesIn(list) {
  const by = new Map();
  for (const rec of list.slice(0, 2000)) if (isRec(rec)) for (const l of listsIn(rec)) {
    const key = l.path.join("\u0000"), at = by.get(key) ?? by.set(key, { path: l.path, n: 0 }).get(key);
    at.n += l.list.length;
  }
  const of = (l) => l.path[l.path.length - 1];
  const all = [...by.values()].filter((l) => !BESIDE.test(of(l)));
  return all.sort((a, b) => LINES.test(of(b)) - LINES.test(of(a)) || b.n - a.n)[0]?.path ?? null;
}
const at = (rec, path) => path.reduce((v, k) => (isRec(v) ? v[k] : undefined), rec);

/** What a column is called: its own name, with what it belongs to where its own name says nothing alone. */
function labelOf(path, inList) {
  const p = path.filter((k) => k !== SELF);
  const own = p[p.length - 1] ?? "value";
  if (!BARE.has(norm(own))) return words(own);
  // "Ref" is how some systems end the name of a thing they point to: CustomerRef.name is the customer's name
  const of = p.length > 1 ? words(p[p.length - 2]).replace(/ ref$/i, "") : inList;
  return of ? `${of} ${words(own)}` : words(own);
}
const SUMS = new Set([...COLUMN_NAMES.cents, ...COLUMN_NAMES.qty, ...COLUMN_NAMES.unitCents]);

/** Records as rows of cells: one row a record, or one a line where each record lists its lines. */
function tableOf(value) {
  if (Array.isArray(value) && value.length > 1 && value.every(Array.isArray)) return { rows: value.map((r) => r.map((c) => (c != null && typeof c === "object" ? "" : c))), left: 0 };
  let best = null;
  for (const c of listsIn(value)) {
    const lines = linesIn(c.list);
    const n = lines ? c.list.reduce((s, r) => s + (at(r, lines)?.length ?? 1), 0) : c.list.length;
    if (!best || n > best.n) best = { ...c, lines, n };
  }
  if (!best) return null;
  // one invoice by itself, its lines the only list there is: the invoice around them is the record
  const own = best.path[best.path.length - 1] ?? "";
  if (!best.lines && LINES.test(own)) {
    const depth = best.around.findLastIndex((r) => factsOf(r).some(([p]) => p.length === 1 && [...COLUMN_NAMES.when, ...COLUMN_NAMES.invoice].includes(norm(p[0]))));
    if (depth >= 0) best = { path: best.path.slice(0, depth), list: [best.around[depth]], lines: best.path.slice(depth), n: best.n };
  }
  const kind = singular(words(best.path[best.path.length - 1] ?? ""));
  const lineName = best.lines ? singular(words(best.lines[best.lines.length - 1])) : "";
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
    const facts = factsOf(rec), lines = best.lines && at(rec, best.lines);
    const each = Array.isArray(lines) ? lines.filter(isRec) : [];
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
  return { rows: [names, ...rows], left };
}

/** A number as a person would type it: no exponent, and none of the dust a machine leaves on a sum (0.30000000000000004). */
function numberSaid(n) {
  if (!Number.isFinite(n)) return "";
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

async function workbookSheets(zip) {
  const xml = async (name) => { const b = await zip.read(name); return b ? new TextDecoder().decode(b) : null; };
  const find = (s, tag) => [...s.matchAll(new RegExp(`<(?:\\w+:)?${tag}\\b([^>]*?)/?>`, "g"))].map(([, a]) => attrsOf(a));
  const home = zip.names.find((n) => /(^|\/)workbook\.xml$/i.test(n));
  const dir = home.replace(/[^/]*$/, ""), book = await xml(home);
  const rels = new Map(find((await xml(`${dir}_rels/${home.slice(dir.length)}.rels`)) ?? "", "Relationship").map((r) => [r.Id, r.Target]));
  const target = (t) => (t.startsWith("/") ? t.slice(1) : `${dir}${t}`.replace(/[^/]+\/\.\.\//g, ""));
  const from1904 = /^(1|true)$/i.test(find(book, "workbookPr")[0]?.date1904 ?? "");

  const pieces = (s) => [...s.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, "").matchAll(/<(?:\w+:)?t\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?t>)/g)].map(([, t]) => plain(t ?? "")).join("");
  const shared = [...((await xml(`${dir}sharedStrings.xml`)) ?? "").matchAll(/<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g)].map(([, s]) => pieces(s ?? ""));

  const looks = (await xml(`${dir}styles.xml`)) ?? "";
  const codes = new Map(find(looks, "numFmt").map((f) => [Number(f.numFmtId), f.formatCode ?? ""]));
  const formats = find(looks.match(/<(?:\w+:)?cellXfs\b[\s\S]*?<\/(?:\w+:)?cellXfs>/)?.[0] ?? "", "xf").map((x) => {
    const id = Number(x.numFmtId ?? 0), code = codes.get(id);
    return { day: showsDay(id, code), zeros: /^0{2,}$/.test(code ?? "") ? code.length : 0 };
  });

  const sheets = [];
  for (const s of find(book, "sheet")) {
    const body = rels.has(s.id) ? await xml(target(rels.get(s.id))) : null;
    if (!body || !/<(?:\w+:)?sheetData\b/.test(body)) continue;   // a chart on a sheet of its own
    const rows = [];
    let r = -1;
    for (const [, ra, rb] of body.matchAll(/<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
      const n = Number(attrsOf(ra).r);
      r = n > 0 && n <= 1048576 ? n - 1 : r + 1;
      if (!rb) continue;
      const cells = [];
      let c = -1;
      for (const [, ca, cb] of rb.matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const a = attrsOf(ca), col = (a.r ?? "").match(/^[A-Z]+/)?.[0];
        c = col ? wide(col) : c + 1;
        if (!cb || c >= COLS_MAX) continue;
        const v = plain(cb.match(/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/)?.[1] ?? "");
        const look = formats[Number(a.s ?? 0)];
        let out;
        if (a.t === "s") out = shared[Number(v)] ?? "";
        else if (a.t === "inlineStr") out = pieces(cb);
        else if (a.t === "e") out = "";
        else if (a.t === "b") out = v === "1" ? "TRUE" : "FALSE";
        else if (a.t === "str" || a.t === "d" || v === "" || !Number.isFinite(Number(v))) out = v;
        else {
          const x = Number(v);
          out = (look?.day && dayFrom(x, from1904)) || numberSaid(x);
          // a code shown with its leading zeros is kept with them
          if (look?.zeros && Number.isInteger(x) && x >= 0) out = out.padStart(look.zeros, "0");
        }
        if (out !== "") cells[c] = out;
      }
      if (cells.length) rows[r] = cells;
    }
    sheets.push({ name: s.name ?? "", hidden: /hidden/i.test(s.state ?? ""), rows: Array.from(rows) });
  }
  return sheets;
}

/** Excel's XML workbook of 2003, which many older systems still write under an .xls name. */
function sheets2003(root) {
  const all = (el, name) => el.kids.filter((k) => k.name === name);
  return all(root.kids.find((k) => k.name === "Workbook"), "Worksheet").map((ws) => {
    const rows = [];
    let r = -1;
    for (const row of all(ws, "Table").flatMap((t) => all(t, "Row"))) {
      r = Number(row.attrs.Index) > 0 && Number(row.attrs.Index) <= 1048576 ? Number(row.attrs.Index) - 1 : r + 1;
      const cells = [];
      let c = -1;
      for (const cell of all(row, "Cell")) {
        c = Number(cell.attrs.Index) > 0 && Number(cell.attrs.Index) <= COLS_MAX ? Number(cell.attrs.Index) - 1 : c + 1;
        const d = cell.kids.find((k) => k.name === "Data");
        const said = (el) => el.text + el.kids.map(said).join("");
        if (d) cells[c] = d.attrs.Type === "DateTime" ? said(d).slice(0, 10) : d.attrs.Type === "Number" ? numberSaid(Number(said(d))) : said(d);
        c += Number(cell.attrs.MergeAcross) || 0;
      }
      if (cells.length) rows[r] = cells;
    }
    return { name: ws.attrs.Name ?? "", hidden: false, rows: Array.from(rows) };
  });
}

/** A web page's tables, each a sheet: what a system that "exports to Excel" by writing HTML sends. */
function pageSheets(text) {
  const clean = text.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, "");
  return [...clean.matchAll(/<table\b[^>]*>((?:(?!<table\b)[\s\S])*?)<\/table>/gi)].map(([, t], i) => ({ name: `Table ${i + 1}`, hidden: false,
    rows: t.split(/<tr\b[^>]*>/i).slice(1).map((tr) => {
      const cells = [];
      for (const [, a, c] of tr.matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)(?=<\/t[dh]>|<t[dh]\b|<\/tr>|$)/gi)) {
        cells.push(plain(c.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim());
        for (let k = Math.min(Number(attrsOf(a).colspan) || 1, 100); k > 1; k--) cells.push("");
      }
      return cells;
    }) }));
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
  const best = use.reduce((a, b) => (score(b) > score(a) || (score(b) === score(a) && b.n > a.n) ? b : a));
  const key = names(best).join("|");
  const same = best.head < 0 ? [best] : use.filter((s) => s.head >= 0 && names(s).join("|") === key);
  const rows = [...same[0].rows];
  for (const s of same.slice(1)) for (const r of s.rows.slice(s.head + 1)) rows.push(r);
  const notes = [], rest = use.filter((s) => !same.includes(s));
  if (same.length > 1) notes.push(`${same.length} sheets laid out the same way were read as one: ${listed(same.map((s) => s.name))}.`);
  if (rest.length) notes.push(`I read ${same.length > 1 ? "those sheets" : `the sheet ${best.name}`} and left ${listed(rest.map((s) => s.name))}. Send a sheet as its own file if I should read it too.`);
  return { text: csvOf(rows), notes };
}

// ------------------------------------------------------------------- the one door --
const fromRecords = (value, format) => {
  const t = tableOf(value);
  if (!t || t.rows.length < 2) throw new Ask(ASK.norows);
  return { text: csvOf(t.rows), notes: t.left ? [`${t.left} entr${t.left === 1 ? "y" : "ies"} that ${t.left === 1 ? "names no fields was" : "name no fields were"} left out.`] : [], format };
};

function fromText(text) {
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
    return { ...oneSheet(pageSheets(text)), format: "html" };
  } else if (/^<[?!\w]/.test(start)) {
    const root = xmlTree(text.trim());
    if (root.kids.some((k) => k.name === "Workbook")) return { ...oneSheet(sheets2003(root)), format: "excel" };
    return fromRecords(objectsOf(root), "xml");
  }
  return { text, notes: [], format: "text" };
}

async function open(bytes, inZip = false) {
  if (!bytes.length) throw new Ask(ASK.empty);
  const is = (...sig) => sig.every((b, i) => bytes[i] === b);
  if (is(0xd0, 0xcf, 0x11, 0xe0)) throw new Ask(ASK.old);
  if (is(0x25, 0x50, 0x44, 0x46)) throw new Ask(ASK.unknown);   // %PDF
  if (!is(0x50, 0x4b, 0x03, 0x04)) return fromText(decode(bytes));
  const zip = unzip(bytes);
  if (zip.names.some((n) => /(^|\/)workbook\.xml$/i.test(n))) return { ...oneSheet(await workbookSheets(zip)), format: "excel" };
  const files = zip.names.filter((n) => !n.endsWith("/") && !/(^|\/)(__MACOSX\/|\.)/.test(n));
  const readable = files.filter((n) => /\.(csv|tsv|txt|xlsx|xlsm|xls|json|xml)$/i.test(n));
  if (inZip || !readable.length || files.some((n) => /^(mimetype|\[Content_Types\]\.xml)$/i.test(n) || /\.iwa$/i.test(n))) throw new Ask(ASK.unknown);
  if (readable.length > 1) throw new Ask(ASK.many);
  return open(await zip.read(readable[0]), true);
}

export async function readFile(data) {
  try { return await open(data instanceof Uint8Array ? data : new Uint8Array(data)); } catch (err) {
    if (err instanceof Ask) return { ask: err.message };
    console.error("formats:", err?.message ?? err);
    return { ask: ASK.damaged };
  }
}
