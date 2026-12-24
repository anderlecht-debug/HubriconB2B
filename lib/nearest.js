/**
 * "Is it one of these?" (docs/build/BUILD.md): up to three lists or boards for a sentence the owner typed, the best first. Each is said by
 * what it shows and who is on it today, and their own Claude stands beside them with the same words. No sentence of ours is about their words:
 * which three are shown is decided here (lib/shows.js fitsWords) and never explained, and no one of them is held up as the answer.
 *
 *   nearestTo(gap, { inputs, asOf, may })  -> [{ key, kind: "list" | "software", name, shows, total, first, needs, noun, own | spec, on }]
 *        key names it for their press: worked out again here from the same words, so a request never carries a list
 *        left: what they said that it does not go by ("March"), said on its row (lib/left_out.js)
 *        total, first: how many it finds today and the first two names; needs: the file it waits on; on: the name of the list they have on
 *        that shows this very thing. may: whether this person may turn on software
 *        sure: on the first alone, and only where it is that list and nothing they said is left unread (sureOf): it opens straight away, off
 *   pickOf(gap, key, how)                  -> the gap with what they pressed kept on it: `picked` (a list) or `software`, or null.
 *        before: the ones they pressed earlier, still theirs to go back to
 *
 * Pure: no clock, no storage, no network.
 */
import { compose, softwareFor, UNSURE } from "./compose.js";
import { heard as nounHeard } from "./compose_words.js";
import { mapShape, ontologyOf } from "./ontology.js";
import { namedLists, ownResult, readOwn, sameList } from "./own.js";
import { candidatesOf, noneEntered, nounOf, nounsOf } from "./own_propose.js";
import { fold, spelled } from "./own_intents.js";
import { asksReturns, isBack, papersOf } from "./orders.js";
import { waitsOn } from "./own_asks.js";
import { datesSaid, sinceSaid } from "./figures_said.js";
import { leftOut, notRead, unread } from "./left_out.js";
import { asksThat, bothHear } from "./ear.js";
import { noFileHolds } from "./takes.js";
import { theirsIn } from "./their_names.js";
import { fitsWords, plainly, ruleOf, showsOf, softSays, softShows } from "./shows.js";

export const SHOWN = 3;
/** One word in this many may be about something else ("before the truck comes") and the list still be what they asked for. */
const SAID_BESIDE = 4;
/** "Never turned into anything" is how people ask for that very list. */
const saysNo = (words, intent) => { const no = /\b(?:not|no|none|never|nobody|nothing|without|cannot|\w+n't)\b/.exec(plainly(words))?.[0]; return Boolean(no && intent && asksThat(intent, no)); };
/** Something left out that is a day, a number or an amount, and no word of what they asked for. */
const FIGURE = /^(?:(?:the|over|under|above|below|more than|less than|at least|at most|up to|since|before|after|until|last|next|past) )*\$?\d|^(?:(?:since|before|after|until|this|last|next|early|late|mid|every|each|the) )*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun|day|week|month|quarter|year|spring|summer|fall|autumn|winter|weekly|monthly|quarterly|yearly|twice)[a-z]*$/i;
/** Words that name no thing a business keeps, however they stand in a sentence. */
const NO_THING = /\b(?:past|last|next|recent|recently|lately|late|early|earlier|ago|back|down|off|away|up|less|more|again|often|soon|still|average|usual|\w+ly)\b/;
const BEFORE_A_VERB = /\b(?:who|they|we|i|you|he|she|it|to|has|have|had|\w+'(?:ve|s|d)|not|never|always|just|really|even|customers?|accounts?|people|everyone|everybody|nobody|somebody|\w+n't)$/, PARTICLE = /^(?:back|down|off|away|over)\b/, A_STRETCH = /^(?:\d+|few|couple|several|days?|weeks?|months?|quarters?|years?)\b/;
/** Whether their sentence has the word as a thing they keep: "in the past 20 days" keeps no pasts, "who cut back" no cuts. One Hubris named itself ("job") is. */
function aThing(words, noun) {
  if (NO_THING.test(noun)) return false;
  const t = fold(words).replace(/\//g, " "), at = [...t.matchAll(new RegExp(`(?<![\\w'])${noun.replace(/[^\w ]/g, ".")}(e?s)?(?![\\w'])`, "g"))];
  return !at.length || at.some((m) => { const before = t.slice(0, m.index).trim(), after = t.slice(m.index + m[0].length).trim(); return !PARTICLE.test(after) && (before || !/^(?:an?|the|my|our|every|each|all|me|us)\b/.test(after)) && !A_STRETCH.test(after) && (Boolean(m[1]) || !BEFORE_A_VERB.test(before)); });
}
/** Whole software they could try: one the composer is sure of, or, where the words ask for software, the nearest that is of a thing it knows.
 *  A word it has only guessed at ("my buddy Dave", "a clean slate") makes no board, unless plainlyKept. */
function boardFor(words, { software, sold, lists }, how) {
  const made = compose(words, how), spec = made?.sure >= UNSURE ? made : software ? softwareFor(words, how) : null;
  // which of something goes on which machine, where the something is only guessed at, is their jobs
  if (spec?.sort === "OTHER" && spec.sure < UNSURE && !sold && (spec.has.place || spec.has.lane)) return compose(words, { ...how, answers: { about: "job" } });
  // a question has a board only for what a job cost or why a machine stops, which no file of theirs holds (lib/takes.js), for
  // what only they can enter where they have entered none (a quote), or one of a kind they keep already
  if (onlyAsks(words) && !noFileHolds(words) && !noneEntered(lists[0]?.own, how.inputs) && !Object.values(how.map?.kinds ?? {}).some((k) => k.own && fold(k.name) === fold(spec?.one ?? ""))) return null;
  if (!spec || spec.name === "Something new" || spec.sure < (spec.sort === "OTHER" ? (sold ? SURELY : UNSURE) : sold ? UNSURE : 0.45)) return null;
  const h = nounHeard(words), guessed = h && !h.class && h.noun === spec.one;
  if (guessed && !Object.values(how.map?.kinds ?? {}).some((k) => k.own && fold(k.name) === fold(spec.one)) && !plainlyKept(words, spec.one)) return /\b(?:schedul\w*|dispatch\w*)\b/.test(fold(words)) && (spec.has.place || spec.has.lane) ? compose(words, { ...how, answers: { about: "job" } }) : null;
  return !THEIR_ORDERS.test(spec.one) && aThing(words, spec.one) && softSays(spec) ? spec : null;
}
/** What their customers order is a sale and stands on the invoices. */
const THEIR_ORDERS = /^(?:\w+ )?(?:shops|customers|accounts|clients|buyers) (?:order|sale|purchase)$|^sales?$/;
/**
 * Whether a word nobody taught us is one they keep: it stands right after "a list of my", "keep track of our" or "log
 * the", or it is what the sentence is about and it says nobody writes it down. Any other guess is no board at all: a
 * list of words that are not things never ended ("a clean slate", "the good ones happy").
 */
const LISTED = "(?:(?:lists?|logs?|records?|registers?|boards?|calendars?|schedules?|rosters?|trackers?|books?|sheets?|spreadsheets?|track|inventory) (?:of|for)(?: all| any)?(?: of)?(?: (?:my|our|the|these|those))?|schedul(?:e|ing)(?: all)? the|(?:(?:track|log|list|record|organi[sz]e|manage)(?:ing)?|schedul(?:e|ing)|keep(?:ing)? (?:up with|on top of))(?: all)?(?: of)?(?: (?:my|our)|(?= (?:every|each) )))";
const NOT_WRITTEN = "(?:(?:nobody|no ?one|nothing|we don't|we never|i don't|i never) (?:\\w+ )?(?:writes?|tracks?|keeps?|logs?|records?|checks?|knows?|remembers?)|in my head|on (?:a |the )?(?:paper|white ?board|clip ?board|sticky|post ?it|napkins?)|in a (?:notebook|binder|spreadsheet)|(?:get|gets|getting|got) lost|lose track|lost track|no (?:record|list|log|track))";
function plainlyKept(words, noun) {
  const t = fold(words), one = noun.replace(/[^\w ]/g, "."), n = `(?:${one}e?s|(?:every|each) ${one})`;
  return !/\bones?\b|\bregular$/.test(noun) && (new RegExp(`\\b${LISTED} ${n}(?![\\w'])`).test(t) || new RegExp(`(?:^(?:the |these |all )?|\\b(?:my|our|we (?:\\w+ )?\\w+) )${n}(?![\\w']).*\\b${NOT_WRITTEN}\\b`).test(t));
}
const SURELY = 0.6;
/** A list that names what they named, or that its own question found: no ear had to guess which one it is. */
const FOUND_BY_NAME = new Set(["ask", "item", "item_fit"]), HEARD = 0.6, WANTS_A_LIST = 0.7;
/**
 * Whether the first list is what they asked for, so it may open straight away: one ask in one breath, the list goes by all of it, nothing
 * they said is left unread (lib/left_out.js unread), and it was found by name or both ears hear that very list. Anything short of that is not sure.
 */
function sureOf(x, words, got) {
  if (!x || x.ai || !x.well || x.open.length || got.software || got.asks.length > 1 || /[,;:.!?]\s+\S/.test(words)) return false;
  if (FOUND_BY_NAME.has(x.intent)) return true;
  const h = bothHear(spelled(words));
  return h.key === x.intent && h.sure >= HEARD && h.asks.by.list >= WANTS_A_LIST;
}
/** A question and nothing more ("which driver is always behind"): it wants an answer, and an empty board to type into is none. */
const LEAD = "(?:so|ok|okay|hey|and|but|please|just|(?:can|could) you (?:show|tell) me|(?:show|tell|give) me|let me (?:see|know)|do (?:you|we) know|i (?:need|want|would like|'d like) to (?:know|see|find out)|see|find|list)";
const QUESTION = new RegExp(`^(?:${LEAD} )*(?:who(?:'?s|se|m)?|which|what(?:'?s)?|when|where|are|is|did|does|do|has|have|was|were|how (?!(?:do|can|should|would) (?:i|we)\\b))\\b`);
const onlyAsks = (words) => QUESTION.test(fold(words).trim()) && !/[,;:.!?]\s+\S/.test(words);
const slug = (s) => fold(s).replace(/[^a-z0-9]+/g, "-");

export function nearestTo(gap, { inputs, asOf, may = true, most = SHOWN } = {}) {
  if (!inputs?.rows?.length || !asOf) return [];
  const words = theirsIn(datesSaid(gap.words), inputs).words, map = mapShape(inputs.setup), kept = namedLists(inputs.own), got = candidatesOf(words, { inputs, asOf, map });
  // "since last fall" says when, and not that anything fell
  const asks = got.asks.map((w) => sinceSaid(spelled(w), asOf)?.rest ?? w);
  // what the AI built from the whole sentence comes first (lib/ai_build.js), checked again like any other
  const built = gap.spec ? readOwn({ ...gap.spec, asked: words }, { rows: inputs.rows, map }).own : null;
  // whether the same list is found for other words: what can be taken out and change nothing was not used
  const tried = new Map(), finds = (own, text) => { if (!tried.has(text)) tried.set(text, candidatesOf(text, { inputs, asOf, map }).lists); return tried.get(text).some((x) => sameList(x.own, own)); };
  const all = [...(built ? [{ own: built, ai: true }] : []), ...got.lists.filter((x) => !built || !sameList(x.own, built))]
    .map((x) => {
      const shows = showsOf(x.own, { map, inputs }), rule = ruleOf(x.own, { map, inputs }), left = leftOut(x.own, words, { inputs, asOf, shows, finds });
      const fit = x.ai ? 1 : Math.min(x.last ? 0 : 1, Math.max(...asks.map((w) => fitsWords(w, rule)))), { over, read } = x.ai ? { over: [], read: 1 } : notRead(x.own, words, { inputs, asOf, shows, finds, intent: x.intent, left, faint: x.faint });
      // it is the one they asked for where it goes by everything they said, but a day, a number or an amount its row says it doesn't
      return { ...x, shows, left, over, read, fit, open: x.ai ? [] : unread(x.own, words, { inputs, asOf, shows, intent: x.intent, left }), well: Boolean(x.ai) || (!x.last && (fit === 1 || saysNo(words, x.intent)) && over.length <= read / SAID_BESIDE && !(got.software && !got.sure) && left.every((l) => FIGURE.test(l))), short: left.some((l) => /%$/.test(l)) ? 0.5 : 0 };
    }).filter((x) => x.fit >= 0);
  // the order is the reader's own; whether the first of them is the one they asked for is told apart
  const lists = all.sort((a, b) => b.fit - b.short - (a.fit - a.short));
  // what came back is on their invoices, so nobody types it in again: only why it did is theirs to keep
  const onFile = asksReturns(words) && !/\b(?:why|reasons?|because)\b/i.test(words) && papersOf(inputs.rows).others.some(isBack);
  const spec = may && !got.sure && !onFile ? boardFor(spelled(words), got, { inputs, map: ontologyOf(inputs), today: asOf }) : null;
  const board = spec ? { key: `s:${slug(spec.name)}`, kind: "software", name: spec.name, shows: softShows(spec), spec, well: got.software || spec.sure >= SURELY } : null;
  const out = [], sure = sureOf(lists[0], words, got) ? lists[0].own : null;
  for (const { own, shows, spare, left, over, read, well, open, intent } of lists) {
    if (out.length === most) break;
    const on = kept.find((o) => sameList(o, own))?.name ?? null, r = ownResult(own, inputs, asOf), needs = r.needs ?? waitsOn(own, inputs);
    // another list about an item they named, with nobody on it, is no use to anybody
    if (spare && !r.total && !needs) continue;
    out.push({ key: `l:${slug(own.name)}`, kind: "list", name: on ?? own.name, shows, noun: nounOf(own, map).replace(/^account$/, "customer"), nouns: nounsOf(own, map).replace(/^accounts$/, "customers"), total: r.total ?? 0, first: (r.rows ?? []).slice(0, 2).map((x) => x.who), needs, own, on, left, over, read, well, open, intent, sure: own === sure && !out.length });
  }
  if (board) out.splice(got.software ? 0 : Math.min(out.length, most - 1), 0, board);
  return out.slice(0, most);
}

export function pickOf(gap, key, how) {
  const it = nearestTo(gap, how).find((x) => x.key === key);
  if (!it) return null;
  const { picked: _p, software: _s, ...rest } = gap;
  if (it.kind === "software") return { it, gap: { ...rest, software: { name: it.name } } };
  const { asked: _a, item_named: _i, ...raw } = it.own, picked = { ...raw, ...(raw.item && typeof raw.item === "object" ? { item: raw.item.code } : {}) }, same = (x) => JSON.stringify(x) === JSON.stringify(picked);
  // the ones pressed before stay where they were, so the browser's Back from this one lands on them
  const before = [gap.picked, ...(gap.before ?? [])].filter((x) => x && !same(x)).slice(0, SHOWN - 1);
  return { it, gap: { ...rest, picked, ...(before.length ? { before } : {}) } };
}
