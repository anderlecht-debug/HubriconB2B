/**
 * The numbers and days an owner says out loud (docs/build/FDE.md, "The ear"): "hasn't in 45 days", "20 percent less",
 * "my ten biggest", "every Friday". The ear hears which list a sentence asks for; these are what that list must then
 * carry, because a list drawn at a line the owner did not say is another list. lib/own_propose.js fills them in.
 *
 *   figuresSaid(words) -> { days, under, pct, top, period, weekday }, each null where the sentence says none:
 *     days     a stretch of days with a word that makes it a line ("over two months", "45 days without", "in 6 weeks")
 *     under    true where the line is one to be inside of ("in under 10 days", "within two weeks")
 *     pct      a share of the usual ("20 percent", "20%", "half", "a third less")
 *     top      how many of the biggest ("top 10", "twenty biggest")
 *     period   the stretch a report covers, in days ("this quarter", "over the last month")
 *     weekday  1 (Monday) to 7, or "day" ("on Fridays", "every morning")
 *
 *   sinceSaid(words, end) -> { day, words, name } for "since March", "since April first", "since March of last year", "since Labor Day": the
 *     day it means, the last one that is not after `end`, the day the files run to; the words that said it, and what they called it
 *     ("March", "March 2025", "Labor Day"). null where the sentence names no day
 *   datesSaid(words) -> the sentence with a day in figures said by its month, for the readers: "since 3/1/2026" is "since march 1 2026",
 *     "since q1" is "since january", "since 2025" is "since january 2025"
 *   unitsSaid(words) -> what each figure is called ("6 weeks", "the top 10"), for a list that can't go by it (lib/left_out.js)
 *
 * Pure: no imports but fold, so the demo's page can load it. `counted`, the sentence with its numbers in figures, is
 * what lib/own_kind_lists.js reads too.
 */
import { fold } from "./own_intents.js";

const ONES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const TEENS = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const any = (o) => Object.keys(o).join("|");
/** A number under a hundred in words: "twenty one", "forty", "twelve", "six". */
const SMALL = `(?:(?:${any(TENS)})(?: (?:${any(ONES)}))?|${any(TEENS)}|${any(ONES)})`;
const smallOf = (s) => String(s ?? "").split(" ").reduce((n, w) => n + (ONES[w] ?? TENS[w] ?? TEENS[w] ?? 0), 0);
const HUNDREDS = new RegExp(`\\b(?:(a|${any(ONES)}) )?hundred(?: (?:and )?(${SMALL}))?\\b`, "g");
/**
 * A sentence with every number in it written in figures, a decimal point kept as "p" (fold drops the point, and "1 5"
 * is another number): "thirty-five days" is "35 days", "a month and a half" is "1p5 months".
 */
export function counted(words) {
  return fold(String(words ?? "").replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/(\d)\.(?=\d)/g, "$1p").replace(/(^|[^\dp])\.(?=\d)/g, "$10p").replace(/(\d)\s*%/g, "$1 percent"))
    .replace(HUNDREDS, (_, n, rest) => String((ONES[n] ?? 1) * 100 + smallOf(rest)))
    .replace(new RegExp(`\\b(?!one\\b)${SMALL}\\b|\\bone(?= (?:day|week|month|quarter|year|percent)\\b)`, "g"), (x) => String(smallOf(x)))
    .replace(/\ba couple(?: of)?(?= \w)/g, "2")
    .replace(/\bhalf a year\b/g, "6 months").replace(/\bhalf a month\b/g, "15 days")
    .replace(/\b(?:an?|(\d+)) (week|month|quarter|year)s? and a half\b/g, (_, n, unit) => `${n ?? 1}p5 ${unit}s`).replace(/\b(\d+) and a half\b/g, "$1p5")
    .replace(/\ban?(?= (?:day|week|month|quarter|year)\b)/g, "1");
}
// a number is all of what was said: never the end of a longer one, nor what follows a decimal point
const NUMBER = "(\\d{1,4}(?:p\\d+)?)(?![\\dp])", COUNT = "(\\d{1,3})(?![\\dp])";
const UNIT = { day: 1, week: 7, month: 30, quarter: 90, year: 365 };
const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const value = (s) => (s == null ? null : Number(s.replace("p", ".")));
const stretch = (n, unit) => (unit === "month" && value(n) === 12 ? 365 : Math.round(value(n) * UNIT[unit]));

const LINE = [
  // "over two months", "in 45 days", "past sixty days"; a "last" or "past" stretch is a period, below
  new RegExp(`\\b(over|more than|longer than|greater than|past|beyond|after|in|for|within|under|less than|fewer than|inside|inside of|at least|in under|in less than) ${NUMBER} (?:or more )?(day|week|month|quarter|year)s?\\b(?! ago)`),
  new RegExp(`\\b${NUMBER} (day|week|month|quarter|year)s? (?:or more |or longer )?(?:without|with no|with nothing|late|overdue|past|after|behind|since|goes by|go by|to pay)\\b`),
  new RegExp(`\\b(?:goes?|gone|going) ${NUMBER} (day|week|month|quarter|year)s?\\b`),
];
const SHARES = { half: 50, "a third": 33, "1 third": 33, "one third": 33, "a quarter": 25, "a fifth": 20, "one fifth": 20 };
// a share is of what a customer usually buys only where the words beside it say so: "half my day" is a share of nothing here
const OF_USUAL = "(?= (?:less|more|under|below|off|down|slower|smaller|as (?:much|many|often)|what|(?:of )?(?:what|their|his|her|its|the) (?:\\w+ )?(?:usual\\w*|normal\\w*|volume|orders?|amount|size|spend\\w*|they|he|she|it)|(?:of )?(?:usual|normal)))";
const SHARE = new RegExp(`\\b(${Object.keys(SHARES).join("|")})\\b${OF_USUAL}|\\b(?:by|down|off|drop\\w*|cut\\w*|to|in) (?:to |by |over |about |nearly |almost |more than )?(${Object.keys(SHARES).join("|")})\\b(?! (?:of )?(?:my|our|an?|the) )`);

/** What each of those is called where a list can't go by it: { days: "6 weeks", pct: "20%", top: "the top 10", period: "this quarter", weekday: "Monday" }, only those the sentence has. */
export const unitsSaid = (words) => figuresIn(words).called;
export const figuresSaid = (words) => figuresIn(words).figures;
function figuresIn(words) {
  const s = counted(words);
  const found = LINE.map((re) => re.exec(s)).find(Boolean), named = found && found.length > 3;
  const line = found ? { n: found[named ? 2 : 1], unit: found[named ? 3 : 2], under: named && /^(?:within|under|less|fewer|inside|in under|in less)/.test(found[1]) } : null;
  const pct = new RegExp(`(?<![\\dp])${NUMBER} (?:percent|pct)\\b`).exec(s), share = SHARE.exec(s);
  const top = new RegExp(`\\b(?:top|biggest|best|largest) ${COUNT}\\b(?! (?:day|week|month|year|percent))|\\b${COUNT} (?:top|biggest|best|largest)\\b`).exec(s);
  const period = new RegExp(`\\b(?:this|last|past|previous) (?:${NUMBER} )?(day|week|month|quarter|year)s?\\b`).exec(s);
  const day = new RegExp(`\\b(?:every|each|on|by) (${DAYS.join("|")})s?\\b`).exec(s);
  const back = period && !(period[2] === "day" && !period[1]) ? (period[1] ? stretch(period[1], period[2]) : UNIT[period[2]]) : null;
  const called = { ...(line ? { days: `${line.n.replace("p", ".")} ${line.unit}${line.n === "1" ? "" : "s"}` } : {}), ...(pct ? { pct: `${value(pct[1])}%` } : share ? { pct: share[1] ?? share[2] } : {}), ...(top ? { top: `the top ${value(top[1] ?? top[2])}` } : {}),
    ...(back ? { period: period[0] } : {}), ...(day ? { weekday: day[1][0].toUpperCase() + day[1].slice(1) } : {}) };
  return { called, figures: {
    days: line ? stretch(line.n, line.unit) : null,
    under: line?.under || null,
    pct: pct ? value(pct[1]) : share ? SHARES[share[1] ?? share[2]] : null,
    top: top ? value(top[1] ?? top[2]) : null,
    period: back,
    weekday: day ? DAYS.indexOf(day[1]) + 1 : /\b(?:every|each) (?:morning|day)\b|\bdaily\b/.test(s) ? "day" : null,
  } };
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = `(${MONTHS.map((m) => (m === "may" ? m : `${m}|${m === "september" ? "sept|sep" : m.slice(0, 3)}`)).join("|")})`;
const NTH = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30 };
const TENTHS = { twenty: 20, thirty: 30 }, NTHS = new RegExp(`\\b(?:(twenty|thirty) )?(${any(NTH)})\\b`, "g");
const two = (n) => String(n).padStart(2, "0"), dayOf = (y, m, d) => `${y}-${two(m)}-${two(d)}`, weekday = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
/** The nth of a weekday in a month (0 is Sunday); -1 is the last one in it. */
const nthOf = (y, m, day, n) => { if (n > 0) return 1 + ((day - weekday(y, m, 1) + 7) % 7) + (n - 1) * 7; const end = new Date(Date.UTC(y, m, 0)).getUTCDate(); return end - ((weekday(y, m, end) - day + 7) % 7); };
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return [Math.floor(n / 31), (n % 31) + 1];
}
/** Days people name and don't number, each by the year it falls in. */
const NAMED = [["(?:the )?new year(?:'?s)?(?: day| eve)?|(?:the )?(?:start|beginning|1(?:st|th)?) of (?:the|this) year", "the new year", () => [1, 1]], ["valentine(?:'?s)?(?: day)?", "Valentine's Day", () => [2, 14]], ["easter", "Easter", easter], ["memorial day", "Memorial Day", (y) => [5, nthOf(y, 5, 1, -1)]],
  ["independence day", "July 4", () => [7, 4]], ["veterans?'?s? day", "Veterans Day", () => [11, 11]], ["mother'?s'? day", "Mother's Day", (y) => [5, nthOf(y, 5, 0, 2)]], ["father'?s'? day", "Father's Day", (y) => [6, nthOf(y, 6, 0, 3)]],
  ["black friday", "Black Friday", (y) => [11, nthOf(y, 11, 4, 4) + 1]], ["labou?r day", "Labor Day", (y) => [9, nthOf(y, 9, 1, 1)]], ["halloween", "Halloween", () => [10, 31]], ["thanksgiving", "Thanksgiving", (y) => [11, nthOf(y, 11, 4, 4)]], ["(?:christmas|xmas)(?: day| eve)?", "Christmas", () => [12, 25]],
  ["(?:the )?spring", "spring", () => [3, 1]], ["(?:the )?summer", "summer", () => [6, 1]], ["(?:the )?(?:fall|autumn)", "fall", () => [9, 1]], ["(?:the )?winter", "winter", () => [12, 1]]];
const LAST_YEAR = "last year|the year before|a year ago|this year", YEAR = `(?: (?:of |in )?(20\\d\\d|${LAST_YEAR}))?`;
const SINCE = new RegExp(`\\bsince (?:(?:the )?(?:very )?(?:start|beginning|first|1st|1) of |(?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:of )?|last |early (?:in )?)?${MONTH}(?: (?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?!\\d))?${YEAR}\\b`);
const SINCE_NAMED = NAMED.map(([re, name, on]) => [new RegExp(`\\bsince (?:(?:last|this) )?(?:${re})${YEAR}(?![\\w'])`), name, on]);
const DATED = "\\b(since|before|after|until|till|from|by|on|in|for|during|of) ";
export const datesSaid = (words) => String(words ?? "")
  .replace(new RegExp(`${DATED}(\\d{1,2})[/-](\\d{1,2})(?:[/-]((?:20)?\\d\\d))?(?![\\d/-])`, "gi"), (all, how, m, d, y) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${how} ${MONTHS[m - 1]} ${Number(d)}${y ? ` ${y.length === 2 ? `20${y}` : y}` : ""}` : all))
  .replace(/\bsince q([1-4])\b/gi, (_, q) => `since ${MONTHS[(q - 1) * 3]}`).replace(/\bsince (20\d\d)\b/gi, "since january $1")
  .replace(/\bsince (a|\d+|two|three|four|five|six|couple(?: of)?|few) ((?:day|week|month)s?) ago\b/gi, "in $1 $2");
export function sinceSaid(words, end) {
  if (!end) return null;
  // "march '25" is a year and "march 25" a day; "may first" is said as "may 1st"
  const s = fold(String(words ?? "").replace(/['’](\d\d)\b(?!\s*(?:st|nd|rd|th|s)\b)/g, " 20$1")).replace(NTHS, (_, tens, n) => `${(TENTHS[tens] ?? 0) + NTH[n]}th`), last = Number(end.slice(0, 4));
  const yearSaid = (said) => (said == null ? null : /^20/.test(said) ? Number(said) : said === "this year" ? last : last - 1);
  const named = SINCE_NAMED.map(([re, name, on]) => ({ m: re.exec(s), name, on })).find((x) => x.m);
  const m = named?.m ?? SINCE.exec(s);
  if (!m) return null;
  // "since last june", said in June, is not this one
  const said = yearSaid(named ? m[1] : m[4]), month = named ? null : MONTHS.findIndex((x) => x.startsWith(m[2].slice(0, 3))) + 1, d = named ? null : Number(m[1] ?? m[3] ?? 1);
  const on = (y) => (named ? dayOf(y, ...named.on(y)) : dayOf(y, month, d)), ago = on(last) > end || (/^since last /.test(m[0]) && on(last).slice(0, 7) === end.slice(0, 7)), year = said ?? last - (ago ? 1 : 0), day = on(year);
  if (!named && (d < 1 || d > new Date(Date.UTC(year, month, 0)).getUTCDate())) return null;
  const called = named ? named.name : `${MONTHS[month - 1][0].toUpperCase()}${MONTHS[month - 1].slice(1)}${m[1] || m[3] ? ` ${d}` : ""}`;
  return day <= end ? { day, words: m[0], name: said ? `${called}${/\d$/.test(called) ? "," : ""} ${year}` : called, rest: s.replace(m[0], " ") } : null;
}
