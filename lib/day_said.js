/**
 * A day, as every screen says it: the month and the day, and the year whenever it isn't this one, so a file from last
 * year never reads as this week's (docs/build/HANDS.md, "How old your files are").
 *
 *   dayShort(iso, now)  "Jun 5", or "Jun 5, 2025"     now: today, or the day the page counts to; not given, the year is said
 *   dayLong(iso, now)   "June 5", for a note somebody reads
 *   staleOf(ont, today) { day, days } where the files stopped longer ago than this business ever goes between invoices;
 *                       null where they are as fresh as they usually are
 *
 * Browser-safe, pure.
 */
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const said = (names, iso, now) => `${names[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}${now && iso.slice(0, 4) === String(now).slice(0, 4) ? "" : `, ${iso.slice(0, 4)}`}`;
export const dayShort = (iso, now) => said(SHORT, iso, now);
export const dayLong = (iso, now) => said(LONG, iso, now);

const DAY = 86400000, no = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY);
/** Two weeks is the least: an owner who sends a file every other Friday is never told it is old. */
const LEAST = 14, TIMES = 2, YEAR = 365;
export function staleOf(ont, today) {
  if (!ont?.asOf || !today) return null;
  const end = no(ont.asOf), days = no(today) - end, on = [...new Set(ont.things("order").map((o) => o.date).filter((d) => d && d <= ont.asOf && end - no(d) <= YEAR))].map(no).sort((a, b) => a - b);
  const longest = on.slice(1).reduce((m, d, i) => Math.max(m, d - on[i]), 0);
  return days > Math.max(LEAST, TIMES * longest) ? { day: ont.asOf, days } : null;
}
