/**
 * What a list leaves out of what was asked (docs/build/BUILD.md): "late invoices since March" can be shown the late
 * invoices, which do not go by March, and the row says so before it is opened: "This one doesn't go by March."
 *
 *   leftOut(own, words, { inputs, asOf, shows, finds })  -> ["March", "Larkin Machine"]: what they said and this list does not go by, [] for none
 *        shows: what its row says it shows. finds(own, text): whether the same list is found for other words
 *
 * Two readings. What the readers of the words are sure of (lib/figures_said.js, lib/own_propose.js): a day, a stretch of
 * time, a percent, a top so many, dollars, a day of the week, and an item, a customer or a kind of customer of theirs.
 * And what narrows a request by where it stands, known or not: "in Ohio", "by profit", "with a phone number", "except
 * Kestrel", "wholesale customers", "who bought sandpaper", a number or a date nothing read. Those are said where the
 * list holds no such word and the same list is found without them, so no list of words to notice is kept here. Whether
 * the list goes by it is read off the list itself, never off how it was found.
 *
 * Pure: no clock, no storage, no network.
 */
import { figuresSaid, sinceSaid, unitsSaid } from "./figures_said.js";
import { fold, spelled } from "./own_intents.js";
import { codesOf } from "./tool.js";
import { itemWords, namedIn } from "./own_propose.js";

/** Lists that set the last 4 weeks beside the 4 weeks before: "this month" is what they go by. */
const FOUR_WEEKS = /"(?:spend_change_pct|last_4_weeks_usd)"/;
/** Lists laid out month by month show any month or year asked about. */
const BY_MONTH = /"bucket":"month"|"month_by_month"/;
const NUMBER = /(?<![\w.])\d+(?:\.\d+)?(?![\w.])/g;
const DOLLARS = /\$\s?(\d[\d,]*(?:\.\d+)?)\s?(k\b|grand\b)?/gi;

const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
/** A date said any way: "in march", "q1", "2025", "this spring", "before 3/1", "since last year". */
const DATE = new RegExp(`\\b(?:since|before|after|until|till|in|for|during|of|from|by|on|this|last|next)(?: the)?(?: (?:early|late|mid|this|last|next|end of|start of|beginning of))*? (?:(?:${MONTHS})(?: \\d{1,2}(?:st|nd|rd|th)?)?(?: 20\\d\\d)?|spring|summer|fall|autumn|winter|q[1-4](?: 20\\d\\d)?|20\\d\\d|\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?)(?![\\w/-])|\\bsince (?:last|this) (?:year|quarter|month|week)\\b|\\bq[1-4](?: 20\\d\\d)?(?![\\w])|(?<![\\w$/-])20[12]\\d(?![\\w/-])`, "g");
const HOW_OFTEN = /(?<=\w )(?:(?:every|each) (?:week|month|quarter|year)|weekly|monthly|quarterly|yearly|twice|(?:\d+|two|three|four|five|six|ten) times)\b/g;
/** Words that end a phrase: what joins one part of a request to the next, and what people do. */
const STOP = "who|whom|whose|that|which|what|when|and|or|but|for|in|on|at|by|to|of|from|with|without|since|over|under|above|below|before|after|until|except|excluding|not|no|this|last|next|every|each|please|thanks|thank|we|i|you|they|it|he|she|us|me|them|is|are|was|were|be|been|has|have|had|do|does|did|will|can|could|should|would|owe|owes|owed|buy|buys|bought|buying|order|orders|ordered|ordering|pay|pays|paid|paying|sell|sells|sold|selling|haven't|hasn't|isn't|aren't|don't|doesn't|didn't|so|if|then|than|more|less|again|anymore|lately|recently|yet|now|today|still|also|first|instead|either|too|right|just|a lot|the most|the least|most|least|often|always|never|ever|as|much|per|like|than|while|\\d+";
const WORDS = `((?:(?!(?:${STOP})\\b)[a-z][a-z'-]*)(?: (?!(?:${STOP})\\b)[a-z][a-z'-]*){0,2})`, THE = "(?:(?:the|a|an|our|my|their|your|any|all|some|its|his|her|these|those) )*";
/** Where a word narrows what is asked: after these, before the people or the things, and as what was bought. */
const NARROWS = [
  [new RegExp(`\\b(in|near|around|outside|from|with|by|per|except|excluding|besides|other than|leaving out|not counting|sorted by|ranked by|grouped by|through|via) ${THE}${WORDS}`, "g"), (m) => [m[1], m[2]]],
  [new RegExp(`\\b(?:buys?|bought|buying|sells?|sold|orders?|ordered|ordering|takes?|took|taking|uses?|for|of) ${THE}${WORDS}`, "g"), (m) => ["", m[1]]],
  [new RegExp(`\\b(?!(?:${STOP})\\b)([a-z][a-z-]+) (?:customers?|accounts?|clients?|buyers?|suppliers?|vendors?|items?|products?|invoices?)\\b`, "g"), (m) => ["", m[1]]],
];
/** What says nothing of its own however it stands, and turns of speech that hold no place, person or thing. */
const EMPTY = new Set("goods stock the a an our my your their his her its any all some same other these those few many good old new current existing actual regular own whole real stuff things thing something anything everything nothing one ones way time times while row total general order stock hand full person advance bulk door trouble debt arrears money cash system books files data house office shop business company people person folks guys customer customers account accounts client clients buyer buyers supplier suppliers vendor vendors item items product products invoice invoices bill bills list report hand now then far mistake name names amount list show give tell find see want need know let get us me them example sure how much long there here dollar dollars sales revenue spend months weeks days years ages ago best biggest top worst different others lot lots recent unpaid open late longest".split(" "));
/** How things stand, and no place or thing: "returns are out of control", "costs are through the roof". A name keeps its capital ("are out of Ohio"). */
const HOW_IT_STANDS = /\b(?:is|are|was|were|get|gets|getting|got|gotten|been|be|seems?|goes|going|gone) (?:\w+ )?(?:out of|through|off|over|under|up|down) (?:the |my |our )?([a-z]+)\b/g;
/** Where a last word stands on its own: after what is asked for, whom it is about, or how lately. */
const LAST = new RegExp(`\\b(?:customers|accounts|clients|buyers|suppliers|vendors|items|products|sellers|payers|invoices|bills|orders|returns|sales|us|me|them|lately|recently|today|anymore|yet) (?!(?:${STOP})\\b)([a-z][a-z-]+) $`);
/** A property by the words people use for it, so "by vendor" is what a list by supplier goes by. */
const ALSO = [["account", "customer client buyer shop"], ["supplier", "vendor"], ["item", "product part goods code sku line"], ["usd", "dollar dollars revenue sales spend spending value amount money total volume size biggest"], ["qty units", "quantity quantities count volume units many"], ["margin", "profit profits markup profitability cost costs"], ["due", "age days overdue date"], ["date", "day days date recent"], ["month", "month months"], ["week", "week weeks"], ["year", "year years"], ["open_usd late_usd left_usd past_due_usd past", "balance owed balances debt"], ["kind", "type kind"], ["price unit_price_usd supplier_rises cost", "price prices"], ["cost unit_cost_usd supplier_rises", "cost costs"]];
const stem = (w) => w.replace(/'s$/, "").replace(/(?:ies)$/, "y").replace(/(?:es|s)$/, "").slice(0, 7);

export function leftOut(own, words, { inputs, asOf, shows = "", finds = null }) {
  const { asked: _a, name: _n, item_named: _i, every: _e, ...list } = own, said = JSON.stringify(list), text = spelled(words), out = [];
  // how many rows a list shows is no day and no percent of its own
  const numbersOf = (s) => [...s.matchAll(NUMBER)].map((m) => Number(m[0])), numbers = numbersOf(said.replace(/"limit":\d+/g, "")), has = (n, slack = 0) => numbers.some((x) => Math.abs(x - n) <= slack);
  // a day it starts from; the words that said it say no stretch of time as well
  const since = sinceSaid(text, asOf);
  if (since && !said.includes(since.day)) out.push(since.name);
  const rest = since ? since.rest : text, f = figuresSaid(rest), u = unitsSaid(rest);
  // "the last 90 days" is kept as the 89 before the last day
  const goes = (n) => has(n, 1.5) || (n >= 28 && n <= 31 && FOUR_WEEKS.test(said));
  if (u.days) { if (!goes(f.days)) out.push(u.days); }
  else if (u.period && !goes(f.period) && !BY_MONTH.test(said)) out.push(/\d/.test(u.period) ? `the ${u.period}` : u.period);
  if (u.pct && !has(f.pct)) out.push(u.pct);
  if (u.top && !numbersOf(said).includes(f.top)) out.push(u.top);
  for (const m of String(words).matchAll(DOLLARS)) { const n = Number(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1); if (!has(n)) out.push(`$${n.toLocaleString("en-US")}`); }
  if (u.weekday && own.every !== f.weekday) out.push(u.weekday);
  const it = namedIn(words, { inputs, asOf });
  for (const x of it.items) if (!codesOf(x.code).some((c) => said.includes(JSON.stringify(c).slice(1, -1)))) out.push(itemWords(x.what));
  for (const who of it.accounts) if (!said.includes(JSON.stringify(who))) out.push(who);
  if (it.called && !said.includes(it.called.word)) out.push(it.called.names.length === 1 ? it.called.names[0] : it.called.word);
  if (it.kind && !fold(said).includes(fold(it.kind))) out.push(it.kind);
  if (finds) narrows(own, words, { inputs, said, shows, finds, since, it, has, out, u, figures: f });
  return [...new Set(out)];
}

/** What narrows the request by where it stands and the list does not hold, written onto out. */
function narrows(own, words, { inputs, said, shows, finds, since, it, has, out, u, figures }) {
  const text = ` ${String(words).toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9'$/.%-]+/g, " ").replace(/[.](?!\d)/g, " ").replace(/\s+/g, " ").trim()} `, had = new Set(), keep = (w) => { if (!had.has(w)) { had.add(w); out.push(w); } };
  // as they typed it, their capitals and all
  const typed = (w) => new RegExp(w.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[^\\w]+"), "i").exec(String(words))?.[0] ?? w.trim();
  const covered = (w) => out.some((o) => fold(o).split(" ").some((x) => stem(x) === stem(w)));
  let left = since ? text.replace(` ${since.words} `, " ") : text;
  // the dates and how often: every way of saying them is known, so one the list doesn't go by is always said
  for (const m of [...left.matchAll(DATE)]) {
    const w = m[0].trim(), bare = w.replace(/^(?:since|before|after|until|till|in|for|during|of|from|by|on)(?: the)? /, "");
    left = left.replace(m[0], " ");
    // the day it starts from was read above, however it was written
    if (since && /^since /.test(w)) continue;
    if (BY_MONTH.test(said) && !/^(?:since|before|after|until|till)\b/.test(w)) continue;
    if (/^since (?:last|this) /.test(w) || !out.some((o) => fold(o).includes(bare) || bare.includes(fold(o)))) keep(typed(/^(?:before|after|until|till|since) /.test(w) ? w : bare));
  }
  for (const m of [...left.matchAll(HOW_OFTEN)]) { left = left.replace(m[0], " "); if (!fold(own.name).includes(m[0]) && !(/month/.test(m[0]) && BY_MONTH.test(said)) && !(/twice/.test(m[0]) && has(2)) && !(/^\d+ times/.test(m[0]) && has(parseInt(m[0], 10)))) keep(typed(m[0])); }
  // "who bought gloves on Tuesdays" is about the day they bought, and a list set to show on Tuesdays doesn't go by it
  const day = /\b(?:buys?|bought|orders?|ordered|sells?|sold|pays?|paid|came|comes?)\b[^,]*\bon (?:a )?((?:mon|tues|wednes|thurs|fri|satur|sun)days?)\b/.exec(left);
  if (day && !covered(day[1])) { keep(typed(day[1])); left = left.replace(day[1], " "); }
  for (const m of [...left.matchAll(HOW_IT_STANDS)]) if (typed(m[1]) === m[1]) left = left.replace(m[0], " ");
  // what the list holds: its own parts, the words on its row, and its items by name
  const codes = [...new Set((inputs.rows ?? []).filter((r) => r.code && said.includes(JSON.stringify(r.code).slice(1, -1))).map((r) => r.what))];
  const holds = fold(`${said.replace(/_/g, " ")} ${shows} ${own.name} ${codes.join(" ")} ${it.kind ?? ""}`), its = new Set(holds.split(" ").map(stem));
  const goes = (w) => EMPTY.has(w) || its.has(stem(w)) || covered(w) || ALSO.some(([is, as]) => as.split(" ").some((a) => stem(a) === stem(w)) && is.split(" ").some((p) => said.includes(p)));
  // "welding wire and gloves": a second item, by a word their items have, or by where it stands
  const sold = new Set((inputs.rows ?? []).flatMap((r) => fold(r.what).split(" "))), both = /\b(?:and|or|plus) (?:the |our )?([a-z][a-z-]+)(?= |$)/.exec(left), bought = /\b(?:buys?|bought|orders?|ordered|takes?|gets?) (?:[a-z-]+ ){1,3}(?:and|or|plus) (?:the |our )?[a-z][a-z-]+ $/.test(left);
  if (both && (sold.has(both[1]) || bought) && !goes(both[1]) && finds(own, left.replace(both[0], " "))) keep(both[1]);
  // a number no reader took and the list doesn't hold, but the size in an item's name
  const read = new Set([figures.days && u.days, u.pct, u.top, figures.period && u.period].filter(Boolean).flatMap((x) => [...x.matchAll(NUMBER)].map((m) => Number(m[0]))));
  for (const m of left.matchAll(/(?<![\w$/.-])((?:over|under|above|below|more than|less than|fewer than|at least|at most|up to) )?(\d[\d,]*(?:\.\d+)?)(k| grand)?( [a-z]+)?(?![\w/%-])/g)) {
    const n = Number(m[2].replace(/,/g, "")) * (m[3] ? 1000 : 1);
    if (!(n > 0) || read.has(n) || has(n, 1.5) || its.has(stem(m[2])) || covered(m[2])) continue;
    keep(typed(m[1] ? `${m[1]}${m[2]}${m[3] ?? ""}` : `${m[2]}${m[3] ?? ""}${m[4] && !new RegExp(`^ (?:${STOP})$`).test(m[4]) ? m[4] : ""}`));
  }
  // and what narrows it by where it stands, where the same list is found without it
  const named = it.items.length > 0 || Boolean(it.called);
  for (const [i, [re, part]] of NARROWS.entries()) for (const m of left.matchAll(re)) {
    // "aluminium paint buyers": beside an item it found, another word is the owner's way of saying that item
    if (i === 2 && named) continue;
    const [how, phrase] = part(m), not = phrase.split(" ").filter((w) => !goes(w) && !/(?:ing|ed|ly)$/.test(w));
    if (!not.length || (/^(?:in|by|with|from)$/.test(how) && EMPTY.has(phrase.split(" ").at(-1)))) continue;
    const bare = not.join(" ");
    if (covered(not[0]) || !finds(own, left.replace(new RegExp(`(?:\\b${how.trim()} )?${THE}\\b${phrase}\\b`), " ").trim())) continue;
    keep(typed(/^(?:except|excluding|besides|other than|leaving out|not counting)$/.test(how) ? `${how} ${phrase}` : how === "in" || how === "near" || how === "outside" ? phrase : bare));
  }
  // "late invoices online": a last word on its own that nothing took, where the same list is found without it
  const last = LAST.exec(left)?.[1];
  if (last && !goes(last) && !/(?:ing|ed|ly)$/.test(last) && finds(own, left.replace(new RegExp(` ${last} $`), " ").trim())) keep(typed(last));
}
