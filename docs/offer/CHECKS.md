# The checks: forty books, mapped to what Hubricon runs

> **Superseded 2026-12-12.** The connector is now nine building blocks on one data model (docs/build/FDE.md, "The connector's building blocks (2026-12-12)"). The tools this page names were removed from it, with their code and tests, including lib/checks.js and lib/deal.js; git keeps them. Kept as the record of what was built.

Hagen, 2026-12-01: "The problem with the business remains, its not worth $1000/mo. But I found ideas
that might make it." He pasted forty ideas, one per operations or pricing book, and asked for all of
them to be built, "worth the money & compute".

This file says what became of each. Each idea was built where the owner's own files can carry it:
the bank statement, the invoices, the invoicing export with customer names, or a few numbers the
owner types. Where an idea needs data the owner does not send, or needs Hubricon to act inside the
owner's accounts, this file names what it needs. Hubricon changes nothing in an owner's accounts
(lib/mcp/server.js, the instructions).

**The list's figures are not used.** The pasted list states outcomes such as "cutting changeovers by
30–50%", "$5,000–$25,000 of overdue cash in week one" and "raising average deal size by 22–35%".
None names a source, so none appears in code, on the site or in a connector answer. Each check uses
the book's idea and the owner's own numbers only (docs/history/HUBRICON.md, the honesty rules).

## Where they run

- **`every_check`** (connector 1.10.0, `lib/checks.js`): eleven checks on the files on hand. Each
  check either finds money and names the lines, gives a number worth knowing, says it ran clean, or
  names the file or number it needs.
- **`check_a_deal`** and **`can_i_afford_this`** (`lib/deal.js`): a job or a buyer's ask before the
  owner says yes, and a big payment against the owner's own worst month.
- A payment made twice and a job billed at many prices each carry a proposal for the referee,
  checked against the rules a call must meet and against the owner's own lines, like
  `money_moves`'.

## The forty

| # | Book | Idea | What runs | What the rest needs |
|---|---|---|---|---|
| 1 | Church, *The Proper Distribution of Expense Burden* (1908) | Fixed costs carried by the work | `every_check`: fixed costs per job, and the jobs billed below them; `check_a_deal`: the full-cost floor | Square footage and machine hours per product |
| 2 | Taylor, *The Principles of Scientific Management* (1911) | Fewer changeovers by sequencing | Not built | A production or pick queue with setup times |
| 3 | Beckman, *Credits and Collections* (1924) | Terms by how each customer pays | `every_check`: customers who pay late every time (needs a paid-date column); `money_on_the_table`: who owes, past due | Revoking terms automatically acts in the owner's software |
| 4 | Ohno, *Toyota Production System* (1978) | Pull, not bulk buying | The engine's inventory models, for Amazon and Shopify sellers | Daily stock counts from a contractor's shop |
| 5 | Gerber, *The E-Myth* (1986) | Daily cash against the work | `read_bank_statement`, the reading, `compare_months` (before) | Blocking a payment needs a bank feed and acting on the account |
| 6 | Nagle, *The Strategy and Tactics of Pricing* (1987) | Price by sensitivity; stop blanket discounts | `size_a_raise`, `what_my_changes_did` (before) | An order export with a discount column |
| 7 | Goldratt, *The Haystack Syndrome* (1990) | Price a deal on the cash it adds | `check_a_deal`: the cash floor, and the counter-offer in a full week | |
| 8 | Stack, *The Great Game of Business* (1992) | Find the money given away | `every_check`: credits given, with the biggest and their lines | Dollar limits on staff act in the owner's software |
| 9 | Maister, *Managing the Professional Service Firm* (1993) | Quoted against done | Not built | The estimates export beside the invoices |
| 10 | Reichheld, *The Loyalty Effect* (1996) | Catch a regular before they drift | `money_on_the_table`: regulars past their own usual gap (before) | |
| 11 | Hopp and Spearman, *Factory Physics* (1996) | Buffers sized to measured lead times | The engine, for importers (lateness spreadsheet partly read) | Purchase orders with two dates each |
| 12 | Wells, *Occupational Fraud and Abuse* (1997) | Pay each bill once | `every_check`: paid twice, with a proposal | Receiving logs, carrier weights and vendor bank details |
| 13 | Kaplan and Cooper, *Cost and Effect* (1998) | Profit by customer | `every_check`: the customers who carry the business | A cost per visit to net each customer |
| 14 | Corbett, *Throughput Accounting* (1998) | Cash per minute of the constraint | `check_a_deal`: what a job keeps an hour, against the owner's usual | Hours per job type, to rank every job |
| 15 | Dunn and Baker, *The Firm of the Future* (2003) | Fixed prices, not cost-plus | `every_check`: one price per job, with a proposal | Writing tiers into checkout acts in the owner's software |
| 16 | Kaplan and Anderson, *Time-Driven Activity-Based Costing* (2007) | Costs by the minute | `check_a_deal`: fixed costs by the hour from the statement | Minutes per task, and checkout surcharges |
| 17 | Crabtree, *Simple Numbers, Straight Talk, Big Profits!* (2011) | Gross profit per payroll dollar | `every_check`: month by month, payroll and card payouts spread over the days they cover | Hours from a timeclock |
| 18 | Michalowicz, *Profit First* (2014) | Set money aside before spending | Not built ("where the money goes" in the reading shows the split, before) | Owner pay and tax lines told apart, and an account to move money |
| 19 | Simon, *Confessions of the Pricing Man* (2015) | The price actually kept | Card fees in `read_bank_statement` (before) | Discounts and shipping subsidies per order |
| 20 | Abraham, *Getting Everything You Can Out of All You've Got* (2000) | Sell idle capacity | `every_check`: the slow months, with payroll per job | Offcut and surplus stock |
| 21 | Sugars, *Instant Cashflow* (2005) | Collect what is stuck | `money_on_the_table` (before) | An estimates export for stalled quotes; failed card payments |
| 22 | Brodsky and Burlingham, *The Knack* (2008) | Days to cash before signing | `check_a_deal`: days out of pocket, and the deposit that covers it | |
| 23 | Carpenter, *Work the System* (2008) | Fix the cause of remakes | `every_check`: credits given, biggest first | A return-reason column |
| 24 | Weiss, *Value-Based Fees* (2008) | Charge for urgency | `every_check`: weekend jobs at the weekday price | |
| 25 | Warrillow, *Built to Sell* (2010) | Custom work into standard kits | Not built | The specs of custom orders |
| 26 | Enns, *The Win Without Pitching Manifesto* (2010) | Paid samples and specs | Not built | A policy; there is nothing in the files to check |
| 27 | Kennedy and Marrs, *No B.S. Price Strategy* (2011) | A premium reserved tier | Not built | A policy; there is nothing in the files to check |
| 28 | Michalowicz, *The Pumpkin Plan* (2012) | Grow the best customers | `every_check`: the customers who carry the business | Hours per account |
| 29 | Warrillow, *The Automatic Customer* (2015) | Standing orders | `every_check`: customers who come back on their own | |
| 30 | Cunningham, *The Road Less Stupid* (2017) | Test a big payment first | `can_i_afford_this`: against the owner's own worst month, not assumed percentages | |
| 31 | Stark, *Hourly Billing Is Nuts* (2018) | Flat prices | `every_check`: one price per job | |
| 32 | Enns, *Pricing Creativity* (2018) | Three options on every quote | Not built | Writing quotes; can follow `check_a_deal` |
| 33 | Michalowicz, *Clockwork* (2018) | Exceptions only | Not built | Acting on the owner's behalf |
| 34 | Jarvis, *Company of One* (2019) | Prune channels | `every_check`: what the lead services cost | Headcount, for profit per person |
| 35 | Michalowicz, *Fix This Next* (2020) | One fix first | `this_week`, `money_moves` (before) | |
| 36 | Hormozi, *$100M Offers* (2021) | A stock-swap guarantee for wholesale | Not built | A wholesale account's sell-through |
| 37 | Mello, *Home Service Millionaire* (2021) | Quote fast, take a deposit | Not built | Sending quotes and charging in the owner's name |
| 38 | Martell, *Buy Back Your Time* (2023) | Hand off the admin | Not built | Doing the admin work itself |
| 39 | Walling, *The SaaS Playbook* (2023) | Failed payments recovered | Not built | A subscription billing export |
| 40 | Hormozi, *$100M Money Models* (2025) | First job pays for the lead | `every_check`: lead cost, a job won when the owner gives jobs per service | |

## Two rules every answer keeps

After five fresh graders scored trust at 2, 2, 3, 2 and 2, the same cause sat under every trust
finding: a check guessed what a payee was (rent, a supplier, a lender, a tech), then stated a
figure built on the guess as if it were read. Two rules answer it, for every trade at once:

- **Every assumption is shown.** `every_check` opens with how the statement was read: every line
  in one group (earned, payroll, parts and materials, fixed bills, loan payments, lead services,
  taxes, fuel and vehicles, card bills, moves between the owner's accounts, cheques, not
  classified), with what each group comes to a month and its biggest payees. The groups add up to
  the statement. A payee in the wrong group is put right with `reclassify: [{ payee, as }]`, and
  every check, and `check_a_deal`'s fixed costs and crew cost, run again on it.
- **Only figures read off the files are money found.** A payment made twice, the prices on the
  invoices and what was given back are ranked and can carry a proposal. A figure that rests on the
  reading (gross profit per payroll dollar), on a yardstick (10% on weekend jobs) or on a count the
  owner gives (jobs per lead service) is worth knowing, and says what it rests on.

Money in is read the same way: a lender's draw is never earned; an insurer that pays again and
again (a roofer's carriers) is paying for work; a deposit that bounced is taken off what was
earned; and `reclassify` takes money in as earned, loan or other. A truck or equipment note and
fuel are what the trucks cost, so they are in the price of a job; a working-capital loan is not.
A bill that rose and held is money found, read off the statement.

The afford test reads the statement day by day, never only at month ends: a payroll run and a
tax payment before the month's receipts can take the account lower than any month end shows. It
names the day of the low. Fixed costs are said by the hour when the crew's billable hours are
given, and a short job is never judged by an average over every job. A month that invoiced well
over what came in is money that came in late, never payroll that rose. A line-item export is
grouped into invoices by its invoice number. A correction that matches nothing is said.

Examples in the advice follow the trade the invoices name (lawn, pool, pest, cleaning, garage
door, roofing, electrical, plumbing, HVAC), never one trade's work offered to another's customers.

## What each new check counts

The rules are in `lib/checks.js`, each beside its check, and every answer names its lines.

- **Paid twice**: the same named payee and amount to the cent, twice within 5 days, when the
  statement shows that amount at most three times and no credit of that amount came back from
  that payee within 30 days. A bill paid on a steady cycle of 20 days or longer counts when it is
  charged twice inside one cycle, however often its amount recurs. Payroll, loans and lenders,
  fuel, card fees, moves between the owner's own accounts, cheques and other nameless lines,
  amounts under $25, round amounts under $100, and two payments naming two different account
  numbers at the payee are left out, and so are lead services (they bill per lead) and cities and
  counties (a permit per job). A supply house is held closer: nothing under $250, the same day
  only under $500. A refund of the same amount from the same company, under any of its names on
  the statement, means nothing is owed.
- **Fixed costs per job**: the charges that come back on their own at a regular interval, with
  payroll, people paid by Zelle or cheque on a schedule (most often techs, named so the owner can
  say otherwise), parts suppliers, lead services, taxes, loan and credit-line payments (debt,
  named apart) and charges that stopped before the statement ends left out, over the jobs a month
  in the months both files cover, counting an invoice for "(4 visits)" as four. Online lenders (OnDeck, BlueVine and the like) are loans, and a
  card issuer paid from checking (Capital One, Amex, Chase Card) is a card bill, never a fixed
  cost. Two payments of different amounts are not yet a fixed charge. Plan and membership
  billings (an autopay charge) are not jobs: the visits carry the fixed costs, and the plans are
  said apart. It needs 2 months of statement: on a shorter one, rent and insurance
  show once and are never read as fixed, so the check and `check_a_deal` say so instead. A number worth knowing, never ranked as money to win, because a tune-up sold to
  find repairs is paid for by the repairs.
- **The invoices' shape**: the checks that count or price jobs refuse a line-item export (a tenth
  or more of rows are Labor, Trip charge, Parts, Tax and the like) and a file whose descriptions
  read like customer names. Since round 1 of the fresh grader, an export whose only description
  is the customer column is kept with "Invoice (customer name not kept)" on each row, so the copy
  holds no names and reads back as naming customers; copies kept before then are read from their
  rows. A description column that holds people's names ("Nguyen, Robert") is read as a customer
  column on upload and never kept.
- **Yearly figures**: from 3 months of file, a year at the file's pace, marked as an estimate;
  under 3 months, the file's own span only.
- **One price per job**: a job done 6 or more times at 3 or more prices around a usual price (the
  most common price on over a third of them, under half the prices one-offs, the highest no more
  than 2.5 times the lowest). The move is a floor at the job's own middle price: only the jobs
  below it move and the higher prices stay, so the figure is what the move as worded adds and is
  never below $0. One finding, every job in a table. Installs quoted per house, refrigerant by the pound and work of very different sizes
  under one name are left out and named. Every job over $250 a year is shown, up to eight.
- **Weekend price**: service-sized jobs (a weekday middle within the lower three quarters of all
  invoices) dated on a weekend whose middle price is within 2% of the same job's weekday middle or
  below it. Memberships, plans, scheduled big work (a repipe dated on a Saturday) and jobs already
  sold as after-hours or emergency work are left out. A shop whose Saturdays run like a weekday
  (half a weekday's jobs or more) has only its Sundays read, and the answer says how many Sundays
  already carry an after-hours charge. A job billed on a set day each month (the month's first or
  last) or whose name counts its visits ("(4 visits)") is a bill's date, never a day worked.
- **Credits given**: amounts below zero in the invoices, and invoices written off as bad debt, said
  apart, with what their own descriptions say (a blank job column falls back to the next text
  column, Summary or Memo). A written-off invoice is read as billed (the work was done) and given back, and the kept
  copy says so on its line.
- **Gross profit per payroll dollar**: each payroll payee's runs, and a card processor's payouts,
  spread over the days since that payee's one before (a payroll service's fee and tax deposits to
  the IRS or the state are not runs, and payroll under a tenth of money in is never read as the
  crew's), so a month with three biweekly runs or five weekly payouts does
  not look worse or better than it is. The yardstick is the owner's middle month, never the best.
  Only months whose payroll rose above the middle month's count as money found; months where the
  work fell and the crew held are the season, said as worth knowing, since keeping a crew through
  them is a choice the statement cannot judge. The second of a payment made twice is never counted
  as materials. A named person paid by Zelle or the like every week or two, whatever the amounts,
  is counted as payroll and named, unless the owner says they are not wages
  (`not_payroll_payees`, for the owner's own draw); others count once named (`payroll_payees`).
  A crew hired since (a seasonal crew) never drops the months before it. Money in includes any
  sales tax collected, and the answer says so.
  The answer names the suppliers it counted (supply houses the bank cuts short, "SUPP", "DIST",
  "WHSL", and the electrical and plumbing houses included; `materials_payees` adds to them), the
  people paid on a schedule it did not, what the statement pays by cheque and card bill (parts
  bought that way are not in materials), the deposits it left out of money earned (an insurance
  claim, a rebate, a refund), and the deposits far bigger than their payer's usual, which stay in
  (a batch of customers' cheques looks like a truck sold) and are named so the owner can say.
- **Lead cost**: payees that are lead services or ad platforms, by the payee or by the line
  ("GOOGLE *ADS…" is keyed as Google). What they cost is worth knowing; it counts as money to win
  only when the owner's own count of jobs per service shows a job won costs more than an average
  invoice brings in (installs and builder work included, the most generous test, and said so).
  Each service with a count gets its share of an average invoice. A service last charged over 45
  days before the statement ends is said apart as stopped. A service charged one amount on a steady
  cycle is that amount a month; any other is its average over the months it was paid, with the last
  90 days' rate beside it. A count that matches no service
  is said, never dropped.
- **Slow months**: whole months that invoiced under two thirds of the busiest month's dollars (one
  invoice can be a month of visits, so invoices are never counted), from 6 whole months.
- **Best, returning and late-paying customers**: from the export with names. Builders and other
  business accounts, and customers billed for one job in 4 or more months (already on a
  schedule), are not counted as customers who come back on their own. Late payers need a
  paid-date column, and are measured from the due date when the export has one.
- **Can I afford this**: every dollar that leaves the account counts, owner draws and moves to
  savings included; loan draws are not money in. The payment is tested on the day it is paid, then
  against the worst run of one to three whole months and this month and the next two as they ran a
  year ago. Under 3 whole months, or with no statement and no worst month given, it vouches only
  for the day of payment, and it always says the most that can be paid now. Coming months the
  statement does not hold a year back are named as not tested. A charge that started since (a new
  loan's payments, a new fixed bill, never wages, a supplier, a lead service or a payee already
  charging under another amount) is added to every month replayed from before it; a lender's deposit in the last
  120 days is named as money owed back; under 6 whole months the most that can be paid is not said. The statement on file is read
  unless the owner's AI says not to; a passed CSV's Balance column gives the balance.
- **Check a deal**: `quantity` prices many of one job (a builder's 20 installs), with the share of
  a month's billable hours they take; `per_month` starts them a month apart and `rough_in_percent`
  bills part of each half way through, so the days to cash follow a builder's real schedule.
  Labor on a job over 14 days is paid every two weeks; permits and other costs land beside parts.
  Without `cost_per_hour`, it is estimated as the statement's payroll a month (techs named in
  `payroll_payees` included) over the billable hours given; in a full week without
  `usual_per_hour`, the usual take an hour is estimated from the statement's whole months. Both
  are said to be estimates. `job` puts the price against the owner's own middle price for the same
  job on the invoices, a visit against a visit when the job's name counts its visits, and refuses
  when the invoices bill the job in parts (a deposit and a final). "Back above zero" is the day the
  running total climbs back for good.
- **Prices before tax**: an export with a subtotal and a tax column is read at the subtotal, as
  prices are quoted, and says so.
- **Line numbers**: bank line numbers are those of the copy Hubricon keeps, sorted oldest first,
  and the answer says so; each finding also gives its date and amount, which `get_lines` finds.
- **One payee per company**: a bank's trace code on the end of one or two lines ("SCP
  DISTRIBUTORS PAYMENT KJSXAGE") belongs to the payee with three or more lines under the rest of
  the name; a name the bank cut short ("FERGUSON ENTERPR") is the one longer name it starts.
- **Discounts**: a discount column on the invoices is read as a discount given, counted apart
  from credits and write-offs. A job billed each month under its month's name ("Weekly Pool
  Service - Nov 2025") is one job.
- **Savings and the owner's own money**: in can I afford this, money moved to or from a savings
  account is left out both ways (savings is a reserve); a Zelle from the account holder (named on
  the statement's ACH lines) is money moved in, never money earned.
- **Regulars**: an install, a replacement or a system is a one-off, never a visit a regular
  makes; what a regular brings a visit is their middle visit.
- **Short files**: under 60 days of statement, a bill that rose and two tools doing one job say
  they cannot be told.
- **The other tools agree with every check**: money moves lists a payment made twice as its
  firmest move, from the same check; money on the table takes the invoices as `invoices_csv`, as
  the other tools do; a price raise most customers paid is a raise though a few kept the old price,
  and no raise is proposed on rows with no job named; the cut list never names a charge that has
  stopped.
- **A bill whose amount moves**: one payee charged once a month at amounts that come again
  (workers' comp billed on payroll, a lead plan sized by season) is one bill at its last amount,
  never a charge that "stopped" and another that started. A loan or credit line paid down is never
  a charge stopped; a charge that both started and stopped inside the file is named as having run
  part of the file, with no saving counted; a charge is called stopped only after three payments.
  Every series of one payee still paid (three truck notes to one lender) is a fixed cost.
- **Chargebacks** (and their fees) are a customer's dispute, never a card fee, and no new rate is
  proposed on card fees under $50 a month.
- **The owner's family**: the holder's last name, or the family name a business is named for
  ("INDN:BOYD RIDGELINE ROOFIN"), marks a Zelle to it as the owner's draw (a spouse included),
  never wages and never a payment made twice. A payee named as a crew is labor, paid whenever.
  Cheques with no payee at one amount every week or two, four times or more, are wages by cheque.
- **Paid twice, read tighter**: a crew paid per job by Zelle or cheque, a set price in whole $25s
  under $1,000 to a payee paid often, and three or more payments on one even gap (a draw every two
  weeks) are never paid twice unless the same day; a round amount under $100 on a steady monthly
  cycle is a subscription, and two inside one cycle are caught.
- **Jobs priced by size**: a size in a job's name ("38 sq", "180 lf", "6 pallets") is not the
  job: the sizes are one job, "(priced by size)", with its middle price per unit. No raise is sized
  on it or on a job with no usual price, in every tool; check a deal compares by the unit when the
  job names its size, and asks for the size when it does not.
- **Raises across tiers**: one job at several customers' prices raised together is a raise, read
  at the cleanest month; the one-price floor counts only the bills since the owner's own raise, and
  a seasonal job's year is the months it is billed. A raise on a seasonal job is graded in its
  season, and a "before" that falls in the off season says so.
- **Seasons**: money in ahead is the lower of the last 13 weeks' pace and the same days a year
  ago, when the file holds them, both named; loan and credit-line draws are never money in. A
  supplier's share of money in says the two halves are different times of year. A last month whose
  month-end bills have not landed yet is left out of the slow months, and said.
- **Customers**: late payers are ranked by the cash kept waiting (dollars late times days late);
  a roofer's insurer-paid jobs get the carrier's paperwork as the fix. Customers left out of "came
  back on their own" are named by why (a plan, a schedule, an insurance claim). An export whose
  description is "Name - address" reads the customer from it.
- **Invoices**: a sales-tax line in a line-item export is not the job's price; a round billed in
  one batch on a Sunday is the day the bills went out, not weekend work; a CRM and a job-photo app
  are not two of one tool. A lead service named longer than its payee ("Google Ads") is matched,
  and one that stopped is said to have stopped.
- **Supply houses and doubles**: a payee bought from often at varying amounts hides no fixed bill
  in a few near-equal orders (only the same amount to the cent, 4 times or more); a payee still
  paid near the file's end, at any amount, has not stopped; a bill charged twice stays one bill in
  its series. "Not paid since" counts the charges that would have come, at the last amount.
- **Account numbers**: two payments naming two IDs at one payee are two accounts, unless the
  payee's lines show the ID is a reference that changes every time (three or more, never repeated).
- **No payroll service**: sales tax, franchise tax and the owner's estimated income tax (an IRS
  line in the holder's name, or one half again the usual deposit on the 15th of January, April,
  June or September) are never payroll tax; a correction saying a payee is not payroll reaches the
  month table. Cheques with no payee at about one amount (within 12%) every week or two are wages.
- **The holder's name** stops before the bank's own tags ("TRN:"); a person paid the same twice,
  10 to 16 days apart, on a file under two months is paid twice a month, never paid twice.
- **One reading across tools**: read_bank_statement and the cash forecast call people paid by
  Zelle or cheque every week or two payroll and the family's Zelles draws, as every_check does,
  and name a lead plan as leads, never fixed. A correction on a card bill is said not to apply,
  and why. Fixed costs count only lead services still paid, and the family is never wages there.
- **Customers**: a line-item export that repeats the invoice's total on every line counts it
  once. Regulars are read service by service: a plan still on its own schedule, or a service out
  of season (barely billed in the same weeks a year ago), is not gone quiet, and a quiet service is
  valued at its own price and pace. Bills merge into one visit only when they are one job's.
- **Prices**: prices on one even step of a third of the lowest or more (a call fee and an hour)
  are priced by the hour, never held to one price. A job priced by its size that brings in more
  than any other gets its raise by the unit ("Interior repaint, a room: $896 → $963, at 33.6
  rooms a month"). size_a_raise with from_upload uses the invoices on file when no price list was
  sent. A point-of-sale export's gross sales are read before tax, as they are.
- **Money owed**: a balance over 90 days past due is in the high end of the range only, never
  the middle.

## What would add the most next

Two exports would let more of the forty run: the **estimates export** (Maister, Sugars' stalled
quotes, Enns' three options) and **hours per job type** (Corbett's ranking, Kaplan and Anderson by
the minute). Both are worth asking for on calls before building.

One feynman-red-team pass (2026-12-01) said "fix first" with twelve findings. All twelve are
fixed, each with a test: a customer-named copy read as job names, line-item exports, cheques and
refunded payments called paid twice, a payment judged affordable while the account went below
zero that day, ranges that did not start at $0, yearly figures from five weeks of file, lead
spend ranked as money to win, payroll wording that said "held" when it rose, months the spread
series did not cover, suppliers counted as fixed costs, overlapping figures, and "It pays" said
without fixed costs. None of this is graded by a fresh grader yet. The connector's other tools reached 4 of 5 on every
score only after ten graders (docs/mcp/PLAN.md); these three should go through the same before any
claim is made about them.
