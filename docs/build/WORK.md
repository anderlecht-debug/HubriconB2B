# A list worked to done

A list Hubris builds used to be something to read. Now each row of a list the owner keeps can be somebody's: who has it,
whether it is to do, waiting or done, the day it is due, and a note. When a new file settles a row, it closes by itself.

## What people get

- **On the list's own screen**: a line saying how many are still open, what they come to and who has them; a tick on
  each row and one form for all the ticked ones; a "Who has it" column; and, beside the row that is open, its own form
  and what has happened to it. Under the table, what closed by itself in the last 30 days [inference].
- **On a board or a calendar they keep** (`docs/build/ONTOLOGY.md`): each card still to do says who has it, and opens the
  same form under the board. A job moved to Done there leaves the list, so its row closes by itself.
- **On Today, under "This week", in "Who has what"**: every row that is yours across every list, late first, with a note and one tap for waiting or
  done. The owner, and a manager who sees costs and prices, also get "Who has what": each list someone is working on,
  what is still open on it, and what others or the files changed in the last seven days.
- **Nobody is told outside the app.** Hubris sends nothing when a row is given to someone.

## How it works

`lib/work.js` works it out on the server, `lib/work_page.js` draws it, `assets/owner-work.js` sends the forms, and
`POST /api/owner { work }` (`lib/owner_route.js`) keeps it.

- **Kept in the business's setup**, as `setup.work`: one entry a row, `{ list, made, kind, key, title, who, who_name,
  state, due, note, note_by, sees, sign, v, at, off, log }`. It is known by the list's name and the thing's kind and
  key, never by the row's place. A purchase order or a bill has only its line in the file for a key, and the next file
  puts another there, so its entry also keeps what it is (`sign`: the order's number, supplier, item and day) and is
  found by that. No table was added to the database.
- **Who is on a list is never stored.** It is worked out from today's files each time, so the count and the dollars
  are always the list's own. A list on a business's own kinds (`setup.kinds`) works like any other.
- **Closing.** Where an entry's thing is no longer on its list, the entry closes, says the day the files reach, and
  keeps who had it. When the thing is back, it opens again: to do, with the same person, its note and its whole
  history. A due day that has passed is dropped, since it belonged to the last time. This is worked out on every read
  (`settle`) and kept by the agent on every file and every hour (`settleWork` in `lib/agent.js`, logged as
  `work_settled`).
- **It says why.** The files moved on, or the list itself was changed (`v` is the version the entry was last on). A
  thing entered by hand names no file.
- **Never closed on a guess.** A list that was taken off, is short of a file, has no file of its own kind left, or is
  shown as an earlier version because the release can't work out the newest closes nothing.
- **A list renamed keeps its work**, because `made_at` stays with a list through a change of name. A list taken off
  and put back under the same name has its work again. Two names joined into one thing join their work, and an invoice
  follows its customer to the joined name.
- **The dollars** are one column of the list: the one its own figures add up, else the one it is ordered by, else the
  first it shows. A unit price, a cost or an average adds up to nothing, so such a list shows a count alone.
- **No row a person can't point at.** A list by week, or a report with a grid, has no rows to finish, so nothing is
  drawn on it.

## Who may do what

| Person | May |
|---|---|
| The owner, a manager | Give any row to anyone whose role opens that list, take it back, change any of it |
| Sales, office, warehouse | Take a row nobody has, give up their own, and mark, date and note their own |

- Work shows only on a list that is theirs to open, and dollars only where the column is (`docs/build/ACCESS.md`). A
  list hidden from someone and one that is not there are refused in the same words.
- A note is read by whoever has the row, whoever wrote it, and those who see costs and prices. If a row moves to
  someone a figure is hidden from, a note with a figure in it stays behind, and the owner is told so. If prices or
  costs are taken away from someone who has a row, a note with a figure in it is no longer shown to them (`sees`).
- Somebody taken off Your people leaves their rows with nobody, and the history says why. One that had closed comes
  back with nobody.
- Two people on one row: each row is sent with the moment it was last changed. If someone else got there first,
  nothing is kept, the screen comes back as it now stands and names the row, and what was typed is still in its boxes.
- Each save is one line in the log (`work_set`): the list, the rows and what changed, never a note's words.

The limits, Claude's choice, to change when a client needs it:

- 1,000 rows with work on them, the oldest closed first to go; 200 changed at once. [inference] [count]
- 20 lines of history a row; 300 letters a note. [inference] [count]

What was worked in a month, by list and by person, is on the month's page (`docs/build/MONTH.md`).

## Proof

- `lib/work.test.mjs`: the rules above, and the whole walk through the route, on an invented business.
- `npm run verify -- app/work`, at computer and phone width: the owner gives three late invoices to the office person,
  who marks one waiting with a note from their own Today; the owner reads it; a file with that one paid closes it.

## Next action

Watch which lists the first client's people mark by hand and which the files close, then decide with Hagen whether
anyone should be told when a row is given to them.
