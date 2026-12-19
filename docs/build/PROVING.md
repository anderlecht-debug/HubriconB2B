# The proving ground

Hagen, 2026-12-19: "We'll create all their data, like just fake data for a random company, that we create, and plug it
into our software, and then test out, see if we can actually offer what we do. And we will do that until it actually
works." (Hagen, by voice, 2026)

The offer under test, as Hagen set it on 2026-12-19: Hubricon embeds in the owner's own business, hears the owner's
gaps in the owner's words, and builds each one into their business from the platform's parts, alongside the software
they run. Nothing is ready-made. $1,000 starts it, and each month after has to be proven. [sourced: docs/foundation/OFFER.md]
What proves a month, as he chose it the same day: $1,000 in sales or savings on the owner's own numbers, counted [sourced: Hagen's pick on a card in the project, 2026-12-19]
from anything that was built for them, with no fixed list of features.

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
  trial's own store: tabs switch, a gap typed in Your gaps is kept and its list made ready, Keep builds it. Nothing
  is sent or charged, and stopping it forgets everything done there. Films of the product are shot from it.

Run round three with `node scripts/trial/gaps.mjs` (about 2 minutes). `scripts/trial/gaps.test.mjs` holds what this [measured]
file says it found, so a change to the product that makes a line here untrue fails `npm test`.

## Round three, 2026-12-19: the owner says a gap, the product builds it

Two invented owners state 17 gaps between them: 7 in their three answers on the call, and 10 in the months after, [measured] [count]
two in each of months two to six. They are of four kinds, chosen to be unlike each other and not a menu: keeping [measured] [count]
accounts, protecting margin, planning stock, and reports. Each gap is put to the product three ways,
on seeds 101, 202 and 303, six months of weekly files each [measured: on the invented companies] [count].

1. **Heard.** The owner's sentence goes to the product's own reader of an owner's words: as an answer on the call,
   and, for a gap said after the call, as a gap said in the signed-in app. Did it build the thing meant, another
   thing, or nothing?
2. **Built.** Can the gap be built from the parts at all: a measure with a line, a shared reading, or a query on the
   data model? These lists were composed by hand and passed through the product's own check. Nothing of Hubricon's
   composes parts from words today; the owner's own assistant can, through the connector.
3. **Right.** Each week for six months, are the rows the list shows true in the world? [measured] [count]

### What was heard

| | Of the sentences | Basis |
|---|---|---|
| The word rules built the thing the owner meant | 5 | [measured] [count] |
| They built another thing | 5 | [measured] [count] |
| They built nothing | 7 | [measured] [count] |

On the first run it was 3, 6 and 8. Two rules were written since, one for each of the two parts built for this [measured] [count]
round, and each was written with the invented owner's sentence in view. So the 5 counts a part reached. It is not [inference] [count]
evidence that the rules will hear the next owner.

The sentences are invented, so this says how the rules behave on these 17 and nothing about how owners talk. [inference] [count]
What it shows is the kind of miss. "Show me which fabricators have gone quiet on zinc primer" (the invented maker, 2026)
became every account late on any order, because the item is written "Zinc-rich primer" on the invoices. On the first
run, "Which ones aren't buying them from me?" (the invented wholesaler, 2026) became a watch on who stopped buying the item, the opposite list.

### Gap by gap

"True" is the share of the rows Today shows that are true in the world. "Holds" is the share of what is true that
the list has anywhere in it. Each figure is the average over three seeds [measured: on the invented companies] [count].

Ashgrove Industrial Supply, the wholesaler:

| When | The owner's gap | Built by | True | Holds | Basis |
|---|---|---|---|---|---|
| Call | Contract prices live in my head | No part. The product built a neighbour, prices behind cost | 80% | 24% | [measured] |
| Call | A spreadsheet of who hasn't ordered lately | The product, from the owner's words | 94% | 77% | [measured] |
| Call | Late invoices chased by phone on Fridays | By hand only: the word rules built nothing | 100% | 100% | [measured] |
| Call | Tell me when a shop stops buying one item of mine | The product, from the owner's words | 87% | 83% | [measured] |
| Month two | Which suppliers went up on me, and on what | The app, from the owner's words: a part and a rule built since the first run | 100% | 100% | [measured] |
| Month three | What is about to run out | The part exists and shows nothing: it needs a stock count | | | [measured] |
| Month four | Which machine shops aren't buying inserts from me | The app, from the owner's words: a part and a rule built since the first run | 91% | 78% | [measured] |
| Month five | My twenty biggest accounts this quarter, up or down | By hand, and short: ten rows, no comparison | 100% | 100% | [measured] |
| Month six | Which quotes turned into orders | No part | | | [measured] |

Corvale Coatings, the maker:

| When | The owner's gap | Built by | True | Holds | Basis |
|---|---|---|---|---|---|
| Call | Who has stopped buying | Not from this answer. A list made from another answer serves it | 73% | 66% | [measured] |
| Call | Which customer is on which year's price sheet | By hand only. The list the product built showed nothing in 78 of 78 weeks | 100% | 49% | [measured] [count] |
| Call | Which fabricators have gone quiet on zinc primer | By hand only, and short: every account, not only fabricators | 82% | 66% | [measured] |
| Month two | Which products am I making less on since resin went up | No part | | | [measured] |
| Month three | Who is paying late | By hand | 99% | 97% | [measured] |
| Month four | Tell me when a top account orders half its usual | By hand, and wrong: 4 rows in 5 are accounts that are fine | 20% | 25% | [measured] [count] |
| Month five | Warn me before a material runs short | No part | | | [measured] |
| Month six | Which accounts did we open this year | By hand | 100% | 100% | [measured] |

### Month by month

What each month would hold for the owner, on the product as it stands:

| | The first month | The five after | Basis |
|---|---|---|---|
| Gaps the two owners brought | 7 | 10 | [measured] [count] |
| Built by the product from the owner's words, and showing rows | 2 | 2 | [measured] [count] |
| The product made the right list, and it waits on a file the owner has not sent | 0 | 1 | [measured] [count] |
| Buildable from the parts, by hand only | 4 | 4 | [measured] [count] |
| No part serves it | 1 | 3 | [measured] [count] |

Each gap is counted once. In the first month the product builds on the call; in the five after it makes a list
ready in the app, and the owner's own Keep puts it on Today. One of the four by hand in the first month is served,
by luck, by a list the product made from another answer. On the first run nothing heard a gap after the call, and
the five later months held 0 built by the product, 4 by hand only, 1 whose part waited on a file and 5 with no part. [measured] [count]

The ten gaps of the five later months, said in the signed-in app (Your gaps, built on this branch after the first run):

| Said in the app, the product by itself | Of the ten | Basis |
|---|---|---|
| Made a list ready that is the thing the owner meant | 3 | [measured: seed 101] [count] |
| Made a list ready that is another thing | 2 | [measured: seed 101] [count] |
| Kept the gap as said, with nothing built | 5 | [measured: seed 101] [count] |

When Your gaps was first built these read 1, 3 and 6. The three that are the thing meant: the suppliers that went [measured: seed 101] [count]
up and who is not buying inserts, each on a part and a rule built for this round, and "Running low", which shows
nothing until the owner sends a stock count and says so. The two that are another thing: the maker's margin since [measured: seed 101] [count]
resin went up became prices behind cost, and the accounts opened this year became accounts late on their usual
order. Of the five kept as said, the parts could build three by hand: the biggest accounts, who is paying late, and [measured: seed 101] [count]
an account ordering half its usual. No rule reads those sentences. A list is never kept for the owner: it waits
under Ready for you, and only the owner's own Keep puts it on Today.

### What it found

1. **A gap said after the call is now heard, and built for three in ten.** On the first run the product read three [measured] [count]
   answers Hagen types on the demo and nothing after them, so months two to six built nothing by themselves. The
   signed-in app now has Your gaps, where the owner says one any day and it is kept in their words. Put to it, the [measured] [count]
   10 gaps of the later months give 3 lists that are the thing meant, 2 that are another thing, and 5 with nothing [measured] [count]
   built. Two of the three right lists show rows; the third waits on a stock count. All three are the wholesaler's: [measured] [count]
   of the maker's five later gaps the app made the right list for none. [measured] [count]
2. **The product builds 4 of 17 gaps from the owner's own words, and makes the right list for a fifth that waits on [measured] [count]
   a file.** Two on the wholesaler's call and two said later in its app. On the maker's call it built none of the [measured] [count]
   three from the answer it was said in, and none of the maker's five later gaps. On the first run it was 2 of 17. [measured] [count]
3. **Eight more can be built from the parts, and only by hand.** The parts and their check are there. What composes [measured] [count]
   them from an owner's words is a table of word rules, and each new part has needed a rule written for it by hand.
   Fewer than one firm in five uses an AI of its own [sourced: docs/build/FDE.md, "Ready on day one"].
4. **Four gaps have no part.** A price agreed with one customer, a maker's cost from its materials, a material [measured] [count]
   running short, and quotes. Each needs something the data model does not hold yet.
5. **A report built from the parts is exact.** Late invoices, the biggest accounts and the accounts opened this year
   matched the world's books line for line in every week [measured: on the invented companies].
6. **A list that watches for an account leaving is either right and old, or early and wrong.** The list the product
   builds for "who hasn't ordered lately" shows ten rows, the longest gone first: 94% true for the wholesaler, and 14% [measured]
   of them news from the last 90 days. Of 57 accounts that began to leave in the six months, 11 reached the rows [measured] [count]
   Today shows within four weeks. The list for "orders half its usual" showed 39 of the 57 in four weeks, and 4 rows [measured] [count]
   in 5 on it were accounts that were fine. No part does both. [measured] [count]
7. **A list can be empty and not say why.** The maker's "Prices behind cost" showed nothing in 78 of 78 weeks: the [measured] [count]
   rule needs a supplier bill for the item sold, and a maker's bills are for materials. On the sales report an
   accounting system gives, which has no due date and no paid date, the late invoices list and the paying late list
   show no rows and no word about the file they need [measured: seed 101].
8. **From the call's answers, three lists are proposed and then no more.** Once the owner keeps the three, the [measured] [count]
   product proposes nothing further from the call, whatever else was said on it. A list made ready from a gap said
   in the app is outside that limit.

### What held

- Both companies' exports were read with nothing asked, as in rounds one and two.
- Every list composed by hand was accepted by the product's own check, and none had to be written as code for one
  company. That is the one rule of `docs/build/FDE.md` holding: 13 of 17 gaps fit the shared parts. [measured] [count]
- The two lists the product did build from the owner's words were right in about 9 rows of 10. [measured] [count]

## Built since the first run

**Your gaps, in the signed-in app** (`lib/owner_gaps.js`, the Yours tab). The owner types what their software leaves
them doing by hand and presses Tell Hubris. The gap is kept in their words beside the three answers of the call, and
each one shows one of three states. Heard: kept as said, nothing built. Ready: a list was made from the words and
waits for the owner to look at it. Built: the owner kept that list and it is on Today. The page counts how many of
the owner's gaps are built. Nothing in it uses an AI, sends, seals or charges.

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

**A word rule for each of the two** (`lib/own_propose.js`). A sentence that names a supplier or vendor as the one
that went up makes the supplier's rises. A sentence that names an item of the owner's and asks who is not buying it,
never bought it or should be buying it makes the second; words that say an account once bought it ("any more",
"stopped", "lately") still make the watch on who stopped. Both rules were written with the invented owner's
sentence in view, so they show a gap reaching a part. They do not show the rules hearing an owner who words it
another way: other wordings are held only by a unit test of sentences written here (`lib/own_propose.test.mjs`).

## What the test says to build next, in order

1. **A builder that composes the parts from the owner's words.** The check that refuses a wrong list exists, and the
   place the words arrive now exists. The word rules are the weak part: each right list in the app today came from
   a rule written by hand for that kind of sentence, and three gaps the parts could build were heard and not built. [measured: seed 101] [count]
   A builder that uses an AI model needs a key and a budget, which is Hagen's yes (`docs/build/HAGEN.md`).
2. **Parts for the four gaps that still have none:** a price agreed with one customer, a bill of materials for a
   maker, a material running short, and quotes. Each needs a new kind of record in the data model, and a new kind
   of file to read is a database change, which is Hagen's yes.
3. **Lists that say what they need when they are empty,** and that put what is new first.
4. **A result for each thing built, on the owner's own numbers.** A built list has to show what it brought in sales
   or savings before it can count toward a month. The next round of this test measures that on the invented
   companies before any counting code changes.

## Earlier rounds, 2026-12-19: a month proven by sales or savings

Rounds one and two tested the terms as `docs/foundation/OFFER.md` words them: "After that, you only pay in a month
we've brought you $1,000 in sales or savings." (the offer, 2026) [sourced: docs/foundation/OFFER.md] The product ran
its own moves for six months on the same two companies, three seeds and seven scenarios, 42 trials, and each month [measured] [count]
was read off the calls as the charge reads it (`trial.mjs`, `node scripts/trial/run.mjs`, about 12 minutes). [measured]
Hagen, 2026-12-19: "You defaulted back to the previous offer" (Hagen, in the project thread, 2026). They stay here
because the measure, sales or savings on the owner's own numbers, is still the one that proves a month, and because
of what they fixed. What they graded, the agent's own notes and finds, is no longer the list of what counts.

| Scenario, after the fixes | Months charged, of thirty | Credited, a company | Truly brought, a company | Basis |
|---|---|---|---|---|
| As built | 0 | $362 | $4,431 | [measured] [count] |
| The owner sends each note from their phone | 2 | $1,533 | $105,395 | [measured] [count] |
| Notes emailed to buyers | 1 | $1,214 | $110,381 | [measured] [count] |
| Notes emailed, the suppliers' tiers written into setup | 2 | $4,941 | $123,690 | [measured] [count] |
| The same, buyers twice as responsive | 2 | $4,985 | $234,814 | [measured] [count] |
| The same, a busy owner | 1 | $1,673 | $68,587 | [measured] [count] |
| Nothing works: every answer in the world set to zero | 0 | $137 | $0 | [measured] [count] |

How buyers answer in that world is assumed, not known [inference: `world.mjs` PHYSICS], so the dollars show the size
of the gap between what happened and what the product can prove, never a forecast.

- **Fixed: it charged for nothing.** In the world where nothing works, round one charged 5 months of 30, all on [measured] [count]
  rebates read against the wrong quarter (`lib/defense.js` rebateLedger). Round two charged none. [measured] [count]
- **Fixed: the feed said "Sent to" for a note nothing delivers.** It now says the note is the owner's to send.
- **Fixed: Today said an account was "-10.5 days late."** [measured]
- **Not fixed: the grade cannot prove a win-back inside a month.** Seven grading rules were scored on 36 trials [measured] [count]
  (`node scripts/trial/grades.mjs`); only the shipped rule charged no false month, and it paid 2 months of 30. [measured] [count]
  A company of about a hundred accounts sends each kind of note to a handful a month, and what one account orders
  in a month swings by more than a note brings [inference].

## The offer, part by part

| The offer | Today, on the test companies | Basis |
|---|---|---|
| We embed in the owner's own business and learn it from its records | **Holds for reading.** Both companies' files were read as they came and one data model was built from them | [measured: three rounds] |
| The owner tells us their gaps in their own words | **Holds for saying it, not yet for reading it.** A gap can be said any day in the signed-in app and is kept as said. The word rules that read it built the thing meant for 5 of 17 sentences, two of those by rules written for this round's own sentences | [measured] [count] |
| We build each gap into their business, with nothing ready-made | **4 of 17 by the product from the owner's words: 2 on the call and 2 said later in the app. 1 more is the right list waiting on a stock count. 8 more by hand, 4 with no part.** Nothing was written for one company | [measured] [count] |
| Alongside the software they run | **By files the owner exports.** On the accounting system's own sales report two lists go empty without saying why | [measured: seed 101] [count] |
| $1,000 starts it, and each month after is proven | **Not yet.** A month is proven by sales or savings from anything built. The count reads only the agent's own graded calls, which proved 0 to 2 months of 30. A list built from a gap is credited nothing: months two to six now hold two right lists that show rows and one waiting on a stock count, and none of them counts toward a month | [measured] [count] |
| Each customer makes the platform better for the next | **Counted, and nothing built from the count yet.** A gap said in the app goes in the log with what was made from it, and `npm run part-asks` lists them for Hagen. Two parts were built once for everyone from the test's own gaps; four gaps still have none | [measured] [count] |

## What an owner could not get from an AI tool alone

A report on a pasted file is something an owner's own assistant can already make. What the platform adds in this
test is that a list is checked before it is kept, fills again from each new file with the same arithmetic, and cites
the lines it rests on [inference]. That is a reason to keep a list here. It is not yet a reason to pay each month:
that needs the product to build the new gap it now hears, which is the first thing on the list above.

## Open, for Hagen

1. **How what was built is counted toward a month.** Hagen chose on 2026-12-19 what proves a month: $1,000 in [sourced: Hagen's pick on a card in the project, 2026-12-19]
   sales or savings on the owner's own numbers, from anything built. The terms pages are being changed in another
   pull request; nothing in `docs/foundation/OFFER.md` or on a page was changed here. What is open is the measure:
   the month's count reads only the agent's own graded calls (`lib/owner_month.js`), so a list built from a gap and
   kept by the owner is credited nothing today, whatever the owner does with it.
2. **A key and a budget for a builder that uses an AI model.** The place to say a gap exists now, and the word
   rules behind it are what misread the owner.
3. **Whether the three proposed lists stay three.**

## Next action

- Measure, on the invented companies, what each list built for a gap brought in sales or savings on the owner's own
  numbers, so a built thing can be counted toward a month.
