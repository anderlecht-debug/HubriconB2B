/**
 * The names in what an owner typed, read off their own files and never off a list of ours (docs/build/BUILD.md): a customer, a supplier
 * or an item said by part of its name, in the plural, spelled another way or one letter out, is the one in their files.
 *
 *   theirsIn(words, inputs)  -> { words, suppliers: [name], customers: [name], items: [{ code, what }] }
 *        words: the same sentence with each name written the way their files write it, so every reader after this finds it
 *
 * A name is met by its own words side by side: all of them, or the ones that are no other name's. A word that people ask with
 * ("who", "sold") names nothing unless the rest of the name stands beside it. Two names that fit as well are both left as they were typed.
 *
 * Pure: no clock, no storage, no network.
 */
import { remember } from "./model.js";
import { itemWords } from "./own_propose.js";
import { askedWith, inTalk } from "./ear.js";
import { fold, slips, stem } from "./trade_words.js";

const QUIET = new Set(["and", "of", "the", "a", "an", "&", "n", "for", "in", "on", "at", "to", "with", "or", "co", "inc", "llc", "ltd"]);
const SPELT = new Map([["aluminium", "aluminum"], ["gray", "grey"], ["colour", "color"], ["mould", "mold"], ["fibre", "fiber"], ["tyre", "tire"], ["disk", "disc"]]);
const read = (w) => { const t = fold(w).replace(/['’]s$/, "").replace(/[^a-z0-9/.&-]/g, ""), s = stem(/\d[a-z]?s$/.test(t) ? t.slice(0, -1) : t); return SPELT.get(s) ?? s; };
const wordsOf = (name) => String(name).split(/[\s,()/-]+/).map(read).filter((w) => w && !QUIET.has(w));
const WORD = /[A-Za-z0-9][A-Za-z0-9'’.&-]*/g;

/** Every name in their files, by its words, and how many names have each word: once for one reading of the files. */
const book = (inputs) => remember(inputs?.rows, "every name", [inputs?.rows?.length, inputs?.bills, inputs?.bills?.length], () => {
  const names = [], put = (kind, said, name, more = {}) => { const words = wordsOf(said); if (words.length) names.push({ kind, name, words, ...more }); };
  for (const who of new Set((inputs?.rows ?? []).map((r) => r.who).filter(Boolean))) put("customer", who, who);
  for (const s of new Set((inputs?.bills ?? []).map((b) => b.supplier).filter(Boolean))) put("supplier", s, s);
  const seen = new Set();
  for (const r of inputs?.rows ?? []) { const code = r.code ?? r.what; if (!code || !r.what || seen.has(code)) continue; seen.add(code); put("item", itemWords(r.what), itemWords(r.what), { code, what: r.what, all: wordsOf(r.what).filter((w) => !/\d/.test(w) || /[a-z]/.test(w)) }); }
  const having = new Map(), known = new Set();
  for (const x of names) for (const w of new Set([...x.words, ...(x.all ?? [])])) { known.add(w); const h = having.get(w) ?? having.set(w, { customer: new Set(), supplier: new Set(), item: new Set() }).get(w); h[x.kind].add(x.name); }
  // how their files write each word, the shortest of the ways
  const typed = new Map();
  for (const x of names) for (const raw of String(x.what ?? x.name).split(/[\s,()/-]+/)) { const w = read(raw); if (w && !typed.has(w)) typed.set(w, raw); }
  return { names, having, known, typed };
}, 4);

const KEYS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"], VOWELS = "aeiouy";
const spot = (c) => { const row = KEYS.findIndex((k) => k.includes(c)); return row < 0 ? null : [row, KEYS[row].indexOf(c) + row * 0.4]; };
/** One letter typed for another is a slip where the two sit side by side on the keys or are both vowels. "Wedding" is no slip of "welding". */
function mistyped(a, b) {
  // "sticky" is a word of its own beside "stick"
  if (a.length !== b.length && a.at(-1) !== b.at(-1)) return false;
  if (a.length !== b.length || [...a].sort().join("") === [...b].sort().join("")) return true;
  return [...a].every((c, i) => { if (c === b[i]) return true; if (VOWELS.includes(c) && VOWELS.includes(b[i])) return true; const p = spot(c), q = spot(b[i]); return Boolean(p && q && Math.abs(p[0] - q[0]) <= 1 && Math.abs(p[1] - q[1]) <= 1.1); });
}
/** The word of theirs one typed word is: itself, or the one it is a slip of where nobody asks with it and nothing of theirs is spelled so. */
function theirs(raw, { known }) {
  const w = read(raw);
  if (known.has(w)) return { w, same: true };
  if (w.length < 4 || /\d/.test(w) || askedWith(w) || askedWith(raw.toLowerCase())) return null;
  // a word cut short ("temp", "poly"), where one word of theirs begins with it
  const long = w.length >= 4 ? [...known].filter((k) => k.startsWith(w) && !/\d/.test(k)) : [];
  if (long.length === 1) return { w: long[0], same: false };
  let best = null, least = Infinity, tied = false;
  if (fold(raw).length < 5) return null;
  for (const k of known) {
    if (k.length < 5 || k[0] !== w[0] || /\d/.test(k)) continue;
    const d = slips(w, k, w.length >= 8 ? 2 : 1);
    if (d !== Infinity && !mistyped(w, k)) continue;
    if (d < least) { best = k; least = d; tied = false; } else if (d === least && d !== Infinity) tied = true;
  }
  return best && !tied ? { w: best, same: false } : null;
}

export function theirsIn(words, inputs) {
  const text = String(words ?? ""), b = book(inputs), out = { words: text, suppliers: [], customers: [], items: [] };
  if (!b.names.length) return out;
  const said = [...text.matchAll(WORD)].map((m) => ({ raw: m[0], at: m.index, end: m.index + m[0].replace(/[.'’-]+$/, "").length, quiet: QUIET.has(m[0].toLowerCase()), ...(theirs(m[0], b) ?? { w: null }) })), told = said.filter((t) => !t.quiet);
  const asks = (t) => t.same && t.raw === t.raw.toLowerCase() && askedWith(t.raw.toLowerCase());
  const found = [], many = (t, kind) => b.having.get(t.w)[kind].size;
  for (const x of b.names) {
    const item = x.kind === "item", its = item ? new Set(x.all) : null;
    for (let i = 0; i < told.length; i++) for (let from = 0; from < (item ? 1 : x.words.length); from++) {
      let n = 0;
      // an item is said by its words in any order, whatever part of it they are; a person or a business by its name from the front
      while (i + n < told.length && (item ? its.has(told[i + n].w) && !told.slice(i, i + n).some((t) => t.w === told[i + n].w) : told[i + n].w === x.words[from + n])) n++;
      if (!n) continue;
      const run = told.slice(i, i + n), had = new Set(run.map((t) => t.w)), whole = x.words.every((w) => had.has(w)), sole = run.some((t) => many(t, x.kind) === 1 && ["customer", "supplier", "item"].every((k) => k === x.kind || !many(t, k)));
      // a word people ask with is no name by itself, and neither is one out of the middle of a longer name
      if (run.every(asks) && !(whole && n > 1)) continue;
      if (!whole && !sole && n < 2) continue;
      if (!whole && !item && from > 0) continue;
      // what comes before the thing itself ("cutting" of cutting fluid, "off" of cut-off wheels) names it alone only where nobody says it for anything else
      if (item && n === 1 && !whole && (run[0].w.length < 3 || (run[0].w.length < 4 && inTalk(run[0].raw)) || (run[0].w !== x.words.at(-1) && !/\d/.test(run[0].w) && (run[0].w.length < 4 || inTalk(run[0].raw))))) continue;
      // "fire drills" are no cobalt drills: another thing's word right before one of theirs makes it another thing
      if (item && n === 1 && !whole && i && told[i - 1].at + told[i - 1].raw.length + 1 === run[0].at && told[i - 1].raw.length > 3 && !told[i - 1].w && !askedWith(told[i - 1].raw.toLowerCase())) continue;
      found.push({ x, i, n, score: n * 10 + (whole ? 5 : 0) + (sole ? 2 : 0) });
    }
  }
  found.sort((p, q) => q.score - p.score);
  const taken = new Set(), puts = [];
  for (const f of found) {
    const at = Array.from({ length: f.n }, (_, k) => f.i + k);
    if (at.some((k) => taken.has(k))) continue;
    const as = found.filter((g) => g.i === f.i && g.score === f.score), names = [...new Set(as.map((g) => `${g.x.kind}|${g.x.name}`))];
    for (const k of at) taken.add(k);
    const spelt = () => { for (const k of at) if (!told[k].same || stem(told[k].raw.toLowerCase()) !== stem(fold(b.typed.get(told[k].w) ?? told[k].raw))) puts.push([told[k].at, told[k].end, b.typed.get(told[k].w) ?? told[k].raw]); };
    // two of theirs it could be: said the way it was typed, and the readers after this take it as all of them or neither
    if (names.length > 1) { if (f.x.kind === "item") spelt(); continue; }
    if (f.x.kind === "item") { out.items.push(...as.map((g) => ({ code: g.x.code, what: g.x.what }))); spelt(); } else { out[`${f.x.kind}s`].push(f.x.name); puts.push([told[f.i].at, told[f.i + f.n - 1].end, f.x.name]); }
  }
  // one letter out, or spelled another way, and no whole name: still their word
  for (const [k, t] of told.entries()) if (!taken.has(k) && t.w && !t.same) puts.push([t.at, t.end, b.typed.get(t.w) ?? t.w]);
  for (const [from, to, name] of puts.sort((p, q) => q[0] - p[0])) out.words = out.words.slice(0, from) + name + out.words.slice(to);
  return out;
}
