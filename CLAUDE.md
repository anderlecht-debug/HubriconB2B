# Working in the Hubricon repo

Read these before changing anything, in this order:

0. `docs/build/SPEC.md`: the founder's master build plan of 2026-12-02 for wholesale
   distributors. It is the newest direction: where it and any document below disagree, it wins,
   except that the honesty rules override it too. The build's state is in `docs/build/`
   (`PROGRESS.md` first, then `TASKS.md`).
1. `HUBRICON_SPEC.md`: the rebuild's source of truth (2026-09-27). Where it and the repo
   disagree, the spec wins, except that nothing in it licenses an untrue claim.
2. `HUBRICON.md`: what Hubricon is, the honesty rules and the client vocabulary. The
   honesty rules override everything, the spec included.
3. `MONOPOLY.md`: what the business is building toward (proprietary technology,
   network effects, economies of scale, brand) and the rules every change is held to.
4. `BRAND.md`: how every page, email and asset looks and sounds.

`OPERATIONS.md` says how the machine runs. Read `engine/MATH_SCORECARD.md` before any
model change.

## Amended by the founder, 2026-12-02

Hagen handed over the master build plan (`docs/build/SPEC.md`) and said: "continue and use this
new plan for the future of the business". On the same day, seeing the old rules conflict with it,
he said: "not all rules are meant to not be broken. We can break those rules. Now it's time to do
that." What changes, each as the plan's section 0.5 records it:

- The buyer is a wholesale distributor or a maker selling to businesses, not an A/C shop or an
  Amazon or Shopify brand. Hubricon is infrastructure, its engine is Hubris, and the card is
  charged when the first $1,000 is proven, not when the first sealed call is delivered.
- Hagen books a Google Meet on a cold call, and "See my numbers" may offer one after the numbers.
  The software builds the lead list. The software sends no text messages.
- The old home-page standard (one button, the word caps, the reel and the card-saved band) is
  replaced by the plan's section 14.1 (task 10c, 2026-12-04), and the green and red marks by its
  section 9.2: no red and no green anywhere (task 6a). `archive/` was emptied on 2026-12-11 (Hagen's yes) except `archive/method.html`, which `engine/tests/test_degeneracy.py` holds to the code; every other file it held, the v4 page among them, is in git history: `git show 77f5496b:archive/<file>`.
- The build runs on `build/hubris-distributors`; Claude merges task pull requests into it and never
  into `main`. TEST_MODE stays on until Hagen flips it.

What does not change: the honesty rules, client data out of git, one client's data never advising
another without the consent the terms name, and nothing sent, spent, merged to `main` or changed in
production without Hagen's yes.

## Amended by the founder, 2026-12-06

Hagen: "we need to prove the money instantly for the first client because I need the cash right
now". He chose "Charge on the call, money back" (`docs/build/SPEC.md` section 0.6): the first $1,000
is charged when the client signs. Each move Hubris makes is graded on the client's own numbers over
the 30 days after it goes out, so nothing can be proven inside 30 days of signing: the moves made in
the first 30 days decide the first month. If they don't prove $1,000, the $1,000 is refunded in full,
automatically, once they are graded and by day 75 at the latest; once $1,000 is proven, it is $1,000 a
month from that day (never before day 30); after a refund, nothing more is charged until $1,000 is
proven. This replaces "the card is charged when the first $1,000 is proven" above. The home page's
promise is now "If our first 30 days don't make you $1,000, you get your $1,000 back." Real charges
still wait for Hagen's live switch. (The refund in this section is replaced by the amendment of 2026-12-12
below.)

## Amended by the founder, 2026-12-11

Hagen, of the site's look: "True brand recognition needs to be met now." The blue is Hubricon's colour
(`BRAND.md`, "v5"): money and the leak as before, and now the one button, a hero's label and turn, the
stage a product screen stands on, and the band. The paper is cool. No red and
no green, and the honesty rules, do not change.

The same day, of the ordering page on the hero's phone: "There's no color, no pictures. It's just more to read on the
page", of the site: "Just name the offer, name what you do, book a demo, something just sweet and simple", and of who it
is for: "There's makers too ... We need to make it evergreen. Serves both people." (`docs/build/SPEC.md` section 0.9):
the ordering page has a blue head, blue buttons and a picture on every item, drawn from the pack words in the item's own
name; a hero is who it is for, the headline, the promise and the two buttons; and the hero's phone shows the ordering
page and can be tried. That evening, "I would rather go by SKUs ... That's a big part of my business": over the phone a
visitor finds a product they sell, any of every sample's, and sees that sample with it first, every product
photographed once for the samples with Higgsfield, and the Meet's demo shows the same photos (2026-12-12). A client's own page still draws its packs and fetches no image.

The same day again, of the type: "I would like the typography to be fixed. It's just so Claude looking ... I want it
to look like a human did it end to end on their own." (`BRAND.md`, "One family, two widths"): every page is set in
Archivo, narrow and heavy for headlines and at its normal width for everything read; nothing is set in capitals or
letterspaced, and there is no serif and no mono face. The owner app and the caller still carry capital tags; the demo's own screens are in sentence case since 2026-12-12, its
"SAMPLE DATA" stamp aside.

## Amended by the founder, 2026-12-12

Hagen, of the risk reversal: "The only risk reversal we have is after their first $1,000 charge, which is
their initiation. They will never be charged again until that $1,000 is proven every single month." He
chose "Yes, one offer everywhere" (`docs/build/SPEC.md` section 0.11): the first $1,000 is charged when the
client signs, pays for the first month and is kept (no refund). Each month after it runs 30 days; the
moves made in a month decide it; the day they prove $1,000 on the client's own numbers, the card is charged
$1,000 for that month, once; a month not proven once its moves are graded, and by day 75 after it began at
the latest, is not charged, ever. Cancelling stops every charge after it and refunds nothing. The home
page's promise is now "Your first $1,000 starts it. After that, you only pay in a month we've made you
$1,000." The engine charges each proven month as its own PaymentIntent (`engine/src/hubricon_engine/golive.py`);
no subscription is made. Real charges still wait for Hagen's live switch.

## Non-negotiables

- **Nothing untrue on a client surface.** No result, testimonial, client count, logo or
  capability that does not exist in production. Future things go in the future tense,
  labelled on the page. Every case-study figure says "estimate"; every proof screen names
  its source: "Modeled from public data", "Simulated", "An invented example".
- **Each thing says what it is, never what it isn't, and never claims more than it is**
  (the founder, 2026-11-29: "we have no trust by us saying that we have no clients we're
  losing out on them. Get rid of that, but do not lie to them. At no part of the website do
  I want to lie to the customers saying that anything is proven, but I also don't want to
  tell them that it's not. That's bad practice."). A figure's source is description and
  stays; "no clients", "not a client", "not a result", "Hubricon is new", "we say that
  first" and every sentence, FAQ or heading whose job is to announce an absence do not
  appear on the site. What we promise and do not promise is a term and stays. This replaces
  the old label "Modeled from public data · Not a client · Not a result" and the spec's "say
  it first". `scripts/says-what-it-is.test.mjs` checks every served page.
- **The moat test.** Every commit body carries `Moat: tech`, `network`, `scale`,
  `brand`, or `none (why)`.
- **One client's data never advises another** without the consent the terms name (§10).
- **The home page is the master build plan's section 14.1** (since 2026-12-04, task 10c): the
  pitch in full as the headline ("We build the system that takes your orders and keeps your
  accounts.", in plain ink since 2026-12-07: Hagen, "become the FDE instead of the CFO", section 0.7),
  the promise under it ("Your first $1,000 starts it. After that, you only pay in a month we've made
  you $1,000.", since 2026-12-12, its amounts and days `data/offer.json`'s `proven_to_charge_usd`,
  `month_days` and `monthly_fee_usd`), one main button "See my numbers
  →" to `/start` and a quieter "Book a Meet" to `/book` (Hubricon's own booking page, never a
  third-party calendar), and nothing else in the hero but "For distributors and makers" over the
  headline and the ordering page on a phone, a product the visitor sells found over it and shown first (since 2026-12-11), under it
  "Reads what you already export from" QuickBooks, Xero, Shopify and Amazon FBA, named in our type, a company's mark beside
  its name only where Hagen holds the program that lets a member show it (QuickBooks and Shopify since 2026-12-11; Hagen,
  "Trust markers"; files are what is built, no live connection), "Your morning, once it's built." (Hubris as an engineer deployed inside
  the business, and the morning it leaves, on Henderson's sample), "After you say yes." (three steps,
  the button and the price line, since 2026-12-08), a live sample tree of Henderson
  Supply labelled "An invented example"
  with four stops (the whole tree, a slipping branch, a stitched-back one, a grey root), and the
  close on the one blue band with the headline, the main button and the price line. No proof that
  does not exist, no unexplained "sealed", "graded", "Record" or "called" above the fold, no form.
  The tests hold all of it.
- **Colour.** Blue is Hubricon's colour: money and the leak, and since 2026-12-11 the button, the stage
  and the band (`BRAND.md`, "v5"). No red and no green anywhere (the master build plan's
  section 9.2, 2026-12-02, replacing the green and red marks of 2026-11-30): a landed call's ✓
  is blue, a missed call's ✗ is ink, the card-saved tick is ink (`BRAND.md`).
  Every other section lives on the page under its tab: Proof is
  `/case-study`, How it works is `/how-it-works`, The offer is `/offer`, Education is `/learn`,
  Trust opens the pages that say it. No results wall and no Results tab until a client's dated
  consent fills a frame. A planned course says Planned and links nowhere; an empty video slot
  says what will play there; the course's optional email lives on `/learn` and the course
  pages, never the home page; and nothing that moves is ever blank before it plays.
  `scripts/build-pages.test.mjs` and `scripts/site-blocks.test.mjs` check all of it.
- **No number is typed into the home page.** Figures and charts come from `data/` through
  `node scripts/case-study.mjs` (the Amazon listing) and `engine/scripts/store_case_study.py`
  (the store study), then `node scripts/build-pages.mjs`; the test fails a stale page.
- **One design system.** Every page reads `/assets/hubricon.css`. No page keeps a private
  palette. The ordering page, its phone and the stage are `/assets/order.css`, read after it by the
  pages that draw them. The blue's uses are the ones `BRAND.md` names, nothing else.
- **Model changes re-run the bench.** Any change to elasticity, pricing, forecast,
  inventory, the ad models or measurement re-runs `engine/bench` on seeds 101/202/303
  and 404/505/606.
- **Pushing `main` deploys production** (Vercel builds from GitHub). Push only on the
  founder's go.

## Tests

- While you work: `npm run t` (scripts/fast/t.mjs). It runs only the test files, Node and
  engine, whose recorded reads hold a file you changed: about 2 to 10 s for a one-file change
  to `lib/` or the engine. The record is kept in `.cache/fast/` (out of git); the first run,
  or `npm run t -- --all`, runs everything and writes it. `--dry` says what would run.
- Node: `npm test`, which is `node --test` from the repo root with the network guard
  (scripts/fast/no-network.mjs): about 40 s on four cores, CPU-bound. Give it no folders:
  `node --test lib/ scripts/` fails on Node 22. A new clone runs `npm ci` once first: one test
  imports `@supabase/supabase-js`.
- Engine: `npm run test:engine`, which is
  `cd engine && OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 uv run pytest -q -n auto --dist worksteal`
  (about 50 s on four cores; one worker per core).
- Both, every test: `npm run check`.
- A test that reads the clock or a rate card pins the day it means. A test that passes
  today and fails next month is a bug in the test.

## How we ship

1. Work on a branch. Never commit to `main` and never push `main` directly.
2. One change per pull request. Keep it small enough to read in one sitting.
3. Docs the change makes untrue are fixed in the same pull request.
4. Open the pull request. CI (`.github/workflows/ci.yml`) runs the Node tests, the engine
   tests and the agent tools on it. Red means not ready: fix the stale side, never weaken
   the check.
5. Look at the Vercel preview link on the pull request before asking for the merge.
6. Hagen merges to `main`. That merge deploys production.

Run `npm ci` and `npm run hooks` once per clone. After that git runs `npm run t` (the tests of both
suites that read what the branch changed) before every push, and every test of both suites when the
push goes to `main` (`.githooks/pre-push`). CI runs every test on every pull request either way, plus
the Node tests 400 days ahead at UTC+14 (scripts/fast/shift-clock.mjs).

## Hubricon agent team
- Nine subagents live in .claude/agents/. Shared brief: @docs/agents/CONTEXT.md
- Handoff and open decisions: @SUPPLY_VARIABILITY.md
- Every agent reads docs/agents/CONTEXT.md before any task.
- Label every number measured, sourced or inference. Never invent a quote.
- Every agent output and client-facing text passes tools/agent_check.py (section 3.3) before anyone sees it.
- Never send email or messages, spend money or credits, merge to main, or touch production without Hagen's explicit yes.
- Client data never goes into git.
