/** A small workbook writer for the tests of lib/formats.js: real .xlsx bytes, written here so no binary sits in git. */
import { zipOf } from "../../lib/xlsx.js";

export { zipOf };

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const col = (i) => (i >= 26 ? col(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
/**
 * A date cell: { day: "2026-01-31" }. A code shown with its zeros: { code: 7, zeros: 5 }, or as INV-00007: { code: 7, inv: true }.
 * With the time it shows: { day: "2026-01-31", at: "14:30" }. A percent, kept as its fraction: { percent: 7 }. One shown with a dollar sign: { money: 7 }. A failed formula: { error: "#N/A" }; one never worked out: { formula: "B2*C2" }. Numbers and words as they are.
 * merges: the cells drawn as one, by sheet: { Sheet1: ["A2:A4"] }.
 */
export function xlsxOf(sheets, { hidden = [], from1904 = false, merges = {} } = {}) {
  const shared = [], names = Object.keys(sheets);
  const str = (s) => { let i = shared.indexOf(s); if (i < 0) i = shared.push(s) - 1; return i; };
  const cell = (v, r, c) => {
    const ref = `${col(c)}${r + 1}`;
    if (v == null || v === "") return "";
    if (typeof v === "number") return `<c r="${ref}"><v>${v}</v></c>`;
    if (v.day && v.at) return `<c r="${ref}" s="5"><v>${(Date.parse(`${v.day}T${v.at}Z`) - Date.UTC(1899, 11, 30)) / 86400000}</v></c>`;
    if (v.day) return `<c r="${ref}" s="1"><v>${(Date.parse(v.day) - Date.UTC(1899, 11, 30)) / 86400000 - (from1904 ? 1462 : 0)}</v></c>`;
    if (v.zeros) return `<c r="${ref}" s="2"><v>${v.code}</v></c>`;
    if (v.inv) return `<c r="${ref}" s="3"><v>${v.code}</v></c>`;
    if (v.money != null) return `<c r="${ref}" s="6"><v>${v.money}</v></c>`;
    if (v.percent != null) return `<c r="${ref}" s="4"><v>${v.percent / 100}</v></c>`;
    if (v.error) return `<c r="${ref}" t="e"><f>X1</f><v>${v.error}</v></c>`;
    if (v.formula) return `<c r="${ref}"><f>${v.formula}</f></c>`;
    return `<c r="${ref}" t="s"><v>${str(v)}</v></c>`;
  };
  const files = {
    "xl/workbook.xml": `<workbook xmlns:r="r"><workbookPr date1904="${from1904 ? 1 : 0}"/><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}"${hidden.includes(n) ? ' state="hidden"' : ""} r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships>${names.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`,
    "xl/styles.xml": `<styleSheet><numFmts count="3"><numFmt numFmtId="164" formatCode="00000"/><numFmt numFmtId="165" formatCode="&quot;INV-&quot;00000"/><numFmt numFmtId="166" formatCode="[$$-409]#,##0.00"/></numFmts><cellXfs count="7"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="10"/><xf numFmtId="22"/><xf numFmtId="166"/></cellXfs></styleSheet>`,
  };
  names.forEach((n, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet><sheetData>${sheets[n].map((row, r) => (row.length ? `<row r="${r + 1}">${row.map((v, c) => cell(v, r, c)).join("")}</row>` : "")).join("")}</sheetData>${merges[n] ? `<mergeCells>${merges[n].map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : ""}</worksheet>`; });
  files["xl/sharedStrings.xml"] = `<sst>${shared.map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join("")}</sst>`;
  return zipOf(files);
}
/** A workbook as somebody keeps one: a cell is a value, or { v, s: "struck" | "red", f: a formula, e: its error }. */
export const keptBook = (sheets) => zipOf({ "[Content_Types].xml": "<Types/>", "xl/workbook.xml": `<workbook xmlns:r="r"><sheets>${sheets.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ""} r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
  "xl/styles.xml": '<styleSheet><fonts count="2"><font/><font><strike/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFF0000"/></patternFill></fill></fills><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="0" fontId="1"/><xf numFmtId="0" fillId="1"/></cellXfs></styleSheet>',
  "xl/_rels/workbook.xml.rels": `<Relationships>${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`,
  ...Object.fromEntries(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, `<worksheet>${s.cols ? `<cols>${s.cols.map((c) => `<col min="${c}" max="${c}" hidden="1"/>`).join("")}</cols>` : ""}<sheetData>${s.rows.map((r, y) => `<row r="${y + 1}"${s.off?.includes(y + 1) ? ' hidden="1"' : ""}>${r.map((c, x) => { if (c === "") return ""; const o = typeof c === "object" ? c : { v: c }, at = `r="${"ABCDEFGH"[x]}${y + 1}"${o.s ? ` s="${{ struck: 1, red: 2 }[o.s]}"` : ""}`, f = o.f ? `<f>${o.f}</f>` : ""; return o.e ? `<c ${at} t="e">${f}<v>${o.e}</v></c>` : o.v === undefined ? `<c ${at}>${f}</c>` : typeof o.v === "number" ? `<c ${at}>${f}<v>${o.v}</v></c>` : `<c ${at} t="inlineStr"><is><t>${String(o.v).replace(/&(?!#)/g, "&amp;").replace(/</g, "&lt;")}</t></is></c>`; }).join("")}</row>`).join("")}</sheetData>${s.merges ? `<mergeCells>${s.merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : ""}</worksheet>`])) });
