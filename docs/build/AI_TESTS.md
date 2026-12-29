# Scored tests for the AI (Argo)

An AI step is one place the product asks a model for something. A model can answer well one day and badly after a
changed prompt, a new part or a new model, and no ordinary test sees it. So every AI step is put to cases on invented
companies whose right answer is known, and it is marked before it ships. This is Argo's second gate. The first, the
release check (`docs/build/ARGO.md`), covers tools already built.

Every company, owner and sentence is invented, and the sentences are Claude's. A score says how a step does on these
cases and nothing about how owners talk. [inference]

## Where each step stands

| Step | What it does | File | Cases | Its score |
|---|---|---|---|---|
| `columns` | Says which column is which in an export whose names no rule could place, for the owner to check | `lib/ai_columns.js` | 15 [measured] [count] | No score stands. The first run fell below its bar, and the rules and one case have changed since ("What the columns run found"). With no model: 12 right, 0 wrong, 3 left for the owner [measured: on invented files] [count] |
| `paper` | Copies a supplier's bill, an order, a packing slip or an emailed order out as rows (`docs/build/PAPER.md`) | `lib/paper_read.js` | 14 [measured] [count] | Never scored. No model has been run on it |

They are the only files in the product that call a model today [measured: `scripts/trial/ai_score.test.mjs` reads every
file of `lib/`, `api/`, `scripts/` and `engine/src/`].

The two steps that built a list from an owner's sentence, `builder` and `own_kinds`, were deleted on 2026-12-29 without ever being scored:
the owner's own LLM builds now, on the owner's own plan.

## What the columns run found

One run, 2026-12-22, `claude-opus-5-6`, three rounds, $0.26: https://github.com/anderlecht-debug/HubriconB2B/actions/runs/51005107240. [measured]
Of 15 cases, 13 right, 0 wrong and 2 missed, the same in every round. On the 7 the product asked it about then, 5 right (71%), [measured] [count]
under the bar of 85% (`scripts/trial/ai/columns.mjs`). [measured] The bar has not moved. Two things have, both after seeing that result, so only a new run can say the step passes:

- **`field_letters`** ("Field A" to "Field G"): the model left out the customer and the product. It is sent no value, so it
  could not tell two columns of words apart. The values can, free: the customer holds for a whole invoice and the
  product changes on it. `lib/columns.js` now finds the invoice's column by its shape and fills in both, and the product
  no longer asks the model about this file. On 1,500 invented files under such headings (`node scripts/trial/blind_bench.mjs`) it filled in the product 717 times, none wrong, [measured] [count]
  and the customer 188 times right and 6 wrong, every wrong one in a file with no customer in it. Before, it filled in neither. [measured] [count]
- **`two_days`** ("Dt one", and "Dt two" always three days after): the model left the day for the owner, and the case
  called that a miss. The case was wrong. The first day may be the order's and the second the invoice's, and nothing in the
  file says which, so leaving it is the right answer and filling in either is now marked wrong.

## How a step is marked

1. **Cases.** Each has a known right answer, from the invented companies or from a file made up for the test. Some are held back:
   nobody building the step has read them. Some have nothing as their right answer, and some try to give the model orders.
2. **The marking.** Right, wrong or missed, against that answer. The marking is tested too: it says right to the right answer on every
   case, and wrong to another case's.
3. **Several asks.** Each case is asked three times, because a model does not answer the same way every time. A case
   marked one way and then another is counted as unsteady.
4. **The bar.** At least 80% right and at most 10% wrong [inference: Claude's, Hagen's to change] on the cases the
   product would ask it about, and better than the product does on the same cases with no model. Which cases those are
   is read from the product each time, so rules that grow surer never make a score out of date.
   The bar for `paper` is higher, at least 85% right and at most 5% wrong [inference: Claude's], because a figure
   misread and used without asking goes straight into the owner's numbers.

## What stops a step from shipping

`scripts/trial/ai_score.test.mjs` runs with every other Node test, and fails a pull request when:

- a file calls a model and has no scored test;
- the model, its instructions or its cases have changed since it was scored (the score is **stale**);
- a recorded score is **below** its bar.

For a step that names no `instructions()`, any change to what is sent makes its score stale.

A step that was **never** scored does not fail the tests, so work goes on before a key is there. It must not be switched
on until it is scored: for `paper`, that means before `HUBRIS_BUILDER` is set to `on`, and for `columns`, `HUBRIS_COLUMNS` (`docs/build/HAGEN.md`).

## Running a score

It spends on Hagen's key, so it waits for his yes, and he gives it only where free API credits cover the run (his words
on 2026-12-22 are in `docs/build/HAGEN.md`). They show on the Claude Console's billing page under "Promotional credits",
and are spent before bought ones. The key in GitHub's Production environment has to belong to the organization that
holds them.

In GitHub: Actions, "Score the AI", Run workflow. Choose the step and the most it may spend. The run never passes that limit. It asks every case once, then every case again, so a run that
reaches the limit keeps the whole rounds it finished. The score comes
back as `scores.json`, which goes in by pull request to `scripts/fixtures/ai/scores.json`.

The two runs left, their limits and the commands that start them are in `docs/build/HAGEN.md`. To keep a result, copy
the JSON after `score` at the end of the run's log into `steps` in `scripts/fixtures/ai/scores.json`, under the step's
name, and run `node scripts/trial/ai_score.mjs`: it says pass or below. A score below its bar turns the tests red, so fix
the step first and never lower the bar to pass.

With a key on this machine it is
`node scripts/trial/ai_score.mjs --run paper --max-usd 4.50`.

## Adding an AI step

1. Write `scripts/trial/ai/<step>.mjs` in the shape the top of `scripts/trial/ai/score.mjs` describes.
   `scripts/trial/ai/columns.mjs` is the example. Call the product's own function, never a copy of its prompt.
2. Write cases whose answer is known from the invented world (`scripts/trial/world.mjs`) or from a file made up for the
   test. Hold some back that nobody building the step has read, and mark them `unseen: true`. Include some where the
   right answer is nothing, and some that try to give the model orders.
3. Name the step in `scripts/trial/ai/steps.mjs`, and add its row to the table above.
4. `node scripts/trial/ai_score.mjs` shows what the product does without it. That is the line it has to beat.

What makes a good right answer, by kind of step:

| The step | What to mark it against |
|---|---|
| Matching a file's unknown columns | The column the invented file was written with. A wrong match is worse than a question |
| Reading a bill, order or scan | Every line, and the total printed on the paper. A line made up is wrong; a line left out is missed |
| Sorting free text into kinds | The kind the sentence was written to be, and "none of these" as an answer |
| Finding things by meaning | The thing meant, in the first few shown |
| Answering from the owner's own words or documents | The answer and the line it came from. An answer with no source is wrong |

## Next action

- Hagen: the first score of `paper`, and a second of `columns`, on free API credits (`docs/build/HAGEN.md`).
