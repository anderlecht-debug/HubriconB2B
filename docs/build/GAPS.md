# Gaps on the map, and the software that plugs them

Hagen's direction, by voice: "we have a vision of their entire business even parts of their business that they don't see" (Hagen, 2026-12-22).
The map "kind of points towards gaps in their business and then we solve it" (Hagen, 2026-12-22).
"Find the gaps within that itself. And plug them" (Hagen, 2026-12-22).
"if it is a more complex solution, then it will tell them exactly what needs to happen. What it would do, and what it takes to get there." (Hagen, 2026-12-22)

Read this before touching `lib/map_gaps.js`.

## The path

files → importers → the map (`lib/ontology.js`) → gaps (`lib/map_gaps.js`, and what the owner says is missing) → their own Claude builds what closes it
(`docs/build/BUILDER.md`). The gap is where the building starts. The lists in the table below are ready-made and stay as they
are: no new kind is added and none is tuned (`docs/build/NEXT.md`)

Today opens on the gaps, and each is worked where it stands: `docs/build/HANDS.md`. Each gap stands on one thing on the map and links to the others it touches.

| Kind | Read from | The list it offers |
|---|---|---|
| Behind on paying | `lib/flow.js`, past how that customer pays lately, or their due day where too few are paid to say | Who owes you past due |
| Gone quiet | recipe `gone_quiet` | Hasn't ordered lately |
| Stopped buying one item | reading `dropped` | Dropped an item |
| Cost up more than price | recipe `cost_up_price_not` | Cost went up more than price |
| Ordered, never came | `lib/flow.js`, so an order nobody marked in, or one over a year old, is not called late | Ordered and never came |
| Billed twice | `lib/odd.js` | Billed twice |
| Any other line that looks wrong, theirs or a supplier's | `lib/odd.js` | Charged far from their usual price, for a price only |
| A job past its day or not invoiced, a quote with no answer or no order | `lib/flow.js` | None: the job and quote boards are there already |

## The rules

- **A list is offered only when it is proven.** `proven()` works it out on the owner's own files first. One that does not
  show the very thing the gap is about, by name and by the lines it stands on, gets no button. The gap still stands, with what to do.
- **"Build this" opens what we built for it** (`docs/build/BUILD.md`): what it stands on, what it found with the one they pressed followed
  back to their files, and "Turn it on". Nothing is on until they do.
- **One call for one customer.** Behind on paying, gone quiet and dropping an item are one phone call: what they owe speaks first, else the heaviest. A note to one gone quiet says what they have past due.
- **At most 3 of a kind and 12 in all.** A kind that names more than half the customers is how that business runs, not a gap. [inference] [count]
- **Who is behind on paying always shows.** That rule never hides money owed: the few who owe the most show, with how many more there
  are and what they owe. In weeks when hardly any payment is marked, each customer is held to the longest they have ever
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
  reason to call that customer waits too; money they owe never does. It is kept in `setup.handled` and logged as
  `gap_handled` with what was at stake.
- **Days are counted to the real day.** An order a supplier has billed is not said to have never come; one billed in part asks after the rest.
  "You've been billed for it" is said only where a bill names that order, or bills since cover its items past what that
  supplier's other orders account for.
- **What to order is not a gap.** This week's orders have their own folder on Today (`docs/build/DOCUMENTS.md`). An order that never
  came is said once, here, with what to do; the orders say only which items still rest on it.
- **It is not the pitch.** The gaps are where the building starts. No page, script or email sells them as a menu
  (`docs/foundation/COMPANY.md`, "Not the offer").

## When it is bigger than a list

An ask Hubris isn't sure of shows the nearest lists with their own AI beside them, and says there is nothing ready only where nothing is
near. Either way their own AI can build the whole of it (`docs/build/BUILD.md`, "Sure, or it asks"). The eight plans written by hand are gone (2026-12-23): they were the
same for every business, and what a sentence meant can't be told from word rules.

## How true it is

`node scripts/trial/gaps_bench.mjs` runs the invented companies and sets each gap beside what really happened.

| Every gap raised, over both invented companies (2026-12-22) | True | Basis |
|---|---|---|
| Gone quiet: really leaving or buying less | 84% of 101 | [measured: on invented companies, baseline: none, first run] [count] |
| Stopped buying an item: really dropped, or leaving | 91% of 108 | [measured: on invented companies, baseline: none, first run] [count] |
| Cost up, price not: every item it names rose more than its price | 92% of 24 | [measured: on invented companies, baseline: 82% of 33, before a rise had to be one supplier's own] [count] |
| Lists offered that hold their own gap | all | [measured: on invented companies] [count] |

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

On a very big business (120,000 invoice lines) [measured] [count] the lists for bills entered twice and for wrong prices are
too much to work out at once, so those gaps show with no button.
A quantity that looks wrong has no list. Gaps are read from invoices, bills and purchase orders, so hours, machines and
what is in somebody's head are not on the map until the owner enters them.

## Next action

A gap on the map opens in the owner's own Claude as the request to build from, the way a gap they say in Build does.
