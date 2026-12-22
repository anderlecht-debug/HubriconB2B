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
| 1 | **Buying: what to order this week** | They see what is low and fill each purchase order | One tap a week: every supplier's order worked out from what sells, what is on hand, what is on order and how long each supplier takes, ready to look over. Only the odd lines are pointed at | On the invented companies: minutes from "it's Monday" to every order ready, and stockouts and dollars on the shelf against what the owner did |
| 2 | **Typing in supplier bills and orders** | A paper is read and checked, one at a time; the reader waits for a key | A stack goes in at once. Every line is matched to its item and its purchase order, and only the lines that don't agree are shown | 100 mixed invented papers: minutes of a person's time, and wrong lines let through (0 is the bar) |
| 3 | **Getting paid** | Late invoices are a list with a person, a state and a note | Each morning: who to chase today, in what order, with the message written from that customer's own history, and what they said last time. The owner presses send in their own mail | Minutes to work 40 late invoices; days to pay on the invented companies that answer back |
| 4 | **Quoting** | A quote is written line by line | Paste the customer's email or list, and the quote is there: each item found, their price, whether it is in stock, and the lines that need a person marked | 50 invented requests: minutes each, and lines priced wrong (0 is the bar) |
| 5 | **Building by saying it** | The free ear gets 46 of 72 sentences it was never taught [measured, `node scripts/trial/ear.mjs`, 2026-12-22]; the form does the rest | The AI builder on, writing the same checked spec the form writes, shown in the form to change before it is kept | The same 72 sentences: right lists, wrong lists, seconds |
| 6 | **Files that arrive by themselves** | Somebody sends the export | The drop folder on: nobody sends anything again | Taps a week: 0 |

## What waits for Hagen first

- **2 and 5** need an AI key with free credits to be scored before they are switched on (`docs/build/AI_TESTS.md`).
- **6** needs its migration, `LIVE_KEY` and the privacy wording approved (`docs/build/HAGEN.md`, `docs/build/LIVE.md`).
- **An owner's own AI still stops at 12 kept lists.** The app holds 60. The database function `mcp_own_swap` needs a
  migration to match; until then the connector says so plainly.

1, 3 and 4 need nothing from him and can start at once, side by side.

## Smaller things known to be missing

- Part-paid invoices count as open for their whole amount: the importer keeps no balance (`docs/build/MONTH.md`).
- Rules have no look back on things entered in the app, because no change dates are kept (`docs/build/RULE_BOOK.md`).
- The tool form can't start from a recipe that asks for one item first (`docs/build/SHAPE.md`).
- A misread item code gets past the paper check in 271 of 400 tries and a wrong month in all 400 [measured,
  `node scripts/trial/paper_bench.mjs`, 2026-12-22]. Leap 2 has to close both.
