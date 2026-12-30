/**
 * The names an owner writes short in their own sheets ("Ardmore" for "Ardmore Flavor & Fragrance"), set beside the full
 * names in their files (docs/build/ONTOLOGY.md, "The pipeline, measured"). A wrong join is worse than a question, so what
 * may fit is read wide and what joins by itself is read narrow:
 *
 *   it may be one     every word of the short name is somewhere in the full one: whole, cut short ("Tech", "mfg"), by first
 *                     letters ("CC"), or one letter out
 *   it is one         that is so of one name only, the short one says how the full one starts, in its order, and nothing
 *                     about it is a common word, a first name, or a number the full one doesn't have
 *
 * Anything between the two is asked. A name on the same sheets that fits nobody ("Hollis Medical") may be who "Hollis" is
 * short for, so it makes a question of what would have joined.
 *
 *   shortNames(full, said, { refused, askOnly })   { joined: [{ from, to, why }], asks: [{ from, to, either, why }] }
 *                                full: the names in their files; said: Map of each name on their sheets to how many lines
 *                                have it; refused(a, b): the owner said those two are not one; askOnly: join nothing, and ask of no single word
 *   finderOf(full)               (name) => { is: "one", to } | { is: "maybe", of: [names] } | null, for one name at a time
 * Pure.
 */
import { cut, parts } from "./one_name.js";
import { twoCodes } from "./same_item.js";
import { fold } from "./trade_words.js";

const COMPANY = new Set(["co", "inc", "ltd", "llc", "corp", "company", "corporation", "incorporated", "limited"]), LITTLE = new Set(["of", "the", "and", "for", "at", "in"]);
/** What may stand before the name itself: "Univ of Northern Marsh", "City of Dayton". */
const BEFORE = new Set(["univ", "university", "college", "city", "town", "village", "county", "state", "port", "school", "church", "bank", "dept", "department"]);
/** Words many names share, or that a sheet writes for no customer at all: one of them alone says too little to join by. */
const COMMON = new Set("north south east west northern southern eastern western central american america national united general first new old city state county town saint great golden royal global international allied modern standard superior premier quality best river lake valley mountain hill island ocean pacific atlantic stock shop house cash sample samples misc various counter internal office warehouse walkin customer client vendor supplier none lab labs university college school supply tool tools steel metal glass food foods auto home green blue black white red silver".split(" "));
const FIRST = new Set("james john robert michael mike david dave william bill richard rick joseph joe thomas tom charles charlie chris christopher daniel dan matthew matt anthony tony mark steven steve stephen paul andrew andy kenneth ken george kevin brian edward eddie ronald tim jason jeff ryan jacob gary eric larry scott frank ray greg sam jack dennis jerry peter pete henry carl arthur roger mary patricia jennifer linda elizabeth barbara susan jessica sarah karen nancy lisa betty sandra ashley emily donna michelle carol amanda melissa laura anna maria jose juan luis carlos".split(" "));
/** As many full names as one question holds: past that a word says nothing. */
export const EITHER = 8;

const wordsIn = (s) => { const all = parts(s), xs = all.filter((w) => !COMPANY.has(w)); return xs.length ? xs : all; };
const plain = (xs) => { const ys = xs.filter((w) => !LITTLE.has(w)); return ys.length ? ys : xs; };
const digits = (xs) => xs.filter((w) => /\d/.test(w)).sort().join(" ");
/** One letter out, in words long enough to tell: "Ardmoor", "Hollys". */
function slipped(a, b) {
  if (a === b || Math.min(a.length, b.length) < 5 || a[0] !== b[0] || Math.abs(a.length - b.length) > 1 || /\d/.test(a + b)) return false;
  let i = 0, j = 0;
  while (a[i] === b[i] && i < a.length && i < b.length) i++;
  while (a[a.length - 1 - j] === b[b.length - 1 - j] && j < Math.min(a.length, b.length) - i) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}
/** How one short word stands for one full one, sure enough to join by: whole, or cut short. */
const stands = (s, l) => s === l || (!/\d/.test(s + l) && ((s.length >= 3 && l.startsWith(s)) || cut(s, l)));
/** The short name's words, in order, are words of the full one from its first: "Copper Fox D", "Pell Tech", "Dunmore CC". */
function inOrder(s, l) {
  if (!s.length) return true;
  for (let i = 0; i < l.length; i++) {
    if ((stands(s[0], l[i]) || (s.length === 1 && s[0].length === 1 && !/\d/.test(s[0]) && l[i][0] === s[0])) && inOrder(s.slice(1), l.slice(i + 1))) return true;
    const n = s[0].length;
    if (n >= 2 && n <= 5 && !/\d/.test(s[0]) && l.length >= i + n && [...s[0]].every((c, k) => l[i + k][0] === c) && inOrder(s.slice(1), l.slice(i + n))) return true;
  }
  return false;
}
/** Each word of the short one is somewhere in the full one, in any order and however written. */
const fits = (s, l) => s.every((w) => l.some((x) => x === w || (w.length >= 2 && !/\d/.test(w + x) && x.startsWith(w)) || cut(w, x) || slipped(w, x) || (w.length === 1 && !/\d/.test(w) && x[0] === w))
  || (w.length >= 2 && w.length <= 5 && !/\d/.test(w) && l.some((_, i) => l.length >= i + w.length && [...w].every((c, k) => l[i + k][0] === c))));
/** Sure of one name, once no other fits. */
function sure(s, l) {
  if (digits(s) !== digits(l)) return false;
  const told = plain(s), full = plain(l), lead = told[0];
  // "Northern Marsh" of "Univ of Northern Marsh": what comes before it is only what sort of place it is
  const at = full.findIndex((w) => !BEFORE.has(w)), whole = at > 0 && !BEFORE.has(lead) ? full.slice(at) : full;
  if (lead !== whole[0] || !inOrder(told.slice(1), whole.slice(1))) return false;
  if (told.length === 1) return lead.length >= 4 && !COMMON.has(lead) && !FIRST.has(lead);
  return told.some((w) => w.length >= 4 && !COMMON.has(w)) || told.join("").length >= 5;
}

export function finderOf(full) {
  const by = new Map(), names = [...new Set(full)].filter(Boolean).map((name) => ({ name, l: wordsIn(name) }));
  for (const x of names) for (const c of new Set(x.l.map((w) => w[0]))) (by.get(c) ?? by.set(c, []).get(c)).push(x);
  return (name) => {
    const s = wordsIn(name);
    // a number, a single letter or two is no name to go looking for
    if (!s.some((w) => /[a-z]/.test(w)) || s.join("").length < 2 || s.every((w) => LITTLE.has(w))) return null;
    const told = plain(s), near = (by.get(told[0][0]) ?? []).filter((x) => !twoCodes(name, x.name) && fits(told, plain(x.l)));
    if (!near.length) return null;
    return near.length === 1 && sure(s, near[0].l) ? { is: "one", to: near[0].name } : { is: "maybe", of: near.map((x) => x.name) };
  };
}

export function shortNames(full, said, { refused = () => false, askOnly = false } = {}) {
  const joined = [], asks = [], known = new Set(full.map(fold)), look = finderOf(full), left = [...said].filter(([s]) => !known.has(fold(s))).map(([from, n]) => ({ from, n, got: look(from) }));
  // the names on their sheets that are nobody in their files: one of these may be who a short name means
  const nobody = finderOf(left.filter((x) => !x.got && /[a-z]/i.test(x.from)).map((x) => x.from));
  for (const { from, n, got } of left) {
    if (!got || (askOnly && plain(wordsIn(from)).length < 2)) continue;
    const lines = `${n.toLocaleString("en-US")} line${n === 1 ? "" : "s"} on your sheets say${n === 1 ? "s" : ""} "${from}"`, all = got.is === "one" ? [got.to] : got.of, of = all.filter((to) => !refused(from, to));
    if (!of.length) continue;
    const other = got.is === "one" ? nobody(from) : null;
    if (got.is === "one" && !other && !askOnly) { joined.push({ from, to: got.to, why: "the only one of that name in your files" }); continue; }
    if (all.length > EITHER) continue;
    const beside = other ? (other.is === "one" ? [other.to] : other.of) : [];
    for (const to of of) asks.push({ from, to, either: of, n, why: beside.length ? `${lines}, and "${beside[0]}" is on them too` : lines });
  }
  return { joined, asks };
}
