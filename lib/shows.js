/**
 * What a list or a board shows, in one plain sentence made from its rule and never from anybody's words (docs/build/BUILD.md, "The nearest I
 * have ready"), and the few words that decide which lists are worth showing for a sentence. Which lists are shown is never explained and
 * nothing is said about the sentence itself: word rules can't say what a sentence meant.
 *
 *   showsOf(own, { map, inputs })   "Customers with no order in over 60 days. On Today every morning.": what an owner reads before they open it
 *   ruleOf(own, { map, inputs })    the same to the letter, with every limit in it and what stands beside each name: for "How it's built"
 *   softShows(spec)                 the same of whole software (lib/compose.js): what they type in, what it shows them, and what it starts with
 *   softKeeps(spec)                 everything kept on each, and what it points out: for "How it's built"
 *   fitsWords(words, ruleOf)        -> 1 it may be shown; 0 lower down, the words say "not" and its rule doesn't; -1 not at all: it is the plain
 *                                   opposite, or it is about our own shelf and they ask about customers
 *
 * Pure.
 */
import { spelled } from "./own_intents.js";
import { itemNamed, ownSaid, toolOf, whenSaid } from "./own.js";
import { labelOf } from "./knobs.js";
import { lineOut, propSaid } from "./tool.js";
import { itemWords } from "./own_propose.js";
import { aiColumn } from "./worked_out.js";

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const and = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? "");
/** What a list does, as a sentence with no day before it: "customers with invoices past their due day, the most owed first". */
export const doesSaid = (own, map) => ownSaid(own, map).replace(/^[^:]{3,40}: /, "").replace(/\.$/, "");
/** What stands beside each name where the list's own figures are not columns. A count over every invoice they sent says so. */
const BESIDE = { days_since_order: "their last order and what they spent in the last year", days_past_usual: "their usual gap and their last order", spend_change_pct: "their last 4 weeks and their usual 4 weeks, in dollars", days_since_item: "the last day they bought it, and how many orders of it are in all your invoices, however old",
  item_fit_pct: "what they buy that its buyers buy too", days_to_pay: "their usual days to pay and what they owe now" };
/** Columns that count everything they sent, whatever stretch the list itself is of. */
const ALL_TIME = { orders: "orders in all your invoices", spend_usd: "what they have spent in all your invoices", sales_usd: "what it has sold in all your invoices", accounts: "customers in all your invoices", times_bought: "how many orders of it are in all your invoices", days_left: "days left", quantity: "how many units", lead_days: "how many days they take to arrive", change_pct: "how far up or down that is" };
const columnSaid = (p, id = null) => ALL_TIME[p] ?? (/^orders_with_/.test(p) ? `how many ${propSaid(p)}` : labelOf(p, id).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()).replace(/%/g, "percent"));
const whole = (item) => `${item.what}${item.what.includes(",") ? "," : ""}`;
/** Who has never bought an item and buys like its buyers: the share is of what they buy again and again (lib/own.js item_fit_pct). */
const fitSaid = (o) => `customers who have never bought ${whole(o.item)} where ${o.op === "over" ? "over" : "under"} ${o.value}% of what they buy again and again is also bought by the ones who do`;
const fitPlain = (o) => `Customers who have never bought ${whole(o.item)} though they buy ${o.op === "over" ? "some of the same things as the ones who do, the closest first" : "little of what the ones who do buy"}`;
/** The same rule in fewer words, its item, amounts and days carried over. What is let go here (a limit for typing slips, how much alike is alike) is in ruleOf. */
const PLAIN = [
  [/\b(customers(?: of the kind "[^"]*")?) that\b/gi, "$1 who"],
  [/^Customers with (.+?),? on an invoice, with no (.+?),? on any invoice, with an order in the last ([^,.]+)(?:, the most orders with .+ first)?$/, "Customers who bought $1, but never $2, and ordered in the last $3"],
  [/^Customers with (.+?),? on an invoice in the last ([^,.]+)/, (_, it, t) => `Customers who bought ${it}${it.includes(",") ? "," : ""} in the last ${t}`], [/, the most orders with .+ first$/, ", the most orders of it first"],
  [/^Customers with (.+?),? on an invoice before (\w+ \d+, \d{4}), with no .+? on any invoice since \2/, (_, it, d) => `Customers who bought ${it}${it.includes(",") ? "," : ""} before ${d}, and none since`],
  [/^Customers with (.+?),? on an invoice since (\w+ \d+, \d{4})/, (_, it, d) => `Customers who bought ${it}${it.includes(",") ? "," : ""} since ${d}`], [/, the (latest|earliest) (?:first|last) order first$/, ", the $1 first"],
  [/^Customers with only one item on every invoice, with an order in the last ([^,.]+)/, "Customers who have only ever bought one item, and ordered in the last $1"],
  [/^Customers with one order in all your invoices, the latest first order first/, "Customers who have ordered only once, the latest first"],
  [/^(Customers who bought .+,.+?) more than once, with none/, "$1, more than once, with none"], [/^(Customers with 3 orders or more of .+?),? with none of it in over /, "$1, but none in over "], [/,? with none of it in over /, ", but haven't in over "], [/, and ordering in the last year\b/, ", who have ordered in the last year"],
  [/^(Customers more than .+? past their own usual gap) between orders and quiet longer than they almost ever are, .+?\. Anyone silent over (.+?) is left off as long gone/, (_, a, d) => `${a.replace("more than", "over").replace("their own usual", "their usual")} between orders and quiet longer than they almost ever are. Left off after ${d.replace(/ days?$/, "")} silent days`],
  [/^Prices more than 1% under (.+?), the most money first(, less the ones you agreed)?\. Only what was bought in the last ([^,.]+), and .+$/, (_, what, less, t) => `Prices more than 1% under ${what}, from the last ${t}, the most money first${less ?? ""}`],
  [/, what you have paid the most extra for since first$/, ", the ones that cost you the most extra first"], [/^What you ordered and hasn't come/, "What you ordered that hasn't come"], [/, the least margin first$/, ", the lowest margin first"], [/, the most money in a year first$/, ", the most money a year first"],
  [/^(\d+ biggest customers .+?), each beside the (.+?) before where your invoices go back that far/, "Your $1, each beside the $2 before if your invoices go back that far"], [/^Top (\d+) customers whose /, "Those of your top $1 customers whose "],
  [/ where charge is false/, ""], [/, the most date first/, ", the latest first"],
  [/^Suppliers with orders that have arrived, the most days to arrive first/, "How many days each supplier's orders take to arrive, the slowest first"],
  [/^Order lines for (.+?), from the last ([^,.]+), what they come to and how many units, by item$/, "What $1 bought in the last $2, item by item: units and dollars"],
  [/^Orders since the start of last year, what they come to and how many, by month$/, "Your orders since the start of last year, month by month: how many, and what they come to"],
  [/^Orders from the last ([^,.]+), what they come to and how many, by month$/, "Your orders of the last $1, month by month: how many, and what they come to"],
];
const plainer = (rule) => PLAIN.reduce((s, [re, to]) => s.replace(re, to), rule);
const NAMES = new Set(["account", "customer", "item", "supplier", "order", "quote", "job"]);

function saidOf(own, { map, inputs = null } = {}) {
  const tool = own.recipe || own.tool ? toolOf(own, inputs) : null, b = tool?.blocks?.find((x) => ["table", "pivot"].includes(x.block));
  const things = (tool?.blocks ?? []).flatMap((x) => { const c = x.block === "calculation" && /^orders_with_/.test(x.name) ? (x.formula?.count?.where ?? []).find((w) => w.property === "code")?.value : null, it = c && itemNamed(c, inputs?.rows ?? []).item?.what; return it ? [[propSaid(x.name.slice(12)), it]] : []; });
  // an item is said by its whole name where the rule names it, and by the few words of it everywhere after
  const named = (s) => things.reduce((t, [short, whole]) => t.replace(`with ${short} on an`, `with ${whole}${whole.includes(",") ? "," : ""} on an`).replace(`with no ${short} on any`, `with no ${whole}${whole.includes(",") ? "," : ""} on any`).replace(new RegExp(`with ${short.replace(/[^\\w ]/g, "\\$&")}(?! \\(\\d)`, "g"), () => `with ${itemWords(whole)}`), s);
  const q = own.query, said = own.measure === "item_fit_pct" ? fitSaid(own) : own.measure === "days_since_item" && own.op === "over" ? doesSaid(own, map).replace(/^accounts that buy /, "accounts with 3 orders or more of ") : q && !own.line && !q.measures?.length && !q.group_by?.length && q.where.every((w) => lineOut({ property: w.field, ...w })) ? `${propSaid(q.table)} ${q.where.map((w) => lineOut({ property: w.field, ...w })).join(", ")}${q.sort?.[0] ? `, the ${(/_order$|_paid$|date$/.test(q.sort[0].by) ? { asc: "earliest", desc: "latest" } : { asc: "lowest", desc: "highest" })[q.sort[0].dir]} ${propSaid(q.sort[0].by).replace(/ %$/, "")} first` : ""}` : doesSaid(own, map);
  const rule = said.replace(/\baccounts\b/g, "customers").replace(/\baccount\b/g, "customer").replace(/^your /, "");
  const grid = b?.block === "pivot" && own.tool ? `, ${and(b.measures.map((m) => (m.op === "count" ? "how many" : m.op === "sum" ? (/_usd$/.test(m.property) ? "what they come to" : m.property === "qty" ? "how many units" : `their ${propSaid(m.property)}`) : propSaid(m.property))))}, by ${and(b.rows.map((r) => r.bucket ?? columnSaid(r.property ?? r).replace(/^customers? .*/, "customer")))}` : "";
  const first = own.tool && b?.block === "table" && b.sort?.[0] && !own.order ? /^(?:first|last)_order$|^last_sold$/.test(b.sort[0].by) ? `, the ${b.sort[0].dir === "asc" ? "earliest" : "latest"} ${propSaid(b.sort[0].by)} first` : `, the ${b.sort[0].dir === "asc" ? "least" : "most"} ${b.sort[0].by === "made_usd" ? "money made" : /_usd$/.test(b.sort[0].by) ? "money" : b.sort[0].by === "quantity" ? "units" : b.sort[0].by === "lead_days" ? "days to arrive" : propSaid(b.sort[0].by).replace(/ %$/, "")} first` : "";
  const beside = own.measure ? BESIDE[own.measure] : b?.block === "table" ? and((b.show ?? []).filter((p, i) => i || !NAMES.has(p)).map((p) => aiColumn(tool, p, columnSaid(p, own.recipe)))) : "";
  const day = own.every === 0 ? "Only when you open it." : `On Today ${whenSaid(own.every).toLowerCase().replace(/\b(mon|tues|wednes|thurs|fri|satur|sun)day/, cap)}.`;
  return { rule: named(`${cap(rule)}${grid}${first}`), beside: beside && named(beside), day };
}
export function ruleOf(own, how) { const { rule, beside } = saidOf(own, how); return `${rule}.${beside ? ` Beside each: ${beside}.` : ""}`; }
export function showsOf(own, how) {
  const { rule, day } = saidOf(own, how), only = /\. Only (?!what )[^]*$/.exec(rule)?.[0] ?? "";
  return `${own.measure === "item_fit_pct" ? fitPlain(own) : plainer(only ? rule.slice(0, -only.length) : rule)}${only}. ${day}`;
}

const WHAT = /^What /;
/** Whole software to the letter: everything kept on each, how it is looked at and what it points out. */
export function softKeeps(spec) {
  const main = spec.kinds.find((k) => k.id === spec.of) ?? spec.kinds[0], props = Object.entries(main.def.properties ?? {}).filter(([id]) => id !== main.def.key).map(([, p]) => `${p.means}${p.choices?.length ? ` (${p.choices.join(", ")})` : ""}`);
  const marks = (spec.needs ?? []).map((n) => n.name.toLowerCase());
  return `On each ${spec.one}: ${and(props)}. You look at them as ${and(spec.screens.filter((s) => !WHAT.test(s.name)).map((s) => (/^All /.test(s.name) ? "a list" : `a ${s.name.toLowerCase().replace(/^the /, "")}`)))}${spec.screens.filter((s) => WHAT.test(s.name)).map((s) => `, with a count of ${s.name.toLowerCase()}`).join("")}.${marks.length ? ` It points out: ${and(marks)}.` : ""}`;
}
/** What is worth saying of one of them, the most telling first: the part it plays (lib/compose.js PARTS) in a few words. */
const KEPT_ON = [["place", (s) => { const p = s.kinds.find((k) => k.is === "place")?.one; return p && `its ${p}`; }], ["customer", () => "its customer"], ["supplier", () => "its supplier"], ["item", () => "its item"], ["holder", () => "who has it"], ["who", () => "who is on it"], ["what", (s) => (s.sort === "CLAIM" ? "what is wrong" : "what it is")],
  ["day", (s) => (s.sort === "DROP" ? "the day it goes out" : s.sort === "VISIT" ? "the day it is" : "the day it's planned for")], ["due", () => "the day it's due"], ["back", () => "the day it's due back"], ["expires", () => "the day it runs out"], ["next", (s) => s.kinds[0].def.properties[s.has.next].means], ["sign", () => "who signed for it"], ["reported", () => "the day you heard"], ["asked", () => "the day they asked"], ["sent", () => "the day it was sent"],
  ["why", () => "why it happened"], ["long", (s) => (s.sort === "STOP" ? "how long it was down" : "since when")], ["where", () => "where it is"], ["qty", () => "how many"], ["hours", () => "its hours"], ["price", () => "its price"]];
/** In a plan the machine, the truck or the person and the day come before whose it is. */
const first = (spec, k) => Number(Boolean(spec.has.lane) && ["place", "day"].includes(k));
/** What needs somebody, as the end of "It shows you". */
const POINTS = { wont: () => "what will be late", no_place: () => "what isn't planned yet", late: () => "what is late", due_soon: () => "what is due soon", expired: () => "what has run out", expiring: () => "what runs out soon", not_back: () => "what should be back by now", today: (n) => (/deliver/i.test(n) ? "what goes out today" : "what is on today"),
  unsigned: () => "what nobody signed for", lost: () => "what lost money", overdue: (n) => `what is ${n.toLowerCase()}`, next_up: (n) => `what is ${n.toLowerCase()}`, open_long: (n) => `what has been ${n.toLowerCase()}`, unanswered: (n) => `what was ${n.toLowerCase().replace(", ", " and ")}`, no_word: (n) => `what was ${n.toLowerCase().replace(", ", " with ")}`, bad: (n) => `what is marked ${n}` };
const LONGEST = 25, count = (s) => s.split(/\s+/).length;
/** What they said themselves is kept on each, beside the parts every such thing has: "its vacation". */
const theirOwn = (spec) => { const main = spec.kinds.find((k) => k.id === spec.of) ?? spec.kinds[0], played = new Set([main.def.key, ...Object.values(spec.has)]); return main.new === false ? [] : Object.entries(main.def.properties ?? {}).filter(([id, p]) => !played.has(id) && p.means !== "the day it is about").map(([, p]) => (/^(?:its|the|how|who|what|whether|where|why) /.test(p.means) ? p.means : `its ${p.means}`)); };
/** People with nothing on each but a note, a price or their hours are no use to offer as a board (lib/nearest.js): "coatings guys". */
export const softSays = (spec) => spec.sort !== "PERSON" || spec.kinds[0].new === false || theirOwn(spec).length > 0 || KEPT_ON.some(([k]) => spec.has[k] && !["price", "hours", "qty"].includes(k));
/** Whole software, in a line or two: what they type in, what it shows them, and what is in it to begin with. */
export function softShows(spec) {
  const kept = [...theirOwn(spec), ...[...KEPT_ON].sort(([a], [b]) => first(spec, b) - first(spec, a)).filter(([k]) => spec.has[k]).map(([, f]) => f(spec)).filter(Boolean)], made = spec.screens.some((s) => s.id === "made"), why = spec.screens.some((s) => s.id === "why");
  const points = [...(made ? [`what each ${spec.one} made`] : why ? ["what causes them"] : []), ...(spec.needs ?? []).map((n) => POINTS[n.id]?.(n.name))].filter(Boolean);
  if (spec.sort === "PERSON") kept.forEach((k, i) => { kept[i] = k.replace(/^its /, "their "); });
  const one = spec.one === spec.many ? `${spec.many}, one at a time` : `each ${spec.one}`, keeps = spec.kinds[0].new === false;
  // nothing on each but how far along it is: then that is what it is for
  const steps = spec.has.state && spec.kinds[0].def.properties[spec.has.state].choices, marked = steps ? ` and mark ${steps.length > 3 ? "how far along it is" : `it ${steps.slice(0, -1).join(", ")} or ${steps.at(-1)}`}` : "";
  const say = (a, b) => `${keeps ? `Uses the ${spec.many} you already keep` : `You type in ${one}`}${a ? `, with ${and(kept.slice(0, a))}`.replace(/^, with how many$/, " and how many") : marked}. ${b ? `It shows you ${and(points.slice(0, b))}. ` : ""}${keeps ? "" : spec.fill ? `It starts with ${spec.fill.name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}.` : "It starts empty."}`.trim();
  return [[3, 2], [2, 2], [3, 1], [2, 1], [1, 1]].map(([a, b]) => say(Math.min(a, kept.length), Math.min(b, points.length))).find((s) => count(s) <= LONGEST) ?? say(Math.min(1, kept.length), 0);
}

// ── which lists are worth showing ──
const NO = "(?:not|no|zero|none|never|nobody|nothing|without|cannot|\\w+n't)", NOT = new RegExp(`\\b${NO}\\b`);
/** Said about themselves, not about what they ask for: "I have no idea who", "nobody tells me", "I never know". */
const ASIDE = /\b(?:no (?:idea|clue)|(?:do not|don't|doesn't|didn't|never|can't|cannot|couldn't|nobody|no one|nothing|not)(?: (?:ever|even|really|always|here|be able to|to))* (?:know|knows|sure|notice|notices|see|sees|tell|tells|say|says|chase|chases|check|checks|write|writes|remember|remembers|catch|catches|follow|follows|find|finds|have to|want|look|looks|until))\b/g;
/** Their words read for these few signs only: typed any way, less what is said about themselves. */
export const plainly = (words) => spelled(String(words ?? "")).toLowerCase().replace(/[’]/g, "'").replace(/\b(do|does|did|have|has|had|is|are|was|were|wo|ca|could|should|would)nt\b/g, "$1n't").replace(ASIDE, " ").replace(/\s+/g, " ");
const LATE = "(?:past due|over ?due|late|behind|ow(?:e|es|ed|ing)|open|outstanding|unpaid|delinquent|due)", DROPS = "(?:dropp?\\w*|slipp?\\w*|slow\\w*|shrink\\w*|fall\\w*|stopp?\\w*|quit\\w*|quiet|less|gone)", BUYS = "(?:buy|buys|buying|bought|order|orders|ordered|ordering|get|gets|take|takes)";
const near = (a, b, n = 3) => new RegExp(`\\b${a}\\b(?: [\\w'-]+){0,${n}} ${b}\\b`);
const NOT_LATE = near(NO, LATE), PAYS_WELL = /\b(?:on time|early|up to date|current on|paid up|promptly|in advance|right away)\b/, NOT_WELL = near(NO, "(?:on time|early|up to date|current|paid up|promptly|right away)", 5);
const NOT_DROPS = near(NO, DROPS), STILL = new RegExp(`\\b(?:still|keeps?|always) ${BUYS}\\b|\\b(?:active|loyal|steady)\\b`), NOT_BUYS = new RegExp(`\\b${NO}(?: [\\w'-]+){0,2} ${BUYS}\\b|\\b(?:stopp?ed|quit|quiet|lapsed|used to)\\b`), DID_BUY = new RegExp(`\\b${BUYS}\\b.{0,40}\\b(?:in|over|for) (?:the )?(?:last|past)\\b`);
const MORE = /\b(?:buying|spending|ordering|bought|spent|ordered|buy|spend|order) (?:\w+ ){0,2}more(?! than (?:\d|a |one))\b|\b(?:growing|grew|grown|growth|trending up|ramp\w* up|(?:tak|took)\w* off|pick\w* up|(?:way|big|huge|a lot) up|up (?:big|huge|a lot|a ton|lately|nicely|recently)|doubl(?:e|ed|es|ing)|tripl\w*|twice (?:as much|as many|their|what)|(?:bigger|larger) orders|expanding|on a tear|increas\w* (?:their|her|his) orders?|surg\w*|climbing|on the rise)\b/, LESS = /\b(?:less|fewer|smaller|half|shrink\w*|cut\w* back|slow\w* down|dropp?\w*|slipp?\w*)\b/;
/** A list's own sentence: about money late, about who stopped, about who does buy, buying less, buying more. */
const ABOUT = { late: /\bpast (?:their )?due\b|\bdays to pay\b|\bpay (?:late|slow)/, gone: /\bno order\b|\bnone of it\b|\bhaven't in over\b|\bnot sold\b|\bquiet\b|\bnot bought\b|\bpast (?:their (?:own )?)?usual\b/, lately: /\b(?:with an order|bought|ordered|sold|on an invoice)\b[^.]{0,80}? in the last\b/, less: /\b(?:below|under|less than|half) (?:of )?(?:their|its) (?:own )?usual\b|\bless\b/, more: /\b(?:above|over|more than) (?:their|its) (?:own )?usual\b/ };
export const PEOPLE = /^(?:(?:please|can|could|you|show|give|list|tell|find|see|i|we|me|us|want|need|to|a|the|all|my|our|every|each|any|get|know|of|which|what|new|old|big|biggest|good|best)\s+)*(?:customers?|accounts?|clients?|buyers?|who|whose|everyone who|anyone who)\b/;
/** Which end of a list, who owes whom, and whose price moved which way: what they asked for and what a list shows, 1 or -1 on each, 0 where nothing says. */
const END = (w) => Number(/\b(?:best|most|top|biggest|largest|highest|number one|fastest|strongest)\b/.test(w)) - Number(/\b(?:worst|least|bottom|smallest|lowest|slowest|weakest|un ?popular)\b/.test(w));
const WE_OWE = /\b(?:we|i|we're|i'm)(?: \w+){0,2} (?:owe|owing|behind on|late (?:on|paying))\b|\bowe(?:d)? (?:to )?(?:them|suppliers?|vendors?|the (?:bank|supplier|vendor))\b|\b(?:our|my) (?:own )?(?:bills|debts?|payables?)\b/, FELL = /\b(?:cheaper|(?:went|gone|go|going|came|come|coming) down|dropp?(?:ed|s|ing)?|lower(?:ed|ing|s)?|cut|cuts|cutting|fell|fallen|reduc\w*|decreas\w*)\b/, ROSE = /\b(?:up|rais\w*|rose|ris\w*|increas\w*|higher|more|hik\w*|jump\w*|climb\w*)\b/;
const THEY = /\b(?:suppliers?|vendors?|their prices?|costs?|materials?)\b/;
/** The plain question: is this list about what we hold or sell, and not about anybody who buys? */
const SHELF = /^(?:items|your items|materials|every item|what is running|stock)\b/i;

export function fitsWords(words, shows) {
  const w = plainly(words), rule = String(shows).split(" Beside each:")[0].toLowerCase(), about = (k) => ABOUT[k].test(rule);
  if (about("late") && (NOT_LATE.test(w) || (PAYS_WELL.test(w) && !NOT_WELL.test(w)))) return -1;
  if ((about("gone") || about("less")) && (NOT_DROPS.test(w) || (STILL.test(w) && !NOT_BUYS.test(w)))) return -1;
  if (about("gone") && DID_BUY.test(w) && !NOT.test(w) && !NOT_BUYS.test(w)) return -1;
  if (about("lately") && NOT_BUYS.test(w) && !/\bbut\b/.test(w)) return -1;
  if ((about("less") || about("gone")) && MORE.test(w) && !LESS.test(w) && !NOT.test(w)) return -1;
  if (about("more") && (LESS.test(w) || NOT_BUYS.test(w)) && !MORE.test(w)) return -1;
  if (SHELF.test(rule) && PEOPLE.test(w)) return -1;
  // the other end of the same list: the best sellers for the worst
  const end = END(w), its = END((/, the (\w+(?: one)?) (?:money|sold|units|orders|margin|made)\b/.exec(rule) ?? /\b(biggest|largest|best|slowest|least|most)\b/.exec(rule) ?? [""])[0]);
  if (end && its && end !== its && !NOT.test(rule) && /^(?:items|every item|what each item|your \d+ biggest|\d+ biggest|customers' |the \d+ biggest)/.test(rule)) return -1;
  // what we owe is no customer's invoice, and a cost that came down is none that rose
  if (WE_OWE.test(w) && !/\bsuppliers?\b/.test(rule)) return about("late") ? -1 : 0;
  if (/\bcost\b.*\brose\b/.test(rule) && THEY.test(w) && FELL.test(w) && !ROSE.test(w)) return -1;
  return NOT.test(w) && !NOT.test(rule) && !about("gone") && !about("late") ? 0 : 1;
}
