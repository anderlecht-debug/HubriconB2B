# CORRECTIONS.md: what was wrong, and what it became

One entry per correction, newest last. A
correction comes from Hagen, from a client (by client code, never by name), or from the red
team. No client data goes in this file.

Every correction becomes one of three things, in this order of preference:

1. **a check**: a rule in `tools/agent_check.py` or a test, so a script catches it next time;
2. **a data fix**: a change to `docs/agents/NUMBERS.md` or `docs/agents/CONTEXT.md`;
3. **an agent-file line**: only when neither of the first two can hold it.

Each entry has the same six fields: Date, From, What was wrong, What it became, Commit, Why.
`python3 -m unittest tools.test_memory` fails an entry that is missing one. To add an entry,
copy the last one, give it the next number, and open a pull request that says which
correction it answers. A rollback is a `git revert` of that merge, logged here as a new entry.

Nothing in this file
came from a client: Hubricon has none yet.

## C1. "We've already done it" against "no claimed results"

- Date: 2026-11-27
- From: the handoff (O5), resolving a tension between two of Hagen's own instructions
- What was wrong: copy could slide from "we built it" (true of the engine and the Profit Record) to a claim of clients, results or dollars that nobody has measured.
- What it became: check and data fix. The `label` rule of `tools/agent_check.py` fails any number in client text that carries no measured, sourced or inference label, and CONTEXT.md says under "What is true today" that there are no paying customers and no measured result on a real brand.
- Commit: a64361e
- Why: Hagen's own outreach rule (D15). Passing the check shows a claim is labelled, never that it is true, so the red team still reads everything.
