/**
 * "The nearest I have ready" (docs/build/BUILD.md): up to three lists or boards for a sentence the owner typed, the best first. Each is said by
 * what it shows and who is on it today, and nothing opens until they press one. No sentence of ours is about their words: which three are
 * shown is decided here (lib/shows.js fitsWords) and never explained. Where none is it, their own AI builds the whole of it with them.
 *
 *   nearestTo(gap, { inputs, asOf, may })  -> [{ key, kind: "list" | "software", name, shows, total, first, needs, noun, own | spec, on }]
 *        key names it for their press: worked out again here from the same words, so a request never carries a list
 *        total, first: how many it finds today and the first two names; needs: the file it waits on; on: the name of the list they have on
 *        that shows this very thing. may: whether this person may turn on software
 *   pickOf(gap, key, how)                  -> the gap with what they pressed kept on it: `picked` (a list) or `software`, or null
 *
 * Pure: no clock, no storage, no network.
 */
import { compose, softwareFor, UNSURE } from "./compose.js";
import { mapShape, ontologyOf } from "./ontology.js";
import { namedLists, ownResult, readOwn, sameList } from "./own.js";
import { candidatesOf, nounOf } from "./own_propose.js";
import { fold, spelled } from "./own_intents.js";
import { waitsOn } from "./own_asks.js";
import { fitsWords, ruleOf, showsOf, softSays, softShows } from "./shows.js";

export const SHOWN = 3;
/** Whole software they could try: one the composer is sure of, or, where the words ask for software, the nearest that is of a thing it knows.
 *  A word it has only guessed at ("my buddy Dave", "a legal pad") makes no board. */
function boardFor(words, { software, sold }, how) {
  const made = compose(words, how), spec = made?.sure >= UNSURE ? made : software ? softwareFor(words, how) : null;
  // which of something goes on which machine, where the something is only guessed at, is their jobs
  if (spec?.sort === "OTHER" && spec.sure < UNSURE && !sold && (spec.has.place || spec.has.lane)) return compose(words, { ...how, answers: { about: "job" } });
  if (!spec || spec.name === "Something new" || spec.sure < (spec.sort === "OTHER" ? (sold ? SURELY : UNSURE) : sold ? UNSURE : 0.45)) return null;
  return softSays(spec) ? spec : null;
}
const SURELY = 0.6;
/** What a list is of, as its own sentence says it: "customers", "invoices", "items". */
const OF = /\b(supplier bill line|customer|item|invoice|supplier|price|order|quote|material|product|job)s?\b/i;
const countedAs = (own, shows) => (own.tool && /\bmonth by month\b/.test(shows) ? "month" : OF.exec(shows)?.[1].toLowerCase());
const slug = (s) => fold(s).replace(/[^a-z0-9]+/g, "-");

export function nearestTo(gap, { inputs, asOf, may = true, most = SHOWN } = {}) {
  if (!inputs?.rows?.length || !asOf) return [];
  const words = gap.words, map = mapShape(inputs.setup), kept = namedLists(inputs.own), got = candidatesOf(words, { inputs, asOf, map });
  // what the AI built from the whole sentence comes first (lib/ai_build.js), checked again like any other
  const built = gap.spec ? readOwn({ ...gap.spec, asked: words }, { rows: inputs.rows, map }).own : null;
  const lists = [...(built ? [{ own: built, ai: true }] : []), ...got.lists.filter((x) => !built || !sameList(x.own, built))]
    .map((x) => { const shows = showsOf(x.own, { map, inputs }), rule = ruleOf(x.own, { map, inputs }); return { ...x, shows, fit: x.ai ? 1 : Math.max(...got.asks.map((w) => fitsWords(w, rule))) }; }).filter((x) => x.fit >= 0).sort((a, b) => b.fit - a.fit);
  const spec = may && !got.sure ? boardFor(spelled(words), got, { inputs, map: ontologyOf(inputs), today: asOf }) : null;
  const board = spec ? { key: `s:${slug(spec.name)}`, kind: "software", name: spec.name, shows: softShows(spec), spec } : null;
  const out = [];
  for (const { own, shows, spare } of lists) {
    if (out.length === most) break;
    const on = kept.find((o) => sameList(o, own))?.name ?? null, r = ownResult(own, inputs, asOf), needs = r.needs ?? waitsOn(own, inputs);
    // another list about an item they named, with nobody on it, is no use to anybody
    if (spare && !r.total && !needs) continue;
    out.push({ key: `l:${slug(own.name)}`, kind: "list", name: on ?? own.name, shows, noun: (!map.kinds[own.tool?.of]?.own && countedAs(own, shows)) || nounOf(own, map).replace(/^account$/, "customer"), ...(map.kinds[own.tool?.of]?.own ? { nouns: map.kinds[own.tool.of].plural.toLowerCase() } : {}), total: r.total ?? 0, first: (r.rows ?? []).slice(0, 2).map((x) => x.who), needs, own, on });
  }
  if (board) out.splice(got.software ? 0 : Math.min(out.length, most - 1), 0, board);
  return out.slice(0, most);
}

export function pickOf(gap, key, how) {
  const it = nearestTo(gap, how).find((x) => x.key === key);
  if (!it) return null;
  const { picked: _p, software: _s, ...rest } = gap;
  if (it.kind === "software") return { it, gap: { ...rest, software: { name: it.name } } };
  const { asked: _a, item_named: _i, ...raw } = it.own;
  return { it, gap: { ...rest, picked: { ...raw, ...(raw.item && typeof raw.item === "object" ? { item: raw.item.code } : {}) } } };
}
