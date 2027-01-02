/**
 * Writes a spreadsheet file (.xlsx) any spreadsheet program opens (docs/build/OUT.md). lib/formats.js reads the same
 * format. Numbers are numbers and dates are dates, so a sheet can be added up and sorted as it comes.
 *
 *   xlsxBytes(sheets)     sheets: [{ name, columns: [{ label, type, unit }], rows: [[value]] }] as the file's bytes
 *   zipOf(files)          { [name]: text } as one zip, the wrapping an .xlsx is
 *   sheetNames(names)     names a spreadsheet takes: at most 31 characters, none of []:*?/\, no two the same
 *
 * A cell of words is kept as words: one that starts as a formula would (= + - @, a tab or a return) is marked so it
 * stays words when somebody edits it, and reads exactly as the business wrote it. A percent is kept as its fraction, as
 * a spreadsheet keeps one. Printed from the spreadsheet, every sheet is as wide as its paper, on its side past
 * SIDEWAYS columns, with the headings at the top of each. Runs on the server (node:zlib). Pure: no clock, no storage, no network.
 */
import { dayAndTime, isStamp } from "./day_time.js";
import { crc32, deflateRawSync } from "node:zlib";

/** What the format itself holds. */
export const MAX_SHEET_ROWS = 1_048_576, MAX_CELL = 32_767;
const DAY = 86400000, ISO = /^\d{4}-\d{2}-\d{2}$/, MONTH = /^\d{4}-\d{2}$/;
/** The first day every spreadsheet program counts alike: before it, one of them counts a day that never was. */
const FIRST = "1900-03-01";

/** Files by name as a zip. */
export function zipOf(files) {
  const parts = [], dir = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text), packed = deflateRawSync(raw), n = Buffer.from(name), h = Buffer.alloc(30), d = Buffer.alloc(46);
    // 0x21: 1 January 1980, the zip format's first day, since a file here carries no clock
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt16LE(0x21, 12); h.writeUInt32LE(crc32(raw), 14); h.writeUInt32LE(packed.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(20, 4); d.writeUInt16LE(20, 6); d.writeUInt16LE(8, 10); d.writeUInt16LE(0x21, 14); d.writeUInt32LE(crc32(raw), 16); d.writeUInt32LE(packed.length, 20); d.writeUInt32LE(raw.length, 24); d.writeUInt16LE(n.length, 28); d.writeUInt32LE(at, 42);
    parts.push(h, n, packed); dir.push(d, n);
    at += h.length + n.length + packed.length;
  }
  const list = Buffer.concat(dir), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(dir.length / 2, 8); end.writeUInt16LE(dir.length / 2, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, list, end]));
}

// ── the cells ──
const HEAD = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`;
/** Half of a character that takes two, left by a cut or a broken file: no text may hold one. */
const HALF = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
/** Words as the format takes them: marked up, without the characters it has no place for, and no longer than a cell. */
const words = (s) => String(s).slice(0, MAX_CELL).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(HALF, "")
  // "_x0041_" is how the format writes a character by its number, so words that look like one have their first mark written that way
  .replace(/_(?=x[0-9a-fA-F]{4}_)/g, "_x005F_")  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\r/g, "&#13;");
const col = (i) => (i >= 26 ? col(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

/** How a cell is shown, in the order the file lists them: the number's own format, bold for a heading, wary for words that start as a formula would. */
const FORMATS = { usd: "$#,##0.00##", minus: "-$#,##0.00##", fine: "$#,##0.00########", less: "-$#,##0.00########", pct: "0.0%", month: "mmm yyyy" };
const LOOKS = [{ id: 0 }, { id: 0, bold: true }, { id: 0, wary: true }, { id: 14 }, { id: 164 }, { id: 165 }, { id: 3 }, { id: 166 }, { id: 167 }, { id: 22 }];
const [PLAIN, BOLD, WARY, DATE, USD, PCT, COUNT, MONTHS, FINE, TIMED] = LOOKS.keys();
const STYLES = `${HEAD}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="4"><numFmt numFmtId="164" formatCode="${words(`${FORMATS.usd};${FORMATS.minus}`)}"/><numFmt numFmtId="165" formatCode="${FORMATS.pct}"/><numFmt numFmtId="166" formatCode="${FORMATS.month}"/><numFmt numFmtId="167" formatCode="${words(`${FORMATS.fine};${FORMATS.less}`)}"/></numFmts>`
  + `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>`
  + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${LOOKS.length}">${LOOKS.map((x) => `<xf numFmtId="${x.id}" fontId="${x.bold ? 1 : 0}" fillId="0" borderId="0" xfId="0"${x.id ? ' applyNumberFormat="1"' : ""}${x.bold ? ' applyFont="1"' : ""}${x.wary ? ' quotePrefix="1"' : ""}/>`).join("")}</cellXfs>`
  + `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** The day a spreadsheet counts a date as, or null where it is no day it can hold ("2026-02-30"). */
function dayOf(iso) {
  const ms = Date.parse(`${iso}T00:00:00Z`);
  return iso >= FIRST && Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === iso ? (ms - Date.UTC(1899, 11, 30)) / DAY : null;
}
const says = (ref, s, look = PLAIN) => { const v = words(s); return v ? `<c r="${ref}"${look ? ` s="${look}"` : ""} t="inlineStr"><is><t xml:space="preserve">${v}</t></is></c>` : ""; };
const holds = (ref, v, look) => `<c r="${ref}"${look ? ` s="${look}"` : ""}><v>${v}</v></c>`;

/** fine: a column of prices as they were typed, shown to ten decimals where they have them. Any other money stops at four, where a sum's own noise starts. */
function cell(ref, v, { type = null, unit = null, fine = false }) {
  if (v == null || v === "") return "";
  if (typeof v === "boolean") return says(ref, v ? "Yes" : "No");
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "";
    if (unit === "%") return holds(ref, Number((v / 100).toPrecision(15)), PCT);
    return holds(ref, v, unit === "$" ? (fine && Math.abs(v) < 1e6 && Math.round(v * 1e4) / 1e4 !== v ? FINE : USD) : unit && Number.isInteger(v) ? COUNT : PLAIN);
  }
  const s = String(v);
  if (type === "date" && ISO.test(s)) { const n = dayOf(s); if (n != null) return holds(ref, n, DATE); }
  // a day with its time (lib/day_time.js) is one date cell, as a spreadsheet keeps it; with words after the time it is words
  if (type === "date" && isStamp(s)) { const n = s.length === 16 ? dayOf(s.slice(0, 10)) : null; return n != null ? holds(ref, n + (+s.slice(11, 13) * 60 + +s.slice(14, 16)) / 1440, TIMED) : says(ref, dayAndTime(s)); }
  if (type === "month" && MONTH.test(s)) { const n = dayOf(`${s}-01`); if (n != null) return holds(ref, n, MONTHS); }
  return says(ref, s, /^[=+\-@\t\r]/.test(s) ? WARY : PLAIN);
}

/** How wide a column opens: enough for its heading and its first rows, never wider than a screen can use. */
function wide(c, i, rows) {
  const long = (v) => (v == null ? 0 : typeof v === "number" ? 12 : c.type === "date" ? (ISO.test(v) ? 11 : Math.max(11, String(v).length)) : String(v).length);
  let w = c.label.length + 3;
  for (const r of rows.slice(0, 200)) w = Math.max(w, long(r[i]) + 2);
  return Math.min(Math.max(w, 9), 60);
}

/** Columns past which a sheet prints on its side. */
const SIDEWAYS = 6;
function sheetXml({ columns, rows }) {
  const last = `${col(Math.max(columns.length - 1, 0))}${rows.length + 1}`;
  const line = (r, cells) => `<row r="${r}">${cells.join("")}</row>`;
  return `${HEAD}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${last}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`
    + `<cols>${columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${wide(c, i, rows)}" customWidth="1"/>`).join("")}</cols>`
    + `<sheetData>${line(1, columns.map((c, i) => says(`${col(i)}1`, c.label, BOLD)))}${rows.map((r, n) => line(n + 2, columns.map((c, i) => cell(`${col(i)}${n + 2}`, r[i], c)))).join("")}</sheetData>${rows.length ? `<autoFilter ref="A1:${last}"/>` : ""}<pageSetup orientation="${columns.length > SIDEWAYS ? "landscape" : "portrait"}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

export function sheetNames(names) {
  const taken = new Set();
  return names.map((raw) => {
    const base = String(raw ?? "").replace(HALF, "").replace(/[[\]:*?/\\\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").replace(/ (?=”)/g, "").trim().replace(/^'+|'+$/g, "").trim();
    // "History" is a name one of the programs keeps for itself
    const said = !base || /^history$/i.test(base) ? `${base || "Sheet"} 1` : base;
    for (let n = 1; ; n++) {
      const end = n === 1 ? "" : ` (${n})`, most = 31 - end.length, cut = said.length > most && said.lastIndexOf("“", most - 1) > said.lastIndexOf("”", most - 1);
      // a quote the cut left open is closed, so what is their AI's name ends where it ends
      const name = `${said.slice(0, cut ? most - 1 : most).replace(HALF, "").replace(/[\s']+$/, "")}${cut ? "”" : ""}${end}`;
      if (!taken.has(name.toLowerCase())) { taken.add(name.toLowerCase()); return name; }
    }
  });
}

export function xlsxBytes(sheets) {
  const names = sheetNames(sheets.map((s) => s.name)), REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", MAIN = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const rels = (list) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([type, to], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${type}" Target="${to}"/>`).join("")}</Relationships>`;
  return zipOf({
    "[Content_Types].xml": `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${MAIN}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${MAIN}.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${MAIN}.worksheet+xml"/>`).join("")}</Types>`,
    "_rels/.rels": rels([["officeDocument", "xl/workbook.xml"]]),
    "xl/workbook.xml": `${HEAD}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${names.map((n, i) => `<sheet name="${words(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames>${names.map((n, i) => `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${words(n.replace(/'/g, "''"))}'!$1:$1</definedName>`).join("")}</definedNames></workbook>`,
    "xl/_rels/workbook.xml.rels": rels([...names.map((_, i) => ["worksheet", `worksheets/sheet${i + 1}.xml`]), ["styles", "styles.xml"]]),
    "xl/styles.xml": STYLES,
    ...Object.fromEntries(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)])),
  });
}
