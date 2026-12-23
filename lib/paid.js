// The paid screen for a distributor (start.html #paid-tree), the parts it needs only once the card is paid, so /start's
// first screen never fetches them (scripts/start-page.test.mjs holds its budget): the paid line with its dates,
// and what happens next, under setup's one button.
//
// How the screen goes (assets/start.js checkPayment, route "tree"), its notes kept here so the first screen does not
// carry them:
// - A distributor's setup is the owner app's three panels (01 sales, 02 bank, 03 rules), so the page leads there with
//   one button and asks for no file itself; an export this browser read goes with them (carryExport).
// - On the Meet the button goes straight into setup, with the sitting the server gave for this card page
//   (lib/sitting.js), kept in this browser for the owner app to find. Only for a card page this browser opened
//   itself. Without one (a visit hours later) the app asks for their email and sends a sign-in code, and the line
//   under the button says so.
// - Stripe's own message can make the business a moment before the page asks, its note not yet written, and the
//   answer then carries no sitting: in the minutes after the card is saved, it is asked once more.
// - The export they read goes with them into setup, and the line says so before the button is there to press. With
//   no sitting, and none still being asked for, nothing can be carried, so nothing of the reading is kept either.

/** The day the card is charged next: the same day of the next month, or that month's last day, as Stripe bills a monthly price. */
function nextMonth(t) {
  const [y, m, d] = new Date(t).toLocaleDateString("en-CA", { timeZone: "America/Chicago" }).split("-").map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Date.UTC(y, m, Math.min(d, last), 18);
}

/** A day, as a Texas owner reads it: "January 9, 2027". */
const dayOf = (t) => new Date(t).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Chicago" });

/**
 * The paid line with its dates, from the day the card was paid: the plan renews each month until it is cancelled. No
 * figure: the price is written at Stripe's checkout and on its receipt, never on the site. Null when the day is not
 * known, and the page says its plain line (lib/start.js PAID_LINE).
 */
export function dated(savedAt) {
  const t = Number(savedAt);
  if (!Number.isFinite(t) || t <= 0) return null;
  return `Paid on ${dayOf(t)}. Your plan renews each month, next on ${dayOf(nextMonth(t))}. Cancel online any time.`;
}

/** What happens once the button is pressed, in the owner's order (docs/foundation/COMPANY.md, "What the engineer does"). */
export const NEXT = [
  ["Send what you have", "The invoice export your books already make is enough to start."],
  ["See your business on one map", "Your customers, items, prices and orders, joined up from your own files."],
  ["Say what's missing", "In your own words. Hubris builds it around how you run."],
];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Under the button: what comes next, a row each, set as the booking page sets its form. */
export function nextHtml() {
  return `<p class="bk-label">What happens next</p><ul class="pt-next">` + NEXT.map(([t, l]) => `<li><b>${esc(t)}</b><span>${esc(l)}</span></li>`).join("") + `</ul>`;
}
