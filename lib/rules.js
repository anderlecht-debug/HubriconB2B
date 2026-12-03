/**
 * Hubris's rules: each threshold a find rests on, named once, with the plain sentence the screens
 * show the owner (docs/build/SPEC.md section 7, "Rules are named constants"). These are starting
 * values; a change to one is logged in docs/build/DECISIONS.md.
 */
export const RULES = {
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
};
