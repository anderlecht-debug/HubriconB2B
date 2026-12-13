/**
 * A move as the referee takes it: engine/src/hubricon_engine/referee.py `check`, line for line, so a
 * move a client's own AI proposed (propose_move, retired from the connector on 2026-12-12; scripts/mcp-proposals.mjs
 * still reads the proposals stored before) is refused or accepted exactly as
 * `hubricon call <client> --file move.json` would refuse or accept it. lib/mcp/move.golden.json,
 * written by the engine (engine/scripts/move_golden.py), holds the two together case for case.
 *
 *   check(move, today) -> the tidied move, or throws MoveError naming every problem at once
 */
import { readFileSync } from "node:fs";

const GRADES = JSON.parse(readFileSync(new URL("./grades.golden.json", import.meta.url), "utf8"));
const KINDS = Object.fromEntries(GRADES.kinds.map((k) => [k.key, k.word]));
const CALLABLE = GRADES.callable;
const WINDOW_WEEKS = GRADES.window_weeks;

export const MOVE_KINDS = ["price", "cost", "other"];
export const PER = ["month", "once"];
export const FIELDS = ["kind", "move", "expected_usd", "low_usd", "high_usd", "per", "grade", "rests_on"];
const GRADE_FIELDS = ["kind", "on", "by"];
const ROW_FIELDS = ["file", "lines", "says"];
export const MAX_TEXT = 500;
export const MAX_ROWS = 50;

export class MoveError extends Error {
  constructor(problems) {
    super(problems.join("; "));
    this.problems = problems;
  }
}

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
const money = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const repr = (k) => `'${k}'`;
/**
 * Python's round(x, 2): the exact binary value rounded to the cent, a true tie to even. x * 100
 * can manufacture a tie (2.675 * 100 is 267.5 in floating point though 2.675 is stored just below
 * it), so the tie is read from the exact decimal expansion, which toFixed gives up to 100 digits.
 */
export function round2(x) {
  const exact = Math.abs(x).toFixed(60);
  const [whole, frac] = exact.split(".");
  if (/^50*$/.test(frac.slice(2))) {
    const cents = BigInt(whole) * 100n + BigInt(frac.slice(0, 2));
    const even = cents % 2n === 0n ? cents : cents + 1n;
    return (x < 0 ? -1 : 1) * Number(even) / 100;
  }
  return Number(x.toFixed(2));
}

/** grades.parse: a key from a key or the Record's word ("price realised", "price-realised"), or null. */
export function gradeKey(word) {
  const w = String(word ?? "").trim().toLowerCase().replace(/[-_]/g, " ").split(/\s+/).filter(Boolean).join(" ");
  for (const [key, said] of Object.entries(KINDS)) if (w === key.replace(/_/g, " ") || w === said) return key;
  return null;
}

const dayNumber = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;
/** date.fromisoformat for YYYY-MM-DD: the day, or null. */
function isoDate(v) {
  const s = String(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? s : null;
}

export function check(move, today) {
  if (!isObj(move)) throw new MoveError(["the file must hold one JSON object"]);
  const problems = Object.keys(move).filter((k) => !FIELDS.includes(k)).map((k) => `unknown key ${repr(k)}: the keys are ${FIELDS.join(", ")}`);
  const kind = move.kind;
  if (!MOVE_KINDS.includes(kind)) problems.push('kind: "price" (what he charges), "cost" (what he pays) or "other"');
  const words = text(move.move);
  if (!words) problems.push("move: the move in words, as the owner will read it");
  else if (words.length > MAX_TEXT) problems.push(`move: at most ${MAX_TEXT} characters`);
  const m = Object.fromEntries(["expected_usd", "low_usd", "high_usd"].map((k) => [k, money(move[k])]));
  for (const [k, v] of Object.entries(m)) if (v === null) problems.push(`${k}: a number of dollars`);
  if (!Object.values(m).includes(null) && !(m.low_usd <= m.expected_usd && m.expected_usd <= m.high_usd)) {
    problems.push("the range: low_usd ≤ expected_usd ≤ high_usd");
  }
  if (!PER.includes(move.per)) problems.push('per: "month" or "once"');

  const grade = move.grade;
  let cleanGrade = {};
  if (!isObj(grade)) problems.push("grade: {kind, on, by}");
  else {
    for (const k of Object.keys(grade)) if (!GRADE_FIELDS.includes(k)) problems.push(`grade: unknown key ${repr(k)}`);
    const g = gradeKey(grade.kind);
    if (!CALLABLE.includes(g)) problems.push(`grade.kind: one of ${CALLABLE.map((k) => `${k} (${KINDS[k]})`).join(", ")}`);
    const on = text(grade.on);
    if (!on) problems.push("grade.on: what the grade will be measured on");
    else if (on.length > MAX_TEXT) problems.push(`grade.on: at most ${MAX_TEXT} characters`);
    const by = isoDate(grade.by);
    if (!by) problems.push("grade.by: the day the grade is due, YYYY-MM-DD");
    const t = dayNumber(today);
    if (by && dayNumber(by) <= t) problems.push("grade.by: a day after today");
    else if (by && g === "price_realised" && dayNumber(by) < t + 7 * WINDOW_WEEKS) {
      problems.push(`grade.by: at least ${WINDOW_WEEKS} weeks from today, since a price realised grade compares ${WINDOW_WEEKS} weeks after the change with ${WINDOW_WEEKS} weeks before`);
    } else if (by && dayNumber(by) > t + 366) problems.push("grade.by: within a year");
    cleanGrade = { kind: g, on, by };
  }

  const rows = move.rests_on;
  const cleanRows = [];
  if (!Array.isArray(rows) || !rows.length) problems.push("rests_on: at least one row of his own files the call rests on");
  else if (rows.length > MAX_ROWS) problems.push(`rests_on: at most ${MAX_ROWS} rows`);
  else {
    rows.forEach((r, i0) => {
      const i = i0 + 1;
      if (!isObj(r)) { problems.push(`rests_on[${i}]: {file, lines, says}`); return; }
      for (const k of Object.keys(r)) if (!ROW_FIELDS.includes(k)) problems.push(`rests_on[${i}]: unknown key ${repr(k)}`);
      const f = text(r.file), says = text(r.says), lines = r.lines;
      if (!f) problems.push(`rests_on[${i}].file: which file`);
      if (!says) problems.push(`rests_on[${i}].says: what the row says`);
      if (lines != null && !(Array.isArray(lines) && lines.length && lines.every((n) => Number.isInteger(n) && n > 0))) {
        problems.push(`rests_on[${i}].lines: a list of line numbers`);
      }
      cleanRows.push({ file: f, says, ...(Array.isArray(lines) && lines.length ? { lines } : {}) });
    });
  }
  if (problems.length) throw new MoveError(problems);
  return {
    kind, move: words, expected_usd: round2(m.expected_usd), low_usd: round2(m.low_usd), high_usd: round2(m.high_usd), per: move.per,
    grade: cleanGrade, rests_on: cleanRows,
  };
}
