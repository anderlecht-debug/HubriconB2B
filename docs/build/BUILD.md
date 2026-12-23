# The build screen: one piece of their software, and what it stands on

Hagen, 2026-12-22: "not sure if we've designed what the build section looks like for when we are building them software
solution, which is what you should be working on. But it needs to look great and it needs to be seamlessly integrated with
their business as we want to be the foundation." (Hagen, 2026-12-22)

So each thing we build has a screen that shows it wired into the business: the owner's words, then a drawing that goes
from their files, through their business, to what we built, to where they see it. Under it, what it found today, and one
of those followed back to the lines of their own files it came from.

Read this before touching `lib/build_map.js`, `lib/build_trace.js`, `lib/build_screen.js`, `lib/build_page.js` or
`lib/built_table.js`.

## The addresses

| Address | What opens |
|---|---|
| `#business?build=<name>` | A list the owner has on, or one ready for them to turn on. The same screen, in its own state |
| `#business?build=<name>&row=<key>` | The same, with that row followed back instead of the first |
| `#business?build=ai:<id>` | A list their own AI built, waiting for their yes (`docs/build/TOGETHER.md`): the same drawing, what Argo checked, and the one it would replace beside it |
| `#business?build=gap:<id>` | Something bigger they asked for (`lib/takes.js`): what it would do and what it takes. Once something is built from that gap, it opens the build |
| `#built` | The box they say it in, everything they run on in one drawing, and one table of their software |

Telling Hubris a gap (`POST /api/owner { gap: { do: "say", words } }`) answers with `open`, one of these addresses, and
the browser goes there. So does picking what they meant (`do: "mean"`), and saying the same gap again. When Hubris only
guessed, or did not understand, `open` is null and they stay in Built with "Is it one of these?".

## What is true on it

Nothing on the screen is typed for the look of it.

- **The files and the business** are read out of the list's own spec (`wiringOf` in `lib/build_map.js`): each reading,
  measure, recipe and tool says which kinds it reads, and each kind which file it comes from. A new reading or measure with
  no entry there fails `lib/build_map.test.mjs`.
- **Where you see it** (`showsFor` in `lib/build_screen.js`) is the day it shows on Today, or that it only opens in
  Built; who has rows of it; the pages it is on; the weekly report; a rule that uses it. At most one dashed box offers
  the next step, and only one this owner can take now. A list not turned on shows one box, the day it would show.
- **A file it waits on** is the dashed box, and the button sends that file. One held, or too much to work out, says so.
- **The last line is drawn in when it is turned on.** The drawing appears when the answer has come, never before, and
  there is no progress bar. With motion reduced nothing moves.

| State | Said as | When |
|---|---|---|
| `on` | Running | The owner turned it on |
| `ready` | Ready to turn on | Worked out on their files, not on yet |
| `draft` | Waiting for your yes | Their own AI built it. Turn it on, change it first, or leave it off |
| `waits` | Waiting on you | It needs a file that is not in |
| `stuck` | Nothing to show today | Held after a change to its parts, or too much to work out |
| `plan` | Not built yet | Asked for, and nothing is built from it |

## One of them, followed back

`traceOf` in `lib/build_trace.js` takes a row and lists the file lines behind it. The rule: every figure beside a line is
the very figure in the sentence under them, or a part that adds up to one. A figure in the sentence the lines don't give is
not claimed by one. Where nothing can be shown exactly there is no trace, and the rows have the whole width. A row that is itself a line of a file (an order, a payment) shows its own lines. What is on hand is on no line of a file, so its trace is the count, what came in since and what went out, as `lib/stock.js` adds them up, and what they come to.
`lib/build_trace.test.mjs` works every recipe of the book on both invented companies, adds the parts up again, finds each
numbered line in the raw file, and fails when a figure differs. A list by month has no trace, because it is about no one thing.

## Turning it on

"Turn it on" is the one word for it, on this screen, on Today, in setup, on a board and in the tool builder. It is the same request
and the same checks as before: `POST { own: { do: "keep", key } }`. The answer says "Turned on: ...". Notes, documents,
quotes, jobs, pages and changes to a list are still kept, because keeping is what happens to them.

## Built

- The box first, then the drawing of everything (`wholeWiring`): at most 8 pieces, and how many more are in the table. [sourced: lib/build_map.js wholeWiring] [count]
- Then one table (`lib/built_table.js`), a row each: the name with their own words under it, what it found today, when it
  shows, and its state. What they asked for that is not built yet is in the same table. A row opens its build screen.
- Change it, copy it, put it in a group and take it out are on the build screen, the last few under More. Putting the
  earlier version back is one press on the Argo card below, beside what happened to it (`lib/argo_page.js`). What waits for their yes
  stands first in the table. Past 6 lists the table has a box to look through it, and the owner's groups. [sourced: lib/shelf_page.js MANY] [count]

## Who sees what

A ready list, a plan and Built itself are for the owner and full seats. Anyone else opens a list that is theirs to see,
worked out on the map cut to what they may see: no owner's words, no file names, no figure or count that depends on what
is hidden, and no button that changes it. `lib/access_lists.test.mjs` opens every list through a signed-in request on
two businesses that differ only in what is hidden and fails if the screens differ (`docs/build/ACCESS.md`).

## Checks

`npm run verify -- app/gap app/gap-built app/gap-plan app/build-waits app/shelf`, and
`node scripts/trial/big_bench.mjs` for the time each screen takes on 120,000 lines. [sourced: scripts/trial/big_bench.mjs] [count]

## Not covered

- Rows given to a person show in "Where you see it" for a list that is on. One only ready can't be given out, so its drawing
  has one box there.
- A bigger ask is drawn from the plan we wrote for it by hand (`lib/takes.js`), not fitted to the business yet.
- Speed on a very big business is held back by working the lists out, not by this screen.

## Next action

Watch an owner's first gap land on this screen and write down what they press next.
