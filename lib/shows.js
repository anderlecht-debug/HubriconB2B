/**
 * What a list or a board shows, in one plain sentence made from its rule and never from anybody's words (docs/build/BUILD.md, "The nearest I
 * have ready"), and the few words that decide which lists are worth showing for a sentence. Which lists are shown is never explained and
 * nothing is said about the sentence itself: word rules can't say what a sentence meant.
 *
 *   showsOf(own, { map, inputs })   "Customers with no order in over 60 days. Beside each: ... . On Today every morning."
 *   softShows(spec)                 the same of whole software (lib/compose.js): what is kept in it, and that it starts empty
 *   fitsWords(words, shows)         -> 1 it may be shown; 0 lower down, the words say "not" and its rule doesn't; -1 not at all: it is the plain
 *                                   opposite, or it is about our own shelf and they ask about customers
 *
 * Pure.
 */
import { spelled } from "./own_intents.js";
import { itemNamed, ownSaid, toolOf, whenSaid } from "./own.js";
import { labelOf } from "./knobs.js";
import { lineOut, propSaid } from "./tool.js";
import { itemWords } from "./own_propose.js";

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
/** Who has never bought an item and buys like its buyers: the share is of what they buy again and again (lib/own.js item_fit_pct). */
const fitSaid = (o) => `customers that have never bought ${o.item.what}${o.item.what.includes(",") ? "," : ""} where ${o.op === "over" ? "over" : "under"} ${o.value}% of what they buy again and again is what its buyers buy`;
const NAMES = new Set(["account", "customer", "item", "supplier", "order", "quote", "job"]);

export function showsOf(own, { map, inputs = null } = {}) {
  const tool = own.recipe || own.tool ? toolOf(own, inputs) : null, b = tool?.blocks?.find((x) => ["table", "pivot"].includes(x.block));
  const things = (tool?.blocks ?? []).flatMap((x) => { const c = x.block === "calculation" && /^orders_with_/.test(x.name) ? (x.formula?.count?.where ?? []).find((w) => w.property === "code")?.value : null, it = c && itemNamed(c, inputs?.rows ?? []).item?.what; return it ? [[propSaid(x.name.slice(12)), it]] : []; });
  // an item is said by its whole name where the rule names it, and by the few words of it everywhere after
  const named = (s) => things.reduce((t, [short, whole]) => t.replace(`with ${short} on an`, `with ${whole}${whole.includes(",") ? "," : ""} on an`).replace(`with no ${short} on any`, `with no ${whole}${whole.includes(",") ? "," : ""} on any`).replaceAll(`with ${short}`, `with ${itemWords(whole)}`), s);
  const q = own.query, said = own.measure === "item_fit_pct" ? fitSaid(own) : q && !own.line && !q.measures?.length && !q.group_by?.length && q.where.every((w) => lineOut({ property: w.field, ...w })) ? `${propSaid(q.table)} ${q.where.map((w) => lineOut({ property: w.field, ...w })).join(", ")}${q.sort?.[0] ? `, the ${(/_order$|_paid$|date$/.test(q.sort[0].by) ? { asc: "earliest", desc: "latest" } : { asc: "lowest", desc: "highest" })[q.sort[0].dir]} ${propSaid(q.sort[0].by).replace(/ %$/, "")} first` : ""}` : doesSaid(own, map);
  const rule = said.replace(/\baccounts\b/g, "customers").replace(/\baccount\b/g, "customer").replace(/^your /, "");
  const grid = b?.block === "pivot" && own.tool ? `, ${and(b.measures.map((m) => (m.op === "count" ? "how many" : m.op === "sum" ? (/_usd$/.test(m.property) ? "what they come to" : m.property === "qty" ? "how many units" : `their ${propSaid(m.property)}`) : propSaid(m.property))))}, by ${and(b.rows.map((r) => r.bucket ?? columnSaid(r.property ?? r).replace(/^customers? .*/, "customer")))}` : "";
  const first = own.tool && b?.block === "table" && b.sort?.[0] && !own.order ? `, the ${b.sort[0].dir === "asc" ? "least" : "most"} ${b.sort[0].by === "made_usd" ? "money made" : /_usd$/.test(b.sort[0].by) ? "money" : b.sort[0].by === "quantity" ? "units" : b.sort[0].by === "lead_days" ? "days to arrive" : propSaid(b.sort[0].by).replace(/ %$/, "")} first` : "";
  const beside = own.measure ? BESIDE[own.measure] : b?.block === "table" ? and((b.show ?? []).filter((p, i) => i || !NAMES.has(p)).map((p) => columnSaid(p, own.recipe))) : "";
  return named(`${cap(rule)}${grid}${first}.${beside ? ` Beside each: ${beside}.` : ""} ${own.every === 0 ? "Only when you open it." : `On Today ${whenSaid(own.every).toLowerCase().replace(/\b(mon|tues|wednes|thurs|fri|satur|sun)day/, cap)}.`}`);
}

const WHAT = /^What /;
/** Whole software: what one of its things is, what is kept on each, how it is looked at, and that nothing is in it yet. */
export function softShows(spec) {
  const main = spec.kinds.find((k) => k.id === spec.of) ?? spec.kinds[0], props = Object.entries(main.def.properties ?? {}).filter(([id]) => id !== main.def.key).map(([, p]) => `${p.means}${p.choices?.length ? ` (${p.choices.join(", ")})` : ""}`);
  const others = spec.kinds.filter((k) => k !== main).map((k) => (k.def.plural ?? k.def.name).toLowerCase()), marks = (spec.needs ?? []).map((n) => n.name.toLowerCase());
  return `${cap(spec.many)} you ${main.new === false ? "keep" : "type in yourself"}, one by one. On each: ${and(props)}. You look at them as ${and(spec.screens.filter((s) => !WHAT.test(s.name)).map((s) => (/^All /.test(s.name) ? "a list" : `a ${s.name.toLowerCase().replace(/^the /, "")}`)))}${spec.screens.filter((s) => WHAT.test(s.name)).map((s) => `, with a count of ${s.name.toLowerCase()}`).join("")}${others.length ? `, beside your ${and(others)}` : ""}.${marks.length ? ` It points out: ${and(marks)}.` : ""} It starts empty: nothing in it comes from your files.`;
}

// ── which lists are worth showing ──
const NO = "(?:not|no|none|never|nobody|nothing|without|cannot|\\w+n't)", NOT = new RegExp(`\\b${NO}\\b`);
/** Said about themselves, not about what they ask for: "I have no idea who", "nobody tells me", "I never know". */
const ASIDE = /\b(?:no (?:idea|clue)|(?:do not|don't|doesn't|didn't|never|can't|cannot|couldn't|nobody|no one|nothing|not)(?: (?:ever|even|really|always|here|be able to|to))* (?:know|knows|sure|notice|notices|see|sees|tell|tells|say|says|chase|chases|remember|remembers|catch|catches|follow|follows|find|finds|have to|want|look|looks|until))\b/g;
/** Their words read for these few signs only: typed any way, less what is said about themselves. */
export const plainly = (words) => spelled(String(words ?? "")).toLowerCase().replace(/[’]/g, "'").replace(/\b(do|does|did|have|has|had|is|are|was|were|wo|ca|could|should|would)nt\b/g, "$1n't").replace(ASIDE, " ").replace(/\s+/g, " ");
const LATE = "(?:past due|over ?due|late|behind|ow(?:e|es|ed|ing)|open|outstanding|unpaid|delinquent|due)", DROPS = "(?:dropp?\\w*|slipp?\\w*|slow\\w*|shrink\\w*|fall\\w*|stopp?\\w*|quit\\w*|quiet|less|gone)", BUYS = "(?:buy|buys|buying|bought|order|orders|ordered|ordering|get|gets|take|takes)";
const near = (a, b, n = 3) => new RegExp(`\\b${a}\\b(?: [\\w'-]+){0,${n}} ${b}\\b`);
const NOT_LATE = near(NO, LATE), PAYS_WELL = /\b(?:on time|early|up to date|current on|paid up|promptly|in advance|right away)\b/, NOT_WELL = near(NO, "(?:on time|early|up to date|current|paid up|promptly|right away)", 5);
const NOT_DROPS = near(NO, DROPS), STILL = new RegExp(`\\b(?:still|keeps?|always) ${BUYS}\\b|\\b(?:active|loyal|steady)\\b`), NOT_BUYS = new RegExp(`\\b${NO}(?: [\\w'-]+){0,2} ${BUYS}\\b|\\b(?:stopp?ed|quit|quiet|lapsed|used to)\\b`), DID_BUY = new RegExp(`\\b${BUYS}\\b.{0,40}\\b(?:in|over|for) (?:the )?(?:last|past)\\b`);
const MORE = /\b(?:buying|spending|ordering|bought|spent|ordered|buy|spend|order) (?:\w+ ){0,2}more(?! than (?:\d|a |one))\b|\b(?:growing|trending up)\b/, LESS = /\b(?:less|fewer|smaller|half|shrink\w*|cut\w* back|slow\w* down|dropp?\w*|slipp?\w*)\b/;
/** A list's own sentence: about money late, about who stopped, about who does buy, buying less, buying more. */
const ABOUT = { late: /\bpast (?:their )?due\b|\bdays to pay\b|\bpay (?:late|slow)/, gone: /\bno order\b|\bnone of it\b|\bnot sold\b|\bquiet\b|\bnot bought\b|\bpast (?:their own )?usual\b/, lately: /\b(?:with an order|bought|ordered|sold|on an invoice)\b[^.]{0,80}? in the last\b/, less: /\b(?:below|under|less than|half) (?:of )?(?:their|its) (?:own )?usual\b|\bless\b/, more: /\b(?:above|over|more than) (?:their|its) (?:own )?usual\b/ };
export const PEOPLE = /^(?:(?:please|can|could|you|show|give|list|tell|find|see|i|we|me|us|want|need|to|a|the|all|my|our|every|each|any|get|know|of|which|what|new|old|big|biggest|good|best)\s+)*(?:customers?|accounts?|clients?|buyers?|who|whose|everyone who|anyone who)\b/;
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
  return NOT.test(w) && !NOT.test(rule) && !about("gone") && !about("late") ? 0 : 1;
}
