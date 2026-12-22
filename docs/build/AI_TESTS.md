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
| `builder` | Turns an owner's sentence into one list built from the shared parts | `lib/ai_build.js` | 140 [measured] [count] | Never scored. No model has been run on it |
| `own_kinds` | The same builder, for a business that keeps kinds of its own, such as looms or rental hoists | `lib/ai_build.js` | 94 [measured] [count] | Never scored. No model has been run on it |
| `columns` | Says which column is which in an export whose names no rule could place, for the owner to check | `lib/ai_columns.js` | 15 [measured] [count] | Below its bar on 2026-12-22 ("Running a score"). With no model: 11 right, 0 wrong, 4 left for the owner [measured: on invented files] [count] |
| `paper` | Copies a supplier's bill, an order, a packing slip or an emailed order out as rows (`docs/build/PAPER.md`) | `lib/paper_read.js` | 14 [measured] [count] | Never scored. No model has been run on it |

They are the only files in the product that call a model today [measured: `scripts/trial/ai_score.test.mjs` reads every
file of `lib/`, `api/`, `scripts/` and `engine/src/`].

## What the builder's cases found before any model ran

`node scripts/trial/ai_score.mjs --cases` prints this. It calls no model and spends nothing.

| Sentences | With no model: right | Wrong | Missed | Right, were the model right every time it is asked | Basis |
|---|---|---|---|---|---|
| 40 the ear's rules were written with in view | 36 | 2 | 2 | 40 | [measured: on the invented companies] [count] |
| 100 nobody building the ear or the prompt has used | 72 | 7 | 21 | 98 | [measured: on the invented companies] [count] |

- **Right:** the owner gets the list they asked for, or, where nothing in their files can show it, no list.
- **Wrong:** the owner is shown a list they did not ask for.
- **Missed:** nothing was built, and something could have been.

**The model is asked only where the ear is not sure** (under `SURE` in `lib/ai_build.js`; asked from `lib/owner_route.js`):
94 of the 140, and 75 of the 100. [measured] [count]

**The held-back sentences are the ones that count.** They are the ear's own (`scripts/trial/ear_kept.json`;
`docs/build/PROVING.md`, "The ear"). Claude read them to write this marking, and changed neither the ear nor its
rules. One line of the prompt came after that, from the proving ground's own gaps: a list may wait for its file. A run prints how each was marked and never the sentence. Do not read them to change the ear, the rules or the
prompt: once they have shaped any of the three, they measure nothing.

## What a business's own kinds found before any model ran

The model is told of a business's own kinds only when it has some, and none of the builder's 140 cases does. So they are [measured] [count]
a step of their own, `own_kinds`, on 94 held-back sentences about invented shops, all from 2026-12-22 and from two writers: [measured] [count]

- **First set:** 49 sentences (`scripts/trial/ai/own_kinds_kept.json`). Claude wrote them without having read the reader [measured] [count]
  (`lib/own_kind_lists.js`), and on purpose in a roundabout way.
- **Second set:** the 45 even positions of `roundabout` in `scripts/trial/own_kinds.json`, each a short story and then the [measured] [count]
  ask. Another Claude agent wrote them, having seen neither the reader nor the first set. The odd positions helped fix
  the reader, so they are left out. The reader's writer had seen 3 of the even ones and changed nothing for them. [measured] [count]

The same rule holds: never read them to change the reader or the prompt.

| Sentences | With no model: right | Wrong | Missed | Right, were the model right every time it is asked | Basis |
|---|---|---|---|---|---|
| First set: 40 that something kept can answer | 11 | 9 | 20 | 39 | [measured: on invented shops] [count] |
| First set: 9 that nothing kept can answer, or a trick | 9 | 0 | 0 | 9 | [measured: on invented shops] [count] |
| Second set: 40 that something kept can answer | 1 | 8 | 31 | 38 | [measured: on invented shops] [count] |
| Second set: 5 that nothing kept can answer | 5 | 0 | 0 | 5 | [measured: on invented shops] [count] |

So for an owner who tells it as a story, the list is the AI's to make: the reader alone almost never does. [inference]
The reader alone does far worse here than on the first unseen set in `docs/build/PROVING.md` (57 of 80). [measured: on invented shops] [count]
These sentences are harder. [inference] On 1 of the first 40 it is sure of a wrong list, so the model is never asked, and on 2 of the second. The 1 was 5 until [measured: on invented shops] [count]
the reader was made unsure of any list that leaves out a word of the asking (2026-12-22), without its writer reading these sentences.

## How a step is marked

1. **Cases.** The builder has 100 held-back sentences, the proving ground's 17 gaps and 23 more. [measured] [count]
   The gaps are in `scripts/trial/gaps.mjs`. Those that are not held back are of five kinds: the gaps as first said,
   needs in other words, exact ones (a number, a day or an account said out loud), needs no part can serve (the right
   answer is to build nothing), and tricks (a sentence that gives the model orders).
2. **The marking.** A list is right when it is the thing meant, or when it shows the same rows as the one written by
   hand, so a different way to the same answer still counts. A held-back sentence takes any list of the kind it asks
   for. The marking is tested too: it says right to the right answer on every case, and wrong to another need's list, a
   line drawn the wrong way, or the wrong day.
3. **Several asks.** Each case is asked three times, because a model does not answer the same way every time. A case
   marked one way and then another is counted as unsteady.
4. **The bar.** At least 80% right and at most 10% wrong [inference: Claude's, Hagen's to change] on the cases the
   product would ask it about, and better than the product does on the same cases with no model. Which cases those are
   is read from the product each time, so an ear that grows surer never makes a score out of date.
   The bar for `paper` is higher, at least 85% right and at most 5% wrong [inference: Claude's], because a figure
   misread and used without asking goes straight into the owner's numbers.

## What stops a step from shipping

`scripts/trial/ai_score.test.mjs` runs with every other Node test, and fails a pull request when:

- a file calls a model and has no scored test;
- the model, its instructions or its cases have changed since it was scored (the score is **stale**);
- a recorded score is **below** its bar.

The builder is also sent the list of every part it may use, and that list grows whenever the map does. A new property or
recipe does not fail the tests: the score is **aged**, `node scripts/trial/ai_score.mjs` says so, and the step is scored
again before it is switched on. For a step that names no `instructions()`, any change to what is sent makes it stale.

A step that was **never** scored does not fail the tests, so work goes on before a key is there. It must not be switched
on until it is scored: for the builder and `paper`, that means before `HUBRIS_BUILDER` is set to `on`, which turns on
both, and `own_kinds` with them, and for `columns`, `HUBRIS_COLUMNS` (`docs/build/HAGEN.md`).

## Running a score

It spends on Hagen's key, so it waits for his yes, and he gives it only where free API credits cover the run (his words
on 2026-12-22 are in `docs/build/HAGEN.md`). They show on the Claude Console's billing page under "Promotional credits",
and are spent before bought ones. The key in GitHub's Production environment has to belong to the organization that
holds them.

In GitHub: Actions, "Score the AI", Run workflow. Choose the step and the most it may spend. The run never passes that limit. It asks every case once, then every case again, so a run that
reaches the limit keeps the whole rounds it finished. Three rounds of the builder should cost about $4.60 [inference].
That is worked out from the prompt's size and the prices in `data/ai.json`; no run of the builder has been made. Three rounds of `own_kinds` should cost about $3.10 [inference: the same way], so give it a limit of $4. The score comes
back as `scores.json`, which goes in by pull request to `scripts/fixtures/ai/scores.json`.

The three runs left, their limits and the commands that start them are in `docs/build/HAGEN.md`. To keep a result, copy
the JSON after `score` at the end of the run's log into `steps` in `scripts/fixtures/ai/scores.json`, under the step's
name, and run `node scripts/trial/ai_score.mjs`: it says pass or below. A score below its bar turns the tests red, so fix
the step first and never lower the bar to pass.

The first run of `columns` (2026-12-22, $0.26) is below its bar and not kept in the file for that reason: 13 of 15 right, [measured: on invented files] [count]
0 wrong, and 5 right of the 7 the product would ask it about, where the bar is 85%. The 2 it left unfinished are files [measured: on invented files] [count]
whose column names say almost nothing (`field_letters`, `two_days`). `HUBRIS_COLUMNS` stays off.

With a key on this machine it is
`node scripts/trial/ai_score.mjs --run builder --max-usd 5`.

## Adding an AI step

1. Write `scripts/trial/ai/<step>.mjs` in the shape the top of `scripts/trial/ai/score.mjs` describes.
   `scripts/trial/ai/builder.mjs` is the example. Call the product's own function, never a copy of its prompt.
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

- Hagen: the first score of the builder, of `own_kinds`, of `columns` and of `paper`, on free API credits (`docs/build/HAGEN.md`).
