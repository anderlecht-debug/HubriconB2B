/**
 * What a thing Hubris built can bring an owner, said as the result on their own numbers and not as the thing built.
 * Hagen, 2026-12-19: a month is counted from the value of whatever Hubris built for the owner, and only once it is
 * proven ("we want to nail everything to what already works"). So every built thing names its result here, and a
 * result counts toward a month's $1,000 only where the owner's files can show it beyond what would have come anyway.
 * The proving ground found which can, so far (docs/build/PROVING.md, round four): spending with a supplier that came
 * back down, and more taken in on what a customer already buys. A customer buying again is the largest result there
 * and is shown, not counted, until it has a proof of its own; reading the orders that follow a list counted 24 of 30
 * months in a world where nothing worked.
 *
 *   RESULTS                 each result: { said, counts, why } (why: how it is proven, or why it is not yet)
 *   resultOf(built)         the result a kept list (lib/own.js) brings, by the part it is made of; null for none
 *   counts(result)          whether that result counts toward a month today
 *
 * Pure. A new kind of thing built (lib/ontology.js, lib/tool.js) names its result here, once, for every owner.
 */

export const RESULTS = {
  spent_less: {
    said: "less spent with a supplier",
    counts: true,
    why: "Read on your supplier bills: what you pay under what it had gone up to when the list first showed it, never under what it cost before.",
  },
  more_per_sale: {
    said: "more taken in on what a customer already buys",
    counts: true,
    why: "Read on your invoices: what a customer pays above what it paid before the list showed it, past what your other customers' moved over the same days.",
  },
  customer_back: {
    said: "a customer buying again",
    counts: false,
    why: "Shown, not counted yet: your files can't tell a customer who came back from one who would have ordered anyway.",
  },
  cash_sooner: {
    said: "cash in sooner",
    counts: false,
    why: "Shown, not counted yet: it needs paid dates most exports leave out.",
  },
  stock_right: {
    said: "stock that doesn't run out",
    counts: false,
    why: "Shown, not counted yet: a sale kept by having stock can't be read off the files.",
  },
  time_back: {
    said: "time back for you and your team",
    counts: false,
    why: "Shown, not counted: hours are not sales or savings on your files.",
  },
};

const CUSTOMER_MEASURES = new Set(["days_since_order", "days_past_usual", "spend_change_pct", "last_order_usd", "days_since_item", "item_fit_pct", "item_pace_change_pct"]);
const CUSTOMER_READINGS = new Set(["slipping", "lapsed"]);

/** The result a kept list brings, by the part it is made of. */
export function resultOf(own) {
  if (!own || typeof own !== "object") return null;
  if (own.reading === "supplier_rises") return "spent_less";
  if (own.reading === "stale_prices" || own.query?.table === "prices") return "more_per_sale";
  if (own.reading === "slow_payers" || own.measure === "days_to_pay" || own.query?.table === "payments") return "cash_sooner";
  if (own.reading === "running_low" || own.measure === "days_of_stock" || own.query?.table === "stock") return "stock_right";
  if (CUSTOMER_READINGS.has(own.reading) || CUSTOMER_MEASURES.has(own.measure)) return "customer_back";
  return "time_back";
}

export const counts = (result) => RESULTS[result]?.counts === true;
