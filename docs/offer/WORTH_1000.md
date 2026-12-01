# Worth the fee: the features, ranked, and what the loop builds first

Hagen, 30 Nov 2026: "the issue is the service itself... create a service worth that much money. while still giving them what we've already built... What features will make it worth $1,000 a month?" (Hagen, message to Claude Code, 30 Nov 2026, as relayed word for word in the planner's brief) [sourced: Hagen, 30 Nov 2026]

The buyer: the owner of a small DFW A/C (HVAC) contracting business who answers his own phone, decides alone and pays $1,000 a month by card [sourced: docs/loop/SCORECARD.md, the buyer every grade is held to]. This spec sizes a shop of 2 to 10 trucks [inference: the band in the planner's brief] [count]. The fee is Hagen's and does not change here.

Five agents answered separately on 30 Nov 2026 (offer, first customers, strategist, engineer, statistician); none saw another's answer. Their memos are not in the repo. What they found, where they disagreed and what was decided is below. The red team reviewed the draft twice; its fixes are in.

Every dollar here is sourced or inference. None is measured on a real shop yet.

## The answer

The price raise lands near the fee because it prices the smaller part of the business. Most HVAC jobs are repairs, but repairs bring in under a third of the money: repairs were about 88% of HVAC jobs in a first quarter (the article names no year), and 31.3% of HVAC revenue in Q4 2025 [sourced: Housecall Pro, State of Home Service Spending 2026, Housecall Pro customers' jobs, via ACHR News, 29 May 2026; baseline: none, these are shares, not gains]. The two shares come from different off-season quarters and from shops on Housecall Pro; a DFW summer, and shops without software, may differ [inference]. A raise on service prices touches that third.

The money that clears the fee is **replacement systems he already priced or will soon price**:

- the quotes he gave that never closed, and
- the customers whose repair history says the unit is dying.

One replacement job is worth about $2,800 of gross profit to a small shop [inference: a $7,000 ticket at a 40% margin, both assumed]. The ServiceTitan average for Texas is higher, $13,050 a job, but it comes from shops on ServiceTitan and is "not nationally representative" [sourced: ServiceTitan, HVAC replacement cost by state, 18 May 2026, 2025 invoices].

So **one extra replacement closed every 2.8 months covers the fee** [inference: $1,000 ÷ $2,800 = 0.36 closes a month]. A 5% raise does not cover it; a 10% raise kept without losing jobs would, and his invoices grade whether the jobs were kept [inference: see feature 6; baseline: his prices today].

Three agents put a replacement list first (first customers, strategist, engineer), and the offer architect sized it the largest row [count]. The offer architect and the statistician would build money owed through to paid first, because its dollar lands in days and is the easiest to grade [count]. Both are in the build order: the quotes list first, then the grader that proves what any list brought in.

## The features, ranked

Dollars are per month for a 4-truck DFW shop, an assumed typical small shop, gross profit unless it says otherwise [inference] [count]. The inputs are assumptions, replaced by his own numbers on the call: 10 replacement proposals a month, a $7,000 ticket, a 40% gross margin on installs [inference: all three assumed; the 40% margin has no source] [count].

### 1. Quotes he gave that didn't close

- **Dollars:** $0 low, about $933 if one extra closes a quarter, $2,800 if one extra closes a month [inference: $2,800 per close].
- **Why the pile exists:** contractors close 43% of their install jobs [sourced: ACCA and Farmington Consulting, Contractor of the Future, over 1,000 contractors, via ACHR News, 10 Feb 2026], so about 5.7 of his 10 proposals a month go unsold [inference: 10 × 57%] [count].
- **Why following up pays:** ServiceTitan says its data shows "only 37% convert immediately" (ServiceTitan, Follow-Ups webinar recap, 17 Apr 2026) [sourced: the same page; it names no dataset or sample]. Among contractors surveyed across 20 trades, 39% of thriving and 42% of surviving businesses reported an extra 1 to 15% of revenue from following up unsold estimates, against 23% of struggling businesses [sourced: ServiceTitan 2025 Residential Trades report, via ACHR News, 23 May 2025; self-reported, all trades; baseline: none, shares of businesses] [count].
- **On day one in winter:** last summer's unsold quotes are a backlog he can work now [inference].
- **How his data reaches it:** typed on the cold call as one line per quote, name then amount, in the typed form `/money` already reads, with the quote marker the first build job adds; a photo of his estimate pad or quote book (to build, and to be named in the privacy policy first), read the way statement photos are read; later, forwarded quote emails (not built). An estimate pad prints no balance, so the list is shown back to him on his phone as "the quotes you told us" before anything is sealed.
- **Builds on:** `/money` (typed lists, one-tap texts from his own phone), the call link, `money_on_the_table` in the MCP connector. `lib/money.js` drops an estimate only when its status reads exactly Estimate, Quote or Declined (the `UNBILLED` rule), or when its Type is Estimate in a file that also holds Invoice rows (`SALE`). An estimates-only export is not recognised today: a quote with status Sent lands on money owed (tested on an invented file, 30 Nov 2026), and quotes with only a Type column are read as billed visits.
- **Smallest first version:** a third list on `/money`, "Quotes that didn't close", largest first, each with a short check-in text in his voice. No scarcity claim and no invented deadline in the text. A quote never lands on the money-owed list.
- **How the Record grades it:** see "How the Record grades the dollars".

### 2. Dying units turned into replacement quotes

- **Dollars:** $0 low, about $933 if one extra replacement a quarter comes from the list, $2,800 if one a month [inference: $2,800 per close].
- **Why the pile exists:** the average HVAC repair is about $1,200, and of homeowners not planning to move, 69% live in homes more than 20 years old [sourced: Housecall Pro, State of Home Service Spending 2026, via ACHR News, 29 May 2026]. ENERGY STAR lists a unit more than 10 years old as a reason to consider replacing it [sourced: ENERGY STAR, When to replace, read 30 Nov 2026].
- **The rule, first version:** a customer billed for two or more repair visits in 12 months, counting only visits whose job text reads as a repair, never a tune-up, maintenance visit or install; or a system he says is 12 years or older (12 years, not ENERGY STAR's 10 years, so the first list is short; graded, then moved) [inference: the rule is ours, to be graded].
- **Why the exclusions:** a plan customer gets two tune-ups a year [inference], and an install billed as a deposit and a final more than 21 days apart reads as two visits [sourced: lib/money.js, ONE_VISIT_DAYS]. Neither is a dying unit.
- **How his data reaches it:** his invoices (an export, typed names, or invoice photos, to build); the age typed on the call, or later read from a photo of the unit's data plate that his tech texts. Date codes differ by maker, so a table per maker comes before any age is read from a serial number.
- **Builds on:** the visit grouping in `moneyOnTable` [sourced: lib/money.js]. That grouping keeps only the first invoice's job text on a merged visit, so job text is classified on each invoice before visits are grouped.
- **Smallest first version:** a list of repeat-repair customers, each with a text asking whether it is time to price a new system. The texts go from his own phone, so replies reach him, not Hubricon: the owner types each yes onto the quotes list.
- **Why it matters beyond dollars:** each graded line adds to a record of which units, by age and month, became replacements. That is the network asset (see "What compounds").

### 3. Money owed, pushed all the way to paid (built to the text; the grade is new)

- **Dollars:** cash back once, not monthly profit. Among US businesses of up to 250 employees, 59% have invoices more than 30 days overdue, and those with unpaid invoices are owed $17.7K on average [sourced: Intuit QuickBooks, Late Payments Report 2026, page read 30 Nov 2026; industries not named, not HVAC-specific] [count].
- **Where it is large:** residential A/C is mostly paid at the truck, so this is largest for shops that bill builders, property managers or home warranties [inference].
- **How his data reaches it:** typed on the call (built), an export (built), invoice-screen photos (to build).
- **Smallest next version:** the grader in the second build job below, which turns "texted" into "paid".
- **Why it stays first on the call:** its dollar is the cleanest to grade (money paid on a named invoice), and it lands in days, not a season.

### 4. Three options on every replacement quote

- **Dollars:** $0 low, $1,400 high [inference: 10 proposals × 5 more points of close rate × $2,800].
- **The evidence:** contractors offering four or more options close 52% of the time, against 42% for one to three options [sourced: ACCA and Farmington Consulting, via ACHR News, 10 Feb 2026; baseline: contractors offering one to three options]. That is an association across contractors, not proof that adding options causes the gain.
- **How his data reaches it:** his price list on `/start` (built) and his quotes from the quotes list.
- **Smallest first version:** a sealed move to quote a good, a better and a best system on his next replacements, graded on his close rate before and after. At one shop a 5-point change cannot be told from chance in under about 13 years (about 1,550 proposals before and after, for a two-sided 5% test at 80% power [inference: standard two-proportion sample size]), so the grade is "Forecast check" only and its dollars are never counted until pooled across shops under the network consent [count].

### 5. Pre-season tune-up win-back and plan signups (Feb to Apr and Sep to Oct)

- **Win-back, gross profit:** $0 off-season and $0 if nobody extra books. About $200 to $300 a month averaged over the year if 4 to 6 in every 100 of 400 past customers book beyond what a held-back group books [inference: 16 to 24 extra visits a campaign × $150 a visit × a 50% margin × 2 campaigns ÷ 12 months; repairs found on the visits would add to it] [count].
- **Plan signups, gross profit:** about $40 to $150 a month from one campaign's signups, for the year they run [inference: 5 to 20 signups × $180 a year × a 50% margin ÷ 12 months] [count]. Service contracts run $150 to $500 a year [sourced: Fixr, HVAC maintenance cost, updated 30 Jan 2026].
- **How his data reaches it:** past customers from invoices (export, typed or photos, to build).
- **Builds on:** the `quiet` list in `/money` and `textFor`. For an A/C shop, "regulars who stopped coming" is mostly empty outside maintenance customers, because people call when a unit breaks, often years apart [inference]. This feature replaces it for A/C with a season-timed list.
- **Never built:** plan billing and agreement management (field software sells those).

### 6. Price and service-call fee raise (built)

- **Dollars:** $615 a month at the 5% end of a 5 to 10% raise, with as many jobs kept [inference: 5% × an assumed $12,300 a month of repair and service-call revenue, the arithmetic `pricesModel` in lib/start.js does (RAISE.low × price × jobs a month); a cross-check from the rows above gives $686: $30,100 of installs a month at 68.7% of revenue leaves $13,700 in repairs; baseline: his prices today]. $1,230 at the 10% end [inference: 10% × the same $12,300]. It is money in, and with the same jobs at the same cost it is also gross profit [inference].
- **Its honest low is below $0:** jobs lost to the raise can take back all it brings in, and more, which is how `lib/mcp/moves.js` already states the range ("below $0 if more than" the break-even share "of these jobs go") [sourced: lib/mcp/moves.js, size of a raise]. It counts only if he raises, and his invoices grade it.
- **Best timed:** January, as "set your summer price".

### 7. Crept-up costs (built)

- **Dollars:** $0 to $200 a month [inference]. He passes most equipment rises into the next quote, so he reads this once [inference].

### Killed or parked

- A missed-call answering line: Hagen rejected it as too generic (Hagen, as relayed in the planner's brief, 30 Nov 2026).
- Agreement billing, dispatch, scheduling, invoicing, financing and automated campaigns: ServiceTitan, Housecall Pro, Jobber, Successware and FieldEdge already sell them, Housecall Pro at $79 to $329 a month billed monthly [sourced: Housecall Pro pricing page, read 30 Nov 2026]. Building them is competing.
- A standalone benchmark dashboard: ServiceTitan's Benchmark+ exists, in private preview for specific accounts [sourced: ServiceTitan help centre, Benchmark overview, read 30 Nov 2026].

## The value stack

Per month, a 4-truck shop, gross profit, money owed (cash, once) left out. Every cell is [inference] from the rows above [count].

| Feature | Honest low | Plausible | High | Label |
|---|---|---|---|---|
| Quotes that didn't close | $0 | $933, one extra close a quarter | $2,800 | [inference] |
| Dying units quoted | $0 | in the row above | $2,800 | [inference] |
| Three options on every quote | $0 | $0, association only | $1,400 | [inference] |
| Win-back and plan signups | $0 | $345 (the middle of $200 to $300, plus one campaign's plans at the middle of $40 to $150) | $450 | [inference] |
| Price raise, if he raises | below $0 if he loses more jobs than it pays for | $308, the middle of $0 to $615, as moves.js states a raise | $1,230 | [inference] |
| Crept-up costs | $0 | $100 | $200 | [inference] |
| **Total** | **$0, or below with a raise that loses jobs** | **$1,686** | **$8,880** | [inference] |

What the table says, plainly:

- **The honest low is $0, or below it.** A month with no extra replacement closed is worth about $615 only if he held a 5% raise without losing jobs (baseline: his prices today), and more in a campaign month. A raise that loses more jobs than it pays for is worth less than $0, and a month in which he does nothing is worth nothing [inference].
- **The fee is covered by one extra replacement every 2.8 months** [inference]. The plausible column assumes one a quarter from the quotes and dying-units lists together, about 1.7 times the fee [inference].
- **"Extra" means beyond what closes anyway.** That is exactly what the Record measures, below.
- **Crews set the limit.** An extra install in July may push out other work if his crews are full; its gross profit is extra only where the crews had room, most likely October to April. The call test asks how far out he is booked in summer [inference].
- **The rows are not independent.** The quotes and dying-units lists feed the same close rate, so the high column is the sum of each row's high case, not a total to expect [inference].
- **The three inputs decide it.** If his proposal count, ticket or margin is well under the assumed ones, the quotes rows shrink with them. The call test below logs them [inference].

## How the Record grades the dollars

Every move carries two figures (the statistician's rule):

- **Collected, never called direct.** Money paid on a sealed item: the invoice marked paid in his own app, or a deposit on a statement that ties to its printed balances (`lib/photo_statement.js`) that matches the item. For money owed, the amount owed within 30 days of the text; for a quote, at least 80% of the quoted amount within 60 days [inference: windows set here, before data]. Collected is not a grade kind in the terms: it says what was paid, not what the move earned. Before any wiring, a terms change (Hagen's) adds it to "How your Profit Record counts a dollar" (terms.html, 2026) as shown, never added.
- **The deposit rule.** Bank lines often carry no payer name: card payments arrive as processor batches and checks as a bare deposit. A batched or nameless deposit is never matched to a name. A deposit matches an item only when its amount is the only sealed amount of that size in the window; anything else waits for the invoice marked paid or for the owner to confirm it. A card batch net of fees, or a part payment under 80% of a quote, is never matched; those wait for the invoice marked paid [inference: the rule, set before data].
- **Caused, the lift over a held-back group.** The list is split by a seeded draw, sealed before any text goes. The held half is texted after the window, so the hold is a delay, not a denial. On money owed the delay can cost him collections on the held half, so the hold-back runs on money owed only where he agrees, as on quotes. At one shop's list sizes the lift is an estimate and is labelled so.
- **What is sealed.** A sealed item holds its line number, its amount and a salted hash of the name, never the name itself. Today lib/mcp/moves.js seals invoice line numbers, not name hashes, so the salted name hash is built at the seal before `lib/collected.js` is wired in [sourced: lib/mcp/moves.js, the money-owed move]. The owner's browser keeps the names. Grading by statement needs only amounts. Any change that would store names needs privacy.html rewritten and Hagen's yes first.

On a quote, the owner may not want a $7,000 job held back for 30 days [inference: the assumed ticket]. So for quotes the default baseline is his own word: he marks the quotes he has given up on, the list is sealed, and only those are chased [inference: a stated counterfactual, his word that these were lost]. It flatters the way the money-owed move's does. A figure graded against it carries the label *against your word that these were lost*, never *caused*. A held-back half runs only where he agrees to it.

At one shop, a caused lift is an estimate, not a measurement: the lists are too short for the lift to clear zero with confidence most months [inference: the statistician's simulation on made-up rates, not in the repo, so no figure from it is quoted]. Pooling the lift across shops is what makes it firm, and that waits on the lawyer's review of the network consent (O13).

**A flaw already shipped. The second build job builds the grader that replaces it; the switch, for new seals only, comes after the three jobs, and seals made before it keep the grade they stated.** `lib/mcp/moves.js` already leaves balances under 30 days past due out of the money-owed move, because counting them would flatter it [sourced: lib/mcp/moves.js, the money-owed move]. Above 30 days, it grades money owed and regulars gone quiet against the stated counterfactual that, without a text, they stay unpaid or stay away. That credits the text with every dollar that arrives, and late customers do pay with no nudge at some rate. It is labelled as stated, but it is a baseline chosen to flatter.

## What compounds

The features are copyable; field software sells most of them. Two things are not:

- **Who it reaches.** Only 31% of shops with fewer than five service vehicles use field-service software [sourced: ACCA and Farmington Consulting, Contractor of the Future, via PHCPPros, 2 Mar 2026]. Hubricon can reach the 69% of those shops without it through the phone and typed lines today, and through quote and invoice photos once those are read (to build); dying units need dated invoices, so for those shops they wait on invoice photos [inference: 100% less 31%] [count]. Adoption is higher among larger shops, so the reach thins toward 10 trucks [inference].
- **Who grades it.** A field-software vendor's dashboard counts the jobs its own campaigns touched [inference: not checked against any vendor's product]. The Record grades every dollar on the owner's own invoices and deposits, with the misses kept. Across shops and DFW summers, a graded record of which quotes and which units close, by age and month, is something a latecomer cannot buy faster than the calendar runs. It is pooled only as aggregates, and only under the network consent.

## Build order: the first three loop jobs

Each is one pull request into `loop/autopilot`. No page claims a dollar figure from them until a real shop's Record holds one.

1. **Quotes that didn't close, on `/money`.** `lib/money.js` keeps estimates as a third list instead of dropping them, read by status (the `UNBILLED` path), by type (an Estimate row in a Type column) and from an estimates-only export; `readTyped` takes a list kind so a typed line can be a quote; a new `textFor` kind, quote; largest first. The call link's and `money_on_the_table`'s files are not edited in this PR, but both read through `readCustomers`. The PR adds a test that `money_on_the_table`'s output is unchanged, byte for byte, on every existing fixture in lib/mcp/moves.test.mjs and lib/money.test.mjs. The one change it makes to their output is that an estimates-only export no longer lands on money owed. That fixes live behaviour and is named in the PR for Hagen's go. Done when, in tests on invented files, each of the three export shapes and a typed list produce the quotes list and its texts; an estimates-only export whose status is Sent, Open or Awaiting response, and one with only a Type column of Estimate, each produce the quotes list and nothing on money owed or gone quiet; no quote line ever reaches the money-owed list or its text; and `npm test` passes. An estimates-only file is known by a header that names estimates or quotes (Estimate #, Quote #, Estimate total, Expires) or by the owner choosing "my quotes" on the page.
2. **The grader, as a pure function.** `lib/collected.js` (new): given a sealed list (money owed or quotes), a tied statement and an optional invoicing export, it returns each item as collected, not yet, or unclear, under the deposit rule above, with the collected and caused figures kept apart and a seeded hold-back draw. No wiring to `/money`, the reading or the connector in this PR. Done when, in tests, a made-up statement grades to the cent; a batched deposit and two same-amount items are never matched to a name; a deposit equal to a sealed amount less 2.9% and $0.30, and a 50% deposit on a sealed quote [inference: an invented card fee and deposit for the test], both grade "not yet" or "unclear", never collected; and the draw is the same for the same seed.
3. **Dying units, quoted.** From invoices (export or typed), customers with two or more repair visits in 12 months [inference: the rule above], reading the job text and leaving out tune-ups, maintenance and installs, plus an optional age typed on the call; job text is classified on each invoice before visits are grouped, since `moneyOnTable` keeps only the first invoice's job on a merged visit; a list with a replacement check-in text; the owner types each yes onto the quotes list. Data-plate photos come later. Done when an invented export with a plan customer, a split-billed install and a true repeat-repair customer flags the repeat-repair customer alone, and a service-call bill followed within 21 days by a repair bill counts as one repair visit.

Next after those: carry the quotes list on the call link and in `money_on_the_table`; switch `lib/mcp/moves.js` to the grader for **new** seals only, with a test that a proposal sealed before the change keeps the grade it stated (the connector is live); the quotes move states its expected dollars over its first 30 days, as terms.html requires [sourced: terms.html, Before], or a terms change (Hagen's) allows 60 days for quotes; three options as a sealed move; the pre-season list by February, timed to the DFW spring.

## The call test, set before any call is logged

Ask on every answered call how many A/C quotes he gave this year that never closed, and roughly how much they were. Log the count and the dollars word for word, with his proposals a month, his usual replacement ticket, how far out he is booked in summer and, if he says, his margin.

Pass marks, fixed here before data [inference: set by the council, before any call is logged]:

- at least 1 in 3 owners who hear it names a number [inference] [count];
- of those, at least 1 in 3 types or says the names into the call link on that call [inference] [count];
- if, after the first 30 answers, the median owner names under 20 unclosed quotes this year or under $100,000 in them, the quotes rows cannot carry the fee and the ranking is reopened [inference: 4 extra closes a year at an assumed 1 in 5 chased quotes closing; 20 × $7,000 = $140,000, rounded down] [count].

## For Hagen: proposals only

The loop never changes the fee or the terms. These need Hagen's yes, and each would need, in the same change, the terms, the privacy policy's Billing paragraph, every page's charge line and the checkout code rewritten.

1. **Charge once money is paid on the list (the offer architect's, reworded by the red team).** The card is saved at checkout as now. The first charge comes when $1,000 has been paid to him on the list made together on the call (money owed and quotes), counted as collected under the deposit rule, within 30 days of checkout; if it has not by day 30, nothing is ever charged and the plan ends [inference: the proposal]. It says what it counts: money paid on the list, some of which might have come anyway; it never says the moves caused it unless the caused figure shows it. It counts what is paid by day 30 after checkout, whatever an item's own grading window. It is decided on the first bank statement or invoicing export he sends that covers day 30; if none covers it by day 45, nothing is charged and the plan ends. An item counts only when matched under the deposit rule or marked paid in an export he sends, never on his word alone, since here his word would set his own bill. The hold-back draw is sealed with the list, and the held half's payments count toward the $1,000 like the rest, so the hold-back never costs the first charge. [count]
   - Terms lines it changes: the plan starting "from the day your first sealed call is delivered" (terms.html, 2026); "14 days for the first call"; "Cancel before your first sealed call is delivered, and nothing is charged" (terms.html, 2026); "The fee does not depend on what your Profit Record measures" (terms.html, 2026) [sourced: terms.html, the card plan] [count]. Also terms.html lines 179 to 180, 186 to 188 ("On this plan the Record closes no month, because your fee does not depend on it" (terms.html, 2026)), 218 to 225 and 237; privacy.html, Billing; the `charge_line` fill on every page that carries it ("Charged when your first sealed call arrives" (index.html, 2026)); index.html "First sealed call within 14 days"; assets/start.js "Your card is charged the day your first sealed call is delivered" (assets/start.js, 2026); the charge trigger in lib/checkout.js and api/checkout-session.js [count].
   - Cost: no cash out. The first month is lost from shops that never act, and also from shops that act but collect under $1,000 in 30 days, which for a residential shop paid at the truck may be most of them in winter [inference].
2. **A conditional refund at day 90 (optional).** If he made every week's move, each logged in the Record, and under $3,000 has been paid to him on the list by day 90, the last payment charged before day 90 is refunded [inference: the proposal]. The conditions go into the terms word for word. It counts money paid on the list, not money caused. It is decided on a bank statement covering day 1 to day 90, which he sends to claim it. Items matched there count whether or not he confirms them. Worst case $1,000 per client who acted. It needs the line "No money-back guarantee" changed. [count]
3. **Rejected by the council:** an unconditional money-back, or next month free if a month comes in under the fee. The honest low, $0, or about $615 with a held raise, would trigger it most off-season months [inference].

## Sources

- Housecall Pro, State of Home Service Spending 2026, via ACHR News, 29 May 2026: https://www.achrnews.com/articles/166259-10-takeaways-from-housecall-pros-latest-survey
- ACCA and Farmington Consulting, Contractor of the Future, via ACHR News, 10 Feb 2026: https://www.achrnews.com/articles/165799-survey-reveals-strategies-to-boost-hvac-close-rates-by-double-digits
- The same study, via PHCPPros, 2 Mar 2026: https://www.phcppros.com/articles/22997-accas-contractor-of-the-future-study
- ServiceTitan 2025 Residential Trades report, via ACHR News, 23 May 2025: https://www.achrnews.com/articles/164632-from-surviving-to-thriving-lessons-from-over-1-000-contractors
- ServiceTitan, Follow-Ups webinar recap, 17 Apr 2026: https://www.servicetitan.com/blog/webinar-recap-follow-ups-101-back-2-basics
- ServiceTitan, HVAC replacement cost by state, 18 May 2026: https://www.servicetitan.com/toolbox/state-of-the-trades/trends/hvac-replacement-cost-by-state
- ENERGY STAR, When to replace: https://www.energystar.gov/saveathome/heating-cooling/replace
- Fixr, HVAC maintenance cost, updated 30 Jan 2026: https://www.fixr.com/costs/hvac-maintenance
- Intuit QuickBooks, Late Payments Report 2026: https://quickbooks.intuit.com/r/small-business-data/small-business-late-payments-report-2026/
- Housecall Pro pricing: https://www.housecallpro.com/pricing/
- ServiceTitan help centre, Benchmark overview: https://help.servicetitan.com/docs/benchmark-overview

## Next action

Hagen: on tomorrow's calls, ask every owner how many A/C quotes never closed this year and roughly how much they were, and type the names he gives into the call link.
