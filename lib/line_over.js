/**
 * Whether a line of a shop's own sheet says it is over with: picked up, shipped, paid, crossed out, a filled "Finished" box (docs/build/ONTOLOGY.md, "Gaps from
 * their own sheets"). It leans to yes: a line that may say so is left out of a gap, since a gap that counts a finished job is worse than one a line short.
 *
 *   dueSaid(heading)                      -> whether a heading calls its day the one a thing is wanted by
 *   overReader({ def, colorOver, today, due }) -> (thing) => true where anything on its line says it is over. due: the property whose day is asked about. One that comes round again
 *                                            ("Next test due") is over only where the line says it was done: sent off or picked up, its test is still due
 *   tabSays(name)                         -> "over", "open" or null: what the tab a line came from says of it ("Finished 2026", "Open jobs"; "Finished goods" says nothing)
 *   openReader({ def })                   -> (thing) => the sheet's own words that a line is still open ({ tab } or { mark }), or null
 *   doneReader({ def, today })            -> (thing) => true where the line itself says the work is finished: narrower than overReader, for a gap that counts finished lines
 *   boxesOf({ def, things })              -> { mark: (thing) => what its own status box says, or null, box: the column finished lines have filled, one of them or more, or null,
 *                                            ends: whether other lines say there that they are finished, so one that says "Cut" is saying it is not }
 *   LEAST                                 a heading over the count a thing is to be ordered at, or the least there is to be
 *   INVOICED                              a heading over a job's own invoice: its number, its day, or that it was billed
 *   phraseOver(words)                     -> whether a note says so: "picked up 6/2" does; "deposit paid", "not ready", "sent to the plater" and "call when done" don't
 *   isBuying(def)                         -> whether a list is of what was ordered from somebody
 *   runsOut(def)                          -> whether its lines are work that comes to an end: a box for the day it shipped or was finished, how far along it is, or a tab that
 *                                            says so. A log of inspections or a list of customers has none, so none of its lines is still open
 *   lends(def)                            -> whether its lines are things that went out and are to come back ("Back by", or "Out since" beside "Came back"): there "Out" is how a line begins, and
 *                                            only what came back ends it
 *   ticksIn(heading, values)              -> whether a column of days a thing left also holds plain ticks
 *   colorSaysOver(lines)                  -> whether a line above the headings gives a color that meaning: "green = picked up"
 * Pure.
 */
import { fold } from "./trade_words.js";
import { spelled } from "./spelled.js";

const said = (p) => spelled(p).trim();
const WANT = "due|promised?|needed|needs?|wanted|wants?|required?|req ?'?d|deadline";
const DUE = new RegExp(`^(?:(?:date|day|customer|cust|client|they|must|job|order|work) )*(?:${WANT})(?: (?:it|them|date|day|by|on|for|out|back|time))*$|^(?:${WANT}) .*\\bby$|^(?:must |to |customer )?(?:be )?\\p{L}+ by$|\\bdue(?: (?:date|on|by|day))?$|^(?:expected|should be|to be|out|loaned|lent|rented|on loan)(?: out)? (?:back|until|till|thru|through)(?: (?:by|on|date|day))?$`, "u");
export const dueSaid = (heading) => DUE.test(fold(heading));

/** A heading a day, a tick or a number under it says a thing left, or was finished. The planned ones only once their day has come. */
const FINISH = /^(?:(?:date|day|is|all|job|order|when|was|it|qty|amount|amt) )*(?:done|finish(?:ed)?|completed?|completion|shipped|delivered|picked ?up|p ?\/? ?u|out|went out|gone|left|installed|collected|closed|returned|sent|mailed|posted|paid|billed|invoiced|inv(?:oice)?(?: (?:no|num|number|nr|#))?|inv ?#)(?: (?:on|date|day|out|up|yet|off))*$/;
/** "x" under "Shipped", where the other lines give the day: a tick, and no day that can't be read. */
export const ticksIn = (heading, vs) => FINISH.test(fold(heading).replace(/[?.:#]+$/, "").trim()) && vs.some((v) => MARK.test(fold(v)));
const PLANNED = /^(?:(?:date|day|to) )*(?:ship(?:s|ping)?|install(?:ation|s)?|delivery|deliver|pick ?up|p ?\/? ?u|out)(?: (?:on|date|day))*$/;
/** On a list of what was ordered from somebody, what came in is over: on a repair board the same word is the day the job began. */
const CAME = /^(?:(?:date|day|qty) )*(?:received|rec ?'?d|recv?d|arrived|came in|came|in|here)(?: (?:on|date|qty))*$/, BUYS = /^(?:vendor|supplier|po|p o|po no|po number|po #|mill)$/;
const ORDERED = /^(?:(?:date|day|qty|when|we) )*ordered(?: (?:on|qty|date|from|by))*$|^order(?:ed)? date$/, CUSTOMER = /^(?:customer|cust|client|buyer|sold to|ship to)(?: name)?$/;
/** A vendor's name says so, and so does what was ordered beside what came in, with no customer on the line: "Ordered qty", "Came in". */
export const isBuying = (def) => { const heads = Object.keys(def.fields).map((p) => fold(said(p)).replace(/[?.:#]+$/, "").trim()); return heads.some((h) => BUYS.test(h)) || (heads.some((h) => ORDERED.test(h)) && heads.some((h) => CAME.test(h)) && !heads.some((h) => CUSTOMER.test(h))); };
/**
 * A log of what comes round again ("Date", "Unit", "What was done", "Next due"): the day a line says is next is over with once a later line is of the same thing.
 * -> (thing) => whether one is, or null where the list is no such log: a day it was done, and a column of things that are on more than one line.
 */
const THING = /^(?:unit|machine|truck|vehicle|equipment|equip|tool|asset|item|which(?: one)?|what|name|press|lathe|mill|grinder|spindle|tractor|trailer|van|car|number|no|id|serial|gauge|forklift|oven|kiln|pump)(?: (?:no|num|number|name|id|#))?$/, DONE_DAY = /^(?:(?:date|day) )*(?:date|day|done|changed|serviced|service|checked|dressed|inspected|when|on)(?: (?:on|date|day))*$/;
export function laterReader({ def, things, due }) {
  if (!/^next\b/.test(fold(said(due)))) return null;
  const heads = headsOf(def), day = heads.find((c) => c.type === "date" && c.p !== due && DONE_DAY.test(c.h)) ?? null; if (!day) return null;
  const often = (c) => { const vs = things.map((x) => x[c.p]).filter((v) => v != null && v !== ""); return vs.length >= things.length * 0.9 && new Set(vs.map((v) => fold(String(v)))).size < vs.length; };
  const which = heads.find((c) => c.type === "text" && THING.test(c.h) && often(c)); if (!which) return null;
  const last = new Map(); for (const x of things) { const k = fold(String(x[which.p] ?? "")); if (x[day.p] && x[day.p] > (last.get(k) ?? "")) last.set(k, x[day.p]); }
  return (x) => Boolean(x[day.p]) && (last.get(fold(String(x[which.p] ?? ""))) ?? "") > x[day.p];
}
/** What was lent is wanted back, and is over once it came back. */
const WANTED_BACK = /\b(?:back|return(?:ed)?)\b|^(?:out|loaned|lent|rented|on loan)\b/, BACK = /^(?:(?:date|day|is|it|when|was) )*(?:came back|come back|back|back in|returned|return(?:ed)? (?:date|day|on)|got back|brought back|checked in|turned in)(?: (?:in|on|date|day|yet))*$/;
const headsOf = (def) => Object.entries(def.fields).filter(([p]) => p !== def.keyProp).map(([p, f]) => ({ p, type: f.type, h: fold(said(p)).replace(/[?.:#]+$/, "").trim() }));
/** On a repair board the customer wants it back too: there it came in first, and "Out" is the end of it. */
const WENT = /^(?:(?:date|day|when) )*(?:went |sent |checked |signed |loaned |lent |rented )?(?:out|loaned|lent|rented|borrowed)(?: (?:on|date|day|to|since))*$/, ARRIVED = (c) => CAME.test(c.h) || /^(?:dropped off|date in|in date|checked in)$/.test(c.h);
/** With no day it is due back, a box for the day it went out beside one for the day it came back says so just as well: cylinders, racks, pallets. */
export const lends = (def) => { const heads = headsOf(def), back = heads.filter((c) => !dueSaid(c.h) && BACK.test(c.h)); return heads.some((c) => WENT.test(c.h)) && (heads.some((c) => c.type === "date" && dueSaid(c.h) && WANTED_BACK.test(c.h)) ? back.length > 0 || !heads.some(ARRIVED) : back.some((c) => ["date", "yes/no"].includes(c.type)) && !heads.some(ARRIVED)); };
/** Who a line is for and what it is: "Finished oak shelf" and "Closed Loop Farm" say nothing of how far along it is. */
const NAMES = /^(?:customer|cust|client|buyer|for|who|whom|name|account|company|contact|piece|item|items|job|job name|project|title|description|desc|what|order|product|part|material|model|instrument|phone|email|address|site|town|city|state of|size|color|fabric|finish|wood|steel|by|assigned(?: to)?|crew|tech|vendor|supplier|made by|made for|from)$/;
/** Where a shop writes how far along a thing is: a bare "Done" here is the whole job, and under any other heading only that step of it. */
export const STATUS = /\b(?:status|stage|state|progress|notes?|comments?|remarks?|where|section|tab|column|update|action|result|side note|anything|condition|phase|step|now|standing|says?)\b/;
const NO = /^(?:no|n|not? .*|none|pending|tbd|tba|waiting.*|soon|later|-+|\?+|0|false)$/, MARK = /^(?:x+|y|yes|ok|done|✓|✔|☑|complete[d]?|finished|all)$/;

/** Said of the whole thing wherever it stands, unless something turns it round. */
const GONE = /\b(?:picked ?up|p\/u|collected|out the door|went out|gone(?: out)?|handed over|took it|got it|dropped off|cancel(?:l?ed)?|void(?:ed)?|scrapped|returned to (?:the )?(?:customer|client|owner)|closed(?: out)?|installed|fitted|mailed|posted|all (?:done|finished|set|paid)|paid in full|pd in full|(?:ready|waiting) (?:for|to be) (?:pick\w*|p\/u|collect\w*|deliver\w*|ship\w*))\b/;
/** "PU" is picked up where it is all a note says, or stands with a day or a who: "PU 85A" is a rubber. */
const PU = /^pu'?d?(?:$|\s+(?:\d{1,2}[/-]\d|(?:on|by|at|today|yesterday|mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|cust|customer)\b))/;
/** Said of the whole thing only where the note opens with it, or where the thing itself is named: "fabric delivered" and "deposit paid" are parts of it. */
const OPENS = /^(?:(?:it|this|job|order|work|is|was|has|been|now|customer|cust|they|and|fully|100%?) )*(?:done|finished|completed?|shipped|delivered|sent|paid|pd|billed|invoiced|inv|ready|closed|out)\b(.*)$/;
/** What may follow it: a day, a number, "to customer", "in full". Anything else is a step further on: "ready for glaze", "sent to the plater". */
const AFTER = /^[\s:.\-–]*(?:$|[\d#]|(?:on|by|the|this|last|inv|invoice|in full|full|via|ups|fedex|usps|today|yesterday|to (?:the )?(?:customer|cust|client|site|them|owner)|(?:for|to) (?:be )?(?:pick|p\/u|collect|deliver|ship|go)|mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|and|&|with|it|out|up|cash|check|ck|card|complete|closed|picked|called)\b)/;
const TURNED = /\b(?:not|never|no|isn'?t|wasn'?t|hasn'?t|haven'?t|didn'?t|don'?t|cannot|can'?t|until|till|when|once|before|after|if|half|partly|partial|part|almost|nearly|will be|to be|should be|needs?|unless|un|some|\d+ (?:of|\/) ?\d+)\b/;
export function phraseOver(words) {
  return fold(words).split(/[,;.()]\s*|\s+-+\s+|\bbut\b/).some((c) => {
    const w = c.trim(); if (!w) return false;
    const g = GONE.exec(w); if (g && !TURNED.test(w.slice(0, g.index))) return true;
    if (PU.test(w)) return true;
    const o = OPENS.exec(w); return Boolean(o && AFTER.test(o[1]) && !/\b(?:half|deposit|partial|except|half)\b/.test(o[1]));
  });
}
const TAB_OVER = "done|finished|completed?|closed|shipped|delivered|picked up|collected|paid|invoiced|billed|archived?|cancel(?:l?ed)?|retired|sold", TAB_OPEN = "open|active|current|in progress|in process|in work|wip|working|unfinished|to do|todo|pending|under ?way|outstanding|unpaid|live|not (?:yet )?(?:done|finished|complete|shipped|started|here|back|received|arrived)";
const tabIs = (words) => new RegExp(`^(?:(?:all|still) )?(?:${words})(?: \\p{L}+)?$|^\\p{L}+(?: \\p{L}+)?(?: -)? (?:${words})$`, "u"), OVER_TAB = tabIs(TAB_OVER), OPEN_TAB = tabIs(TAB_OPEN);
export function tabSays(name) {
  const w = fold(name).replace(/\b(?:19|20)?\d\d\b|\b(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\b|[()[\]:,.]/g, " ").replace(/\s+/g, " ").trim().replace(/^- | -$/g, "");
  // finished goods are a stock, and a closed loop is no closed job
  if (!w || /\b(?:goods|stock|parts|products?|inventory|loop|house|account)\b/.test(w)) return null;
  return OPEN_TAB.test(w) ? "open" : OVER_TAB.test(w) ? "over" : null;
}
/** The property that holds the tab, or the line over a part of the sheet, that a line came under (lib/pile_own.js). */
const TABS = /^(?:tab|section|larger section)$/, HOW_FAR = /^(?:(?:job|order|work|current|its) )*(?:status|stage|state|progress)(?: (?:now|of (?:job|order|work)))?$/;
const STILL = /^(?:still )?(?:open|active|in progress|in process|in work|wip|working(?: on it)?|under ?way|unfinished|pending|on hold|to do|started|(?:not|never) (?:yet )?(?:started|begun|done|finished|complete[d]?|ready|shipped))$/;
export const NOT_BEGUN = /^(?:not (?:yet )?started|not begun)$/;
export function openReader({ def }) {
  const text = Object.entries(def.fields).filter(([p, f]) => p !== def.keyProp && f.type === "text").map(([p]) => [p, fold(said(p))]), tabs = text.filter(([, h]) => TABS.test(h)), marks = text.filter(([, h]) => HOW_FAR.test(h));
  return (x) => {
    for (const [p] of marks) if (x[p] && STILL.test(fold(x[p]))) return { mark: String(x[p]) };
    // "not started" says it under any heading
    for (const [p] of text) if (x[p] && NOT_BEGUN.test(fold(x[p]))) return { mark: String(x[p]) };
    for (const [p] of tabs) if (x[p] && tabSays(x[p]) === "open") return { tab: String(x[p]) };
    return null;
  };
}
export const LEAST = /^(?:re ?order (?:at|point|level|when|below|under)|re ?order|(?:order|buy|restock|refill)(?: more)? (?:at|when|below|under)|min|minimum|min (?:qty|quantity|stock|level|on hand)|par|par level|low (?:at|level|mark))$/;
export const INVOICED = /^(?:(?:our|sales|customer) )?(?:inv(?:oice)?(?: ?(?:no|num|number|nr|#|id|ref))?|invoiced|billed)(?: (?:on|date|day|out|yet))*$|^(?:date|day) (?:invoiced|billed)$|^bill(?:ing)? (?:no|number|#)$/;
/** A heading whose filled box says the work itself is finished, and not only that it was paid for or sent somewhere. */
const MADE = /^(?:(?:date|day|is|all|job|order|when|was|work) )*(?:done|finish(?:ed)?|completed?|completion|shipped|delivered|picked ?up|installed|collected)(?: (?:on|date|day))*$/, MADE_SAID = /^(?:(?:it|job|order|work|is|was|all|fully) )*(?:done|finished|completed?|shipped|delivered|picked ?up|collected|installed)\b(.*)$/;
export function doneReader({ def, today }) {
  const fields = Object.entries(def.fields).filter(([p]) => p !== def.keyProp).map(([p, f]) => ({ p, type: f.type, h: fold(said(p)).replace(/[?.:#]+$/, "").trim() })), made = fields.filter((c) => MADE.test(c.h) && !dueSaid(c.h) && c.type !== "number"), marks = fields.filter((c) => c.type === "text" && HOW_FAR.test(c.h)), tabs = fields.filter((c) => c.type === "text" && TABS.test(c.h));
  return (x) => {
    if (made.some((c) => { const v = x[c.p]; return v != null && v !== "" && v !== false && (v === true || (c.type === "date" ? v <= today : !NO.test(fold(v)) && !/\b(?:half|partial|partly|part)\b/.test(fold(v)))); })) return true;
    if (marks.some((c) => { const m = x[c.p] && MADE_SAID.exec(fold(x[c.p])); return Boolean(m && AFTER.test(m[1])); })) return true;
    return tabs.some((c) => x[c.p] && tabSays(x[c.p]) === "over" && !/\b(?:cancel(?:l?ed)?|retired|sold|archived?|closed|paid|invoiced|billed)\b/.test(fold(x[c.p])));
  };
}
/** How far along each line says it is, in the sheet's own word ("Pressed"), and the box its finished lines have filled ("Shipped"), once several do: a line with nothing there is not finished yet. */
export function boxesOf({ def, things }) {
  const heads = headsOf(def), loan = lends(def), marks = heads.filter((c) => c.type === "text" && HOW_FAR.test(c.h));
  const full = (c) => things.filter((x) => x[c.p] != null && x[c.p] !== "" && x[c.p] !== false).length, end = loan ? BACK : isBuying(def) ? CAME : MADE, box = heads.filter((c) => end.test(c.h) && !dueSaid(c.h) && c.type !== "number" && full(c) > 0).sort((a, b) => full(b) - full(a))[0]?.p ?? null;
  return { mark: (x) => marks.map((c) => x[c.p]).find((v) => typeof v === "string" && /\p{L}/u.test(v) && v.length <= 30) ?? null, box,
    ends: marks.some((c) => things.some((x) => { const m = x[c.p] && MADE_SAID.exec(fold(x[c.p])); return Boolean(m && AFTER.test(m[1])); })) };
}
/** Off a list of what was ordered from somebody: those are the shop's own orders, and nobody's to them. */
export const runsOut = (def) => !isBuying(def) && Object.entries(def.fields).some(([p, f]) => { const h = fold(said(p)).replace(/[?.:#]+$/, "").trim(); return p !== def.keyProp && f.type !== "number" && !dueSaid(h) && (MADE.test(h) || (f.type === "text" && (HOW_FAR.test(h) || TABS.test(h)))); });
const COLOR = /\b(?:colou?r(?:ed)?|green|yellow|gr[ae]y|blue|orange|red|pink|purple|highlight(?:ed)?|shaded)\b/;
export const colorSaysOver = (lines) => lines.some((l) => fold(l).split(/[,;.]\s*/).some((c) => { const m = COLOR.exec(c); if (!m) return false; const rest = c.replace(COLOR, " ").replace(/\b(?:=|is|are|means?|in|for|:|-)\b|[=:]/g, " ").replace(/\s+/g, " ").trim(); return phraseOver(rest); }));

/** A day that comes round again for a thing the shop keeps: its next test, its service, a licence. A job wanted by a day is none of these. */
const COMES_ROUND = /^next\b|\b(?:tests?|testing|re-?test|hydro\w*|inspections?|calibrations?|cal|cert\w*|recert\w*|requal\w*|licen[sc]e|permit|insurance|registration|tags?|training|medical|service|servicing|maintenance|oil change|renewal|renews?)\b/;
const ROUND_DONE = /^(?:(?:it|is|was|has|been|now|fully|all|re) )*(?:done|finished|completed?|(?:re-?)?tested|passed|(?:re)?inspected|(?:re-?)?calibrated|(?:re-?)?certified|renewed|serviced|changed|replaced|paid|ok(?:ay)?|retired|scrapped|junked|condemned|sold|traded in|cancel(?:l?ed)?|void(?:ed)?|out of service|no longer (?:used|ours|here))\b/;
const roundOver = (words) => fold(words).split(/[,;.()]\s*|\s+-+\s+|\bbut\b/).some((c) => { const w = c.trim(), m = ROUND_DONE.exec(w); return Boolean(m) && !/\b(?:half|partial|partly|except|if|when|until|unless)\b/.test(w); });

export function overReader({ def, colorOver = false, today, due = null }) {
  const round = Boolean(due) && COMES_ROUND.test(fold(said(due))), fields = Object.entries(def.fields).filter(([p]) => p !== def.keyProp), named = fields.map(([p, f]) => ({ p, type: f.type, unit: f.unit, h: fold(said(p)).replace(/[?.:#]+$/, "").trim() })).filter((c) => !dueSaid(c.h));
  const buys = isBuying(def), noteOver = round ? roundOver : phraseOver, finish = named.filter((c) => (FINISH.test(c.h) && (!round || roundOver(c.h.replace(/^(?:date|day|when) /, "")))) || (buys && CAME.test(c.h))), planned = round ? [] : named.filter((c) => PLANNED.test(c.h) && c.type === "date"), rest = named.filter((c) => c.type === "text" && !finish.includes(c) && !NAMES.test(c.h));
  const status = rest.filter((c) => STATUS.test(c.h)), tabs = rest.filter((c) => TABS.test(c.h)), amounts = named.filter((c) => c.type === "number" && !finish.includes(c));
  const filled = (x, c) => {
    const v = x[c.p]; if (v == null || v === "" || v === false) return false; if (v === true) return true;
    if (c.type === "date") return v <= today;
    // what was ordered came in, and the sheet says how many of it: nobody is to be told it has not
    if (buys && typeof v === "number" && CAME.test(c.h)) return v > 0;
    // 40 shipped of 60, or $200 paid of $900, is not all of it
    if (typeof v === "number") return v > 0 && !amounts.some((a) => (a.unit === "$") === (c.unit === "$") && typeof x[a.p] === "number" && x[a.p] > v);
    return !NO.test(fold(v)) && !/\b(?:deposit|half|partial|partly)\b/.test(fold(v));
  };
  // a thing lent is over once it is back, or is said never to come back: that it went out, was picked up or was paid for is no end of it
  if (lends(def)) {
    const back = named.filter((c) => BACK.test(c.h)), texts = named.filter((c) => c.type === "text" && !NAMES.test(c.h));
    return (x) => Boolean(x.crossed_out_in_the_sheet || (colorOver && x.colored_in_the_sheet)) || back.some((c) => filled(x, c)) || tabs.some((c) => x[c.p] && /\b(?:returned|back|in|closed|history|done)\b/.test(fold(x[c.p])) && !/\b(?:not|out)\b/.test(fold(x[c.p])))
      || texts.some((c) => { const w = x[c.p] ? fold(x[c.p]) : "", m = /\b(?:returned|came back|is back|brought back|got (?:it )?back|checked in|closed|cancel(?:l?ed)?|lost|sold|bought it|kept it|written off)\b|^(?:back|in)$/.exec(w); return Boolean(m && !TURNED.test(w.slice(0, m.index))); });
  }
  return (x) => {
    if (x.crossed_out_in_the_sheet || (colorOver && x.colored_in_the_sheet)) return true;
    if (tabs.some((c) => x[c.p] && tabSays(x[c.p]) === "over")) return true;
    if (finish.some((c) => filled(x, c)) || planned.some((c) => x[c.p] && x[c.p] <= today)) return true;
    if (status.some((c) => x[c.p] && (noteOver(x[c.p]) || (buys && /^(?:all )?(?:received|rec'?d|arrived|here|in)\b(?! part)/.test(fold(x[c.p])))))) return true;
    if (rest.some((c) => !status.includes(c) && x[c.p] && /\s|\//.test(x[c.p]) && noteOver(x[c.p]))) return true;
    // every step of it ticked
    const steps = named.filter((c) => !finish.includes(c) && !NAMES.test(c.h) && (c.type === "yes/no" ? !/_in_the_sheet$/.test(c.p) : c.type === "text" && rest.includes(c) && !status.includes(c))), ticked = (c) => x[c.p] === true || (typeof x[c.p] === "string" && MARK.test(fold(x[c.p])));
    if (steps.length > 1 && steps.every(ticked)) return true;
    return named.some((c) => /%|\bpercent|\bprogress\b|\bpct\b/.test(c.h) && c.type === "number" && (x[c.p] === 100 || x[c.p] === 1));
  };
}
