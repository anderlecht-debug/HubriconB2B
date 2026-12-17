/**
 * Hubris's rules: each threshold a find rests on, named once, with the plain sentence the screens
 * show the owner (docs/history/SPEC.md section 7, "Rules are named constants"). These are starting
 * values; a change to one is logged in docs/history/DECISIONS.md.
 */
export const RULES = {
  ITEM_STOPPED: {
    minTimes: 3, timesGap: 2, minDays: 21,
    says: "I say an account stopped buying an item when it bought it at least 3 times in the last year and has now gone more than twice its usual gap, and at least 21 days, without it.",
  },
  ITEM_LESS: {
    days: 90, under: 0.7,
    says: "I say an account is buying less of an item when what it spent on it in the last 90 days is under 70% of the 90 days before.",
  },
  SLIPPING_LATE: {
    minOrdersInYear: 5, lateTimesGap: 1.5,
    says: "I call an account late when it has gone one and a half times its usual gap without an order, and it ordered at least 5 times in the last year.",
  },
  SLIPPING_LESS: {
    recent: 3, before: 9, under: 0.7,
    says: "I call an account slipping when its last three orders average under 70% of the nine before them.",
  },
  LAPSED: {
    timesGap: 3, minDays: 60,
    says: "I call an account lapsed when it has gone three times its usual gap and at least 60 days without an order, longer than any gap it has gone before, counted to your file's last date.",
  },
  STALE_PRICE: {
    months: 12, othersRose: 0.03,
    says: "I call a price left behind when an account has paid the same price for a product for 12 months while what your other accounts pay for it has risen 3% or more.",
  },
  SLOW_PAYER: {
    invoices: 6, daysPastTerms: 15, defaultTerms: 30,
    says: "I call an account a slow payer when, over its last six invoices, it pays in a middle of 15 days or more past its terms.",
  },
  STALE_PRICE_COST: {
    months: 12, costRose: 0.03,
    says: "I call a price left behind when an account's price for a product has not changed in 12 months while what that product costs you has risen 3% or more.",
  },
  SMALL_DROP: {
    of: 6, under: 3,
    says: "I call a delivery a small drop when the order's margin is under what the delivery costs, in three of the account's last six deliveries.",
  },
  REBATE: {
    days: 60,
    says: "I call a rebate unclaimed when a quarter's purchases from a supplier passed the tier you told me about and no credit came within 60 days.",
  },
  SUPPLIER_CREEP: {
    rose: 0.03, withinDays: 90,
    says: "I flag a supplier when its cost for a product rose 3% or more in the last 90 days and stayed there.",
  },
  COST_TO_SERVE: {
    months: 6, moneyRate: 0.08,
    says: "I call an account costly to serve when, over six months, its margin is less than what delivering to it and waiting for its money cost you.",
  },
  TOOL_STOPPED: {
    afterCycles: 1.5,
    says: "I count a tool as cancelled when its charge has not come for one and a half of its cycles, and count every month since in full.",
  },
  FIRST_RUN_BAR: {
    yearlyUsd: 12000,
    says: "I offer a walkthrough only when the middle of what I find is $12,000 a year or more.",
  },
};

/**
 * What each kind of find is worth, as a share of the money at stake: the one assumption that makes
 * its range. Estimates are ranges, never a point, and round down.
 */
export const WORTH = {
  slipping: { low: 0.25, high: 0.5, assumption: "if the reminder brings it back to its rhythm for a quarter to half of its usual year" },
  slipping_less: { low: 0.25, high: 0.5, assumption: "if a quarter to half of what it stopped buying comes back" },
  lapsed: { low: 0.1, high: 0.33, assumption: "if one in ten to one in three accounts like this comes back" },
  stale_price: { low: 0.5, high: 1, assumption: "if half to all of these accounts take the current price" },
  slow_payer: { low: 0.05, high: 0.1, assumption: "the cost of the cash it keeps waiting, at 5% to 10% a year" },
  small_drop: { low: 0.5, high: 1, assumption: "if half to all of the shortfall is closed with a minimum order or a delivery fee" },
  rebate: { low: 1, high: 1, assumption: "the credit the supplier's own tier owes, once claimed" },
  price_creep: { low: 0.25, high: 0.5, assumption: "if a word with the supplier or one other quote takes back a quarter to half of the rise" },
  cost_to_serve: { low: 0.5, high: 1, assumption: "if half to all of the loss is closed by a minimum order, a delivery fee or a new price" },
  tool: { low: 1, high: 1, assumption: "the charge on your statement, once Hubricon does that job and you cancel it" },
};

/**
 * What a reminder to a late account (a slipping find) says instead of a dollar range, on its call, on Today and in the
 * readings. The estimation scientist found (2026-12-13, a public store's held-out order history, "Online Retail II")
 * that the slipping rule flags late orders that mostly come anyway: 92% of flagged accounts ordered again within 185
 * days and 48% within 30, and the data caps a reminder near 13.6% of a year [4.0%, 22.9%], not the quarter to half of
 * a year WORTH.slipping assumes. So no range is called until held-back accounts measure one; it counts only above what
 * late accounts order with no note (lib/agent.js cohortResult), and at most its usual 30 days.
 */
export const NO_RANGE = "No dollar range: it counts only above what late accounts order with no note, and at most its usual 30 days.";

/** The kinds credited as a cohort, a month's calls of the kind together, never one by one (lib/agent.js settleCohorts). */
export const COHORT_KINDS = ["slipping", "lapsed", "item_stopped", "cross_sell"];
