/**
 * Your gaps (docs/build/PROVING.md, round three, 2026-12-19): the place in the signed-in app where the owner says what
 * their software leaves them doing by hand, in their own words, any day. Hagen, 2026-12-19, on what the product is: the
 * owner tells us their gaps and Hubricon builds into their business, with nothing ready-made. Round three found the
 * product read three answers typed on the call and nothing after it, so a month past the first had nothing to build.
 *
 * A gap is the owner's sentence, kept as said. Hubris reads it with the same word rules as the call's answers
 * (lib/own_propose.js) and, where those rules and the owner's own files can make a list from it, the list is ready
 * for the owner to look at and keep on Today. Where they cannot, the gap stays, heard, in the owner's words, and its words go in the log for
 * Hagen (scripts/part-asks.mjs reads them): the one rule (docs/build/FDE.md) builds a part once, for every business,
 * never as code for one. Nothing here uses an AI, sends, seals or charges.
 *
 * The call's three answers (setup.discovery, lib/discovery_carry.js) are shown beside them as the first gaps.
 *
 *   readGap(words)                         -> { words } or { say }
 *   sayGap(list, words, at)                -> { list, gap: { id, words, at } } or { say }
 *   dropGap(list, id)                      -> { list, gone } or { say }
 *   meanGap(list, id, key)                 -> { list, gap } or { say }: the owner says which list a gap meant
 *   nearOf(words)                          -> { near: [{ key, name, asked }] } or {}: the lists it could have meant
 *   gapsView({ discovery, gaps, inputs, asOf, own })
 *                                          -> null (nothing said yet), or { gaps: [{ id, words, when, state, name, mine }],
 *                                             built, total, ready: [proposal, ...] }
 *   MAX_GAPS, MAX_WORDS, MIN_WORDS
 *
 * Pure: no clock, no storage, no network. The gaps live in the client's setup (setup.gaps), beside the call's answers.
 */
import { discoveryOf, HEARD, SURE_ENOUGH, keysHeard, proposeForGaps, proposeLists } from "./own_propose.js";
import { namedLists, sameList } from "./own.js";
import { notOnMap } from "./own_kind_lists.js";
import { mapShape } from "./ontology.js";
import { plain } from "./own_kind.js";
import { hears } from "./ear.js";
import { INTENTS, spelled } from "./own_intents.js";
import { waitsOn } from "./own_asks.js";
import { planFor } from "./takes.js";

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

/**
 * The lists nearest to words nothing was built from, for the owner to say which they meant: { near: [{ key, name, asked }] },
 * at most three, less the one already offered (`but`), or {} where the ear hears nothing we build in them ("the drivers forget the signatures").
 */
const NOTHING_LIKE_IT = 0.75, NEAR = 0.08;
export function nearOf(words, but = null) {
  const h = hears(spelled(words));
  if (h.key == null && h.sure > NOTHING_LIKE_IT) return {};
  const near = h.near.filter((x) => x.sure >= Math.max(NEAR, h.near[0].sure / 3)).map((x) => INTENTS.find((i) => i.key === x.key)).filter((i) => i && i.list.name !== but).map((i) => ({ key: i.key, name: i.list.name, asked: i.asked }));
  return near.length ? { near } : {};
}

/** The owner's answer to `near`: this gap means that list. The key is one of INTENTS, never anything else. */
export function meanGap(list, id, key) {
  const all = valid(list), gap = all.find((g) => g.id === id);
  if (!gap) return { say: "That one isn't in your gaps any more." };
  if (!INTENTS.some((i) => i.key === key)) return { say: "Not here." };
  const { no_part: _n, spec: _s, spec_at: _a, ...rest } = gap, said = { ...rest, means: key };
  return { list: all.map((g) => (g === gap ? said : g)), gap: said };
}

/**
 * The owner's gaps as the app shows them: the call's answers first, in the order they were asked, then what the owner
 * said in the app, oldest first. Each is in one of three states:
 *   built   a list made from its words is kept, so it shows on Today. Only the owner's Keep makes a gap built: round
 *           three found the word rules build another thing than was meant about as often as the thing meant, so a list
 *           the owner has not looked at is never called built
 *   ready   a list is ready from its words, for the owner to look at and keep if it is what they meant
 *   heard   kept as said; nothing is built from it today
 * `missing` ({ one: "machine", many: "machines" }) is the thing a gap asks which of, where the map has no such kind yet: on
 * a gap nothing is built from, and on one whose list the ear is unsure of ("which machines are down? I walk the floor"
 * reads as stock running low). The owner can set those up first (lib/own_kind.js), and the gap is then read again.
 * A gap heard and not built is never left at that: `near` is the lists its words could mean, for the owner to pick one,
 * `waits` the file the answer is in, `plan` what a bigger one would do and what it takes (lib/takes.js), and where there is none the owner can say it another way.
 * `ready` on the view is the lists made from the app's gaps and not yet kept, for Built's "Ready for you".
 */
export function gapsView({ discovery = null, gaps = [], inputs = null, asOf = null, own = [] } = {}) {
  const said = valid(gaps), heard = discoveryOf(discovery);
  if (!said.length && !Object.keys(heard).length) return null;
  const kept = namedLists(own);   // one held is still kept: its gap stays built
  const ready = inputs && asOf;
  const out = [], map = mapShape(inputs?.setup);
  // what their own invoices already sell under that name is an item, not a kind to set up
  const sold = new Set((inputs?.rows ?? []).map((r) => String(r.what ?? "").split(",")[0].trim().toLowerCase().split(/\s+/).at(-1)));
  const lacks = (state, words, p) => {
    if (!ready || state === "built" || (state === "ready" && !((p?.sure ?? 1) < SURE_ENOUGH))) return {};
    const one = notOnMap(words, map), many = one && plain(one);
    return one && ![one, many].some((w) => sold.has(w.split(" ").at(-1))) ? { missing: { one, many } } : {};
  };
  // the call's answers: built when one of the lists its words ask for is kept, or is ready among the three proposed
  const proposed = ready && Object.keys(heard).length ? proposeLists({ inputs, asOf, discovery, kept }) : [];
  for (const k of HEARD) {
    if (!heard[k]) continue;
    const keys = ready ? keysHeard(heard[k], { inputs, asOf }) : [];
    const mine = kept.find((o) => keys.some((x) => x.key === o.proposed || sameList(x.own, o)));
    const p = mine ? null : proposed.find((x) => x.heard === k);
    const state = mine ? "built" : p ? "ready" : "heard";
    out.push({ id: `call:${k}`, words: heard[k], when: "On the call", state, ...lacks(state, heard[k], p), name: mine?.name ?? p?.name ?? null, mine: false });
  }
  // what the owner said in the app
  const built = ready ? proposeForGaps({ inputs, asOf, gaps: said }) : [];
  const open = [];
  for (const g of said) {
    // one sentence can ask for two lists: it is built once either is kept, and the other stays ready beside it
    const ps = built.filter((x) => x.gap === g.id), keptOf = (x) => kept.find((o) => o.proposed === x.key || sameList(o, x.own)), p = ps[0];
    const mine = ps.map(keptOf).find(Boolean) ?? kept.find((o) => o.proposed === `g:${g.id}`);
    for (const x of ps) if (!keptOf(x) && !(x === p && mine?.proposed === `g:${g.id}`) && !open.some((y) => same(y.name, x.name))) open.push(x);
    const state = mine ? "built" : p ? "ready" : "heard", waits = state === "heard" && ready ? waitsOn(spelled(g.words), inputs) : null;
    // bigger than a list of theirs: what it would do and what it takes, before any guess at a list they did not ask for
    const plan = state === "heard" && ready && !waits && !g.means ? planFor(spelled(g.words), { inputs, map }) : null;
    out.push({ id: g.id, words: g.words, when: shortDay(g.at), state, ...lacks(state, g.words, p), name: mine?.name ?? p?.name ?? null, mine: true, ...(!mine && ps.length > 1 ? { also: ps[1].name } : {}),
      ...(waits ? { waits } : {}), ...(plan ? { plan } : {}), ...(ready && !waits && !plan && !g.means && (state === "heard" || (state === "ready" && p.guess)) ? nearOf(g.words, p?.name) : {}), ...(state === "ready" && p.guess ? { guess: true } : {}) });
  }
  return { gaps: out, built: out.filter((g) => g.state === "built").length, total: out.length, ready: open };
}
