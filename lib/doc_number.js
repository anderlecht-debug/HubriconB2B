/**
 * Which column is the number of the invoice, the bill or the order, where its heading alone can't settle it. A heading only
 * suggests, the values decide: "Ref" is the invoice's number in one export and the rep's initials in the next, and taken for
 * the number there it makes six orders one. One rule for invoices, bills and purchase orders (docs/build/TOGETHER.md).
 *
 *   SURE, WEAK           headings that are the number, and headings that may be, the likeliest first
 *   sureBill(heading)    on a file of bills, a vendor's or a supplier's invoice number is the bill's number: "Vendor Inv #"
 *   weakBill(heading)    and its ref or its document may be
 *   numberIn(cell)       what a cell says of the number: nothing, where it says "N/A" or "-"
 *   notNumbers(lines, whose, alike)   why these values are not document numbers, in words for the owner ("KM stands on 6 different
 *                        days"), or null. lines: [{ no, who, name?, day, code?, what? }], every line read (name: who, as written). whose: "customers" or "suppliers"
 *   weighed(headings, weak, read, whose, said)   read(at) gives the lines with that column taken for the number: { at } of the first
 *                        whose values hold, else { at: null, not: [{ heading, why }], aside }, those to ask about, and the first column
 *                        left. said: { ref: true }, what the owner has said of a heading before (lib/number_said.js): never asked again
 *                        alike(a, b): whether two names may be one customer (lib/one_name.js). Without it no two are: /start has no use for it
 * Pure.
 */
import { parseDate } from "./bank.js";

export const SURE = ["invoiceno", "invoicenumber", "invoice", "invoicenum", "invno", "invnumber", "invnum"];
export const WEAK = ["num", "no", "docnumber", "documentnumber", "docno", "docnum", "documentno", "refnumber", "refno", "transactionno", "transactionnumber", "inv", "doc", "ref", "reference", "referenceno", "referencenumber", "number"];
const norm = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const theirs = (h) => /^(?:vendor|vend|supplier|supp)s?(.*)$/.exec(norm(h))?.[1] ?? "";
export const sureBill = (h) => /^(?:invoice|inv|bill)(?:no|num|number|id)?$/.test(theirs(h));
export const weakBill = (h) => /^(?:ref|reference|doc|document)(?:no|num|number|id)?$/.test(theirs(h));
export const numberIn = (v) => { const s = String(v ?? "").trim(); return /^(?:n\/?a|none|null|nil|-+|0+)$/i.test(s) ? "" : s; };

/** (555) 555-0101, 555.555.0101, +1 555 555 0101; ten figures alone only where they could be dialled. */
const PHONE = /^(?:\+?1[\s.-]?)?(?:\(\d{3}\)\s?|\d{3}[\s.-])\d{3}[\s.-]\d{4}(?:\s*(?:x|ext\.?)\s*\d+)?$|^\+?1?[2-9]\d{2}[2-9]\d{6}$/i;
const n$ = (n) => n.toLocaleString("en-US"), cut = (s) => (s.length > 40 ? `${s.slice(0, 39)}…` : s), fold = (s) => String(s ?? "").trim().toLowerCase();

export function notNumbers(lines, whose = "customers", alike = null) {
  // each supplier numbers its own bills, so two of them may share a number by chance, on two days: no sign. One number over
  // three or more, often, or the only number there is over two, is no bill's
  const of = new Map(), bills = whose === "suppliers";
  let codes = 0, said = 0;
  for (const x of lines) {
    const no = String(x.no ?? "").trim(), k = no.toLowerCase();
    if (!no) continue;
    said++;
    if (!of.has(k)) of.set(k, { no, days: new Set(), who: new Map(), names: new Map() });
    const o = of.get(k), own = o.who.get(x.who) ?? o.who.set(x.who, new Set()).get(x.who);
    o.names.set(x.who, String(x.name ?? x.who ?? "").trim()); own.add(x.day); if (!bills) o.days.add(x.day); else if (own.size > o.days.size) o.days = own;
    if (k === fold(x.code) || k === fold(x.what)) codes++;
  }
  const all = [...of.values()];
  if (!all.length) return null;
  // one number on one day under two names that may be one customer is that customer typed two ways, which the map asks about (lib/resolve.js): no sign
  // against the number. Where it is more than half of them, it is
  if (!bills && alike) { const twice = all.filter((o) => { const [first, ...rest] = o.names.values(); return rest.length && o.days.size === 1 && rest.every((n) => alike(first, n)); }); if (twice.length * 2 <= all.length) for (const o of twice) o.who = new Map([...o.who].slice(0, 1)); }
  const most = (is) => { const those = all.filter(is); return those.length * 2 > all.length ? cut(those[0].no) : null; };
  const widest = (k) => all.reduce((a, b) => (b[k].size > a[k].size ? b : a)), days = widest("days"), who = widest("who");
  const phone = most((x) => PHONE.test(x.no)), day = most((x) => parseDate(x.no) != null), bare = all.filter((x) => !/\d/.test(x.no));
  if (phone) return `${phone} looks like a phone number`;
  if (codes * 2 > said) return `${cut(all[0].no)} is the item's own code`;
  if (days.days.size > 1) return `${cut(days.no)} stands on ${n$(days.days.size)} different days`;
  if (who.who.size > (bills && all.length > 1 ? 2 : 1) && (!bills || all.filter((x) => x.who.size > 1).length * 10 > all.length)) return `${cut(who.no)} stands for ${n$(who.who.size)} different ${whose}${bills ? "" : `, ${who.who.size > 2 ? "among them " : ""}${[...who.names.values()].slice(0, 2).map(cut).join(" and ")}`}`;
  if (day) return `${day} looks like a date`;
  if (bare.length * 10 > all.length) return `${cut(bare[0].no)} has no figure in it`;
  // 1, 2, 3 down the file counts its lines, and the next file starts at 1 again
  const counts = all.map((x) => Number(x.no));
  if (said > 2 && all.length === said && Math.min(...counts.slice(0, 9)) === 1 && counts.every((c) => c >= 1 && c <= said * 1.2 + 1)) return "it only counts the lines, 1, 2, 3";
  return null;
}

export function weighed(headings, weak, read, whose, said = {}, alike = null) {
  const not = [], h = headings.map(norm), own = h.findIndex((x, at) => said[x] === true && read(at).some((l) => l.no));
  if (own >= 0) return { at: own, not };
  for (const name of weak) for (const [at, x] of h.entries()) {
    if (x !== name || said[x] === false || not.some((n) => n.at === at)) continue;
    const lines = read(at);
    if (!lines.some((l) => l.no)) continue;
    const why = notNumbers(lines, whose, alike);
    if (!why) return { at, not: [] };
    not.push({ at, heading: String(headings[at] ?? "").replace(/\s+/g, " ").trim(), why });
  }
  const no = h.findIndex((x) => said[x] === false);
  return { at: null, not, aside: not[0]?.at ?? (no < 0 ? null : no) };
}
/** What stood under a column that was left, kept on each line beside what was read without it. */
export const setAside = (rows, seen) => { const by = new Map(seen.filter((r) => r.marked).map((r) => [r.line, r.marked])); return by.size ? rows.map((r) => (by.has(r.line) ? { ...r, marked: by.get(r.line) } : r)) : rows; };
