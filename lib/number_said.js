/**
 * Is that column the number of the invoice, the bill or the order? Judged over every file they have sent, and asked once
 * (docs/build/TOGETHER.md). "Ref" with a customer's number in it is there once in each week's file, so no one file shows it:
 * the next week's does, where C-101 stands on another day. Taken for the invoice's number then, each file would take the
 * last one's place.
 *
 * A line read under a heading that only suggests keeps what stood there, whether it is used or not: marked: { under: "Ref",
 * no: "C-101" }. So the owner's answer mends the lines kept before it, and a changed answer mends them back.
 * What they said is in setup, numbers: { invoices: { ref: { heading: "Ref", is: true } } }, by the kind of file.
 *
 *   saidFor(numbers, kind) -> { ref: true }              what they said, as the readers take it
 *   answerOf(numbers, kind, headings, is) -> numbers     with these headings said to be it, or not to be
 *   asSaid(rows, kind, said) -> rows                     each line with its number, or without, as they said
 *   cameBack(kind, had, fresh, said) -> { heading, why } | null   a number of the new lines that stands in the lines before on
 *                        another day, or for another customer, under a heading nobody has been asked about
 *   unsaid(rows, kind, heading) -> rows                  the lines read under that heading without a number, till they say
 *   doubted(kind, lists, said) -> [{ heading, why }]     the same over many files at once, oldest first, for a live connection
 *   changed(kind, heading, is, n) -> words, what a changed answer did to the n lines it is about
 *   choicesOf(kind, headings, numbers) -> [{ heading, is }]       those of a file's columns an answer can be changed for
 * Pure.
 */
import { SURE, notNumbers, numberIn, sureBill } from "./doc_number.js";
import { businessKey, norm } from "./importer.js";
import { calledNumber } from "./number_words.js";

const KINDS = { invoices: ["invoice", "who", "when", "customers"], bills: ["bill", "supplier", "when", "suppliers"], purchase_orders: ["po", "supplier", "ordered", "suppliers"] };
export const numberOfKind = (kind) => KINDS[kind]?.[0] ?? null;
const CLEAR = { invoices: (h) => SURE.includes(norm(h)), bills: (h) => /^bill/.test(norm(h)) || sureBill(h) || SURE.includes(norm(h)), purchase_orders: (h) => /^(?:po|purchase|order)/.test(norm(h)) };
export const clearNumber = (kind, heading) => Boolean(CLEAR[kind]?.(heading));
const fold = (no) => String(no ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").replace(/^\D+(?=\d)/, "").replace(/^0+(?=.)/, "");
const under = (r) => (r.marked ? norm(r.marked.under) : null);

export const saidFor = (numbers, kind) => Object.fromEntries(Object.entries(numbers?.[kind] ?? {}).map(([k, v]) => [k, v.is === true]));
export const answerOf = (numbers, kind, headings, is) => ({ ...numbers, [kind]: { ...numbers?.[kind], ...Object.fromEntries(headings.filter((h) => norm(h)).map((h) => [norm(h), { heading: String(h).slice(0, 100), is }])) } });

const without = (r, key) => { if (r[key] == null) return r; const { [key]: _no, ...rest } = r; return key === "po" ? { ...rest, po: null } : rest; };
/** A number with no figure in it is a word: CASH, KM. */
const withIt = (r, key) => (/\d/.test(numberIn(r.marked.no)) ? (r[key] === r.marked.no ? r : { ...r, [key]: r.marked.no }) : without(r, key));
export function asSaid(rows, kind, said) {
  const key = numberOfKind(kind);
  if (!key || !rows || !Object.keys(said).length) return rows;
  return rows.map((r) => { const is = r.marked ? said[under(r)] : undefined; return is === undefined ? r : is ? withIt(r, key) : without(r, key); });
}
export const unsaid = (rows, kind, heading) => rows.map((r) => (under(r) === norm(heading) ? without(r, numberOfKind(kind)) : r));

export function cameBack(kind, had, fresh, said = {}) {
  const [key, who, day] = KINDS[kind] ?? [], open = key && had?.length ? fresh.find((r) => r[key] && r.marked && said[under(r)] === undefined) : null;
  if (!open) return null;
  // each supplier numbers its own bills, so theirs are set beside their own
  const own = kind !== "invoices", at = (r) => (own ? `${businessKey(r[who])}|` : "") + fold(r[key]), was = new Map();
  for (const r of had) if (r[key]) { const k = at(r), o = was.get(k) ?? was.set(k, { days: new Set(), who: new Set() }).get(k); o.days.add(r[day]); o.who.add(businessKey(r[who])); if (r.whoNo) o.who.add(r.whoNo); }
  for (const r of fresh) {
    const o = r[key] && under(r) === under(open) ? was.get(at(r)) : null;
    if (!o) continue;
    const more = o.days.has(r[day]) ? null : `${r[key]} stands on more than one day, counting what you sent before`;
    const why = more ?? (o.who.has(businessKey(r[who])) || (r.whoNo && o.who.has(r.whoNo)) ? null : `${r[key]} stands for more than one of your ${KINDS[kind][3]}, counting what you sent before`);
    if (why) return { heading: open.marked.under, why };
  }
  return null;
}

export function doubted(kind, lists, said = {}) {
  const [key, who, day, whose] = KINDS[kind] ?? [], out = [];
  if (!key) return out;
  const open = new Map(lists.flat().filter((r) => r.marked && said[under(r)] === undefined).map((r) => [under(r), r.marked.under]));
  for (const [k, heading] of open) {
    let why = null, had = [];
    for (const rows of lists) {
      const mine = rows.filter((r) => under(r) === k).map((r) => withIt(r, key));
      why = notNumbers(mine.map((r) => ({ no: numberIn(r.marked.no), who: businessKey(r[who]), day: r[day], code: r.code, what: r.what })), whose) ?? cameBack(kind, had, mine, said)?.why ?? null;
      if (why) break;
      had = had.concat(mine, rows.filter((r) => under(r) !== k && r[key]));
    }
    if (why) out.push({ heading, why });
  }
  return out;
}

export const changed = (kind, heading, is, n) => { const lines = `${n.toLocaleString("en-US")} ${n === 1 ? "line" : "lines"} you had ${n === 1 ? "is" : "are"}`; return is
  ? `${heading} is ${calledNumber(kind)} now.${n ? ` ${lines} read by it.` : ""} I won't ask again.`
  : `${heading} isn't ${calledNumber(kind)} any more.${n ? ` ${lines} read without one. If a newer file took the place of a line it shouldn't have, send the older file again.` : ""}`; };

export function choicesOf(kind, headings, numbers) {
  const key = numberOfKind(kind), said = numbers?.[kind] ?? {};
  if (!key) return [];
  // a clear heading beside it is the number whatever was said of the other
  const at = (k) => k === key || k === "invoice", taken = headings.find(([k]) => at(k))?.[1], sure = taken && clearNumber(kind, taken);
  return headings.flatMap(([k, heading]) => { const own = said[norm(heading)]; return own ? (sure ? [] : [{ heading, is: own.is }]) : at(k) && !sure ? [{ heading, is: true }] : []; }).slice(0, 4);
}
