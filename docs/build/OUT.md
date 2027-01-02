# Get anything out

An owner can take what a screen shows out of the app: as a spreadsheet, on paper, or as one weekly report. Piece C of
the plan to finish the software. Before it, nothing in the owner app could be downloaded [measured: no download in
lib/owner*.js, 2026-12-21].

## What there is

| From | Button | What comes out |
|---|---|---|
| A built list, a grid included, with the filters on it | Download as a spreadsheet, Print | Every row there is, where a screen stops at so many |
| Every one of a kind (customers, items, the business's own kinds) | Download as a spreadsheet | Every one, with every property |
| The fill-in sheet, whole or one view of it | Download as a spreadsheet | The rows of that view |
| The weekly report | Print or save as PDF, Download as a spreadsheet | The lists the owner picked: 50 rows [count] [sourced: lib/report_page.js PAGE_ROWS] each on paper, every row in the file, a sheet a list |
| Software the owner's Claude wrote | The browser's Print, or a button in the piece for either | What the piece shows; the rows it gives (`docs/build/BUILDER.md`, section 10) |

## The file (`lib/xlsx.js`, `lib/get_out.js`)

- **Numbers are numbers and dates are dates**, a day with its time too (`lib/day_time.js`), so a sheet adds up and sorts as it comes. A percent is kept as its
  fraction. A code keeps the zeros it starts with. A day that is no day ("2026-02-30") stays as it was written.
- **Words that start as a formula would** (`=`, `+`, `-`, `@`, a tab, a return) stay words and read as the business
  wrote them; they are marked so an edit keeps them words.
- **A grid's total is left out of its rows**, where adding up the column would count it twice. Paper shows it once, at
  the end.
- **A board or a calendar comes out as rows**: each card's name, the column or the day it stands on, and what it shows.
- **The last sheet, "About this file"**, says whose it is, what it shows, the filters that were on, how many rows, any
  figure at the top of the list, the files' last day, and that an older version of the list is shown when one is.
- **A big business gets it in parts.** An answer from our server holds 4.5 MB [sourced: Vercel, Functions limits], so a
  part is cut at about 4 MB [sourced: lib/get_out.js PART] as `weighs` counts them, and the browser asks for each in turn. When one is
  lost the button goes on from there.
- The sheet prints from the spreadsheet program as wide as its paper, with the headings at the top of every page.

## On paper (`lib/document_page.js`)

A list prints through the page documents print on: the business's name, the list's name, the files' last day, every
row up to 500 [count] [sourced: lib/get_out.js PRINT_ROWS] (the page says so past that). A table of more than seven columns turns the sheet on its side; one of more
than nine comes as several tables, one under another, each starting with what names its rows.

## The weekly report (`lib/weekly_report.js`, `lib/report_page.js`)

No screen offers a weekly report to somebody who has none (2026-12-29). One already set up has its card on Hubris, which opens it. The owner ticks lists, picks a morning, and it is kept in `setup.report`
(`{ lists, day, at }`; Monday first). That morning:

- Today shows it first after what needs an answer, with a link to it.
- One push says it is ready and what its lists show (`weeklyReport` in `lib/owner_mornings.js`), by the route every
  other push takes. It opens the report. It is the morning's one push about lists: on a Monday it takes the place of
  Monday's and names the other lists too. It is not sent on the morning the report was set or changed.

The report is worked out on the newest files each time it is opened, and says through which day they run. It can be opened
any day. A list taken out of Built leaves it. The report goes to the owner's own app only: emailing it to anybody else
waits for Hagen's yes.

## Who gets what

A file is made from the map as that person sees it (`docs/build/ACCESS.md`), so a hidden column, row or list is in no
file, no file's name and no sheet about it. The weekly report is for the owner and a manager who sees costs and
prices. Every download, print and opening of the report is in "Who saw what". One gap: a print of the
owner's own software is made in the browser and our server isn't told, so only its spreadsheets are there.

## The tests

- `lib/get_out.test.mjs`, `lib/xlsx.test.mjs`: every recipe, measure and reading has a file; every row; parts; the
  format, read back by our own reader and by openpyxl.
- `lib/access.test.mjs`: each role downloads every kind and list through `/api/owner`, and no held-back figure is in
  any. `lib/access_lists.test.mjs`: a role's files are the same to the byte when every figure hidden from it changes.
- `lib/owner_mornings.test.mjs`: the push, once, on the morning chosen.
- `npm run verify -- app/get-out`: an owner and a warehouse person in a browser, computer and phone.

## Next action

Hagen: say whether the weekly report may be emailed to people the owner names, and in what words. Until then it stays in
the app.
