/**
 * A spreadsheet of rows a piece has on its screen (docs/build/BUILDER.md, section 10): hub.sheet. The rows are ones this person was given by hub.read,
 * so what they may not see was never in them. What each column holds comes from the map or the piece's own kinds, else from the values. The file is
 * made by lib/xlsx.js through lib/get_out.js: numbers are numbers, days are days, and words that read as a formula stay words.
 *
 *   sheetFile(raw, { name, manifest, map, others, business, day })   -> { name, file: base64 } or { say }
 * Pure: no clock, no storage.
 */
import { fileOf } from "../get_out.js";
import { shapeOf } from "./manifest.js";
import { isTime, timeWords } from "./time.js";

/** answer: an answer from the live server holds 4.5 MB (docs/build/OUT.md). */
export const MOST = { rows: 20000, columns: 60, answer: 4_000_000 };
const ISO = /^\d{4}-\d\d-\d\d$/, own = (o, k) => o != null && Object.hasOwn(o, k), tidy = (s, max) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
/** The property a column names, where every kind this piece uses that has one by that name agrees on it. */
function propOf(of, manifest, map, others) {
  const shape = shapeOf(map, [...others, manifest]), all = [...new Set([...manifest.adds.map((k) => k.id), ...Object.keys(manifest.reads)])].map((k) => shape.propertiesOf(k)).map((p) => (own(p, of) ? p[of] : null)).filter(Boolean);
  return all.length && all.every((f) => f.type === all[0].type && (f.unit ?? null) === (all[0].unit ?? null)) ? { type: all[0].type, unit: all[0].unit ?? null } : null;
}
export function sheetFile(raw, { name, manifest, map, others = [], business = "", day = null }) {
  const cols = Array.isArray(raw?.columns) ? raw.columns : [], rows = Array.isArray(raw?.rows) ? raw.rows : [];
  if (!rows.length || !cols.length) return { say: "There are no lines to put in a spreadsheet." };
  if (rows.length > MOST.rows || cols.length > MOST.columns) return { say: `That is more than one file holds: ${MOST.rows.toLocaleString("en-US")} lines and ${MOST.columns} columns. Save fewer at a time.` };
  const cell = (v) => (typeof v === "number" ? (Number.isFinite(v) ? v : null) : typeof v === "boolean" || typeof v === "string" ? v : null), at = (i) => rows.map((r) => cell(Array.isArray(r) ? r[i] : null));
  const columns = [], values = [];
  cols.forEach((c, i) => {
    const vs = at(i), has = vs.filter((v) => v != null && v !== ""), prop = typeof c?.of === "string" ? propOf(c.of, manifest, map, others) : null, said = c?.type;
    let type = said === "money" || said === "number" ? "number" : ["date", "text"].includes(said) ? said : said === "time" ? "text" : prop?.type ?? null;
    if (type === "time") type = "text";
    if (!type) type = has.length && has.every((v) => typeof v === "number") ? "number" : has.length && has.every((v) => typeof v === "string" && ISO.test(v)) ? "date" : "text";
    columns.push({ label: tidy(c?.name, 200) || `Column ${i + 1}`, type, unit: said === "money" ? "$" : type === "number" ? prop?.unit ?? null : null, fine: true });
    // a number that came as words is one where the column says so
    values.push(type === "number" ? vs.map((v) => (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : v)) : vs.map((v) => (isTime(v) ? `${v.slice(0, 10)} ${timeWords(v)}` : v)));
  });
  const what = tidy(raw.name, 80) || name, got = fileOf({ name: day ? `${what} ${day}` : what, said: `Lines from ${name}, as they stood when it was saved.`, tables: [{ columns, rows: rows.map((_, r) => values.map((v) => v[r])) }], asOf: null }, { business });
  if (got.say) return { say: got.say }; if (got.parts > 1) return { say: "That is more than one file holds. Save fewer lines at a time." };
  const file = Buffer.from(got.bytes).toString("base64"); if (file.length > MOST.answer) return { say: "That is more than one file holds. Save fewer lines at a time." };
  return { name: got.name, file };
}
