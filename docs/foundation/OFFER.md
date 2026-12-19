# The offer

Every figure lives in `data/offer.json` and reaches a page only through `node scripts/build-pages.mjs`; no number is
typed into a page.

## The terms, as they stand

Hagen, 2026-12-17: "With the risk reversal of after the first $1,000 payment, every month after that, it needs to
be proven."

The promise: "Your first $1,000 starts it. After that, you only pay in a month we've brought you $1,000 in sales or
savings."

The charge line: "$1,000 today starts it. After that, $1,000 only for a month that's brought you $1,000 in sales or
savings. Cancel online."

1. $1,000 is charged when the customer signs. It pays for the first month and is kept.
2. Each month after runs 30 days. What Hubris built for the customer decides it.
3. The day what it built has brought $1,000 in sales or savings in that month, on the customer's own numbers, the saved
   card is charged $1,000 for that month, once.
4. A month not proven by day 75 after it began is never charged.
5. Cancelling stops every charge after it. Nothing is refunded.

We keep working for the customer whether or not a month is charged.

## What counts as a result

The guarantee is the price, not the product: we sell an engineer that builds what the business is missing, and a month
is charged only when what it built shows results on the owner's own numbers. Hagen decided three things on 2026-12-19:

- **What counts:** "$1,000 from anything it built". Any sale or saving that something the engineer built brought in,
  as far as the owner's own files can show it. Today that is two results (`lib/own_proof.js`): a supplier's cost that
  came down after a kept list showed the rise, and a price an account pays above its old one after a list showed it
  behind the owner's other accounts, counted at half. The terms list the rest (orders after a call, a first buy, cash
  sooner, a tool cancelled) as not counted yet, because each happens often enough with nothing done that the files
  cannot separate it; any addition is dated in the terms before it counts.
- **What it builds:** "Only what owners name or keep". It builds what the owner names in their own words, and offers
  what it finds in their files as a list to keep. It makes no move of its own: no note, reminder or price change is
  sent in their name (`lib/agent.js` `OWN_MOVES`). The owner acts on what was built.
- **When it counts:** "Every month it keeps paying off". A result counts in each month it still shows on the owner's
  numbers, not only the month it began: a price moved in each month it is still paid, a cost that came down in each
  month it is still lower. A list the owner takes out still counts what it showed while it keeps paying off.

`terms.html` ("What counts toward a month's $1,000") says this. How each kind of result is read from the files is the
proving thread's count rule (`docs/build/PROVING.md`); until it lands, nothing past the first payment is charged.
"How your Record counts a dollar" in the terms, the labels the engine writes, waits on that rule.

## Who earns what when it sells

A rep earns $400 once the customer's $1,000 clears, once per customer (`SALES.md`).

## Where it is enforced

- `scripts/offer-terms.test.mjs` fails any surface that says a month "made" or "makes" a customer a sum.
- `engine/src/hubricon_engine/golive.py` charges each proven month as its own payment. No subscription.
- Real charges wait for the founder's live switch. `TEST_MODE` and the Stripe keys are in `OPERATIONS.md`.
