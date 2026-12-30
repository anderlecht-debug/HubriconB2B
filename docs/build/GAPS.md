# Gaps on the map, and the software that plugs them

Hagen's direction, by voice: "we have a vision of their entire business even parts of their business that they don't see" (Hagen, 2026-12-22).
The map "kind of points towards gaps in their business and then we solve it" (Hagen, 2026-12-22).
"Find the gaps within that itself. And plug them" (Hagen, 2026-12-22).
"if it is a more complex solution, then it will tell them exactly what needs to happen. What it would do, and what it takes to get there." (Hagen, 2026-12-22)

Read this before touching `lib/map_gaps.js`.

## The path

files → importers → the map (`lib/ontology.js`) → gaps (`lib/map_gaps.js`, and what the owner says is missing) → their own Claude builds what closes it
(`docs/build/BUILDER.md`). The gap is where the building starts, and no ready-made list is offered for one (`docs/build/NEXT.md`).

A new client sees them beside the map as soon as their first file is in (`lib/onboarding.js`). Each has one button, **Build it**, which
hands the gap to their own LLM (`giveClaude` in `lib/built_page.js`). `lib/gaps_now.js` finds the gap again by its id, so a request never carries one.

Today opens on the gaps, and each is worked where it stands: `docs/build/HANDS.md`. Each gap stands on one thing on the map and links to the others it touches.

| Kind | Read from |
|---|---|
| Behind on paying | `lib/flow.js`, past how that customer pays lately, or their due day where too few are paid to say |
| Past due | `lib/past_due.js`: anybody else with an unpaid invoice past its due day, however few of theirs are paid |
| Gone quiet | recipe `gone_quiet` |
| Stopped buying one item | reading `dropped` |
| Cost up more than price | recipe `cost_up_price_not` |
| Ordered, never came | `lib/flow.js`, so an order nobody marked in, or one over a year old, is not called late |
| Billed twice | `lib/odd.js` |
| Any other line that looks wrong, theirs or a supplier's | `lib/odd.js` |
| A job past its day or not invoiced, a quote with no answer or no order | `lib/flow.js` |

## The rules

- **One call for one customer.** Behind on paying, gone quiet and dropping an item are one phone call: what they owe speaks first, else the heaviest. A note to one gone quiet says what they have past due.
- **At most 3 of a kind and 12 in all.** A kind that names more than half the customers is how that business runs, not a gap. [inference] [count]
- **Who is behind on paying always shows.** That rule never hides money owed: the few who owe the most show, with how many more there
  are and what they owe. One only past a due day is weighed with everything else, and one no later than they have been before at a quarter,
  after everything else; gone quiet or an item dropped speaks for them first and says what they owe. Next comes the heaviest of each kind. In weeks when hardly any payment is marked, each customer is held to the longest they have ever
  taken, and the gap says the file may be what is behind.
- **Order is by what is pressing.** A yearly figure counts a quarter beside money that is out today. That weight is a
  judgement, not a measurement, and the card says it. What is left out is counted under the list, with the reason: only so many of a kind are shown, and so many in all.
- **A yearly figure is what was really bought or sold.** A few weeks' burst is never stretched to a year.
- **A line says what the files hold.** What a supplier's rise has cost is what was paid above the old price since the first
  bill at a higher one, never the new price on a year's units. An old price is one a bill had, never an average. A price
  that stood still is said of one item, by name, with that item's own percent and money. What others pay leaves out the
  customer it is set against. An item goes by its whole name where another has the same first words. An estimate says it is one.
- **What the owner decides is kept.** One marked handled is away for 28 days of the calendar [inference], one answered until
  its own day (`docs/build/HANDS.md`), and it
  comes back at once when anything in it has changed since: another late invoice, a further rise, or the same order late again against a new date. Another small
  reason to call that customer waits too. Money they owe waits only where the row handled had named it and it is no later than usual for them. It is kept in `setup.handled` and logged as
  `gap_handled` with what was at stake.
- **Nothing is counted past the last day the files speak for.** How long since they ordered, or since an invoice was sent, is counted to the
  files' last day and says so ("By Dec 24"), because what happened since isn't in them. An invoice's days late are counted the same way: to
  the last day the file that says it is unpaid speaks for (`heldTo` in `lib/past_due.js`), never to today. One that fell due after
  that day may have been paid, and nobody can know, so it is not called late. (From 2026-12-30 for a day they were counted to today: a due
  day is fixed, but whether it was paid is not known.) That day is the files' last day, or where a list of open invoices said it is unpaid, that list's
  own: the day it says it is as of, or its latest invoice or payment, and never before the last day of the sales it came beside. A sales file that
  comes later says nothing of whether those were paid, so they stay counted to the list's day, and the words name it. A blank paid day in
  weeks nobody marked is never called late; an invoice the file itself says is open is. A map cut to an earlier day counts to that day.
  Search, an invoice's page, a list, its download and the owner's Claude say the same day (`dueSaid`, `lateSaid`, `unpaidAt`), and search names the
  list the money was read from (`owedFile`).
- **"Behind on paying you" is said only of one whose oldest has waited longer than they usually take.** One past its due day and inside what
  they always take "is past due", with what is usual for them beside it, and weighs less.
- An order a supplier has billed is not said to have never come; one billed in part asks after the rest.
  "You've been billed for it" is said only where a bill names that order, or bills since cover its items past what that
  supplier's other orders account for.
- **What to order is not a gap, and no screen says it** (2026-12-29). Something running low is a gap, said from their own count. An order
  that never came is said once, here, with what to do.
- **It is not the pitch.** The gaps are where the building starts. No page, script or email sells them as a menu
  (`docs/foundation/COMPANY.md`, "Not the offer").

## How true it is

`node scripts/trial/gaps_bench.mjs` runs the invented companies and sets each gap beside what really happened.

| Every gap raised, over both invented companies (2026-12-22) | True | Basis |
|---|---|---|
| Gone quiet: really leaving or buying less | 84% of 101 | [measured: on invented companies, baseline: none, first run] [count] |
| Stopped buying an item: really dropped, or leaving | 91% of 108 | [measured: on invented companies, baseline: none, first run] [count] |
| Cost up, price not: every item it names rose more than its price | 92% of 24 | [measured: on invented companies, baseline: 82% of 33, before a rise had to be one supplier's own] [count] |

Behind on paying and never came are scored by `flow_bench.mjs`, billed twice and far off by `odd_bench.mjs`. No real
business has been through this yet.

`node scripts/trial/truth_bench.mjs` asks the plainer question of what is said: is every figure and every day true of the
files? It reads the first-day screen with its pictures, Today's gaps and every row of every list an owner can keep, on the
four trades, two invented companies on new seeds, and one set of files with the mistakes a tester once found planted in it
(a price with a part of a cent, a dearer supplier, one supplier under two names, an invoice dated next month). Each figure
is worked out again from the lines, by code that shares nothing with the code that wrote the sentence. A sentence it has
no check for counts as wrong, so a new one needs its own. About 8,000 texts are read, none wrong. [measured: on invented companies] [count]
`truth_bench.test.mjs` holds it there in `npm test`.

## Not covered

Gaps are read from invoices, bills and purchase orders, so hours, machines and
what is in somebody's head are not on the map until the owner enters them.

## Next action

Watch which gap a real owner presses Build it on first, and what their LLM makes of it.
