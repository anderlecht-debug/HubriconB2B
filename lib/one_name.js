/**
 * Whether two names may be one customer or one supplier, written two ways. It is only ever a reason to ask: nothing is joined by it.
 *   shortFor(a, b)      why one reads as the other cut short, in words for the owner ("H.S." could be short for "High School"), or null
 *   parts(s), cut(a, b)  a name's words, and whether one is another with letters left out of its middle (lib/short_names.js)
 *   mayBeOne(a, b)      on one paper of one day, where a paper has one customer: cut short, or starting with the same word
 * Pure.
 */
const words = (s) => String(s ?? "").toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").split(/[^a-z0-9.]+/).filter((w) => /[a-z0-9]/.test(w));
/** "h.s." is two letters, "hs" is a word that may be them. */
export const parts = (s) => words(s).flatMap((w) => (/^(?:[a-z]\.)+[a-z]?\.?$/.test(w) ? w.split(".").filter(Boolean) : [w.replace(/\./g, "")]));
const LITTLE = new Set(["of", "the", "and", "for"]);
/** "mfg" is manufacturing with letters left out: the same first letter, the rest in order. */
const COMPANY = new Set(["co", "inc", "ltd", "llc", "corp"]);
export const cut = (short, long) => {
  // the start of a word ("Mach") is as like another name as this one, so only letters left out of its middle count
  if (COMPANY.has(short) || long.startsWith(short)) return false;
  if (short.length < 2 || long.length < short.length + 2 || short[0] !== long[0] || /\d/.test(short + long)) return false;
  let i = 0;
  for (const c of long) if (c === short[i]) i++;
  return i === short.length;
};
/** The words of the short one stand for all of the words of the long one, in order: whole, cut, or by first letters. */
function stands(s, l) {
  if (!s.length || !l.length) return !s.length && !l.length;
  if ((s[0] === l[0] || cut(s[0], l[0]) || (/^[a-z]$/.test(s[0]) && l[0][0] === s[0])) && stands(s.slice(1), l.slice(1))) return true;
  const n = s[0].length;
  return n >= 2 && n <= 5 && !/\d/.test(s[0]) && l.length >= n && [...s[0]].every((c, i) => l[i][0] === c) && stands(s.slice(1), l.slice(n));
}
export function shortFor(a, b) {
  const one = parts(a), two = parts(b), plain = (xs) => xs.filter((w) => !LITTLE.has(w));
  if (one.join("") === two.join("") || !one.length || !two.length) return null;
  const [s, l, short, long] = one.join("").length < two.join("").length ? [one, two, a, b] : [two, one, b, a];
  // the first word is the name itself: the same in both, and long enough to be one
  if (s[0] !== l[0] || s[0].length < 4 || s.length < 2) return null;
  if (!stands(s.slice(1), l.slice(1)) && !stands(plain(s).slice(1), plain(l).slice(1))) return null;
  const rest = (x) => String(x).trim().split(/\s+/);
  let x = rest(short), y = rest(long);
  while (x.length > 1 && y.length > 1 && x[0].toLowerCase() === y[0].toLowerCase()) { x = x.slice(1); y = y.slice(1); }
  return `"${x.join(" ")}" could be short for "${y.join(" ")}"`;
}
export const mayBeOne = (a, b) => {
  const x = parts(a), y = parts(b);
  return x.join("") === y.join("") || Boolean(shortFor(a, b)) || (x[0] === y[0] && (x[0]?.length ?? 0) >= 4);
};
