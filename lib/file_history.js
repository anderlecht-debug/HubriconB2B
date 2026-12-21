/**
 * A newer file joins what the owner sent before (docs/build/ONTOLOGY.md, "A newer file adds, it never erases"). "This
 * week's invoices" used to take the place of two years of them. Now the lines of a dated file are set beside the lines
 * already here, and each one is new, here already, or a newer word on one that is here:
 *
 *   the same line        here once, however many files carry it; a due or a paid date the newer file knows is taken
 *   the same invoice     read as the newer file has it, unless the newer file only holds some of the same lines
 *   the same days again  a file that holds nearly all of a stretch of days is that stretch exported again, so a line of
 *                        it that is gone (a voided invoice) goes. The first and last day may be half a day: nothing goes
 *   everything else      stays
 *
 * What is a picture of one moment (a stock count, purchase orders, what customers owe) still takes the last one's place.
 *
 *   addFile(before, got) -> { name, rows, note }     before: { name, rows } | null, got: { kind, name, rows }
 *
 * A line added keeps where it came from: from: { file, line }, its own file's name and line. Its `line` counts on from
 * the last one here, so no two lines share a number. Pure.
 */
import { businessKey, oneSpelling } from "./importer.js";

const fold = (s) => String(s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
/** What each kind of dated file calls the day, who it is with and the words of a line. */
const DATED = {
  invoices: { day: "when", who: "who", words: (r) => fold(r.code) + fold(r.what), newer: ["due", "paid"] },
  bills: { day: "when", who: "supplier", words: (r) => fold(r.code) + fold(r.what), newer: [] },
  statement: { day: "date", who: null, words: (r) => fold(r.description), newer: [] },
};
/** How much of a stretch of days a newer file must hold to be that stretch exported again. */
const AGAIN = 0.9;
const n = (x) => x.toLocaleString("en-US");

/** Each new line's match among the old, by each key in turn, every old line matched once. new index -> old index */
function pair(old, fresh, keys) {
  const to = new Map(), used = new Set();
  for (const key of keys) {
    const at = new Map();
    old.forEach((r, i) => { if (!used.has(i)) { const k = key(r); (at.get(k) ?? at.set(k, []).get(k)).push(i); } });
    for (const list of at.values()) list.reverse();
    fresh.forEach((r, j) => { if (to.has(j)) return; const i = at.get(key(r))?.pop(); if (i != null) { to.set(j, i); used.add(i); } });
  }
  return { to, used };
}

export function addFile(before, got) {
  const def = DATED[got.kind], old = before?.rows ?? [], fresh = got.rows, name = got.name;
  if (!def || !old.length) return { name, rows: fresh, note: null };
  const day = (r) => r[def.day], who = (r) => (def.who ? businessKey(r[def.who]) : "");
  // an invoice's number counts only where both files number their lines
  const numbered = got.kind === "invoices" && old.some((r) => r.invoice) && fresh.some((r) => r.invoice);
  const no = (r) => (numbered ? fold(r.invoice) : "");
  const money = (r) => [day(r), who(r), no(r), r.cents].join("|");
  // the same words first; then the same day, customer and amount, for a system that words its items another way now
  const { to, used } = pair(old, fresh, [(r) => `${money(r)}|${r.qty ?? ""}|${def.words(r)}`, (r) => `${money(r)}|${def.words(r)}`, money]);

  const gone = new Set();
  if (numbered) {
    // the same invoice, corrected: a line of it nobody had before means its old lines give way
    const by = new Map();
    fresh.forEach((r, j) => { if (r.invoice && !to.has(j)) (by.get(no(r)) ?? by.set(no(r), []).get(no(r))).push(r); });
    old.forEach((r, i) => { if (r.invoice && !used.has(i) && by.get(no(r))?.some((x) => who(x) === who(r) || day(x) === day(r))) gone.add(i); });
  }
  const days = fresh.map(day).sort(), first = days[0], last = days.at(-1);
  const inside = old.map((r, i) => i).filter((i) => day(old[i]) > first && day(old[i]) < last && !gone.has(i));
  if (inside.length && inside.filter((i) => used.has(i)).length >= inside.length * AGAIN) for (const i of inside) if (!used.has(i)) gone.add(i);

  const kept = old.map((r) => ({ ...r }));
  for (const [j, i] of to) for (const [k, v] of Object.entries(fresh[j])) {
    if (k !== "line" && v != null && (kept[i][k] == null || def.newer.includes(k))) kept[i][k] = v;
  }
  const after = old.reduce((m, r) => Math.max(m, r.line ?? 0), 0);
  const added = fresh.filter((_, j) => !to.has(j)).map((r) => ({ ...r, line: after + r.line, from: { file: name, line: r.line } }));
  const stay = kept.filter((_, i) => !gone.has(i));
  // nothing of the old file is left: this file is the file
  if (!stay.length) return { name, rows: fresh, note: null };
  const rows = [...stay, ...added];
  if (def.who) oneSpelling(rows, def.who);
  rows.sort((a, b) => (day(a) < day(b) ? -1 : day(a) > day(b) ? 1 : a.line - b.line));

  const base = String(before.name ?? "your file").replace(/ and \d+ (?:newer|more) files?$/, ""), files = new Set(rows.flatMap((r) => (r.from ? [r.from.file] : []))).size;
  const note = !added.length ? `Every line was here already, so nothing was counted twice. You have ${n(rows.length)} in all.`
    : `${added.length === fresh.length ? "They join" : `${n(added.length)} ${added.length === 1 ? "is" : "are"} new, and join${added.length === 1 ? "s" : ""}`} what you sent before: ${n(rows.length)} in all.`;
  return { name: files ? `${base} and ${files} newer file${files === 1 ? "" : "s"}` : base, rows, note };
}
