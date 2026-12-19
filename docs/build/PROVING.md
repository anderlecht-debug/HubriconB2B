# The proving ground

Hagen, 2026-12-19: "We'll create all their data, like just fake data for a random company, that we create, and plug it
into our software, and then test out, see if we can actually offer what we do. And we will do that until it actually
works." (Hagen, by voice, 2026) And of the offer: it has to give an owner more than they could get from an AI coding tool by themselves.

This file says what the test is, what each round found, and which promises of the offer the product keeps today.
Nothing here is a customer's result. Every company is invented.

## What it is

`scripts/trial/` signs an invented company on day 0 and runs the real product on it for six months. [measured] [count]

- **The companies** (`companies.mjs`) are the businesses on the lead list: Ashgrove Industrial Supply, a wholesaler of
  fasteners, abrasives, tooling, hose and safety supplies, about $2.3 million a year across about 100 accounts; and [measured] [count]
  Corvale Coatings, a maker that blends coatings from resin, solvent and pigment, about $3.3 million a year across [measured]
  about 55 accounts [measured: on the invented companies, seed 1]. [measured] [count]
- **The world** (`world.mjs`) runs each company day by day whether Hubris is there or not. Accounts drift to a
  competitor, leave, pause for a shutdown and come back, drop one item, pay late. Suppliers raise costs, owe volume
  credits and sometimes forget them. Prices get left behind, some on purpose. Nothing in it is shaped to the rules in
  `lib/rules.js`; Henderson (`scripts/fixtures/henderson/`) plants one answer for each rule, so it cannot test this.
- **The product is the real one** (`trial.mjs`). The owner's exports go through `lib/importer.js` and `lib/bank.js`,
  the agent runs on each file and after it (`lib/agent.js`), the owner answers what waits for a yes, and a month is
  read off the calls as the charge reads it (`engine/src/hubricon_engine/golive.py` month_proof): charged when the
  calls made in it prove $1,000 by its day 75. [sourced: lib/checkout.js] [count]
- **The truth is known.** The world is run again on the same draws without each month's moves, so what those moves
  brought is known to the cent, and the dollars the product credited are set beside it.

Run it: `node scripts/trial/run.mjs` (42 trials, about 12 minutes on four cores), or with a word to pick scenarios. [measured] [count]
`node scripts/trial/still.mjs ashgrove` photographs the signed-in product on a company. `scripts/trial/trial.test.mjs`
keeps the world honest in `npm test`.

## What the results rest on

How buyers answer is assumed, not known [inference: `world.mjs` PHYSICS]. In the base case a note brings back one
drifting account in four, one lost account in twelve and one dropped item in five; a supplier pays four claims in
five. One scenario doubles the buyers' answers and one sets every answer to zero. So read the results in two kinds:

- **What does not depend on the assumptions:** what the product can read, what reaches a buyer, what it charges in a
  world where nothing it does changes anything, and how many calls it puts in front of an owner.
- **What does:** the dollars a note truly brings. They are there to show the size of the gap between what happened and
  what the product can prove, never as a forecast.

## Round one, 2026-12-19: the product as it was

Seven scenarios, two companies, three seeds each: 42 six-month trials [measured: on the invented companies] [count].

| Scenario | Months charged, of 30 | Credited, a company | Truly brought, a company | [measured] [count] | Basis |
|---|---|---|---|---|
| As built | 0 | $362 | $4,431 | [measured] [count] |
| The owner sends each note from their phone | 2 | $1,533 | $105,395 | [measured] [count] |
| Notes emailed to buyers | 1 | $1,214 | $110,381 | [measured] [count] |
| Notes emailed, the suppliers' tiers written into setup | 10 | $10,196 | $125,381 | [measured] [count] |
| The same, buyers twice as responsive | 10 | $10,392 | $236,518 | [measured] [count] |
| The same, a busy owner (acts on one thing in four, sends files monthly) | 4 | $2,672 | $67,619 | [measured] [count] |
| Nothing works: every answer in the world set to zero | **5** | $2,306 | $0 | [measured] [count] |

What it found:

1. **No note reaches a buyer.** When a move goes out the agent writes the note to the outbox and the feed says
   "Sent to" the account. Nothing reads those entries: `lib/outreach.js` `sendBuyerEmail` has no caller, and only
   pushes to the owner are delivered. As built, the product changed nothing at any account in 6 trials. [measured] [count]
2. **It charged for nothing.** With every answer in the world set to zero, 5 months of 30 were charged, all on [measured] [count]
   rebates. A supplier's own on-time credit for a new quarter was read as the answer to a claim for an old one, and a
   quarter credited late stayed listed as unclaimed and was called again each month.
3. **It cannot prove a win-back.** With notes delivered, the come-back notes (a late account, a lost account, an item
   gone quiet) brought about $106,000 a company in the base case and were credited $809: 5 calls landed of 1,931. [measured] [count]
   The grade takes each call's orders less what accounts in its state order with no note at the cautious end, caps
   each win at the call's promise, leaves each account that did not return as a loss, and then takes the low end of
   the total's range (`lib/agent.js` cohortResult, settleCohorts). That keeps a note that did nothing from being
   paid. On these companies it also keeps a note that worked from being paid.
4. **What the setup screen cannot hold, the product cannot find.** Rebates need each supplier's tier, small drops and
   cost to serve need each account's drive time, and an emailed note needs each buyer's address. Setup has a field for
   none of them (`lib/owner_route.js` saves tools, order entry and the house rules). Every charged month in the table
   came from rebates, which exist only where the tiers were written in by hand.
5. **About 40 calls a month, most of them repeats.** A lost account is called again every 30 days for good: 670 calls [measured] [count]
   about quiet accounts covered 277 accounts in 6 trials. An item gone quiet is called again the same way: 1,261 [measured] [count]
   calls. On day 12 Ashgrove's Record held 83 calls and its page was 18 MB, because it draws a seal for each. [measured] [count]
6. **It tells the owner to cancel the software they run on.** "Take over what QuickBooks does, then cancel it." (the product's own call, round one, 2026) was
   called 96 times in 6 trials and never landed. `COMPANY.md` says we work alongside what they run and never ask [measured] [count]
   anyone to rip anything out.
7. **A maker's left-behind prices are invisible.** The rule compares an account's price with what the product costs
   on the supplier bills. A maker's bills are for materials, so Corvale had none found; Ashgrove had 16 on day one. [measured] [count]
8. **Today said an account was "-10.5 days late."** An account can be slipping because its orders shrank, with no [measured]
   order late.

What held:

- Both companies' exports were read with nothing asked, the invoice register and the accounting system's own
  "Sales by Customer Detail" report alike, in under half a second, and no day of 42 trials broke. [measured] [count]
- The accounting report has no paid date, so from it alone no slow payer is found; the register has one.
- It sees what an owner cannot see from a desk: 985 of 1,261 calls about an item gone quiet were for an item the [measured]
  account had truly dropped, and of the 670 calls about quiet accounts, 391 were for an account that was truly [measured] [count]
  drifting or gone, 86 for one that was only shut for a few weeks and 193 for one that was fine. [measured] [count]
- Of the 20 accounts that left during a trial, 10 were called before they were gone. [measured] [count]

## Round two, 2026-12-19: after the first fixes

Fixed: a supplier's credit pays one quarter and no credit pays two, a quarter's claim is called once, and its grade
reads only the credit that paid that quarter (`lib/defense.js` rebateLedger); and Today's line for an account that
is ordering less. After the round, the feed stopped saying "Sent to": a note is now "Yours to send to" the
account, and the account's page offers the note for a dropped item too. Today then gained "Notes for you to send":
each move that went out, its words, and a button that sends it as a text or an email from the owner's own phone; a
row says "You sent it" only after the owner did (`lib/owner.js` toSendView). A call's thirty days still start when
the move goes out, not when the owner sends the note; moving that is a change to measurement, so it waits for Hagen.

| Scenario | Months charged, of 30 | Charged with under $1,000 truly brought | Credited, a company | Truly brought, a company | [measured] [count] | Basis |
|---|---|---|---|---|---|
| As built | 0 | 0 | $362 | $4,431 | [measured] [count] |
| The owner sends each note from their phone | 2 | 0 | $1,533 | $105,395 | [measured] [count] |
| Notes emailed to buyers | 1 | 0 | $1,214 | $110,381 | [measured] [count] |
| Notes emailed, tiers in setup | 2 | 0 | $4,941 | $123,690 | [measured] [count] |
| The same, buyers twice as responsive | 2 | 0 | $4,985 | $234,814 | [measured] [count] |
| The same, a busy owner | 1 | 0 | $1,673 | $68,587 | [measured] [count] |
| Nothing works | **0** | 0 | $137 | $0 | [measured] [count] |

[measured: on the invented companies] The false charges are gone: in the world where nothing works, no month is
charged. The other side is now plain. Where the notes worked, the product was paid for 2 months of 30. [measured] [count]

## How a come-back note could be graded, 2026-12-19

Seven rules, scored without changing the product (`node scripts/trial/grades.mjs`): each trial is graded by the
shipped rule as it runs, and every other rule is worked out afterwards from what each measured call kept. Six
scenarios with notes delivered, two companies, three seeds: 36 six-month trials [measured: on the invented companies] [count].
"Paid" is months charged of 30 where the notes work at the assumed rate (notes emailed, tiers in setup). "False" is [measured] [count]
months charged of 30 in the world where nothing works. [measured] [count]

| Rule | Paid, of 30 | Paid, buyers twice as responsive | False, of 30 | Basis | [measured] [count]
|---|---|---|---|---|
| As shipped: cautious on each call's baseline, and again on the month's total | 2 | 2 | 0 | [measured] [count] |
| Cautious once, on the month's total | 4 | 3 | 1 | [measured] [count] |
| Cautious once, on each call's baseline | 9 | 12 | 7 | [measured] [count] |
| No caution: the plain average with no note | 18 | 23 | 17 | [measured] [count] |
| Against the accounts held back, the plain difference | 22 | 25 | 17 | [measured] [count] |
| Against the accounts held back, at the cautious end | 4 | 8 | 3 | [measured] [count] |
| The same, as a running total over all months so far | 5 | 10 | 3 | [measured] [count] |

What it says:

- **Only the shipped rule charges no false month.** Every rule that pays more also charges in a world where nothing
  the product does changes anything [measured: on the invented companies].
- **The reason is size, not the rule.** A company of about a hundred accounts sends each kind of note to a handful
  a month, and what one account orders in a month swings by more than a note brings. A month's notes cannot be told
  from luck inside that month, whatever the arithmetic [inference].
- **The held-back comparison is the honest one**, because the draw is random and it needs no guess at what would
  have come anyway. At the cautious end, as a running total, it paid 5 to 10 months of 30 where the notes worked [measured] [count]
  and 3 of 30 where nothing did [measured] [count]. Those 3 may be chance in 36 trials or a flaw this round did not find;
  it is not settled.

## What the product does in a month, counted, 2026-12-19

Hagen, 2026-12-19: "A big issue I see when you'r saying nothing was proven was when use just building value and
shipping features for their businesses is used in the valuations. That way we pay every single month" (Hagen, in the
project thread, 2026). Read as: what Hubris builds and does for a business should count toward its month, beside the
sales and savings its moves prove. How that work is given a dollar is his to choose, and no term changes until he
does. This section counts the work first (`node scripts/trial/work.mjs`): the product as it is, the owner sending
the notes, two companies, three seeds, six months each [measured: on the invented companies] [count].

| In a month, on average | Ashgrove | Corvale | Basis |
|---|---|---|---|
| Files read | 13 | 13 | [measured] [count] |
| Invoice lines read | 952 | 278 | [measured] [count] |
| Accounts that ordered, each one watched every week | 86 | 50 | [measured] [count] |
| Supplier bill lines checked against the last price | 121 | 61 | [measured] [count] |
| Bank statement lines read | 223 | 93 | [measured] [count] |
| Things found and worked out that are not a note (a price left behind, a supplier's rise, a slow payer) | 7 | 4 | [measured] [count] |
| Notes written to buyers | 47 | 23 | [measured] [count] |
| Accounts held back as the comparison | 10 | 7 | [measured] [count] |

One worked example of that work as hours, at minutes that are assumed and would be the owner's own to confirm
(`work.mjs` BY_HAND): half a minute a week to look at one account, twenty seconds a bill line, ten minutes for a
thing found, five minutes a note, and ten minutes a week for each of the three lists.

| | Ashgrove | Corvale | Basis |
|---|---|---|---|
| Hours a month the work stands in for | 11.0 hours | 6.9 hours | [inference: assumed minutes] |
| Its lowest and highest month | 9.1 to 14.3 hours | 5.1 to 8.6 hours | [inference: assumed minutes] |
| At $35 an hour | $385 | $242 | [inference: assumed minutes and wage] |

A month's $1,000 is 20 hours at $50 an hour, about 29 hours at $35 and 40 hours at $25 [inference: arithmetic].

What it says:

- **Counted as time saved, today's work is about a quarter to two fifths of a month's $1,000** on companies this [inference]
  size, at $35 an hour. It adds to what the moves prove; it does not carry every month by itself [inference].
- **Most of today's work is reading and writing notes, which nobody did by hand before.** Hours come from taking
  over a task someone in the office does every week: entering orders, matching payments, building the reorder,
  chasing invoices. Those are the parts to build next if the work is to carry a month [inference].
- **A price we set for each thing shipped would charge nearly every month.** It is not a figure on the customer's
  own numbers, so the promise would no longer be the term as written: "After that, you only pay in a month we've
  brought you $1,000 in sales or savings." (the offer, 2026) [sourced: docs/foundation/OFFER.md]

## The offer, promise by promise

| The promise | Today, on the test companies | Basis |
|---|---|---|
| "After that, you only pay in a month we've brought you $1,000 in sales or savings." (the offer, 2026) | **Holds, since round two.** No month was charged without it. Before the fix, 5 of 30 were. | [measured] |
| The months get proven, so the customer sees the worth and Hubricon is paid. | **Not yet.** As built nothing reaches a buyer, so nothing can be brought. With notes delivered, 1 or 2 months of 30 were charged while the moves brought far more than $1,000 in most months. | [measured] [count] |
| An engineer that learns the business from its own records. | **Holds for reading.** Both companies' files were read as they came, and it found the dropped items and the accounts going quiet. It asks for the same lost accounts every month. |
| Works alongside the software they run. | **Partly.** It reads the accounting system's report as exported. It also proposes cancelling that system. Connections are files the owner sends; a live read-only connection is the "after" step in `COMPANY.md`. |
| Builds what their software leaves out, from their own words. | **Partly.** The three lists were ready on day one, from their own invoices. The words an owner says on the demo reach the lists only through a saved demo; nothing new is built from them yet. |
| Set up with a click, nothing to fight with. | **Partly.** Reading the files asked nothing. An owner then meets about 40 calls a month, and setup cannot take the tiers, drive times or buyer addresses three of the finds need. | [measured] [count] |
| For any manufacturer, wholesaler or maker. | **Partly.** The wholesaler got every kind of find. The maker got none on prices. |

## What an owner could not get from an AI tool alone

What the test shows the product has that a file pasted into an assistant does not: a control group drawn by a number
anyone can redo (`lib/agent.js` holdBackDraw), a record of each call written before it goes out, and a charge that
did not fire in a world where nothing worked [measured: round two]. What it does not yet have is the other half: a
way to act (a note that reaches the buyer) and a grade that pays when the act worked. Until both exist the honest
pitch is the reading and the proof, not the win-backs.

## Open, for Hagen

In the order they block the offer:

1. **How a note reaches a buyer.** Email from the business's own address needs its sending domain (`HAGEN.md`); the
   owner sending it from their phone needs no setup and the feed must stop saying "Sent". One of them has to exist.
2. **How a come-back note is graded.** This is a term of the offer and a model change (`CLAUDE.md`, the bench), so it
   is not changed here. Seven rules are scored above; none both pays and stays clean.
3. **How the work Hubris builds counts toward a month** (his words of 2026-12-19, above): the hours it saves on the
   owner's own minutes and hourly cost, a price we set, or not at all. Until he picks, the terms stand.
4. **Whether Hubris proposes cancelling the tools an owner lists.** The direction says no.
5. **Whether a lost account is called again every month.**
6. **Setup fields for supplier tiers and buyer addresses**, or the read-only accounting connection that brings them.

## Next action

- Hagen picks how a note reaches a buyer (the first line above); until then the product says a note is the owner's
  to send, and never that it was sent.
