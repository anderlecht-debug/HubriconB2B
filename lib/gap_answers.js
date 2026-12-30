/**
 * What a customer can say when they are asked (docs/build/HANDS.md), and how long each answer holds: the buttons on Today
 * (lib/today_panes.js) and what they keep (lib/today_press.js) are read from here, so the two never differ.
 *
 *   ANSWERS[kind]   [{ key, words, days, waits }]   days: how long until Today raises it again. waits: they are still to
 *                   come back to you, so it stands under Waiting on them; the rest is handled
 *   unpaidNote(work, on)   the words of a note about unpaid invoices, with the ones ticked in it (lib/gap_work.js unpaid)
 *   ABOUT[kind]     what the action on the map calls it (lib/ontology.js heard_from)
 *
 * The days are a judgement, not a measurement: two weeks for a bill to be put right, a week for somebody to come back to you, four weeks for a slow month, a
 * quarter for somebody who buys elsewhere now. The day is on the row, and the owner can move it. Browser-safe, pure.
 */
import { dayLong } from "./day_said.js";

const NONE = { key: "none", words: "No answer yet", days: 7, waits: true };
export const ANSWERS = {
  quiet: [{ key: "coming", words: "Order's coming", days: 7, waits: true }, { key: "slow", words: "Slow right now", days: 28 }, { key: "elsewhere", words: "Buying elsewhere", days: 90 }, NONE],
  unpaid: [{ key: "paying", words: "Paying this week", days: 7, waits: true }, { key: "wrong", words: "Something's wrong with it", days: 7, waits: true }, NONE],
  dropped: [{ key: "again", words: "Ordering again", days: 28, waits: true }, { key: "elsewhere", words: "Buying elsewhere", days: 90 }, { key: "not_now", words: "Don't need it now", days: 90 }, NONE],
  // from a list of their own: a customer, or a supplier, with nothing wrong that Today knows of
  talk: [{ key: "coming", words: "Order's coming", days: 7, waits: true }, { key: "back", words: "They'll get back to me", days: 3, waits: true }, { key: "nothing", words: "Nothing right now", days: 28 }, NONE],
  supply: [{ key: "on_it", words: "They're on it", days: 7, waits: true }, { key: "back", words: "They'll get back to me", days: 3, waits: true }, { key: "settled", words: "It's settled", days: 28 }, NONE],
};
/** How long a wrong bill or invoice has to be put right before Today asks about it again. */
export const FIX_DAYS = 14;
export const ABOUT = { quiet: "an order", unpaid: "paying", dropped: "an item", talk: "an order" };
/** Each kind of row by the name Today gives it. */
export const NAMED = { quiet: "Gone quiet", unpaid: "Behind on paying", dropped: "Stopped an item", talk: "From your list", supply: "A supplier to ask", cost_up: "Cost went up", not_arrived: "Never came", billed_twice: "Billed twice", invoiced_twice: "Invoiced twice", far_off: "Invoice looks wrong", cost_off: "Bill looks wrong",
  job_late: "Job is late", not_invoiced: "Not invoiced", no_answer: "Quote not answered", no_order: "Said yes, no order", job: "Job to finish", quote: "Quote waiting", stock: "Running low", sheet: "On your sheet" };

const cents = (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** The note about what is past due, with the invoices in it that are ticked; "" with none ticked, since it would say nothing. The browser writes it again from the same words. */
export function unpaidNote(w, on) {
  if (!on.length) return "";
  return `${w.note.open} ${on.length === 1 ? "This invoice is" : "These invoices are"} ${on.every((i) => i.due) ? "past due" : "still open"} with us:\n\n${on.map((i) => `${i.no ? `Invoice ${i.no}` : "Invoice"}, ${dayLong(i.day, w.now)}${i.due ? `, due ${dayLong(i.due, w.now)}` : ""}: ${cents(i.usd)}${i.off ? ` after your credit of ${cents(i.off)}` : ""}`).join("\n")}\n${on.length > 1 ? `\n${cents(on.reduce((t, i) => t + i.usd, 0))} in all.\n` : ""}\n${w.note.close}`;
}
