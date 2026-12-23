# The offer

Every figure lives in `data/offer.json` and reaches a page only through `node scripts/build-pages.mjs`; no number is
typed into a page.

## Where the price is said

Hagen, 2026-12-21: "We need to eliminate price off of our website ... they never ever drop price until the very end.
And that's after building up an insane amount of value on the call." The public site, the demo and `start.html` show no
price, no fee and no charge line. A visitor reads what Hubricon would build for them and is asked to book a demo; the
closer gives the price at the end of the call, once the owner has seen it on their own numbers. The first place a buyer
sees the price in writing is Stripe's checkout, and then the Stripe receipt. `terms.html` states the plan without the
figure: "the monthly fee shown on our payment processor's page before you pay".

## The terms, as they stand

Hagen, 2026-12-21: the price is $2,500 a month, and the pay-only-when-proven guarantee is dropped (his card: "Drop it:
$2,500 every month"). The risk reversal is "No contract" (his words: "So that they don't have to pay a contract, and
that's a risk reversal. No contract. People don't like that word, so it's a good idea").

The charge line (`data/offer.json`, said by the closer, never printed on the site): "$2,500 a month, charged on your
card every month. No contract: cancel online any time."

1. **No contract.** Month to month. Nothing to sign up for and nothing to pay to leave.
2. $2,500 is charged on the card at checkout, and again on the same day each month after (a Stripe subscription).
3. What Hubris builds is shown in the owner's app. The fee is flat.
4. Cancel online at any time: the month already paid runs to its end, nothing more is charged, nothing is refunded.

The word "contract" is said only as the risk reversal: in the terms, in `data/offer.json`, in the closer's script, and by a
rep on the fourth step of a call, "The deal": no contract, they keep their software, the demo costs nothing.
Nowhere else in customer-facing copy.

## Who earns what when it sells

A rep earns 40% of what the customer paid for their first month, once ($1,000 on $2,500), paid once the charge clears. A sales manager earns 5% of
the monthly revenue from the customers their team brought, every month those customers pay (`SALES.md`). Figures in
`data/offer.json` `commission`.

## Where it is enforced

- `lib/checkout.js`: Stripe Checkout in subscription mode on the one price `STRIPE_CHECKOUT_PRICE_ID` names. Before it
  makes a card page it checks that price is $2,500, monthly, in dollars and active (`priceProblem`), and refuses if not.
- `scripts/stripe-setup.mjs` (`npm run stripe:setup`) makes the $2,500 monthly price and archives every other price on
  the product, so no old price can be charged. A price a pay link's code names is kept (`codedPrice`): what each code
  charges is written in Stripe and on the closers' copy, never here.
- `scripts/offer-terms.test.mjs` fails a surface that states another price, or any earlier offer's charge rule (a month
  paid only once proven, a first payment that "starts it", money back).
- `scripts/legal-pages.test.mjs` holds the terms to the plan above, and holds "contract" to the risk reversal.
- Real charges wait for the founder's live switch. `TEST_MODE` and the Stripe keys are in `OPERATIONS.md`.
