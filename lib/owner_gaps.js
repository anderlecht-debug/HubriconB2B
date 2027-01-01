/**
 * Your gaps (docs/build/PROVING.md, round three, 2026-12-19): the place in the signed-in app where the owner says what
 * their software leaves them doing by hand, in their own words, any day. Hagen, 2026-12-19, on what the product is: the
 * owner tells us their gaps and Hubricon builds into their business, with nothing ready-made. Round three found the
 * product read three answers typed on the call and nothing after it, so a month past the first had nothing to build.
 *
 * A gap is the owner's sentence, kept as said, or one the map found that they pressed Build it on (`of`, lib/gaps_now.js). It is kept in those
 * words for their own LLM to build from (lib/built_page.js giveClaude), and nothing is made from it by us. Nothing here uses an AI, sends or charges.
 *
 * The call's three answers (setup.discovery, lib/discovery_carry.js) are shown beside them as the first gaps.
 *
 *   readGap(words)                         -> { words } or { say }
 *   sayGap(list, words, at, by)            -> { list, gap: { id, words, at } } or { say }. by: { id, name } of somebody on the team who said it; the
 *                                             owner's own carry none, and neither does one said before 2026-12-29
 *   whose(gap, me)                         -> { mine, may, by }: whether me ({ owner, id }) said it, may take it out, and whose it is by name when not
 *   dropGap(setup, id, at)                 -> { setup, gone } or { say }: taken out, and held in setup.gaps_out so it can go back
 *   backGap(setup, id)                     -> { setup, back } or { say }: where it stood
 *   outView(setup, me)                    -> [{ id, words, when }]: what they took out and may put back
 *   gapBy(id, { gaps, discovery })         -> the gap of that id as kept, or one of the call's answers as a gap not pressed yet, or null
 *   keepGap(list, gap)                     -> the list with this gap in place of the one of its id, or added
 *   gapsView({ discovery, gaps, own, me })  -> null (nothing said yet), or { gaps: [{ id, words, when, state, name, mine, may, by, of, title }], built, total }
 *   MAX_GAPS, MAX_WORDS, MIN_WORDS
 *
 * A gap with `change` asks for a change of that piece of their software, said on the piece's own screen (assets/made.js).
 *
 * Pure: no clock, no storage, no network. The gaps live in the client's setup (setup.gaps), beside the call's answers.
 */
import { discoveryOf, HEARD } from "./own_propose.js";
import { namedLists } from "./own.js";
import { shortDay } from "./local_time.js";
import { MOST_SAID, tooLong } from "./said_most.js";

/** When what they said on the call was said, as a screen says it. */
export const ON_CALL = "On the call";
export const MAX_GAPS = 24;
export const MAX_WORDS = MOST_SAID;
export const MIN_WORDS = 12;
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
export const NOT_SAID = "No need to know yet. Name one job somebody does by hand each week.";

/** The owner's sentence, tidied: one line, MIN_WORDS to MAX_WORDS characters. */
export function readGap(words) {
  const w = tidy(words);
  if (w.length < MIN_WORDS) return { say: "Say a little more: what you do by hand today, or what you wish it did." };
  if (tooLong(w)) return { say: tooLong(w) };
  if ((w.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).every((x) => NO_JOB.has(x))) return { say: NOT_SAID };
  return { words: w };
}

/** One the map found and that was asked for before 2026-12-31: a quiet customer, a late payer, a price. No screen says one of those any more. */
const old = (g) => typeof g?.of === "string" && !g.of.startsWith("hand:");
const valid = (list) => (Array.isArray(list) ? list.filter((g) => g && typeof g.id === "string" && typeof g.words === "string") : []);

/** One more gap, said at `at` (an ISO time): the list with it added, and the gap. */
export function sayGap(list, words, at, by = null) {
  const all = valid(list);
  const r = readGap(words);
  if (r.say) return { say: r.say };
  const had = all.find((g) => same(g.words, r.words));
  if (had) return { say: "You've said that one. It's in your gaps.", had };
  if (all.length >= MAX_GAPS) return { say: `Your gaps hold ${MAX_GAPS} at most. Take one out, then say this one.` };
  const gap = { id: idOf(at, r.words), words: r.words, at, ...(by?.id ? { by: { id: by.id, name: tidy(by.name).slice(0, 60) || null } } : {}) };
  return { list: [...all, gap], gap };
}

/** What the owner asked for is the owner's, the call's answers too; somebody else's is that person's, and the owner may take it out as well. */
export function whose(gap, me = { owner: true }) {
  const mine = me.owner ? !gap.by : Boolean(gap.by && me.id && gap.by.id === me.id);
  return { mine, may: !gap.call && (me.owner || mine), by: mine ? null : gap.by ? gap.by.name ?? "Somebody on your team" : "The owner" };
}
const OUT_MOST = 50;
/** One gap taken out by its id, and held with where it stood. Software written for it, and a list kept from it, stay: they are the owner's. */
export function dropGap(setup, id, at) {
  const all = valid(setup?.gaps), i = all.findIndex((g) => g.id === id);
  if (i < 0) return { say: "That one isn't in Hubris any more." };
  const held = (Array.isArray(setup.gaps_out) ? setup.gaps_out : []).filter((x) => x?.gap?.id !== id);
  return { setup: { ...setup, gaps: all.filter((_, n) => n !== i), gaps_out: [...held, { gap: all[i], i, at }].slice(-OUT_MOST) }, gone: all[i] };
}
export const outGap = (setup, id) => (Array.isArray(setup?.gaps_out) ? setup.gaps_out : []).find((x) => x?.gap?.id === id)?.gap ?? null;
export function backGap(setup, id) {
  const all = valid(setup?.gaps), held = Array.isArray(setup?.gaps_out) ? setup.gaps_out : [], x = held.find((y) => y?.gap?.id === id);
  if (!x) return { say: "There is nothing to put back." };
  if (all.some((g) => same(g.words, x.gap.words))) return { say: "You've said that one again since. It's in Hubris." };
  if (all.length >= MAX_GAPS) return { say: `Build holds ${MAX_GAPS} at most. Take one out, then put this one back.` };
  return { setup: { ...setup, gaps: all.toSpliced(Math.min(x.i ?? all.length, all.length), 0, x.gap), gaps_out: held.filter((y) => y !== x) }, back: x.gap };
}

/** What was taken out and can still be put back by whoever is looking, the latest first: it waits in Hubris however long ago that was (lib/built_table.js). */
export const outView = (setup, me) => (Array.isArray(setup?.gaps_out) ? setup.gaps_out : []).filter((x) => x?.gap?.id && !old(x.gap) && whose(x.gap, me).may).map((x) => ({ id: x.gap.id, words: x.gap.title ?? x.gap.words, when: shortDay(x.at) })).reverse();

const byCall = (key, words) => ({ id: `call-${key}`, call: key, words });
/** A gap by its id: one of theirs as kept, or what they said on the call before they pressed anything for it. */
export function gapBy(id, { gaps, discovery } = {}) {
  const own = valid(gaps).find((g) => g.id === id), key = HEARD.find((k) => id === `call-${k}`), words = key && discoveryOf(discovery)[key];
  return own ?? (words ? byCall(key, words) : null);
}
export const keepGap = (list, gap) => { const all = valid(list); return all.some((g) => g.id === gap.id) ? all.map((g) => (g.id === gap.id ? gap : g)) : [...all, gap]; };

/**
 * The owner's gaps as the app shows them: the call's answers first, in the order they were asked, then what the owner said in the app or
 * pressed Build it on, oldest first. Each is built (a list they keep came of it) or heard (kept as said, for their own LLM to build from).
 */
export function gapsView({ discovery = null, gaps = [], own = [], me = { owner: true } } = {}) {
  const said = valid(gaps).filter((g) => !old(g)), heard = discoveryOf(discovery);
  if (!said.length && !Object.keys(heard).length) return null;
  const kept = namedLists(own);
  const one = (g, when) => { const has = kept.find((o) => o.proposed === `g:${g.id}`); return { id: g.id, words: g.words, when, state: has ? "built" : "heard", name: has?.name ?? null, ...whose(g, me), ...(g.of ? { of: g.of, title: g.title ?? null } : {}), ...(g.change ? { change: g.change } : {}) }; };
  const out = [...HEARD.filter((k) => heard[k]).map((k) => one(gapBy(`call-${k}`, { gaps: said, discovery }), ON_CALL)), ...said.filter((g) => !g.call || !heard[g.call]).map((g) => one(g, shortDay(g.at)))];
  return { gaps: out, built: out.filter((g) => g.state === "built").length, total: out.length };
}
