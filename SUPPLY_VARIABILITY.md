# SUPPLY_VARIABILITY.md: the rules from the 27 Nov handoff

The full handoff of 27 Nov 2026 (sections 1–10, appendices A–C) is in
`docs/agents/handoff-2026-11-27.md`, unchanged. Wherever the repo cites "SUPPLY_VARIABILITY.md
section N", read that file's section N. Newer instructions win over it: CLAUDE.md,
`docs/agents/CONTEXT.md` ("Current state") and `docs/loop/`.

This file was cut to the rules most tasks need on 1 Dec 2026, because CLAUDE.md loads it into
every session and the full handoff was 113 KB.

## Labels

DECIDED: Hagen said it. BUILT: it exists in a file. PROPOSED: a design he hasn't approved.
ANSWERED: decided by best practice on his 27 Nov instruction; treat as decided.

## Never without Hagen's explicit yes

Sending any email or message outside the repo; spending money or credits; merging (since
30 Nov, nothing merges until he says so); touching production or live billing; changing the
fee; sharing any client's figures across brands; giving legal or customs advice.

## Rules most tasks need

- Label every number measured, sourced or inference. Never invent a quote (quote policy:
  `docs/agents/CONTEXT.md`). Client text passes `tools/agent_check.py --client`.
- Claim only what is built and measured (O5). Never quote the "5.7 to 4.0 days" simulation (O2).
- Client data never goes into git; `runs/`, `brands/` and `leads/` are gitignored (8.3, O12).
- No client's figures reach another brand; only events are shared until a lawyer signs off the
  consent terms (O13).
- Hagen sends every message; agents draft and check (O23, D14).
- No cold email until a mailing address is in OPERATIONS.md (O16), and none to the EU or UK (8.2).
- No profit billed without the SKU's cost (O20); only platform-confirmed dollars are billed
  until about 20 brands pool (O17).
- Shadow mode on a new brand until 8 or more sealed moves are graded with at least 80% inside
  the band (O18).
- A correction becomes, in order of preference: a check, a data fix, then an agent-file line (5.4).
- Loop caps: 3 checker passes and 2 red-team send-backs, then the run is "stuck" (O7).

## Where the rest is (`docs/agents/handoff-2026-11-27.md`)

| Section | Holds |
|---|---|
| 1 | The problem, the fix, what has been proven |
| 2 | The nine agents (live files: `.claude/agents/`) |
| 3 | Installing them; the checker's rules (3.3) |
| 4 | How they work together; loops |
| 5 | Self-improvement: CORRECTIONS.md, NUMBERS.md, the golden set |
| 6 | The black box: the client's view and Hagen's run log |
| 7 | Decisions D1–D23 and rejected ideas |
| 8 | Data and consent |
| 9 | O1–O23, answered |
| 10 | Build order |
| A, B | The original agent files and CONTEXT.md (live versions: `.claude/agents/`, `docs/agents/CONTEXT.md`) |
| C | Glossary: the plain words clients see |
