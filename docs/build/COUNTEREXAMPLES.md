# Counterexamples, 2026-12-11

Hagen, 2026-12-11: "Make the workflow 100 times faster. Cut a large amount of the system while preserving
what matters. Turn every past failure into an automatic check. Hunt down every hidden assumption in our plan
and test it with counterexamples. Use the 9 agents in the system, the great founders, to fix the checks we find
from the counterexamples."

Every counterexample below was run against the code, not argued. Where the code was wrong and the fix was
small and plainly what the plan says, it is fixed and a test holds it. Where it needs Hagen, a test pins what
the code does today, marked ASSUMPTION or COUNTEREXAMPLE, so whoever changes it flips the test in the same
pull request. Nothing here was measured on a real client: there is none yet.

## The workflow

| | Before | After | How measured |
|---|---|---|---|
| Engine suite | 157 s | 48 s | measured, 4 cores, `pytest -n auto --dist worksteal`, same 1,683 tests |
| A one-file engine change, before a push | 157 s (and only on a push to main) | about 9 s | measured: `golive.py`, 50 of 120 engine files and 5 Node files run |
| A one-file `lib/` change | 36 s (Node only) | 2 to 26 s, both suites | measured: `owner_stock.js` 26 s, most of it `lib/meet.test.mjs` |
| Node suite | 36 s ("under a second" in CLAUDE.md) | about 40 s | measured; CPU-bound: 145 CPU-seconds on 4 cores |

Not 100 times. The floor of the full suites is CPU: one engine test takes 29 s (`test_ad_form_selection`)
and one Node test 16 s (`lib/meet.test.mjs` regenerating the 34 trades' demo screens to check none is stale).

`npm run t` is checked by breaking 16 files one at a time (a `throw` or `raise` at the top of a module, an
empty page, a corrupt JSON file) and running every test it did not pick: 0 of 16 broke a test it skipped
(measured, after the red team's four fixes below).

## Past failures, and the check each became

| Failure | Where | Check now |
|---|---|---|
| A site change broke an engine test that read `portal.html`; only CI saw it | CI run 47312174179, 2026-12-04 | A branch push runs the affected tests of both suites (`.githooks/pre-push`, `npm run t`) |
| A `lib/` change made the engine's golden lead stale; only CI saw it | CI run 47490226725, 2026-12-05 | The same |
| `@supabase/supabase-js` imported, not in `package.json`; only a clean clone failed | CI run 46091016507, 2026-11-28 | `scripts/fast/fast.test.mjs`: every package the code imports is named |
| An engine test reached outside the machine (`fc-list`) | the same run | Node tests now have the engine's guard: `scripts/fast/no-network.mjs` |
| "A test that passes today and fails next month is a bug", held only in prose | CLAUDE.md | CI job: every Node test 400 days ahead at UTC+14. Its first run found one (`scripts/start-page.test.mjs` read a UTC instant as the visitor's day), fixed |

## What each agent found

**The red team (feynman-red-team), on `npm run t`.** Verdict "fix first": four changes broke a test it did not
pick. A new file a test finds through `git ls-files`; a rename (git reports only the new path); a package bump
(reads inside `node_modules/` were dropped); an import inside a test function of a module an earlier test had
loaded. All four fixed in `scripts/fast/`, each held by a test in `fast.test.mjs`. Open: a Python process started
by a Node test is not traced (none does today).

**The offer architect (hormozi-offer-architect), the money-back terms** (ported on 2026-12-12, when the refund went, to
`engine/tests/test_month_charge_counterexamples.py`, 21 tests: each assumption below is held against the month charge).
Two bugs fixed in `golive.py`:
- Calls proving exactly $1,000.00 were refunded: $180.26 + $400.59 + $419.15 sums to 999.9999999999999 in floating
  point. Now compared in whole cents.
- A month was refunded while an engine move (a directive) was still out ungraded, against "once they are graded".
  Issued, approved and done directives now hold the refund, still by day 75 at the latest.

Needs Hagen:
- Day 30 and day 75 count hours from the charge, not Texas calendar days. Is signing day day 0 or day 1?
- A move that lost money is not subtracted; "proven" sums the winners.
- After a refund, what the first month did prove still counts toward the next $1,000, so a client can be refunded
  and charged within the hour.
- The refund code never checks TEST_MODE; only the Stripe key guard stops a live refund.

**The estimation scientist (stein-estimation-scientist), the grader** (`lib/grading.counterexamples.test.mjs`, 11 tests).
In a made-up world where no call changes anything, 7 of 12 seeds proved $1,000 or more [measured, seeds 1 to 12,
calls out 8 December, the slipping account always returns]; 55 of 200 when it returns half the time [measured].
Every one was the slipping-account reminder crediting an account's own return at the top of its band. The
come-back rate pools every account's gaps (90% at a 22-day gap from 20 spells, 0% at 24 days from 2). Also: one
order credited to two calls; cross-sell credits the sale, not the margin; any deposit naming the supplier lands as
the rebate; a supplier's own price fall lands as the price-creep win; no held-back group for a price rise; no
seasonality. No model code changed. Needs Hagen, and the bench re-run on seeds 101/202/303 and 404/505/606: a
rate conditioned on the account's own rhythm with a floor of about 20 spells, one ledger so a dollar counts once,
margin not sales, a rebate matched to its claim. All four change what counts toward the promise in `terms.html`.

**The factory physicist (factory-physicist), the stock card** (`lib/owner_stock.counterexamples.test.mjs`).
Fixed: a two-week file was divided by 16 weeks (10 a day read as 1.25, "8 days left" on one day's stock); a
product at zero with no lead time made the card say everything lasts; a typed lead time now says "the time you
told me, not yet measured". Needs Hagen: a typed lead time treated as never varying; three equal lead times read
as zero spread; one 500-unit order drafts a reorder of 571; a product quiet for 40 days still gets an order; a
seasonal ramp read at the 16-week average; returns assumed resaleable; cases and eaches added together; negative
stock shown as "out today"; no service level or inputs shown; "today" is the file's last date.

**The product designer (jobs-product-designer), the first file** (`lib/importer.counterexamples.test.mjs`, about 30 made-up exports).
Fixed: day-first dates dropped or misread (a file mixing both orders is refused in one sentence); one customer
spelled two ways shown as lapsed 184 days; a credit memo hiding a lapsed account; unreadable dates or amounts
answered with a false "I need the invoice date"; NetSuite's "Customer/Project", Acumatica's code-as-name and a
"Grand Total" row. Held as assumed: BOM, semicolons, tabs, CRLF, quoted commas and newlines, $, thousands
separators, credits in parentheses, blank lines, 30,000 lines in under a second. Needs Hagen: /start's
first-screen byte budget is nearly spent (doc comments in `lib/importer.js`, `lib/firstrun.js`, `lib/start.js`
were shortened to fit); a file whose every date fits both orders is read month first; "Acme Foods" and "Acme
Foods Inc" are still two accounts.

**The first-customers partner (graham-first-customers), the lead list and the caller** (`engine/tests/test_leads_counterexamples.py`, `lib/caller.counterexamples.test.mjs`).
Fixed: a company or a surname-first name read as the owner ("Hey, is this Acme?"); "O'brien", "Mcallen", "A&m"
read aloud wrong; two leads on one number offered back to back; a Meet up to an hour in the past accepted (now
five minutes' grace). Held: El Paso on Mountain time, two permits as one lead, closed places dropped, +1
numbers, no second dial in a day. Needs Hagen: keep a business whose only number is toll-free? A branch of a
national chain with no ticker still qualifies; a number with an extension loses the lead.

**The copy chief (schwartz-copy-chief), offer figures on client surfaces** (`scripts/offer-terms.test.mjs`).
When `data/offer.json` moves, the home page, /offer, /how-it-works and /book follow. Typed by hand and left
behind: `start.html`, `book.html:60`, `case-study.html`, `manifesto.html`, the price line in 11 lessons,
`privacy.html`, 28 sentences in `terms.html`, Stripe's card-page words in `lib/checkout.js`, the call script in
`lib/caller.js`, `lib/forest_page.js`, `lib/demo_page.js`. Terms the offer no longer has: `terms.html:148,387`
"$6,000 a month", `terms.html:156` "paid for once it has made you $1,000" (the rule before 6 December). The test
holds today's figures and a per-file ceiling of typed ones, so a new typed figure fails. No page was edited: the
open site pull request owns them.

**The engineer (musk-first-principles-engineer), what to delete.** Deleted on Hagen's yes (2026-12-11), about 71 MB of
the 161 MB tracked, 0 s of test time: the 462 per-trade demo screenshots in `docs/review` (54 MB, nothing reads
them), `archive/` (13 MB; kept the `/archive` redirect. One counterexample to "nothing runs it": `engine/tests/test_degeneracy.py` reads `archive/method.html`, and `npm run t` caught it before the push, so that one file stays), 14 unused images in `brand/`. Ask Hagen:
the engine's price and ad models (74% of engine test time, needs `cli.py` changed and the bench re-run);
`harvest/` and `cold/` (O4 already chose to delete them); the daily and weekly Amazon and Shopify workflows
(`issue.yml`, `sweep.yml`) that run with no clients; loading `@docs/history/SUPPLY_VARIABILITY.md` (113 KB) into every agent
session. Seen in passing: `operator.yml` sets `COLD_DRY_RUN: "false"` where SPEC line 281 says it stays on.

**The strategist (thiel-monopoly-strategist), the plan's hidden assumptions.** Ranked by how much falls if false,
each with the cheapest test this week [all inference: no real distributor has been tested]:
1. A typical client's first 30 days can prove $1,000 under the cautious grades. Test: three real exports from
   this week's Meets, low end only. Wrong if two of three come in under $1,000.
2. Owners keep sending files after day one. Wrong if fewer than half send the export within 48 hours of a Meet.
3. A distributor can export the four columns in one step (Sage 100, AS/400 may need a custom report). Ask "What
   do you invoice in?" on every call.
4. The owner decides alone and pays by card on the call. Wrong if over half need a partner or net-30 terms.
5. 300 dials a day reach enough owners (the permit list gives addresses, not direct lines). Log one full day.
6. The first $1,000 is cash to spend: it is a liability until day 75. Read Stripe's refund-fee terms.
7. Buyers will order on the page instead of texting their rep. Ask five restaurant buyers.
8. Distributors pay for a tool Hubris can replace. Ask what they pay for ordering today.
9. The record is a moat with distributors; the first market isn't yet small enough to count. Count one metro and
   one category from the permit list.
10. The slipping model (backtested on a UK online retailer, 2009 to 2011) carries over. The owner marks the top
    ten flags on the first real export.

The one to run first is 1: if the first month cannot prove $1,000 on real files, the offer refunds most clients.
