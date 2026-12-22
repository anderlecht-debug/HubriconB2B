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

| The owner's switch | `lib/owner_live.js`, drawn by `lib/owner_live_page.js` and `assets/owner-live.js` | Below |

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
- The owner's own upload stands over any older file line by line: it corrects and it adds. It never takes a line out for
  not having it, because an upload may be one customer's lines, or many files joined with gaps between them.
- Lines with no number, on one day, for one customer and one product, read as a correction of each other when they come
  in two files. Two part-day files with no invoice numbers would be read wrongly, so an export needs its numbers.
- One stock count is held at a time. A second warehouse's count of the same day is said and left out.
- Dates such as 05/11/2026 are read the way most of the connection's other files prove, and turned round if a later file
  proves it. An owner whose database keeps moments and not days gives their time zone (`timezone`).

Every line says where it came from (`src`), so a thing's page names the folder's file and line, or the table and row. `lib/live.test.mjs`
and `lib/live_database.test.mjs` hold each rule above; the second runs a real Postgres.

The owner's assistant is told the same (`lib/cite.js`): each figure names the file and line, or the table and row, it rests
on. Among the rows Hubris holds a line has a number of its own, and that number is never given as the file's.

## The owner's switch

Settings, "Your drop folder", the owner's alone (`docs/build/ACCESS.md`): nobody they add sees it or may ask for it.
Hidden, and its requests turned away, until `HUBRIS_LIVE` is `on` and `LIVE_KEY` is set where the app runs.

- **On**: four boxes (address, folder, key ID, key secret). The folder is opened before anything is kept; one that can't be
  opened is kept nowhere and says why. A small folder is read there and then, a large one on the hourly pass (`NOW_FILES`, `NOW_BYTES`). The
  secret is sealed, never shown again and in no log. The same folder again is the same connection with a new key. Five at most.
- **Off**: pressed twice. Our copy of its key is deleted and nothing reads there again. What it brought stays. Turning it
  off here does not cancel the key at the storage company: the owner does that there.
- A key that could also write is not refused, because the only way to find out is to try writing. We send only list and get.
- A file the owner sends is laid together with what the folders brought in the same request, folders on or off. If that
  fails twice, the hourly pass does it.
- Which way round a folder's dates run is settled each time the folder is listed, and kept, so a file sent in between never
  turns them.
- Two people on one computer: signing in or out forgets everything typed or shown here, and drops an answer still on its way.

`npm run verify -- app/drop-folder app/drop-folder-off` drives both in a browser, against a folder made in memory.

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
- **A screen for a database.** A database is still set up by us, with `scripts/live.mjs` first. One already on is listed in
  Settings, where the owner can turn it off.

## Before the first customer

These pages say today that we hold only the files a customer sends and have no sign-in to any account of theirs. With a
folder on, that stops being true, so each needs Hagen's yes to new words before `HUBRIS_LIVE` is set: `privacy.html`
(the short version and Security), `terms.html` (what Hubris reads, and the line on sign-ins), `your-data.html`, `offer.html` and `how-it-works.html` (what it never does).
Words that would be true: we have no sign-in to your bank or your accounting software. We hold the files you send, and, only
if you turn it on, the exports in a storage folder you choose, read with a key you give us and can take back.

## Next action

Hagen's yes to switch it on, once a customer whose software can export to a storage folder asks for it.
