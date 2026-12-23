/**
 * Sentences whose shape says what is kept, whatever the words in them are (docs/build/SOFTWARE.md): an event on a thing, an ok before
 * something goes ahead, work marked off, a thing somebody brings in, a list "for every" something. lib/compose_words.js asks here first.
 *
 *   shapeOf(t, words, { classOf, one, DET, STOP })   { noun, class, place, facets, states, listed, extra } or null
 *
 * Each shape names a part of speech and never a trade. Pure: no clock, no storage, no network, no AI.
 */
const EVENT = "(repair|oil change|cleaning|inspection|calibration|sharpening|rebuild|refill|treatment|adjustment|tire change|filter change|tune ?up|service|service call|fix)";
const MANY = "(?:every|each|all the|all|any|log(?: of)?(?: the| our| all)?|history of|track(?: the| our)?)";
const NOT_ONE = /^(?:it|them|him|her|us|me|something|anything|everything|stuff|things?|people|that|this|one|ones|time|day|week)$/;
const WAITS = ["Waiting for an ok", "Approved", "Turned down"];

export function shapeOf(t, words, how) {
  const m = shape(t, how);
  return m ? { read: "", ...m } : null;
}
function shape(t, { classOf, one, DET, STOP }) {
  // the thing at the end of a few words: "over $500" and "the" fall away, and so does whatever only joins them
  const thing = (s, most = 2) => {
    const w = String(s ?? "").split(/\s+/).filter((x) => x && !DET.has(x) && !/^[$\d]/.test(x) && !/^(?:first|last|next|new|single|over|above|big)$/.test(x)), cut = w.findIndex((x) => STOP.has(x)), kept = (cut < 0 ? w : w.slice(0, cut)).slice(-most);
    const n = one(kept.join(" ")); return n.length > 2 && !NOT_ONE.test(n) ? n : null;
  };
  let m;
  // "every oil change on the trucks", "log every repair we do on the molds": each time is what is kept, on the thing it was done to
  if ((m = new RegExp(`\\b${MANY} ${EVENT}s?(?: (?:we|they|i|you|the guys) (?:do|did|make|made)| done| made)? (?:on|to|of|for) (?:(?:the|our|my|a|all|each|every|any)(?: of)?(?: our| the)? )?([a-z-]+(?: [a-z-]+)?)`).exec(t))) {
    const on = [thing(m[2]), thing(m[2].split(" ")[0])].find((x) => x && classOf(x)) ?? thing(m[2].split(" ")[0]);
    if (on) return { read: m[0], noun: m[1].replace("tuneup", "tune up"), class: "LOGGED", place: { noun: on, many: null }, drop: ["service", "schedule", "lend"] };
  }
  // "when a truck gets an oil change, write it down": the change is what is kept
  if ((m = new RegExp(`\\b(?:when|whenever|(?:every|each|any) ?time) (?:a|an|the|one of (?:our|the)|any|each|every) ([a-z-]+(?: [a-z-]+)?) (?:gets?|has|needs|is|goes in for) (?:an? |its |some )?(repaired|cleaned|serviced|sharpened|rebuilt|calibrated|inspected|fixed|replaced|refilled|${EVENT.slice(1, -1)})\\b`).exec(t)) && /\b(?:write|log|track|record|keep|note|want|need)\b/.test(t) && !/\b(?:last|due for)\b/.test(t)) {
    const on = [thing(m[1]), thing(m[1].split(" ").at(-1))].find((x) => x && classOf(x)) ?? thing(m[1]), deed = { repaired: "repair", fixed: "repair", cleaned: "cleaning", serviced: "service", sharpened: "sharpening", rebuilt: "rebuild", calibrated: "calibration", inspected: "inspection", replaced: "replacement", refilled: "refill" }[m[2]] ?? m[2];
    if (on) return { noun: deed, read: m[0], class: "LOGGED", cls: true, place: { noun: on, many: null }, drop: ["schedule", "lend", "service", "due"], next: /\bnext\b/.test(t) };
  }
  // "every time we rebuild a pump, what we replaced": the doing is what is kept, on the thing it is done to
  if ((m = /\b(?:every|each|any) ?time (?:we|i|they|somebody|someone|one of the guys|a guy) (rebuild|repair|fix|clean|service|sharpen|calibrate|inspect|grease|treat|refill|adjust|replace|change|flush|drain|swap)s? (?:out )?(?:a|an|the|one of (?:our|the)|our|any) ([a-z-]+(?: [a-z-]+)?)/.exec(t))) {
    const on = [thing(m[2]), thing(m[2].split(" ")[0])].find((x) => x && classOf(x)) ?? thing(m[2]);
    if (on) return { noun: { rebuild: "rebuild", fix: "repair", clean: "cleaning", sharpen: "sharpening", calibrate: "calibration", inspect: "inspection", treat: "treatment", replace: "replacement", adjust: "adjustment" }[m[1]] ?? m[1], read: m[0], class: "LOGGED", cls: true, place: { noun: on, many: null }, drop: ["service", "schedule", "lend"] };
  }
  // "nothing over $1000 gets bought until I say yes"
  if (/\bnothing\b.{0,40}\b(?:until|unless|without) (?:i|we|my|the \w+)\b.{0,20}\b(?:yes|ok|okay|approve[sd]?|approval|say so|sign(?:s|ed)?(?: off)?|look(?:s|ed)?)\b/.test(t)) return { noun: /\b(?:bought|buy|spent|ordered|purchased)\b/.test(t) ? "purchase" : "request", read: t, class: "ASK", cls: true, facets: ["who"], states: WAITS, extra: /\$\s?\d|\bover \d/.test(t) ? ["amount"] : [] };
  // "parts we send out for plating": what is sent is kept, with whoever has it and when it is due back
  if ((m = /\b([a-z-]+(?: [a-z-]+)?) (?:that )?(?:we|i) (?:send|ship|take|drop)(?: them| it)? (?:out|off) (?:for|to (?:be|get|have)?) ?([a-z]+(?: [a-z]+)?)/.exec(t))) { const n = thing(m[1]); if (n) return { noun: n, read: m[0], class: "LENT", cls: true, facets: ["lend", "supplier"], drop: ["customer"], states: ["Here", "Out", "Back"] }; }
  // "put my three crews on the week's roofs": what they are put on is the work, laid out by who has it
  if ((m = /\b(?:put|send|assign|move|split|spread) (?:my |our |the |all |two |three |four |five |\d+ )*(?:crews?|guys|techs?|people|drivers?|installers?|teams?|men) (?:on|to|across|between|out to|over) (?:the |our |all |this |next |week's |day's |today's |tomorrow's |\w+day's )*([a-z]+(?: [a-z]+)?)\b/.exec(t))) { const n = thing(m[1]); if (n && classOf(n) !== "MACHINE") return { noun: n, read: m[0], class: "WORK", cls: true, facets: ["schedule", "who"], person: true }; }
  // "jobs waiting on parts and when they get here": the work, and what holds it up
  if ((m = /\b([a-z]+(?: [a-z]+)?) (?:that |which )?(?:(?:is|are|'s|'re) )?(?:stuck |held up )?(?:waiting|held up) (?:on|for) (?:the |a |some )?([a-z]+)\b(?! (?:approval|ok|okay|sign[ -]?off)\b)/.exec(t)) && !/^(?:approval|ok|okay|somebody|someone|me|us|him|her|you|a|the)$/.test(m[2])) { const n = thing(m[1]); if (n && classOf(n) !== "PERSON" && !DET.has(m[1])) return { noun: n, read: m[0], class: "WORK", cls: true, extra: ["waiting for"], states: ["Waiting", "Ready to go", "Done"] }; }
  // "a purchase over $500 needs my ok before it goes out", "orders waiting on artwork approval": what is asked for, and whether it has its ok
  const OK = "(?:ok|okay|o\\.k\\.|approval|sign[ -]?off|go[ -]ahead|blessing|yes)";
  if ((m = new RegExp(`\\b((?:[a-z$\\d-]+ ){1,6}?)(?:needs?|has to have|have to have|must have|gets?|requires?|wait(?:s|ing)? (?:for|on)|(?:is|are) waiting (?:for|on)) (?:to have )?(?:my |our |an? |the |his |her |their |[a-z]+'s )?((?:[a-z]+ )?)${OK}\\b`).exec(t)) || (m = /\b(?:i|we|somebody|someone|the \w+|my \w+) (?:has to|have to|needs? to|must|want to|should) (?:ok|okay|approve|sign off on|sign off) (?:every |each |all |any |the |a )*((?:[a-z]+ ?){1,3})()(?=\bbefore\b|,|$)/.exec(t))) {
    const what = thing(m[1].replace(/^(?:which|what|every|each|any|the|a|all) /, "").trim()), kind = m[2]?.trim();
    if (what && classOf(what) !== "PERSON") return { read: m[0], noun: what, class: "ASK", cls: true, facets: ["who"], states: WAITS, extra: [...(kind && !DET.has(kind) && !STOP.has(kind) ? [kind] : []), ...(/\$\s?\d|\bover \d/.test(t) ? ["amount"] : [])] };
    if (/^\s*(?:something|anything|some things)\b/.test(m[1]) || /\b(?:something|anything) $/.test(m[1])) return { read: m[0], noun: "request", class: "ASK", facets: ["who"], states: WAITS };
  }
  // "my people need to see what to build today and mark it off": the work, whose it is, and done or not
  if (/\bwhat (?:they |we |he |she |each \w+ )?(?:to|needs? to|have to|has to|should) (?:\w+ )?(?:do|build|make|run|cut|pack|ship|weld|sew|print|paint|assemble|pick|work on|get done)\b/.test(t) && /\b(?:mark|check|tick|cross|sign)(?:s|ed|ing)? (?:it |them |each one |each |things? |that )?off\b|\bwhen (?:it'?s|they'?re) done\b/.test(t)) return { noun: "job", class: "WORK", made: true, facets: ["who", "schedule"], states: ["To do", "Done"], person: true };
  // "what each job made after labor"
  if ((m = /\b(?:what|how much) (?:each|every|a|the|our) (job|order|project|batch|install|build)s? (?:really |actually )?(?:made|makes?|earned|earns?|brought in|cleared?)\b/.exec(t))) return { read: m[0], noun: m[1], class: "WORK", facets: ["money"] };
  // "which house the crew is at each day", "who's working saturday and on what": somebody is put on something, by day
  if ((m = /\b(?:which|what) ([a-z]+(?: [a-z]+)?) (?:they'?re|they are|the \w+ (?:is|are)|each (?:crew|guy|person|team|tech|driver) is|everybody is|everyone is|he'?s|to (?:be|go)) (?:supposed to be |going |working )?(?:at|on|in|to|working)?\b/.exec(t)) && /\b(?:crews?|guys|techs?|people|drivers?|team|everybody|everyone|installers?)\b/.test(t) && /\b(?:day|today|tomorrow|morning|week|next)\b/.test(t) && !["MACHINE"].includes(classOf(one(m[1])))) { const n = thing(m[1]); if (n) return { read: m[0], noun: n, class: "WORK", cls: true, facets: ["schedule", "who"], person: true }; }
  if (/\bwho(?:'s| is|'ll be| will be) (?:working|on|off|in|coming in|scheduled)(?: (?:on|this|next|each|every))? ?(?:today|tomorrow|day|week|weekend|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|when|shift|nights?|days?)\b/.test(t)) return { noun: "shift", class: "WORK", facets: ["schedule", "who"], person: true, extra: /\bon what|doing what|what (?:they|he|she|each)\b/.test(t) ? ["task"] : [] };
  // "customers bring in saws to sharpen": what they bring is what is kept, and it is the customer's
  if ((m = /\b(?:customers?|clients?|people|folks) (?:bring|drop|send|leave|mail|ship)(?:s|ing)?(?: us| off| in| over)* (?:their |a |an |in |off )*([a-z]+(?: (?!to\b)[a-z]+)?)\b(?: to (?:be |get )?[a-z]+)?/.exec(t))) { const n = thing(m[1]) ?? null; if (n && !NOT_ONE.test(n) && !/^(?:order|call|payment|check|money|paperwork)$/.test(n)) return { read: m[0], noun: thing(m[1].split(/ (?:to|for|in|with|and) ?/)[0]) ?? n, class: "WORK", cls: true, facets: ["customer", "due"] }; }
  // "keep the batch number, the lot and the test result for every pour": each pour, with those on it
  if ((m = /^(?:(?:i|we) (?:need|want|have) to |please )?(?:keep|track|log|write down|store|save|note|record) (?:the |a |our |its )?([^,]+,.+?|[a-z' ]+ and [a-z' ]+?) (?:for|on|of|from|with) (?:every|each)(?: one of)?(?: our| the)? ([a-z]+(?: [a-z]+)?)$/.exec(t))) { const n = thing(m[2]); if (n) return { read: m[0], noun: n, class: null, listed: m[1].split(/,| and | plus /).map((x) => x.replace(/^\s*(?:and |the |a |an |our |its |[a-z]+'s )+/, "").trim()).filter(Boolean) }; }
  // "vendors who owe us credits and how much"
  if ((m = /\b(customers?|clients?|vendors?|suppliers?) (?:who |that )?(?:still )?owes? (?:us|me) (?:an? |some |the )?([a-z]+)\b/.exec(t)) && !/^(?:money|cash|back|it|them|some|any|for|on|over|more|still|and|payment|now|today)$/.test(m[2])) { const n = thing(m[2]); if (n) return { read: m[0], noun: n, class: "CLAIM", facets: [/^[vs]/.test(m[1]) ? "supplier" : "customer", "price"], drop: [/^[vs]/.test(m[1]) ? "customer" : "supplier"], noCustomer: /^[vs]/.test(m[1]) }; }
  return null;
}

/** Machines called by name: "on the Haas and the Mazak". Two or more names, each with "the" before it, in a sentence about what goes where. */
export function namedOnes(words) {
  const m = /\b(?:on|onto|across|between|for)((?: ?,? ?(?:and |or )?the (?!(?:I|We)\b)[A-Z][\w-]*(?: \d+)?){2,})/.exec(String(words));
  return m ? m[1].split(/,| and | or /).map((x) => x.replace(/^\s*(?:and |or )?the /, "").trim()).filter(Boolean).slice(0, 12) : null;
}
/** "there molds" is "their molds". */
export const theirs = (t, thing) => t.replace(/\bthere ([a-z]+)\b(?! (?:is|are|was|were)\b)/g, (all, w) => (thing(w) ? `their ${w}` : all));
