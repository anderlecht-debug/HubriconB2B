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
| Joining | `lib/live.js` | The newest read wins and no line counts twice; the rules are on `layer` |
| The pass | `lib/live_run.js` | Reads with the importers a sent file goes through, lays it over what the business has, then runs the agent. One connection failing changes nothing it brought before and stops no other |
| Keeping | `lib/live_store.js` | The login sealed with `LIVE_KEY`, bound to its own row, never in git or in the clear in the database. Deleting the row cuts the connection |

It runs in the hourly job (`scripts/hubris-catchup.mjs`) before the agent, only while `HUBRIS_LIVE` is `on`.

## How it knows what changed

- **A folder**: each file's tag, kept from the last read. A file with new contents is read again and replaces what it
  said about the same invoices and the same days. A file taken out of the folder takes nothing with it.
- **A table with a column the software stamps on every change** (`updated_at`): the rows stamped since the last read,
  and the two hours before it, because a row can be saved after it was stamped. Rows met again unchanged are not news.
  Rows all stamped at one moment by a bulk load are met again until a later stamp arrives. Once a day the keys alone
  are read, which finds the deleted rows.
- **A table without one**: read whole each time, and only a difference is news.
- A table that has lost more than half its rows is believed only when the next pass sees the same, because a nightly job that
  empties and refills a table looks like that for a minute.

Every line says where it came from (`src`), so a thing's page names the folder's file and line, or the table and row.

## Trying one

`node scripts/live.mjs folder settings.json` (or `database`) reads a connection once, says what it would bring and
keeps nothing. The settings hold a login: keep the file outside the repository and delete it afterwards.

A database login for this is made on the customer's side with read access and nothing else:
`create role hubricon login password '...'; grant select on the_view to hubricon;`

## What it does not do yet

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
