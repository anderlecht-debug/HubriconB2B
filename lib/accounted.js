/**
 * Is every word that carries meaning in what the owner asked accounted for by what was built from it? (docs/build/BUILD.md, "Nothing
 * wrong in silence")
 *
 *   leftOut(words, built)     -> ["topcoat", "last year"]: what they said that nothing built says back, in their own words, in order; [] when all
 *                                of it is there
 *   accountOf(words, built)   -> { left, took }: took is their own word for a customer, where they use no other
 *   builtFrom(owns, map)      what lists say of themselves, for `built`; softFrom(spec) the same of whole software
 *        built: { said, about, every }   said: the sentence a list makes of itself (lib/own.js ownSaid) with its columns: its words and its numbers
 *                                both count; about: more words for the same part (its own question in lib/own_intents.js): words only
 *
 * It starts from the built thing and never from the rule that matched, so a rule that caught one word of eight can't pass for an answer.
 * Nothing here knows an ask: a word is one that joins others (JOINS), one that says how the job is done today (NOW), or it must be met: by
 * itself, or by another word for the same thing (ALIKE). A number is met only by that number, a stretch of time only by that stretch,
 * "not" only by something the list is without. A word nobody foresaw is met by nothing, so it is asked about: asking is cheap, and a list
 * the owner didn't mean is not.
 *
 * Pure.
 */
import { counted } from "./figures_said.js";
import { INTENTS, spelled } from "./own_intents.js";
import { ownSaid, toolOf } from "./own.js";
import { stem } from "./trade_words.js";

const words = (s) => s.trim().split(/\s+/);
/** What only joins a sentence, asks for it to be shown, or is polite. */
const JOINS = new Set(words(`a an the this that these those there here and or to of in on at by for from with as into about up? is are was were be been being am do does did has have had having will would could should can may might must
  i me my mine we us our ours you your they them their it its he him his she her who whom whose which what where when how why whether if then so than? also too just only ever still even really actually now? already always please ok okay hey well
  show tell give get gets got getting let lets want wants wanted need needs like know knows knowing see sees seeing look looks looking find finds finding figure list lists all any anyone anybody everyone everybody someone something anything each? every?
  one ones who's what's that's i'm i've i'd i'll we're we've it's they're they've he's she's let's there's go goes going went come comes came put puts take takes make makes made keep keeps kept way ways lot lots bit kind of
  me them those some sort such own single right things thing stuff time times say says said think thinks guess maybe
  whos whats hows how'd whose's again much many while bit lately everything anything whatever both sure swear whole all's gotta wanna gonna back out off once's oh yeah no-one stuff's instead somewhere yet now`).filter((w) => !w.endsWith("?")));
/** How the job is done today, which is what they want to stop doing and not a thing to be shown. */
const NOW = new Set(words(`hand hands spreadsheet spreadsheets excel sheet notebook whiteboard clipboard binder paper papers memory head phone floor walk walks check checks checking go through track tracking chase chases chasing call calls
  calling follow follows remember forget forgot forgets lose loses losing? nobody manually myself headache biggest? worry worried idea help hard easy trouble quickly before? late? today morning mornings clue idea notice write writes writing wrote written typed type retype mess nightmare forever erasing log logs keep keeps`).filter((w) => !w.endsWith("?")));

/** Words for one thing. A word is met by a built thing that says any other of its line. */
const ALIKE = [
  "customer account client buyer people regular", "supplier vendor distributor", "item product part sku", "material", "buy bought buying order ordered ordering purchase purchased", "sell sold selling sale revenue bring brought move moved moving sit sitting",
  "spend spent spending money buy buys buying bought order orders ordering ordered", "pay paid paying payment owed unpaid due", "owe owed owing unpaid outstanding open receivable collect due money", "invoice bill", "late overdue past behind due slow slowest slower longest usual",
  "rise rose raise raised raising up increase increased higher hike climb jump jumped sneak snuck creep crept grow growing grew above", "drop dropped dropping fall fell fallen down less fewer smaller shrink shrinking under decline",
  "stop stopped stopping quit quiet silent cold gone lapse lapsed drift drifted lost leave leaving left usual no none never over", "usual usually normal normally used bought ordered", "price prices priced pricing charge charged", "cost costs", "margin profit markup less",
  "short low stock shelf hand inventory run running out", "top big bigger biggest best largest most", "wrong mistake typo slip far off", "twice double doubled duplicate once", "new newer newest opened first", "quote quoted bid estimate", "win won winning became", "sent send gave give",
  "arrive arrived arriving deliver delivered delivery deliveries receive received lead come came show showed here", "more over past above beyond greater than longer", "less under below within inside fewer than", "again another second", "each per every by", "month monthly",
  "less least worst slow slowest", "never not no none without", "average usual", "agreed contract special custom",
].map((l) => new Set(l.split(" ").flatMap((w) => [w, stem(w)])));

const NOT = /^(?:not|no|never|none|nothing|without|nobody|\w+n't|cannot)$/;
/** What a list says when it is about something missing, late or over. */
const WITHOUT = /\b(?:not|no|none|never|nothing|without|silent|quiet|unpaid|open|past|out|hasn't|haven't|isn't|\w+n't|since)\b/i;
const BUT = new Set(["but", "except", "excluding", "besides", "unless", "until", "versus", "vs", "against", "compared", "before", "after", "since", "during", "between"]);
/** What a customer does, after the word for one. */
const DOES = /^(?:go|goes|going|went|gone|stop|stops|stopped|quit|quits|buy|buys|order|orders|ordered|pay|pays|haven't|havent|hasn't|hasnt|don't|who|that|owe|owes|are|is|have|slow|drop|start)$/;
/** Beside these, "up" and "down" are only part of the verb. */
const PARTICLE = /^(?:pay|pays|paid|paying|write|writes|written|writing|end|ends|show|shows|showed|follow|follows|find|get|gets|sign|signs|turn|turned|turns|set|line|pick|picks|give|gives|back|pile|piles|end|add|adds|added)$/;
/** "but" is met where the list itself holds one thing against another. */
const SETS_APART = /\b(?:no|not|but|without|never|none|than|against|beside|before|hasn't|haven't)\b/i;
const UNIT = { day: 1, week: 7, month: 30, quarter: 90, year: 365 };
const MONTHS = /^(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)$/;
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/** Every number a sentence holds, in days where it is a stretch of time. */
function numbersIn(s) {
  const out = new Set();
  for (const [, n, k, unit] of counted(s).matchAll(/(?<![\dp])(\d+(?:p\d+)?)(?: ?(k|grand|thousand))?(?: (day|week|month|quarter|year)s?\b)?/g)) { const v = Number(n.replace("p", ".")) * (k ? 1000 : 1); out.add(v); if (unit) out.add(Math.round(v * UNIT[unit])); }
  return out;
}
const bare = (t) => t.toLowerCase().replace(/^[^\p{L}\p{N}$]+|[^\p{L}\p{N}%]+$/gu, "").replace(/'s$/, "");

/** A joining word with one letter left out or two swapped: "evry", "wich". */
const typo = (w) => w.length > 3 && [...JOINS, "every", "each"].some((j) => (j.length === w.length + 1 && [...j].some((_, i) => j.slice(0, i) + j.slice(i + 1) === w)) || (j.length === w.length && [...j].some((_, i) => i && j.slice(0, i - 1) + j[i] + j[i - 1] + j.slice(i + 1) === w)));

const ONE = Object.fromEntries("one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ").map((w, i) => [w, i + 1]));
const TEN = Object.fromEntries("twenty thirty forty fifty sixty seventy eighty ninety".split(" ").map((w, i) => [w, (i + 2) * 10])), SCALE = { hundred: 100, thousand: 1000 };
/** A number said in several words is one: "two thousand five hundred" is 2500, held over all its words. */
function joined(toks) {
  const out = [];
  for (let n = 0; n < toks.length; n++) {
    let total = 0, cur = 0, last = null, to = -1;
    for (let j = n; j < toks.length; j++) {
      const parts = toks[j].w.split("-"), and = parts[0] === "and" && to >= 0 && last in SCALE && (toks[j + 1]?.w.split("-")[0] in ONE || toks[j + 1]?.w.split("-")[0] in TEN);
      if (and) continue;
      if (!parts.every((p) => p in ONE || p in TEN || p in SCALE) || (j > n && /[.?!;:,]$/.test(toks[j - 1].typed)) || (parts[0] in ONE && last in ONE) || (parts[0] in TEN && last && !(last in SCALE))) break;
      for (const p of parts) { if (p === "hundred") cur = (cur || 1) * 100; else if (p === "thousand") { total += (cur || 1) * 1000; cur = 0; } else cur += ONE[p] ?? TEN[p]; last = p; }
      to = j;
    }
    if (to > n) { out.push({ ...toks[n], to: toks[to].i, typed: toks[to].typed, w: String(total + cur) }); n = to; } else out.push(toks[n]);
  }
  return out;
}

/** The words of an ask, one by one: { i, w } as typed, and what it is; to: the last word of one held over several. */
function tokensOf(said) {
  const raw = String(said ?? "").replace(/[’]/g, "'").trim().split(/\s+/).filter(Boolean), put = spelled(raw.join(" ")).split(/\s+/), same = put.length === raw.length;
  return joined(raw.map((typed, i) => ({ i, typed, w: bare(same ? put[i] : typed) })).filter((t) => t.w));
}

/**
 * The ask without the story around it: a clause about the owner's own day ("I walk the floor to find out", "nobody writes it down") asks for
 * nothing and narrows nothing. One that holds a number, a name, or a word that sets some apart is never taken for story, nor is the only clause.
 */
const TELLS = /^(?:(?:and|but|so|because|cause|since|by|the|time|when|until|till|while|then|or|where|that's|its|it's) )*(?:i|i'm|im|i've|i'll|i'd|we|we're|we've|nobody|no one|somebody|someone|everybody|everyone|he|she|he's|she's|it|they|takes|by hand)\b/;
const ASKS = /\b(?:want|wants|need|needs|show|tell|which|who|whose|how (?:many|much|long)|only (?!hear|find|see|notice|catch|know|learn|get|saw|found|caught|knew|got)|except|unless|not the|leave|skip|wish|like to|know (?:when|if|what))\b/;
function asked(toks) {
  const parts = [[]];
  for (const [i, t] of toks.entries()) {
    const prev = toks[i - 1], cut = prev && (/[.?!;:,]$/.test(prev.typed) || /^(?:until|till)$/.test(t.w) || (/^(?:and|but|so|because|until|till|while)$/.test(t.w) && /^(?:i|we|nobody|somebody|everybody|they|he|she|it|its|it's|i'm|we're|takes)$/.test(toks[i + 1]?.w ?? "")) || (t.w === "by" && toks[i + 1]?.w === "the" && toks[i + 2]?.w === "time"));
    if (cut) parts.push([]);
    parts.at(-1).push(t);
  }
  const story = parts.map((p, i) => { const s = p.map((t) => t.w).join(" "); return TELLS.test(s) && !ASKS.test(s) && !/\d/.test(counted(s)) && !p.some((t, j) => (i || j) && /^[A-Z][a-z]/.test(t.typed) && j && t.w !== "i"); });
  // "I never notice until the rep mentions it": how they find out now
  for (let i = 1; i < parts.length; i++) if (/^(?:until|till)$/.test(parts[i][0]?.w ?? "") && /^(?:i|we|nobody)$/.test(parts[i - 1][0]?.w ?? "") && !parts[i].some((t) => /\d/.test(counted(t.w)) || /^[A-Z]/.test(t.typed))) story[i] = true;
  // what happened once, told before a question about the same thing: "Norden put fasteners up again. Which suppliers went up?" The name must be who
  // did it, the two must share a word, and a question that points back ("their prices") is about the one named
  const end = (p) => p.at(-1)?.typed ?? "", q = parts.findIndex((p) => /\?$/.test(end(p))), first = q < 0 ? -1 : parts.slice(0, q).findLastIndex((p) => /[.!]$/.test(end(p))), about = first < 0 ? [] : parts.slice(first + 1).flat().map((t) => t.w);
  if (about.length && !about.some((w) => /^(?:they|them|their|theirs|it|its|he|she|his|her|those|these|that|this)$/.test(w))) for (let i = 0; i <= first; i++) {
    const p = parts[i], s = p.map((t) => t.w).join(" ");
    if (p.length > 2 && !ASKS.test(s) && !/\bonly\b/.test(s) && !/\d/.test(counted(s)) && !p.some((t, j) => NOT.test(t.w) || BUT.has(t.w) || (j && /^[A-Z][a-z]/.test(t.typed) && t.w !== "i")) && p.some((t, j) => j && !JOINS.has(t.w) && about.includes(t.w))) story[i] = true;
  }
  return story.every(Boolean) ? toks : parts.filter((_, i) => !story[i]).flat();
}

export function accountOf(said, { said: text = "", about = "", every = null, lists = 1, whose = false } = {}) {
  const toks = asked(tokensOf(said)), all = `${text} ${about}`.toLowerCase().replace(/[’]/g, "'"), has = new Set((all.match(/[\p{L}\p{N}']+/gu) ?? []).flatMap((w) => [w, stem(w), w.replace(/'s$/, "")])), numbers = numbersIn(text), missing = new Set();
  const met = (w) => has.has(w) || (/^re-?[a-z]{4}/.test(w) && met(w.replace(/^re-?/, ""))) || has.has(stem(w)) || (w.includes("-") && w.split("-").every((x) => !x || has.has(x) || has.has(stem(x)) || JOINS.has(x))) || ALIKE.some((c) => (c.has(w) || c.has(stem(w))) && [...c].some((x) => has.has(x)));
  const unitOf = (w) => Object.keys(UNIT).find((u) => w === u || w === `${u}s`), miss = (...ts) => ts.forEach((t) => { if (t) for (let i = t.i; i <= (t.to ?? t.i); i++) missing.add(i); });
  for (let n = 0; n < toks.length; n++) {
    const t = toks[n], next = toks[n + 1], unit = next && unitOf(next.w);
    // a number, alone or with what it counts: "60 days", "$5,000", "two weeks", "5 grand", "20 percent"
    const figure = /^\$?[\d.,]+(?:k|%|st|nd|rd|th)?$/.test(t.w) ? numbersIn(t.w.replace(/[$%]|(?:st|nd|rd|th)$/g, "")) : /\d/.test(counted(t.w === "one" || t.w === "a" ? "" : t.w)) ? numbersIn(t.w) : t.w === "one" && next && (unit || ALIKE[2].has(stem(next.w)) || ALIKE[4].has(next.w)) ? new Set([1]) : (t.w === "a" || t.w === "an" || t.w === "couple") && unit ? new Set([t.w === "couple" ? 2 : 1]) : null;
    if (figure) {
      const grand = next && /^(?:k|grand|thousand)$/.test(next.w), v = [...figure][0] * (grand ? 1000 : 1), u = unit ?? null, days = u ? Math.round(v * UNIT[u]) : null;
      const way = /^(?:under|below)$/.test(toks[n - 1]?.w ?? "") || (toks[n - 1]?.w === "than" && /^(?:less|fewer)$/.test(toks[n - 2]?.w ?? "")) ? "over" : /^(?:over|above|past)$/.test(toks[n - 1]?.w ?? "") || (toks[n - 1]?.w === "than" && /^(?:more|longer)$/.test(toks[n - 2]?.w ?? "")) ? "under" : null;
      const other = way && new RegExp(`\\b(?:${way === "over" ? "over|above|more than" : "under|below|less than"}) \\$?${String(v).replace(".", "\\.")}\\b`).test(text.replace(/,/g, ""));
      const twice = v === 2 && !u && /\b(?:twice|once|both)\b/i.test(all), ok = !other && (twice || (u ? numbers.has(days) : numbers.has(v))), span = u || grand || (next && /^(?:percent|pct|bucks|dollars)$/.test(next.w)) ? 1 : 0;
      if (!ok) miss(t, span ? next : null);
      n += span; continue;
    }
    // a stretch of the calendar: "last month" is not the last 30 days, so only a list that says it has it
    if (/^(?:this|last|next|past|previous)$/.test(t.w) && next && (/\d/.test(counted(next.w)) || /^(?:couple|few)$/.test(next.w))) { if (t.w === "next" && !/\bnext\b/.test(all)) miss(t); continue; }
    if (/^(?:this|last|next|past|previous|each|every|per|by)$/.test(t.w) && unit) {
      if (!new RegExp(`\\b(?:${t.w}|${/^(?:each|every|per|by)$/.test(t.w) ? "each|every|per|by" : t.w}) ${unit}`).test(all) && !(/^(?:past|last)$/.test(t.w) && toks[n - 1]?.w === "the" && numbers.has(UNIT[unit])) && !(unit === "day" && every === "day" && /^(?:each|every)$/.test(t.w))) miss(t, next);
      n++; continue;
    }
    const weekday = DAYS.indexOf(t.w.replace(/s$/, ""));
    if (weekday >= 0) { if (![weekday + 1, "day"].includes(every) && !(every ?? []).includes?.(weekday + 1) && !(every ?? []).includes?.("day")) miss(t); continue; }
    if (MONTHS.test(t.w) && (t.w !== "may" || /^[^\p{L}]*M/u.test(t.typed) || /^(?:in|since|from|of|this|last|until|before|after)$/.test(toks[n - 1]?.w ?? ""))) { if (!has.has(t.w)) miss(t); continue; }
    if (/^(?:up|down)$/.test(t.w) && PARTICLE.test(toks[n - 1]?.w ?? "")) continue;
    if (t.w === "no" && toks[n - 1]?.w === "sure") continue;
    // "over the last month" is a stretch of time, not more than something
    if (t.w === "over" && /^(?:the|this|last|past|these)$/.test(next?.w ?? "")) continue;
    if (NOT.test(t.w)) { if (!WITHOUT.test(all) && !NOW.has(t.w)) miss(t); continue; }
    if (BUT.has(t.w)) { if (!SETS_APART.test(all) && !/^(?:since|but)$/.test(t.w) && !(t.w === "before" && /\babout to\b/i.test(all))) miss(t); continue; }
    // what a supplier charges is what it costs
    if (/^prices?$/.test(t.w) && has.has("cost") && /\b(?:supplier|vendor)s?\b/i.test(said)) continue;
    // what they say did not happen carries meaning, however plain the verb: "never came back"
    if (NOT.test(toks[n - 1]?.w ?? "") && /^(?:come|comes|came|go|goes|went|get|gets|got|take|took|make|makes|made|put|keep|kept)$/.test(t.w)) { const back = next?.w === "back"; if (back ? !/\b(?:back|again)\b/i.test(text) : !met(t.w)) miss(toks[n - 1], t, back ? next : null); continue; }
    if (t.w === "time" && /^(?:every|each|single)$/.test(toks[n - 1]?.w ?? "") && !/\bevery time\b/i.test(all)) { miss(toks[n - 1], t); continue; }
    if (JOINS.has(t.w) || NOW.has(t.w) || typo(t.w)) continue;
    if (/^(?:each|every|per)$/.test(t.w)) continue;
    if (unitOf(t.w) ? has.has(t.w) || has.has(stem(t.w)) : met(t.w)) continue;
    miss(t);
  }
  // their own word for a customer ("restaurants go quiet"), where they use no other: taken as every customer, and said (`took`)
  const took = [];
  if (whose && !toks.some((t) => ALIKE[0].has(stem(t.w)) || ALIKE[0].has(t.w))) {
    const one = toks.filter((t, i) => missing.has(t.i) && /[a-z]{3}/.test(t.w) && (/s$/.test(t.w) || toks[i - 1]?.w === "a") && !missing.has(toks[i - 1]?.i) && toks[i + 1] && !missing.has(toks[i + 1].i) && DOES.test(toks[i + 1].w));
    if (one.length === 1) { missing.delete(one[0].i); took.push(one[0].w); }
  }
  // two lists from one "who ... and ...": each does its half, and neither does both
  if (lists > 1 && !missing.size) { const at = toks.findIndex((t, i) => i && t.w === "and" && !/^(?:who|whom|which|what|when|where|also|i|we|tell|show|give|how)$/.test(toks[i + 1]?.w ?? "")), later = toks.findIndex((t, i) => i && /^(?:who|which|what|when|how|also)$/.test(t.w)); if (at > 0 && later < 0) toks.slice(at + 1).forEach((t) => missing.add(t.i)); }
  // said back as it was typed: the words beside each other as one part, with the words that lead into it ("only the ones over five grand")
  const raw = String(said).trim().split(/\s+/), low = raw.map(bare), out = [], ends = (i) => /[.?!,;:]$/.test(raw[i] ?? "");
  for (const i of [...missing].sort((a, b) => a - b)) { const last = out.at(-1); if (last && i - last.to <= 2 && !ends(last.to) && !(i - last.to === 2 && ends(i - 1))) last.to = i; else out.push({ from: i, to: i }); }
  for (const [k, p] of out.entries()) {
    const stop = k ? out[k - 1].to + 1 : 0;
    while (p.from > stop && !ends(p.from - 1) && (LEADS.has(low[p.from - 1]))) p.from--;
    while (p.from < p.to && TRIMS.has(low[p.from]) && !missing.has(p.from)) p.from++;
  }
  return { left: out.map(({ from, to }) => raw.slice(from, to + 1).join(" ").replace(/^["'(]+|[.,;:?!"')]+$/g, "")), ...(took.length ? { took } : {}) };
}
export const leftOut = (said, built) => accountOf(said, built).left;
/** Words that lead into a part, said with it, and those that start no part of their own. */
const LEADS = new Set(words("every a an the of in on at for from with to only ones one who that which are is still over under above below more less than at least since before after until except like my our their buy bought by"));
const TRIMS = new Set(words("a an the of to that which and also my our buy bought is are"));

/** The tables that hold what was sold. */
const SOLD = new Set(["invoice_lines", "orders"]);
const spoken = (s) => String(s).replace(/_/g, " ");
/** What a list does, as a sentence with no day before it: "customers with invoices past their due day, the most owed first". */
export const doesSaid = (own, map) => ownSaid(own, map).replace(/^[^:]{3,40}: /, "").replace(/\.$/, "");
/** What these lists say of themselves, together: two asks in one sentence are each met by their own. */
export function builtFrom(owns, map, inputs = null) {
  const said = [], about = [];
  for (const o of owns) {
    const tool = toolOf(o, inputs), rows = tool?.blocks?.find((b) => b.block === "table"), of = tool?.of && map.kinds?.[tool.of];
    said.push(o.name, ownSaid(o, map), ...(o.accounts ?? []));
    about.push(...(of ? [of.name, of.plural ?? ""] : []), ...(rows?.show ?? []).map(spoken), ...(o.query?.fields ?? []).map(spoken), ...(o.query ? [SOLD.has(o.query.table) ? "sold" : "", o.query.measures?.some((m) => /_usd$/.test(m.field ?? "")) ? "money" : ""] : []), ...(tool?.where ?? []).map((w) => spoken(w.property)));
    const part = INTENTS.flatMap((i) => [i, i.maker, i.top, i.item].filter(Boolean)).filter((i) => (o.recipe && i.list?.recipe === o.recipe) || (o.reading && i.list?.reading === o.reading) || (o.measure && i.list?.measure === o.measure));
    about.push(...part.flatMap((i) => [i.list.name, i.asked]));
  }
  return { said: said.join(". "), about: about.join(". "), every: owns.map((o) => o.every ?? "day"), lists: owns.length, whose: /\b(?:customer|account)s?\b/i.test(said.join(" ")) };
}
/** What whole software says of itself (lib/compose.js): the things it keeps, every part of each, its steps, its screens and what it raises. */
export function softFrom(spec) {
  const kinds = spec.kinds.flatMap((k) => [k.def.name, k.def.plural ?? "", k.def.means ?? "", ...Object.entries(k.def.properties).flatMap(([id, p]) => [spoken(id), p.means ?? "", p.unit ?? "", ...(p.choices ?? [])]), ...(k.def.links ?? []).flatMap((l) => [l.says, l.back ?? "", spoken(l.to)])]);
  return { said: [spec.name, spec.one, spec.many, ...kinds, ...spec.screens.flatMap((s) => [s.name, s.draws]), ...spec.needs.map((n) => n.name)].join(". "), about: [...spec.asks.filter((a) => a.id !== "about").flatMap((a) => [a.ask, ...(a.choices ?? []).map((c) => c.name ?? "")])].join(". "), every: ["day"], lists: 1 };
}
/** What of the words a piece of software was asked for in is not in it: the composer's own misses where these are all met. */
export function softLeft(said, spec) { if (!spec?.kinds) return []; const { left } = accountOf(said, softFrom(spec)); return left.length ? left : spec.missed ?? []; }
