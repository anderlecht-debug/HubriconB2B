# INNER_LOOP.md: one question, through the fewest agents that can answer it

This is the procedure for the inner loop (docs/history/SUPPLY_VARIABILITY.md, section 4.4). Whoever starts
the agents follows it: Claude Code in the VS Code panel today, a scheduled job later (O8).
It turns one client question into one run folder that Hagen can check without reading a
single agent conversation (section 6.3).

The council of all nine agents is for decisions about the business. A routine client question
takes this route and no other.

## The route

```
factory-physicist ──> stein-estimation-scientist ──> checker ──> seal ──> feynman-red-team ──> jobs-product-designer ──> checker + trace ──> outcome ──> finish
                      (only if the data is small                              │ fix first (at most twice)
                       or sold-out days are in it)                            └──> back to the author, with the verdict table
```

| Step | Who | Writes | The command that follows |
|---|---|---|---|
| 0 | the operator | the run folder | `python3 tools/new_run.py <code> --data <kind> --question "..." --input FILE ...` |
| 1 | factory-physicist | `notes/factory-physicist.md`, and any script it ran, next to it | `python3 tools/agent_check.py <run>/notes/factory-physicist.md --agent factory-physicist --log <run>/checker.txt` |
| 2 | stein-estimation-scientist, only when the history is short or sold-out days are in it | `notes/stein-estimation-scientist.md` and its script | the same, with `--agent stein-estimation-scientist` |
| 3 | the operator | the sealed prediction | `python3 tools/check_run.py <run> --seal VALUE LOW HIGH NAIVE` |
| 4 | feynman-red-team | `verdict.md` | `python3 tools/agent_check.py <run>/verdict.md --agent feynman-red-team --log <run>/checker.txt` |
| 5 | jobs-product-designer | `client_view.md` | `python3 tools/agent_check.py <run>/client_view.md --client --log <run>/checker.txt --json <run>/numbers.json`, then `python3 tools/check_run.py <run> --trace` |
| 6 | the operator | `outcome.json` | `python3 tools/record_run.py <run> outcome --actual DOLLARS` |
| 7 | the operator | the finished `run.json` | `python3 tools/record_run.py <run> finish`, then `python3 tools/check_run.py <run> --clean` |
| 8 | Hagen, for a real client only | `<run>/move.json`, then the call on the client's Record | `hubricon call <client> --file <run>/move.json --dry`, read it, then `hubricon call <client> --file <run>/move.json` |

Step 8 is how a real client receives the call. The seal in step 3 is the run folder's, a hash
nobody but Hagen can see. `hubricon call` (engine `referee.py`) writes the move on the client's
Record, seals it there with `seal.py` before anything is sent, emails it, and marks it
delivered with the time. For a card client still waiting, it then charges the card: go-live
fires on the first delivered call, never on a seal alone. `--dry` prints the email and writes
nothing; that is the review before anything reaches the client. Rerun the same file and it
resumes, never writing, sealing or sending twice. The file names the move's kind (`price`,
`cost` or `other`), the move in words, `expected_usd` with `low_usd` and `high_usd`, `per`
(`month` or `once`), the grade (`kind` from `engine/src/hubricon_engine/grades.py`, what it
is measured `on`, and the day it is due `by`) and the rows it `rests_on`; `referee.py` holds an
example. Made-up data never goes to step 8.

After each agent finishes, the operator records it:

```
python3 tools/record_run.py <run> step <agent> --summary "..." --why "..." \
    --number "name|value|unit|label" --tokens N
```

Nothing in `run.json` is typed by hand. `record_run.py` writes the agents, their order, their
conclusions, the tokens and the times. `check_run.py` derives the shares and refuses a record
that disagrees with the files beside it.

## The rules of the loop

1. **A note is named after its author.** `notes/<agent>.md`, nothing else. A script the agent
   ran is saved next to it, so the red team re-runs it instead of trusting its output.
2. **The checker comes before the red team.** A note that fails the checker goes back to its
   author with the rule list. The red team never reads an unchecked note.
3. **The prediction is sealed before anyone looks at the outcome.** The seal holds the
   predicted dollars, the range, and what the naive method would have said. `check_run.py`
   refuses a seal once an outcome is recorded, and refuses an outcome without a seal.
4. **The naive baseline is part of the seal.** Without it nobody can tell whether Hubricon
   added anything (section 5.2). For a store, the naive method is the store's own sales
   speed with sold-out days counted as slow days.
5. **The red team says ship, fix first or stop.** "Fix first" is recorded with
   `record_run.py <run> send-back`, and the work goes back to its author with the verdict
   table. Passing the checker shows a claim is labelled, never that it is true (section 3.3).
6. **The client view computes nothing.** Every number in `client_view.md` is a number from a
   note, as written or rounded. `check_run.py <run> --trace` fails one that is not. The
   designer translates, and the notes carry the maths.
7. **The client never sees the agents.** No agent names, tokens or disagreements in
   `client_view.md` (O22). The first line has no jargon (`--client`).
8. **One client per folder.** Another client's code or data in a run folder fails the run
   (section 8.3). Made-up data says so on the first line of the client view, and is never
   shown as a result.

## The caps (O7)

- **3 checker passes** on any one text in one round. A send-back starts a new round. A text still
  failing at the third pass of its round is stuck.
- **2 red-team send-backs** in a run. A third "fix first" is stuck.

A stuck run is finished with `record_run.py <run> finish --status stuck`. It writes a line in
`runs/ALERTS.md`, and it goes to Hagen with the last verdict table. Nobody raises a cap to
get a run through. Stuck runs above 1 in 10 mean the cap or the agents need work.

A send-back starts a new round of checker passes for every text, so the red team can re-write its
verdict and the author can revise a note after each send-back (correction C7). Inside a round, fix
everything the rule list names before logging again; a dry run without `--log` costs nothing.

## When the loop is clean

A run is clean when it is valid, its status is `ok` and it raised no alert:
`python3 tools/check_run.py <run> --clean` exits 0. `python3 tools/check_run.py --all`
counts the clean runs in a row. Five in a row, across at least two datasets or clients,
unlock the scheduled outer loop (O6). One failure after that resets the count.

## What the operator tells each agent

Keep the brief to the facts the agent cannot find for itself:

- the run folder, and that it reads `inputs/` and nothing outside the folder;
- the question, word for word from `run.json`;
- what kind of data it is (client, public or made-up), and that made-up data is labelled;
- the file it writes, and the checker command that file must pass before it reports;
- for the red team: the notes to attack, the scripts to re-run, and the sealed prediction;
- for the designer: that every number comes from the notes, in the plain words of the
  glossary (docs/history/SUPPLY_VARIABILITY.md, Appendix C).

Each agent runs as its own subagent and reads only the files, so none of them answers to
please the one before it (section 3.4).

## Testing the loop without a brand

No brand has sent data, so the loop is tested on stores that do not exist:

```
python3 tools/make_test_data.py --seed 1 --out DIR
python3 tools/make_test_data.py --grade DIR
```

The first writes three files a run is given, and a `held-back/` folder it is never given. The
second prints what the held-back days earned, and is run only after the seal. Every such run
is `--data made-up`. Its numbers show that the loop works. They say nothing about what
Hubricon does for a brand.

## Where runs live

`runs/` is gitignored, and a check fails the build if anything under it is tracked. In
production the folders go to a private Supabase bucket, one folder per client code (O12).
A real brand name never appears in a path.
