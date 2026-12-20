# NUMBERS.md: the one place headline numbers are quoted from

`docs/agents/CONTEXT.md` and every text about Hubricon quote numbers from this file and
nowhere else. A number that is not a row here does not
go in the shared brief or in front of a client.

```
python3 tools/agent_check.py docs/agents/CONTEXT.md --only numbers
python3 tools/agent_check.py <client text> --client --numbers
```

The first must exit 0. The second also fails a number whose only status here is
`unverified` or `unverified simulation`.

## How to read a row

- **Number** is the figure as written, with its `$` or `%`. A range is one row, and both
  ends count. The checker matches the value, its decimals and its kind, so `4.0` is not `4`
  and `20%` is not `20`. It does not match what the figure is about. A row is a floor, not a
  proof.
- **Status** is one of the ten words below. Nothing else is accepted.
- **Source or script** is the file that states it or the test that recomputes it.
- **Date** is the date on the source.

| Status | Meaning | May a client see it? |
|---|---|---|
| proved | Follows by arithmetic or a proof that a test in this repo re-runs | Yes |
| measured | Counted or timed in this repo, by the file or test named | Yes |
| sourced | Stated by a named document. Not re-measured here | Yes, with its source |
| simulated | Came out of a simulation on made-up data. Never evidence of a result | Only labelled "simulation" |
| estimate | Worked out from stated assumptions. Not measured | Only labelled "estimate" |
| decided | A goal, price or bar Hagen set. Not a fact about the world | Yes, as a goal |
| assumption | A value chosen to make a calculation run | Only labelled "assumed" |
| inference | Reasoned by an agent from the rows above it | Only labelled as inference |
| unverified | Nobody can point to where it came from, or it has been contradicted | No |
| unverified simulation | From a simulation that may have had a bug and cannot be re-run | No |

No number here is a result on a real customer. Hubricon has no paying customers and no
measured result on a client (CONTEXT.md, "What is true today").

## The goal (27 Nov 2026)

| Number | Unit | What it is | Status | Source or script | Date |
|---|---|---|---|---|---|
| 300 | cold calls a day | Hagen's daily call target | decided | docs/agents/CONTEXT.md, "The goal, in Hagen's words" | 2026-11-27 |
| 1 | new paying client | The target per day of calls | decided | docs/agents/CONTEXT.md, "The goal, in Hagen's words" | 2026-11-27 |
| $1000 | a month | The new price | decided | docs/agents/CONTEXT.md, "The goal, in Hagen's words" | 2026-11-27 |
| 1000 | paying clients | Where the calls stop | decided | docs/agents/CONTEXT.md, "The goal, in Hagen's words" | 2026-11-27 |
| 11 | out of 5 | Hagen's bar for work | decided | docs/agents/CONTEXT.md, "Hagen's standards" | 2026-11-22 |
| 5 | points | The scale work is graded on | decided | docs/agents/CONTEXT.md, "Hagen's standards" | 2026-11-22 |
