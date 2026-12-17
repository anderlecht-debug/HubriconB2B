// The paid screen for a distributor (start.html #paid-tree), the parts it needs only once the card is saved, so /start's
// first screen never fetches them (scripts/start-page.test.mjs holds its budget): the first month's line with its dates,
// and what Hubris builds from the invoices, beside setup's one button.
//
// How the screen goes (assets/start.js checkPayment, route "tree"), its notes kept here so the first screen does not
// carry them:
// - A distributor's setup is the owner app's three panels (01 sales, 02 bank, 03 rules), so the page leads there with
//   one button and asks for no file itself; an export this browser read goes with them (carryExport).
// - On the Meet the button goes straight into setup, with the sitting the server gave for this card page
//   (lib/sitting.js), kept in this browser for the owner app to find. Only for a card page this browser opened
//   itself. Without one (a visit hours later) the app asks for their email and sends the sign-in link, and the line
//   under the button says so.
// - Stripe's own message can make the business a moment before the page asks, its note not yet written, and the
//   answer then carries no sitting: in the minutes after the card is saved, it is asked once more.
// - The export they read goes with them into setup, and the line says so before the button is there to press. With
//   no sitting, and none still being asked for, nothing can be carried, so nothing of the reading is kept either.

/** A month's days, and the day after it began by which a month is decided (data/offer.json and lib/forest.js hold the same two; scripts/start-page.test.mjs checks). */
export const FIRST_MONTH_DAYS = 30;
export const LATEST_DAY = 75;
export const FEE_USD = 1000;
const DAY_MS = 86400000;

/** A day after signing, as a Texas owner reads it: "January 8, 2027". */
const dayOf = (t, n = 0) => new Date(t + n * DAY_MS).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Chicago" });

/**
 * The first month's line with its dates, from the day the card was saved: the first $1,000 covers the first 30 days, and
 * after that a month is paid only once Hubris has made the client $1,000 in it (docs/history/SPEC.md section 0.11). Null
 * when the day is not known, and the page says its plain line (lib/start.js PAID_LINE).
 */
export function dated(savedAt) {
  const t = Number(savedAt);
  if (!Number.isFinite(t) || t <= 0) return null;
  const fee = `$${FEE_USD.toLocaleString("en-US")}`;
  return `${fee} paid on ${dayOf(t)}. It covers your first month, to ${dayOf(t, FIRST_MONTH_DAYS)}. After that, you only pay in a month Hubris has brought you ${fee} in sales or savings.`;
}

/** The five things Hubris builds, as the demo names them (lib/demo.js BUILT; scripts/start-page.test.mjs holds them together). */
export const BUILDS = [
  ["Your ordering page", "Your customers reorder from their phone in two taps. Nobody types an order again."],
  ["Your win-back notes", "The account that's slipping hears from you before it's gone."],
  ["Your prices and payments", "Last year's prices brought up to date, and late invoices chased, politely."],
  ["Your Record", "Every note and new price, and what it earned you, checked on your own invoices."],
  ["Built your way", "Your lists are ready the first morning, from what you tell us and what your customers buy. Use Claude or ChatGPT? Ask it for more, in your own words."],
];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Beside the button: what pressing it starts, the five things, each in a line. */
export function buildsHtml() {
  return `<p class="label">What Hubris builds from your invoices</p><ol class="scope" style="margin-top: var(--s-3)">`
    + BUILDS.map(([t, l], i) => `<li><b>0${i + 1} ${esc(t)}.</b> ${esc(l)}</li>`).join("") + `</ol>`;
}
