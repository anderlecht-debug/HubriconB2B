# Today: where the owner works

Read this before touching `lib/today_*.js`, `lib/gap_work.js`, `lib/gap_answers.js`, `lib/wrongs.js`, `lib/three_part.js` or
`assets/today-desk.js`.

Until 2026-12-23 Today told an owner what was going on and left the doing to them. Hagen: "It's just all reading still."
Now each row opens on the work, done as far as their own files allow, and what they decide is kept and used everywhere else.
It is a desktop screen, checked at 1440 and 1280 pixels wide [count].

## Three parts

- **Left: folders.** Open, Waiting on them (only while somebody is), Handled; under them each list and each piece of software
  they turned on, with how many need somebody; then the week's other work, such as what to order. In Open, ticks narrow the
  rows to a kind.
- **Middle: rows.** What is going on, what kind it is, what is at stake. Several ticked are marked handled together.
- **Right: the one that is open.** A picture from their own files, the work, and the choice.

The frame is `lib/three_part.js`, the rows `lib/today_screen.js`, the open one `lib/today_panes.js`, and the browser's half
`assets/today-desk.js`. No total stands on the screen. The view the server sends is the only truth: a press answers with a new one.

A list is there every day from the moment it is on. Its weekday only decides when it is brought to the top. One shown "only
when you open it" stays in Build.

## The seven kinds of row

| Row | What it opens on | The choice | What the press keeps | Where it shows after |
|---|---|---|---|---|
| Gone quiet | Twelve months of what they bought, their usual order, a note | Order's coming, Slow right now, Buying elsewhere, No answer yet | An answer (`heard_from`) | On the customer; they are off "Worth a call" for staff until the day |
| Behind on paying | Their usual days to pay beside now, each open invoice with a tick, a note naming the ticked ones | Paying this week, Something's wrong with it, No answer yet | An answer | On the customer; off "Owed" for staff until the day |
| Stopped an item | That item month by month, what they last paid beside what it costs now, a note | Ordering again, Buying elsewhere, Don't need it now, No answer yet | An answer, with the item | On the customer |
| Cost went up | Cost, the rise and what they keep; a price to slide; who buys it | Use this price | The new price of each item (`set_price`) | On the item, filled in on a new quote, and on the price list to print |
| Never came | The order's days against that supplier's usual, what was on it, a note | It came, Still coming on a day, Mark it canceled | A mark on the order (`mark_order`) | What is on order, and what to order this week |
| Billed twice | The two bills side by side | One, I'll pay it once; Two, both are right | A bill to put right (`dispute_bill`), or that the line is right | On the supplier, under "Bills to put right" |
| Price looks wrong | The usual price beside this one | It should be the usual, or this one is right | An invoice to fix (`fix_invoice`), or that the line is right | On the customer, under "Invoices to put right" |

An invoice sent twice works as Billed twice does, and a supplier's price that looks wrong as Price looks wrong does. A late
job, a quote with no answer and a job not invoiced open on their own page, or are marked handled.

A row of one of their lists that is one of these things gets the same work (`lib/today_lists.js`). Any other list's row shows
its own figures and the form its kind of thing has in Build (`lib/row_work.js`). A row in a whole piece of software carries the
step that moves it on, with Undo (`lib/software.js` needsToday).

## Open, waiting, handled

- **Open**: raised from the files and not answered.
- **Waiting on them**: somebody is to come back to the owner. It has a day, and is open again when that day passes.
- **Handled**: decided. It rests until its day too, and comes back sooner when something new is in it.

How long each answer holds is in `lib/gap_answers.js`, `ANSWERS`: from 7 to 90 days [inference]. A bill or an invoice to put right is asked
about again after `FIX_DAYS`, 14 days [inference]. All are judgements, not measurements. The day is on the row and the owner can move it.

A paper marked put right is never raised again.

## What is kept

One entry a row in `setup.handled`: `{ kind, of, who, part, seen, at, did, said, state, until, by, title, name, icon, worth,
stake, undo, prev }`. `seen` is what was in the row, so a new late invoice brings it back at once. `undo` is what the press wrote,
so Undo takes back exactly that; `prev` is the answer before, for one answered twice.

The press and the entry are kept in one save (`lib/today_press.js`), so the two never part. Every press is an action on the map
(`lib/ontology.js` ACTIONS), checked by `checkAction` and written to the log with who and when.

## What is true of every press

- Nothing is sent, and nothing in their accounting changes. A button says what it does, and the line after it says what is
  left for them to do.
- A note opens in their own email or is copied. An address stands on it only where their files hold one; none is made up.
- Every figure is worked out from their files. No figure is typed into a screen.

## Who may

Today is the owner's, and a manager's who sees costs and prices. Staff have their own (`docs/build/ACCESS.md`). On a thing's own
page an action is open to the roles `WHO` gives it. What a wrong paper should have been needs both costs and prices.

## What checks it

`lib/today_work.test.mjs`, and three journeys in a browser: `app/today`, `app/worked` (one row of each of the seven kinds, each seen
again elsewhere) and `app/worked-software`. `node scripts/trial/gaps_bench.mjs` scores the rows themselves.

## Not there yet

- Giving ticked rows to a person. On a list's own screen in Build it is there (`docs/build/WORK.md`).
- Reading an answer out of a customer's email. The owner presses what they said.
