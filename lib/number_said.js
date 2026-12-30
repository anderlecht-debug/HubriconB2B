/**
 * Is that column the number of the invoice, the bill or the order? Judged over every file they have sent, and asked once
 * (docs/build/TOGETHER.md). "Ref" with a customer's number in it is there once in each week's file, so no one file shows it:
 * the next week's does, where C-101 stands on another day.
 *
 * A line read beside headings that only suggest keeps what stood under each of them, whether it is used or not: marked:
 * { under: "Ref", no: "C-101", also: { No: "881" } }. So their answer mends the lines kept before it, a changed answer mends
 * them back, and every such column is judged against every file, not only the first.
 * What they said is in setup, numbers: { invoices: { ref: { heading: "Ref", is: true, sure: true } } }, by the kind of file.
 * One column is the number: said to be it, the others are not. sure: said again of one whose numbers come back.
 *
 * A line that took another's place keeps it: over: { by: "ref", row: { the old line }, filled: ["paid"] }. It is in no sum. by is
 * the heading whose number the two shared, "" for a clear one or an answer about the two lines; filled, what the new line took from the
 * old. Said not to be the number, that heading's lines stand by themselves again, each as its own file had it, and the old one
 * keeps in: { by, line }, the line that had taken its place, so the answer changed back joins them again.
 *
 *   saidFor(numbers, kind) -> { ref: true }              what they said, as the readers take it
 *   answerOf(numbers, kind, headings, is, sure) -> numbers     with these headings said to be it, or not to be
 *   asSaid(rows, kind, said) -> rows                     the lines as they stand with what was said
 *   kept(old, fresh, by, row) -> row                     fresh in old's place, laid out as `row`, with old kept beside it
 *   readAlike(lists, kind, said) -> lists                files of one export read by one column, oldest first, where nobody has said
 *                        which: one read by No and one by Doc share no number, and a week in both would count twice. The column
 *                        that holds over all of them; where none does, the newest file's, so that its clash is asked about
 *   byItself(rows, kind, said) -> rows           one file's lines as its reader takes them with what was said, whatever they were read by
 *                        before: the column said to be the number, else the one picked or taught for this layout, else the likeliest that
 *                        holds in this file, else none
 *   headingsBy(headings, rows, kind) -> headings         a file's headings, with the column its lines are read by as the number
 *   columnsOf(rows) -> ["Ref", "No"]                     the headings that may be the number, over these lines
 *   judged(kind, had, fresh, heading) -> why | null      why that column is not the number, over the lines before and the new ones
 *   cameBack(kind, had, fresh, said) -> { heading, why } | null   a number of the new lines that stands in the lines before on
 *                        another day, or for another customer, under a heading nobody has been asked about; or most of them,
 *                        under one that was said to be the number and not said again
 *   untried(had, fresh, said) -> { heading } | null      a heading that only suggests, over sales whose customers have hardly come back
 *                        yet, or whose numbers before stood under another one: nothing shows yet that it is the number, so it is asked
 *   unsaid(rows, kind, heading) -> rows                  the lines read under that heading without a number, till they say
 *   doubted(kind, lists, said) -> [{ heading, why }]     the same over many files at once, oldest first, for a live connection
 *   changed(kind, heading, is, n, back) -> words, what a changed answer did to the n lines it is about, back of them put back
 *   choicesOf(kind, headings, numbers) -> [{ heading, is }]       those of a file's columns an answer can be changed for
 * Pure.
 */
import { mayBeOne } from "./one_name.js";
import { SURE, WEAK, notNumbers, numberIn, sureBill, weakBill } from "./doc_number.js";
import { businessKey, norm } from "./importer.js";
import { calledNumber } from "./number_words.js";

const KINDS = { invoices: ["invoice", "who", "when", "customers"], bills: ["bill", "supplier", "when", "suppliers"], purchase_orders: ["po", "supplier", "ordered", "suppliers"] };
export const numberOfKind = (kind) => KINDS[kind]?.[0] ?? null;
const CLEAR = { invoices: (h) => SURE.includes(norm(h)), bills: (h) => /^bill/.test(norm(h)) || sureBill(h) || SURE.includes(norm(h)), purchase_orders: (h) => /^(?:po|purchase|order)/.test(norm(h)) };
export const clearNumber = (kind, heading) => Boolean(CLEAR[kind]?.(heading));
const fold = (no) => String(no ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").replace(/^\D+(?=\d)/, "").replace(/^0+(?=.)/, "");
const under = (r) => (r.marked ? norm(r.marked.under) : null);
/** Farther apart than this, one number is another year's numbering. */
export const ANOTHER_YEAR = 183;
export const daysApart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;

export const saidFor = (numbers, kind) => Object.fromEntries(Object.entries(numbers?.[kind] ?? {}).map(([k, v]) => [k, v.is === true]));
export const surely = (numbers, kind) => Object.entries(numbers?.[kind] ?? {}).filter(([, v]) => v.is && v.sure).map(([k]) => k);
export function answerOf(numbers, kind, headings, is, sure = false) {
  const mine = headings.filter((h) => norm(h)), had = is ? Object.fromEntries(Object.entries(numbers?.[kind] ?? {}).map(([k, v]) => [k, { ...v, is: false }])) : numbers?.[kind];
  return { ...numbers, [kind]: { ...had, ...Object.fromEntries(mine.map((h) => [norm(h), { heading: String(h).slice(0, 100), is, ...(is && sure ? { sure: true } : {}) }])) } };
}

const without = (r, key) => { if (r[key] == null) return r; const { [key]: _no, ...rest } = r; return key === "po" ? { ...rest, po: null } : rest; };
/** A number with no figure in it is a word: CASH, KM. */
const withIt = (r, key) => (/\d/.test(numberIn(r.marked.no)) ? (r[key] === r.marked.no ? r : { ...r, [key]: r.marked.no }) : without(r, key));
/** The line with that heading's value first of those that may be its number. */
function turnedTo(r, k) {
  if (under(r) === k) return r;
  const { under: was, no, also = {} } = r.marked, own = Object.keys(also).find((h) => norm(h) === k), { [own]: value, ...rest } = also;
  return { ...r, marked: { under: own, no: value, also: { ...(was ? { [was]: no } : {}), ...rest } } };
}
const columnsIn = (m) => [...(m.under ? [m.under] : []), ...Object.keys(m.also ?? {})];
export const columnsOf = (rows) => { const by = new Map(); for (const r of rows ?? []) if (r.marked) for (const h of columnsIn(r.marked)) if (!by.has(norm(h))) by.set(norm(h), h); return [...by.values()]; };
function numbered(r, key, said) {
  if (!r.marked) return r;
  const mine = columnsIn(r.marked).map(norm), is = mine.find((k) => said[k] === true);
  // sure: they said it is the number, so its lines are plainly one invoice (lib/owed.js)
  if (is !== undefined) { const x = turnedTo(r, is); return withIt(x.marked.sure ? x : { ...x, marked: { ...x.marked, sure: true } }, key); }
  const { sure, ...marked } = r.marked, x = sure ? { ...r, marked } : r;
  return said[under(x)] === false ? without(x, key) : x;
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export function kept(old, fresh, by, row) {
  const { last: _last, in: _in, ...was } = old, filled = Object.keys(row).filter((k) => fresh[k] == null && row[k] != null && !["line", "from", "over", "last"].includes(k) && same(row[k], old[k]));
  return { ...row, over: { by, row: was, ...(filled.length ? { filled } : {}) } };
}
/** The lines whose places were taken on the strength of that heading's number, by themselves again. */
function apart(rows, no) {
  let next = rows.reduce((m, r) => Math.max(m, r.line ?? 0), 0);
  const out = [];
  const one = (r) => {
    const o = r.over;
    if (!o || !no(o.by)) return [r];
    const { over: _over, last, ...mine } = r, line = ++next, newest = last && typeof last === "object" && "over" in last;
    for (const k of o.filled ?? []) if (same(mine[k], o.row[k])) delete mine[k];
    if (newest) mine.last = "new"; else if (last) mine.last = last;
    return [...one({ ...o.row, in: { by: o.by, line } }), { ...mine, line }];
  };
  for (const r of rows) out.push(...one(r));
  return out;
}
/** And joined again, where it is said to be the number after all and both lines are still here. */
function together(rows, yes) {
  const at = new Map(rows.map((r) => [r.line, r])), into = new Map(), done = new Set(), gone = new Set(), now = new Map();
  for (const r of rows) if (r.in && yes(r.in.by) && at.has(r.in.line)) into.set(r.in.line, [...(into.get(r.in.line) ?? []), r.line]);
  // what a line had taken the place of goes into it first, so it is all kept beside the last
  const join = (line) => {
    if (done.has(line)) return;
    done.add(line);
    for (const was of into.get(line) ?? []) {
      join(was);
      const { in: by, last: _last, ...old } = at.get(was), { last, over: _over, ...fresh } = at.get(line), row = { ...old, ...fresh };
      delete row.over;
      const joined = { ...kept(old, fresh, by.by, row), line: old.line };
      if (last === "new") joined.last = Object.fromEntries(Object.keys(joined).filter((k) => !same(joined[k], old[k])).map((k) => [k, old[k] ?? null])); else if (last) joined.last = last;
      gone.add(was); now.set(line, old.line); at.set(line, joined);
    }
  };
  for (const line of into.keys()) join(line);
  if (!gone.size) return rows;
  return rows.filter((r) => !gone.has(r.line)).map((r) => { const x = at.get(r.line); return x.in && now.has(x.in.line) ? { ...x, in: { ...x.in, line: now.get(x.in.line) } } : x; });
}
export function asSaid(rows, kind, said) {
  const key = numberOfKind(kind), day = KINDS[kind]?.[2];
  if (!key || !rows || !Object.keys(said).length) return rows;
  let out = rows;
  if (rows.some((r) => r.over?.by && said[r.over.by] === false)) out = apart(out, (by) => by && said[by] === false);
  out = out.map((r) => numbered(r, key, said));
  if (out.some((r) => r.in && said[r.in.by] === true)) out = together(out, (by) => said[by] === true);
  return out.length === rows.length ? out : out.sort((a, b) => (a[day] < b[day] ? -1 : a[day] > b[day] ? 1 : a.line - b.line));
}
/** Read by that column as the number, or by none, and not because anyone said so. */
const readBy = (rows, kind, heading) => { const key = numberOfKind(kind), k = norm(heading); return rows.map((r) => {
  if (!r.marked) return r;
  const { sure: _sure, ...marked } = r.marked, x = { ...r, marked };
  return k && columnsIn(marked).some((h) => norm(h) === k) ? withIt(turnedTo(x, k), key) : without(x, key);
}); };
export function byItself(rows, kind, said) {
  const mine = columnsOf(rows).filter((h) => said[norm(h)] !== false), at = (h) => { const i = WEAK.indexOf(norm(h)); return i < 0 ? WEAK.length : i; };
  if (!mine.length && !rows.some((r) => r.marked)) return rows;
  if (mine.some((h) => said[norm(h)] === true)) return asSaid(readBy(rows, kind, null), kind, said);
  // a heading that suggests nothing by itself ("Inv ref") is read by only where the owner picked it, or a layout like this one taught it
  const picked = new Set(rows.filter((r) => r.marked).map(under)), known = (h) => at(h) < WEAK.length || (kind === "bills" && weakBill(h)), first = (h) => (known(h) ? at(h) : -1);
  return readBy(rows, kind, mine.filter((h) => known(h) || picked.has(norm(h))).sort((a, b) => first(a) - first(b)).find((h) => !judged(kind, null, rows, h)));
}
export function readAlike(lists, kind, said) {
  const key = numberOfKind(kind), by = lists.map((rows) => rows?.find((r) => r.marked && r[key])?.marked.under ?? null), open = [...new Map(by.toReversed().filter(Boolean).map((h) => [norm(h), h])).values()];
  if (open.length < 2 || Object.values(said).includes(true)) return lists;
  const has = (rows, k) => rows.some((r) => r.marked && columnsIn(r.marked).some((h) => norm(h) === k)), all = open.filter((h) => said[norm(h)] !== false && lists.every((rows, i) => !by[i] || has(rows, norm(h))));
  const holds = (h) => { let had = []; return lists.every((rows, i) => { const ok = !by[i] || !judged(kind, had, rows, h); if (by[i]) had = had.concat(rows); return ok; }); };
  const one = all.find(holds) ?? all[0];
  if (!one) return lists;
  return lists.map((rows, i) => (!by[i] || norm(by[i]) === norm(one) ? rows : rows.some((r) => r.over || r.in) ? asSaid(rows, kind, { ...Object.fromEntries(columnsOf(rows).map((h) => [norm(h), false])), [norm(one)]: true }) : readBy(rows, kind, one)));
}
/** A file's headings, with the one its lines are read by now said to be the number. */
export function headingsBy(headings, rows, kind) {
  const key = numberOfKind(kind), now = norm(rows?.find((r) => r.marked && r[key])?.marked.under), at = (k) => k === key || k === "invoice";
  return !now || !headings || headings.some(([k, h]) => at(k) && norm(h) === now) ? headings : headings.map(([k, h]) => [norm(h) === now ? key : at(k) ? "" : k, h]);
}
export const unsaid = (rows, kind, heading) => apart(rows, (by) => by === norm(heading)).map((r) => (under(r) === norm(heading) ? without(r, numberOfKind(kind)) : r));

/** Those lines as { no, who, whoNo, day }, by what stands under one heading. A line read under a clear one says its own number. */
function valued(rows, kind, heading) {
  const [key, who, day] = KINDS[kind], k = norm(heading), out = [];
  for (const r of rows ?? []) {
    const own = !r.marked ? r[key] : under(r) === k ? r.marked.no : r.marked.also?.[Object.keys(r.marked.also).find((h) => norm(h) === k)];
    const no = numberIn(own);
    if (/\d/.test(no)) out.push({ no, who: businessKey(r[who]), name: r[who], whoNo: r.whoNo, day: r[day], code: r.code, what: r.what, cents: r.cents, qty: r.qty });
  }
  return out;
}
/** And by the number each is read by, whatever it stood under. */
const usedIn = (rows, kind) => { const [key, who, day] = KINDS[kind]; return rows.filter((r) => r[key]).map((r) => ({ no: r[key], who: businessKey(r[who]), name: r[who], whoNo: r.whoNo, day: r[day], cents: r.cents })); };
/** The first number that comes back on another day, or for another of them; most: only where most of the new ones do. */
function backAgain(kind, had, fresh, most = false) {
  // each supplier numbers its own bills, so theirs are set beside their own
  const own = kind !== "invoices" || most, at = (x) => (own ? `${x.who}|` : "") + fold(x.no), was = new Map(), all = new Set(), back = new Set();
  for (const x of had) { const o = was.get(at(x)) ?? was.set(at(x), { days: new Set(), who: new Set(), name: x.name }).get(at(x)); o.days.add(x.day); o.who.add(x.who); if (x.whoNo) o.who.add(x.whoNo); }
  let why = null;
  for (const x of fresh) {
    if (most && x.cents < 0) continue;
    all.add(at(x));
    const o = was.get(at(x));
    if (!o || (most && [...o.days].every((d) => daysApart(d, x.day) > ANOTHER_YEAR))) continue;
    const more = o.days.has(x.day) ? null : `${x.no} stands on more than one day, counting what you sent before`;
    const said = more ?? (o.who.has(x.who) || (x.whoNo && o.who.has(x.whoNo)) || (!own && mayBeOne(o.name, x.name)) ? null : `${x.no} stands for more than one of your ${KINDS[kind][3]}, counting what you sent before`);
    if (!said) continue;
    why ??= said;
    back.add(at(x));
  }
  return most && !(back.size > 1 && back.size * 2 > all.size) ? null : why;
}
export const NO_FIGURE = "nothing stands with a figure in it";
export function judged(kind, had, fresh, heading) {
  const mine = valued(fresh, kind, heading);
  return mine.length ? notNumbers(mine, KINDS[kind][3], mayBeOne) ?? backAgain(kind, valued(had, kind, heading), mine) : NO_FIGURE;
}

export function cameBack(kind, had, fresh, said = {}, sure = []) {
  const [key] = KINDS[kind] ?? [], open = key && had?.length ? fresh.find((r) => r[key] && r.marked && said[under(r)] !== false && !sure.includes(under(r))) : null;
  if (!open) return null;
  const heading = open.marked.under, is = said[norm(heading)] === true;
  const why = backAgain(kind, usedIn(had, kind), usedIn(fresh.filter((r) => under(r) === norm(heading)), kind), is);
  return why ? { heading, why } : null;
}

/** So many times a customer has to come back under another number before a heading that only suggests is taken without a word. */
const TRIED = 3;
/** "Inv #" can be nothing else. */
const SAYS_SO = /^\s*inv(?:oice)?\.?\s*#/i;
export function untried(had, fresh, said = {}) {
  const read = (rows) => rows.find((r) => r.invoice), by = (r) => (r?.marked?.under ? norm(r.marked.under) : ""), was = had?.length ? read(had) : null, now = read(fresh), open = [was, now].find((r) => r && by(r) && !SAYS_SO.test(r.marked.under) && said[by(r)] === undefined);
  if (!was || !now || !open) return null;
  if (by(was) !== by(now)) return columnsOf(fresh).some((h) => norm(h) === by(open)) ? { heading: open.marked.under } : null;
  const days = Map.groupBy([...had, ...fresh], (r) => businessKey(r.who));
  let n = 0;
  for (const rows of days.values()) { n += new Set(rows.map((r) => r.when)).size - 1; if (n >= TRIED) return null; }
  return { heading: open.marked.under };
}

export function doubted(kind, lists, said = {}, sure = []) {
  const [key, who, day, whose] = KINDS[kind] ?? [], out = [];
  if (!key) return out;
  const open = new Map(lists.flat().filter((r) => r.marked && said[under(r)] !== false && !sure.includes(under(r))).map((r) => [under(r), r.marked.under]));
  for (const [k, heading] of open) {
    let why = null, had = [];
    for (const rows of lists) {
      const mine = rows.filter((r) => under(r) === k).map((r) => withIt(r, key));
      why = (said[k] ? null : notNumbers(mine.map((r) => ({ no: numberIn(r.marked.no), who: businessKey(r[who]), name: r[who], day: r[day], code: r.code, what: r.what })), whose, mayBeOne)) ?? cameBack(kind, had, mine, said, sure)?.why ?? null;
      if (why) break;
      had = had.concat(mine, rows.filter((r) => under(r) !== k && r[key]));
    }
    if (why) out.push({ heading, why });
  }
  return out;
}

export const changed = (kind, heading, is, n, back = 0) => { const count = (x) => x.toLocaleString("en-US"), lines = `${count(n)} ${n === 1 ? "line" : "lines"} you had ${n === 1 ? "is" : "are"}`; return is
  ? `${heading} is ${calledNumber(kind)} now.${n ? ` ${lines} read by it.` : ""}${back ? ` ${count(back)} ${back === 1 ? "line takes the place of one" : "lines take the places of ones"} you had.` : ""} I won't ask again.`
  : `${heading} isn't ${calledNumber(kind)} any more.${n ? ` ${lines} read without one.` : ""}${back ? ` ${count(back)} ${back === 1 ? "line whose place was taken is" : "lines whose places were taken are"} back.` : ""}`; };

export function choicesOf(kind, headings, numbers) {
  const key = numberOfKind(kind), said = numbers?.[kind] ?? {};
  if (!key) return [];
  // a clear heading beside it is the number whatever was said of the other
  const at = (k) => k === key || k === "invoice", taken = headings.find(([k]) => at(k))?.[1], sure = taken && clearNumber(kind, taken);
  return headings.flatMap(([k, heading]) => { const own = said[norm(heading)]; return own ? (sure ? [] : [{ heading, is: own.is }]) : at(k) && !sure ? [{ heading, is: true }] : []; }).slice(0, 4);
}
