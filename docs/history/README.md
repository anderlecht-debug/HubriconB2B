# History: what is left, and how to restore what was removed

Nothing in this folder is the direction. The direction is `docs/foundation/`.

On 2026-12-19 Hagen asked for every trace of earlier offers to be removed ("I don't want to see one more thing that
isnt a part of our offer"). What stays here:

| File | Why it stays |
|---|---|
| `DECISIONS.md` | The decision log `CLAUDE.md` asks every direction change to be written to |

Removed on 2026-12-19. Code comments still cite some of these; the citation explains why old code is the way it is,
and is never a reason to build on it. Restore any with `git show 56998a4:<path>`:

- `docs/history/`: `HUBRICON.md`, `HUBRICON_SPEC.md`, `SPEC.md`, `TASKS.md`, `PROGRESS.md`, `OPERATIONS.md`,
  `BRAND.md`, `GROWTH.md`, `LEAD_SOURCING.md`
- `docs/manual/MANUAL.md`, `docs/manual/CALLS.md`
- `docs/offer/`: `CHECKS.md`, `MONEY.md`, `NO_FILE.md`, `legal-review.md`
- `docs/mcp/PLAN.md`
- `docs/build/`: `COMPETITORS.md`, `SITE_INVENTORY.md`, `OWN.md`, `STOCK.md`, `COUNTEREXAMPLES.md`
- Served pages from the Amazon and Shopify era: `research/fee-cliffs-2026.html`, `teardowns/art-of-tea.html`

Removed on 2026-12-20, after Hagen's "Everything from the old offer needs to be obliterated. Genuinely." Restore any
with `git show c75d3f3f:<path>`:

- `lib/qbo.js` and its test: the QuickBooks Online connection, never called
- The engine's Amazon and Shopify models and everything that read them: `engine/src/hubricon_engine/` `channels.py`,
  `issue.py`, `measurement.py`, `monthly.py`, `narrate.py`, `proof.py`, `referral.py`, `replay.py`, `speed.py`,
  `value.py` and `models/` (pricing, ads, recovery, Monte Carlo), their tests and the store fixtures in
  `engine/tests/fixtures/`; `engine/MATH_METHODS.md` and `engine/MATH_SCORECARD.md`; the engine's pandas, numpy, scipy,
  matplotlib, jinja2 and anthropic dependencies
- The retainer's billing: its month gate and draft hold in `lib/stripe_events.js`, its Stripe product in
  `scripts/stripe-setup.mjs` and `STRIPE_PRICE_ID`, its letters, exit refunds and recovery invoicing in the engine
- The Shopify and Amazon checkout routes and welcome-email file lists, `scripts/fixtures/start/`, `ratecard.json`,
  `cogs-template.csv`, and the course and store charts in `assets/hubricon.css`
- The consent page's free month, referral link and Amazon and Shopify fee alerts (the page stays, in the terms' words)
- `docs/history/SUPPLY_VARIABILITY.md`, the Amazon-era handoff, with the numbers `docs/agents/NUMBERS.md` took from it
  and the two golden cases built on it (`agents/golden/physicist-worked-example`, `red-team-section-1-3`)

Removed earlier, on 2026-12-17: `MONOPOLY.md`, `docs/design/home-copy.md`, `docs/offer/READING.md` and the old
`CLAUDE.md` (`git show b8c434b:<path>`).
