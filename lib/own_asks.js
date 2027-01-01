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
import { figuresSaid, sinceSaid } from "./figures_said.js";
import { inLast, lastDay } from "./last_day.js";
import { remember } from "./model.js";
import { asksReturns, isBack, papersOf } from "./orders.js";
import { dayWords } from "./tool.js";

const P = (property, op, value) => ({ property, op, value });
const C = (id, name, formula, unit = null) => ({ block: "calculation", id, name, formula, ...(unit ? { unit } : {}) });
const table = (show, by, dir = "desc") => ({ id: "rows", block: "table", show, sort: [{ by, dir }], limit: 20 });
const short = (it) => { const s = String(it.what).split(",")[0].replace(/ \(\d+ items\)$/, "").trim(); return (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s).slice(0, 30).trim(); };
/** An item's name as a word of a calculation ("orders_with_gloves"), so the list reads as what it counts. */
const slug = (it, most = 18) => fold(short(it)).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").split("_").reduceRight((s, x) => (s.length + x.length < most ? (s ? `${x}_${s}` : x) : s), "") || "it";
const boughtOf = (it) => ({ path: ["places", "has_line"], where: [P("code", "=", it.code)] });
/** The orders those lines are on, each once: two sizes of it on one invoice are one order. */
const ordersOf = (lines) => ({ count: { ...lines, per: "has_line" } });

const THING = "(?:items?|products?|parts?|skus?|things?|stuff|lines|ones)";
const BEST = new RegExp(`\\b(?:best ?sell\\w*|(?:sells?|sold|selling|moves?) (?:the )?(?:best|most|fastest)|(?:top|biggest|best|hottest) (?:selling )?${THING}|${THING} .{0,24}\\bthe most (?:money|profit|margin)|most (?:popular|profitable) ${THING}|what(?: actually)? sells|what ${THING} sell|(?:sell\\w*|sold|mov(?:e|es|ing)) (?:\\w+ )?(?:a )?(?:tons?|lots?|loads?|heaps?|bunch|truckloads?)|(?:strong|good|hot|top|big)(?:est)? (?:sellers?|movers?)|(?:flying|flies|fly|flew) (?:off|out)|like hot ?cakes|what(?:'s| is| are)? (?:really |actually )?(?:hot|flying|popular)|(?:strongest|hottest) ${THING})\\b`);
const IDLE = new RegExp(`\\b(?:dead (?:stock|inventory|weight)|collecting dust|(?:just |only )(?:sits?|sitting)|(?:quit|quits|stopp?ed|done) (?:sell|mov)ing|(?:hasn't|haven't|hadn't|not|isn't|aren't|doesn't|don't|didn't|won't|never|stopp?ed) (?:\\w+ )?(?:mov(?:ed|e|ing)|sold|sell|selling)(?! (?:to|enough|as)))\\b`);
/** The same said by the sale that isn't there ("no sales in 60 days") or by the buyer who isn't ("nobody has bought"), of the things they sell. */
const NO_SALE = /\b(?:(?:no|zero|0|without (?:a|any|1)|(?:not|\w+n't) (?:had |have |seen |made |got )?(?:a|any|1))(?: single)? sales?|unsold)\b/;
const NO_BUYER = /\b(?:nobody|no ?one|no (?:customers?|accounts?|clients?|buyers?|shops?)|(?:none|not (?:one|1)) of (?:my|our|the) \w+)(?:'s)? (?:(?:has|have|is|are|will|ever|even|really|been) ){0,3}(?:bu(?:y|ys|ying)|bought|order(?:s|ed|ing)?|tak(?:e|es|en|ing)|took|want(?:s|ed)?|purchas(?:e|es|ed|ing)|touch(?:es|ed)?)\b/;
/** The thing itself, just before the ones who don't want it ("drill bits nobody wants anymore") or named by a word for it ("nobody buys these"). */
const BY_NAME = /(?:^|\s)(?!(?:but|and|why|when|if|because|so|that|since|then|how|who|has|have|is|are|\w+ly)\s)[a-z][\w-]+ (?:that |which )?(?:nobody|no ?one)\b|\b(?:these|those|them|it)\b/;
const THINGS = new RegExp(`\\b(?:${THING}|what|anything|everything|inventory|stock)\\b`), ofThings = (w) => THINGS.test(w) || BY_NAME.test(w);
/** Selling slowly, as against not at all: the bottom of the same list best sellers is the top of. */
const SLOW = /\b(?:slow(?:est)? ?(?:mov\w*|sell\w*)|(?:sells?|selling|moves?|moving) (?:the )?(?:least|worst|slow\w*)|worst sell\w*)\b/;
const MARGINS = /\b(?:(?:my|our|the|what|know|see|by|each|every|actual|real|item|product) (?:\w+ ){0,2}margins?|margins? (?:by|on|per|for)|what (?:do |am |are )?(?:i|we) (?:really |actually )?mak(?:e|ing) on|mark ?ups? on)\b/;
const MOVED = /\b(?:fell|fall\w*|slip\w*|drop\w*|shrink\w*|squeez\w*|thin\w*|less|went up|going up|goes up|gone up|raise\w*|raising|didn't|haven't|hasn't|losing|under|below|cost increases?)\b/;
const TOTAL = /\b(?:(?:how much|what) (?:did|do|have|are) (?:we|i) (?:sell|sold|do|done|bill\w*|invoic\w*|selling)|(?:total |overall |our |my )?sales (?:\w+ ){0,4}(?:month|year|quarter|week)|(?:are|were) we (?:\w+ )?(?:up|down|busier|slower|ahead|behind|growing)|(?:busier|slower|better|worse) than (?:last|this time) (?:year|month))\b/;
const EACH = /\b(?:each|every|per|by) (?:customer|account|client|item|product|part|sku|sales ?\w*|rep|driver|person|supplier|vendor|machine|crew)|\b(?:salesm[ae]n|sales ?(?:rep|person|people)\w*|reps?|driver\w*|suppliers?|vendors?|customers?|accounts?|who)\b/;
const ONE_THING = /\b(?:only|just) (?:ever )?(?:buys?|orders?|takes?|gets?|bought) (?:\w+ )?(?:one|1|a single) (?:thing|item|product|part|kind)\b/;
const BUT_NOT = /\b(?:but|and|yet) (?:(?:not?|never|isn't|aren't|don't|doesn't|won't|haven't|hasn't) )(?:\w+ ){0,3}|\bwithout (?:\w+ ){0,2}/;
const WHO_BUYS = /\b(?:who|which (?:customers?|accounts?|shops?)|everyone|everybody|customers? (?:who|that)) (?:all )?(?:else )?(?:buys?|orders?|takes?|gets?|uses?|carr(?:y|ies)|purchases?|bought|has bought|is on|are on)\b|^(?!.*\b(?:who|which|that|not|no|late|owe\w*|pay\w*)\b).*\b(?:customers?|accounts?|buyers?)$|\b(?:customers?|accounts?|buyers?) (?:for|of)\b/;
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
  const costs = remember(rows, "a cost of ours", [rows.length, inputs?.bills, inputs?.bills?.length], () => { const sold = new Set(rows.map((r) => r.code)); return (inputs?.bills ?? []).some((b) => b.code && sold.has(b.code)); });
  const from = sinceSaid(words, lastDay(rows, inputs?.today));
  // what customers sent back, where their files hold any: read off the invoices, so nobody types it in again
  if (asksReturns(words) && papersOf(rows).others.some(isBack)) {
    const back = days ?? 365, one = accounts[0] ?? null, it = items[0] ?? null, month = /\b(?:by|per|each|every|a) month\b|\bmonth by month\b|\bmonthly\b/.test(w), who = !one && /\b(?:who|customers?|accounts?|clients?|buyers?|shops?)\b/.test(w), what = !it && (/\b(?:by|per|each|every|which|what|top|most) (?:items?|products?|parts?|goods|sku)\b/.test(w) || (!who && /\bmost\b/.test(w)));
    const by = month ? "month" : who ? "customer" : what ? "item" : null, over = from ? `since ${dayWords(from.day)}` : `in the last ${back} days`, tail = `${one ? ` from ${one}` : ""}${it ? `, ${short(it)}` : ""}${from ? ` since ${dayWords(from.day)}` : days ? `, ${back} days` : ""}`;
    const measures = [{ op: "sum", property: "amount_usd" }, { op: "sum", property: "qty" }];
    return [ask(`returns:${by ?? "each"}:${from?.day ?? back}${one ? `:${fold(one)}` : ""}${it ? `:${it.code}` : ""}`, `${by ? `Returns by ${by}` : "What came back"}${tail}`, `What ${one ?? "customers"} sent back ${over}, ${{ month: "added up by month", customer: "added up by customer, the most money given back first", item: "added up by item, the most money given back first" }[by] ?? "each return on its own row, the latest first"}. From your invoices.`, {
      of: "return", where: [P("date", ">=", from?.day ?? inLast(back)), ...(one ? [P("account", "=", one)] : []), ...(it ? [P("code", "=", it.code)] : [])],
      blocks: [by ? { id: "grid", block: "pivot", rows: [by === "month" ? { property: "date", bucket: "month" } : by === "customer" ? "account" : "item"], measures, limit: by === "month" ? 24 : 50 } : table(["date", "account", "item", "qty", "amount_usd"], "date")] })];
  }
  if (from) { const one = sinceAsk(w, from.day, { ask, items, accounts, called, first: rows.reduce((d, r) => (r.when && r.when < d ? r.when : d), from.day) }); if (one.length) return one; }

  if (items.length >= 2 && BUT_NOT.test(w)) {
    const [has, lacks] = items, a = `orders_with_${slug(has)}`, b = `orders_with_${slug(lacks)}`;
    return [ask(`but-not:${has.code}:${lacks.code}`, `Buys ${short(has)}, no ${short(lacks)}`, `Customers with ${short(has)} on an invoice and no ${short(lacks)} on any, the ones who order it most first. From your invoices.`, {
      of: "customer", where: [P(a, ">", 0), P(b, "=", 0), P("days_since_order", "<", 180)],
      blocks: [C("has", a, ordersOf(boughtOf(has)), "count"), C("lacks", b, ordersOf(boughtOf(lacks)), "count"),
        table(["account", a, "spend_usd", "last_order"], a)] })];
  }
  if (ONE_THING.test(w)) return [ask("one-thing", "Only buys one thing", "Customers who ordered in the last 180 days and have one item on every invoice, the most spent first. From your invoices.", {
    of: "customer", where: [P("items", "=", 1), P("days_since_order", "<", 180)], blocks: [table(["account", "spend_usd", "orders", "last_order"], "spend_usd")] })];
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
      blocks: [C("n", n, ordersOf(inYear), "count"), C("q", "quantity", { sum: { ...inYear, property: "qty" } }, "units"), C("u", "spent_on_it_usd", { sum: { ...inYear, property: "amount_usd" } }, "$"),
        table(["account", n, "quantity", "spent_on_it_usd"], by)] })];
  }
  if (LATE_VENDOR.test(w) && !PRICED.test(w) && (loose || inputs?.pos?.length)) return [ask("lead-times", "How long suppliers take", "Each supplier's usual days from your purchase order to the day it arrived, the slowest first. From your purchase orders.", {
    of: "supplier", where: [P("lead_days", "not_empty")], blocks: [table(["supplier", "lead_days", "open_orders"], "lead_days")] })];
  if (items.length || accounts.length) return [];
  if (OWES_MOST.test(w)) return [ask("owed", "Who owes you the most", "Every customer with money still open on your invoices, past due or not, the most owed first.", {
    of: "customer", where: [P("open_usd", ">", 0)], blocks: [table(["account", "open_usd", "days_to_pay", "last_order"], "open_usd")] })];
  const out = [];
  const people = /\b(?:customers?|accounts?|clients?|buyers?|who)\b/.test(w), idle = IDLE.test(w) || (NO_SALE.test(w) && !people) || (NO_BUYER.test(w) && ofThings(w)), best = BEST.test(w) && !SLOW.test(w);
  if (idle && !/\bpric\w*\b/.test(w) && (!EACH.test(w) || NO_BUYER.test(w))) {
    const back = days ?? 90, counted = Boolean(inputs?.sheet?.length);
    out.push(ask(`idle:${back}`, `Not sold in ${back} days`, `Every item you have sold before with no sale in over ${back} days, the ones that once brought in the most first.${counted ? " On hand is from your stock count." : " Send a stock count and this can say how many are on the shelf."}`, {
      of: "item", where: [P("days_since_sold", ">", back), P("charge", "=", false)],
      blocks: [...(counted ? [C("on", "on_hand_now", { sum: { path: ["stocked"], property: "on_hand" } }, "units")] : []), table(["item", ...(counted ? ["on_hand_now"] : []), "last_sold", "sales_usd", "accounts"], "sales_usd")] }));
  }
  if (best && !people) {
    const back = days ?? 90, money = costs && /\b(?:money|profit\w*|margin|make)\b/.test(w), sold = { path: ["line_item"], where: [P("date", ">=", inLast(back))] }, usd = `sold_in_${back}_days_usd`;
    out.push(ask(`best:${back}${money ? ":made" : ""}`, money ? "Items that make the most" : "Best sellers", money ? `What each item brought in over the last ${back} days, less what your supplier bills say it costs you now. An estimate, the most made first.` : `What each item sold over the last ${back} days, the most money first. From your invoices.`, {
      of: "item", where: [P(usd, ">", 0), P("charge", "=", false)],
      blocks: [C("s", usd, { sum: { ...sold, property: "amount_usd" } }, "$"), C("q", "quantity", { sum: { ...sold, property: "qty" } }, "units"),
        ...(money ? [C("m", "made_usd", { op: "*", a: { property: usd }, b: { op: "/", a: { property: "margin_pct" }, b: { number: 100 } } }, "$")] : []),
        table(["item", usd, ...(money ? ["made_usd"] : ["quantity"]), ...(costs ? ["margin_pct"] : ["accounts"])], money ? "made_usd" : usd)] }));
  }
  if (SLOW.test(w) && !people) {
    const back = days ?? 90, usd = `sold_in_${back}_days_usd`;
    out.push(ask(`slow:${back}`, "Slowest sellers", `Every item sold in the last ${back} days, the least money first. One with no sale at all in that time is not on it: ask what hasn't sold.`, {
      of: "item", where: [P(usd, ">", 0), P("charge", "=", false)], blocks: [C("s", usd, { sum: { path: ["line_item"], where: [P("date", ">=", inLast(back))], property: "amount_usd" } }, "$"), table(["item", usd, "last_sold", "accounts"], usd, "asc")] }));
  }
  if (out.length) return out;
  if (MARGINS.test(w) && !called && !people && !MOVED.test(w) && costs && !f.pct) return [ask("margins", "Margin on each item", "What each item last sold for against its last cost on your supplier bills, the thinnest first.", {
    of: "item", where: [P("margin_pct", "not_empty"), P("days_since_sold", "<", 180)], blocks: [table(["item", "margin_pct", "last_price_usd", "last_cost_usd"], "margin_pct", "asc")] })];
  if (TOTAL.test(w) && !DOWN_TO.test(w) && !EACH.test(w)) return [ask("by-month", "Sales month by month", "Everything you invoiced since the start of last year, added up by month, this month so far first. From your invoices.", {
    of: "order", where: [P("date", ">=", "start of last year")], blocks: [{ id: "grid", block: "pivot", rows: [{ property: "date", bucket: "month" }], measures: [{ op: "sum", property: "total_usd" }, { op: "count" }], limit: 24 }] })];
  return [];
}

const STOPPED = /\b(?:\w+n't|not|no|none|nothing|nobody|no ?one|zero|0|never|without|stopp?\w*|quit\w*|lost|losing|gone|went (?:quiet|cold|away|dark)|quiet|silent|disappear\w*|vanish\w*|drop\w* off|walked)\b/, NEW = /\b(?:new|first (?:time|order\w*|bought)|opened|signed up|started|brand new|picked up|gained|landed|won)\b/;
const PEOPLE = /\b(?:customers?|accounts?|clients?|buyers?|who|whom|nobody|no ?one|everyone|everybody|anyone|anybody|shops?)\b/, SOLD = /\b(?:sales|revenue|sell|sold|bill\w*|invoic\w*|orders)\b/, PAY = /\b(?:owe\w*|paid|pay\w*|unpaid|late|overdue|pric\w*|cost\w*|suppliers?|vendors?)\b/;
/** An order or a word from a customer, where no customer is said: "no invoices since March", "nothing since May", "silent since April". */
const AN_ORDER = /\b(?:orders?|ordered|ordering|reorder\w*|bought|buy\w*|purchas\w*|invoic\w*|heard|hear\w*|seen|nothing|words?|quiet|silent|cold|dark|business|activity|peep)\b/;
/** One customer by a name that is on no invoice ("haven't heard from Kessler since August"): not every customer who is quiet. */
const FROM_ONE = /\bhear(?:d)? (?:\w+ )?from (?!(?:them|any\w*|some\w*|in|since|many|most|half|a|my|our|the|these|those)\b)\w/;
/** What a sentence with "since March" in it asks, the likeliest first: counted from the first of that month to the files' last day, whatever day it is opened on. */
function sinceAsk(w, day, { ask, items, accounts, called, first }) {
  const on = dayWords(day), IN = [P("date", ">=", day)], people = PEOPLE.test(w), key = (k) => `${k}:since:${day}`;
  if (items.length === 1 && !accounts.length && !PAY.test(w)) {
    const it = items[0], lines = (more) => ({ path: ["places", "has_line"], where: [P("code", "=", it.code), ...more] });
    // a name in a list has 31 letters at most (lib/tool.js ID), and this one is said twice
    const n = STOPPED.test(w) ? `orders_with_${slug(it, 13)}` : `orders_with_${slug(it)}`;
    if (STOPPED.test(w)) return [ask(key(`gone:${it.code}`), `No ${short(it)} since ${on}`, `Customers with ${short(it)} on an invoice before ${on} and none since, the ones who ordered it most first. From your invoices.`, {
      of: "customer", where: [P(n, ">", 0), P(`${n}_since`, "=", 0)],
      blocks: [C("n", n, ordersOf(lines([P("date", "<", day)])), "count"), C("s", `${n}_since`, ordersOf(lines(IN)), "count"), table(["account", n, "last_order", "spend_usd"], n)] })];
    if (WHO_BUYS.test(w) || (/\b(?:buyers?|sales|sold|bought|ordered|orders)\b/.test(w) && !NOT.test(w))) return [ask(key(`buyers:${it.code}`), `Who bought ${short(it)} since ${on}`, `Every customer with ${short(it)} on an invoice since ${on}, the most orders of it first.`, {
      of: "customer", where: [P(n, ">", 0)],
      blocks: [C("n", n, ordersOf(lines(IN)), "count"), C("q", "quantity", { sum: { ...lines(IN), property: "qty" } }, "units"), C("u", "spent_on_it_usd", { sum: { ...lines(IN), property: "amount_usd" } }, "$"), table(["account", n, "quantity", "spent_on_it_usd"], n)] })];
  }
  const who = accounts.length === 1 ? accounts[0] : !accounts.length && called?.names.length === 1 ? called.names[0] : null;
  if (who && !items.length && THEY_BOUGHT.test(w.split(fold(who)).join("they")) && !OURS.test(w) && !NOT.test(w)) return [ask(key(`bought:${fold(who)}`), `What ${who} bought since ${on}`, `Every item on ${who}'s invoices since ${on}, the most money first.`, {
    of: "order_line", where: [P("account", "=", who), ...IN], blocks: [{ id: "grid", block: "pivot", rows: ["item"], measures: [{ op: "sum", property: "amount_usd" }, { op: "sum", property: "qty" }], limit: 50 }] })];
  if (items.length || accounts.length || called || PAY.test(w)) return [];
  const sold = [C("s", "sold_since_usd", { sum: { path: ["line_item"], where: IN, property: "amount_usd" } }, "$"), C("q", "quantity", { sum: { path: ["line_item"], where: IN, property: "qty" } }, "units")];
  const quiet = () => ask(key("quiet"), `No order since ${on}`, `Customers with no order since ${on}, the ones who spent the most with you first.`, {
    of: "customer", where: [P("last_order", "<", day)], blocks: [table(["account", "last_order", "spend_usd", "orders"], "spend_usd")] });
  // "no sales since March" and "nobody's bought anything since" are asked of what they sell and of who buys it
  if (((IDLE.test(w) || NO_SALE.test(w)) && !people) || (NO_BUYER.test(w) && ofThings(w))) return [ask(key("idle"), `Not sold since ${on}`, `Every item you have sold before with no sale since ${on}, the ones that once brought in the most first.`, {
    of: "item", where: [P("last_sold", "<", day)], blocks: [table(["item", "last_sold", "sales_usd", "accounts"], "sales_usd")] }), ...(IDLE.test(w) ? [] : [quiet()])];
  if ((BEST.test(w) || SLOW.test(w)) && !people) { const slow = SLOW.test(w); return [ask(key(slow ? "slow" : "best"), `${slow ? "Slowest" : "Best"} sellers since ${on}`, `What each item sold since ${on}, the ${slow ? "least" : "most"} money first.`, {
    of: "item", where: [P("sold_since_usd", ">", 0)], blocks: [...sold, table(["item", "sold_since_usd", "quantity", "last_sold"], "sold_since_usd", slow ? "asc" : "desc")] })]; }
  // a file that starts part way through would show old customers as new (lib/tool_recipes.js opened)
  if (people && NEW.test(w) && !STOPPED.test(w)) return Date.parse(day) - Date.parse(first) < 90 * 86400000 ? [] : [ask(key("new"), `New customers since ${on}`, `Customers whose first order came since ${on}, the latest first.`, {
    of: "customer", where: [P("first_order", ">=", day)], blocks: [table(["account", "first_order", "orders", "spend_usd"], "first_order")] })];
  if ((people || (AN_ORDER.test(w) && !THINGS.test(w) && !FROM_ONE.test(w))) && STOPPED.test(w)) return [quiet()];
  if (people && /\b(?:biggest|best|top|largest|most)\b/.test(w)) return [ask(key("biggest"), `Biggest customers since ${on}`, `What each customer has spent since ${on}, the most first.`, {
    of: "customer", where: [P("spent_since_usd", ">", 0)], blocks: [C("p", "spent_since_usd", { sum: { path: ["places"], property: "total_usd", where: IN } }, "$"), table(["account", "spent_since_usd", "last_order"], "spent_since_usd")] })];
  if (SOLD.test(w) && !people && !EACH.test(w) && !STOPPED.test(w)) return [ask(key("by-month"), `Sales since ${on}`, `Everything you invoiced since ${on}, added up by month.`, {
    of: "order", where: IN, blocks: [{ id: "grid", block: "pivot", rows: [{ property: "date", bucket: "month" }], measures: [{ op: "sum", property: "total_usd" }, { op: "count" }], limit: 48 }] })];
  return [];
}

/** The file one of these lists waits on that it can't say for itself, or null. */
export const waitsOn = (own, inputs) => (own?.tool?.where?.some((w) => w.property === "lead_days") && !inputs?.pos?.length ? "your purchase orders, with the day each arrived" : null);
