# Live connections

Poneglyph's fourth section: a business's drop folder or read-only database, read every hour, only what changed. Built
2026-12-21 and switched off. Nothing here runs until Hagen says yes (`docs/build/HAGEN.md`, "Live connections"), and
until then every page keeps saying Hubricon reads only the files a customer sends. The ideas (a read-only Postgres
source, a storage-bucket source, incremental reads) are from Palantir's public catalogue; the code is ours. There is no
QuickBooks connection (Hagen, 2026-12-20): its exports are read like any other file. Never the bank.

## What it does

| Part | File | What it holds to |
|---|---|---|
| The drop folder | `lib/live_folder.js` | A bucket in any S3-compatible storage. Its only two requests are list and get. A file is opened again only when its tag or size changed |
| The database | `lib/live_database.js` | Postgres. A login able to write is refused; every read is inside a READ ONLY transaction; the only SQL is ours, naming tables and columns the database itself lists. TLS with a certificate that verifies, always |
| Where it may reach | `lib/live_net.js` | An address inside a private network is refused, and the connection goes to the very address that was checked |
| Joining | `lib/live.js` | Each file, table and upload is kept as it was read, and what the business works from is worked out from all of them again when one changes. So the answer does not depend on the order things arrived in or a pass that failed |
| The pass | `lib/live_run.js` | Reads with the importers a sent file goes through, saves only a real difference, then runs the agent. One connection failing changes nothing it brought before and stops no other |
| Keeping | `lib/live_store.js` | The login sealed with `LIVE_KEY`, bound to its own row, never in git or in the clear in the database. Deleting the row cuts the connection |

It runs in the hourly job (`scripts/hubris-catchup.mjs`) before the agent, only while `HUBRIS_LIVE` is `on`.

## How it knows what changed

- **A folder**: each file's tag, kept from the last read. Only a new or changed file is opened.
- **A table with a column the software stamps on every change** (`updated_at`): the rows stamped since the last read, and
  the two hours before it, because a row can be saved after it was stamped. When the number of rows or their keys do not
  add up, the keys are read too, which finds deleted rows and rows put back under new keys. The first read of each
  day takes the whole table, which finds a change that was never stamped.
- **A table without one**: read whole each time.
- A table that has lost more than half its rows is believed only when the next pass sees the same, because a nightly job that
  empties and refills a table looks like that for a minute.

## What counts when two sources say the same thing

- A table is what the software says today, so it stands over any file. Every row of every table counts.
- Of files, the newest wins. An invoice, bill or order said again under its number, for the same customer near the same
  day, counts once. A credit that names its invoice is its own document.
- An export run again replaces the older one on the days it covers, so a voided invoice goes. A file that always
  holds the last thirty days does not take the older ones with it, and a file taken out of the folder keeps its lines.
- The owner's own upload is their word for the days it covers, over any older file.
- Lines with no number, on one day, for one customer and one product, read as a correction of each other when they come
  in two files. Two part-day files with no invoice numbers would be read wrongly, so an export needs its numbers.
- One stock count is held at a time. A second warehouse's count of the same day is said and left out.
- Dates such as 05/11/2026 are read the way most of the connection's other files prove, and turned round if a later file
  proves it. An owner whose database keeps moments and not days gives their time zone (`timezone`).

Every line says where it came from (`src`), so a thing's page names the folder's file and line, or the table and row. `lib/live.test.mjs`
and `lib/live_database.test.mjs` hold each rule above; the second runs a real Postgres.

## Trying one

`node scripts/live.mjs folder settings.json` (or `database`) reads a connection once, says what it would bring and
keeps nothing. The settings hold a login: keep the file outside the repository and delete it afterwards.

A database login for this is made on the customer's side with read access and nothing else:
`create role hubricon login password '...'; grant select on the_view to hubricon;`

## What it does not do yet

- **Meet a real customer's system.** It has read invented companies only: a real Postgres on this machine, and a folder that
  answers the way the storage service's public documents say.
- **Reach a database inside an office.** Postgres on a public address with TLS only. The job runs on GitHub's machines,
  whose addresses change, so a firewall cannot let only us in. A folder the customer's software exports into needs
  neither, so it is the one to start with [inference].
- **Any other database.** SQL Server and MySQL need their own reader beside `lib/live_database.js`.
- **SFTP, Google Drive, OneDrive or Dropbox folders**, and any file that is not CSV or text. When `readAnyFile` reads more
  kinds of file, `READS` in `lib/live_run.js` lets them in.
- **A screen.** The owner has nowhere to turn one on or cut it.
- **Name the file outside the app's own pages.** The owner's assistant and the older readings cite a line by its number
  alone, which for a line from a connection is its place in what Hubris holds. That has to say the file before the
  first customer is connected.

## Next action

Hagen's yes to build the owner's screen for turning a drop folder on and off, with the assistant's citations fixed in
the same change.
