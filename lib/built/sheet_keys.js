/**
 * Is this number, name or code one from before, written another way? (docs/build/BUILDER.md, section 9.) A spreadsheet program spoils an order number
 * without a word: 00417 becomes 417, 3-4 becomes 4-Mar, 12300000001 becomes 1.23E+10. And people write 1040 where a paper says J-1040. None of these is
 * taken for the same by itself: the owner is asked, with the two side by side.
 *
 *   alike(a, b)          why b may be a written another way, as a word for the test of it, or null
 *   spoiled(xs)          those among a column's numbers that a spreadsheet program has plainly spoiled: [{ line, v, why }]
 *   farOff(mine, rest)   of numbers brought in, the ones far above everything else, which would pull the numbering after them
 * Pure.
 */
import { fold } from "../ontology.js";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], monthOf = (w) => MONTHS.indexOf(w.toLowerCase().slice(0, 3)) + 1;
const SCI = /^\d(?:[.,]\d+)?e\+?\d{1,3}$/i, DIGITS = /^\d+$/, joined = (xs) => [...xs].sort((a, b) => a - b).join();
/** The two or three small numbers of a code such as 3-4, 03/04 or 12-1-25. */
const partsOf = (s) => { const m = /^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2,4}))?$/.exec(s); return m ? m.slice(1).filter(Boolean).map((x) => +x % 100) : null; };
/** What such a code says once it was taken for a day: 4-Mar, Mar-04, 2026-03-04, 3/4/2026. */
function dayParts(s) {
  let m = /^(\d{1,4})[- ]([a-z]{3,9})\.?(?:[- ,]+(\d{2,4}))?$/i.exec(s) ?? /^([a-z]{3,9})\.?[- ](\d{1,4})(?:[- ,]+(\d{2,4}))?$/i.exec(s);
  if (m) { const w = m.slice(1, 3).find((x) => /[a-z]/i.test(x)), d = m.slice(1, 3).find((x) => !/[a-z]/i.test(x)), mo = monthOf(w); return mo ? { mo, d: +d % 100, y: m[3] ? +m[3] % 100 : null } : null; }
  m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s); if (m) return { mo: +m[2], d: +m[3], y: +m[1] % 100 };
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d\d)$/.exec(s); return m ? { mo: +m[1], d: +m[2], y: +m[3] % 100 } : null;
}
function asDay(code, day) {
  const d = dayParts(day), c = partsOf(code); if (!d) return false;
  if (!c) { const m = /^([a-z]{3,9})[- ]?(\d{1,2})$/i.exec(code); return Boolean(m && !dayParts(code) && monthOf(m[1]) === d.mo && +m[2] === d.d); }
  return c.length === 2 ? joined(c) === joined([d.mo, d.d]) || (d.y != null && joined(c) === joined([d.mo, d.y])) : d.y != null && joined(c) === joined([d.mo, d.d, d.y]);
}
const asShort = (long, sci) => { if (!SCI.test(sci)) return false; const v = Number(long.replace(",", ".")), places = /[.,](\d+)/.exec(sci)?.[1].length ?? 0; return Number.isFinite(v) && v > 0 && Number(v.toExponential(places)) === Number(sci.replace(",", ".")); };
/** Letters in front, and the number they stand before: "J-1040" is ["j", "1040"]. */
const fronted = (s) => { const m = /^([a-z]*)[\s#.:_-]*(\d+(?:[-/.]\d+)*[a-z]?)$/i.exec(s.replace(/^#\s*/, "")); return m ? [m[1].toLowerCase(), m[2].toLowerCase()] : null; };
const bare = (x) => x.replace(/^0+(?=\d)/, ""), plain = (x) => x.replace(/,(?=\d{3}(?!\d))/g, "");
export function alike(a, b) {
  const x = String(a ?? "").trim(), y = String(b ?? "").trim(); if (!x || !y || fold(x) === fold(y)) return null;
  if (asDay(x, y) || asDay(y, x)) return "day"; if (asShort(x, y) || asShort(y, x)) return "short";
  const nx = plain(x), ny = plain(y);
  if (DIGITS.test(nx) && DIGITS.test(ny)) return bare(nx) === bare(ny) || (nx.length === ny.length && nx.length > 15 && nx.slice(0, 15) === ny.slice(0, 15)) ? "zeros" : null;
  if (/^\d+(\.\d+)?$/.test(nx) && /^\d+(\.\d+)?$/.test(ny)) return Number(nx) === Number(ny) ? "zeros" : null;
  const p = fronted(x), q = fronted(y); return p && q && bare(p[1]) === bare(q[1]) && (p[0] === q[0] || !p[0] || !q[0]) ? "front" : null;
}
/** xs: [{ line, v }]. A number shortened to 1.23E+10 has lost its end, and a day among numbers was most likely one of them. */
export function spoiled(xs) {
  const codes = xs.filter((x) => !dayParts(x.v) && /\d/.test(x.v)).length;
  return xs.flatMap((x) => (SCI.test(x.v) && x.v.includes("+") ? [{ ...x, why: "short" }] : dayParts(x.v) && codes > xs.length / 2 ? [{ ...x, why: "day" }] : []));
}
/** mine: the numbers brought in; rest: those that stand here or were given, and where the numbering starts. One or two far above all the others. */
export function farOff(mine, rest) {
  const all = [...new Set([...mine, ...rest])].sort((a, b) => a - b), of = new Set(mine);
  for (let i = 1; i < all.length; i += 1) if (all[i] > all[i - 1] * 3 && all[i] - all[i - 1] > 100 && all.length - i <= Math.max(1, Math.floor(i / 10)) && all.slice(i).every((v) => of.has(v))) return all.slice(i);
  return [];
}
