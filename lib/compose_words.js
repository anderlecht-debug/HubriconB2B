/**
 * What an owner's sentence says about a piece of software (docs/build/SOFTWARE.md): the things it is about, where each one runs or
 * stands, what is kept on each, the steps it goes through, and what somebody does with it. lib/compose.js puts the parts together from this.
 *
 *   heard(words)   { noun, class, by, place, facets, props, states, said, many } or { no: why }
 *        noun      the thing they keep, in the singular ("mold"), with the words that were read as it
 *        class     what sort of thing it is (WORK, TOOL, PAPER, ...): only what steps and days suit it, never what software it is
 *        place     what it runs on, sits in or goes by ("press"), or null
 *        facets    what is done with it: Set of schedule, money, stop, sign, lend, expire, service, due, who, customer, supplier, item, where, qty, why, day
 *        states    the steps they named themselves, in their order, or null
 *        props     what they named in a list of what to keep ("with the serial number, who has it and when it's back")
 *
 * Nothing here names a finished app. A noun nobody listed is read by where it stands in the sentence. Pure: no clock, no storage, no network, no AI.
 */
import { fold, spelled } from "./own_intents.js";
import { namedOnes, shapeOf, theirs } from "./compose_shapes.js";

const set = (s) => new Set(s.trim().split(/\s+/));
export const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

/** One of a thing: "dies" is a die, "boxes" a box, "molds" a mold. */
const ODD = { dies: "die", ties: "tie", leaves: "leaf", knives: "knife", shelves: "shelf", people: "person", men: "man", women: "woman", kegs: "keg", chassis: "chassis", axes: "axe", moulds: "mould", calves: "calf", geese: "goose", loaves: "loaf", halves: "half" };
const SAME = set("gas glass brass press bus chassis canvas process harness truss mess business class loss boss access address status series species equipment jigs tooling paperwork downtime scrap rework feedback maintenance overtime");
export function one(word) {
  const w = String(word), last = w.split(" ").at(-1), head = w.slice(0, w.length - last.length);
  if (ODD[last]) return head + ODD[last];
  if (last === "jigs") return `${head}jig`;
  if (SAME.has(last) || last.length < 4) return w;
  if (/ies$/.test(last)) return head + last.slice(0, -3) + "y";
  if (/(sses|xes|ches|shes|zzes)$/.test(last)) return head + last.slice(0, -2);
  if (/[^su]s$/.test(last)) return head + last.slice(0, -1);
  return w;
}
const MASS = /^(?:maintenance|equipment|training|paperwork|production|software|scrap|freight|mail|inventory|stock|overtime|vacation|waste|rework|insurance|lumber|steel|resin|fabric)$/;
export const several = (w) => { const last = String(w).split(" ").at(-1); if (MASS.test(last)) return w; const odd = Object.entries(ODD).find(([, s]) => s === last); return odd ? w.slice(0, w.length - last.length) + odd[0] : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : /(s|x|z|(?<!te)ch|sh)$/.test(w) ? `${w}es` : `${w}s`; };

/** Sorts of thing by the last word of what they are called. It decides which steps and days suit one that said none, and nothing else. */
export const CLASS = {
  WORK: set("job order run batch build project ticket workorder traveler task assignment lot production piece repair fabrication install installation setup changeover load work print cut pour firing weld melt brew roast bake casting"),
  QUOTE: set("quote quotation estimate bid rfq proposal tender"),
  LEAD: set("lead prospect inquiry enquiry"),
  ASK: set("request requisition suggestion"),
  DROP: set("delivery stop drop shipment dropoff pickup route"),
  STOP: set("downtime breakdown stoppage outage jam failure"),
  CLAIM: set("claim complaint return ncr defect issue problem rma warranty reject nonconformance incident accident injury mistake callback credit damage scrap rework spill"),
  SAMPLE: set("sample prototype proof swatch mockup trial"),
  PAPER: set("permit license licence certificate cert certification insurance contract registration lease policy agreement approval warrant card test-report msds sds w9 coi visa passport"),
  TOOL: set("mold mould die fixture gauge gage jig tool tooling pattern stencil plate blade template screen punch bit torch meter caliper wrench ratchet micrometer"),
  LENT: set("key keg pallet crate tote rack bin container cylinder drum ladder trailer pump laptop tablet radio uniform cage dolly cart reel"),
  MACHINE: set("press machine lathe mill oven kiln line saw printer router welder extruder molder grinder furnace mixer kettle boiler compressor brake laser truck van car vehicle forklift lift crane hoist tank dryer autoclave sewer loom generator robot booth bay table cell station chamber cooler freezer smoker vat fermenter bender shear equipment unit asset bench dock"),
  SPOT: set("yard hive field plot greenhouse barn bed pond site location room shelf slot space apiary orchard block building warehouse row house"),
  PERSON: set("employee operator worker driver welder crew apprentice trainee technician temp hire staff helper person candidate installer guy"),
  VISIT: set("visit inspection audit appointment meeting tour call service training check checkup cleaning calibration survey"),
  STOCKY: set("roll sheet bar coil remnant offcut slab spool bag barrel supply part ingredient chemical fabric"),
};
export const classOf = (noun) => { const last = String(noun).split(" ").at(-1); return Object.keys(CLASS).find((k) => CLASS[k].has(last)) ?? null; };
const known = (w) => classOf(one(w));
/** Words that are a thing after "our" and something done after a thing: "job runs", "forklift certs run out". */
/** Words that are done in most sentences and the middle of a name in some: a trade show lead, a drop cloth, a test cut. */
const MIDDLE = set("show sign time count test set print cut work check drop pick stop return cost sample hand");
const DOING = set("run runs return returns stop stops call calls check checks work works load loads cut cuts print prints pour pours repair repairs book books service services return pick picks count counts screen screens fixture build builds");

/** Things every map holds already. Said alone they are a list's, not a new thing to keep; with a step or a day of their own they are. */
export const SHARED = { customer: "customer", client: "customer", account: "customer", buyer: "customer", supplier: "supplier", vendor: "supplier", item: "item", product: "item", sku: "item", invoice: "invoice", payment: "payment", bill: "bill", order: "order", job: "job", quote: "quote", stock: "stock", inventory: "stock", price: "price" };

// ── words a thing's name never holds ──
export const DET = set("a an the my our your their his her its this that these those each every all any some no more most both which what whose another other many few several one two three four five six seven eight nine ten twelve dozen");
export const LOOSE = set("same open current new old active different various certain whole entire daily weekly monthly today's tomorrow's big little small custom outstanding upcoming recurring own individual single particular actual pending late incoming outgoing");
export const STOP = set(`and or but so if then than because since until while when where why how who whom which what that whether as at by for from in into of off on onto out over per through to under up upon with without about after before between during near against across along
  is are was were be been being am do does did done doing has have had having can could will would shall should may might must need needs needed want wants get gets got getting go goes going gone went come comes came coming
  make makes made making take takes took taken keep keeps kept keeping put puts see sees seen know knows known tell tells told show shows say says said find finds found lose loses lost losing miss misses missed missing forget forgets forgot forgotten
  run runs running ran track tracks tracked tracking write writes written wrote call calls called ask asks asked asking wait waits waiting sit sits sitting stay stays leave leaves left send sends sent bring brings brought give gives given sign signs signed use uses used using work works worked working
  stop stops stopped break breaks broke broken start starts started finish finishes finished end ends ended ship ships shipped expire expires expired renew renewed renewing check checks checked checking fix fixed book booked plan planned planning schedule scheduled scheduling move moves moved due late early ready behind overdue
  i we you he she it they me us him them my mine ours yours theirs myself someone somebody anyone anybody nobody everyone everybody nothing something anything everything there here now still just only not never always ever even also too again back away around already yet really actually basically usually sometimes often maybe please
  today tomorrow yesterday week weeks month months day days morning night year years time times monday tuesday wednesday thursday friday saturday sunday sheet spreadsheet excel whiteboard paper clipboard notebook binder calendar sticky stickies board app software system tracker tool? way place list lists log head phone text texts email emails
  i'm we're they're it's he's she's i've we've don't doesn't can't isn't aren't won't didn't haven't hasn't there's that's what's who's where's let let's like lot lots kind sort bunch couple thing things stuff everything's ok hey hi hubris build built much enough good bad better best right wrong first last next until though except instead else soon later long far less least dont cant im weve were theyre its whos whats wheres
  showing saying telling asking giving getting letting quoting somewhere
  figure remind reminds reminded reminding remember follow manage organize organise handle hand handing look looking looks happen happens happened spend spends cost costs costing pay pays paid charge earn earns track sold sell sells buy buys bought hold holds holding try trying hate means mean set sets setup? sign drop drops pick picks picked turn turns grab grabs count counts counting print prints feel think guess guessing hear hears heard believe chase chasing agree approve approved passes passed fail fails failed return returns? returned borrow borrows borrowed check-out assign assigned match matches change changes changed cleaned serviced inspected calibrated rebuilt sharpened`);
for (const w of ["tool?", "setup?", "returns?"]) STOP.delete(w);

/** A comma is a word of its own that no name holds. */
export const tokens = (t) => t.replace(/\s*[,:]/g, " ,").split(/\s+/).filter(Boolean);
/** The name that starts at i: what is before a word no name holds, its counting words dropped. { noun, many, from, to } or null. */
function nameAt(w, i, most = 3) {
  let j = i, many = null;
  while (j < w.length && (DET.has(w[j]) || LOOSE.has(w[j]) || /^\d+$/.test(w[j]) || w[j] === "of")) { const n = NUMBER[w[j]] ?? (/^\d+$/.test(w[j]) ? Number(w[j]) : null); if (n) many = n; j++; }
  const from = j, out = [];
  while (j < w.length && w[j] !== "," && !(out.length && (known(out.at(-1)) || SHARED[one(out.at(-1))]) && DOING.has(w[j])) && out.length < most && !DET.has(w[j]) && !/^\d+$/.test(w[j]) && !/'(?:s|d|ll|ve|re|m|t)$/.test(w[j]) && !w[j].includes("/") && (!STOP.has(w[j]) || (out.length && /^(?:sheet|call|tool|run|return|check|service|book|pick)s?$/.test(w[j]) && known(w[j]) && !known(out.at(-1))) || (out.length && MIDDLE.has(w[j]) && !known(out.at(-1)) && w[j + 1] && known(w[j + 1]) && !DOING.has(w[j + 1])) || (!out.length && STOP_NOUN(w, j)))) out.push(w[j++]);
  if (!out.length) return null;
  // "job runs on", "molds sitting": the name ends on its last word that names a sort of thing, where one does
  const k = out.findLastIndex((x) => known(x) || SHARED[one(x)]);
  // "credit limits,": a name that goes on to a plural and stops there is the whole of it
  const whole = k >= 0 && k === out.length - 2 && (j >= w.length || w[j] === ",") && /[^s]s$/.test(out.at(-1)) && !DOING.has(out.at(-1)) && !MIDDLE.has(one(out.at(-1)));
  const kept = k >= 0 && !whole ? out.slice(0, k + 1) : out;
  const noun = one(kept.join(" ")).replace(/^\w+(?:'s|s') (?=\w)/, "");
  return noun.length < 3 || /^(?:y|re|ve|ll|st|th|nd|rd|am|pm)$/.test(noun) ? null : { noun, plural: noun !== kept.join(" "), many, from, to: from + kept.length };
}
/** "runs", "returns", "stops", "calls" are things after "our" or "the", and something done after anything else. */
const STOP_NOUN = (w, j) => (w[j] === "signs" && j > 0 && DET.has(w[j - 1])) || /^(?:returns?|repairs?|runs?|calls?|checks?|jigs?|tools?|services?|books?|stops?|drops?|pickups?|picks?|changeovers?|setups?|builds?|works?|prints?|cuts?|counts?|sheets?)$/.test(w[j]) && Boolean(known(w[j])) && (j === 0 || DET.has(w[j - 1]) || LOOSE.has(w[j - 1]) || /^(?:track|log|schedule|of|for|manage|plan)$/.test(w[j - 1]));
const NUMBER = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, couple: 2 };

// ── what is done with it ──
const PLACE_WORD = [...CLASS.MACHINE, "crew", "driver", "welder", "operator", "technician", "installer", "team", "shift", "room", "field", "greenhouse", "building"].join("|");
const STAND = `(?:${PLACE_WORD})(?:e?s)?`;
export const FACETS = {
  schedule: new RegExp(`\\b(?:schedul\\w*|(?:which|what) (?:\\w+ )?(?:${PLACE_WORD})s? (?:each|every|it|they)(?: \\w+){0,4}? (?:is|are|goes|go) (?:in|on)|(?:that )?(?:goes?|going|went) (?:in|on|into|onto|through) (?:the|a|each|our|one of the) (?:\\w+ )?${STAND}|who(?:'s| is) \\w+ing (?:which|what) (?:\\w+ )?${STAND}|book(?:ed|ing)?\\b(?! ?keep)|what(?:'s| is)? (?:running|goes|going) (?:on|next|where|first)|(?:runs?|running|goes|going|go|scheduled|put|assigned|belongs?) (?:on|onto|to|in|into) (?:which|what|each|every) \\w+|(?:is|are|gets?) (?:on|in) (?:which|what|each)\\b|(?:which|what) (?:\\w+ )?(?:${PLACE_WORD})(?:e?s)? (?:runs?|does|gets?|takes?|is doing|it|they|to)|(?:plan|planning|load|loading|line up|lay out|map out) (?:out )?(?:the |our |my |each |what )?(?:\\w+ ){0,3}(?:week|day|floor|shop|month|${STAND})|across (?:the |our |my |all )?(?:\\w+ ){0,2}${STAND}|by (?:machine|press|line|crew|truck|oven|kiln|bay|booth) and (?:by )?day|what(?:'s| is) on (?:the |each |every )?(?:${PLACE_WORD})|who(?:'s| is) (?:on|working) (?:what|which)|double ?booked)\\b`),
  money: /\b(?:(?:made|make|makes|making|lose|loses|losing|lost|lose) (?:\w+ ){0,2}money|made (?:us )?(?:anything|a profit)|profit\w*|margins?|worth (?:it|doing)|job ?cost\w*|costs? (?:us )?(?:more )?(?:than|against|versus|vs)|(?:price|quoted|charged?|bid) (?:\w+ ){0,4}(?:against|versus|vs|and|minus|less|next to|beside) (?:\w+ ){0,6}(?:hours?|bills?|costs?|materials?|labor|spent)|(?:hours?|bills?|labor|materials?) (?:\w+ ){0,5}(?:against|versus|vs|next to|beside|and) (?:\w+ ){0,4}(?:price|quoted|charged?)|what (?:it|they|each|every|a|the) (?:\w+ ){0,2}(?:really |actually )?costs? (?:us|me)|(?:came|come) out (?:ahead|behind)|under ?water|made or lost)\b/,
  stop: new RegExp(`\\b(?:down ?time|break ?downs?|stoppages?|(?<!\\b(?:sales|orders?|prices?|costs?|margins?|profits?|revenue|business|volume|numbers) )(?:goes|go|went|going|is|are|was|were) down\\b|(?:${STAND}) (?:\\w+ ){0,3}(?:stops?|stopped|breaks?|broke|jams?|jammed|quits?|fails?|failed)|(?:stops?|stopped) (?:the |a |our )?(?:${STAND})|(?:${STAND}) (?:\\w+ ){0,2}(?:down|stops?)\\b)`),
  sign: /\b(?:sign(?:s|ed|ing)?(?: (?:for|off))?|signatures?|proof of delivery|who (?:got|received|took|accepted) (?:it|them|the)|initials?)\b/,
  lend: /\b(?:customers? (?:still )?(?:have|has|got) our|check(?:ed|s)?[ -]?(?:out|in and out)|borrow\w*|lend\w*|lent|loan\w*|who(?:'s| has| is)? ?(?:got|has) (?:\w+ ){1,3}|who has (?:it|them|what|which)|who took|(?:bring|brought|come|came|comes|coming|get|got|gets) (?:\w+ ){0,3}back|(?:hand|give)s? out|never (?:came|come|comes|get|got) (?:\w+ )?back|sign(?:ed|s)? out|out with|taken? (?:it |them )?home|walk(?:s|ed)? off)\b/,
  expire: /\b(?:expir\w*|renew\w*|run(?:s|ning)? out\b(?! of)|ran out\b(?! of)|laps\w+|good (?:until|through|till)|out of date|up for renewal|up to date)\b/,
  service: /\b(?:servic(?:e|ed|ing)\b|maintenance|maintain\w*|inspect\w*|calibrat\w*|clean(?:ed|ing|s)?\b|oil changes?|greas\w+|rebuil[dt]\w*|sharpen\w*|pm(?:s|'s)?\b|recalibrat\w*|treated|treatments?|checked on|tune ?ups?|re-?certif\w*)\b/,
  due: /\b(?:when (?:it|they|each|each one) (?:ships?|leaves?|goes out)|due|deadlines?|promised|ship(?:s|ped)? (?:date|by)|by when|when (?:\w+ ){0,5}(?:due|needed|needs? to (?:be|go|ship|leave)|ready|done|finish\w*|supposed to|wanted)|on time|late|behind|overdue|have to be (?:done|out)|need(?:s|ed)? by|follow(?:ed)? up|slip through)\b/,
  who: /\b(?:(?:our|my|the) (?:\w+ )?(?:guys|techs|technicians|crews?|men|people) (?:make|do|did|go|went|work)|who (?:has |have )?(?:follow\w*|finish\w*|told|called)|who we told|who(?:'s| is| was)? (?:doing|does|working|works|handling|handles|responsible|on it|assigned|owns|did|runs?|supposed|ran|looking|dealing|made|making|picked)|whose|assign\w*|(?:which|what) (?:guy|person|operator|welder|tech|technician|employee|driver)|by whom|whoever|who it's with|who worked)\b/,
  customer: /\b(?:customers?|clients?|buyers?|for whom|who(?:'s| is|'s it| it's| it is| they're| they are| each is| it was)? (?:it |they |it's |they're |each one is |it is )?for|who(?:se)? (?:order|job)s?|who (?:asked|wants|wanted|called|complained|bought|ordered)|accounts?)\b/,
  supplier: /\b(?:suppliers?|vendors?|sub ?contractors?|subs\b|plat(?:er|ers|ing shop)|heat treat\w*|outside (?:shop|process\w*|service)s?|who (?:we )?(?:bought|buy|ordered|got) (?:it|them) from|the mill|manufacturers?|freight|carriers?)\b/,
  item: /\b(?:(?:which|what) (?:parts?|items?|products?|skus?)|parts? (?:it|they|each) (?:makes?|runs?|goes?)|what (?:it|they|each(?: one)?) (?:makes?|runs?|fits?|cuts?|holds?|prints?)|(?:the|our|by|each) (?:part|item|product|sku)s?\b|part numbers?|item (?:it|they) (?:makes?|go))\b/,
  where: /\b(?:in (?:\d+|different|several|all our|two|three|four|five|six) (?:\w+ )?(?:yards|sites|locations|places|buildings|rooms|fields|shops|stores)|where(?:'s| is| are| it| they| the| our| each| every| a)|where'?d|locations?|which (?:shelf|bay|rack|site|bin|room|building|shop|yard)|can'?t find|can never find|hunting for|looking for|lost track)\b/,
  qty: /\b(?:how many|quantit\w+|qty|count of|pieces|units|number of (?!the))\b/,
  why: /\b(?:why|reasons?|what (?:happened|broke|went wrong|caused|was wrong|for|is wrong|they said|the problem|stopped)|cause|causes)\b/,
  long: /\b(?:how long|for how long|how many hours|hours? (?:lost|down)|time lost|how much time)\b/,
  hours: /\b(?:hours|labor|time (?:spent|on|sheets?)|timesheets?|man ?hours)\b/,
  notes: /\b(?:notes?|details|comments?|what (?:they|he|she|the customer) said|write down what)\b/,
  photo: /\b(?:photos?|pictures?|pics?|images?|video)\b/,
  day: /\b(?:by (?:the )?day|when\b|each day|every day|daily|today'?s?|the day'?s|this week|next week|by (?:the )?week|calendar|what day|which day|dates?)\b/,
  price: /\b(?:price|priced|charge[ds]?|what (?:we|i) (?:charged?|quoted|bid)|quoted|worth|how much (?:it|they|each|we) (?:is|was|are|were|came|comes|quoted))\b/,
  bills: /\b(?:bills?|materials?|parts (?:cost|bought)|what (?:we|i) (?:spent|bought|paid)|supplier costs?)\b/,
};

// ── the steps they name themselves ──
const STEP = "[a-z][a-z'-]*(?: (?!or\\b|and\\b|then\\b|to\\b)[a-z][a-z'-]*){0,3}";
const EDGE = new Set("a an the it it's is are they they're its was be been being just all each our my".split(" "));
const step = (s) => { const w = tokens(s).filter((x, i) => !(EDGE.has(x) && i === 0)); while (EDGE.has(w[0])) w.shift(); return cap(w.join(" ")); };
const NOT_A_STEP = /\b(?:when|what|who|why|how|where|which|we|you|i|day|week|month|customer|door|floor|person|shop|wall|end|start|finish|next|another|place|other|office|front|back)\b/;
/** Words that say how a thing stands: at least one is needed before a run of words is read as its steps. */
const STANDS = /\b(?:asked|requested|sent|won|lost|open|closed|done|finished|started|waiting|approved|rejected|denied|declined|passed|failed|in|out|up|down|good|bad|clean|dirty|full|empty|ready|shipped|delivered|received|picked|packed|cut|welded|painted|assembled|sewn|printed|cured|fired|glazed|quoted|ordered|paid|settled|fixed|broken|repaired|repair|running|idle|here|gone|sold|made|draft|new|used|quarantine|released|hold|scheduled|booked|plated|returned|scrapped|scrap|active|expired|current|filed|submitted|issued|stopped|parked|loaded|unloaded|inspected|tested|weaned|planted|harvested|bottled|racked|kegged|proofed|baked|staged|installed|measured|designed|designing|cutting|welding|painting|assembly|finishing|sewing|curing|packing|shipping|quoting|polishing|glazing|milling|sanding|inspection|testing|design|paint|weld|assemble|pack|ship|quote|rework|maintenance|storage|cancelled|canceled|refunded|replaced|accepted|answered|drying|aging|fermenting)\b/;
export function statesIn(t) {
  const tries = [
    /\b(?:stages?|status(?:es)?|states?|steps?|columns?)(?: (?:are|is|like|of|being|would be))?:? ((?:[a-z' -]+, ?)+(?:and |or |then )?[a-z' -]+)/,
    /\b(?:whether|if) (?:it'?s|it is|they'?re|they are|each is|each one is|one is|it has been|it got|it was|a \w+ is|the \w+ is|the \w+ are) ((?:[a-z' -]+, ?)*[a-z' -]+,? or [a-z' -]+)/,
    /\b(?:goes?|went|going|moves?|gets?|runs?) (?:from |through )?((?:[a-z' -]+, ?)+(?:and |then |and then |or )?[a-z' -]+)/,
    /\bfrom ((?:when |being )?[a-z' -]+? (?:to|through|until|till) [a-z' ,-]+)/,
    /[:(] ?((?:[a-z' -]+, ?){2,}(?:and |or |then )?[a-z' -]+)/,
    /\b((?:[a-z'-]+(?: [a-z'-]+)?, ?)+(?:and |or )[a-z'-]+(?: [a-z'-]+)?)/,
    /\b(?:is|are|was) ([a-z'-]+(?: [a-z'-]+)?,? or [a-z'-]+(?: [a-z'-]+)?)\b/,
    /\b(in or out|won or lost|open or closed|pass(?:ed)? or fail(?:ed)?|up or down|clean or dirty|approved or (?:rejected|denied|turned down|declined))\b/,
  ];
  for (const [i, re] of tries.entries()) {
    const m = re.exec(t);
    if (!m) continue;
    const cut = i === 3 ? m[1].replace(/,.*(?:so|and (?:i|we|who|when|what|which)).*$/, "") : m[1];
    const parts = cut.split(/,\s*(?:and then |and |or |then )?| or | and then | then | to | through | until | till |(?<=\w) and (?=\w)/).map((x) => x.replace(/^(?:when |being |to |they're |it's |it is |they are |being |still |just |already |and |or )+/, "").trim()).filter(Boolean);
    // the last one ends where the sentence goes on
    const good = parts.map((p) => p.replace(/ (?:so|with|for|because|but|on|at|by|in (?:the|a|our)|every|each|today|this|and)\b.*$/, "").trim());
    if (good.length < 2 || good.length > 8 || good.some((p) => !p || tokens(p).length > 4 || NOT_A_STEP.test(p))) continue;
    // what a thing "goes through" is its steps, whatever they are called
    if (((i === 2 && /\bthrough\b/.test(m[0])) || (i === 3 && !/,/.test(m[1]))) && good.length >= 3) return good.map(step).filter(Boolean);
    if (!good.some((p) => STANDS.test(p)) || (i >= 3 && good.filter((p) => STANDS.test(p)).length < Math.min(2, good.length))) continue;
    // "in, out" of a list of what to keep is not a step where most are things
    if (good.filter((p) => STANDS.test(p)).length * 2 < good.length && i > 0) continue;
    const out = good.map(step).filter((x, k, all) => x && all.findIndex((y) => fold(y) === fold(x)) === k);
    if (out.length >= 2) return out;
  }
  return null;
}

// ── what they named to keep on each ──
const LISTS = /\b(?:with|including|include|showing|shows?|see|need|needs|want|keep|write(?: down)?|has|have|know|and|plus|track|record|note|log|put in|enter)\b (?:down |in |the |a |its |their |each one's |each |every |also )*((?:[a-z0-9' #/-]+, ?)+(?:and |or )?[a-z0-9' #/-]+|(?:[a-z0-9' #/-]+) and [a-z0-9' #/-]+)/g;
export function listedIn(t) {
  const out = [];
  for (const m of t.matchAll(LISTS)) for (const p of m[1].split(/,\s*(?:and |or )?| and /)) {
    const x = p.replace(/^.*\b(?:with|including|showing|plus)\b (?=\S)/, "").replace(/^(?:also |the |a |an |its |their |our |my |each |whether |and |any )+/, "").trim();
    if (x && tokens(x).length <= 6 && !out.includes(x)) out.push(x);
  }
  return out;
}

// ── the thing itself ──
const ASKS = [
  [/\b(?:keep(?:ing)? track of|track(?:ing)?|log(?:ging)?|write(?: down| up)?|enter|manage|managing|organi[sz]e|follow|record(?:ing)?|schedul(?:e|ing)|book(?:ing)?|plan(?:ning)?(?: out)?|stay on top of|keep up with|on top of|handle|handling|lose track of|lost track of|losing track of|watch(?:ing)?|monitor|a list of|list of|remember|forget(?:ting)? about) /g, 6],
  [/\b(?:tracker|board|log|schedule|calendar|sheet|app|software|system|screen|list|something|a way|spreadsheet|notebook|whiteboard|binder|place|tool) (?:for|of|to track|to keep track of|to log|to schedule|to manage|to see|that tracks|that shows|where) /g, 5],
  [/\b(?:which|what|whose) /g, 4],
  [/\b(?:where|when|how long|how many|who has|who's got|who took|if|whether|because|since|once|every time|whenever|anytime) (?:is |are |the |our |my |a |each |every |all |of )*/g, 3],
  [/\b(?:we|i) (?:have|have got|got|run|make|do|get|take|lend|lend out|loan|loan out|quote|bid|hand out|give out|check out|send|send out|lose|rent|rent out|keep|own|use|need|want|see|do) /g, 3],
  [/\b(?:our|my|the|each|every|all) /g, 2],
  [/\b(?:a|an|per|one) /g, 1],
  [/^/g, 5],
];
const TRACKED = /^([a-z][a-z' -]*?) (?:tracker|tracking|board|log|schedule|scheduling|calendar|software|app|system|list|sheet|register|book)\b/;
/** Words that end a request without naming the thing: "a way to see", "something better". */
export const NOT_A_THING = set("nightmare headache pain disaster chaos joke hassle struggle circus zoo guessing guess gamble whiteboard clipboard one ones bar bars oil way something thing stuff place idea clue mess trouble problem better easier simple quick single mind eye handle picture view look status update answer question hand people guys guy team shop floor office wall business company work money time hours price prices cost costs profit margin everybody customer client vendor supplier paper line? front end part parts reason whole week deadline person name number date note material bill bills labor customers signature truth fact point nobody spreadsheet whiteboard shelf building world foreman boss manager owner wife husband son daughter dad crew lead kid shift rest teeth weekend");
NOT_A_THING.delete("line?");

/** The asking, before what is asked for: "I need something to keep track of", "a board for", "I'm always losing track of". */
const ASKING = new RegExp("^(?:(?:i|we|i'm|we're|i'd|we'd|please|can you|could you|help me|just|always|really|would|like|love|need|needs|want|have|got|got to|to|a|an|some|the|our|my|one|good|better|simple|easy|way|place|spot|something|somewhere|thing|tool|app|software|system|program|board|sheet|log|list|tracker|schedule|calendar|screen|page|form|for|of|that|which|where|build|make|give|me|us|keep|keeping|track|tracks|tracking|losing|lose|lost|follow|following|manage|managing|watch|see|show|shows|showing|record|write|down|up|with|on|top|and|know|organize|remember|every|each|all|what|when|be|able|put|the night guy|the guys|the crew|it|so|can|i can|we can) )+");
export function nounsIn(text) {
  const t = tokens(text).join(" "), w = tokens(t), at = [], starts = []; let i = 0;
  for (const x of w) { starts.push(i); i += x.length + 1; }
  const wordAt = (c) => starts.findIndex((s) => s >= c);
  for (const [re, score] of ASKS) for (const m of t.matchAll(re)) { const k = wordAt(m.index + m[0].length); if (k < 0) continue; const n = nameAt(w, k); if (n && n.from - k <= 4) at.push({ ...n, score }); }
  const m = TRACKED.exec(t.replace(/^(?:i|we) (?:need|want|would like|'d like) (?:a |an |some |our own )?|^(?:a|an|build me a|make me a|our|give me a) /, "")); 
  if (m) { const n = nameAt(tokens(m[1]), 0); if (n) at.push({ ...n, from: w.indexOf(n.noun.split(" ")[0]), score: 6 }); }
  // what they name first, once the asking is over, is what they mean: a thing named later is part of what is said about it
  const lead = t.replace(ASKING, ""), off = tokens(t).length - tokens(lead).length, first = nameAt(w, off, 3);
  if (first && first.from - off <= 3 && !["PERSON", "SPOT"].includes(classOf(first.noun)) && !SHARED[first.noun]) at.push({ ...first, score: 8 });
  const seen = new Map();
  for (const n0 of at) {
    // "lending tools" is about the tools: what is done is not the thing it is done to, and a bare doing word names nothing
    const doing = /^(?:lend|loan|rent|borrow|hand|maintain|repair|fix|clean|track|manag|schedul|sharpen|calibrat|servic)ing (.+)$/.exec(n0.noun)?.[1], n = doing && classOf(doing) ? { ...n0, noun: doing } : n0;
    if (/^(?:lend|lending|loan out|loaning|renting|rent|borrow|borrowing|maintain|maintaining|fixing|tracking|managing)$/.test(n.noun)) continue;
    const last = n.noun.split(" ").at(-1);
    if (NOT_A_THING.has(n.noun) || (NOT_A_THING.has(last) && !known(last)) || (NOT_A_THING.has(last) && n.noun === last)) continue;
    const c = classOf(n.noun), full = { ...n, class: c, score: n.score + (c ? 3 : 0) + (n.plural ? 1 : 0) - (SHARED[n.noun] && !["job", "quote", "order"].includes(n.noun) ? 3 : 0) - (n.from > 14 ? 1 : 0) };
    const had = seen.get(n.noun);
    if (!had || had.score < full.score) seen.set(n.noun, { ...full, times: (had?.times ?? 0) + 1 }); else had.times++;
  }
  return [...seen.values()].sort((a, b) => b.score - a.score || a.from - b.from);
}

/** What the work runs on or goes to: "on which press", "across our three presses", "each truck". */
function placeIn(t, but) {
  const P = `((?:[a-z]+ ){0,2}(?:${PLACE_WORD})(?:e?s)?)`;
  for (const re of [new RegExp(`\\b(?:on|onto|to|in|into|at|by) (?:which|what|each|every) (?:of (?:our|the|my) )?(?:\\d+ |two |three |four |five |six )?${P}\\b`), new RegExp(`\\b(?:across|between|over|among) (?:the |our |my |all |all the |all our )?(?:(\\w+) )?${P}\\b`), new RegExp(`\\b(?:which|what|each|every) ${P}\\b`), new RegExp(`\\bby ${P}\\b`), new RegExp(`\\b(?:our|the|my|a|two|three|four|five|six|seven|eight|\\d+) ${P}\\b`), new RegExp(`\\b${P}\\b`)]) {
    const m = re.exec(t);
    if (!m) continue;
    const words = tokens(m.at(-1)).filter((x) => !STOP.has(x) && !DET.has(x) && !LOOSE.has(x) && !NUMBER[x] && !/^\d/.test(x)), noun = one(words.join(" ") || tokens(m.at(-1)).at(-1));
    if (noun === but || !noun || !classOf(noun)) continue;
    const c = new RegExp(`\\b(\\d+|${Object.keys(NUMBER).join("|")}) (?:\\w+ )?${m.at(-1)}\\b`).exec(t);
    return { noun, many: c ? NUMBER[c[1]] ?? Number(c[1]) : null };
  }
  return null;
}

// ── what we don't do, or what is a list and not software ──
const NOT_OURS = [
  [/\b(?:customers?|clients?|buyers?|they)\b.{0,30}\b(?:order|buy|check ?out|pay|log in|sign in) (?:online|themselves|on their own|from (?:a|the|our) (?:page|site|website|app)|on (?:a|the|our) (?:page|site|website|app))\b|\b(?:online|web) (?:store|shop|ordering)\b|\b(?:customer|client) portal\b|\bwebsite\b/, "taking orders from your customers"],
  [/\b(?:payroll|pay ?checks?|run taxes|sales tax|tax return)\b/, "payroll or taxes"],
  [/\b(?:automatically|auto|by itself|on its own)\b.{0,40}\b(?:e-?mails?|texts?|sends?|messages?|calls?)\b|\b(?:e-?mails?|texts?|sends?|chas\w*)\b.{0,60}\b(?:automatically|by itself|on its own)\b/, "sending anything by itself"],
  [/\b(?:into|in|to|updat(?:e|es|ing)|sync\w*(?: with)?) (?:quickbooks|xero|sage|netsuite|our (?:books|accounting)|the (?:books|accounting))\b/, "writing into your accounting"],
];
/** A sentence about how their own shared things stand is a list, a figure or a question, however long it is. */
/** They want us to do the writing to people: said first in the sentence, it is the whole ask. */
const SENDS = /^(?:please |can (?:you|it) |i (?:want|need|would like) (?:you |it |something |software )?to |automatically |just )*(?:text|e-?mail|message|notify|remind|let) (?:every |each |all |the |our |my )*(?:customers?|clients?|people|them)\b/;
/** A question their files answer: which of what they have does best, or how the whole business is doing. Nothing new is kept for it. */
const ASKS_FILES = /^minimum orders?\b|^(?:which|what) (?:of )?(?:my |our |the )?(?:items?|products?|skus?)\b|\b(?:more|most|least|less) profitable\b|^(?:which|what) .{0,40}\bmakes? (?:me |us )?the most\b|^(?:our |my |the )?(?:sales|orders|revenue|prices?|costs?|profits?|margins?|business|volume)\b.{0,20}\b(?:is|are|was|went|gone|going|keeps?|has been) (?:way |really )?(?:down|up|shrinking|falling|dropping|slipping)\b|\bmargins? (?:is|are|keeps?) \w+ing\b|\bprofit (?:after|by|per|for|last|this)\b/;
/** Typing the same thing from one place into another is reading their paper in, which has its own answer (lib/takes.js planFor), and nothing new to keep. */
const TYPED = /\b(?:re-?typ\w*|typ(?:e|es|ed|ing) (?:it|them|everything|every \w+|the \w+|all \w+)?(?: \w+){0,3} ?(?:in|into|again|over|twice)|key(?:s|ed|ing)? (?:it|them|\w+) in(?:to)?|data entry|by hand into)\b/;
/** What each might be, for a sentence that didn't say: the names in it that could be a thing, the likeliest first. */
export function mightBe(words) {
  const t = theirs(fold2(spelled(words)), (w) => one(w) !== w && Boolean(known(w)));
  if (NOT_OURS.some(([re]) => re.test(t)) || /^(?:please )?stop \w+ing (?:me|us)\b/.test(t) || SENDS.test(t) || TYPED.test(t)) return null;
  // a question their files answer is a list's or a figure's, and no software of any kind
  if (!SOFTWARE_CUE.test(t) && ((ASKS_FILES.test(t) && !/\bjobs?\b|\border and\b/.test(t)) || (LIST_ASK.test(t) && !statesIn(t)))) return null;
  const all = nounsIn(t).filter((n) => !tokens(n.noun).some((x) => STOP.has(x)));
  // a word we know for a thing is a thing wherever it stands: "a customer's contract"
  for (const w of tokens(t)) { const n = one(w), c = classOf(n); if (c && !STOP.has(w) && !SHARED[n] && !all.some((x) => x.noun.endsWith(n))) all.push({ noun: n, class: c }); }
  // no word in it we know, and nothing asked: it is said another way, not guessed at
  if (!all.some((n) => n.class) && !SOFTWARE_CUE.test(t) && !/\b(?:(?:need|want|like|have) to|check|mark|see|list|keep|who|when|where|which|what|how (?:many|long|much)|each|every)\b/.test(t)) return null;
  return [...all.filter((n) => n.class && !["PERSON", "SPOT"].includes(n.class)), ...all.filter((n) => !n.class), ...all.filter((n) => ["PERSON", "SPOT"].includes(n.class))].map((n) => n.noun).slice(0, 4);
}
const LIST_ASK = /\b(?:(?:which|what|who|show me|list) (?:of )?(?:my |our |the )?(?:customers?|accounts?|items?|products?|suppliers?|vendors?|invoices?|bills?|skus?|buyers?)|who (?:owes|hasn'?t|has not|stopped|bought|is behind|pays?|still owes)|haven'?t (?:ordered|bought|paid)|(?:past due|overdue|unpaid|open) (?:invoices?|bills?|balances?)|how much (?:did|do|does|have|has|are|is) (?:we|i|they|each|a|my|our)|what (?:to|should (?:we|i)) (?:order|reorder|buy|charge)|run(?:ning)? (?:low|out) (?:of|on)|reorder|best sellers?|top \w+ (?:customers?|items?)|sales (?:by|per|for|last|this)|price (?:changes?|increases?|went up)|went up in price|prices? (?:we|they)|slow (?:movers?|moving)|dead stock|margin (?:on|by|per) (?:each |every )?(?:item|product|customer|sku)s?)\b/;
const SOFTWARE_CUE = /\b(?:track\w*|waiting (?:on|for) (?:some(?:body|one)|a|the|us)|(?:^|need to |want to )keep (?:the|our|my|a|all)|follow|somewhere (?:to|for|where)|never know|no idea|keep(?:ing)? (?:track|up|on top)|on top of|schedul\w*|book\w*|whiteboard|clipboard|spreadsheet|excel|google sheet|notebook|binder|sticky|stickies|post-?its?|on paper|paper (?:slips?|tickets?|forms?|log|tags?|travelers?)|in (?:my|his|her|somebody's|someone's|everyone's) head|group text|by text|walk (?:the floor|around|out)|board|app\b|software|system|tracker|log(?:ged|s|ging)?|record|place (?:to|for|where)|way to|form\b|sign(?:ed|s|ature)?|checked out|check out|borrow\w*|lend|loan\w*|falls? through|slip through|nobody (?:knows|writes|remembers|checks|told|tells)|no ?one (?:knows|writes|remembers|told)|lose track|lost track|forget|forgets|forgot|which \w+(?: \w+)? (?:runs?|goes|is|are) (?:on|in|at|to|where) (?:which|what)|where (?:every|each|all|a|the|our|my) \w+|who has|who's got|manage|organi[sz]e|calendar|stay on top|what stage|how far along|status of|from \w+ to \w+)\b/;

const DOES = { installing: "install", building: "build", making: "job", running: "job", working: "job", cutting: "job", printing: "print job", welding: "job", painting: "job", delivering: "delivery", baking: "batch", brewing: "batch", mixing: "batch", doing: "job" };
const DONE_AS = new RegExp(`\\b(?:what|which) (?:each|every|our|the|which) (?:\\w+ )?(?:${PLACE_WORD}|person|guy)s? (?:is|are|should be|will be) (${Object.keys(DOES).join("|")})\\b`);

/** as: what they said each one is, when we asked. It is kept whatever the sentence looked like. */
export function heard(words, { as = null } = {}) {
  const said = spelled(words), t = theirs(fold2(said), (w) => one(w) !== w && Boolean(known(w)));
  for (const [re, what] of NOT_OURS) if (re.test(t)) return { no: what };
  if (/^(?:please )?stop \w+ing (?:me|us)\b/.test(t)) return { no: null };
  if (SENDS.test(t)) return { no: "sending anything by itself" };
  const facets = new Set(Object.keys(FACETS).filter((k) => FACETS[k].test(t)));
  // work that came back is done over, not lent
  if (/\bwhy (?:it|they|each|that one) (?:came|comes|come) back\b/.test(t) && !/\b(?:lend|lent|loan|borrow|check(?:ed)? out)/.test(t)) facets.delete("lend");
  const all = nounsIn(t), cue = SOFTWARE_CUE.test(t) || (all[0]?.class === "QUOTE" && /\b(?:heard|hear|answer\w*|w[io]n|los[et]|sent|out|open|pending|waiting|call(?:ed)? back|went (?:quiet|cold)|said (?:yes|no))\b/.test(t));
  const doing = ["schedule", "stop", "sign", "lend", "expire", "service", "money"].filter((k) => facets.has(k));
  const told = as ? one(fold2(spelled(as)).replace(/^(?:a|an|the|our|my|each|every) /, "").trim()) : null;
  if (told) return { noun: told, class: classOf(told), made: false, many: null, place: null, facets, states: statesIn(t), dated: datesIn(t), listed: listedIn(t), cue: true, shared: null, score: 8, others: [], t };
  if (ASKS_FILES.test(t) && !/\btrack|\blog\b|\bjobs?\b/.test(t)) return { no: null };
  if (LIST_ASK.test(t) && !cue && !doing.length) return { no: null };
  let main = all[0] ?? null, place = null;
  const named = (x, cls = null, more = {}) => { const noun = one(x); return { noun, class: cls ?? classOf(noun), score: 7, ...more }; };
  const states = statesIn(t);
  // "who's driving which truck": the turn is what is kept, on the truck, with who has it
  const turn = new RegExp(`\\bwho(?:'s| is| will be|'ll be) (\\w+ing) (?:which|what) (?:\\w+ )?(${PLACE_WORD})(?:e?s)?\\b`).exec(t);
  if (turn) { facets.add("schedule").add("who"); return { noun: turn[1] === "driving" ? "run" : "shift", class: "WORK", made: true, many: null, place: { noun: one(turn[2]), many: null }, facets, states, dated: [], listed: listedIn(t), cue, shared: null, score: 8, others: [], t }; }
  const shape = shapeOf(t, words, { classOf, one, DET, STOP });
  if (shape) {
    for (const f of shape.drop ?? []) facets.delete(f);
    for (const f of shape.facets ?? []) facets.add(f);
    if (shape.noCustomer) facets.delete("customer");
    const cls = shape.cls || !classOf(shape.noun) ? shape.class : shape.class ?? classOf(shape.noun);
    return { noun: shape.noun, class: cls ?? null, made: Boolean(shape.made), many: null, place: shape.place ?? null, facets, states: states ?? shape.states ?? null, dated: datesIn(t), listed: shape.listed ?? listedIn(t), extra: shape.extra ?? [], cue: true, shared: null, score: 8, others: [], read: shape.read, next: shape.next ?? false, noCustomer: shape.noCustomer ?? false, person: shape.person ?? false, t };
  }
  // "nobody knows what job is next": a line of work is asked for, on whatever it runs on
  const upNext = /\b(?:what|which)(?:'s| is| comes| goes| runs| (?:job|order|part|run|batch|load|ticket)s? (?:is|are|comes?|goes|go|runs?|to run|to do)) (?:up )?next\b/.test(t);
  if (upNext) { facets.add("schedule"); if (!doing.includes("schedule")) doing.push("schedule"); }
  // "who's trained on what machine": the training is what is kept, on the machine, with whose it is
  const able = new RegExp(`\\bwho(?:'s| is|'s been| has been| can|'s allowed to| is allowed to) (?:all )?(trained|certified|licensed|qualified|cleared|checked out|run|running|operate|use) (?:on |for |to (?:run|use|drive|operate) )?(?:which|what|each|every) (?:\\w+ )?(${PLACE_WORD})(?:e?s)?\\b`).exec(t);
  if (able) { facets.add("who"); return { noun: "training", class: "WORK", made: true, many: null, place: { noun: one(able[2]), many: null }, facets, states, dated: [], listed: listedIn(t), cue: true, shared: null, score: 8, others: [], t }; }
  // work is placed on something: a machine, a truck, a crew. It is not the thing kept, it is where the thing goes
  if (facets.has("schedule") || facets.has("stop")) {
    const other = all.filter((n) => !["MACHINE", "PERSON", "SPOT"].includes(n.class));
    place = placeIn(t, null) ?? (upNext ? { noun: "machine", many: null } : null);
    if (facets.has("stop") && !facets.has("schedule")) main = { noun: "stop", class: "STOP", score: 9, made: true };
    else if (place && (!main || ["MACHINE", "PERSON", "SPOT"].includes(main.class) || main.noun === place.noun)) main = other[0] ?? { noun: "job", class: "WORK", score: 5, made: true };
    // "on which head": whatever the word is, it is what the work goes on; "which car is in": whatever is in it is what is kept
    const on = /\b(?:on|onto|in|into|at|to) (?:which|what) ([a-z]+)\b/.exec(t)?.[1], into = /\b(?:which|what) ((?:[a-z]+ )?[a-z]+) (?:is|are|goes|gets|runs?|sits?) (?:in|on|into|onto|at)\b/.exec(t)?.[1];
    if (!place && on && !/^(?:day|days|date|week|month|time|hour|one|order|customer|client|item|part|job|way|person|guy)s?$/.test(on) && !DET.has(on) && one(on) !== main?.noun) place = { noun: one(on), many: null };
    if (into && !facets.has("stop") && !tokens(into).some((x) => STOP.has(x) || DET.has(x))) {
      const inside = named(into), box = all.find((n) => n.noun !== inside.noun && ["MACHINE", "SPOT", "PERSON"].includes(n.class));
      if (box && (!place || place.noun === inside.noun)) place = { noun: box.noun, many: box.many ?? null };
      if (place && place.noun !== inside.noun && (main?.made || !main || main.noun === place.noun)) main = inside;
    }
    if (place && main && place.noun === main.noun) place = null;
  }
  // "on the Haas and the Mazak": what it goes on, by the names they call them
  const names = facets.has("schedule") || /\b(?:week|today|tonight|tomorrow|next|\w+day)\b/.test(t) ? namedOnes(words) : null;
  if (names && (!place || place.noun === "machine")) {
    facets.add("schedule"); if (!doing.includes("schedule")) doing.push("schedule");
    place = { noun: "machine", many: names.length, names };
    const low = names.join(" ").toLowerCase().split(/\s+/).map(one);
    if (!main || tokens(main.noun).some((x) => low.includes(one(x))) || ["MACHINE", "SPOT"].includes(main.class)) main = all.find((n) => !["MACHINE", "PERSON", "SPOT"].includes(n.class) && !tokens(n.noun).some((x) => low.includes(one(x)))) ?? { noun: "job", class: "WORK", score: 5, made: true };
  }
  if (facets.has("sign") && !facets.has("schedule") && /\b(?:deliver\w*|driver\w*|drop(?:ped|s)?|truck\w*|stops?|proof of delivery|packing slips?|unload\w*)\b/.test(t) && !(main && ["DROP", "PAPER"].includes(main.class))) main = { noun: "delivery", class: "DROP", score: 9, made: true };
  if (facets.has("money") && (!main || !["WORK", "DROP", "VISIT", "SAMPLE"].includes(main.class))) { const w = all.find((n) => n.class === "WORK"); if (w) main = w; }
  // "what each crew is installing": what is done says what is kept
  if ((!main || main.class === "PERSON") && DONE_AS.test(t)) { const v = DONE_AS.exec(t)[1]; main = { noun: DOES[v], class: "WORK", score: 6, made: true }; place ??= placeIn(t, null); facets.add("schedule"); doing.push("schedule"); }
  // "the maintenance on the trucks": the truck is what is kept, and the work is what it is due
  const upkeep = /\b(?:maintenance|servicing|upkeep|oil changes?|tune ?ups?) (?:on|for|of) (?:the|our|my|all|every|each)(?: of)?(?: our| the)? ([a-z]+(?: [a-z]+)?)\b/.exec(t)?.[1], kept = upkeep && [upkeep, upkeep.split(" ")[0]].find((x) => classOf(one(x)));
  if (kept) { main = named(kept); facets.add("service"); if (!doing.includes("service")) doing.push("service"); }
  if (main && /^(?:estimating|quoting|bidding|pricing)$/.test(main.noun)) main = { ...main, noun: "quote", class: "QUOTE" };
  if (main && MASS.test(main.noun) && /^production$/.test(main.noun)) main = { ...main, noun: "job", class: "WORK" };
  // "what training each new hire has finished": what each has is kept, and whose it is
  const each = main?.class === "PERSON" ? /\b(?:what|which) ([a-z]+(?: [a-z]+)?) (?:each|every|they|he|she|everyone)(?: \w+){0,3}? (?:has|have|finished|did|done|passed|holds?|needs?)\b/.exec(t)?.[1] : null;
  if (each && !tokens(each).some((x) => DET.has(x))) { main = named(each, classOf(each) === "PAPER" ? "PAPER" : "WORK"); facets.add("who"); }
  // "inspections for each forklift": the forklift is what is kept, and the inspection is what it is due
  const forEach = main?.class === "VISIT" && facets.has("service") ? /\b(?:for|of|on) (?:each|every|all|our|the)(?: of)?(?: our| the)? ([a-z]+(?: [a-z]+)?)\b/.exec(t)?.[1] : null;
  if (forEach) { const k = [forEach, forEach.split(" ")[0]].find((x) => ["MACHINE", "TOOL", "LENT", "SPOT"].includes(classOf(one(x)))); if (k) main = named(k); }
  // "dumpster rentals": the dumpster is what is kept, and it is with a customer
  const rented = main && /^(.+) (?:rental|loaner|loan|lease)$/.exec(main.noun)?.[1];
  if (rented) { main = named(rented, "LENT"); facets.add("lend").add("customer"); doing.push("lend"); }
  // "what's getting finished today": the work itself, with no name of its own
  // steps named with nothing named to go through them: it is the work
  if (!main && states?.length >= 3) main = named("job", "WORK", { made: true });
  if (!main && (facets.has("money") || (cue && /\bwhat(?:'s| is| are we| we're| we are| they're)? (?:getting |being |supposed to be )?(?:finished|made|built|running|going out|shipping|done|due)\b/.test(t)))) { main = named("job", "WORK", { made: true }); facets.add("due"); }
  // somebody doing something is not the thing kept: what they do it to is
  if (main?.class === "PERSON" && !facets.has("expire") && !each && !new RegExp(`\\b(?:list|track|log|manage)\\b(?: \\w+){0,3} ${main.noun}`).test(t)) { const what = all.find((n) => n.class && !["PERSON", "SPOT", "MACHINE"].includes(n.class)); if (what) main = what; else if (all.length > 1) main = { ...main, score: 3 }; }
  if (main?.class === "CLAIM") place ??= new RegExp(`\\bby (?:${PLACE_WORD})\\b`).test(t) ? placeIn(t, main.noun) : null;
  if (!main) return { no: null };
  // whose a thing that came in is: the customer's
  if (["WORK", "CLAIM"].includes(main.class) && /\bwhose (?:it|they|is|are)\b/.test(t)) { facets.add("customer"); facets.delete("who"); }
  // "we loan kegs to bars": whoever a thing is lent to outside the shop is a customer
  if (facets.has("lend") && /\b(?:loan|lend|rent|lent|loaned|rented)(?: out)? (?:our |the |out )?(?:\w+ ){1,2}to (?!(?:our|the|my) (?:guys|crew|drivers?|techs|people|men)|employees|people|each other|me|us|him|her)[a-z]/.test(t)) facets.add("customer");
  const dated = datesIn(t);
  const shared = SHARED[main.noun.split(" ").at(-1)] ?? null, plain = SHARED[main.noun] ?? null;
  // software about a thing every map holds needs something kept on it no file says
  if (plain && !["job", "quote", "order"].includes(plain) && !states && !doing.filter((k) => k !== "money").length) return { no: null };
  if (!cue && !doing.length && !states && !dated.length && !facets.has("where") && !facets.has("due") && ((plain && !(plain === "job" && (facets.has("who") || facets.has("sign") || /\bthe (?:day|date)\b/.test(t)))) || (!main.class && !shared) || (facets.size < 1 && listedIn(t).length < 2 && !["ASK", "LEAD", "CLAIM", "SAMPLE", "PAPER", "LENT", "TOOL"].includes(main.class)))) return { no: null };
  if (LIST_ASK.test(t) && !place?.names && shared && !states && !/\btrack|board|whiteboard|schedul|sign/.test(t)) return { no: null };
  return { noun: main.noun, class: main.class ?? classOf(main.noun), made: Boolean(main.made), many: main.many ?? null, place, facets, states, dated, listed: listedIn(t), cue, shared, score: main.score, others: all.filter((n) => n.noun !== main.noun && n.noun !== place?.noun).slice(0, 4).map((n) => n.noun), t };
}
/** The days they name by what happens on them: "when it was poured", "when each was last fed", "last used". past: it has happened by then. */
const OTHERWISE = /^(?:due|done|finished|completed|sent|delivered|signed|promised|returned|expired|needed|shipped|picked|asked|supposed|scheduled|called|worked|agreed|ordered|told|liked|passed|failed|fixed|looked|happened|started|stopped)$/;
export function datesIn(t) {
  const out = [], put = (did, past) => { if (did && !OTHERWISE.test(did) && !out.some((d) => d.did === did)) out.push({ did, past }); };
  for (const m of t.matchAll(/\blast (\w{2,}ed|fed|seen|cut|sold|built|worn)\b/g)) put(m[1], true);
  for (const m of t.matchAll(/\bwhen (?:each one|each|it|they|we|i|he|she|the \w+)?((?:'s|'re)|(?: (?:is|are|was|were|will be|has been|gets?|got))?)(?: last)? (\w{2,}ed|fed|cut|sold|built)\b/g)) put(m[2], /was|were|got|been/.test(m[1]) || !m[1]);
  return out;
}
/** As the owner wrote it, in small letters, its commas and full stops kept: a list of steps is told by them. */
export const fold2 = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[‘’`]/g, "'").replace(/[.!?;\n]+/g, " , ").replace(/[^a-z0-9'/,:#%$ -]+/g, " ").replace(/\s+,/g, ",").replace(/,(?=\S)/g, ", ").replace(/\s+/g, " ").replace(/^[, ]+|[, ]+$/g, "");

const WD = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
/** The days work runs, where the words say: "we run Saturdays too", "Monday to Saturday", "seven days", "not on Fridays". null where they don't. */
export function runDaysIn(text, now = [1, 2, 3, 4, 5]) {
  const t = String(text).toLowerCase(), D = "(sun|mon|tue|wed|thu|fri|sat)[a-z]*", span = new RegExp(`\\b${D} (?:to|through|thru|-) ${D}\\b`).exec(t);
  if (span) { const out = []; for (let i = WD.indexOf(span[1]); ; i = (i + 1) % 7) { out.push(i); if (i === WD.indexOf(span[2])) break; } return out.sort(); }
  if (/\b(?:seven|7) days a week\b|\bevery day of the week\b/.test(t)) return [0, 1, 2, 3, 4, 5, 6];
  const m = /\b(don't |do not |never |stop |no longer |not )?(?:run|runs|running|work|works|working|open|closed|off)\b[^.,]{0,12}?\b(weekends?|(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*days?)\b/.exec(t);
  if (!m) return null;
  const said = /^weekend/.test(m[2]) ? [0, 6] : [WD.indexOf(m[2].slice(0, 3))], off = Boolean(m[1]) || /\b(?:closed|off)\b/.test(m[0]);
  const next = off ? now.filter((d) => !said.includes(d)) : [...new Set([...now, ...said])].sort();
  return next.length && next.join() !== now.join() ? next : null;
}
