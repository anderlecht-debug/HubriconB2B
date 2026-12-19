# History: what is left, and how to restore what was removed

Nothing in this folder is the direction. The direction is `docs/foundation/`.

On 2026-12-19 Hagen asked for every trace of earlier offers to be removed ("I don't want to see one more thing that
isnt a part of our offer"). What stays here:

| File | Why it stays |
|---|---|
| `DECISIONS.md` | The decision log `CLAUDE.md` asks every direction change to be written to |
| `SUPPLY_VARIABILITY.md` | The Amazon-era handoff. Not the direction. It stays only because the agent tools' tests read it (`tools/test_memory.py`, `tools/test_agent_check.py`) until Hagen decides on those tools |

Removed on 2026-12-19. Code comments still cite some of these; the citation explains why old code is the way it is,
and is never a reason to build on it. Restore any with `git show 56998a4:<path>`:

- `docs/history/`: `HUBRICON.md`, `HUBRICON_SPEC.md`, `SPEC.md`, `TASKS.md`, `PROGRESS.md`, `OPERATIONS.md`,
  `BRAND.md`, `GROWTH.md`, `LEAD_SOURCING.md`
- `docs/manual/MANUAL.md`, `docs/manual/CALLS.md`
- `docs/offer/`: `CHECKS.md`, `MONEY.md`, `NO_FILE.md`, `legal-review.md`
- `docs/mcp/PLAN.md`
- `docs/build/`: `COMPETITORS.md`, `SITE_INVENTORY.md`, `OWN.md`, `STOCK.md`, `COUNTEREXAMPLES.md`
- Served pages from the Amazon and Shopify era: `research/fee-cliffs-2026.html`, `teardowns/art-of-tea.html`

Removed earlier, on 2026-12-17: `MONOPOLY.md`, `docs/design/home-copy.md`, `docs/offer/READING.md` and the old
`CLAUDE.md` (`git show b8c434b:<path>`).
