/**
 * Which line of a table its headings stand on (docs/build/BUILDER.md, section 9). A shop writes its own name over a list, in one box or in four, puts
 * "Quantity" over a row of figures, and says "(in)" and "lb" under the headings. None of those is what a column is called.
 *
 *   headAt(rows)        the place among the rows of the headings, or -1
 *   gridHeadAt(rows)    the place of headings that are figures: "Size, 100, 250, 500", or -1
 *   groupsOver(rows, h) headings over two rows where the first groups the second: "Order" over "No" and "Date". The headings joined, or null
 *   unitsIn(row)        whether a line holds nothing but units: "(in)", "lb", "$"
 *   topOf(cell)         { n } a figure that stands over a column: 100, "1,000", "10-49", "50+". { is: "month" | "weekday" }. Or null
 *   knownAs(cell)       whether these are words lists are headed with
 * Pure.
 */
import { headingsAt } from "../own_kind.js";
import { wordsOf } from "../own_sheet.js";

const filled = (r) => r.cells.filter(Boolean), wordy = (r) => filled(r).every((c) => !/\d/.test(c));
const USUAL = new Set(`account address age amount area bay bin board by call called carrier case category cavity cell city class client code coming color company condition contact cost count crate crew cust customer cut date day days
  deliver delivered delivery dept depth description destination diameter done driver due each email employee end every expected finish finished first freight gauge grade group height here hour id in invoice item job kind last late left
  length line location lot machine made maker man material metal minute model mold month name need needed next note number on operator or order ordered out owed owner pack paid paper part pay person phone piece place plant po power press
  price priority process product project promised purpose qty quantity quote rack rate received ref remark rep required route run salesperson sample ship shipped shop signed site size sku sold sq stage stand start started state status step stock stop store street
  style supplier table tag task team temp tension terms thick thickness time tolerance ton tool total town truck type unit used value vendor via volume warehouse week weight what when where who width work worker year zip`.split(/\s+/));
export const knownAs = (c) => { const w = wordsOf(c); return w.length > 0 && w.length < 5 && !/\d/.test(c) && (USUAL.has(w.at(-1)) || w.every((x) => USUAL.has(x))); };
const known = (r) => filled(r).filter((c) => knownAs(c) || /^(?:month|weekday)$/.test(topOf(c)?.is)).length, once = (r) => new Set(filled(r).map((c) => c.toLowerCase())).size === filled(r).length;

const MONTH = /^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?(?:[\s'-]*\d{2,4})?$/i, WEEKDAY = /^(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\.?(?:\s+\d{1,2}(?:\/\d{1,2})?)?$/i;
const FIGURE = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\s*(?:-|\u2013|to)\s*(?:\d{1,3}(?:,\d{3})+|\d+))?\s*(?:\+|or more|and up|& up|up)?\s*(?:ea|each|pcs?|pieces?|qty|sheets?|sets?|units?|copies)?\.?$/i;
export function topOf(cell) { const c = String(cell ?? "").trim(); if (MONTH.test(c)) return { is: "month" }; if (WEEKDAY.test(c)) return { is: "weekday" }; const x = FIGURE.exec(c); return x ? { is: "figure", n: Number(x[1].replace(/,/g, "")) } : null; }

const UNIT = /^(?:in|inch(?:es)?|ft|feet|yd|mm|cm|m|lbs?|pounds?|oz|kg|g|gal|qt|l|ml|\$|usd|%|ea|each|pcs?|pieces?|hrs?|hours?|min|minutes?|sec|days?|(?:\u00b0|deg(?:rees)?\.? ?)?[fc]|mils?|thou|psi|tons?|sq\.? ?(?:in|ft)|cases?|sheets?|\$ ?\/ ?(?:ea|lb|hr|ft|sheet))\.?$/i;
export const unitsIn = (r) => { const f = filled(r); const is = f.filter((c) => UNIT.test(c.replace(/^\(|\)$/g, ""))).length; return (f.length > 1 || (f.length === 1 && /^\(?(?:\p{Sc}|usd|\$ ?\/ ?\w+)\)?$/iu.test(f[0]))) && is > 0 && !f.some((c) => /^max/i.test(c)) && (f.every((c) => /^\([^()\d]{1,14}\)$/.test(c) || UNIT.test(c)) || (is * 3 >= f.length * 2 && f.every((c) => /^[^\d]{1,8}$/.test(c)))); };

/** The first and the last column of a run of figures that rise from one to the next, and nothing after it but words: [a, b] or null. */
function rising(cells) {
  const at = cells.flatMap((c, i) => (topOf(c)?.is === "figure" ? [i] : [])); if (at.length < 2) return null;
  const [a, b] = [at[0], at.at(-1)], full = cells.flatMap((c, i) => (c ? [i] : []));
  if (full.filter((i) => i >= a && i <= b).length !== at.length || full.some((i) => i < a && /\d/.test(cells[i])) || full.some((i) => i > b && /\d/.test(cells[i]))) return null;
  return at.every((i, k) => !k || topOf(cells[i]).n > topOf(cells[at[k - 1]]).n) ? [a, b, at.length] : null;
}
export function gridHeadAt(rows) {
  for (let i = 0; i < Math.min(rows.length - 1, 15); i += 1) {
    const { cells } = rows[i], run = rising(cells); if (!run) continue; const [a, b, many] = run, sides = cells.slice(0, a).filter(Boolean), under = rows.slice(i + 1, i + 4);
    // what stands at the side of it is there too, and says something on the lines under it
    if (a === 0 || !under.some((r) => r.cells.slice(0, a).some(Boolean) && r.cells.slice(a, b + 1).filter(Boolean).length * 2 >= many)) continue;
    const named = sides.length > 0 && sides.every(knownAs), money = under.some((r) => r.cells.slice(a, b + 1).some((c) => /\$|\d\.\d/.test(c))) && !cells.slice(a, b + 1).some((c) => /\$|\d\.\d/.test(c));
    if (!(named || (!sides.length && many > 2) || (money && many > 2 && sides.every((c) => !/\d/.test(c))))) continue;
    // under headings that are words and stand over the same columns, it is a line like the others
    if (rows.slice(0, i).some((r) => wordy(r) && r.cells.slice(a, b + 1).filter(Boolean).length * 4 >= many * 3 && known(r) * 2 >= filled(r).length)) return -1;
    return i;
  }
  return -1;
}
export function headAt(rows) {
  let at = headingsAt(rows); const grid = gridHeadAt(rows); if (grid >= 0 && (at < 0 || at > grid || filled(rows[at]).length < filled(rows[grid]).length * 0.75 || known(rows[at]) * 2 < filled(rows[at]).length)) return grid;
  // what the shop is called and who keeps the list, box by box over the headings: the line under it says what lists are headed with, and it doesn't
  for (let i = at; i >= 0 && i < at + 2; i += 1) {
    const a = rows[at], b = rows[i + 1]; if (!b || !rows[i + 2] || !wordy(b) || filled(b).length < 2 || filled(b).length < filled(a).length * 0.75) break;
    const lead = a.cells.findIndex(Boolean); if (!b.cells[lead] || b.cells[lead] === a.cells[lead] || unitsIn(b)) break;   // the second row of one heading
    if (known(b) > known(a) && known(b) * 2 >= filled(b).length && once(b)) { at = i + 1; break; }
  }
  return at;
}
export function groupsOver(rows, h) {
  const a = rows[h - 1], b = rows[h]; if (!a || !b || a.line + 1 !== b.line || !wordy(a) || !wordy(b)) return null;
  const said = (xs) => xs.filter(Boolean).map((x) => x.toLowerCase()), heads = said(b.cells), twice = new Set(heads).size < heads.length; if (!twice || filled(a).length < 2) return null;
  let over = ""; const joined = Array.from({ length: Math.max(a.cells.length, b.cells.length) }, (_, i) => { if (a.cells[i]) over = a.cells[i]; const y = b.cells[i] ?? ""; return y ? `${over} ${y}`.trim() : a.cells[i] ?? ""; }), all = said(joined);
  return new Set(all).size === all.length ? joined : null;
}
