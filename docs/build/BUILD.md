# The build screen: one piece of their software, and what it stands on

Hagen, 2026-12-22: "not sure if we've designed what the build section looks like for when we are building them software
solution, which is what you should be working on. But it needs to look great and it needs to be seamlessly integrated with
their business as we want to be the foundation." (Hagen, 2026-12-22)

The signed-in software is for a desktop only. Hagen, 2026-12-22: "scrap the phone version. This should be desktop only. It's a software solution after all." (Hagen, 2026-12-22)

So there is one place, called Build. It opens on one box, which asks what they still do by hand, with what they
have built beside it. Once they say it, the talk is on the left: what they said, the pieces it is made of,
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
| `#business?build=gap:<id>` | "Is it one of these?" for something they typed. Once one is opened from it, it opens the build |
| `#built` | Build before anything is said: the box on the left, one table of their software on the right, and one drawing of it all under "How it all connects" |

Telling Hubris a gap (`POST /api/owner { gap: { do: "say", words } }`) keeps the words and answers with `open`, one of these
addresses, and the browser goes there. "Open this one" sends `{ gap: { do: "open", id, key } }`, and `key` is worked out again from the
same words, so a request never carries a list. If the list has changed since, nothing opens and they are told to say it again.

## Sure, or it asks

Four rounds of tests showed that word rules can't say truthfully what a sentence meant, and that adding words each round doesn't carry over to
the next. So the page no longer guesses. It is sure of a list, or it asks (`sureOf` in `lib/nearest.js`).

**Sure: the list opens straight away**, still off, with "See the others I have ready" beside it. That takes all of these:

- one ask in one breath, and no ask for software;
- nothing they said is left unread (`unread` in `lib/left_out.js`). A name, an item, a person, a date, a number or any other word the list
  has no use for leaves it unsure. So does a word that turns an ask around ("barely", "never", "off", "late") unless the list turns the
  same way, and "this year" on a list of the last 365 days [sourced: lib/left_out.js] [count];
- the list was found by a name in their files, or both of Hubris's ears hear that very list.

A plain question that a figure answers (`how much xylene did we buy this quarter`) shows the search box's answer first and opens nothing.

**Not sure: "Is it one of these?"** (`nearBody` in `lib/built_page.js`), a heading that is true whether or not one of them is it. On it:

- **Their own words**, as typed, in the box to change.
- **Up to three lists or boards**, best first. Each has its name, one sentence of what it shows, how many it finds today with the
  first two names, and "Open this one". The sentence is made from the list's own rule (`lib/shows.js`), with the item, the amount and
  the days it is set to, in 25 words at most [sourced: lib/shows.js] [count]. The same list says the same thing whatever was typed. The rule to the letter, with every
  limit, column and field, is under "How it's built".
- **"Ask your Claude"** beside them, no louder and no quieter than a list's own button, with their words already in it. It is the one door
  Build uses, which says how to connect a Claude that isn't (`askClaude` in `lib/built_page.js`, the only place it is written). While
  software their Claude writes is switched off (`OWNER_SOFTWARE`), the same door opens and says only that it can make a list. Where no AI
  of theirs may be connected, their words are kept and it says so.

**With software on (`OWNER_SOFTWARE`) none of this is shown**, but for a list that answers their words for certain, which opens at once. There is one panel, "Your Claude builds this":
their words to their own Claude in one press, how to connect one that isn't, and "Start from a spreadsheet" (`giveClaude` in `lib/built_page.js`, docs/build/BUILDER.md, section 5).

`There's no ready list for that` is said only where nothing is near, and "Ask your Claude" is then the one blue button.

**A question is never answered with an empty board.** "Which driver is always behind" wants an answer, and a board to type into is none
(`onlyAsks` in `lib/nearest.js`). A question has a board only for what no file of theirs holds and we build whole: what a job cost, why a machine
stops, and quotes where none is entered yet. A kind of thing they keep already has one too.

- **Names come from their files** (`lib/their_names.js`). A customer, a supplier or an item said by part of its name, in the plural, spelled another
  way or a letter out is the one in their files, and the list uses it ("What HALVARD ABRASIVES raised") or its row says it doesn't go by it. Two that fit
  as well are both left as typed.
- **The opposite is never held up as the answer.** Best and worst, up and down, buying and stopped buying, owed to us and owed by us are read as
  opposites (`lib/shows.js`), and a list that says the other one never opens straight away.

- **What a list doesn't go by.** Where part of what they asked was understood and the list can't go by it, its row says so before it
  is opened: "This one doesn't go by March." It names a day, a stretch of time, a percent, a top so many, an amount, a day of the week, or an item, a
  customer or a kind of customer of theirs, and any other word that narrows the request by where it stands ("in Nevada", "by profit",
  "retail customers", "who bought hammocks", or a last word on its own, "late invoices online"), where the same list is found without it (`lib/left_out.js`). Whether the list goes by it is read off the list
  itself. How things stand is no such word: "returns are out of control" leaves nothing unsaid. The connector says the same to their own AI.

That line apart, no sentence of ours describes, judges or completes their words: not here, not on the draft once it opens, not in the connector's
answers. What decides the order is never shown (`fitsWords` in `lib/shows.js`): said with a no, a list with none in its rule goes last,
and a list of the shop's own shelf isn't shown for an ask about customers. The plain opposite of an ask is left out where these rules catch
it. They don't always, and its own sentence then says what it is.

What stands beside "today" (`items on order today`) is what one row of the list is, from the kind of thing the list is of (`nounOf` in
`lib/own_propose.js`), never a word picked from its sentence. "Since March" is counted from the first of that month to the last day of their
files, and the date is in the list's name and sentence. A word that names no thing they keep ("in the past few weeks", "who cut back") makes no
board (`aThing` in `lib/nearest.js`). A noun nobody taught us makes a board only where it is one of the business's own kinds, or plainly fits "a
list of my ..." (`plainlyKept`): "keep a list of my beehives" does, "start with a clean slate" doesn't. The nearest lists show either way.

An item asked for by part of its name is every item that part fits when it is sold in several sizes or colours ("topcoat"), or when
several names end on it ("primer"). Pressing a second one keeps the first where it was, so the browser's Back lands on it.

The asks we wrote ourselves (`BY_HAND`, `lib/own_tries.js`) are tested against the list they make, and open directly.
`lib/nearest.test.mjs` puts every ask we have through the app. It fails if one Hubris isn't sure of opens before a press, or if the page holds a word that
isn't theirs, a list's own sentence or one of the page's fixed words.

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
- Speed on a very big business is held back by working the lists out, not by this screen.

## Next action

Watch an owner's first gap land on this screen and write down what they press next.
