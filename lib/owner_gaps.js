/**
 * Your gaps (docs/build/PROVING.md, round three, 2026-12-19): the place in the signed-in app where the owner says what
 * their software leaves them doing by hand, in their own words, any day. Hagen, 2026-12-19, on what the product is: the
 * owner tells us their gaps and Hubricon builds into their business, with nothing ready-made. Round three found the
 * product read three answers typed on the call and nothing after it, so a month past the first had nothing to build.
 *
 * A gap is the owner's sentence, kept as said. The nearest lists and boards to it are shown by what each shows
 * (lib/nearest.js), and one of them is made from it only once the owner presses it (`picked`, or `software`). Until then the gap
 * stays, heard, in the owner's words, and its words go in the log for Hagen (scripts/part-asks.mjs reads them): the one rule
 * (docs/build/FDE.md) builds a part once, for every business, never as code for one. Nothing here uses an AI, sends, seals or charges.
 *
 * The call's three answers (setup.discovery, lib/discovery_carry.js) are shown beside them as the first gaps.
 *
 *   readGap(words)                         -> { words } or { say }
 *   sayGap(list, words, at)                -> { list, gap: { id, words, at } } or { say }
 *   dropGap(list, id)                      -> { list, gone } or { say }
 *   gapBy(id, { gaps, discovery })         -> the gap of that id as kept, or one of the call's answers as a gap not pressed yet, or null
 *   keepGap(list, gap)                     -> the list with this gap in place of the one of its id, or added
 *   ours(words)                            whether it is an ask we wrote ourselves, tested against the list it makes: it alone opens by itself
 *   gapsView({ discovery, gaps, inputs, asOf, own })
 *                                          -> null (nothing said yet), or { gaps: [{ id, words, when, state, name, mine }],
 *                                             built, total, ready: [proposal, ...] }
 *   MAX_GAPS, MAX_WORDS, MIN_WORDS
 *
 * Pure: no clock, no storage, no network. The gaps live in the client's setup (setup.gaps), beside the call's answers.
 */
import { discoveryOf, HEARD, keysHeard, proposeForGaps } from "./own_propose.js";
import { namedLists, sameList } from "./own.js";
import { fold } from "./own_intents.js";
import { BY_HAND } from "./own_tries.js";

export const MAX_GAPS = 24;
export const MAX_WORDS = 300;
export const MIN_WORDS = 12;
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDay = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso)) ? `${MONTH[+String(iso).slice(5, 7) - 1]} ${+String(iso).slice(8, 10)}` : "");
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const tidy = (s) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");

/** A short name for a gap that is the same wherever it is worked out: from the moment it was said and its words. */
function idOf(at, words) {
  let h = 2166136261;
  for (const ch of `${at}|${words}`) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** Words that name no job and no thing: a sentence of nothing else ("no idea, just make it easier") asks for nothing yet. */
const NO_JOB = new Set(("a about all an and any anything are as at be better bit business can company could do does doesn don dont dunno easier easy efficient everything faster few find fix for from get give go good grow have help "
  + "honest honestly how hubris i idea idk if im in is it its just know let life like lot make maybe me money more my need no not nothing of ok on one or our out please pick really run running save saves makes helps say see should show simple simpler so some something "
  + "start stuff suggest sure surprise t m tell than that the them thing things think this time to too us want we well what whatever where which will with work would yet you your").split(" "));
export const NOT_SAID = "No need to know yet. Look through the lists on this page, each made from your own files, and turn on one that helps. Or name one job somebody does by hand each week.";

/** The owner's sentence, tidied: one line, MIN_WORDS to MAX_WORDS characters. */
export function readGap(words) {
  const w = tidy(words);
  if (w.length < MIN_WORDS) return { say: "Say a little more: what you do by hand today, or what you wish it did." };
  if (w.length > MAX_WORDS) return { say: `Keep it to ${MAX_WORDS} characters. One thing at a time works best.` };
  if ((w.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).every((x) => NO_JOB.has(x))) return { say: NOT_SAID };
  return { words: w };
}

const valid = (list) => (Array.isArray(list) ? list.filter((g) => g && typeof g.id === "string" && typeof g.words === "string") : []);

/** One more gap, said at `at` (an ISO time): the list with it added, and the gap. */
export function sayGap(list, words, at) {
  const all = valid(list);
  const r = readGap(words);
  if (r.say) return { say: r.say };
  const had = all.find((g) => same(g.words, r.words));
  if (had) return { say: "You've said that one. It's in your gaps.", had };
  if (all.length >= MAX_GAPS) return { say: `Your gaps hold ${MAX_GAPS} at most. Take one out, then say this one.` };
  const gap = { id: idOf(at, r.words), words: r.words, at };
  return { list: [...all, gap], gap };
}

/** One gap taken out by its id. A list already kept from it stays in Built: it is the owner's list. */
export function dropGap(list, id) {
  const all = valid(list);
  const gone = all.find((g) => g.id === id);
  if (!gone) return { say: "That one isn't in your gaps any more." };
  return { list: all.filter((g) => g !== gone), gone };
}

const byCall = (key, words) => ({ id: `call-${key}`, call: key, words });
/** A gap by its id: one of theirs as kept, or what they said on the call before they pressed anything for it. */
export function gapBy(id, { gaps, discovery } = {}) {
  const own = valid(gaps).find((g) => g.id === id), key = HEARD.find((k) => id === `call-${k}`), words = key && discoveryOf(discovery)[key];
  return own ?? (words ? byCall(key, words) : null);
}
export const keepGap = (list, gap) => { const all = valid(list); return all.some((g) => g.id === gap.id) ? all.map((g) => (g.id === gap.id ? gap : g)) : [...all, gap]; };

/** Asks we wrote ourselves, each tested against the list it makes (lib/own_tries.js): they alone open without a press. */
const OURS = new Set(BY_HAND.map(fold));
export const ours = (words) => OURS.has(fold(words));

/**
 * The owner's gaps as the app shows them: the call's answers first, in the order they were asked, then what the owner
 * said in the app, oldest first. Each is in one of three states:
 *   built   the list they pressed for it is kept, so it shows on Today, or is held
 *   ready   they pressed a list for it, and it is not turned on yet
 *   heard   kept as said; nothing is pressed for it yet
 * `ready` on the view is the lists pressed and not yet kept, for Built's "Ready for you".
 */
export function gapsView({ discovery = null, gaps = [], inputs = null, asOf = null, own = [] } = {}) {
  const said = valid(gaps), heard = discoveryOf(discovery), files = Boolean(inputs && asOf);
  if (!said.length && !Object.keys(heard).length) return null;
  const kept = namedLists(own), made = files ? proposeForGaps({ inputs, asOf, gaps: said.filter((g) => g.picked) }) : [], open = [];
  const one = (g, when, mine) => {
    const p = made.find((x) => x.gap === g.id), has = kept.find((o) => o.proposed === `g:${g.id}` || (p && sameList(o, p.own)))
      // turned on from what they said on the call, before each was pressed on its own
      ?? (g.call && files && !p ? kept.find((o) => keysHeard(g.words, { inputs, asOf }).some((x) => x.key === o.proposed || sameList(x.own, o))) : null);
    if (p && !has) open.push(p);
    return { id: g.id, words: g.words, when, state: has ? "built" : p ? "ready" : "heard", name: has?.name ?? p?.name ?? null, mine };
  };
  const out = [...HEARD.filter((k) => heard[k]).map((k) => one(gapBy(`call-${k}`, { gaps: said, discovery }), "On the call", false)), ...said.filter((g) => !g.call || !heard[g.call]).map((g) => one(g, shortDay(g.at), true))];
  return { gaps: out, built: out.filter((g) => g.state === "built").length, total: out.length, ready: open };
}
