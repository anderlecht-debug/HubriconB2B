/**
 * Hubris's ear: which list an owner's sentence asks for, learned from sentences people say (docs/build/FDE.md, "The
 * ear"). The word rules of lib/own_intents.js hear the phrases they were written for and little else, and an owner says
 * "he drags his feet" where a rule waits for "pays late". So the ear is taught: data/ear.json holds invented owners'
 * sentences, each under the list it means or under "none", and it weighs a new sentence's words against them. What the
 * word rules heard is one of the things it weighs.
 *
 * No AI service, no network, nothing of a customer's in it, and the same answer every time: a plain logistic regression
 * over words and pairs of words, taught once a process, in a fixed order, the first time a sentence is read (about a
 * third of a second). scripts/trial/ear.mjs measures it on sentences it was never taught.
 *
 *   hears(words)  -> { key, sure }: the key of an INTENTS list, or null where the words ask for none of them, and how
 *                    sure it is, 0 to 1; near: the lists nearest to the words, the likeliest first, for the owner to
 *                    pick from where it is not sure (lib/owner_gaps.js)
 *   teach(book)   -> hears, taught from { key | "none": [sentences] } (the bench teaches one of its own)
 */
import { readFileSync } from "node:fs";
import { fold, intentsIn } from "./own_intents.js";

const NONE = "none";
const PASSES = 40, STEP = 0.5, SHRINK = 1e-3;
const COMMON = new Set("a an the and or of to in on at it its is are was be been i my me we our us you your that this so but for with as if im i'm just".split(" "));
const root = (w) => (w.length > 4 ? w.replace(/(?:ing|ed|es|s|ly)$/, "") : w);

/** What is weighed in a sentence: its words, each pair of words side by side, and what the word rules heard. */
function marks(words) {
  const w = fold(words).split(/[ /]+/).filter(Boolean).map(root), out = new Set();
  w.forEach((x, i) => {
    if (!COMMON.has(x)) out.add(x);
    if (i && !(COMMON.has(x) && COMMON.has(w[i - 1]))) out.add(`${w[i - 1]} ${x}`);
  });
  for (const { intent } of intentsIn(words)) out.add(`#${intent.key}`);
  return [...out];
}

/** How likely each list is, from the weights of a sentence's marks. */
function odds(has, weights, base) {
  const z = Float64Array.from(base), share = 1 / Math.sqrt(has.length || 1);
  for (const m of has) { const w = weights.get(m); if (w) for (let c = 0; c < z.length; c++) z[c] += w[c] * share; }
  const top = Math.max(...z);
  let sum = 0;
  for (let c = 0; c < z.length; c++) { z[c] = Math.exp(z[c] - top); sum += z[c]; }
  return z.map((x) => x / sum);
}

export function teach(book) {
  const keys = Object.keys(book);
  // one of each list in turn, so no list is learned last
  const said = [];
  for (let i = 0, more = true; more; i++) { more = false; keys.forEach((k, c) => { if (book[k][i]) { said.push({ c, has: marks(book[k][i]) }); more = true; } }); }
  const seen = new Map();
  for (const s of said) for (const m of s.has) seen.set(m, (seen.get(m) ?? 0) + 1);
  // a mark met once teaches the sentence it came from and nothing else
  const weights = new Map([...seen].filter(([, n]) => n > 1).map(([m]) => [m, new Float64Array(keys.length)]));
  const base = new Float64Array(keys.length);
  for (let pass = 0; pass < PASSES; pass++) {
    const step = STEP / (1 + pass * 0.1);
    for (const s of said) {
      const p = odds(s.has, weights, base), share = 1 / Math.sqrt(s.has.length || 1);
      for (let c = 0; c < keys.length; c++) {
        const off = p[c] - (c === s.c ? 1 : 0);
        base[c] -= step * 0.1 * off;
        for (const m of s.has) { const w = weights.get(m); if (w) w[c] -= step * (off * share + SHRINK * w[c]); }
      }
    }
  }
  return (words) => {
    const p = odds(marks(words), weights, base), best = p.indexOf(Math.max(...p));
    return { key: keys[best] === NONE ? null : keys[best], sure: p[best], near: keys.map((key, i) => ({ key, sure: p[i] })).filter((x) => x.key !== NONE).sort((a, b) => b.sure - a.sure).slice(0, 3) };
  };
}

let taught = null;
const heard = new Map();
export function hears(words) {
  taught ??= teach(JSON.parse(readFileSync(new URL("../data/ear.json", import.meta.url), "utf8")).said);
  const k = String(words ?? "");
  if (!heard.has(k)) { if (heard.size > 500) heard.clear(); heard.set(k, taught(k)); }
  return heard.get(k);
}
