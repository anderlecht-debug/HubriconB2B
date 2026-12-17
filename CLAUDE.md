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

Said again at 14:25 UTC the same day, when the demo still showed the money back: "The risk reversal is they don't pay
that month unless we do it. We keep working for them no matter what ... We don't give them money back they're with us.
They will never pay again. If we never made them that money." The demo says these terms, and beside them "We keep
working for you no matter what". In the same message, of the demo: "The only pain point I want it to go after is ...
Other companies don't build themselves around you. We are the FDE." The demo (`docs/build/SPEC.md` section 14.4)
opens on "Your business isn't a template", says what an FDE is on one page, sets template software against Hubricon,
and says "creative freedom" in so many words.

## Amended by the founder, 2026-12-12 (evening)

Hagen, of the home page: "The offer now is we are the FDE. We still have everything else, all the mathematics and stuff,
but that's just going to be background information ... Your business isn't a template, so we don't hand you one. Hubricon
is your forward deployed engineer. We mold ourselves to how you run, and you get the creative freedom to build what your
current systems leave out. And then that's what it should be." And: "Get rid of we build the system that takes your orders
and keeps your accounts. We are no longer doing that. Everyone from what I found, takes their orders on their website."
"Get rid of see my numbers. It should literally only be book a demo ... Get rid of the phone." "It needs to be like
acquisition.com. Their main lander is just white space gets straight to the meat and bones."

- The home page is four bands: the promise (his words, centred, one "Book a demo →" button, the terms, who the demo is
  with), template software against Hubricon, what an FDE does, and creative freedom with the button again. Off the page:
  the order-taking headline, "See my numbers", "Book a Meet", the phone, the morning, the math, the offer stack, the steps
  after yes, the sample tree and the blue band. `scripts/build-pages.test.mjs` holds it, its own words capped at 320.
- Under the hero, Hagen's pick for the white space (same evening): "Already on Cin7, Shopify, HubSpot or Choco? Keep
  them. We build what they leave out." He first asked for "Trusted by users of Cin7, Shopify, HubSpot and Choco"; no
  business uses Hubricon yet, so that stays off until real clients agree to be named.
- The one button on every page is "Book a demo →" to `/book` (`scripts/site-blocks.mjs` CALL). `/start` stays a page;
  no site button leads there.
- Still to redo for the FDE offer: `/offer` ("Orders taken. Accounts kept.") and `/how-it-works` ("Your invoices in.
  Your ordering system out.") lead with ordering, and the FDE itself is still to be designed ("We still have to design
  the FDE").

## Amended by the founder, 2026-12-13

The red team found the promise of 2026-12-12 untrue as built: "you only pay in a month we've made you $1,000" claims
profit, and the Record credits a won-back account on the sales it orders. Hagen chose to keep counting sales and change
the words. The promise is now "Your first $1,000 starts it. After that, you only pay in a month we've brought you $1,000
in sales or savings." and the charge line "$1,000 today starts it. After that, $1,000 only for a month that's brought you
$1,000 in sales or savings. Cancel online." (`data/offer.json`); every surface, the demo, the caller's script, the emails
and the engine's month letters say it, and `scripts/offer-terms.test.mjs` fails any surface that says a month "made" or
"makes" you a sum. Every kind of dollar the Record counts is a sale (orders won back above what would have come anyway, an
item bought again, a cross-sell, a higher price actually paid) or a saving (a supplier's rise caught, a rebate claimed, a
tool cancelled, a drop that costs less, the cost of the cash a slow payer kept waiting, counted at 5% a year). Where a
client surface said "Profit Record", it now says "Record", as the app already did. The fee numbers do not change.

On the same day the code was made to keep the terms' promises (`lib/agent.js` measure, `lib/attack.js`): a cross-sell
counts only above how often the client's accounts start buying a product on their own; a come-back rate is taken at the
top of its 90% range (`cautiousRate`), so one quiet spell with no return reads 73%, not 0%; one invoice line counts
toward one call only, the oldest, across kinds; and a price is graded on the products it repriced, over 6 weeks against
the 6 weeks before, with the units that went away counted against it at the old price. And Hagen, of the held-back
twin: "Build it". About one account in four of the kinds slipping, lapsed, item stopped and slow payer is held back by a
draw from its call's own fingerprint (`HOLD_BACK`, `holdBackDraw`), sealed with the draw, sent nothing for 30 days and
measured; once five of a kind are measured, a win of that kind is credited above the share of them that came back
anyway, and the Record says which basis it used. A house rule (`house_rules.hold_back: false`) turns it off; the invented
samples run with it off. terms.html says all of it ("What counts toward a month's $1,000", "The accounts held back").

Later the same day, the estimation scientist's held-out backtest on a public store's orders ("Online Retail II"),
relayed by the coordinator, found two more things, and the code now keeps them. First, crediting (1 − rate) of each
returner's orders, with nothing against the accounts that did not return, pays a note that did nothing r(1 − r) of an
account's orders (on the store data, £34,843 of £48,109 credited with no notes sent). So a come-back call (slipping,
lapsed, item stopped, cross-sell: `COHORT_KINDS`) is graded as its orders less what an account in its state orders in 30
days with no note, read over the same 30 days, and a month's calls of a kind are settled together (`settleCohorts`):
summed, each at most its cap, at the low end of the sum's 90% range, never below zero in total, shared among those that
made more. On a made-up store, cohorts of reminders that did nothing were credited $0 in 11 of 12 seeds (`lib/
held_back.test.mjs`). Second, the slipping rule flags late orders that mostly come anyway (92% of flagged accounts ordered
again within 185 days, 48% within 30; the data caps a reminder near 13.6% of a year, not the 25% to 50% `WORTH.slipping`
assumes). So a reminder to a late account is called with no dollar range (`lib/rules.js NO_RANGE`, on its call, Today and
the readings) and counts at most its usual 30 days, through the cohort only. Nothing says who is "likely to stop".

## Amended by the founder, 2026-12-15

Hagen handed over "Hubricon.com: full public-site overhaul" with a PDF of notes, and said: "You have the keys ... make
the calls yourself." It replaces the home-page standard and the colour rules below and in the amendments above. What it
set, each held by `scripts/site-rules.test.mjs`, `scripts/build-pages.test.mjs` and `scripts/site-blocks.test.mjs`:

- **One offer, and nothing else on the site.** Every business has its own problems and every software company sells it
  the same template; Hubricon deploys an AI forward-deployed engineer that learns how the business runs and builds
  around it (Hubris is the engine); the outcome is time and money back. The engineer is AI and the site says so: nothing
  implies a person moves into anyone's office. The terms are unchanged (`data/offer.json`, the amendments of 2026-12-12
  and 2026-12-13). Hubricon is no add-on: no line tells a visitor to keep their current software.
- **Hard rules on every public page.** The tab title is exactly `Hubricon.com` (the pitch lives in the description
  tags). No em dash or en dash. No other company is named (the privacy policy's table of processors is the one place
  that must). No person is named: no founder, no city, "we" and "our team", demos are "with our team". The one
  exception is the mailbox: the same day, of the role address the overhaul first used, Hagen said "just use
  hagen.simmons@hubricon.com as the main sender". So that address is the sender of the booking emails (its name is
  always "Hubricon"), their reply address and the contact printed on the site; his name appears nowhere else. No invented
  proof: `data/proof.json` keeps the home page's proof section off until a client's own words exist with the day they
  consented. Banned words: revolutionary, seamless, best-in-class, cutting-edge, game-changing, next-generation,
  innovative, world-class, powerful, robust, leverage, unlock, empower, streamline.
- **The look (BRAND.md, v4).** Layered tonal stacking, dark to light: a blue announcement bar, a near-black header
  easing to charcoal, then the grey page. The palette is near-black, a cool grey ramp, white and blue; no beige, cream or
  yellow, no serif. Blue is the one accent, kept for the button, the key word of a headline and the promise. Headlines
  are Inter 800. The promise is set large wherever it appears (`.pledge`). The logo is the forward H
  (`scripts/brand.mjs` writes every file; two alternates wait in `brand/` for Hagen's pick).
- **The home page** is his section 4: the bar (the promise, into the demo), the header (logo, the tabs, Sign in, Book a
  demo), a split hero (the outcome with its key word in blue, the mechanism in one line, the one button, the promise
  under it; on the right an illustration of the engineer asking and the tool it builds, labelled "Illustration"), the
  diagnosis (the reader's own words, then template software against Hubricon), how it works (three steps, FDE explained
  once), the offer on the dark band (the stack, the promise, why a template company can't offer it, the button), proof
  only when it exists, the close, the footer.
- **What was deleted** (`docs/build/SITE_INVENTORY.md`): the case study, `/honesty`, the manifesto, the course library,
  `/lateness`, `/money`, `/call`, the reading example, the lab, and everything built only for them. Every deleted URL
  redirects with a 301. `/verify` stays as "Check your Record" because the app sends clients there to check the Record a
  charge rests on. `/start` stays only as a booked call's own link (`/start?meet=<token>`).
- **Booking** is a three-step funnel at `/book` (apply, one question a screen; book, inline, in the visitor's time
  zone; confirmed at `/book/confirmed`), on the repo's own booking system. A business under
  `data/booking.json`'s `min_annual_revenue_usd` never sees the calendar and lands on `/book/not-a-fit`. `/demo` is still
  the deck shared on a call.
- **Legal pages** (`/terms`, `/privacy`) are plain-English drafts for a lawyer's review.

- **Dark first since 2026-12-17 (BRAND.md, v6).** Hagen: "more Palantir like ... less like it was vibe coded ... We want
  them to feel the POWER", and "the mac buttons are a tell tale giveaway, as well as the boxes". The public pages are
  deep navy, a dark main colour and never black ("the black looks terrible ... use a dark main color is what I
  meant"), with hairlines: no cards, no shadows, no rounded boxes, no window dots, no chat bubbles. On the booking
  funnel the form is the one light sheet, so it is what pops. The home page
  gains two bands: the cost on the visitor's own figures (an example, said to be one; nothing sent) and who is in
  command. The first brief's shading holds on the dark ground (v6.1, "Remember the old things I said"): the stack
  steps darker to lighter (blue bar, black header, a hero easing to graphite), the bands alternate, and the offer is the
  one light band, the loudest on the page. A new design direction adds to the earlier ones unless he retires one.

What does not change: the honesty rules, client data out of git, one client's data never advising another without the
consent the terms name, and nothing sent, spent, merged to `main` or changed in production without Hagen's yes.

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
- **The home page and the colours are the amendment of 2026-12-15's**, above (it replaces the master build plan's
  section 14.1 and the "blue is money and the leak" rule). No red and no green anywhere still holds.
- **No number is typed into a page.** The offer's figures come from `data/offer.json` through
  `node scripts/build-pages.mjs` (`scripts/pages-v2.mjs`, `data-fill`); the test fails a stale page.
- **One design system.** Every page reads `/assets/hubricon.css`. No page keeps a private
  palette. Blue is the one accent: the button, the key word of a headline, the promise.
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
