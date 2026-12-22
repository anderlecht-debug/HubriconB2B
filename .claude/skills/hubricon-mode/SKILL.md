---
name: hubricon-mode
description: How work is done in this repo, on Lauren Tan's agent setup (pstack). Use for any task here that is more than a one-line change - building, fixing, redesigning, investigating, reviewing, or running several agents at once.
---

# Hubricon mode

Lauren Tan's idea in one line: many agents can work at once only when each can prove its own work, so the proof comes
first and the speed follows. Her toolkit, pstack, is copied word for word in `.claude/pstack/` (MIT). This file says
how we use it. **Where this file, `CLAUDE.md` or `docs/foundation/RULES.md` differs from pstack, ours wins.**

## Start every task the same way

1. Say the goal and the check that proves it done, in one sentence each. The check can pass or fail. "Better" and "for
   an hour" are not checks. For a look, the check is a picture beside the reference it should match.
2. Open the playbook that fits and follow its steps. They are in `.claude/pstack/skills/poteto-mode/playbooks/`.

| The task | Playbook |
|---|---|
| A question about how something works | `investigation.md` |
| Something is broken | `bug-fix.md`: make it fail first, then fix it |
| New or changed behaviour, or a page | `feature.md` |
| Match a reference look | `prototype.md` for two or three real versions, then `feature.md` |
| Same behaviour, simpler code | `refactoring.md` |
| Several independent changes at once | `autopilot-stack.md` |
| Long or unattended work | `autonomous-run.md`, with a decision log (`show-me-your-work`) |
| Nothing fits, or it is very large | the skill `figure-it-out` |

3. Read a pstack skill as a file, `.claude/pstack/skills/<name>/SKILL.md`, when a step names it. The Skill tool does not
   list them. The first time, read `.claude/pstack/docs/harness/claude-code.md`: it turns Cursor's names into ours. A
   skill it names that is not in the folder was left out on purpose (`scripts/agents/sync-pstack.mjs`): skip that step.

## Several agents at once

Hagen asked for this way of working (2026-12-21), so use subagents whenever the work splits into parts that do not
touch the same files. Do a small job yourself.

- **`swarm`**: different parts, one agent each. **`arena`**: the same hard part, two or three attempts, keep the best
  and graft. **`interrogate`**: agents try to break the result, and only a finding shown by a run counts.
- Every agent that edits gets its own worktree (`isolation: "worktree"`) and its own files. Two agents never share a file.
  Where a session refuses worktrees, they share the checkout: each keeps to its own files and only the lead runs git.
- The first line of every brief is: `Read .claude/skills/hubricon-mode/worker.md before anything else.` Then the goal,
  the files, the check, and what to report. The brief is all it knows.
- **The agent that judges a change is never the one that wrote it.** Before a pull request that changes what a customer
  sees or what the product does, one fresh agent checks it by running it.
- Leave `model` out, so an agent runs on the session's model. A dearer model only when Hagen names it.
- You own what they hand back: read the diff and run the check yourself. Their summary is not proof.

## Proof

`npm run verify` drives the real site, booking, demo and signed-in app on this machine and keeps pictures
(`.claude/skills/verify-hubricon/SKILL.md`). A change to a surface is done when its journey passes and you have looked at
the picture. Then `npm run t`. A check you could not run is reported as not run.

## Ours, where pstack says otherwise

- **Only Hagen merges.** `autopilot-full.md` and `shipping.md` are never used to land anything. Stop at verified and green.
- Pull requests open as drafts, one change each, titled as a plain sentence. No force-push.
- Nothing is sent, spent, or changed in production without Hagen's yes, even where pstack says to just do it.
- Every commit body has a `Moat:` line. Text for customers or from agents passes `python3 tools/agent_check.py`.
- Only `gh api` works here, not `gh pr`. There is no Bugbot, `/loop`, `/deslop` or `cursor-team-kit`.
- Comments in this code explain why, and stay. Do not run `no-comments` over them.
- Replies are for Hagen: plain words, the result first, no names of principles or playbooks.

## When Hagen corrects something twice

Use the skill `correct`. Make the mistake impossible in code or a test, and prove the check fails on the real past
mistake. A line in a document is the last resort, because nothing fails when an agent skips it.
