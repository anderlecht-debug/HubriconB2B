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
 *   sinceSaid(words, end) -> { day, words } for "since March", "since the 1st of April", "since March 15": the day it means, the last one
 *     that is not after `end`, the day the files run to, and the words that said it; null where the sentence names no month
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

export function figuresSaid(words) {
  const s = counted(words);
  const found = LINE.map((re) => re.exec(s)).find(Boolean), named = found && found.length > 3;
  const line = found ? { n: found[named ? 2 : 1], unit: found[named ? 3 : 2], under: named && /^(?:within|under|less|fewer|inside|in under|in less)/.test(found[1]) } : null;
  const pct = new RegExp(`(?<![\\dp])${NUMBER} (?:percent|pct)\\b`).exec(s), share = SHARE.exec(s);
  const top = new RegExp(`\\b(?:top|biggest|best|largest) ${COUNT}\\b(?! (?:day|week|month|year|percent))|\\b${COUNT} (?:top|biggest|best|largest)\\b`).exec(s);
  const period = new RegExp(`\\b(?:this|last|past|previous) (?:${NUMBER} )?(day|week|month|quarter|year)s?\\b`).exec(s);
  const day = new RegExp(`\\b(?:every|each|on|by) (${DAYS.join("|")})s?\\b`).exec(s);
  const back = period && !(period[2] === "day" && !period[1]) ? (period[1] ? stretch(period[1], period[2]) : UNIT[period[2]]) : null;
  return {
    days: line ? stretch(line.n, line.unit) : null,
    under: line?.under || null,
    pct: pct ? value(pct[1]) : share ? SHARES[share[1] ?? share[2]] : null,
    top: top ? value(top[1] ?? top[2]) : null,
    period: back,
    weekday: day ? DAYS.indexOf(day[1]) + 1 : /\b(?:every|each) (?:morning|day)\b|\bdaily\b/.test(s) ? "day" : null,
  };
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = `(${MONTHS.map((m) => (m === "may" ? m : `${m}|${m === "september" ? "sept|sep" : m.slice(0, 3)}`)).join("|")})`;
const SINCE = new RegExp(`\\bsince (?:(?:the )?(?:start|beginning|first|1st|1) of |(?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:of )?|last )?${MONTH}(?: (?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?!\\d))?(?: (?:of )?(20\\d\\d))?\\b`);
export function sinceSaid(words, end) {
  const m = SINCE.exec(fold(String(words ?? "")));
  if (!m || !end) return null;
  const month = MONTHS.findIndex((x) => x.startsWith(m[2].slice(0, 3))) + 1, d = Number(m[1] ?? m[3] ?? 1), two = (n) => String(n).padStart(2, "0"), on = (y) => `${y}-${two(month)}-${two(d)}`;
  const day = m[4] ? on(m[4]) : on(Number(end.slice(0, 4)) - (on(end.slice(0, 4)) > end ? 1 : 0));
  return d >= 1 && d <= new Date(Date.UTC(Number(day.slice(0, 4)), month, 0)).getUTCDate() && day <= end ? { day, words: m[0] } : null;
}
