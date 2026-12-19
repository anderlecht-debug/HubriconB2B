# The self-running loop

Hagen, 2026-12-12: "having the self-running loop and fixes being created."

Every night the loop runs every test where the code was never meant to run, files each failure, and writes the
fix. It never merges, never touches `main` or production, and never weakens a check.

## The three parts

1. **The hunt** (`npm run hunt`, `scripts/hunt/hunt.mjs`, about 15 minutes on four cores). Every Node test 40 days
   on in El Paso's time zone, 400 days on at UTC+5:30, and a year back at UTC-11. Every engine test under
   `faketime` 40 days on, 400 days on and a year back. And the fast loop's own check: three product files broken
   one at a time (`scripts/fast/mutate.mjs`), every other test run, and any failure among them is a test
   `npm run t` would have skipped. Each run writes `.cache/hunt/report.json`.
2. **The issues** (`scripts/hunt/issue.mjs`). One GitHub issue per failing hunt, titled `Hunt: <name>` and labelled
   `hunt`, with the command to run it again and the lines that failed. A repeat failure adds a comment; a hunt
   that passes again closes its issue.
3. **The fixes.** A Claude run every night at 2:43 AM, Hagen's time (a scheduled task on Hagen's account) runs the
   hunt and files the issues, then takes each open `hunt` issue: runs it again, finds the assumption that broke,
   fixes the code or the test that read the real clock, runs `npm run t` and the hunt again, and opens a draft
   pull request into `build/hubris-distributors` that names the issue. At most three fixes a night.

`.github/workflows/hunt.yml` runs parts 1 and 2 in GitHub Actions. GitHub runs a schedule only from the default
branch, so it runs nightly once it reaches `main`, and on demand (Actions, Hunt, Run workflow) before that.

## What the fix run may and may not do

- It may push a branch `claude/hunt-<date>` and open a draft pull request into the build branch.
- It never merges, never pushes `main` or the build branch, and never touches production, Stripe, Supabase or
  billing switches.
- It never skips, deletes, loosens or quarantines a test or a hunt to get green. A hunt failure is a counterexample:
  the fix is to the assumption.
- A fix to elasticity, pricing, forecast, inventory, the ad models or measurement re-runs `engine/bench` on seeds
  101/202/303 and 404/505/606, or is written up on the issue for Hagen instead.
- Where the right behaviour is Hagen's call (a term of the offer, what counts as proven), it comments on the issue
  with the counterexample and the choices, and opens no pull request.

## First findings

The first hunt, 2026-12-12, found one: `engine/tests/test_approval.py::test_the_founders_digest_names_what_waits_with_its_first_lines`
fails with the clock a year back, so the test reads the real clock instead of pinning its day. The loop's first
night should take it.
