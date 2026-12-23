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
 *   answerFor(words, { inputs, asOf, own, compose })
 *                                          -> what one sentence is answered with, in the shape below, for anything that is not a gap yet
 *   MAX_GAPS, MAX_WORDS, MIN_WORDS
 *
 * What each gap said in the app is answered with (2026-12-22; lib/own_propose.js readingsOf chooses, once, for the app and
 * the owner's own AI alike):
 *   kind     "list"      a list from files they already send: name, state
 *            "software"  something to keep, plan or run: software: { name, sure } where the composer made one, else plan (lib/takes.js)
 *            "limit"     something we don't do, or their files don't say: limit: { id, say }, said as it is
 *            "unsure"    not claimed: guess true and name where there is a nearest guess, and closest to pick from
 *   sure     0 to 1; under 0.6 nothing is claimed
 *   closest  [{ key, kind: "list" | "software", name, asked, why }], up to three, best first, never the one matched. Picked with
 *            meanGap(list, id, key). near is the same, there only while a gap is unsure
 *   also     [{ words, kind, name, key, state }], up to two: what else the sentence asked for. key turns a list on, null for the rest
 *   left     ["only the ones over five grand"]: what they said that is not in what was built, in their words (lib/accounted.js)
 *   part     true where something was left out and they have not picked it themselves: it is asked about like a guess and never offered as the
 *            answer. says is what was understood, made from the list itself
 *
 * compose(words, { inputs, map, today }) is the one handover to whole software (lib/compose.js softwareFor): a spec with its
 * name and .sure, or null. It is asked where the words want software, and where a list would only be a guess; a list that is
 * sure never reaches it, nor does a limit.
 *
 * Pure: no clock, no storage, no network. The gaps live in the client's setup (setup.gaps), beside the call's answers.
 */
import { discoveryOf, HEARD, SURE_ENOUGH, keysHeard, listFor, proposeForGaps, proposeLists, readingsOf } from "./own_propose.js";
import { namedLists, sameList } from "./own.js";
import { notOnMap } from "./own_kind_lists.js";
import { mapShape } from "./ontology.js";
import { plain } from "./own_kind.js";
import { bothHear } from "./ear.js";
import { accountOf, builtFrom, doesSaid, softLeft } from "./accounted.js";
import { INTENTS, spelled } from "./own_intents.js";
import { waitsOn } from "./own_asks.js";
import { limitFor, planFor } from "./takes.js";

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
 * The answers nearest to a sentence, for the owner to say which they meant, at most three, less the one already given (`but`):
 * lists, and software of its own where the words lean that way. [] where the ear hears nothing we build in them.
 */
const NOTHING_LIKE_IT = 0.75, NEAR = 0.05, LEANS = 0.2;
export const SOFTWARE = { key: "software", kind: "software", name: "Software of its own", asked: "Something to keep, plan or run this in", why: "Your words read like something you keep, plan or run, not a question your files answer." };
export function closestTo(words, { but = [], inputs = null, software = true } = {}) {
  const h = bothHear(spelled(words)), names = [but].flat();
  const lists = h.key == null && h.sure > NOTHING_LIKE_IT ? [] : h.near.filter((x) => x.sure >= Math.max(NEAR, h.near[0].sure / 4));
  const one = (i) => { const l = inputs ? listFor(i, spelled(words), inputs) : { raw: { ...i.list, asked: i.asked }, why: i.why }; return { key: i.key, kind: "list", name: l.raw.name, asked: l.raw.asked, why: l.why }; };
  const out = lists.map((x) => ({ sure: x.sure, ...one(INTENTS.find((i) => i.key === x.key)) }));
  if (software && h.asks.by.software >= LEANS) out.push({ sure: h.asks.by.software, ...SOFTWARE });
  return out.sort((x, y) => y.sure - x.sure).filter((x, i, xs) => !names.some((n) => same(n, x.name)) && xs.findIndex((y) => same(y.name, x.name)) === i).slice(0, 3).map(({ sure: _s, ...x }) => x);
}
export function nearOf(words, but = null) {
  const near = closestTo(words, { but: [but], software: false });
  return near.length ? { near } : {};
}

/** The owner's answer to `closest`: this gap means that list, or software of its own. The key is one of INTENTS or SOFTWARE's, never anything else. */
export function meanGap(list, id, key) {
  const all = valid(list), gap = all.find((g) => g.id === id);
  if (!gap) return { say: "That one isn't in your gaps any more." };
  if (key !== SOFTWARE.key && !INTENTS.some((i) => i.key === key)) return { say: "Not here." };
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
export function gapsView({ discovery = null, gaps = [], inputs = null, asOf = null, own = [], compose = null } = {}) {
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
    out.push({ id: `call:${k}`, words: heard[k], when: "On the call", state, ...lacks(state, heard[k], p), name: mine?.name ?? p?.name ?? null, mine: false, ...(() => { const ps = p ? proposed.filter((x) => x.heard === k && x.own) : [], left = ps.length ? accountOf(heard[k], builtFrom(ps.map((x) => x.own), map, inputs)).left : []; return left.length ? { left } : {}; })() });
  }
  // what the owner said in the app
  const built = ready ? proposeForGaps({ inputs, asOf, gaps: said }) : [];
  const open = [];
  for (const g of said) {
    // one sentence can ask for two or three things: it is built once any list of it is kept, and the others stay ready beside it
    let ps = built.filter((x) => x.gap === g.id);
    const keptOf = (x) => kept.find((o) => o.proposed === x.key || sameList(o, x.own));
    const mine = ps.filter((p) => !p.guess).map(keptOf).find(Boolean) ?? kept.find((o) => o.proposed === `g:${g.id}`);
    const reads = ready && !g.means && !g.spec ? readingsOf(g.words, { inputs, asOf, map }) : [];
    const first = reads.find((r) => ["software", "limit"].includes(r.kind)) ?? reads[0] ?? null, waits = !mine && (!ps.length || ps[0].guess) && ready ? waitsOn(spelled(g.words), inputs) : null;
    if (waits) ps = [];
    let kind = mine || (ps.length && !ps[0].guess) || (waits && first?.kind !== "software") ? "list" : g.means === SOFTWARE.key ? "software" : ps.length ? "unsure" : first?.kind === "list" ? "unsure" : first?.kind ?? "unsure";
    // the handover: software is asked for, or a list would only be a guess, or nothing was heard that is a list at all
    const made = ready && compose && !g.no_part && (kind === "software" || kind === "unsure") ? compose(spelled(g.words), { inputs, map, today: asOf }) : null;
    const software = made && (kind === "software" || made.sure >= SURE_ENOUGH) ? { name: made.name, sure: made.sure } : null;
    if (software) { kind = "software"; ps = []; }
    const p = ps[0];
    for (const x of ps) if (!keptOf(x) && !(x === p && mine?.proposed === `g:${g.id}`) && !open.some((y) => same(y.name, x.name) && !y.guess)) open.push(x);
    const missing = lacks(mine ? "built" : p ? "ready" : "heard", g.words, p);
    // bigger than a list of theirs: what it would do and what it takes, where nothing has been composed from it
    const plan = kind === "software" && !software && ready ? planFor(spelled(g.words), { inputs, map }, first?.plan) : null, limit = kind === "limit" ? limitFor(first.limit, spelled(g.words)) : null;
    const name = mine?.name ?? p?.name ?? null, but = [name, ...ps.map((x) => x.name)].filter(Boolean);
    const closest = ready && !g.means ? closestTo(g.words, { but, inputs, software: kind !== "software" && kind !== "limit" }) : [];
    const also = [...ps.slice(1).map((x) => ({ at: reads.findIndex((r) => r.words === x.part), words: x.part ?? g.words, kind: "list", name: x.name, key: x.key, state: keptOf(x) ? "built" : "ready" })),
      ...(kind === "list" ? reads.filter((r) => ["software", "limit"].includes(r.kind)) : reads.filter((r) => r !== first && r.kind !== "unsure" && r.kind !== "list")).map((r) => ({ at: reads.indexOf(r), words: r.words, kind: r.kind, name: null, key: null, state: "heard" }))]
      .sort((x, y) => x.at - y.at).slice(0, 2).map(({ at: _a, ...x }) => x);
    // every word that carries meaning is there, in what was built or in what else they are told it heard, or it is not offered as the answer
    const mineToo = ps.filter((x) => !x.guess).map((x) => x.own), with_ = p && builtFrom(mineToo.length ? mineToo : [p.own], map, inputs), others = also.filter((x) => x.kind !== "list").map((x) => x.words).join(". ");
    const { left, took = [] } = p ? accountOf(g.words, { ...with_, about: `${with_.about}. ${others}` }) : { left: software ? softLeft(g.words, made) : [] };
    // one they already had on that holds only a part of it is no answer either, unless it was turned on from these words
    const part = kind === "list" && Boolean(p) && !g.means && left.length > 0 && !(mine && String(mine.proposed ?? "").startsWith(`g:${g.id}`)), state = mine && !part ? "built" : p ? "ready" : "heard";
    if (part) for (const [i, x] of open.entries()) if (x.gap === g.id) open[i] = { ...x, guess: true, part: true };
    out.push({ id: g.id, words: g.words, when: shortDay(g.at), state, ...missing, name, mine: true,
      ...(ready ? { kind, sure: mine ? 1 : software?.sure ?? p?.sure ?? (waits || g.means ? 1 : first?.sure ?? 0), ...(closest.length ? { closest } : {}) } : {}), ...(also.length ? { also } : {}), ...(left.length ? { left } : {}), ...(took.length ? { took } : {}),
      ...(waits ? { waits } : {}), ...(software ? { software } : {}), ...(plan ? { plan } : {}), ...(limit ? { limit } : {}), ...(kind === "unsure" && closest.length ? { near: closest } : {}), ...(state === "ready" && (p.guess || part) ? { guess: true, says: doesSaid(p.own, map) } : {}), ...(part ? { part: true } : {}) });
  }
  return { gaps: out, built: out.filter((g) => g.state === "built").length, total: out.length, ready: open.filter((x, i) => !open.some((y, j) => j !== i && same(y.name, x.name) && (x.guess ? !y.guess || j < i : !y.guess && j < i))) };
}

/** One sentence answered as a gap would be, for whatever is not kept as one yet. */
export function answerFor(words, { inputs, asOf, own = [], compose = null } = {}) {
  return gapsView({ gaps: [{ id: "said", words: tidy(words), at: asOf }], inputs, asOf, own, compose })?.gaps[0] ?? null;
}
