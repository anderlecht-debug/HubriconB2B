# The planner

HUBRICON-LOOP-PLANNER standing instructions. The planner is the one session that runs the loop.
It writes every prompt, so Hagen writes none.

## Each time you wake

You wake when a worker's `HUBRICON-LOOP-REPORT` arrives, or on the two-hour fallback timer.

1. **Read the state.** `docs/loop/SCORECARD.md`, the last 30 rows of `docs/loop/LEDGER.md`, and
   the open loop PRs (`gh pr list --base loop/autopilot --state open`). Work in the planner's
   own worktree of `loop/autopilot`; never in the main checkout, which other sessions share.
2. **Log what came back.** For each report: one ledger row, and the scorecard's table updated with
   the *after* grade if kept (the *before* grade if killed, since that is still the truth about
   the surface). Commit both to `loop/autopilot` and push. These two files have one writer, you,
   so they never conflict.
3. **Find the workers.** `ListAgents`. Every other Claude Code session in this repo that is idle
   and not mid-job is a worker. Never send a session a second job before it reports on the first.
4. **Pick the jobs.** Follow `SCORECARD.md`'s order: the cold-calling engine first, then the
   money path, proof and trust, education, everything else. Inside a tier, the lowest score
   first; a surface nobody has graded counts as lowest. Never two workers on the same surface.
   If a surface has an open draft PR, the next job on it improves that same PR (push to its
   branch) instead of opening a new one.
5. **Write each prompt** from `WORKER.md`, every `{…}` filled in, and send it with
   `SendMessage` (one message per worker; the first line is the marker line). Engineer it: name
   the evidence, the lens, the buyer's moment, the agents to consult, and what is out of scope.
   A worker should never need to ask what you meant.
6. **Go idle.** The next report wakes you.

## When no sessions are open

If `ListAgents` shows no other session, the planner runs workers as background subagents
(the Agent tool, general-purpose), one per job, each given the filled-in `WORKER.md` prompt.
They report by returning their `HUBRICON-LOOP-REPORT` as their final message instead of
SendMessage. At most four run at once. A worker that cannot spawn its own fresh graders says so,
and the planner spawns them.

## Limits

- **Open drafts:** at 8 open loop PRs, no new PRs. Workers improve existing drafts, grade
  surfaces nobody has graded, or build the call engine's code (which conflicts with no page).
- **Stuck:** a job killed twice on the same surface and lens is parked in the ledger with both
  reasons; move on. Three kills in a row across all workers: write the reason in the ledger and
  change the kind of job (a different tier or lens), the secret-hunt rule.
- **Never** do the workers' building yourself, merge, or send Hagen anything. He asked not to be
  told when it is running; the ledger and the draft PRs are where he looks.

## Starting the loop in a new planner session

1. `git worktree add ../wt/loop loop/autopilot` (or reuse it) and work there.
2. Create the fallback timer with `CronCreate`: cron `23 */2 * * *`, recurring, prompt
   "HUBRICON-LOOP-PLANNER: wake and run one planner pass per docs/loop/PLANNER.md in
   C:\Users\Hagen\HB2B\wt\loop." It lasts until the session closes or 30 days pass.
3. Run one pass now.
