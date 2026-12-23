# The build screen: one piece of their software, and what it stands on

Hagen, 2026-12-22: "not sure if we've designed what the build section looks like for when we are building them software
solution, which is what you should be working on. But it needs to look great and it needs to be seamlessly integrated with
their business as we want to be the foundation." (Hagen, 2026-12-22)

The signed-in software is for a desktop only. Hagen, 2026-12-22: "scrap the phone version. This should be desktop only. It's a software solution after all." (Hagen, 2026-12-22)

So there is one place, called Build. It opens on one box, which asks what they still do by hand, with what they
have built beside it. Once they say it, the talk is on the left: what they said, what we took it to mean, the pieces it is made of,
and the box to say what to change. The working software is on the right, on their own numbers, under two tabs:

- **Your software** is the list itself, working: its controls move the rows as they are moved, and each row has its own
  work. It says "Trying it on your numbers" until they press "Turn it on". Beside that button it says "Turning it on sends
  nothing." (`SAFE` in `lib/build_stage.js`), on a list and on whole software. It is a promise, and why they dare press.
- **How it's built** is the drawing from their files, through their business, to what we built, to where they see it.
  Pressing a box shows its rows under the drawing. Pressing the list's own box lists what is on it, one of them followed
  back to the lines of their own files.

What they must answer or read is never under what is built, or out of sight: it stands at the top of the left column.
`app/gap-meant` holds it.

The box is one function, `sayBox` in `lib/build_stage.js`, and the talk above it is plain lines. What the box sends is read
by `lib/build_answer.js` and the gap reader. Keep it that way: the box is due to become the door to the owner's own Claude.

Read this before touching `lib/build_map.js`, `lib/build_trace.js`, `lib/build_screen.js`, `lib/build_stage.js`,
`lib/build_soft.js`, `lib/build_answer.js`, `lib/build_page.js` or `lib/built_table.js`.

## The addresses

| Address | What opens |
|---|---|
| `#business?build=<name>` | A list the owner has on, or one ready for them to turn on. The same screen, in its own state |
| `#business?build=<name>&as=<tries>` | The same, with a change being tried on it. Nothing is kept until it is turned on |
| `#business?build=<name>&box=b&row=<key>` | "How it's built", with that box pressed and that row followed back |
| `#business?app=new&words=<words>` | A whole piece of software made from their words (`docs/build/SOFTWARE.md`), to try before it is turned on |
| `#business?build=ai:<id>` | A list their own AI built, waiting for their yes (`docs/build/TOGETHER.md`): the same drawing, what Argo checked, and the one it would replace beside it |
| `#business?build=gap:<id>` | What was made of something they typed, held up beside their words until they press it; `gap:<id>:2` is the second thing the same sentence asked for. Something bigger (`lib/takes.js`) opens on what it would do and what it takes. Once something is built from that gap, it opens the build |
| `#built` | Build before anything is said: the box on the left, one table of their software on the right, and one drawing of it all under "How it all connects" |

Telling Hubris a gap (`POST /api/owner { gap: { do: "say", words } }`) answers with `open`, one of these addresses, and
the browser goes there. So does picking what they meant (`do: "mean"`), and saying the same gap again. Where nothing
we can make shows what they asked for, `open` is null and they stay in Build, told which part of it is missing.

## Nothing opens before their press

A list that is not the one they asked for, offered as if it were, costs more trust than a question. So does a no to an owner whose
list we have, only because they said it another way. So nothing made from typed words opens as finished
(`lib/covers.js`, `checkScreen` in `lib/build_stage.js`). First, side by side:

- **You said:** their own words, with the ones it doesn't cover underlined.
- **What I'd open:** in one sentence, exactly what this list or board shows, read off the list itself, with its columns and its day.
  A stretch or an amount read another way is said here too, as in `I count “a month” as more than 30 days`.
- **How I read your words**, in two parts. *What I took it to mean:* each thing they said another way, beside the list's own words for
  it, as in `I took “behind on their bills” to mean invoices past their due day` (`lib/taken.js`). Like words may find the list, and every
  use of one is shown here. Less and stopped are never alike, nor are a customer and a regular. *What this leaves out:* every other
  phrase with a word that carries meaning and isn't in that sentence. Listing too much is fine, missing one is not. Where a second
  condition is left out ("and", "but", "only"), it says the list shows more than they asked for.

Then two buttons, "Yes, open it" and "That's not it". The press is kept with the sentence it was given for (`setup.opened`), so a
list that has come to show something else is held up again. Both parts stay on the draft after it opens.

- **The words contradict it:** an opposite, a comparison we don't make, a count or an amount the list doesn't give, or another thing
  being listed. Then it is a no: the part that is missing, what comes nearest and that it isn't what they asked (never the opposite of
  it), and that their own AI can build it. Words that are only different are never a no.
- **It could be either of two lists** ("who is slipping"): both are shown with their sentences, and they choose.
- **The second thing in one sentence** is said with what it shows and what it leaves out, and held up on its own.
- **What they said on the call** is held up the same way. What they wished for is an ask and held to all of this; what gets in
  their way is a description, so a list for it is never dropped, only held up.
- **On their first day** the same three stand on the page they are on.
- **The asks we wrote ourselves** (`BY_HAND`, `lib/own_tries.js`) are tested against the list they make, and open directly.
- **A company they name** is no kind of thing to keep, so no board is called after one.

`lib/covers.test.mjs` puts every ask tried so far through the app, 196 of them, and fails if one opens before a press or [sourced: scripts/trial/whole_asks.json] [count]
if a word that means something is neither in the sentence, nor told back as what it was taken to mean, nor in the part left out (`docs/build/PROVING.md`).

## A name follows its rule

A list's name never says one thing and its rule another (`lib/list_name.js`). Move "Top twenty customers" to ten and it is
"Top ten customers", with all that hangs on the name: who has which row, groups, pages, what was answered. That is for a name we
gave. One they gave is theirs: when it holds the old number it is said, and the new name is offered beside it.

## What is true on it

Nothing on the screen is typed for the look of it.

- **The files and the business** are read out of the list's own spec (`wiringOf` in `lib/build_map.js`): each reading,
  measure, recipe and tool says which kinds it reads, and each kind which file it comes from. A new reading or measure with
  no entry there fails `lib/build_map.test.mjs`.
- **Where you see it** (`showsFor` in `lib/build_screen.js`) is the day it shows on Today, or that it only opens in
  Build; who has rows of it; the pages it is on; the weekly report; a rule that uses it. At most one dashed box offers
  the next step, and only one this owner can take now. A list not turned on shows one box, the day it would show.
- **A file it waits on** is the dashed box, and the button sends that file. One held, or too much to work out, says so.
- **The last line is drawn in when it is turned on.** The drawing appears when the answer has come, never before, and
  there is no progress bar. With motion reduced nothing moves.

| State | Said as | When |
|---|---|---|
| `on` | The day it shows: "On, every Monday" | The owner turned it on |
| `ready` | Trying it on your numbers | Worked out on their files, not on yet |
| `draft` | Waiting for your yes | Their own AI built it. Turn it on, change it first, or leave it off |
| `waits` | Waiting on what it needs: "Waiting on a stock count" | It needs a file, or a first quote, that is not in. Its button brings it |
| `stuck` | Can't be worked out today | Held after a change to its parts, or too much to work out |
| `plan` | Not built yet | Asked for, and nothing is built from it |

## One of them, followed back

`traceOf` in `lib/build_trace.js` takes a row and lists the file lines behind it. The rule: every figure beside a line is
the very figure in the sentence under them, or a part that adds up to one. A figure in the sentence the lines don't give is
not claimed by one. Where nothing can be shown exactly there is no trace, and the rows have the whole width. A row that is itself a line of a file (an order, a payment) shows its own lines. What is on hand is on no line of a file, so its trace is the count, what came in since and what went out, as `lib/stock.js` adds them up, and what they come to.
`lib/build_trace.test.mjs` works every recipe of the book on both invented companies, adds the parts up again, finds each
numbered line in the raw file, and fails when a figure differs. A list by month has no trace, because it is about no one thing.

## Turning it on

"Turn it on" is the one word for it, on this screen, on Today, in setup, on a board and in the tool builder. It is the same request
and the same checks as before: `POST { own: { do: "keep", key } }`. The answer says that it is on, and the day it shows on Today. A second tab that presses it after is told it is on already. Notes, documents,
quotes, jobs, pages and changes to a list are still kept, because keeping is what happens to them.

## Saying what to change

"Say what to change" works for changes the ear and the list's own controls can really make (`lib/change_said.js`,
`lib/knobs.js`). The rows change at once, and nothing is kept until "Turn on this version". What it can't do it says in one
line and keeps as asked. No AI answers here, and nothing on the screen says one did. `node scripts/trial/change_bench.mjs`
counts how many ordinary sentences land right (`docs/build/PROVING.md`).

The version before is kept: "Put it back" is on the left under the pieces, and on Argo's card under "How it's built".

## What they have built

- The drawing of everything (`wholeWiring`), under "How it all connects": at most 8 pieces, and how many more are in the table. [sourced: lib/build_map.js wholeWiring] [count]
- One table (`lib/built_table.js`), a row each: the name with their own words under it, what it found today, when it
  shows, and its state. What they asked for that is not built yet is in the same table. A row opens its build screen.
- Change it, copy it, put it in a group and take it out are on the build screen, the last few under More. What waits for their yes
  stands first in the table. Past 6 lists the table has a box to look through it, and the owner's groups. [sourced: lib/shelf_page.js MANY] [count]

## Who sees what

A ready list, a plan and Build itself are for the owner and full seats. Anyone else opens a list that is theirs to see,
worked out on the map cut to what they may see: no owner's words, no file names, no figure or count that depends on what
is hidden, and no button that changes it. `lib/access_lists.test.mjs` opens every list through a signed-in request on
two businesses that differ only in what is hidden and fails if the screens differ (`docs/build/ACCESS.md`).

## Checks

`npm run verify -- app/gap app/gap-meant app/gap-set-up app/gap-nothing app/build-walk app/build-labels app/build-two-tabs app/build-quotes
app/build-waits app/shape app/shelf app/ai-builds app/today-names`, at a desktop, and
`node scripts/trial/big_bench.mjs` for the time each screen takes on 120,000 lines. [sourced: scripts/trial/big_bench.mjs] [count]

## Not covered

- "Build something for this", from a row on Today or a thing on the map: the screen can draw the thing over the box, and nothing opens it that way yet.
- Rows given to a person show in "Where you see it" for a list that is on. One only ready can't be given out, so its drawing
  has one box there.
- A bigger ask is drawn from the plan we wrote for it by hand (`lib/takes.js`), not fitted to the business yet.
- Speed on a very big business is held back by working the lists out, not by this screen.

## Next action

Watch an owner's first gap land on this screen and write down what they press next.
