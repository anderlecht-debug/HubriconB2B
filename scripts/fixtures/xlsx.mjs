/** A small workbook writer for the tests of lib/formats.js: real .xlsx bytes, written here so no binary sits in git. */
import { crc32, deflateRawSync } from "node:zlib";

/** Files by name as a zip. */
export function zipOf(files) {
  const parts = [], dir = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text), packed = deflateRawSync(raw), n = Buffer.from(name), h = Buffer.alloc(30), d = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(crc32(raw), 14); h.writeUInt32LE(packed.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(20, 6); d.writeUInt16LE(8, 10); d.writeUInt32LE(crc32(raw), 16); d.writeUInt32LE(packed.length, 20); d.writeUInt32LE(raw.length, 24); d.writeUInt16LE(n.length, 28); d.writeUInt32LE(at, 42);
    parts.push(h, n, packed); dir.push(d, n);
    at += h.length + n.length + packed.length;
  }
  const list = Buffer.concat(dir), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(dir.length / 2, 8); end.writeUInt16LE(dir.length / 2, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, list, end]));
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const col = (i) => (i >= 26 ? col(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
/**
 * A date cell: { day: "2026-01-31" }. A code shown with its zeros: { code: 7, zeros: 5 }, or as INV-00007: { code: 7, inv: true }.
 * A percent, kept as its fraction: { percent: 7 }. A failed formula: { error: "#N/A" }; one never worked out: { formula: "B2*C2" }. Numbers and words as they are.
 * merges: the cells drawn as one, by sheet: { Sheet1: ["A2:A4"] }.
 */
export function xlsxOf(sheets, { hidden = [], from1904 = false, merges = {} } = {}) {
  const shared = [], names = Object.keys(sheets);
  const str = (s) => { let i = shared.indexOf(s); if (i < 0) i = shared.push(s) - 1; return i; };
  const cell = (v, r, c) => {
    const ref = `${col(c)}${r + 1}`;
    if (v == null || v === "") return "";
    if (typeof v === "number") return `<c r="${ref}"><v>${v}</v></c>`;
    if (v.day) return `<c r="${ref}" s="1"><v>${(Date.parse(v.day) - Date.UTC(1899, 11, 30)) / 86400000 - (from1904 ? 1462 : 0)}</v></c>`;
    if (v.zeros) return `<c r="${ref}" s="2"><v>${v.code}</v></c>`;
    if (v.inv) return `<c r="${ref}" s="3"><v>${v.code}</v></c>`;
    if (v.percent != null) return `<c r="${ref}" s="4"><v>${v.percent / 100}</v></c>`;
    if (v.error) return `<c r="${ref}" t="e"><f>X1</f><v>${v.error}</v></c>`;
    if (v.formula) return `<c r="${ref}"><f>${v.formula}</f></c>`;
    return `<c r="${ref}" t="s"><v>${str(v)}</v></c>`;
  };
  const files = {
    "xl/workbook.xml": `<workbook xmlns:r="r"><workbookPr date1904="${from1904 ? 1 : 0}"/><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}"${hidden.includes(n) ? ' state="hidden"' : ""} r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships>${names.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`,
    "xl/styles.xml": `<styleSheet><numFmts count="2"><numFmt numFmtId="164" formatCode="00000"/><numFmt numFmtId="165" formatCode="&quot;INV-&quot;00000"/></numFmts><cellXfs count="5"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="10"/></cellXfs></styleSheet>`,
  };
  names.forEach((n, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet><sheetData>${sheets[n].map((row, r) => (row.length ? `<row r="${r + 1}">${row.map((v, c) => cell(v, r, c)).join("")}</row>` : "")).join("")}</sheetData>${merges[n] ? `<mergeCells>${merges[n].map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : ""}</worksheet>`; });
  files["xl/sharedStrings.xml"] = `<sst>${shared.map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join("")}</sst>`;
  return zipOf(files);
}
