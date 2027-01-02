/**
 * A plain question typed in the search box, answered from the owner's own files (docs/build/ONTOLOGY.md, "Asking a
 * question"). "who owes me money", "best sellers", "what do we pay Norden for cap screws", "invoice 43517".
 *
 * A wrong figure is far worse than none, so a question is answered only when every word in it was used: each word is a
 * name of theirs (a customer, supplier, item, order number), a stretch of time, a word this file knows, or a word that
 * asks for nothing ("the", "please"). One word left over and no figure is given. A word that says "not", "over" or
 * "under" is never skipped. Questions that ask for a list the gaps' reader already hears ("who stopped buying") go to
 * that reader (lib/own_propose.js proposeForGaps), and are answered only where it is sure.
 *
 *   ask(words, { inputs, ont, seat, day })
 *      ont: the map as this person sees it (lib/access.js veil): a figure they may not see is never worked out here
 *           with lists of theirs that software keeps now read from there (lib/built/live_lists.js withLive)
 *      day: today, for "last month"; the files' last day when left out
 *      -> { state: "none" }                         not a question: a name or a kind to search for
 *         { state: "answer", say: [part], read, from, notes: [], figures: [], cols, rows, total, keep }
 *                                                    part: words, or { t, kind, key } for a name that opens its page
 *                                                    keep: a list (lib/own.js) that shows the same, or null
 *                                                    opens: { piece, name }, the software it was counted in
 *         { state: "needs" | "hidden" | "unsure", say, offers: [question], opens? }
 *   askList(words, { inputs, ont, day })            the list one tap keeps, worked out again from the words: { own } or { say }
 *   examples(ont, { seat, inputs, day, near, many }) questions this owner can ask, in their own names; each one is answered
 *
 * Pure: no clock, no storage, no network, no AI.
 */
import { meets, names, nameWords, reader, slips } from "./trade_words.js";
import { proposeForGaps, SURE_ENOUGH } from "./own_propose.js";
import { ownResult, ownSaid, readOwn, toolOf } from "./own.js";
import { listFor } from "./access_lists.js";
import { mapShape } from "./ontology.js";
import { firstOf, inLast } from "./last_day.js";
import { priceSaid } from "./unit_cost.js";
import { offSaid, returnsSaid } from "./orders.js";
import { doubtNotes, namesOn, readsIn } from "./line_names.js";
import { addLeft, invoicesOf, isCovered, leftOf, owedFile, unpaidAt } from "./past_due.js";
import { longestSaid } from "./rhythm.js";
import { askOwn, ownExamples } from "./ask_own.js";

const DAY = 86400000;
const no = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY);
const iso = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayText = (d) => (d ? `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}, ${d.slice(0, 4)}` : "no date");
const fold = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
const count = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
export const usd = (v) => `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: Math.abs(v) < 1000 && v % 1 ? 2 : 0, maximumFractionDigits: Math.abs(v) < 1000 ? 2 : 0 })}`;
const add = (xs, f) => Math.round(xs.reduce((s, x) => s + (f(x) ?? 0), 0) * 100) / 100;
const and = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

// ── the words this file knows ──
const WORDS = {
  SELL: "sell sells sold selling sales sale revenue turnover invoiced billed seller sellers", BUY: "buy buys buying bought purchase purchases purchased take takes taking use uses using", SPEND: "spend spends spent spending",
  ORDER: "order orders ordered ordering", INV: "invoice invoices inv", OWE: "owe owes owed owing ows outstanding unpaid receivable receivables balance balances", LATE: "overdue late", PAY: "pay pays paid paying payment payments",
  PRICE: "price prices pricing charge charges charging charged", COST: "cost costs", MARGIN: "margin margins", PROFIT: "profit profits profitable profitability markup earn earned earnings",
  STOCK: "stock inventory", HAVE: "have got left", LOW: "low short runout", SHOULD: "should need", TOP: "top best biggest largest most highest main popular", BOTTOM: "worst least smallest slowest lowest fewest bottom",
  CUST: "customer customers account accounts client clients buyer buyers", WHO: "who whom whose anyone anybody everyone", ITEM: "item items product products sku skus part parts goods", SUPP: "supplier suppliers vendor vendors",
  WHEN: "when date", LAST: "last latest recent recently lately newest", AVG: "average avg typical", MANY: "howmany count total", MUCH: "howmuch", UNITS: "units quantity qty volume", WHAT: "what which", NEW: "new", OPEN: "open",
  PO: "purchaseorder purchaseorders po pos", ARRIVE: "arrive arrives arriving coming", LEAD: "leadtime", LONG: "long quickly fast", VS: "vs versus compared against than", TREND: "up down growing trending doing",
  NEXT: "next tomorrow forecast predict will expect upcoming", WHY: "why", NOT: "not never no none nothing without except", STOP: "stop stops stopped quit quits gone lost losing", LESS: "less fewer", MORE: "more", DUE: "due", BILL: "bill bills", EVER: "ever", WEOWE: "weowe", WEBUY: "webuy", WEPAY: "wepay", SLOWPAY: "slowpay", MONTHLY: "bymonth", WEEKLY: "byweek", BACK: "sentback",
};
const MEANS = new Map(Object.entries(WORDS).flatMap(([c, ws]) => ws.split(" ").map((w) => [w, c])));
/** Words that ask for nothing by themselves. Never one that narrows or turns a question ("not", "over", "only"). */
const QUIET = new Set(("a an the of for to in on at is are was were be been am do does did has had having i me my we us our you your it its they them their he she his her that this these those there and or so with from by per each every "
  + "show list give tell find get see look please can could would how much many money cash dollars dollar currently now right today all any some hi hey hubris just also about gross amount figure figures number numbers business company again anything go goes went name names still much kind "
  + "want know like need' got' done").split(" "));
// real words a slip must never turn into one of ours
const REAL = new Set("scales scale stick sticks later lane coast prince soil solid cast bast pain port sort those whole where were while then them thing staff stuff paint print pick pack park past post test text plan plant part party older colder border owned money sails sealed seals shell smell spell sound short shorts white whose shop shops item stack stuck steel stop share shore store score cover clients tale sake salt lead least lasts list lost next near needs only".split(" "));
const PHRASES = [
  [/\bwhats\b|\bwhat's\b|\bwat\b/g, "what is"], [/\bwhos\b|\bwho's\b/g, "who is"], [/\bhows\b|\bhow's\b/g, "how is"], [/\b(ca|wo)n't\b/g, "not"], [/n't\b/g, " not"], [/\b(have|has|did|does|do|is|are)nt\b/g, "$1 not"], [/\b(?:have|has|had|did|do|does|is|are|was|were) not\b/g, "not"], [/\bin (?:a while|ages|a long time)\b|\bfor a while\b/g, "lately"], [/'s\b/g, ""], [/(\w)s'(?= |$)/g, "$1s"], [/'(ve|re|ll|d|m)\b/g, ""],
  [/\b(last|this) (year|month|week|quarter)s (?=[a-z])/g, "$1 $2 "], [/\border sizes?\b/g, "order"], [/\bwhat (?:did|have|do) (?:we|i) (?:bill|billed|invoice|invoiced)\b/g, "howmuch sold"], [/\b(?:we|i) (?:bill|billed|invoice|invoiced)\b/g, "sold"], [/\bpurchases\b/g, "webuy"], [/\blast (?:time|thing)\b/g, "last"],
  [/\bwhat (?:is|are|do|did|have|has|was|were) (?:we |i )?(?:been )?(?:sell|sold|selling)\b(?! (?:best|most|the))/g, "what items sold"],
  // two questions in one: the second is never dropped
  [/\b(?:and|then) (?=(?:what|who|when|how|which|where|why)\b)/g, "second-question "], [/\bgoing (up|down)\b/g, "$1"], [/\bheard from\b/g, "ordered"], [/\b(?:more|greater|longer) than (?=\$?\d)/g, "over "], [/\bprice list\b/g, "prices"], [/\b(?:slow|slowest|late|latest|worst|bad) (?:to pay|pay(?:ers?|ing)?)\b|\bpay(?:s|ing)? (?:us |me )?(?:slow|slowly|slowest|late|the slowest)\b|\btakes? (?:the )?longest to pay\b/g, "slowpay"],
  [/\b(this|last) (year|quarter|month|week) (?:vs|versus|against|compared to|compared with|and|or) last(?! (?:year|quarter|month|week|\d))/g, "$1 $2 vs last $2"], [/\bmoney (?:is )?(?:owed|due)(?: to (?:us|me))?\b/g, "owed"],
  [/\b(?:have|has|had|did|is|are|still) not (?:yet )?(?:been )?(?:paid|pay|settled)(?: (?:us|me|up|yet))*\b|\bnot (?:yet )?paid(?: (?:us|me|up|yet))*\b/g, "unpaid"], [/\b(?:do|did|have|are|am|is|were) (?:we|i|it|they) (?:make|made|making|earn|earning|losing|lose)\b|\b(?:mak(?:e|es|ing)|los(?:e|es|ing)) (?:us |me )?(?:the most |any |more )?money\b|\bmoney (?:maker|loser)s?\b/g, "profit"],
  [/\b(?:past|over) ?due\b/g, "overdue"], [/\bbehind on (?:payments?|paying|their (?:bills?|invoices?))\b/g, "overdue"], [/\bpurchase orders?\b|\bon order\b(?! #?\d)|\bp\.o\.?s?\b|\bon the way\b/g, "purchaseorder"], [/\bon hand\b|\bin stock\b|\bin the warehouse\b/g, "stock"],
  [/\b(?:run|runs|running|ran) (?:out|low|short)(?: (?:of|on))?\b|\bgetting low(?: on)?\b|\blow on\b|\babout to run out(?: of)?\b/g, "runout"], [/\blead times?\b/g, "leadtime"],
  [/\bhow many\b|\bnumber of\b|\bhowmany\b/g, "howmany"], [/\bhow much\b|\bhowmuch\b/g, "howmuch"], [/\bso far this (year|month|week|quarter)\b/g, "this $1"], [/\bthis (year|month|week|quarter) so far\b/g, "this $1"], [/\b(?:ytd|year to date)\b/g, "this year"], [/\b(?:mtd|month to date)\b/g, "this month"],
  [/\bmost recent\b/g, "latest"], [/\bbest ?-?sell(?:ers?|ing)(?: (?:items?|products?|parts?|skus?))?\b|\btop ?-?sell(?:ers?|ing)(?: (?:items?|products?|parts?|skus?))?\b/g, "top selling items"], [/\b(?:slow|slowest|worst)[ -](?:mov(?:ers?|ing)|sell(?:ers?|ing))(?: (?:items?|products?|parts?|skus?|stock))?\b/g, "worst selling items"],
  [/\bsells? (?:the )?best\b/g, "sells most"], [/\bsells? (?:the )?worst\b/g, "sells least"],
  [/\b(?:by|per|each|every|a) month\b|\bmonth (?:by|over|on) month\b|\bmonthly\b/g, "bymonth"], [/\b(?:by|per|each|every|a) week\b|\bweek (?:by|over|on) week\b|\bweekly\b/g, "byweek"],
  [/\bcompar(?:ed?|ing|ison)(?: (?:to|with|against))?\b/g, "vs"], [/\b(?:do|did|does|should|have|must) (?:we|i) (?:still )?(?:owe|owed)\b|\b(?:we|i) (?:still )?owe\b/g, "weowe"],
  [/\bshould (?:we|i) (?:re-?)?(?:order|buy|stock up on|restock)\b|\bto (?:re-?order|restock)\b|\bneeds? (?:re-?ordering|restocking|to be (?:re-?)?ordered)\b|\bneed to (?:re-?)?order\b/g, "should order"],
  [/\b(?:we|i)(?: have| usually| last| normally)? (?:pay|paid|paying)\b/g, "wepay"], [/\b(?:we|i)(?: have| usually| last| normally)? (?:buy|bought|spend|spent|purchase|purchased|get|got|order|ordered)\b/g, "webuy"],
  [/\b(?:our|my) (?:spend|spending|purchases|purchasing)\b/g, "webuy"], [/\bcosts? (?:us|me)\b/g, "wepay"],
];

// ── stretches of time ──
const calendar = {
  week: (n) => { const from = n - ((new Date(n * DAY).getUTCDay() + 6) % 7); return [from, from + 6]; },
  month: (n) => { const d = new Date(n * DAY); return [Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / DAY, Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0) / DAY]; },
  quarter: (n) => { const d = new Date(n * DAY), q = Math.floor(d.getUTCMonth() / 3) * 3; return [Date.UTC(d.getUTCFullYear(), q, 1) / DAY, Date.UTC(d.getUTCFullYear(), q + 3, 0) / DAY]; },
  year: (n) => { const y = new Date(n * DAY).getUTCFullYear(); return [Date.UTC(y, 0, 1) / DAY, Date.UTC(y, 11, 31) / DAY]; },
};
const SIZE = { day: 1, week: 7, month: 30, quarter: 91, year: 365 };
const NUMBER = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, couple: 2, few: 3 };
const num = (w) => (w == null ? 1 : /^\d+$/.test(w) ? +w : NUMBER[w] ?? null);
const span = (unit, back, today, said) => {
  let [from, to] = calendar[unit](today);
  for (let i = 0; i < back; i++) [from, to] = calendar[unit](from - 1);
  return { from: iso(from), to: iso(to), unit, back, said };
};
const monthNo = (w) => MONTHS.findIndex((m) => m === w || (w.length >= 3 && m.startsWith(w) && w.length <= 4));
const MONTH_RE = `(${MONTHS.join("|")}|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)`;

/** The stretches of time a question names, taken out of it: { left, spans }. end: the files' last day, today: the day asked. */
function timesIn(text, today, end) {
  const t = no(today), spans = [];
  const take = (left, re, f) => left.replace(re, (...m) => { const s = f(...m); if (!s) return m[0]; spans.push({ ...s, at: m.at(-2) }); return " ".repeat(m[0].length); });
  const y = +today.slice(0, 4);
  const month = (i, year, said) => { const from = iso(Date.UTC(year, i, 1) / DAY); return { ...span("month", 0, no(from), said), named: true, bare: !/\d/.test(said) }; };
  let s = text;
  s = take(s, new RegExp(`\\bsince (?:the (?:start|beginning) of )?${MONTH_RE}(?: (20\\d\\d))?\\b`, "g"), (_, m, yr) => { const i = monthNo(m), yy = yr ? +yr : i <= +today.slice(5, 7) - 1 ? y : y - 1; return { from: `${yy}-${String(i + 1).padStart(2, "0")}-01`, to: end, said: `since ${MONTHS[i][0].toUpperCase()}${MONTHS[i].slice(1)} 1, ${yy}`, unit: null }; });
  s = take(s, new RegExp(`\\b(?:(?:in|for|during|of|last|this) )?${MONTH_RE} (20\\d\\d)\\b`, "g"), (_, m, yr) => month(monthNo(m), +yr, `${m} ${yr}`));
  s = take(s, new RegExp(`\\b(?:in|for|during|last|this|of|(?<=\\bvs)|(?<=\\bthan)|(?<=\\band)) ${MONTH_RE}\\b(?! \\d)`, "g"), (_, m) => { const i = monthNo(m); return month(i, i <= +today.slice(5, 7) - 1 ? y : y - 1, m); });
  s = take(s, new RegExp(`\\b${MONTH_RE.replace("|may|", "|")}\\b(?! \\d)`, "g"), (_, m) => { const i = monthNo(m); return month(i, i <= +today.slice(5, 7) - 1 ? y : y - 1, m); });
  s = take(s, /(?<=\b(?:sales|sold|orders|vs) )may\b|\bmay(?= (?:sales|orders|vs))/g, () => month(4, 4 <= +today.slice(5, 7) - 1 ? y : y - 1, "may"));
  s = take(s, /\bq([1-4])(?: (20\d\d))?\b/g, (_, q, yr) => { const i = (+q - 1) * 3, yy = yr ? +yr : i <= +today.slice(5, 7) - 1 ? y : y - 1; return { ...span("quarter", 0, Date.UTC(yy, i, 1) / DAY, `Q${q} ${yy}`), named: true }; });
  s = take(s, /\b(?:in |for |during |of )?(?<!(?:invoice|order|inv|number|no|po|#) ?)(20\d\d)\b/g, (_, yr) => ({ ...span("year", 0, Date.UTC(+yr, 0, 1) / DAY, yr), named: true }));
  s = take(s, /\bsince (20\d\d)\b/g, (_, yr) => ({ from: `${yr}-01-01`, to: end, said: `since ${yr}`, unit: null }));
  // "the last 90 days" is counted back from the files' last day, so a file a week old still shows 90 days
  s = take(s, /\b(?:in |over |for |during )?(?:the )?(?:last|past|previous) (\d+|two|three|four|five|six|seven|eight|nine|ten|twelve|couple|few)(?: of)? (day|week|month|quarter|year)s?\b/g, (_, n, u) => { const k = num(n), from = back(end, k, u), days = no(end) - no(from) + 1; return k > 0 && days <= 3700 ? { from, to: end, days, said: `the last ${n} ${u}${n === "1" ? "" : "s"}`, unit: null } : null; });
  s = take(s, /\b(?:in|over|for|during) the (?:last|past) (week|month|quarter|year)\b|\b(?:the )?past (week|month|quarter|year)\b/g, (_, a, b) => { const u = a ?? b, from = back(end, 1, u), days = no(end) - no(from) + 1; return { from, to: end, days, said: u === "year" ? "the last 12 months" : `the last ${days} days`, unit: null }; });
  s = take(s, /\b(this|last|previous) (week|month|quarter|year)\b/g, (_, w, u) => span(u, w === "this" ? 0 : 1, t, `${w} ${u}`));
  s = take(s, /\bnext (week|month|quarter|year)\b/g, (_, u) => ({ ...span(u, 0, calendar[u](t)[1] + 1, `next ${u}`), ahead: true }));
  s = take(s, /\byesterday\b/g, () => ({ from: iso(t - 1), to: iso(t - 1), said: "yesterday", unit: null }));
  s = take(s, /\btoday\b/g, () => ({ from: today, to: today, said: "today", unit: null, quiet: true }));
  // "today" beside a real stretch of time, or in "what is overdue today", says nothing more
  const real = spans.filter((x) => !x.quiet).sort((a, b) => a.at - b.at);
  return { left: s.replace(/\s+/g, " ").trim(), spans: real.length ? real : spans };
}
/** The first day of the last n weeks, months or years that end on a day: a month back from Aug 21 starts on Jul 22. */
function back(end, n, unit) {
  if (unit === "day" || unit === "week") return firstOf(n * SIZE[unit], end);
  const d = new Date(no(end) * DAY), m = d.getUTCMonth() - n * { month: 1, quarter: 3, year: 12 }[unit], most = new Date(Date.UTC(d.getUTCFullYear(), m + 1, 0)).getUTCDate();
  return iso(Date.UTC(d.getUTCFullYear(), m, Math.min(most, d.getUTCDate())) / DAY + 1);
}
const inSpan = (p) => (p ? (d) => d >= p.from && d <= p.to : () => true);
const rangeText = (from, to) => (from === to ? dayText(from) : from.slice(0, 4) === to.slice(0, 4) ? `${dayText(from).split(",")[0]} to ${dayText(to)}` : `${dayText(from)} to ${dayText(to)}`);

// ── reading a question ──
const readers = new WeakMap();
/** What names a thing on this map, worked out once for one map. */
function namesOf(ont) {
  if (readers.has(ont)) return readers.get(ont);
  // "Joe's Diner" is asked for as "joe's diner" or "joes diner": a question is read with its 's taken off
  const people = (kind) => ont.things(kind).map((x) => { const name = fold(x._title).replace(/’/g, "'"); return { x, words: name.replace(/'s\b/g, "").replace(/[^a-z0-9&]+/g, " ").trim().split(" "), marked: new Set([...name.matchAll(/([a-z0-9]+)'s\b/g)].map((m) => m[1])) }; });
  const goods = ont.things("item").map((x) => ({ x, words: nameWords([x.item, x.product_line].filter(Boolean).join(" , ")) }));
  const orders = new Map();
  for (const o of ont.things("order")) for (const k of new Set([fold(o.order), fold(o.order).replace(/^\D+/, "")])) if (/\d/.test(k)) (orders.get(k) ?? orders.set(k, []).get(k)).push(o);
  // a credit note's own number finds it, where no invoice has that number
  const invoices = new Set(orders.keys());
  for (const o of ont.back("order")) { const k = fold(o.order); if (/\d/.test(k) && !/, (credit|charge)$/.test(k) && !invoices.has(k)) (orders.get(k) ?? orders.set(k, []).get(k)).push(o); }
  const out = { customer: people("customer"), supplier: people("supplier"), goods, said: new Set(goods.flatMap((g) => [...g.words])), read: reader(goods.map((g) => g.words)), orders,
    codes: new Map(ont.things("item").filter((x) => x.code).map((x) => [fold(x.code), x])), numbers: new Map(ont.things("customer").filter((x) => x.number).map((x) => [fold(x.number), x])),
    kinds: [...new Set(ont.things("customer").map((x) => x.kind).filter(Boolean))] };
  readers.set(ont, out);
  return out;
}
const LEGAL = new Set(["inc", "llc", "ltd", "co", "corp", "company", "and", "the"]);
const known = (w) => MEANS.has(w) || QUIET.has(w);

/** The customers (or suppliers) a question names, by the start of their names or a word only one of them has. */
function partiesIn(tokens, people) {
  const hits = [];
  for (let i = 0; i < tokens.length; i++) {
    if (!tokens[i]) continue;
    let best = 0, found = [], slipped = false;
    // a slip counts only where it reads more of the question than the letters as typed ("wexford precison")
    for (const near of [false, true]) {
      const same = (a, b, p) => a === b || ((b.length > 4 || p.marked.has(b)) && a === `${b}s`) || (near && !MONTHS.includes(a) && a[0] === b[0] && a.length >= 5 && b.length >= 5 && !known(a) && !REAL.has(a) && slips(a, b, a.length >= 8 ? 2 : 1) !== Infinity);
      for (const p of people) {
        let n = 0;
        while (n < p.words.length && tokens[i + n] && same(tokens[i + n], p.words[n], p)) n++;
        // an everyday word that starts a name ("Best Tool", "The Mill") is the name only when more of it is said
        const all = n === p.words.length;
        if (!n || (n === 1 && !all && (known(tokens[i]) || LEGAL.has(tokens[i]) || tokens[i].length < 3)) || (all && n === 1 && known(tokens[i]))) continue;
        if (n > best) { best = n; found = [p.x]; slipped = near; } else if (n === best && slipped === near) found.push(p.x);
      }
    }
    if (!found.length && !known(tokens[i]) && tokens[i].length >= 5) {
      const own = people.filter((p) => p.words.includes(tokens[i]));
      if (own.length === 1) { best = 1; found = [own[0].x]; }
    }
    if (found.length) { hits.push({ at: i, n: best, things: found, slipped, said: tokens.slice(i, i + best).join(" ") }); i += best - 1; }
  }
  return hits;
}

/** The items a question names: the longest run of its words that every word of fits, or a product code. */
function goodsIn(tokens, N) {
  const hits = [];
  for (let i = 0; i < tokens.length; i++) {
    if (!tokens[i]) continue;
    const code = N.codes.get(tokens[i]);
    if (code) { hits.push({ at: i, n: 1, things: [code], said: tokens[i] }); continue; }
    for (let n = Math.min(7, tokens.length - i); n > 0; n--) {
      const run = tokens.slice(i, i + n);
      // a word this file knows starts or ends an item's name only where one of their items has it ("stock pot")
      const edge = (t) => QUIET.has(t) || (MEANS.has(t) && !N.said.has(t) && !N.said.has(t.replace(/s$/, "")));
      if (run.some((t) => !t) || edge(run[0]) || edge(run.at(-1)) || run.every(known) || /^\d+$/.test(run.join(""))) continue;
      const meant = N.read(run.join(" "));
      // "march" is the month, never "marsh" a letter out
      if (!meant || run.some((t) => MONTHS.includes(t) && !N.said.has(t))) continue;
      let got = N.goods.map((g) => ({ g, m: meets(meant, g.words) })).filter((x) => x.m);
      // "gloves" is the gloves, not a box that glove powder comes in: what the thing is, where any is
      const heads = got.filter(({ g, m }) => (m.as ? names(m, g.x._title) : [meant.flatMap((x) => x.own)].flat().some((w) => nameWords(String(g.x._title).split(",")[0]).has(w))));
      if (heads.length) got = heads;
      // "air hose and couplers" is two things, "tap and die set" is one
      if (run.includes("and") || run.includes("or")) got = got.filter(({ g }) => / (?:and|&|or) /.test(fold(g.x._title)));
      if (!got.length) continue;
      hits.push({ at: i, n, things: got.map((x) => x.g.x), said: run.join(" "), slipped: got.some((x) => x.m.slipped), as: got.some((x) => x.m.said) });
      i += n - 1;
      break;
    }
  }
  return hits;
}

function readQuestion(words, ont, day) {
  const end = ont.asOf, today = day && /^\d{4}-\d\d-\d\d$/.test(day) && day >= end ? day : end;
  let s = ` ${fold(words).replace(/\$(?=\d)/g, " over ").replace(/[?!,:;()"]+/g, " ").replace(/\.(?= |$)/g, " ").replace(/\s+/g, " ").trim()} `;
  const N = namesOf(ont);
  s = s.split(" ").map((w) => (N.codes.has(w) || N.orders.has(w) ? w : w.replace(/([a-z])-(?=[a-z])/g, "$1 "))).join(" ");
  s = ` ${returnsSaid(s)} `;
  for (const [re, to] of PHRASES) s = s.replace(re, to);
  s = s.replace(/\s+/g, " ").trim();
  const slipped = [];
  // names first: a customer called May Tool is no month
  const raw = s.split(" ").filter(Boolean);
  const cust = partiesIn(raw, N.customer), supp = partiesIn(raw, N.supplier).filter((h) => !cust.some((c) => c.at < h.at + h.n && h.at < c.at + c.n && c.n >= h.n));
  const parties = [...cust.filter((c) => !supp.some((h) => c.at < h.at + h.n && h.at < c.at + c.n)), ...supp];
  // a word shared with an item's name ("alder boards") belongs to the item when more of the question fits it
  const goodsFirst = goodsIn(raw, N).filter((g) => parties.some((p) => p.at < g.at + g.n && g.at < p.at + p.n && g.n > p.n));
  const names1 = parties.filter((p) => !goodsFirst.some((g) => p.at < g.at + g.n && g.at < p.at + p.n));
  for (const p of names1) { if (p.slipped) slipped.push([p.said, p.things.length === 1 ? p.things[0]._title : p.things[0]._title.split(" ").slice(0, p.n).join(" ")]); for (let i = p.at; i < p.at + p.n; i++) raw[i] = i === p.at ? "|" : ""; }
  const time = timesIn(raw.filter(Boolean).join(" "), today, end);
  const tokens = time.left.split(" ").filter(Boolean).map((w) => (w === "|" ? "" : w));
  const C = new Set(), left = [], numbers = [];
  // the words right after a name's start that belong to no other part: "kestrel [steel works]"
  const afterName = [];
  // an order by its number
  let orders = [];
  tokens.forEach((w, i) => {
    const bare = w.replace(/^#/, ""), after = ["invoice", "order", "inv", "number", "no", "#"].includes(tokens[i - 1]);
    const hit = /\d/.test(bare) && (bare.length >= 3 || after) ? N.orders.get(bare) ?? N.orders.get(bare.replace(/^\D+/, "")) : null;
    if (hit && !orders.length) { orders = hit; tokens[i] = ""; if (tokens[i - 1] === "number" || tokens[i - 1] === "no" || tokens[i - 1] === "#") tokens[i - 1] = ""; } else if (/\d/.test(bare) && after && /^(?:[a-z]{0,4}-?)?\d{3,}$/.test(bare)) { left.push(w); tokens[i] = ""; numbers.push(bare); }
  });
  // a customer by its number, or the customers of a kind the owner has given ("fabricators")
  const custs = names1.filter((p) => p.things[0]._kind === "customer"), supps = names1.filter((p) => p.things[0]._kind === "supplier");
  tokens.forEach((w, i) => { const x = N.numbers.get(w); if (x) { custs.push({ things: [x], said: w }); tokens[i] = ""; } });
  const st = (w) => w.replace(/s$/, "");
  for (const k of N.kinds) {
    const ws = fold(k).split(" ");
    const at = tokens.findIndex((_, i) => ws.every((w, j) => tokens[i + j] && st(tokens[i + j]) === st(w)));
    if (at >= 0) { custs.push({ things: ont.things("customer").filter((x) => x.kind === k), said: tokens.slice(at, at + ws.length).join(" "), kind: k }); for (let j = 0; j < ws.length; j++) tokens[at + j] = ""; }
  }
  const goods = goodsIn(tokens, N);
  for (const g of goods) { if (g.slipped) slipped.push([g.said, g.things[0]._title.split(",")[0].toLowerCase()]); for (let i = g.at; i < g.at + g.n; i++) tokens[i] = ""; }
  let top = null;
  tokens.forEach((w, i) => {
    if (!w || w === "") return;
    const n = num(w);
    if (n && w !== "a" && w !== "no" && !top && ["TOP", "BOTTOM", "LAST"].some((c) => MEANS.get(tokens[i - 1]) === c || MEANS.get(tokens[i + 1]) === c)) { top = Math.min(50, n); return; }
    if (MEANS.has(w)) return void C.add(MEANS.get(w));
    if (QUIET.has(w)) return;
    // one of the words above, a letter out
    if (w.length >= 4 && !/\d/.test(w) && !REAL.has(w)) {
      let best = null, least = Infinity;
      for (const k of MEANS.keys()) if (k.length >= 4 && k[0] === w[0]) {
        const d = slips(w, k, w.length >= 8 ? 2 : 1);
        if (w.length < 5 && k.length !== w.length + 1 && [...w].sort().join("") !== [...k].sort().join("")) continue;
        if (d < least) { best = k; least = d; }
      }
      if (best) { C.add(MEANS.get(best)); slipped.push([w, best]); return; }
    }
    left.push(w);
    if (tokens[i - 1] === "" || (left.at(-2) === tokens[i - 1] && afterName.length)) afterName.push(w);
  });
  // an order we got is a sale: only one got from a supplier is something bought
  if (/\borders?\b/.test(s) && /\b(?:we|i)(?: have)? (?:get|got)\b/.test(fold(words)) && !supps.length && !C.has("SUPP")) C.delete("WEBUY");
  const all = (hits) => { const seen = new Map(); for (const h of hits) for (const x of h.things) seen.set(x._key, x); return hits.length ? { things: [...seen.values()], keys: new Set(seen.keys()), said: and(hits.map((h) => h.kind ? `the kind “${h.kind}”` : h.said)), kind: hits.some((h) => h.kind) } : null; };
  // the words as the gaps' reader knows them: "havent" with its mark back, a slip mended
  const fixed = slipped.reduce((t, [a, b]) => t.replace(new RegExp(`\\b${a.replace(/[^a-z0-9 ]/g, "\\$&")}\\b`), b.toLowerCase()), fold(words)).replace(/\b(have|has|had|did|does|do|is|are|was)nt\b/g, "$1n't").replace(/\bwhos\b/g, "who's");
  return { words, fixed, C, left, afterName, slipped, orders, numbers, top, spans: time.spans, cust: all(custs), supp: all(supps), goods: goods.length > 1 ? { ...all(goods), many: true } : all(goods), today, end, quietDay: time.spans[0]?.quiet };
}

// ── answers ──
const link = (x, t = x._title) => ({ t, kind: x._kind, key: x._key });
const no$ = (ont, ...props) => props.some(([k, p]) => ont.hides?.(k, p));

/** What each answer reads: the map as lines and orders with whose they are. */
const read = new WeakMap();
function sources(ont) {
  if (!read.has(ont)) read.set(ont, sourcesOf(ont));
  return read.get(ont);
}
function sourcesOf(ont) {
  const itemKey = (l) => (l.code ? fold(l.code) : ont.itemByName(l.item) ?? fold(l.item)), party = (kind, name) => ont.same(kind, name);
  const custKey = new Map(), suppKey = new Map();
  for (const c of ont.things("customer")) custKey.set(party("customer", c.account), c);
  for (const c of ont.things("supplier")) suppKey.set(party("supplier", c.supplier), c);
  const items = new Map(ont.things("item").map((x) => [x._key, x]));
  const once = (f) => { const m = new WeakMap(); return (x) => { if (!m.has(x)) m.set(x, f(x)); return m.get(x); }; };
  return { items, itemOf: once((l) => items.get(itemKey(l)) ?? null), custOf: once((o) => custKey.get(party("customer", o.account)) ?? null), suppOf: (b) => suppKey.get(party("supplier", b.supplier)) ?? null };
}

/** The files' first and last day of a kind's dates. */
const edges = new WeakMap();
function firstDay(ont, kind) {
  const m = edges.get(ont) ?? edges.set(ont, {}).get(ont);
  return (m[kind] ??= ont.things(kind).reduce((a, x) => (x.date && x.date < a ? x.date : a), "9999-12-31"));
}

const YEAR = (q) => ({ from: back(q.end, 1, "year"), to: q.end, days: no(q.end) - no(back(q.end, 1, "year")) + 1, said: "the last 12 months", unit: null, assumed: true });
/** A stretch of time as it is said back, cut to what the files hold, with what it leaves out. */
function heldIn(q, ont, p, kind) {
  const first = firstDay(ont, kind), last = q.end, from = p.from < first ? first : p.from, to = p.to > last ? last : p.to, notes = [];
  if (p.from > last) return { empty: `Your files stop on ${dayText(last)}, before ${p.said} starts.`, notes };
  if (p.to < first) return { empty: `Your files start on ${dayText(first)}, after ${p.said}.`, notes };
  if (p.from < first) notes.push(`Your files start on ${dayText(first)}, so anything before that is not in this.`);
  if (p.to > last && last < q.today) notes.push(`Your files stop on ${dayText(last)}, so the days since are not in this.`);
  return { text: rangeText(from, to), notes, from, to };
}

class Stop { constructor(v) { this.v = v; } }
const stop = (v) => { throw new Stop(v); };

/**
 * Each kind of question. need: the words it must have (an array inside: any one of them); may: others it can have; takes:
 * the names it can have (cust, supp, goods, span, top) and with "!" the ones it must. Any other word and it is not this one.
 */
const RULES = [
  { id: "cannot_owe", need: ["WEOWE"], may: "*", takes: "cust supp goods span top", run: () => stop({ say: "Your files say what suppliers billed you, not which bills you have paid, so I can't say what you still owe.", near: ["webuy"] }) },
  { id: "cannot_profit", need: ["PROFIT"], may: "*", takes: "cust supp goods span top", run: () => stop({ say: "I can't work out profit: your files carry sales and supplier bills, not wages, rent and the rest. I can show what each item sells for against what it costs you.", near: ["margin", "sales"] }) },
  { id: "cannot_why", need: ["WHY"], may: "*", takes: "cust supp goods span top", run: () => stop({ say: "I can show what changed, but your files don't say why.", near: ["sales", "customers"] }) },
  { id: "cannot_margin_then", need: ["MARGIN"], may: "*", takes: "cust supp goods span! top", run: () => stop({ say: "I can show each item's margin at its last price and last cost, not for a stretch of time.", near: ["margin"] }) },
  { id: "returns", need: ["BACK"], may: "WHAT WHO CUST ITEM MUCH MANY TOP LAST ORDER UNITS MONTHLY", takes: "cust goods span top", run: returned },
  { id: "due", need: ["DUE"], may: "WHAT WHO INV CUST MUCH PAY WHEN OPEN", takes: "cust span", run: dueIn },
  { id: "overdue", need: ["LATE"], not: ["PAY", "SUPP", "PO", "ORDER"], may: "WHO WHAT CUST INV OWE MUCH MANY TOP OPEN HAVE", takes: "cust top", run: (q, k) => owed(q, k, true) },
  { id: "owed", need: ["OWE"], may: "WHO WHAT CUST INV ORDER MUCH MANY TOP PAY OPEN HAVE LAST", takes: "cust top", run: (q, k) => owed(q, k, false) },
  { id: "open_invoices", need: ["OPEN", "INV"], may: "WHAT WHO CUST MUCH MANY HAVE", takes: "cust", run: (q, k) => owed(q, k, false) },
  { id: "pays", need: ["PAY"], not: ["SPEND"], may: "LONG LAST WHEN AVG MUCH WHAT BUY MANY WHO CUST", takes: "cust span", when: (q) => q.cust || q.spans.length, run: paid },
  { id: "prices", need: [["PRICE", "PAY", "COST"]], may: "MUCH WHAT CUST WHO SELL LAST AVG ITEM", takes: "cust! goods", run: prices },
  { id: "price", need: ["PRICE"], may: "MUCH WHAT CUST WHO SELL LAST ITEM PAY", takes: "goods!", run: prices },
  { id: "cost", need: [["WEPAY", "COST", "PRICE"]], may: "WEBUY MUCH WHAT SUPP WHO LAST ITEM PAY PRICE", takes: "goods! supp", run: costs },
  { id: "cost_supplier", need: [["WEPAY", "PRICE", "COST"]], not: ["MUCH"], may: "WHAT LAST ITEM PRICE", takes: "supp!", run: costs },
  { id: "margin", need: ["MARGIN"], may: "WHAT ITEM TOP BOTTOM LOW HAVE SELL MUCH", takes: "goods supp top", run: margins },
  { id: "should_order", need: ["SHOULD", "ORDER"], may: "WHAT ITEM MANY MUCH LOW", takes: "", run: (q, k) => fromList(q, k, { name: "Running low", recipe: "running_low", inputs: {}, every: "day" }) },
  { id: "low", need: ["LOW"], may: "WHAT ITEM STOCK WHEN WILL NEXT HAVE", takes: "", run: (q, k) => fromList(q, k, { name: "Running low", recipe: "running_low", inputs: {}, every: "day" }) },
  { id: "stock", need: [["STOCK", "HAVE", "LOW"]], may: "MANY MUCH WHAT ITEM UNITS WHEN NEXT HAVE LOW", takes: "goods! supp", run: onHand },
  { id: "stock_all", need: ["STOCK"], may: "MANY MUCH WHAT ITEM UNITS HAVE", takes: "supp", run: onHand },
  { id: "lead", need: ["LEAD"], may: "WHAT LONG SUPP AVG", takes: "supp", run: leads },
  { id: "arriving", need: [["PO", "ARRIVE"]], may: "WHAT WHEN OPEN ORDER NEXT HAVE ITEM MANY SUPP", takes: "supp goods", run: coming },
  { id: "bought_from", need: [["WEBUY", "SUPP"]], may: "BILL WHO WHAT ITEM MUCH MANY TOP SPEND BUY LAST WHEN WEPAY MONTHLY UNITS SELL ORDER", takes: "supp goods span top", run: bought },
  { id: "bought_supplier", need: [["SPEND", "BUY", "WEPAY", "BILL", "ORDER"]], may: "BILL WHAT ITEM MUCH MANY TOP LAST WHEN UNITS MONTHLY", takes: "supp! goods span top", run: bought },
  { id: "by_month", need: ["SELL", ["MONTHLY", "WEEKLY"]], may: "WHAT MUCH MANY ORDER UNITS", takes: "cust goods span", run: byPeriod },
  { id: "compare", need: [["SELL", "SPEND", "BUY", "ORDER"], ["VS", "TREND", "MORE", "LESS"]], may: "WHAT MUCH MANY UNITS SELL SPEND BUY ORDER VS TREND MORE LESS", takes: "cust goods span", when: (q) => q.C.has("SELL") || q.C.has("VS") || q.C.has("TREND"), run: compare },
  { id: "compare_one", need: ["TREND"], may: "WHAT", takes: "cust goods span", when: (q) => q.cust || q.goods, run: compare },
  { id: "compare_two", need: ["VS"], may: "SELL WHAT", takes: "cust goods span!", run: compare },
  { id: "gone", need: ["STOP", ["WHO", "CUST", "BUY", "ORDER"]], may: "WHAT LAST HAVE", takes: "", run: (q, k) => fromList(q, k, { name: "Late on their usual", recipe: "gone_quiet", inputs: { days: 7 }, every: "day" }) },
  { id: "never", need: ["NOT", ["BUY", "ORDER", "WEBUY"]], may: "WHO CUST WHAT EVER", takes: "goods!", when: (q) => q.goods.things.length === 1 && q.goods.things[0].code && (q.C.has("WHO") || q.C.has("CUST")), run: (q, k) => fromList(q, k, { name: `Never bought ${q.goods.things[0]._title.split(",")[0]}`.slice(0, 60), recipe: "never_bought", inputs: { item: q.goods.things[0].code }, every: 1 }) },
  { id: "cust_item", need: [["BUY", "ORDER", "SELL", "SPEND", "UNITS", "MANY"]], may: "MUCH MANY WHAT WHEN LAST UNITS BUY ORDER SELL SPEND EVER CUST INV", takes: "cust! goods! span", run: itemSales },
  { id: "buyers", need: [["WHO", "CUST"]], may: "BUY ORDER SELL SPEND TOP BOTTOM WHAT MUCH MANY LAST UNITS EVER", takes: "goods! cust span top", when: (q) => !q.goods.many, run: buyers },
  { id: "item_sales", need: [["SELL", "ORDER", "BUY", "MANY", "UNITS"]], may: "MUCH MANY WHAT WHEN LAST UNITS SELL HOW", takes: "goods! span", run: itemSales },
  { id: "last_order", need: [["ORDER", "INV", "BUY", "SELL"], ["LAST", "WHEN"]], may: "WHAT WHEN LAST ORDER INV BUY SELL HAVE", takes: "cust!", when: (q) => !q.top, run: lastOrder },
  { id: "cust_buys", need: [["BUY", "ORDER", "ITEM"]], not: ["MUCH", "MANY"], may: "WHAT ITEM TOP BUY SELL ORDER SPEND", takes: "cust! span top", when: (q) => (q.C.has("WHAT") || q.C.has("ITEM") || q.C.has("BUY")) && !q.C.has("INV"), run: topItems },
  { id: "count_orders", need: ["MANY", ["ORDER", "INV"]], may: "HAVE WHAT AVG MUCH", takes: "cust span", run: orderCount },
  { id: "avg_order", need: ["AVG", ["ORDER", "INV", "SELL"]], may: "WHAT MUCH SPEND", takes: "cust span", run: orderCount },
  { id: "orders", need: [["ORDER", "INV"]], not: ["MUCH", "WHO", "CUST", "SELL"], may: "WHAT LAST TOP", takes: "cust span top", when: (q) => q.cust || q.spans.length || q.top || q.C.has("LAST") || q.C.has("TOP"), run: orderList },
  { id: "new_customers", need: ["NEW", "CUST"], may: "WHO WHAT MANY HAVE", takes: "span", when: (q) => q.spans.length, run: newCustomers },
  { id: "count_things", need: ["MANY", ["CUST", "ITEM", "SUPP"]], may: "HAVE WHAT SELL WEBUY BUY", takes: "", run: counts },
  { id: "top_customers", need: [["TOP", "BOTTOM", "SELL", "SPEND", "BUY", "ORDER"], ["CUST", "WHO"]], not: ["ITEM", "INV"], may: "TOP BOTTOM SELL SPEND BUY ORDER WHAT MUCH CUST WHO", takes: "cust span top", when: (q) => !q.cust || q.cust.kind, run: topCustomers },
  { id: "cust_sales", need: [["SELL", "SPEND", "BUY", "ORDER", "MUCH"]], may: "MUCH WHAT SELL SPEND BUY ORDER MANY CUST INV", takes: "cust! span", run: sales },
  { id: "top_items", need: [["TOP", "BOTTOM", "ITEM"], ["ITEM", "SELL"]], not: ["CUST", "WHO", "COST"], may: "TOP BOTTOM ITEM SELL WHAT MUCH UNITS", takes: "supp span top", when: (q) => q.C.has("SELL") || q.C.has("TOP") || q.C.has("BOTTOM"), run: topItems },
  { id: "sales", need: ["SELL"], may: "MUCH WHAT HAVE MANY", takes: "span", run: sales },
];
const has = (C, n) => (Array.isArray(n) ? n.some((x) => C.has(x)) : C.has(n));
function fits(r, q) {
  if (!r.need.every((n) => has(q.C, n)) || (r.not ?? []).some((n) => q.C.has(n))) return false;
  const may = r.may === "*" ? null : new Set([...r.need.flat(), ...r.may.split(" ")]);
  if (may && [...q.C].some((c) => !may.has(c))) return false;
  const takes = new Set(r.takes.replace(/!/g, "").split(" ")), must = r.takes.split(" ").filter((t) => t.endsWith("!")).map((t) => t.slice(0, -1));
  const got = { cust: q.cust, supp: q.supp, goods: q.goods, span: q.spans.length && !q.quietDay ? q.spans : null, top: q.top };
  if (Object.entries(got).some(([k, v]) => v && !takes.has(k)) || must.some((k) => !got[k])) return false;
  if (q.spans.length > 1 && !r.id.startsWith("compare")) return false;
  return !r.when || r.when(q);
}

const theirs = (q) => (q.cust ? (o) => q.cust.keys.has(o) : () => true);
const custWords = (q) => (!q.cust ? "every customer" : q.cust.kind ? q.cust.said : q.cust.things.length === 1 ? q.cust.things[0]._title : `your ${q.cust.things.length} customers called “${q.cust.said}”`);
const goodsWords = (q) => (q.goods.things.length === 1 ? q.goods.things[0]._title : `${q.goods.things.length} items that fit “${q.goods.said}”`);
/** The items as they were read: "3 items that fit “primer” (Epoxy primer; Zinc-rich primer)". */
const goodsRead = (q) => (q.goods.things.length === 1 ? q.goods.things[0]._title : `${goodsWords(q)} (${[...new Set(q.goods.things.map((x) => x._title))].slice(0, 5).join("; ")}${q.goods.things.length > 5 ? "; and more" : ""})`);
const suppWords = (q) => (q.supp.things.length === 1 ? q.supp.things[0]._title : `your ${q.supp.things.length} suppliers called “${q.supp.said}”`);
const named = (g, words) => (g.things.length === 1 ? link(g.things[0]) : words);
const COL = { cust: { name: "Customer" }, item: { name: "Item" }, supp: { name: "Supplier" }, usd: (name) => ({ name, unit: "$" }), n: (name) => ({ name, unit: "n" }), day: (name) => ({ name, unit: "day" }) };
const row = (x, ...cells) => ({ kind: x._kind, key: x._key, title: x._title, cells });
/** An invoice's row, a credit's among them: each opens its own page. */
const paperRow = (k, o, ...cells) => row(o, ...cells);
/** The $ columns someone may not see are never made: v is worked out only where they may. */
const table = (cols, rows, top = 10) => ({ cols: cols.filter(Boolean), rows: rows.slice(0, top), total: rows.length });
const forbid = (k, what, ...props) => { if (no$(k.ont, ...props)) stop({ hidden: true, say: `${what} hidden for your role. The owner can change that in Settings, under Your people.` }); };
const fileOf = (k, which) => k.ont.files?.[which] ?? { invoices: "your invoice export", bills: "your supplier bills", pos: "your purchase orders", sheet: "your stock count" }[which];
/** Two or more things the same words name are each shown, so a total never hides whose it is. */
const list = (raw) => ({ every: 1, ...raw });

/**
 * Every order line in a stretch, with its customer and item, kept to the names asked for: what was bought. back: what came
 * back instead (lib/orders.js), which a sum of dollars or units takes in beside them and nothing else counts.
 */
function linesIn(q, k, held, back = false) {
  const inn = inSpan(held), out = [];
  for (const l of back ? k.ont.back("order_line") : k.ont.things("order_line")) {
    if (!inn(l.date)) continue;
    if (q.goods) { const it = k.src.itemOf(l); if (!it || !q.goods.keys.has(it._key)) continue; }
    if (q.cust) { const c = k.src.custOf(l); if (!c || !q.cust.keys.has(c._key)) continue; }
    out.push(l);
  }
  return out;
}
const ordersIn = (q, k, held, back = false) => { const inn = inSpan(held), mine = theirs(q); return (back ? k.ont.back("order") : k.ont.things("order")).filter((o) => inn(o.date) && (!q.cust || mine(k.src.custOf(o)?._key))); };
function when(q, k, kind, fallback = YEAR(q)) {
  const p = q.spans[0] && !q.quietDay ? q.spans[0] : fallback, held = heldIn(q, k.ont, p, kind);
  if (held.empty) stop({ say: held.empty, near: ["sales"], known: true });
  return { p, ...held };
}
/** Rows by what they are of: { t, xs, all }. all: xs and what came back beside them, for the sums. */
const group = (xs, of, back = []) => {
  const m = new Map();
  for (const x of xs) { const t = of(x); if (!t) continue; const g = m.get(t._key) ?? m.set(t._key, { t, xs: [], all: [] }).get(t._key); g.xs.push(x); g.all.push(x); }
  for (const x of back) m.get(of(x)?._key)?.all.push(x);
  return [...m.values()];
};
/** "After $52 returned.", where a figure has it taken off; none where nothing came back or its dollars are hidden. */
function lessNote(orders, back) {
  const cents = (f) => Math.round([...orders, ...back].reduce((t, x) => t + f(x), 0) * 100), line = (is) => (x) => (x._is === is ? -(x.amount_usd ?? 0) : 0);
  const said = offSaid(cents((x) => x.returned_usd ?? line("back")(x)), cents((x) => x.credited_usd ?? line("off")(x)));
  return said ? [`${said[0].toUpperCase()}${said.slice(1)}.`] : [];
}

/** Where what is owed is read: the owner's own list of open invoices where it said so, else the invoices' file. Days late are counted to its last day, and it says that day. */
function owedSource(k, open, invoices) {
  const list = owedFile(k.ont, open), to = dayText(k.ont.dueTo);
  return list ? `${list}, what was unpaid on ${to}. Days late are counted to that day. The invoices are in ${invoices}` : `${invoices}. Days late are counted to ${to}`;
}
function owed(q, k, late) {
  forbid(k, "What customers owe is", ["order", "total_usd"], ["customer", "open_usd"]);
  const orders = invoicesOf(k.ont).filter((o) => !q.cust || q.cust.keys.has(k.src.custOf(o)?._key));
  if (!k.ont.things("order").some((o) => o.open != null)) stop({ needs: true, say: "Your invoice export doesn't say which invoices are paid, so I can't say who owes you. Send one with paid dates or open balances and I can." });
  if (late && !k.ont.things("order").some((o) => o.due)) stop({ needs: true, say: "Your invoice export carries no due dates, so I can't say what is late. Send one that does and I can." });
  // what is left on each, the credits they have not used off it, as their page and their statement have it (lib/past_due.js)
  const one = q.cust?.things.length === 1, of = (o) => k.src.custOf(o)?._key, unpaid = orders.filter((o) => o.open && (!late || o.days_past_due > 0));
  const credits = late ? [] : k.ont.back("order").filter((o) => o._is === "credit" && o.open && (!q.cust || q.cust.keys.has(of(o)))), usdOf = (o) => (late ? o.past_due_usd : leftOf(o)), worth = (xs) => Math.round(xs.reduce((t, o) => t + usdOf(o), 0) * 100) / 100;
  // who holds more in credits than they owe is owed, and never makes what the rest owe look like less: said apart
  const net = one ? [] : group([...unpaid, ...credits], k.src.custOf).map((g) => ({ t: g.t, usd: worth(g.xs) })), held = net.filter((g) => g.usd < 0), clear = new Set(net.filter((g) => g.usd <= 0).map((g) => g.t._key));
  const open = unpaid.filter((o) => !clear.has(of(o))), spare = credits.filter((o) => !clear.has(of(o))), sum = worth([...open, ...spare]), whom = q.cust ? custWords(q) : null;
  const word = late ? "past their due day" : "not yet paid", read = `invoices ${word}${whom ? `, for ${whom}` : ""}`, from = owedSource(k, unpaid, `${fileOf(k, "invoices")}, ${count(orders.length, "invoice")} up to ${dayText(q.end)}`);
  const took = late ? Math.round(orders.filter((o) => o.open && (o.days_past_due > 0 || isCovered(o, k.ont))).reduce((t, o) => t + leftOf(o) - o.past_due_usd, 0) * 100) / 100 : 0;
  const notes = [...lessNote([], spare), ...(took > 0 ? [`After ${usd(took)} in credits not used yet.`] : []), ...(held.length ? [`Not in it: you owe ${held.length > 3 ? `${count(held.length, "customer")} ${usd(-held.reduce((t, g) => t + g.usd, 0))} in all` : and(held.map((g) => `${g.t._title} ${usd(-g.usd)}`))} in credits not used yet.`] : [])];
  // a credit that is all of it, or more than their bills: what they have in hand with the owner, never a debt below nothing
  const hold = one && sum < 0 ? [link(q.cust.things[0]), ` owes you nothing. You owe them ${usd(-sum)} in ${spare.length === 1 ? "a credit" : `${count(spare.length, "credit")}`} not used yet${open.length ? `, with ${count(open.length, "invoice")} taken off` : ""}.`] : null;
  if (!open.length && !hold) return { say: [q.cust ? named(q.cust, `None of ${whom}`) : "Nobody", ` ${q.cust?.things.length === 1 ? "has nothing" : "has anything"} ${late ? "past due" : "unpaid"}.`], read, from, notes };
  const byInvoice = (q.C.has("INV") && !q.C.has("WHO") && !q.C.has("CUST")) || one;
  const say = hold ?? (one ? [link(q.cust.things[0]), late ? " is late on " : " owes you ", usd(sum), ` on ${count(open.length, "invoice")}.`]
    : [`${usd(sum)} ${late ? "is past due" : "is owed to you"} on ${count(open.length, "invoice")}${whom ? ` by ${whom}` : ""}.`]);
  if (byInvoice) {
    const rows = [...open, ...spare].sort((a, b) => (b.days_past_due ?? 0) - (a.days_past_due ?? 0) || (a.date < b.date ? -1 : 1));
    return { say, read, from, notes, ...table([{ name: "Invoice" }, COL.cust, COL.day("Invoiced"), COL.day("Due"), COL.n("Days late"), COL.usd(late ? "Past due" : "Left to pay")], rows.map((o) => paperRow(k, o, o.order, o.account, o.date, o.due, o.days_past_due ?? null, usdOf(o))), q.top ?? 10),
      keep: q.cust ? null : late ? list({ name: "Past due", recipe: "late_invoices", inputs: {}, every: 5 }) : list({ name: "Unpaid invoices", query: { table: "orders", where: [{ field: "open", op: "=", value: true }], fields: ["order", "account", "left_usd", "due"], sort: [{ by: "due", dir: "asc" }], limit: 200 } }) };
  }
  const rows = group(open, k.src.custOf, spare).map((g) => ({ ...g, usd: worth(g.all), late: Math.max(0, ...g.xs.map((o) => o.days_past_due ?? 0)) })).sort((a, b) => b.usd - a.usd);
  return { say: q.cust ? say : [...say, ` ${count(rows.length, "customer")}, the most first.`], read, from, notes,
    ...table([COL.cust, COL.usd(late ? "Past due" : "Owes"), COL.n("Invoices"), COL.n("Most days late")], rows.map((g) => row(g.t, g.t._title, g.usd, g.xs.length, g.late)), q.top ?? 10),
    keep: q.cust ? null : late ? list({ name: "Past due", recipe: "late_invoices", inputs: {}, every: 5 }) : list({ name: "Who owes me", query: { table: "accounts", where: [{ field: "open_usd", op: ">", value: 0 }], fields: ["account", "open_usd"], sort: [{ by: "open_usd", dir: "desc" }], limit: 200 } }) };
}

/** Open invoices by the day they are due: in a stretch, ahead or behind, or all of them, the soonest first. */
function dueIn(q, k) {
  forbid(k, "What customers owe is", ["order", "total_usd"]);
  const all = invoicesOf(k.ont);
  if (!all.some((o) => o.due)) stop({ needs: true, say: "Your invoice export carries no due dates, so I can't say what is due when. Send one that does and I can." });
  if (!all.some((o) => o.open != null)) stop({ needs: true, say: "Your invoice export doesn't say which invoices are paid, so I can't say what is still due." });
  let p = q.spans.length && !q.quietDay ? q.spans[0] : q.quietDay ? { from: q.today, to: q.today, said: "today" } : null;
  // a month said alone is the one just gone everywhere else; for what is due it is the nearest, ahead or behind
  if (p?.bare && no(p.from) + 365 - no(q.today) < 183) p = { ...span("month", 0, no(p.from) + 366, p.said), named: true };
  const inn = inSpan(p);
  const xs = all.filter((o) => o.open && o.due && inn(o.due) && (!q.cust || q.cust.keys.has(k.src.custOf(o)?._key))).sort((a, b) => (a.due < b.due ? -1 : 1)), whom = q.cust ? ` from ${custWords(q)}` : "";
  return { say: [xs.length ? `${count(xs.length, "unpaid invoice")}${whom} ${xs.length === 1 ? "is" : "are"} due${p ? ` ${inWords(p)}` : ""}, ${usd(addLeft(xs))} in all.` : `No unpaid invoice${whom} is due${p ? ` ${inWords(p)}` : ""}.`], read: `unpaid invoices by due day${p ? `, ${rangeText(p.from, p.to)}` : ""}${whom}`, from: `${fileOf(k, "invoices")}, up to ${dayText(q.end)}`,
    notes: q.end < q.today ? [`Your files stop on ${dayText(q.end)}, so one paid since still shows.`] : [], ...table([{ name: "Invoice" }, COL.cust, COL.day("Due"), COL.usd("Left to pay")], xs.map((o) => row(o, o.order, o.account, o.due, leftOf(o)))) };
}

function paid(q, k) {
  const pays = k.ont.things("payment").filter((p) => !q.cust || q.cust.keys.has(k.src.custOf(p)?._key));
  if (!k.ont.things("payment").length) stop({ needs: true, say: "Your invoice export carries no paid dates, so I can't say who paid or when. Send one that does and I can." });
  const money = !no$(k.ont, ["payment", "amount_usd"]);
  if (q.spans.length && !q.quietDay) {
    forbid(k, "What customers paid is", ["payment", "amount_usd"]);
    const p = q.spans[0]; if (p.from > q.end) stop({ say: `Your files stop on ${dayText(q.end)}, before ${p.said} starts.`, known: true });
    const xs = pays.filter((x) => inSpan(p)(x.paid)), used = k.ont.back("payment").filter((x) => inSpan(p)(x.paid) && (!q.cust || q.cust.keys.has(k.src.custOf(x)?._key))), rows = group(xs, k.src.custOf, used).map((g) => ({ ...g, usd: add(g.all, (x) => x.amount_usd) })).sort((a, b) => b.usd - a.usd);
    return { say: [q.cust ? named(q.cust, custWords(q)) : "Customers", ` paid you ${usd(add([...xs, ...used], (x) => x.amount_usd))} ${inWords(p)}${soFar(q, p)}, on ${count(xs.length, "invoice")}.`], read: `invoices marked paid, ${rangeText(p.from, p.to > q.end ? q.end : p.to)}`,
      notes: p.to > q.end && q.end < q.today ? [`Your files stop on ${dayText(q.end)}, so the days since are not in this.`] : [], from: `the paid dates in ${fileOf(k, "invoices")}`, ...table([COL.cust, COL.usd("Paid"), COL.n("Invoices")], rows.map((g) => row(g.t, g.t._title, g.usd, g.xs.length))) };
  }
  if (!q.C.has("LONG") && !q.C.has("LAST") && !q.C.has("WHEN") && !q.C.has("AVG") && q.C.has("WHAT")) stop({ near: ["paid"] });
  const rows = q.cust.things.map((c) => { const mine = pays.filter((p) => k.src.custOf(p)?._key === c._key).sort((a, b) => (a.paid < b.paid ? 1 : -1)); return { c, mine, last: mine[0] ?? null }; });
  const one = rows.length === 1 ? rows[0] : null, slow = q.C.has("LONG") || q.C.has("AVG");
  const say = !one ? [`${count(rows.length, "customer")} called “${q.cust.said}”: how each one pays.`]
    : slow ? [link(one.c), one.c.days_to_pay == null ? " has too few paid invoices to say how long they usually take." : ` usually pays about ${count(one.c.days_to_pay, "day")} after the invoice.`]
      : [link(one.c), one.last ? ` last paid on ${dayText(one.last.paid)}: ${money ? `${usd(one.last.amount_usd)} on ` : ""}invoice ${one.last.order}.` : " has no paid invoice in your files."];
  if (one?.last && !slow) return { say, read: `the paid invoices of ${custWords(q)}, the latest first`, from: `the paid dates in ${fileOf(k, "invoices")}`,
    ...table([{ name: "Invoice" }, COL.day("Paid"), COL.n("Days it took"), money && COL.usd("Amount")], one.mine.map((p) => row(k.ont.linked(p, "settles")[0] ?? p, p.order, p.paid, p.days_to_pay, ...(money ? [p.amount_usd] : [])))) };
  return { say, read: `how ${custWords(q)} pay${one ? "s" : ""}`, from: `the paid dates in ${fileOf(k, "invoices")}; the usual is over the last 6 paid invoices`,
    ...table([COL.cust, COL.n("Usual days to pay"), COL.day("Last paid"), money && COL.usd("Last payment")], rows.map((r) => row(r.c, r.c._title, r.c.days_to_pay, r.last?.paid ?? null, ...(money ? [r.last?.amount_usd ?? null] : [])))) };
}

function prices(q, k) {
  forbid(k, "Prices are", ["price", "unit_price_usd"]);
  const now = k.ont.things("price").filter((p) => p.current && (!q.cust || q.cust.keys.has(k.src.custOf(p)?._key)) && (!q.goods || q.goods.keys.has(k.src.itemOf(p)?._key)));
  // "what does Alder pay": for what? with no item named only the word price asks for them all
  if (!q.goods && !q.C.has("PRICE")) stop({ near: ["price"] });
  const read = `the last price each customer paid${q.goods ? ` for ${goodsRead(q)}` : ""}${q.cust ? `, for ${custWords(q)}` : ""}`, from = `unit prices in ${fileOf(k, "invoices")}, up to ${dayText(q.end)}`;
  if (!now.length) {
    if (q.cust) return { say: [named(q.cust, custWords(q)), ` ${q.cust.things.length === 1 ? "has" : "have"} no ${q.goods ? q.goods.said : "item"} on any invoice with a unit price.`], read, from };
    if (q.goods.things.some((x) => x.sold === false)) stop({ near: ["cost"], say: `You buy ${q.goods.said} and don't sell it, so it has a cost and no price.` });
    stop({ say: `None of your invoices carry a unit price for ${q.goods.said}.` });
  }
  const v = now.map((p) => p.unit_price_usd), lo = Math.min(...v), hi = Math.max(...v), one = now.length === 1 ? now[0] : null;
  const say = one ? [link(k.src.custOf(one)), ` pays ${usd2(one.unit_price_usd)} for `, link(k.src.itemOf(one)), ", last charged ", dayText(one.to), "."]
    : q.goods?.things.length === 1 ? [`${count(now.length, "customer")}${q.cust ? ` of ${custWords(q)}` : ""} last paid ${lo === hi ? usd2(lo) : `from ${usd2(lo)} to ${usd2(hi)}`} for `, link(q.goods.things[0]), "."]
      : [`${count(now.length, "price")}${q.goods ? ` for ${goodsWords(q)}` : ""}${q.cust ? ` paid by ${custWords(q)}` : ""}, the latest first.`];
  const rows = now.sort((a, b) => (a.to < b.to ? 1 : a.to > b.to ? -1 : b.unit_price_usd - a.unit_price_usd));
  return { say, read, from, ...table([COL.cust, COL.item, { name: "Pays", unit: "$$" }, COL.day("Last charged")], rows.map((p) => { const c = k.src.custOf(p); return row(c, c._title, { t: p.item, kind: "item", key: k.src.itemOf(p)?._key }, p.unit_price_usd, p.to); })) };
}
const usd2 = priceSaid;

function costs(q, k) {
  // "how much are gloves", "what do gloves cost": the owner's cost, with the price beside it, so neither passes for the other
  forbid(k, "What things cost you is", ["supplier_bill", "unit_cost_usd"]);
  if (!k.ont.things("supplier_bill").length) stop({ needs: true, say: "I need your supplier bills to say what things cost you." });
  const bills = k.ont.things("supplier_bill").filter((b) => !b.credit && b.unit_cost_usd != null && (!q.goods || q.goods.keys.has(k.src.itemOf(b)?._key)) && (!q.supp || q.supp.keys.has(k.src.suppOf(b)?._key)));
  const read = `the last unit cost on a supplier bill${q.goods ? `, for ${goodsRead(q)}` : ""}${q.supp ? `, from ${suppWords(q)}` : ""}`, from = `${fileOf(k, "bills")}, up to ${dayText(q.end)}`;
  if (!bills.length) return { say: [`No bill${q.supp ? ` from ${suppWords(q)}` : ""} carries a unit cost${q.goods ? ` for ${goodsWords(q)}` : ""}.`], read, from };
  const sold = !no$(k.ont, ["item", "last_price_usd"]);
  const rows = [...group(bills, k.src.itemOf)].map((g) => { const xs = g.xs.sort((a, b) => (a.date < b.date ? 1 : -1)), then = xs.find((b) => b.date <= iso(no(xs[0].date) - 330)); return { ...g, last: xs[0], then }; }).sort((a, b) => a.t._title.localeCompare(b.t._title));
  const one = rows.length === 1 ? rows[0] : null;
  return { say: one ? ["You last paid ", link(k.src.suppOf(one.last)), ` ${usd2(one.last.unit_cost_usd)} for `, link(one.t), `, on ${dayText(one.last.date)}.`] : [`What ${count(rows.length, "item")} last cost you${q.supp ? ` from ${suppWords(q)}` : ""}.`], read, from,
    ...table([COL.item, COL.supp, { name: "Last cost", unit: "$$" }, COL.day("On"), { name: "About a year before", unit: "$$" }, sold && { name: "Last sold at", unit: "$$" }],
      rows.map((g) => row(g.t, g.t._title, g.last.supplier, g.last.unit_cost_usd, g.last.date, g.then?.unit_cost_usd ?? null, ...(sold ? [g.t.last_price_usd] : [])))) };
}

function margins(q, k) {
  forbid(k, "Margins are", ["item", "margin_pct"]);
  const xs = k.ont.things("item").filter((x) => x.sold && x.margin_pct != null && (!q.goods || q.goods.keys.has(x._key)) && (!q.supp || q.supp.keys.has(k.src.suppOf({ supplier: x.supplier })?._key)));
  const read = `each item's last price against its last cost${q.goods ? `, for ${goodsRead(q)}` : ""}${q.supp ? `, from ${suppWords(q)}` : ""}`, from = `the last price in ${fileOf(k, "invoices")} and the last cost in ${fileOf(k, "bills")}`;
  if (!xs.length) stop({ needs: true, say: k.ont.things("supplier_bill").length && !k.ont.things("item").some((x) => x.sold && x.last_cost_usd != null) ? "Your supplier bills are for what you make things from, not for what you sell, so no item has a cost of its own to set beside its price." : "None of those items has both a price on your invoices and a cost on your supplier bills, so there is no margin to show." });
  const high = q.C.has("TOP"), rows = xs.sort((a, b) => (high ? b.margin_pct - a.margin_pct : a.margin_pct - b.margin_pct)), one = xs.length === 1 ? xs[0] : null;
  return { say: one ? [link(one), ` sells for ${usd2(one.last_price_usd)} and costs you ${usd2(one.last_cost_usd)}: a ${one.margin_pct}% margin.`] : [`${count(rows.length, "item")}, from ${rows[0].margin_pct}% to ${rows.at(-1).margin_pct}%, the ${high ? "highest" : "lowest"} first.`],
    read, from, notes: ["Before freight, labor and overhead: your files don't carry those."], ...table([COL.item, { name: "Margin", unit: "%" }, { name: "Last price", unit: "$$" }, { name: "Last cost", unit: "$$" }], rows.map((x) => row(x, x._title, x.margin_pct, x.last_price_usd, x.last_cost_usd)), q.top ?? 10),
    keep: q.goods || q.supp ? null : list({ name: high ? "Highest margins" : "Margin by item", query: { table: "items", where: [{ field: "margin_pct", op: "not_empty" }], fields: ["item", "margin_pct", "last_price_usd", "last_cost_usd"], sort: [{ by: "margin_pct", dir: high ? "desc" : "asc" }], limit: q.top ?? 200 } }) };
}

function onHand(q, k) {
  const all = k.ont.things("stock");
  if (!all.length) stop({ needs: true, say: "I need a stock count to say what is on hand: one line an item, how many, and the day counted." });
  const xs = all.filter((s) => (!q.goods || q.goods.keys.has(k.src.itemOf(s)?._key)) && (!q.supp || q.supp.keys.has(k.src.suppOf(s)?._key)));
  const read = `stock on hand${q.goods ? `, for ${goodsRead(q)}` : ""}${q.supp ? `, from ${suppWords(q)}` : ""}`, from = `${fileOf(k, "sheet")}, plus bills since, less invoices since, up to ${dayText(q.end)}`;
  if (!xs.length) return { say: [`${q.goods ? goodsWords(q) : "That"} is not on your stock count.`], read, from };
  const one = xs.length === 1 ? xs[0] : null, it = one && k.src.itemOf(one), soon = one?.days_left != null ? ` At the pace it sells, that lasts about ${count(one.days_left, "day")}.` : "";
  return { say: one ? [`About ${count(one.on_hand, "unit")} of `, it ? link(it) : one.item, ` on hand.${soon}`] : [`${count(xs.length, "item")} on your stock count, the first to run out first.`], read, from, notes: soon ? ["How long it lasts is an estimate from its recent pace."] : [],
    ...table([COL.item, COL.n("On hand"), COL.n("Days left (estimate)"), COL.day("Counted")], [...xs].sort((a, b) => (a.days_left ?? 1e9) - (b.days_left ?? 1e9)).map((s) => row(k.src.itemOf(s) ?? s, s.item, s.on_hand, s.days_left, s.counted_on))) };
}

function leads(q, k) {
  const xs = k.ont.things("supplier").filter((s) => s.lead_days != null && (!q.supp || q.supp.keys.has(s._key))).sort((a, b) => b.lead_days - a.lead_days);
  if (!xs.length) stop({ needs: true, say: "I need your purchase orders, with the day ordered and the day received, to say how long a supplier takes." });
  return { say: xs.length === 1 ? [link(xs[0]), ` usually takes ${count(xs[0].lead_days, "day")} from order to arrival.`] : [`How long ${count(xs.length, "supplier")} usually take from order to arrival, the slowest first.`], read: "the usual days from a purchase order to its arrival", from: fileOf(k, "pos"),
    ...table([COL.supp, COL.n("Usual days")], xs.map((s) => row(s, s._title, s.lead_days))) };
}

function coming(q, k) {
  const all = k.ont.things("purchase_order");
  if (!all.length) stop({ needs: true, say: "I need your purchase orders to say what is on its way." });
  const xs = all.filter((p) => p.open && (!q.supp || q.supp.keys.has(k.src.suppOf(p)?._key)) && (!q.goods || q.goods.keys.has(k.src.itemOf(p)?._key))).sort((a, b) => (a.ordered < b.ordered ? -1 : 1));
  const about = `${q.goods ? ` for ${goodsWords(q)}` : ""}${q.supp ? ` with ${suppWords(q)}` : ""}`, read = `purchase order lines not yet received${about}`, from = `${fileOf(k, "pos")}, up to ${dayText(q.end)}`;
  if (!xs.length) return { say: [`Nothing is on order${about}: every purchase order line has a day received.`], read, from };
  return { say: [`${count(xs.length, "purchase order line")} not yet received${about}, the oldest first.`], read, from, ...table([{ name: "Purchase order" }, COL.supp, COL.item, COL.n("How many"), COL.day("Ordered"), COL.n("Its supplier's usual days")],
    xs.map((p) => row(p, p.po ?? "No number", p.supplier, p.item ?? p.code, p.qty, p.ordered, k.src.suppOf(p)?.lead_days ?? null))) };
}

function bought(q, k) {
  forbid(k, "What you buy and spend is", ["supplier_bill", "amount_usd"]);
  if (!k.ont.things("supplier_bill").length) stop({ needs: true, say: "I need your supplier bills to say what you buy and from whom." });
  const C = q.C, w = when(q, k, "supplier_bill");
  const xs = k.ont.things("supplier_bill").filter((b) => inSpan(w.p)(b.date) && (!q.supp || q.supp.keys.has(k.src.suppOf(b)?._key)) && (!q.goods || q.goods.keys.has(k.src.itemOf(b)?._key)));
  const sum = add(xs, (b) => b.amount_usd), about = `${q.goods ? ` of ${goodsWords(q)}` : ""}${q.supp ? ` from ${suppWords(q)}` : ""}`;
  const base = { read: `supplier bills${about}, ${w.text}`, from: `${fileOf(k, "bills")}, ${count(xs.length, "bill line")}, less credits`, notes: [...w.notes, ...(q.supp || q.goods || C.has("SUPP") ? [] : ["Only what suppliers billed: wages, rent and the rest are not in your files."])] };
  if (C.has("WHEN") || C.has("LAST")) {
    const last = k.ont.things("supplier_bill").filter((b) => !b.credit && (!q.supp || q.supp.keys.has(k.src.suppOf(b)?._key)) && (!q.goods || q.goods.keys.has(k.src.itemOf(b)?._key))).sort((a, b) => (a.date < b.date ? 1 : -1));
    if (!last.length || (!q.supp && !q.goods)) stop({ near: ["webuy"] });
    const day = last.filter((b) => b.date === last[0].date);
    return { say: ["The last bill", about, ` is dated ${dayText(last[0].date)}.`], read: `the latest supplier bill${about}`, from: fileOf(k, "bills"), ...table([COL.item, COL.supp, COL.n("How many"), { name: "Unit cost", unit: "$$" }, COL.usd("Amount")], day.map((b) => row(k.src.itemOf(b) ?? b, b.item, b.supplier, b.qty, b.unit_cost_usd, b.amount_usd))) };
  }
  if (!xs.length) return { ...base, say: [`No supplier bill${about} ${inWords(w.p)}.`] };
  const bySupplier = !q.supp && (C.has("WHO") || C.has("SUPP") || q.goods || !C.has("ITEM"));
  const rows = group(xs, bySupplier ? k.src.suppOf : k.src.itemOf).map((g) => ({ ...g, usd: add(g.xs, (b) => b.amount_usd), qty: add(g.xs.filter((b) => !b.credit), (b) => b.qty), last: g.xs.reduce((m, b) => (b.date > m ? b.date : m), "") })).sort((a, b) => b.usd - a.usd);
  return { ...base, say: [`You were billed ${usd(sum)}${about} ${inWords(w.p)}${soFar(q, w.p)}${rows.length > 1 ? ", most of all " : ""}`, ...(rows.length > 1 ? [bySupplier ? "by " : "for ", link(rows[0].t), ` (${usd(rows[0].usd)}).`] : ["."])], ...table([bySupplier ? COL.supp : COL.item, COL.usd("Billed"), COL.n("Units"), COL.day("Last bill")], rows.map((g) => row(g.t, g.t._title, g.usd, g.qty, g.last)), q.top ?? 10) };
}

/** Said after a stretch that runs past the files: still going, or cut short by where they stop. */
const soFar = (q, p) => (p.to <= q.end ? "" : p.to >= q.today ? " so far" : `, up to ${dayText(q.end)}`);
const inWords = (p) => (p.assumed || p.days ? `over ${p.said}` : /^since|yesterday|today/.test(p.said) ? p.said : /^(this|last|previous|next)/.test(p.said) ? p.said : `in ${p.said.replace(/^[a-z]/, (c) => c.toUpperCase())}`);
const assumed = (w) => (w.p.assumed ? ["You didn't say since when, so this is the last 12 months."] : []);

const monthText = (m) => `${MONTHS[+m.slice(5, 7) - 1].replace(/^./, (c) => c.toUpperCase())} ${m.slice(0, 4)}`;
/** What customers sent back in a stretch: by customer, by item or by month where the words say which, else each one, the latest first. */
function returned(q, k) {
  if (!k.ont.things("return").length) stop({ say: "Nothing in your invoices came back: they hold no line with a quantity below zero." });
  const money = !no$(k.ont, ["order_line", "amount_usd"], ["return", "amount_usd"]), w = when(q, k, "order"), inn = inSpan(w.p);
  const xs = k.ont.things("return").filter((r) => inn(r.date) && (!q.cust || q.cust.keys.has(k.src.custOf(r)?._key)) && (!q.goods || q.goods.keys.has(k.src.itemOf(r)?._key))), sum = (rs) => add(rs, (r) => r.amount_usd), many = (rs) => add(rs, (r) => r.qty);
  const whom = q.cust ? ` from ${custWords(q)}` : "", base = { read: `goods sent back${whom}${q.goods ? `, only ${goodsRead(q)}` : ""}, ${w.text}`, from: `${fileOf(k, "invoices")}, lines with a quantity below zero`, notes: [...assumed(w), ...w.notes] };
  if (!xs.length) return { ...base, say: [`Nothing came back${whom} ${inWords(w.p)}.`] };
  const came = `${count(many(xs), "unit")} came back${whom} ${inWords(w.p)}${money ? `, worth ${usd(sum(xs))}` : ""}`, cols = [money && COL.usd("Given back"), COL.n("Units")], cells = (rs) => [...(money ? [sum(rs)] : []), many(rs)], most = (a, b) => (money ? b.usd - a.usd : b.n - a.n);
  const by = q.C.has("MONTHLY") ? "month" : (q.C.has("WHO") || q.C.has("CUST")) && !q.cust ? "cust" : q.C.has("ITEM") || q.C.has("TOP") ? "item" : null;
  if (by === "month") { const ms = [...Map.groupBy(xs, (r) => r.date.slice(0, 7))].sort((a, b) => (a[0] < b[0] ? 1 : -1)); return { ...base, say: [`${came}, the latest month first.`], ...table([{ name: "Month" }, ...cols], ms.map(([m, rs]) => ({ cells: [monthText(m), ...cells(rs)] })), q.top ?? 13) }; }
  if (by) { const rows = group(xs, by === "cust" ? k.src.custOf : k.src.itemOf).map((g) => ({ ...g, usd: sum(g.xs), n: many(g.xs), last: g.xs.reduce((m, r) => (r.date > m ? r.date : m), "") })).sort(most); return { ...base, say: [`${came}. The most: `, link(rows[0].t), "."], ...table([by === "cust" ? COL.cust : COL.item, ...cols, COL.day("Last time")], rows.map((g) => row(g.t, g.t._title, ...cells(g.xs), g.last)), q.top ?? 10) }; }
  return { ...base, say: [`${came}, the latest first.`], ...table([COL.item, COL.cust, ...cols, COL.day("Sent back")], xs.sort((a, b) => (a.date < b.date ? 1 : -1)).map((r) => row(k.src.itemOf(r) ?? r, r.item, r.account, ...cells([r]), r.date)), q.top ?? 10) };
}

function topCustomers(q, k) {
  forbid(k, "What customers spend is", ["customer", "spend_usd"], ["order", "total_usd"]);
  const w = when(q, k, "order"), xs = ordersIn(q, k, w.p), spare = ordersIn(q, k, w.p, true), low = q.C.has("BOTTOM");
  const rows = group(xs, k.src.custOf, spare).map((g) => ({ ...g, usd: add(g.all, (o) => o.total_usd), last: g.xs.reduce((m, o) => (o.date > m ? o.date : m), "") })).sort((a, b) => (low ? a.usd - b.usd : b.usd - a.usd)), all = add([...xs, ...spare], (o) => o.total_usd);
  const base = { read: `customers by what they were invoiced${q.cust ? `, only ${q.cust.said}` : ""}, ${w.text}`, from: `${fileOf(k, "invoices")}, ${count(xs.length, "invoice")}`, notes: [...assumed(w), ...w.notes, ...lessNote(xs, spare)] };
  if (!rows.length) return { ...base, say: [`No customer ordered ${inWords(w.p)}.`] };
  const top = q.top ?? 10;
  return { ...base, say: [link(rows[0].t), ` ${low ? "bought the least of those who bought" : "bought the most"}: ${usd(rows[0].usd)} ${inWords(w.p)}. ${count(rows.length, "customer")} came to ${usd(all)}.`],
    ...table([COL.cust, COL.usd("Invoiced"), { name: "Share", unit: "%" }, COL.n("Orders"), COL.day("Last order")], rows.map((g) => row(g.t, g.t._title, g.usd, all > 0 ? Math.round((g.usd / all) * 1000) / 10 : null, g.xs.length, g.last)), top),
    keep: !low && !q.cust && w.p.days >= 7 ? list({ name: `Top ${top} customers`, recipe: "biggest", inputs: { days: w.p.days, top } }) : null };
}

function topItems(q, k) {
  const money = !no$(k.ont, ["order_line", "amount_usd"]), units = !money || q.C.has("UNITS");
  const w = when(q, k, "order_line"), xs = linesIn(q, k, w.p), spare = linesIn(q, k, w.p, true), low = q.C.has("BOTTOM");
  const got = new Map(group(xs, k.src.itemOf, spare).map((g) => [g.t._key, g]));
  // what sold nothing at all is what sells least
  if (low && !q.cust) for (const x of k.src.items.values()) if (x.sold && !x.charge && !got.has(x._key)) got.set(x._key, { t: x, xs: [], all: spare.filter((l) => k.src.itemOf(l)?._key === x._key) });
  const rows = [...got.values()].filter((g) => !q.supp || q.supp.keys.has(k.src.suppOf({ supplier: g.t.supplier })?._key)).map((g) => ({ ...g, usd: money ? add(g.all, (l) => l.amount_usd) : null, qty: add(g.all, (l) => l.qty), last: g.xs.reduce((m, l) => (l.date > m ? l.date : m), "") || g.t.last_sold }));
  const by = units ? "qty" : "usd";
  rows.sort((a, b) => (low ? a[by] - b[by] : b[by] - a[by]) || a.t._title.localeCompare(b.t._title));
  const who = q.cust ? `, bought by ${custWords(q)}` : "", base = { read: `items by ${units ? "how many sold" : "dollars invoiced"}${who}${q.supp ? `, supplied by ${suppWords(q)}` : ""}, ${w.text}`, from: `${fileOf(k, "invoices")}, ${count(rows.reduce((n, g) => n + g.xs.length, 0), "invoice line")}`, notes: [...assumed(w), ...w.notes] };
  // freight, a fee and money off are in what was sold, and are no item: the total is the one the months and the customers come to
  const all = money ? add([...xs, ...spare], (l) => l.amount_usd) : 0, beside = Math.round((all - add(rows, (g) => g.usd ?? 0)) * 100) / 100;
  if (money && !units && !q.supp && !q.cust && !low && Math.abs(beside) >= 0.5) base.notes.push(`${usd(all)} is all you invoiced: freight, fees and money off are ${usd(beside)} of it.`);
  if (!rows.length) return { ...base, say: [`${q.cust ? custWords(q) : "Nobody"} bought nothing ${inWords(w.p)}.`.replace("Nobody bought nothing", "Nothing sold")] };
  const f = rows[0], amount = units ? count(f.qty, "unit") : usd(f.usd), top = q.top ?? 10;
  return { ...base, say: q.cust ? [named(q.cust, custWords(q)), ` bought ${count(rows.length, "item")} ${inWords(w.p)}, most of all `, link(f.t), ` (${amount}).`] : [link(f.t), ` sold the ${low ? "least" : "most"}: ${amount}${units || q.supp || low ? "" : ` of the ${usd(all)} you sold`} ${inWords(w.p)}.`],
    ...table([COL.item, money && COL.usd("Sales"), COL.n("Units"), COL.day("Last sold")], rows.map((g) => row(g.t, g.t._title, ...(money ? [g.usd] : []), g.qty, g.last)), top),
    keep: !q.cust && !q.supp && !low && !units && w.p.days ? list({ name: `Top ${top} items`, tool: { name: `Top ${top} items`, of: "item", where: [{ property: "rank", op: "<=", value: top }, { property: "period_usd", op: ">", value: 0 }], blocks: [
      { block: "calculation", id: "p", name: "period_usd", unit: "$", formula: { sum: { path: ["line_item"], property: "amount_usd", where: [{ property: "date", op: ">=", value: inLast(w.p.days) }] } } },
      { block: "calculation", id: "r", name: "rank", rank: { by: "period_usd" } }, { id: "rows", block: "table", show: ["item", "period_usd", "last_sold"], sort: [{ by: "period_usd", dir: "desc" }], limit: Math.min(50, top) }] } }) : null };
}

function buyers(q, k) {
  const money = !no$(k.ont, ["order_line", "amount_usd"]), w = when(q, k, "order_line"), xs = linesIn(q, k, w.p), low = q.C.has("BOTTOM");
  const rows = group(xs, k.src.custOf, linesIn(q, k, w.p, true)).map((g) => ({ ...g, usd: money ? add(g.all, (l) => l.amount_usd) : null, qty: add(g.all, (l) => l.qty), last: g.xs.reduce((m, l) => (l.date > m ? l.date : m), "") })), by = money && !q.C.has("UNITS") ? "usd" : "qty";
  rows.sort((a, b) => (low ? a[by] - b[by] : b[by] - a[by]) || a.t._title.localeCompare(b.t._title));
  const base = { read: `customers with ${goodsRead(q)} on an invoice${q.cust ? `, only ${custWords(q)}` : ""}, ${w.text}`, from: `${fileOf(k, "invoices")}, ${count(xs.length, "invoice line")}`, notes: [...assumed(w), ...w.notes] };
  if (!rows.length) return { ...base, say: ["Nobody bought ", named(q.goods, goodsWords(q)), ` ${inWords(w.p)}.`] };
  const one = q.goods.things.length === 1 ? q.goods.things[0] : null, name = `Buys ${(one?._title ?? "").split(",")[0]}`.slice(0, 60);
  return { ...base, say: [`${count(rows.length, "customer")} bought `, named(q.goods, goodsWords(q)), ` ${inWords(w.p)}, ${by === "usd" ? `${usd(add(rows, (g) => g.usd))} in all, ` : ""}the ${low ? "least" : "most"} first.`],
    ...table([COL.cust, money && COL.usd("Bought"), COL.n("Units"), COL.day("Last bought")], rows.map((g) => row(g.t, g.t._title, ...(money ? [g.usd] : []), g.qty, g.last)), q.top ?? 10),
    keep: one?.code && !q.cust && !low && by === "usd" && w.p.days && !q.top ? list({ name, tool: { name, of: "customer", where: [{ property: "bought_usd", op: "not_empty" }], blocks: [
      { block: "calculation", id: "b", name: "bought_usd", unit: "$", formula: { sum: { path: ["places", "has_line"], property: "amount_usd", where: [{ property: "code", op: "=", value: one.code }, { property: "date", op: ">=", value: inLast(w.p.days) }] } } },
      { id: "rows", block: "table", show: ["account", "bought_usd", "last_order"], sort: [{ by: "bought_usd", dir: "desc" }], limit: 50 }] } }) : null };
}

function itemSales(q, k) {
  const money = !no$(k.ont, ["order_line", "amount_usd"]), whom = q.cust ? ` to ${custWords(q)}` : "";
  const lastAsked = q.C.has("WHEN") || q.C.has("LAST") || q.C.has("EVER");
  if (lastAsked) {
    const xs = linesIn(q, k, null).sort((a, b) => (a.date < b.date ? 1 : -1)), read = `invoice lines for ${goodsRead(q)}${whom}, newest first`, from = fileOf(k, "invoices");
    if (q.spans.length && !q.quietDay) stop({ near: ["buyers"] });
    if (!xs.length) return { say: [`${goodsWords(q)} is on no invoice${whom}.`], read, from };
    return { say: q.cust ? [named(q.cust, custWords(q)), " last bought ", named(q.goods, goodsWords(q)), ` on ${dayText(xs[0].date)}.`] : [named(q.goods, goodsWords(q)), ` last sold on ${dayText(xs[0].date)}, to `, link(k.src.custOf(xs[0])), "."], read, from,
      ...table([COL.cust, COL.item, COL.day("Day"), COL.n("Units"), money && COL.usd("Amount")], xs.map((l) => { const c = k.src.custOf(l); return row(c, c._title, l.item, l.date, l.qty, ...(money ? [l.amount_usd] : [])); }), 5) };
  }
  if (q.C.has("SPEND") || (q.C.has("MUCH") && !money)) forbid(k, "What customers spend is", ["order_line", "amount_usd"]);
  const w = when(q, k, "order_line"), xs = linesIn(q, k, w.p), spare = linesIn(q, k, w.p, true), all = [...xs, ...spare], qty = add(all, (l) => l.qty), sum = money ? add(all, (l) => l.amount_usd) : null, some = xs.some((l) => l.qty != null);
  const base = { read: `invoice lines for ${goodsRead(q)}${whom}, ${w.text}`, from: `${fileOf(k, "invoices")}, ${count(xs.length, "invoice line")}`, notes: [...assumed(w), ...w.notes, ...lessNote([], spare)] };
  if (!xs.length) return { ...base, say: q.cust ? [named(q.cust, custWords(q)), " bought no ", q.goods.said, ` ${inWords(w.p)}.`] : ["No ", named(q.goods, q.goods.said), ` sold ${inWords(w.p)}.`] };
  const what = [some ? count(qty, "unit") : null, money ? usd(sum) : null].filter(Boolean).join(", ");
  const many = q.goods.things.length > 1, rows = group(all, many ? k.src.itemOf : k.src.custOf).map((g) => ({ ...g, usd: money ? add(g.xs, (l) => l.amount_usd) : null, qty: add(g.xs, (l) => l.qty) })).sort((a, b) => (money ? b.usd - a.usd : b.qty - a.qty));
  return { ...base, say: q.cust ? [named(q.cust, custWords(q)), " bought ", what, " of ", named(q.goods, goodsWords(q)), ` ${inWords(w.p)}.`] : ["You sold ", what, " of ", named(q.goods, goodsWords(q)), ` ${inWords(w.p)}.`],
    ...table([many ? COL.item : COL.cust, money && COL.usd("Sales"), COL.n("Units")], rows.map((g) => row(g.t, g.t._title, ...(money ? [g.usd] : []), g.qty))) };
}

function lastOrder(q, k) {
  const money = !no$(k.ont, ["order", "total_usd"]), rows = q.cust.things.map((c) => ({ c, o: ordersIn({ cust: { keys: new Set([c._key]) } }, k, null).sort((a, b) => (a.date < b.date ? 1 : -1)) })).filter((r) => r.o.length).sort((a, b) => (a.o[0].date < b.o[0].date ? 1 : -1));
  const read = `the latest invoice of ${custWords(q)}`, from = `${fileOf(k, "invoices")}, up to ${dayText(q.end)}`;
  if (!rows.length) return { say: [named(q.cust, custWords(q)), " has no order in your files."], read, from };
  if (rows.length > 1) return { say: [`The last order of each of ${custWords(q)}, the latest first.`], read, from, ...table([COL.cust, COL.day("Last order"), COL.n("Days ago"), { name: "Invoice" }, money && COL.usd("Total")], rows.map(({ c, o }) => row(c, c._title, o[0].date, no(q.end) - no(o[0].date), { t: o[0].order, kind: "order", key: o[0]._key }, ...(money ? [o[0].total_usd] : [])))) };
  const { c, o } = rows[0], last = o[0], ago = no(q.end) - no(last.date), lines = k.ont.linked(last, "has_line", { back: true });
  return { say: [link(c), ` last ordered on ${dayText(last.date)}${ago ? `, ${count(ago, "day")} before your files end` : ", the last day in your files"}: invoice `, link(last, last.order), money ? `, ${usd(last.total_usd)}.` : ".", c.usual_gap_days ? ` They usually order about every ${count(c.usual_gap_days, "day")}.` : c.longest_gap_days ? ` They order at no steady pace: ${ago > c.longest_gap_days ? `${longestSaid(c._lately)} was` : "the longest they have gone is"} ${count(c.longest_gap_days, "day")}.` : ""], read, from,
    ...table([COL.item, COL.n("Units"), money && COL.usd("Amount")], lines.map((l) => row(k.src.itemOf(l) ?? l, l.item, l.qty, ...(money ? [l.amount_usd] : [])))) };
}

function orderCount(q, k) {
  const avg = q.C.has("AVG");
  if (avg || q.C.has("MUCH")) forbid(k, "What orders come to is", ["order", "total_usd"]);
  const money = !no$(k.ont, ["order", "total_usd"]), w = when(q, k, "order"), xs = ordersIn(q, k, w.p), spare = money ? ordersIn(q, k, w.p, true) : [], came = money ? add(xs, (o) => o.total_usd) : null, sum = money ? add([...xs, ...spare], (o) => o.total_usd) : null, base = { read: `invoices${q.cust ? ` to ${custWords(q)}` : ""}, ${w.text}, one order an invoice`, from: fileOf(k, "invoices"), notes: [...assumed(w), ...w.notes, ...(money && !avg ? lessNote(xs, spare) : [])] };
  if (!xs.length) return { ...base, say: [`No orders ${inWords(w.p)}.`] };
  const figures = money ? [{ label: "Orders", value: xs.length }, { label: "Invoiced", value: sum, unit: "$" }, { label: "Average order", value: Math.round((came / xs.length) * 100) / 100, unit: "$" }] : [{ label: "Orders", value: xs.length }];
  return { ...base, say: avg ? [`The average order${q.cust ? ` from ${custWords(q)}` : ""} came to ${usd(came / xs.length)}, across ${count(xs.length, "order")} ${inWords(w.p)}.`] : [q.cust ? named(q.cust, custWords(q)) : "You had", `${q.cust ? " placed" : ""} ${count(xs.length, "order")} ${inWords(w.p)}.`], figures };
}

function orderList(q, k) {
  const money = !no$(k.ont, ["order", "total_usd"]), big = q.C.has("TOP");
  if (big) forbid(k, "What orders come to is", ["order", "total_usd"]);
  const w = q.spans.length || big ? when(q, k, "order") : null, xs = ordersIn(q, k, w?.p).sort((a, b) => (big ? b.total_usd - a.total_usd : 0) || (a.date < b.date ? 1 : a.date > b.date ? -1 : String(b.order).localeCompare(String(a.order))));
  const base = { read: `invoices${q.cust ? ` to ${custWords(q)}` : ""}${w ? `, ${w.text}` : ""}, the ${big ? "biggest" : "latest"} first`, from: fileOf(k, "invoices"), notes: w ? [...assumed(w), ...w.notes] : [] };
  if (!xs.length) return { ...base, say: [`No orders ${w ? inWords(w.p) : "in your files"}.`] };
  const f = xs[0];
  return { ...base, say: big ? ["The biggest is invoice ", link(f, f.order), ` to `, link(k.src.custOf(f)), `, ${usd(f.total_usd)} on ${dayText(f.date)}.`] : [w ? `${count(xs.length, "order")} ${inWords(w.p)}${money ? `, ${usd(add(xs, (o) => o.total_usd))} in all` : ""}.` : `${q.cust ? "Their" : "The"} latest order is invoice ${f.order}, ${dayText(f.date)}.`],
    ...table([{ name: "Invoice" }, COL.cust, COL.day("Day"), money && COL.usd("Total"), k.ont.things("order").some((o) => o.open != null) && { name: "Paid" }], xs.map((o) => row(o, o.order, o.account, o.date, ...(money ? [o.total_usd] : []), o.open == null ? null : o.open ? "Not yet" : "Yes")), q.top ?? 10) };
}

function orderCard(q, k) {
  const os = q.orders.filter((o) => !q.cust || q.cust.keys.has(k.src.custOf(o)?._key)), money = !no$(k.ont, ["order", "total_usd"]), o = os[0];
  if (!o) stop({ say: "That invoice is not one of theirs." });
  const from = fileOf(k, "invoices");
  if (os.length > 1) return { say: [`${count(os.length, "invoice")} carry the number ${o.order}.`], read: `the invoices numbered ${o.order}`, from, ...table([{ name: "Invoice" }, COL.cust, COL.day("Day"), money && COL.usd("Total")], os.map((x) => paperRow(k, x, x.order, x.account, x.date, ...(money ? [x.total_usd] : [])))) };
  if (o._is === "credit") { const c = k.src.custOf(o); return { say: ["Credit ", link(o, o.order), " went to ", c ? link(c) : o.account, ` on ${dayText(o.date)}${money ? `, for ${usd(-o.total_usd)}` : ""}.`], read: `the credit numbered ${o.order}`, from, ...table([COL.item, COL.n("Units"), money && COL.usd("Amount")], k.ont.linked(o, "has_line", { back: true }).map((l) => row(k.src.itemOf(l) ?? l, l.item, l.qty, ...(money ? [l.amount_usd] : []))), 25) }; }
  const c = k.src.custOf(o), paidSay = o.paid ? ` It was paid on ${dayText(o.paid)}.` : o.open ? ` It is not paid${o.days_past_due ? `, ${count(o.days_past_due, "day")} past due` : isCovered(o, k.ont) ? `, due ${dayText(o.due)} and covered by the credits you owe them` : o.due ? `, due ${dayText(o.due)}` : ""}. That is ${unpaidAt(o, k.ont, dayText)}.` : "";
  return { say: ["Invoice ", link(o, o.order), " went to ", c ? link(c) : o.account, ` on ${dayText(o.date)}${money ? `, for ${usd(o.total_usd)}` : ""}.${paidSay}`], read: `the invoice numbered ${o.order}`, from,
    ...table([COL.item, COL.n("Units"), money && { name: "Price", unit: "$$" }, money && COL.usd("Amount")], k.ont.linked(o, "has_line", { back: true }).map((l) => row(k.src.itemOf(l) ?? l, l.item, l.qty, ...(money ? [l.unit_price_usd, l.amount_usd] : []))), 25) };
}

function newCustomers(q, k) {
  const w = when(q, k, "order"), first = firstDay(k.ont, "order"), xs = k.ont.things("customer").filter((c) => c.first_order && inSpan(w.p)(c.first_order)).sort((a, b) => (a.first_order < b.first_order ? 1 : -1)), money = !no$(k.ont, ["customer", "spend_usd"]);
  // near the start of a file every customer looks new
  if (no(w.from) - no(first) < 90) stop({ say: `Your files start on ${dayText(first)}, so I can't tell a new customer ${inWords(w.p)} from one who bought before the file begins.`, near: ["customers"] });
  return { say: [xs.length ? `${count(xs.length, "customer")} ordered for the first time ${inWords(w.p)}.` : `No customer ordered for the first time ${inWords(w.p)}.`], read: `customers whose first invoice is ${w.text}`, from: `${fileOf(k, "invoices")}, which starts ${dayText(first)}`, notes: w.notes,
    ...table([COL.cust, COL.day("First order"), COL.n("Orders since"), money && COL.usd("Invoiced")], xs.map((c) => row(c, c._title, c.first_order, c.orders, ...(money ? [c.spend_usd] : [])))) };
}

function counts(q, k) {
  const C = q.C;
  if (C.has("CUST")) { const xs = k.ont.things("customer"), on = (n) => xs.filter((c) => c.days_since_order != null && c.days_since_order < n).length; return { say: [`${count(xs.length, "customer")} on your invoices; ${on(90)} ordered in the last 90 days.`], read: "customers with an invoice in your files", from: `${fileOf(k, "invoices")}, from ${dayText(firstDay(k.ont, "order"))} to ${dayText(q.end)}`, figures: [{ label: "Customers", value: xs.length }, { label: "Ordered in 90 days", value: on(90) }, { label: "Ordered in 12 months", value: on(365) }] }; }
  if (C.has("SUPP")) { const xs = k.ont.things("supplier"); return { say: [`${count(xs.length, "supplier")} on your bills, purchase orders and stock count.`], read: "suppliers in your files", from: fileOf(k, "bills") }; }
  const xs = k.ont.things("item").filter((x) => x.sold), on = xs.filter((x) => x.days_since_sold != null && x.days_since_sold < 90).length;
  return { say: [`${count(xs.length, "item")} on your invoices; ${on} sold in the last 90 days.`], read: "items with an invoice line in your files", from: fileOf(k, "invoices") };
}

function salesOf(q, k, p) {
  if (q.goods) { const xs = linesIn(q, k, p), spare = linesIn(q, k, p, true), all = [...xs, ...spare]; return { n: xs.length, came: add(xs, (l) => l.amount_usd), usd: add(all, (l) => l.amount_usd), qty: add(all, (l) => l.qty), less: lessNote([], spare) }; }
  const xs = ordersIn(q, k, p), spare = ordersIn(q, k, p, true), all = [...xs, ...spare]; return { n: xs.length, came: add(xs, (o) => o.total_usd), usd: add(all, (o) => o.total_usd), qty: add(all, (o) => o.units), less: lessNote(xs, spare) };
}
const about = (q) => `${q.goods ? ` of ${goodsWords(q)}` : ""}${q.cust ? ` to ${custWords(q)}` : ""}`;

const aboutRead = (q) => `${q.goods ? ` of ${goodsRead(q)}` : ""}${q.cust ? ` to ${custWords(q)}` : ""}`;

function sales(q, k) {
  forbid(k, "Sales figures are", ["order", "total_usd"]);
  const from = (n) => `${fileOf(k, "invoices")}, ${count(n, "invoice")}, as invoiced, less credits`;
  if (!q.spans.length || q.quietDay) {
    const ps = [span("month", 0, no(q.today), "this month"), span("month", 1, no(q.today), "last month"), span("year", 0, no(q.today), "this year"), YEAR(q)].map((p) => ({ p, h: heldIn(q, k.ont, p, "order") })).filter((x) => !x.h.empty), all = ps.at(-1), t = salesOf(q, k, all.p);
    return { say: [q.cust ? "You sold " : "You sold ", usd(t.usd), ...(q.cust ? [" to ", named(q.cust, custWords(q))] : []), " over the last 12 months."], read: `everything invoiced${aboutRead(q)}`, from: from(t.n), notes: [...(q.end < q.today ? [`Your files stop on ${dayText(q.end)}.`] : []), ...t.less],
      ...table([{ name: "When" }, { name: "Days" }, COL.usd("Sales"), COL.n("Orders")], ps.map(({ p, h }) => { const x = salesOf(q, k, p); return { cells: [`${p.said[0].toUpperCase()}${p.said.slice(1)}${soFar(q, p)}`, h.text, x.usd, x.n] }; })) };
  }
  const w = when(q, k, "order"), t = salesOf(q, k, w.p);
  const out = { read: `everything invoiced${aboutRead(q)}, ${w.text}`, from: from(t.n), notes: [...w.notes, ...t.less], figures: [{ label: "Sales", value: t.usd, unit: "$" }, { label: "Orders", value: t.n }, ...(t.n ? [{ label: "Average order", value: Math.round((t.came / t.n) * 100) / 100, unit: "$" }] : [])] };
  if (q.cust && q.cust.things.length > 1) { const rows = group(ordersIn(q, k, w.p), k.src.custOf, ordersIn(q, k, w.p, true)).map((g) => ({ ...g, usd: add(g.all, (o) => o.total_usd) })).sort((a, b) => b.usd - a.usd); Object.assign(out, table([COL.cust, COL.usd("Sales"), COL.n("Orders")], rows.map((g) => row(g.t, g.t._title, g.usd, g.xs.length)))); }
  return { ...out, say: [`You sold ${usd(t.usd)}`, ...(q.cust ? [" to ", named(q.cust, custWords(q))] : []), ` ${inWords(w.p)}${soFar(q, w.p)}.`] };
}

function compare(q, k) {
  forbid(k, "Sales figures are", ["order", "total_usd"]);
  if (q.spans.length > 2) stop({ near: ["sales"] });
  let [a, b] = q.spans.length && !q.quietDay ? q.spans : [span("year", 0, no(q.today), "this year")];
  if (b && b.from > a.from) [a, b] = [b, a];
  const before = (p) => (p.days ? { from: iso(no(p.from) - p.days), to: iso(no(p.from) - 1), days: p.days, said: `the ${p.days} days before` } : p.unit && !p.named ? { ...span(p.unit, 1, no(p.from), p.back ? `the ${p.unit} before` : `last ${p.unit}`) } : p.named ? shiftYear(p) : null);
  b ??= before(a);
  if (!b) stop({ near: ["compare"] });
  const ha = heldIn(q, k.ont, a, "order"), hb = heldIn(q, k.ont, b, "order");
  if (ha.empty) stop({ say: ha.empty, near: ["sales"], known: true });
  if (hb.empty) stop({ say: hb.empty, near: ["sales"], known: true });
  // two stretches that are one: nothing to compare, whatever the words were
  if (ha.from === hb.from && ha.to === hb.to) stop({ say: `Both of those read as ${ha.text}, so there is nothing to compare. Say two different ones, like “${a.unit === "month" ? `${monthText(a.from)} vs ${monthText(shiftYear(a).from)}` : `${a.from.slice(0, 4)} vs ${+a.from.slice(0, 4) - 1}`}”.`, near: ["compare"] });
  const now = salesOf(q, k, a), full = salesOf(q, k, b), rows = [], cell = (p, h, x) => ({ cells: [`${p[0].toUpperCase()}${p.slice(1)}`, h, x.usd, x.n] });
  // a stretch still going is set beside the same days of the one before, never beside all of it
  let base = full, baseSaid = b.said, part = null;
  if (a.to > q.end && a.unit === b.unit && a.unit) { part = { from: b.from, to: sameDay(a, b, q.end) }; if (part.to < b.to) { base = salesOf(q, k, part); baseSaid = `the same days of ${b.said}`; } else part = null; }
  const whole = hb.from === b.from && ha.from === a.from, pct = whole && base.usd > 0 ? Math.round(((now.usd - base.usd) / base.usd) * 1000) / 10 : null;
  rows.push(cell(`${a.said}${soFar(q, a)}`, ha.text, now));
  if (part) rows.push(cell(baseSaid, rangeText(part.from, part.to), base));
  rows.push(cell(part ? `all of ${b.said}` : b.said, hb.text, full));
  return { say: [`You sold ${usd(now.usd)}${about(q)} ${inWords(a)}${soFar(q, a)}, against ${usd(base.usd)} ${part ? `in ${baseSaid}` : inWords(b)}${pct == null ? "" : `: ${pct === 0 ? "the same" : `${Math.abs(pct)}% ${pct > 0 ? "more" : "less"}`}`}.`], read: `everything invoiced${aboutRead(q)}, ${ha.text} beside ${part ? rangeText(part.from, part.to) : hb.text}`, from: `${fileOf(k, "invoices")}, as invoiced, less credits`,
    notes: [...new Set([...ha.notes, ...hb.notes])], ...table([{ name: "When" }, { name: "Days" }, COL.usd("Sales"), COL.n(q.goods ? "Invoice lines" : "Orders")], rows) };
}
const shiftYear = (p) => { const back = (d) => `${+d.slice(0, 4) - 1}${d.slice(4)}`; const [from] = [back(p.from)], y = p.unit ? span(p.unit, 0, no(from), "") : { from, to: back(p.to) }; return { ...y, said: `the same ${p.unit} a year before`, named: true }; };
/** The day of the earlier stretch that is as far into it as the files are into this one. */
function sameDay(a, b, end) {
  if (a.unit === "year") { const d = `${b.from.slice(0, 4)}${end.slice(4)}`; return d.endsWith("02-29") ? `${d.slice(0, 5)}02-28` : d; }
  const d = iso(no(b.from) + no(end) - no(a.from));
  return d > b.to ? b.to : d;
}

function byPeriod(q, k) {
  forbid(k, "Sales figures are", ["order", "total_usd"]);
  const week = q.C.has("WEEKLY"), w = when(q, k, "order", week ? { from: iso(no(q.end) - 90), to: q.end, days: 91, said: "the last 13 weeks", assumed: true } : { from: `${iso(calendar.month(calendar.month(no(q.end))[0] - 335)[0])}`, to: q.end, said: "the last 12 months", assumed: true, unit: null }), rows = [];
  const unit = week ? "week" : "month";
  for (let p = span(unit, 0, no(w.to), ""); p.to >= w.from && rows.length < 60; p = span(unit, 1, no(p.from), "")) { const cut = { from: p.from < w.from ? w.from : p.from, to: p.to > w.to ? w.to : p.to }, x = salesOf(q, k, cut); rows.push({ cells: [week ? `Week of ${dayText(p.from)}` : `${MONTHS[+p.from.slice(5, 7) - 1][0].toUpperCase()}${MONTHS[+p.from.slice(5, 7) - 1].slice(1)} ${p.from.slice(0, 4)}`, x.usd, x.n, cut.from === p.from && cut.to === p.to ? "" : `${rangeText(cut.from, cut.to)} only`] }); }
  const t = salesOf(q, k, { from: w.from, to: w.to });
  return { say: [`You sold ${usd(t.usd)}${about(q)}, ${unit} by ${unit}, the latest first.`], read: `everything invoiced${aboutRead(q)} by ${unit}, ${w.text}`, from: `${fileOf(k, "invoices")}, as invoiced, less credits`, notes: q.spans.length ? w.notes : [], ...table([{ name: week ? "Week" : "Month" }, COL.usd("Sales"), COL.n(q.goods ? "Invoice lines" : "Orders"), { name: "" }], rows, 13) };
}

// ── lists the gaps' reader hears ──
/** A list worked out on the files, as this person may see it. */
function fromList(q, k, raw, { asked = q.words, own = null, said = null } = {}) {
  const map = mapShape(k.inputs.setup), r = own ? { own } : readOwn({ ...raw, asked: String(asked).slice(0, 300) }, { rows: k.inputs.rows, map });
  if (!r.own) return null;
  const full = k.seat?.full !== false, seen = full ? null : listFor(r.own, k.inputs, k.ont.asOf, { ont: k.ont, seat: k.seat, max: 200 }), got = full ? ownResult(r.own, k.inputs, k.ont.asOf, { max: 200 }) : seen?.result;
  if (!got) stop({ hidden: true, say: "That list reads costs or prices, which are hidden for your role. The owner can change that in Settings, under Your people." });
  if (got.needs) stop({ needs: true, say: `I can answer that once I have ${got.needs}.` });
  const byTitle = (kind) => { const m = new Map(k.ont.things(kind).map((x) => [fold(x._title), x])); return (t) => m.get(fold(t)); };
  const find = ["customer", "item", "supplier", "order"].map(byTitle), of = (who) => { for (const f of find) { const x = f(who); if (x) return x; } return null; };
  const rows = got.rows.map((x) => { const t = of(x.who); return { ...(t ? { kind: t._kind, key: t._key } : {}), cells: [x.who, x.says ?? (x.value == null ? "" : String(x.value))] }; });
  const kinds = new Set(rows.map((x) => x.kind)), one = kinds.size === 1 ? k.ont.kinds[[...kinds][0]] : null;
  const what = seen ? seen.said : said ?? ownSaid(r.own, map);
  return { say: [rows.length ? `${one ? count(got.total, one?.name.toLowerCase(), one?.plural.toLowerCase()) : count(got.total, "line")}: ${r.own.name[0].toLowerCase()}${r.own.name.slice(1)}.` : `${r.own.name}: nobody and nothing is on this list today.`], read: String(what).replace(/^Every \w+: /, "").replace(/\.$/, ""), from: `your files, up to ${dayText(q.end)}`, cols: [{ name: "Who or what" }, { name: "Why" }], rows: rows.slice(0, 10), total: got.total, keep: raw ?? null, own: r.own };
}
/** What the gaps' reader makes of the question, only where it is sure and used each name, number and day in it. */
function heard(q, k) {
  const p = proposeForGaps({ inputs: { ...k.inputs, own: [] }, asOf: k.ont.asOf, gaps: [{ id: "ask", words: q.fixed }] })[0];
  if (!p || !((p.sure ?? 1) >= SURE_ENOUGH) || q.goods?.many) return null;
  const spec = JSON.stringify({ ...p.own, asked: "", item_named: "" });
  // a list that is in software now is not read from its older copy
  if ([...(k.ont.live?.keys() ?? [])].some((id) => spec.includes(`"${id}"`))) return null;
  // "in 60 days", "2 weeks": a number is used only where the list is drawn at it
  const unit = new RegExp(`\\b(\\d+) (day|week|month|year)s?\\b`).exec(q.left.join(" ")), n = unit ? +unit[1] * SIZE[unit[2]] : null;
  const rest = q.left.filter((w) => !unit || !(w === unit[1] || w.startsWith(unit[2]) || ["over", "more", "than", "least", "past"].includes(w)));
  if (rest.length || (unit && !new RegExp(`[: ]${n}\\b`).test(spec))) return null;
  // a name or a stretch of time the list does not carry would be a list of something else
  if (q.goods && !q.goods.things.some((x) => x.code && spec.includes(`"${x.code}"`))) return null;
  if (q.goods && q.goods.things.length > 1) return null;
  if (q.cust && !q.cust.kind && !q.cust.things.every((c) => (p.own.accounts ?? []).some((a) => fold(a) === fold(c._title)))) return null;
  if (q.cust?.kind || q.supp || q.top) return null;
  if (q.spans.length && !q.quietDay && !(q.spans[0].days && spec.includes(String(q.spans[0].days)))) return null;
  return p;
}

/** What each list the ear can hear is asked for with: one of these words, and no others past the second. */
const ASKS = {
  gone_quiet: [["NOT", "STOP"], "BUY ORDER LAST"], days_since_order: [["NOT", "BUY", "ORDER", "LAST"], "NOT"], days_past_usual: [["NOT", "LATE"], "BUY ORDER LAST"], item_lapsed: [["NOT", "STOP"], "BUY ORDER LAST"],
  days_since_item: [["NOT", "STOP", "BUY", "ORDER"], "LAST"], never_bought: [["NOT"], "BUY ORDER EVER"], slow_payers: [["SLOWPAY", "PAY"], "LONG LATE MORE BUY"], days_to_pay: [["SLOWPAY", "PAY"], "LONG LATE MORE LESS BUY"], late_invoices: [["LATE"], "INV PAY MORE"],
  opened: [["NEW"], "HAVE"], running_low: [["LOW"], "STOCK ITEM"], biggest: [["TOP"], "BUY SELL SPEND"], supplier_rises: [["SUPP"], "TREND PRICE COST MORE"], ordering_less: [["LESS"], "TOP BUY ORDER SPEND"], prices_behind: [["PRICE", "PAY"], "LESS"],
  spend_change_pct: [["LESS", "MORE"], "BUY ORDER SPEND TREND"],
};
/** Whether the list the ear heard is one every word asks for: one said to be about more than it shows is not the answer. */
function asksFor(own, C) {
  const a = ASKS[own.recipe ?? own.measure];
  if (!a || !a[0].some((c) => C.has(c))) return false;
  const may = new Set([...a[0], ...a[1].split(" "), "WHO", "WHAT", "CUST", "ITEM"]);
  return [...C].every((c) => may.has(c)) && (own.measure !== "spend_change_pct" || C.has(own.op === "over" ? "MORE" : "LESS"));
}

/** Which answers rest on what a name on an invoice is: on the days somebody ordered, on what came back, or on what they sell. */
const ORDERS = { orders: true }, BACK = { back: true }, SOLD = { sold: true };
const RESTS = { __proto__: null, returns: BACK, last_order: ORDERS, count_orders: ORDERS, avg_order: ORDERS, orders: ORDERS, order: { ...ORDERS, ...BACK }, new_customers: ORDERS, count_things: { ...ORDERS, ...SOLD }, top_customers: ORDERS, cust_sales: ORDERS, by_month: ORDERS,
  compare: ORDERS, compare_one: ORDERS, compare_two: ORDERS, cust_buys: { ...ORDERS, ...SOLD }, top_items: SOLD, item_sales: SOLD, cust_item: SOLD, buyers: SOLD };
/** What the trade's own words ask for: with one of these a question is about the invoices, whatever else it names. */
const TRADE = ["SELL", "BUY", "SPEND", "ORDER", "INV", "OWE", "PAY", "PRICE", "COST", "MARGIN", "PROFIT", "STOCK", "WEBUY", "WEPAY", "WEOWE", "PO"];
/**
 * A question that names a kind only this shop has is read by their own sheet first (lib/ask_own.js). Where that can't place every word, the invoices may still
 * answer it, but only when it asks in the trade's words; otherwise it says what it can't place.
 */
export function ask(words, given = {}) {
  const { ont, day = "", plain = false } = given, said = String(words ?? "").replace(/\s+/g, " ").trim().slice(0, 200), today = todayOf(ont, day);
  const own = said && today ? askOwn(said, { ont, today, times: timesIn }) : null;
  if (own?.shut && own.asking) return { state: "unsure", ...own.unsure };
  if (own?.answer) return { state: "answer", rule: "own", figures: [], keep: null, ...own.answer };
  const a = asked(said, given);
  if (!own || (a.state === "answer" && (!own.whole || TRADE.some((c) => a.C.has(c))))) return a;
  // "trucks in the shop overdue for paint" is no question by its words, and may be a search: why it can't be answered is for where the search finds nothing (quiet)
  const quiet = a.state !== "answer" && !own.asking; if (quiet && !own.whole) return a;
  return { state: own.unsure.hidden ? "hidden" : "unsure", ...(quiet ? { quiet } : {}), say: own.unsure.say, ...(own.unsure.opens ? { opens: own.unsure.opens } : {}), offers: plain ? [] : own.unsure.offers };
}
const todayOf = (ont, day) => (day && /^\d{4}-\d\d-\d\d$/.test(day) && day >= (ont?.asOf ?? "") ? day : ont?.asOf || null);
function asked(said, { inputs, ont, seat = null, day = "", plain = false } = {}) {
  if (!said || !ont?.asOf || !inputs) return { state: "none" };
  const q = readQuestion(said, ont, day), k = { ont, inputs, seat, src: sources(ont) };
  const slippedSay = q.slipped.map(([a, b]) => `“${a}” as “${b}”`);
  // "Kestrel Steel Works" where there is a Kestrel Machine and no Steel Works: said as what it is, a name they don't have
  const wrongName = q.cust && !q.cust.kind && q.left.length && q.afterName.length === q.left.length && !q.cust.things.some((c) => ` ${fold(said)} `.includes(` ${fold(c._title)} `)) ? `You have no customer called “${q.cust.said} ${q.left.join(" ")}”. ${q.cust.things.length === 1 ? "The one" : `${q.cust.things.length}`} that start${q.cust.things.length === 1 ? "s" : ""} the same: ${and(q.cust.things.slice(0, 6).map((c) => c._title))}.` : null;
  const two = q.left.includes("second-question") ? "That asks two things. Ask one at a time and I can answer each." : null;
  const unsure = (v = {}) => ({ state: v.hidden ? "hidden" : v.needs ? "needs" : "unsure", say: v.say ?? two ?? wrongName ?? (q.left.length ? `I can't place ${and([...new Set(q.left)].map((w) => `“${w}”`))} in that question, so I won't guess.` : "I'm not sure what that asks, so I won't guess."),
    offers: plain ? [] : examples(ont, { seat, inputs, day, near: q, only: v.near, many: 3 }) });
  try {
    let a = null, rule = null;
    if (q.numbers.length) return unsure({ say: `No invoice in your files has the number ${q.numbers[0]}.` });
    if (q.orders.length) {
      const extra = [...q.C].filter((c) => !["ORDER", "INV", "WHAT", "WHO", "WHEN", "PAY", "OWE", "LATE", "MUCH", "ITEM", "OPEN", "BUY", "SELL", "CUST", "MANY", "HAVE"].includes(c));
      if (extra.length || q.left.length || q.goods || q.supp || (q.spans.length && !q.quietDay)) return unsure();
      a = orderCard(q, k); rule = "order";
    } else {
      // a name or a kind by itself is a search, not a question
      if (!q.C.size || (!q.left.length && [...q.C].every((c) => ["CUST", "ITEM", "SUPP", "ORDER", "INV", "STOCK", "PO", "PRICE"].includes(c)) && q.C.size === 1 && !q.cust && !q.supp && !q.goods && !q.spans.length)) return { state: "none", left: q.left };
      for (const r of RULES) if (r.may === "*" && fits(r, q)) r.run(q, k);
      if (!q.left.length) for (const r of RULES) if (fits(r, q)) { a = r.run(q, k); if (a) { rule = r.id; break; } }
      if (!a) {
        const p = heard(q, k);
        if (p && asksFor(p.own, q.C)) { const { asked: _a, ...raw } = p.own; a = fromList(q, k, raw, { own: p.own, said: p.said }); if (a) rule = `list:${p.own.recipe ?? p.own.measure ?? p.own.reading ?? p.own.query?.table ?? "tool"}`; }
      }
    }
    if (!a) return unsure();
    const { keep = null, own: _own, ...rest } = a;
    if (typeof rest.say[0] === "string") rest.say = [rest.say[0].charAt(0).toUpperCase() + rest.say[0].slice(1), ...rest.say.slice(1)];
    const read = `${rest.read}${slippedSay.length && !plain ? `. I read ${and(slippedSay)}` : ""}`;
    // what it rests on that nobody has said for sure (lib/line_names.js)
    const on = a.own ? readsIn({ ...a.own, tool: toolOf(a.own, inputs) }) : RESTS[rule];
    const doubts = on ? doubtNotes(ont, { ...on, who: q.cust?.keys ?? null, ...(on.sold && q.goods ? { items: q.goods.keys } : {}), ...(rule === "order" ? { on: namesOn(ont, q.orders) } : {}) }) : [];
    return { state: "answer", rule, C: q.C, ...(doubts.length ? { doubts } : {}), notes: [], figures: [], cols: [], rows: [], total: 0, ...rest, notes: [...(rest.notes ?? []), ...(ont.waits ? [ont.waits] : []), ...(ont.waitsBills && /bill|supplier|cost/i.test(rest.read ?? "") ? [ont.waitsBills] : [])], read, keep: seat && !seat.full ? null : keep };
  } catch (err) {
    if (err instanceof Stop) return unsure(err.v);
    throw err;
  }
}

export function askList(words, given) {
  const a = ask(words, { ...given, plain: true });
  if (a.state !== "answer" || !a.keep) return { say: "That answer isn't one to keep as a list." };
  return readOwn({ ...a.keep, asked: String(words).replace(/\s+/g, " ").trim().slice(0, 200) }, { rows: given.inputs.rows, map: mapShape(given.inputs.setup) });
}

// ── what to ask ──
/** Questions this owner's files answer, in their own names, the nearest to what was typed first. */
export function examples(ont, { seat = null, inputs, day = "", near = null, only = null, many = 5 } = {}) {
  const most = (xs, p) => [...xs].sort((a, b) => (b[p] ?? 0) - (a[p] ?? 0))[0];
  const pick = (g, else_) => g?.things[0] ?? else_;
  const c = pick(near?.cust, most(ont.things("customer").filter((x) => x.days_since_order < 60), "orders")), it = pick(near?.goods, most(ont.things("item").filter((x) => x.sold), "accounts")), s = pick(near?.supp, most(ont.things("supplier"), "bills"));
  const item = it?._title.split(",")[0].toLowerCase(), who = c?._title, from = s?._title;
  const all = [["sales", "How much did we sell last month?", "SELL MUCH TOP PROFIT ORDER"], ["items", "Best sellers this year", "SELL ITEM TOP BOTTOM"], ["customers", "Top 10 customers", "CUST TOP WHO SPEND BUY"],
    who && ["last", `When did ${who} last order?`, "WHEN LAST ORDER cust"], item && ["buyers", `Who buys ${item}?`, "WHO BUY CUST goods"], ["margin", "Margin by item", "MARGIN PROFIT COST PRICE ITEM"],
    ["compare", "Sales this year vs last year", "VS TREND SELL WHY"], who && item && ["price", `What does ${who} pay for ${item}?`, "PRICE PAY cust goods"], item && s && ["cost", `What do we pay for ${item}?`, "WEPAY COST PRICE goods"],
    from && ["webuy", `What do we buy from ${from}?`, "WEBUY SUPP WEOWE SPEND supp"], item && ["stock", `How many ${item} do we have?`, "STOCK HAVE LOW MANY goods"],
    who && ["buys", `What does ${who} buy?`, "BUY ITEM WHAT cust"], from && ["arriving", `What is on order from ${from}?`, "PO ARRIVE LATE NEXT supp"]].filter(Boolean);
  const score = ([id, , tags], i) => (only?.includes(id) ? 100 : 0) - i / 100 + (near ? tags.split(" ").reduce((n, t) => n + (near.C.has(t) ? 2 : ["cust", "supp", "goods"].includes(t) ? (near[t] ? 3 : 0) : 0), 0) : 0);
  const out = [];
  for (const [, words] of all.map((x, i) => [score(x, i), x[1]]).sort((a, b) => b[0] - a[0])) {
    if (out.length === many) break;
    // offered only when it is answered, for this person, today
    if (fold(words) !== fold(near?.words) && ask(words, { ont, inputs, seat, day, plain: true }).state === "answer") out.push(words);
    // one about what only this shop keeps, once the first is there
    if (!near && out.length === 1 && many > 1) out.push(...ownExamples(ont, { today: todayOf(ont, day), times: timesIn, many: 1 }));
  }
  return out;
}
