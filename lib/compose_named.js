/**
 * Every part an owner names must end up in the software or be said back as not understood (docs/build/SOFTWARE.md). This reads the sentence
 * a second time, part by part and not thing by thing, and sets what it finds beside what was made.
 *
 *   partsNamed(t, { sort })   [{ role, ok: [roles that answer it], said }]     t: the sentence as lib/compose_words.js folds it
 *   daysNamed(t)              [{ did, past, said }]                            each day they name, by what happens on it
 *   leftOver(t, spec)         [words said that are in no part of what was made]
 *
 * Pure: no clock, no storage, no network, no AI.
 */
import { CLASS, DET, FACETS, LOOSE, NOT_A_THING, STOP, one, tokens } from "./compose_words.js";

const PEOPLE = "(?:guys?|techs?|people|person|men|man|crews?|customers?|clients?|suppliers?|vendors?|drivers?|anybody|anyone|somebody|someone|nobody|everybody|everyone|those|the ones?)";
/** What is asked about each, the part that holds the answer, and the others that would do. The first that fits a place in the sentence wins. */
const ASKED = [
  ["sign", /\bwho (?:signed|received|accepted|took delivery)\b/g, ["sign"]],
  ["holder", /\bwho(?:'s| has| is)? ?(?:has|got|holds?|holding|took|borrowed|using|carrying|walked off with) (?:it|them|each|which|what|every|the|that|one|now|our)\b|\bwho(?:ever)? (?:has|holds|took|borrowed)(?= it| them|,|$)|\bwho'?s (?:holding|got)\b|\bwho(?:m)? (?:it'?s|it is|they'?re|each(?: one)?(?: is|'s)) (?:out )?(?:with|to)\b|\bwhose (?:hands|truck|van|bench|desk) (?:it|they)\b/g, ["holder"]],
  ["customer", /\b(?:who(?:'s| is|'s it| it's| it is| they're| they are| each is| it was)? (?:it |they |it's |they're |each one is |it is )?for|for whom|who (?:asked|ordered|wants?|called|complained|bought|sent it in)|whose (?:it|order|job|they) ?(?:is|are|was)?|which customer|what customer|who we (?:told|sent|mailed|gave|loaned|lent))\b/g, ["customer"]],
  ["supplier", /\b(?:who (?:we )?(?:bought|buy|ordered|got|get) (?:it|them) from|which (?:supplier|vendor)|(?:supplier|vendor) (?:it|they) came from)\b/g, ["supplier"]],
  ["who", new RegExp(`(?<!\\b${PEOPLE} )\\bwho(?:'s|'ll)?\\b(?! (?:cares|knows)\\b)|\\b(?:which|what) (?:guy|person|operator|welder|tech|technician|employee|driver|crew|team)\\b|\\bwhoever\\b`, "g"), ["who", "lane"]],
  ["why", /\bwhy\b(?! (?:do|does|did|can't|is it so|are we|is this))|\b(?:the |a |what )reasons?\b|\bwhat (?:caused|went wrong|broke|the problem was|was wrong)\b/g, ["why", "what"]],
  ["where", /\bwhere (?:it|they|each|each one|the \w+|a \w+|every \w+)(?:'s| is| are)? ?(?:sits?|sitting|stored|kept|lives?|parked|put away|goes back|stays?|hangs?)\b/g, ["where"]],
  ["where", /\bwhere(?:'s|'d)?\b(?! (?:it|they|each|things?|we)(?: one)? stands?\b)(?! (?:i|we) can\b)|\b(?:which|what) (?:shelf|bay|rack|bin|room|building|yard|site|shop|drawer|spot|aisle|cabinet|corner)\b|\blocations?\b|\bwhereabouts\b/g, ["where", "place", "lane"]],
  ["hours", /\bhow long (?:it|they|each|we|i|the) (?:\w+ ){0,2}(?:takes?|took|spent|ran|runs?|worked)\b|\bhours (?:on|for|spent|worked|in|it)\b|\b(?:the |its |their |and |, )hours\b/g, ["hours", "long"]],
  ["long", /\b(?:for )?how long\b|\bhow many hours\b/g, ["long", "hours", "started", "out", "reported"]],
  ["qty", /\bhow (?:many|much)\b(?! hours)(?! (?:it|they|we|each) (?:cost|owe|pay|charge|is worth))|\bquantit(?:y|ies)\b/g, ["qty", "price", "bills", "hours", "long", "state"]],
  ["price", /\b(?:the |its |their )?price\b|\bwhat (?:we|i) (?:charged?|quoted|bid)\b/g, ["price"]],
  ["bills", /\b(?:the |its |our )?(?:bills|materials)\b/g, ["bills", "item", "what"]],
  ["cost", /\bwhat (?:it|they|each|each one) costs?(?: us| me)?\b|\bhow much (?:it|they|each|we) (?:cost|costs|paid|spent)\b|\b(?:the |its )cost\b/g, ["cost", "price", "bills", "made"]],
];
/** What was done, how it turned out, how many yards, which sauce, whether the thread is in: parts with no role of their own, kept by their own name. */
const OWN_NAMED = [
  [/\bwhat (?:we|he|she|they|i|you|the \w+) (?:did|do|done)(?: about (?:it|them)| to (?:it|them))?\b/, () => ["what was done", "text"]],
  [/\bwhat (?:we|he|she|they|i|you) (?!needed|wanted|quoted|charged|called)([a-z]+ed|found|cut|put in|took out|used|left)\b/, (m) => [`what was ${m[1]}`, "text"]],
  [/\b(?:did|does|if|whether) (?:it|they) (pass|fail|hold|leak|run|work|fit)\b/, (m) => [{ pass: "passed", fail: "failed", hold: "held", leak: "leaks", run: "runs", work: "works", fit: "fits" }[m[1]], "yes/no"]],
  [/\bhow (?:it|they|each)(?: one| \w+)? (?:came|come|turned|turns) out\b/, () => ["how it came out", "text"]],
  [/\bis the ([a-z]+) (in|here|paid|ready|cut|ordered)\b/, (m) => [`${m[1]} ${m[2]}`, "yes/no"]],
  // "what color", "which glaze": what the word after asks is kept by its own name
  [/\b(?:what|which) (?!(?:it|they|we|he|she|day|date|time|one|job|order|customer|part|item|week|person|guy|supplier|vendor|stage|step|status)\b)([a-z]+)(?=,| and |$| (?:it|they|each|we|he|she|the|a|every)\b)/, (m) => (STOP.has(m[1]) || DET.has(m[1]) || ["MACHINE", "PERSON", "QUOTE", "DROP", "SPOT"].some((k) => CLASS[k].has(one(m[1]))) ? null : [m[1], "text"])],
  // "if they paid", "did they order": yes or no
  [/\b(?:if|whether|did|have|has) (?:they|he|she|the customer|it)(?:'ve|'s| have| has|'s been| has been| is| was)? (paid|pay|order|ordered|approved|signed|called|passed|shipped|picked up|answered|agreed)\b/, (m) => [{ pay: "paid", order: "ordered" }[m[1]] ?? m[1], "yes/no"]],
  // "when to swap it"
  [/\bwhen to (?!(?:order|reorder|expect)\b)([a-z]+)\b/, (m) => [`${m[1]} on`, "date"]],
  [/\bmileage\b/, () => ["mileage", "number"]],
  [/\bwhat it costs?\b|\bhow much (?:it|they|each) costs?\b|\b(?:the|its) cost\b/, () => ["cost", "number"]],
];
export function ownParts(t, noun = "") {
  const out = OWN_NAMED.map(([re, make]) => { const m = re.exec(t); return m && make(m); }).filter(Boolean).map(([name, type]) => ({ name, type }));
  const last = noun.split(" ").at(-1), whose = last && new RegExp(`\\b${last}(?:e?s)? for (?:each|every|all (?:the|our)) ([a-z]+)\\b`).exec(t)?.[1];
  if (whose && !DET.has(whose) && !STOP.has(whose)) out.push({ name: one(whose), type: "text" });
  return out;
}
export function partsNamed(t) {
  const out = [], took = [];
  for (const [role, re, ok] of ASKED) for (const m of t.matchAll(re)) {
    if (took.some(([a, b]) => m.index < b && m.index + m[0].length > a)) continue;
    took.push([m.index, m.index + m[0].length]);
    const said = t.slice(m.index).split(/,| and | but | so that | so i | so we /)[0].trim();
    out.push({ role, ok, said });
  }
  return out;
}

const NO_DAY = /^(?:i|we|you|he|she|they|it|one|a|an|the|to|not|never|somebody|someone|nobody|customers?|people)$/;
const DAY_OF = [
  /\b(?:when|what day|which day|the (?:day|date)|what date|by when)(?: that)? ((?:each one|(?:the|a|every|each) (?!(?:is|are|was|were|one|gets?|got|goes|has|needs?|comes?)\b)[a-z]+(?= (?:is|are|was|were|gets?|got|goes|went|has|have|needs?|comes?|came|leaves?|will|last|next)\b)|each|it|they|we|i|he|she|one)(?:'s|'re|'ll)?)? ?((?:is|are|was|were|will be|has been|have been|gets?|got|goes|went|go|has to be|have to be|needs? to be|can|should|comes?|came|must be|leaves?|runs?|ran|supposed to be|'s|'re|last|next|be)\b ?)*((?:[a-z]+)(?: (?:out|in|back|up|off|away|again))?)/g,
  /\b(last|next) (\w+(?:ed|fed|cut|seen|ing))\b/g,
];
const PAST = /\b(?:left|was|were|has been|have been|got|went|came|ran|last)\b/;
export function daysNamed(t) {
  const out = [];
  for (const m of t.matchAll(DAY_OF[0])) {
    const said = m[0].trim(), after = t.slice(m.index + m[0].length).trimStart();
    const moves = /\b(goes|went|go|comes|came|come|leaves|runs|ran)\b ?(\w+)?$/.exec(said), verb = moves ? `${moves[1]}${moves[2] && !NO_DAY.test(moves[2]) ? ` ${moves[2]}` : ""}` : m[3];
    if (!verb || NO_DAY.test(verb)) { if (/\b(?:what|which) day|\bthe date/.test(said)) out.push({ did: null, past: false, said }); continue; }
    out.push({ did: verb === "here" ? "due here" : verb, past: PAST.test(said), said: `${said}${/^(?:to|for|by)\b/.test(after) ? "" : ""}` });
  }
  for (const m of t.matchAll(DAY_OF[1])) if (!out.some((d) => d.said.includes(m[0]))) out.push({ did: m[2], past: m[1] === "last", said: m[0] });
  return out;
}

const READS = { sign: ["sign"], lend: ["holder"], expire: ["expires"], service: ["last", "next"], due: ["due", "day", "back"], who: ["who", "holder", "lane"], customer: ["customer"], supplier: ["supplier"], item: ["item"], where: ["where", "place"], qty: ["qty"], why: ["why", "what"], long: ["long", "hours"], hours: ["hours", "long"], price: ["price"], bills: ["bills"], schedule: ["day", "lane"], day: ["day", "due", "last"] };
// ── what is left over ──
/** Words of a sentence that name nothing to keep: how it is now, how bad it is, who is talking. */
/** A word that names something to keep however common it is, and the parts that keep it. Said with none of them there, it was not understood. */
const NEEDS = [
  [/^(?:sits?|sitting|stored|lives|located|parked|location|shelf|rack|bin|whereabouts)$/, ["where", "place"]],
  [/^(?:ready|promised|deadlines?|needed)$/, ["due", "day"]], [/^(?:due|overdue|late|behind)$/, ["due", "day", "back", "expires", "next"]],
  [/^(?:holds?|holding|borrow(?:s|ed|ing)?|lent|lend(?:s|ing)?|loan(?:s|ed|ing)?|returned)$/, ["holder", "back", "out"]],
  [/^(?:sign(?:s|ed|ing)?|signatures?|initials?)$/, ["sign"]], [/^(?:expires?|expired|renew(?:s|ed|al|als)?|lapsed?)$/, ["expires"]],
  [/^(?:broke|broken|breaks|failed|fails|fail|reasons?|cause[ds]?)$/, ["why", "what"]],
  [/^(?:cleaned|serviced|inspected|calibrated|rebuilt|sharpened|greased|maintenance|service|servicing)$/, ["last", "next"]],
  [/^(?:price|prices|priced|charged?|charges|quoted)$/, ["price"]], [/^(?:hours|minutes|labor)$/, ["hours", "long"]], [/^(?:bills?|materials?)$/, ["bills"]],
  [/^(?:costs?|spent|spend)$/, ["price", "bills", "cost", "made"]], [/^(?:profits?|margins?)$/, ["made"]], [/^(?:dates?)$/, ["due", "day", "started", "asked", "sent", "expires", "last", "next", "out", "back", "reported", "finished"]],
  [/^(?:schedul(?:e|ed|ing)|plan(?:ned|ning)?|book(?:ed|ing)?)$/, ["day", "due", "next"]], [/^(?:customers?|clients?|buyers?)$/, ["customer"]], [/^(?:suppliers?|vendors?)$/, ["supplier"]],
  [/^(?:notes?|comments?|details?)$/, ["notes"]], [/^(?:paid|approved?|passed|started|finished|shipped|ordered|delivered|returned|installed|sold|tested|weighed|measured|assigned|amounts?|numbers?|sizes?|photos?|pictures?)$/, []],
];
const needs = (w) => NEEDS.find(([re]) => re.test(w))?.[1] ?? null;
const TALKS = new Set(`stand stands standing head memory hard easy pretty sure still ever already usually mostly kind sort bit couple dozen
 supposed able need needs want wants wish hope able allowed right okay fine quick quickly fast slow slowly really actually honestly basically constantly currently
 fight fights argue mad angry upset nuts crazy insane killing drives driving wasted waste wasting money dollars grand thousand hundred fortune costing hurts
 hires safety yes no retype type typing types half most few several bunch pile piles stack stacks heap drawer wall desk truck's glovebox email emails text texts excel google quickbooks
 look looks looking glance place places spot part parts piece pieces info information data entry entries line lines item items name names record
 guys folks people everyone wife husband dad brother son boss manager office floor shop plant warehouse company business
 day days time times hour minute week weeks month months year years morning afternoon evening night tonight weekend spring summer fall winter
 mark marks marked marking off done doing do did does add adds added keep pull pulls pulled ask asks asked say says said tell tells told show shows shown
 open opens opened close closes closed set sets move moves moved moving work works working worked use uses used using made make makes making makes
 gets get got getting come comes came coming go goes went going gone ends end ended starting start started let lets
 it'll that'll they'll we'll i'll he'll she'll you'll he'd she'd they'd we'd i'd ain't who'd nobody's everybody's somebody's one's
 because across along onto within instead whenever wherever whoever whichever however anymore anyway somehow someday everyday lately
 try trying tries tried asking asked wondering wonder figuring figure finding hunting digging chasing looking checking updating update updated typing calling texting emailing walking writing
 happen happening wrong cannot could've should've would've lot lots tons plenty enough too much little less least another
 thing things stuff something anything everything nothing each every one ones own whole entire`.split(/\s+/));
const bare = (w) => w.replace(/'s$|'$/, "").replace(/[^a-z0-9]/g, "");
/** Where they stop asking and say why: it needs nothing kept. */
const WHY_THEY_ASK = /^(?:so(?: that)?|because|since|otherwise|right now|currently|or else|which (?:is|means)|(?:and |but |it'?s |i'?m )?(?:nobody|no one)(?:'s)? (?:knows?|remembers?|writes?|told|tells|ever)|(?:and |but )?(?:i|we) (?:hate|always|never|end up|can'?t|don'?t|find out|lose|lost|forget|get burned|keep (?:losing|forgetting|missing|guessing|finding|getting))|customers? (?:calls?|asks?|gets?|are) (?:mad|angry|me|us|asking|up)|half the time)\b/;
export function leftOver(t, spec, read = "") {
  const main = spec.kinds[0].def, have = new Set();
  const put = (s) => { for (const w of tokens(String(s ?? "").toLowerCase().replace(/[_/-]+/g, " "))) { const b = bare(w); have.add(b); have.add(one(b)); } };
  put(spec.one); put(spec.many); put(spec.name); put(read);
  for (const k of spec.kinds) { put(k.one); put(k.def.name); put(k.def.plural); }
  for (const p of Object.values(spec.has)) { put(p); put(main.properties[p]?.means); put(spec.labels?.[p]); }
  for (const [p, f] of Object.entries(main.properties)) { put(p); for (const c of f.choices ?? []) for (const w of tokens(c.toLowerCase())) if (!needs(bare(w))?.length) put(w); }
  // the words a part was read from are spoken for once it holds that part, and so is another word for the same sort of thing
  for (const [k, re] of Object.entries(FACETS)) if (READS[k]?.some((r) => spec.has[r]) || (k === "stop" && spec.sort === "STOP") || (k === "money" && spec.money)) for (const m of t.matchAll(new RegExp(re.source, "g"))) put(m[0]);
  for (const w of CLASS[spec.sort] ?? []) if (!new RegExp(`\\b(?:their|its|whose) (?:\\w+ )?${w}`).test(t)) put(w);
  for (const [k, ys] of [["passed", "pass"], ["held", "hold"], ["leaks", "leak"], ["fits", "fit"]]) if (Object.hasOwn(main.properties, k)) put(ys);
  if (spec.has.who || spec.has.holder || spec.has.lane) for (const w of CLASS.PERSON) put(w);
  if (spec.has.holder) put("rental rentals rent rented loan loans loaner loaners");
  if (spec.has.customer) put("site sites place places house houses");
  if (spec.has.last || spec.has.next) put("report reports sheet sheets form forms");
  if (Object.hasOwn(main.properties, "ordered")) put("order");
  if (spec.has.price) put("quote quoted bid charge");
  if (spec.cannot?.some((x) => x.id === "sends")) put("warn remind reminder alert text email");
  for (const x of spec.screens) put(x.name);
  for (const x of spec.places ?? []) put(x);
  // what was asked, by the part that answers it: "who fixed it" is spoken for once somebody is kept on it
  for (const d of [...partsNamed(t).filter((x) => x.ok.some((k) => spec.has[k])), ...daysNamed(t)]) put(d.said.split(" ").slice(0, 4).join(" "));
  if (spec.has.sent) put("mail mailed mailing");
  if (spec.has.back) put("home");
  if (spec.sort === "QUOTE" || spec.sort === "LEAD") put("win won winning lose losing lost heard answer answered reply replied");
  // the one who will use it is not a part of it: "my driver needs", "the crew has to see"
  for (const m of t.matchAll(/\b(?:my|our|the|each|every) ([a-z]+)(?:s|es)? (?:needs?|has to|have to|can|could|should|to (?:see|know|mark|check)|wants?)\b/g)) if (CLASS.PERSON.has(one(m[1]))) put(m[1]);
  const held = (w, s) => have.has(w) || have.has(s), out = [];
  for (const part of t.split(/,| and | plus | with | but | along with | as well as /)) {
    const c = part.trim();
    if (!c || (WHY_THEY_ASK.test(c) && !/\b(?:who|why|where|when|how|which|what)\b/.test(c))) continue;
    // every word is either used by what was made or known to say nothing about it. One that is neither was not understood
    const left = tokens(c.replace(new RegExp(`\\b(?:${spec.one.split(" ").at(-1)}|${spec.many.split(" ").at(-1)}) of [a-z]+`), " ")).filter((w) => !/^[$\d#]/.test(w)).filter((raw) => {
      const w = bare(raw), s = one(w), n = needs(w);
      if (w.length < 3 || held(w, s)) return false;
      if (n) return !n.some((k) => spec.has[k] || (k === "made" && spec.money));
      return !(STOP.has(raw) || STOP.has(w) || DET.has(w) || LOOSE.has(w) || TALKS.has(raw) || TALKS.has(w) || TALKS.has(s) || NOT_A_THING.has(w) || NOT_A_THING.has(s) || /ly$/.test(w));
    }).map(bare);
    // "whether anybody called them": what was asked is a yes or a no, and something has to hold it
    const yes = /\b(?:if|whether|did) (?:it|they|we|he|she|you|i|anybody|anyone|somebody|someone|the [a-z]+|each(?: one)?|the customer)\b(?:'s|'ve|'re)? ?(?:is |are |was |were |has |have |been |ever |got |gets? )*([a-z]+)/.exec(c)?.[1];
    if (yes && !left.length && !held(bare(yes), one(bare(yes))) && !/^(?:can|could|need|want|have|to|going|worth|should|would|made|make)$/.test(yes)) left.push(yes);
    if (left.length) out.push({ said: c, words: left });
  }
  return out;
}

/** What is done to a thing, said as a thing: a repair, the maintenance, cleaning, an inspection. */
const DEED = /^(?:repairs?|fix(?:es)?|maintenance|service|servicing|cleanings?|inspections?|calibrations?|sharpenings?|rebuilds?|refills?|fills?|treatments?|adjustments?|upkeep|oil changes?|tire changes?|filter changes?|tune ?ups?|installs?|installations?|breakdowns?|jams?|changeovers?|lending|loans?|rentals?|training|checks?|tests?|audits?|welding|painting|plating|sewing|cutting|printing|packing|sanding|coating|[a-z]{3,}ing)$/;
const THINGS = ["MACHINE", "TOOL", "LENT", "SPOT", "STOCKY"];
const sortOf = (n) => Object.keys(CLASS).find((k) => CLASS[k].has(String(n).split(" ").at(-1)));
/**
 * [what is done, the thing it is done to] where a sentence holds both and does not say which is kept, the one chosen first; else null.
 * "When was each truck last serviced" says the truck, and "every repair" says the repair: those are reasons, and nothing is asked.
 */
export function twoSubjects(t, noun, others = []) {
  const w = tokens(t).map(bare), deeds = [...new Set([...w.filter((x) => DEED.test(x) && !/^(?:anything|something|everything|nothing|morning|evening|during|being|going|doing|having|getting|keeping|tracking|losing|looking|running|working|trying|making|taking|using|waiting|missing|guessing|knowing|seeing|telling|asking|writing|calling|coming|sitting|holding|finding|forgetting|building|spring|string|king|ring|bearing|housing|casting|fitting|coupling|awning|railing|ceiling|scheduling|chasing|putting|showing|walking|figuring|handling|managing|quoting|bidding|lending|renting|loaning|borrowing)$/.test(x)), ...w.slice(1).map((x, i) => `${w[i]} ${x}`).filter((x) => /^(?:oil|tire|filter) changes?$|^tune ups?$/.test(x))])].map(one);
  const last = one(noun).split(" ").at(-1), isDeed = deeds.some((d) => d === one(noun) || d === last), isThing = THINGS.includes(sortOf(noun));
  const named = [...new Set([...others.filter(Boolean), ...w.map(one).filter((x) => THINGS.includes(sortOf(x)))])].filter((x) => x !== last && x !== one(noun) && THINGS.includes(sortOf(x)) && !deeds.includes(x) && !tokens(noun).includes(x));
  if (isDeed && named.length && !isThing && !new RegExp(`\\b(?:every|each|log)(?: of)?(?: the| our)? (?:\\w+ )?${last}`).test(t)) return [noun, named[0]];
  if (!isThing) return null;
  const deed = deeds.find((d) => !noun.includes(d)); if (!deed) return null;
  // the thing's own day for it says the thing is kept: last, next, due, how often
  const d = deed.split(" ").at(-1);
  if (new RegExp(`\\b(?:last|next|due|overdue|needs?|until|every (?:\\d+|other|few|day|week|month|quarter|year)|when)\\b[^,]{0,40}\\b${d}|\\b${d}\\w*\\b[^,]{0,25}\\b(?:due|last|next|schedule|coming up|every (?:day|week|month|quarter|year|\\d+))\\b`).test(t)) return null;
  return [noun, deed];
}
