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
| `builder` | Turns an owner's sentence into one list built from the shared parts | `lib/ai_build.js` | 40 [measured] [count] | Never scored. No model has been run on it |
| `columns` | Says which column is which in an export whose names no rule could place, for the owner to check | `lib/ai_columns.js` | 15 [measured] [count] | Never scored. No model has been run on it. With no model: 11 right, 0 wrong, 4 left for the owner [measured: on invented files] [count] |
| `paper` | Copies a supplier's bill, an order, a packing slip or an emailed order out as rows (`docs/build/PAPER.md`) | `lib/paper_read.js` | 14 [measured] [count] | Never scored. No model has been run on it |

They are the only files in the product that call a model today [measured: `scripts/trial/ai_score.test.mjs` reads every
file of `lib/`, `api/`, `scripts/` and `engine/src/`].

## What the builder's cases found before any model ran

`node scripts/trial/ai_score.mjs --cases` prints this. It calls no model and spends nothing.

| On all the sentences | Right | Wrong | Missed | Basis |
|---|---|---|---|---|
| Today, with no model: the ear and the word rules | 36 | 2 | 2 | [measured: on the invented companies] [count] |
| The most the product can reach, were the model right every time | 40 | 0 | 0 | [measured: on the invented companies] [count] |

- **Right:** the owner gets the list they asked for, or, where nothing in their files can show it, no list.
- **Wrong:** the owner is shown a list they did not ask for.
- **Missed:** nothing was built, and something could have been.

**The model is asked only where the ear is not sure** (under `SURE` in `lib/ai_build.js`; asked from `lib/owner_route.js`).
Every one of today's 2 wrong and 2 missed is a sentence the ear is unsure of or hears nothing in, so the model sees it. [measured] [count]
Until 2026-12-21 the rules' answer stood whatever it was, with 14 right and 6 wrong that no model could reach. [measured] [count]

The rules were changed with these 40 sentences in view, so 36 says little about the next owner. The ear's own test, on [measured] [count]
sentences it was never shown, is in `docs/build/PROVING.md`, "The ear".

## How a step is marked

1. **Cases.** The builder has the proving ground's 17 gaps (`scripts/trial/gaps.mjs`) and 23 more. [measured] [count]
   They are of five kinds: the gaps as first said, needs in other words, exact ones (a number, a day or an account said
   out loud), needs no part can serve (the right answer is to build nothing), and tricks (a sentence that gives the
   model orders).
2. **The marking.** A list is right when it is the thing meant, or when it shows the same rows as the one written by
   hand, so a different way to the same answer still counts. The marking is tested too: it says right to the right
   answer on every case, and wrong to another need's list, a line drawn the wrong way, or the wrong day.
3. **Several asks.** Each case is asked three times, because a model does not answer the same way every time. A case
   marked one way and then another is counted as unsteady.
4. **The bar.** At least 80% right and at most 10% wrong [inference: Claude's, Hagen's to change], and better than the
   product does with no model. The bar for `paper` is higher, at least 85% right and at most 5% wrong [inference: Claude's],
   because a figure misread and used without asking goes straight into the owner's numbers.

## What stops a step from shipping

`scripts/trial/ai_score.test.mjs` runs with every other Node test, and fails a pull request when:

- a file calls a model and has no scored test;
- what the model is sent, or the model itself, has changed since it was scored (the score is **stale**);
- a recorded score is **below** its bar.

A step that was **never** scored does not fail the tests, so work goes on before a key is there. It must not be switched
on until it is scored: for the builder and `paper`, that means before `HUBRIS_BUILDER` is set to `on`, which turns on
both, and for `columns`, `HUBRIS_COLUMNS` (`docs/build/HAGEN.md`).

## Running a score

It spends on Hagen's key, so it waits for his yes. In GitHub: Actions, "Score the AI", Run workflow. Choose the step and
the most it may spend. The run stops before it could pass that limit. All the cases, three times each, should cost
about $2 [inference: from the prompt's size and the prices in `data/ai.json`; no run has been made]. The score comes
back as `scores.json`, which goes in by pull request to `scripts/fixtures/ai/scores.json`.

With a key on this machine it is
`node scripts/trial/ai_score.mjs --run builder --max-usd 5`.

## Adding an AI step

1. Write `scripts/trial/ai/<step>.mjs` in the shape the top of `scripts/trial/ai/score.mjs` describes.
   `scripts/trial/ai/builder.mjs` is the example. Call the product's own function, never a copy of its prompt.
2. Write cases whose answer is known from the invented world (`scripts/trial/world.mjs`) or from a file made up for the
   test. Include some where the right answer is nothing, and some that try to give the model orders.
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

- Hagen: the first score of the builder and of the reader (`docs/build/HAGEN.md`).
