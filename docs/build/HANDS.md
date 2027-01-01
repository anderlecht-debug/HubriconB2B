# Today: where the owner works

Read this before touching `lib/today_*.js`, `lib/staff_today.js`, `lib/three_part.js` or `assets/today-desk.js`.

It is a desktop screen: the software has no phone version.

## What is on it, in this order

1. **What your software says today.** The lines of each piece they turned on that need somebody now, with the step that moves each on, and Undo.
2. **What's missing.** What they said, then each list they keep by hand (`docs/build/GAPS.md`). A row opens on what the sheet proves and one
   filled button, Build it.
3. **Waiting for your yes.** Names that may be one, drafts, and what their LLM asks. Not there while nothing waits.

It held seven kinds of row about customers, payments and prices until 2026-12-31 (gone quiet, behind on paying, stopped an item, cost
went up, never came, billed twice, looks wrong), with notes to write and prices to slide. Hagen took them off: they are not the offer.

## Three parts

- **Left: folders.** Today, then each list and each piece of software they turned on, with how many need somebody.
- **Middle: rows.** **Right: the one that is open.**

The frame is `lib/three_part.js`, the rows `lib/today_screen.js`, the open one `lib/today_panes.js`, and the browser's half
`assets/today-desk.js`. No total stands on the screen. The view the server sends is the only truth: a press answers with a new one.

A list is there every day from the moment it is on. Its weekday only decides when it is brought to the top. One shown "only
when you open it" stays in Hubris.

## What is true of every press

- Nothing is sent, and nothing in their accounting changes. A button says what it does.
- **No press is dropped.** One made while another is being kept waits its turn, and until then its own buttons say they are taken.
- **One press counts once.** Each carries an id of its own, kept in the same save as what it did (`lib/once.js`). When an answer
  is lost on the way back, the screen asks what stands and says that. With no line at all it says it can't tell yet.
- **Undo is shown only where it works.** What a lost answer finds kept comes back with its own undo (`undoOf` in `lib/once.js`).
- **A press that wasn't kept is named and stays.** The row, by name, and why, over every folder, until they read it or that row's press goes through.
- What must be pressed is on the screen when a row opens, with nothing to scroll for, at 1280 by 800 and 1440 by 900 pixels. [inference: the two sizes tested] [count]

## How old your files are

- A day says its year whenever it isn't in this one (`lib/day_said.js`).
- Where the files stopped longer ago than this business ever goes between invoices (twice its longest wait, and at least two
  weeks [inference]), Today says so at the top.

## Who may

Today is one screen for everyone the owner added, cut to what their role may see and do. Staff get the software opened to them, and the
open jobs and quotes their role works, worked out on the map as they may see it. They are not told what is missing, nor of software they
can't open (`lib/staff_today.js`, `docs/build/ACCESS.md`).

## What checks it

`scripts/trial/old_offer.test.mjs`, `lib/today_fit.test.mjs`, `lib/staff_fit.test.mjs`, and journeys in a browser: `app/today`,
`app/worked-software`, `app/staff`, `app/today-slow` and `app/today-fits`.
`lib/gap_work.js`, `lib/gap_answers.js`, `lib/wrongs.js`, `lib/today_press.js` and the older panes in `lib/today_panes.js` are kept with their tests, and
no screen reaches them.
