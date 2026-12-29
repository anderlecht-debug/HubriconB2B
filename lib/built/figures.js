/**
 * Money written into a piece's own files (docs/build/BUILDER.md, section 4). What a manifest reads is held back from whoever may not see it; a figure
 * typed into the code is on everybody's screen, so each is shown to the owner before it goes on, and one that is a cost or a price in their books counts
 * as that cost or price.
 *
 *   figuresIn(files, manifest, map)     [{ file, line, words, same: ["last cost"], of: ["costs:item.last_cost_usd"], like: "the last cost, in cents" }]
 *       words: what stands round it. same, of: which costs and prices in the books it is, where it is one. like: what it may be, said to the owner to look
 *       at, and closing nothing by itself
 *
 * A figure is money when a currency stands beside it, when its line speaks of money, when it is a cost or a price to the cent, or when the thing that
 * costs that is named beside it. One that is a cost counted in cents (4901), or a cost rounded beside the thing or a unit ("about 49 a bale"), may be
 * chance, so it is asked about. A bare 100 that multiplies or divides is a percentage, and a number followed by minutes, hours or days is a time.
 *
 * What can't be seen here, and nothing says it can: a figure put together while it runs, coded, or written out in words, and what an order or a color
 * tells about costs. Pure.
 */
import { needsOf } from "../access.js";
import { fold } from "../trade_words.js";

export const CURRENCY = String.raw`\p{Sc}|¢|\b(?:usd|cad|aud|nzd|eur|gbp|mxn|inr|jpy|cny|rmb|chf|sek|nok|dkk|pln|czk|huf|brl|clp|zar|ngn|kes|aed|sar|ils|krw|twd|hkd|sgd|myr|thb|php|idr|vnd|pkr|bdt|dollars?|cents?|euros?|pesos?|rupees?|yen|yuan|francs?|krone[rn]?|kronor|kr|zloty|reais|rand|pounds? sterling|sterling|quid|bucks?)\b`;
const NUMBER = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+`;
/** Every number on a line that isn't part of a name, a colour or a size on the screen. */
const NUMBERS = new RegExp(String.raw`(?<![\w#.,\\-])(${NUMBER})(?![\w]*[a-z_#]|,\d|\.\d)(?!\s?(?:px|rem|em|vh|vw|ms|deg|fr|pt)\b)`, "giu");
const BESIDE = [new RegExp(String.raw`(?:${CURRENCY})\s?$`, "iu"), new RegExp(String.raw`^\s?(?:${CURRENCY})`, "iu")];
/**
 * Whether words somebody wrote have a figure of money in them (saysMoney), and whether what stands over a column says all of it is (headsMoney). A sign or
 * a word that is nothing but money needs only a number beside it. One that is a plain word too ("cad drawings", "EUR pallets", "5 kr", a rate, "quoted")
 * needs a number written the way a price is, to the cent or in thousands, or to be all there is after it. NOT_FOUND is what that leaves out, as the owner
 * is told it where they answer (assets/made-on.js).
 */
const CENTS = String.raw`(?<![\d.,])\d[\d,]*[.,]\d\d(?!\d|[.,]\d)`, PRICED = String.raw`(?:${CENTS}|(?<![\d.,])\d{1,3}(?:,\d{3})+(?![\d]))`, BARE = String.raw`(?<![\w.,/#-])(?!(?:19|20)\d\d(?!\d))\d+(?:\.\d+)?`, ENDS = String.raw`(?=\s*(?:$|[,;.)](?!\d)))`;
const ONLY = String.raw`\b(?:usd|gbp|dollars|dollar(?!\s+(?:bin|store|tree|general|menu|days?)\b)|dl+s|euros?(?!\s+(?:pallet|[1-6]\b(?![.,]\d)))|pesos?(?!\s*\(?(?:kg|lb|net|brut))|rupees?|yuan|zloty|z\u0142|reais|pounds? sterling|(?<!\b9\d5\s?)sterling(?!\s+silver)|quid|bucks|buck(?!\s+\p{L}))(?![\p{L}\d])`;
/** Codes that are somebody's name or a word of the trade in small letters: in capitals, or beside a price. */
const CODES = "MXN|INR|JPY|CNY|RMB|CHF|SEK|NOK|DKK|PLN|CZK|HUF|BRL|CLP|ZAR|NGN|KES|AED|ILS|KRW|TWD|HKD|SGD|MYR|THB|IDR|VND|PKR|BDT|NZD";
const ALSO = String.raw`\b(?:${CODES}|cad|aud|eur|sar|php|won|rand|yen|francs?|kr|krone[rn]?|kronor|cents?)(?![\p{L}])`, UNIT = String.raw`(?:ea(?:ch)?|hr|hours?|lbs?|kg|oz|tons?|pcs?|pieces?|units?|days?|weeks?|months?|ft|foot|feet|yds?|yards?|sq ?ft|bags?|box|case|pallet|gal(?:lon)?|roll|sheet|job|load|mile|person|man|visit)\b`;
const PACES = String.raw`feed|flow|fill|scrap|roast|bake|spin|reject|cure|cooling|heat(?:ing)?|spray|line|production|run|pulse|sample|sampling|frame|cycle|cut(?:ting)?|application|spread|mix|drip|pump|burn|leak|failure|defect|yield|pass|return|turn(?:over)?|usage|fuel|pour|melt|growth|evaporation|occupancy|response|data|bit|spindle|deposition|coverage|seeding|stocking|print|removal|transfer|fire|firing|ramp|success|error|moisture|heart`;
/** What makes a number a size, a weight or a time, right after it. */
const SIZED = String.raw`(?!\s?(?:%|percent\b|["']|(?:hours?|hrs?|days?|weeks?|months?|min(?:ute)?s?|sec(?:ond)?s?|lbs?|pounds?|kgs?|g|oz|tons?|ft|feet|foot|in(?:ch(?:es)?)?|yds?|yards?|mm|cm|m|gal(?:lons?)?|qts?|psi|hp|amps?|volts?|deg(?:rees)?|[fc]|sq|am|pm|units?|pcs|pieces|sheets|boxes|bags|rolls|pallets)\b))`;
const FILL = String.raw`[\s:=]+(?:(?:at|for|is|was|of|us|me|them|it|about|only|to|net|around|price|now|then|came in|back|extra|up|down|went|firm)[\s:]+){0,3}`, STRONGEST = String.raw`\b(?:costs?|price[ds]?|paid|charged?|fees?|owe[sd]?|deposit|bid|worth)\b`;
const TALK = String.raw`\b(?:quot(?:ed?|ing)|cost(?:s|ing)?|ask(?:s|ing)|offer(?:s|ed)?|firm at|msrp|reg|expenses?|pric(?:ed?|es)|bid|paid|pays?|agreed (?:at|on|to|price)|owe[sd]?|charg(?:ed?|es|ing)|fees?|wages?|cod|credit|bal|bill (?:was|is|of|for)|budget|retails?|wholesale|selling|(?<!\b(?:${PACES})\s+)rates?|deposit|invoiced?|billed|sold|sells?|bought|worth|refund(?:ed)?|discount|balance|due|total|freight|shipping|delivery|labou?r|tax)\b`;
const SAYS = [
  // a sign: not the dollar of a spreadsheet's own address (A$1, $B$2), nor a part number's ("$12-A")
  /(?<![A-WYZa-wyz\d$])(?:US|CA|AU|NZ|MX|HK|SG|[CRA](?=\$\s?\d[\d,]*\.\d\d|\$\s?\d{1,3},\d{3})|[CR](?=\$))?\p{Sc}[\s(+-]*\.?\d(?![\d.,]*-[A-Z]{1,2}\d*(?![\p{L}]))/u, /(?<![$\p{L}\d])[\d.,]*\d\s?\p{Sc}(?![\p{L}\d])/u, /\d\s?\u00a2/u,
  new RegExp(String.raw`(?!\bpeso\s+\d[\d.,]*\s?(?:kg|lb))(?:${ONLY})[\s(+-]*\.?\d|\d[.,]?\s?(?:${ONLY})|\d(?:usd|gbp|k?\s?dollars)(?![\p{L}\d])|\b(?:usd|gbp)\d`, "iu"), new RegExp(String.raw`\b(?:${CODES})\s?-?\d|\d\s?(?:${CODES})\b`, "u"),
  new RegExp(String.raw`(?:${ALSO})\s?${PRICED}|${PRICED}\s?(?:${ALSO})`, "iu"), /\d\s?(?:CAD|AUD|EUR|cents?)(?=\s*(?:$|[,;.)]|(?:each|apiece|per|an?|off)\b))/u, /\bRs\.?\s?(?!(?:232|422|423|485)\b)\d/,
  /\d\.[-\u2013](?=\s|$)/, /\d\s?grand\b(?!\s+(?:total|piano|prix|am\b))/i, new RegExp(String.raw`(?<![\d.,])\d{1,3}(?:,\d{3})+\.\d\d(?!\d)${SIZED}`, "iu"),
  // so much for one of something: "4.25 lb" by itself is a weight. Or a word for paying, and a price or the last thing said
  new RegExp(String.raw`${CENTS}\s?(?:ea|each|apiece)\b|${CENTS}\s?(?:/\s?|per |an? )(?!(?:min(?:ute)?s?|sec(?:ond)?s?|ft-lb)\b)\p{L}{2,}|\b(?:rate|wages?|pays?|paid|costs?|charg(?:es?|ing|ed)|labou?r)[\s:]+\d+\s?(?:/\s?|per |an? )(?:${UNIT})`, "iu"), new RegExp(String.raw`@\s?${CENTS}${SIZED}`, "iu"),
  new RegExp(String.raw`(?:${TALK})${FILL}${PRICED}${SIZED}`, "iu"), new RegExp(String.raw`\b(?:paid|owes?|charged)\s+\p{L}+\s+${PRICED}${SIZED}`, "iu"), new RegExp(String.raw`${PRICED}\s+(?:(?:is|was|as|the)\s+)?(?:(?:quoted|agreed|paid|retail|wholesale|off|net|msrp|obo|costs?|owed|owing|due|deposit|balance|total)\b|plus (?:freight|tax|shipping|delivery))`, "iu"),
  new RegExp(String.raw`(?:${STRONGEST})[\s:=]+(?:(?:at|for|is|was|of|us|me|them|about|only)[\s:]+){0,2}${BARE}(?:${ENDS}|\s+(?:for|cash|extra|down|more|plus|firm|obo|paid|received|an? )\b)`, "iu"),
];
/** What stands right after a number that counts or measures something: "7319 pcs", "61.25 in", "7319 bolts". "850 in all" is no inches. */
export const MEASURED = /^\s?(?:%|percent\b|["'\u2033\u2032]|(?:hours?|hrs?|days?|weeks?|months?|years?|min(?:ute)?s?|sec(?:ond)?s?|lbs?|pounds?|kgs?|g|oz|tons?|ft|feet|foot|in(?:ch(?:es)?)?(?!\s+(?:all|total|full|cash|advance|hand|credit|checks?|payments?|deposits?|parts|two|three|the|a|an|our|their|his|her)\b)|yds?|yards?|mm|cm|m|gal(?:lons?)?|qts?|psi|hp|rpm|amps?|volts?|deg(?:rees)?|sq|am|pm|pcs?|ea|dozen|gross)\b|(?!(?:plus|less|minus|always|across|has|was|this|its|dollars|bucks|cents|pesos|euros|terms|thanks|unless|yes)\b)\p{L}{3,}s\b)/iu;
export const saysMoney = (x) => typeof x === "string" && /\d/.test(x) && SAYS.some((re) => re.test(x.normalize("NFKC").replace(/[\u00a0\u202f\u2009]/g, " ")));

/** A number written as an amount can be, or two of them with a dash between, whatever stands beside it: no day, no time, no percent, no number of a job or a phone. */
const AMOUNT = /^[^\d#]{0,24}(?<![\p{L}\d][-/#]?)[-+(]?\d[\d,. ]*\)?(?![\d:%]|\/\d|\s?%|-\d)(?:\s?[-/@(]?\s?\p{L}[^\d]*|[)*. ]*)?$/u, SPAN = /^\D{0,6}\d{1,3}(?:\.\d+)?\s?(?:-|\u2013|to)\s?\d{1,3}(?:\.\d+)?\D{0,8}$/u;
const isDate = (v) => /^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/.test(v), toTheCent = (v) => !isDate(v) && new RegExp(CENTS, "u").test(v) && !/%/.test(v), amount = (v) => !isDate(v) && (AMOUNT.test(v) || SPAN.test(v) || toTheCent(v) || saysMoney(v));
const ALONE = /^[-+(]?\d[\d,]*(?:[.,]\d+)?\)?$/;
/** The words of a heading that make any figure under it money; those that may stand over something else, so what is under them has to read as amounts; and those that need them to the cent. */
const SURELY = /cost(?!co\b|um|a\b)|pric(?:e|ing)|wage|salar|markup|mark-up|profit|landed|\bmsrp\b|\bmoney\b|(?<![\p{L}])(?:rates?|fees?|pay)(?![\p{L}])/iu;
const LIKELY = /\b(?:cash|currency)\b|(?<![\p{L}])(?:quoted?|quotation|pays|paid|payments?|payroll|resale|(?:sur)?charge[ds]?|spen[dt]|budget(?:ed)?|tips|hourly|expenses?|overhead|reimburse(?:d|ment)?|cogs|diem|charge.?out|asking|earn(?:s|ed)?|owe[ds]?|owing|deposits?|commissions?|revenue|billed|invoiced|tuition|rent|tax|discount|refund|retail|wholesale)(?![\p{L}])/iu;
const MAYBE = /(?<![\p{L}])(?:amounts?|amt|totals?|subtotal|values?|worth|balance|net|gross|sells?|selling|sales?|list|each|ea|per \p{L}+|\/ ?\p{L}+|ext(?:ended|ension)?|margin|labou?r|materials?|buy|buying|due|bid|estimate|invoice|quotes|freight|postage|shipping|figure|sum|offer(?:ed)?|credits?|debits?|collected|outstanding|past due|a\/?r|a\/?p|cst|prc|pr\.|unit)(?![\p{L}])/iu;
/** What a heading is about where its last word is one of these: "Quote no", "Rate checked by". "Cost per day" is still a cost, and a price list to the cent still holds prices. */
const OTHER = /(?<![\p{L}])(?<!(?:\bper|\/|\ba|\ban|\beach)\s?)(?:no|nr|num|numbers?|id|codes?|dates?|days?|by|to whom|sent|status|cent(?:er|re)s?|ref|reference|names?|contacts?|until|till|expires?|expiry|updated|checked|changed|approved|percent|pct|hours?|hrs|minutes?|mins?|weeks?|periods?|months?|years?|when|who|method|per cent|times?|accounts|customers|stores|space|out|tags?|slips?|drawers?|bins?|revs?|revisions?|effective)(?<!\bto date|\bcharge out)\W*$|(?<!\p{Sc}\W*)[#%]\W*$|^\s*#|\b(?:time|hours?|hrs|days?|minutes?|mins?)\s+(?:spent|paid|charged|billed|invoiced)\b|\brate (?:it|this|us|them)\b|\bcharge\s+(?!per\b|out\b|rate\b|amount\b|each\b|cost\b|price\b|total\b)\p{L}+|\([^)]*\b(?:lbs?|kgs?|oz|g|qty|pcs|units?|hrs?|hours|ft|in|mm|gal)\b[^)]*\)\W*$|\b(?:p|set|target|measured|nominal|actual|read|test)\s+values?\b|\brates?\W+(?:gpm|gph|cfm|ipm|ipr|rpm|sfm|bpm|mph|lpm)\b/iu;
const SORTS = /(?<=[\p{L}\d]\W+)(?:types?|groups?|lists?|levels?|tiers?|grades?|valid|ok|okay|class|category|breaks?|sheets?|books?|source|terms?|from)\W*$/iu;
const MEASURE = /(?<![\p{L}])(?:weights?|wt|qty|quantity|counts?|length|width|height|depth|size|lbs?|pounds?|kgs?|oz|tons?|ft|feet|foot|inch(?:es)?|in(?=\W*$)|mm|cm|yards?|yds?|gal(?:lons?)?|pcs|pieces|pallets|units|boxes|cases|area|volume|hours?|hrs?|minutes?|mins?|days?|time|thick(?:ness)?|sheets|rolls|bags|packs|cartons|parts)(?![\p{L}])/iu;
const TOLD = /(?<![\p{L}])(?:cash|currency|quote[ds]?|quotation|pays|paid|payments?|payroll|resale|(?:sur)?charge[ds]?|spen[dt]|budget(?:ed)?|tips|hourly|expenses?|overhead|reimburse(?:d|ment)?|cogs|diem|charge.?out|asking|earn(?:s|ed)?|owe[ds]?|owing|deposits?|commissions?|revenue|billed|invoiced|tuition|rent|tax|discount|refund|retail|wholesale|amounts?|amt|totals?|in|due|each|ea|us|them|they|me|far|date|now|old|new|today|\d+)\W*$|\bquoted?\b/iu;
/** A rate that is a speed or a share: "Feed rate", "Scrap rate". */
const PACE = new RegExp(String.raw`(?<![\p{L}])(?:${PACES})\s+rates?(?![\p{L}])|(?<![\p{L}])rates? of(?![\p{L}])`, "iu");
const IN_HEAD = new RegExp(String.raw`\p{Sc}|\u00a2|${ONLY}|\b(?:CAD|EUR|AUD)\b(?=\W*$)|\bcents\b`, "iu"), IN_CODE = new RegExp(`\\b(?:${CODES})\\b`, "u");
/**
 * Whether a heading says the figures under it are money. values: what stands under it. over: the heading is the name of a whole table ("Price list"), and
 * speaks for what has no heading of its own there: a word for money anywhere in it is enough, where what stands under it is figures and little else.
 * sure: whether the heading alone says it. "Amount" and "Total" don't: the figures under them on this sheet are money, and the next ones may be counts.
 */
export function headsMoney(heading, values, { over = false, sure = false } = {}) {
  const h = String(heading ?? "").normalize("NFKC").replace(/_/g, " ").trim(), vs = values.map((v) => String(v ?? "").trim()).filter(Boolean), figures = vs.filter(amount); if (!h || !figures.length) return false;
  if (IN_HEAD.test(h) || IN_CODE.test(h)) return true;
  if (over && figures.filter((v) => ALONE.test(v) || toTheCent(v) || saysMoney(v)).length * 2 <= vs.length) return false;
  if (!over && (OTHER.test(h) || PACE.test(h))) return false;
  const cents = figures.filter(toTheCent).length; if (!over && SORTS.test(h)) return (SURELY.test(h) || LIKELY.test(h)) && cents > 0;
  if (SURELY.test(h)) return true;
  // "Retail packs", "Tax zone": the last word says what it is, and it is no word for money
  const of = h.replace(/\(.*?\)|(?:\bper|\/)\s*\p{L}+/giu, " "); if (LIKELY.test(h) && (MEASURE.test(of) || !(TOLD.test(of) || TOLD.test(h)))) return figures.filter((v) => ALONE.test(v) && toTheCent(v)).length * 2 > vs.length && !MEASURE.test(of);
  if (LIKELY.test(h)) return cents > 0 || figures.length * 2 >= vs.length || figures.some((v) => ALONE.test(v));
  return !sure && MAYBE.test(h) && !MEASURE.test(h.replace(/(?:\bper|\/)\s*(?:(?:sq|square|linear|lin|board|cu|cubic)\b\.?\s*)?\p{L}+/giu, "")) && vs.filter((v) => ALONE.test(v) && toTheCent(v)).length * 2 >= vs.filter((v) => /\d/.test(v)).length && cents > 0;
}
/** A heading that may be about money though nothing says so surely, in the words shops use and a few of other languages. Never a guess that it is: a reason to ask. */
const MONEYISH = /(?<![\p{L}])(?:g\.?p|gm|loss(?:es)?|purchases?|bought|sold for|est|dealer|draws?|subcontract|outside service|matl|burden(?:ed)?|loaded|standard|std|jobber|distributor|trade(?:.in)?|disposal|permits?|gratuity|writ(?:e|ten).?off|bad debt|payouts?|advances?|holdback|retention|billings?|to bill|contingency|mark.?up|take home|spiff|depreciation|appraised|salvage|monthly|utilities|electric|(?:water|phone|gas) bill|subscriptions?|extras|benefits|supplies|award(?:ed)?|(?:un)?billable|unbilled|wip|backlog|pipeline|forecast|quota|deductible|bond|liability|sublet|dollars?|bucks|funds?|levy|dut(?:y|ies)|tolls?|tariffs?|premiums?|payables?|receivables?|receipts?|proceeds|income|earnings|savings?|assets?|equity|rebates?|royalt(?:y|ies)|bonus(?:es)?|stipend|allowances?|contracts?|change orders?|retainage|proposals?|principal|interest|loans?|lease|insurance|variance|withheld|bal|pmt|pymt|chg|gastos?|ventas?|pagos?|precios?|cost[eo]s?|importes?|montos?|tarifas?|valor|saldos?|compras?|prix|montants?|preise?|betrag|kosten|fuel|repairs|handling|tooling|setup|estimates|bids|sales|quotes|invoices|taxes|offers|charges|payments|credits|debits|expenses|commissions|deposits|refunds|discounts|totals|amounts|values|balances|materials)(?![\p{L}])/iu;
/** The last word of a heading over a count, a size, a place, a day or the number of something. */
const COUNTED_LAST = /(?<![\p{L}])(?:qty|quantity|counts?|on hand|in stock|stock|ordered|shipped|received|needed|used|made|built|done|left|short|scrap|rejects?|good|bad|max(?:imum)?|par|reorder(?: (?:at|point|level))?|age|temp(?:erature)?|speed|feed|rpm|psi|run|weeks?|months?|years?|pages?|lines?|level|rank|priority|score|seq|step|op|jobs?|orders?|p\.?o|bins?|bays?|rows?|racks?|shelf|docks?|trucks?|routes?|zip|phone|fax|lots?|batch|serial|parts?|items?|sku|models?|rev|drawings?|heat|tags?|id|od|floor|stations?|machine|press|shift|crew|headcount|gauge|ga|grade|radius|angle|pitch|hardness|moisture|weights?|wt|tare|length|width|height|depth|sizes?|area|volume|time|hours?|hrs?|minutes?|mins?|days?|late|miles|odometer|feet|ft|foot|inch(?:es)?|mm|cm|yards?|yds?|lbs?|pounds|kgs?|oz|tons?|gal(?:lons?)?|pcs|pieces|pallets?|skids?|units|boxes|cases|cartons|bags|rolls|sheets|bundles?|packs?|layers?|drops?|employee|badge|suite|thick(?:ness)?|yield|units sold|sold qty|tools?|spindle|backordered|zone|torque|tolerance|caliper|kerf|men|people|rating|load|payload|classe?s?|types?|tiers?|humidity|p\.?h|start|stop|tickets?|flow|rework|runout|efficiency|power|hours on(?: it)?|coil|spool|cut|pressure|vacuum|readings?|usage|used today|tank|dip|section|elevation|slope|slump|trailer|life|dwell|cycle|cavity|mesh|grit|micron|ply|tonnage|viscosity|brix|gravity|proof|waste|spoilage|interval|since|warp|placed|open days)\W*$/iu;
/** The name each heading of a price list or a book of invoices stands under. */
const OF_MONEY = /(?<![\p{L}])(?:invoices?|quotes?|quotations?|balances?|sales|bills?|payments?|statements?|estimates?|bids?|payables?|receivables?|budget)(?![\p{L}])/iu;
/** Whether a column holds figures at all: more than half of what is filled in it is a bare number or an amount. */
export const holdsFigures = (values) => { const vs = values.map((v) => String(v ?? "").trim()).filter(Boolean); return vs.length > 0 && vs.filter((v) => !isDate(v) && !/^0\d/.test(v) && (ALONE.test(v) || toTheCent(v) || saysMoney(v))).length * 2 > vs.length; };
/**
 * Whether the figures under a heading are plainly no money: a count, a size, a day, a place or the number of something. What isn't is asked about, once, and
 * hidden until then, as no list of words for money is ever whole. counts: the software was written to this heading and counts something there
 * ("pallets"). of: the names of the whole table and its tab.
 */
export function plainlyCounts(heading, { counts = false, of = [] } = {}) {
  const h = String(heading ?? "").normalize("NFKC").replace(/_/g, " ").trim(), core = h.replace(/\([^)]*\)/g, " ").replace(/(?:\bper\b|\/|\ban? (?=\p{L}+\W*$))\s*\p{L}+(?:\s+\p{L}+)?\W*$/iu, " ").trim();
  if (!h || IN_HEAD.test(h) || IN_CODE.test(h)) return false;
  const money = (x) => SURELY.test(x) || LIKELY.test(x) || MAYBE.test(x) || MONEYISH.test(x);
  if (/^(?:over\s+)?\d+(?:\s+days?)?$/i.test(h) || /^current$/i.test(h)) return false;   // "30 days" and "Over 90" stand over what is owed
  if (/(?:^|\s)(?:change orders?|(?:freight|cash) (?:in|out)|ship(?:ping)? out|till|over.?short|drawer count|minimum)\W*$/i.test(h) || (/(?<![\p{L}])(?:week|month|quarter|year|day|date|ytd|mtd)\W*$/iu.test(h) && (SURELY.test(h) || LIKELY.test(h)))) return false;
  if (PACE.test(h) || OTHER.test(h) || (core && (COUNTED_LAST.test(core) || /^min\W*$/i.test(core)) && !(/(?:cost|pric|\bto)\W*\p{L}*\W*$/iu.test(core) && !SORTS.test(core))) || /(?:^|\s)(?:lbs?|pounds|kgs?|oz|hours?|hrs|minutes|sheets|pieces|pcs|feet|ft|weight|wt)\s+(?:each|ea)\W*$/iu.test(h)) return true;
  // "Total stops" counts stops
  if (/^total\s+\p{L}/iu.test(core) && plainlyCounts(core.replace(/^total\s+/i, ""), { counts: false, of })) return true;
  if (money(h) || of.some((x) => x && (SURELY.test(x) || LIKELY.test(x) || OF_MONEY.test(x)))) return false;
  return counts || /\p{L}{2,}[^s\W\d_]s\W*$/iu.test(core);
}
/** Words that make the numbers on their line money, inside a name in the code too. margin alone is a gap on the screen as often as money. */
const SPEAKS = /cost|price|wage|salar|markup|profit|landed|revenue|(?<![a-z])(?:pay|paid|pays|rate|rates|fee|fees|spend|spent|budget|charge|charges|earns?)(?![a-z])|margin(?!s?\s*['"]?\s*[:=-]|-|(?:top|left|right|bottom))/i;
const PAINT = /\b(?:margin|padding|width|height|opacity|font|line-height|flex|grid|border|inset|gap|top|left|transform|transition|z-index)\b\s*['"]?\s*[:=]/i;

/** Words that are as often a percent, a form or a pace as they are money: "aim for a reject rate of 100". A round hundred beside them alone is asked about. */
const STRONG = /cost|price|wage|salar|markup|profit|landed|revenue/i;
const TIME = String.raw`(?:min(?:ute)?s?|h(?:ou)?rs?|sec(?:ond)?s?|days?|weeks?|months?|years?|shifts?)\b`;
/** "45 minutes", and in code "45; // minutes a battery takes". Not "31, hours: 8", which is two things. */
const TIMED = new RegExp(String.raw`^\s?${TIME}`, "i"), TIMED_BELOW = new RegExp(String.raw`^\s*[;,]?\s*(?:\/\/|\/\*)\s*${TIME}`, "i");
/** "49 a bale", "49 each": what one of something comes to. Not a time, a place on a page or a turn. */
const A_UNIT = new RegExp(String.raw`^\s(?:(?:a|an|per)\s(?!${TIME}|(?:time|row|page|screen|line|turn|column|go)\b)[a-z]|each\b|apiece\b)`, "i");
/** What is counted right after a number, "12 sq ft" or "24 bundles", or before it, "a box of 12": how many of something, and no money by itself. One that is a cost in the books is still asked about. */
const COUNTED = /^\s?(?:(?:sq(?:uare)?\.?|cu(?:bic)?\.?|linear|board)\s?(?:ft|feet|foot|in|inch(?:es)?|yds?|yards?|m|meters?)\b|(?:ft|feet|foot|inch(?:es)?|in\.|mm|cm|lbs?|oz|kg|gal|pcs|rows?|lines?|people|pieces?|units?)(?![\w])|(?!(?:is|was|has|this|its|as|plus|less|minus|gross|always|across|sales|costs|prices|charges|fees|wages|rates)\b)[a-z]{3,}s\b(?!\s*[:=(]))/i;
const PACKED = /\b(?:box|case|pack|pallet|carton|bag|roll|bundle|crate|stack|set)(?:e?s)? of\s*$|\bholds(?: up to)?\s*$/i;
/** A size turned into another, "w * h / 144", and how many a read brings back. */
const CONVERTS = new Set([7, 9, 12, 16, 24, 27, 36, 52, 60, 144, 365, 1000, 1728, 2000, 3600, 43560]), OVER = /[\w)\]]\s*\/\s*$/, LIMIT = /\blimit\s*:\s*$/;
/** A hint in a box of a form speaks of that box: "12" in the hint for pieces is no price because the next box asks for one. -> the words of its own { }, or null. */
function hinted(text, i) {
  const before = text.slice(0, i); if (!/\b(?:hint|placeholder)\s*:\s*(['"`])(?:(?!\1).)*$/.test(before)) return null;
  let from = i, deep = 0; while (from > 0) { from -= 1; if (text[from] === "}") deep += 1; else if (text[from] === "{" && !deep--) break; }
  const to = text.indexOf("}", i); return text[from] === "{" ? text.slice(from, to < 0 ? undefined : to) : null;
}
/** "Price: 38": the word for it stands right before it, in the same words. */
const NAMED = /['"`][^'"`]*\b(?:cost|price|wage|rate|fee|pay|charge)s?\b[^'"`\d]{0,20}$/i;
/** 100 that only turns a share into a percent. */
const PERCENT = { before: /[*/]\s*$/, after: /^\s*[*/](?![*/])/ };

/** What in the books is a cost or a price, by its value. Kept for a map, since it reads every line there is. */
const kept = new WeakMap();
function booksOf(map) {
  if (kept.has(map)) return kept.get(map);
  const at = new Map(); at.whole = new Map();
  for (const k of Object.keys(map.kinds)) {
    // a count or a percent on a bill is held back with the bill, but it is no cost: 49.01 gallons is not $49.01
    const props = Object.entries(map.propertiesOf(k)).filter(([p, f]) => /_usd$/.test(p) || (map.kinds[k].own && f.type === "number")).map(([p]) => [p, needsOf(k, p, map)]).filter(([, n]) => n.length); if (!props.length) continue;
    for (const x of map.things(k)) for (const [p, needs] of props) { const v = x[p]; if (typeof v !== "number" || !v) continue; const c = Math.round(Math.abs(v) * 100), all = at.get(c) ?? at.set(c, new Map()).get(c), id = `${k}.${p}`; const e = all.get(id) ?? all.set(id, { needs, names: new Set() }).get(id); if (e.names.size < 50) e.names.add(fold(String(x._title ?? ""))); if (c % 100) { const d = Math.round(c / 100), near = at.whole.get(d) ?? at.whole.set(d, new Map()).get(d); near.set(id, { names: new Set([...(near.get(id)?.names ?? []), ...e.names]) }); } }
  }
  kept.set(map, at); return at;
}
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}` : xs[0] ?? "");
const wordsOf = (p) => String(p).replace(/_usd$/, "").replace(/_pct$/, " percent").replace(/_/g, " ");
const round = (line, i, len) => { const a = Math.max(0, i - 40), b = Math.min(line.length, i + len + 40); return line.slice(a, b).replace(/<[^>]*>?|^[^<]*>/g, " ").replace(/\s+/g, " ").trim(); };

function manifestLines(m) {
  const out = [m.name, m.does, ...(m.not ?? []), ...(m.checks ?? []), ...(m.today ?? []).map((t) => t.title)];
  for (const k of m.adds ?? []) { out.push(k.name, k.plural, k.means, ...Object.values(k.signs ?? {}).map((s) => s.means)); for (const f of Object.values(k.properties ?? {})) out.push(f.means, ...(f.choices ?? [])); }
  return out.filter((x) => typeof x === "string");
}
export function figuresIn(files, manifest, map) {
  const out = [], lines = [];
  for (const file of ["index.html", "app.js", "style.css"]) (files[file] ?? "").split("\n").forEach((text, i) => { if (file !== "style.css" || /content\s*:/.test(text)) lines.push({ file, line: i + 1, text }); });
  for (const text of manifestLines(manifest)) lines.push({ file: "manifest.json", line: null, text, said: true });
  let books = null;
  for (const { file, line, text, said } of lines) {
    if (!/\d/.test(text)) continue;
    const speaks_ = SPEAKS.test(text), paint = PAINT.test(text), folded = {};
    for (const m of text.matchAll(NUMBERS)) {
      const raw = m[1], v = Number(raw.replace(/,/g, "")), i = m.index, cents = /\.\d\d/.test(raw), after = text.slice(i + raw.length), before = text.slice(0, i);
      // "$1" in a replacement is a place, not a dollar
      const beside = !(/\$$/.test(before) && /^[1-9]$/.test(raw) && /replace/.test(text)) && (BESIDE[0].test(before) || BESIDE[1].test(after));
      if (raw === "100" && !beside && (PERCENT.before.test(before) || PERCENT.after.test(after))) continue;
      if (!beside && file === "app.js" && Number.isInteger(v) && ((CONVERTS.has(v) && OVER.test(before)) || (v <= 2000 && LIMIT.test(before) && /\bkind\s*:|\bhub\.read\b/.test(text)))) continue;
      const own = hinted(text, i), speaks = own === null ? speaks_ : SPEAKS.test(own), strong = STRONG.test(own ?? text);
      const timed = !beside && (TIMED.test(after) || COUNTED.test(after) || PACKED.test(before) || (!strong && TIMED_BELOW.test(after)));
      let same = null, like = null; if (v && (beside || speaks || cents || !paint)) {
        books ??= booksOf(map); const near = () => (folded.text ??= fold(text)), named = (e) => [...e.names].some((n) => n.length > 2 && near().includes(n));
        const at = (c, clue) => [...(books.get(c) ?? [])].filter(([, e]) => clue || named(e)), whole = Math.round(v * 100);
        same = [...at(whole, beside || speaks || (cents && v >= 1 && !paint)), ...(Number.isInteger(v) && v >= 100 ? at(v, speaks) : [])];
        const said_ = (found) => list([...new Set(found.map(([id]) => wordsOf(id.split(".")[1])))].slice(0, 3));
        // a time that is a cost to the cent, or a round hundred beside a word that is as often a percent, is asked about and closes nothing
        if (same.length && (timed || (!beside && !strong && v % 100 === 0))) { like = `the ${said_(same)}`; same = []; }
        else if (!same.length && !timed) {
          const cents_ = Number.isInteger(v) && (v >= 1000 ? v % 10 !== 0 && !(v >= 1900 && v <= 2100) : v >= 100 && /cents?(?![a-z])/i.test(text)) ? [...(books.get(v) ?? [])] : [];
          const whole_ = Number.isInteger(v) && v >= 2 && !paint ? [...(books.whole.get(v) ?? [])].filter(([, e]) => A_UNIT.test(after) || named(e)) : [];
          if (cents_.length) like = `the ${said_(cents_)}, in cents`; else if (whole_.length) like = `about the ${said_(whole_)}`;
        }
      }
      // a small whole number on a line that speaks of money is mostly a count of something: with a currency, or with cents, it is a figure
      const money = beside || (speaks && !timed && !paint && v !== 0 && (cents || v >= 10) && (NAMED.test(before) || !/^\s*\)/.test(after.replace(/^['"\]]+/, ""))) && !/[<>=]=?\s*$/.test(before.replace(/[^=<>]=\s*$/, "")));
      if (!money && !same?.length && !like) continue;
      const names = [...new Set((same ?? []).map(([id]) => wordsOf(id.split(".")[1])))].slice(0, 4), start = beside && BESIDE[0].test(before) ? i - BESIDE[0].exec(before)[0].length : i;
      out.push({ file, line, words: round(text, start, raw.length + (i - start) + 8), same: names, of: [...new Set((same ?? []).flatMap(([id, e]) => e.needs.map((n) => `${n}:${id}`)))].sort(), ...(like ? { like } : {}) });
      if (said) break;
    }
  }
  // the same words on the same line are said once
  const seen = new Map(); for (const f of out) { const id = `${f.file}/${f.line}/${f.words}`, had = seen.get(id); if (!had) seen.set(id, f); else { had.same = [...new Set([...had.same, ...f.same])].slice(0, 4); had.of = [...new Set([...had.of, ...f.of])].sort(); } }
  return [...seen.values()];
}
