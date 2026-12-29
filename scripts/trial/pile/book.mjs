/**
 * An invented shop's files, written as the real thing: .xlsx bytes and .csv text (scripts/trial/pile_bench.mjs, and the tests of lib/pile.js).
 *
 * A shop is { name, trade, files: [file], truth: [table] }.
 *
 *   file    { name: "Press list.xlsx", at: "2026-11-02", sheets: [{ name, rows: [[cell]], merges: ["A2:A5"], hidden: bool, hidden_rows: [line] }] }
 *           or { name: "jobs.csv", at, csv: "text exactly as it stands in the file" }
 *   cell    "" | "words" | 12.5 | { day: "2026-03-04" } a real date cell | { money: 12.5 } shown with a dollar sign | { percent: 7 } |
 *           { v: any of the first three, red: true } a colored box | { v, struck: true } crossed out
 *           A date written as words ("3/4/26") is only words. Line numbers are the sheet's own: rows[0] is line 1.
 *   table   what a careful person would say of one table, whatever the program does:
 *           { file, tab (null for a csv), what, noun, lines, headings, links, ask }
 *     what      "invoices" | "bills" | "statement" | "stock_count" | "purchase_orders" | "receivables": Hubris reads these already.
 *               "own": a list only this business keeps. "nothing": an empty tab, a cover note, a pivot or a sum of another tab.
 *               "copy": every line of it is on another table too, or an older copy of one, whose newer one is `of`.
 *     noun      for "own": words, any one of which a good name for it would hold: ["press", "machine"]
 *     lines     for "own": [{ at: line, cells: { [heading]: value } }], every line that is a thing or an entry, and none that is a total, a heading or a note.
 *               value: 12.5 | "words" | "2026-03-04" for a day | true or false for a yes/no | null for nothing there |
 *               { unread: "TBD" } what can't be read as what its column holds | { either: ["2026-03-04", "2026-04-03"] } a day nobody can tell from the pile
 *               for a grid (sizes down the side, quantities across): { at, cells: { side: "8x10", top: "250", box: 41.5 } } with grid: true on the table
 *     links     { [heading]: "customer" | "item" | "supplier" | a noun of another own table }, only those that plainly name one
 *     lines_n   for the kinds Hubris reads: how many lines, and `total`, what their amounts add up to (left out where there is none)
 *     ask       true where a careful person would have to ask the owner something about this table before being sure
 *
 *   bytesOf(file)   -> { name, at, bytes }
 */
import { zipOf } from "../../../lib/xlsx.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const col = (i) => (i >= 26 ? col(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
// the looks a box can have: plain, a day, money, a percent; each also colored, or crossed out
const LOOKS = ["", "day", "money", "percent"], NUM = { "": 0, day: 14, money: 164, percent: 10 };
const look = (sort, { red, struck }) => LOOKS.indexOf(sort) + (red ? 4 : struck ? 8 : 0);

function cellXml(c, r, i) {
  if (c == null || c === "") return "";
  const o = typeof c === "object" && "v" in c ? c : { v: c }, v = o.v, ref = `${col(i)}${r + 1}`, at = (sort) => { const s = look(sort, o); return s ? ` s="${s}"` : ""; };
  if (v === "" || v == null) return `<c r="${ref}"${at("")}/>`;
  if (typeof v === "number") return `<c r="${ref}"${at("")}><v>${v}</v></c>`;
  if (v.day) return `<c r="${ref}"${at("day")}><v>${(Date.parse(v.day) - Date.UTC(1899, 11, 30)) / 86400000}</v></c>`;
  if (v.money != null) return `<c r="${ref}"${at("money")}><v>${v.money}</v></c>`;
  if (v.percent != null) return `<c r="${ref}"${at("percent")}><v>${v.percent / 100}</v></c>`;
  return `<c r="${ref}"${at("")} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
}
export function workbook(sheets) {
  const xfs = [0, 1, 2].flatMap((k) => LOOKS.map((s) => `<xf numFmtId="${NUM[s]}"${k === 1 ? ' fillId="2"' : k === 2 ? ' fontId="1"' : ""}/>`)).join("");
  const files = {
    "[Content_Types].xml": "<Types/>",
    "xl/workbook.xml": `<workbook xmlns:r="r"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ""} r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships>${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`,
    "xl/styles.xml": `<styleSheet><numFmts count="1"><numFmt numFmtId="164" formatCode="[$$-409]#,##0.00"/></numFmts><fonts count="2"><font/><font><strike/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFC000"/></patternFill></fill></fills><cellXfs count="12">${xfs}</cellXfs></styleSheet>`,
  };
  sheets.forEach((s, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet><sheetData>${s.rows.map((r, y) => (r.length ? `<row r="${y + 1}"${s.hidden_rows?.includes(y + 1) ? ' hidden="1"' : ""}>${r.map((c, x) => cellXml(c, y, x)).join("")}</row>` : "")).join("")}</sheetData>${s.merges?.length ? `<mergeCells>${s.merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : ""}</worksheet>`;
  });
  return zipOf(files);
}
export const bytesOf = (f) => ({ name: f.name, at: f.at ?? null, bytes: f.csv != null ? new TextEncoder().encode(f.csv) : new Uint8Array(workbook(f.sheets)) });
