/**
 * Values an owner half says in a sheet (docs/build/BUILDER.md, section 9): a month with no day, a day with no year, "10M". Each is read only where one
 * thing settles what is missing, the day or the year that was taken is said, and what they wrote is kept beside it.
 *
 *   halfDay(v, { way, years })    { month: "2026-11" } | { day: "2026-12-16" } | { say } | null: none of these, so it is no half day. years: those the
 *                                 other dates have; way: "d" where the column writes the day first
 *   endOf("2026-11", "last")      the first or the last day of a month
 *   letterOf("10M")               { letter: "M", n: 10 } or null: a number with a letter for its size, which people use for two sizes
 *   unitOf("2 cans")              { n: 2, unit: "cans" } or null: a number with a word of its own beside it
 *   settingsIn(cells)             [{ label, value }] where a line says what the work goes by ("setup $45, smallest order 100"), or null
 *   dayAfter("done 2/20")         { word: "done", rest: "2/20" }: a day with a word before it that leaves it the day it is, or null
 *   placeSaid("column 7")         6: a column named by where it stands, or null
 * Pure.
 */
import { dayIn } from "../ontology.js";

const NAMES = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WORD = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const two = (n) => String(n).padStart(2, "0"), ofName = (s) => NAMES.indexOf(s.slice(0, 3).toLowerCase()) + 1, andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const MONTH_YEAR = new RegExp(`^${WORD}[\\s,-]*((?:19|20)\\d\\d)$`, "i"), MONTH_SHORT = new RegExp(`^${WORD}\\s*['\u2018\u2019](\\d\\d)$`, "i"), YEAR_FIRST = /^((?:19|20)\d\d)[/-](\d\d?)$/, YEAR_LAST = /^(\d\d?)[/-]((?:19|20)\d\d)$/;
const MONTH_DAY = new RegExp(`^${WORD}[\\s-]*(\\d\\d?)(?:st|nd|rd|th)?$`, "i"), DAY_MONTH = new RegExp(`^(\\d\\d?)(?:st|nd|rd|th)?[\\s-]*${WORD}$`, "i"), SLASHED = /^(\d\d?)[/-](\d\d?)$/;

export function halfDay(given, { way = null, years = [] } = {}) {
  const v = String(given ?? "").replace(/\s+/g, " ").trim(); let x;
  const month = (y, m) => (m >= 1 && m <= 12 ? { month: `${y}-${two(m)}` } : null);
  if ((x = MONTH_YEAR.exec(v))) return month(x[2], ofName(x[1]));
  if ((x = MONTH_SHORT.exec(v))) return month(`20${x[2]}`, ofName(x[1]));
  if ((x = YEAR_FIRST.exec(v))) return month(x[1], +x[2]);
  if ((x = YEAR_LAST.exec(v))) return month(x[2], +x[1]);
  let m, d;
  if ((x = MONTH_DAY.exec(v))) [m, d] = [ofName(x[1]), +x[2]]; else if ((x = DAY_MONTH.exec(v))) [m, d] = [ofName(x[2]), +x[1]];
  else if ((x = SLASHED.exec(v))) { const [a, b] = [+x[1], +x[2]]; [m, d] = a > 12 || (way === "d" && b <= 12) ? [b, a] : [a, b]; } else return null;
  // 2024 has every day there is: whether the day is one at all, whatever the year
  if (!dayIn(`2024-${two(m)}-${two(d)}`, null)) return null;
  // "12/26" in a list of 2026 may as well be December 2026
  if (years.some((y) => +y % 100 === d || (+y + 1) % 100 === d)) return { say: `could be a day or a month of 20${two(d)}` };
  if (years.length !== 1) return { say: years.length ? `has no year, and the other dates here are in ${andList(years)}` : "has no year, and no other date here says one" };
  const day = `${years[0]}-${two(m)}-${two(d)}`; return dayIn(day, null) === day ? { day } : { say: `isn't a day in ${years[0]}` };
}
export const endOf = (month, which) => (which === "last" ? new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).toISOString().slice(0, 10) : `${month}-01`);
export function letterOf(v) { const x = /^\(?\s*(-?)\s*\$?\s*(-?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?)\s*(k|mm?)\s*\)?$/i.exec(String(v ?? "").trim()), n = x && x[2] !== "" ? Number(`${x[1]}${x[2]}`.replace(/,/g, "").replace(/^--/, "")) : NaN; return Number.isFinite(n) ? { letter: x[3].toUpperCase(), n: /^\(/.test(String(v).trim()) ? -Math.abs(n) : n } : null; }
export function unitOf(v) { const x = /^(-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(\p{L}[\p{L}.]{0,15})$/u.exec(String(v ?? "").trim()); return !x || /^(?:st|nd|rd|th|am|pm|or|x)\.?$/i.test(x[2]) ? null : { n: Number(x[1].replace(/,/g, "")), unit: x[2] }; }
const GOES = /\b(?:set-?\s?up|min(?:imum)?|smallest|largest|max(?:imum)?|least|mark-?\s?up|margin|waste|scrap|spoilage|overhead|tax|freight|shipping|rates?|labou?r|deposit|lead time|turnaround|rush|discount|surcharge|fees?|charge|wages?|cost of|price of)\b/i;
const PAIR = /^([\p{L}][\p{L}\s.&'\/()-]{1,40}?)\s*([:=]|\bis\b|\bat\b)?\s*(\$?\s?-?\d[\d,]*(?:\.\d+)?\s*(?:%|(?:\/\s?|per\s|an?\s)?[\p{L}]{1,8}\.?)?)$/iu;
/** One "setup $45": { label, value, sure }, sure where it says a unit or has a mark between. */
const pairIn = (s) => { const x = PAIR.exec(s.trim()); return x && x[1].trim().split(/\s+/).length < 6 && !new RegExp(`^${WORD}$`, "i").test(x[1].trim()) ? { label: x[1].trim(), value: x[3].trim(), sure: Boolean(x[2]) || /[$%]|\p{L}/u.test(x[3]) } : null; };
/** "Rush adds" and "25%", a name and its figure in two boxes. */
export const pairsIn = (cells) => { const f = cells.map((c) => String(c ?? "").trim()).filter(Boolean), one = f.length === 2 && !/\d/.test(f[0]) ? pairIn(`${f[0].replace(/[:=]\s*$/, "")}: ${f[1]}`) : null; return one ? [{ label: one.label, value: one.value }] : null; };
export function settingsIn(cells) {
  const f = cells.map((c) => String(c ?? "").replace(/\s+/g, " ").trim()).filter(Boolean); if (!f.length || f.length > 12) return null;
  let pairs = f.flatMap((c) => c.split(/\s*(?:;|,(?!\d{3}\b)|\band\b)\s*/i).filter(Boolean).map(pairIn));
  // the name in one box and the figure in the next
  if (pairs.includes(null)) { if (f.length % 2) return null; pairs = f.flatMap((c, i) => (i % 2 ? [] : [/\d/.test(c) ? null : pairIn(`${c.replace(/[:=]\s*$/, "")}: ${f[i + 1]}`)])); }
  return pairs.includes(null) || !pairs.some((p) => GOES.test(p.label)) || (pairs.length === 1 && !pairs[0].sure) ? null : pairs.map(({ label, value }) => ({ label, value }));
}
const OTHER = /^(?:cancel|delay|postpon|miss|skip|void|refus|reject|mov|revis|chang|expect|promis|schedul|need|reset|not|un)/i, SAYS = /^(?:done|ok|okay|sent|paid|in|out|on|due|ready|built|cut|rec'?d|gone|made|ran|run|shut|left|new|sold|did|complete|[a-z]{2,12}ed)$/i;
/** "Not 2/20", "before 2/20" and "moved 2/20" say another day or none: those stay as they are written. */
export function dayAfter(v) { const x = /^([a-z']{2,14}(?:\s+(?:on|in|out|up|off))?)\s*[:.,-]?\s+(\S.*)$/i.exec(String(v ?? "").replace(/\s+/g, " ").trim()), w = x?.[1].split(" ")[0]; return x && SAYS.test(w) && !OTHER.test(w) && /^\d|^[a-z]{3,9}\.?\s*\d/i.test(x[2]) ? { word: x[1], rest: x[2] } : null; }
/** What each letter can stand for. M is a thousand in print and paper, and a million to most others. */
export const SIZES = { K: [1000], M: [1000, 1000000], MM: [1000000] };
export function placeSaid(h) {
  const x = /^col(?:umn)?\.?(?:\s*#?\s*(\d{1,3})|\s+#?([a-z]{1,2}))(?:\s*,?\s*(?:with\s+)?no heading)?$/i.exec(String(h ?? "").trim()); if (!x) return null;
  return x[1] ? (+x[1] > 0 ? +x[1] - 1 : null) : [...x[2].toUpperCase()].reduce((t, c) => t * 26 + c.charCodeAt(0) - 64, 0) - 1;
}
