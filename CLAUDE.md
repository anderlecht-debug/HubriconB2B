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
- The home-page standard below (one button, the word caps, the reel and the card-saved band) is
  replaced by the plan's section 14.1, and the green and red marks by its section 9.2: no red and
  no green anywhere. Each is changed, with its test, in the task that rebuilds it (tasks 6 and 10).
- The build runs on `build/hubris-distributors`; Claude merges task pull requests into it and never
  into `main`. TEST_MODE stays on until Hagen flips it.

What does not change: the honesty rules, client data out of git, one client's data never advising
another without the consent the terms name, and nothing sent, spent, merged to `main` or changed in
production without Hagen's yes.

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
- **The home page meets the Hormozi standard:** one action ("See my numbers →", to
  `/start`, the only button; no call to book and no calendar anywhere since 2026-11-28), no
  proof that does not exist, and since 2026-11-30 (the founder: "There's still so many words
  that people don't want to read, and it's kind of confusing to see what exactly Hubricon does.
  I want it to be painfully obvious."; recorded in `HUBRICON_SPEC.md`, "Amended by the founder",
  and `BRAND.md`, "v4") the promise (a headline of at most 8 words, one line of at most 13, the
  three-screen reel of an invented shop, the button) and the button again on the one blue band,
  at most 120 words of their own with the reel, no unexplained "sealed", "graded", "Record" or
  "called" above the fold; and between them, since the founder's "yes follow the recommendation"
  the same day, one band with a still of /start's card-saved screen, built by lib/start.js from
  the made-up bank file on a fixed day, capped at 77 words of its own. The tests hold all of it.
- **Colour.** Blue is money and the leak. No red and no green anywhere (the master build plan's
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
  palette. Blue is for money and the leak, nothing else.
- **Model changes re-run the bench.** Any change to elasticity, pricing, forecast,
  inventory, the ad models or measurement re-runs `engine/bench` on seeds 101/202/303
  and 404/505/606.
- **Pushing `main` deploys production** (Vercel builds from GitHub). Push only on the
  founder's go.

## Tests

- Node: `npm test`, which is `node --test` from the repo root (under a second: the API
  helpers, the Record verifier, the home page, the tab pages, the lessons and both case
  studies). Give it no folders: `node --test lib/ scripts/` fails on Node 22. A new clone
  runs `npm ci` once first: one test imports `@supabase/supabase-js`.
- Engine: `npm run test:engine`, which is
  `cd engine && OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 uv run pytest -q` (about 2 minutes).
- Both: `npm run check`.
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

Run `npm ci` and `npm run hooks` once per clone. After that git runs the Node tests before every push,
and the engine tests too when the push goes to `main` (`.githooks/pre-push`).

## Hubricon agent team
- Nine subagents live in .claude/agents/. Shared brief: @docs/agents/CONTEXT.md
- Handoff and open decisions: @SUPPLY_VARIABILITY.md
- Every agent reads docs/agents/CONTEXT.md before any task.
- Label every number measured, sourced or inference. Never invent a quote.
- Every agent output and client-facing text passes tools/agent_check.py (section 3.3) before anyone sees it.
- Never send email or messages, spend money or credits, merge to main, or touch production without Hagen's explicit yes.
- Client data never goes into git.
