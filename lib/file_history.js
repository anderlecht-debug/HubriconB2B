/**
 * A newer file joins what the owner sent before (docs/build/ONTOLOGY.md, "A newer file adds, it never erases"). "This
 * week's invoices" used to take the place of two years of them. Now the lines of a dated file are set beside the lines
 * already here, and each one is new, here already, or a newer word on one that is here:
 *
 *   the same line        here once, however many files carry it; a due or a paid date the newer file knows is taken
 *   a line changed       the same product on the same invoice at another figure: read as the newer file has it
 *   everything else      stays. A line is never taken out because a newer file lacks it: a file of one customer, one
 *                        product or one page of an invoice looks just like that
 *
 * What is a picture of one moment (a stock count, purchase orders, what customers owe) still takes the last one's place.
 *
 *   addFile(before, got) -> { name, rows, note }     before: { name, rows } | null, got: { kind, name, rows }
 *   takeOut(rows) -> rows                            the rows as they were before the last file joined them
 *   firstFile(name) -> the name of the file it all began with
 *
 * A line added keeps where it came from: from: { file, line }, its own file's name and line. Its `line` counts on from
 * the last one here, so no two lines share a number. What the last file did is marked on each line it touched, last:
 * "new" on one it brought, else what that line said before, so the owner can take a wrong file back out. Pure.
 */
import { businessKey, oneSpelling } from "./importer.js";

const fold = (s) => String(s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
/** The one word an item goes by where there is one: its code, or a name that is itself a code (WWR-035). */
const codeOf = (r) => fold(r.code) || (/\d/.test(r.what ?? "") && !/\s/.test(String(r.what).trim()) ? fold(r.what) : "");
const itemWords = (r) => fold(r.code) + fold(r.what);
/** What each kind of dated file calls the day, who it is with and the words of a line. */
const DATED = {
  invoices: { day: "when", who: "who", words: itemWords, newer: ["due", "paid"] },
  bills: { day: "when", who: "supplier", words: itemWords, newer: [] },
  statement: { day: "date", who: null, words: (r) => fold(r.description), newer: [] },
};
/** An invoice's number however a system or a spreadsheet writes it: INV-00100 and 100 are one. */
const numberOf = (r) => { const no = fold(r.invoice); return no.replace(/^\D+(?=\d)/, "").replace(/^0+(?=.)/, ""); };
/** A changed line is looked for this near its old day: numbers that start again each month or year are other invoices. */
const NEAR = 7 * 86400000;
/** Enough lines that match in everything but their words to say the system words its items another way now. */
const REWORDED = 5;
const spanOf = (tags) => tags.reduce(([a, b], x) => [x.day < a ? x.day : a, x.day > b ? x.day : b], [tags[0].day, tags[0].day]);
/** The file it began with, out of "jan.csv and 2 newer files": a line with no from is that file's. */
export const firstFile = (name) => (name == null ? null : String(name).replace(/ and \d+ newer files?$/, ""));
const n = (x) => x.toLocaleString("en-US");

const unmarked = ({ last, ...r }) => r;
/** The rows as they were before the last file joined them: its lines gone, and each line it changed saying what it said. */
export const takeOut = (rows) => rows.filter((r) => r.last !== "new").map(({ last, ...r }) => {
  for (const [k, v] of Object.entries(last ?? {})) if (v == null) delete r[k]; else r[k] = v;
  return r;
});

export function addFile(before, got) {
  const def = DATED[got.kind], old = before?.rows ?? [], fresh = got.rows, name = got.name;
  if (!def || !old.length || !fresh.length) return { name, rows: fresh, note: null };
  const tag = (r) => ({ day: r[def.day], no: got.kind === "invoices" && r.invoice ? numberOf(r) : "", id: r.whoNo ? fold(r.whoNo) : "", who: def.who ? businessKey(r[def.who]) : "", words: def.words(r), code: codeOf(r), qty: r.qty ?? "", cents: r.cents });
  const was = old.map(tag), is = fresh.map(tag);
  const [from, last] = spanOf(is), [wasFrom, wasLast] = spanOf(was);
  const to = new Map(), used = new Set();   // new line -> old line, and the old lines taken
  /** Each new line still without a match takes an old one, still free, of the same key. A line whose key is null sits out. */
  const pass = (key) => {
    const at = new Map();
    was.forEach((x, i) => { if (used.has(i) || x.day < from || x.day > last) return; const k = key(x, true); if (k != null) (at.get(k) ?? at.set(k, []).get(k)).push(i); });
    if (!at.size) return;
    for (const list of at.values()) list.reverse();
    is.forEach((x, j) => { const k = to.has(j) ? null : key(x, false), i = k == null ? undefined : at.get(k)?.pop(); if (i != null) { to.set(j, i); used.add(i); } });
  };
  // the same customer by number where both lines have one, else by name; the same invoice number where both have one
  const either = (own) => [(x) => own(x) || null, (x, isOld) => (isOld || !own(x) ? "" : null), (x, isOld) => (!isOld || !own(x) ? "" : null)];
  const nos = either((x) => x.no), ids = either((x) => x.id);
  const each = (rest) => { for (const no of nos) for (const id of ids) pass((x, isOld) => {
    const a = no(x, isOld), b = id(x, isOld), c = rest(x, isOld);
    return a == null || b == null || c == null ? null : [x.day, a, b || `=${x.who}`, x.cents, c].join("|");
  }); };
  each((x) => `${x.qty}|${x.words}`);
  each((x) => x.words);
  // one file says the item by its code, the other by its name, or both: the code is the same item
  pass((x) => (x.no && x.code ? [x.day, x.no, x.who, x.qty, x.cents, x.code].join("|") : null));

  // nearly every line of days both files cover matching in all but its words, which neither file shares: the system
  // calls its items something else now. A few alone prove nothing: they are other items at the same price
  const said = new Set(was.map((x) => x.words)), says = new Set(is.map((x) => x.words));
  const strange = is.filter((x, j) => !to.has(j) && !said.has(x.words) && x.day >= wasFrom && x.day <= wasLast).length;
  if (strange >= REWORDED) {
    const sure = to.size;
    each((x, isOld) => ((isOld ? says : said).has(x.words) ? null : x.qty));
    const found = [...to].slice(sure);
    if (found.length < Math.max(REWORDED, strange * 0.8)) for (const [j, i] of found) { to.delete(j); used.delete(i); }
  }
  // the same, once a line in the new words has already joined, so both files share some: the invoice's own number, day,
  // customer, count and amount have to agree, on nearly every line still without a match
  const left = is.filter((x, j) => !to.has(j) && x.no && x.day >= wasFrom && x.day <= wasLast).length;
  if (left >= REWORDED) {
    const sure = to.size;
    pass((x) => (x.no ? [x.day, x.no, x.who, x.qty, x.cents].join("|") : null));
    const found = [...to].slice(sure);
    if (found.length < Math.max(REWORDED, left * 0.8)) for (const [j, i] of found) { to.delete(j); used.delete(i); }
  }

  // a line changed: the same product on the same invoice, near the same day, at another figure of the same sign. An
  // invoice cut in two where one file ends and the next begins is not a change
  const edges = (rows, tags) => { let lo = 0, hi = 0; rows.forEach((r, i) => { if (r.line < rows[lo].line) lo = i; if (r.line > rows[hi].line) hi = i; }); return [tags[lo].no, tags[hi].no]; };
  const oldEnds = edges(old, was), newEnds = edges(fresh, is), changed = new Map();
  // cut in two: one file ends in it and the other begins in it, they share nothing else, and the newer one goes on past it
  // (the last invoice sent again by itself is a correction)
  const cut = to.size || newEnds[0] === newEnds[1] ? null : oldEnds[1] === newEnds[0] ? newEnds[0] : oldEnds[0] === newEnds[1] ? newEnds[1] : null;
  const line = (words) => (x) => (words(x) && x.no && x.no !== cut ? [x.no, x.who, words(x), x.cents < 0].join("|") : null);
  // by its words, then by its code, for a file that says the item the other way
  for (const key of [line((x) => x.words), line((x) => x.code)]) {
    const at = new Map(), held = new Set(changed.values());
    was.forEach((x, i) => { const k = used.has(i) || held.has(i) ? null : key(x); if (k) (at.get(k) ?? at.set(k, []).get(k)).push(i); });
    is.forEach((x, j) => {
      const list = to.has(j) || changed.has(j) ? null : at.get(key(x)), k = list?.findIndex((i) => Math.abs(Date.parse(was[i].day) - Date.parse(x.day)) <= NEAR) ?? -1;
      if (k >= 0) changed.set(j, list.splice(k, 1)[0]);
    });
  }

  const rows = old.map(unmarked), before_ = rows.map((r) => ({ ...r }));
  for (const [j, i] of to) for (const [k, v] of Object.entries(fresh[j])) {
    if (k !== "line" && v != null && (rows[i][k] == null || def.newer.includes(k))) rows[i][k] = v;
  }
  // a corrected price with no part of a cent does not keep the part the old one had
  for (const [j, i] of changed) Object.assign(rows[i], rows[i].unitExact != null ? { unitExact: null } : {}, fresh[j], old[i].code && fold(fresh[j].what) === fold(old[i].code) ? { what: old[i].what } : {}, { line: old[i].line }, { from: { file: name, line: fresh[j].line } });
  const after = old.reduce((m, r) => Math.max(m, r.line ?? 0), 0);
  let added = 0;
  fresh.forEach((r, j) => { if (!to.has(j) && !changed.has(j)) { rows.push({ ...r, line: after + r.line, from: { file: name, line: r.line }, last: "new" }); added++; } });
  if (def.who) oneSpelling(rows, def.who);
  before_.forEach((r, i) => {
    const had = Object.keys(rows[i]).filter((k) => rows[i][k] !== r[k]).map((k) => [k, r[k] ?? null]);
    if (had.length) rows[i].last = Object.fromEntries(had);
  });
  rows.sort((a, b) => (a[def.day] < b[def.day] ? -1 : a[def.day] > b[def.day] ? 1 : a.line - b.line));

  const c = changed.size, parts = [];
  if (added) parts.push(added === fresh.length ? (added === 1 ? "It joins what you sent before" : "They join what you sent before") : `${n(added)} ${added === 1 ? "is new and joins" : "are new and join"} what you sent before`);
  if (c) parts.push(`${n(c)} ${c === 1 ? "line you had is" : "lines you had are"} now as this file has ${c === 1 ? "it" : "them"}`);
  if (!parts.length) parts.push("Every line was here already, so nothing was counted twice");
  // an invoice voided since, or a file that leaves some customers out: the two look alike, so the owner is told
  const missing = was.filter((x, i) => x.day > from && x.day < last && !used.has(i)).length - c, same = to.size + c;
  if (missing > 0 && missing < same) parts.push(`${n(missing)} line${missing === 1 ? "" : "s"} you sent before for those days ${missing === 1 ? "is" : "are"} not in this file, and stay${missing === 1 ? "s" : ""}`);
  const base = firstFile(before.name ?? "your file"), files = new Set(rows.flatMap((r) => (r.from ? [r.from.file] : []))).size;
  return { name: files ? `${base} and ${files} newer file${files === 1 ? "" : "s"}` : base, rows, note: `${parts.join(". ")}. You have ${n(rows.length)} in all.` };
}
