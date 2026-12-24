# What to build next in the software, in order (2026-12-22)

Hagen, 2026-12-22: "make it 100 times better. Not 100%, not 10%. I want it to be 100x better."

A "times better" counts only where a job is timed before and after on the invented companies (`docs/build/PROVING.md`):
taps, minutes of a person's time, and how many answers were right. The order below is a judgement [inference]: Hubricon
has no clients yet, so no hours or dollars here are measured, and none may go on the site. When the first client's own
gaps disagree with this order, theirs win.

**The rule for every one:** the software does the job and a person says yes. It never sends, orders or charges by itself
(`docs/foundation/RULES.md`).

| # | The job | Today, in the app | The leap | Done when |
|---|---|---|---|---|
| 1 | **Buying: what to order this week** (built 2026-12-22, not merged; joined with the gaps on Today, so the two go live together) | Every supplier's order is worked out on Today, right after the gaps, one press opens them all, and only the odd lines are marked (`docs/build/DOCUMENTS.md`, "This week's orders") | Next, by what the test showed: less on the shelf for the same sales kept, since the app holds more than an owner who runs lean | See "What the buying test showed", below |
| 2 | **Typing in supplier bills and orders** | A paper is read and checked, one at a time; the reader waits for a key | A stack goes in at once. Every line is matched to its item and its purchase order, and only the lines that don't agree are shown | 100 mixed invented papers: minutes of a person's time, and wrong lines let through (0 is the bar) |
| 3 | **Getting paid** | Late invoices are a list with a person, a state and a note | Each morning: who to chase today, in what order, with the message written from that customer's own history, and what they said last time. The owner presses send in their own mail | Minutes to work 40 late invoices; days to pay on the invented companies that answer back |
| 4 | **Quoting** | A quote is written line by line | Paste the customer's email or list, and the quote is there: each item found, their price, whether it is in stock, and the lines that need a person marked | 50 invented requests: minutes each, and lines priced wrong (0 is the bar) |
| 5 | **Building by saying it** | The free ear gets 46 of 72 sentences it was never taught [measured, `node scripts/trial/ear.mjs`, 2026-12-22]; the form does the rest | The AI builder on, writing the same checked spec the form writes, shown in the form to change before it is kept | The same 72 sentences: right lists, wrong lists, seconds |
| 6 | **Files that arrive by themselves** | Somebody sends the export | The drop folder on: nobody sends anything again | Taps a week: 0 |

## What waits for Hagen first

- **2 and 5** need an AI key with free credits to be scored before they are switched on (`docs/build/AI_TESTS.md`).
- **6** needs its migration, `LIVE_KEY` and the privacy wording approved (`docs/build/HAGEN.md`, `docs/build/LIVE.md`).

3 and 4 need nothing from him and can start at once, side by side.

## What the buying test showed

[measured on invented companies, `node scripts/trial/buying_bench.mjs`, 2026-12-23: two companies, three runs each, 26 weeks. How much stood on the shelf the first day and how long suppliers take are invented for the test.]

| Company, spare stock on the first day | Lines sold short: the owner, the app | Average on the shelf: the owner, the app |
|---|---|---|
| Wholesaler, 1 week | 10.2%, 1.5% | $40,319, $82,297 |
| Wholesaler, 2 weeks | 3.4%, 1.1% | $68,482, $84,941 |
| Wholesaler, 4 weeks | 0.6%, 0.9% | $135,395, $91,927 |
| Maker, 1 week | 13.2%, 3.2% | $40,059, $71,326 |
| Maker, 2 weeks | 2.4%, 1.3% | $60,257, $75,762 |
| Maker, 4 weeks | 0.0%, 1.3% | $119,585, $83,008 |

- **It buys fewer stockouts with more stock where the owner ran lean, and does the reverse where the owner held a lot.**
  It is not better on both at once.
- **Before, ordering once a week from the app was worse than the owner.** The app's low list was made for someone who
  looks every day, and sold 7.7% to 18.5% of lines short [measured]. Orders now last until next week's would arrive.
- **A person has 2.9 lines to judge on a Monday, of 20.1 ordered [measured] [count].** Before, all 10.2 lines on the list, with none pointed at.
  Of 9,404 lines in the runs [measured] [count], the reasons for a mark are these. An order marked in long after it was due, with a count in between: 589 [measured] [count].
  Last year's season: 358 [measured] [count]. An order that is overdue: 217 [measured] [count]. One due near the count: 167 [measured] [count]. A sale there twice: 1 [measured] [count]. A count that can't be in the unit it sells in: 2 [measured] [count].
  The second sum (`lib/crude.js`): 1 [measured] [count].
  The first reason came with the stricter rules; before them it was 1.9 lines on a Monday [measured] [count]. These companies
  have no seasons in them, so the second is noise here. None says "About" [measured] [count]. How many are in one box is asked of 1 item in 3 runs [measured] [count], and the owner answers it.
  Presses did not change: 2 [measured] [count]. At 10 seconds a line that is 1.7 minutes before and 0.5 minutes now [inference, nobody was timed].
- **The lines pointed at for their sales are a little riskier, and most are fine.** The pace was wrong by half or
  more in 6.0% of them, against 3.4% of the rest [measured].
- Files with mistakes in them are `scripts/trial/counts_bench.mjs`'s (`docs/build/DOCUMENTS.md`).
- Not in the test: a wrong count, stock lost or broken, packs and smallest orders, and an owner changing a number.

## Smaller things known to be missing

- Part-paid invoices count as open for their whole amount: the importer keeps no balance (`docs/build/MONTH.md`).
- Rules have no look back on things entered in the app, because no change dates are kept (`docs/build/RULE_BOOK.md`).
- The tool form can't start from a recipe that asks for one item first (`docs/build/SHAPE.md`).
- A misread item code gets past the paper check in 271 of 400 tries and a wrong month in all 400 [measured,
  `node scripts/trial/paper_bench.mjs`, 2026-12-22]. Leap 2 has to close both.
