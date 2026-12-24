# Working in the Hubricon repo

## What Hubricon is

An enterprise software company for manufacturers, wholesalers and makers, working the way Palantir works with its
customers, without defence or military work. Each customer gets a forward-deployed engineer (FDE) that is AI and works
inside the owner's own business. The owner tells us their gaps in their own words; the engineer finds more by tying
into what the business already runs on, becomes the foundation underneath it, and builds whatever software that
business needs. No ready-made templates, no fixed apps. $2,500 a month, no contract. Hubris is the engine. We speak to the customer's problems, never lead with features.

Read before changing anything, in this order (about 25 KB):

1. `docs/foundation/RULES.md`: what never changes. It overrides everything, the founder's newest words included,
   until he changes it himself.
2. `docs/foundation/COMPANY.md`: the direction. Where any other file disagrees with it, it wins.
3. `docs/foundation/PROBLEMS.md` and `CUSTOMER.md`: how we speak, and to whom. `SALES.md`: who sells.
4. `docs/foundation/OFFER.md`: the terms. Figures live in `data/offer.json`.
5. `BRAND.md` before touching a page, email or asset. `OPERATIONS.md` before touching a job, the database or billing.
   `engine/MATH_SCORECARD.md` before any model change. `docs/build/FDE.md` before touching the FDE or the owner app,
   `docs/build/ONTOLOGY.md` before touching what Hubris builds on, `docs/build/PAPER.md` before changing how a PDF, a photo
   or an email is read, `docs/build/ARGO.md` before changing how a built tool
   ships, is versioned or is checked, and `docs/build/SYSTEMS.md` for how the map (Poneglyph), delivery (Argo) and the
   connector (Hermes) follow Palantir's own systems. `docs/build/LIVE.md` before touching a live connection,
   `docs/build/OUT.md` before changing what can be downloaded or printed, or the weekly report,
   `docs/build/BUILD.md` before touching the screen a build opens on or the Built room,
   `docs/build/GAPS.md` before changing the gaps on Today or what a bigger ask is told,
   `docs/build/WORK.md` before touching who has a row of a list, `docs/build/PAGES.md` before touching a page of several
   lists, `docs/build/RULE_BOOK.md` before touching the rules an owner sets, `docs/build/INTRO.md` before touching how
   someone new learns the app. `docs/build/NEXT.md` says what to build next.

Taking over in VS Code, or with no memory of earlier work: `docs/build/VSCODE.md`.

Earlier offers (the Amazon and Shopify era, the A/C shop, the ordering page, invoice analysis as the pitch, win-back
notes, price alerts, rebates and fixed "what it fixes" apps, the sample produce company, taking over office tasks) were
removed from the docs on 2026-12-19. `docs/history/` keeps only the decision log and how to restore a removed file from
git. Code that still carries an earlier offer is listed in `docs/foundation/COMPANY.md`, "Not the offer". Never take a
plan, buyer, feature or term from old code, a code comment or git history: only `docs/foundation/` says what we sell.

## When the founder changes direction

Change the foundation file in place, so it always says what is true now. Do not stack an "Amended" section on top.
Put the date, his words and what it replaced in `docs/history/DECISIONS.md`. If a new direction conflicts with
`RULES.md`, say so and ask him; do not pick for him.

## Rules every change is held to

- Everything in `docs/foundation/RULES.md`: nothing untrue on a customer surface, customer data out of git, one
  customer's data never advising another without consent, and nothing sent, spent, merged to `main` or changed in
  production without Hagen's yes.
- **The moat line.** Every commit body carries `Moat: tech`, `network`, `scale`, `brand`, or `none (why)`
  (`docs/foundation/COMPANY.md`).
- **No number is typed into a page.** The offer's figures come from `data/offer.json` through
  `node scripts/build-pages.mjs` (`scripts/pages-v2.mjs`, `data-fill`); the test fails a stale page.
- **One design system.** Every page reads `/assets/hubricon.css`. No page keeps a private palette.
- **Pushing `main` deploys production** (Vercel builds from GitHub). Only Hagen merges to `main`.

## How agents work here

Any task bigger than a one-line change starts with the skill `hubricon-mode` (`.claude/skills/hubricon-mode/SKILL.md`):
Lauren Tan's agent setup, fitted to our rules. It names the check that proves the work, picks a playbook, and says when
to split the work across several agents. `npm run verify` is that proof for anything a person sees: it drives the real
site, booking, demo and app on this machine and keeps pictures (`.claude/skills/verify-hubricon/SKILL.md`).

## Tests

- While you work: `npm run t` (scripts/fast/t.mjs). It runs only the test files, Node and engine, whose recorded reads
  hold a file you changed: about 2 to 10 s for a one-file change. The map is kept in `.cache/fast/` (out of git);
  the first run, or `npm run t -- --all`, runs everything and writes it. `--dry` says what would run.
- Node: `npm test`, which is `node --test` from the repo root with the network guard (scripts/fast/no-network.mjs):
  about 40 s on four cores. Give it no folders: `node --test lib/ scripts/` fails on Node 22. A new clone runs `npm ci`
  once first.
- Engine: `npm run test:engine`, which is
  `cd engine && OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 uv run pytest -q -n auto --dist worksteal` (about 50 s).
- Agent tools: `python3 -m pytest -q tools`.
- Both suites, every test: `npm run check`.
- After a new migration: `node --test scripts/trial/first_client.test.mjs` (about 15 seconds). It walks one invented client
  from the payment to the cancel on a throwaway Postgres with every migration applied.
- The proving ground (`docs/build/PROVING.md`), on invented companies that answer back. `node scripts/trial/gaps.mjs`
  puts an invented owner's gaps to the product and sets each list it builds beside what is true in the world (under a
  minute): run it after a change to what reads an owner's words, the parts a list is made of, or the data model.
  `node scripts/trial/ontology_bench.mjs` builds the
  same gaps from the ontology's recipe book and judges each against the world (about 45 seconds): run it after a change
  to `lib/ontology.js`, `lib/tool.js` or `lib/tool_recipes.js`. `node scripts/trial/pipeline_bench.mjs` writes the
  world's sales and bills the way real exports and people write them and sets what the importers and the ontology read
  beside the truth (about 4 minutes): run it after a change to an importer, `lib/resolve.js` or how the ontology reads
  its inputs. `node scripts/trial/paper_bench.mjs` puts one misread into each of 400 invented bills and counts what
  the check stops (about 10 seconds): run it after a change to `lib/paper.js`.
  `node scripts/trial/own_kinds.mjs` puts sentences about the things only one shop has (presses, permits, bee yards) to
  the gap box and counts the right lists (about 2 seconds): run it after a change to `lib/own_kind_lists.js`,
  `lib/figures_said.js` or how a kind is set up. `node scripts/trial/ear.mjs` puts sentences Hubris's ear was never taught to
  it and counts the right lists (about 5 seconds): run it after a change to `data/ear.json`, `lib/ear.js` or
  `lib/own_intents.js`. `node scripts/trial/layout_bench.mjs` sends twelve invented clients' exports, from systems whose column
  names the importer has never seen, one after another, and counts how often each is asked which column is which with
  and without what earlier clients taught (about 5 seconds): run it after a change to `lib/layouts.js` or how the
  importer finds its columns. `node scripts/trial/blind_bench.mjs` makes 1,500 files whose headings say nothing and counts
  the columns filled in right and wrong (about 5 seconds): run it after a change to `lib/columns.js`.
  `node scripts/trial/search_bench.mjs` puts searches as people say them to the search box
  (a few seconds): run it after a change to `lib/ontology_search.js`, `lib/trade_words.js` or its word book.
  `node scripts/trial/ask_bench.mjs` puts plain questions to the search box and sets each answer beside the raw lines (15 to
  70 seconds): run it after a change to `lib/ask.js`, or to a word or name reader it uses.
  `node scripts/trial/twins_bench.mjs` asks whether two names are one item (a second): run it after a change to
  `lib/same_item.js` or `lib/resolve.js`. `node scripts/trial/groups_bench.mjs` sorts names into product lines and
  kinds of business (under a second): run it after a change to `lib/sort_text.js` or `lib/groups_book.js`.
  `node scripts/trial/trend_bench.mjs` sets each trend and next-4-weeks range beside what the
  invented companies then did (about 15 seconds): run it after a change to `lib/trend.js`.
  `node scripts/trial/odd_bench.mjs` plants known mistakes in their files and counts what `lib/odd.js` catches and what it
  raises for nothing (about 30 seconds): run it after a change to `lib/odd.js`.
  `node scripts/trial/flow_bench.mjs` plants stalls in their payments and purchase orders and counts how soon `lib/flow.js`
  says each and what it says for nothing (about 40 seconds): run it after a change to `lib/flow.js`.
  `node scripts/trial/gaps_bench.mjs` sets each gap Today raises beside what the invented companies really did (about 15
  seconds): run it after a change to `lib/map_gaps.js` or a recipe it reads.
  `node scripts/trial/buying_bench.mjs` orders for the invented companies once a week for 26 weeks, as their owners did and
  as the app says, and sets what was sold short and what stood on the shelf side by side (about 20 seconds): run it after a
  change to `lib/stock.js` or `lib/buying.js`.
  `node scripts/trial/counts_bench.mjs` makes 2,000 small shops at random with what goes wrong in real files (repeats, credits,
  part deliveries, late bills, stray dates, two spellings, boxes, blank quantities) and counts the orders that are wrong with nothing said and the right ones marked (about 10 seconds; `--before` and `--easy` for the plainer shops,
  `--units` for prices by the hundred and suppliers who changed to boxes):
  run it after a change to `lib/came.js`, `lib/units.js`, `lib/stock.js`, `lib/buying.js` or `lib/made_orders.js`.
  `node scripts/trial/crude_bench.mjs` puts one mistake into the app's own reading of an item and counts how often the second
  sum marks it, and how many right orders it marks (about 15 seconds): run it after a change to `lib/crude.js`.
  `node scripts/trial/big_bench.mjs` sends an invented wholesaler's 120,000 invoice lines through the signed-in product
  and times each screen (about a minute): run it after a change to what a screen reads. `--lines 20000 --keep <folder>` before
  and after a change made only for speed, then `diff -r`, shows every answer is the same.
  `node scripts/trial/serve.mjs` runs the signed-in product live on a test company.
- Any file that asks a model for something needs a scored test, or `npm test` fails (`docs/build/AI_TESTS.md`).
  `node scripts/trial/ai_score.mjs` shows where each AI step stands and spends nothing; `--run` spends on Hagen's key and
  waits for his yes.
- A test that reads the clock or a rate card pins the day it means. A test that passes today and fails next month is
  a bug in the test.

## How we ship

1. Work on a branch. Never commit to `main` and never push `main` directly.
2. One change per pull request, small enough to read in one sitting.
3. Docs the change makes untrue are fixed in the same pull request.
4. Open the pull request. CI (`.github/workflows/ci.yml`) runs the Node tests, the engine tests and the agent tools.
   Red means not ready: fix the stale side, never weaken the check.
5. Look at the Vercel preview link on the pull request before asking for the merge.
6. Hagen merges to `main`. That merge deploys production.

Run `npm ci` and `npm run hooks` once per clone. Git then runs `npm run t` before every push, and every test of both
suites when the push goes to `main` (`.githooks/pre-push`). CI also runs the Node tests 400 days ahead at UTC+14
(scripts/fast/shift-clock.mjs).

## The agent team

- `.claude/pstack/` is a pinned copy of Lauren Tan's toolkit. Never edit it: our rules go in `hubricon-mode`.
- Nine subagents live in `.claude/agents/`. Their shared brief is `docs/agents/CONTEXT.md`; read it before any task.
- Label every number measured, sourced or inference. Never invent a quote.
- Every agent output and customer-facing text passes `python3 tools/agent_check.py` before anyone sees it.
- What waits for Hagen (keys, migrations, looks to give): `docs/build/HAGEN.md`.
