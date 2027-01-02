# The ontology

Internally, Poneglyph: one of the three systems in `docs/build/SYSTEMS.md` (with Argo and Hermes).

Hagen, 2026-12-19: an ontology layer for Hubris, modelled on Palantir's Ontology, "that is a very important layer".
A map of each business's real things (customers, jobs, orders, suppliers, prices, materials), how they connect, and
the actions possible on them. Hubris maps the owner's own words onto it and combines fixed building blocks (forms,
calculations, schedules, dashboards, connections) to build tools, all in the workspace look (BRAND.md v10). The plan,
for Hagen to read: the Claude Doc "Hubris ontology: the plan".

Palantir describes its Ontology as "an operational layer for the organization": the business as "objects, properties,
and links", with actions written back to the systems underneath [sourced: Palantir docs, Ontology overview, as cited
in docs/build/FDE.md]. Ours is the same idea for a manufacturer, wholesaler or maker, held to the one rule
(`docs/foundation/COMPANY.md`): one map for every business, so a tool is a choice of parts on it and never code for
one customer.

## The goal (set 2026-12-20, due Tuesday 2026-12-22)

Every step on the ontology, the pipeline and the demo is checked against this. Hagen asked for a clear goal: what it
looks like and how much value it must give.

**The north star.** Hagen, 2026-12-20: Palantir's Foundry, "build and manage ontology powered software with a
complete developer platform... That is exactly what we need to build. That is what Hubricon is" (Hagen, 2026). Built
for the businesses that have never heard of Palantir, "because our offer is fundamentally different and a lot
cheaper" (Hagen, 2026). Only the framework is taken: "these things will all be named differently. It's just their
framework" (Hagen, 2026). No Palantir product name (Foundry, Workshop, AIP and the rest) appears where a customer or
a rep sees it.

**The value.** An owner sees their whole business as one map within the first minutes of the demo, from their own
file; says what they want in their own words instead of picking from a menu, and has it built on that map by their
first morning; and every business Hubris reads makes the next one read better. A month is paid only when what was
built brought $1,000, counted on their own files [sourced: data/offer.json, terms.html].

**Done when** (each a number we can rerun; the basis says where it stands today):

| Part | Done when | Today | Basis |
|---|---|---|---|
| The map | Every list the bench judges is at least 85% true | Met: 85% to 100% | [measured: ontology_bench] |
| The map | Every list the bench judges holds at least 75% of what is true | Short on four: prices left behind 55%, who has stopped 63%, which year's sheet 54%, zinc primer 67% | [measured: ontology_bench] |
| The owner's app | The map, every thing of a kind, one thing's page with where each number comes from, the owner's yes or no on a close call, and actions kept with a log | Met, on the trial company | [measured: serve.mjs corvale, 2026-12-20] |
| The pipeline | Real lines read exactly, in each export format the bench writes, messy | Met: 100% | [measured: pipeline_bench] |
| The pipeline | The lists on messy files as good as on clean ones | Met: equal on every list | [measured: pipeline_bench] |
| Every client helps the next | A system the importer has never seen is asked which column is which once, ever, and no value of a file is kept | Met on the bench: 3 of 12 asked, no value kept. The table is in production (applied 2026-12-20); live once the pull request reaches `main` | [measured: layout_bench] [count] |
| The demo | Their own business drawn from their file, with its counts, and never a sample's | Met (screen 4) | [measured: lib/demo.test.mjs] [count] |
| The demo | A rep runs it from the presenter alone: the line to say and the answers to what they say, on every screen | Met (screen 4 has its line and four answers) | [measured: lib/demo.test.mjs] [count] |
| The main promise | One flat monthly fee, no contract (Hagen, 2026-12-21, dropping pay-only-when-proven), so what Hubris maps and builds must be worth far more than the fee: "I actually do want it to be a steal" | The month-proof count it was measured on (3 of 23 counted months truly under $1,000) leaves with the old engine; a measure of what the built things are worth to an owner is still to be set | [measured: PROVING.md, before 2026-12-21] [inference] |

What is taken from Palantir is the structure, not the look or the offer: "exact copy is maybe not the play... We just
use their data structures and their ontology. Because they're the ones that made the contrarian idea... We're not
exactly innovating on the software side. We're innovating on the client serving side." (Hagen, 2026) So the
objects, properties, links and logged actions follow theirs; every screen is in Hubricon's own workspace look.

## The four parts, as Hubricon builds them

Hagen, 2026-12-19, pointed us at a public four-part field guide to building on Palantir Foundry (Emmanuel Oyekanlu,
github.com/manuelbomi, MIT licence; an independent author, not Palantir's own material): data pipelines, the
ontology, Workshop apps, and the FDE playbook. "The data pipelines need to be copied. The ontology needs to be copied.
The workshop apps and the FDE playbook, especially." (Hagen, 2026) Its method, taken as reference and built our own way:

| The guide's part | What it does there | What it is in Hubris |
|---|---|---|
| Data pipelines | Clean each source on its own, join to a master list of customers, union into one governed dataset | The importers (`lib/importer.js`, `lib/bill_import.js`, `lib/stock.js`, and the gap thread's `lib/entered_import.js`) clean each file; `lib/resolve.js` joins what is one thing (a bill line to its item by its words and sizes; a second name, a second code or a slip offered to the owner); `lib/model.js` makes one set of tables; the owner's joins (`setup.aliases`) are applied before it. Measured below, "The pipeline, measured" |
| Ontology | Find the noun, not the table; a key at the right grain; a title a person would say out loud; actions added once real use shows them | `THINGS`, `LINKS` and `ACTIONS` in `lib/ontology.js`: the shared nouns of a business that makes or moves goods, and each business's own beside them, each keyed at its grain and titled the way the owner says it |
| Workshop apps | An operational screen assembled from widgets (a table, a shared filter, a summary chart, a risk chart, a details panel with action buttons) on one set of objects, no custom code | A tool: a short spec of blocks on the ontology (`lib/tool.js`, `lib/tool_page.js`), one shared set driving the table and charts so they never disagree, a details panel whose buttons are the ontology's actions |
| The FDE playbook | Integrate, model, operationalize, govern the actions (who, guardrails, an audit trail), extend with AI; a discovery checklist for the first week | Hubris works in that order for each owner: read their files, map them, build the screen they act from, take actions only through checked ones with a log, and only then let the AI builder compose tools on the same map. The first-week questions join the demo's discovery questions |

## What is built (`lib/ontology.js`)

| Part | What it is |
|---|---|
| `THINGS` | Eighteen kinds of thing [count]. Eleven come from files: customer, item, price, order, order line, return, payment, supplier bill, stock and purchase order stand on the tables of `lib/model.js` (so their properties are the same fields, with type, unit and meaning); supplier is worked out from the bills, purchase orders and stock count. Seven are filled by what is entered in Hubris: agreed price, quote, quote line, job and material, the ones makers need and no file the product reads carries yet; and answer (what a customer said when asked) and correction (a bill or an invoice to put right), both kept from Today (`docs/build/HANDS.md`) |
| `LINKS` | Thirty links [count], each with the words it reads in both ways ("places" and "placed by"), how many on each side, and what is matched. An item named by its name on a form reaches the item by its code. A price paid is linked to the agreed price for the same customer and item |
| `ACTIONS` | Twenty actions [count], each on one kind of thing (or any): keep a watch, set what the files cannot say (an edit), add a note, draft a note, draft a price change, draft an order, set an agreed price, log a quote, mark a quote won or lost or put it back to open, log a job, finish a job or put it back to open, keep what a customer said, keep a supplier's bill or an invoice of their own that is wrong, mark that put right, set the price an item sells at, say what became of an order, add a material. Each writes inside Hubricon only or makes a draft. None sends, charges or changes the owner's books; a draft goes only with the owner's tap in the app, as every draft does (FDE.md) |
| `INTERFACES` | Three shapes several kinds share, as Palantir's interfaces are (`docs/build/SYSTEMS.md`): party (customer, supplier), line (order line, supplier bill, purchase order), deal (agreed price, quote, job). Each kind maps the interface's properties to its own; `asInterface` reads a thing through one, and the connector's `objects` lists every party or every line at once |
| `ontologyOf(inputs, asOf)` | One business's map: `kinds` and `links` (the shared and its own), `things(kind)`, `get(kind, key)`, `linked(thing, link)` (either way), `walk(start, path)`, `dayOf(kind)` (the day its dates are counted from) and `describe()`, which gives each kind's count and state (live, waiting for a file, ready to fill, entered) and how many pairs each link matches |
| `checkAction` and `applyAction` | An action checked against the map (who may take it, its guardrail on the thing, its target, every input's type, and every name matched to one of the owner's own), then what it writes: a new thing entered, a property set, or a draft or watch handed to the part that keeps it (`lib/mcp/drafts.js`, `lib/own.js`), with a log line of who did what to which thing on what day. Pure: the caller keeps it |
| Edits | `setup.edits`: what the owner sets on a thing that comes from a file, laid over the file's value, the way Palantir keeps an object's edits beside its backing data. Only what the files cannot know, or a customer list alone says, may be set (`EDITABLE`: a customer's kind and terms, an item's units and supplier, a supplier's lead days), at most 2,000 [count] [sourced: lib/ontology.js MAX_EDITS]; the last edit of each wins. What was logged in Hubris has no file under it, so the one thing of it that moves after (`LOGGED`: the day a job is due) is changed where it is kept, as a thing of the business's own is |
| The business's own kinds | `setup.kinds`: the kinds of thing one business has and others don't (a machine, a mold, a work center, a truck route), defined for it the way a builder adds an object type to Palantir's Ontology. `checkKind` checks a spec: a name, what it means in the owner's words, typed properties (text, number, date, yes/no, with a unit and choices), the text property that names each one, and links made by a property whose value names a customer, a supplier, an item or another of its own kinds. At most 40 kinds of 40 properties [count] [sourced: lib/ontology.js MAX_OWN_KINDS]. `defineKind` adds one to the setup or changes it in place, and nothing about it is code. `ontologyOf` puts them beside the shared kinds, filled from `setup.entered`, so `things`, `get`, `linked` (both ways), `walk`, `describe`, search, a tool (`checkTool` with `mapShape(setup)`) and the owner's map and pages reach them as they reach a customer. The owner enters one from its kind's page (`checkEntry`: its key free, its values typed, a linked name one of the business's own) and changes everything on one at once, its name too, which goes along to what names it and is noted on it; one taken out waits whole in `setup.taken_out` and can be put back, each logged with who and when. Or the owner fills it from the sheet they already keep, on the same page (`lib/own_sheet.js`): Excel, CSV, JSON or XML; the sheet of a workbook that names the most of the kind, the others named; a column taken only where its heading says the same words, any other left for the owner to say; what would be added, changed, left empty and left out read in full before anything is kept, a line with only a name or that reads like a total waiting for a tick of its own; and the last sheet of a kind taken back out whole, except what was changed by hand since. A yes keeps only what the owner saw. Only a person who sees everything can (`docs/build/ACCESS.md`). A business keeps at most 5,000 things of its own kinds in all [count] [sourced: lib/ontology.js MAX_OWN_THINGS]. The owner sets a kind up themselves on the map (`lib/own_kind.js`, "Add a kind of your own"): from a blank form, or from a sheet they keep, whose headings become the form with what goes in each worked out from its values by the reader that will fill it (a day, a number and what it is counted in, yes or no, a short list, or a customer, supplier, item or kind already on the map). They check it, and the same sheet is then looked at to fill it. They change one the same way: a new name takes what was entered along with it, one taken off keeps its values out of sight and asks first (added again under the same name, they are back), the property that names each one and a type already filled in changes only where every value reads as the new one, and a change that would stop a list the owner keeps, or have it show something else, is refused with that list's name. A kind taken off the map waits in `setup.kinds_off` with all it held and can be put back; a new kind of the same name never writes over it. What the reader is not sure of (a day that reads either way, a word among days, lines that share a name) it says on the form. A property's order is kept in the spec (`order`), since the database keeps names in an order of its own. A spec that no longer checks is left off the map rather than breaking it. Nothing is added to the shared kinds: another business's map never sees them |
| Purchase orders made in Hubris | `setup.paperwork`: laid beside the purchase order file each time the business is read (`withMade`, `lib/made_orders.js`), so an item's `on_order` counts them and `order_qty` (how many to order now, 0 when it is not running low) goes down with them. How long one counts is in `docs/build/DOCUMENTS.md`, "For a whole list" |
| The crosswalk | `setup.aliases`: other spellings of a customer, supplier or item ("Anns Diner LLC" for "Ann's Diner"), so a name on a form, a bank line or a second system reaches the one thing the files use |

What the owner enters is read from `setup.entered`, one list a kind, beside the house rules and the gaps, at most 500 of each, and 5,000 quote lines (ten for each of 500 quotes) [count] [sourced: lib/ontology.js maxEntered];
a table of its own needs a migration, which is Hagen's yes.

The whole map of Henderson's 7,195 made-up invoice lines takes about 120 ms [count] [measured: one cloud container].
`lib/ontology.test.mjs` holds it under two seconds.

## What an order is (`lib/orders.js`)

### What a line is (`lib/line_kinds.js`, `lib/line_names.js`)

No name says by itself whether somebody sells it: "Delivery" is a fee at one shop and the whole business at the next. So
Hubris reads each name first, from what the files show of it, uses that reading, and asks the owner once about the ones it can't be
sure of. "What are these on your invoices?" is one short list, the most money first: the name, how many invoices it is on, what
it comes to, and four choices with our reading chosen (something we sell, a fee or freight, money off, a deposit). One press
keeps them all. The answer is kept in `setup.line_names`, decides everywhere, and is changed on the item's own page. An item is asked
about by itself, with its own invoices and money: "Belt 3/4 x 20" and "Belt 1/2 x 20" are two. It is kept by its code, or by its
words where it has none, and holds when a newer file gives it the other. Only a fee or a deposit is one name whatever number stands in
it ("Deposit on order 48113").
Later only a name nobody has answered is asked about.

- **It holds nothing back.** Setup doesn't wait for it. Until there is an answer, a figure or a day that rests on a name in doubt
  says so where it shows, on the customer's page, search, lists, Today, downloads and the connector: "“Bank wire” is read as
  something you sell, so an invoice for it alone counts as an order." There is one note to a screen, and only where the reading changes a
  figure on it, so never on past due. Whoever may answer gets the way to. Every row of Today about a customer carries the note their page
  does (`restsOnThem`), and words written for a customer leave out the day, how often they order and the item till then (`daysWait`,
  `lib/gap_work.js`). Their own Claude is held to the same (`lib/mcp/drafts.js`).
- **Only what matters is asked, whatever the quantity:** a name whose other reading would change a customer's last order, how many
  orders they have, what came back or the best sellers, and that isn't plainly goods. Milk crates billed by the dozen and credited later
  are asked about the way a deposit billed once is. Billed alone and later credited is the strongest sign.
- **What is plainly goods is not asked:** an item on a supplier's bill or a stock count, one regularly bought by itself, or a big seller with a size
  in its name, bought often or by the number (`ITSELF`, `STAPLE`, `BY_COUNT` in `lib/line_kinds.js`). A steady price and several customers prove nothing, for a fee has both. What is plainly a fee by its name (freight, a storage fee, a drop ship fee) isn't either, unless it is a
  real share of what they sell. At most 5 at once (`MOST_ASKED`), the rest after those, and every one of them carries its note till then [sourced: lib/line_names.js] [count].
  The note stands only by what rests on that name: how often a customer orders, that item when they stopped buying it, an invoice it is on. Never by money owed or one wrong line.
- **Work and what is made up are sold, whoever bills for them:** no supplier bills a shop for its own hours, so "Shop labor hr" is sold by its unit (`BY_HOUR`), and a small line that goes in
  numbers at prices that move ("Hydraulic hose made up") is read as sold and asked about (`MEASURED`). Until 2027-01-01 both were read as fees, and left out of orders, averages and last sold.
- **Only the owner or a manager answers,** for it changes every figure.

Each line of an invoice is one thing, decided once for the whole file and read by everything else:

| The line | What it is | How it is told |
|---|---|---|
| Bought | An item or work they sell | An amount above zero, on something that is no charge |
| Sent back | Goods returned | A quantity below zero, of something they sell, bill or count. Anything else is money off, whatever the quantity |
| Money off | A discount, a coupon, a credit for no goods. Never "returned" | Money below zero with the quantity above zero, or a name that is no item of theirs |
| A charge | Freight, a fee, a late fee, a finance charge, tax | Named as one, or small, always one of it and unlike their goods |
| A deposit | Money down, and the same money used later | Named as one, or billed once and taken off a later bill of goods. Neither end is an order or a return |
| Nothing | A free sample, a voided line | No amount |

A shop that sells freight, labor or deliveries bills for them again and again, so there they are bought: a charge counts as
something they sell where it is a real share of their sales, is on most of their bills, or stands alone on many of its own
(`SOLD`), or where it is on the stock count. A late fee, a finance charge, a restocking fee, a surcharge and tax never are. A customer who
only ever buys the delivery has ordered it.

An order is an invoice with something bought on it. A return, a credit and a bill of charges alone are things of their own,
linked to their customer and never an order. Everything that counts orders, says the last one's day, a
usual gap, who went quiet, who ordered once, an average order, a new customer, who buys an item or at what price reads orders only. Every sum of
money sold takes in the charges and takes off the returns and the money off, on the day each was written, so a month comes to
the same by month, by item and by customer. Where that makes a figure look odd beside the orders, the row says so:
"after $52 returned" or "after $20 credited" [count]. Best sellers, slowest sellers and items not sold leave charges out. One file decides it, so no list decides it for itself.

| The hard case | What it is, and why |
|---|---|
| Bought and returned on one invoice | One order, on the day something was bought. It comes to what the invoice does, and `returned_usd` says how much came back |
| An invoice that comes to zero or less, with something bought on it | An order: they did order that day |
| Billed again under another number | Two orders. No file says one invoice stands in for the other. Sent again under its own number, it is one |
| A credit with no invoice number | A credit on its own day, never taken off an order nothing ties it to |
| A credit or a charge written later on an invoice's own number | Its own paper, on the day it was written. The order keeps its day and its amount |
| A discount on an invoice | Comes off that invoice and is no return. Alone, it is a credit |
| A bill with only freight or a fee on it | A bill they owe, and no order: nobody bought anything that day |
| A restocking fee on a credit | Part of the credit |
| A quantity of zero | At no charge, a free sample or voided: neither bought nor returned. With an amount above zero, it is bought |

"Who bought" lists hold buyers only: a customer whose only paper in those days is a return is not on them. `scripts/fixtures/returns.mjs`
puts returns in the invented companies every bench runs on, `lib/charges_company.mjs` makes six shops, whose main line is goods, freight, repairs, labor, delivery or goods on terms, with fees, finance charges,
money off by the unit, deposits and credits bigger than what is owed, and `lib/orders.test.mjs` sets every
line, count and day of them beside its own mark. The way QuickBooks sends credit memos (`lib/qbo.js`, lines below zero) is
checked there with a stand-in file, never a real account.

### How often somebody orders (`lib/rhythm.js`)

One reading, worked out in `rhythmsOf` and used by every screen, search, the lists and the connector. Until 2026-12-30 there were
three: the customers table took the middle of every gap there is, the tree the last 12, the customer's page and search the last 8. So
one customer was "Slipping" on one screen and "On time" on the next, and anybody who once had a long gap "Came back" for good.

- **The usual** is the middle of the last 8 gaps between days they ordered on, in whole days. Two invoices on one day are one day. Under
  4 such days it is not said at all.
- **No steady pace.** "About every N days" is said only of gaps that are steady: of the last 12, with the 1 in 6 farthest from the
  middle left out, the rest spread no more than 0.4 on a log scale, or the last 8 alone no more than 0.25 (`steady`, `STEADY`). A customer whose gaps were 37, 77, 1, 10, 10, 22, 7, 26, 26
  and 4 days has a middle gap of 10 and no habit. Of them every screen says the longest they had gone before and how long it is now, no
  next order is called due, and they are "No steady pace", never "On time". The same goes for an item they stopped buying (`itemHabit`).
- **Gone quiet:** over a week past the usual (of one with no steady pace, past the longest they had gone before), and longer than all but 1 in 20 of their own gaps run. **Stopped ordering:** quiet for three times the
  usual, 60 days or more, and longer than ever before. **Came back:** ordering again after a real break (2.5 times the usual, 30 days or more, and
  as rare for them) that ended in the last 60 days. Anybody else with a usual is **On time**.
- Ordering less is no state of its own: on the invented companies it was true of 13% of those it named. [measured] [count]
- A silence is counted to the files' last day, never to today: an order placed since isn't in them.

`node scripts/trial/rhythm_bench.mjs` (about 30 seconds) sets it beside what each invented customer truly is, on 60 mornings of ten
companies [measured: rhythm_bench, 2026-12-30] [count]:

| | Now | The table before |
|---|---|---|
| "Gone quiet" or "Stopped ordering", and true | 91.8% of 546 | 87.1% of 596 |
| Those truly leaving that it names | 70.6% | 73.1% |
| Loyal customers it wrongly names | 1.2% | 2.0% |
| "Came back", and true | 89.3% of 196 | 27.1% of 236 |

How long a memory is close. For customers who never change their pace every gap is nearest their true one (off by 4.5%, the last 12
6.5%, the last 8 7.8%); where half of them change it once in a year, the last 8 is (12.1%, 12.7% and 17.0%). That half is an
assumption, so the last 8 was kept as the one a change harms least. [measured: rhythm_bench] [count]

Where the line between steady and not goes was measured on the same bench, on customers with the same paces: those who keep them, who miss
one now and then (one gap in nine five times as long), who slow at the end (two in ten three times as long), who order on any day at
all, and who order a few times for one job and then rest. All but the first are made up for it, not taken from any business. "About every
N days" is said of [measured: rhythm_bench, 2026-12-30] [count]:

| Gaps may spread | Keeps a pace | Misses one | Slows at the end | Orders on any day | A few for a job, then none |
|---|---|---|---|---|---|
| 0.30 | 93.3% | 85.0% | 67.6% | 1.1% | 2.5% |
| **0.40** | 98.6% | 96.4% | 86.7% | 3.2% | 5.0% |
| 0.50 | 99.7% | 99.3% | 97.1% | 8.2% | 9.6% |

`scripts/trial/agree.mjs` reads the usual and the state back off every screen, and `lib/agree.test.mjs` fails where two differ.

### What is owed (`lib/owed.js`, `lib/past_due.js`)

What a customer owes is one sum: every invoice still open, bills of charges alone among them, less the credits they have not
used. Past due is what is left on the ones past their due day, less those same credits, the oldest due first (`past_due_usd`), so it is
never more than what they owe. Both past due and a wait are counted to the last day the files speak for, never to today (`docs/build/GAPS.md`, "The rules"). An invoice the credits cover is no days past due, and a customer whose credits cover all of
it is never chased. A credit has no due day. Where the credits come to more than the bills, their page and search say "You owe them" and
the amount, and "who owes us money" adds up only customers who owe and names the others apart. The page, search, the statement, the past due lists, Today, the downloads
and the connector all read it from there, and `node scripts/trial/agree.mjs` reads it back off each of them.

## Tools (`lib/tool.js`, `lib/tool_page.js`)

A tool is a short spec, never code: `{ name, words, of, where, filters, blocks }`. It names one kind of thing, and that
one set drives the whole screen, as the guide's "object set variable" does, so the figures, charts and table never
disagree. The blocks: calculation (a new property, which can walk links: a job's materials cost from what its item is
made of, each at the bill's cost or as entered), figures, pie, bar (by a number, a date by week or month, or a word,
stacked by a second property), pivot (below), table, details (one thing's properties and buttons for its actions, a button greyed out
with the guardrail's words when the guardrail refuses), schedule, board and calendar (below), check (on Today when the set's count passes a line),
form (one of the ontology's actions) and connection (where the set comes from). `checkTool` refuses anything the map
does not have, in words a builder can act on; `runTool` works it out on one business with the filter rail's choices
and the chosen thing; `toolScreen` draws it as the guide's Workshop screens are laid out, figures and charts across
the top, the table with the details panel beside it, the filters down the right, in the workspace colours. Who has each
row of a kept list is drawn on the same screen (`docs/build/WORK.md`).

A **pivot** is the monthly spreadsheet an owner builds by hand: the set in a grid, down by one or two properties, across
by one more (a date by week, month, quarter or year) or by up to four measures [count] [sourced: lib/tool.js]. Three
rules keep it true: every total, an average's too, is worked out from the things themselves and never from the cells;
what is past the limit, or has no value, keeps its own row or column ("Earlier", "No value", or how many more), so the grid adds
up to the set; and the period the files end in says "so far", so half a month never reads as a fall. A name the filter
rail also filters by narrows the whole screen when it is chosen.

A **table can be filled in** (`fill`): a box in each row for what no file says, a customer's kind and terms, an item's supplier
and product line, a supplier's lead days (`lib/ontology.js` SHEETS). It is the sheet of "Many edits at once" below on the
tool's own set, saved the same way: all together or not at all, by the roles that may edit, with "Put them back". So a tool
can ask for what it is missing: the customers with no kind, biggest first, and each one leaves the list once it is filled in.
The boxes stand right after the name, and a tool has one such table. What was typed on another screen, or on a row that
has since left the list, is named beside Save and can be dropped by itself, so it never holds the rest back.

A **board and a calendar** are where work is moved by hand (`lib/move.js`, `lib/board_page.js`, `assets/board.js`). A
`board` has a column for each value of a word or a yes/no: the list the owner set up for a kind of their own (a machine's
state), in their order and with the empty ones shown, or a job's or a quote's status. A `calendar` is a month or a week by
any date, with what has no day yet beside it. A card shows at most four properties [count] [sourced: lib/tool.js MAX_ON_CARD].
Five rules:

- **A move is an action, never a write of its own.** A job moved to Done is `finish_job` with that day, a quote moved to
  Won is `mark_quote`, one moved back is `reopen_job` or `reopen_quote`, and anything else is `edit`. So the same roles and guardrails
  hold as on the thing's page, the change shows there, and the log's `action_taken` line carries what it was and what it became.
- **What a file says is not moved.** The file would say it again tomorrow. The board is drawn, and says why nothing on it
  moves; a role that may not move it reads who can. What the owner may set over a file (a customer's kind, an item's product line)
  moves like any other, and putting it back takes the owner's value off again, so the file's shows and is never copied down as theirs.
- **Nothing needs a drag.** Every card that moves has a Move button: by keyboard or a tap it opens a list of where the
  card may go, or a day to choose. On a phone the columns are swiped and a month is the days that hold something.
- **Two people never undo each other.** A move carries what the page showed, and one somebody else has moved since is
  refused in words and drawn again as it is. An open board asks once a minute whether anything was saved (`?stamp=1`) and draws
  itself again only then. The last move has "Put it back", which leaves a job or a quote with just the days and the order it had.
- **Today and Hubris are right at the next look.** Coming to either, from another screen or back to the window, asks one small question
  (`?stamp=1`): only where somebody saved something since is it asked for again and drawn where it stands. Nothing asks while nobody moves (`lookAgain`, `assets/owner-app.js`).
- **A slow or lost connection loses nothing.** A card is on its new place at once and saved in the order the moves were made; one
  that is refused, or that never got through, goes back where it was and says so. The page is never drawn again under a card being
  held, an open box or a form half typed: it waits.

A job still open past its due day says Late on its card, over its column and in the calendar's heading, which leads to the first
one. On a list the owner keeps, each card still to do says who has it, and opens the form that gives it to someone
(`docs/build/WORK.md`).

A kind's page has these without asking (`lib/board_views.js`): a kind of the business's own has a board for each short list and
yes/no it keeps and a calendar for each day; jobs have a board by status and a calendar of what is due; quotes have a board
with what each column comes to. "Turn it on" makes one a list in Hubris, and Today then shows what is on it, less a job that is done
or a quote that is decided.

An owner can also ask for one in their own words. Asking for their machines on a board by stage, or their permits on a
calendar, is answered with the very view that kind's page offers (`viewAsked`), and once it is kept the page says so. It is offered only
where every word is the kind, the property or a way of saying show me: only the late permits on a calendar asks for more than the
view shows, and a kind with two days needs one of them named, so what is not plain goes to the rest of the ear as before.

What a calculation can say, so a builder never needs code (each was needed by one of the 17 gaps below): [measured] [count]

- the files' last day itself, which `lib/last_day.js` works out for all of `lib/`: the latest day on the lines, except that
  one dated after tomorrow does not move it. Such an invoice stays a sale and stays owed, is never late, and is left out
  of the last four weeks, the last year and every trend until its day comes. The owner is told of it while they get started
- a day counted from the files' last day, or from today for what the business enters by hand (`dayOf(kind)`), in any
  condition: "90 days ago", "today", "in 14 days", [measured] [count]
  or a day of the calendar that moves on with it, "start of this month", "end of next week";
- a total over linked things that pass a condition: `sum`, `count`, `avg`, `max`, `min`, `first` over a path, with
  `where` (a customer's orders of the last 90 days; the lines of one item); [measured] [count]
- a condition that names the starting thing's own value, `{ outer: property }` (the prices others paid on the last day
  this customer paid);
- `days_since` a date, and `rank` (each customer numbered by spend, 1 the most). [measured] [count]

A tool holds at most 16 blocks in 8,192 characters [count] [sourced: lib/tool.js MAX_BLOCKS, MAX_BYTES]; the margin
recipe below needs 14 blocks [count]. [measured]

The chart colours run in a fixed order: the workspace's blue, rose, lime, orange, violet, teal. The dataviz
validator passes every adjacent pair for colour blindness; lime has low contrast on white [measured: scripts/validate_palette.js of the dataviz skill], so every chart carries a legend
with its numbers and every bar and slice says its number on hover.

An item is now anything sold or bought: a material that only appears on supplier bills is an item with its last cost,
so a bill of materials can reach it.

## The business as it runs (`lib/money_map.js`)

Hagen, 2026-12-30: the map was "super underwhelming for its price point". It drew kinds of things and how many. What large
companies pay for is a map of the things themselves: which supplier, which item, which customer, what runs between them,
what broke, and all that it touches. So Poneglyph now opens on that.

- **Lanes of names.** Suppliers, items, customers, and a kind only this shop has beside what it is joined to (what their
  software keeps too), four lanes at most. A lane has room for eight names: those with something wrong first, then those the
  most money goes through. The rest are one box, so no dollar is left off. Beside suppliers, items and customers, a kind of
  their own has a lane only from five things up or where something in it is wrong, and never where it says the names beside
  it over again. A kind is counted there as its own list counts it.
- **A line is as thick as the money along it** in the 365 days to the last invoice, less what came back. Freight and fees are no goods.
  One scale holds between two names. What runs to the box of the rest is many lines in one, so it is thin and off the scale.
- **At rest it is quiet:** what is wrong, the four biggest between two lanes, and the biggest of each name. A name pointed at or
  pressed shows every line it has.
- **Red is a line of a list they keep by hand** (`docs/build/GAPS.md`), and nothing else: past the day its own sheet promises, under its
  own minimum, or finished and never invoiced. It says which in a few words, and the line runs red to who waits for it. No customer,
  item or supplier is ever red.
- **Pointed at, a name lights what its own goods run along,** walked name by name to both ends (`on`), never through the box
  of the rest. **Pressed,** what is wrong with it comes first with its one Build it, then what rests on it: the items bought
  only from that supplier and how many customers buy them, and who takes the most of an item.
- **What's missing stands beside it,** as tall as the drawing, and scrolls in its own box. What they said comes first. Pointing at a gap lights whoever it is about (`assets/money-map.js`).
- **A shop with one sheet has a map too.** The sheet's own columns are read: who each line is for before it, where it stands
  after it. All 20 invented job boards of `scripts/trial/pile/boards.mjs` draw [measured, 2026-12-30].
- **A role's hidden figures stay hidden.** With no prices a line is as thick as how often it was sold, and no dollar is said.

`lib/money_map.test.mjs` holds each line, bar and sentence to the raw lines of two invented files, not to the map's own links. It is worked out in
0.18 seconds on 131,000 invoice lines [measured, on Hagen's Mac]. With nothing joined by name, the drawing of the kinds stands alone.

## The kinds, drawn (`lib/ontology_page.js`)

The drawing of the kinds (Hagen, 2026-12-29: "look for what ontology looks like") fills the window. Down the side, every kind with its
count, and every file. In the middle, a box for each kind that holds something and a straight line for each link in use, an arrow on it. The
eleven kinds most businesses have keep fixed places (`SPOT`): money and orders across the top, customers, prices, items and stock in the
middle, buying under them. The business's own kinds stand in the rows below, near what they are joined to. `lineOf` takes the way round that passes over
the fewest boxes, and each arrow stands where it covers nothing and no other line runs through it (`lib/ontology_page.test.mjs` measures it). Pointing at a
box, or at a piece of software, lights what it is joined to (`lightMap` in `assets/owner-app.js`). Pressing one keeps it
lit, quiets the rest and opens a panel on the right (`picked`): the file it came from, the gaps about it, its fields, its links in words and
a few of its things by name. A box with gaps about it carries a small mark with how many. Three buttons zoom in, out and back. What the owner's software keeps is on the
map too, with its counts and links (`lib/built/on_map.js`, `lib/with_built.js`), as far as that person's role allows.

### The three ways to look

Poneglyph is the first two steps of the path on one screen each, and the top bar goes between them (`places` in `lib/owner_page.js`):

- **Files** (`#business?files=1`, `lib/files_page.js`): every file that is in, with a line from it to each kind of thing it fills
  (`fileMap` in `lib/build_map.js`). Under the drawing, the first hundred lines of the file that is open, each column saying which kind it
  goes to. A bank statement fills no kind, so it stands there with no line. Somebody who may not see the files sees no lines of them.
- **Map** (`#business`): the drawing above.
- **List** (`#business?list=1`): the first kind as a table. Any kind's table sorts by the column pressed (`sort` and `down` in its address),
  over every row and not only those shown.

Beside the map by name, or under the kinds where they stand alone: **What's missing**, every gap with Build it, in setup and after it (`missingCard` in
`lib/onboarding_page.js`; Build shows the same card first). Then **Built on it**, every list and piece of software with the kinds it stands on, and **Not on your map
yet**, the kinds with nothing in them and whether a file or a form fills them. Below those, what waits for the owner's word,
then what is worth a look. One kind's own page has its properties (the one that names it marked), its actions and its
links.

## One thing's page, search and where it comes from

- **One thing's page** (`objectScreen`): a customer, an order, a supplier, a job, each on its own page, as the object
  view in the guide. Its properties, its action buttons (a guardrail that refuses greys the button and says why), and
  a table for every linked kind, newest first.
- **Search** (`lib/ontology_search.js`): one box across everything on the map, by letters and by meaning (below). Words that name a kind narrow to it; an
  item found also brings the suppliers it is bought from and the customers who pay for it, each saying why it came up.
  A code typed whole is read whole: "WRS-34-20" brings what carries that code, never what holds a 34 and a 20 somewhere.
- **Where it comes from** (`ont.source`): every thing reads back the lines of the owner's own file it rests on (line
  number, date, who, what, quantity, price, amount), and a thing the owner entered says so with its day. On a thing's
  page this is the "Where this comes from" card, newest line first, so any number on the page can be checked against
  the owner's own file. A column that reads the same on every line is left out.

## Search by meaning (`lib/trade_words.js`, `lib/trade_book.js`)

An owner types "bolts"; the invoice says "Hex cap screws". After the things whose letters match, the box
shows the ones meant by another word, each saying why (fits “bolts”). Three things join the two, with no outside
service, no cost and no wait (3 to 14 ms on Henderson's map [measured: one cloud container]):

- **The trade's words**: a book of 264 groups of words for one thing and 128 wider words with what each covers [measured] [count].
  General trade words, written by hand; nothing in it comes from a customer's file.
- **How it is written**: a plural, a unit ("gal" for gallon, "half inch"), one word or two ("dry wall"), and the name
  a supplier's bill gives an item.
- **A slip**: one letter out in a word of five or more, two in eight or more, read only when nothing in the business
  or the book is spelled the way it was typed, and said as such (spelled close to “hydrolic”).

Every part of what was typed must be met ("half inch bolts" is only those), and a word found nowhere finds nothing.
What a thing is comes before what it comes in ("buckets": the steel pail, then the primer in a pail). Palantir's
version turns each text into numbers with a language model and takes the nearest ones [sourced:
palantir.com/docs/foundry/ontology/using-palantir-provided-models-to-create-a-semantic-search-workflow, read
2026-12-21]. That needs another vendor, and taking the nearest always finds something, even when the business has
nothing like it [inference].

Measured by `node scripts/trial/search_bench.mjs` (a few seconds): run it after a change to the book or the search.

| Searches | Letters only, before | First run with the book | Now | Basis |
|---|---|---|---|---|
| 130 written blind, by an agent that saw the item lists and never the book | 16 | 78 | 121 | [measured] [count] |
| 20 written blind for things the business does not sell: nothing found | 20 | 20 | 20 | [measured] [count] |
| 178 written beside the book, by its author | 29 | not kept | 176 | [measured] [count] |
| 25 written by the same author for things not sold: nothing found | 24 | not kept | 23 | [measured] [count] |

**78 of 130 is the fair score** [measured] [count]: the words those searches missed were then added, so the last column
says only that they are in. About four searches in ten by a new owner will use a word the book does not have [inference]. Next: when the box
finds nothing, Hubris reads the words once with the AI, inside the business's monthly limit, and the word is kept.

## Asking a question (`lib/ask.js`, `lib/ask_page.js`)

A plain question in the search box ("what does Calloway owe", "how much did we sell in October", "who buys gloves",
"invoice 43517") gets its answer above what the search finds: the figures, how the question was read, the file it came
from, the lines behind it with each name opening its page, and, where the answer is a list worth keeping, one tap that
keeps it in Hubris. No AI service is called. The request to keep one carries the question alone; the list is worked out
again on the server.

- **Reading.** Trade words become a few ideas (sell, owe, late, price), periods become dates, and names are matched to
  the owner's own customers, suppliers and items. Lists the gap box already knows go through the gap box's reader
  (`proposeForGaps`), so both say the same thing.
- **Every word has to be used.** A word it can't place, a name nobody has, or two questions in one gets no figure: it
  says which word stopped it and offers two or three questions it can answer. A question that needs a file not sent yet
  names the file. A name several customers share is said to be several, and each is shown.
- **"This month" is by today's date; "the last 90 days" counts back from the last day in the files**, and the answer
  prints the dates it used.
- **A list their software keeps is read from the software** (`lib/built/live_lists.js`). Where a piece that is on keeps one of their lists, the
  question, its count and the questions offered read the software's own lines, as that person may see them, by the same words, and the answer
  opens the software. Somebody who can't open it, and two lists one piece took in, get no figure: it says where the list is kept now.
- **Every other piece of their software, and their own AI, read it there too** (`lib/built/now_on.js`): a board that reads the crew list shows what the
  crew planner says now, not what the sheet said. Somebody who can't open the keeper sees the sheet's lines, and is told so. The AI can't change a
  list another piece keeps.
- **Roles.** It reads the map already cut to the person's role (`docs/build/ACCESS.md`), so a figure they may not see is
  not in the answer, its order, or the questions offered. Keeping one is the owner's.

Measured by `node scripts/trial/ask_bench.mjs` (15 to 70 seconds, by how busy the machine is), on one invented wholesaler,
each answer set beside the raw invoice and bill lines:

| Questions | Asked | First run: right, wrong, unanswered | Now: right, wrong | Basis |
|---|---|---|---|---|
| In view while it was built | 56 | not kept | 56, 0 | [measured] [count] |
| Written once it was done | 54 | 46, 0, 8 | 54, 0 | [measured] [count] |
| Written after mending for those | 46 | 42, 3, 1 | 46, 0 | [measured] [count] |
| Written after mending again | 50 | 44, 3, 3 | 50, 0 | [measured] [count] |
| Its files can't answer | 40 | 39 rightly refused, 1 wrong | 40 refused, 0 | [measured] [count] |

**The first run is the fair score**: 132 of 150 right and 6 wrong [measured] [count]. The last column says only that
those questions are now handled. The same author wrote the reader and the questions, on one company, and the first
print read 123 right and 15 wrong [measured] [count]: nine of those were mistakes in the expected answers, corrected
afterwards. Expect an owner's own words to do worse than this [inference]. Next: score questions typed by people who have not seen the reader.

## One item under two names (`lib/same_item.js`, `lib/resolve.js`)

The invoice says "Hex cap screws"; the supplier's bill says "HX CAP SCR", under the supplier's own part number. Until the two are one item, its cost and its price never meet. Two names are read as words
and numbers, and set beside each other:

- **A number each has and the other lacks makes them two items**: another size, grade or count, however alike the words.
- **Two codes that differ are two items** when a code is all either name says: "RPE-1" is not short for "RPE-12".
  One code spelled two ways ("HX-10B", "HX10B") is still one.
- **Words** meet as the same word, a short form ("SCR", "HYD"), another trade word (the search box's book) or a slip.
  A word each has and the other lacks ("king" beside "queen") counts against them.
- **Another unit, pack or size to wear** makes them two as well: a quart is not a gallon, an each is not a box.
- **Joined by itself** only when the two say exactly the same, each word, number, unit and sign in the same order, with
  only the spelling different ("GR" for "grade"). Everything else that is close is offered under "Are these the
  same?", saying what only one of them says, and only when one item is clearly nearest.

What is offered: a supplier's line or part number (joined for that supplier alone, since two can use one number), an
item typed with no code, and an old code beside the one that took over from it. The files must allow it: never two items
on one invoice, never two codes sold over the same days, and never a supplier's cost far from the price (a box beside an
each). A yes now joins codes as well as names, on every sale and every bill, and the next offer is read with every yes so
far. A no holds whichever way round the two come back, and stops them being joined later.

The offers are worked out only when the map is opened, the names with the most money on them first.

| Speed and limits | Figure | Basis |
|---|---|---|
| Names weighed at most, for at most how many offers waiting | 3,000 for 100 | [sourced: lib/resolve.js WEIGHED, WAITING] [count] |
| The joins, on 5,000 items and 20,000 bill lines, on every list | 0.1 seconds | [measured: one cloud container] [count] |
| Opening the map on the same | 1 second | [measured: one cloud container] [count] |

Measured by `node scripts/trial/twins_bench.mjs` (about a second) on names an agent wrote having seen the item lists and
never the code. Half the businesses were looked at while this was built; the last column is the half that was not:

| A supplier's line with no code | Before, all | Now, all | Now, the unseen half | Basis |
|---|---|---|---|---|
| The same item, joined or offered | 10 of 160 | 120 of 160 | 51 of 76 | [measured] [count] |
| A different product, joined with nobody asked | 12 of 120 | 0 of 120 | 0 of 58 | [measured] [count] |
| A different product, offered | 101 of 120 | 9 of 120 | 7 of 58 | [measured] [count] |

The second row was a fault: a bill for one grade of screw was joined to the item of another grade, so that item's cost
was wrong and nothing said so. The names it still misses are mostly trade slang and converted sizes (inches for feet).

## Sorted into groups (`lib/sort_text.js`, `lib/groups_book.js`)

**No kind is guessed and offered any more (2027-01-01).** From 2026-12-21 Hubris read each item's and customer's name against a book of trade words and put
"Keep all 8" on the owner's screen. Nobody had asked for it, it is not what we sell, and it was wrong in front of them: load cells under "Metal stock", a
feed yard under "City or government". The offer is off the page of items, the page of customers and the map. What is left:

- **What their own file says is read and shown as they wrote it.** A category column on the sales file ("Product/Service Category", "Item Group",
  "Product Line") stands on each item as its `product_line`: the one on its latest line that has any (`lib/importer.js`, `categories` in
  `lib/model.js`). A customer list's own type column stands on the customer as its `kind` (`lib/customer_list.js`).
- **A group an owner kept before goes on working** (`setup.groups`): it fills the property where their file says nothing, a new item joins by itself, what is
  kept stays put as the list grows, and it can be taken off. What is set by hand on one thing stands over it, and so does the file's own category.

The book is read for those kept groups and nothing else. `node scripts/trial/groups_bench.mjs` still measures it: of the names not looked at while it was written,
251 of 331 items and 84 of 100 customers were sorted as another agent sorted them [measured] [count]. That is why it is not put in front of anybody.

## In the owner app (`lib/owner_business.js`)

The map is the owner's own, in their app: the tab Poneglyph opens it (`#business`), and so does a card in Hubris. A
built list opened keeps Hubris marked. Every screen is drawn on the server from the owner's own files (`GET /api/owner?business=`)
and the app only shows it, so nothing about the map lives in the browser.

- **The map** (`#business`): the drawing above, with the top bar's search box across everything on it. With no file yet
  it says the map fills from the first file, and shows nothing invented.
- **One kind** (`#business?thing=customer`): the object explorer's list first, every customer (or item, supplier,
  order) in a table, biggest first by the first dollar column, at most fifty rows, each opening its own page;
  then the kind's properties, actions and links.
- **One thing** (`#business?thing=customer&key=...`): its page as above, with its actions as small forms. The
  actions offered are the ones Hubris keeps itself: an edit of what a file cannot say, an agreed price, a quote, a job,
  a material, a quote won or lost, a job done, either put back to open, and the day a job is due. A form is checked against the map (`checkAction`: a day is a day, an
  item named is one of the owner's, a guardrail refuses with its reason), worked out (`applyAction`), kept in the
  setup (`setup.entered`, `setup.edits`) and logged as `action_taken` with who and the day. The page comes back with
  the new quote or job among what is linked. A note is kept too, and shows at the top of the page
  (`docs/build/MEMORY.md`). Drafts and watches are not offered here until the parts that keep them are wired, so no
  button does nothing.
- **The top of a page** (`lib/thing_top.js`): what answers a phone call in ten seconds, above the full properties and
  lines. A customer: which invoices are not paid yet, when they last ordered,
  what they buy at the price they pay now, and the quotes, jobs and agreed prices still open. An item: price,
  cost and what is left between, who buys it, each cost it has had, who supplies it. A supplier: what is still to arrive.
  None says who is late, who stopped or what went up (`docs/build/GAPS.md`). An order: its lines and whether it is paid. A due day and a wait are both counted to the last day in the
  files, a price `lib/odd.js` calls a slip is never read as what someone pays, what the files don't say is left out, and
  each fact opens its source. It is read on the whole map and drawn through the person's own (`lib/access.js`), in an
  order that never comes from dollars.
- **One page a customer**: every customer's name in the app opens it, and an old `#account=` link does too
  (`assets/owner-app.js` `settle`). Before the owner's own sign-in the map is closed, so there a customer still opens as
  their branch of the tree (`lib/owner_account.js`).
- **What is typed in an action's form** (`lib/act_words.js`): "$149.9 each", "next friday", "net 45" and part of an
  item's name are read as an owner means them, what was read is said back, and what could be two things is asked about
  with everything typed left in place. A form half filled is put back when the page is drawn again
  (`assets/owner-half.js`). A quote, job, agreed price or material entered by mistake has "Take it out" on its own page,
  for a role that may enter one; the log keeps what it was.
- **A board or a calendar** (`#business?thing=machine&view=board&by=state`, `view=calendar&by=next_service`, with `at` and
  `span` for another month or week): the kind's things moved by hand, "A board and a calendar" above. The buttons that open them are on the
  kind's page once it holds something. A move is `POST { move }`.
- **On paper** (`docs/build/DOCUMENTS.md`): an order prints as a packing list and a quote as a quote, each filled from
  the map.
- **As a spreadsheet** (`docs/build/OUT.md`): every one of a kind, or a view of its fill-in sheet, with every row.
- **Many edits at once** (`#business?thing=customer&sheet=1`, `lib/bulk_edit.js`, `assets/owner-sheet.js`): every
  customer, item or supplier in one table with a box for what the files cannot say, because a list such as machine
  shops not buying an item needs to know which customers are machine shops. The owner types in a box, or ticks several
  and fills them together, and can narrow to the ones still empty. One save keeps every change or none: each goes
  through `checkAction`, a wrong one says why under its box, and a value changed on another screen since is never
  written over unseen. An emptied box shows the file's own value again, and "Put them back" undoes the last save. One
  line of the log (`edits_kept`) holds every change with what it was. An item's units are left out: they are counted
  from the invoices. When two names are joined, what was set on either goes to the one kept. It is the edit action many
  times over, so the owner and a manager have it and no other role does (`lib/access.js`). Two sheets saved at the same
  moment are both kept, and the same box on both is refused to the second.
- **Are these the same?**: the close calls the pipeline does not join by itself (`lib/resolve.js` proposals: one
  customer or supplier typed two ways, one item under two names or two codes) wait on the map with a yes and
  a no. A short name on their own sheets ("Ardmore" in the job book, "Ardmore Flavor & Fragrance" on the invoices;
  `lib/short_names.js`) that can be one customer or supplier only joins by itself, and the card lists those with a
  "Not the same" beside each; one that could be several is one question with a press for each and "None of these", and
  all of them stand on the one screen. A name that more than 8 could be [count] [sourced: lib/short_names.js EITHER] is left
  as written. It is worked out from the files as they stand, so a second customer of that name
  in a later file makes a question of it. An item's short name is only asked about, since a size is easily left out. A yes writes the join to `setup.aliases`, so the two are one thing on the map, in every tool and in every kept list after; a no
  goes to `setup.apart` (up to 2,000 [count] [sourced: lib/owner_business.js MAX_APART]) and is not asked again. Both are logged (`join_kept`,
  `join_refused`).
- **Waiting for your yes**: changes the owner's own AI proposed (`lib/mcp/proposals.js`) come first on the map, each
  with what it would set, what stands there now, the AI's reason, "Keep it" and "No"; Today shows them too
  (`lib/owner_proposals.js`). The tap names the proposal by its id only. A yes is checked again on the files as
  they stand and kept as the owner's own form is, logged as `action_taken` with `proposed_by: assistant`; one the files
  have overtaken says why and can only be cleared. A no is logged as `proposal_refused`.

## Alerts (`lib/ontology_alerts.js`)

The part that watches. A kept tool with a check block is a watch on its set: on the check's days, when the count
passes its rule, it shows on Today in a "Watching" card. It says what is new in the set since the owner last looked
and how many left it, so the same open invoice is not news every morning; the first look only says what the set
holds. The caller keeps what each watch last held (`seen`, a list of keys per tool, at most `MAX_WATCHED` of `lib/tool.js` per tool) and passes
the owner's own day, so the module reads no clock. A check may offer one action on each new thing (`then`, an action
of the set's kind, refused otherwise). It is offered as a button and never done on its own.

## The recipe book (`lib/tool_recipes.js`)

Fourteen recipes [count]. Thirteen were each measured against an owner's gap in the bench below [count]; the fourteenth, sales
month by month for each customer or item, is checked cell by cell against the invoice lines it reads
(`lib/tool_pivot.test.mjs`). The thirteen: gone quiet, gone quiet on one item,
past due invoices, prices behind (all, or only the ones not agreed), suppliers that went up, running low (all, or only
materials), never bought one item, biggest customers with the period before, quotes and what they became, margin
fallen since materials rose, slow payers, top customers ordering less, and customers opened lately. Each has the
problem it serves, sentences an owner says, and a few inputs (an item, a kind of customer, a number of days).
A recipe with a period is fitted to how far the invoices go back: nothing is compared with days the file does not
hold, and nobody on its first pages is called new. A tool that follows too many links (`MAX_FOLLOWED`) is stopped, so
one list never holds up the owner's page. Hubris's builder starts from the one that fits what the owner said and fills its inputs; what comes out is still a
tool spec checked by `checkTool`.

## Measured (`scripts/trial/ontology_bench.mjs`)

Round three of the proving ground (`docs/build/PROVING.md`) put 17 gaps two invented owners said to the parts as they [measured] [count]
were. The bench puts the same 17 to the ontology, each built from a recipe, each week for six months on seeds 101, [measured] [count]
202 and 303, judged by the same truth. The owner's side is given as an owner would give it: the prices agreed on [measured] [count]
purpose (agreed prices), what each product is made of (materials) and what kind of business each customer is
(edits). Where round three judged more loosely than the owner said, the truth here is what was said: prices left
behind by mistake, not every price behind; fabricators only, for the zinc primer; top accounts only, for "one of my
top accounts" (the 15 that bought the most in the year before the last 8 weeks). An account the world has just [sourced: scripts/trial/ontology_bench.mjs] [count]
taken back (a drift that ended, a return from a shutdown) that has not ordered since is the same in every file as
one still away: it is neither right nor wrong to list, as round three already counted an account shut for a few weeks.

"True" is the share of the rows shown that are true in the world; "holds" is the share of what is true the list has.

| The owner's gap | Round three, the old parts | The ontology | True | Holds | Basis |
|---|---|---|---|---|---|
| Contract prices live in my head | No part | Prices left behind by mistake | 100% | 55% | [measured] |
| Who hasn't ordered lately | Built | Gone quiet | 99% | 75% | [measured] |
| Late invoices | Built by hand | Late invoices | 100% | 100% | [measured] |
| Tell me when a shop stops buying one item of mine | Built | Gone quiet on one item | 87% | 83% | [measured] |
| Which suppliers went up | Built | Suppliers that went up | 99% | 100% | [measured] |
| What is about to run out | Waits on a stock count | Running low, waits on a stock count | | | [measured] |
| Machine shops not buying inserts | Built short: no machine shops | Never bought, machine shops only | 97% | 100% | [measured] |
| Twenty biggest, up or down | Built short: ten rows, no comparison | Biggest, twenty, with the 90 days before | 100% | 100% | [measured] |
| Which quotes became orders | No part | Quotes, not judged: the world gives none | | | [measured] |
| Who has stopped buying | Built | Gone quiet | 86% | 63% | [measured] |
| Which customer is on which year's sheet | Built: 100% true, 49% held | Prices behind, no sheet day to give | 100% | 54% | [measured] |
| Fabricators gone quiet on zinc primer | Built short: every account | Gone quiet on one item, fabricators only | 89% | 67% | [measured] |
| Making less since resin went up | No part | Margin down since materials went up | 85% | 93% | [measured] |
| Who is paying late | Built | Slow payers | 99% | 97% | [measured] |
| A top account orders half its usual | Built short: 20% true, every account | Top 15 [count] of the last year ordering less | 60% | 65% | [measured] |
| Warn me before a material runs short | No part | Running low, materials, waits on a stock count | | | [measured] |
| Which accounts did we open this year | Built by hand | Opened lately | 100% | 100% | [measured] |

What it says, in counts [measured: on the invented companies] [count]:

1. **Every gap builds.** Round three: 13 of 17 had a part and 4 had none. The ontology: 17 of 17, from 13 recipes. [measured] [count]
2. **None is built short of what was said.** Round three built 4 lists that left out part of the sentence (machine [measured] [count]
   shops, twenty rows and up or down, fabricators, top accounts). Now 0. [measured] [count]
3. **Two of the four with no part are right and judged**: the prices left behind by mistake are true in every row
   shown, and the margin list is right in 85 rows of 100. Quotes and materials running short build and wait on what [measured] [count]
   the world does not send (quotes, a stock count).
4. **Where a list was already right, it stays right.** Nine of the 14 judged lists are 90% true or more; round three [measured] [count]
   had eight of its 13. [measured] [count]
5. **Who is leaving is the list to keep working on.** Two changes, each measured on the truth above
   (baseline: the same lists before the change, on that truth):
   - "Gone quiet" now also asks how often a silence this long comes on the customer's own rhythm
     (`gap_this_long_pct` in `lib/model.js`: its gaps on a log scale, the spread drawn toward every customer's, as if [sourced: lib/model.js]
     four more gaps had the common spread), and lists it only under 5%. "Who has stopped" went from 77% true to [measured] [count]
     86%, holding 66% to 63%; "who hasn't ordered lately" 98% to 99%, holding 77% to 75%. A threshold of 2 read [measured] [count]
     89% and 61%; one of 10, 82% and 64%. [measured] [count]
   - "Top accounts ordering less" ranks by the last year, not by everything ever bought (an account gone two years
     is not a top account), and looks at 12 weeks, not 8, so one late order of a monthly buyer is not half. It went [sourced: lib/tool_recipes.js] [count]
     from 43% true to 60%, holding 65% both times. Half is the owner's word and stays the line. [measured] [count]
   What holds it back: a customer drifting away still orders, a little later and a little smaller, so it reads as
   late only after weeks. The next step is to read the smaller orders as well as the later ones. [inference]

So the list a gap becomes is near its ceiling: most are right nine rows in ten or better. What is far from it is how [inference]
many gaps reach the owner without one of us at a keyboard (4 of 17 built from the owner's words in round three) and [measured] [count]
whether the owner sees them at all (no tool is on the owner's screens yet). That is where the next work is.

Run it after a change to a recipe, to `lib/tool.js` or to `lib/ontology.js`: `node scripts/trial/ontology_bench.mjs`
(about 45 seconds for both companies on three seeds [measured: one cloud container]).

## The pipeline, measured (`scripts/trial/pipeline_bench.mjs`)

The ontology is only as good as what reaches it. The pipeline's bench writes the invented world's sales and bills the
way real systems and people write them (`scripts/trial/mess.mjs`) and reads them with the product's own importers and
ontology, then sets what came out beside the truth. Three exports: our own full file, QuickBooks' "Sales by Customer
Detail" report (the customer as a heading, the code inside the product's name, no due or paid dates) and Xero's
sales export. Every mess on at once: about a third of customers typed more than one way (case, "Inc." or "LLC", "&"
for "and", a slip of a letter), the last 21 days of invoices exported a second time and pasted under the first, a [sourced: scripts/trial/mess.mjs] [count]
supplier named one way on some bills and another on others, and a third of bill lines with no code, the product [sourced: scripts/trial/mess.mjs] [count]
in the supplier's own words. Day 180, seeds 101, 202 and 303, both companies. [measured] [count]

| Reading | Before | After | Basis |
|---|---|---|---|
| Xero's export read with no question | 0 of 6 | 6 of 6 | [measured] [count] |
| Real lines read exactly (day, amount, product), QuickBooks | lines read, codes not found | 100% | [measured] |
| Lines pasted in twice that were kept twice | 2,496 of 2,496 | 7 of 2,496 (all QuickBooks, one-line invoices) | [measured] [count] |
| Money read beside money made | 3.3% to 3.6% over | 0.0% | [measured] |
| Customers that came out as one thing each, QuickBooks | 79% (598 things for 494) | 100% (494 for 494) | [measured] [count] |
| Suppliers that came out as one | 33% to 50% | 100% | [measured] |
| Bill lines with no code that reach their item | 66% to 68% of all bill lines reach | 100% of the lines for an item; a supplier's rebate is for none | [measured] |
| Sales lines with their invoice's due and paid dates right, QuickBooks and Xero | 0% and 5% to 6% | 100%, with the receivables export beside the sales report | [measured] |

The 17 gaps' lists on QuickBooks' messy report, beside the same on clean files (true in the world): [measured] [count]

| List | Clean | Messy, before | Messy, after | Basis |
|---|---|---|---|---|
| Suppliers that went up | 99% | 44% | 100% | [measured] |
| Never bought inserts | 97% | 34% | 97% | [measured] |
| Biggest | 100% | 73% | 100% | [measured] |
| Gone quiet | 99% | 76% (the list before its rhythm check) | 99% | [measured] |
| Who has stopped | 86% | 57% (the list before its rhythm check) | 86% | [measured] |
| Opened lately | 100% | 74% true, 122% held | 100% | [measured] |
| Prices left behind | 100% | 92% | 100% | [measured] |
| Cutting fluid, zinc primer, resin margin | 87%, 89%, 85% | nothing (no codes) | 87%, 89%, 85% | [measured] baseline: the clean files |
| Late invoices, slow payers | 100%, 99% | nothing (no due or paid dates) | 100%, 99% | [measured] |

Every list on the messy report now reads as it does on clean files. What changed:

1. `lib/importer.js`: Xero's and NetSuite's column names; one business whatever its case, punctuation, "&" or legal
   suffix (`businessKey`), but for one name that ends in two kinds of company ("Harper Co" and "Harper Inc"), which the owner
   is asked about (since 2026-12-23, `keyOfNames`); an invoice exported twice read once (its run of lines repeats one seen before, line for
   line; two of one item on one invoice stay), and a note says how many lines; a code read out of QuickBooks'
   product name where its Memo/Description column holds the rest, and a file with only the code under Item goes by the
   name under Memo/Description where every line of an item says the same one.
2. `lib/bill_import.js`: bills, one supplier however typed, each unit cost to the part of a cent the file gives
   (`lib/unit_cost.js`). A cost kept only to the cent where the line's amount shows it had more says `cost_rounded` on
   its bill, and no rise is read from it. `lib/photo_import.js`: the photo copy. Both moved out of
   the importer so /start's first screen stays inside its budget of bytes.
3. `lib/resolve.js`: a bill line with no code joined to its item when its words and sizes are the same ("One item under
   two names", below); a closer call, and a name one letter from a commoner one, offered to the owner, never joined. A yes goes into `setup.aliases`, which `ontologyOf` applies
   before it builds the tables; `ont.joined` says what was joined and why, `ont.proposals` what waits for a yes.
4. `lib/receivables_import.js`: QuickBooks' sales report carries no due date and no paid date, and Xero's no paid
   date. The receivables export beside it (an invoice with the payments under it, or an invoice list with its due and
   paid-in-full dates) is read by its columns' names; an invoice is paid on the day its payments reach its amount,
   open while a balance is, and settled with its day unknown where nothing is left to pay and no day is given. A list of
   balances alone is enough to say what is owed. `assemble` (`lib/agent_store.js`) puts these onto every sales line of the invoice by
   number (an "INV-" in front makes no difference). The bench writes these exports in the layouts named; their exact columns in each [inference]
   product are read by name, not checked against a real export yet. Saving it needs one migration
   (`supabase/migrations/20261219000001_receivables_input.sql`, in `docs/build/HAGEN.md`).

Run it after a change to an importer, to `lib/resolve.js` or to how the ontology reads its inputs:
`node scripts/trial/pipeline_bench.mjs` (about 4 minutes [measured: one cloud container]).

## Everything at once (`lib/pile.js`, `scripts/trial/pile_bench.mjs`)

An owner drops in every spreadsheet they have, or a folder of them, and the next screen is the map with all of it on it.

- **What each table is.** `lib/pile.js` takes many files with all their tabs and says of each table: one of the kinds an importer
  reads (`lib/pile_known.js`), a list of the business's own (`lib/pile_own.js`), the same again, or nothing to keep, and why. The tabs of one
  workbook that are one table by month are one list. A list is named from its tab, the title over it or its file (`lib/pile_names.js`).
- **A job board is its Jobs** (`lib/job_board.js`): work for somebody, on its way, whatever it is called and whatever prices stand on
  it. One with no headings goes by the letters of its columns, a column a stage is a line a job, and "Aug 28" takes its year where all the
  other days say one. It is never sales, never a bank statement, and never asked for an invoice's date. A shop with a word of
  its own for its jobs ("Work orders", "Pianos") keeps it.
- **A stock count's day** comes from its lines, else its title, tab or name. A name with no year ("Count Dec 21") means the last such day
  before the file was saved, and only within half a year of it [inference]; the file's row says the day and where it came from. A count that also
  says how few is too few ("Min", "Reorder at") is stock and a list of their own both, so its own least still speaks on Today.
  How many may be headed by where they stand ("On shelf", "In the bins", "Left"). One that can't be read says which heading it lacks, or which two could
  each be it.
- **Certain, or asked.** Days that read two ways, two files that differ and two possible names are asked about on one panel, one press
  each, with "Leave it out". Everything else is on the map meanwhile. A list that goes by the name of one an importer reads, and
  can't be read by it, is kept as their own and says what it lacks.
- **One customer under two names** (`lib/one_name.js`): a short form, or two names on one invoice, is offered once. Hubris never joins
  them by itself.
- **Sent alone** a file goes the same way from the first screen, the map and Settings (`goesIn`, `isTheirWork` in
  `lib/pile_door.js`). Two or three files sent later are read one by one, as before.
- **Kept** (`lib/pile_keep.js`): sent again, a list updates its own things and what was typed in Hubricon stays. A newer copy of
  the same whole sheet is the truth about its own lines: a box emptied in it is emptied here and told like any change, and a line deleted from it comes off the
  list, said by name in "What came in" with "Put it back". It is the same sheet under the same name (a day or "copy" in it aside) with most of its lines
  in common, or under another name with the same headings and three lines in four. Anything less may be a part of the list: it takes nothing off and empties nothing, and says
  which lines aren't in it and which boxes are empty in it. A log cut to its last months (its first days alone are gone) keeps those days, and the boxes emptied in the lines it has are
  emptied; where only its very oldest line is gone, of ten or more, and its name says no such cut, that line was deleted and comes off. What was typed in, changed here since, put back by hand or brought by another file is never taken off. Two lines by one name (two on one
  order and day) are told apart by what their boxes say and not by which stands first (`twins`), and where a line that stays is much like a new one, that is said. Capitals and spaces alone are no
  change, and a box that couldn't be read leaves what was there, and is said. A box that says a time beside its day ("4/9/26 7:40 PM") is a day, which sorts, counts and filters as one, and keeps its time
  beside it (`_wrote`, `lib/day_time.js`): it is said on the list, the line, its printed sheet, the download and to their LLM, another time on the same day is a change like any other, and a day typed here since never
  carries it. Midnight is how a spreadsheet keeps a plain day, so it is no time. Sent by somebody who may not take the list's lines out (`ownersAlone`, `docs/build/ACCESS.md`),
  the same copy adds lines and changes what differs, and nothing else: the lines and boxes it lacks stay, and the card over the map says how many. A newer
  copy is read the way the first one was (`asBefore` in `lib/pile_own.js`): a column that held words keeps its words, though "x", "yes" and "no" alone would pass
  for yes and no, and a word under a column of days or figures is kept beside the empty box as it was written. One press takes
  the last drop back out, after a question. All of it is in the owner's free export. A column of prices is hidden from staff who may not see prices.
- **Every file that is in** (`lib/files_sent.js`): `setup.files_sent` holds each one, by whatever way it came, with who sent it, when and what it
  became. "9 files in" counts these, and "What came in" lists them.
- **Taken out, and put back** (`lib/files_out.js`). The owner may take out any file, a manager only what they sent themselves, refused on the
  server too. A file sent before 2026-12-30 says nobody's name, so it is the owner's. The question before the press says how many files go,
  what stops showing, what becomes of a list that was there before them, and that software and what was typed into it stay. What goes is kept squeezed in `setup.files_out` before a line leaves,
  with who and when: Undo stands beside it at once, and "Put them back" later, over the map for a week and on "What came in" for as long as it is
  kept (the last 12 times, up to 8 million letters in all, the newest always) [count]. Put back beside a newer file, both stay and nothing is there twice; a stock count or an unpaid report newer than it stands.
  Software that is on stays in Hubris meanwhile and says it has no invoices to read.
- **Which list is the newest.** Software that brought a sheet in keeps its own copy, so the sheet's list on the map goes old. Where 8 in 10 of
  a list's names are in a kind a piece keeps, or the piece was filled from that very list (`copiesOf` in `lib/built/held.js`), that list and each
  thing on it say which piece keeps them now and open it, and the map has one line for all of them, however many are on. A newer file of such a
  list lands on the map and not in the software (`lib/built/newer_file.js`): until the owner brings it in, the map (one more line), the list, the thing and the
  software say when it came, from whom, and how many lines are new and changed there, with the press that shows it in the software line by line. Then the
  list is never called the older one. A file that changes nothing there is passed over in silence. A workbook is as many lists as it has tabs that differ: which tabs of a
  file a list stands on is kept (`tabs` in `setup.pile`), and software that took one of them says nothing of the others (`listOf`). What is logged in Hubris beside a list of the same name ("Quotes logged here") says so on both. A question
  is answered from the software's lines ("Asking a question"); what the search finds by name, and the connector, still show both.
- **What their customer list says of each customer** (`lib/customer_list.js`). The payment terms ("Net 45" is 45 days, "Due on receipt" is 0) and the
  kind of business on it stand on the customer's own page, in the same places a hand would set them, and the list stays a list. Set by hand wins.
  Terms that are no count of days from the invoice ("15th of next month") and two lines that disagree are left empty.
- **Gaps from their own sheets** (`lib/sheet_gaps.js`), four readings. A count at or under the figure its own line says to order at ("Sticks on rack"
  10, "Reorder at" 12), or under the least there is to be ("Min", "Par"), where the sheet has one column of each and none about an order already placed;
  a log with a newer count of the same thing further down is left alone. A line the sheet says is finished (its "Finished" box, its status or its tab) with
  nothing under the sheet's own invoice column, where at least 5 finished lines and 3 in 4 of them have it [count] [inference]: each by name, and what the
  sheet's agreed prices on them come to; one marked warranty, no charge, cancelled or "n/a" is left out. A day its heading calls the last one ("Good until") that has gone by. And a
  day its heading calls due ("Promised", "Set by") gone by on a line nothing on the sheet says is over (`lib/line_over.js`: picked up, paid,
  shipped, a filled "Finished" box, a tick, a crossed out line, a tab called Done, a color the sheet says means it). It is never called late or
  unfinished: it says how many are past the day under that heading, three by name, and what the sheet does say of them: the tab they are on ("Open
  jobs", also where that tab came in alone) or how far along its status column marks them. Only of a line with neither does it say that the sheet
  doesn't say whether it is finished. Where finished lines have a box filled ("Shipped"), a line with nothing there is said to have nothing there, beside the sheet's
  own word for how far along it is (`boxesOf`). A thing lent ("Back by", "Due back", "Return by") is over once it came back: "Out" is how it began (`lends`).
  A line that may say it is over is left out. An old log is left alone: 10 lines or more with a day, fewer than 1 in 5 of those gone by marked over, and 40 in 100 of
  them more than 30 days gone by when the file came in. That limit came from `scripts/trial/due_bench.mjs`, on invented sheets [inference].
  They stand under the map, on Hubris and, once sales are in, on Today, where Build it is the one thing to press: they are not put
  away as handled, since the next file says it. Two lines on one day for one truck are left alone, since the sheet can't say which it is.
- **Still on order** (`lib/still_open.js`). The invoices say what was billed, and an order board says what is being made. A customer with an open line on
  a sheet whose lines come to an end (a "Shipped" or "Finished" box, a status, a tab), or an open job entered in Hubris, has not gone quiet, and has not
  stopped buying the item that line names: no gap, list or page says so. The line must have come in after the last invoice it is held to, since an older one
  left unmarked may be the very order that was billed. One 90 days past its due day, or in for 90 days with none, was forgotten and counts no more [count: `FORGOTTEN`].
  A log of inspections and a list of customers hold no orders. What Today says of a customer is
  followed back to the lines that claim stands on first, then the newest of the rest (`lib/together.js` trailOf).
- **Limits, said on the file's own line:** 200 files a drop, 30 million letters, and 4.4 MB once squeezed [measured: `assets/pile.js`] [count]. A PDF or a picture is sent by
  itself. A file with a password, a Numbers file and an old .xls are refused with what to do instead.

**Measured on invented shops** [measured, 2026-12-29], by a careful person's reading of each table. The bars, given with the task [inference]: at most 1% of tables wrong
without saying and none a figure or a day, 85% on the map with no question, at most 5 questions a shop [inference] [count].

| Set | The first time it was read | Now |
|---|---|---|
| 44 shops worked on | | 100% right, 0 wrong of 453 [measured] [count] |
| 20 from a second generator | 49.7% right, 128 wrong of 403 | 89.7% right, 0 wrong (83.6% with seed 2: under the bar) [measured] [count] |
| 20 from an exam | 74.5% right, 52 wrong of 292 | 93.6% right, 0 wrong [measured] [count] |
| 20 from a last exam | 69.2% right, 58 wrong of 255, 1 a figure | 79.5% right, 15 wrong, 1 a figure [measured] [count] |

**The middle column is what to expect of files nobody has seen: it misses every bar but the one on questions.** The last column says only that what
was found was fixed. Most of the wrong ones were sales, bills or counts under unusual headings, kept as a list with nothing
said; nothing was lost.
The 20 job boards (`scripts/trial/pile/boards.mjs`) were ten to work on and ten written afterwards [measured] [count]: of those, 6
were right the first time, and all 20 are now from every place a file goes in [measured] [count] (`scripts/verify/journeys_boards.mjs`).

20 files with 30,006 lines are on the map 5 to 7 seconds after they are let go of [measured] [count].

## Any export, whatever its format (`lib/formats.js`)

The importers read one thing: rows of text under named columns. `lib/formats.js` stands in front of them and turns what
a system saves into that, so no importer knows what a workbook is. It runs in the owner's browser, with no package; the
file itself never leaves it, only the rows do.

| Sent | Read as |
|---|---|
| Excel (.xlsx, .xlsm) | The sheet that names what the importers need. Sheets laid out alike, one a month, are one file, and a line that is on two of them (the year beside its months) is read once. A formula that failed says so and is never filled in. A hidden sheet is left alone, and any other sheet left out is named to the owner. Dates come as days, a code keeps the zeros it shows, a line keeps its row number |
| JSON | The list called sales or invoices, else the longest, however deep; one kept in parts (a branch each, a customer each) is one list, and any list left out is named to the owner. What sits inside something else keeps its name, so a payment's date is never the invoice's. An invoice that lists its lines is a row a line, each with the invoice's facts; the invoice's own total is named so it is never taken for a line's amount |
| XML | The same, and Excel's 2003 XML workbook. No entity a file defines and no outside file is used |
| A web page named .xls | Its table, as many older systems "export to Excel" |
| A .zip of one file | That file |
| Text | As it came, in UTF-8, UTF-16 or Windows letters |

Refused, each with what to send instead: the Excel format from before 2007 and any workbook with a password, a zip of
several files, a damaged file. PDFs, photos and emails are read elsewhere (the paper thread).

**Cleaned, and said.** An invoice that gives its customer and day once, on its first line, gives them to the line under
it that repeats its number or says how many were sold; a sum at the foot of a report does neither. A system's word for nothing (N/A, NULL, a dash) is never a customer or a product. A count is read with the unit beside it
(EA, lbs). What was filled, joined or left out is told to the owner under "I read your invoices", with the counts.

Not yet: `/start`'s own page asks for the four columns by name, as before; only the signed-in app asks which is which.

## A newer file adds, it never erases (`lib/file_history.js`)

A dated file (invoices, supplier bills, the bank statement) joins what the owner sent before; until 2026-12-21 it took its
place, so a file of this week's invoices erased the history. A line already here is counted once, however its invoice number
is written, and a paid date is taken. A word with no figure in it (`CASH`) is no number.
**When a line takes another's place.** Without asking, only where the number, the customer (or supplier), the product and the day are the
same and the file shows the invoice was sent again: another line of it came again, or the file repeats other lines they have. Under a
clear heading (`Invoice No`), also where the day moved by up to seven days. Everything else that could be a correction or a second line
is asked before a line is kept, with one press where the answer is the same for all: the last invoice of one file at the top of the next
at another figure (put right, or cut in two), one of whose other lines none came again, the same number farther off or in
other letters (`N9802` and `9802`, up to three in a file; more are two series), or under a heading that only suggests a number.
A credit never takes another credit's place unasked: a later one stands beside it. Where only some lines have a number, the same item
on the same day is asked about; on another day it is another order, unless the file has the rest of the days it covers. They can say the new one replaces
the old, that they are two, or that the old one is right. Where it could be one of several, up to four are offered, the nearest figure
first. With two orders of one item on one day and no number, a file with only one of them at the same figure is asked about too, and the one
paid second is never taken for the first again. Where most of a file's numbers come back like that, the column is asked
about, not the lines. Where most come back after half a year, numbers start again each year (`lib/model.js`).
**An older export sent late.** The newest file sent wins. Where a file ends before what is here does and would change lines, they are
named with both amounts and asked about (`pick.back`): each line has its own answer, with one press for all of them. So is one that ends
the same day where every line it changes goes back to a figure that line had before it was put right, and any file whose Balance says
more is left than is known, or stands over a payment known. Every corrected line is named with both amounts on the file's own page.
**Sales with no invoice numbers** (`lib/whole_set.js`, 2026-12-24). Nothing in such a file says which line is which: a sale that was changed
and moved can't be told from a new one, next to the days held or on them. So the first file is added, and after it such sales are never put
beside others. One that starts on or before the first day held and ends on or after the last is asked about, once: "This file has no invoice
numbers, so Hubris can't match it to the sales you already sent. Use it in place of all of them?" (`pick.set`). Under it stand how many sales go
in and how many go out, those held that are not in the file by customer, day and amount, those held as paid that the file has not, a voided sale
that would count again, and what the owner added to a sale, a customer or an item that would go (`keptOn`). One press puts it in place, taking the
file out brings all of it back, and no yes is remembered. A press made on another state of the sales is asked again.
Anything else is not added, and nothing changes. The answer says both ways in, with the days: the invoice number column, or every sale from the
first day held to today in one file. Today keeps it by name (`lib/waiting.js`, `away`). The same holds where only one side has numbers. Beside a
connection's sales only the number column will do, since a file can't take the connection's place.
- A true export of everything can start after the first day held, where the first sale moved or was voided. So where most of the sales held are
  inside its days, the same file sent again after the owner was told is asked about, with both spans of days said.
- A line just as it was keeps its place, so notes and answers on it stand. A paid day known stays where the file has no paid days.
- The same lines again change nothing and are not asked about.
- Sales can still come to stand in several files with no numbers, where a column files were joined by is later said not to be the number.
  Today and every place that says what is owed then say that one may be counted twice, and what to send (`mixedSaid`).
- A heading that only suggests a number, over customers who have hardly come back yet, is asked about with the second file (`untried`,
  `lib/number_said.js`). The answer holds and mends the lines here even where that file is not added.
- A number column whose heading suggests nothing ("Inv ref") counts as one where the owner picked it or a layout like it was taught
  (`byItself`, `lib/number_said.js`), so its files join by it. One nobody was offered, under a heading like "Sale key", does not: the file
  reads as one with no numbers.
- The last day held is `lib/last_day.js`'s, so one sale typed for next year is not a day an export has to run to.
- A folder or a table behind the sales (`lib/live.js`) still lays files with no numbers together by the older rule.

**Supplier bills with no bill number** (`lib/file_picture.js`, `lib/one_bill.js`). Such a file is a picture of its days, and they are asked once:
"Does this file hold every bill from Feb 1 to Feb 28?" (`pick.whole`). Yes: it takes the place of what those days held, and the file's page lists
what went and what came. No: it is not added, and the answer says to export every bill of those days, or include the bill number column. A file
whose days hold nothing yet is added with nothing asked. A yes is remembered for files with the same headings (`setup.pictures`), and asked
again where it would take a line out, or move one a week or more. No line outside the file's own days ever goes. What went is kept with the file
(`out`) and comes back when the file is taken out.
A bill can still be there twice where it moved over the edge of a file: of each new bill the likeliest earlier one stands as a question on the
file's page and the supplier's (`setup.bill_pairs`), and one that moved and changed within 31 days [count] [sourced: lib/file_picture.js] is one
quiet line on the supplier's page. "One bill" and the newer takes the place, or "Two bills" and it is never said again. Undo brings either back.
Until then both count. What it can't see: a bill that moved over the edge and changed, on or from a day that supplier had another, is there twice
and named nowhere. Of 260 invented shops whose bills have no numbers, 8 ended with a bill too many: 6 were told, 2 were not
[measured: invented shops, 2026-12-29] [count]. Sales no longer do this; bills still do. An export with the bill number column ends it.
An export that prints the supplier only on a bill's first line loses the lines under it: the file's page says how many were left out. Sales
laid out like that are read whole.
**An invoice cut across two files.** Where a file goes on inside the invoice the last one ended in, and its line is just like one there, they
are asked whether it is that one again or the same item twice. A line an older file would change back can be kept beside it ("both are real").
**Nothing is thrown away.** The line whose place was taken is kept whole beside the one that took it (`over`, `lib/number_said.js`), out of every
sum. Said later not to be the number, that column's replaced lines count again by themselves, dates paid included.
**Worked out afresh.** Where a column only may be the number, each line carries which line of which file said it (`h`, `lib/file_trail.js`), and
every upload and every changed answer lays the files down again in their order (`lib/files_kept.js`). So what stands depends on the files, their
order and the answers, never on the way there. Two lines of older files that only the new answer makes look like one are asked about with the
next file, and both count until then. The newest 60 files are laid again; older ones, and what was here before 2026-12-23, count as they stood.
`scripts/trial/nothing_lost.test.mjs` holds this over made-up shops, whatever column they pick and whatever order their files come in.
An invoice billed over several days, some of them paid, still owes the others.
No dated file ever takes a line out by lacking it (a list of their own is another thing: "Kept", above): a file of one customer, one product or one page looks just like
that. A line added keeps its own file's name and line, and the lineage on a thing's page shows them. A stock count, purchase
orders and what customers owe are pictures of one moment, and still take the last one's place; a stock count from before the
one in use is not taken unless the owner says it is the right one. In a count with older and newer days in it, each item stands
on its own newest day.

A customer's name with no customer number beside it is the one account of that name that has a number, however it is
spelled. Where two accounts share the name, or the file gives another number, it stays on its own.

An item said by its code in one file and by its name in the next is one item, and the line keeps the name the owner knows.
An export with an `Item` written as a code beside its `Description` is read as both, and a name that only one code has says that code,
so the lines already here go on under the same item.
What an item is called holds: where a newer file has another name for its code, the item keeps the name the owner knew, and its code and
the other name both stand under its title (`desc` on a line, `holds` in `lib/file_history.js`).
"Lines on your map" counts what is held, so a line two files both have is one and a list taken off the map counts for nothing (`heldOf` in `lib/files_sent.js`), and what a file's page says is on Today is
all that Today counts.
Whole invoices the newer file leaves out of the days it covers are named, and stay until the owner says they were voided;
then they count for nothing, as does a line whose status says void or cancelled.

**What it changed is shown** (`lib/since_last.js`, `lib/since_card.js`): at the top of Today, from the moment a file lands
until the next of its kind, the new orders and what they came to, who is new, what was paid and what was corrected, and each list of
their own by its name, with how many lines its last file added and changed. "Nothing changed" stands only where none of them did. It is worked out from the marks a file leaves on
the lines it touched, so nothing is stored for it, and it goes when the file is taken back out.

A wrong file can be taken back out, from that card, from Settings or from its row in setup: the last file of each kind, named with its
lines. What it brought goes, and every line it changed says again what it said. Only the last one: once another file
has joined, the one before it stays. Whose it is to take out, and how it is put back, is under "Everything at once".

On 6,000 invented ledgers sent in pieces or twice, no line was lost [measured: a random test, 2026-12-21] [count].

Not covered, each leaning to keeping a line too many, never one too few: an invoice deleted since stays until the owner
answers for it. A stock count, purchase
orders and the unpaid invoices report replace the last one whole, so a wrong one is put right by sending the right one: the
one before it is not kept.

## What is owed (`lib/owed.js`)

One definition, read by every screen, list and paper. It goes line by line, and an order says what is left on it (`left_usd`).

- A payment belongs to the line it stands on. It covers the invoice's other lines of that day only where they are plainly one
  invoice, by number: under a clear heading, or one the owner has said is the number. A heading that only suggests one never spreads it.
- A paid date is believed up to the day the file was sent, however long after the last invoice (`lib/paid_day.js`). One after that day is
  doubted: the line stays owed, and the date is said on it and with what was read.
- A credit stands by itself. With no paid date of its own it comes off what the customer owes, whatever became of its invoice.
- A discount on an invoice is a part of it.
- A `Balance` column decides over any paid date, where its figures can be what is left on a line or an invoice. A running balance can't.
- What is said to be owed adds up `left_usd`, never whole invoices: Today, lists, answers, a customer's page and the statement.

## The pipeline learns (`lib/layouts.js`, `scripts/trial/layout_bench.mjs`)

Every client makes the pipeline better for the next, as the terms now allow ("We do use your data to improve Hubris,
and what it learns improves it for every client" (terms.html, 2026)). The guide's first part cleans each source on its own;
here what one client's source teaches is kept for all of them.

- **What is learned**: how a system names its columns. A file whose columns go by names the importer does not know is
  asked, in the owner's app, which column is the customer, the invoice date, the product and the amount, with the
  file's own headings to pick from. The answer reads the file and teaches the layout book (one row for every client,
  `hubris_layouts`, waiting for Hagen's yes to its migration in `docs/build/HAGEN.md`). Every file after, of that
  client or any other, is read by those names with no question. Logged as `layout_learned`, with the names only.
- **Filled in before it is asked** (`lib/columns.js`, 2026-12-21): the values answer most of it. A count times a price that
  makes a third column on nearly every line finds the amount; what stays the same down one invoice is the customer and
  what changes is the product; then what the values are, and last the words of the heading. Each answer is shown chosen,
  with three of that column's values, and the owner checks it. Two that fit equally well are left empty. On fifteen
  invented layouts it filled in every column it should on 13, some on 2, and none wrong [measured: lib/columns.test.mjs] [count].
  The rules were written with those layouts in view, so a real one will do worse [inference].
- **The AI, for what the values leave** (`lib/ai_columns.js`): it is sent the headings and what kind of thing each column
  holds, never a value, inside the business's monthly limit. What it says is checked and shown the same way. Off until
  it has been scored (`docs/build/AI_TESTS.md`, step `columns`) and Hagen sets `HUBRIS_COLUMNS` to `on`.
- **What is never learned**: a value. A heading is kept only when it is two to thirty letters once folded, carries no
  digit (so no number, amount, date or account number), and is not one of the file's own cells (a file whose header
  row is a customer's name teaches nothing). The book holds names and the clients who taught each, nothing else.
- **Also learned in this round, for everyone**: dates written with dots, day first (31.01.2026), as European systems
  write them (`lib/bank.js` parseDate).
- **The order of slashed dates** (`lib/importer.js` `dayOrder`, sales and bills alike): a number over 12 among the invoice, due or
  paid dates proves it; else the order of the files before it (`setup.day_order`), unless this file's own dates sit plainly the
  other way round; else how its own dates sit; else the owner is asked and nothing is kept until they answer. One file is never
  read both ways. Stock counts, purchase orders and lists of what is owed are still read month first.

Measured on the proving ground, twelve invented clients one after another, each sending an invoice export from one
of three invented systems whose column names the importer has never seen [measured: layout_bench, 2026-12-20]:

| | Asked which column is which | Lines read exactly |
|---|---|---|
| Alone, as the importer read before | 12 of 12 [measured] | none read until answered [measured] |
| With the book | 3 of 12, the first client on each system, once [measured] | 125,641 of 125,641 [measured]; with returns in the files, 127,314 of 127,314 [measured: 2026-12-23] |

The book held twelve names after the twelve clients, and no value from any client's file [measured]. What this does
not show: real systems' exports (these are invented), and a file that needs more than its column names told (a
heading row per customer, a code inside the product's name), which the importer reads by rule today.

Paper, PDFs and email come in as rows too, each checked against its own total: `docs/build/PAPER.md`.

## Try a change first (`lib/what_if.js`)

Off every screen since 2026-12-31 (`docs/build/GAPS.md`): the code and its tests are kept, and nothing leads to them.

On an item's, a customer's or a supplier's page the owner says by what percent a price or a cost would move, and Hubris
works it out on their own files before anything is changed. The percents travel in the page's address, so nothing is
kept, and Back returns to the page as it was.

- **What it works out.** The units sold in the last year of the files (fewer days where the files are shorter, never
  scaled up), at the price each customer paid last and each item's last cost: what the owner keeps after cost now, with
  the change, and the difference, a row a customer or an item. A price is the line's amount over its units, so
  discounts, free lines, credits and prices of part of a cent count as they were; a cost is read the same way off the
  bills.
- **What it reaches.** A supplier's cost moves every item bought from it, and every item made from those (the
  materials the owner entered). Where two suppliers billed one item in the last year, only this one's share of the
  units moves. A price moves for the same items, or for all a customer buys. An agreed price that
  still holds leaves that price as last paid, and is counted.
- **On a whole list.** A built list of items, suppliers or customers offers the same change on every one it shows, through
  its filters: one product line, one supplier's items, the customers of one kind. It is worked out on all of them
  together, so an item reached twice moves once. The list itself is not changed and carries nothing new, so every list
  already kept has it (`lib/owner_tool.js`).
- **What it does not guess.** How customers would take a new price. It says the limit instead: the share of those units
  that could be lost, or the extra that must be sold, for the owner to keep the same; and, for a cost rise, the price
  that covers it. Each limit is rounded to the safe side.
- **What it leaves out, it says**: items with no full unit cost (a made item missing one material's), lines with no quantity, items that already read as under
  cost, and items bought by the box while nobody has said how many are in one.
- **An item's cost is the cost of one** (`lib/units.js`; `docs/build/DOCUMENTS.md`, "Boxes and eaches"), here and everywhere a cost,
  a margin or an alert is shown. Until it is known there is none (`cost_open` on the item, with why).

`lib/what_if.test.mjs` holds each figure to one worked out by hand.

## Trends and what's next (`lib/trend.js`)

Off every screen, and out of what the owner's LLM is told, since 2026-12-31 (`docs/build/GAPS.md`): the code and its tests are kept.

A customer's, an item's and a supplier's page opens with how it is trending and a likely range for its next 4 weeks,
read from the owner's own lines each time the page opens. Nothing is stored.

- **What is counted.** Dollars invoiced to a customer, dollars billed by a supplier less credits, units of an item (its
  dollars where a line has no quantity), in 4-week stretches counted back from the last day of that file. Only whole
  stretches count, and none from before a stretch in which a busy file holds no line at all: a month missing from an
  export is not a drop, and the page says which weeks are missing.
- **When a trend is named.** The last 12 weeks against up to 40 before: a tenth or more, and twice what the thing's own
  ups and downs would give by chance. Anything less reads "No clear trend", with the figures beside it.
- **The next 4 weeks.** A range, never one number. The same forecast is made for past stretches of everything of its
  kind, and the range is how far those landed from what then happened, for the ones that were up, down or level like
  this one and swing about as much. The page counts how often such ranges held on stretches left out of making them.
  Under 7 in 10, or with too few to count, it gives no range and says so.
- **What is not in it, it says**: a busy season, a price change to come, an order the owner already knows about. A thing
  that stopped, or comes up too seldom, gets no range, and neither does a file that ends a month or more before the
  others.

`node scripts/trial/trend_bench.mjs` judges both rules by what the two invented companies did next. On seeds 1001, 1002
and 1003, first run after the rules were set, six readings a company four weeks apart [measured, on invented companies
with no busy season]:

| | Range given | Next 4 weeks inside it | The page's own count | Range, each way from its middle | Trends up still there 12 weeks on | Trends down still there | A plain rule, still there |
|---|---|---|---|---|---|---|---|
| Customer | 84% of 2,781 | 84% | 84% | 75% | 77% of 154 | 87% of 342 | 64% of 1,582 [measured: trend_bench] [count] |
| Item | 96% of 702 | 82% | 81% | 27% | 90% of 127 | 85% of 47 | 66% of 235 [measured: trend_bench] [count] |
| Supplier | 59% of 180 | 80% | 80% | 18% | 94% of 48 | 2 of 4 | 84% of 19 [measured: trend_bench] [count] |

Still there means the next 12 weeks stood at least 5% past the old level [sourced: scripts/trial/trend_bench.mjs]. The
plain rule is the last month a fifth above or below the three before. One customer's range is wide because a single
order more or less moves it. A supplier often gets no range because a business has few of them to learn from.

## Worth a look (`lib/odd.js`)

The map opens with the lines of the last 4 weeks that are far from what came before them: a price with a slipped
decimal, a quantity with a zero too many, an amount that is not the quantity times the price, an invoice or a bill there
twice, a box counted where a piece was. Each says what is on the line, what it is set against and the money between them,
and opens the line itself. The customer's, item's and supplier's own pages carry theirs. It never says a line is wrong.

- **What a line is set against.** Only lines dated before it: the same customer (or supplier) and item, else what others
  paid for that item. An earlier slip does not make the next one look ordinary.
- **What it leaves alone, because it is how a business runs**: a rise that moved several prices by one ratio, a price
  others pay, a quantity price, a discount of a whole percent, a price of part of a cent, freight and one-off jobs,
  standing orders, a small restock, free lines, credits, and a repeat already credited back.
- **The owner's answer.** "This is right" (or "Not a repeat") takes a line off every page, for everyone, and "Show it again"
  brings it back. An owner or a manager who sees costs and prices has the buttons (`lib/access.js`). The answer is kept in `setup.right` by what is on the
  line, so the same line in the next file stays gone and one changed since is new. Both are logged (`odd_right`, `odd_again`).
- **What it misses.** A slip smaller than a quarter of the price, a quantity under five times the usual, and a repeat that
  came as late as an ordinary order would. A real rise on one item alone is shown, since it looks the same as a slip.

`node scripts/trial/odd_bench.mjs` plants known mistakes in the invented companies' files and counts both sides, on the
files as they come and on ones made as untidy as an office's (discounts, freight, quantity prices, prices of part of a
cent, a 30% supplier rise, standing orders that come early). On seeds 1001, 1002 and 1003, 108 of each kind planted
[measured, on invented companies]:

| Planted mistake | Caught, tidy files | Caught, untidy files |
|---|---|---|
| Price, decimal left | 100% | 83% [measured: odd_bench] |
| Price, decimal right | 100% | 82% [measured: odd_bench] |
| Price, first digit wrong | 69% | 48% [measured: odd_bench] |
| Quantity, a zero more | 86% | 88% [measured: odd_bench] |
| Amount, two digits swapped | 99% | 96% [measured: odd_bench] |
| Invoiced twice | 81% | 74% [measured: odd_bench] |
| Cost, decimal right | 100% | 100% [measured: odd_bench] |
| Cost, first digit wrong | 48% | 51% [measured: odd_bench] |
| Bill quantity, a zero more | 90% | 87% [measured: odd_bench] |
| Billed twice | 87% | 87% [measured: odd_bench] |
| Raised with no mistake there, every 4 weeks | 0.0 | 1.0 [measured: odd_bench] [count] |

`supplier_bill` gains the bill's number (`lib/model.js`), which the importer already read.

## Where work waits (`lib/flow.js`)

The map says, for each step the owner's own things pass through, how many wait in it, what they come to, how long it
usually takes, and whose have waited past anything usual for them. A customer's or supplier's page lists each of theirs.
The steps: invoices to be paid, purchase orders to arrive, quotes to be answered, won quotes with no order yet, jobs to
finish, finished jobs to invoice. A step with nothing in it is not shown.

- **Usual** counts what is still waiting as well as what is done (the Kaplan-Meier estimate). Measured on finished ones
  alone, a step looks quicker than it is.
- **Past the usual** is set by that customer's or supplier's own last year where 5 or more of theirs are done, else by
  everyone's, and by the due date where that is later: a quarter longer than 9 in 10 of theirs took, and a week at least.
  One with neither a usual of their own nor a due date is named only at twice everyone's.
- **A customer is judged by how they pay lately** (2026-12-23). Where the longest of their last 8 is well under what the year allowed, that [inference] [count]
  is what they are held to, so one who used to be slow and got better is named sooner. One with too few paid to have a usual is held to
  the due day, and a new customer's unpaid invoices are never taken for ones nobody marked. The card says it goes by the due day.
- **What was never marked is not late.** It reads the same as what never happened, so the card says these apart: weeks in
  which many were never marked, a customer with nothing marked at all, anything open over a year, and, where it happens
  often, ones that later ones have overtaken. Days are counted to the last day anything was marked, so an old export is
  not a stall. A paid date still to come is not a payment.
- **The longest wait is said either way**, with whose it is, and so is one customer who holds a third of the money. A large
  new customer who never pays has no usual to be past, and is named all the same.
- **A step that slowed** is said when most customers take longer than their own usual before. More work from a slow payer
  is not that.
- **What each person sees** follows their role: the days stay, and the dollars go where prices are hidden.
- **What it misses.** An order not yet invoiced: no file here says so. One lost among many others never marked is
  counted, and linked only if it is among the three largest or latest. A customer who drifts from paying on time to
  paying twice as late, where their payments always swung: most of those are not said within 16 weeks. A busy season
  that comes once a year can read as a slower step. Without due dates, a new customer on longer terms than anyone else
  can be named before they are late.

`node scripts/trial/flow_bench.mjs` reads the invented companies' invoices and purchase orders once a week for 26 weeks,
then plants one stall at a time. "Uneven" swings payments two to three times as much, enters them twice a month, and never
marks one paper in fifty (naming one of those is not counted as wrong). Seeds 6001, 6002 and 6003, not looked at while the rules
were set: how many were said within 16 weeks, and the days until half of those were, from the day the thing was owed [measured, on invented companies]:

| Planted stall | Regular | Uneven |
|---|---|---|
| A customer stops paying | 18 of 18, 19 days | 18 of 18, 35 days [measured: flow_bench] [count] |
| A customer pays twice as late | 16 of 18, 22 days | 11 of 18, 34 days [measured: flow_bench] [count] |
| A purchase order never comes | 18 of 18, 13 days | 18 of 18, 19 days [measured: flow_bench] [count] |
| A supplier takes twice as long | 15 of 18, 22 days | 12 of 18, 46 days [measured: flow_bench] [count] |
| Every customer pays a third later | 6 of 6, 51 days | 6 of 6, 61 days [measured: flow_bench] [count] |
| Invoices named with no stall there, every 4 weeks | 2.1 | 4.2 [measured: flow_bench] [count] |
| Purchase orders named with no stall there, every 4 weeks | 0.0 | 0.1 [measured: flow_bench] [count] |

Before customers too new to judge were held to their terms (2026-12-23) the invoices named with no stall were 0.5 and 1.4. [measured: flow_bench] [count]
On seed 6001 they went from 17 to 66, nearly all of the new ones on customers with too few paid to have a usual, and every one at least 8 days past its due day. [measured] [count]

## Next action

| Step | What |
|---|---|
| The owner's words | Done for the ear (2026-12-21): all 17 sentences reach the list meant, most of them a recipe with its inputs filled from the words (`lib/own_propose.js`; `docs/build/PROVING.md`) [measured] [count]. Next: the AI builder, which has the same book, is scored on the sentences the ear is unsure of |
| What the owner sees | Drafts and watches from a thing's page, once the parts that keep them take them from `applyAction`'s hand-off |
| Filled from files | The importer side for agreed prices (a price list), quotes, jobs and materials (the gap thread) |
| What-if and forecasts | Trying a change, trends, the next 4 weeks, lines worth a look and where work waits are built on the map's pages. The owner can say a line worth a look is right. A change can be tried on a whole built list. Next: the owner's word on a thing that waits, such as an invoice they agreed to wait for. |
