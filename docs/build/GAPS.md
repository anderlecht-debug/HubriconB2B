# What is missing, and the software that closes it

Hagen, 2026-12-31: "getting what our offer is to be realized. Meaning our exact offer, just make the software do exactly that ... You're
talking about biggest quiet customer and all that. That is simply not from the offer."

Read this before touching `lib/by_hand.js`, `lib/gaps_now.js` or `lib/sheet_gaps.js`.

## The path

files → importers → the map (`lib/ontology.js`) → what is missing (`lib/gaps_now.js`) → their own Claude builds what closes it
(`docs/build/BUILDER.md`). The gap is where the building starts, and no ready-made list is offered for one (`docs/build/NEXT.md`).

## A gap is one of two things

1. **What the owner said is missing,** in their own words, always first (`saidOf` in `lib/onboarding.js`).
2. **Work the business does by hand,** read from what they sent: a list of their own on a spreadsheet that no software of theirs keeps
   yet. One gap for each list (`lib/by_hand.js`), titled the way a shop owner would say it: "Skids are tracked by hand on Skid build board.xlsx".

Nothing else is one. No screen, for the owner or staff, and nothing their LLM is told, says that a customer has gone quiet or stopped
buying an item, who is late to pay, that a price or a cost went up, or that a line looks wrong. `scripts/trial/old_offer.test.mjs` walks
every screen, every role and the connector's answers and fails if one comes back. Plain facts from their files stay: orders, prices, who
buys what, and invoices not paid yet.

## What a gap says

- Which file the list is kept on, and how many lines it has.
- Only what the sheet itself proves (`lib/sheet_gaps.js`): lines past the day the sheet promises, under its own minimum, or finished and
  never invoiced. Four readings of one sheet are one gap.
- What on the map it names: how many of their customers, items and suppliers.
- Never a cost or a time saved. The files don't say it.

**Every list they keep is a gap, whatever its tab or its file is called** (`worked` in `lib/by_hand.js`, 2027-01-01): a tester's truck board, who goes
where each day, was on the map and never offered, because it had no day, state or step on it. Only three things are left out, each told by its columns:

- what the books print: a statement, a ledger, what is owed by how late it is;
- a list only to look things up on, where every column is who somebody is, how to reach them, their terms or a price;
- a list of prices, by its name or as one figure for each amount.

One of these is a gap all the same when a day, a tick or a step on it moves ("Cleaning plan customers", last cleaned).

**What it is called** (`lib/pile_names.js`, `callThem` in `lib/pile_own.js`) is what a shop would say. A tab that only says when ("This week", "Tuesday") or
where it hangs ("Shelf", "Count") gives way to the file's name, or to what its rows are: "parts shelf count" is a list of parts. A thing that is on many
lines by the day is a log of it ("Ladder log"), and a sheet things are signed out on is its sign-outs.

A list leaves What's missing once software that is on keeps it: its lines came off that very file, or the software holds the same names and
half of what stands on the lines (`lib/built/held.js`). A permit log that only shares its job numbers with a job board stays. Whoever may not
open the software is told on the old list that the newest is kept there.

With only a sales export sent there is no such list. What's missing asks what they still do by hand, and claims nothing.

## What each one has

- One button, **Build it**, which hands the LLM the whole of it: the list, its columns and what the sheet says (`requestOf` in
  `lib/gaps_now.js`). The gap is found again by its id, so a request never carries one.
- **It goes when it is closed.** Once a piece of software that is on keeps what the list held (`lib/built/held.js`, `heldIn` in
  `lib/built/on_map.js`), the gap is gone everywhere, and the list's page says where it is kept now. Somebody who can't open that
  software is not told of it.

**Red on the map** is a line of such a list and nothing else (`lib/money_map.js`).

## Where they show

Beside the map, in Hubris under "What's missing", and on Today (`docs/build/HANDS.md`): the same list, in the same order. A row on Today and beside the map says only
how many lines and what the sheet proves ("40 lines, 8 under their own min", `brief` in `lib/by_hand.js`); the whole of it is in the panel at the right on
Today, on Hubris, and in what their LLM is given. The
connector's `readings` gives their LLM the same one (`lib/mcp/readings.js`).

## What is still in the code

`lib/map_gaps.js`, `lib/unseen.js` and what they read (`lib/flow.js`, `lib/odd.js`, `lib/past_due.js`) are kept with their tests because
taking them out is large. Nothing a person or their LLM sees may reach them. A list an owner turned on before would go on working, and one small test
(`scripts/trial/kept_lists.test.mjs`) holds that. No invented company has one: there are no clients, so nobody does.

## Next action

Watch which gap a real owner presses Build it on first, and what their LLM makes of it.
