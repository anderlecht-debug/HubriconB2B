# The loop

Hagen, 2026-11-30: "I would rather have the engine prompt engineer each and every prompt and
auto do it without my say-so. Just to improve. Without merging anything until I say so."

The loop is Claude Code prompting Claude Code. One session is the **planner**; every other open
Claude Code session in this repo is a **worker**. The planner grades the business against
`SCORECARD.md`, writes the prompt for the next job, sends it to an idle worker, and logs what
comes back. Nobody types a prompt and nothing waits for a yes, except a merge.

## One cycle

1. **Plan** (`PLANNER.md`). Read the scorecard, the ledger and the open loop PRs. Pick the
   lowest-scoring surface code can move, PMF first. Write a full prompt from `WORKER.md`.
2. **Build** (a worker). In its own worktree on an `auto/...` branch cut from `loop/autopilot`:
   grade before (a fresh subagent, `GRADER.md`), build, `npm test`, `tools/agent_check.py` on
   any client text, the `feynman-red-team` agent, grade after (another fresh subagent).
3. **Keep or kill.** Kept only if the after-score is higher on the lens it set out to raise, no
   lens fell, and the tests are green. Kept work becomes a **draft** PR into `loop/autopilot`.
   Killed work is logged with its reason, and a killed idea is not retried without new evidence.
4. **Log** (the planner). One row in `LEDGER.md`, the scorecard table updated, the next prompt
   sent. The worker's report is what wakes the planner; a timer every two hours is the fallback.

## What the loop can never do

These are enforced by `.claude/hooks/loop_guard.mjs` (tests in `scripts/loop-guard.test.mjs`),
not only asked for:

- **Merge anything.** No session merges until Hagen says so. Loop PRs go into `loop/autopilot`,
  never `main`, and stay drafts.
- **Push `main`** or deploy with the Vercel command line.
- In a loop session: read `.env`, call Stripe, Instantly, Resend, Supabase or Vercel, use any
  connector (email, calendar, Stripe and the rest), run the production scripts, or change repo
  settings and secrets.
- Send any email, text or message outside this machine, spend money, or touch a client's data.
- Put a call list in git. Lists name real people; they live in the gitignored `leads/` folder.

## Vercel

`vercel.json` turns off deployments for `auto/**` and `loop/**` branches, so the loop spends no
Vercel build minutes. The tests still run on every PR in GitHub Actions, free on a public repo.

## How Hagen ships what the loop made

Every kept change is a draft PR into `loop/autopilot`, with its before and after grades in the
body. When Hagen says to merge one (or all), the session he says it in merges into
`loop/autopilot`, then opens `loop/autopilot` → `main`; that PR gets a Vercel preview because its
merge commit lands on `main`. CLAUDE.md's "How we ship" still holds for that last step.

## Starting and stopping

- **Start:** in any Claude Code session in this repo, say "run the loop as the planner"
  (`PLANNER.md`). It schedules its own two-hour fallback timer, which lasts until that session
  closes or 30 days pass.
- **Stop:** tell the planner session "stop the loop", or close it. Workers finish their current
  job and go idle.
- A worker session joins by receiving a prompt that opens with the worker marker. Once it has,
  the guard treats it as a loop session for the rest of its life; start a fresh session for
  anything that needs secrets or connectors.

## Files

| File | What it is |
|---|---|
| `SCORECARD.md` | What 5 out of 5 means, the order of work, and the current grades |
| `PLANNER.md` | The planner's standing instructions |
| `WORKER.md` | The worker prompt template the planner fills in |
| `GRADER.md` | The fresh grader's instructions |
| `LEDGER.md` | One row per job: what was tried, the grades, kept or killed, the PR |
