/**
 * What an owner says about the things only their business has (docs/build/FDE.md, "The ear"): "which presses are down",
 * "molds that haven't been cleaned since September". The ear (lib/ear.js) was taught the kinds every business shares:
 * customers, items, invoices. No lesson can teach it a machine or a mold, because each business names its own kinds
 * and what is kept on them (setup.kinds, lib/ontology.js). So those sentences are read here, against that one
 * business's own map: its kinds' names, their properties, units and choices, and what was entered.
 *
 *   ownKindList(words, inputs, filesTo)
 *       -> null                                   no kind of theirs is what the sentence asks about
 *        | { of, none }                           it asks about that kind, and nothing kept on it answers (none says why)
 *        | { of, raw, why, sure }                 the list, as lib/own.js readOwn takes it: always a tool of its own
 *   filesTo: the files' last day, which days are counted from only where the server gave no real one (inputs.today,
 *   lib/local_time.js withDay): what an owner enters by hand goes out of date on the calendar, not by the last invoice
 *   notOnMap(words, map) -> "machine" | null      the thing a sentence asks which of, where the map has no such kind
 *
 * A wrong list costs more than none, so a sentence is refused where it asks for something other than a list (a cost, a
 * cause, a thing done), and a list that leaves out any part of what was said is not `sure` (under 0.6): it says so,
 * and the AI builder is asked where it is on. Free, pure: no clock, no storage, no AI. Measured by scripts/trial/own_kinds.mjs.
 */
import { fold } from "./own_intents.js";
import { counted, figuresSaid } from "./figures_said.js";
import { mapShape } from "./ontology.js";
import { propSaid } from "./tool.js";

/** A word cut to what its forms share: serviced, servicing and service are one, calibration and calibrated too. */
export function root(w) {
  let r = w.replace(/'s$|'$/, "");
  if (r.length > 4) r = r.replace(/ies$/, "y").replace(/(?<=x|ch|sh|ss)es$/, "").replace(/(?<![su])s$/, "");
  else if (r.length === 4) r = r.replace(/(?<![sui])s$/, "");
  const cut = r.replace(/(?:ations?|ating|ated|ate)$/, "at");
  if (cut !== r && cut.length > 4) return SAME[cut] ?? cut;
  if (r.length > 5) r = r.replace(/(?<=[a-z]{3})(?:ing|ed|ion)$/, "").replace(/([bdgmnprt])\1$/, "$1");
  r = r.replace(/(?<=[a-z]{3})e$/, "");
  return SAME[r] ?? r;
}
/** Words shops use for one another when they say what is kept on a thing. Each is a root; the first in a line stands for the rest. */
const SAME = Object.create(null);
for (const line of [
  "expir expirat laps renew renewal expiry", "servic maintenanc maintain pm tuneup overhaul", "calibrat cal calib", "clean wash saniti", "inspect inspected checkup",
  "operat operator runner", "weigh weight", "certif certificat certified cert", "licens licenc", "locat location stored whereabout",
  "mil mileag", "gaug gag", "use used using usage", "sent send", "built build", "bought buy purchas", "ship shipped", "hung hang", "temp temperatur degree fahrenheit", "lent loan lend borrow loaned", "held promis reserv spoken claim hold", "auto automatic automatically automatical", "moistur moist", "capacit capacity", "sharp sharpen sharpened", "rebuild rebuilt", "replac swap", "own owner", "wear worn",
]) { const [to, ...rest] = line.split(" "); for (const w of rest) SAME[w] = to; }

const PHRASES = [
  [/\b(?:best|sell|use) by\b/g, "bestby"], [/\b(?:coming )?up for (?:renewal|(?=recert|inspect|servic|calibrat|review))/g, "due "],
  [/\b(?:about|going) to (?:run out|expire|lapse|come due)\b/g, "expiring"], [/\b(?:runs?|running) out(?: of (?:date|time))?\b/g, "expiring"], [/\bran out(?: of (?:date|time))?\b/g, "expired"],
  [/\bout of (?:date|cal(?:ibration)?)\b/g, (x) => (x.includes("cal") ? "calibration expired" : "expired")], [/\bno longer (?:good|valid)\b/g, "expired"],
  [/\b(?:past|over) due\b/g, "overdue"], [/\b(?:nobody|no one|no body|not anyone|not anybody)(?:'s| has)?\b/g, "nobody"], [/\bnobody (?:ever |really |even )*(?:knows?|remembers?|notic\w+|tells?|told|looks?|checks?|writes?|bothers?|keeps?|says?|catch\w*|caught|seems?|here|thought|wants?)\b/g, ""],
  // "aren't rented to anyone", "not out with a customer": nobody has it
  [/\b(?:\w+n't|not)((?: (?!and\b|but\b|that\b)\w+){1,5}) (?:anybody|anyone|a customer|any customer)\b/g, " nobody$1"], [/\bnon (?=\w)/g, "not "], [/\b(?:haven't|hasn't) (?:\w+ )?(?:heard(?: back)?|(?:got|had|gotten) (?:an answer|a reply|word|anything)(?: back)?)\b/g, "waiting"], [/\bup to date\b/g, "uptodate"], [/\bat least\b/g, "atleast"], [/\bat most\b/g, "atmost"],
];
const NOT = /\b(?:nobody|not|no|never|without|none|\w+n't|cannot|missing|lacks?|lacking|nothing)\b/;
/** Said in a sentence and asked of nobody: frames, fillers, and the words the conditions below are made of. */
const PLAIN = new Set(("a an the i i'm i'd i've me my we we're we've our us you your it its it's they they're them their this that that's these those there there's here who which what what's whats when where how is are was were be been being am do does did "
  + "have has had haven't hasn't hadn't don't doesn't didn't isn't aren't wasn't weren't won't can't can could will would should may might must need needs want wants like let know tell show see give list find pull get got getting keep keeps check look looking up "
  + "of on in at to for from by with without and or but so if as than then before after since until till within inside over under more less fewer above below past next last coming due overdue late soon now right today currently still yet already ever never not no none any all every each "
  + "some one ones thing things time times day days week weeks month months quarter quarters year years anything everything something go goes going gone come comes run runs running out expiring expired left remaining only just even also again back down "
  + "own ours nobody please hubris every single whole full half most least biggest largest smallest highest lowest oldest newest longest shortest closest nearest first second big small old new high low long short many much lot lots few couple both either "
  + "atleast atmost uptodate up about around roughly nearly almost says say said ago away ahead between greater missing").split(" "));
/** What a sentence says of the owner's trouble, not of the thing: it asks for nothing more to be kept. */
const TROUBLE = new Set("half always keep finding find out surprise bite burn hate remember nobody forget tired sick guess lose track head door customer auditor inspector shop floor guy crew mid job".split(" ").map(root));
/** Kinds every business has. A sentence that asks which of these asks for them, whatever own kind it names after. */
const SHARED_NOUNS = /^(?:customers?|accounts?|clients?|buyers?|suppliers?|vendors?|invoices?|bills?|orders?|quotes?|estimates?|jobs?|items?|products?|parts?|prices?|people|employees|materials?)$/;
/** What asks for a number, a cause or an opinion. No list of things answers it. */
const OTHER = [
  /\bwhy\b/, /\bhow (?:much|long|do|does|did|can|could|should|would|often|come|far|fast|to)\b/, /\bwhat (?:does|do|should|would|will|can|could|did|is|are|was)(?: (?:it|i|we|they|you|the|a|an|my|our|each|every)\b(?! \w+ (?:that|which|with|due)\b)).*\b(?:cost|charge|do|pay|spend|make|mean|take|worth|price|happen\w*|causing|wrong)\b/,
  /\bwhat (?:are|am|is) (?:we|i|it) (?:spending|paying|charging|making|losing|costing|doing)\b/, /\bshould (?:i|we)\b(?! have (?:\w+ed|sent|done)\b)/, /\bwhat (?:does|do|did|would|will)\b.*\b(?:go for|want|charging|asking)\b/, /\bwho (?:broke|did|told|said|was)\b/, /^who\b/, /^did\b(?! (?:any|one|some))/, /\bwhat(?:'s| is) (?!coming|running|expiring|sitting|missing)\w+ing\b/, /\b(?:average|total|percentage|percent of|forecast|predict|compare|versus|vs)\b/,
];
const MONEY = /\b(?:costs?|costing|price[sd]?|pricing|charg(?:e|ed|ing)|spen[dt]|spending|owes?|paid|margins?|profit\w*|revenue|dollars?|money|invoic\w+|quot(?:e|ed|ing)|sales|sold|sell)\b/;
/** A thing to be done, said as an order. "Show me", "remind me when" and "build a list of" ask for a list. */
const DO = /^(?:(?:please |can you |could you )?let (?!me|us\b)(?:\w+ ){1,5}know\b)|^(?:please |hubris |hey |ok |and |then |also |now |can you |could you |will you |would you |i (?:need|want) you to |i'd like you to |go ahead and |just )*(tell (?!me|us|hubris)\w+|ask|remind (?!me|us)\w+|get (?!me|us)\w+ to|email|e-mail|send|resend|text|call|phone|put|move|assign|schedule|book|order|reorder|buy|build|make|write|draft|print|fix|repair|add|change|update|set|mark|take|cancel|delete|remove|clean|ship|post|create|design|plan|route|log|enter|renew|sell|swap|calculate|figure|explain|help|design|quote|invoice|charge|reschedule|sign|pay|file|upload|scan|label|turn|stop|start)\b(?! (?:me )?(?:a |the |up a )?(?:list|report|sheet|rundown)\b)/;
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = `(${MONTHS.join("|")}|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)`;
const monthNo = (w) => MONTHS.findIndex((m) => m.startsWith(w.slice(0, 3)));
/** The last month of each season, so "since summer" is before autumn. */
const SEASON = { winter: 1, spring: 4, summer: 7, fall: 10, autumn: 10 };
const UNIT = { __proto__: null, day: 1, week: 7, month: 30, quarter: 90, year: 365 };
const pad = (n) => String(n).padStart(2, "0");
const firstOf = (y, m) => `${m > 11 ? y + 1 : m < 0 ? y - 1 : y}-${pad(((m + 12) % 12) + 1)}-01`;
const num = (s) => Number(String(s).replace("p", "."));

export const split = (s) => fold(s).split(/[ /]+/).filter(Boolean);
export const roots = (s) => split(String(s ?? "").replace(/_/g, " ")).map(root);
/** Where a run of words stands in another, or -1. */
export const at = (all, run) => (run.length ? all.findIndex((_, i) => run.every((w, j) => all[i + j] === w)) : -1);

/** A comparison and what it is about: warmer than, the wettest. dir 1 is more of it, -1 less. */
const MEASURED = Object.assign(Object.create(null), Object.fromEntries([["wet", "moistur", 1], ["wett", "moistur", 1], ["dry", "moistur", -1], ["dri", "moistur", -1], ["hot", "temp", 1], ["hott", "temp", 1], ["warm", "temp", 1], ["cold", "temp", -1], ["cool", "temp", -1], ["heavi", "weigh", 1], ["light", "weigh", -1],
  ["wid", "width diameter", 1], ["narrow", "width diameter", -1], ["tall", "height reach", 1], ["high", "", 1], ["low", "", -1], ["deep", "depth", 1], ["thick", "thickness gaug", 1], ["thinn", "thickness gaug", -1], ["fast", "speed", 1], ["slow", "speed", -1],
  ["bigg", "", 1], ["larg", "", 1], ["small", "", -1], ["long", "length", 1], ["short", "length", -1], ["strong", "strength", 1], ["great", "", 1], ["few", "", -1], ["bett", "", 1]].map(([w, about, dir]) => [w, { about: about.split(" ").filter(Boolean).map(root), dir }])));

/** The sentence, one part a line of thought, each in plain words with its numbers in figures. */
function partsOf(words) {
  let stretch = null;
  words = String(words ?? "").replace(/\b(do|does|did|is|are|was|were|has|have|had|wo|could|should|would)n[’`]?t\b/gi, "$1n't").replace(/\bcant\b/gi, "can't");
  return String(words ?? "").replace(/(\d)[.](?=\d)/g, "$1\u0001").split(/[.?!;:]+|\s+-+\s+|[–—]|,(?!\d{3}\b)/).map((s) => {
    let t = counted(s.replace(/\u0001/g, ".").replace(/(\d+(?:\.\d+)?)\s*k\b/gi, (_, n) => String(Math.round(Number(n) * 1000))).replace(/(\d)\+/g, "$1 or more"));
    t = t.replace(/\b(\d+(?:p\d+)?) (thousand|million)\b/g, (_, n, by) => String(Math.round(num(n) * (by === "million" ? 1e6 : 1e3))));
    for (const [re, to] of PHRASES) t = t.replace(re, to);
    if (/^(?:did|have|has) (?:any|one|some)/.test(t)) t = t.replace(/\bexpiring\b/, "expired");
    // "good for about 4 years. which have plastic older than that"
    if (stretch) t = t.replace(/\bthan that\b/, `than ${stretch}`);
    stretch = /\b\d+(?:p\d+)? (?:day|week|month|year)s?\b/.exec(t)?.[0] ?? stretch;
    return t.replace(/\s+/g, " ").trim();
  }).filter(Boolean);
}

/** The own kind a part names: by its whole name, or by the word it ends on where one kind alone ends on it. */
function kindsNamed(text, map) {
  const said = split(text).map(root), own = Object.entries(map.kinds).filter(([, k]) => k.own), out = [];
  for (const [kind, k] of own) {
    const names = [roots(k.name), roots(k.plural), roots(kind)], last = names[0].at(-1);
    let i = -1, n = 0;
    for (const run of names) { const j = at(said, run); if (j >= 0 && run.length > n) { i = j; n = run.length; } }
    if (i < 0 && names[0].length > 1 && own.filter(([, o]) => roots(o.name).at(-1) === last).length === 1 && !SHARED_NOUNS.test(last)) { i = said.indexOf(last); n = 1; }
    if (i >= 0) out.push({ kind, i, n });
  }
  // "work center" is not also a "center"; one name inside another is the longer one
  return out.filter((a) => !out.some((b) => b !== a && b.n > a.n && a.i >= b.i && a.i < b.i + b.n)).sort((a, b) => a.i - b.i);
}

const ASKS = "(?:which|what|what's|whats|any|all|every|each|my|our|the|those|these|show me|list|no|of)";
/**
 * What a part says of the thing one link away: "trucks whose driver has a licence expiring soon" is trucks, by what is
 * kept on their drivers. { head, tail, link, kind } or null: the words about the subject, and those about the other.
 */
function clauseOf(t, kind, map, rows) {
  const w = split(t), rs = w.map(root), wordsOf = (k) => new Set(Object.keys(k.fields).filter((p) => p !== k.keyProp).flatMap(roots).filter((r) => !WEAK.has(r)));
  for (const l of map.linksOf(kind)) {
    const def = map.links[l.link], by = def.from === kind ? l.link.slice(kind.length + 2) : null, other = map.kinds[l.to];
    if (!def.own || !other.own || l.to === kind) continue;
    for (const run of [roots(other.name), roots(other.plural), ...(by ? [roots(by)] : [])]) {
      const i = at(rs, run), next = w[i + run.length] ?? "", before = w.slice(0, Math.max(i, 0)).join(" ");
      if (i < 1) continue;
      const m = /\b(?:whose|where (?:the|their|its)|(with|have|has|got|by) (?:an?|the|any))$/.exec(before);
      // "trucks with expired driver licenses": a word kept on the driver and not on the truck follows it
      const noun = kindsNamed(t, map).find((k) => k.kind === kind);
      if ((!m || m[1]) && noun && noun.i < i && wordsOf(other).has(root(next)) && !wordsOf(map.kinds[kind]).has(root(next))) return { head: w.slice(0, noun.i + noun.n).join(" "), tail: [...w.slice(noun.i + noun.n, i), ...w.slice(i + run.length)].join(" "), link: l.link, kind: l.to };
      if (!m || (m[1] && !/^(?:who|who's|whose|that|that's|thats|with|without)$/.test(next))) continue;
      const tail = w.slice(i + run.length).join(" ");
      // "whose driver is Rolf Tansey" names the one kept on the truck itself
      if (by && rows.some((r) => r[by] && at(split(tail).map(root), split(r[by]).map(root)) >= 0)) continue;
      return { head: before.slice(0, m.index).trim(), tail, link: l.link, kind: l.to };
    }
  }
  return null;
}

/** The kind a sentence asks for: the one asked "which" of, else the first named. */
function subjectOf(parts, map) {
  const named = parts.map((t) => ({ t, kinds: kindsNamed(t, map) }));
  for (const { t, kinds } of named) {
    const w = split(t);
    // "which customers have molds with us": the customers are asked for
    const asked = /\b(?:which|what|whats|how many)(?: of (?:my|our|the))?((?: [\w'/]+){1,4})/.exec(t);
    const next = asked?.[1].trim().split(" ") ?? [];
    if (next.length && !kinds.some((k) => next.some((x) => root(x) === root(w[k.i])))) { const j = next.findIndex((x) => SHARED_NOUNS.test(x)); if (j >= 0 && next.slice(0, j).every((x) => !PLAIN.has(x) || ["of", "my", "our", "the"].includes(x))) return { other: next[j] }; }
    for (const k of kinds) if (new RegExp(`\\b${ASKS}$`).test(w.slice(0, k.i).slice(-3).filter((x) => !/^(?:big|old|new|active|current)$/.test(x)).join(" ")) && /\b(?:which|what|whats|what's|show|list|any|all|every)\b/.test(w.slice(0, k.i).join(" "))) return { kind: k.kind };
  }
  const first = named.flatMap((x) => x.kinds)[0];
  if (first) return { kind: first.kind };
  // "every micrometer we've got": one of the words a gauge can be says which kind is meant, where one kind alone has it
  const own = Object.entries(map.kinds).filter(([, k]) => k.own && k.choices);
  for (const t of parts) {
    const w = split(t), noun = w.findIndex((x, i) => i > 0 && x.length > 4 && new RegExp(`\\b${ASKS}$`).test(w[i - 1]) && !PLAIN.has(x) && !SHARED_NOUNS.test(x));
    const has = noun < 0 ? [] : own.filter(([, k]) => Object.values(k.choices).flat().some((c) => { const run = roots(c); return at(w.map(root), run) === noun; }));
    if (has.length === 1) return { kind: has[0][0] };
  }
  return {};
}

const PAST = new Set("last made built bought done previous latest prior took taken sent lent went came began left".split(" ").map(root));
/** A property named by a thing done ("filled_on", "arrived_on") looks back; one named by a thing hoped for looks ahead. */
const isPast = (w) => PAST.has(root(w)) || (/[a-z]{2}ed$/.test(w) && !/^(?:need|expect|requir|promis|schedul|plann|target)ed$/.test(w));
const AHEAD = new Set("next due expir bestby until deadlin by valid good through upcoming end".split(" "));
/** What a property means looks ahead where it tells of a day to come: "the day it goes in", "the day we said it would ship". */
const TO_COME = /\b(?:goes|will|would|supposed|should|comes|enough)\b/;
/** A unit as people say it: "in" is inches, "F" degrees. */
const UNITS_SAID = { __proto__: null, in: "inch", ft: "feet", f: "degree", c: "degree", "°f": "degree", "°c": "degree", lb: "pound", lbs: "pound", kg: "kilo", "%": "percent", hr: "hour", hrs: "hour", h: "hour", gal: "gallon", "sq ft": "square feet", mi: "mile", yd: "yard", min: "minute", oz: "ounce", t: "ton" };
const unitRoots = (unit) => { const u = String(unit ?? "").trim().toLowerCase(); return [...roots(u), ...roots(UNITS_SAID[u] ?? "")].filter((w) => w !== "in"); };
/** Each property of a kind with the words that point to it: its name counts most, then its unit, then what it means. */
function propsOf(def) {
  const own = new Set([...roots(def.name), ...roots(def.plural)]);
  const clean = (list) => [...new Set(list)].filter((w) => !own.has(w) && w.length > 1);
  const props = Object.entries(def.fields).map(([p, f]) => {
    const [type, unit, means] = [f.type, f.unit, f.means];
    let named = p.replace(/_/g, " "), meant = fold(means);
    for (const [re, to] of PHRASES) { named = named.replace(re, to); meant = meant.replace(re, to); }
    const n = clean(roots(named)), u = clean(unitRoots(unit)), m = clean(split(meant).filter((w) => !PLAIN.has(w)).map(root));
    const ahead = (list) => list.some((w) => AHEAD.has(root(w)));
    const past = split(named).some(isPast) || (!ahead(split(named)) && split(meant).some(isPast) && !ahead(split(meant)) && !TO_COME.test(meant));
    return { p, type, unit, choices: def.choices?.[p] ?? null, name: n.filter((w) => !WEAK.has(w)), all: n, units: u, means: m, past: type === "date" && past, key: p === def.keyProp };
  });
  const count = (w) => props.filter((x) => x.name.includes(w) || x.units.includes(w)).length || 1;
  return props.map((x) => ({ ...x, score: (said) => x.name.reduce((s, w) => s + (said.has(w) ? 3 / count(w) : 0), 0) + x.units.reduce((s, w) => s + (said.has(w) ? 3 / count(w) : 0), 0) + x.means.reduce((s, w) => s + (said.has(w) && !x.name.includes(w) ? 1 / count(w) : 0), 0) }));
}
/** In a property's name, but never what it is about: "last_cleaned" is about cleaning. */
const WEAK = new Set("last next date day on by is has at ok due the of in no number until left when".split(" "));

/** The property of these types the words point to best: { x, score }, or { tie } where two fit alike. */
function best(props, types, said) {
  const list = props.filter((x) => types.includes(x.type) && !x.key).map((x) => ({ x, score: x.score(said) })).sort((a, b) => b.score - a.score);
  if (!list.length) return {};
  if (list[0].score > 0 && list[0].score > (list[1]?.score ?? 0)) return list[0];
  if (list.length === 1) return list[0];
  return { tie: list.filter((l) => l.score === list[0].score).map((l) => l.x), score: list[0].score };
}

const DUE_WORDS = /\b(?:due|overdue|late|expiring|expired?|expires|coming up|come up|behind|lapsed?|bestby)\b/;
/** The stretch of time a part says, as the ends of a range, or null. kept.past: the property looks back (last_cleaned). */
function timeOf(t, asOf, past) {
  const y = Number(asOf.slice(0, 4)), m = Number(asOf.slice(5, 7)) - 1, no = NOT.test(t);
  const N = "(\\d{1,4}(?:p\\d+)?) (day|week|month|quarter|year)s?", days = (r, i = 1) => Math.round(num(r[i]) * UNIT[r[i + 1]]);
  const lt = (value) => [{ op: "<", value }], le = (value) => [{ op: "<=", value }], ge = (value) => [{ op: ">=", value }], gt = (value) => [{ op: ">", value }];
  let r;
  if (past) {
    if ((r = new RegExp(`\\bsince (?:last |the |back in |early |late |end of )*(?:${MONTH}|(winter|spring|summer|fall|autumn))\\b(?: (\\d{4})\\b)?`).exec(t))) {
      const k = r[1] ? monthNo(r[1]) : SEASON[r[2]], yy = r[3] ? Number(r[3]) : k >= m ? y - 1 : y;
      return no ? lt(firstOf(yy, k + 1)) : ge(firstOf(yy, r[2] ? k - 2 : k));
    }
    if (/\b(?:since|before) (?:the )?(?:last year|new year\w*|start of the year|this year)\b/.test(t)) return no || /\bbefore\b/.test(t) ? lt(/last year/.test(t) && /\bbefore\b/.test(t) ? "start of last year" : "start of this year") : ge("start of this year");
    if ((r = new RegExp(`\\bbefore ${MONTH}\\b(?: (\\d{4})\\b)?`).exec(t))) { const k = monthNo(r[1]); return lt(firstOf(r[2] ? Number(r[2]) : k > m ? y - 1 : y, k)); }
    if ((r = new RegExp(`\\b(?:in|during|back in|from) ${MONTH}\\b(?: (\\d{4})\\b)?`).exec(t))) { const k = monthNo(r[1]), yy = r[2] ? Number(r[2]) : k > m ? y - 1 : y; return no ? lt(firstOf(yy, k)) : [...ge(firstOf(yy, k)), ...lt(firstOf(yy, k + 1))]; }
    if ((r = /\bin (20\d\d)\b/.exec(t)) && !no) return [...ge(`${r[1]}-01-01`), ...lt(`${Number(r[1]) + 1}-01-01`)];
    if ((r = /\b(before|since|after) (20\d\d)\b/.exec(t))) return r[1] === "before" ? lt(`${r[2]}-01-01`) : r[1] === "after" ? ge(`${Number(r[2]) + 1}-01-01`) : no ? lt(`${r[2]}-01-01`) : ge(`${r[2]}-01-01`);
    if ((r = /\b(this|last) (week|month|year)\b/.exec(t))) { if (no) return lt(`start of ${r[1]} ${r[2]}`); return r[1] === "this" ? ge(`start of this ${r[2]}`) : [...ge(`start of last ${r[2]}`), ...le(`end of last ${r[2]}`)]; }
    if ((r = new RegExp(`\\b(?:over|more than|longer than|older than|past|beyond|greater than|atleast|going on) ${N}\\b`).exec(t)) && !/\bpast \d/.test(no ? "" : t)) return lt(`${days(r)} days ago`);
    if ((r = new RegExp(`\\b(?:less than|under|newer than|younger than|fewer than) ${N}\\b`).exec(t))) return gt(`${days(r)} days ago`);
    if ((r = new RegExp(`\\b(?:in|for|within|last|past)(?: the)?(?: last| past)? ${N}\\b`).exec(t))) return no ? lt(`${days(r)} days ago`) : gt(`${days(r)} days ago`);   // the last 30 days are today and the 29 before it
    if ((r = new RegExp(`\\b${N} (?:old|ago|or (?:more|older|longer)|since|without|now)\\b`).exec(t)) || (no && (r = new RegExp(`\\b${N}\\b`).exec(t)))) return lt(`${days(r)} days ago`);
    return null;
  }
  // a day to come: a stretch ahead takes in what is past due already, since that is owed first
  if ((r = new RegExp(`\\b(?:more than|over|atleast|beyond) ${N} (?:left|away|out|to go|from now|ahead|remaining)\\b`).exec(t))) return gt(`in ${days(r)} days`);
  if ((r = new RegExp(`\\b(?:overdue|late|behind|expired|past)(?: \\w+){0,3}? (?:by )?(?:over |more than )?${N}\\b|\\b${N} (?:overdue|late|behind|past)\\b`).exec(t)) && !/\bnext\b/.test(t)) return lt(`${days(r, r[1] ? 1 : 3)} days ago`);
  if ((r = new RegExp(`\\b(?:in|within|inside|next|coming|under|less than|the next|over|another|for)(?: the)?(?: next| coming)?(?: about| of)? ${N}\\b|\\b${N} (?:from now|out|or less|away|left)\\b`).exec(t))) return le(`in ${days(r, r[1] ? 1 : 3)} days`);
  if ((r = /\bby (?:the )?end of (?:the |this )?(week|month|year)\b|\b(?:before) (?:the )?(week|month|year) (?:is out|ends|end)\b/.exec(t))) return le(`end of this ${r[1] ?? r[2]}`);
  if (/\b(?:before|by) (?:the )?(?:new year\w*|year end|year's end|holidays?)\b/.test(t)) return le("end of this year");
  if (/\b(?:before|by) (?:christmas|xmas)\b/.test(t)) return lt(`${asOf.slice(5) > "12-25" ? y + 1 : y}-12-25`);
  if ((r = /\b(this|next|last) (week|month|year)\b/.exec(t))) return r[1] === "this" ? (/\bexpired\b/.test(t) ? [...ge(`start of this ${r[2]}`), ...lt("today")] : le(`end of this ${r[2]}`)) : [...ge(`start of ${r[1]} ${r[2]}`), ...le(`end of ${r[1]} ${r[2]}`)];
  if ((r = new RegExp(`\\b(in|before|by|after|until|during|for|end of)(?: the)?(?: end of)? ${MONTH}\\b(?: (\\d{4})\\b)?`).exec(t))) {
    const k = monthNo(r[2]), yy = r[3] ? Number(r[3]) : k < m ? y + 1 : y;
    if (r[1] === "before" || r[1] === "until") return lt(firstOf(yy, k));
    if (r[1] === "by") return lt(firstOf(yy, k + (/end of/.test(r[0]) ? 1 : 0)));
    return r[1] === "after" ? ge(firstOf(yy, k + 1)) : [...ge(firstOf(yy, k)), ...lt(firstOf(yy, k + 1))];
  }
  if ((r = /\b(before|by|after|in) (20\d\d)\b/.exec(t))) return r[1] === "after" ? ge(`${Number(r[2]) + 1}-01-01`) : r[1] === "in" ? [...ge(`${r[2]}-01-01`), ...lt(`${Number(r[2]) + 1}-01-01`)] : lt(`${r[2]}-01-01`);
  if (/\b(?:uptodate|current|still (?:good|valid)|not (?:expired|overdue|due))\b/.test(t) || /n't (?:expired|overdue)\b/.test(t)) return ge("today");
  if (/\b(?:overdue|late|expired|lapsed|behind|missed|already)\b/.test(t) || /\bpast (?:its|their|the|due|when|bestby|it)\b/.test(t) || /\bshould(?:'ve|(?: i| we)? have) \w+/.test(t) || /\bby now\b/.test(t) || (no && /\bbeen\b/.test(t))) return lt("today");
  if (/\bdue (?:now|today)\b/.test(t)) return le("today");
  if (/\bold enough\b|\bready (?:now|yet|to)\b/.test(t)) return [{ op: "<=", value: "today", ready: true }];
  if (/\btoday\b/.test(t)) return le("today");
  if (/\b(?:tomorrow)\b/.test(t)) return le("in 1 days");
  if (/\b(?:due|soon|expiring|expires?|coming up|come up|coming due|upcoming|about to|needs?)\b/.test(t)) return [{ op: "<=", value: "in 30 days", chosen: true }];
  return null;
}

/** The numbers a part draws a line at: [{ op, value, after }], `after` the words that follow each. A stretch of time is timeOf's. */
function linesOf(t) {
  const out = [], n = "(\\d+(?:p\\d+)?)", tail = "((?: [a-z']+){0,3})";
  const OPS = [["(?:over|more than|above|greater than|bigger than|larger than|higher than|north of|past|heavier than|longer than|exceeding|upwards of)", ">"], ["(?:under|less than|below|fewer than|lower than|smaller than|down to(?: about)?|lighter than|shorter than)", "<"], ["(?:atleast|a minimum of|no less than)", ">="], ["(?:atmost|up to|no more than|a maximum of)", "<="]];
  t = t.replace(/\b([a-z]+)er than (?=\d)/g, (all, w) => (MEASURED[w] ? `${w}er ${MEASURED[w].dir > 0 ? "over" : "under"} ` : all)).replace(/\b(?:gets?|goes|go|reach\w*) (?:above|over|past) (?=\d)/g, "over ")
    .replace(/\b(\d+(?:p\d+)?)((?: [a-z]+){1,2}) (or (?:more|less|fewer|better|higher|lower|over|under|above|below))\b/g, "$1 $3$2");
  const two = new RegExp(`\\bbetween ${n} and ${n}${tail}`).exec(t);
  if (two) return [{ op: ">=", value: num(two[1]), after: two[3] }, { op: "<=", value: num(two[2]), after: two[3] }];
  for (const m of t.matchAll(new RegExp(`(?:\\b(${OPS.map(([re]) => re).join("|")}) (?:an? |about |around |roughly |like )?)?\\b${n}(?: or (more|less|fewer|better|higher|lower|over|under|above|below))?${tail}`, "g"))) {
    const op = m[1] ? OPS.find(([re]) => new RegExp(`^${re}$`).test(m[1]))[1] : m[3] ? (/more|better|higher|over|above/.test(m[3]) ? ">=" : "<=") : "=";
    // "down to less than 10" is under ten, "not over 10" at most
    const before = t.slice(0, m.index).trim();
    out.push({ op: /\bnot$/.test(before) ? { ">": "<=", "<": ">=" }[op] ?? op : op, value: num(m[2]), after: m[4] ?? "", before });
  }
  return out;
}

const DOWN = "down|broken|broke|busted|dead|out of (?:service|order|commission)|not working|under repair|being (?:fixed|repaired)|in the shop", STATES = [
  ["down", DOWN], ["idle", "idle|sitting|parked|unused|available|free|not in use|not being used|open|empty"], ["running", "running|active|up and running|in use|in service|in production|working|busy|on the road|out on"],
  ["hold", "on hold|held|quarantined?|blocked"], ["waiting", "waiting|pending|applied|submitted|in review|undecided"], ["ready", "ready|good to go|passed"], ["failed", "failed|rejected|bad"],
];
const stateOf = (choice) => STATES.find(([, re]) => new RegExp(`^(?:${re})$`).test(fold(choice)))?.[0] ?? null;
const BADLY = /\b(?:bad|broken|failed|fail|failing|faulty|wrong|dead|shot|leaking|busted)\b/, GOOD = /^(?:ok|okay|good|passed|valid|working|pass|fine|current|safe|clear)$/;
/** Is what stands at word i of these said not to be so? "isn't in use", "without a liftgate", "no operator". */
const denied = (w, i) => { const near = w.slice(Math.max(0, i - 4), i); const j = near.findLastIndex((x) => /^(?:not|no|never|without|missing|lacks?|lacking|\w+n't)$/.test(x)); return j >= 0 && !near.slice(j + 1).some((x) => /^(?:and|but|or|that|which)$/.test(x)); };

const LEAST = { smallest: 1, lowest: 1, least: 1, fewest: 1, shortest: 1, oldest: 1, soonest: 1, nearest: 1, closest: 1, lightest: 1, earliest: 1 };
const MOST = { biggest: 1, largest: 1, highest: 1, most: 1, longest: 1, newest: 1, latest: 1, heaviest: 1, greatest: 1 };
const SIZE = /^(?:tonnage|ton|size|capacity|capacit|gallon|length|width|bed|volume|pound|lb|kg|foot|feet|ft|inch|liter|power|horsepower|hp|load|payload|weigh|seat|slot)$/;

/** What one part asks of the kind: { where, order, used, chosen, clash }. */
function asked(t, def, props, rows, asOf, inputs, around = new Set()) {
  const w = split(t), rs = w.map(root), said = new Set(rs), where = [], used = new Set(), out = { where, used, order: null, chosen: false, clash: false };
  const take = (...ws) => ws.forEach((x) => used.add(x));
  const claim = (x) => [...x.all, ...x.units, ...x.means].filter((r) => said.has(r)).forEach((r) => used.add(r));
  const add = (x, cond, words = []) => { where.push(...cond.map(({ chosen, ready: _, ...c }) => { if (chosen) out.chosen = true; return { property: x.p, ...c }; })); claim(x); take(...words); };

  const lines = linesOf(t);
  // one of the words it can be: "down", "in the shop"; another word shops use for the same state counts where none is said
  for (const x of props.filter((p) => p.choices)) {
    const hit = [];
    let skipped = false;
    for (const c of x.choices) {
      const run = split(c), i = Math.max(at(w, run), run.length > 1 || w.includes(`${fold(c)}s`) ? at(rs, run.map(root)) : -1);
      if (i < 0) continue;
      // "should be ready next month" is the day it is ready, not that it is
      const day = props.find((p) => p.type === "date" && !p.past && p.all.includes(root(run[0])));
      // "stopped more than 10 times" is how often, not what it is doing
      if (run.length === 1 && lines.some((l) => l.op !== "=") && props.some((p) => p.type === "number" && p.all.includes(root(run[0])))) { skipped = true; continue; }
      if (day && run.length === 1 && (timeOf(t, asOf, day.past)?.some((c) => !c.ready) || /\b(?:next|first|soonest)\b/.test(t))) { skipped = true; continue; }
      // "nobody running them" is who runs it, not what it is doing
      if (run.length === 1 && (w[i - 1] === "nobody" || /^(?:them|it|these|those)$/.test(w[i + 1] ?? ""))) { skipped = true; continue; }
      const near = [w[i - 1], w[i - 2], w[i + run.length]].filter(Boolean).map(root);
      if (fold(c).length <= 2 && !near.some((r) => x.name.includes(r) || x.means.includes(r))) continue;
      // "has a license" is not a class A one: the letter follows what it is a letter of, or "an"
      if (fold(c) === "a" && w[i - 1] !== "an" && !x.name.includes(rs[i - 1]) && !x.means.includes(rs[i - 1])) continue;
      hit.push({ c, no: denied(w, i), run });
    }
    // "isn't cracked", of one that can be "cracked lining"
    if (!hit.length && !skipped) for (const [i, v] of w.entries()) { const c = v.length > 4 && !PLAIN.has(v) ? x.choices.filter((o) => split(o).length > 1 && split(o).includes(v)) : []; if (c.length === 1) { hit.push({ c: c[0], no: denied(w, i), run: [v] }); break; } }
    if (!hit.length && !skipped) for (const [state, re] of STATES) {
      const c = x.choices.filter((o) => stateOf(o) === state), m = new RegExp(`\\b(?:${re})\\b`).exec(t);
      if (c.length === 1 && m && !/^(?:open|free|up|out on|working|bad|passed|empty)$/.test(m[0])) { hit.push({ c: c[0], no: denied(w, split(t.slice(0, m.index)).length), run: split(m[0]) }); break; }
    }
    if (hit.length === 1) add(x, [{ op: hit[0].no ? "!=" : "=", value: hit[0].c }], hit[0].run.map(root));
    else if (hit.length > 1) {
      // two of its words: "down or in setup" is every one but what is left
      const rest = x.choices.filter((c) => !hit.some((h) => h.c === c));
      const all = hit.flatMap((h) => h.run.map(root));
      if (hit.every((h) => h.no)) add(x, hit.map((h) => ({ op: "!=", value: h.c })), all);
      else if (rest.length <= 3 && !hit.some((h) => h.no)) add(x, rest.map((c) => ({ op: "!=", value: c })), all);
      else out.clash = true;
    }
  }
  // yes or no
  for (const x of props.filter((p) => p.type === "yes/no")) {
    const about = x.all.filter((r) => !GOOD.test(r) && !WEAK.has(r)), spots = rs.flatMap((r, k) => (about.includes(r) ? [k] : [])), i = spots[0] ?? -1;
    const alone = about.some((r) => said.has(r) && r.length > 4 && props.filter((p) => p.all.includes(r) || p.means.includes(r)).length === 1 && PAIR.test(x.p));
    if (i < 0 || (about.filter((r) => said.has(r)).length < Math.min(about.length, 2) && !alone)) continue;
    const good = x.all.some((r) => GOOD.test(r)), flip = spots.some((k) => denied(w, k)) || /\bout of$/.test(w.slice(Math.max(0, i - 2), i).join(" ")) || (good && (BADLY.test(t) || NOT.test(t)));
    add(x, [{ op: "=", value: !flip }], ["bad", "fail", "failed", "broken", "ok", "good", "pass"].map(root));
  }
  // a name kept on it: the customer a mold runs for, the operator, the bay
  for (const x of props.filter((p) => p.type === "text" && !p.choices && !p.key)) {
    const values = [...new Set(rows.map((r) => r[x.p]).filter((v) => v != null && String(v).trim()))], own = def.linked[x.p] === "customer" ? [...new Set([...values, ...(inputs?.rows ?? []).map((r) => r.who).filter(Boolean)])] : values;
    const firsts = own.map((v) => split(v)[0]);
    const hits = own.filter((v) => {
      const run = split(v).map(root), i = at(rs, run);
      if (i >= 0) return run.join("").length > 2 || [rs[i - 1], rs[i - 2], rs[i + run.length]].some((r) => r && (x.name.includes(r) || x.units.includes(r) || x.means.includes(r)));
      if (run.length > 2 && at(rs, run.slice(0, 2)) >= 0 && !run.slice(0, 2).every((r) => PLAIN.has(r))) return true;
      const f = split(v)[0];
      return run.length > 1 && f.length >= 4 && !PLAIN.has(f) && firsts.filter((o) => o === f).length === 1 && w.some((s) => s.replace(/'s$/, "") === f) && (def.linked[x.p] || x.score(said) > 0);
    });
    if (hits.length === 1) { const run = split(hits[0]), i = Math.max(at(rs, run.map(root)), w.findIndex((s) => s.replace(/'s$/, "") === run[0])); add(x, [{ op: denied(w, i) || /\bexcept(?: for)?$/.test(w.slice(0, i).join(" ")) ? "!=" : "=", value: hits[0] }], run.map(root)); }
    else if (hits.length > 1) out.clash = true;
  }
  const settled = (p) => where.some((c) => c.property === p);
  // nothing kept there: "no operator", "without a phone number"
  for (const x of props.filter((p) => ["text", "date"].includes(p.type) && !p.key && !settled(p.p))) {
    const i = rs.findIndex((r) => x.name.includes(r) || (x.type === "text" && x.means.includes(r)));
    if (i < 0 || ![w[i - 1], w[i - 2], w[i - 3]].some((v, k, near) => /^(?:no|without|missing|lacks?|never|nothing|blank)$/.test(v ?? "") || (/^(?:don't|doesn't)$/.test(v ?? "") && near.includes("have"))) || (x.type === "date" && timeOf(t, asOf, x.past) && !/\bnever\b/.test(t))) continue;
    if (x.type === "text" && x.score(said) < 1) continue;
    if (x.type === "date" && /\bwithout (?:being|getting|a \w+ing)\b|\b(?:longest|since)\b/.test(t)) continue;
    add(x, [{ op: "is_empty" }], ["no", "without", "missing"]);
  }
  // a day: which property it is about, then how far
  const dates = props.filter((x) => x.type === "date" && !settled(x.p));
  if (dates.length) {
    // "nobody remembers to descale. which haven't been done in three months": what is done was said a line before
    const here = best(dates, ["date"], said), b = here.score > 0 ? here : best(dates, ["date"], around);
    // two alike: one looks back and one ahead, and the sentence says which way it looks
    const x = b.x ?? (b.tie ? pickOne(b.tie, t) : null) ?? (HERE.test(t) && dates.filter((d) => d.past).length === 1 ? dates.find((d) => d.past) : null), time = x ? timeOf(t, asOf, x.past) : null;
    const soft = time?.some((c) => c.chosen), said_so = time?.some((c) => c.ready) && where.some((c) => /\bready\b/i.test(String(c.value)));
    if (time && !said_so && (b.score > 0 || (DUE_WORDS.test(t) && !x.past) || (x.past && HERE.test(t))) && !(soft && b.score <= 0 && !DUE_WORDS.test(t))) {
      add(x, time, ["due", "expir"]); out.dated = true;
      // what is late is not what is finished: a build that has shipped is late for nobody
      if (!x.past && time.length === 1 && time[0].op === "<" && /\b(?:late|overdue|behind|past)\b/.test(t)) for (const c of props.filter((p) => p.choices && !settled(p.p))) { const over = c.choices.filter((o) => FINISHED.test(o)); if (over.length === 1) where.push({ property: c.p, op: "!=", value: over[0] }); }
    }
    else if (!time && b.tie && DUE_WORDS.test(t) && b.score > 0) out.clash = true;
  }
  // "nobody on it", "nobody has spoken for": the name that is kept there is not
  if (w.includes("nobody") && !out.dated && !where.some((c) => c.op === "is_empty")) {
    const people = props.filter((p) => p.type === "text" && !p.key && !p.choices && !settled(p.p) && (def.linked[p.p] === "customer" || PERSON.test(p.p.replace(/_/g, " ")) || PERSON.test(fold(def.fields[p.p].means))));
    const b = best(people, ["text"], said);
    if (b.x) add(b.x, [{ op: "is_empty" }]);
    else if (b.tie) { const own = b.tie.filter((x) => !def.linked[x.p]); if (own.length === 1) add(own[0], [{ op: "is_empty" }]); else out.clash = true; }
  }
  // a number: over, under, at
  for (const l of lines) {
    const next = split(l.after), unit = root(next[0] ?? "");
    const x = props.find((p) => p.type === "number" && p.units.includes(unit)) ?? null;
    if (!x && UNIT[(next[0] ?? "").replace(/s$/, "")] && where.some((c) => def.fields[c.property].type === "date")) continue;
    if (l.op === "=" && !x && UNIT[(next[0] ?? "").replace(/s$/, "")]) continue;
    // "tank 4" is that tank's name, not four of anything
    if (l.op === "=" && l.before && [...roots(def.name)].at(-1) === root(split(l.before).at(-1) ?? "")) { out.one = true; continue; }
    if (/^(?:20\d\d)$/.test(String(l.value)) && l.op === "=") continue;
    const before = split(l.before ?? "").slice(-4), near = new Set([...next.map(root), ...before.map(root), ...before.flatMap((v) => MEASURED[v.replace(/er$/, "")]?.about ?? [])]);
    const nums = props.filter((p) => p.type === "number"), b = x ? { x, score: 3 } : best(nums, ["number"], near).score > 0 ? best(nums, ["number"], near) : best(nums, ["number"], said);
    if (b.x && (b.score > 0 || (l.op !== "=" && nums.length === 1)) && !(l.op === "=" && !x && b.score < 1)) add(b.x, [{ op: l.op, value: l.value }], [unit]);
    else if (l.op !== "=" || !next.length || !UNIT[(next[0] ?? "").replace(/s$/, "")]) out.clash = true;
  }
  // "no cases left", "out of shots"
  if (!lines.length) for (const x of props.filter((p) => p.type === "number" && !settled(p.p))) {
    const i = rs.findIndex((r) => x.units.includes(r) || x.name.includes(r));
    if (i > 0 && (/^(?:no|zero)$/.test(w[i - 1]) || /\bout of$/.test(w.slice(0, i).join(" ")))) add(x, [{ op: "<=", value: 0 }], ["no", "zero"]);
  }
  // the most, the least, the oldest first
  const EST = (x) => (x.endsWith("est") ? MEASURED[x.slice(0, -3)] : null);
  const top = w.findIndex((x, i) => (Object.hasOwn(MOST, x) || Object.hasOwn(LEAST, x) || EST(x)) && !(x === "most" && /^(?:of|people|days|time|times)$/.test(w[i + 1] ?? "")) );
  if (top >= 0) {
    // "out on loan the longest" is the one lent out first
    const est = EST(w[top]), since = w[top] === "longest" && /\b(?:been|had|out|here|since|gone|went|without)\b/.test(t) && props.some((x) => x.past), word = since ? "oldest" : w[top], rest = new Set([...rs.filter((_, i) => i !== top), ...(est?.about ?? [])]);
    const aged = /^(?:oldest|newest|latest|earliest|soonest|nearest|closest)$/.test(word), sized = /^(?:biggest|smallest|largest)$/.test(word);
    const types = aged ? ["date"] : ["number"];
    let b = best(props, types, rest);
    if (aged && !(b.score > 0) && /^(?:oldest|newest|latest|earliest)$/.test(word)) { const old = props.filter((x) => x.type === "date" && x.past); b = old.length === 1 ? { x: old[0], score: 1 } : old.length ? { x: old.find((x) => x.all.some((r) => MADE.has(r))), score: 1 } : b; }
    if (aged && !b.x) b = best(props, ["number"], new Set([...rest, "year", "ag"]));
    if (sized && !(b.score > 0)) { const big = props.filter((x) => x.type === "number" && [...x.name, ...x.units].some((r) => SIZE.test(r))); b = big.length === 1 ? { x: big[0], score: 1 } : b; }
    if (b.x && (b.score > 0 || props.filter((x) => types.includes(x.type)).length === 1)) {
      const yearsOld = b.x.type === "number" && aged && b.x.all.some((r) => ["ag"].includes(r));
      out.order = { by: b.x.p, dir: ((Object.hasOwn(LEAST, word) || (!Object.hasOwn(MOST, word) && est?.dir < 0)) ? !yearsOld : yearsOld) ? "asc" : "desc" }; claim(b.x); take(word, root(word));
    }
  }
  if (!out.order && (/\b(?:next|first) (?:to|up|in line|one)\b/.test(t) || /\b(?:the|my|our) next (?!\d|week|month|year|quarter|few|couple|day)/.test(t)) && !(out.dated && !out.chosen)) {
    const ahead = props.filter((x) => x.type === "date" && !x.past), b = best(ahead, ["date"], said);
    if (b.x && (b.score > 0 || ahead.length === 1)) {
      for (let i = where.length - 1; i >= 0; i--) if (where[i].property === b.x.p) where.splice(i, 1);
      out.chosen = false; where.push({ property: b.x.p, op: ">=", value: "today" }); out.order = { by: b.x.p, dir: "asc" }; claim(b.x); take("next", "coming");
    }
  }
  // a month is said by the day it set, "warmer than" by the number it drew a line at
  const lined = lines.length > 0 && where.some((c) => def.fields[c.property].type === "number"), days = where.some((c) => def.fields[c.property].type === "date" && c.op !== "is_empty");
  const placed = (x, r) => (days && (WHEN_SAID.test(x) || /^(?:older|newer|longer)$/.test(x))) || (lined && (x === "better" || MEASURED[x.replace(/er$/, "")])) || (where.some((c) => c.op === "is_empty") && /^(?:nothing|written|assigned|filled|listed|put)$/.test(x)) || (where.length > 0 && HAVING.has(r));
  out.left = w.filter((x, i) => !PLAIN.has(x) && !/^\d/.test(x) && !used.has(rs[i]) && !TROUBLE.has(rs[i]) && x.length > 2 && !placed(x, rs[i]));
  return out;
}
/** The words a stretch of time is said in: they are in the list where a day is. */
const WHEN_SAID = new RegExp(`^(?:${MONTH}|winter|spring|summer|fall|autumn|christmas|xmas|holidays?|end|start|beginning)$`);
/** Words that only tie a thing to what is said of it: "that belong to", "we're holding for", "still sitting here". */
const HAVING = new Set("belong holding sitting thats hes shes whose done do make made anybody's anyone's".split(" ").flatMap((w) => [w, root(w)]));
const FINISHED = /^(?:shipped|installed|delivered|picked up|returned|done|finished|complete|completed|closed|paid|sold|fixed|scrapped?|retired|cancell?ed)$/i;
const PERSON = /\b(?:who|whose|operator|owner|lead|driver|assigned|person|someone|somebody|guy|tech|mechanic|foreman)\b/;
const HERE = /\b(?:old|older|new|newer|sitting|been here|had (?:it|them)|on the shelf|around)\b/;
/** A yes or no said by its thing alone: "no deposit" of deposit_paid. */
const PAIR = /_(?:paid|signed|done|in|up|on_file|posted|received|sent|back)$/;
const MADE = new Set("made built bought cooked poured brewed received year purchased".split(" ").map(root));
/** Of two day properties that fit alike, the one that looks the way the sentence does. */
function pickOne(tie, t) {
  const back = /\b(?:haven't|hasn't|since|ago|old|older|last)\b/.test(t) && !DUE_WORDS.test(t), fit = tie.filter((x) => x.past === back);
  return fit.length === 1 ? fit[0] : null;
}

/** One letter wrong, missing or extra: "servced" for "serviced". */
function oneOff(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function condName(c, f) {
  const p = propSaid(c.property);
  if (c.op === "is_empty") return `no ${p}`;
  if (f.type === "yes/no") return c.value ? p : `${p} is no`;
  if (f.type === "date") {
    const v = String(c.value), before = c.op.startsWith("<"), day = /^(?:start|end)/.test(v) ? `the ${v}` : v;
    if (v === "today") return before ? (/\bexpires$/.test(p) ? p.replace(/expires$/, "expired") : `${p} passed`) : `${p} ahead`;
    if (/^in \d/.test(v)) return before ? `${p} ${v}` : `${p} over ${v.slice(3)} out`;
    return `${p} ${/ago$/.test(v) ? (before ? "over" : "under") : before ? (c.op === "<" ? "before" : "by") : "from"} ${day}`;
  }
  if (f.type === "number") return `${p} ${{ ">": "over", ">=": "at least", "<": "under", "<=": "at most", "=": "" }[c.op]} ${c.value}`.replace(/ {2,}/g, " ");
  return c.op === "!=" ? `not ${c.value}` : String(c.value);
}

/** Each line a list is drawn at, in its name; the two ends of one month or year are said once. */
function namesOf(where, fields) {
  return where.flatMap((c, i) => {
    const mate = where.findIndex((o, j) => j !== i && o.property === c.property && /^start of /.test(o.value) !== /^start of /.test(c.value) && String(o.value).replace(/^\w+ of /, "") === String(c.value).replace(/^\w+ of /, ""));
    return mate < 0 ? [condName(c, fields[c.property])] : mate < i ? [] : [`${propSaid(c.property)} ${String(c.value).replace(/^\w+ of /, "")}`];
  });
}

export function ownKindList(words, inputs, filesTo) {
  const map = mapShape(inputs?.setup), asOf = inputs?.today ?? filesTo;
  if (!Object.values(map.kinds).some((k) => k.own)) return null;
  const parts = partsOf(words);
  const sub = subjectOf(parts, map);
  if (!sub.kind) return null;
  const kind = sub.kind, shape = map.kinds[kind], none = (why) => ({ of: kind, none: why });
  const defOf = (id) => ({ ...map.kinds[id], linked: Object.fromEntries(Object.entries(map.links).filter(([, l]) => l.own && l.from === id).map(([name, l]) => [name.slice(id.length + 2), l.to])) });
  const rowsOf = (id) => (inputs?.setup?.entered?.[id] ?? []).filter((r) => r && typeof r === "object");
  const def = defOf(kind), rows = rowsOf(kind), props = propsOf(def);
  const keeps = new Set(props.flatMap((x) => [...x.name, ...x.means]));
  const money = parts.some((t) => { const m = MONEY.exec(t); return m && !keeps.has(root(m[0])) && (parts.length === 1 || /\b(?:which|what|how)\b/.test(t) || kindsNamed(t, map).some((k) => k.kind === kind)); });
  // "how many gallons went out of tank 4" asks for gallons; "how many gauges are due" can be shown as the gauges
  const mine = new Set([...roots(shape.name), ...roots(shape.plural)]);
  if (parts.some((t) => { const m = /\bhow many ((?:of )?(?:my |our |the )?\w+(?: \w+)?)/.exec(t); return m && !split(m[1]).some((x) => mine.has(root(x))); })) return none("it asks for a number or a reason");
  if (parts.some((t) => DO.test(t) && !kindsNamed(t, map).some((k) => k.i === 0))) return none("it asks for something done");
  const open = parts.filter((t) => !OTHER.some((re) => re.test(t)));
  if (!open.length || (money && open.length < parts.length)) return none("it asks for a number or a reason");
  if (open.length < parts.length && !open.some((t) => /\b(?:which|what|show|list|any|tell me|see|need)\b/.test(t))) return none("it asks for a number or a reason");

  // the part that asks is read first; the owner's trouble around it only where that says nothing
  const book = [...new Set([...props.flatMap((x) => [...x.name, ...x.means]), ...roots(shape.name)])].filter((v) => v.length >= 5);
  for (const [i, t] of open.entries()) open[i] = t.split(" ").map((v) => { const r = root(v); if (v.length < 6 || PLAIN.has(v) || book.includes(r)) return v; const near = book.filter((b) => oneOff(r, b)); return near.length === 1 ? near[0] : v; }).join(" ");
  const around = new Set(parts.flatMap((t) => split(t).map(root)));
  const read = open.map((t) => {
    const clause = clauseOf(t, kind, map, rows), r = asked(clause ? clause.head : t, def, props, rows, asOf, inputs, around);
    if (clause) {
      const there = defOf(clause.kind), x = asked(clause.tail, there, propsOf(there), rowsOf(clause.kind), asOf, inputs), own = new Set([...roots(there.name), ...roots(there.plural)]);
      Object.assign(r, { across: { ...clause, def: there, where: x.where }, unread: !x.where.length || Boolean(x.order), clash: r.clash || x.clash, chosen: r.chosen || x.chosen, left: [...r.left, ...x.left.filter((v) => !own.has(root(v)))] });
    }
    return { t, asks: /\b(?:which|what|what's|whats|show|list|any|need to see|tell me|give me)\b/.test(t), named: kindsNamed(t, map).some((k) => k.kind === kind), ...r };
  });
  const says = (r) => r.where.length || r.order || r.across;
  const from = [read.filter((r) => says(r) && r.asks), read.filter((r) => says(r) && r.named), read.filter(says)].find((l) => l.length) ?? [];
  const kindWords = new Set([...roots(shape.name), ...roots(shape.plural)]);
  const extra = (r) => r.left.filter((x) => !kindWords.has(root(x)));
  const across = from.map((r) => r.across).filter(Boolean);
  if (from.some((r) => r.unread) || across.length > 1) return none("nothing kept on what it is linked to answers");
  if (from.some((r) => r.clash) || (!from.length && read.some((r) => r.clash))) return none("it says two things at once, or a number nothing on it is kept in");
  const where = [], seen = new Set();
  for (const c of from.flatMap((r) => r.where)) { const k = JSON.stringify(c); if (!seen.has(k)) { seen.add(k); where.push(c); } }
  // "anything rooting for Wrenfield? show me their plant lots": the name was said a line before
  if (from.some((r) => /\b(?:their|them|theirs|those|his|her)\b/.test(r.t))) for (const c of read.filter((r) => !from.includes(r)).flatMap((r) => r.where)) if (c.op === "=" && def.linked[c.property] && !where.some((x) => x.property === c.property)) where.push(c);
  // "I need to lift over two tons. which hoists can do that"
  if (from.some((r) => /\bdo (?:that|it|this)\b/.test(r.t))) for (const c of read.filter((r) => !from.includes(r)).flatMap((r) => r.where)) if (!where.some((x) => x.property === c.property)) where.push(c);
  const order = from.map((r) => r.order).find(Boolean) ?? null;
  if (where.length > 6) return none("it says more than one list can hold");
  if (where.length > 1 && from.some((r) => /\bor\b/.test(r.t.replace(/\bor (?:more|less|fewer|better|higher|lower|older|longer|over|under|already|overdue|expired|late|past|are|have|has|so)\b/g, "")) && r.where.length > 1) && new Set(where.map((c) => c.property)).size > 1) return none("it asks for one thing or another");
  const all = !where.length && !order && !across.length;
  if (all) {
    const r = read.find((x) => x.named);
    if (!r || money || extra(r).length || !/\b(?:all|every|list|show|each|see)\b/.test(r.t) || NOT.test(r.t)) return none("nothing kept on it answers");
  }
  if (money) return none("it asks about money");
  // what was said and is not in the list: a word nothing kept answers to, or a line drawn in a part the list is not
  // read from, or a word of the part that asks. One is enough to be unsure: the word left out can be the one that mattered
  const loose = [...new Set(read.filter((r) => from.includes(r) || (r.asks && from.length)).flatMap(extra))], held = (c) => where.some((x) => x.property === c.property);
  const dropped = read.some((r) => !from.includes(r) && r.where.some((c) => !held(c)));
  const sure = all ? 0.9 : loose.length > 2 ? 0.4 : loose.length || dropped ? 0.5 : from.some((r) => r.chosen) ? 0.65 : 0.95;

  const first = [...new Set([def.keyProp, ...(def.titleProp === def.keyProp ? [] : [def.titleProp]), ...where.map((c) => c.property), ...(order ? [order.by] : [])])];
  const show = [...new Set([...first, ...Object.keys(def.fields)])].slice(0, Math.max(6, Math.min(first.length, 8)));
  const byDay = where.find((c) => def.fields[c.property].type === "date" && c.op !== "is_empty"), byNumber = where.find((c) => def.fields[c.property].type === "number");
  const sort = order ?? (byDay ? { by: byDay.property, dir: "asc" } : byNumber ? { by: byNumber.property, dir: byNumber.op.startsWith(">") ? "desc" : "asc" } : { by: def.keyProp, dir: "asc" });
  const there = across.flatMap((x) => namesOf(x.where, x.def.fields).map((n) => `${x.def.name.toLowerCase()} ${n}`));
  const name = cap(all ? `All ${shape.plural.toLowerCase()}` : where.length || there.length ? `${shape.plural}: ${[...namesOf(where, def.fields), ...there].join(", ")}` : `${shape.plural} by ${propSaid(order.by)}`).replace(/^(.{0,60})(?:,.*|$)/s, "$1").slice(0, 60).trim();
  const said = figuresSaid(words);
  // the thing one link away is counted there: at least one that fits
  const fits = across.map((x) => ({ id: "fits", block: "calculation", of: kind, name: Object.hasOwn(def.fields, `${x.kind}_fits`) ? `${x.kind}_that_fits` : `${x.kind}_fits`.slice(0, 31), unit: "count", formula: { count: { path: [x.link], where: x.where } } }));
  for (const c of fits) where.push({ property: c.name, op: ">=", value: 1 });
  const tool = { name, of: kind, where: order && !where.some((c) => c.property === order.by) ? [...where, { property: order.by, op: "not_empty" }].slice(0, 6) : where, blocks: [...fits, { id: "rows", block: "table", show, sort: [sort], limit: 50 }] };
  const left_out = all || !(loose.length || dropped) ? "" : loose.length ? ` You also said ${loose.slice(0, 3).map((x) => `"${x}"`).join(", ")}: check this is the list you meant.` : " You said more than this list uses: check it is the one you meant.";
  const picked = from.some((r) => r.chosen) ? " You gave no number of days, so it looks 30 days ahead, with what is past due already." : "";
  const counted_from = !inputs?.today && [...where.map((c) => [c, def]), ...across.flatMap((x) => x.where.map((c) => [c, x.def]))].some(([c, d]) => d.fields[c.property]?.type === "date" && c.op !== "is_empty" && !/^\d/.test(String(c.value))) ? ` Days are counted from ${cap(MONTHS[Number(asOf.slice(5, 7)) - 1].slice(0, 3))} ${Number(asOf.slice(8, 10))}, the last day in your files.` : "";
  return { of: kind, raw: { name, asked: String(words), tool, every: said.weekday ?? 1 }, why: `Your ${shape.plural.toLowerCase()}, from what is kept on each.${picked}${counted_from}${left_out}`, sure };
}

/** The thing a sentence asks which of, in the singular, where the map has no such kind: "which machines need a service" -> "machine". */
export function notOnMap(words, map) {
  for (const t of partsOf(words)) {
    if (kindsNamed(t, map).length) return null;
    const m = /\b(?:which|what)(?: of (?:my|our|the))? ([a-z]+(?: [a-z]+)?s) (?:are|need|have|haven't|aren't|don't|were|get|go|come|run|still|that|with|due)\b/.exec(t);
    const noun = m?.[1].split(" ").at(-1);
    if (noun && noun.length > 3 && !PLAIN.has(noun) && !SHARED_NOUNS.test(noun)) return m[1].replace(/ies$/, "y").replace(/(?<=x|ch|sh|ss)es$|(?<!s)s$/, "");
  }
  return null;
}
