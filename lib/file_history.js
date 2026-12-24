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
 *   unsureAsk(unsure, older, earlier) -> { say, fixes: [{ line, said }], back? }, that question in words. earlier: lines of files before this one (lib/files_kept.js), "2_15" for file 2's line 15. fixesIn(picks) -> their answers, for addFile
 *     did.twice: new sales that may each be one they had, with no number to tell by: [{ who, lines: [{ what, was, now }], or?, either? }]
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
import { again, lastOf, moved as movedTrail, said as firstTrail } from "./file_trail.js";
import { couldBe, doubtful, mayBeOf, swapsOf, twiceOf, wentSaid } from "./file_picture.js";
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
/** Lines under one number in other letters, far apart: a few are asked about, more are a system that numbers two ways. */
const LETTERS = 3;
/** A file that has this much of the days it covers has all of them, so an order not in it is one it says another way. */
const WHOLE = 0.8;
/** Of the sales a file has of days sent before, this share may be on other days now: with more gone it never had them all. */
const MOVED = 0.34;
/** Of how many lines a corrected one may be, at most, they are asked which. */
const SEVERAL = 4;
const spanOf = (tags) => tags.reduce(([a, b], x) => [x.day < a ? x.day : a, x.day > b ? x.day : b], [tags[0].day, tags[0].day]);
/** The file it began with, out of "jan.csv and 2 newer files": a line with no from is that file's. */
export const firstFile = (name) => (name == null ? null : String(name).replace(/ and \d+ newer files?$/, ""));
const n = (x) => x.toLocaleString("en-US");

const unmarked = (row) => { const { last: _last, ...r } = row; if (r.out?.some((o) => o.last)) r.out = r.out.map(({ last: _was, ...o }) => o); return r; };
/** The rows as they were before the last file joined them: its lines gone, and each line it changed saying what it said. */
export function takeOut(rows) {
  const n = lastOf(rows), back = rows.flatMap((r) => (r.out && r.last ? r.out.slice(r.last === "new" ? 0 : "out" in r.last ? r.last.out?.length ?? 0 : r.out.length) : []));
  // a line of that file said to be one sale with another (lib/one_sale.js) goes with it, from wherever it is kept
  return [...rows.filter((r) => r.last !== "new"), ...back.filter((o) => o.last !== "new")].map(({ last, one: _one, ...r }) => {
    if (r.out?.some((o) => o.last === "new")) r.out = r.out.filter((o) => o.last !== "new");
    const was = { ...r }, h = last && "over" in last ? was.over?.row.h : was.h?.filter((e) => e[0] !== n);
    for (const [k, v] of Object.entries(last ?? {})) if (v == null) delete r[k]; else r[k] = v;
    if (was.h) { if (!h?.length || h.every((e) => e[0] === 0)) delete r.h; else r.h = last && "over" in last ? h : movedTrail(h, was, r); }
    return r;
  });
}

/** The invoices a newer file left out, said to be voided: each line at nothing, marked so taking the file out brings it back. */
export function voidGone(rows, gone) {
  const said = new Set(gone.map((g) => `${g.no}|${g.who}|${g.day}`));
  return nothing(rows, (r) => r.last !== "new" && said.has(`${r.invoice}|${r.who}|${r.when}`));
}
/** Those lines at nothing, each told by the file that left it out where the lines carry their files (lib/file_trail.js). */
export function nothing(rows, is) {
  const n = lastOf(rows);
  return rows.map((r) => {
    if (!r.cents || !is(r)) return r;
    const row = { ...r, cents: 0, ...(r.qty != null ? { qty: 0 } : {}), last: { cents: r.cents, ...(r.qty != null ? { qty: r.qty } : {}), ...(r.h ? { void: null } : {}), ...r.last } };
    return r.h ? Object.assign(row, { void: n, h: movedTrail(r.h, r, row) }) : row;
  });
}

const usd = (c) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dayOf = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
/** Every one of them, however many: a correction and a second order can stand side by side, and only the owner knows which is which. */
export function unsureAsk(unsure, older = null, earlier = []) {
  const all = [...earlier, ...unsure], one = all.length === 1, has = (x) => (x.file ? `${x.file} says` : "This file says");
  const one_ = (x) => `${usd(x.wasCents)} on ${dayOf(x.wasDay)}`;
  const said = (x) => `${x.who}, ${x.what}${x.no ? `, ${x.no}` : ""}: you had ${[x, ...(x.others ?? [])].map(one_).join(" and ")}. ${has(x)} ${usd(x.cents)}${x.twin ? " too" : x.day === x.wasDay ? "" : ` on ${dayOf(x.day)}`}.`;
  const why = all.every((x) => x.no) ? `with the same number on ${one ? "it" : "each"}, so ${one ? "it is" : "each is"} the old one put right or a second one` : `and I can't tell whether ${one ? "it is" : "each is"} the old one put right or a second one`;
  const where = !earlier.length ? "in this file" : unsure.length ? "in this file and ones before it" : "in files you sent before";
  const twins = all.length > 0 && all.every((x) => x.twin), lines = twins ? `${one ? "One line in this file is" : `${n(all.length)} lines in this file are`} just like ${one ? "one" : "lines"} you sent before, on ${all.every((x) => x.no) ? "an invoice" : "a sale"} that starts in one file and ends in the other. I can't tell whether ${one ? "it is" : "each is"} that one again or the same item on it twice.` : all.length ? `${one ? `One line ${where} looks` : `${n(all.length)} lines ${where} look`} like ${one ? "one" : "lines"} you sent before, at another figure or on another day, ${why}.` : "", they = older?.lines.length === 1 ? "one line" : `${n(older?.lines.length ?? 0)} lines`;
  const reach = older && (older.returns ? "has figures you had before they were put right" : older.late ? `ends ${dayOf(older.to)}, and what you have reaches ${dayOf(older.had)}` : "says more is left to pay than you had");
  const back = older ? { say: `This file ${reach}. It would change ${they} you have. Say of each which is right:`,
        keys: older.lines.map((x) => x.key), two: older.lines.map((x) => Boolean(x.two)), lines: older.lines.map((x) => `${x.who}, ${x.what}${x.no ? `, ${x.no}` : ""}: ${x.cents == null ? `${usd(x.wasCents)} on ${dayOf(x.wasDay)} is not in this file, and goes` : x.wasLeft == null ? `${usd(x.wasCents)}${x.day === x.wasDay ? "" : ` on ${dayOf(x.wasDay)}`} becomes ${usd(x.cents)}${x.day === x.wasDay ? "" : ` on ${dayOf(x.day)}`}` : x.paid ? `paid on ${dayOf(x.paid)}, and this file says ${usd(x.left)} is left to pay` : `${usd(x.wasLeft)} left to pay becomes ${x.left ? usd(x.left) : "nothing left to pay"}`}.`) } : null;
  return { say: `${[lines, back ? `${lines ? "It also" : "This file"} ${older.late && !older.returns ? "ends before what you have does" : reach}, and would change ${they} ${older.returns ? "back" : "you have"}.` : ""].filter(Boolean).join(" ")} Nothing is kept yet. Tell me, then read the file.`,
    fixes: all.map((x) => ({ line: x.file ? `${x.n}_${x.line}` : x.line, ...(x.others ? { said: `${said(x)} Is it ${x.others.length ? "one of those" : "that one"}, or another?`, of: [x, ...x.others].map((o, k) => ({ value: k || x.anew ? `at_${o.wasLine}` : "yes", said: one_(o) })) } : { said: `${said(x)} Same one, or two?` }) })), ...(back ? { back } : {}) };
}
export const fixesIn = (picks) => Object.fromEntries(Object.entries(picks ?? {}).filter(([k, v]) => /^fix_(?:\d+|\d+_\d+|all)$/.test(k) && (/^(?:yes|no|old)$/.test(v) || (k !== "fix_all" && /^at_\d+$/.test(v)))).map(([k, v]) => [k.slice(4), v === "yes" ? true : v === "no" ? false : v]));

/** What they said of an older file's lines: one answer for all of them, or { line: "yes" | "no" }, the rest by the one for all. */
export function backIn(picks) {
  const all = /^(?:yes|no)$/.test(picks?.back ?? "") ? picks.back : null, each = Object.entries(picks ?? {}).filter(([k, v]) => /^back_k?\d+$/.test(k) && /^(?:yes|no|both)$/.test(v)).map(([k, v]) => [k.slice(5), v]);
  return each.length ? { ...Object.fromEntries(each), ...(all ? { all } : {}) } : all;
}

/** Lines put right without a question, by name: a file that came out of order can put an old figure over a newer one. */
const TOLD = 6;
const putNow = (xs) => (xs.length ? `: ${xs.slice(0, TOLD).map((x) => `${x.who}, ${x.what}${x.no ? `, ${x.no}` : ""}, ${usd(x.wasCents)}${x.day === x.wasDay ? "" : ` on ${dayOf(x.wasDay)}`} is ${usd(x.cents)} now, on ${dayOf(x.day)}`).join("; ")}${xs.length > TOLD ? `; and ${n(xs.length - TOLD)} more, listed on the file's page` : ""}` : "");

const codeOfAnswer = (is) => (is === "old" ? 2 : is ? 1 : 0);
export function addFile(before, got, fixes = {}, answers = {}, sure = [], { back = null, pic, picked = false, known = null } = {}) {
  const def = DATED[got.kind], doubt = def ? cameBack(got.kind, before?.rows, got.rows, answers, sure) : null, use = (rows) => (doubt ? unsaid(rows, got.kind, doubt.heading) : rows);
  const old = use(before?.rows ?? []), fresh = use(got.rows), name = got.name;
  if (!def || !old.length || !fresh.length) return { name, rows: def && got.n ? fresh.map((r, i) => ({ ...r, h: firstTrail(r, r, got.n, i ? null : { name }) })) : fresh, note: null };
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
  const tag = (r) => ({ day: r[def.day], no: r.invoice ?? r.bill ? numberOf(r) : "", pre: lettersOf(r), id: r.whoNo ? folded(r.whoNo) : "", who: def.who ? keyed(r[def.who]) : "", words: def.words(r, folded), code: codeOf(r), qty: r.qty ?? "", cents: r.cents, paid: r.paid ?? "" });
  const was = old.map(tag), is = fresh.map(tag);
  const [from, last] = spanOf(is), [wasFrom, wasLast] = spanOf(was);
  const to = new Map(), used = new Set();   // new line -> old line, and the old lines taken
  /** Each new line still without a match takes an old one, still free, of the same key. A line whose key is null sits out. */
  const pass = (key) => {
    if (to.size === is.length) return;
    const at = new Map();
    was.forEach((x, i) => { if (used.has(i) || x.day < from || x.day > last) return; const k = key(x, true); if (k != null) (at.get(k) ?? at.set(k, []).get(k)).push(i); });
    if (!at.size) return;
    // of lines alike in all else, the one paid the same day, then one not paid yet: the second to be paid is not the first again
    const wait = [], take = (j, list, n) => { const [i] = list.splice(n, 1); to.set(j, i); used.add(i); };
    is.forEach((x, j) => {
      const list = to.has(j) ? null : at.get(key(x, false) ?? NaN);
      if (!list?.length) return;
      let n = list.length === 1 ? 0 : list.findIndex((i) => was[i].paid === x.paid);
      // the same line twice on one invoice, cut across two files: the last one brought the first one's payment, and this the other's
      if (n >= 0 && list.length > 1 && x.paid && x.no && was[list[n]].no && old[list[n]].last?.paid === null) { const k = list.findIndex((i) => !was[i].paid && was[i].no); if (k >= 0) n = k; }
      if (n < 0) wait.push([j, list]); else take(j, list, n);
    });
    for (const [j, list] of wait) if (list.length) take(j, list, Math.max(0, list.findIndex((i) => !was[i].paid)));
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
  const changed = new Map(), asked = [], numbers = new Set(is.filter((x) => x.no).map((x) => x.no)), apart = [], moved = [], letters = [];
  const credit = (x) => x.cents < 0, within = (o) => o.day >= from && o.day <= last;
  const line = (words) => (x) => (words(x) && x.no ? [x.no, x.who, words(x), credit(x)].join("|") : null);
  // stale: a line of this file that says again what is here, at a figure they say is not the right one: nothing of it is taken
  const met = new Set(used), unsure = [], told = [], stale = new Map();
  const settle = (j, i, is) => { if (is === "old") stale.set(j, i); else if (is) changed.set(j, i); };
  // what they said of two lines holds whatever else is said later: of these two, this one and that
  // where the two were asked about for the number they share, it holds as long as that column is the number
  const had = (j) => fixes.had?.[fresh[j].line] ?? [], byOf = (j, i) => (is[j].no && was[i].no && fresh[j].marked ? norm(fresh[j].marked.under) : "");
  const heldTo = (j, i) => had(j).find((a) => a.day === was[i].day && a.cents === was[i].cents && a.by === byOf(j, i));
  const which = (j) => /^at_(\d+)$/.exec(fixes[fresh[j].line])?.[1] ?? null;   // of several it may be, the one they picked
  const answerTo = (j, i) => heldTo(j, i)?.is ?? (which(j) ? null : fixes[fresh[j].line]) ?? fixes.all;
  const alike = (x, o) => (x.words && o.words === x.words) || (o.code && o.code === x.code);
  if (!(def.who && pic !== undefined && !is.some((x) => x.no))) is.forEach((x, j) => {
    if (!to.has(j)) for (const a of had(j)) if (a.is) {
      const i = was.findIndex((o, k) => !met.has(k) && o.day === a.day && o.cents === a.cents && o.who === x.who && alike(x, o) && a.by === byOf(j, k));
      if (i >= 0) { met.add(i); settle(j, i, a.is); told.push({ j, i, is: a.is }); return; }
    }
  });
  const pairOf = (j, i) => ({ line: fresh[j].line, wasLine: old[i].line, who: old[i][def.who], what: old[i].what, day: is[j].day, wasDay: was[i].day, cents: is[j].cents, wasCents: was[i].cents, ...(is[j].no && was[i].no ? { no: String(fresh[j].invoice ?? fresh[j].bill) } : {}) });
  // with no number in the file, it is a picture of its days (lib/file_picture.js): not a line set against another
  const none = Boolean(def.who) && !is.some((x) => x.no), bare = none && pic !== undefined, gone = new Set();
  let whole = null;
  if (bare) {
    const had = was.flatMap((x, i) => (within(x) && !used.has(i) ? [{ i, ...x }] : []));
    if (had.length && pic !== false) {
      const swap = swapsOf(had, is.flatMap((x, j) => (to.has(j) ? [] : [{ j, ...x }])));
      if (pic == null || (!picked && doubtful(swap, was, is))) whole = { from, to: last, lines: had.length };
      for (const [j, i] of swap.pairs) { met.add(i); changed.set(j, i); }
      for (const i of swap.gone) { met.add(i); gone.add(i); }
    }
  }
  // two orders of one item on one day and no number, and the file has one line, the same as the first of them with nothing new
  // on it: that one sent again, or the other put right to the same figure
  if (def.who && !bare) {
    const day = new Map(), at = (x) => `${x.who}|${x.day}`, here = new Set(is.map((x) => `${at(x)}|${x.words}|${x.cents}`)), open = new Set(is.filter((x, j) => !to.has(j)).map((x) => `${at(x)}|${x.words}`));
    was.forEach((o, i) => { if (!o.no && !met.has(i)) (day.get(at(o)) ?? day.set(at(o), []).get(at(o))).push(i); });
    if (day.size) for (const [j, i] of [...to]) {
      const x = is[j], o = was[i], other = x.no || o.no || open.has(`${at(x)}|${x.words}`) || (x.paid && x.paid !== o.paid) ? null : (day.get(at(x)) ?? []).find((k) => !met.has(k) && alike(x, was[k]) && credit(was[k]) === credit(x) && !here.has(`${at(was[k])}|${was[k].words}|${was[k].cents}`));
      if (other == null) continue;
      const said = answerTo(j, other);
      met.add(other);
      if (said == null) unsure.push(pairOf(j, other)); else { told.push({ j, i: other, is: said }); if (said === true) { to.delete(j); used.delete(i); met.delete(i); changed.set(j, other); } }
    }
  }
  const invoice = (x) => `${x.no}|${x.who}|${x.day}`, linesOf = new Map();
  was.forEach((o, i) => { if (o.no || none) (linesOf.get(invoice(o)) ?? linesOf.set(invoice(o), []).get(invoice(o))).push(i); });
  // the invoices a file starts and ends with, where one cut in two would be cut
  const endsOf = (rows, tags) => { const at = new Map(); rows.forEach((r, i) => { const f = r.from?.file ?? "", l = r.from?.line ?? r.line, e = at.get(f) ?? at.set(f, [i, i, l, l]).get(f); if (l < e[2]) { e[0] = i; e[2] = l; } if (l > e[3]) { e[1] = i; e[3] = l; } }); return new Map([...at].map(([f, [a, b]]) => [f, [invoice(tags[a]), invoice(tags[b])]])); };
  let ends = null;
  const edges = () => (ends ??= { was: endsOf(old, was), is: endsOf(fresh.map((r) => ({ line: r.line })), is).get("") });
  /** Does this file start inside the invoice the other one ended in, or the other way round? Then each may have a part of it. */
  const goesOn = (j, i) => { const no = invoice(is[j]); return no === invoice(was[i]) && edges().was.get(old[i].from?.file ?? "")?.[1] === no && edges().is[0] === no; };
  const cutHere = (j, i) => { const [a, b] = edges().was.get(old[i].from?.file ?? "") ?? [], [c, d] = edges().is, no = invoice(is[j]); return no === invoice(was[i]) && ((b === no && c === no) || (a === no && d === no)); };
  /** May this file go on where the last one stopped? The parts of one export come one after the other, and have no other invoice in both. */
  const only = !old.some((r) => r.last), justIn = (i) => only || old[i].last === "new";
  const nextPart = (i) => is.every((x) => invoice(x) === invoice(was[i]) || !linesOf.has(invoice(x))) || (justIn(i) && ![...used].some((k) => justIn(k) && invoice(was[k]) !== invoice(was[i])));
  /** Was the invoice sent again, with this line put right? Or cut across two files, or credited twice: then nobody can tell. */
  const sentAgain = (j, i, pairs) => {
    if (credit(is[j])) return false;
    const others = linesOf.get(invoice(was[i])).filter((k) => k !== i);
    if (others.some((k) => used.has(k))) return true;
    if (others.some((k) => !pairs.has(k))) return false;
    if (cutHere(j, i) && nextPart(i)) return false;
    if (to.size) return true;
    return !((was[i].day === wasLast || was[i].day === wasFrom || [...edges().was.values()].some((e) => e.includes(invoice(was[i])))) && edges().is.includes(invoice(is[j])));
  };
  // a line just like one that is here, on an invoice cut across the two files: that one again, or the same item on it twice
  const alone = new Set();
  if (def.who && to.size && (to.size < is.length || [...used].some((i) => !justIn(i)))) {
    const mine = Map.groupBy([...is.keys()].filter((j) => is[j].no || none), (j) => invoice(is[j]));
    for (const no of new Set(edges().is)) {
      const met_ = (mine.get(no) ?? []).filter((j) => to.has(j));
      if (met_.length !== 1 || !nextPart(to.get(met_[0])) || !goesOn(met_[0], to.get(met_[0]))) continue;
      const [j] = met_, i = to.get(j);
      if (told.some((t) => t.j === j) || unsure.some((x) => x.line === fresh[j].line)) continue;   // asked already which of two it is
      const said = answerTo(j, i);
      if (said == null) unsure.push({ ...pairOf(j, i), twin: true });
      else { told.push({ j, i, is: said }); if (said === false) { to.delete(j); used.delete(i); alone.add(j); } }
    }
  }
  // by its words, then by its code, for a file that says the item the other way; the same day before any other
  const sameDay = [];
  // the same item at the same figure under that number on another day is the likelier one than another figure on this day
  const twin = (i, x) => was[i].cents === x.cents && was[i].day !== x.day && was[i].pre === x.pre && off(was[i], x) <= ANOTHER_YEAR;
  for (const near of [true, false]) for (const key of [line((x) => x.words), line((x) => x.code)]) {
    const at = new Map();
    was.forEach((x, i) => { const k = met.has(i) ? null : key(x); if (k) (at.get(k) ?? at.set(k, []).get(k)).push(i); });
    if (!at.size) continue;
    // the item may stand on the invoice more than once: the nearest day first, then the nearest figure, over all of them at once
    const far = (i, x) => off(was[i], x) + (off(was[i], x) > NEAR && was[i].pre !== x.pre ? 1e6 : 0), all = [];
    is.forEach((x, j) => {
      if (to.has(j) || changed.has(j) || stale.has(j) || alone.has(j) || [sameDay, asked, letters].some((xs) => xs.some((a) => a.j === j))) return;
      // a credit on another day is another credit, unless this file covers the old one's day and hasn't got it
      if (near && !credit(x) && at.get(key(x))?.some((i) => !met.has(i) && twin(i, x))) return;
      for (const i of at.get(key(x)) ?? []) if (!met.has(i) && (near ? was[i].day === x.day : !credit(x) || within(was[i]))) all.push({ j, i, just: twin(i, x) ? 0 : 1, far: far(i, x), by: Math.abs(was[i].cents - x.cents) });
    });
    all.sort((a, b) => (near ? 0 : a.just - b.just) || a.far - b.far || a.by - b.by || a.j - b.j || a.i - b.i);
    const done = new Set();
    for (const { j, i } of all) {
      if (done.has(j) || met.has(i)) continue;
      done.add(j); met.add(i);
      const x = is[j], away = off(was[i], x), one = { j, i, list: all.filter((a) => a.j === j && a.i !== i).map((a) => a.i) };
      if (near || !away) { sameDay.push(one); continue; }
      if (away > NEAR && was[i].pre !== x.pre) { letters.push(one); continue; }
      asked.push(one);
      if (away > ANOTHER_YEAR) apart.push(j); else if (away <= NEAR && !fresh[j].marked && !credit(x)) moved.push(j);
    }
  }
  const numbersOf = (js) => new Set(js.map((j) => is[j].no));
  // most of them back after half a year: the numbers have started again, and these are new invoices
  const again_ = most(numbersOf(apart), numbers, 2) ? new Set(apart) : new Set();
  // a day put right within the week, unless most of the file has: then it is the column that is not what it says
  const put = most(numbersOf(moved), numbers, 3) ? new Set() : new Set(moved);
  const tell = (j, i, others = []) => {
    const said = answerTo(j, i);
    if (said != null) told.push({ j, i, is: said }, ...(said ? [] : others.map((k) => ({ j, i: k, is: false }))));
    if (said == null) unsure.push({ ...pairOf(j, i), ...(others.length ? { others: others.map((k) => pairOf(j, k)) } : {}) }); else settle(j, i, said);
  };
  const pairs = new Set(sameDay.map((a) => a.i));
  // the item stands on the invoice more than once, and this file has only some of them: which it puts right is asked
  const several = ({ j, i, list }, plain) => {
    const others = list.filter((k) => !met.has(k)).slice(0, SEVERAL - 1), one = which(j) && others.find((k) => old[k].line === +which(j));
    if (one != null && one !== "") { met.delete(i); met.add(one); settle(j, one, true); told.push({ j, i: one, is: true }); }
    else if (answerTo(j, i) == null && !others.length && plain()) changed.set(j, i); else tell(j, i, others);
  };
  for (const a of sameDay) several(a, () => sentAgain(a.j, a.i, pairs));
  for (const a of asked) if (put.has(a.j) || !again_.has(a.j)) several(a, () => put.has(a.j));
  if (letters.length <= LETTERS) for (const { j, i } of letters) tell(j, i);
  const settled = new Set([...sameDay, ...asked, ...letters].map((a) => a.j));

  // the same item for the same one, near the same day, at another figure, and no number to tell a correction from a second order.
  // On another day it is another order, unless this file has the rest of the days it covers and that one is not in it
  const by = new Map(), inside = was.filter(within).length;
  if (def.who && !bare && to.size + changed.size < is.length) was.forEach((o, i) => { if (!met.has(i) && within(o)) (by.get(o.who) ?? by.set(o.who, []).get(o.who)).push(i); });
  if (by.size) {
    const maybe = [], near = new Map();
    is.forEach((x, j) => {
      if (to.has(j) || changed.has(j) || stale.has(j) || alone.has(j) || settled.has(j)) return;
      // the nearest day first, and of one day the nearest figure
      const list = (by.get(x.who) ?? []).filter((i) => { const o = was[i]; return !met.has(i) && !(x.no && o.no) && alike(x, o) && credit(o) === credit(x) && off(o, x) <= NEAR; })
        .sort((a, b) => off(was[a], x) - off(was[b], x) || Math.abs(was[a].cents - x.cents) - Math.abs(was[b].cents - x.cents)).slice(0, SEVERAL);
      if (list.length) near.set(j, list);
    });
    const of = new Map(), taken = new Set();
    for (const [j, list] of near) { const i = list.find((k) => !taken.has(k)); if (i != null) { taken.add(i); of.set(j, i); } }
    // where they picked one of several it is that one, and a line shown beside it before then is asked about again
    const picked = new Map([...near].map(([j, list]) => [j, which(j) && list.find((i) => old[i].line === +which(j))]).filter(([, i]) => i != null)), gone = new Set();
    for (const [j, i] of picked) if (!gone.has(i)) { gone.add(i); of.set(j, i); met.add(i); settle(j, i, true); told.push({ j, i, is: true }); } else picked.delete(j);
    for (const [j, list] of near) if (!picked.has(j)) {
      const shown = of.get(j), free = list.filter((i) => !gone.has(i)), best = shown != null && !gone.has(shown) ? shown : free.find((i) => ![...of].some(([k, x]) => k !== j && x === i));
      if (best == null) { of.delete(j); continue; }
      of.set(j, best); met.add(best);
      maybe.push([j, best, free.filter((i) => i !== best), best !== shown]);
    }
    const rest = inside - maybe.length - picked.size, whole = rest > 0 && to.size + changed.size - picked.size >= rest * WHOLE;
    for (const [j, i, others, anew] of maybe) if (whole || was[i].day === is[j].day || answerTo(j, i) != null) {
      if (anew && answerTo(j, i) === true && !heldTo(j, i)) unsure.push({ ...pairOf(j, i), others: others.map((k) => pairOf(j, k)), anew });
      else tell(j, i, others);
    }
  }
  unsure.sort((a, b) => a.line - b.line);

  // a file that ends before what is here does may be an old export sent late: what it would change back is named first
  const quiet = [...changed].filter(([j, i]) => !told.some((t) => t.j === j && t.i === i));
  // and so may one ending the same day, where every line it changes goes back to what that line said before it was put right
  const before_ = (r) => { const out = []; for (let o = r.over?.row; o; o = o.over?.row) out.push(o); return out; };
  const returns = last === wasLast && quiet.length > 0 && quiet.every(([j, i]) => before_(old[i]).some((o) => o.cents === fresh[j].cents && o[def.day] === fresh[j][def.day]));
  // what is left to pay on it, where a file says: never put back over a payment known, nor raised, without asking
  const leftOf = (r) => (r.owing ?? (r.paid ? 0 : null)), owes = (j, i) => fresh[j].owing != null && !fresh[j].paid && leftOf(old[i]) != null && leftOf(old[i]) !== fresh[j].owing;
  const raises = (j, i) => owes(j, i) && Math.abs(fresh[j].owing) > Math.abs(leftOf(old[i])), late = last < wasLast || returns;
  const asks = [...(late ? quiet.map(([j, i]) => ({ ...pairOf(j, i), key: String(fresh[j].line), two: true, j, i })) : []),
    ...[...to].filter(([j, i]) => (late ? owes(j, i) : raises(j, i))).map(([j, i]) => ({ ...pairOf(j, i), key: String(fresh[j].line), wasLeft: leftOf(old[i]), left: fresh[j].owing, ...(old[i].paid ? { paid: old[i].paid } : {}), j, i })),
    ...(late ? [...gone].map((i) => ({ who: old[i][def.who], what: old[i].what, wasDay: was[i].day, wasCents: was[i].cents, key: `k${old[i].line}`, i })) : [])];
  const stands = (a) => (typeof back === "string" ? back : back?.[a.key] ?? back?.all ?? null);
  // two sales, not one: what they have stays, and this file's is added
  for (const a of asks) if (stands(a) === "both" && changed.get(a.j) === a.i) changed.delete(a.j);
  for (const a of asks) if (stands(a) === "no") { if (a.j == null) gone.delete(a.i); else { changed.delete(a.j); stale.set(a.j, a.i); } }
  const older = asks.filter((a) => stands(a) == null).map(({ j: _j, i: _i, ...a }) => a);

  // the lines already here take it too: their history is the same item's
  const rows = old.map((r) => Object.assign(unmarked(r), sayItem(r)));
  for (const [j, i] of to) if (!stale.has(j)) for (const [k, v] of Object.entries(fresh[j])) {
    if (k !== "line" && v != null && (rows[i][k] == null || def.newer.includes(k))) rows[i][k] = v;
  }
  // a paid day in doubt is over once a file says one that isn't, and says nothing beside one known already
  for (const [, i] of to) if (rows[i].paid && rows[i].paidAhead) delete rows[i].paidAhead;
  // what an older file's Balance column said is left is over once a newer file says it is paid, or puts the line right
  for (const [j, i] of [...to, ...changed]) if (!stale.has(j) && rows[i].owing != null && fresh[j].owing == null && (fresh[j].paid || changed.has(j))) delete rows[i].owing;
  // a corrected price with no part of a cent does not keep the part the old one had
  const pays = bare && fresh.some((r) => r.paid);
  for (const [j, i] of changed) {
    // with no number the two may be two sales: a payment is not carried over to a line this file has as unpaid
    if (pays && !fresh[j].paid && rows[i].paid) { rows[i] = { ...rows[i] }; delete rows[i].paid; }
    const row = Object.assign({ ...rows[i] }, rows[i].unitExact != null ? { unitExact: null } : {}, fresh[j], sayItem(fresh[j]), { line: old[i].line }, { from: { file: name, line: fresh[j].line } });
    rows[i] = kept(old[i], fresh[j], byOf(j, i), row);
    delete rows[i].over.row.out;   // those stay with the line that stands
  }
  const after = old.reduce((m, r) => Math.max(m, r.line ?? 0), 0);
  const fresher = new Map();
  fresh.forEach((r, j) => { if (!to.has(j) && !changed.has(j) && !stale.has(j)) { const row = { ...r, ...sayItem(r), line: after + r.line, from: { file: name, line: r.line }, last: "new" }; fresher.set(j, row); rows.push(row); } });
  const added = fresher.size;
  const spelled = [];
  if (def.who) oneSpelling(rows, def.who, spelled, old.map((r) => r[def.who]));
  // what this file took out of its days is kept, out of every sum, on its own first line
  const first = fresh.reduce((m, r, j) => (r.line < fresh[m].line ? j : m), 0), hold = new Map([...to, ...stale, ...changed].map(([j, i]) => [j, i])), at1 = hold.has(first) ? rows[hold.get(first)] : fresher.get(first);
  const went = [...gone].map((i) => unmarked(old[i]));
  if (went.length) at1.out = [...(at1.out ?? []), ...went];
  old.forEach((r, i) => {
    let had = null;
    for (const k in rows[i]) if (k !== "h" && rows[i][k] !== r[k]) (had ??= {})[k] = r[k] ?? null;
    if (had) rows[i].last = had;
  });
  if (got.n) {
    // each line carries which line of which file said it, so another answer can be worked out from the files (lib/file_trail.js)
    const said_ = new Map([...to, ...stale].map(([j, i]) => [i, j]));
    const answer = (line, a) => [line, codeOfAnswer(a.is), a.day, a.cents, a.by], fixed = told.map((t) => answer(fresh[t.j].line, { is: t.is, day: was[t.i].day, cents: was[t.i].cents, by: byOf(t.j, t.i) }));
    // what they said of two lines under a column that is not the number now is kept too, for when it is again
    const held = Object.entries(fixes.had ?? {}).flatMap(([l, as]) => as.map((a) => answer(+l, a))).filter((a) => !fixed.some((b) => String(a) === String(b)));
    const about = (j) => (j === first ? { name, ...(fixed.length + held.length ? { fixes: [...fixed, ...held] } : {}), ...(back ? { back } : {}), ...(bare && pic != null ? { pic: pic ? 1 : 0 } : {}) } : null);
    old.forEach((r, i) => { const j = said_.get(i); if (j != null) rows[i].h = again(rows[i], r, fresh[j], got.n, about(j)); else if (r.h && rows[i].last && !("over" in rows[i].last)) rows[i].h = movedTrail(r.h, r, rows[i]); });
    for (const [j, i] of changed) rows[i].h = firstTrail(fresh[j], rows[i], got.n, about(j));
    for (const [j, row] of fresher) row.h = firstTrail(fresh[j], row, got.n, about(j));
  }
  const lines = (i) => ({ who: old[i][def.who], what: old[i].what, day: was[i].day, cents: was[i].cents }), others = was.flatMap((x, i) => (met.has(i) || used.has(i) ? [] : [{ i, ...x }]));
  // of each new sale the one here that it most likely is, on another day or at another figure: both count until they say (lib/one_sale.js)
  const brought = [...fresher.keys()].map((j) => ({ j, ...is[j] })), fig = (x) => ({ day: x.day, cents: x.cents });
  const reach = new Map(); if (bare) old.forEach((r, i) => { const f = r.from?.file ?? ""; if (!(reach.get(f) >= was[i].day)) reach.set(f, was[i].day); });
  // a sale this file has the neighbours of on both sides, in the order it lists them, and not the sale: it says otherwise now
  const row = [...is.keys()].sort((a, b) => fresh[a].line - fresh[b].line), runs = (f) => row.every((j, k) => !k || f(is[row[k - 1]], is[j])), whos = new Set();
  const down = bare && from < last && runs((a, b) => a.day >= b.day), byDay = down || (bare && runs((a, b) => a.day <= b.day)), byWho = bare && !byDay && runs((a, b) => a.who === b.who || (whos.add(a.who) && !whos.has(b.who)));
  // on the first and the last of its days, one that others it has stand beside
  const beside = (day, i, after) => [...used].some((k) => was[k].day === day && (after ? k > i : k < i));
  const inner = (x, i) => (byDay ? (x.day > from || (x.day === from && beside(from, i, down))) && (x.day < last || (x.day === last && beside(last, i, !down))) : byWho && within(x) && x.who !== is[row[0]].who && x.who !== is[row.at(-1)].who && is.some((y) => y.who === x.who));
  const held = new Map(); if (byDay || byWho) was.forEach((x, i) => { if (inner(x, i)) held.set(invoice(x), held.get(invoice(x)) || used.has(i)); });
  const few = held.size > 2 && [...held.values()].filter((has) => !has).length <= held.size * MOVED, out_ = new Set(few ? was.flatMap((x, i) => (inner(x, i) && !held.get(invoice(x)) ? [invoice(x)] : [])) : []), leftOut = (day, who) => out_.has(`|${who}|${day}`);
  const restHere = new Set(bare ? [...used].map((i) => invoice(was[i])) : []);
  const found = bare && !whole ? twiceOf(brought, others, { last: wasLast, known, left: leftOut, here: (day, who) => restHere.has(`|${who}|${day}`) }) : [], at2 = new Set(found.flatMap((p) => p.lines.map(([, o]) => o.i)));
  // an export in two parts: the sale the file before this one brought may be one of days that only this part shows it is not on
  const before2 = others.filter((x) => !at2.has(x.i)), [prior, missing_] = [before2.filter((x) => old[x.i].last === "new"), before2.filter((x) => old[x.i].last !== "new" && leftOut(x.day, x.who))];
  if (bare && !whole && prior.length && missing_.length) found.push(...twiceOf(prior, missing_, { known, left: () => true }));
  if (bare && !whole) found.push(...mayBeOf(brought, others, found, pays));
  const twice = found.map(({ who, lines: ls, score, quiet }) => {
    const [x, o] = ls[0], or = ls.length > 1 || quiet ? [] : others.filter((y) => y.i !== o.i && y.i !== x.i && y.who === who && y.day === o.day && couldBe(x, y)).slice(0, 2);
    return { who: rows[o.i][def.who], ...(quiet ? { quiet } : { score }),  lines: ls.map(([y, w]) => ({ what: rows[w.i].what, was: fig(w), now: fig(y) })), ...(or.length ? { or: or.map(fig) } : {}), ...(ls.some(([y, w]) => y.i == null && reach.get(old[w.i].from?.file ?? "") > last) ? { either: true } : {}) };
  });
  if (went.length) { const drop = new Set([...gone].map((i) => rows[i])); rows.splice(0, rows.length, ...rows.filter((r) => !drop.has(r))); }
  rows.sort((a, b) => (a[def.day] < b[def.day] ? -1 : a[def.day] > b[def.day] ? 1 : a.line - b.line));

  const c = changed.size, parts = [];
  if (added) parts.push(added === fresh.length ? (added === 1 ? "It joins what you sent before" : "They join what you sent before") : `${n(added)} ${added === 1 ? "is new and joins" : "are new and join"} what you sent before`);
  if (c) parts.push(`${n(c)} ${c === 1 ? "line you had is" : "lines you had are"} now as this file has ${c === 1 ? "it" : "them"}${putNow(quiet.filter(([j, i]) => changed.get(j) === i).map(([j, i]) => pairOf(j, i)))}`);
  if (!parts.length) parts.push("Every line was here already, so nothing was counted twice");
  // an invoice voided since, or a file that leaves some customers out: the two look alike, so the owner is told
  // the lines this file has as they were, and the ones it has changed, are both in it: neither is left out, whatever day it is on
  const heard = new Set([...used, ...changed.values(), ...stale.values(), ...gone]);
  const missing = was.filter((x, i) => x.day >= from && x.day <= last && !heard.has(i)).length, same = to.size + c + [...stale.keys()].filter((j) => !to.has(j)).length;
  if (missing > 0 && missing < same) parts.push(`${n(missing)} line${missing === 1 ? "" : "s"} you sent before for those days ${missing === 1 ? "is" : "are"} not in this file, and stay${missing === 1 ? "s" : ""}`);
  // whole invoices this file leaves out of days it otherwise covers: voided since, or never meant to be in it. They stay,
  // and are named, so the owner can say which (voidGone)
  const byNo = new Map();
  if (got.kind === "invoices" && fresh.length > 1) was.forEach((x, i) => { if (x.no && x.day >= from && x.day <= last) { const k = `${x.no}|${x.who}`, g = byNo.get(k) ?? byNo.set(k, { no: String(old[i].invoice), who: old[i].who, day: x.day, cents: 0, n: 0, here: false }).get(k); g.cents += x.cents; g.n++; g.here ||= heard.has(i); } });
  const covered = [...byNo.values()], left_ = covered.filter((g) => !g.here && g.cents);
  const absent = left_.length && left_.length <= Math.max(1, covered.length * 0.2) ? left_.slice(0, 50).map(({ n: _n, here: _h, ...g }) => g) : null;
  const out = [...gone].map(lines), theirs = new Set(out.map((x) => x.who)), came = out.length ? [...fresher.values()].filter((r) => theirs.has(r[def.who])).map((r) => ({ who: r[def.who], what: r.what, day: r[def.day], cents: r.cents })) : [];
  if (out.length) parts.push(wentSaid(out).replace(/\.$/, ""));
  const base = firstFile(before.name ?? "your file"), files = new Set(rows.flatMap((r) => (r.from ? [r.from.file] : []))).size;
  return { name: files ? `${base} and ${files} newer file${files === 1 ? "" : "s"}` : base, rows, note: `${parts.join(". ")}. You have ${n(rows.length)} in all.`, ...(absent ? { gone: absent } : {}), did: { added, changed: c, here: fresh.length - added - c, stay: Math.max(0, missing), spelled, ...(c ? { put: [...changed].map(([j, i]) => pairOf(j, i)).sort((a, b) => a.line - b.line) } : {}), ...(out.length ? { out, came } : {}), ...(twice.length ? { twice } : {}), ...(whole ? { whole } : {}), ...(older.length ? { older: { to: last, had: wasLast, lines: older, ...(late ? { late } : {}), ...(returns ? { returns } : {}) } } : {}), ...(unsure.length ? { unsure } : {}) } };
}
