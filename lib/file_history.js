/**
 * A newer file joins what the owner sent before (docs/build/ONTOLOGY.md, "A newer file adds, it never erases"). "This
 * week's invoices" used to take the place of two years of them. Now the lines of a dated file are set beside the lines
 * already here, and each one is new, here already, or a newer word on one that is here:
 *
 *   the same line        here once, however many files carry it; a due or a paid date the newer file knows is taken
 *   a line changed       the same product for the same customer, on the same day, under the same number, at another figure: read
 *                        as the newer file has it. Under a clear heading ("Invoice No") the day may have moved by up to a week
 *   it may be either     the same number and product farther apart, or under a heading that only suggests a number, or no number
 *                        at all: a correction and a second order look alike, so the owner is asked. Until they say, both count
 *   everything else      stays. A line is never taken out because a newer file lacks it: a file of one customer, one
 *                        product or one page of an invoice looks just like that
 *
 * What is a picture of one moment (a stock count, purchase orders, what customers owe) still takes the last one's place.
 *
 *   addFile(before, got) -> { name, rows, note, gone?, did }     before: { name, rows } | null, got: { kind, name, rows }
 *     did: { added, changed, here, stay, spelled } as counted here, not there where it took the last one's place or came first.
 *     did.unsure: [{ line, who, what, day, wasDay, cents, wasCents, no? }], lines that may each correct the one you had or be
 *     another beside it. Nobody can tell from the file, so the owner is asked first (lib/owner_route.js), and
 *     their answers are the third argument, addFile(before, got, { 12: true }): the file's line 12 corrects the one there
 *     A fourth, what they said of a heading that only suggests a number (lib/number_said.js). One nobody has been asked about,
 *     whose numbers come back on another day, is used for neither the old lines nor the new: a line is never lost to it. A
 *     fifth, the headings they have said it of twice (surely)
 *   unsureAsk(unsure) -> { say, fixes: [{ line, said }] }, that question in words. fixesIn(picks) -> their answers, for addFile
 *   takeOut(rows) -> rows                            the rows as they were before the last file joined them
 *     gone: whole invoices the newer file leaves out of the days it covers, [{ no, who, day, cents }]
 *   voidGone(rows, gone) -> rows, those invoices at nothing, as the owner says they were voided
 *   firstFile(name) -> the name of the file it all began with
 *
 * A line added keeps where it came from: from: { file, line }, its own file's name and line. Its `line` counts on from
 * the last one here, so no two lines share a number. What the last file did is marked on each line it touched, last:
 * "new" on one it brought, else what that line said before, so the owner can take a wrong file back out. A line that takes
 * another's place keeps the whole of it, over: { by, row }, out of every sum (lib/number_said.js). Pure.
 */
import { businessKey, norm, onceEach, oneSpelling } from "./importer.js";
import { ANOTHER_YEAR, cameBack, daysApart, kept, unsaid } from "./number_said.js";

const fold = (s) => String(s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const itemWords = (r, folded) => folded(r.code) + folded(r.what);
/** What each kind of dated file calls the day, who it is with and the words of a line. */
const DATED = {
  invoices: { day: "when", who: "who", words: itemWords, newer: ["due", "paid", "owing"] },
  bills: { day: "when", who: "supplier", words: itemWords, newer: [] },
  statement: { day: "date", who: null, words: (r, folded) => folded(r.description), newer: [] },
};
/** An invoice's or a bill's number however a system or a spreadsheet writes it: INV-00100 and 100 are one. */
const numberOf = (r) => { const no = fold(r.invoice ?? r.bill); return no.replace(/^\D+(?=\d)/, "").replace(/^0+(?=.)/, ""); };
/** The letters it starts with: N9802 and 9802 weeks apart are two numbers, on one day one written two ways. */
const lettersOf = (r) => /^\D*/.exec(fold(r.invoice ?? r.bill))[0];
/** An invoice under a clear number, dated again this near its old day, is still that invoice. */
const NEAR = 7, off = (a, b) => daysApart(a.day, b.day);
/** Of a file's numbers, this many and more than half say something of the column, not of the lines. */
const most = (some, all, least) => some.size >= least && some.size * 2 > all.size;
/** Enough lines that match in everything but their words to say the system words its items another way now. */
const REWORDED = 5;
const spanOf = (tags) => tags.reduce(([a, b], x) => [x.day < a ? x.day : a, x.day > b ? x.day : b], [tags[0].day, tags[0].day]);
/** The file it began with, out of "jan.csv and 2 newer files": a line with no from is that file's. */
export const firstFile = (name) => (name == null ? null : String(name).replace(/ and \d+ newer files?$/, ""));
const n = (x) => x.toLocaleString("en-US");

const unmarked = (row) => { if (!("last" in row)) return { ...row }; const { last, ...r } = row; return r; };
/** The rows as they were before the last file joined them: its lines gone, and each line it changed saying what it said. */
export const takeOut = (rows) => rows.filter((r) => r.last !== "new").map(({ last, ...r }) => {
  for (const [k, v] of Object.entries(last ?? {})) if (v == null) delete r[k]; else r[k] = v;
  return r;
});

/** The invoices a newer file left out, said to be voided: each line at nothing, marked so taking the file out brings it back. */
export function voidGone(rows, gone) {
  const said = new Set(gone.map((g) => `${g.no}|${g.who}|${g.day}`));
  return rows.map((r) => (r.last !== "new" && r.cents && said.has(`${r.invoice}|${r.who}|${r.when}`) ? { ...r, cents: 0, ...(r.qty != null ? { qty: 0 } : {}), last: { cents: r.cents, ...(r.qty != null ? { qty: r.qty } : {}), ...r.last } } : r));
}

const usd = (c) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dayOf = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
/** Every one of them, however many: a correction and a second order can stand side by side, and only the owner knows which is which. */
export function unsureAsk(unsure) {
  const one = unsure.length === 1, said = (x) => `${x.who}, ${x.what}${x.no ? `, ${x.no}` : ""}: you had ${usd(x.wasCents)} on ${dayOf(x.wasDay)}. This file says ${usd(x.cents)}${x.day === x.wasDay ? "" : ` on ${dayOf(x.day)}`}.`;
  const why = unsure.every((x) => x.no) ? `with the same number on ${one ? "it" : "each"}, so ${one ? "it is" : "each is"} the old one put right or a second one` : `and I can't tell whether ${one ? "it is" : "each is"} the old one put right or a second one`;
  return { say: `${one ? "One line in this file looks" : `${n(unsure.length)} lines in this file look`} like ${one ? "one" : "lines"} you sent before, at another figure or on another day, ${why}. Nothing is kept yet. Tell me, then read the file.`,
    fixes: unsure.map((x) => ({ line: x.line, said: `${said(x)} Same one, or two?` })) };
}
export const fixesIn = (picks) => Object.fromEntries(Object.entries(picks ?? {}).filter(([k, v]) => /^fix_(?:\d+|all)$/.test(k) && /^(?:yes|no)$/.test(v)).map(([k, v]) => [k.slice(4), v === "yes"]));

export function addFile(before, got, fixes = {}, answers = {}, sure = []) {
  const def = DATED[got.kind], doubt = def ? cameBack(got.kind, before?.rows, got.rows, answers, sure) : null, use = (rows) => (doubt ? unsaid(rows, got.kind, doubt.heading) : rows);
  const old = use(before?.rows ?? []), fresh = use(got.rows), name = got.name;
  if (!def || !old.length || !fresh.length) return { name, rows: fresh, note: null };
  const folded = onceEach(fold), keyed = onceEach(businessKey);
  // the codes either file uses: a line with only a name that is one of them (Item: WWR-035) says that item, and so does one with
  // only the name of a single code (Hinge, brass). A name two codes share says neither
  const names = new Map(), named = new Map();
  for (const r of def.who ? [...fresh, ...old] : []) if (r.code) {
    const c = folded(r.code), w = folded(r.what);
    names.set(c, r);
    if (w && w !== c) named.set(w, named.has(w) && named.get(w) !== c ? null : c);
  }
  const codeOf = (r) => { const c = folded(r.code) || folded(r.what); return names.has(c) ? c : named.get(c) ?? ""; };
  // a line that says a known item by its code or its name alone is given both, as the owner knows it
  const sayItem = (r) => { const k = r.code ? null : names.get(codeOf(r)); return k ? { code: k.code, ...(folded(k.what) !== folded(r.what) ? { what: k.what } : {}) } : {}; };
  const tag = (r) => ({ day: r[def.day], no: r.invoice ?? r.bill ? numberOf(r) : "", pre: lettersOf(r), id: r.whoNo ? folded(r.whoNo) : "", who: def.who ? keyed(r[def.who]) : "", words: def.words(r, folded), code: codeOf(r), qty: r.qty ?? "", cents: r.cents });
  const was = old.map(tag), is = fresh.map(tag);
  const [from, last] = spanOf(is), [wasFrom, wasLast] = spanOf(was);
  const to = new Map(), used = new Set();   // new line -> old line, and the old lines taken
  /** Each new line still without a match takes an old one, still free, of the same key. A line whose key is null sits out. */
  const pass = (key) => {
    if (to.size === is.length) return;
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
  pass((x) => (x.code ? [x.day, x.no, x.who, x.qty, x.cents, x.code].join("|") : null));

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

  // a line changed: the same product, customer and number at another figure. On the same day it is that invoice as the newer file
  // has it. Farther off, or under a heading that only suggests a number, it is only taken so where the owner says it is
  const changed = new Map(), asked = [], numbers = new Set(is.filter((x) => x.no).map((x) => x.no)), apart = [], moved = [];
  const line = (words) => (x) => (words(x) && x.no ? [x.no, x.who, words(x), x.cents < 0].join("|") : null);
  // by its words, then by its code, for a file that says the item the other way; the same day before any other
  const met = new Set(used);
  for (const near of [true, false]) for (const key of [line((x) => x.words), line((x) => x.code)]) {
    const at = new Map();
    was.forEach((x, i) => { const k = met.has(i) ? null : key(x); if (k) (at.get(k) ?? at.set(k, []).get(k)).push(i); });
    if (at.size) is.forEach((x, j) => {
      if (to.has(j) || changed.has(j) || asked.some((a) => a.j === j)) return;
      const list = (at.get(key(x)) ?? []).filter((i) => !met.has(i) && (near ? was[i].day === x.day : off(was[i], x) <= NEAR || was[i].pre === x.pre));
      if (!list.length) return;
      const i = list.reduce((a, b) => (off(was[b], x) < off(was[a], x) ? b : a)), away = off(was[i], x);
      met.add(i);
      if (near) return void changed.set(j, i);
      asked.push({ j, i });
      if (away > ANOTHER_YEAR) apart.push(j); else if (away <= NEAR && !fresh[j].marked) moved.push(j);
    });
  }
  const numbersOf = (js) => new Set(js.map((j) => is[j].no));
  // most of them back after half a year: the numbers have started again, and these are new invoices
  const again = most(numbersOf(apart), numbers, 2) ? new Set(apart) : new Set();
  // a day put right within the week, unless most of the file has: then it is the column that is not what it says
  const put = most(numbersOf(moved), numbers, 3) ? new Set() : new Set(moved);
  const unsure = [], tell = (j, i, no) => {
    const line = fresh[j].line, said = fixes[line] ?? fixes.all;
    if (said) changed.set(j, i);
    else if (said == null) unsure.push({ line, who: old[i][def.who], what: old[i].what, day: is[j].day, wasDay: was[i].day, cents: is[j].cents, wasCents: was[i].cents, ...(no ? { no } : {}) });
  };
  for (const { j, i } of asked) if (put.has(j)) changed.set(j, i); else if (!again.has(j)) tell(j, i, String(fresh[j].invoice ?? fresh[j].bill));
  const settled = new Set(asked.map((a) => a.j));

  // the same item for the same one, near the same day, at another figure, and no number to tell a correction from a second order
  const by = new Map();
  if (def.who && to.size + changed.size < is.length) was.forEach((o, i) => { if (!met.has(i) && o.day >= from && o.day <= last) (by.get(o.who) ?? by.set(o.who, []).get(o.who)).push(i); });
  if (by.size) is.forEach((x, j) => {
    if (to.has(j) || changed.has(j) || settled.has(j)) return;
    let best = -1;
    for (const i of by.get(x.who) ?? []) { const o = was[i]; if (!met.has(i) && !(x.no && o.no) && ((x.words && o.words === x.words) || (o.code && o.code === x.code)) && (o.cents < 0) === (x.cents < 0) && off(o, x) <= NEAR && (best < 0 || off(o, x) < off(was[best], x))) best = i; }
    if (best < 0) return;
    met.add(best);
    tell(j, best);
  });
  unsure.sort((a, b) => a.line - b.line);

  // the lines already here take it too: their history is the same item's
  const rows = old.map((r) => Object.assign(unmarked(r), sayItem(r)));
  for (const [j, i] of to) for (const [k, v] of Object.entries(fresh[j])) {
    if (k !== "line" && v != null && (rows[i][k] == null || def.newer.includes(k))) rows[i][k] = v;
  }
  // what an older file's Balance column said is left is over once a newer file says it is paid, or puts the line right
  for (const [j, i] of [...to, ...changed]) if (rows[i].owing != null && fresh[j].owing == null && (fresh[j].paid || changed.has(j))) delete rows[i].owing;
  // a corrected price with no part of a cent does not keep the part the old one had
  for (const [j, i] of changed) {
    const row = Object.assign({ ...rows[i] }, rows[i].unitExact != null ? { unitExact: null } : {}, fresh[j], sayItem(fresh[j]), { line: old[i].line }, { from: { file: name, line: fresh[j].line } });
    rows[i] = kept(old[i], fresh[j], is[j].no && was[i].no && fresh[j].marked ? norm(fresh[j].marked.under) : "", row);
  }
  const after = old.reduce((m, r) => Math.max(m, r.line ?? 0), 0);
  let added = 0;
  fresh.forEach((r, j) => { if (!to.has(j) && !changed.has(j)) { rows.push({ ...r, ...sayItem(r), line: after + r.line, from: { file: name, line: r.line }, last: "new" }); added++; } });
  const spelled = [];
  if (def.who) oneSpelling(rows, def.who, spelled, old.map((r) => r[def.who]));
  old.forEach((r, i) => {
    let had = null;
    for (const k in rows[i]) if (rows[i][k] !== r[k]) (had ??= {})[k] = r[k] ?? null;
    if (had) rows[i].last = had;
  });
  rows.sort((a, b) => (a[def.day] < b[def.day] ? -1 : a[def.day] > b[def.day] ? 1 : a.line - b.line));

  const c = changed.size, parts = [];
  if (added) parts.push(added === fresh.length ? (added === 1 ? "It joins what you sent before" : "They join what you sent before") : `${n(added)} ${added === 1 ? "is new and joins" : "are new and join"} what you sent before`);
  if (c) parts.push(`${n(c)} ${c === 1 ? "line you had is" : "lines you had are"} now as this file has ${c === 1 ? "it" : "them"}`);
  if (!parts.length) parts.push("Every line was here already, so nothing was counted twice");
  // an invoice voided since, or a file that leaves some customers out: the two look alike, so the owner is told
  // the lines this file has as they were, and the ones it has changed, are both in it: neither is left out, whatever day it is on
  const heard = new Set([...used, ...changed.values()]);
  const missing = was.filter((x, i) => x.day >= from && x.day <= last && !heard.has(i)).length, same = to.size + c;
  if (missing > 0 && missing < same) parts.push(`${n(missing)} line${missing === 1 ? "" : "s"} you sent before for those days ${missing === 1 ? "is" : "are"} not in this file, and stay${missing === 1 ? "s" : ""}`);
  // whole invoices this file leaves out of days it otherwise covers: voided since, or never meant to be in it. They stay,
  // and are named, so the owner can say which (voidGone)
  const byNo = new Map();
  if (got.kind === "invoices" && fresh.length > 1) was.forEach((x, i) => { if (x.no && x.day >= from && x.day <= last) { const k = `${x.no}|${x.who}`, g = byNo.get(k) ?? byNo.set(k, { no: String(old[i].invoice), who: old[i].who, day: x.day, cents: 0, n: 0, here: false }).get(k); g.cents += x.cents; g.n++; g.here ||= heard.has(i); } });
  const covered = [...byNo.values()], gone = covered.filter((g) => !g.here && g.cents);
  const absent = gone.length && gone.length <= Math.max(1, covered.length * 0.2) ? gone.slice(0, 50).map(({ n: _n, here: _h, ...g }) => g) : null;
  const base = firstFile(before.name ?? "your file"), files = new Set(rows.flatMap((r) => (r.from ? [r.from.file] : []))).size;
  return { name: files ? `${base} and ${files} newer file${files === 1 ? "" : "s"}` : base, rows, note: `${parts.join(". ")}. You have ${n(rows.length)} in all.`, ...(absent ? { gone: absent } : {}), did: { added, changed: c, here: to.size, stay: Math.max(0, missing), spelled, ...(unsure.length ? { unsure } : {}) } };
}
