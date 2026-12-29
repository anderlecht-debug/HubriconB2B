/**
 * One ask in the owner's own words, put together as one working piece of software (docs/build/SOFTWARE.md): the things it is about, what is
 * kept on each, the steps each goes through, the screens it is worked on, and what in it needs somebody today. It holds no finished app: each
 * part is there because of something said (lib/compose_words.js) or because of the sort of thing it is.
 *
 *   compose(words, { inputs, map, today, answers, changes })   the spec, or null where the words ask for one list or for nothing we build
 *        map: the business's map (lib/ontology.js ontologyOf), or null for the shape alone; answers: { [ask id]: choice key or words };
 *        changes: what they said after ("call it finished instead of done"), read by lib/software_change.js
 *   softwareFor(words, { inputs, map, today })   the same, as lib/owner_gaps.js asks for it
 *   fillRows(spec, map, today)   the rows it starts with, from their own files: { [kind]: [row] }
 *   checkSpec(spec)              { spec } or { say }: the one shape the rest of the product takes, whoever wrote it (their own AI's too)
 *
 * The spec:
 *   { v, name, words, of, one, many, sure,
 *     kinds:   [{ id, is: "main" | "place", new, def }]              def as lib/ontology.js checkKind takes it
 *     has:     { state, due, day, place, customer, item, supplier, who, hours, price, bills, why, long, sign, expires, last, next, out, back, asked, sent, finished }
 *                                                                    which property plays each part; one left out is not kept
 *     done:    [state]   open: the rest; bad: [state] a state somebody has to do something about
 *     stamps:  { [state]: property }                                 the day a move sets by itself
 *     screens: [{ id, name, draws: "lanes" | "board" | "calendar" | "rows" | "run" | "made" | "why" | "places", span? }]
 *     needs:   [{ id, name, all: [{ p, op, v }] }]                   v: a value, "today", "+3" or "-7" (days from today)
 *     figures: { day_hours, run_days, hour_usd }                               what the sums need and no row says
 *     floor:   [role]    who may add and move beside the owner and a manager
 *     fill:    { from, n } | null
 *     asks:    [{ id, ask, kind: "pick" | "words", choices: [{ key, name }], picked }]   at most two
 *     cannot:  [{ id, what, does }] }
 *
 * Pure: no clock, no storage, no network, no AI.
 */
import { MOST_SAID } from "./said_most.js";
import { daysNamed, leftOver, ownParts, partsNamed, twoSubjects } from "./compose_named.js";
import { cap, classOf, heard, mightBe, one, runDaysIn, several } from "./compose_words.js";
import { checkKind, fold, kindId, mapShape } from "./ontology.js";

import { typeFromName } from "./own_kind.js";
import { applyChanges } from "./software_change.js";

const T = "text", N = "number", D = "date", Y = "yes/no";
export const MOST_ASKS = 2;
export const FLOOR = ["office", "warehouse", "sales"];

/** The steps, the days and the name one of each sort has where nothing else was said. done: the steps that end it; bad: the ones somebody must act on. */
const SORTS = {
  WORK: { states: ["To do", "Under way", "Done"], done: ["Done"] },
  QUOTE: { states: ["Asked for", "Working on it", "Sent", "Won", "Lost"], done: ["Won", "Lost"], auto: true, keeps: ["customer", "what", "asked", "price", "sent"] },
  LEAD: { states: ["New", "Followed up", "Won", "Lost"], done: ["Won", "Lost"], keeps: ["what", "asked", "who"] },
  ASK: { states: ["Asked for", "Approved", "Turned down"], done: ["Approved", "Turned down"], auto: true, keeps: ["what", "who", "asked"] },
  DROP: { states: ["To go", "On the truck", "Delivered", "Came back"], done: ["Delivered"], bad: ["Came back"], auto: true, keeps: ["customer", "day"] },
  STOP: { states: ["Down", "Running again"], done: ["Running again"], bad: ["Down"], auto: true, keeps: ["started", "why", "long"] },
  CLAIM: { states: ["New", "Looking into it", "Settled"], done: ["Settled"], auto: true, keeps: ["what", "reported"] },
  SAMPLE: { states: ["Asked for", "Sent", "Approved", "Turned down"], done: ["Approved", "Turned down"], keeps: ["sent"] },
  PAPER: { states: ["In force", "Being renewed", "Let go"], done: ["Let go"], keeps: ["expires"] },
  TOOL: { states: ["On the shelf", "In use", "Out for repair"], done: [], bad: ["Out for repair"] },
  LENT: { states: ["Here", "Out"], done: [] },
  MACHINE: { states: ["Running", "Being worked on", "Down"], done: [], bad: ["Down"] },
  VISIT: { states: ["Booked", "Done"], done: ["Done"], auto: true, keeps: ["day"] },
  /** Each time something was done to a thing: it is over when it is written down, so it has a day and no steps. */
  LOGGED: { states: null, done: [], auto: true, keeps: ["day", "who", "what"] },
  SPOT: { states: null, done: [] },
  PERSON: { states: null, done: [] },
  STOCKY: { states: null, done: [], keeps: ["qty", "where"] },
};
const ENDS = /^(?:done|finished|complete[d]?|shipped|delivered|won|lost|closed|settled|paid|approved|rejected|denied|declined|turned down|fixed|repaired|sold|passed|failed|cancell?ed|scrapped|refunded|replaced|accepted|let go|running again|picked up|credited|installed|gone|bottled|kegged)$/i;
const BAD = /\b(?:down|broken|stuck|on hold|hold|failed|quarantine[d]?|dirty|bad|needs?|leaking|out for repair|came back)\b/i;

/** Each thing that can be kept on one, and how it is kept. A part is a role it plays, so the screens know it by that and not by its name. */
const PARTS = {
  customer: () => ["customer", T, null, "the customer it is for", { to: "customer", says: "is for", back: "has" }],
  supplier: () => ["supplier", T, null, "the supplier it is with or came from", { to: "supplier", says: "is with", back: "has" }],
  item: (h) => [classOf(h.noun) === "TOOL" ? "makes" : "item", T, null, classOf(h.noun) === "TOOL" ? "the item it makes" : "the item it is about", { to: "item", says: classOf(h.noun) === "TOOL" ? "makes" : "is about", back: "has" }],
  what: (h) => [h.class === "CLAIM" ? "what_happened" : h.class === "QUOTE" ? "what_they_want" : "what", T, null, h.class === "CLAIM" ? "what is wrong, in their words" : "what it is, in your words"],
  who: (h) => [h.class === "DROP" ? "driver" : h.class === "PAPER" || h.class === "PERSON" ? "whose" : "who", T, null, h.class === "DROP" ? "who drives it" : h.class === "PAPER" ? "whose it is" : "who is on it"],
  holder: () => ["who_has_it", T, null, "who has it now"],
  out: () => ["out_since", D, null, "the day it went out"],
  back: () => ["back_by", D, null, "the day it should be back"],
  day: (h) => [h.class === "DROP" ? "delivery_day" : h.class === "VISIT" ? "visit_day" : h.class === "LOGGED" ? "day_done" : "run_day", D, null, h.class === "DROP" ? "the day it goes out" : h.class === "LOGGED" ? "the day it was done" : h.class === "VISIT" ? "the day it is" : "the day it is planned for"],
  due: () => ["due", D, null, "the day it has to be done"],
  started: () => ["started", D, null, "the day it started"],
  reported: () => ["reported", D, null, "the day you heard of it"],
  asked: () => ["asked", D, null, "the day they asked"],
  sent: () => ["sent", D, null, "the day it was sent"],
  expires: () => ["expires", D, null, "its last good day"],
  last: (h) => [`last_${h.did.past}`, D, null, `the day it was last ${h.did.past}`],
  next: (h) => [`next_${h.did.name}`, D, null, `the day of its next ${h.did.name}`],
  where: () => ["where", T, null, "where it is"],
  qty: () => ["how_many", N, "units", "how many"],
  hours: () => ["hours", N, "hours", "how many hours of work it takes"],
  long: (h) => (h.class === "STOP" ? ["hours_down", N, "hours", "how many hours it was down"] : ["there_since", D, null, "the day it got there"]),
  why: () => ["why", T, null, "why it happened"],
  price: (h) => ["price_usd", N, "$", h.class === "QUOTE" ? "the price you gave them" : "what the customer pays for it"],
  bills: () => ["materials_usd", N, "$", "what its materials and outside bills came to"],
  sign: () => ["signed_by", T, null, "who signed for it"],
  notes: () => ["notes", T, null, "anything worth writing down"],
};
/** What a few words of a list of things to keep mean, where a part answers to them. */
const NAMED = [
  [/\b(?:who (?:has|took|borrowed|got) (?:it|them|each|which)|borrower)\b/, "holder"], [/\b(?:back|return(?:ed)?)\b/, "back"], [/\b(?:signed|signature|who (?:received|got) it)\b/, "sign"],
  [/\b(?:customer|client|who (?:it|they)(?:'s|'re| is| are)? ?(?:it is |is )?for|for who|buyer)\b/, "customer"], [/\b(?:supplier|vendor|who (?:it|we) (?:came|bought) (?:it )?from)\b/, "supplier"], [/\b(?:part|item|product|sku)s?(?: number)?$/, "item"],
  [/\b(?:due|deadline|needed by|promised)\b/, "due"], [/\b(?:expir|good until|runs? out)/, "expires"], [/\bwhere\b|\blocation\b/, "where"], [/\b(?:how many|quantity|qty|count|pieces)\b/, "qty"], [/\bhow (?:long|many hours)\b/, "span"],
  [/\bhours?\b|\blabor\b/, "hours"], [/\b(?:why|reason|cause|what went wrong|what broke)\b/, "why"], [/\b(?:price|what we charged?|quoted)\b/, "price"], [/\b(?:bills?|materials?)(?: costs?)?$/, "bills"], [/\bstart(?:ed)? (?:date|day)\b|\bdate (?:it )?started\b/, "started"],
  [/\b(?:who|whose|driver|operator|welder|tech|person|assigned)\b/, "who"], [/\bnotes?\b|\bcomments?\b/, "notes"], [/\bwhen\b/, null],
];
/** Words left in a list that are part of the talk and not something kept. */
const TALK = /\b(?:i|we|they|you|it|them|him|her|us|me|nobody|somebody|everybody|never|always|know|see|lose|lost|get|gets|is|are|was|were|keep|need|want|write|call|calls|come|comes|go|goes|just|then|so|because|that|which|what|when|how|why|who|if|whether|can|can't|don't|today|tomorrow|week|day|month|on|by|at|to|up|out|off|back|have|has|had|do|does|did|one|ones|each|every|all|whiteboard|spreadsheet|paper|notebook|phone|text|email|made|money|not|no|under|over|find|late|lot|behind|nothing|something|anything|else|falls?|slips?|left|there|here|in|from|with|for|run|runs|running|broken|stuff|things?|our|my|their)\b/;

const DID = [[/\bcalibrat/, "calibrated", "calibration"], [/\binspect/, "inspected", "inspection"], [/\bclean/, "cleaned", "cleaning"], [/\brebuil/, "rebuilt", "rebuild"], [/\bsharpen/, "sharpened", "sharpening"], [/\bgreas/, "greased", "greasing"], [/\btreat/, "treated", "treatment"], [/\boil change/, "serviced", "oil_change"], [/\bchecked on|\bcheck on/, "checked", "check"], [/./, "serviced", "service"]];

/** One of the business's own kinds the words mean, and what plays each part on it already. */
function kindHeld(shape, noun) {
  const want = fold(one(noun)), own = Object.entries(shape.kinds).filter(([, k]) => k.own), last = want.split(" ").at(-1);
  const exact = own.filter(([, k]) => [k.name, k.plural].some((n) => fold(one(String(n).toLowerCase())) === want));
  const ends = own.filter(([, k]) => fold(one(String(k.name).toLowerCase())).split(" ").at(-1) === last);
  const hit = exact.length === 1 ? exact[0] : !exact.length && ends.length === 1 && (want === last || fold(ends[0][1].name) === last) ? ends[0] : null;
  return hit ? { id: hit[0], def: hit[1] } : null;
}
const defOf = (shape, id) => { const k = shape.kinds[id]; return { id, name: k.name, plural: k.plural, means: k.means, key: k.keyProp, title: k.titleProp, order: Object.keys(k.fields),
  properties: Object.fromEntries(Object.entries(k.fields).map(([p, f]) => [p, { type: f.type, ...(f.unit ? { unit: f.unit } : {}), means: f.means, ...(k.choices?.[p] ? { choices: k.choices[p] } : {}) }])),
  links: Object.entries(shape.links).filter(([, l]) => l.own && l.from === id).map(([name, l]) => ({ by: name.slice(id.length + 2), to: l.to, says: l.says, back: l.back })) }; };

/** The name a new kind takes on the map, where the plain word is one every map holds already. */
const CALLED = { job: "Shop job", order: "Shop order", quote: "Quote request", line: "Production line", price: "Price check", item: "Tracked item", stock: "Stock check" };

/** A company or a person they name is not a kind of thing to keep one by one: no board called "Fastenals". It is a name where they type it with
 *  a capital inside a sentence, where it starts one with no "the" before a verb, or where it is on a customer or supplier in their files. */
function isAName(words, noun, inputs) {
  if (!noun || /\s/.test(noun) || classOf(noun)) return false;
  const toks = String(words).split(/\s+/).map((t) => t.replace(/^[^\p{L}\p{N}]+|(?:'s)?[^\p{L}\p{N}]*$/gu, "")), at = toks.flatMap((t, i) => (one(t.toLowerCase()) === one(noun) ? [i] : []));
  const starts = (i) => i === 0 || /[.?!:]["')]*$/.test(String(words).split(/\s+/)[i - 1]), named = [...(inputs?.rows ?? []).map((r) => r.who), ...(inputs?.bills ?? []).map((b) => b.supplier)];
  return at.some((i) => (starts(i) ? /^(?:is|has|was|keeps|wants|went|just|got|said|says)$/i.test(toks[i + 1] ?? "") && one(toks[i].toLowerCase()) === toks[i].toLowerCase() : /^\p{Lu}\p{Ll}/u.test(toks[i])))
    || at.length > 0 && new Set(named).size > 0 && [...new Set(named)].some((n) => String(n ?? "").toLowerCase().split(/[\s,.]+/)[0] === noun);
}

const GIVEN = /\b(?:discount|deal|price|credit|refund|rebate|bonus|raise|quote|invoice|commission|warranty|gift|coupon|allowance|term|favou?r|break)s?$/, BACK = /\b(?:back|return\w*|borrow\w*|len[dt]\w*|loan\w*|rent\w*|check\w* out|out on)\b/;
export function compose(words, { inputs = null, map = null, today = null, answers = {}, changes = [] } = {}) {
  const h = heard(words, { as: typeof answers.about === "string" && answers.about.trim() ? answers.about.slice(0, 60) : null });
  if (h.no !== undefined) return null;
  const shape = map ?? mapShape(inputs?.setup);
  if (!kindHeld(shape, h.noun) && isAName(words, h.noun, inputs)) return null;
  const day = today ?? inputs?.today ?? null, F = h.facets, said = {};
  h.did = (() => { const [, past, name] = DID.find(([re]) => re.test(h.t)); return { past, name }; })();
  h.class ??= classOf(h.noun);
  // what is given and not lent has nobody holding it and no day it comes back: a discount, a refund, "who got a call"
  if (F.has("lend") && !BACK.test(h.t) && (GIVEN.test(h.noun ?? "") || /\bwho (?:gets?|got|has|had|took) (?:an?|any|some) /.test(h.t))) F.delete("lend");
  if (F.has("lend") && (["MACHINE", "TOOL"].includes(h.class) || !h.class)) h.class = "LENT";
  if (!h.class && F.has("expire")) h.class = "PAPER";
  if (!h.class && F.has("service") && !F.has("due")) h.class = "SPOT";
  const sort = SORTS[h.class] ?? { states: ["To do", "Under way", "Done"], done: ["Done"], unsaid: true };

  // ── what is kept on each ──
  const want = new Set(sort.keeps ?? []), extra = [...(h.extra ?? [])];
  const has = (...fs) => fs.some((f) => F.has(f));
  if (has("customer")) want.add("customer");
  if (has("supplier") && h.class !== "STOP") want.add("supplier");
  if (has("item") || (h.class === "TOOL" && has("schedule"))) want.add("item");
  if (has("schedule")) { want.add("day"); want.add("hours"); want.add("due"); want.add("customer"); }
  if (has("due") && !["CLAIM", "QUOTE", "DROP", "STOP", "PAPER", "LENT"].includes(h.class) && !has("expire", "lend")) want.add("due");
  // a paper has one day that matters, its last good one, however they say it
  if (h.class === "PAPER") want.delete("due");
  if (has("money")) for (const p of ["customer", "price", "hours", "bills"]) want.add(p);
  if (has("price") && h.class === "WORK") want.add("price");
  if (has("bills") && h.class === "WORK") want.add("bills");
  if (has("hours") && ["WORK", "VISIT"].includes(h.class)) want.add("hours");
  if (has("sign") && h.class !== "PAPER") want.add("sign");
  if (has("lend")) for (const p of ["holder", "out", "back"]) want.add(p);
  if (has("expire")) want.add("expires");
  if (has("service") && !["VISIT", "WORK", "CLAIM", "PAPER"].includes(h.class)) { want.add("last"); want.add("next"); }
  if (has("where") && !/\bwhere (?:it|they|each|that|things?|we)(?: one)? stands?\b/.test(h.t) && (!has("lend") || /\bwhere (?:it|they|each|every|the|our|is|are)\b|\bwhere(?:'s| it's)\b/.test(h.t))) want.add("where");
  if (has("who") && !has("lend")) want.add("who");
  if (has("why") && h.class !== "CLAIM") want.add("why");
  if (has("qty") && !h.many && one(/\bhow many ((?:[a-z]+ )?[a-z]+)\b/.exec(h.t)?.[1]?.split(" ").find((w) => one(w) === h.noun.split(" ").at(-1)) ?? "") !== h.noun.split(" ").at(-1)) want.add("qty");
  if (h.class === "CLAIM") { if (!h.noCustomer) want.add("customer"); if (has("why")) want.add("what"); }
  if (h.class === "SAMPLE") want.add("customer");
  if (h.class === "WORK" && (h.shared || h.noun === "work order")) { want.add("customer"); want.add("due"); }
  if (h.class === "PAPER" && (/\b(?:operator|employee|driver|welder|person|people|guy|crew|staff|tech|technician)s?'?\b/.test(h.t))) want.add("who");
  for (const p of h.listed) {
    const heardAs = NAMED.find(([re]) => re.test(p));
    // a paper is due when it runs out, and where a thing stands is its step
    const hit = !heardAs ? undefined : /\bwhere (?:it|they|each|that|things?|we)(?: one)? (?:stands?|is at|are at|'?s at)\b/.test(p) ? [heardAs[0], "state"] : h.class === "PAPER" && heardAs[1] === "due" ? [heardAs[0], "expires"] : heardAs;
    if (hit) { if (hit[1] === "span") want.add(h.class === "STOP" ? "long" : "hours"); else if (hit[1] && !(hit[1] === "who" && want.has("holder")) && !(hit[1] === "back" && !has("lend") && h.class !== "LENT")) want.add(hit[1]); continue; }
    if (TALK.test(p) || p.split(" ").length > 3 || fold(one(p)) === h.noun || h.noun.endsWith(` ${fold(one(p))}`) || (h.place && fold(one(p)).endsWith(h.place.noun)) || h.states?.some((s) => fold(s) === fold(p) || fold(p).includes(fold(s)))) continue;
    extra.push(p);
  }
  // whatever is in it or on it, what they say about it, and the days they name by what happens on them
  if (/\bwhat(?:'s| is| was) (?:\w+ )?(?:in|on|inside) (?:it|them|each|every)\b|\bwhat (?:it|they) says?\b/.test(h.t)) want.add("what");
  if (h.class === "CLAIM" && /\breasons?\b/.test(h.t)) want.add("why");
  const stays = ["SPOT", "LENT", "TOOL", "MACHINE", "STOCKY", "PERSON"].includes(h.class);
  if (h.dated.length && stays) { want.add("last"); h.did = { ...h.did, past: h.dated[0].did }; if (!has("service")) want.delete("next"); }
  // every part they name is in it: read once more, part by part, and what no part answers yet is put in
  const parts = partsNamed(h.t), own = ownParts(h.t, h.noun), had = (r) => want.has(r) || (r === "place" && h.place) || (r === "lane" && h.place) || (r === "made" && has("money"));
  const claimed = new Map();
  for (const d of parts) {
    if (!d.ok.some(had) && PARTS[d.role]) want.add(d.role);
    // two different "who"s are two people: the second is kept by what they did
    const did = d.role === "who" ? /^who(?:'s| is| has| was)? ([a-z]+(?:ed|es|s|t|n|ing)?)\b/.exec(d.said)?.[1] : null;
    if (d.role !== "who") continue;
    if (claimed.has("who") && did && claimed.get("who") !== did && !/^(?:is|has|it|on|the|gets?)$/.test(did)) own.push({ name: `who ${did}`, type: T }); else if (!claimed.has("who")) claimed.set("who", did);
  }
  const many_ = /\bhow many ([a-z]+)\b/.exec(h.t)?.[1], counts = many_ && want.has("qty") && several(one(many_)) === many_ && one(many_) !== h.noun ? many_ : null;
  want.add("notes");

  // ── the kinds ──
  const held = kindHeld(shape, CALLED[h.noun]?.toLowerCase() ?? h.noun), name = held ? held.def.name : CALLED[h.noun] ?? cap(h.noun);
  const id = held?.id ?? kindId(Object.hasOwn(shape.kinds, kindId(name)) || ["line", "party", "deal"].includes(kindId(name)) ? `own ${name}` : name);
  const was = held ? defOf(shape, id) : null;
  const def = was ?? { id, name, plural: several(name), means: `Each ${h.noun} you keep, one by one.`, key: id, title: id, properties: { [id]: { type: T, means: sort.auto ? "its number here, given by itself" : `what you call it` } }, order: [id], links: [] };
  def.properties = { ...def.properties }; def.links = [...def.links];
  const roles = {};
  const linked = (to) => def.links.find((l) => l.to === to)?.by ?? null;
  const add = (role, p, f, link = null) => {
    if (!Object.hasOwn(def.properties, p)) { def.properties[p] = f; def.order = [...def.order, p]; if (link && !def.links.some((l) => l.by === p)) def.links.push({ by: p, ...link }); }
    if (role) roles[role] = p;
  };
  const kinds = [];
  // what it runs on, a kind of its own: one they keep already, or a new one
  if (h.place && classOf(h.place.noun) !== "PERSON") {
    const there = kindHeld(shape, h.place.noun), nm = there ? there.def.name : CALLED[h.place.noun] ?? cap(h.place.noun), pid = there?.id ?? kindId(nm);
    const pdef = there ? defOf(shape, pid) : { id: pid, name: nm, plural: several(nm), means: `Each ${h.place.noun} you run.`, key: pid, title: pid, properties: { [pid]: { type: T, means: "what you call it" } }, order: [pid], links: [] };
    if (has("schedule") && !Object.hasOwn(pdef.properties, "hours_a_day")) { pdef.properties = { ...pdef.properties, hours_a_day: { type: N, unit: "hours", means: "how many hours a day it can run" } }; pdef.order = [...pdef.order, "hours_a_day"]; }
    kinds.push({ id: pid, is: "place", new: !there, def: pdef, one: h.place.noun, many: several(h.place.noun) });
    add("place", linked(pid) ?? kindId(h.place.noun), { type: T, means: h.class === "STOP" ? "the one that stopped" : "the one it is on" }, { to: pid, says: h.class === "STOP" ? "stopped" : "runs on", back: h.class === "STOP" ? "stopped at" : "runs" });
  } else if (h.place) want.add("who");
  if (h.person) want.add("who");

  // ── the steps ──
  const stateHeld = was ? Object.entries(was.properties).find(([p, f]) => f.choices && /^(?:state|status|stage|phase|step|condition)$/.test(p.split("_").at(-1)))?.[0] ?? null : null;
  let states = stateHeld ? was.properties[stateHeld].choices : null, picked = null;
  const theirs = h.states ? (h.states.every((s) => ENDS.test(s)) && sort.states ? [...sort.states.filter((s) => !sort.done.includes(s)), ...h.states] : h.states) : null;
  if (!states) {
    states = theirs ?? sort.states;
    if (!states && h.class === "SPOT" && !has("service", "due", "who", "where")) states = ["Good", "Needs a look"];
    if (answers.states) picked = STEPS.find((s) => s.key === answers.states)?.states ?? (String(answers.states).includes(",") ? String(answers.states).split(",").map((x) => cap(x.trim())).filter(Boolean) : null);
    if (answers.states === "none") states = null; else if (picked?.length > 1) states = picked;
  } else if (theirs) states = [...states, ...theirs.filter((s) => !states.some((x) => fold(x) === fold(s)))];
  if (states && theirs && sort.states && !h.states.some((s) => ENDS.test(s)) && ["DROP", "QUOTE", "SAMPLE"].includes(h.class)) states = [...states, ...sort.done.filter((s) => !states.includes(s))];
  const done = states ? states.filter((s) => sort.done.some((d) => fold(d) === fold(s)) || ENDS.test(s)) : [];
  if (states && !done.length && theirs && ["WORK", "CLAIM", null].includes(h.class) && !/^(?:in|out|up|down|here)$/i.test(states.at(-1))) done.push(states.at(-1));
  const bad = states ? states.filter((s) => !done.includes(s) && (sort.bad?.some((b) => fold(b) === fold(s)) || BAD.test(s))) : [];

  for (const role of Object.keys(PARTS)) if (want.has(role)) {
    const [p, type, unit, means, link] = PARTS[role](h), by = link ? linked(link.to) : null;
    add(role, by ?? p, { type, ...(unit ? { unit } : {}), means }, link);
  }
  if (roles.qty && counts && def.properties[roles.qty].unit === "units") def.properties[roles.qty] = { ...def.properties[roles.qty], unit: counts, means: `how many ${counts}` };
  for (const o of own) { const q = kindId(o.name); if (/^[a-z]/.test(q) && !Object.hasOwn(def.properties, q)) add(null, q, { type: o.type, ...(o.type === N ? { unit: unitOf(o.name) } : {}), means: o.type === "yes/no" ? `whether its ${o.name}` : o.name }); }
  const daysMissed = [], met = new Set();
  const holds = (d) => {
    const w = d.did ?? "", any = (...rs) => rs.find((r) => roles[r] && !met.has(r));
    if (/^(?:win|won|lose|lost|ask|asked|on|and|or|with|which|what)$/.test(w) || h.states?.some((s) => fold(w) && fold(s).includes(fold(w)))) return "said";
    if (!w) return any("day", "due", "back", "next", "last", "reported", "started") ?? (Object.keys(roles).some((r) => def.properties[roles[r]]?.type === D) ? "said" : null);
    if (/\b(?:expire[sd]?|runs? out|ran out|lapse[sd]?)\b/.test(w)) return any("expires");
    if (Object.hasOwn(def.properties, kindId(w)) || (h.did.past && fold(w).includes(fold(h.did.past)))) return "said";
    if (d.past) return stays ? any("last", "out") : /\b(?:sent|mailed|shipped)\b/.test(w) ? any("sent", "day") : /\b(?:asked|called)\b/.test(w) ? any("asked", "reported") : /\b(?:delivered|signed)\b/.test(w) ? any("day", "finished") : /^(?:finished|done|fixed|closed|settled)$/.test(w) ? any("finished") : null;
    if (/\b(?:back|return\w*|pick(?:ed)?(?: up)?)\b/.test(w)) return any("back", "due");
    if (/\b(?:due|home|needs?|needed|ready|done|finished|promised|ships?|leaves?|comes? out|goes out|go out|needed|wanted|coming up|cured)\b/.test(w)) return any("due", ...(/\b(?:due|home)\b/.test(w) ? ["back"] : []), "expires", "next", "day");
    return any("next");
  };
  // a day that comes is what it is due by; one gone by is when it began. Any more are kept by their own name
  if (!stays) for (const d of h.dated) { const role = d.past ? "started" : "due"; add(roles[role] ? null : role, d.did, { type: D, means: `the day it ${d.past ? "was" : "is"} ${d.did}` }); }
  for (const d of daysNamed(h.t)) {
    const r = holds(d);
    if (r) { if (r !== "said") met.add(r); continue; }
    const q = kindId(d.did);
    if (d.did && isWord(d.did, h.t) && d.did.split(" ").length <= 3) add(null, q, { type: D, means: `the day it ${d.past ? "" : "is "}${d.did}` }); else daysMissed.push(d.said);
  }
  // what a plan is laid out by: the machine, the truck, or the person
  if (has("schedule") && (roles.place ?? roles.who)) roles.lane = roles.place ?? roles.who;
  if (states) add("state", stateHeld ?? "state", { type: T, choices: states, means: "how far along it is" });
  if (stateHeld && states) def.properties[stateHeld] = { ...def.properties[stateHeld], choices: states };
  if (done.length && ["WORK", null].includes(h.class ?? null) && !roles.finished) add("finished", "finished", { type: D, means: "the day it was finished" });
  if (h.class === "CLAIM") add("finished", "settled", { type: D, means: "the day it was settled" });
  if (h.class === "STOP") add("finished", "fixed", { type: D, means: "the day it ran again" });
  if (h.class === "QUOTE") add("finished", "decided", { type: D, means: "the day it was won or lost" });
  if (h.class === "DROP") add("finished", "delivered", { type: D, means: "the day it was delivered" });
  for (const p of extra.slice(0, 6)) { const label = p.replace(/^\w+'s /, ""), q = kindId(label), type = typeFromName(label) ?? T; if (isWord(label, h.t) && !Object.hasOwn(def.properties, q)) add(null, q, { type, ...(type === N ? { unit: unitOf(label) } : {}), means: `its ${label}` }); }
  kinds.unshift({ id, is: "main", new: !held, def });

  const stamps = {};
  if (roles.state) for (const s of states) {
    if (done.includes(s) && roles.finished) stamps[s] = roles.finished;
    if (/^sent$|^shipped$/i.test(s) && roles.sent) stamps[s] = roles.sent;
    if (/^out$|^in use$/i.test(s) && roles.out) stamps[s] = roles.out;
  }
  const spec = { v: 1, name: "", words: String(words).trim().slice(0, MOST_SAID), of: id, one: h.noun, many: several(h.noun), sort: h.class ?? "OTHER", auto: Boolean(sort.auto), kinds, has: roles, done, bad, stamps, screens: [], needs: [],
    figures: { ...(roles.lane && roles.hours ? { day_hours: hoursSaid(h.t) ?? 8, run_days: runDaysIn(words) ?? [1, 2, 3, 4, 5] } : {}), ...(has("money") ? { hour_usd: rateSaid(h.t) } : {}) }, people: [], floor: [...FLOOR], fill: null, asks: [], cannot: [], money: has("money") };
  spec.name = nameOf(spec, h).slice(0, 60);
  finish(spec);
  spec.cannot = cannotOf(h, spec);

  // ── where it starts from, and what is still not known ──
  const sources = map ? sourcesOf(spec, map, day) : [];
  const asks = [];
  if (sources.length) { const pick = answers.start ?? sources.find((x) => !x.offer)?.key ?? "none"; asks.push({ id: "start", ask: "Start with", kind: "pick", choices: [...sources.map(({ key, name: n }) => ({ key, name: n })), { key: "none", name: "Nothing yet, I'll add them" }], picked: pick }); const s = sources.find((x) => x.key === pick); if (s) spec.fill = { from: s.key, name: s.name, n: s.n }; }
  const place = kinds.find((k) => k.is === "place");
  if (place?.new) {
    const guess = answers.places ?? h.place.names?.join(", ") ?? (h.place.many > 1 && h.place.many <= 24 ? Array.from({ length: h.place.many }, (_, i) => `${cap(h.place.noun)} ${i + 1}`).join(", ") : `${cap(place.one)} 1, ${cap(place.one)} 2, ${cap(place.one)} 3`);
    asks.push({ id: "places", ask: `What do you call your ${place.many}?`, kind: "words", hint: `${cap(place.one)} 1, ${cap(place.one)} 2, ${cap(place.one)} 3`, choices: [2, 3, 4, 6].map((n) => ({ key: Array.from({ length: n }, (_, i) => `${cap(place.one)} ${i + 1}`).join(", "), name: `${n} ${place.many}` })), picked: guess });
    const read = (s) => [...new Set(String(s).split(/[,\n;]| and /).map((x) => x.trim().slice(0, 60)).filter(Boolean))].slice(0, 40), stock = `${cap(place.one)} 1, ${cap(place.one)} 2, ${cap(place.one)} 3`;
    spec.places = read(guess);
    // nobody has said how many or what they are called: these are to try it with, and don't stay once it is on (lib/software.js)
    if (guess === stock && !h.place.names?.length && !(h.place.many > 1)) spec.guessed = spec.places;
  }
  if ("hour_usd" in spec.figures) {
    const typed = Number(String(answers.hour ?? "").replace(/[$,\s]/g, "")); if (answers.hour && typed > 0) spec.figures.hour_usd = typed;
    if (!rateSaid(h.t)) asks.push({ id: "hour", ask: "What does an hour in your shop cost you?", kind: "words", hint: "Wages and what the building costs, such as 45", unit: "$", choices: [], picked: spec.figures.hour_usd ?? "" });
  }
  if (roles.lane && roles.hours && (!place || place.new)) {
    const typed = Number(answers.day_hours); if (typed > 0 && typed <= 24) spec.figures.day_hours = typed;
    if (!hoursSaid(h.t)) asks.push({ id: "day_hours", ask: `How many hours a day does one ${place?.one ?? h.place?.noun ?? "person"} ${place ? "run" : "work"}?`, kind: "pick", choices: [8, 10, 16, 24].map((n) => ({ key: String(n), name: `${n} hours` })), picked: String(spec.figures.day_hours) });
  }
  if (!h.states && !stateHeld && (sort.unsaid || h.class === "SPOT")) asks.push({ id: "states", ask: `What does each ${h.noun} go through?`, kind: "pick", choices: [...STEPS.map(({ key, states: s }) => ({ key, name: s.join(", ") })), { key: "none", name: "Nothing, just keep it" }], picked: answers.states ?? (states ? STEPS.find((s) => s.states.join() === states.join())?.key ?? "work" : "none") });
  spec.asks = asks.slice(0, MOST_ASKS);
  spec.sure = Math.min(0.95, 0.35 + (h.class ? 0.25 : 0) + (h.made ? 0.05 : 0) + (["schedule", "money", "stop", "sign", "lend", "expire", "service"].some((f) => F.has(f)) ? 0.2 : 0) + (h.states ? 0.15 : 0) + (h.cue ? 0.15 : 0) + (held ? 0.1 : 0) - (h.score < 5 ? 0.15 : 0)
    // a machine named with nothing to do about it, or money with no work named, says too little to be sure of
    - (h.class === "MACHINE" && !h.cue && ![...F].some((f) => ["service", "stop", "schedule", "lend", "expire", "where"].includes(f)) ? 0.15 : 0) - (h.class === "OTHER" || (!h.class && /ing$/.test(h.noun)) ? 0.25 : 0) - (has("money") && (h.made || !["WORK", "DROP", "VISIT"].includes(h.class)) ? 0.3 : 0));
  // sure of it only where every part they named is in it. What isn't only makes it less sure: nothing is said about their words (lib/shows.js)
  const missed = [...daysMissed, ...partsNamed(h.t).filter((d) => !d.ok.some((r) => roles[r] || (r === "made" && spec.money) || (r === "cost" && own.some((o) => o.name === "cost")))).map((d) => d.said), ...leftOver(h.t, spec, h.read).map((x) => x.said)];
  spec.missed = [...new Set(missed)].slice(0, 3);
  // a thing and something that happens to it, both said: with nothing to tell which one they keep, it is asked and not guessed
  const two = !answers.about && !h.read && twoSubjects(h.t, h.noun, [...h.others, h.place?.noun]);
  if (two) { spec.sure = Math.min(spec.sure, 0.5); spec.asks = [{ id: "about", ask: "Which one do you want to keep?", kind: "pick", choices: two.map((x) => ({ key: x, name: `Each ${x}` })), picked: h.noun }, ...spec.asks].slice(0, MOST_ASKS); }
  if (spec.missed.length) spec.sure = Math.min(spec.sure, 0.5);
  asTyped(spec, String(words));
  const checked = checkSpec(spec);
  if (checked.say) return null;
  return changes.length ? applyChanges(checked.spec, changes, { shape, today: day }) : checked.spec;
}
/** Letters they write as capitals stay capitals wherever the words are shown: CNC, HVAC, PO. What each part is kept as does not change. */
function asTyped(spec, words) {
  const caps = [...new Set(words.match(/\b[A-Z]{2,5}(?=s?\b)/g) ?? [])];
  if (!caps.length || words === words.toUpperCase()) return;
  const fix = (s) => (typeof s === "string" ? caps.reduce((t, c) => t.replace(new RegExp(`\\b${c}(?=s?\\b)`, "gi"), c), s) : s), on = (o, ...ks) => { for (const k of ks) if (o && o[k] != null) o[k] = Array.isArray(o[k]) ? o[k].map(fix) : fix(o[k]); };
  on(spec, "name", "one", "many", "places");
  for (const k of spec.kinds) { on(k, "one", "many"); on(k.def, "name", "plural"); }
  for (const x of [...spec.screens, ...spec.needs]) on(x, "name");
  for (const x of spec.cannot) on(x, "what", "does");
  for (const a of spec.asks) { on(a, "ask", "hint", "picked"); for (const c of a.choices) on(c, "name", ...(a.id === "places" ? ["key"] : [])); }
}
/** What the gap box asks for: the software, or the nearest piece to it with its question, and never nothing for words that want software. */
export const softwareFor = (words, how) => { const made = compose(words, how); return made && made.sure >= UNSURE ? made : closest(words, how) ?? made; };
/**
 * The nearest piece to what they said, where nothing else is: never the end of it. It is unsure, it says so, and it asks one thing first:
 * what each one is. Null where the words ask for something we don't do, or name nothing at all.
 */
/** Under this it asks what each one is before anything else. */
export const UNSURE = 0.5;
export function closest(words, { answers = {}, ...how } = {}) {
  const might = mightBe(words); if (!might) return null;
  const told = typeof answers.about === "string" ? answers.about.trim() : "", as = told || might[0] || null;
  const spec = (!told && compose(words, { ...how, answers })) || compose(words, { ...how, answers: { ...answers, about: as ?? "thing" } });
  if (!spec) return null;
  if (told) return spec;
  if (spec.asks[0]?.id === "about") return spec;
  const two = as ? twoSubjects(heard(words, { as }).t, as, might) : null;
  spec.sure = Math.min(spec.sure, 0.4);
  if (!as) spec.name = "Something new";
  if (spec.asks[0]?.id !== "about") spec.asks = [{ id: "about", ask: two ? "Which one do you want to keep?" : "What do you want to keep track of?", kind: "words", hint: "a job, a mold, a permit", choices: [...new Set(two ?? [spec.one, ...might])].filter((x) => x !== "thing").slice(0, 3).map((x) => ({ key: x, name: cap(several(x)) })), picked: as ? spec.one : "" }, ...spec.asks.filter((a) => a.id !== "states")].slice(0, MOST_ASKS);
  return spec;
}

const STEPS = [{ key: "work", states: ["To do", "Under way", "Done"] }, { key: "in_out", states: ["In", "Out"] }, { key: "good", states: ["Good", "Needs a look"] }];
const unitOf = (label) => { const u = /\b(hours?|days?|miles?|pounds?|lbs|tons?|gallons?|feet|inches|degrees|percent)\b/.exec(label.toLowerCase())?.[1]; return /\b(?:cost|price|fee|rent|deposit|value)\b/i.test(label) ? "$" : u ?? "units"; };
const hoursSaid = (t) => { const m = /\b(\d{1,2}) hours? (?:a|per|each) (?:day|shift)\b/.exec(t); return m && +m[1] > 0 && +m[1] <= 24 ? +m[1] : null; };
const rateSaid = (t) => { const m = /\$ ?(\d{1,4}(?:\.\d\d)?) (?:an|a|per|\/) ?(?:shop )?(?:hour|hr)\b/.exec(t); return m ? +m[1] : null; };

/** A label is whole words of theirs, and no scrap of the sentence it was cut from: not "nsurance", "s", "of tools" or "gone". */
const isWord = (label, t) => label.length > 2 && !/^(?:of|in|on|for|to|the|and|a|an|by|at|it|its|gone|lost|back|broke|broken)\b/.test(label) && new RegExp(`\\b${label.replace(/[^\w ]/g, ".")}\\b`, "i").test(t);
function nameOf(spec, h) {
  const place = spec.kinds.find((k) => k.is === "place"), many = cap(spec.many);
  if (spec.sort === "STOP") return place ? `${cap(place.one)} stops` : "What stops us";
  if (!place && spec.has.lane) return `${many} by ${(h.place?.noun ?? "person").replace(/^\w+[^s\W]s (?=\w+$)/, "")}`;
  if (spec.has.place && place) return `${many} by ${place.one.replace(/^\w+[^s\W]s (?=\w+$)/, "")}`;
  if (spec.money) return `What ${spec.many} made`;
  return many;
}

/** The screens and what needs somebody, from the parts it has. Worked out again after every change to them. */
export function finish(spec) {
  const r = spec.has, main = spec.kinds[0].def, place = spec.kinds.find((k) => k.is === "place"), many = cap(spec.many), S = [], open = r.state ? [{ p: r.state, op: "not", v: spec.done }] : [];
  if (r.lane && r.day) S.push({ id: "plan", name: "Plan", draws: "lanes", span: spec.span ?? "week" });
  if (spec.sort === "DROP" && r.day) S.push({ id: "run", name: "The day's run", draws: "run" });
  if (spec.money && r.price) S.push({ id: "made", name: "What they made", draws: "made" });
  if (r.state) S.push({ id: "board", name: "Board", draws: "board" });
  const when = r.expires ?? r.next ?? r.due ?? (r.lane ? null : r.day) ?? r.back;
  if (when) S.push({ id: "calendar", name: "Calendar", draws: "calendar", by: when, span: spec.span ?? "month" });
  if (r.why && (r.long || r.place)) S.push({ id: "why", name: "What causes it", draws: "why" });
  S.push({ id: "all", name: `All ${spec.many}`, draws: "rows" });
  if (place) S.push({ id: "places", name: cap(place.many), draws: "places" });
  const first = spec.first && S.find((s) => s.id === spec.first);
  spec.screens = first ? [first, ...S.filter((s) => s !== first)] : S;

  const lead = spec.lead ?? {}, Q = [], q = (id, name, all) => Q.push({ id, name, all: [...all, ...open] });
  if (r.lane && r.day) { q("wont", "Will be late", [{ p: "_late", op: "is", v: true }]); q("no_place", "Not planned yet", [{ p: "_loose", op: "is", v: true }]); }
  else if (r.due) q("late", "Late", [{ p: r.due, op: "<", v: "today" }]);
  if (r.due) q("due_soon", "Due soon", [{ p: r.due, op: ">=", v: "today" }, { p: r.due, op: "<=", v: `+${lead.due ?? 3}` }]);
  if (r.expires) { q("expired", "Run out", [{ p: r.expires, op: "<", v: "today" }]); q("expiring", "Runs out soon", [{ p: r.expires, op: ">=", v: "today" }, { p: r.expires, op: "<=", v: `+${lead.expires ?? 30}` }]); }
  if (r.next) { q("overdue", `Past its ${main.properties[r.next].means.split(" ").at(-1).replace(/_/g, " ")}`, [{ p: r.next, op: "<", v: "today" }]); q("next_up", `Coming up in ${lead.next ?? 14} days`, [{ p: r.next, op: ">=", v: "today" }, { p: r.next, op: "<=", v: `+${lead.next ?? 14}` }]); }
  if (r.back) q("not_back", "Should be back by now", [{ p: r.back, op: "<", v: "today" }, { p: r.holder, op: "filled" }]);
  if (spec.sort === "DROP" && r.day) { q("today", "To deliver today", [{ p: r.day, op: "<=", v: "today" }]); if (r.sign) Q.push({ id: "unsigned", name: "Delivered, nobody signed", all: [{ p: r.state, op: "in", v: spec.done }, { p: r.sign, op: "empty" }] }); }
  if (spec.sort === "VISIT" && r.day) q("today", "Today", [{ p: r.day, op: "<=", v: "today" }]);
  if (spec.sort === "QUOTE" && r.asked && r.sent) { q("unanswered", `Asked for over ${lead.asked ?? 2} days ago, not sent`, [{ p: r.asked, op: "<", v: `-${lead.asked ?? 2}` }, { p: r.sent, op: "empty" }]); q("no_word", `Sent over ${lead.sent ?? 7} days ago, no word`, [{ p: r.sent, op: "<", v: `-${lead.sent ?? 7}` }]); }
  if (spec.sort === "SAMPLE" && r.sent) q("no_word", `Sent over ${lead.sent ?? 10} days ago, no word`, [{ p: r.sent, op: "<", v: `-${lead.sent ?? 10}` }]);
  if (spec.sort === "CLAIM" && r.reported) q("open_long", `Open over ${lead.reported ?? 7} days`, [{ p: r.reported, op: "<", v: `-${lead.reported ?? 7}` }]);
  if (r.state && spec.bad.length) Q.push({ id: "bad", name: spec.bad.join(" or "), all: [{ p: r.state, op: "in", v: spec.bad }] });
  if (spec.money && r.price) Q.push({ id: "lost", name: "Lost money", all: [{ p: "_made", op: "<", v: 0 }] });
  spec.needs = Q;
  return spec;
}

/** What was asked for that this does not do, beside what it does. Each is kept as a part they asked for. */
function cannotOf(h, spec) {
  const out = [], no = (id, what, does) => out.push({ id, what, does }), F = h.facets, place = spec.kinds.find((k) => k.is === "place");
  if (spec.has.lane && spec.has.day) no("plans_itself", `It doesn't choose where a ${spec.one} goes or move one by itself.`, `You place each ${spec.one}. It adds up the hours and marks what won't make its day.`);
  if (spec.sort === "STOP") no("tells_itself", `It can't tell by itself that a ${place?.one ?? "machine"} stopped.`, "Whoever is there presses it down, with why.");
  if (F.has("money")) no("reads_time", "It doesn't read time sheets, or know which bill was for which job.", "You put the hours and bills on each one, and it shows how the rest is worked out.");
  if (spec.has.sign) no("draws_sign", "It doesn't take a signature drawn with a finger.", "It keeps the name of who signed, and the day.");
  if (spec.sort === "QUOTE") no("writes_quote", "It doesn't read the email they asked in.", "You add each one as it comes. A quote itself is written on the customer's page.");
  if (F.has("photo")) no("photos", "It doesn't keep photos yet.", "It keeps what you write about each one.");
  if (/\b(?:bar ?codes?|qr|scan\w*)\b/.test(h.t)) no("scans", "It doesn't scan codes yet.", "You find one by typing part of its name.");
  if (/\b(?:gps|map|routes?|best order|directions)\b/.test(h.t) && spec.sort === "DROP") no("routes", "It doesn't work out the best route.", "You put the stops in the order you drive them.");
  if (/\b(?:remind\w*|alerts?|notif\w*|texts? me|e-?mails? me|warn\w*|let me know|tell me)\b/.test(h.t)) no("sends", "It doesn't text or email anyone.", "What needs somebody is on Today every morning.");
  if (/\b(?:sensors?|plc|connected? to|live from|real ?time|temperature)\b/.test(h.t) && /\b(?:sensors?|plc|connect|live from)\b/.test(h.t)) no("sensors", "It isn't wired to the machine.", "Somebody writes the reading in.");
  return out.slice(0, 4);
}

// ── what their files can fill it with ──
const back = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) - days * 86400000).toISOString().slice(0, 10);
const LATELY = 14;
/**
 * Where it can start from: [{ key, name, n, rows(), offer }], the best first. Only what their files or Hubris already hold.
 * Work that is finished is never offered as work to do. The orders on the map were read from invoices, so each was billed: they are offered
 * only to see what jobs made, as done, on the day they were billed, and only when picked (offer).
 */
function sourcesOf(spec, ont, today) {
  const r = spec.has, id = spec.kinds[0].def.key, out = [], first = r.state ? spec.kinds[0].def.properties[r.state].choices[0] : null;
  if (!spec.kinds[0].new && ont.things(spec.of).length) return [];
  const src = (key, list, name, row, { state = first, offer = false } = {}) => { if (list.length) out.push({ key, offer, n: list.length, name: name(list.length), rows: () => list.map((x) => ({ ...row(x), ...(r.state && state ? { [r.state]: state } : {}) })) }); };
  const s = (n) => (n === 1 ? "" : "s");
  const orders = () => { const all = ont.things("order").filter((o) => o.date), last = all.reduce((m, o) => (o.date > m ? o.date : m), ""), cut = last && back(last, LATELY); return all.filter((o) => o.date > cut).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 60); };
  const itemOf = (o) => { const l = ont.linked(o, "holds"); return l.length === 1 ? l[0] : null; };
  if (spec.sort === "WORK" && ["job", "order"].includes(spec.one.split(" ").at(-1))) src("jobs", ont.things("job").filter((j) => j.status === "open"), (n) => `Your ${n} open job${s(n)}`, (j) => ({ [id]: j.job, ...(r.customer ? { [r.customer]: j.account } : {}), ...(r.item && j.item ? { [r.item]: j.item } : {}), ...(r.due && j.due ? { [r.due]: j.due } : {}), ...(r.price && j.price_usd != null ? { [r.price]: j.price_usd } : {}), ...(r.qty && j.qty != null ? { [r.qty]: j.qty } : {}) }));
  if (spec.money && spec.sort === "WORK" && spec.done.length && ["job", "order"].includes(spec.one.split(" ").at(-1))) src("orders", orders(), (n) => `Your ${n} newest billed order${s(n)}, as done`, (o) => { const l = r.item || r.qty ? itemOf(o) : null; return { [id]: `Order ${o.order}`, ...(r.finished ? { [r.finished]: o.date } : {}), ...(r.customer ? { [r.customer]: o.account } : {}), ...(r.price && o.total_usd != null ? { [r.price]: o.total_usd } : {}), ...(l && r.item ? { [r.item]: l.item } : {}), ...(l && r.qty && l.qty != null ? { [r.qty]: l.qty } : {}) }; }, { state: spec.done[0], offer: true });
  // what is on its way in from a supplier: a purchase order still open
  if (spec.sort === "DROP" && r.supplier) src("purchases", ont.things("purchase_order").filter((p) => p.open), (n) => `Your ${n} purchase order${s(n)} still to come`, (p) => ({ [id]: String(p._title), [r.supplier]: p.supplier, ...(r.item && p.item ? { [r.item]: p.item } : {}), ...(r.qty && p.qty ? { [r.qty]: p.qty } : {}), ...(r.day && p.due ? { [r.day]: p.due } : {}) }));
  if (spec.sort === "QUOTE") src("quotes", ont.things("quote").filter((q) => q.status === "open"), (n) => `Your ${n} open quote${s(n)}`, (q) => ({ [id]: `Quote ${q.quote}`, ...(r.customer ? { [r.customer]: q.account } : {}), ...(r.what && (q.what ?? q.item) ? { [r.what]: q.what ?? q.item } : {}), ...(r.price && q.total_usd != null ? { [r.price]: q.total_usd } : {}), ...(r.sent && q.date ? { [r.sent]: q.date } : {}) }));
  if (spec.sort === "QUOTE" && out.length && r.state) { const was = out[0].rows; out[0].rows = () => was().map((x) => ({ ...x, [r.state]: spec.kinds[0].def.properties[r.state].choices.find((c) => /^sent$/i.test(c)) ?? first })); }
  if (spec.sort === "PAPER" && r.supplier) src("suppliers", ont.things("supplier").slice(0, 200), (n) => `One for each of your ${n} suppliers`, (x) => ({ [id]: x.supplier, [r.supplier]: x.supplier }));
  else if (spec.sort === "PAPER" && r.customer) src("customers", ont.things("customer").slice(0, 200), (n) => `One for each of your ${n} customers`, (x) => ({ [id]: x.account, [r.customer]: x.account }));
  return out.slice(0, 3);
}
export function fillRows(spec, ont, today) {
  const out = { [spec.of]: [] }, place = spec.kinds.find((k) => k.is === "place");
  if (spec.fill?.from) out[spec.of] = sourcesOf(spec, ont, today).find((s) => s.key === spec.fill.from)?.rows() ?? [];
  if (place) out[place.id] = (spec.places ?? []).map((n) => ({ [place.def.key]: n, by: "software", ...(spec.figures.day_hours && Object.hasOwn(place.def.properties, "hours_a_day") ? { hours_a_day: spec.figures.day_hours } : {}) }));
  return out;
}

// ── the one shape everything after takes ──
const DRAWS = new Set(["lanes", "board", "calendar", "rows", "run", "made", "why", "places"]), OPS = new Set(["<", "<=", ">", ">=", "is", "in", "not", "empty", "filled"]);
export const MAX_SPEC = 24 * 1024;
export function checkSpec(spec) {
  const no = (say) => ({ say });
  if (!spec || typeof spec !== "object" || JSON.stringify(spec).length > MAX_SPEC) return no("That is more than one piece of software can hold.");
  if (!Array.isArray(spec.kinds) || !spec.kinds.length || spec.kinds.length > 4 || spec.kinds[0].id !== spec.of) return no("It needs one kind of thing it is about.");
  const known = Object.fromEntries(spec.kinds.map((k) => [k.id, k.def]));
  const kinds = [];
  for (const k of spec.kinds) {
    const c = checkKind({ ...k.def, id: k.id }, known);
    if (c.say) return c;
    kinds.push({ ...k, def: { id: k.id, ...c.kind.spec, links: c.kind.spec.links ?? [] } });
  }
  const props = kinds[0].def.properties, bad = Object.values(spec.has ?? {}).find((p) => !Object.hasOwn(props, p));
  if (bad) return no(`Nothing called ${bad} is kept on it.`);
  if (!spec.screens?.length || spec.screens.length > 10 || spec.screens.some((s) => !DRAWS.has(s.draws))) return no("It needs at least one screen Hubris can draw.");
  if ((spec.needs ?? []).some((q) => !Array.isArray(q.all) || q.all.some((c) => !OPS.has(c.op) || !(Object.hasOwn(props, c.p) || /^_(?:late|made|loose)$/.test(c.p))))) return no("One of the things that need somebody can't be worked out.");
  return { spec: { ...spec, kinds } };
}
