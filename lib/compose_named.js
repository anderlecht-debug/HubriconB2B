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
  ["holder", /\bwho(?:'s| has| is)? ?(?:has|got|holds?|holding|took|borrowed|using|carrying|walked off with) (?:it|them|each|which|what|every|the|that|one|now|our)\b|\bwho(?:ever)? (?:has|holds|took|borrowed)(?= it| them|,|$)|\bwho'?s (?:holding|got)\b/g, ["holder", "who", "customer"]],
  ["customer", /\b(?:who(?:'s| is|'s it| it's| it is| they're| they are| each is| it was)? (?:it |they |it's |they're |each one is |it is )?for|for whom|who (?:asked|ordered|wants?|called|complained|bought|sent it in)|whose (?:it|order|job|they) ?(?:is|are|was)?|which customer|what customer|who we (?:told|sent|mailed|gave|loaned|lent))\b/g, ["customer", "holder", "who"]],
  ["supplier", /\b(?:who (?:we )?(?:bought|buy|ordered|got|get) (?:it|them) from|which (?:supplier|vendor)|(?:supplier|vendor) (?:it|they) came from)\b/g, ["supplier"]],
  ["who", new RegExp(`(?<!\\b${PEOPLE} )\\bwho(?:'s|'ll)?\\b(?! (?:cares|knows)\\b)|\\b(?:which|what) (?:guy|person|operator|welder|tech|technician|employee|driver|crew|team)\\b|\\bwhoever\\b`, "g"), ["who", "holder", "customer", "sign", "supplier", "lane"]],
  ["why", /\bwhy\b(?! (?:do|does|did|can't|is it so|are we|is this))|\b(?:the |a |what )reasons?\b|\bwhat (?:caused|went wrong|broke|the problem was|was wrong)\b/g, ["why", "what"]],
  ["where", /\bwhere(?:'s|'d)?\b(?! (?:it|they|each|things?|we)(?: one)? stands?\b)(?! (?:i|we) can\b)|\bwhich (?:shelf|bay|rack|bin|room|building|yard|site|shop)\b|\blocations?\b|\bwhereabouts\b/g, ["where", "place", "lane", "holder"]],
  ["hours", /\bhow long (?:it|they|each|we|i|the) (?:\w+ ){0,2}(?:takes?|took|spent|ran|runs?|worked)\b|\bhours (?:on|for|spent|worked|in|it)\b|\b(?:the |its |their |and |, )hours\b/g, ["hours", "long"]],
  ["long", /\b(?:for )?how long\b|\bhow many hours\b/g, ["long", "hours", "started", "out", "reported"]],
  ["qty", /\bhow (?:many|much)\b(?! hours)(?! (?:it|they|we|each) (?:cost|owe|pay|charge|is worth))|\bquantit(?:y|ies)\b/g, ["qty", "price", "bills", "hours", "long", "count"]],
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
  [/\b(?:what|which) (?!(?:it|they|we|he|she|day|date|time|one|job|order|customer|part|item|week|person|guy|supplier|vendor|stage|step|status)\b)([a-z]+)(?=,| and |$| it is| they are| it was| each)/, (m) => (STOP.has(m[1]) || DET.has(m[1]) || Object.values(CLASS).some((c) => c.has(one(m[1]))) ? null : [m[1], "text"])],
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
const TALKS = new Set(`stand stands standing sit sits sitting head memory hard easy pretty sure still ever already usually mostly kind sort bit couple dozen number numbers amount
 supposed able need needs want wants wish hope able allowed right okay fine quick quickly fast slow slowly really actually honestly basically constantly currently
 fight fights argue mad angry upset nuts crazy insane killing drives driving wasted waste wasting money dollars grand thousand hundred fortune costing hurts
 hires safety yes no half most few several bunch pile piles stack stacks heap drawer wall desk truck's glovebox email emails text texts excel google quickbooks
 look looks looking glance place places spot part parts piece pieces detail details info information data entry entries line lines item items name names record
 guys folks people everyone wife husband dad brother son boss manager office floor shop plant warehouse company business
 day days date dates time times hour hours minute minutes week weeks month months year years morning afternoon evening night tonight weekend spring summer fall winter
 mark marks marked marking off done doing do did does add adds added keep pull pulls pulled ask asks asked say says said tell tells told show shows shown
 open opens opened close closes closed set sets move moves moved moving work works working worked use uses used using made make makes making
 gets get got getting come comes came coming go goes went going gone ends end ended starting start started let lets
 thing things stuff something anything everything nothing each every one ones own whole entire`.split(/\s+/));
const bare = (w) => w.replace(/'s$|'$/, "").replace(/[^a-z0-9]/g, "");
/** Where they stop asking and say why: it needs nothing kept. */
const WHY_THEY_ASK = /^(?:so(?: that)?|because|since|before|otherwise|it'?s|i'?m|we'?re|i am|we are|nobody|no one|right now|today|currently|they|he|she|then|but|or else|which (?:is|means)|and (?:i|we|it|nobody|no one|then)|i (?:hate|always|never|end|have to|keep|can'?t|don'?t|find)|we (?:hate|always|never|end up|have to|keep|can'?t|don'?t|find|lose|lost|get|forget)|my (?:guys|people|wife|office|crew)|the (?:guys|crew|office)|somebody|someone|customers? (?:call|ask|get)|half the)\b/;
export function leftOver(t, spec, read = "") {
  const main = spec.kinds[0].def, have = new Set();
  const put = (s) => { for (const w of tokens(String(s ?? "").toLowerCase().replace(/[_/-]+/g, " "))) { const b = bare(w); have.add(b); have.add(one(b)); } };
  put(spec.one); put(spec.many); put(spec.name); put(read);
  for (const k of spec.kinds) { put(k.one); put(k.def.name); put(k.def.plural); }
  for (const p of Object.values(spec.has)) { put(p); put(main.properties[p]?.means); put(spec.labels?.[p]); }
  for (const [p, f] of Object.entries(main.properties)) { put(p); for (const c of f.choices ?? []) put(c); }
  // the words a part was read from are spoken for once it holds that part, and so is another word for the same sort of thing
  for (const [k, re] of Object.entries(FACETS)) if (READS[k]?.some((r) => spec.has[r]) || (k === "stop" && spec.sort === "STOP") || (k === "money" && spec.money)) for (const m of t.matchAll(new RegExp(re.source, "g"))) put(m[0]);
  for (const w of CLASS[spec.sort] ?? []) if (!new RegExp(`\\b(?:their|its|whose) (?:\\w+ )?${w}`).test(t)) put(w);
  for (const [k, ys] of [["passed", "pass"], ["held", "hold"], ["leaks", "leak"], ["fits", "fit"]]) if (Object.hasOwn(main.properties, k)) put(ys);
  for (const w of CLASS.PERSON) put(w);
  if (spec.has.holder) put("rental rentals rent rented loan loans loaner loaners");
  if (spec.has.customer) put("site sites place places house houses");
  if (spec.has.last || spec.has.next) put("report reports sheet sheets form forms");
  if (Object.hasOwn(main.properties, "ordered")) put("order");
  if (spec.has.price) put("quote quoted bid charge");
  if (spec.cannot?.some((x) => x.id === "sends")) put("warn remind reminder alert text email");
  const met = [...partsNamed(t).filter((d) => d.ok.some((r) => spec.has[r])), ...daysNamed(t)].map((d) => d.said);
  for (const s of spec.screens) put(s.name);
  for (const p of spec.places ?? []) put(p);
  const out = [];
  for (const part of t.replace(/\bbefore (?:it|they|the|we|i|he|she|anything|anybody|you)\b(?![^,]*\b(?:who|what|when|where|why|how)\b)[^,]*/g, " ").split(/,| and | plus | with | but | along with | as well as /)) {
    const c = part.trim();
    if (!c || (WHY_THEY_ASK.test(c) && !/\b(?:who|why|where|when|how|which|what)\b/.test(c))) continue;
    // "when the lease on each spot runs out": the part is there, and the rest of it says which
    if (met.some((s) => c.includes(s) || s.includes(c))) continue;
    const left = tokens(c.replace(new RegExp(`\\b(?:${spec.one.split(" ").at(-1)}|${spec.many.split(" ").at(-1)}) of [a-z]+`), " ")).map(bare).filter((w) => w.length > 2 && !/^\d/.test(w)).filter((w) => {
      const s = one(w);
      if (have.has(w) || have.has(s) || STOP.has(w) || DET.has(w) || LOOSE.has(w) || TALKS.has(w) || TALKS.has(s) || NOT_A_THING.has(w) || NOT_A_THING.has(s)) return false;
      // a word that only says what is done is the talk around it; one that ends like a thing is a thing
      return !/(?:ing|ed|ly|n't)$/.test(w) || Object.values(CLASS).some((x) => x.has(s));
    });
    if (left.length) out.push({ said: c, words: left });
  }
  return out;
}
