/**
 * What an owner's own words can be asking for, each with the list it becomes (docs/build/FDE.md, "Ready on day one",
 * 2026-12-13). Read by plain word rules, no AI: lib/own_propose.js proposes the lists on the owner's own file, and the
 * demo (lib/demo_page.js) shows which list a sentence said in discovery becomes. This file imports nothing, so a page in
 * the browser can load it (scripts/browser-graph.test.mjs).
 *
 *   HEARD / HEARD_LEAD    the three discovery answers proposals read, and how each is said back
 *   INTENTS               the word rules, each with its list
 *   fold(s)               a sentence as the rules read it: lower case, no accents, plain spaces
 *   intentsIn(answer)     the lists a sentence asks for, in the order its words come: [{ at, intent }]
 */
export const fold = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "'").replace(/[^a-z0-9'/]+/g, " ").trim();

/** Words as they are typed between phone calls, each as the rules and the ear know it. Only spellings that are no other word. */
const TYPED = [[/\b(have|has|had|do|does|did|is|are|was|were|would|could|should)nt\b/g, "$1n't"], [/\b(ca|wo)nt\b/g, "$1n't"], [/\b(who|what|that)s\b/g, "$1's"], [/\bwhose (?=(?:stopp?ed|late|behind|slow|quit|gone|paying|buying|ordering|not|still|past|overdue)\b)/g, "who's "],
  [/\b(re)?ord(?:erd|red|errd|derd|ererd)\b/g, "$1ordered"], [/\bor(?:deres|dres)\b/g, "orders"], [/\busual+y\b/g, "usually"], [/\b(?:cust[ou]mers?|custmers?|costumers?|cutomers?)\b/g, (w) => (w.endsWith("s") ? "customers" : "customer")], [/\bin(?:voces|vocies|voic?es|vioces)\b/g, "invoices"], [/\bin(?:voce|vocie|vioce)\b/g, "invoice"],
  [/\bsup+l(?:ie|i|e)rs?\b/g, (w) => (w.endsWith("s") ? "suppliers" : "supplier")], [/\binv(?:entroy|intory|entary|antory)\b/g, "inventory"], [/\bpayed\b/g, "paid"], [/\bstoped\b/g, "stopped"], [/\bbuisness\b/g, "business"],
  [/\bprof[fi]t\b/g, "profit"], [/\bmargens?\b/g, "margins"], [/\bmat(?:erail|iral|erieal)s?\b/g, "materials"], [/\b(on|behind on|pay|paying) there (?=bills?\b|invoices?\b)/g, "$1 their "]];
/** The owner's sentence with those put right, for the reading alone: what they typed is what is kept and shown. */
export const spelled = (s) => TYPED.reduce((t, [re, to]) => t.replace(re, to), String(s ?? "").replace(/[’]/g, "'").replace(/\b[A-Z][a-z]+\b/g, (w, at) => (at === 0 ? w.toLowerCase() : w)));

/** The three answers proposals read, as Hagen typed them on the demo. */
export const HEARD = ["bend", "gaps", "wish"];
/** How each answer is said back to the owner, above its proposal. */
export const HEARD_LEAD = {
  bend: "On the call you said your software makes you work its way here",
  gaps: "On the call you said you still do this by hand",
  wish: "On the call you said you'd have it built to do this",
};

/**
 * What an answer can be asking for, each with the list it becomes. A list is one of the parts of lib/own.js: a recipe
 * of the recipe book (lib/tool_recipes.js, each measured against an owner's gap), a shared reading or a measure.
 *
 *   over   the intents this one is the closer reading of: heard in the same sentence, they give way to it ("which
 *          accounts did we open, and have they reordered?" is about new accounts, not late ones)
 *   not    words that make it another matter: a permit that runs out is not stock, quotes that take all night are not quotes to follow
 *   weak   a word that comes along with others ("one of my top accounts orders half"): heard only when nothing else is
 *
 * A rule reads what was asked, not a word that happens to be there: "price" or "purchase order" alone builds nothing,
 * because a list the owner did not mean costs more than a gap kept as heard (scripts/trial/ear.mjs measures both).
 */
const WHO = "(?:customers?|accounts?|clients?|buyers?|regulars?)";
export const INTENTS = [
  { key: "material", over: ["stock"], re: /\b(?:materials?\b.{0,60}\b(?:short|runs? (?:out|low)|running (?:out|low)|ran (?:out|low)|count(?:ed|s)?|on hand)|(?:short|out|low|enough) (?:of|on) (?:a |any |raw )*materials?)\b/,
    list: { name: "Materials about to run short", recipe: "running_low", inputs: { materials: true }, every: "day" }, asked: "Which materials will run short before I can make what's sold?",
    why: "Each material on your stock count, at the pace what you sell uses it, against what is on hand." },
  { key: "stock", not: /\b(?:permits?|licen[cs]es?|certs?|certificat\w+|insurance|registrations?|warrant\w+|leases?|contracts?|cash|worth|value|tied up)\b/, re: /\b(stock|inventory|r[ua]n(?:s|ning)? (?:out|low|short)(?! of (?:time|money|cash|patience|room|space|hours|people))|out of (?:something|an item|a product)|(?:what(?:'?s| is)|what we have) (?:on (?:the shel(?:f|ves)|hand)|in stock)|what (?:am i|are we) low on|stock ?-?outs?|(?:walk|check|count) the (?:shelves|shelf|bins?|racks?)|(?:bin|shelf|rack)s? (?:is|are|sits?) empty|(?:what|when|how much) to (?:re-?)?(?:order|buy)|order(?:ing)? from (?:my |our |the )?(?:suppliers?|vendors?)|re-?order (?:lists?|points?|reports?|sheets?|levels?))\b/,
    list: { name: "Running low", recipe: "running_low", inputs: {}, every: "day" }, asked: "What's running low before a new order would arrive?",
    why: "Each item you counted, at its own pace from your invoices, against when an order would arrive." },
  { key: "late", not: /\b(?:stop (?:show|tell|send)\w*|vendors?|suppliers?|time off|automatic\w*|by itself|on its own|have (?:it|the computer|the system)|without (?:me|us|anyone))\b/, re: /\b((?:late|overdue|unpaid|outstanding|open|past due) (?:invoices?|bills?|balances?|payments?|money|accounts receivable)|(?:over|past) (?:30|60|90|thirty|sixty|ninety)(?: days?)?$|who(?:'s| has|'s all)? (?:paid|not paid|hasn't paid|still hasn't paid)|(?:invoices?|bills?|balances?|payments?) .{0,24}(?:late|overdue|unpaid|outstanding|past (?:due|its|their|the))|past due|past (?:its|their|the) due|ag(?:e)?ing (?:report|list|sheet)|a\/r|receivables?|collections?|collecting|payments?|get(?:ting)? paid(?! time off)|who (?:still )?owes|owes? (?:me|us)|behind on (?:their|its|the|a) (?:bills?|payments?|invoices?|balances?)|chas\w* (?:down )?(?:late |old |my |our )*(?:money|checks?|payments?|invoices?|balances?))\b/,
    list: { name: "Past due", recipe: "late_invoices", inputs: {}, every: 5 }, asked: "Which invoices are past their due day, the longest overdue first?",
    why: "Every open invoice against its own due day, from your invoices." },
  { key: "pay", over: ["late"], re: /\b((?:slow|slower|slowest|late|worst) (?:to |at |about )?pay(?:ers?|ing|s)?|pay(?:s|ing)? (?:me |us |their bills? )?(?:\w+ )?(?:late|slow|slowly|slower)|pay(?:s|ing)? (?:\w+ )?(?:after|past|over|in) (?:\w+ )?(?:\d+|thirty|forty|forty five|sixty|ninety) days|(?:takes?|taking) .{0,24}(?:to pay|days to pay)|(?:net|terms) .{0,40}\btakes? (?:\d+|thirty|sixty|ninety)|stretch(?:es|ing)? (?:me|us|it|their|out|to)|days to pay)\b/,
    list: { name: "Slow to pay", recipe: "slow_payers", inputs: {}, every: 5 }, asked: "Who takes longest to pay?",
    why: "Each account's own days from invoice to payment, from your invoices." },
  { key: "supplier", over: ["price", "agreed"], re: /\b((?:suppliers?|vendors?)\b.{0,40}\b(?:(?:went|go|goes|going|gone|creep\w*) up|rais\w+|increas\w+|hik\w+|bump\w+|higher|put(?:s|ting)? (?:\w+ ){0,4}up)|(?:supplier|vendor) (?:price |cost )?(?:increases?|rises?|hikes?)|(?:price|cost) (?:increases?|rises?|hikes?|changes?) from (?:my |our |the |a )?(?:suppliers?|vendors?)|(?:suppliers?|vendors?)\b.{0,40}\b(?:new|changed?|changes|different) (?:pric\w*|sheets?|lists?|costs?)|(?:suppliers?|vendors?)\b.{0,20}\bpric\w* chang\w+)\b/,
    list: { name: "Suppliers that went up", recipe: "supplier_rises", inputs: {}, every: 1 }, asked: "Which suppliers went up on me lately, and on what?",
    why: "Each item on your supplier bills, what it cost you three to five months ago against what it costs now." },
  { key: "agreed", not: /\b(?:who knows|hand (?:to|out)|(?:print|give|send|make) (?:\w+ ){0,3}(?:a |the )?price (?:list|sheet)s?|price (?:list|sheet)s? (?:\w+ ){0,3}(?:to|for) (?:hand|give|send|print|each|every))\b/, re: new RegExp(`\\b((?:contract|special|custom|agreed|negotiated) pric\\w*|price (?:sheet|list|level|tier)s?|(?:old|older|last year'?s|outdated) (?:pric\\w*|sheets?|rates?)|pric\\w* from (?:last|two|three|four|five|\\d+|years?)|pric\\w* .{0,30}(?:in my head|in (?:a|his|her|their) (?:head|binder|notebook|spreadsheet))|which (?:price|sheet|pricing)|quot\\w* (?:\\w+ ){0,3}different|(?:which|what|whose) ${WHO} (?:is|are|get|gets|pay|pays) (?:on )?(?:which|what) pric\\w*|(?:price )?increases? .{0,30}(?:reach|stick|stuck|went through|every(?:one|body)|all (?:of )?(?:my|our|the)))\\b`),
    list: { name: "Prices left behind", recipe: "prices_behind", inputs: { mistakes_only: false }, every: 1 }, asked: "Who still pays less than others pay for the same item?",
    why: "What each account pays for an item now, beside what your others usually pay for it, from your invoices." },
  { key: "price", not: /\b(?:order size|small(?:er)? orders?|little (?:orders?|ones)|minimums?|jobs?|quot\w+|estimat\w+)\b/, re: /\b(margins?|mark ?-?ups?|(?:making|make|made) less on|los(?:e|es|ing) money on|(?:my |our |the )?costs? (?:\w+ )?(?:went|go|goes|going|gone|keeps? going|jump\w*|ros?e|climb\w*) ?(?:up)?|prices? (?:didn't|haven't|hasn't|never|don't) (?:move|moved|change|changed|keep up|kept up|gone up|go up)|(?:raise|raising|adjust|update) (?:my |our )?prices)\b/,
    list: { name: "Prices behind cost", reading: "stale_prices", every: 1 }, asked: "Whose prices haven't moved while my cost went up?",
    why: "What each account pays for an item, against what your supplier bills say it costs you now.",
    // a maker's cost of what it sells is its materials, never a bill for the item itself (lib/own_propose.js listFor)
    maker: { list: { name: "Making less on", recipe: "margin_fell", inputs: {}, every: 1 }, asked: "Which products am I making less on since materials went up?",
      why: "What each product sells for less what its materials cost you, now against six months ago." } },
  { key: "spend", over: ["reorder"], re: /\b(spend(?:s|ing)? (?:less|half(?! (?:of )?(?:my|our|the|a|every|\w+day))|under)|(?:their |customer |account )spend(?:ing)?|(?:buy|order)(?:s|ing)? (?:less|half|smaller)|(?:buys?|buying|bought|orders?|ordering|ordered|spends?|spending|spent) (?:at least |over |about )?\d+ ?(?:%|percent|pct) less|half (?:of )?(?:what|their|as (?:much|many)|the (?:volume|usual|orders?|amount))|smaller orders?|orders? (?:are |is |keep |get |getting |gets )*(?:smaller|shrink\w*|down)|shr[iu]nk\w*|cut(?:ting)? back|dropp(?:ed|ing) off|(?:is|are|who's|they're) (?:down|off) (?:from|on|versus|vs|against|compared)|volume (?:is |are )?(?:down|drop\w*|fall\w*))\b/,
    list: { name: "Spending less", measure: "spend_change_pct", op: "under", value: -25, every: 1 }, asked: "Who's spending a quarter less than usual?",
    why: "Each account's last 4 weeks against its usual 4 weeks, from your invoices.",
    // "one of my top accounts", "half": the drop looked for among the top accounts over twelve weeks (lib/own_propose.js)
    top: { list: { name: "Top accounts ordering less", recipe: "ordering_less", inputs: {}, every: 1 }, asked: "Which of my top accounts are ordering half their usual?",
      why: "Your top 15 accounts, their last 12 weeks against their usual 12 weeks, from your invoices." } },
  { key: "opened", over: ["reorder", "biggest"], re: new RegExp(`\\b((?<!(?:get|find|win|land|need|want|more|bring in|for) )(?:new|newer|newest|first time) ${WHO}|(?:${WHO} .{0,20})?(?:we|i|they) (?:open|opened|sign|signed|signed up|land|landed|add|added|brought on|picked up) .{0,24}(?:this|last) (?:year|quarter|month|spring|summer|fall|winter)|second order|only ordered once|ordered (?:only )?once)\\b`),
    list: { name: "Opened this year", recipe: "opened", inputs: {}, every: 1 }, asked: "Which accounts did we open this year, and have they ordered again?",
    why: "Each account whose first invoice came in the last year, and how often it has ordered since." },
  { key: "quotes", not: /\b(?:tak(?:e|es|ing) (?:\w+ ){0,3}(?:forever|hours|days|weeks?|weekends?|nights?|evenings?|too long|so long)|all (?:day|night|weekend|evening)|by hand|from scratch|slow|out the door|backed up)\b/, over: ["reorder"], re: /\b(quot(?:es?|ed|ing)(?! (?:\w+ ){0,3}different)(?! from (?:my |our |the )?(?:suppliers?|vendors?))|bids?|bidding|estimates|proposals|win rate|close rate)\b/,
    list: { name: "Quotes and what they became", recipe: "quotes", inputs: {}, every: 1 }, asked: "Which quotes turned into orders, and which are still open?",
    why: "Each quote you log in Hubris on a customer's page, beside the order it became." },
  { key: "reorder", not: /\b(?:have (?:it|the computer|the system|hubris)|automatic\w*|by itself|on its own|without (?:me|us|anyone) (?:doing|lifting|touching)|call(?:s|ing)? (?:\w+ ){0,3}(?:ask\w*|about)|who has)\b/, re: new RegExp(`\\b(without (?:an? )?(?:order|ordering|buying|a purchase)|no orders? (?:in|for|since)|(?<!\\bto )re-?order(?:s|ed|ing)?(?! (?:lists?|points?|reports?|sheets?|levels?))|(?:hasn't|haven't|hadn't|not|didn't) (?:\\w+ )?(?:ordered|order|placed an order|bought|come back)|(?:stop|stops|stopp?ed|stopping|quit|quits|quitting) (?:ordering|buying)|(?:gone|went|goes|going|go|got) (?:quiet|cold|silent|dark)|(?:drift|slip|fall|fell|fade|fad|walk)(?:s|ed|ing)? (?:off|away)|(?:los(?:e|es|ing|t)) (?:\\w+ ){0,2}${WHO}|used to (?:order|buy|get)|who (?:to|do i|should i|do i (?:need|have) to|i (?:should|need to)) call|(?:overdue|late|past due|due) (?:for|on) (?:an|their|the|a) (?:usual |next |re-?)?orders?|who's late|late on|follow(?:ing)?[ -]?ups? (?:with|on|by)|check(?:ing)? in (?:on|with)|call(?:ing)? (?:them|${WHO})|chas\\w* (?:${WHO}|orders))\\b`),
    list: { name: "Late on their usual", recipe: "gone_quiet", inputs: { days: 7 }, every: "day" }, asked: "Who's more than a week past their usual order?",
    why: "Each account against its own usual gap between orders, from your invoices." },
  { key: "biggest", weak: true, re: new RegExp(`\\b((?:biggest|largest|best|top) (?:\\w+ )?${WHO}|sales by (?:customer|account)|(?:customer|account) (?:sales )?(?:report|ranking)|who (?:buys|spends) the most|${WHO} (?:by|ranked by) (?:sales|revenue|spend|size))\\b`),
    list: { name: "Biggest customers", recipe: "biggest", inputs: {}, every: 1 }, asked: "Who are my biggest accounts, and is each one up or down?",
    why: "Each account's last 90 days beside the 90 before, from your invoices." },
  { key: "monthly", re: /\b(month (?:by|over|to|after) month|(?:sales|sold|revenue|volume|totals?|spend|bought|buys?) .{0,40}\b(?:by|per|each) month(?! (?:for|on) (?:it|this|them))|month(?:ly|[ -]?end) (?:sales|revenue|numbers|totals?|volume) (?:\w+ )?(?:reports?|summary|by|per|for)|every month .{0,40}(?:what|how much) (?:each|every)|months across)\b/,
    list: { name: "Sales by customer, month by month", recipe: "month_by_month", inputs: {}, every: 1 }, asked: "What did each customer buy, month by month?",
    why: "Each customer's invoices added up by month, the last twelve months side by side.",
    item: { list: { name: "Sales by item, month by month", recipe: "month_by_month", inputs: { by: "item" }, every: 1 }, asked: "What did each item sell, month by month?",
      why: "Each item's invoice lines added up by month, the last twelve months side by side." } },
  { key: "cost_up", over: ["supplier", "price", "agreed"], re: /\b(?:pass(?:ed|ing)? (?:\w+ ){0,4}(?:on|along|through)(?! (?:the|my|his) (?:job|business|company))|(?:suppliers?|vendors?|costs?|increases?|(?:went|gone|goes|put us|raised us) up)\b.{0,60}\b(?:never|not|\w+n't|nobody|no one|forg[eo]t\w*|still|without)\b.{0,30}\b(?:rais\w*|chang\w*|mov\w*|updat\w*|touch\w*|same|old|our (?:own )?prices?)|(?:forg[eo]t|remember) to raise\b)/,
    list: { name: "Cost went up more than price", recipe: "cost_up_price_not", inputs: {}, every: 1 }, asked: "What went up on me that I never raised my own price for?",
    why: "Each item whose cost on your supplier bills rose while the price you sell it at did not keep up.",
    maker: { list: { name: "Making less on", recipe: "margin_fell", inputs: {}, every: 1 }, asked: "Which products am I making less on since materials went up?",
      why: "What each product sells for less what its materials cost you, now against six months ago." } },
  { key: "dropped", over: ["reorder", "spend"], re: new RegExp(`\\b(?:(?:stop|stops|stopp?ed|stopping|quit|quits|drop|drops|dropped|cut|cuts|gave up) (?:\\w+ ){0,2}(?:(?:some|any|one)thing|(?:one|some) of (?:the|their) (?:\\w+ )?(?:things|items|products)|(?:an|one|a) (?:\\w+ )?(?:item|product|line))\\b(?! (?:from|with) us$)|still (?:order|buy)(?:s|ing)?\\b.{0,50}\\b(?:but|and|just)\\b.{0,30}\\b(?:not|stopp?ed|quit|dropped|\\w+n't|no longer))`),
    list: { name: "Dropped an item they always bought", reading: "dropped", every: 1 }, asked: "Who still orders, but stopped buying something they always bought?",
    why: "Each account that still orders and has gone well past its own usual gap on one item it bought again and again." },
  { key: "never_came", over: ["stock", "reorder", "late", "supplier"], re: /\b(?:(?:purchase orders?|p ?o'?s?|(?:stuff|things?|what|anything|items?|materials?) (?:we|i)(?:'ve| have)? (?:order|bought)\w*|(?:we|i) order(?:ed)?)\b.{0,60}\b(?:(?:never|not|\w+n't|yet to) (?:\w+ )?(?:show\w*|c[ao]me|arriv\w*|turn\w*|deliver\w*|receiv\w*|here|land\w*)|overdue|late|missing|still open|outstanding|should have been here)|(?:never|\w+n't) (?:show\w* up|arriv\w*|c[ao]me in) from (?:the |our |my )?(?:suppliers?|vendors?))\b/,
    list: { name: "Ordered and never came", recipe: "never_arrived", inputs: {}, every: "day" }, asked: "What did we order that is past due from the supplier?",
    why: "Each line of your purchase orders not in yet, against what that supplier usually takes." },
  { key: "twice", over: ["late", "supplier", "pay", "opened"], re: /\b(?:(?:bill(?:s|ed)?|invoiced?s?|charg(?:e|ed)|paid|pay(?:ing)?|enter(?:ed)?)\b.{0,40}\b(?:twice|two times|double|duplicates?|again for the same)|(?:double|duplicate) (?:bill\w*|charg\w*|pa(?:y\w*|id)|invoic\w*|entr\w*))\b/,
    list: { name: "Billed twice", recipe: "billed_twice", inputs: {}, every: "day" }, asked: "Did a supplier bill us twice?",
    why: "Each supplier bill line that is in your books more than once in the last 60 days." },
  { key: "slips", over: ["price", "agreed", "late"], re: /\b(?:(?:wrong|mis-?typed|mis-?keyed|crazy|bad|incorrect) (?:unit )?pric\w*|pric\w* (?:\w+ ){0,4}(?:wrong|way off|mistakes?|typos?|errors?|slips?)|pricing (?:mistakes?|errors?)|(?:under|over)charged)\b/,
    list: { name: "Charged far from their usual price", recipe: "price_slips", inputs: {}, every: "day" }, asked: "Did we charge anyone a price that looks like a mistake?",
    why: "Each price charged in the last 28 days, against what the same customer paid for the same item before." },
];

/** The owner's words sentence by sentence, each with where it starts: "over" holds inside one sentence. */
function sentencesOf(words) {
  const out = [];
  let at = 0;
  for (const part of String(words ?? "").split(/(?<=[.?!;])\s+|\n+/)) { const s = fold(part); if (s) out.push({ at, s }); at += s.length + 1; }
  return out;
}

/** The lists a sentence asks for, in the order its words come, each once. */
export function intentsIn(answer) {
  const all = [];
  for (const { at, s } of sentencesOf(answer)) {
    const hits = INTENTS.map((intent) => ({ at: intent.not?.test(s) ? -1 : intent.re.exec(s)?.index ?? -1, intent })).filter((x) => x.at >= 0);
    const beaten = new Set(hits.flatMap((x) => x.intent.over ?? []));
    all.push(...hits.filter((x) => !beaten.has(x.intent.key)).map((x) => ({ at: at + x.at, intent: x.intent })));
  }
  const strong = all.filter((x) => !x.intent.weak);
  return (strong.length ? strong : all).sort((x, y) => x.at - y.at).filter((x, i, xs) => xs.findIndex((y) => y.intent.key === x.intent.key) === i);
}

