# What each month came to

One page a calendar month, from what was recorded as it happened: what was worked, which invoices on the owner's lists
have since been paid, what is still open, what was built, sent and made, and which lists nobody opened. Today shows a
card for the month just over in the first 7 days of a new one [inference: Claude's choice]; Built links to it any time
(`#business?month=2026-11`, or `month=last`). For the owner and a manager who sees costs and prices.

It says what happened. It never says Hubricon caused or saved anything, puts no value on anyone's time, and compares
nothing to the price. People are listed by name with a count, in the order of the alphabet, with no score.

## How it works

`lib/month.js` works it out, `lib/month_page.js` draws it, `GET /api/owner?business=month=..` hands it over.

- **What was kept already** and is read as it is: `work_set` and `work_settled` (who had a row, done, closed by the
  files), the lists kept, changed and taken out, gaps, papers, sheets and actions in `hubris_log`, and who opened or
  printed what in `access_log`.
- **What is kept from now on**, because it was not: two lines in `hubris_log`, and no new table.
  - `month_rows`: on every file and every hourly pass, what came onto each kept list, what left it, its dollars, and
    what the files say of each invoice that was on one. Written only when something moved. A new month's first line
    carries where the last one ended, so a payment between the two is not lost.
  - `file_in`: a file the owner sent, by its kind, name and number of lines.
- **Worked out on each read, and still fixed once the month is over.** A month is read only from lines written in it, and
  no line is ever changed. So nothing has to be frozen, and an invoice is counted in the month whose files first showed it
  paid: never in two months unless it opened again between them, and never in none.
- **Nothing is said of the time before the record.** Where it began part way through a month, the page gives the day.

## The money, exactly

- An invoice counts as paid when it was on a kept list and not paid, and the month's last file shows it paid.
- One on two lists counts once. A credit on an invoice comes off it. One credited in full is shown apart, not as paid. A
  credit on its own comes off what is still open and is never an invoice paid.
- One paid in part is open, at its full amount: the files' open balance is kept as a yes or no, not as dollars.
- One shown paid and then open again leaves the paid count and is named on its own line.
- Files with no paid dates and no balances: the part is left out, and the page says which file would bring it.
- A list changed in the month starts its count again, so rows a change moved are not taken for rows that settled. A list
  over 1,000 rows [inference] [count] is counted and not followed row by row.

## Not opened

Named only where the log of who opened what covers at least 14 days [inference] of the list being kept. Today shows a
list's first rows without opening it, which nothing logs, and the page says so. "Take it out" and "Change it" are Built's.

## Proof

- `lib/month.test.mjs`: an invented November over four files, each figure beside a count made by hand.
- `npm run verify -- app/month`: June on five files of an invented company, counted again from the raw lines, printed on
  one or two pages, at computer and phone width.

## Next action

After the first client's first full month, ask which part they read, and cut what they don't.
