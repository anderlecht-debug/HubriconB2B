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
import { fold, intentsIn, spelled } from "./own_intents.js";
import { plansIn } from "./takes.js";

const NONE = "none";
const PASSES = 40, STEP = 0.5, SHRINK = 1e-3;
const COMMON = new Set("a an the and or of to in on at it its is are was be been i my me we our us you your that this so but for with as if im i'm just".split(" "));
const root = (w) => (w.length > 4 ? w.replace(/(?:ing|ed|es|s|ly)$/, "") : w);

/** Words that stand for one another here: a vendor is a supplier whatever it is called, so one lesson teaches them all. */
const ALIKE = Object.entries({
  "@buyer": "customers? accounts? clients? buyers? regulars? shops? dealers?", "@supplier": "suppliers? vendors? distributors? mills? manufacturer", "@machine": "machines? press(?:es)? lathes? mills? ovens? kilns? lasers? routers? saws? extruders? mixers? cnc furnaces? benders? welders? printers? compressors? freezers?",
  "@seller": "reps? salesm[ae]n salespersons? salespeople salesgirls?", "@driver": "drivers? trucks? vans? routes? stops? deliver(?:y|ies)", "@quit": "quit(?:s|ting)? stop(?:s|ped|ping)? dropp?(?:ed|s|ing)? gave", "@not": "not never no nobody none \\w+n't without",
  "@keep": "track(?:s|ed|ing)? log(?:s|ged)? record(?:s|ed)? whiteboards? clipboards? binders? notebooks? notepads? shoebox(?:es)? calendars? sticky", "@self": "automatic(?:ally)? auto itself themselves", "@send": "e-?mail(?:s|ed)? texts? sends? remind(?:s|ers?)? messages? nag chase[sd]?",
  "@runout": "expir\\w+ laps\\w+ renew\\w*", "@paper": "certs? certificat\\w+ permits? licen[cs]es? insurance registrations? inspections?", "@made": "money profit\\w* margins? markup", "@job": "jobs? projects? batch(?:es)? tickets?", "@which": "which who what how show list", "@quote": "quot\\w+ estimat\\w+ bids? bidding rfqs?",
  "@type": "retyp\\w* typ(?:es?|ed|ing) key(?:s|ed|ing) enter(?:s|ed|ing)? copy(?:ing)?", "@books": "quickbooks xero sage payroll payrolls tax(?:es)? accounting bookkeeping books", "@head": "head memory brain retir\\w+",
}).map(([k, v]) => [k, new RegExp(`^(?:${v.split(" ").join("|")})$`)]);
/** What is weighed in a sentence: its words, each pair of words side by side, what words stand for, and what the word rules heard. */
function marks(words) {
  const raw = fold(String(words).replace(/%/g, " percent ")).split(/[ /]+/).filter(Boolean), w = raw.map(root), out = new Set();
  const tags = raw.map((x) => ALIKE.filter(([, re]) => re.test(x)).map(([k]) => k)), met = [...new Set(tags.flat())];
  for (const t of met) out.add(t);
  met.forEach((a, i) => met.slice(i + 1).forEach((b) => out.add([a, b].sort().join(" "))));
  w.forEach((x, i) => {
    if (!COMMON.has(x)) out.add(x);
    if (i && !(COMMON.has(x) && COMMON.has(w[i - 1]))) out.add(`${w[i - 1]} ${x}`);
  });
  for (const { intent } of intentsIn(words)) out.add(`#${intent.key}`);
  for (const id of plansIn(words)) out.add(`~${id}`);
  return [...out];
}

/** How likely each list is, from the weights of a sentence's marks. */
const odds = (has, weights, base) => oddsOf(has.map((m) => weights.get(m)).filter(Boolean), 1 / Math.sqrt(has.length || 1), base);
function oddsOf(ws, share, base) {
  const z = new Float64Array(base);
  for (const w of ws) for (let c = 0; c < z.length; c++) z[c] += w[c] * share;
  let top = -Infinity, sum = 0;
  for (let c = 0; c < z.length; c++) if (z[c] > top) top = z[c];
  for (let c = 0; c < z.length; c++) { z[c] = Math.exp(z[c] - top); sum += z[c]; }
  for (let c = 0; c < z.length; c++) z[c] /= sum;
  return z;
}

export function teach(book, { all = false } = {}) {
  const keys = Object.keys(book);
  // one of each list in turn, so no list is learned last
  const said = [];
  for (let i = 0, more = true; more; i++) { more = false; keys.forEach((k, c) => { if (book[k][i]) { said.push({ c, has: marks(book[k][i]) }); more = true; } }); }
  const seen = new Map();
  for (const s of said) for (const m of s.has) seen.set(m, (seen.get(m) ?? 0) + 1);
  // a mark met once teaches the sentence it came from and nothing else
  const weights = new Map([...seen].filter(([, n]) => n > 1).map(([m]) => [m, new Float64Array(keys.length)]));
  const base = new Float64Array(keys.length);
  // each sentence's own weights, found once: it is weighed again on every pass
  for (const s of said) { s.weights = s.has.map((m) => weights.get(m)).filter(Boolean); s.share = 1 / Math.sqrt(s.has.length || 1); }
  for (let pass = 0; pass < PASSES; pass++) {
    const step = STEP / (1 + pass * 0.1);
    for (const s of said) {
      const p = oddsOf(s.weights, s.share, base);
      for (let c = 0; c < keys.length; c++) { p[c] -= c === s.c ? 1 : 0; base[c] -= step * 0.1 * p[c]; }
      for (const w of s.weights) for (let c = 0; c < w.length; c++) w[c] -= step * (p[c] * s.share + SHRINK * w[c]);
    }
  }
  return (words) => {
    const p = odds(marks(words), weights, base);
    if (all) return Object.fromEntries(keys.map((k, i) => [k, p[i]]));
    const best = p.indexOf(Math.max(...p));
    return { key: keys[best] === NONE ? null : keys[best], sure: p[best], near: keys.map((key, i) => ({ key, sure: p[i] })).filter((x) => x.key !== NONE).sort((a, b) => b.sure - a.sure).slice(0, 3) };
  };
}

let book = null;
const lessons = () => (book ??= JSON.parse(readFileSync(new URL("../data/ear.json", import.meta.url), "utf8")));
const once = (make) => { let taught = null; const had = new Map(); return (words) => { taught ??= make(); const k = String(words ?? ""); if (!had.has(k)) { if (had.size > 500) had.clear(); had.set(k, taught(k)); } return had.get(k); }; };
/** Words three or more of the lessons say ("once", "late", "first"): one of them is somebody's name only when it is written as one. */
export const askedWith = once(() => {
  const n = new Map();
  for (const s of Object.values(lessons().said).flat()) for (const w of new Set(s.toLowerCase().match(/[a-z]{4,}/g))) n.set(w, (n.get(w) ?? 0) + 1);
  return (w) => n.get(w) > 2;
});
/** Whether people ask for this list with this word: a word of the sentences the ear was taught under it, of so many of them. */
let saidFor = null;
export function asksThat(key, w, often = 1) {
  if (!saidFor) { saidFor = new Map(); for (const [k, xs] of Object.entries(lessons().said)) { const n = new Map(); for (const s of xs) for (const x of new Set(fold(s).split(/[^a-z0-9']+/).map(root))) n.set(x, (n.get(x) ?? 0) + 1); saidFor.set(k, n); } }
  return (saidFor.get(key)?.get(root(fold(w))) ?? 0) >= often;
}
/** Whether the ear was taught any sentence with this word in it: a word of plain talk, and no name by itself. */
let talk = null;
export const inTalk = (w) => (talk ??= new Set(Object.values(lessons().said).flat().flatMap((s) => fold(s).split(/[^a-z0-9']+/)).map(root))).has(root(fold(w)));
export const hears = once(() => teach(lessons().said));

/** What kind of answer a sentence wants, taught from both halves of data/ear.json: a list by its key, software by its plan, or what we don't do. */
export function teachAsks({ said, asks }) {
  const { none: _n, ...lists } = said, weigh = teach({ ...lists, ...asks }, { all: true });
  return (words) => {
    const p = Object.entries(weigh(words)), is = { software: (k) => k.startsWith("do:"), limit: (k) => k.startsWith("no:"), none: (k) => k === "none", list: (k) => k in lists };
    const of = Object.fromEntries(Object.entries(is).map(([kind, has]) => [kind, p.filter(([k]) => has(k)).sort((a, b) => b[1] - a[1])])), by = Object.fromEntries(Object.entries(of).map(([kind, xs]) => [kind, xs.reduce((t, [, v]) => t + v, 0)]));
    const [kind, sure] = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    return { kind, sure, by, list: of.list[0][0], lists: of.list.slice(0, 4).map(([key, v]) => ({ key, sure: v })), plan: of.software[0][0].split(":")[1], limit: of.limit[0][0].split(":")[1] };
  };
}
export const asksFor = once(() => teachAsks(lessons()));

/**
 * How sure it must be of what kind of answer is wanted before that kind is given, each where at least nine in ten of its own
 * lessons, kept back and read, came out right (a limit is wrong least often). Words of a rule for it beside the ear make up for less.
 */
const KIND = { software: 0.55, limit: 0.45, none: 0.6, list: 0.6 }, BORNE_OUT = 0.3;
/** Whether a sentence wants a kind of answer surely enough to be given it: { kind, sure } with sure at 0.6 or more, or null. */
export function wantsKind(words) {
  const a = asksFor(words), rules = plansIn(words), sure = (kind, v) => ({ ...a, kind, sure: Math.max(v, 0.6) });
  if (rules.some((x) => x === "send" || x === "not_ours") && a.by.limit >= BORNE_OUT) return { ...sure("limit", a.by.limit), limit: rules.includes("not_ours") ? (a.limit === "other" ? "other" : "orders") : "send" };
  if (a.kind === "software" && a.sure >= BORNE_OUT && rules.some((x) => !["send", "not_ours", "not_in_files"].includes(x))) return sure("software", a.sure);
  return a.sure >= KIND[a.kind] ? sure(a.kind, a.sure) : null;
}

/**
 * The list a sentence means, heard by both: `hears` knows only the lists, `asksFor` also what is no list at all. Each is taught
 * apart, so where they do not agree neither is sure, and a list is claimed only where both of them hear it.
 */
export function bothHear(words) {
  const h = hears(words), a = asksFor(words), at = (xs, key) => xs.find((x) => x.key === key)?.sure ?? 0;
  const near = [...new Set([...h.near, ...a.lists].map((x) => x.key))].map((key) => ({ key, sure: (at(h.near, key) + at(a.lists, key)) / 2 })).sort((x, y) => y.sure - x.sure);
  // neither hears a list: that is what they say, and how sure they are of it
  return a.kind !== "list" && h.key == null ? { key: null, sure: (h.sure + 1 - a.by.list) / 2, near, asks: a } : { key: near[0].key, sure: near[0].sure, near, asks: a };
}

/** What is said beside an ask and is none itself: "and nobody knows", "and it takes all day". */
const ASIDE = /^(?:(?:and|but|also|then|plus|so) )*(?:i|we|he|she|they|it|it's|its|nobody|no one|that|this)\b(?! (?:need|want|would like|'d like|wish|also need|also want)\b)/;
const PARTS = /(?<=[.?!;])\s+|\s*,\s*(?:and |also |plus |then )*|\s+(?:and also|and then|and|also|plus)\s+(?=(?:i |we )?(?:need|want|show|tell|give|track|follow|keep|who|which|what(?! (?:they|it|he|she) )|how|where|when|whatever|is|are|did|do|my|the|a|to know|warn|list)\b)/i;
/**
 * A sentence as the things it asks for, each in its own words, in the order said: more than one only where each part asks for
 * something by itself, and not the same thing. "Who owes me, and nobody chases them" is one.
 */
export function partsOf(words) {
  const said = String(words ?? "").split(PARTS).map((x) => x.trim()).filter((x) => fold(x).split(" ").length >= 3), out = [];
  if (said.length < 2) return [String(words ?? "")];
  for (const part of said) {
    const a = wantsKind(spelled(part)), what = !a ? null : a.kind === "list" ? a.list : a.kind === "software" ? `do:${a.plan}` : a.kind === "limit" ? `no:${a.limit}` : null;
    if (what && !(ASIDE.test(fold(part)) && out.length) && !out.some((x) => x.what === what)) out.push({ part, what });
  }
  return out.length > 1 ? out.slice(0, 3).map((x) => x.part) : [String(words ?? "")];
}
