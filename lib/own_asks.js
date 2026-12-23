/**
 * Lists for the things owners ask that no recipe of the book answers (docs/build/FDE.md, "The ear", 2026-12-22): what
 * sells best, what has stopped selling, what is made on each item, sales month by month, who buys an item, who buys one
 * and not another, what a customer bought, who only ever buys one thing, how long a supplier takes. Before these, the
 * ear gave such a sentence the nearest list it knew ("which items make me the most money" was read as the biggest
 * customers), and a list the owner did not mean costs more than none.
 *
 * Each is read by a plain word rule, no AI, and becomes a tool on the owner's own map (lib/tool.js), checked like any
 * other list by lib/own.js readOwn. A rule asks for the whole of what makes the question that question, so it is sure of
 * what it hears; everything else stays the ear's (lib/ear.js).
 *
 *   asksIn(words, { inputs, items, accounts, called })  -> [{ key, intent: "ask", raw, why }] in the order said, [] for none
 *   waitsOn(own, inputs)    -> the file such a list waits on ("your purchase orders"), or null
 *     items: the owner's items the words name, in order ({ code, what }); accounts: the customers they name; called:
 *     { word, names } where the words give only the first word of a name, which several customers may share
 *
 * Pure: no clock, no storage, no network.
 */
import { fold } from "./own_intents.js";
import { figuresSaid } from "./figures_said.js";
import { inLast } from "./last_day.js";

const P = (property, op, value) => ({ property, op, value });
const C = (id, name, formula, unit = null) => ({ block: "calculation", id, name, formula, ...(unit ? { unit } : {}) });
const table = (show, by, dir = "desc") => ({ id: "rows", block: "table", show, sort: [{ by, dir }], limit: 20 });
const ago = (n) => `${n} days ago`;
const short = (it) => { const s = String(it.what).split(",")[0].trim(); return (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s).slice(0, 30).trim(); };
/** An item's name as a word of a calculation ("orders_with_gloves"), so the list reads as what it counts. */
const slug = (it) => fold(short(it)).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").split("_").reduceRight((s, x) => (s.length + x.length < 18 ? (s ? `${x}_${s}` : x) : s), "") || "it";
const boughtOf = (it) => ({ path: ["places", "has_line"], where: [P("code", "=", it.code)] });

const THING = "(?:items?|products?|parts?|skus?|things?|stuff|lines|ones)";
const BEST = new RegExp(`\\b(?:best ?sell\\w*|(?:sells?|sold|selling|moves?) (?:the )?(?:best|most|fastest)|(?:top|biggest|best|hottest) (?:selling )?${THING}|${THING} .{0,24}\\bthe most (?:money|profit|margin)|most (?:popular|profitable) ${THING}|what(?: actually)? sells|what ${THING} sell)\\b`);
const IDLE = new RegExp(`\\b(?:dead (?:stock|inventory|weight)|collecting dust|(?:just |only )(?:sits?|sitting)|(?:hasn't|haven't|not|isn't|aren't|doesn't|don't|never|stopp?ed) (?:\\w+ )?(?:mov(?:ed|e|ing)|sold|sell|selling)(?! (?:to|enough|as)))\\b`);
/** Selling slowly, as against not at all: the bottom of the same list best sellers is the top of. */
const SLOW = /\b(?:slow(?:est)? ?(?:mov\w*|sell\w*)|(?:sells?|selling|moves?|moving) (?:the )?(?:least|worst|slow\w*)|worst sell\w*)\b/;
const MARGINS = /\b(?:(?:my|our|the|what|know|see|by|each|every|actual|real|item|product) (?:\w+ ){0,2}margins?|margins? (?:by|on|per|for)|what (?:do |am |are )?(?:i|we) (?:really |actually )?mak(?:e|ing) on|mark ?ups? on)\b/;
const MOVED = /\b(?:fell|fall\w*|slip\w*|drop\w*|shrink\w*|squeez\w*|thin\w*|less|went up|going up|goes up|gone up|raise\w*|raising|didn't|haven't|hasn't|losing|under|below|cost increases?)\b/;
const TOTAL = /\b(?:(?:how much|what) (?:did|do|have|are) (?:we|i) (?:sell|sold|do|done|bill\w*|invoic\w*|selling)|(?:total |overall |our |my )?sales (?:\w+ ){0,4}(?:month|year|quarter|week)|(?:are|were) we (?:\w+ )?(?:up|down|busier|slower|ahead|behind|growing)|(?:busier|slower|better|worse) than (?:last|this time) (?:year|month))\b/;
const EACH = /\b(?:each|every|per|by) (?:customer|account|client|item|product|part|sku|sales ?\w*|rep|driver|person|supplier|vendor|machine|crew)|\b(?:salesm[ae]n|sales ?(?:rep|person|people)\w*|reps?|driver\w*|suppliers?|vendors?|customers?|accounts?|who)\b/;
const ONE_THING = /\b(?:only|just) (?:ever )?(?:buys?|orders?|takes?|gets?|bought) (?:\w+ )?(?:one|1|a single) (?:thing|item|product|part|kind)\b/;
const BUT_NOT = /\b(?:but|and|yet) (?:(?:not?|never|isn't|aren't|don't|doesn't|won't|haven't|hasn't) )(?:\w+ ){0,3}|\bwithout (?:\w+ ){0,2}/;
const WHO_BUYS = /\b(?:who|which (?:customers?|accounts?|shops?)|everyone|everybody|customers? (?:who|that)) (?:all )?(?:else )?(?:buys?|orders?|takes?|gets?|uses?|bought|has bought)\b/;
const NOT = /\b(?:not|no|none|never|without|nothing|stopp?\w*|quit|quiet|drop\w*|used to|usually|less|more|should|could|would|\w+n't)\b/;
const THEY_BOUGHT = /\b(?:what|how much|everything|list|show|history|items?|things) .{0,24}\b(?:buy|buys|bought|ordered|orders?|order|purchas\w*|get|gets|got|spend|spent)\b/;
/** "What have we got for them": what is on our own shelf, not what they bought. */
const OURS = /\bwhat (?:else )?(?:have|do|can|could|did) (?:we|i)\b/;
/** "What are we down to": what is left, not how sales are doing. */
const DOWN_TO = /\bdown to\b/;
/** The most owed, whether or not it is late yet. */
const OWES_MOST = /\bow(?:e|es|ed|ing) (?:me |us )?(?:the )?(?:most|biggest)\b|\b(?:biggest|largest|highest) (?:open |unpaid )?balances?\b/;
const LATE_VENDOR = /\b(?:suppliers?|vendors?)\b.{0,40}\b(?:late|slow|slowest|longest|on time|lead times?|takes?|deliver\w*)\b|\blead times?\b/;
const PRICED = /\b(?:pric\w*|cost\w*|rais\w*|increas\w*|charg\w*|went up|bills?|invoices?|pay|paid|owe)\b/;

export function asksIn(words, { inputs, items = [], accounts = [], called = null, loose = false } = {}) {
  const w = fold(words), f = figuresSaid(words), rows = inputs?.rows ?? [], days = f.days ?? f.period;
  const ask = (key, name, why, spec, every = 1) => ({ key: `a:${key}`, intent: "ask", raw: { name: name.slice(0, 60), tool: { name: name.slice(0, 60), ...spec }, every: f.weekday ?? every }, why });
  const costs = (inputs?.bills ?? []).some((b) => b.code && rows.some((r) => r.code === b.code));

  if (items.length >= 2 && BUT_NOT.test(w)) {
    const [has, lacks] = items, a = `orders_with_${slug(has)}`, b = `orders_with_${slug(lacks)}`;
    return [ask(`but-not:${has.code}:${lacks.code}`, `Buys ${short(has)}, no ${short(lacks)}`, `Customers with ${short(has)} on an invoice and no ${short(lacks)} on any, the ones who order it most first. From your invoices.`, {
      of: "customer", where: [P(a, ">", 0), P(b, "=", 0), P("days_since_order", "<=", 180)],
      blocks: [C("has", a, { count: boughtOf(has) }, "count"), C("lacks", b, { count: boughtOf(lacks) }, "count"),
        table(["account", a, "spend_usd", "last_order"], a)] })];
  }
  if (ONE_THING.test(w)) return [ask("one-thing", "Only buys one thing", "Customers who ordered in the last 180 days and have one item on every invoice, the most spent first. From your invoices.", {
    of: "customer", where: [P("items", "=", 1), P("days_since_order", "<=", 180)], blocks: [table(["account", "spend_usd", "orders", "last_order"], "spend_usd")] })];
  // a long name ("Brazos Valley Machine") is one word of the sentence, not three that push "what" away from "buy"
  const plain = accounts.length === 1 ? w.split(fold(accounts[0])).join("they") : w;
  if ((accounts.length === 1 || (!accounts.length && called)) && THEY_BOUGHT.test(plain) && !OURS.test(w) && !NOT.test(w)) {
    const back = days ?? 365, one = accounts[0] ?? (called.names.length === 1 ? called.names[0] : null), name = one ?? called.word;
    return [ask(`bought:${fold(name)}`, `What ${name} bought`, `Every item on ${one ? `${one}'s invoices` : `the invoices of your ${called.names.length} customers called ${name}`} in the last ${back} days, the most money first.`, {
      of: "order_line", where: [one ? P("account", "=", one) : P("account", "contains", name), P("date", ">=", inLast(back))],
      blocks: [{ id: "grid", block: "pivot", rows: ["item"], measures: [{ op: "sum", property: "amount_usd" }, { op: "sum", property: "qty" }], limit: 50 }] })];
  }
  if (items.length === 1 && WHO_BUYS.test(w) && !NOT.test(w) && !days) {
    const it = items[0], n = `orders_with_${slug(it)}`, by = /\b(?:most|biggest|top|largest)\b/.test(w) ? "quantity" : n, inYear = { ...boughtOf(it), where: [P("code", "=", it.code), P("date", ">=", inLast(365))] };
    return [ask(`buyers:${it.code}`, `Who buys ${short(it)}`, `Every customer with ${short(it)} on an invoice in the last year, the most ${by === n ? "orders of it" : "of it"} first.`, {
      of: "customer", where: [P(n, ">", 0)],
      blocks: [C("n", n, { count: inYear }, "count"), C("q", "quantity", { sum: { ...inYear, property: "qty" } }, "units"), C("u", "spent_on_it_usd", { sum: { ...inYear, property: "amount_usd" } }, "$"),
        table(["account", n, "quantity", "spent_on_it_usd"], by)] })];
  }
  if (LATE_VENDOR.test(w) && !PRICED.test(w) && (loose || inputs?.pos?.length)) return [ask("lead-times", "How long suppliers take", "Each supplier's usual days from your purchase order to the day it arrived, the slowest first. From your purchase orders.", {
    of: "supplier", where: [P("lead_days", "not_empty")], blocks: [table(["supplier", "lead_days", "open_orders"], "lead_days")] })];
  if (items.length || accounts.length) return [];
  if (OWES_MOST.test(w)) return [ask("owed", "Who owes you the most", "Every customer with money still open on your invoices, past due or not, the most owed first.", {
    of: "customer", where: [P("open_usd", ">", 0)], blocks: [table(["account", "open_usd", "days_to_pay", "last_order"], "open_usd")] })];
  const out = [];
  const idle = IDLE.test(w), best = BEST.test(w), people = /\b(?:customers?|accounts?|clients?|buyers?|who)\b/.test(w);
  if (idle && !/\bpric\w*\b/.test(w) && !EACH.test(w)) {
    const back = days ?? 90, counted = Boolean(inputs?.sheet?.length);
    out.push(ask(`idle:${back}`, `Not sold in ${back} days`, `Every item you have sold before with no sale in over ${back} days, the ones that once brought in the most first.${counted ? " On hand is from your stock count." : " Send a stock count and this can say how many are on the shelf."}`, {
      of: "item", where: [P("days_since_sold", ">", back)],
      blocks: [...(counted ? [C("on", "on_hand_now", { sum: { path: ["stocked"], property: "on_hand" } }, "units")] : []), table(["item", ...(counted ? ["on_hand_now"] : []), "last_sold", "sales_usd", "accounts"], "sales_usd")] }));
  }
  if (best && !people) {
    const back = days ?? 90, money = costs && /\b(?:money|profit\w*|margin|make)\b/.test(w), sold = { path: ["line_item"], where: [P("date", ">=", inLast(back))] }, usd = `sold_in_${back}_days_usd`;
    out.push(ask(`best:${back}${money ? ":made" : ""}`, money ? "Items that make the most" : "Best sellers", money ? `What each item brought in over the last ${back} days, less what your supplier bills say it costs you now. An estimate, the most made first.` : `What each item sold over the last ${back} days, the most money first. From your invoices.`, {
      of: "item", where: [P(usd, ">", 0)],
      blocks: [C("s", usd, { sum: { ...sold, property: "amount_usd" } }, "$"), C("q", "quantity", { sum: { ...sold, property: "qty" } }, "units"),
        ...(money ? [C("m", "made_usd", { op: "*", a: { property: usd }, b: { op: "/", a: { property: "margin_pct" }, b: { number: 100 } } }, "$")] : []),
        table(["item", usd, ...(money ? ["made_usd"] : ["quantity"]), ...(costs ? ["margin_pct"] : ["accounts"])], money ? "made_usd" : usd)] }));
  }
  if (SLOW.test(w) && !people) {
    const back = days ?? 90, usd = `sold_in_${back}_days_usd`;
    out.push(ask(`slow:${back}`, "Slowest sellers", `Every item sold in the last ${back} days, the least money first. One with no sale at all in that time is not on it: ask what hasn't sold.`, {
      of: "item", where: [P(usd, ">", 0)], blocks: [C("s", usd, { sum: { path: ["line_item"], where: [P("date", ">=", inLast(back))], property: "amount_usd" } }, "$"), table(["item", usd, "last_sold", "accounts"], usd, "asc")] }));
  }
  if (out.length) return out;
  if (MARGINS.test(w) && !called && !people && !MOVED.test(w) && costs && !f.pct) return [ask("margins", "Margin on each item", "What each item last sold for against its last cost on your supplier bills, the thinnest first.", {
    of: "item", where: [P("margin_pct", "not_empty"), P("days_since_sold", "<=", 180)], blocks: [table(["item", "margin_pct", "last_price_usd", "last_cost_usd"], "margin_pct", "asc")] })];
  if (TOTAL.test(w) && !DOWN_TO.test(w) && !EACH.test(w)) return [ask("by-month", "Sales month by month", "Everything you invoiced, added up by month, this month so far first. From your invoices.", {
    of: "order", where: [P("date", ">=", ago(425))], blocks: [{ id: "grid", block: "pivot", rows: [{ property: "date", bucket: "month" }], measures: [{ op: "sum", property: "total_usd" }, { op: "count" }], limit: 15 }] })];
  return [];
}

/** The file one of these lists waits on that it can't say for itself, or null. */
export const waitsOn = (own, inputs) => (own?.tool?.where?.some((w) => w.property === "lead_days") && !inputs?.pos?.length ? "your purchase orders, with the day each arrived" : null);
