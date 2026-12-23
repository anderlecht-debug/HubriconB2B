// The paid screen for a distributor (start.html #paid-tree), the parts it needs only once the card is paid, so /start's
// first screen never fetches them (scripts/start-page.test.mjs holds its budget): the payment's details, as any payment
// confirmation gives them.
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
 * What a payment confirmation says, as [label, value] pairs: the day it was paid, the day of the next payment, and the
 * email it is under when the page may show it. No figure: the price is written at Stripe's checkout and on its receipt,
 * never on the site. Without a known day the two dates are left out.
 */
export function details(savedAt, email) {
  const t = Number(savedAt), known = Number.isFinite(t) && t > 0;
  return [...(known ? [["Paid on", dayOf(t)], ["Next payment", dayOf(nextMonth(t))]] : []), ...(email ? [["Email", String(email)]] : [])];
}
