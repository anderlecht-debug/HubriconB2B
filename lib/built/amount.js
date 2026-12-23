/**
 * The one way a figure of a piece is said (docs/build/BUILDER.md, section 4): on its screen, on paper, in its spreadsheet, on Today and in reminders.
 * What is kept is said as it is kept, to its last decimal: a price of $0.0375 is no $0.04. What was worked out from it, a total above all, is said to
 * the cent. Money has two decimals at least, or none where it is whole.
 *
 *   keptSaid(n, least)   -> "0.0375"      dollars(n, { kept })  -> "$0.0375", "-$12.50", "$1,200"
 *   workedSaid(n)        -> "33.33"       worked(n)           -> 33.33, for a cell of a spreadsheet
 * Pure, and read three ways: by the server, by our own page, and as text put before the parts kit in a piece's closed frame. So it imports nothing,
 * and every export stands at the start of its line (assets/built-frame.js takes the word away).
 */
/** Without what a computer's own arithmetic leaves at the far end: 0.30000000000000004 is 0.3. */
const tidyNumber = (n) => Number(Number(n).toPrecision(14));
export const placesOf = (n) => { const [, d = "", e = "0"] = /^-?\d+(?:\.(\d+))?(?:e([-+]\d+))?$/.exec(String(tidyNumber(n))) ?? []; return Math.min(20, Math.max(0, d.length - Number(e))); };
export const rounded = (n, places) => { if (Math.abs(n) >= 1e15) return n; const x = tidyNumber(Math.abs(n)), up = Number(`${Math.round(tidyNumber(x * 10 ** places))}e-${places}`); return n < 0 && up ? -up : up; };
/** To the cent, or to the first two digits that aren't nought where that would say nothing at all of it. What is under a millionth is no figure but a leftover. */
export const worked = (n) => { if (!Number.isFinite(n) || Math.abs(n) < 1e-6) return Number.isFinite(n) ? 0 : n; const to = rounded(n, 2); return to || rounded(n, Math.min(12, 1 - Math.floor(Math.log10(Math.abs(n))))); };
/** As kept. Past twelve decimals nobody typed it: a third of something was worked out and then kept, and is said to four, or to its first two digits. */
const asKept = (n) => (placesOf(n) <= 12 ? tidyNumber(n) : rounded(n, 4) || rounded(n, Math.min(20, 1 - Math.floor(Math.log10(Math.abs(n))))));
const written = (n, least = 0) => { const d = placesOf(n), to = d ? Math.max(least, d) : 0; return n.toLocaleString("en-US", { minimumFractionDigits: to, maximumFractionDigits: to }); };
export const keptSaid = (n, least = 0) => written(asKept(Number(n)), least);
export const workedSaid = (n, least = 0) => written(worked(Number(n)), least);
export const dollars = (n, { kept = true } = {}) => { const said = (kept ? keptSaid : workedSaid)(Math.abs(n), 2); return `${n < 0 && /[1-9]/.test(said) ? "-" : ""}$${said}`; };
