/**
 * What a customer can say when they are asked (docs/build/HANDS.md), and how long each answer holds: the buttons on Today
 * (lib/today_panes.js) and what they keep (lib/today_press.js) are read from here, so the two never differ.
 *
 *   ANSWERS[kind]   [{ key, words, days, waits }]   days: how long until Today raises it again. waits: they are still to
 *                   come back to you, so it stands under Waiting on them; the rest is handled
 *   ABOUT[kind]     what the action on the map calls it (lib/ontology.js heard_from)
 *
 * The days are a judgement, not a measurement: a week for somebody to come back to you, four weeks for a slow month, a
 * quarter for somebody who buys elsewhere now. The day is on the row, and the owner can move it. Browser-safe, pure.
 */
const NONE = { key: "none", words: "No answer yet", days: 7, waits: true };
export const ANSWERS = {
  quiet: [{ key: "coming", words: "Order's coming", days: 7, waits: true }, { key: "slow", words: "Slow right now", days: 28 }, { key: "elsewhere", words: "Buying elsewhere", days: 90 }, NONE],
  unpaid: [{ key: "paying", words: "Paying this week", days: 7, waits: true }, { key: "wrong", words: "Something's wrong with it", days: 7, waits: true }, NONE],
  dropped: [{ key: "again", words: "Ordering again", days: 28, waits: true }, { key: "elsewhere", words: "Buying elsewhere", days: 90 }, { key: "not_now", words: "Don't need it now", days: 90 }, NONE],
};
export const ABOUT = { quiet: "an order", unpaid: "paying", dropped: "an item" };
/** Each kind of row by the name Today gives it. */
export const NAMED = { quiet: "Gone quiet", unpaid: "Behind on paying", dropped: "Stopped an item", cost_up: "Cost went up", not_arrived: "Never came", billed_twice: "Billed twice", invoiced_twice: "Invoiced twice", far_off: "Price looks wrong", cost_off: "Cost looks wrong",
  job_late: "Job is late", not_invoiced: "Not invoiced", no_answer: "Quote not answered", no_order: "Said yes, no order" };
