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
 *   openIt(setup, key, shows)              -> setup with their press kept: this list or board, for this sentence and no other
 *   openedIn(setup, key, shows)            whether they pressed it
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
 *   check    { key, name, icon, shows, said, left, counts, on }: what is held up beside their words before anything opens (lib/covers.js): the one
 *            sentence that says what it shows, and every phrase of theirs that is not in it. key is what their press names (openIt). There
 *            until they press, for a list and for software, sure or not; left stays on the gap after it
 *   stop     the phrase that nothing made from words here can answer, where that is why there is no check
 *
 * compose(words, { inputs, map, today }) is the one handover to whole software (lib/compose.js softwareFor): a spec with its
 * name and .sure, or null. It is asked where the words want software, and where a list would only be a guess; a list that is
 * sure never reaches it, nor does a limit.
 *
 * Pure: no clock, no storage, no network. The gaps live in the client's setup (setup.gaps), beside the call's answers.
 */
import { discoveryOf, HEARD, SURE_ENOUGH, keysHeard, listFor, proposeForGaps, proposeLists, readingsOf } from "./own_propose.js";
import { namedLists, readOwn, sameList } from "./own.js";
import { notOnMap } from "./own_kind_lists.js";
import { mapShape } from "./ontology.js";
import { plain } from "./own_kind.js";
import { bothHear } from "./ear.js";
import { checkOf, goodsOf } from "./covers.js";
import { INTENTS, fold, spelled } from "./own_intents.js";
import { BY_HAND } from "./own_tries.js";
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
const NOTHING_LIKE_IT = 0.75, NEAR = 0.05, LEANS = 0.2, LEANS_FAR = 0.35;
/** Asks we wrote ourselves, each tested against the list it makes (lib/own_tries.js): they alone open without being held up first. */
const OURS = new Set(BY_HAND.map(fold));
export const ours = (words) => OURS.has(fold(words));
const pressed = (setup) => (setup?.opened && typeof setup.opened === "object" && !Array.isArray(setup.opened) ? setup.opened : {});
/** Kept with the sentence they pressed under: where what it shows has changed since, it is held up again. */
export const openedIn = (setup, key, shows) => pressed(setup)[key] === shows;
/** What is held up for one list made from their words, or null: it was pressed already, or the words are ours, or nobody's (found in their files). */
const heldParts = ({ stop: _s, why: _w, far: _f, ...c }) => c;
export function checkFor(p, words, { inputs }) {
  if (!p?.own || !words || ours(words)) return null;
  const c = heldParts(checkOf(words, { own: p.own, map: mapShape(inputs.setup), inputs }));
  return openedIn(inputs.setup, p.key, c.shows) ? null : { key: p.key, name: p.name, ...c };
}
/** The id of the gap whose words opened a list that shows this, the newest first: two asks may be answered by one list, and each is pressed on its own. */
export const openedBy = (setup, shows) => Object.entries(pressed(setup)).reverse().filter(([k, s]) => k.startsWith("g:") && s === shows).map(([k]) => k.split(":")[1]);
export const openIt = (setup, key, shows) => ({ ...setup, opened: Object.fromEntries([...Object.entries(pressed(setup)).filter(([k]) => k !== key), [key, shows]].slice(-MAX_GAPS * 3)) });
/** Ways of saying it that mean one list as readily as another: both are shown, each with its sentence, and they say which (lib/own_intents.js keys). */
const EITHER = [[/\b(?:slipping|sliding|falling off|dropping off|dropped off)\b/, ["reorder", "spend"]], [/\bslow (?:customers?|accounts?|buyers?|clients?)\b/, ["pay", "reorder"]], [/\blate pay(?:ing|ers?)\b|\bpay(?:s|ing)? (?:me |us )?late\b/, ["late", "pay"]],
  [/\bprices?\b.*\b(?:need fixing|needs fixing|out of whack|out of date|messed up)\b/, ["price", "agreed"]]];
export const SOFTWARE = { key: "software", kind: "software", name: "Software of its own", asked: "Something to keep, plan or run this in", why: "Your words read like something you keep, plan or run, not a question your files answer." };
export function closestTo(words, { but = [], inputs = null, software = true } = {}) {
  const either = EITHER.find(([re]) => re.test(spelled(words).toLowerCase()))?.[1] ?? [];
  const h = bothHear(spelled(words)), names = [but].flat();
  const lists = h.key == null && h.sure > NOTHING_LIKE_IT ? [] : h.near.filter((x) => x.sure >= Math.max(NEAR, h.near[0].sure / 4));
  // each is said by what it shows, never by the question it answers for somebody else, and one that is no answer to these words is not offered
  const map = mapShape(inputs?.setup), goods = inputs ? goodsOf(inputs.rows) : null;
  const one = (i, sure) => {
    const l = inputs ? listFor(i, spelled(words), inputs) : { raw: { ...i.list, asked: i.asked }, why: i.why }, own = inputs?.rows?.length ? readOwn(l.raw, { rows: inputs.rows, map }).own : null;
    if (inputs?.rows?.length && !own) return null;
    const c = own ? checkOf(words, { own, map, inputs, sure: 0, goods }) : null;
    // one that runs against the words is never offered; one that has nothing of theirs in it only where the ear leans to it
    return c?.stop || (c?.far && sure < LEANS_FAR) ? null : { key: i.key, kind: "list", name: l.raw.name, asked: l.raw.asked, why: l.why, ...(c ? { shows: c.shows, took: c.took, left: c.left } : {}) };
  };
  const both = either.map((k) => INTENTS.find((i) => i.key === k)).filter(Boolean).map((i) => one(i, 1)).filter(Boolean);
  if (both.length > 1) return both.map((x) => ({ ...x, either: true }));
  const out = lists.map((x) => ({ sure: x.sure, it: one(INTENTS.find((i) => i.key === x.key), x.sure) })).filter((x) => x.it).map(({ sure, it }) => ({ sure, ...it }));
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
  const { no_part: _n, not: _x, spec: _s, spec_at: _a, ...rest } = gap, said = { ...rest, means: key };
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
  /** What is held up beside their words for one list: gone once they pressed it, though what it leaves out stays on the gap. */
  const goods = ready ? goodsOf(inputs.rows) : null, look = (words, p) => checkOf(words, { own: p.own, map, inputs, sure: p.guess ? 0 : 1, trusted: ours(words), part: p.part ?? null, goods });
  const checked = (words, p, c = look(words, p), on = null) => { const rest = heldParts(c); return { ...(rest.left.length ? { left: rest.left } : {}), ...(ours(words) || openedIn(inputs.setup, p.key, c.shows) ? {} : { check: { key: p.key, name: on?.name ?? p.name, ...rest, ...(on ? { on: true } : {}) } }) }; };
  // one that is on is held to their words as it stands now, with what they changed on it since
  const leftBy = (words, own) => { try { return checkOf(words, { own, map, inputs, trusted: ours(words) }).left; } catch { return []; } };
  // the call's answers: built when one of the lists its words ask for is kept, or is ready among the three proposed
  const proposed = ready && Object.keys(heard).length ? proposeLists({ inputs, asOf, discovery, kept }) : [];
  for (const k of HEARD) {
    if (!heard[k]) continue;
    const keys = ready ? keysHeard(heard[k], { inputs, asOf }) : [];
    const mine = kept.find((o) => keys.some((x) => x.key === o.proposed || sameList(x.own, o)));
    const p = mine ? null : proposed.find((x) => x.heard === k);
    const state = mine ? "built" : p ? "ready" : "heard";
    out.push({ id: `call:${k}`, words: heard[k], when: "On the call", state, ...lacks(state, heard[k], p), name: mine?.name ?? p?.name ?? null, mine: false, ...(p?.own ? checked(heard[k], p) : {}) });
  }
  // what the owner said in the app
  const built = ready ? proposeForGaps({ inputs, asOf, gaps: said }) : [];
  const open = [];
  for (const g of said) {
    // one sentence can ask for two or three things: it is built once any list of it is kept, and the others stay ready beside it
    let ps = built.filter((x) => x.gap === g.id);
    const keptOf = (x) => kept.find((o) => o.proposed === x.key || sameList(o, x.own));
    const mine = kept.find((o) => o.proposed === `g:${g.id}`) ?? null;
    const reads = ready && !g.means && !g.spec ? readingsOf(g.words, { inputs, asOf, map }) : [];
    const first = reads.find((r) => ["software", "limit"].includes(r.kind)) ?? reads[0] ?? null, waits = !mine && (!ps.length || ps[0].guess) && ready ? waitsOn(spelled(g.words), inputs) : null;
    if (waits) ps = [];
    // one that runs against their words, or lacks the thing they asked to have counted, is offered nowhere; one they picked themselves is theirs
    // (what the AI built from the whole sentence is held up with what it leaves out: these word rules don't overrule it)
    // and one the ear is sure of that has not a word of theirs in it is only a guess; one it is not sure of either is nothing
    const looks = new Map(ps.map((x) => [x, look(g.words, x)])), against = (x) => (looks.get(x).stop || (looks.get(x).far && x.guess)) && x.built_by !== "hubris", no = g.means ? null : ps.find((x) => against(x) && !keptOf(x)?.proposed?.startsWith?.(`g:${g.id}`));
    let stop = no ? looks.get(no).stop : null;
    // what comes nearest is said beside a no, unless it is the very opposite of what they asked
    const nearest = stop && looks.get(no).why !== "opposite" ? { name: no.name, shows: looks.get(no).shows } : null;
    if (!g.means) for (const x of ps) if (looks.get(x).far && !x.guess && x.built_by !== "hubris" && !keptOf(x)) x.guess = true;
    if (!g.means) ps = ps.filter((x) => !against(x) || keptOf(x)?.proposed?.startsWith?.(`g:${g.id}`));
    // two lists it could as well be: neither is put before the other
    const either = ready && !g.means && !mine && !g.spec && !ours(g.words) && ps.length < 2 ? closestTo(g.words, { inputs, software: false }).filter((x) => x.either) : [];
    if (either.length > 1) { ps = []; stop = null; }
    let kind = mine || (ps.length && !ps[0].guess) || (waits && first?.kind !== "software") ? "list" : g.means === SOFTWARE.key ? "software" : ps.length ? "unsure" : first?.kind === "list" ? "unsure" : first?.kind ?? "unsure";
    // the handover: software is asked for, or a list would only be a guess, or nothing was heard that is a list at all
    // (a question their files answer is never turned into a board to type in because the list for it fell short)
    const composed = ready && compose && !g.no_part && either.length < 2 && (kind === "software" || (kind === "unsure" && !(stop && first?.kind === "list"))) ? compose(spelled(g.words), { inputs, map, today: asOf }) : null;
    const soft = composed ? checkOf(g.words, { spec: composed, sure: composed.sure, trusted: ours(g.words) }) : null, made = soft?.stop && g.means !== SOFTWARE.key ? null : composed;
    if (composed && !made && kind === "software") { stop ??= soft.stop; kind = "unsure"; }
    const software = made && (kind === "software" || made.sure >= SURE_ENOUGH) ? { name: made.name, sure: made.sure } : null;
    if (software) { kind = "software"; ps = []; }
    if (!mine && !ps.length && !software && !waits && kind === "list") kind = "unsure";
    const p = ps[0], has = p ? keptOf(p) ?? null : null;
    for (const x of ps) if (!keptOf(x) && !(x === p && mine?.proposed === `g:${g.id}`) && !open.some((y) => same(y.name, x.name) && !y.guess)) open.push(x);
    const missing = lacks(mine ? "built" : p ? "ready" : "heard", g.words, p);
    // bigger than a list of theirs: what it would do and what it takes, where nothing has been composed from it
    const plan = kind === "software" && !software && ready ? planFor(spelled(g.words), { inputs, map }, first?.plan) : null, limit = kind === "limit" ? limitFor(first.limit, spelled(g.words)) : null;
    const name = mine?.name ?? has?.name ?? p?.name ?? null, but = [name, software?.name, ...ps.map((x) => x.name), ...(Array.isArray(g.not) ? g.not : [])].filter(Boolean);
    const closest = either.length > 1 ? either : ready && !g.means ? closestTo(g.words, { but, inputs, software: kind !== "software" && kind !== "limit" }) : [];
    // a guess that is ruled out rules nothing else out: where another list is met by their words, it is offered to pick
    if (stop && no?.guess && closest.some((x) => x.kind === "list" && x.took?.length)) stop = null;
    const also = [...ps.slice(1).map((x) => ({ at: reads.findIndex((r) => r.words === x.part), words: x.part ?? g.words, kind: "list", name: keptOf(x)?.name ?? x.name, key: x.key, state: keptOf(x) ? "built" : "ready", shows: looks.get(x).shows, took: looks.get(x).took, left: looks.get(x).left })),
      ...(kind === "list" ? reads.filter((r) => ["software", "limit"].includes(r.kind)) : reads.filter((r) => r !== first && r.kind !== "unsure" && r.kind !== "list")).map((r) => ({ at: reads.indexOf(r), words: r.words, kind: r.kind, name: null, key: null, state: "heard" }))]
      .sort((x, y) => x.at - y.at).slice(0, 2).map(({ at: _a, ...x }) => x);
    // nothing made from their words opens before they have seen it beside them (lib/covers.js): the list, or the one like it they have on
    const softKey = `s:${g.id}`, held = mine ? { left: leftBy(g.words, mine) } : p ? checked(g.words, p, looks.get(p), has) : software ? { left: soft.left, ...(ours(g.words) || openedIn(inputs.setup, softKey, soft.shows) ? {} : { check: { key: softKey, name: software.name, soft: true, shows: soft.shows, said: soft.said, left: soft.left, took: soft.took, wide: soft.wide, counts: soft.counts } }) } : { left: [] };
    const left = held.left ?? [], check = held.check ?? null, state = mine || (has && !check) ? "built" : p ? "ready" : "heard";
    // the rest of the sentence is answered beside it, so nothing is wider than they asked
    if (check && also.length) check.wide = false;
    for (const [i, x] of open.entries()) if (x.gap === g.id) { const held = checked(g.words, x).check; if (held && also.length) held.wide = false; if (held) open[i] = { ...x, check: held }; }
    out.push({ id: g.id, words: g.words, when: shortDay(g.at), state, ...missing, name, mine: true,
      ...(ready ? { kind, sure: mine ? 1 : software?.sure ?? p?.sure ?? (waits || g.means ? 1 : first?.sure ?? 0), ...(closest.length ? { closest } : {}) } : {}), ...(also.length ? { also } : {}), ...(left.length ? { left } : {}), ...(check ? { check } : {}), ...(stop && !p && !software && !waits ? { stop, ...(nearest ? { nearest } : {}) } : {}),
      ...(waits ? { waits } : {}), ...(software ? { software } : {}), ...(plan ? { plan } : {}), ...(limit ? { limit } : {}), ...(kind === "unsure" && closest.length ? { near: closest } : {}), ...(state === "ready" && p.guess ? { guess: true } : {}) });
  }
  return { gaps: out, built: out.filter((g) => g.state === "built").length, total: out.length, ready: open.filter((x, i) => !open.some((y, j) => j !== i && same(y.name, x.name) && (x.guess ? !y.guess || j < i : !y.guess && j < i))) };
}

/** One sentence answered as a gap would be, for whatever is not kept as one yet. */
export function answerFor(words, { inputs, asOf, own = [], compose = null } = {}) {
  return gapsView({ gaps: [{ id: "said", words: tidy(words), at: asOf }], inputs, asOf, own, compose })?.gaps[0] ?? null;
}
