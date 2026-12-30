# Today: where the owner works

Read this before touching `lib/today_*.js`, `lib/gap_work.js`, `lib/gap_answers.js`, `lib/wrongs.js`, `lib/three_part.js` or
`assets/today-desk.js`.

Until 2026-12-23 Today told an owner what was going on and left the doing to them. Hagen: "It's just all reading still."
Now each row opens on the work, done as far as their own files allow, and what they decide is kept and used everywhere else.
It is a desktop screen: the software has no phone version.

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
| Gone quiet | Twelve months of what they bought, their usual order | Order's coming, Slow right now, Buying elsewhere, No answer yet | An answer (`heard_from`) | On the customer; they are off everyone's open rows until the day |
| Behind on paying | Their usual days to pay beside now, each invoice past its day with a tick, what is still to come apart and unticked, a note naming the ticked ones | Paying this week, Something's wrong with it, No answer yet | An answer | On the customer; off everyone's open rows until the day |
| Stopped an item | That item month by month, what they last paid beside what it costs now | Ordering again, Buying elsewhere, Don't need it now, No answer yet | An answer, with the item | On the customer |
| Cost went up | Cost, the rise and what they keep; a price to slide; who buys it | Use this price | The new price of each item (`set_price`) | On the item, filled in on a new quote, |
| Never came | The order's days against that supplier's usual, what was on it, a note | It came, Still coming on a day, Mark it canceled | A mark on the order (`mark_order`) | What is on order |
| Billed twice | The two bills side by side, a note that asks which it was and says nothing of how many deliveries came | One, I'll pay it once; Two, both are right | A bill to put right (`dispute_bill`), or that the line is right | On the supplier, under "Bills to put right" |
| Invoice looks wrong (a price, a quantity or a sum on one line) | The usual price beside this one | It should be the usual, or this one is right | An invoice to fix (`fix_invoice`), or that the line is right | On the customer, under "Invoices to put right" |

An invoice sent twice works as Billed twice does, and a supplier's bill that looks wrong as Invoice looks wrong does. A late
job, a quote with no answer and a job not invoiced open on their own page, or are marked handled.

A row of a list they built gets the same work, whatever the list is about: a customer a call and what they said; a supplier a note; an item its price or who stopped buying it; an order what became of it (`panesFor` in `lib/today_lists.js`). It is
answered, put off and undone as a gap is, and the list says how many nobody has answered. Where none of that fits, the row
shows its own figures and the form its kind of thing has in Build (`lib/row_work.js`). A row in a whole piece of software carries the
step that moves it on, with Undo (`lib/software.js` needsToday).

## Open, waiting, handled

- **Open**: raised from the files and not answered.
- **Waiting on them**: somebody is to come back to the owner. It has a day, and is open again when that day passes.
- **Handled**: decided. It rests until its day too, and comes back sooner when something new is in it.

How long each answer holds is in `lib/gap_answers.js`, `ANSWERS`: from 7 to 90 days [inference]. A bill or an invoice to put right is asked
about again after `FIX_DAYS`, 14 days [inference]. All are judgements, not measurements. The day is on the row and the owner can move it.
One still open can be put off to a day too.

**An answer of somebody on the team never closes the owner's row** (`lib/team_said.js`). It is handled on the Today of whoever
gave it. On the owner's Today and What's missing the row stays, with who said what and when under its name ("Sam in sales:
buying elsewhere, Dec 30"), until the owner marks it handled themself.

**Every press is there to be undone.** "Two, both are right" and "this one is right" stand under Handled with Undo like the rest.

Open says how many there are and shows the first of them; "Show all" opens the rest. "New" is said of the few that came since
they last looked, and of none when that would be most of the list.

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
- For the owner a gap opens on its facts and one filled button, Build it. What this table lists is under it, closed until it is pressed (`gapPane`).
- A note is about an invoice, a bill or an order. None is written to win a customer back. It opens in their own email or is copied. An address stands on it only where their files hold one; none is made up.
- Every figure is worked out from their files. No figure is typed into a screen.

- What must be pressed is on the screen when a row opens, with nothing to scroll for, at the two sizes most desks have: 1280 by 800 and 1440 by 900 pixels. [inference: the two sizes tested] [count]
- **No press is dropped.** One made while another is being kept waits its turn, and until then its own buttons say they are taken.
- **One press counts once.** Each carries an id of its own, kept in the same save as what it did (`lib/once.js`). When an answer
  is lost on the way back, the screen asks what stands and says that. With no line at all it says it can't tell yet.
- **Undo is shown only where it works.** What a lost answer finds kept comes back with its own undo (`undoOf` in `lib/once.js`). Where there
  is none, no Undo is shown.
- **A press that wasn't kept is named and stays.** The row, by name, what was pressed and why it wasn't kept, over every folder, until they
  read it or that row's press goes through. A later one that is kept doesn't take it away.
- **No day is given that nothing will happen on.** A paper said to be right, put right, arrived or canceled is not raised again, so no
  "Back" day stands beside it.

## A price that is typed

`lib/price_box.js` reads it, for the box and for the press that keeps it, so the two never differ. Nothing, letters, zero, under
zero and a comma where the cents go are refused in one plain sentence, and nothing is kept. A price more than ten times away from what they charge
now is asked about first. What stands in the box is what would be kept.

## How old your files are

- A day says its year whenever it isn't in this one (`lib/day_said.js`).
- A due day and a wait are both counted to the day the files run to (`docs/build/GAPS.md`, "The rules"), everywhere: on the row, on
  the map, in the list and in the note. A customer has one usual, worked out in one place. That a payment may have come since is said, with that day.
- A customer with invoices past due is held to how they paid before the oldest of those was sent (`beforeSpell` in `lib/flow.js`, from five [inference]
  paid by then). Paying two old ones late doesn't make late their usual, and the row then says "before these".
- Where the files stopped longer ago than this business ever goes between invoices (twice its longest wait, and at least two
  weeks [inference]), Today says so at the top. A note is offered only after the owner has been told and asks for it anyway.

## Who may

Today is one screen for everyone the owner added: the same list and the same open row, cut to what their role may see and do.
The owner, and a manager who sees costs and prices, get all of it. Staff get the rows their role can work (`worksOn` in
`lib/access.js`, `docs/build/ACCESS.md`), worked out on the map as they may see it, never the owner's with parts taken off. They
keep what a customer said and what became of an order, and may undo their own press and nobody else's. A new price,
Handled, putting off and what a wrong paper should have been are not theirs. On a thing's own page an action is open to the
roles `WHO` gives it.

## What checks it

`lib/today_work.test.mjs`, `lib/today_fit.test.mjs` (what an owner found wrong on 2026-12-23, a test each), `lib/staff_fit.test.mjs`, and
journeys in a browser: `app/today`, `app/worked` (one row of each of the seven kinds, each seen again elsewhere),
`app/worked-software`, `app/staff`, `app/today-slow` (a slow line and a lost answer), `app/today-kept` (one press not kept, another kept after it), `app/today-price`, `app/today-fits` (what must be in
sight, at both sizes) and `app/today-names`. `node scripts/trial/gaps_bench.mjs` scores the rows themselves.

## Not there yet

- Reading an answer out of a customer's email. The owner presses what they said.

## Next action

- Give ticked rows to a person from Today. On a list's own screen in Build it is there (`docs/build/WORK.md`).
