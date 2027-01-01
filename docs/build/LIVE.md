# Live connections

Poneglyph's fourth section: a business's QuickBooks Online, drop folder or read-only database, read every hour, only what
changed. Built 2026-12-21, QuickBooks 2026-12-22, and switched off. QuickBooks waits until
the company is formed, because Intuit approves companies (2026-12-29), so for now a file is the one way in. Nothing here runs until Hagen says yes (`docs/build/HAGEN.md`, "Live connections"), and
until then every page keeps saying Hubricon reads only the files a customer sends. The ideas (a read-only Postgres
source, a storage-bucket source, incremental reads) are from Palantir's public catalogue; the code is ours. Hagen
took QuickBooks out on 2026-12-20 and said yes to it on 2026-12-22, for a customer who uses it. Never the bank.

## What it does

| Part | File | What it holds to |
|---|---|---|
| The drop folder | `lib/live_folder.js` | A bucket in any S3-compatible storage. Its only two requests are list and get. A file is opened again only when its tag or size changed |
| The database | `lib/live_database.js` | Postgres. A login able to write is refused; every read is inside a READ ONLY transaction; the only SQL is ours, naming tables and columns the database itself lists. TLS with a certificate that verifies, always |
| QuickBooks Online | `lib/qbo.js`, `lib/live_books.js` | Only reads leave: one function sends every request, and it throws on anything but a query, the list of changes, the token exchange, a refresh and a revoke. Below |
| Where it may reach | `lib/live_net.js` | An address inside a private network is refused, and the connection goes to the very address that was checked |
| Joining | `lib/live.js` | Each file, table and upload is kept as it was read, and what the business works from is worked out from all of them again when one changes. So the answer does not depend on the order things arrived in or a pass that failed |
| The pass | `lib/live_run.js` | Reads with the importers a sent file goes through, saves only a real difference, then runs the agent. One connection failing changes nothing it brought before and stops no other |
| Keeping | `lib/live_store.js` | The login sealed with `LIVE_KEY`, bound to its own row, never in git or in the clear in the database. Deleting the row cuts the connection |

| The owner's switch | `lib/owner_live.js`, drawn by `lib/owner_live_page.js` and `assets/owner-live.js` | Below |

It runs in the hourly job (`scripts/hubris-catchup.mjs`) before the agent, only while `HUBRIS_LIVE` is `on`.

## How it knows what changed

- **A folder**: each file's tag, kept from the last read. Only a new or changed file is opened.
- **A table with a column the software stamps on every change** (`updated_at`): the rows stamped since the last read, and
  the two hours before it, because a row can be saved after it was stamped. When the number of rows or their keys do not
  add up, the keys are read too, which finds deleted rows and rows put back under new keys. The first read of each
  day takes the whole table, which finds a change that was never stamped.
- **A table without one**: read whole each time.
- **QuickBooks**: Intuit's own list of what changed or was deleted since the last pass, and the ten minutes before it. All of it
  is read again once a week, and whenever that list comes back full.
- A table that has lost more than half its rows is believed only when the next pass sees the same, because a nightly job that
  empties and refills a table looks like that for a minute.

## What counts when two sources say the same thing

- A table is what the software says today, so it stands over any file. Every row of every table counts.
- Of files, the newest wins. An invoice, bill or order said again under its number, for the same customer on the same
  day, counts once; under a clear heading (`Invoice No`) also where the day moved by up to a week. A credit that names its invoice is its
  own document. The same number and product farther off may be one put right or two, and nobody is there to ask: both count,
  and the question stands beside the connection with its two answers (`pairs` in the setup). What a file said before it was sent again
  under its own name is kept as an older source, so nothing it replaced is thrown away.
- An export run again replaces the older one on the days it covers, so a voided invoice goes. A file that always
  holds the last thirty days does not take the older ones with it, and a file taken out of the folder keeps its lines.
- The owner's own upload stands over any older file line by line: it corrects and it adds. It never takes a line out for
  not having it, because an upload may be one customer's lines, or many files joined with gaps between them.
- Lines with no number, on one day, for one customer and one product, read as a correction of each other when they come
  in two files. Two part-day files with no invoice numbers would be read wrongly, so an export needs its numbers.
- A column that only may be the number (`Ref`, `No`) is judged over all the files and tables of a kind together. If one of its values comes
  back on another day, the lines are read without a number and the question stands beside the connection, with its two answers. The
  answer mends what was read before, with nothing read again (`lib/number_said.js`).
- One stock count is held at a time. A second warehouse's count of the same day is said and left out.
- Dates such as 05/11/2026 are read the way most of the connection's other files prove, and turned round if a later file
  proves it. An owner whose database keeps moments and not days gives their time zone (`timezone`).

Every line says where it came from (`src`), so a thing's page names the folder's file and line, or the table and row. `lib/live.test.mjs`
and `lib/live_database.test.mjs` hold each rule above; the second runs a real Postgres.

The owner's assistant is told the same (`lib/cite.js`): each figure names the file and line, or the table and row, it rests
on. Among the rows Hubris holds a line has a number of its own, and that number is never given as the file's.

## QuickBooks Online

The owner presses Connect QuickBooks, says yes on Intuit's page and is back in the app. A small company is
read there and then, a larger one within the hour (`NOW_PAPERS`).

| From QuickBooks | Becomes |
|---|---|
| Invoices, sales receipts, credit memos, refunds | Invoice lines. What was given back, and a discount, is a line under zero. A voided or deleted one goes |
| Payments | The day each invoice was paid. One settled another way is paid on a day we say we don't know |
| Bills and supplier credits | Supplier bill lines |
| Purchase orders | Ordered on their day, and arrived on the day of their bill once QuickBooks closes them. One closed by hand with no bill is left out |
| Items | The code and name on every line, and the stock on hand of the items QuickBooks counts |

- **Only reads.** Intuit's one permission for the books also allows writing, so reading only is held by us: `mayLeave` in
  `lib/qbo.js`, and `lib/qbo.test.mjs` tries the writes. No account, deposit, transfer or balance is asked for.
- **The way there and back.** What the owner carries is random, kept here only as a hash, good once and for ten minutes,
  and only for the person and the business it was given to (`hubris_live_starts`). What Intuit sends back is taken off
  the page's address as it opens.
- **The login.** An access token lasts an hour, so each pass renews it. The refresh token's value changes about daily and only
  the newest works, so it is sealed and saved before anything is read with it. It lapses when nothing has used it for
  100 days, and after five years [sourced: developer.intuit.com]. Lapsed, or taken out inside QuickBooks, the owner is told to connect again, and what it brought stays.
- **Off** deletes our copy first, then tells Intuit to forget the yes, and says so if Intuit could not be reached.
- **Hidden and refused** until `HUBRIS_LIVE`, `LIVE_KEY`, `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET` and `QBO_REDIRECT_URI` are all set.
- The count of stock in QuickBooks stands over a count the owner sends, as any table does.

Intuit's limits above are from its own documents, read 2026-12-22 [sourced: developer.intuit.com, "Authorization FAQ",
"Set up OAuth", "Change data capture", "Data queries", "Minor versions"].

## The owner's screen: Connect your business

On a new client's first screen, Connect QuickBooks is the filled button where it is on offer, with the file box under it. A storage folder and
a database stand behind one line, "Other ways to connect". Where nothing is on offer neither shows, and the file box is the one filled way in.
Settings keeps one list of all of them, each row saying what it needs. The owner's alone (`docs/build/ACCESS.md`): nobody they add sees
a connection or may ask for one. They are hidden, and their requests turned away, until `HUBRIS_LIVE` is `on` and `LIVE_KEY` is set where the app
runs. QuickBooks also needs Intuit's keys, and a folder or a database also needs `HUBRIS_LIVE_OTHER` set to `on`.

- **A database**: the owner gives its address, name, login and password, or pastes the one line that has all four, and
  nothing else. We open it, turn away a login that can change anything, and look through every table and view it may
  read (`findTables`). Each is tried on its first rows with the importers a file goes through. What reads as invoices, bills,
  orders, stock or what customers owe is shown in those words, with its row count and two names out of it, and the
  owner says which to read. Which column tells its rows apart and which one marks a change are found, not asked; so is
  the time zone, from the owner's own computer. A bank table is never offered.
- **Nothing is kept before that yes.** Between the look and the yes the login is held only in the owner's own page, sealed
  with `LIVE_KEY`, for ten minutes, for that person and that business. It is opened again before it is kept.
- **Two tables of one kind** are often the same invoices twice (the lines, and the totals), and every row of every table counts.
  So only the fullest is ticked, and the screen says why. Opening the same database again changes which are read, and
  what a table left out had brought goes.
- **A certificate** is asked for only when the database turns out to use one its own company made.
- **A folder**: four boxes (address, folder, key ID, key secret). The folder is opened before anything is kept; one that can't be
  opened is kept nowhere and says why. A small folder is read there and then, a large one on the hourly pass (`NOW_FILES`, `NOW_BYTES`). The
  secret is sealed, never shown again and in no log. The same folder again is the same connection with a new key. Five at most.
- **Off**: pressed twice. Our copy of its key or login is deleted and nothing reads there again. What it brought stays. Turning it
  off here does not cancel the key or the login on the other side: the owner does that there.
- A folder key that could also write is not refused, because the only way to find out is to try writing. We send only list and get.
- A file the owner sends is laid together with what the folders brought in the same request, folders on or off. If that
  fails twice, the hourly pass does it.
- Which way round a folder's dates run is settled each time the folder is listed, and kept, so a file sent in between never
  turns them.
- Two people on one computer: signing in or out forgets everything typed or shown here, and drops an answer still on its way.

`npm run verify -- app/connect-business app/connect-first-day app/drop-folder app/drop-folder-off app/quickbooks app/quickbooks-first-day`
drives them in a browser, against a folder, a QuickBooks (`lib/qbo_fakes.mjs`) and a database (`lib/live_database_fakes.mjs`)
answered in memory. `lib/live_database.test.mjs` runs the same look against a real Postgres.

## Trying one

`node scripts/live.mjs folder settings.json` (or `database`) reads a connection once, says what it would bring and
keeps nothing. The settings hold a login: keep the file outside the repository and delete it afterwards.

A database login for this is made on the customer's side with read access and nothing else:
`create role hubricon login password '...'; grant select on the_view to hubricon;`

## What it does not do yet

- **Meet a real customer's system.** It has read invented companies only: a real Postgres on this machine, and a folder and a
  QuickBooks that answer the way the public documents of each say. Intuit's own test company has not been read either.
- **All of QuickBooks.** Not read: expenses and checks entered without a bill, estimates, the part of a purchase order that has
  come (one part received still counts as all on order), and QuickBooks Desktop.
- **Reach a database inside an office.** Postgres on a public address with TLS only. The job runs on GitHub's machines,
  and Vercel's, whose addresses change, so a firewall cannot let only us in. A folder the customer's software exports into needs
  neither, so it is the one to start with [inference].
- **Any other database.** SQL Server and MySQL need their own reader beside `lib/live_database.js`.
- **SFTP, Google Drive, OneDrive or Dropbox folders**, and any file that is not CSV or text. When `readAnyFile` reads more
  kinds of file, `READS` in `lib/live_run.js` lets them in.
- **Put tables together.** Many databases keep a customer's name in one table, the invoice in another and its lines in a
  third, and a table is read as it stands. The screen then asks for a view with the customer, date, item and amount on
  each line. It also needs one column that tells the rows apart.

## Before the first customer

These pages say today that we hold only the files a customer sends and have no sign-in to any account of theirs. With a
connection on, that stops being true, so each needs Hagen's yes to new words before `HUBRIS_LIVE` is set: `privacy.html`
(the short version and Security), `terms.html` (what Hubris reads, and the line on sign-ins), `your-data.html`, `offer.html` and `how-it-works.html` (what it never does).
Words that would be true: we have no sign-in to your bank. We hold the files you send, and, only if you turn it on, what we
read from your QuickBooks, a storage folder or the database tables you choose. We only read, and you can take it back any day.

What is left of the four faults found on invented shops on 2026-12-23, and none can reach anyone while `HUBRIS_LIVE` is off:

- **An upload sent after a folder's file undoes what the folder said,** because all uploads are kept as one source, dated by the last of
  them. 73 of 245 shops that used both ended wrong. [measured: on invented shops] [count] This is why a folder and a database wait on `HUBRIS_LIVE_OTHER`.
  It can't happen with QuickBooks, whose lines stand over any upload. Laying a folder's files down in order, as uploads are (`lib/files_kept.js`), would mend it.
- **`SAME_EXPORT` (`lib/live.js`) can drop a line only one file holds,** where most of an older file's lines (`SAME_EXPORT`) are said again on the days a newer source covers.
  With QuickBooks, that is a sale the books don't have, on days they cover. The owner isn't told.
- **One number said again more than half a year on (`ANOTHER_YEAR`) counts as two,** with nothing asked.

A corrected line with no invoice number, and one number with other letters in front (`N102` and `SO102`), are read right beside QuickBooks.

## Next action

Hagen makes the Intuit app, so Intuit's own test company can be read before any customer's (`docs/build/HAGEN.md`).
