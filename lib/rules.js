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
};

