# The offer

Every figure lives in `data/offer.json` and reaches a page only through `node scripts/build-pages.mjs`; no number is
typed into a page.

## Where the price is said

Hagen, 2026-12-21: "We need to eliminate price off of our website ... they never ever drop price until the very end.
And that's after building up an insane amount of value on the call." The public site shows no price, no fee and no
charge line. A visitor reads what Hubricon would build for them and is asked to book a demo; the closer gives the price
at the end of the call, once the owner has seen it on their own numbers. The figures below are printed only in `terms.html`
(the legal terms must state them) and on Stripe's checkout, the first place a buyer sees the price in writing.
`start.html`, the page a booked call links to, says "Continue to checkout" and prints no figure.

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

- **What counts:** "$1,000 from anything it built", counted by result and in full, never framed as a raised price
  (Hagen, 2026-12-19). Everything built names the result it brings (`lib/results.js`). Two count today: less spent
  with a supplier, and more taken in on what a customer already buys, each as far as the owner's own files show it
  beyond what would have come anyway. The others (a customer buying again, cash in sooner, stock that doesn't run out,
  time back for you and your team) are shown on Built and counted once the files can prove them; any addition is
  dated in the terms before it counts.
- **What it builds:** "Only what owners name or keep". It builds what the owner names in their own words, and offers
  what it finds in their files as a list to keep. It makes no move of its own: no note, reminder or price change is
  sent in their name (`lib/agent.js` `OWN_MOVES`). The owner acts on what was built.
- **When it counts:** "Every month it keeps paying off". A result counts in each month it still shows on the owner's
  numbers, not only the month it began: more taken in, in each month a customer still pays it; less spent, in each
  month it is still lower. A list the owner takes out still counts what it showed while it keeps paying off.

`terms.html` ("What counts toward a month's $1,000") says this. How each kind of result is read from the files is the
count rule, `lib/own_proof.js` (`docs/build/PROVING.md`, "The rule that counts"). The agent seals each month's
reading by it, and that sealed reading is what the month's line and the charge count. In the owner app each counted
part opens to its supplier or customer on the owner's map, where the lines behind it are cited.

## Who earns what when it sells

A rep earns $400 once the customer's $1,000 clears, once per customer (`SALES.md`).

## Where it is enforced

- `scripts/offer-terms.test.mjs` fails any surface that says a month "made" or "makes" a customer a sum.
- `engine/src/hubricon_engine/golive.py` charges each proven month as its own payment. No subscription.
- Real charges wait for the founder's live switch. `TEST_MODE` and the Stripe keys are in `OPERATIONS.md`.
