# Documents out

What leaves Hubris on paper: a quote, a packing list, a statement, each filled from the map (`docs/build/ONTOLOGY.md`)
for the owner to print, or save as a PDF and send themselves. It is the "Documents out" section of the build catalog
(Hagen, 2026-12-21): "make it easy for client onboarding and the foundation of their business." (Hagen, 2026-12-21)

A tool (`lib/tool.js`) is a screen the owner works from. A document is a page. Both are data and never code, both are
checked against the map, so a document made for one business is made of the parts every business has.

## The parts (`lib/document.js`)

| Block | What it prints |
|---|---|
| `facts` | The thing's own properties: who it is for, the day |
| `lines` | A table of what a path of links reaches (an order's lines). `must` marks a column whose gaps are said; `goods` leaves credits off |
| `total` | One figure of the thing's own, to the cent |
| `blank` | What no file carries (a delivery address, how long a price holds). The owner types it on the page. It prints and is not kept |
| `list` | A tool's figures and tables, for the owner's own reports |
| `said` | The owner's own words, typed once for every page: where to ship, how to pay |

`checkDocument` refuses what the map does not have. `fillDocument` fills it for one thing, or for the whole business.
`lib/document_page.js` draws it. `DOCUMENTS` holds the ones built so far, and is where a builder adds one.

A built list prints on the same page, with every row (`docs/build/OUT.md`).

## What a customer's document may carry

Each document says who reads it. One a customer reads may print only what `OUTSIDE` lists, and may only walk links
between the kinds listed there. An item is not on that list: through an item a path would reach its cost, its supplier
and everyone else who bought it. So a cost, a margin or a supplier cannot be put on a page that leaves the business,
whoever writes the spec. Two customers can share an invoice number, so when the page is filled, any line that is not
this customer's is left off and the owner is told how many. A new kind of thing stays inside until someone adds it to `OUTSIDE`.

A page can also be for the shop floor (`reader: "shop"`), as a job sheet is. It prints only what `SHOP` lists, so it
carries no price, no cost and no customer's other business.

## For a whole list (`lib/paperwork.js`, `lib/owner_paperwork.js`)

From a kind's page, a built tool, or this week's orders on Today, the owner makes a page for each row at once: they tick the rows,
look them all over on one screen, and print them together, each on its own sheet. Nothing is sent.

| From | It makes |
|---|---|
| Stock, items, suppliers | One purchase order a supplier. No screen offers it since 2026-12-29 (`paperLinks`); the page still opens by its address |
| Customers, orders | One statement a customer, for its open invoices |
| Orders | One packing list each |
| Quotes | The quotes themselves, printed together |
| Jobs | One job sheet each |
| A kind of the business's own | One sheet each, of its own fields; the list to tick says the first three of them. "All of them" ticks the 100 one go makes, those not made yet first |

**Purchase orders.**

- Opened for every supplier or for one, each quantity is this week's (below). Opened from a list, it is `order_qty`
  (`lib/stock.js`). Both are in whole cases and at least the supplier's smallest order. The owner can
  change it, take a row off, and change the price, the order number, where to ship and the note. What each order comes to,
  and all of them, is said before the button. Enter moves to the next row and never makes the orders.
- A price comes from that supplier's own bills and no one else's. With none, the box is empty and the line prints with no price. A manager who
  may not see costs has no price column, and the page prints none.
- The item prints as that supplier's bills call it.
- Items nobody has counted have no quantity worked out, and the screen says so and leaves the number to the owner.
- An item with no supplier on file is left off, and the screen says which.
- A made order counts as on its way from the moment it is made, so the same shortage is not offered twice. It is kept in
  `setup.paperwork` and laid beside the purchase order file each time the business is read (`lib/made_orders.js`).
- It stops counting when their own file carries it (the same number, or the same item and supplier within 7 days [sourced: lib/made_orders.js TYPED_WITHIN]), when
  the supplier's bills after that day cover it, or when it is 30 days old [sourced: lib/made_orders.js LAPSE_DAYS], or
  twice that supplier's usual wait if that is longer. A made order nobody ever sent cannot hide a shortage for good.
- It counts by item, whoever it was ordered from. Their own orders from another supplier count only while recent. A bill's day is not the day the goods came, so an order made here
  teaches Hubris no lead time.
- Each opens to print alone, so one supplier is never handed another's prices. "Open all made together" opens the set.
- "It was never sent" takes one back, and the items are short again.
- If what is on order moved while the screen was open, nothing is made and the owner is asked to look again. Two people
  pressing at once make one set.

**This week's orders** (`lib/buying.js`, `lib/buying_card.js`). Off the screens since 2026-12-29: working out what
to buy is not what we build (`docs/foundation/COMPANY.md`, "Not the offer"). The page of every order still opens by its address, for a set already made.

- **Amounts are off until they are switched on** (`lib/order_amounts.js`, one setting for everybody). Off, the screen is
  called "Running low": what is low, by supplier, with every amount left empty for the owner to type and nothing ticked. No
  suggested amount is on Today, in the owner's own AI, on paper or in a file taken out. `lib/order_amounts.test.mjs` holds
  both. The rest of this part is how it works when it is on. After changing it, run `node scripts/demo-view.mjs`. In
  `scripts/verify/journeys.mjs` a journey marked `amounts: true` runs with it on, and every other one as it ships.
- **An amount shows only when the three things it rests on are known** (`lib/stock.js` FIRST): the unit it is bought in, what is on
  the shelf in the unit it is sold in, and what is on its way. Until then the box is empty, the line is not ticked, it is in no
  total and no order made, and it says the one thing missing. Each is one question, asked once for the widest thing it covers:
  - *On its way*, once a supplier, where no order of theirs is on file, or where one of their bills is for no order on file and
    their usual order day has gone by. Then it asks what there is besides the orders on file. An answer holds the day it is
    given: a day later enough had been ordered since to put 1 shop in 40 wrong [measured: on invented shops] [count]. After that it
    is asked again, with what was said, and an old answer is never shown as what is on order.
  - *The shelf*, once a count sheet, where it doesn't say its unit and holds what is bought by the case, or sold by it: whether the
    count is in singles or in cases, with a few of its own lines read both ways. "It's mixed" opens those items only. An answer is kept for each line it was
    asked about, so one item sold by the case is never read in singles because of what was said of another. A newer count is asked about again. A "Count Unit" heading and "CS" are answers.
  - *The unit*, once an item. A column called Pack Size, Case Qty, Qty Per, Inner and the like is an answer. An item with plenty even
    if theirs hold the fewest they could is not asked about.
- **What is asked about a supplier is in that supplier's own block,** the question that unlocks amounts first. How many days after
  the goods they bill is asked there next, and only where it would still change a number.
- **Nothing a person sees depends on money they may not see:** no line, mark, question or place in a list. For them the orders are
  worked out from files without it, so more of their items wait for an answer. `lib/hidden_money.test.mjs` changes only the costs
  and the prices and compares everything that person receives.
- It is worked out for someone who orders once a week: each order lasts until next week's would arrive, with spare for a
  bad week 19 times in 20 [sourced: lib/stock.js THIS_WEEK, RUNNING_LOW]. Days since the files ended are made up for. Only the sales are estimated:
  what came in and what is on order are read to the real day, and once the sales are some days old the screen says so.
- **Sales more than 14 days old give no quantity** [sourced: lib/stock.js OLD_DAYS], here, in any other list, on the map and
  in the owner's own AI. What looked low stays in view with what was on hand on the files' last day. How old the sales are
  and what to send is said once, and a number can still be typed.
- A supplier ordered from in the last 6 days [sourced: lib/buying.js SAME_WEEK] has had its order. Until the next one, only what cannot wait shows.
- **"Check the number" is only for a number in doubt.** The files leave something open (the next part), or it stopped
  selling, or sells faster or slower by more than its days swing by themselves, or one sale is most of what it sold, and
  the order worked out both ways, with the doubtful thing and without it, comes out a quarter apart or more and at least one
  case apart [sourced: lib/stock.js MUCH]. One rule for every kind of doubt. A line gives one reason, the one that would change it most, and what to look at.
  What is seldom so, or seldom put right by looking, is a mark only where the order would be twice as many or half
  [sourced: lib/stock.js LARGELY]: a gap in the sales, a delivery taken as part of an order, a change of pace, a change of supplier, a credit, a bill that came close to the count.
- **Everything smaller is under "How it was worked out",** one press away, and is no mark on the line. The card says that nothing in the files puts a number in doubt only when no line has
  either, no order or date was left out, no season is open, the sales are fresh and every supplier's orders are on file.
- **What can change nothing is not said.** An order that names nothing known is said only while something from that supplier is
  being ordered, and a line dated wrong only where it could change its own item. An invoice whose number is there twice is
  counted once, and the line says so as a fact.
- **The rest is a plain fact on the line:** it runs out before an order made today arrives; their pack or smallest order makes
  it last months; it is over twice the most ever bought at once; the supplier's price rose on the last bill, for those who
  see costs. Each limit is in `lib/buying.js`, ODD.
- **No number is given where the files don't hold what it needs.** More went out than ever came in, one sale ever, under
  5 days of sales [sourced: lib/stock.js FEW], an order with no quantity, a count dated after today, or a supplier with no orders
  kept whose bills come by the month or cover several deliveries at once, bills by the box with nothing to say how many are
  in one, or sales with neither a quantity nor a price to work it out by. The item is named
  as having no number yet, with what is missing and a way to type one.
- **Seasons.** Last year is read as far ahead as the order has to last, never under 6 weeks. With under 56 weeks of sales [sourced: lib/stock.js SEASON_DAYS] the card says once that a busy or slow season ahead isn't in the numbers.
  With more, an item is one to check, ordered or not, where the same weeks last year were off by over 2.5 times their own swing [sourced: lib/stock.js SEASON]. Where it is less clear and would change what is ordered
  now, it is named on the card. So is an item that sold 3 times today's pace [sourced: lib/stock.js COMING] last year in the weeks its order has to last or
  the weeks soon after, where what is on hand and ordered would not last. A season last year's own lines hardly show is not seen.
- "To check" shows only the lines whose number is in doubt. The rest stay ticked and are still ordered.
- An item left off is named where it is out before next week's order would arrive, or where it is left off only as long as a
  guess holds. An item is named under one heading. "Everything you counted lasts" is said only when it is true of every item.
- Making the orders works every line out again on the newest files. Where a number would now differ, the new one is shown and nothing is made.
- An order more than 7 days past that supplier's usual [sourced: lib/stock.js NEVER] is called overdue on the orders. Today calls it never came once enough orders are marked in to judge it (`lib/flow.js`). It still counts as on
  its way. A line that rests on one says so. An item left off only because of one is named, with "Order again" beside it.
- With no stock count it asks for one, and shows what each item sold since it was last bought. No number is made up.
- **How often a supplier is ordered from** is read from every order and bill of theirs, marked in or not. Where no order is on
  file and there are too few bills to say, a week is taken [sourced: lib/stock.js], and the screen says once above the
  orders that it is a guess.
- **An item counted and on no bill or order** is named with what is left, "none left" where it is, and that no file names
  who it comes from. Those that are ordered anyway are named once above the orders, and on no line.
- **A second sum checks each number** (`lib/crude.js`). It shares no code with the first: sales a day over the last weeks,
  the count, and what the bills brought read from their money, never from their quantity. Where the two are far apart
  [sourced: lib/crude.js FAR] the line is one to check, and says which two things disagree. On a line with an amount, far is ten times over or under. "Everything you counted lasts"
  is said only when the second sum agrees on every item. It catches a number that is far off, never one a little off.
- **The last guard shares nothing with either sum.** A line that asks for many times the most ever bought at once of that item, or
  comes to many times its largest bill, is never shown as sure [sourced: lib/crude.js GUARD]. Nor is one several times over both that
  most and the supplier's largest bill, where the item is billed often and the line asks for far more than ever came in a month.
  It says both figures, the most ever bought at once and what the line asks for, names the box size as the likely cause and links to where it is said. An item with a single bill is held
  to that bill. One never billed is held to the largest bill of its supplier.
- **A count in another unit than the sales is named** [sourced: lib/stock.js countFits]. Going back from the count by what came and what sold says how many were there
  each evening before a lot came. Many lots and weeks of it left every time, and it was likely counted in smaller ones; far fewer than none, and more was
  there than the count says. Where the sales name the case, a count that names no unit is asked about instead (above). Goods sold by the case on files that never name a unit can still pass unseen.
- Where the owner sends no purchase orders for a supplier, one line says goods that came and aren't billed yet aren't counted,
  and goods billed after the count may be counted twice. The screen asks in that supplier's block, once, how many days after the goods they bill (`bill_days`, none for the same day). A line says it too
  only where goods that may be counted twice would change its order several times over [sourced: lib/stock.js TWICE], or have
  some ordered where none is. It is then one to check and names no other quantity, since the one without them was seldom right. No more of them
  than is left now are taken to have been there, since the rest would have sold what nobody had.
- **Files that stop.** Where the newest bill or order is well past that file's usual days between two [sourced: lib/came.js
  OLD_FILE, QUIET_FILE], the line says what came or was ordered since is not counted, or no number is given. So does an
  item no bill or order names, once its count is over a day old.
- **Who it goes to** is whoever it was last ordered from, by an order or a bill. While that rests on one order the line says so,
  and so it does where the count sheet names a supplier the item was never bought from.
- **Costs and prices.** Someone who may not see both reads the same marks in words that give no price, share or ratio of one.
- A supplier nobody has given a time for is named, with a link to type the days. Items sold but not counted are named.
- A maker's materials are ordered from what its products use, once what each is made of is on file (`lib/made_of.js`). Everything on this page holds for them too.
- A count made after the last invoice counts, so a shelf counted on Sunday works with invoices to Friday.
- Once made, each order has its own Print or save, and Copy, which puts it on the clipboard as words for an email.

### Boxes and eaches

An item is counted in the unit it is sold in (`lib/units.js`). A supplier may bill by the box what the shop sells one
by one, so every bill, order, count and sales line is put into sold units before anything is added up or any cost is read. The
unit words themselves are in `lib/unit_words.js`, which the first file read on /start loads by itself.

- **No number until the unit is proven.** What one bought holds in sold units is known only where the bill or the item states it, the owner said it, or what was
  bought and what was sold and counted over the same stretch agree on it and on no other likely size [sourced: lib/units.js TWO, OVER]. Else it is asked. A dozen of a thing sold in
  pairs is twelve pairs or six, so the files settle it over two orders or more, or it is asked. A bill dated after the last sale is left out of the sum and
  takes nothing from what the others say. A size at which one would cost all it sells for is never taken on that sum alone.
- **Each line is read by itself,** by its supplier and its day, since a supplier changes from singles to cases between one
  bill and the next. Quantity, price and the line's total say together what it counts: where the total is the quantity times a hundredth of the
  price, they are single ones priced by the hundred, whatever the unit column says. A price by the hundred or thousand is never a box.
- **A material has no selling price,** so what was bought over a stretch is set against what was used and counted over the same
  one. Four bags bought and hundreds of pounds used can't both be pounds, so how much is in one bag is asked.
- **A pack is worked out in the unit the item is sold in.** A case of eggs sold by the dozen may be so many dozen or so many
  eggs. The one that comes out whole, costs less than it sells for and fits what sold is taken. Where two fit, or none, it is asked.
- An order has no price, so it is read beside the bill it was billed on, then beside how many are usually bought. One far
  smaller than usual, with no unit, is counted as it stands and is one to check, unless an ordinary order had just come.
- A bill with no amount has nothing to check itself by. It is read by what sold, and asked about where that doesn't tell.
- A unit column ("U/M", or a pack size after the unit), a pack column or a pack in the name ("box of" so many) is read where the file has one.
- Where it has none, two things show it: a cost several times the price, and over several orders a small part bought of what
  was sold (the limits are in `lib/units.js`, DEAR and FLOW). An item sold at a loss with as many bought as sold is one unit.
- An order with no unit and no bill that would last under a third of the days to the next one [sourced: lib/units.js SCANT]
  is asked about too. A month's bill for several deliveries is not taken for a box.
- Where it can't be settled no number is given. The orders screen asks how many are in one box, once an item, and keeps the
  answer (`box_of` in `setup.edits`; one where both count it the same way). It can be changed on the item, and the order line links there.
- **An answer the files contradict is asked once more,** with what the files show. The same answer again stands, and its line stays
  one to check while the files say otherwise. One no box could
  hold is refused, and so is a bill half a year after the goods [sourced: lib/ontology.js SENSIBLE]. "Put them back" stays after the last question is answered.
- **What one costs is the cost of one everywhere:** the item's page, what is kept, the alerts on Today, a quote, the pictures and a change
  tried on it. While the question is open none of them shows a cost or a margin, no alert is built on it, and the page says why.
- **Who may answer.** Only someone who may see both costs and prices, since trying box sizes would show a hidden cost. Anyone
  else reads that the owner can say it, and every other way in refuses it (`lib/access.js` TELLS).
- A credit by another unit than the item sells by, for loose ones or the empties, counts as it stands and is one to check.
- The order is in whole boxes. The line and the printed order say both, the boxes and how many are in one.

A sales or bill line with no quantity is worked out from its amount where the item's price that day divides it exactly, and
the card says how many lines were. Where it doesn't, the line is one to check, and with no price at all there is no number.

### What came and what is still to come

One file reads it for every screen (`lib/came.js`), by one rule for the owner's own purchase orders and the ones made here.

- **A bill says the goods came.** An open order a bill covers, from that supplier, for that item and on or after its day,
  counts only for what is left. Where the bill comes sooner than they usually take, the goods are counted as here and the
  shelf is said to be out "unless" they are; near the day of the count the line is one to check.
- **An order marked in came that day,** billed or not. Its bill is the one for as many, however late, unless an order still
  open has the better claim. One bill at the month's end can be for several deliveries. Where that supplier doesn't
  always bill late, a bill over 7 days after is said [sourced: lib/came.js LATE_BILL]. A supplier who bills at the month's end says nothing of the day the goods came,
  so a bill that may be from before the count is one to check. So does one who bills once a month on about the same day, in
  4 months or more, or who puts an item on two lines of one bill, bill after bill [sourced: lib/came.js SAME_DAY, OFTEN].
- **Two numbers are two sales, and two deliveries.** The same again on a number of its own always counts. It is asked about
  only where the customer doesn't order that way. One number there twice is counted once, until the owner says it is no
  repeat; one line of it twice counts twice and is asked about.
- **An order that says how many came** ("Qty Received", or a number under "Received") counts for that many, and the rest is
  still to come. A bill weeks late that fits one waiting order is that order's; where it only might be, the line says so.
- **One item under two codes.** Codes that differ only by a dash, a space or a leading zero are one item where the name is the same and the price is alike. Where
  the price is far apart they are not joined and the line asks. Two the count keeps apart stay two.
- **Money back.** A supplier's credit near what the item cost is goods sent back, one for a small part of it a price put
  right, and between the two a guess, said as one: goods from half up, money under it. The cut-offs are Claude's [sourced: lib/came.js CREDIT]. With no quantity on it nothing is
  taken off. A customer's credit with a quantity is always goods back, and marked where it is far under what they paid:
  their prices may be hidden from the person reading the shelf, and what is on hand may not hint at one.
- **A line dated after today counts for nothing,** and the screen names it and its line in the file. Where it is an order, and
  too few others say how often that supplier is ordered from [sourced: lib/stock.js FEW_ORDERS], their lines are ones to check.
  An order dated a year ahead that was marked in already is taken as this year's, and the line says so.
- **Two lines of one count add up;** a later count takes the place of an earlier one. Both are asked about where they could
  be the other: two counts a few days apart, two lines near each other. Codes match whatever their capitals and
  spaces, and dashes too where the name agrees. An order whose name matches nothing is listed as not counted.
- **The pace** is over the days an item has been sold, at least 7 days [sourced: lib/stock.js LEAST]: from its first
  sale where it is new, and without a long gap. New, back after a gap, gone quiet, or further off at this time
  last year than its weeks swing by themselves, the line says so.

`node scripts/trial/counts_bench.mjs` makes small shops at random with all of this in their files, works out the right
order from what really happened, and sets the app's beside it. The figures are of 2026-12-23, on 2,000 shops a column [measured] [count], `--from 8700001`: shops not looked
at while the rules were made. Their owners answer what is asked, truly. The right order reads how often a supplier is ordered from off every order, not only the ones marked in. `--units` adds
prices by the hundred and thousand, bills with no amount and suppliers who changed to boxes. `--trades` adds materials bought by the
bag and used by the pound, and goods sold by the dozen or the pair. `--before` leaves out boxes, blank quantities, part deliveries, new suppliers, second codes, late seasons and
files that stop. `--easy` leaves out late bills, two days running and second counts too:

| Of the made-up shops | With all of it | `--before` | `--easy` | `--units` | `--trades` | Basis |
|---|---|---|---|---|---|---|
| Every quantity right, to the unit | 30.6% | 37.1% | 48.5% | 28.3% | 23.3% | [measured: on invented shops] |
| Wrong or left open somewhere, and said so | 62.1% | 54.9% | 43.4% | 64.5% | 71.2% | [measured: on invented shops] |
| Wrong by any amount, with nothing said anywhere | 7.3% | 8.0% | 8.2% | 7.3% | 5.5% | [measured: on invented shops] |
| The same, counting only what is said on the line itself | 14.1% | 15.3% | 14.6% | 13.1% | 10.3% | [measured: on invented shops] |
| Wrong by a tenth or more, with nothing said anywhere | 3.3% | 2.9% | 3.0% | 3.5% | 2.9% | [measured: on invented shops] |
| The same, counting only what is said on the line itself | 8.4% | 8.9% | 8.6% | 8.1% | 6.4% | [measured: on invented shops] |
| Wrong by a quarter and a case, with nothing said anywhere | 1.1% | 0.6% | 0.4% | 1.4% | 1.3% | [measured: on invented shops] |
| The same, counting only what is said on the line itself | 4.3% | 4.1% | 4.0% | 4.3% | 3.5% | [measured: on invented shops] |
| Right items with "Check the number" or named as open | 35.8% | 33.3% | 30.3% | 37.0% | 38.5% | [measured: on invented shops] |
| The same, with what is only in how it was worked out counted | 42.2% | 40.2% | 38.0% | 42.9% | 44.1% | [measured: on invented shops] |

These shops carry far more trouble than a real one. `node scripts/trial/ordinary_bench.mjs` makes the plain kind and holds
the orders to a bar (`docs/build/PROVING.md`). What is left silent is mostly what no file says: a supplier changed
since the last bill, goods in that are not billed yet, a season last year's lines hardly show, and an item within a day or
two of its reorder point, where a small difference in how long a supplier takes is the difference between an order and none.

**Statements.** Not made on any screen since 2026-12-31: they chase a customer for money, which is not the offer (`docs/build/GAPS.md`). The code and
its tests are kept. Every open invoice of that customer, with what is left to pay on each. A part payment is taken off, and so
is a credit still open. How many days late each is, and what is past due in all, are counted to the last day the files
speak for, as on the screen, and the page names that day. Where two customers' invoices share a number, what is left goes to the one of the same amount, and to neither
when that does not tell them apart. A credit the files say nothing of is named on the screen and not taken off. One
with nothing open gets no page, and the screen says how many were left off. The page says a payment the files don't show is
not taken off.

**On every page** one box, "Your address and phone", prints under the business's name and is kept for the next time
(`setup.paperwork.from`). Only someone who may change what is on file (an `edit`) has the box. It tops a single packing list, quote or statement too. The foot of each sheet says what it
belongs to, since a long order prints on several.

Every set is logged (`paperwork_made`, `paperwork_taken_back`) with the role that made it. The last 60 sets can be opened again to print, and the last 300 purchase orders are kept [count] [sourced: lib/paperwork.js MAX_RUNS_KEPT, MAX_ORDERS_KEPT]. One set holds 100 pages at
most, and one order 200 lines [count] [sourced: lib/paperwork.js MAX_PAGES, MAX_ORDER_LINES].

## Writing a quote (`lib/quote.js`)

A customer's page has "Write a quote": the owner says what and how many, a line for each, and leaves the prices empty.

- Hubris fills each price from the one agreed with that customer for that day, or the last one they paid, and says which
  under the line. The owner's own price stands, with what they pay said beside it.
- A price this customer never paid is never guessed. The box waits, with the owner's last price to anyone beside it.
- "Last paid" is a sale: never a credit, a return or a free sample. Where the file's unit price does not make the line's
  own amount (per hundred, a discount), the amount over the count is used and the line says so. A price with a part of a
  cent is read as the file wrote it (`unitExact`, lib/importer.js).
- An agreed price keeps its item's code, so it stays with that item when an invoice renames it.
- A price Hubris filled for one item or day is never kept for another. Change either and it is looked up again. The
  owner's own price stands, after a second look when it moves to another item.
- Where two of the owner's items share a name, Hubris asks for the code and picks neither.
- An item prints as this customer's own invoices call it, since its latest name can be another customer's wording. One
  they never bought has a note to check the name. A line that prints with a code, or was typed as one, is shown as it
  will print before it is kept.
- A price below the owner's last cost is said under its line. A bill off paper or a connection is kept to the
  cent (`lib/unit_cost.js`), so a price inside that rounding is not called below it. None of these notes print.
- A day more than a year from today is asked about, never kept.
- Work that is no item of theirs ("cut to length") prints as they wrote it, at the price they set.
- "Keep and print" keeps a quote only once each price has been on the owner's screen. It then opens as the page to print,
  and its lines stay on the map (`quote_line`), logged as `write_quote`.
- A role that logs quotes and sees prices can write one (`docs/build/ACCESS.md`). Without costs, they are not told a
  price is below one.
- Two quotes, or a quote and an action, kept at the same moment are both kept, each quote with its own number.
- A quote holds 40 lines at most [count] [sourced: lib/quote.js MAX_QUOTE_LINES]. All of a business's quotes together
  hold 5,000 lines [count] [sourced: lib/ontology.js maxEntered]. Past either, it is refused whole and nothing is cut.

## What the owner sees

- An order's page has "Print packing list", a quote's has "Print quote", a customer's has "Print statement", a job's has
  "Print job sheet".
- The page as it will print, with the owner's business at the top. Hubricon's name is not on it.
- Beside it, never printed: what is missing (a line with no quantity), what was left off (a credit, another customer's line under the same number), and the lines of
  the owner's file it rests on.
- A packing list past 500 lines is refused, so none is cut short in silence [count] [sourced: lib/document.js MAX_DOC_LINES].
- The PDF is made by the browser's own print window, so no service sees the document and there is nothing to pay for.
- Hubris sends it to no one.

## Not built yet

- **Changing a quote once it is kept.** Today the owner writes it again.
- **A document from the owner's own words.** Nothing makes one yet.
- **The business's logo.** It is not on file, so the top of the page carries the name and the address the owner typed.
- **An order's own changes once made.** Today the owner takes it back and makes it again.
- **A letter or a form of the owner's own**, filled in their own layout.

## Next action

- Let the owner change a quote once it is kept.
