# The proving ground

Hagen, 2026-12-19: "We'll create all their data, like just fake data for a random company, that we create, and plug it
into our software, and then test out, see if we can actually offer what we do. And we will do that until it actually
works." (Hagen, by voice, 2026)

The offer under test, as Hagen set it on 2026-12-19: Hubricon embeds in the owner's own business, hears the owner's
gaps in the owner's words, and builds each one into their business from the platform's parts, alongside the software
they run. Nothing is ready-made. [sourced: docs/foundation/OFFER.md] Until 2026-12-21 a month after the first was paid
only once it had brought $1,000 in sales or savings on the owner's own numbers, counted from anything built for them
[sourced: Hagen's pick on a card in the project, 2026-12-19]; that is the bar the rounds below measured against. Since
2026-12-21 the plan is one monthly fee and nothing is charged by the bar.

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

Run round three with `node scripts/trial/gaps.mjs` (about 2 minutes) and round four with [measured]
`node scripts/trial/worth.mjs` (about 12 minutes). `scripts/trial/gaps.test.mjs` and `worth.test.mjs` hold what this [measured]
file says they found, so a change to the product that makes a line here untrue fails `npm test`.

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
   in the app is outside that limit. Fixed 2026-12-19 (gaps thread): a list the owner keeps makes room for the next
   one, so three are always ready while the call and the files hold more (`lib/own_propose.js` proposeLists). Item 7
   is fixed the same day: an empty list names the file it needs (`lib/own.js`).

### What held

- Both companies' exports were read with nothing asked, as in rounds one and two.
- Every list composed by hand was accepted by the product's own check, and none had to be written as code for one
  company. That is the one rule of `docs/build/FDE.md` holding: 13 of 17 gaps fit the shared parts. [measured] [count]
- The two lists the product did build from the owner's words were right in about 9 rows of 10. [measured] [count]

## Built since the first run

**Your gaps, in the signed-in app** (`lib/owner_gaps.js`, the Built tab). The owner types what their software leaves
them doing by hand and presses Tell Hubris. The gap is kept in their words beside the three answers of the call, and
each one shows one of three states. Heard: kept as said, nothing built. Ready: a list was made from the words and
waits for the owner to look at it. Built: the owner kept that list and it is on Today. The page counts how many of
the owner's gaps are built. Nothing in it uses an AI or sends, and saying a gap seals nothing. A list kept from a gap
is sealed and counted as any kept list is (under the rule inside the product, below).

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

## Round four, 2026-12-19: the owner acts on what was built

Round three judged each list by whether its rows were true, and nobody acted on anything. Hagen chose the same day
what proves a month: sales or savings from anything built. So round four has the invented owner work every list for
six months (`scripts/trial/worth.mjs`). Each week they look at the rows Today shows and, for a row they have not [measured] [count]
acted on, do the one thing that list is for: ring the account, offer the item, ask the supplier, chase the invoice,
move the price. They act on four rows in five [inference: the same diligence as rounds one and two]. The world
answers at its own rates, which are assumed and not measured on any customer [inference: `world.mjs` PHYSICS]. It
ran on both companies, on the same three seeds as round three, in three worlds: typical, buyers twice as responsive, [measured: on the invented companies] [count]
and one where nothing said to a buyer or a supplier changes anything.

A price moved was left out of this round's first run, because the world then gave every account a set number of
dollars an order whatever the price. The world now answers a price in units [inference: `world.mjs` priceHolds,
priceElasticity, priceQuits]: an account moved to today's price pays it on the units it needs, buys a little less,
and now and then starts to leave over it. Where nothing works it refuses the new price and keeps the old one. The
owner leaves a price that was kept low on purpose where it is. Rounds one and two were run again on the changed
world, and the table under "Earlier rounds" is from that run.

Three things are set side by side for every list and every month.

- **Truly made.** The same world is run again without those acts, on the same draws, so what they brought is known
  to the cent. It counts an account that was truly leaving and came back, an item truly dropped and taken again, an
  item taken up for the first time, a cost that came down, a price moved, and cash that came sooner. An account that
  was only late and, once rung, ordered a few days sooner is an order moved and not an order made. It is kept apart.
- **Read.** What the owner's own files show after the act. Each reading here was a candidate for how a built thing
  could be counted toward a month. The one the product now counts by is under "The rule inside the product", below.
- **Counted once, or as it keeps coming.** The terms count a call once, in the month it was made. An account won
  back keeps ordering and a price moved keeps being paid in the months after. So each month is also counted with
  everything built so far: what all the acts to date brought inside that month's own thirty days. The product has [measured] [count]
  counted that way since the rule below was put into it.

### List by list

The tables of this round were run again on 2026-12-19, after the agent's own moves were turned off and two lists
were changed on this round's first findings: "Prices behind cost" now leaves out an account already paying today's
price, and the list of late accounts leaves out those with no order in over a year. [sourced: docs/history/DECISIONS.md, "only what owners name or keep"]

Six months, one company, the mean of three seeds, in the typical world. "Met something real" is how many of the
rows acted on were an account truly leaving, an item truly dropped or a price truly behind. The last column is what
the files read in the world where nothing works, where every dollar read is read falsely. [measured: on the invented companies] [count]

Ashgrove Industrial Supply, the wholesaler, about $2.2 million in sales a year [measured: on the invented company]:

| List | Built | Acted on | Met something real | Truly made | Orders only moved | Read: what followed | Read where nothing works | Basis |
|---|---|---|---|---|---|---|---|---|
| Hasn't ordered lately: the owner rings | From the owner's words | 25 | 11 | $6,880 | $491 | $234,880 | $225,082 | [measured] [count] |
| Cutting fluid watch: the owner rings about the item | From the owner's words | 8 | 2 | $428 | $0 | $6,531 | $5,268 | [measured] [count] |
| Suppliers that went up: the owner asks the supplier | From the owner's words | 13 | 13 | $5,026 | $0 | $3,772 | $0 | [measured] [count] |
| Not buying carbide inserts: the owner offers the item | From the owner's words | 8 | 8 | $559 | $0 | $1,458 | $899 | [measured] [count] |
| Prices behind cost: the owner moves the price | From the owner's words | 4 | 4 | $271 | $0 | $51 | $0 | [measured] [count] |
| Late invoices: the owner chases | By hand | 19 | 19 | $233 | $0 | not read | not read | [measured] [count] |

Corvale Coatings, the maker, about $3.1 million in sales a year [measured: on the invented company]:

| List | Built | Acted on | Met something real | Truly made | Orders only moved | Read: what followed | Read where nothing works | Basis |
|---|---|---|---|---|---|---|---|---|
| Stopped buying: the owner rings | By hand | 20 | 6 | $10,385 | $6,993 | $440,244 | $419,687 | [measured] [count] |
| Zinc primer watch: the owner rings about the item | By hand | 16 | 5 | $2,403 | $0 | $42,523 | $39,641 | [measured] [count] |
| Ordering half as much: the owner rings | By hand | 35 | 3 | $0 | $18,009 | $578,238 | $550,182 | [measured] [count] |
| On an old price sheet: the owner moves the price | By hand | 3 | 3 | $3,219 | $0 | $347 | $0 | [measured] [count] |
| Paying late: the owner chases | By hand | 8 | 8 | $456 | $0 | not read | not read | [measured] [count] |

A price moved is read the way the terms read one: the price paid above the old price on what was bought in the six [sourced: `lib/agent.js` measure, stale_price] [count]
weeks after, less the units given up, at thirty days' worth. Of the 6 rows the wholesaler's list of prices showed, [measured: mean of three seeds] [count]
about 1 was a price kept on purpose and none was an account already on today's prices. On this round's first run [measured: mean of three seeds] [count]
it showed 14 rows and 6 of them were such accounts, which is why the list was changed. At the maker 5 were shown [measured: mean of three seeds, before and after the change] [count]
and 1 was kept on purpose. [measured: mean of three seeds] [count]

Not in the dollars: the list of what is about to run out, which shows nothing until a stock count is sent; and the
two reports, because the world keeps no answer to a report being read.

### Month by month

Months two to six are the ones the offer charges for: 15 a company, 30 in all. A month's acts are read on the day [measured] [count]
that month is decided, its day 75, as the charge reads a month. [sourced: `lib/checkout.js` MONTH_DECIDED_DAY] [count]

| Of the later months | Typical | Buyers twice as responsive | Nothing works | Basis |
|---|---|---|---|---|
| Counted once, in the month of the act: truly made $1,000 or more | 6 | 8 | 0 | [measured] [count] |
| Read at $1,000 or more, on everything that followed an act | 27 | 27 | 24 | [measured] [count] |
| Of those, truly made under $1,000 | 21 | 19 | 24 | [measured] [count] |
| Read at $1,000 or more, on first buys, costs that came down and prices moved | 4 | 4 | 1 | [measured] [count] |
| Of those, truly made under $1,000 | 0 | 0 | 1 | [measured] [count] |
| Read at $1,000 or more, on costs that came down and prices moved, without first buys | 2 | 2 | 0 | [measured] [count] |
| Counted as it keeps coming: truly made $1,000 or more | 16 | 21 | 0 | [measured] [count] |
| Of that, from costs that came down and prices moved alone | 6 | 6 | 0 | [measured] [count] |
| The same, as the files read it | 3 | 3 | 0 | [measured] [count] |
| Of those, truly under $1,000 | 0 | 0 | 0 | [measured] [count] |
| The rule built since, told only what the lists showed: it counts $1,000 or more | 4 | 4 | 0 | [measured] [count] |
| Of those, everything built truly brought under $1,000 | 0 | 0 | 0 | [measured] [count] |
| The same rule as the product now runs it, sealed on the Record: it counts $1,000 or more | 4 | 4 | 0 | [measured] [count] |
| Of those, everything built truly brought under $1,000 | 0 | 0 | 0 | [measured] [count] |

### What it found

1. **Acting on what was built truly makes money, in lumps.** Six months of it made about $13,400 at the wholesaler [measured: mean of three seeds]
   and $16,500 at the maker, in the typical world. Most of that is accounts won back. A ring wins back an account [measured: mean of three seeds]
   that was leaving only now and then, and where it did the accounts back were worth $8,262 to $31,156 over the run. [measured: on the invented companies] [count]
   At the maker on two seeds in three, and at the wholesaler on one, ringing every row for six months won back [measured] [count]
   nobody. So few of the later months truly made $1,000 when a result is counted once, 6 of the 30, and most made [measured] [count]
   nothing.
2. **Reading what followed an act cannot be used to count.** After a ring the files show the account's orders, and
   most accounts on these lists that were not leaving ordered anyway. Read that way, 27 of the 30 months reach [measured] [count]
   $1,000, and so do 24 of 30 in the world where nothing works. It would charge for nothing in most months. [measured] [count]
3. **A cost that came back down reads right.** Where nothing works it read $0. Where the supplier gave way it read [measured: on the invented companies]
   $3,772 of the $5,026 truly saved: a supplier that takes back a rise on one item takes it back on its others, and [measured: mean of three seeds]
   the reading sees only the item asked about.
4. **A first buy reads wrong as often as right.** On one seed the buys it read were made by the offer, $1,676 read [measured: seed 202]
   and $1,676 made. On another it read $2,697 with nothing made, and read the same $2,697 where nothing works: the [measured: seed 303]
   list picks the accounts most likely to start buying an item by themselves. It needs what would have happened
   anyway taken off before it can count.
5. **A list can keep an owner busy for nothing.** "Ordering half as much" had the maker ring 35 accounts. 3 were [measured] [count]
   truly leaving and nothing was made. Round three had already found 4 of its rows in 5 were accounts that were fine. [measured] [count]
6. **A price moved is real, and counted once it falls in the month that is already paid.** The wholesaler's moves [measured: mean of three seeds]
   made $271 in six months and the maker's $3,219. The owner moves a price the first time the list shows it, which [measured: mean of three seeds] [count]
   is month one, the month paid at signing, so counted once nothing of it is read in a month the offer charges for.
   Counted for as long as it is paid, it is read in every later month the account buys. Few accounts are behind in
   this world [inference: `world.mjs` forget, forgetOwnList], so the size says little. The timing is the finding.
7. **A price reading can read more than the move made.** It is never more than the extra the account paid on what
   it bought. But the units an account gave up over the price do not show in its orders. "The rule that counts a
   month", below, measures how far that goes and what was done about it.
8. **Counted as it keeps coming, about half the later months truly reach $1,000:** 16 of 30, and 21 of 30 where [measured] [count]
   buyers are twice as responsive. Most of that is accounts won back, which keep ordering. The part that is a price [measured] [count]
   on a document, a cost that came down or a price moved, truly reaches $1,000 in 6 of the 30, and the files read [measured] [count]
   it there in 3, none of them falsely. [measured] [count]
9. **Chasing an invoice made little here:** $233 and $456 in six months, counted as cash a few days sooner at 5% a [inference: the world's own rate for cash]
   year.

What this says about the count: a month can only be proven by a result that is new in the owner's files and could
not have happened by itself. Today that is two kinds of thing, a supplier's cost that came down and a price moved,
and on these companies both are small. What was truly made would reach the offer's line in about half the later
months if all of it could be counted for as long as it lasts, and most of that is accounts won back, which no reading of the
files tells from accounts that would have ordered anyway. [inference]

### The rule that counts a month

Whether a result counts once or for as long as it lasts was a term, and Hagen's to set. He set it the same day, on
a card in the project thread: "Every month it keeps paying off" (Hagen, on a card in the project, 2026). The rule
was then built and run on the same months: `lib/own_proof.js`, with its own tests. This section is the rule run on
its own, told what the lists showed. It has since been put into the product: "The rule inside the product", below.

It reads the two results that are a price on a document, in every month they still show.

- **A cost that came down.** A supplier's cost of an item, under what it was when a kept list first showed it had
  gone up, on what was bought in the month. It is never read below what the item cost before the rise the list
  showed.
- **A price moved.** What an account paid above its old price since a kept list of prices first showed it, on what
  it bought in the month. Only the part of the rise that is more than the owner's other accounts' prices for the
  item rose over the same days is read, and no more than the account was behind them. Half of that was counted in this run; since Hagen's choice of 2026-12-19 all of it is (below). [sourced: `lib/own_proof.js`]

The rule is told what the product itself can know: which rows a list showed, and the first day it showed each. It
is not told what the owner did. It reads each month's own thirty days on the files as they stood the day that month [measured] [count]
is decided. An account's orders after a list showed it, an item bought for the first time and cash that came sooner
are not read, for the reasons in the findings above. It was run on the three seeds of this round and then on three [measured] [count]
more it had never been tried on.

| Later months, of thirty in each cell | Typical | Buyers twice as responsive | Nothing works | Basis |
|---|---|---|---|---|
| Seeds 101, 202, 303: the rule counts $1,000 or more | 4 | 4 | 0 | [measured] [count] |
| Of those, everything built truly brought under $1,000 | 0 | 0 | 0 | [measured] [count] |
| Everything built truly brought $1,000 or more | 16 | 21 | 0 | [measured] [count] |
| Seeds 404, 505, 606: the rule counts $1,000 or more | 4 | 4 | 0 | [measured] [count] |
| Of those, everything built truly brought under $1,000 | 0 | 0 | 0 | [measured] [count] |
| Everything built truly brought $1,000 or more | 16 | 24 | 0 | [measured] [count] |

1. **It charged no month where nothing works.** In that world it read $0 in every one of the 60 later months, on [measured] [count]
   both sets of seeds, told every row the lists of costs and prices showed there.
2. **It counted no month that had not truly reached $1,000,** on either set of seeds. [measured]
3. **It proves about a quarter of the months that truly reach it:** 4 of 16 in the typical world on each set of [measured] [count]
   seeds. Most of the rest need accounts won back, which it does not read: on the first seeds 6 of the 16 reach [measured] [count]
   $1,000 on costs and prices alone, and it counts 4 of those 6. [measured] [count]
4. **Its months come from one kind of result at one company at a time.** On the first seeds all 4 are at the [measured] [count]
   wholesaler, on two seeds of three, from suppliers' costs that stayed down: in months four to six, once several [measured] [count]
   of the items asked about had come down. On the second seeds all 4 are at the maker, on one seed, from [measured] [count]
   prices moved. A company where neither happened is charged nothing after signing.
5. **The units an account gives up over a price cannot be read off its orders.** The terms take them off a price
   call against the six weeks before (`lib/agent.js` measure). The first version of the rule did the same, item by [measured] [count]
   item. At the maker it then read one true move as $0 in all six months, off the days the orders happened to fall [measured: seed 606, an earlier version of the rule] [count]
   on, while that move brought $222 to $1,049 in each of the first four. With nothing taken off, the rule read a move [measured: seed 606]
   at more than it added to sales: at the maker $489 a later month against $371 truly on the first seeds, and $1,354 [measured: typical world]
   against $891 on the second. Counted that way it reached $1,000 in 11 of the 60 later months of the typical world, [measured] [count]
   and in 2 of those 11 everything built had truly brought under $1,000. The reason is in the world, which gives [measured] [count]
   back half a rise in units [inference: `world.mjs` priceElasticity, an assumed rate]. In a control world where a
   moved price loses no units, the same whole reading was under the truth: at the maker over six months it read
   $9,475 against $11,284 truly brought. [measured: seeds 101, 202 and 303, `world.mjs` units_stay]
6. **So a moved price was counted at half in this run, until Hagen chose whole (below).** Half was an assumption and not a measurement [inference]: how many units
   a rise loses is not something one account's orders can show. At half the rule counted none of those 2 months, and [measured] [count]
   it reads low: at the maker $244 a later month against $371 truly on the first seeds, $677 against $891 on the [measured: typical world]
   second. Where a rise loses no units it reads under half of what a move brought: $4,737 of $11,284 at the maker. [measured: seeds 101, 202 and 303, `world.mjs` units_stay]
7. **An account won back pays the moved price, and the rule reads it.** On one seed at the maker an account that
   was leaving had its price moved, which alone brought nothing, and was then rung and came back. Its orders since
   are at the moved price, and the rule reads that. In 3 of the 4 months it counted there, the costs and prices alone [measured: seed 404] [count]
   would have brought under $1,000 with nothing else done; everything built brought $11,272 to $29,125 in each. [measured: seed 404]
   In one of them, month five, the moved prices added $726 beside everything else built and the rule counted $1,666: [measured: seed 404]
   it reads the whole of what the account pays above its old price, and cannot tell which act brought the account
   back to pay it.
8. **It reads a cost that fell by itself as the list's,** up to the rise the list showed. Nothing in this world makes
   a cost fall with nobody asking, so the test cannot say how often that would happen. [inference]

### The rule inside the product

The rule needs the first day a list showed each row, kept the day it was shown. The terms say every counted dollar
is on the owner's Record with its working. So the rule was put into the product through the Record and through
nothing else (`lib/agent.js` steps 3 and 4; the section on kept lists and the Record in `docs/build/FDE.md`). On
each new file the agent seals what each kept list of costs or prices shows, the rows and the first day of each, as
an entry with no dollar range that is sent to nobody. A row's first day is the day it was sealed. When a month is
over and the invoices reach a week past it, the agent reads that month by the rule and seals the reading. A sealed, [sourced: `lib/own_proof.js` READ_AFTER_DAYS]
graded entry is what the month's line and the charge already count, so no charge code and no table was changed.

Round four was then run again with the product's own agent reading each week's files, on both sets of seeds. It [measured] [count]
was given the lists the owner kept and nothing the owner did.

| Later months, of thirty in each cell | Typical | Buyers twice as responsive | Nothing works | Basis |
|---|---|---|---|---|
| Seeds 101, 202, 303: the product counts $1,000 or more | 4 | 4 | 0 | [measured] [count] |
| Of those, everything built truly brought under $1,000 | 0 | 0 | 0 | [measured] [count] |
| Seeds 404, 505, 606: the product counts $1,000 or more | 4 | 4 | 0 | [measured] [count] |
| Of those, everything built truly brought under $1,000 | 0 | 0 | 0 | [measured] [count] |

1. **It counts the same months as the rule run on its own.** At the wholesaler, months four to six on seed 101 at [measured] [count]
   $1,022, $1,294 and $1,474 and month four on seed 202 at $1,037. At the maker, months two, three, five and six on [measured: typical world]
   seed 404 at $1,055, $1,273, $1,666 and $2,073. [measured: typical world]
2. **Where nothing works it counted $0 in all 60 later months,** and nothing was sent to anyone in any of the 48 [measured] [count]
   runs: two companies, six seeds and four worlds. [measured] [count]
3. **Every month was read.** A company's six months sealed 20 entries at the wholesaler and 8 at the maker on the [measured: mean of three seeds] [count]
   first seeds, 23 and 8 on the second: one for a list and a month, and one more each day a new row first showed. [measured: mean of three seeds] [count]
   None was still unread when the run ended. The Record checked whole after every seal (`lib/agent_built.test.mjs`).
4. **Read a week after the month ends, it reads a little low.** A price on an invoice counts only once enough of the
   owner's other accounts have bought the item again, and a week on not all have. Over the 30 later months of the [measured] [count]
   typical world the product counted $13,101 where the rule read on the day a month is decided counted $13,163, on [measured: seeds 101, 202 and 303]
   the first seeds, and $15,148 against $15,765 on the second. The widest month was the maker's sixth on seed 404: [measured: seeds 404, 505 and 606]
   $2,073 against $2,638. No month's count changed. [measured: seed 404]
5. **A week is Claude's choice, his to overrule.** Read on a month's own last day the rule read less, $387 [measured: typical world, seeds 101, 202 and 303, months two to five]
   a month against $410 a week later, and after that it barely moved: $408 two weeks after and $409 thirty days [measured: typical world, seeds 101, 202 and 303, months two to five]
   after. A month is decided on its day 75, so the earlier a month is read, the more days the owner's next file has [sourced: `lib/checkout.js` MONTH_DECIDED_DAY] [count]
   to arrive in. [inference]
6. **A list's month under $25 counts nothing,** as for any call (`lib/calls.js` GRADING). A list the owner stops [sourced: `lib/calls.js` GRADING]
   keeping shows nothing new, and what it showed while kept is still read each month. Both are Claude's choices, and
   the terms in the pull request that rewrites the site say the same.
7. **An account won back is still not counted.** That is 10 of the 16 months that truly reach $1,000 on the first [measured: typical world, seeds 101, 202 and 303] [count]
   seeds.

**Run again with what a customer pays above its old price counted whole (2026-12-19).** Hagen chose that it counts in
full toward the $1,000 (`lib/own_proof.js`). Round four was run again with the [sourced: `lib/own_proof.js`] [count]
product's own agent on both sets of seeds, the tables above being the run at half: [sourced: docs/history/DECISIONS.md, "counted whole"]

| Later months, of thirty in each cell, counted whole | Typical | Buyers twice as responsive | Nothing works | Basis |
|---|---|---|---|---|
| Seeds 101, 202, 303: the product counts $1,000 or more | 5 | 5 | 0 | [measured] [count] |
| Of those, everything built truly brought under $1,000 | 1 | 1 | 0 | [measured] [count] |
| Seeds 404, 505, 606: the product counts $1,000 or more | 6 | 7 | 0 | [measured] [count] |
| Of those, everything built truly brought under $1,000 | 1 | 0 | 0 | [measured] [count] |

It counts 11 of the 60 later months of the typical world where it counted 8 at half, and it still counts nothing in [measured] [count]
all 60 where nothing works. Two of the 11 are months that had not truly reached $1,000: one at the maker on the [measured] [count]
first seeds and one at the wholesaler on the second. Each is a moved price read at more than it added to sales, [inference]
because the world gives back half a rise in units, by its own assumed rate (`world.mjs` priceElasticity), and one
account's orders cannot show those units. In the control world where a moved price loses no units, the product read
under what costs and prices truly brought on five seeds of six. [measured: `world.mjs` units_stay, both sets of seeds] [count]

What this run does not show: it is the product's agent on a store held in memory, not the hosted database, and no
card was charged. The engine's month proof (`golive.month_proof`) was not run on these months. It reads four things [sourced: `engine/src/hubricon_engine/golive.py` month_proof] [count]
off an entry: its state, the day it was made, what it credited and the day it was graded. One test holds that each
entry the agent reads carries them (`lib/agent_built.test.mjs`), and one on the engine's side that such an entry
holds a month open while it is unread, counts once it is read, and charges the month where two lists' readings
together reach $1,000 (`engine/tests/test_golive.py`). [sourced: `data/offer.json`]

## What the test says to build next, in order

1. **A builder that composes the parts from the owner's words.** The check that refuses a wrong list exists, and the
   place the words arrive now exists. The word rules are the weak part: each right list in the app today came from
   a rule written by hand for that kind of sentence, and three gaps the parts could build were heard and not built. [measured: seed 101] [count]
   A builder that uses an AI model needs a key and a budget, which is Hagen's yes (`docs/build/HAGEN.md`).
2. **Parts for the four gaps that still have none:** a price agreed with one customer, a bill of materials for a
   maker, a material running short, and quotes. Each needs a new kind of record in the data model, and a new kind
   of file to read is a database change, which is Hagen's yes.
3. **Lists that say what they need when they are empty,** and that put what is new first. Round four gives the
   second its reason: the lists showed the owner the oldest trouble first, and of the 45 rows rung on the two lists [measured: mean of three seeds] [count]
   of accounts gone quiet, 28 were accounts long gone or never leaving. The second half of that finding is fixed: of the 14 rows of prices behind cost, 6 were [measured: mean of three seeds] [count]
   accounts already on today's prices, and the list now leaves those out.
4. **A measure for an account won back.** Of the 16 later months that truly reach $1,000, 10 need accounts won [measured: typical world, seeds 101, 202 and 303] [count]
   back to reach it, and the rule reads none of that. It is under "Open, for Hagen".

## Earlier rounds, 2026-12-19: a month proven by sales or savings

Rounds one and two tested the terms as `docs/foundation/OFFER.md` words them: "After that, you only pay in a month
we've brought you $1,000 in sales or savings." (the offer, 2026) [sourced: docs/foundation/OFFER.md] The product ran
its own moves for six months on the same two companies, three seeds and seven scenarios, 42 trials, and each month [measured] [count]
was read off the calls as the charge reads it (`run.mjs`, taken out with the moves on 2026-12-20). [measured]
Hagen, 2026-12-19: "You defaulted back to the previous offer" (Hagen, in the project thread, 2026). They stay here
because the measure, sales or savings on the owner's own numbers, is still the one that proves a month, and because
of what they fixed. What they graded, the agent's own notes and finds, is no longer the list of what counts.

| Scenario, after the fixes | Months charged, of thirty | Credited, a company | Truly brought, a company | Basis |
|---|---|---|---|---|
| As built | 0 | $386 | $5,061 | [measured] [count] |
| The owner sends each note from their phone | 2 | $1,558 | $106,072 | [measured] [count] |
| Notes emailed to buyers | 1 | $1,239 | $111,074 | [measured] [count] |
| Notes emailed, the suppliers' tiers written into setup | 3 | $4,966 | $124,383 | [measured] [count] |
| The same, buyers twice as responsive | 3 | $5,010 | $235,625 | [measured] [count] |
| The same, a busy owner | 1 | $1,673 | $68,599 | [measured] [count] |
| Nothing works: every answer in the world set to zero | 0 | $102 | $0 | [measured] [count] |

How buyers answer in that world is assumed, not known [inference: `world.mjs` PHYSICS], so the dollars show the size
of the gap between what happened and what the product can prove, never a forecast. The table is from the run on the
world as round four left it, where a price moved is answered in units. Before that change it read 2 months charged [measured] [count]
in each of the two rows that now read 3. [measured] [count]

- **Fixed: it charged for nothing.** In the world where nothing works, round one charged 5 months of 30, all on [measured] [count]
  rebates read against the wrong quarter (`lib/defense.js` rebateLedger). Round two charged none. [measured] [count]
- **Fixed: the feed said "Sent to" for a note nothing delivers.** It now says the note is the owner's to send.
- **Fixed: Today said an account was "-10.5 days late."** [measured]
- **Not fixed: the price grade credits a price that rose by itself.** Where nothing works, the $102 a company still [measured: mean of six trials]
  credited is all on price calls. Every one was an account whose price went up with the list after the call, with no
  price moved by anyone: 11 calls and $646 at the wholesaler over three seeds. It charged no month. The grade reads [measured: `stale_price` calls, seeds 1, 2 and 3] [count]
  any price paid above the old one (`lib/agent.js` measure), and does not ask whether everyone's price rose.
- **Not fixed: the grade cannot prove a win-back inside a month.** Seven grading rules were scored on 36 trials [measured] [count]
  (`grades.mjs`, taken out with the moves on 2026-12-20); only the shipped rule charged no false month, and it paid 1 to 3 months of 30. [measured] [count]
  A company of about a hundred accounts sends each kind of note to a handful a month, and what one account orders
  in a month swings by more than a note brings [inference].

## The offer, part by part

| The offer | Today, on the test companies | Basis |
|---|---|---|
| We embed in the owner's own business and learn it from its records | **Holds for reading.** Both companies' files were read as they came and one data model was built from them | [measured: three rounds] |
| The owner tells us their gaps in their own words | **Holds for saying it, not yet for reading it.** A gap can be said any day in the signed-in app and is kept as said. The word rules that read it built the thing meant for 5 of 17 sentences, two of those by rules written for this round's own sentences | [measured] [count] |
| We build each gap into their business, with nothing ready-made | **4 of 17 by the product from the owner's words: 2 on the call and 2 said later in the app. 1 more is the right list waiting on a stock count. 8 more by hand, 4 with no part.** Nothing was written for one company | [measured] [count] |
| Alongside the software they run | **By files the owner exports.** On the accounting system's own sales report two lists go empty without saying why | [measured: seed 101] [count] |
| $1,000 starts it, and each month after is proven | **For a quarter of the months that truly earn it, now counted by the product itself.** Hagen set the count: $1,000 in sales or savings from anything built, in every month a result keeps paying off. The product seals what each kept list of costs or prices shows on the owner's Record and reads each month off their files. On the test companies it counted 4 of 30 later months on each set of seeds, none where nothing works and none that had not truly reached $1,000. 16 of 30 truly reached it, most of them through accounts won back, which no reading of the files tells from accounts that would have ordered anyway. Not run here: the hosted database and a card charged | [measured] [count] |
| Each customer makes the platform better for the next | **Counted, and nothing built from the count yet.** A gap said in the app goes in the log with what was made from it, and `npm run part-asks` lists them for Hagen. Two parts were built once for everyone from the test's own gaps; four gaps still have none | [measured] [count] |

## What an owner could not get from an AI tool alone

A report on a pasted file is something an owner's own assistant can already make. What the platform adds in this
test is that a list is checked before it is kept, fills again from each new file with the same arithmetic, and cites
the lines it rests on [inference]. That is a reason to keep a list here. It is not yet a reason to pay each month:
that needs the product to build the new gap it now hears, which is the first thing on the list above.

## Open, for Hagen

1. **A measure for an account won back.** Most of what was truly made is accounts won back, and no reading of the
   files tells their orders from orders that would have come anyway. Rounds one and two scored seven ways to grade
   one. Only the shipped rule, cautious twice, charged no month where nothing works, and it paid 1 to 3 months of 30. [measured] [count]
   Comparing with accounts held back from any note charged 17 of 30 months there, and 3 of 30 taken at its cautious [measured] [count]
   end: a handful of held-back accounts swings by more than a note brings. Holding rows of an owner's own list back [inference]
   from them would also hide part of what they asked to see, which is his to allow.
2. **A moved price counted whole.** Decided 2026-12-19: Hagen chose that a raised price counts in full. Counted whole, [sourced: Hagen, via the project thread, 2026-12-19]
   the product counted 2 of 60 later months of the typical world that had not truly reached $1,000, in a world that [measured] [count]
   gives back half a rise in units; at half it counted none. How many units a rise truly loses is not known for any
   customer, so the first real owners' months are worth reading by hand. [inference]
3. **The merge that puts the rule into the charge.** The rule is in the product in pull request 285. Merging it means a [sourced: GitHub] [count]
   month can be charged on what an owner's kept lists of costs and prices brought, where until then nothing past the
   first payment is charged. He answered on 2026-12-19 that a result counts in every month it keeps paying off; the [sourced: Hagen's pick on a card in the project, 2026-12-19]
   terms are worded in the pull request that rewrites the site, and the two should reach owners together. Three
   settings in it are Claude's choices, his to change: a month is read a week after it ends, a list's month under [sourced: `lib/own_proof.js` READ_AFTER_DAYS, `lib/calls.js` GRADING]
   $25 counts nothing, and a list he stops keeping is still read for what it showed while kept. [sourced: `lib/calls.js` GRADING]
4. **A key and a budget for a builder that uses an AI model.** The place to say a gap exists now, and the word
   rules behind it are what misread the owner.
5. **Whether the three proposed lists stay three.**

## Next action

- Hagen merges pull request 285, which puts the rule into the product (276 and 279, which it is built on, are merged), then the pull request that rewrites the site. [sourced: GitHub] [count]
