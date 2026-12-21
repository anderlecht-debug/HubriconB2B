// The paid screen for a distributor (start.html #paid-tree), the parts it needs only once the card is paid, so /start's
// first screen never fetches them (scripts/start-page.test.mjs holds its budget): the paid line with its dates,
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

/** A month's days, from the day the card was paid (data/offer.json month_days and lib/checkout.js MONTH_DAYS hold the same). */
export const FIRST_MONTH_DAYS = 30;
const DAY_MS = 86400000;

/** A day after signing, as a Texas owner reads it: "January 8, 2027". */
const dayOf = (t, n = 0) => new Date(t + n * DAY_MS).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Chicago" });

/**
 * The paid line with its dates, from the day the card was paid: the plan renews each month until it is cancelled. No
 * figure: the price is written at Stripe's checkout and on its receipt, never on the site. Null when the day is not
 * known, and the page says its plain line (lib/start.js PAID_LINE).
 */
export function dated(savedAt) {
  const t = Number(savedAt);
  if (!Number.isFinite(t) || t <= 0) return null;
  return `Paid on ${dayOf(t)}. Your plan renews each month, next on ${dayOf(t, FIRST_MONTH_DAYS)}. Cancel online any time.`;
}

/** The four things Hubris does, as the demo names them (lib/demo.js BUILT; scripts/start-page.test.mjs holds them together). */
export const BUILDS = [
  ["Your prices and payments", "Every price behind your costs, and every invoice paying late, on a list for you."],
  ["Your quiet customers", "The accounts slipping away, listed while there's time to call."],
  ["Built your way", "Your lists are ready the first morning, from what you tell us and what your customers buy. Need more? Ask in your own words."],
  ["Your results", "What Hubris built, and what it brought you, checked on your own invoices."],
];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Beside the button: what pressing it starts, the four things, each in a line. */
export function buildsHtml() {
  return `<p class="label">What Hubris builds from your invoices</p><ol class="scope" style="margin-top: var(--s-3)">`
    + BUILDS.map(([t, l], i) => `<li><b>0${i + 1} ${esc(t)}.</b> ${esc(l)}</li>`).join("") + `</ol>`;
}
