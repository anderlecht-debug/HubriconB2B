# The proving ground

Hagen, 2026-12-19: "We'll create all their data, like just fake data for a random company, that we create, and plug it
into our software, and then test out, see if we can actually offer what we do. And we will do that until it actually
works." (Hagen, by voice, 2026)

The offer under test, as Hagen set it on 2026-12-19: Hubricon embeds in the owner's own business, hears the owner's
gaps in the owner's words, and builds each one into their business from the platform's parts, alongside the software
they run. Nothing is ready-made. [sourced: docs/foundation/OFFER.md] The plan is one monthly fee, with no contract
(Hagen, 2026-12-21), and nothing a list brings is counted toward a month.

This file says what the test is, what each round found, and which parts of the offer the product keeps today. Nothing
here is a customer's result. Every company, owner and sentence is invented.

## What it is

`scripts/trial/` signs an invented company and runs the real product on it for six months. [measured] [count]

- **The companies** (`companies.mjs`): Ashgrove Industrial Supply, a wholesaler of fasteners, abrasives, tooling, hose
  and safety supplies that runs on QuickBooks; and Corvale Coatings, a maker that blends coatings from resin, solvent
  and pigment. No place is named.
- **The world** (`world.mjs`) runs each company day by day whether Hubris is there or not. Accounts drift to a
  competitor, leave, pause for a shutdown and come back, drop one item, pay late. Suppliers raise costs. Prices get
  left behind, some on purpose. Nothing in it is shaped to what the product looks for.
- **The product is the real one.** The owner's exports go through `lib/importer.js`, the data model is
  `lib/model.js`, a list is checked by `lib/own.js` `readOwn` and worked out by `ownResult`, and what the owner said,
  on the call or in the signed-in app (`lib/owner_gaps.js`), is read by `lib/own_propose.js`.
- **The truth is known.** The world keeps what no file shows: who is really leaving, which price was really left
  behind, who really pays slowly. What a list shows is set beside it.
- **It can be looked at live** (`serve.mjs`). `node scripts/trial/serve.mjs ashgrove` prints one address on this
  machine. Opening it signs the browser in as the invented owner, on the real page and the real route, from the
  trial's own store: tabs switch, a gap typed in Build opens what was built from it, and "Turn it on" puts it on Today. Nothing
  is sent or charged, and stopping it forgets everything done there. Films of the product are shot from it.

- **The first client, on the real database's shape** (`first_client.test.mjs`, `pg_db.mjs`). The other rounds keep
  their rows in memory, which takes any value. This one starts a throwaway Postgres, applies every file of
  `supabase/migrations`, and walks Ashgrove from the payment to the cancel through the handlers production runs. It
  is part of `npm test`, and is skipped on a machine with no Postgres. On its first run it found that no passkey could
  be saved, that the connector could read nothing, and that the app named no business (2026-12-21).

- **Teams of callers, on the same database** (`scripts/team-db.test.mjs`, part of `npm test`). It hands out a day's
  numbers from an invented list, from several connections at once, and checks that no two people hold the same number.
  `node scripts/trial/teams.mjs` serves the lead's page, a caller's page and Teams on /admin on this machine to look at.

Run round three with `node scripts/trial/gaps.mjs` (under a minute on four cores). `scripts/trial/gaps.test.mjs` holds what this [measured]
file says it found, so a change to the product that makes a line here untrue fails `npm test`. Round four and the
earlier rounds measured a month's bar the plan no longer has; they went with it on 2026-12-21 (git keeps them).

## Round three, 2026-12-19: the owner says a gap, the product builds it

Two invented owners state 17 gaps between them: 7 in their three answers on the call, and 10 in the months after, [measured] [count]
two in each of months two to six. They are of four kinds, chosen to be unlike each other and not a menu: keeping [measured] [count]
accounts, protecting margin, planning stock, and reports. Each gap is put to the product three ways,
on seeds 101, 202 and 303, six months of weekly files each [measured: on the invented companies] [count].

1. **Heard.** The owner's sentence goes to the product's own reader of an owner's words: as an answer on the call,
   and, for a gap said after the call, as a gap said in the signed-in app. Did it build the thing meant, another
   thing, or nothing?
2. **Built.** Can the gap be built from the parts at all: a recipe, a measure with a line, a shared reading, or a query
   on the data model? These lists were composed by hand and passed through the product's own check.
3. **Right.** Each week for six months, are the rows the list shows true in the world? [measured] [count]

### What was heard

| | Of the sentences, first run | Now | Basis |
|---|---|---|---|
| Hubris built the thing the owner meant | 3 | 17 | [measured] [count] |
| It built another thing | 6 | 0 | [measured] [count] |
| It built nothing | 8 | 0 | [measured] [count] |

Now is 2026-12-21, when the words began to reach the recipe book (`lib/tool_recipes.js`). The rules and the ear were
written with these 17 sentences in view, so the 17 count parts reached. They are not evidence that the next owner will [inference] [count]
be heard. That is the ear's own test, next.

### The ear

What Hubris takes a sentence to mean is learned, with no AI service, from about 2,200 invented sentences in [measured] [count]
`data/ear.json` (`lib/ear.js`). `node scripts/trial/ear.mjs` puts 100 other sentences to it, through the path a gap said [measured] [count]
in the app takes. An agent that had seen neither the ear nor its lessons wrote them, in the voices of 15 invented [measured] [count]
people. They are never moved into the lessons, and a test fails if one is.

| Sentences the ear was never taught | The rules first | Before 2026-12-22 | Now | Basis |
|---|---|---|---|---|
| Asking for something Hubris builds: the right list | 2 of 72 | 46 of 72 | 45 of 72 | [measured: on invented sentences] [count] |
| The same: another list | 14 of 72 | 4 of 72 | 8 of 72 | [measured: on invented sentences] [count] |
| Of those, claimed and not asked back as a guess | not counted | 2 | 1 | [measured: on invented sentences] [count] |
| The same: nothing | 56 of 72 | 22 of 72 | 19 of 72 | [measured: on invented sentences] [count] |
| Asking for something no part serves: rightly nothing | 25 of 28 | 26 of 28 | 26 of 28 | [measured: on invented sentences] [count] |

Since 2026-12-22 a reading that is not sure is shown as a guess with the closest choices beside it, never as the answer.
Two of the 72 were seen while that was built, and nothing was taught from them. [measured] [count]

The lessons and the test sentences were written by the same AI model, so this says how the ear does on sentences like
them. Owners' own words replace them once owners agree to it. [inference]

A number said out loud is in the list (`lib/figures_said.js`): days, a percent, how many to show, a
weekday ("every Friday" shows on Fridays), and a customer named is the only one on it. A number a list has no place for makes the ear unsure, and an unsure ear asks the AI builder once Hagen turns it on.

### Says what to change

`node scripts/trial/change_bench.mjs` [measured] puts 60 ordinary change sentences and, with `--unseen`, 30 more [measured] [count] ("over ten percent, every Friday") to a list on the
invented wholesaler's files, through the reader the page uses, and holds the list that comes out against the one a person would have made by
hand. A sentence nothing can be done with is right only when it is refused in a plain line. Run it after a change to `lib/change_said.js` or
`lib/knobs.js`.

All of it is measured on invented sentences, written by the agent that wrote the reader. The first run is the honest number: after it, the
rules were tuned on the same sentences.

| Sentences | First run | After tuning | Basis |
|---|---|---|---|
| The 60 [count] | 50 of 60 | 60 of 60 | [measured] [count] |
| 30 more, written after the rules [count] | 21 of 30 | 30 of 30 | [measured] [count] |

### Hears the gap

`node scripts/trial/said_bench.mjs` (about 4 seconds) puts an owner's sentence to "Is it one of these?" as the app does [measured]
(`lib/nearest.js`) and sets the lists and boards shown beside the right one: whether it is among the three, whether it is first, and
whether nothing was shown though we have it. Nothing shown is ever called right on the page, so there is no "wrong" to count. No AI is asked.

The measure changed on 2026-12-23. Until then one answer was held up as the one, with what we took their words to mean, and that was
scored right or wrong. The old scores stand beside the new, not against them.

| Of the sentences we have an answer for | Among the three | First | Nothing shown | Old measure: right, wrong | Basis |
|---|---|---|---|---|---|
| A tester's, 78 of 98 | 54 | 49 | 7 | 79, 0 | [measured: on invented sentences] [count] |
| The builder's own, 83 of 99 | 69 | 67 | 6 | 81, 0 | [measured: on invented sentences] [count] |
| Once unseen, 106 of 118 | 83 | 72 | 4 | 54, 5 | [measured: on invented sentences] [count] |

The old right also counted a limit said plainly and a plan for something bigger, and both of those answers are gone. Of the sentences that
want a list and nothing else, the right one was among the three for 159 of 165 and first for 146 before the change below. [measured: on invented sentences] [count]
What is missed is nearly all asks for whole software. All three sets have been read and worked on since they were written, so none says how it hears a new
sentence. Of the 48 sentences we have nothing for, 33 still show something near. [measured: on invented sentences] [count]

Since 2026-12-24 a list opens straight away only where Hubris is sure, and otherwise the page asks (`docs/build/BUILD.md`, "Sure, or it asks").
So what counts is how often what opened was wrong, which may be at most 1 in 20 [sourced: the bar set for this change] [count]. Three sets of asks were written, each with the
right list for every ask before it was run, by the agent that built the rules. Each was scored once.

| Asks never seen, first run | First set | Second set | Third set, on the rule as it ships | Basis |
|---|---|---|---|---|
| Asks in it | 184 | 142 | 123 | [measured: on invented asks] [count] |
| Opened straight away | 44 | 58 | 27 | [measured: on invented asks] [count] |
| Of those, the wrong list | 1 | 2 | 0 | [measured: on invented asks] [count] |
| Of those, "this year" shown as the last 365 days | 3 | 1 | 0 | [measured: on invented asks] [count] |
| Not sure, the right list among the near ones | 73 | 41 | 47 | [measured: on invented asks] [count] |
| Not sure, and the right list missed | 23 | 17 | 11 | [measured: on invented asks] [count] |
| Nothing of ours answers it, and nothing opened | 44 | 26 | 38 | [measured: on invented asks] [count] |

Each wrong one was read afterwards, and what it left unread now counts ("we billed" on a supplier's bill, "never" on a list of the last few months, "this year"
on a list that goes back a whole year), so those open nothing now. Between the first two sets "buy" and "bought" became one word, which opens more. After the second,
a day of the week and "than last year" count as unread too. The 9 in 10 asked for on screen is not reached: where Hubris isn't sure, it asks. [inference: from the table]

The scores below are from the measure before.

This table is 119 sentences written and judged by an agent that saw neither the reader nor its lessons, scored once, unseen (2026-12-22). [measured] [count]
One of the 119 turned out to be a lesson word for word ("who owes us money right now", right before and now). It is counted here and left out of the file. [measured] [count]

| Sentences never seen | Before: right / wrong / unsure | Now: right / wrong / unsure | Basis |
|---|---|---|---|
| All 119 | 46 / 27 / 46 | 55 / 16 / 48 | [measured: on invented sentences] [count] |
| 76 that want a list | 36 / 11 / 29 | 38 / 9 / 29 | [measured: on invented sentences] [count] |
| 31 that want a piece of software | 5 / 13 / 13 | 9 / 6 / 16 | [measured: on invented sentences] [count] |
| 8 that want a limit said | 3 / 2 / 3 | 7 / 0 / 1 | [measured: on invented sentences] [count] |
| 4 that ask for nothing | 2 / 1 / 1 | 1 / 1 / 2 | [measured: on invented sentences] [count] |
| Unsure, with the right one among the choices | 15 of 46 | 33 of 48 | [measured: on invented sentences] [count] |
| 15 with two or three asks: every one found | 3 | 5 | [measured: on invented sentences] [count] |
| 8 with a condition no list draws: said to be left out | 0 | 4 | [measured: on invented sentences] [count] |

So of ten sentences it has never seen, it still claims a wrong answer for more than one. [inference: from the table] Its misses have been read since and one
cause fixed (an item named is not yet who quit buying it), which takes wrong to 12 and shows only what was fixed. [measured: on invented sentences] [count]

The other two sets were in view while the reader was built, so they show only that nothing is lost: a tester's 98 went from [measured] [count]
51 / 22 / 25 to 80 / 0 / 18, and the builder's own 99 from 55 / 14 / 30 to 79 / 0 / 20. [measured: on invented sentences] [count]
The invented files have one quote logged, since with none an ask about quotes is answered with software to keep them in.
A test holds the wrong ones where they are, and holds the app and the owner's own AI to the same answer.

### What opens by itself

`node --test lib/nearest.test.mjs` puts the 281 asks in `scripts/trial/whole_asks.json` and the three sets above to the gap box as the app does [measured] [count]
(`docs/build/BUILD.md`). It fails if a list Hubris isn't sure of, or any board, opens before a press, or if the page holds a word that isn't theirs, a list's own
sentence or one of the page's fixed words. It fails too if a list's sentence changes with what was typed. 33 of the 281 open by themselves, and 17 are told we have nothing ready. [measured: on invented sentences] [count]

`node --test lib/in_the_last.test.mjs` holds "in the last N days" to the raw lines at both edges, on both invented companies, for the lists,
the search box and the nearest list. The last day counts as one of the N, so there is one way to count them (`lib/last_day.js` `inLast`).

### Their own kinds

`node scripts/trial/own_kinds.mjs` puts 410 sentences about the things only one shop has (presses, permits, bee yards) [measured] [count]
to the same path, on 23 invented shops, and sets the rows each list shows beside the rows a sensible [measured] [count]
person would want.
An agent that had not seen the reader (`lib/own_kind_lists.js`) wrote the shops, the sentences and the answers.

| Sentences never seen before, the first time they were read (2026-12-22) | Count | Basis |
|---|---|---|
| Something kept on the kind answers: the right rows | 57 of 80 | [measured: on invented sentences] [count] |
| The same: other rows | 11 of 80 | [measured: on invented sentences] [count] |
| The same: nothing | 12 of 80 | [measured: on invented sentences] [count] |
| Nothing kept answers it: rightly no list | 34 of 40 | [measured: on invented sentences] [count] |

Before, the same path made the right list for none of them, since the ear knew only the shared kinds. The reader has since [inference]
learned from these too, and now gets 78 of the 80 and 39 of the 40, which shows only what was fixed. [measured: on invented sentences] [count]

Those sentences ask fairly directly. The third set, `roundabout`, is 90 more, by an agent that had not seen the reader: [measured] [count]
a story and then the ask, as in "Which house is standing bare?". The reader gets 1 of the 70 that something kept answers, and nothing for most. [measured: on invented sentences] [count]
So the words of an owner who talks that way are the AI builder's to read (`lib/ai_build.js`), and the reader's part is to know when it has not understood.

| `roundabout`: lists said to be sure enough that nothing asks again (2026-12-22) | Before | Now | Basis |
|---|---|---|---|
| Said to be sure | 10 | 3 | [measured: on invented sentences] [count] |
| Of those, not what was asked | 9 | 2 | [measured: on invented sentences] [count] |

A word the list does not use now makes the reader unsure, and the list's own line names the word. The 2 left come from the ear, [measured: on invented sentences] [count]
which hears a shared list (late payers, stock running low) in a sentence about the shop's own things. The list is shown with the line it is drawn at before the owner turns it on.

The bench also puts a few asks for a board or a calendar to the same shops (`views`). They were written beside the reader, so they show only that nothing was lost.

### Today's gaps

`node scripts/trial/gaps_bench.mjs` sets each gap Today raises beside what really happened in the invented companies. The
figures and how each is judged are in `docs/build/GAPS.md`.
`node scripts/trial/truth_bench.mjs` (under a minute) works out again every figure and day on the first-day screen, on
Today and in every kept list, and fails on one the files don't bear out: run it after a change to a sentence an owner reads.

### Every screen says the same

`node scripts/trial/agree.mjs` (about a minute) reads what each customer owes, what of it is past due and the day of their last
order off each place an owner meets them: their page, search, the statement, the past due lists, Today, the downloads and the connector. It reads
what was sold in each month by month, by item and by customer too, and fails where any two differ, or differ from the truth where the
company marks its own lines (`lib/charges_company.mjs`). Each marked company is read twice: with no name on its invoices answered, where a figure
that isn't so has to carry its note, and with its owner's true answers, where every figure has to be so. `--seeds 911` runs one seed of each large company, `--only freight` one shop. Run it after a
change to `lib/line_kinds.js`, `lib/orders.js`, `lib/owed.js`, `lib/past_due.js` or to a screen that says what is owed. `lib/agree.test.mjs` runs the small shops
in every `npm test`.

On 24 invented companies it read 15,271 figures and days, and 0 differed [measured: 2026-12-23] [count] baseline: commit fcb105e0,
which had 132 places apart on the 16 shops with charges alone [measured: 2026-12-23] [count].

Widened on 2026-12-24 with shops that sell labor or deliveries, money off by the unit, deposits, and credits bigger than
what is owed, it read 33,699 figures and days on 38 companies, and 0 were apart, before an answer and after [measured: 2026-12-24] [count].
20 of the 28 marked by line were asked about 1 to 4 names each, the other 8 and the 10 unmarked about none [measured: 2026-12-24] [count].

How often the first reading is right, on line names written for the test and never used before, each put on an invented
shop's invoices with supplier bills and without:

| Line names | Read right | Wrong and asked about | Wrong and said nothing of | Basis |
|---|---|---|---|---|
| The first 57, before the rules were changed on them | 91 of 114 | 11 | 12 | [measured: 2026-12-23] [count] |
| The same 57 after | 97 of 114 | 17 | 0 | [measured: 2026-12-24] [count] |
| 41 new ones after that | 69 of 82 | 13 | 0 | [measured: 2026-12-24] [count] |

### Goods sent back

Until 2026-12-23 no invented company ever had a return, so no bench could see one counted as an order (`docs/build/ONTOLOGY.md`, "What an
order is"). Now about one order in seventeen has some of one line sent back within weeks, on a credit of its own number [sourced: scripts/trial/world.mjs] [count],
and every bench reads them. Truths are worked out from the raw lines by the same definition, not by the product's own reader. Each was run three ways on one
machine: before; the product as it was with returns in the files; and as it is now [measured: 2026-12-23] [count]:

| Bench | Before (the baseline) | As it was, with returns | Now | Why it moved [inference] | Basis |
|---|---|---|---|---|---|
| `truth_bench`, texts wrong | 0 of 7,948 | 505 | 0, after the two below | Returns counted as orders. It also found money short on an item not taking its returns off (`lib/defense.js`), and its own reading of an open balance leaving unused credits out | [measured] [count] baseline: before |
| `ask_bench`, right of 206 | 206 | 200 | 206 | The same | [measured] [count] baseline: before |
| `gaps_bench`, quiet, true | 84% | 87% | 83% | A customer whose return hid a silence is raised again, a few of them back the next week | [measured] [count] baseline: before |
| `gaps_bench`, dropped an item, true | 91% | 90% | 90% | The files differ | [measured] [count] baseline: before |
| `ontology_bench`, who has stopped, holds | 41% | 36% | 41% | Returns had hidden customers who left | [measured] [count] baseline: before |
| `pipeline_bench`, gone quiet, true and holds | 93%, 42% | 94%, 40% | 92%, 42% | The same | [measured] [count] baseline: before |
| `buying_bench`, short days, one week spare | 1.5% | 1.7% | 1.7% | Returned goods go back on the shelf, so a pace read from what is sold less what comes back is a little lower | [measured] [count] baseline: before |
| `odd_bench`, untidy, price with the decimal moved left | 86% | 78% | 78% | The mistakes land on other lines of a file that is not the same | [measured] [count] baseline: before |

`flow_bench`, `said_bench`, `search_bench`, `twins_bench` and `ear` did not move.

### This week's orders

`node scripts/trial/buying_bench.mjs` runs a business on them for half a year (`docs/build/NEXT.md`). `node scripts/trial/counts_bench.mjs`
asks whether each number is right in files as people keep them, how often it says so where it isn't; `--before` and `--easy` run the plainer shops its earlier limits were set on, and `--units` adds prices by the hundred, bills with no amount
and suppliers who changed to boxes, and `--trades` adds makers' materials bought by the bag and used by the pound, and goods sold by the dozen or the pair (`docs/build/DOCUMENTS.md`, under What came and what is still to come).
The owner of its shops answers what is asked; `--asked` runs them before that. It prints orders wrong with nothing said by any amount, by a tenth, and by a quarter and a case, each
as it was always counted and by the line alone.

`node scripts/trial/ordinary_bench.mjs` holds the orders to the bar they were given before the work on 2026-12-23. Its shops are the
ordinary kind: a shelf filled when it runs low that never holds fewer than none, and sales, bills, orders and a count written
from it. They buy by the unit they sell, by the case with its size in the unit, the name, a column of its own or nowhere, pairs by the dozen, a material by the bag,
kilos against pounds. A quarter keep no purchase orders. Customers send some back, deliveries come in two parts, some orders go by phone, some suppliers bill once a month or days
late, cases change size, some goods are wasted, some items have a season or a smallest order, a count may be weeks old, and 1 line in 20 of it is wrong [sourced: scripts/trial/ordinary_bench.mjs] [count].

The bar has four parts. A stopper is an amount with no mark that is at least twice or at most half of what is right, and over $250 off [sourced: scripts/trial/ordinary_bench.mjs] or out before
the next order comes. An item left off with nothing said is one too. A line that waits for an answer is neither a stopper nor a mark: it counts as asked. `--said 0` runs it once the owner has said what is on its way and
what the count is in, today, or that many days ago, and `--boxes` once they have also said how many are in one. The figures are of 2026-12-23, on 5,000 shops [measured: on invented shops] [count], `--from 9970001`, seeds not looked at while the rules were made:

| | The bar | At first sight | `--said 0 --boxes` | `--said 7 --boxes` | Basis |
|---|---|---|---|---|---|
| Shops with a stopper | 1% at most | 1.2% | 2.0% | 1.5% | [measured: on invented shops] |
| Right lines with a mark | 5% at most | 3.3% | 3.5% | 3.3% | [measured: on invented shops] |
| Orders kept: low lines that wait | 10% at most | 53.0% | 1.3% | 15.5% | [measured: on invented shops] |
| No orders kept: low lines that wait | 10% at most, once asked | 100% | 2.6% | 100% | [measured: on invented shops] |

**What is not met.** The first row: of 35 stoppers in half of these shops at first sight, 32 were on an item whose trouble no file tells [measured: on invented shops] [count]: an order placed by phone, a count that is simply wrong,
a season with no year behind it, or a new pace. The test (`scripts/trial/ordinary_bench.test.mjs`) holds all the others to the bar. The third row at first sight: those bills name a case and no file
gives its size, so it is asked, once an item, and kept. It is 12.4% of all their items [measured: on invented shops]. No shop is asked more than one thing a supplier and one of the count [measured: on invented shops] [count].

`node scripts/trial/crude_bench.mjs` asks what the second sum (`lib/crude.js`) is worth on those shops. One mistake is put into
the app's own reading of an item and none into the files. The figures are of 2026-12-23, on 1,000 shops [measured] [count], `--from 5500001`:

| The app's reading of one item | Orders far wrong | Marked | Basis |
|---|---|---|---|
| Sales 12, 30 and 100 times too few | 1,128 | 97.6% to 97.9% | [measured: on invented shops] [count] |
| Sales 4 times too few | 376 | 83.0% | [measured: on invented shops] [count] |
| Sales 4 to 100 times too many | 1,492 | 88.3% to 100.0% | [measured: on invented shops] [count] |
| What came and is on order 12 to 100 times too many | 783 | 93.9% to 98.5% | [measured: on invented shops] [count] |
| What came and is on order 4 times too many | 252 | 61.1% | [measured: on invented shops] [count] |
| What came and is on order 4 to 100 times too few | 1,029 | 57.0% to 61.9% | [measured: on invented shops] [count] |

It marks 19 of 2,574 right orders that nothing else marks, 0.7% [measured: on invented shops] [count].

**The last guard** (`lib/crude.js` GUARD) marks an order far over the most ever bought at once. How far was chosen by counting, on
2026-12-23: how many of 2,501 right orders each choice newly marks, and how many it catches of 101 orders far too big with nothing said [measured: on invented shops] [count]. Those
came from 1,500 `--trades` shops read the way the app read boxes the day before [measured] [count]:

| Marked from | Right orders newly marked | Far too big, caught | Basis |
|---|---|---|---|
| 3 times | 144 | 89 | [measured: on invented shops] [count] |
| 4 times | 46 | 85 | [measured: on invented shops] [count] |
| 5 times | 22 | 82 | [measured: on invented shops] [count] |
| 6 times | 10 | 79 | [measured: on invented shops] [count] |
| 8 times | 4 | 78 | [measured: on invented shops] [count] |

It is set at the last of these [sourced: lib/crude.js GUARD]. A second way in, for an item billed often, starts lower where the order is also far over
the supplier's largest bill. It is there for two cases a tester found that the first would miss.

### Gap by gap

"True" is the share of the rows Today shows that are true in the world. "Holds" is the share of what is true that
the list has anywhere in it. Each list is the one the product built from the owner's words. Each figure is the average over three seeds [measured: on the invented companies] [count].

Ashgrove Industrial Supply, the wholesaler:

| When | The owner's gap | Built by | True | Holds | Basis |
|---|---|---|---|---|---|
| Call | Contract prices live in my head | The product, on the call | 100% | 64% | [measured] |
| Call | A spreadsheet of who hasn't ordered lately | The product, on the call | 95% | 75% | [measured] |
| Call | Late invoices chased by phone on Fridays | The product, on the call | 100% | 100% | [measured] |
| Call | Tell me when a shop stops buying one item of mine | The product, on the call | 87% | 83% | [measured] |
| Month two | Which suppliers went up on me, and on what | The app | 100% | 100% | [measured] |
| Month three | What is about to run out | The app; it waits for a stock count | | | [measured] |
| Month four | Which machine shops aren't buying inserts from me | The app | 91% | 78% | [measured] |
| Month five | My twenty biggest accounts this quarter, up or down | The app | 100% | 100% | [measured] |
| Month six | Which quotes turned into orders | The app: software to keep each quote in, since 2026-12-22, and the list once one is logged | | | [measured] |

Corvale Coatings, the maker:

| When | The owner's gap | Built by | True | Holds | Basis |
|---|---|---|---|---|---|
| Call | Who has stopped buying | The product, on the call | 81% | 63% | [measured] |
| Call | Which customer is on which year's price sheet | The product, on the call | 100% | 54% | [measured] |
| Call | Which fabricators have gone quiet on zinc primer | The product, on the call; every account until the owner marks who is a fabricator | 82% | 68% | [measured] |
| Month two | Which products am I making less on since resin went up | The app; it waits for what each product is made of | | | [measured] |
| Month three | Who is paying late | The app | 99% | 97% | [measured] |
| Month four | Tell me when a top account orders half its usual | The app. It watches the 15 biggest, and is judged here against every account leaving; against the biggest alone it is 60% true and holds 65% (`docs/build/ONTOLOGY.md`) | 60% | 9% | [measured] [count] |
| Month five | Warn me before a material runs short | The app; it waits for a stock count of the materials | | | [measured] |
| Month six | Which accounts did we open this year | The app | 100% | 100% | [measured] |

### Month by month

| | The first month | The five after | Basis |
|---|---|---|---|
| Gaps the two owners brought | 7 | 10 | [measured] [count] |
| Built by the product from the owner's words, and showing rows | 7 | 6 | [measured] [count] |
| The product made the right list, and it waits on a file or a fact the owner has not given | 0 | 4 | [measured] [count] |
| Buildable by hand only | 0 | 0 | [measured] [count] |

Each gap is counted once. In the first month the product builds on the call; in the five after it makes a list ready in
the app, and the owner turning it on puts it on Today. On the first run the product built 2 of the 17, all on the call. [measured] [count]

### What it found

1. **A report built from the parts is exact.** Past due invoices, the biggest accounts and the accounts opened this year
   matched the world's books line for line in every week [measured: on the invented companies].
2. **A list that watches for an account leaving is either right and old, or early and wrong.** The list the product
   builds for "who hasn't ordered lately" shows ten rows, the longest gone first, and most of them are not news. The one
   for spending half as much names more of the accounts that leave within four weeks, and most of its rows are accounts
   that are fine. No part does both. [measured: the watches table `gaps.mjs` prints]
3. **Three of the 17 lists are right and empty until the owner gives a fact.** A stock count, a stock count of materials, [measured] [count]
   and what each product is made of. Each says which, and where to give it. The last is entered by hand in Your business. A fourth, [measured] [count]
   quotes, is never offered empty since 2026-12-22: until one is logged, the answer is software to keep them in.
4. **"Prices left behind" cannot tell a price left on purpose from one forgotten** until the owner enters the agreed
   ones. Every row it shows is true in the first sense [measured: on the invented companies].

### What held

- Both companies' exports were read with nothing asked, as in rounds one and two.
- Every list composed by hand was accepted by the product's own check, and none had to be written as code for one
  company. That is the one rule of `docs/build/FDE.md` holding: all 17 gaps fit the shared parts. [measured] [count]

## Built since the first run

**Your gaps, in the signed-in app** (`lib/owner_gaps.js`, the Build tab). The owner types what their software leaves
them doing by hand and presses Tell Hubris. The gap is kept in their words beside the three answers of the call, and
each is a row of Built's one table. Not built yet: kept as said. Ready to turn on: a list was made from the words and its
own screen opened. Running: the owner turned that list on and it is on Today (`docs/build/BUILD.md`). Nothing in it uses an AI or sends, and saying a gap seals nothing.

**Hagen's list of what was said.** Every gap goes in the log with the list made from it, or none, and
`npm run part-asks` prints them newest first with each business's name. That is the count the one rule of
`docs/build/FDE.md` asks for. The owner is told only what is true: that the gap is kept, and that it cannot be built
from their files today. No screen says anyone is working on it.

**Two parts for gaps that had none,** each built once and there for every business (`lib/own.js`):

- **A supplier's rises.** Every item a supplier put up lately and kept there, with the cost before and after and
  what it adds in a year at what the owner buys now. The line is a move of 3% or more in the last 90 days. [measured: the rule in `lib/defense.js`]
  On the test wholesaler every row it showed was a true rise, and it held every true rise that had reached a bill. [measured: on the invented companies]
- **Who should be buying an item and never has.** The owner names an item. The list shows accounts with none of it on
  any invoice whose own buying is mostly what that item's buyers buy. No trade is stored for an account: the item's
  buyers say what their kind of business buys. On the test wholesaler 91% of the rows shown were machine shops that [measured: on the invented companies]
  had never bought inserts, and the list held 78% of them. [measured: on the invented companies]
  On three seeds it was not tuned on, 85% to 98% of the rows shown were true, and it held 84% to 90%. [measured: seeds 404, 505, 606]

**The words reach the recipe book** (2026-12-21; `lib/ear.js`, `lib/figures_said.js`, `lib/own_propose.js`,
`lib/tool_recipes.js`). Each thing an owner can ask for has its list, most of them a recipe measured on its own in
`docs/build/ONTOLOGY.md`. The four gaps that had no part have one: agreed prices, quotes, margin over materials, and [measured] [count]
materials running short. Every list opens as a full screen with its filters (`lib/owner_tool.js`).

## What the test says to build next, in order

1. **A score for the AI builder,** which takes the sentences the ear is unsure of. It waits for Hagen's yes to a run of
   about $2 [inference] (`docs/build/AI_TESTS.md`) and then the switch (`docs/build/HAGEN.md`).
2. **Files for what is entered by hand now:** what a product is made of, and quotes. A new kind of file is a database
   change, which is Hagen's yes.
3. **Lists that put what is new first.**

## The offer, part by part

| The offer | Today, on the test companies | Basis |
|---|---|---|
| We embed in the owner's own business and learn it from its records | **Holds for reading.** Both companies' files were read as they came and one data model was built from them | [measured: three rounds] |
| The owner tells us their gaps in their own words | **Holds on invented owners.** A gap can be said any day in the signed-in app and is kept as said. The right list comes back for all 17 of these sentences, which it was built with in view, and for 50 of 72 it was never shown | [measured] [count] |
| We build each gap into their business, with nothing ready-made | **17 of 17 by the product from the owner's words: 7 on the call and 10 said later in the app, 3 of them empty until the owner gives a fact, and quotes answered with software to keep them in.** Nothing was written for one company | [measured] [count] |
| Alongside the software they run | **By files the owner exports.** On the accounting system's own sales report the past due and slow to pay lists are empty and name the export they need | [measured: seed 101] [count] |
| Each customer makes the platform better for the next | **Counted, and nothing built from the count yet.** A gap said in the app goes in the log with what was made from it, and `npm run part-asks` lists them for Hagen. The parts for these 17 gaps were built once, for everyone | [measured] [count] |

## What an owner could not get from an AI tool alone

A report on a pasted file is something an owner's own assistant can already make. What the platform adds in this
test is that a list is checked before it is kept, fills again from each new file with the same arithmetic, and cites
the lines it rests on [inference].

## Open, for Hagen

1. **A scored run of the AI builder, about $2 [inference],** and then the switch (`docs/build/AI_TESTS.md`, `docs/build/HAGEN.md`).

## Next action

- Score the AI builder on its 40 cases, once Hagen says yes to the spend. [measured] [count]
