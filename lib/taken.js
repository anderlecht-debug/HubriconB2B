/**
 * What their words were taken to mean (docs/build/BUILD.md, "Nothing opens before their press"). The ear (lib/ear.js) finds a list by words that are
 * alike; the owner has to see each time it did. Each group below is a way of saying a thing beside the way a list says it, and what is told back is
 * always the list's own words, cut from the sentence that is shown: `I took "behind on their bills" to mean invoices past their due day`.
 *
 *   takenAs(tokens, shows)   -> [{ from, to, as, noun }]: a run of their words, and the words of `shows` it was taken for
 *
 * Two rules hold for every group. A run never swallows a word that means something of its own: only the small words in G may stand inside it, so
 * "paid Prescott two times" is left as it is and Prescott is not lost. And two things that are not the same are never alike: buying less is not having
 * stopped, a regular is not any customer, paying slowly is not owing now. lib/taken.test.mjs holds both.
 *
 * Pure.
 */
const G = "(?: (?:the|a|an|my|our|your|their|his|her|its|it|them|me|us|you|i|we|they|any|anything|some|this|that|to|for|from|on|of|off|up|and|is|are|be|been|being|get|gets|got|just|all|do|did|what|really|even|so|way|yet|back|in))*";
const NO = "(?:haven't|hasn't|hadn't|didn't|don't|doesn't|ain't|aren't|isn't|wasn't|won't|not|never|nobody|nobody's|no longer|none)";
const LONG = "(?: (?:any ?more|lately|recently|in a while|for a while|in a bit|in ages|in forever|again))?";
// "what they quit buying" is the things, not the customer
const THEIRS = "(?<!what (?:they|he|she|it) )";
const STOPPED = [`(?:over)?due for an? orders?`, `(?:went|gone|going|go|goes|gotten|got)${G} (?:silent|quiet|cold|dark|missing|away)${LONG}`, `${THEIRS}(?:quit|quits|stop|stops|stopped|skip|skips|skipped)${G} (?:ordering|buying|coming|calling|getting|using|taking)(?: (?:in|around|by|back|from us|off us|us))*${LONG}`,
  `${NO}${G} (?:bought|buy|buying|order|orders|ordered|ordering|reordered|heard|come|came|seen|been in)(?: (?:from|anything|in|around|by|back|us|off))*${LONG}`, `about to leave(?: (?:me|us))?`, `fad(?:e|es|ed|ing)(?: (?:out|away|off))?(?: on us)?`, `drift(?:ing|ed|s)?(?: (?:off|away))?`,
  `slipp?(?:ing|ed) away(?: (?:on|from) (?:me|us))?`, `slipping`, `sliding`, `falling off`, `slow (?:customers?|accounts?|buyers?|clients?)`, `disappear\\w*`, `vanish\\w*`, `dropp(?:ed|ing) off`, `lapsed?`, `left us`, `lost`, `${THEIRS}(?:quit|stopped|skipped)`, `used to (?:buy|order|get)(?: (?:from|off) us)?`, `any ?more|no longer`];
const RISE = "(?:rais(?:e|es|ed|ing)|jack(?:ed|ing|s)?|bump(?:ed|ing|s)?|hik(?:e|es|ed|ing)|upped|increas(?:e|es|ed|ing)|jump(?:ed|s|ing)?|climb(?:ed|s|ing)?|rose|risen|rising|went up|go up|goes up|gone up|going up|creep(?:s|ing)? up|crept up|sneak(?:s|ing)?(?: up)?|snuck(?: up)?)";

const GROUPS = [
  // owing
  [/invoices past their due day/, [`(?:behind|late|delinquent|past due|overdue|slow)${G} (?:bills?|invoices?|payments?|paying|owe|pay)`, `${NO}${G} paid(?: (?:me|us|up|yet|their bills?))*`, `(?:still )?ow(?:e|es|ed|ing)(?: (?:me|us))?(?: (?:money|cash))?`, `past[- ]due(?: (?:invoices?|accounts?|bills?))?`, `over ?due(?: (?:invoices?|accounts?|bills?))?`, `unpaid(?: (?:invoices?|bills?))?`, `late (?:invoices?|payments?|payers?|paying)(?: (?:me|us))?`, `(?:the|an?) aging`, `past the (?:due )?date`]],
  [/take over \d+ days to pay|usual days to pay/, [`(?:${NO}|hardly ever|rarely) (?:pay|pays|paying|paid)(?: (?:me|us|up|their bills?))? on time`, `slow (?:customers?|accounts?|buyers?|clients?)`, `slow(?:est|er)?${G} (?:pay|payers?|paying|payments?)(?: up)?`, `(?:pay|pays|paying)${G} (?:slow|slowly|slowest|the slowest|late)`, `(?:drag|drags|dragging)${G} feet(?:${G} (?:invoices?|bills?|paying))?`, `late pay(?:ing|ers?)(?: (?:me|us))?`, `tak(?:e|es|ing) (?:forever|ages|too long|so long)${G} pay`]],
  // gone, and gone on one item
  [/no order in over \d+ days|more than \d+ days past their own usual gap[^,.]*orders/, STOPPED],
  [/none of it in over \d+ days/, [...STOPPED, `gone off`, `dropp?(?:ed|ing)?`]],
  [/stopped buying an item[^.,]*/, [`(?:drop|drops|dropped|cut|cuts|quit|stopped|missing)${G} (?:one of their regular items|items?|products?|something|one thing|a line)(?: out)?`, `cuts?${G} product out`, `(?:missing|dropped)${G} order`]],
  [/not sold in over (?:\d+ (?:days|months|years)|a year)/, [`(?:sitting|sits|sit)(?: around)?(?: (?:on the shelf|there))?${LONG}`, `(?:collecting|gathering) dust`, `dead(?: (?:stock|weight|inventory))?`, `${NO}${G} (?:moved|moving|move|moves|sold|sell|selling|sells)${LONG}`]],
  // stock and what was ordered
  [/about to run (?:out|short)/, [`(?:ran|run|runs|running)${G} (?:out|low|short)(?: of)?`, `(?:getting|get|gets|got) low`, `low on`, `(?:what|need|have|should)(?: (?:to|i|we|do|should|need|be|have))* (?:re-?order|order|ordering|reordering)`, `(?:re-?order|reordering)`, `out of stock`, `(?:we're|we are|we were|were|i'm) out of`]],
  [/what you ordered and hasn't come/, [`${NO}${G} (?:showed|show|shows|came|come|comes|arrived?|arrives|turned up|filled|delivered)(?: (?:up|in))?`, `(?:should|supposed)(?: (?:have|to|been|be))* here(?: by now)?(?: that isn't)?`, `purchase orders?`, `p\\.?o\\.?'?s?`, `(?:place|placed) an? orders?`]],
  // what they pay
  [/prices have not moved while your cost of the same item rose|price hasn't kept up|margin over their materials fell/, [`margins?${G} (?:shrink\\w*|squeez\\w*|slipping|falling|down|dropping)`, `making less${G}`]],
  [/price hasn't kept up|prices have not moved/, [`${NO}${G} (?:passed|pass|raised|moved|changed)(?: (?:it|that|them|the increase|our prices?))?(?: (?:on|along))?`, `still${G} (?:charg(?:e|ing)|sell(?:ing)?)${G}(?: (?:the )?(?:same|old)(?: (?:price|prices|number))?)?`, `(?:the )?(?:same|old|last year's|last years) (?:prices?|pricing|number)`]],
  [/cost on your supplier bills rose|supplier cost rose|your cost of the same item rose/, [`${RISE}${G} (?:prices?|costs?)(?: up)?(?: (?:on|for) (?:me|us))?`, `(?:prices?|costs?)${G} ${RISE}(?: (?:on|for) (?:me|us))?`, `${RISE}(?: (?:on|for) (?:me|us))?`, `price increases?`, `(?:pay|paying|costs?|costing)${G} more(?: now)?(?: than it did)?`]],
  [/in your books more than once/, [`(?:bill|billed|paid|pay|enter|entered|charged|invoiced)${G} (?:twice|double|two times)`, `(?:twice|double|two times)`, `duplicat\\w*`]],
  [/which became orders/, [`(?:win|wins|won|winning)`, `(?:never )?(?:turned|turn|turns|turning)${G} into${G} (?:orders?|jobs?|sales?|work|anything|money)`, `(?:went|go|goes) (?:nowhere|anywhere)`, `came through`]],
  // how much they buy
  [/spending \d+% or more below their usual 4 weeks|whose last \d+ weeks came to \d+% or more under their usual/, [`slipp?(?:ing|ed)(?: away)?(?: (?:on|from) (?:me|us))?`, `sliding(?: (?:on|away))?(?: (?:me|us))?`, `(?:falling|dropping|dropped) off(?: on (?:me|us))?`, `(?:buy|buys|buying|order|orders|ordering|spend|spends|spending|bought)${G} (?:a lot |much |way )?(?:less|smaller|fewer)(?: (?:from|off|with) us)?(?: (?:than|then)(?: (?:they|usual|normal|normally|before|used|to|did|do|were|was|he|she))+)?`, `cut(?:ting|s)? back(?: on us)?`, `slow(?:ed|ing|s)? down`, `(?:not|aren't) what they (?:used to be|were)`, `down (?:from|on) what they (?:normally|usually|used to)(?: do)?`, `down (?:from|on|against)(?: their)? usual`, `(?:taper\\w*|shrink\\w*)(?: off)?`]],
  [/spending more than \d+% above their usual 4 weeks/, [`(?:buy|buys|buying|order|orders|ordering|spend|spends|spending|bought)${G} (?:a lot |much |way )?(?:more|bigger)(?: (?:from|off|with) us)?(?: (?:than|then)(?: (?:they|usual|normal|normally|before|used|to|did|do|were|was))+)?`, `(?:grow\\w*|picking up|ramping up)`]],
  [/\d+ biggest customers/, [`(?:top|best|main|largest|bigger|number one|biggest)(?: [\\d]+)? (?:customers?|accounts?|clients?|buyers?)`, `(?:buy|buys|spend|spends|order|orders)${G} the most(?: (?:money|with us|from us))?`]],
  // what sells and what it makes
  [/(?<=^items sold in the last (?:\d+ )?(?:days|months|years?), )the most money first/, [`best[- ]?sell(?:ers?|ing)`, `sells?${G} (?:best|the best|the most)`, `top[- ]?sell(?:ers?|ing)`, `(?:number one|most popular|top|best) (?:products?|items?)`]],
  [/(?<=^items sold in the last (?:\d+ )?(?:days|months|years?), )the least money first/, [`slow(?:est)?[- ]?(?:sell(?:ers?|ing)|mov(?:ers?|ing))`, `worst[- ]?sell(?:ers?|ing)`]],
  [/the most money made first/, [`most profitable`, `most${G}(?: (?:actual|real))? profits?`, `mak(?:e|es|ing)${G} the most(?: (?:money|margin|profit))?`]],
  [/the least margin % first|margin % lowest first|margin % under \d+/, [`mak(?:e|es|ing)${G} the least(?: (?:money|margin|profit))?`, `(?:thin|thinnest|low|lowest|worst) margins?`, `(?:barely|hardly) mak(?:e|es|ing)${G} (?:money|anything)`, `clearing`]],
  [/what each (?:customer bought|item sold), month by month/, [`sales by (?:customer|item|product)(?: (?:by|per|each) month)?`]],
  [/margin (?:percent|%)/, [`mark-?ups?`, `clearing`, `profits?`]],
  [/margin over their materials/, [`mak(?:e|es|ing) money(?: on)?`]],
  [/orders from the last 14 months[^.]*by month/, [`(?:up or down|down or up)?(?: ?(?:on|from|than|versus|vs|compared to|against))? ?last (?:year|month)(?:(?: compared)? (?:to|on|from|versus|vs|against) last year)?`, `(?:our |my )?sales`, `(?:sell|sold)`]],
  // prices they give
  [/prices more than \d+% under what your other customers usually pay for the same item/, [`(?:way |much )?to{1,2} (?:low|cheap)`, `giving${G} away${G}(?: store)?`, `(?:discounts?|a deal|deals|a break|breaks|undercharg\\w*)`, `(?:the )?(?:old|last year's|last years) (?:prices?|pricing)`, `(?:different|two|three|four)(?: different)? prices`]],
  [/far from what the same customer paid before/, [`fat[- ]?finger\\w*`, `(?:wrong|mistyped|bad) prices?`, `(?:way|far) off`, `typos?`]],
  // who is new, and who takes one thing
  [/first order came in the last \d+ days/, [`(?:brand )?new(?:er)? (?:customers?|accounts?|clients?|buyers?)`, `opened`]],
  [/only one item on every invoice/, [`(?:only |just )?(?:one|a single) (?:thing|item|product)`]],
  [/customers that have never bought/, [`never${G} (?:tried|had|bought|ordered)`, `${NO} (?:buy|get|take)`]],
  [/on an invoice/, [`(?:buy|buys|buying|bought|order|orders|ordered|get|gets|got)`]],
  // the things themselves
  [/\bcustomers?\b/, ["(?:accounts?|clients?|buyers?|(?<!(?:the|our|my) )shops?|(?<!(?:our|my) )(?:guys|people|folks)(?! (?:on|in) the (?:floor|shop|back|office)))"], true],
  [/\bitems?\b/, ["(?:products?|parts?|skus?|inventory)"], true],
  [/\bsuppliers?\b/, ["(?:vendors?)"], true],
].map(([is, ways, noun]) => ({ is, ways: ways.map((w) => new RegExp(`(?<= )(?:${w})(?= )`, "g")), noun: Boolean(noun) }));

export function takenAs(words, shows) {
  const say = ` ${words.join(" ")} `, text = shows.replace(/ On(?:ly when| Today).*$/, "").replace(/[’]/g, "'"), low = text.toLowerCase(), at = [], out = [];
  let c = 1;
  for (const w of words) { at.push(c); c += w.length + 1; }
  // what they would type in themselves is theirs to name
  if (/ you (?:type in yourself|keep), one by one\b/.test(shows)) return out;
  const taken = new Set();
  for (const g of GROUPS) {
    const m = g.is.exec(g.noun ? low.split(" beside each:")[0] : low);
    if (!m) continue;
    const as = text.slice(m.index, m.index + m[0].length).replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase());
    // the longest way first, and a word is taken once
    const hits = g.ways.flatMap((re) => [...say.matchAll(re)].filter((x) => x[0].trim()).map((x) => ({ from: at.findIndex((p) => p >= x.index), end: x.index + x[0].trimEnd().length }))).map((x) => { let to = at.findLastIndex((p) => p < x.end); while (to > x.from && /^(?:in|on|at|for|from|of|to|the|a|an|and|that|is|are|so|get|gets|all)$/.test(words[to])) to--; return { from: x.from, to }; }).filter((x) => x.from >= 0 && x.to >= x.from).sort((x, y) => (y.to - y.from) - (x.to - x.from));
    for (const h of hits) {
      const run = Array.from({ length: h.to - h.from + 1 }, (_, i) => h.from + i);
      // a figure is only ever the same figure
      if (run.some((i) => taken.has(i) || (/\d/.test(words[i]) && !as.split(/\s+/).includes(words[i])))) continue;
      run.forEach((i) => taken.add(i));
      out.push({ ...h, as, noun: g.noun });
    }
  }
  return out.sort((x, y) => x.from - y.from);
}
