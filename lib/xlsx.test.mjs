// The spreadsheet writer (lib/xlsx.js): what it writes is read back by the reader the owner's own files go through
// (lib/formats.js), and by a second program where this machine has one.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { readFile } from "./formats.js";
import { sheetNames, xlsxBytes } from "./xlsx.js";

const C = (label, type = "text", unit = null) => ({ label, type, unit });
const BOOK = [{ name: "Past due", columns: [C("Who"), C("Due", "date"), C("Owed", "number", "$"), C("Late", "number", "days"), C("Margin", "number", "%"), C("Month", "month"), C("Rush", "yes/no")],
  rows: [["Ann & Bo's <Shop>", "2026-01-31", 1234.5, 12, 12.3, "2026-11", true], ["=HYPERLINK(\"http://x\")", "2026-02-30", -5, 0, null, "No value", false], ["+1 555", null, 0.0425, 1, 7, null, null], ["-10% rod", "1899-01-01", 3, 2, 0, null, null], ["@home", "", 4, 2, 0, null, null], ["007", "2026-12-31", 4, 2, 0, null, null], ["", "2026-12-31", 4, 2, 0, null, null], ["tab\u0001bed\nline", null, null, null, null, null, null]] }];

test("numbers are numbers, dates are dates and words are words, read back by the app's own reader", async () => {
  const { sheets } = await readFile(xlsxBytes(BOOK), { apart: true });
  const { text } = sheets[0];
  assert.equal(sheets[0].name, "Past due");
  assert.match(text, /2026-01-31/); assert.match(text, /1234\.5/); assert.match(text, /2026-11-01/); assert.match(text, /Ann & Bo's <Shop>/);
  assert.match(text, /2026-02-30/, "a day that is none is kept as it was written"); assert.match(text, /\b007\b/, "a code keeps its zeros");
  assert.match(text, /=HYPERLINK/, "what the business wrote is not changed");
  // the format writes a character by its number as _x0041_, so a part that is called that is written another way
  const part = await readFile(xlsxBytes([{ name: "x", columns: [C("Part")], rows: [["_x0041_ part"]] }]), { apart: true });
  assert.equal(part.sheets[0].text.trim(), "Part\n_x0041_ part");
});

test("a cell that starts as a formula would is words and stays words: never a formula, and marked so an edit keeps it", () => {
  const zip = Buffer.from(xlsxBytes([{ name: "x", columns: [C("Who")], rows: ["=1+1", "+1", "-1", "@a", "\tb", "\rc", "fine"].map((v) => [v]) }]));
  const py = `import sys,zipfile,re\nx=zipfile.ZipFile(sys.argv[1]).read("xl/worksheets/sheet1.xml").decode()\nprint(len(re.findall("<f[ >]",x)), len(re.findall('s="2" t="inlineStr"',x)))`;
  const dir = mkdtempSync(path.join(tmpdir(), "xlsx-"));
  try { writeFileSync(path.join(dir, "a.xlsx"), zip); assert.equal(execFileSync("python3", ["-I", "-c", py, path.join(dir, "a.xlsx")]).toString().trim(), "0 6"); } finally { rmSync(dir, { recursive: true }); }
});

test("sheet names are ones a spreadsheet takes", () => {
  const names = sheetNames(["Past due: [all] / 2026?", "x".repeat(40), "x".repeat(40), "PAST DUE", "past due", "'quoted'", "", "History"]);
  assert.deepEqual(names.slice(3), ["PAST DUE", "past due (2)", "quoted", "Sheet 1", "History 1"]);
  assert.ok(names.every((n) => n.length <= 31 && !/[[\]:*?/\\]/.test(n)));
  assert.equal(new Set(names.map((n) => n.toLowerCase())).size, names.length);
  // cut at the 31st character: never ending in an apostrophe or in half a character, and still no two the same
  const cut = sheetNames(["Lists of every customer of Ann's shop", "Customers who went quiet in Q4\u{1F680} a", "Customers who went quiet in Q4\u{1F916} b"]);
  assert.deepEqual(cut, ["Lists of every customer of Ann", "Customers who went quiet in Q4", "Customers who went quiet in (2)"]);
});

test("another program opens it with the same values", { skip: spawnSync("python3", ["-c", "import openpyxl"]).status !== 0 && "openpyxl is not on this machine" }, () => {
  const dir = mkdtempSync(path.join(tmpdir(), "xlsx-"));
  const py = `import sys,json,openpyxl\ns=openpyxl.load_workbook(sys.argv[1]).active\nprint(json.dumps([[str(c.value) if c.value is not None else None, c.data_type, c.number_format, bool(c.quotePrefix)] for c in s[2]]+[[s["A3"].value, s["A3"].data_type, s.freeze_panes, s["A3"].quotePrefix]]))`;
  try {
    writeFileSync(path.join(dir, "a.xlsx"), xlsxBytes(BOOK));
    const cells = JSON.parse(execFileSync("python3", ["-c", py, path.join(dir, "a.xlsx")]).toString());
    assert.deepEqual(cells.map((c) => c.slice(0, 2)), [["Ann & Bo's <Shop>", "s"], ["2026-01-31 00:00:00", "d"], ["1234.5", "n"], ["12", "n"], ["0.123", "n"], ["2026-11-01 00:00:00", "d"], ["Yes", "s"], ['=HYPERLINK("http://x")', "s"]]);
    assert.deepEqual(cells[7].slice(2), ["A2", true]);
  } finally { rmSync(dir, { recursive: true }); }
});
