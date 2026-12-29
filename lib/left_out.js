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
import { asksThat } from "./ear.js";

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
const WORDS = `((?:(?!(?:${STOP})\\b)[a-z][a-z'-]*(?![\\w]))(?: (?!(?:${STOP})\\b)[a-z][a-z'-]*(?![\\w])){0,2})`, THE = "(?:(?:the|a|an|our|my|their|your|any|all|some|its|his|her|these|those) )*";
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
const HOW_DONE = /\b(?:pa(?:y|ys|id|ying)|sen(?:d|ds|t|ding)|ship(?:s|ped|ping)?|call(?:s|ed|ing)?|deliver(?:s|ed|ing)?|c[ao]m(?:e|es|ing)|order(?:ed|ing)|do(?:es|ne|ing)?|writ(?:e|es|ten|ing)|r[ua]n(?:s|ning)?)(?: (?:us|me|them|it|in|out))?$/;
const NUMBERS = new Set("zero one two three four five six seven eight nine ten eleven twelve dozen dozens half hundred hundreds thousand thousands million couple single double triple".split(" "));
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
  for (const s of it.suppliers) if (!said.includes(JSON.stringify(s))) out.push(s);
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
    // "pays by check" and "sent by mail" say how it is done, and narrow nothing
    if (m[1] === "by" && HOW_DONE.test(left.slice(0, m.index).trim())) continue;
    const [how, phrase] = part(m), not = phrase.split(" ").filter((w) => w.length > 2 && !NUMBERS.has(w) && !goes(w) && !/(?:ing|ed|ly)$/.test(w));
    if (!not.length || (/^(?:in|by|with|from)$/.test(how) && EMPTY.has(phrase.split(" ").at(-1)))) continue;
    const bare = not.join(" ");
    if (covered(not[0]) || !finds(own, left.replace(new RegExp(`(?:\\b${how.trim()} )?${THE}\\b${phrase}\\b`), " ").trim())) continue;
    keep(typed(/^(?:except|excluding|besides|other than|leaving out|not counting)$/.test(how) ? `${how} ${phrase}` : how === "in" || how === "near" || how === "outside" ? phrase : bare));
  }
  // "late invoices online": a last word on its own that nothing took, where the same list is found without it
  const last = LAST.exec(left)?.[1];
  if (last && last.length > 2 && !NUMBERS.has(last) && !goes(last) && !/(?:ing|ed|ly)$/.test(last) && finds(own, left.replace(new RegExp(` ${last} $`), " ").trim())) keep(typed(last));
}

/** { over, read }: the words of theirs a list has no use for (not in it, not on its row, not a way people ask for it, and the same list found without them), and how many it does. */
export function notRead(own, words, { inputs, asOf, shows = "", finds, intent = null, left = [], faint = false }) {
  const { asked: _a, item_named: _i, ...list } = own, it = namedIn(words, { inputs, asOf }), names = fold([...it.items.map((x) => x.what), ...it.accounts, ...it.suppliers, it.called?.word, it.kind, ...left].filter(Boolean).join(" ")).split(/[^a-z0-9]+/).map(stem);
  const text = spelled(words), said = JSON.stringify(list), its = new Set([...fold(`${said.replace(/_/g, " ")} ${shows}`).split(/[^a-z0-9]+/).map(stem), ...names]);
  // how it is done ("by check") is no part of any list, however often people say the word
  const how = new Set([...` ${fold(text)} `.matchAll(/ by ([a-z]{3,})(?= )/g)].filter((m) => HOW_DONE.test(` ${fold(text)} `.slice(0, m.index).trim())).map((m) => m[1]));
  const beside = new Set(it.beside.flatMap((s) => fold(s).split(/[^a-z0-9]+/).map(stem)));
  const plain = (w) => !/[a-z]{3}/.test(w) || ANY_BUSINESS.test(w) || EMPTY.has(w) || new RegExp(`^(?:${STOP})$`).test(w) || SMALL.has(w) || NUMBERS.has(w) || its.has(stem(w.replace(/'s$/, ""))) || (!how.has(w) && intent && asksThat(intent, w)) || ALSO.some(([is, as]) => as.split(" ").some((a) => stem(a) === stem(w)) && is.split(" ").some((p) => said.includes(p)));
  // the day it starts from and how often are the row's to say, not words of what they asked for
  const day = sinceSaid(text, asOf), said1 = (day ? fold(text).replace(fold(day.words), " ") : fold(text)).replace(DATE, " ").replace(HOW_OFTEN, " ");
  const all = [...new Set(said1.split(/[^a-z0-9']+/).filter((w) => /[a-z]{3}/.test(w) && !SMALL.has(w) && !EMPTY.has(w) && !new RegExp(`^(?:${STOP})$`).test(w) || names.includes(stem(w))))];
  // "Halvard went up and I missed it. Which suppliers went up?": what is asked is the question, where the same list is found from it alone
  const parts = String(words).split(/(?<=[.?!])\s+/), questions = parts.filter((p) => /\?$/.test(p.trim())).join(" "), told = questions && questions !== String(words).trim() && finds(own, questions) ? new Set(fold(spelled(questions)).split(/[^a-z0-9']+/)) : null;
  const over = all.filter((w) => !plain(w) && (!told || told.has(w)) && (faint || how.has(w) || finds(own, text.replace(new RegExp(`\\b${w.replace(/'/g, "['’]")}\\b`, "gi"), " ").replace(/\s+/g, " ").trim())));
  // what they do ("owes", "buys") and how they rank it ("biggest") end a phrase everywhere else, and here they are words the list goes by
  const does = new Set(fold(text).split(/[^a-z0-9']+/).filter((w) => !all.includes(w) && ((DOES.test(w) && intent && asksThat(intent, w)) || (RANKS.test(w) && its.has(stem(w))))).map(stem));
  return { over, read: all.length - over.length + does.size };
}
/**
 * What in their words nothing in this list answers for: a word that is not in its rule or its name, is no name of theirs it goes by, and is not
 * how people ask for it again and again. Unlike notRead, a word is not let off for having changed which list was found: it may have changed it
 * for the worse. A word that turns an ask around ("off", "barely", "never", "late") is answered for only by a rule that turns the same way, and a
 * rule about who has not is no answer to words that never say not. [] is the only reading that lets a list be opened straight away (lib/nearest.js).
 */
export function unread(own, words, { inputs, asOf, shows = "", intent = null, left = [] }) {
  const { asked: _a, item_named: _i, every: _e, ...list } = own, it = namedIn(words, { inputs, asOf }), said = JSON.stringify(list), text = fold(spelled(words)), rule = fold(`${shows.replace(/ On Today .*$/, "")} ${own.name}`);
  const roots = (s) => fold(s).split(/[^a-z0-9]+/).filter(Boolean).flatMap((w) => [stem(w), plainForm(w)]), goesBy = (x) => said.includes(JSON.stringify(x.code ?? x.what)) || rule.includes(fold(x.what)) || rule.includes(fold(x.what.split(",")[0])), its = new Set([...roots(`${said.replace(/_/g, " ")} ${rule}`), ...roots([...it.items.filter(goesBy).map((x) => x.what), ...it.accounts, ...it.suppliers, it.called?.word, it.kind].filter(Boolean).join(" "))]);
  // the days, the stretch of time and the date it starts from are the row's to say: what it doesn't go by is in left already
  const day = sinceSaid(text, asOf), u = unitsSaid(text), rest = [day?.words, u.days, u.period, u.pct, u.top].filter(Boolean).reduce((t, x) => t.replace(fold(x), " "), text).replace(DATE, " ").replace(HOW_OFTEN, (m) => (BY_MONTH.test(said) && /month/.test(m) ? " " : m));
  const out = left.map(String), saidNo = TURNS[0][0], all = [...new Set(rest.split(/[^a-z0-9']+/).filter((x) => /[a-z]{2}/.test(x)))];
  for (const w of all) {
    const turn = TURNS.find(([re]) => re.test(w));
    if (turn ? turn[1].test(rule) : JOINS.has(w) || NUMBERS.has(w) || its.has(stem(w)) || its.has(plainForm(w)) || ANY_BUSINESS.test(w) || (!TIME.test(w) && intent && asksThat(intent, w, OFTEN)) || ALSO.some(([is, as]) => as.split(" ").some((a) => stem(a) === stem(w)) && is.split(" ").some((p) => said.includes(p)))) continue;
    out.push(w);
  }
  if (/\b(?:no|not|never|none|haven't|hasn't)\b/.test(rule) && !all.some((w) => saidNo.test(w) || w === "never")) out.push("not");
  // "this year" starts on a day of the calendar, and a list of the last 365 days starts on another
  const span = SPAN.exec(text)?.[0];
  if (span && !/\bsince\b/.test(rule) && !fold(shows).includes(span)) out.push(span);
  // set against another time ("slower than last year"), or on a day of the week no list goes by
  const against = /\bthan (?:(?:the|this|in|at) )*(?:last|this|same) (?:week|month|quarter|year|time)\b|\bthan (?:in |a )?(?:\w+ (?:days?|weeks?|months?|years?) ago|before)\b/.exec(text)?.[0], day1 = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|\b(?:yesterday|tomorrow|tonight)\b/.exec(text)?.[0];
  if (against && !/\b(?:usual|before)\b/.test(rule)) out.push(against);
  if (day1 && !rule.includes(day1)) out.push(day1);
  // what we billed is no supplier's bill
  if (WE_BILLED.test(text) && /\bsupplier bill/.test(rule)) out.push("we billed");
  // laid out by customer, by item or by month, for words that name no such thing
  for (const [by, says] of BY) if (new RegExp(`\\bby ${by}\\b`).test(rule) && !says.test(text)) out.push(`by ${by}`);
  return [...new Set(out)];
}
/** So many of an ask's own lessons say a word before it is one people ask for it with. */
const OFTEN = 3;
const SPAN = /(?<!\b(?:in|over|for|during) the )\b(?:this|last) (?:week|month|quarter|year)\b/, WE_BILLED = /\bwe (?:\w+ )?(?:bill|charge|invoice)(?:e?d)?\b/;
/** One verb however it is said: "buying", "bought" and "buys" are one word. */
const plainForm = (w) => ({ bought: "buy", sold: "sell" })[w] ?? (w.length > 4 ? w.replace(/(?:ing|ed|es|e|s)$/, "") : w.replace(/s$/, ""));
const TIME = /^(?:days?|weeks?|months?|quarters?|years?|lately|recently)$/;
/** Words that turn an ask around, each with what a rule says when it turns the same way. */
const TURNS = [
  [/^(?:no|not|none|nobody|nothing|zero|without|cannot|\w+n't|off|away|stop\w*|quit\w*|gone|gave|lost|drop\w*)$/, /\b(?:no|not|never|none|haven't|hasn't|quiet|stopped|silent|past|unpaid|due|owes?)\b/],
  // "not in 90 days" is not never
  [/^never$/, /\bnever\b/],
  [/^(?:barely|hardly|scarcely|least|less|fewer|down|small\w*|low\w*|worst|bottom|slowest|weakest)$/, /\b(?:less|fewer|below|under|least|smallest|lowest|lower|slowest|not)\b/],
  [/^(?:more|most|up|top|best|big\w+|larg\w+|high\w*|heav\w+)$/, /\b(?:more|most|above|over|biggest|top|best|highest|rose|raised|went up)\b/],
  [/^(?:late|overdue|behind)$/, /\b(?:late|past|due|behind)\b/], [/^slow(?:er|ly)?$/, /\b(?:slow|slowest|late|past|over)\b/], [/^back$/, /\b(?:back|returned)\b/], [/^out$/, /\b(?:out|unpaid|due)\b/],
  [/^(?:lately|recently)$/, /\b(?:last|since|usual)\b/], [/^(?:only|except|excluding|besides|but|instead|other|still)$/, /\b(?:only|but|never|no|not|except)\b/],
];
const BY = [["customer", /\b(?:customer|account|client|buyer|who|whom|shop)s?\b/], ["item", /\b(?:item|product|part|goods|sku|what|which)s?\b/], ["month", /\bmonth/]];
/** What joins the words of a request and says nothing of it: who asks, whom or what it is of, and asking itself. */
const JOINS = new Set("a an the and or so of for in on at by to from with as than then that this these those there it its is are was were be been being am do does did done have has had having i we you they he she me us them my our your their his her who whom whose which what when where how much many all any every each some everyone everybody anyone anybody someone somebody one ones people person folks customer customers account accounts client clients buyer buyers please show give list tell see want need can could would will should i'm we're they're who's what's that's there's i'd we've i've now today right just really currently".split(" "));
/** What anybody calls the ones who buy from them, whatever trade they are in. "Plumbers" is a trade, and narrows. */
const ANY_BUSINESS = /^(?:shop|store|place|outfit|business|businesse|companie|company|firm|dealer|folk)s?$/;
const RANKS = /^\w{2,}est$/;
const DOES = /^(?:money$|ow|pay|paid|buy|bought|sell|sold|order)/;
const SMALL = new Set("about after ago all almost also always am another anybody anyone around away back because been before being between both came come comes could did does doing done down each else even ever every everybody everyone from gets getting give gives going gone had has have having hey him his how i'd i'll i'm i've into its itself keep keeps kind know knows last least less like likes little look looks lot made make makes many maybe might mine more most much must myself nobody none off okay once only other ought ours out over own please probably put quite rather really right said same say says see seem seems should since some somebody someone something soon sort still such sure take takes than that's them then there there's these they're thing think this those though through till too try trying under until upon usually very want wants wasn't way well went were what's where which while who's why will with within without would yes yet you're".split(" "));
