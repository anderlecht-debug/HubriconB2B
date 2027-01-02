/**
 * What a list is called, from what its owner called it: the tab, the title over it, the file (docs/build/ONTOLOGY.md, "Everything at once").
 * "Copy of Press list 2026 (2).xlsx" is a list of presses. What a name says beside that is kept apart: a month or a year, that it is a copy, that it is
 * a log of what happened and no list of things.
 *
 *   partsOf(name)      { base, time, copy, plain }: the words that name it; the month, week or year in it; 2 where it says it is a copy, 1 where it says it is one of several versions, or 0
 *                      "This week", "Tuesday" and "Today" are all time and no name
 *   nounOf(base)       { one, many, log }: "press list" -> Press, Presses. "maintenance log" -> Maintenance log line. "ladder sign out" -> Ladder sign-out
 *   timeOrder(name)    a number that puts "Jan", "Feb 2026", "Q3" in order, or null
 * Pure.
 */
import { plain, single } from "./own_kind.js";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const TIME = new RegExp(`(?<![\\p{L}\\d])(?:${MONTH}\\.?(?:[\\s'-]*(?:\\d{4}|\\d{2}))?|q[1-4](?:[\\s'-]*(?:\\d{4}|\\d{2}))?|(?:19|20)\\d\\d(?:[-.]\\d\\d?(?:[-.]\\d\\d?)?)?|fy ?\\d{2,4}|(?:week|wk)(?: of)? ?\\d[\\d./-]*|\\d{1,2}[-./]\\d{1,2}(?:[-./]\\d{2,4})?|ytd|h[12])(?![\\p{L}\\d])`, "giu");
/** A weekday beside a date is part of the date: "Delivery board - Wednesday 12/30" is a delivery board. */
const WEEKDAY = "(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?", DATE = `(?:\\d{1,2}[-./]\\d{1,2}(?:[-./]\\d{2,4})?|${MONTH}\\.? ?\\d{1,2})(?!\\d)`;
const ITS_DAY = new RegExp(`(?<!\\p{L})${WEEKDAY}[.,]?[\\s-]+(?=${DATE})|(?<=(?<![\\p{L}\\d])${DATE}[,\\s-]+)${WEEKDAY}(?!\\p{L})`, "giu");
/** A time told from the day it was written: "This week", "last month", "Cars this fall". It says when, and never what stands on the lines. */
const NOW = /(?<!\p{L})(?:this|next|last|past|coming)[ -](?:week|month|quarter|year|season|spring|summer|fall|autumn|winter)(?!\p{L})|(?<=\p{L} )(?:today|tomorrow|yesterday)$/giu;
/** A word that says when only where it stands alone: a tab called "Tuesday", "Today", "Weekly", "Fall". */
const ALONE = /^(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?s?|today|tomorrow|yesterday|now|day|daily|weeks?|weekly|months?|monthly|quarterly|years?|yearly|am|pm|mornings?|afternoons?|evenings?|nights?|weekends?|summer|fall|autumn|winter)(?: \d{1,2})?$/iu;
const COPY = /(?<!\p{L})(?:copy of|copy|final|newest|latest|updated?|revised|rev \d+|backup|bak|draft|v ?\d+(?:\.\d+)?|version ?\d+|old|current|master|working|use this(?: one)?)(?!\p{L})|\(\d+\)/giu;
const EXT = /\.(?:xlsx?|xlsm|xltx|csv|tsv|txt|json|xml|html?)$/i;
/** What holds a list, and names nothing on it. */
const HOLDS = new Set("list lists sheet sheets spreadsheet file tab table data info export database db record records report master book workbook register roster directory index details detail".split(" "));
/** "Tool crib", "Die room": the place a shop keeps them in, and each line of it is one of them. */
const KEPT_IN = /^(?:tool|part|gage|gauge|die|mold|jig|fixture|insert)s? (?:crib|cage|room|rack|cabinet)$/i;
/** What holds lines of what happened or is to happen: each of its lines is a line, and no thing. */
const LOGS = new Set("log logs history schedule board tracker tracking calendar diary journal planner plan tickets timesheet timesheets".split(" "));
const BARE = /^(?:sheet|book|tab|table|page|untitled|new|test|data|export|report|document|workbook|summary|main|all)?\s*\d*$/i;

export function partsOf(name) {
  const said = String(name ?? "").replace(EXT, "").replace(/_+/g, " ").replace(/(?<![\p{L}\d])a[ /-]([rp])(?![\p{L}\d])/giu, (_, x) => `A${x.toUpperCase()}`).replace(/([a-z])([A-Z][a-z])/g, "$1 $2").replace(/\s+/g, " ").trim();
  if (ALONE.test(said)) return { said, base: "", time: said, copy: 0 };
  const times = [...(said.match(TIME) ?? []), ...(said.match(NOW) ?? [])], copy = /\bcopy\b|\(\d+\)/i.test(said) ? 2 : said.match(COPY) ? 1 : 0;
  const base = said.replace(ITS_DAY, " ").replace(TIME, " ").replace(NOW, " ").replace(COPY, " ").replace(/(?<=[\p{L}\d]) [&+] (?=[\p{L}\d])/gu, " and ").replace(/[^\p{L}\p{N}&/' -]+/gu, " ").replace(/(?:^|\s)[-/&']+(?=\s|$)/g, " ").replace(/\s+\d+$/, "").replace(/\s+/g, " ").trim();
  return { said, base: BARE.test(base) || ALONE.test(base) || !/\p{L}{2}/u.test(base) ? "" : base, time: times[0] ?? null, copy };
}

export function timeOrder(name) {
  const t = String(name ?? "").toLowerCase(), m = new RegExp(`(?<!\\p{L})${MONTH}(?!\\p{L})`, "iu").exec(t), y = /(?<!\d)((?:19|20)\d\d)(?!\d)/.exec(t) ?? /'(\d\d)(?!\d)/.exec(t), q = /\bq([1-4])\b/.exec(t), w = /\b(?:week|wk)(?: of)? ?(\d+)/.exec(t);
  if (!m && !y && !q && !w) return null;
  const year = y ? Number(y[1]) % 100 + 2000 : 0, month = m ? MONTHS.indexOf(m[0].slice(0, 3)) + 1 : q ? Number(q[1]) * 3 : 0;
  return year * 10000 + month * 100 + (w ? Number(w[1]) : 0);
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** "TOOLING LIST" is written loud and named quietly; "CNC" and "PO" stay as they are. */
const DATED = new RegExp(`^${MONTH}$|^(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?$`, "iu");
const quiet = (w, loud) => DATED.test(w) && /^\p{Lu}/u.test(w) && !/^(?:sat|sun)$/i.test(w) ? cap(w.toLowerCase()) : (loud && (w.length > 3 || LOGS.has(w.toLowerCase()) || HOLDS.has(w.toLowerCase())) ? w.toLowerCase() : w === w.toUpperCase() && w.length < 5 && /[A-Z]/.test(w) ? w : w.toLowerCase());
/** "Reels on the floor", "Castings quoted", "Tooling": said the same of one and of many. */
const AS_SAID = /^(?:in|on|at|off|under|out) |^(?:gone|went|won|lost|sold|back|home)(?: (?:and|or|home|out|away|over|in|won|lost|sold|back))*$| (?:due|built|stuff|waiting|pending|outstanding)$|^(?:built|stuff|due|misc|waiting|pending|outstanding|missing|incoming|outgoing|upcoming|ongoing)$| not |\b(?:picked|signed|used|held|set|laid|cut|paid|called|backed|checked|written) (?:up|off|down|back)$|(?:^| )gear$| (?:we|you|they|i|us)(?: |$)| (?:in|on|at|for|to|by|with|that|out|per|off|us|due|under|from)(?:[ -]|$)| (?:when|where|how)$|^(?:who|what|where)\b|(?:^| )(?:equipment|hardware|tooling|sewing|training|pricing|labou?r|storage|wholesale|freight|stock|scrap|waste|water|coffee|staff|crew sizes?|need|closed|(?!(?:bed|shed|seed|feed|sled|reed)$)[a-z]{3,}ed)$/;
/** "Test weights sign out", "Tool check-outs": each line is one time a thing was signed for. */
const SIGNED = /^(.+?)[ -](sign|check)(?:ed)?[ -]?(outs?|ins?)(?: (?:sheet|log|list|book|board))?$/iu;
/** A list named for where its lines are, or what became of them ("In the yard", "Gone home"): said in quotes, for "your in the yard" is no English. */
export const placed = (def) => /^(?:in|on|at|off|under|out|gone|went|won|lost|sold|back|home) |^(?:shipped|finished|done|delivered|closed|completed|waiting|pending|outstanding|missing|incoming|outgoing|upcoming|ongoing)$|^(?:who|what|where|when|how) /i.test(def.plural) && def.name === def.plural;
export function nounOf(base) {
  const signed = SIGNED.exec(base); if (signed) { const of = nounOf(signed[1]), what = of && !of.log ? `${of.one} ${signed[2].toLowerCase()}-${signed[3].toLowerCase().replace(/s$/, "")}`.slice(0, 39) : null; if (what) return { one: what, many: `${what}s`, log: false, signed: true }; }
  const loud = base === base.toUpperCase() && (base.length > 4 || /[A-Z]{3}S$/.test(base)), ws = base.split(" ").filter(Boolean).map((w) => quiet(w, loud));
  const log = ws.some((w) => LOGS.has(w.toLowerCase()));
  if (log) { const kept = ws.filter((w, i) => !(HOLDS.has(w.toLowerCase()) && i === ws.length - 1)), said = cap(kept.join(" ")); return { one: `${said} line`.slice(0, 40), many: `${said} lines`.slice(0, 40), log: true }; }
  while (ws.length > 1 && HOLDS.has(ws.at(-1).toLowerCase())) ws.pop();
  if (KEPT_IN.test(ws.join(" "))) ws.pop();
  while (ws.length > 1 && /^(?:the|our|my|all|list|of|shop)$/i.test(ws[0])) ws.shift();
  if (ws.length === 1 && HOLDS.has(ws[0].toLowerCase())) return null;
  // "Drivers and trucks" is two things, and one line of it is neither alone
  const last = ws.at(-1); if (AS_SAID.test(ws.join(" ").toLowerCase())) { const said = cap(ws.join(" ")).slice(0, 40).trim(), i = ws.findIndex((w) => w.length > 3 && single(w) !== w);
    // "Loaner hoists out" says itself what each of its lines is: a loaner hoist out
    return { one: said, many: said, log: false, ...(i >= 0 && i < ws.length - 1 && !/ and | or |&|^(?:who|what|where|when|how)\b/i.test(said) ? { each: cap(ws.map((w, k) => (k === i ? single(w) : w)).join(" ")).slice(0, 40).trim() } : {}) }; }
  // "Houses and lot": one line of it is a house and lot
  const one = [...ws.slice(0, -1).map((w, i) => (/^and$/i.test(ws[i + 1]) && w.length > 3 ? single(w) : w)), single(last)].join(" ");
  return { one: cap(one).slice(0, 40), many: cap(single(last) === last ? plain(ws.join(" ")) : ws.join(" ")).slice(0, 40), log: false };
}
