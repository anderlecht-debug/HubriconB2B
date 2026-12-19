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

/** The three answers proposals read, as Hagen typed them on the demo. */
export const HEARD = ["bend", "gaps", "wish"];
/** How each answer is said back to the owner, above its proposal. */
export const HEARD_LEAD = {
  bend: "On the call you said your software makes you work its way here",
  gaps: "On the call you said you still do this by hand",
  wish: "On the call you said you'd have it built to do this",
};

/**
 * What an answer can be asking for, each with the list it becomes. Read in the order the words come in the answer; the
 * first five are lib/own.js LIST_READINGS and MEASURES with a line, the item one is built per item (itemList).
 */
export const INTENTS = [
  { key: "stock", re: /\b(stock|inventory|run(?:ning)? (?:out|low)|out of stock|stockouts?|purchase orders?|what to (?:re-?)?order|order(?:ing)? from (?:my |our |the )?(?:suppliers?|vendors?))\b/,
    list: { name: "Running low", reading: "running_low", every: "day" }, asked: "What's running low before a new order would arrive?",
    why: "Each item you counted, at its own pace from your invoices, against when an order would arrive." },
  { key: "pay", re: /\b(payments?|collect(?:ing|ions?)?|receivables?|a\/r|overdue|past due|late pay\w*|slow pay\w*|who owes|owes? me|get(?:ting)? paid|chas\w* (?:money|checks?|payments?|invoices?))\b/,
    list: { name: "Slow to pay", reading: "slow_payers", every: 5 }, asked: "Who's paying slower than they usually do?",
    why: "Each account against its own usual days to pay, from your invoices." },
  { key: "supplier", re: /\b(?:(?:suppliers?|vendors?)(?: \w+){0,3} (?:(?:went|go|goes|going|gone) up|rais\w+|increas\w+|hik\w+|bump\w+|put(?:s|ting)? (?:\w+ ){0,4}up)|(?:supplier|vendor) (?:price |cost )?(?:increases?|rises?|hikes?)|(?:price|cost) (?:increases?|rises?|hikes?) from (?:my |our |the |a )?(?:suppliers?|vendors?))\b/,
    list: { name: "Suppliers that went up", reading: "supplier_rises", every: 1 }, asked: "Which suppliers went up on me lately, and on what?",
    why: "Each item on your supplier bills, what it cost you before against what it costs now, where the rise has held." },
  { key: "price", re: /\b(prices?|pricing|price (?:list|sheet)s?|margins?|price increases?|raise (?:my |our )?prices|costs? (?:went|go|goes|going) up)\b/,
    list: { name: "Prices behind cost", reading: "stale_prices", every: 1 }, asked: "Whose prices haven't moved while my cost went up?",
    why: "What each account pays for an item, against what your supplier bills say it costs you now." },
  { key: "spend", re: /\b(spend(?:ing)?|buying less|ordering less|smaller orders?|orders? (?:are |getting )*smaller|dropp(?:ed|ing) off|volume)\b/,
    list: { name: "Spending less", measure: "spend_change_pct", op: "under", value: -25, every: 1 }, asked: "Who's spending a quarter less than usual?",
    why: "Each account's last 4 weeks against its usual 4 weeks, from your invoices." },
  { key: "reorder", re: /\b(re-?order(?:s|ed|ing)?|hasn'?t ordered|haven'?t ordered|not ordered|stopp?(?:ed)? ordering|quit ordering|gone quiet|went quiet|who'?s late|late on|follow(?:ing)?[ -]?ups?|check(?:ing)? in|call(?:ing)? (?:them|customers|accounts)|chas\w* (?:customers|accounts|orders))\b/,
    list: { name: "Late on their usual", measure: "days_past_usual", op: "over", value: 7, every: "day" }, asked: "Who's more than a week past their usual order?",
    why: "Each account against its own usual gap between orders, from your invoices." },
];

/** The lists a sentence asks for, in the order its words come. */
export function intentsIn(answer) {
  const a = fold(answer);
  return INTENTS.map((intent) => ({ at: intent.re.exec(a)?.index ?? -1, intent })).filter((x) => x.at >= 0).sort((x, y) => x.at - y.at);
}
