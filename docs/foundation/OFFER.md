# The offer

The terms are unchanged by the direction of 2026-12-17. Every figure lives in `data/offer.json` and reaches a page only
through `node scripts/build-pages.mjs`; no number is typed into a page.

## The terms, as they stand

Hagen, 2026-12-17: "With the risk reversal of after the first $1,000 payment, every month after that, it needs to
be proven."

The promise: "Your first $1,000 starts it. After that, you only pay in a month we've brought you $1,000 in sales or
savings."

The charge line: "$1,000 today starts it. After that, $1,000 only for a month that's brought you $1,000 in sales or
savings. Cancel online."

1. $1,000 is charged when the customer signs. It pays for the first month and is kept.
2. Each month after runs 30 days. The moves Hubris makes in a month decide it.
3. The day a month's moves prove $1,000 in sales or savings on the customer's own numbers, the saved card is charged
   $1,000 for that month, once.
4. A month not proven once its moves are graded, and by day 75 after it began at the latest, is never charged.
5. Cancelling stops every charge after it. Nothing is refunded.

We keep working for the customer whether or not a month is charged.

## What counts as a result

The guarantee is the price, not the product: we sell an engineer that builds what the business is missing, and a month
is charged only when what it built shows results on the owner's own numbers.

How a result is counted today is written in `terms.html` ("What counts toward a month's $1,000") and in code
(`lib/agent.js` `HOLD_BACK`, `settleCohorts`; `lib/attack.js`). That definition was written for the old offer and names
its features (orders won back, rebates, supplier rises caught). It is waiting on Hagen's decision of 2026-12-19 on what
counts as a result now. Until he decides, do not quote that list as what we sell, and do not change the terms page.

## Who earns what when it sells

A rep earns $400 once the customer's $1,000 clears, once per customer (`SALES.md`).

## Where it is enforced

- `scripts/offer-terms.test.mjs` fails any surface that says a month "made" or "makes" a customer a sum.
- `engine/src/hubricon_engine/golive.py` charges each proven month as its own payment. No subscription.
- Real charges wait for the founder's live switch. `TEST_MODE` and the Stripe keys are in `OPERATIONS.md`.
