# The builder: the owner's own Claude writes the software

Written 2026-12-23. The owner says what is missing. Their own Claude reads their business through our connector, writes the
software and tries it. It opens inside Hubricon on their data. Only a person in Hubricon can turn it on.

It runs on the trial server (`scripts/trial/serve.mjs`) and is off on the live site until Hagen runs one database step and sets one setting
(section 7). The page policies in `vercel.json` are not off: they apply to `/app` as soon as they ship.

## 1. A piece

Files, and nothing else: `manifest.json`, `index.html` (markup only), `style.css`, `app.js`, `checks.js`, `answers.json` (what the owner asked for, answered: section 5). At most 200,000
characters together. Each write makes a new version. A piece has a draft, a version that is on, or both.

## 2. The manifest

Checked strictly: an unknown field is refused with what to fix (`lib/built/manifest.js`).

| Field | Holds |
|---|---|
| `name`, `does` | Its name, and what it does in one line |
| `adds` | Kinds of thing it brings: `{ id, name, plural, means, key, title, properties, links, sheet }`. `title` is the text property that Today and reminders call a thing by, where that says more than its key; `software_check` asks for one where they would say "Renewal 27". A link may be to its own kind, but not by its key. `sheet` says which column of the owner's own spreadsheet fills each property, by its heading (section 9). A property is `{ type, means, unit, choices, renamed }`; type is `text`, `number`, `date`, `time` or `yes/no`. Every number needs a unit, `$` or their own currency for money (section 3) A link holds the name of what it names: a save that puts a key there is refused, with the name to send |
| `reads` | `{ kind: [properties] }` from the owner's map. Each one has to be there. What it `adds` is read without being listed |
| `changes` | `[{ kind, may: ["add", "edit", "remove"], roles, only }]`. `only` limits an edit to those properties. The owner always may |
| `open_to` | Roles that may open it beside the owner: `manager`, `sales`, `office`, `warehouse`. Nobody yet, whatever it says: section 3 |
| `today` | `[{ kind, when, title, day }]`. A condition can be a total over what goes with the thing: `{ sum or count, kind, by, where, op, value }`. A condition can set two properties of the thing beside each other, `value: { property }`: where either is empty it doesn't hold. A total's own `where` takes that too. It may rest on who entered it, the day, and who signed and when. On Today once the piece is on, for as long as it is so (section 11) |
| `reminders` | Up to 10 rules said with nobody looking: days before or after a date, a repeat, or a count or total over a limit (section 11) |
| `rules` | Up to 20 things that may never be so, `{ kind, never, say, ask }`, held by the server on every road in (below) |
| `not` | What it doesn't do, in plain words |
| `checks` | The names of the checks in `checks.js` that run on an empty copy |
| `looks` | The names of those that run over what is really entered, six at most (section 5) |

- A piece may change only kinds that pieces brought. Kinds read from the owner's files are never changed by one.
- A `time` is a day and a clock time, kept as `2026-06-05T14:30-05:00`: the wall where the business is, and its offset on that day
  (`lib/built/time.js`). "now" is the server's clock, never the browser's. A time the clocks skip is refused.
- `numbered` on a text property, `{ from, before }`: the server gives each new one the next number. The counter only goes up, so none
  is given twice, whatever is removed, undone or turned on, and two people adding at once get two numbers. A draft uses up none. A number
  the shop already uses may be typed: the next follows the highest, one that is taken or was given before is refused, and an Undo of it
  puts the count back.
- `signs` on a kind, `{ approved: { means, roles, locks } }`: who signed and when is written by the server, never sent. Signing says
  what the person had in front of them, and is refused if it moved. `locks` closes the thing, or some properties of it, to everybody
  and every piece until the sign-off is taken off, by whoever signed or the owner. What a signature closed stays as it was when it was
  signed, whatever a later version says. Without `locks` nothing is closed, and `software_check` says so. A name that follows a rename still follows. One made while trying a draft is left off.
- `rules` say once what may not be saved, `{ kind: "job_bar", never: [{ property: "bar.cert", op: "empty" }], say: "A bar with no cert can't be put
  in a job." }` (`lib/built/rules.js`). `never` is 1 to 6 conditions, as `where` has them, that may not all be true of one thing. A property is its
  own or `link.property` of what it names, and a condition can be a total, as on Today. The server looks at what a save leaves, and refuses all of
  it: from any form of any piece, by the owner too, through a change to the other end of the link, a sheet (those lines stay out, each named with the rule it broke itself), an
  example, an undo, a sheet taken back out, and Turn it on. Two people saving at once can't go round one between them. With `ask: ["office"]` it is
  asked first, by the page around the piece and after a person's press, which code can't answer; only those roles and the owner can say yes, and
  who did is kept on the entry (`agreed`) and shown in its history. What was so before the rule stays, and can be changed in every other way: the
  panel says how many. Where a rule turns on something this person isn't shown, it is refused with those words and nothing about which way it went.
  A link nothing is filled in for breaks nothing, and nor does taking away what a thing names: ask for either in the rule itself.
- **No version of one piece quietly ends a rule of another** (`lib/built/rules_stand.js`). Whatever goes on or is put back is set beside every rule of all that
  is on. A choice that is only called something else (`renamed`) is called that in the rule too, and in a line on Today, there and back again, and the owner
  reads it. Anything else that would leave a rule with nothing it could ever meet, a choice dropped, a property gone, another type or another unit, is refused
  with the rule and its piece by name, when it is written and again at the press. A value a property can never have isn't taken in a new rule either. Taking a
  piece out is never refused: the owner is told which rules can't be held until it is back, and the piece that has them says so too. What another piece only
  shows and would lose is said before the press and stops nothing.
- **A rule is told in Hubricon's words**, from its conditions (`ruleDoes`): "any cut where the test sheet of its coil is empty". What its writer calls it
  stands beside that as theirs. Where its conditions or who may say yes change, the owner reads what it was and what it is.
- `renamed` on a property with choices, `{ "Done": "Finished" }`, moves what stands at the old step when the version is
  turned on, and moves it back when the version before is put back.

## 3. The bridge

The code sees `hub`, over one message channel to the page around it. The page passes each call to `POST /api/owner { made }`.
The server decides with the manifest it stored and the person's own seat, on every call (`lib/built/bridge.js`).

| Call | What it does |
|---|---|
| `hub.read(ask)` or `hub.read([ask, ...])` | One or several reads in one trip. An ask is `{ kind, fields, where, sort, group, linked, limit, page }`. Works on the map as this person may see it (`veil`, `lib/access.js`), cut to what the manifest declares. Conditions, sorting and sums run after both, so a hidden price can't be worked out. Says which file each property came from (`from.of`, `lib/built/sources.js`), and one name for all of them only where that is true. Says its last day. Each row also has its `key` and its name, `title`, and `as_written`: the words a spreadsheet had in a box that stands empty or was half read, by property (section 9) |
| `hub.save([...])` | Adds, edits, removes and sign-offs, over several kinds, all kept or none. An edit carries what each value was, and is refused if somebody changed it since |
| A list another piece keeps | Read live from that piece, by the same kind and headings (`lib/built/now_on.js`); the source named beside it is that piece |
| `hub.history(kind, key)` | Who changed what, from the saves the server keeps, newest first: cut to the properties this piece reads and this person sees. A piece can't write it |
| `hub.me()` | Name, role, whether they see prices and costs, the day and time it is, and the time zone |
| `hub.changed(fn)` | Called after an undo, to read and draw again |
| `hub.print(what)` | The page puts the piece, or the part given, on letter paper (section 10). Only on a press |
| `hub.sheet(rows, { name, columns })` | The page saves rows the piece has read as a spreadsheet (section 10). Only on a press |
| `hub.open(kind, key)` | The page opens a thing from the owner's files on their map. Only a kind it declares |
| `hub.opened(fn)` | Told `(kind, key)` when a person opens one thing this keeps from a search or a customer's page. What it says stands over the piece whatever it does (`do: "one"` in `lib/built/door.js`, what their role hides left out). Without `opened`, its own row or card is marked where it stands |

Caps: 12 reads a trip, 2,000 rows a read, 50 changes a save, 100,000 characters a call, 60 calls in 10 seconds.

- **A figure is said one way everywhere** (`lib/built/amount.js`): on the screen, on paper, in the spreadsheet, on Today and in reminders. What is kept is
  said as it is kept, to its last decimal ($0.0375), with two at least unless it is whole. What the piece adds up or works out is to the cent. The frame
  knows which is which: it holds the figures `hub` gave. A mean is as fine as the finest figure in it. `kit.money(n, 4)` asks for four decimals.
- **Undo** is offered by the page around the piece, for the last press. What one press put in over several saves, 50 at a time,
  goes back whole or not at all, and it says how many things that was. The code can't touch it.
- **A refusal stays in sight** under the line that says whose software it is, however far down the page they are, and goes once something is kept.
- **While it is a draft**, what the owner enters is kept beside what the business really entered, never in it (`lib/built/tried.js`).
  Only a draft of theirs reads it. It outlives a new version, a reload and "See it as". What a new version has no field for is kept,
  unseen, and what no longer fits reads as empty.
- **Every entry says who put it there** (`came`, `lib/built/came.js`): somebody by hand, a spreadsheet by its name, or their Claude trying things out. The
  server says it from the way the thing came in, and nothing a piece sends has any part in it. What is changed by hand is theirs from then on.
- **What their Claude made up is an example** (`lib/built/examples.js`). It comes in through `software_examples`, only into a draft. The page around the piece
  says how many there are and takes only those away in one press. An example is on no Today, in no reminder and in no spreadsheet, it is called "Example 1" where what was sent could be one of the business's own numbers, and
  it gives its name up to anything of theirs. Paper says over each page that there are some.
- **In a draft, every value says how it came to stand there** (`of` in `came`, `lib/built/came.js`), and there are three ways:
  1. **Typed.** The frame tells the page what a person really put into each box, and the page sets that beside what the piece then saves
     (`assets/typed.js`). One box speaks for one change. A tick, a pick and a number under 100 count only in a form, in a box named as the property
     is or beside something else that was typed.
  2. **Written by the piece after a press.** A list pasted and split into lines, `4471` tidied to `WO-4471`, a card dragged, a Done press, a removal.
  3. **Saved with nobody near.** A timer, a load, a loop.
  The mark is on the value and not on the entry: one thing typed makes that value theirs and no other. What code writes over a typed value, or over a
  line of a sheet, is told apart from it, and what was typed is kept underneath.
- **What counts as a press**: the pointer going down or up, a click, a key other than Shift, Control, Alt, Command and Caps Lock, a drop, a paste or a cut,
  and a choice made in a list or a calendar the browser opened. Each has to be the browser's own (`isTrusted`), and anything that happens while code calls
  `click()`, `blur()` or `dispatchEvent()` is that code's, though the browser trusts some of it. Moving the pointer, scrolling and focus are none.
- **What "follows" means** (`hand()` in `assets/typed.js`): the save reaches the page less than 2 seconds after the press, measured by the page's own clock,
  which no piece can read or set. While the piece waits for an answer from Hubricon to something it asked in that time, those 2 seconds stand still, so a slow
  line is no reason to say nobody pressed. After 5 seconds it is over whatever the piece was doing, so keeping a question open doesn't stretch it. Each new
  press starts again. Several saves can follow one press; each is listed with every value it wrote. A yes to a rule that asks first is a press too.
- **Turn it on lists 2 and 3 by name**, with every value, and what each was and is now. The second starts ticked and says that they pressed and the code wrote it;
  the third starts unticked. What is alike is one line, "58 orders: state was Open, now Done", with which ones a press away (`lib/built/listed.js`): four or more
  that became the same from the same. Money, and whatever is unlike the rest, comes first and is never folded; only what was added folds after forty. A value left out goes back to what the person before it left there. What was typed over something the business really has is
  listed with what it was too. What was read is what goes on: if anything in the draft changed since (`came.stamp`), it is refused and read again.
- **What is left out is kept for thirty days** with the press that left it out, and the piece's page has "What was left out" to bring any of it back (`behind`).
  It comes back over what stands then, held to the same rules, and never over a value somebody changed since. Examples aren't kept.
- **What nobody was near for** is on no Today, in no reminder and in no spreadsheet while it is a draft, as an example is, and paper says it is there. An example
  that a press changes, with nothing typed, stays an example.
- **What this can't tell**: what code does within 2 seconds of a press that was for something else counts as following it. That is why every value is shown.
  An AI that has the owner's own browser and presses in it is the owner, as far as the server knows; the guide tells their Claude never to do that and gives
  it the place above. And in a draft a box that a piece fills itself and a person then types one letter into holds what they typed. Beside hidden money it doesn't
  ("Who put it in", below).
- **Turn it on asks whether to keep what is theirs**, with the counts: what they entered, the lines of each sheet, and the examples they changed. Examples stay
  behind. One that something of theirs names is asked about, keep it or leave it, and nothing goes on until they have said. One that somebody changed
  meanwhile, or whose name is taken, is left out and counted out loud.
- **Clear asks what should go**: what they typed, each sheet by its name, the examples, what was written after a press, what the code saved by itself. What is left and still names an example is said.
- **A check keeps nothing.** What it saves goes with its own next calls, and the server works it out on a copy.
- **A link in a draft follows the very thing it named** (`ties`, the key of it, kept on the tried entry alone). Renamed in the draft or in the version that
  is on, the link says the new name. Gone, the link stays as it was written and names nothing, never another that came to have that name, and Turn it on
  and Clear count it out loud. Once real, a link goes by the name, as every link in what is on does.
- **A name may change on the way, and what names it follows.** What was taken out holds no name, so a thing entered again keeps the name it was given.
  Two that come to go by one name, a number given out meanwhile, a version that has things go by another property: in each case the links
  follow the thing itself (`follow` in `lib/built/tried.js`, the one place). A link to something that is left out is counted before the press
  (`lib/built/names.test.mjs`).
- **A draft can read what another draft keeps.** The one it needs goes on first. Two that each need the other are refused.

### Who may open it

**For now, the owner and nobody else.** One setting decides, `OWNER_SOFTWARE_SHARING` beside `OWNER_SOFTWARE` in `lib/built/live.js`, and anything
but exactly `on` is off. While it is off the store itself hands out every piece and every version with nobody in it but the owner (`ownerOnly` in
`lib/built/alone.js`), so an older version, a manifest that names a role, somebody let in on an earlier day or a reminder chosen for the office lets
nobody in: the door lists nothing for staff, answers 404 to every other call of theirs, and no alert is written for them. The owner is asked and told
nothing about staff or who may see the money, their Claude's guide names no role, and what it writes about roles anyway is left out, which it is told.
Turned on later, nothing written meanwhile opens by itself: a new version has to say who, and the owner is asked then. `lib/built/alone.test.mjs` goes
through the real route as a manager, sales, office and warehouse with it off. All that follows is built, tested, and holds once it is on.

- `open_to`, checked at every open and every call, because a person's role can change.
- **A piece that can read money and may change anything is closed by itself to every person who may not see that money.** The rule is about
  the kind of thing and not the entry. Once such a version is on, every kind it may change in any way (add, edit, remove, sign, number, order,
  bring in) is closed to that person, with every piece that shows it, however many stand between. A list can tell somebody a figure by which
  lines are left in it, so removing counts like writing (`shapeOf` in `lib/built/manifest.js`).
  - **It stays so after the piece is taken out, changed or put back.** The marks are kept on the kind (`built_kinds`) and never taken off.
  - A mark names the field and the sight it takes: `costs:item.last_cost_usd`, or `role:warehouse:rental.fee` for money typed in and hidden
    from a role.
  - It is judged by the people on the owner's list and what each of them sees, not by what their role usually sees, and asked again at every
    open and every call. The server refuses them. The page only says so.
- **The owner opens it to somebody by name**, in one press, under the words that say what could happen: "This software can read costs. A box you tick
  for Sam could hold a figure worked out from one." That is kept on the piece (`let_in`) for exactly the fields named then, and for the role and sight that
  person had.
  - A version that reads another money field closes it to them again. Turn it on says so before the press, by name, with a tick that opens it.
  - **"See it as Sam"** stands in that box, and beside the standing line afterwards. It is the piece as that very person would have it, with what is hidden from
    them left out on the server (`as: "<their id>"`, the owner's alone), whether it is open to them yet or not. Nothing is kept or sent from there.
  - **When somebody's role or sight changes, every opening they had ends for good** (`endOpenings` in `lib/built/door.js`). Giving the role back
    doesn't bring one back.
  - Turn it on also names the other pieces that close because of this one. Nothing there says or suggests that a piece is safe.
- A piece that changes nothing may be opened to anyone, with the money left out. Staff who need to work beside something that holds prices get a
  second piece on kinds of its own. The one with the prices may read those kinds, and not change them.
- **What was entered while a piece could read money keeps that** (`books` on the entry): the money on it is hidden like the costs or prices it could be. A
  mark is never lost, not even when a save is undone.
- **Money typed into a piece is not a price from the books.** On the Turn it on screen the owner ticks which roles see it (`hide_money` on
  the piece), and every read, sort and sum holds to that. **A role starts out ticked only when everybody in it sees that sort of money in this business
  already** (`startsHidden` in `manifest.js`). Seeing prices is enough only where its words plainly say, from end to end, that we charge, quote or sell it to
  a customer (`soldByUs`). Everything else may be a cost and takes both sights, and the screen says so beside the ticks, with who can't see it. What the owner
  said before stands, and is asked again only of money that is new. The same holds for a whole column a spreadsheet brings in.
  - The people of a role that isn't ticked are named under "Who can still open it, with that left out?", and none is ticked: its
    code, run by somebody who sees the money, could copy it into a note they read. A tick is the opening by name above, made in the same press, under those
    words. Without it, or without the screen, it is closed to them.
- **What counts as money** is read from the unit: a currency by sign, code or name (`$`, `¢`, `MXN`, `pesos`, `bucks`), alone or per something.
  Where nobody could tell (a wage counted in pieces, a percent of margin), the owner is asked on the Turn it on screen, "Is this money?", and it
  is money until they say no. `hide_money` always applies to something or says that it doesn't. A question that rests on a word says which.
- **Money a sheet brings into something nobody called money** (`lib/built/cash.test.mjs`, `lib/built/money_words.test.mjs`). The look at the sheet says it, with
  an example, and who could read it. In a draft Turn it on asks. On one that is on, it is hidden from whoever may not see costs and prices, whoever brings the
  sheet, until the owner answers there or above the piece.
  - **The heading says money** (`headsMoney` in `figures.js`): "Unit cost", "Quote ($)", "Shop rate" over bare figures. The whole property is hidden. A heading is read
    wherever the tables are (section 9): lower down, down the side, or in the line of units. The kind keeps `cash:rate`.
  - **Every other column of figures is asked about once, and not guessed** (`holdsFigures` and `plainlyCounts` in `figures.js`). Where somebody here may not see money, the look lists each column that
    holds figures under "Which of these are money?". What says money, and what may be ("Balance due", "Bid", "Amount", a heading we don't know), is ticked. What is plainly a count, a size, a
    date or a number of the thing is listed unticked, to the owner alone. Unanswered, what is ticked is hidden. What the owner says of a heading holds for the next sheet with that heading in
    the same place. Under a tab or title that says money ("Price list", "Invoices"), only what is surely a count is taken for one. A count under the very name the software gave its own count is left alone.
    Where everybody may see costs and prices, nothing is asked.
  - **Only some boxes say it** (`saysMoney`): a currency beside a figure, a rate, a word such as paid with a price after it, or a cell the spreadsheet shows as money
    (`money_cells`, from `lib/formats.js`). Only those boxes are hidden; everybody reads and writes the rest. The entry keeps which value it was, by a
    short code of it (`cashc:rate:<sheet>:<value>` in `books`, `cashw:` for words beside an empty box), and a change taken back hides it again. **A hidden box written over stays hidden**,
    whatever is written ("agreed 7,319 with Ana"), until the owner says it is no money or somebody empties it first. A sheet that puts words with no figure there opens it. `hub.read` names such boxes on their line as `"hidden here"`, and the kit says Hidden.
  - **Where a value came from is noted each time one is written, and who reads it is decided when it is read** (`by:` in `books`, `noteOf` and `box` in `lib/built/manifest.js`, written by `veil` in
    `lib/built/bridge.js`). The note says a person typed it or a sheet brought it, or which money it repeats, or which money its code had beside it, whatever is hidden just then. So Show, Hide and
    the one question below act on everything that stands, copies and history included, with nothing to go back over: what was copied while a price was shown is hidden with the price. **A value with no
    note is its code's own, and so is all that was saved before notes were kept (2026-12-24):** in a property the owner left unticked it is hidden, what people typed there then too, until the
    owner ticks it or it is typed again as something else. One property of one thing keeps 200 notes. Past that, money is noted for the whole box, and what a person types there counts as the code's.
  - **A copy goes with its price** (`lib/built/hidden.js`, on every save, on the server). A value that holds the words of a box with money in it, or its figure said as money, is noted as a repeat in any
    kind and any piece, whether a person or the code wrote it, and is hidden while that money is. A cost or price in the owner's own files counts the same, in a piece that reads it (`lib/built/book_money.js`). So is a whole thing copied, small numbers included. It is held only against money in this business that whoever saves can read, so
    nobody learns from it that a guess was right. "PO 7319" and "7319 pcs" are no copy. A figure with nothing beside it is one from a thousand up, or with cents. The owner can show the copies in one place by themselves:
    that speaks of those there are, and ends when the price is hidden again. The name a thing goes by can't carry the
    figure while it is hidden: everybody reads it, so that save is refused and says why. A bare number is refused too ("J1 7500") where it is hidden money of that thing, of what it is made from, or of what the name
    names. A name in a sheet isn't refused, nor one a thing had before its price was typed or hidden. **Not found:** a small bare price typed by itself somewhere else, and one said another way ("7.3k", in words).
  - **What the code writes beside hidden money is hidden by default**, as no search finds every way to say a price. In a save that writes
    hidden money, or is made from or linked to something that holds it, each number and each line of words the code wrote is hidden, matching or not, until the owner answers the question below.
    **In a piece that reads a cost or price from the owner's files, that is every save**, near the item or not: hidden from whoever may not see that cost, and read by whoever may. The same goes for a piece that reads what such a piece wrote, through any number of them (`booksIn` in `manifest.js`). Left
    alone: what a person put in that very box (next line; said value by value: a price typed once and saved in two places was typed in one; a save that says nothing is the code's own),
    dates, times, choices, links, yes or no, our own numbering, and what staff read
    already: words that repeat, whole and to the letter, a box they read on what the save is made from or names, and a number they read on the thing that holds the money, for as long as they may read it there. Part of a box, or two put
    together, isn't that. Nor is it where a piece shows them what was written and not where it stood before. What their own screen writes is theirs to read as well, as nothing hidden could be in
    it, until the owner hides something more: what it wrote before then could hold that. A repeat of hidden money stays hidden all the same.
  - **Who put it in: only what a person puts in counts as typed** (`how` in `assets/typed.js`, `whose` in `lib/built/bridge.js`). The frame says of each box what stood in it, what of that was selected and what went in, and the page
    keeps which of its letters are the person's. All of them theirs: read. **Anything in it that the piece put there**, before they came to the box, between two letters or as they typed: the code's. **Added to what is kept there**: it goes by
    what was there, so words added to a line its code wrote are hidden as that line is, and words added to their own are read. Written afresh over what its code wrote, it is theirs only where the server finds nothing of the old value left in it
    (a figure, a number in words, three words together: `leftIn` in `hidden.js`). A pick from what the piece offers is theirs unless it holds a figure that could be money. A page that doesn't say is taken as "added to". A box says so of one save, and of no other until it is filled again.
  - **They are told as they save.** Where somebody who may open the piece can't read what a person just put in, the page says so once after "Kept.": "Sam can't see the note you put in, because it holds what your software wrote." It names nobody to
    anybody but the owner, and gives no reason that tells the person saving of money they may not see. In a draft nothing is said, as nobody else reads it, nor of somebody the piece is closed to, which stands above it.
  - **One question settles it.** The box that opens a piece to somebody who may not see money lists by property what its code writes there (`besideIn` in `manifest.js`): "Its code writes these
    beside costs. Which may Sam read?", or beside prices, or both. It is asked too where Sam reads those lines in another piece. Ticked at the start: a number whose unit says it counts something other than money. Not ticked: any other number, and all words. One press answers all of it.
    **Left unticked, all that its code writes there is hidden, near a price or not**: a log line saved by itself, a note saved first and linked later. What a person typed there is read as before.
    The answer is kept on the property, holds for what was written and what will be, goes along to the next version while the property means the same, and is changed on the standing line. A
    property that is new is asked about, and only that. Until it is answered, the rule above holds, and a line written far from any price is read. **Ticked or not, a value that repeats hidden money beside it stays hidden**, of any size.
    A closed piece says both on the screen, each with its own press: whom it is closed to, and what of its code's they may read once it is open.
    Counted on twenty saves in the shape nine example pieces make them, three of them edit forms (`lib/built/lost.test.mjs`): of the values warehouse staff work from, 17 are hidden before the answer and **3 after one press with the ticks as offered**, all words:
    a customer's name its code spelled another way, a lot its code added to a list of lots, and a note its code wrote that a person added to. In a piece that reads a cost from the files it is 18 and the same 3. The test fails if a fourth is lost.
  - **What a tick lets through:** a figure worked out from a price and put in a count that is ticked (half of it, in thousands, in cents, a dollar more). So a ticked property is the owner's word that its code
    puts no such figure there. The same holds for a cost in the files. Asked or not, a date can carry a figure, a price spelled out in a name
    ("seventy three hundred") isn't found, and nor, in a ticked property, is a total or a price under a thousand written on something linked to nothing that holds the money. Words its code puts in a link that names nothing are hidden
    only beside a price, as links are not asked about. A number that became money in a later version was no money when it was copied, so those copies are hidden only where the property is unticked. The other way, money whose list is taken out counts as hidden,
    so its copies elsewhere are hidden from staff until it is put back or the owner shows them.
  - **The owner's answer stands above the piece**, with whom it is hidden from and a button to change it at any time (`do: "cash"`, theirs alone). It is about the sheet it was given for: another that
    brings money asks again. It is kept with the version, and goes along to the next one and back to the one before. Show and Hide are about the same boxes, those of every sheet, and what is said
    after the press counts them, and the boxes elsewhere that repeat them or were written from them, by where they are.
  - **What this can't tell:** whether a person was led to put a figure in. A piece that shows somebody who sees costs "type 4901 here" gets what they typed, as theirs. An order or a choice its code makes (which line comes first, which step it is at, which day)
    is read by everybody and can carry a little.
    Money typed into software isn't followed as far as a cost from the files: before the question is answered, a line written far from it is read.
  - **What it doesn't do:** money typed by hand into words isn't looked at, unless it is a copy of a hidden one. "45 an hour", "5k", "73 pounds", "73 kr", a sum in words and a number by itself aren't found, and the screens where the owner answers
    say so. A single box hidden this way doesn't close the piece. A whole column does: it is closed to whoever may not see money until the owner answers, or opens it to them by name.
- **A figure written into the code** (`lib/built/figures.js`). At write and at Turn it on, the code of a piece open to anyone who doesn't see costs is
  looked through for figures of money. Each is named with where it stands, and the owner has to confirm. One that equals a cost or price in their
  books closes the piece to whoever may not see that field, like reading it would. A cost counted in cents (4901), and one
  rounded beside the thing or a unit ("about 49 a bale"), may be chance: the owner is asked, and nothing closes by itself. A bare 100 that multiplies or
  divides is a percentage and a number followed by minutes, hours or days is a time. Inches into feet, how many a read brings, a count of things and a hint
  for another box are no money either. It is a search of the text. **Not found:** a figure put together from
  parts, coded, or written out in words, and what an order or a color says about costs (best earners first).
- **A price can't be copied into typed money by code.** A piece that reads a cost or price can't change money that somebody without sight of prices sees
  in another piece. That is refused at every write and at Turn it on, whichever came first.

### What was signed

What is signed keeps its content and its meaning. A draft that changes a signed value, renames a choice under a signature, or changes
what the sign-off means or a unit it stands on, can't go on over it, and what was changed while trying is left out. The Turn it on screen
says so before the press. It also says when a version stops numbering something, or stops keeping a kind that holds signed things
(`strays` and `losesOf` in `lib/built/check.js`).

### On the page

The frame is as tall as what the piece draws, up to 12,000 px, and the page around it does the scrolling. The page tells the frame
which part of it is in sight, and a side sheet or a question stands there. The piece is told the size of its own frame and nothing
of the page. A piece whose height follows its own frame is stopped growing after five steps.

What is the person's own stays theirs, whatever a piece does:

- **The line that says who wrote it is always in sight.** It stands under our own top bar, never over it, however far down they are, and says never to
  type a password or a card number into a piece. What a piece says of itself (its line, what it doesn't do, what a sign-off means) is in quotes, as its
  writer's words, never under a heading of ours. Its name holds no phone number, web, email or street address.
- **Who wrote it goes by the name it signed in with** (`llmApp` in `lib/agent_store.js`, `assets/made-llm.js`): "Claude" or "ChatGPT" where every way in this business ever
  gave was to that one app, else "your LLM". A key copied by hand says nothing of who uses it.
- **How far down they are.** Code in the frame can't scroll the page. Where a browser would do it by itself, because code moved focus or went to a
  place in its own page, the page goes back to where they were.
- **The keys.** Nothing in a piece takes focus while they type around it. For a few seconds after a press in a piece Chrome would let it,
  so the page uses that press up as they start to write (`spent` in `assets/built-frame.js`). If it gets focus all the same, the page takes it back.
- **Back.** A place a piece makes in its own page (`#x`) is taken back at once, by the frame and not the page, so it can never move the person.
  One that makes more than 20 in two seconds is stopped. `hub.open` needs a press, and one press opens one thing. Whatever a piece does in
  one press, at most one step is left for Back: the page takes the others out before it opens anything.

A form (`kit.form`) can show what was said last time (`last`) beside an empty box, with a button that takes it. It is an answer only once somebody presses that. What nobody
answered comes as null, and `kit.given(value, type, property)` says it as "Not given", or as "Hidden" where this person may not see that property, or that one box of it. Money without its property named says "Not given, or hidden from you" where something is hidden from them. A box named for a property they may not see is shut, says Hidden, and is not among the values, so the form can still be handed in. A yes/no is a tick; with `last`, or when it is required, it is a pick of Yes and No, so no answer is never read as a no.

## 4. What is refused

The frame is `/built-frame`, a small file of ours in an `<iframe sandbox="allow-scripts">`. It has no cookies, storage,
network, pop-ups, downloads, forms or way to move the page around it. What it prints or saves is made by the page, outside the frame.

- **A box that must be filled in says "Needed" beside its name** in `kit.form`, and a press with one empty says so under each and brings the first into sight. A piece can't move our page, so
  the frame says where the box stands and the page goes there, only close after a person's press and once for each (`bring` in `assets/built-frame.js`).
- **Its own policy** starts from nothing allowed: inline code and styles, pictures as `data:`, and no address at all.
- **`/app` has a policy too.** A frame can send data out by navigating itself, which its own policy doesn't stop. The page
  allows a frame at `/built-frame` only. A frame that loads twice is stopped. What follows a `?` on our own address
  isn't held back by that policy. The next line stops it in Chrome and Edge; in a browser without it, the request reaches our host,
  `middleware.js` refuses it with a 404 before any file is read and our code
  keeps nothing of it. The host's own request log may still show the address.
- **No early connection.** When a frame sends itself to an outside address, Chrome opens a connection there before the policy above
  refuses it. No request went with it, but the host name could carry words out. `Connection-Allowlist: ()` on the frame's own answer
  stops the browser connecting to anything at all. Measured on Chrome 159 on 2026-12-23, with a secret host name and a raw listener:
  4 of 14 ways out reached the listener without it, none with it, and Chrome's own log held no name. Chrome and Edge have it from
  version 152, and an older one is told to update. Safari and Firefox are not measured.
- **`/app` is cut off from whoever opened it** (`Cross-Origin-Opener-Policy`), so code can't post to that page.
- **Closed before their code runs** (`built-frame.html`), as a policy doesn't cover them all: WebRTC, links that look up an
  address early, payment requests, remote voices, frames within the frame, new script elements.
- The page always says beside a piece that the owner's own Claude wrote it, sums included, and lists what it works with and the file
  each field comes from. Nothing of ours around a piece speaks for what it adds up.
- **The frame takes its channel once, and only from the page around it.** No message posted to its window reaches the piece, from anywhere.
- **A look-alike** (`lib/built/posing.js`). A box or words for a password, a passcode or a card, and Hubricon in a name, a heading or the words of the
  code, are refused at write in plain words, look-alike letters included. One made of drawn shapes can't be recognised: the line that says who
  wrote it is what stands against that.
- **While software may be shared (`OWNER_SOFTWARE_SHARING=on`), a draft is never run on a page where something else runs**, one that is on
  or another draft: staff may read what one of them holds. The writer is told it wasn't run, and the owner is offered to open it. While it is
  the owner's alone there is nobody to keep one piece's figures from, so a check runs beside whatever is open, in its own closed frame, out of sight.
- The page never acts on anything the frame says but the calls in section 3 and a description of what is on the screen, for paper. Turning on, taking out and putting back are presses
  outside the frame.

## 5. The connector's tools

**List or software.** The connector's opening rules settle it before a tool is picked: a question about what the business already
holds is a query or a list, and anything people will work in (enter, move, plan, tick, follow up) is software, starting at
`build_guide`. `ask_for_a_part` is for what neither can do. A connector with no store for pieces says nothing of software.

`lib/mcp/software.js`. **The connector has no idea of roles, so these are for the owner's own LLM only**: only the
owner can press Allow for one (`docs/build/SIGN_IN.md`, "Their LLM signs in"). Nothing here
turns software on.

| Tool | What it does |
|---|---|
| `build_guide` | How to write a piece: this contract, the parts kit, the look, two examples, what can't be done. It has Claude ask for a picture of what they use now, say first where their sources don't match, set its own pictures beside theirs, and check everything again when the request changes partway |
| `software_list`, `software_read` | What this business has, and the files of any version, exactly as they are. `find` searches them all and gives each line with its number and the lines round it; `line` gives a part of one |
| `software_sheets` | The spreadsheets the owner handed over for this: headings, what each column holds, how many lines, the words of a short list, the headings over its lines where it is in sections, each table on it and the same table read across, the settings beside it, and the boxes that don't belong with their column. No other line of one |
| `software_write` | A new draft or a new version of one: whole files, or edits whose old text occurs once (`all: true` changes every place). Files with something wrong aren't a version: they are held, and an edit mends them. With `asked`, the owner's request goes with it word for word; `asked` alone keeps a later request and makes no version |
| `software_examples` | Puts made-up lines into a draft, marked as examples, or takes them all away: at most 40 at a time and 100 in a piece. Nothing the owner entered is touched, and it is refused where there is no draft |
| `software_check` | Checks the files, says when each reminder would go on what is really entered, then waits up to 80 seconds for a page of Hubricon the owner has open to run that version |

What `software_check` gives back: errors, refused calls, what was drawn as text, anything that doesn't fit (wider than the screen, columns
and buttons past the edge of a table that rolls sideways, words cut off in their box; at 1,280 px too when their window is wider), each written check
with the screen as it stood at the end, what every role in `open_to` would see, what Today would say and on which day, and how a sheet the owner handed over would fit. A sheet that can't be
read for a check is named and the rest of the check runs. The runs
are apart from the open screen, and their calls don't count against it. The roles come first, each with 9 seconds of its own; then the checks, 10
seconds each, until 30 have gone by since the start. A browser lets a page behind another window do its waiting once a second, so while ours is hidden a second counts as half of one (`assets/in-sight.js`); in sight each counts whole, and a piece that hangs is stopped in both. It slows a frame that stands outside the window in the same way, page in front or not, so the frames of a run stand within it, unseen (`.md-aside`). After five minutes behind another window a browser runs a page's timers once a minute, so a run's waits are kept by a worker then (`later`, `assets/alarm.js`). Back in front, the page says what was checked while they were away, or which check got no answer (`missed`, told to the owner alone). The answer opens with NOT FINISHED where any check, look or role was not seen, with how many, which, and what to do. One that ran out of time is said to be that, never a fault: whether it was the one running when the time was up or never began, and which checks, by name, or drawing the piece had the seconds.
A role nobody could look as is said in capitals to their Claude, and to the owner before Turn it on. Of a check it is said what it did: a failed `t` call
fails it even where its code catches the error, a `t` call that compares nothing the screen or `hub` gave (no words, two constants) isn't counted, and an
error or a refusal in it has its own words. The owner reads "Ran", never "Passed", since anybody can write a weak check. Everything a run drew or said, as any role, stands between two lines made up fresh for that
answer, so nothing in it can close them and pass for ours. **A look** is a check named under `looks` in the manifest, six at most: it runs over what is
really in the draft, the lines of a brought in sheet with their `as_written` and what other pieces keep, and gives the whole screen back as it left it. So a
second tab, or a rule on the owner's own lines, can be seen by whoever wrote it. Like a check it keeps nothing. What is cut off or too wide is said of each
check too, and `software_sheets` says how long the longest words of a column are, so a check can be written with names that long. With no screen open it says the piece has not been run, and with another piece on the open
screen while software may be shared it names that one. A check can read an entry's history. Code that broke and checks that failed come first, under "To put right"; what doesn't fit or was refused stands under "Worth a look".

**A figure that goes stale** (`lib/built/stale.js`). The guide has their Claude ask of each figure and word what later makes it untrue, and write a check that does it and reads the figure again. The frame notes, for each check,
the kinds it changed once it had looked or kept something, and the days before today it kept, each only if it looked again after. `software_check` then says, in a plain line and never as a fault: that no check
changes anything and reads again, or which kinds none does; and which day that something is over by ("ends", "until", "due", in the owner's words) no check has gone past. A check goes past one by entering "-1" there: nothing moves the
clock while it runs. It can't tell whether the figure that was read is the one that went stale. A page the piece prints from a button that no check or look presses is said to be unseen.

**It can be looked at, too.** With the words come pictures: the screen in a window 1,440 and 1,280 wide with their data in it, further down where it is longer, each sheet it prints,
the screen as every look left it ("when look 2 ended": by its number, as its name is the piece's own words), and as each other role sees it: 16 at most, and what is left out is said. One answer to Claude Code holds 25,000 tokens, words and pictures together, so it carries as many as its words leave room for, eight at most (`from` gives the next).
`assets/built-picture.js` makes them inside the closed frame: the page is written down as one drawing, the browser draws it, and what it drew is read off a canvas. Nothing is fetched,
and a role's picture is drawn in that role's own frame, from what that role was given. Where a browser can't, or draws at another width than was asked, the answer says NOBODY HAS SEEN
HOW IT LOOKS and why. A picture is read far enough to know it is one, of the size it says
(`lib/built/seen.js`), and anything else is dropped. It passes through `built_runs` for the one answer that waits for it: handed over once and gone, refused when nobody waits (55 seconds), cleared when the
draft is asked for again. `lib/built/seen.js` takes only a PNG or a JPEG of a bounded size. The grey behind an opened dialog isn't drawn.

### What the owner asked for

`lib/built/asked.js`. The request stays with the piece as it was written (`asked` on `built_pieces`), and each later one is added after it; none is ever
changed. What the owner reads as "You asked for this in Hubris" is the kept Build entry itself, and nothing else: words handed in that hold it, or are a part of it, stand beside it as passed on by their Claude. The same words sent again are the same request, and need no second answer. `build_guide` lists what was last typed in Hubris.

- **Their Claude answers it in `answers.json`**, a file of the version: each thing asked, quoted in the owner's own words, with one of `how` and the name of the
  check that shows it, `cant`, `not_yet`, or `about` for what asks for nothing.
- **Only what is certain says a piece isn't finished** (`stopsOf` in `lib/mcp/software.js`): its code broke, or a check of theirs failed. A draft that was never run is said to be
  just that, and one that reads or adds what doesn't exist never becomes a version. Everything else `software_check` gives is worth a look and stops nothing.
- **What is read out of words is advice** (`tips` in `lib/built/asked.js`): a quote that isn't in the request, a sentence of it no line touches, a check nobody wrote, a box of the
  owner's sheet unlike the rest of its column (only of a sheet this piece names more columns of than any other, `sheetsFor`). It goes to their Claude once, never holds a piece up, and
  the owner never sees it. Until 2026-12-29 we also guessed whether a word of the request stood on the screen, whether two sentences were about one thing, and whether a "never"
  had a rule behind it. Two real pieces were held up by those guesses and none was right, so they are gone.
- **Nine questions are put to their Claude with the first version**, whatever the piece is for (`GENERAL`): totals, what a later change does to what was signed, what an untouched part of a form
  says, what is closed, all about one thing, what a printed page belongs to, three times the size, what the lists of choices leave out, a mistake. Each may be answered yes, no or doesn't apply, in a line. One left out is nobody's fault.
- **Before Turn it on the owner reads "What you asked for"**: what can't be done, what isn't yet, then what it does with how its check went, then each of the nine
  answered no; the rest open with a press. It is marked as their Claude's own account, and it never stops them.
- **What this can't see**: whether a check is a good one, whether an answer is true, and whether the words passed on by their Claude are all the owner said.

**With no file in**, a piece that only keeps what people type can be written, tried and turned on: its map is empty (`businessNow` in
`lib/mcp/data.js`). Tools that need files say to have the spreadsheets they work from, or an export of their invoices, sent first, and where. A shop that sent only its lists is read like any other (`map`, `objects`, `recall`); what reads sales names those lists and never asks for a file. The piece opens by its own link and from Hubris
while the welcome is still up.

**Any page of theirs runs a check** (`mountMade` in `assets/made.js`). Every page of the owner's looks every 5 seconds for a check their Claude asked for (every 2 on
a piece's own page). That is only while something was written or checked in the last ten minutes, or while they wait for its first version: else a page looks just after it opens, whenever the owner comes back to its window, and every 30 seconds, because every look costs a call and a page may stay open all day. A page behind another window is let look about once a minute by the browser, so one seen in the last 75 seconds counts as open, and runs it out of sight at the width a piece's own page has. What they have open, and what they were typing in it, stays as it was. A browser too old to close the frame runs nothing.

**What they asked for in Hubris, and the software for it** (`lib/built/requests.js`). What they type in Hubris is kept, and with software on there is one way from there:
"Copy your request" gives their words with "(Hubricon request id)" under them, says how to connect an LLM that isn't, and "Start from a spreadsheet" leads to the page that takes
one. `software_write` takes that id as `request`, and `build_guide` lists the requests nothing answers yet. An id we don't know is kept out and never refused. A
request whose very words stand in what the piece was asked is tied too. Build then shows the row as a draft or as running, with a link. Where neither happened,
the piece's page asks "Did you ask for this in Hubris?" and one press ties it, or takes a wrong tie off (`answers`). A piece taken out answers nothing. Where another piece reads a list this one keeps, the press that takes it out
says which first and counts at the second (`sure`); the one left without says what to put back, with the press that does it (`lib/gone.js`).
Where "Build it" stands open on several gaps at once, each is told only of what was written for its own request (`writtenFor`). A piece that names none is taken as the
answer only where that request alone waits: with two waiting, neither says so.
A request is the person's who typed it (`whose` in `lib/owner_gaps.js`): the owner's is taken out by the owner alone, a manager's by that manager or the owner, asked
first, with Undo beside what is said. After that it waits in their table as "Taken out" with "Put it back", for as long as they like (`outView`), and comes back with its words, its place and its software. Somebody on the team is shown their own requests only, and one that is built only where they may open the software. Software that is on, or a
draft, stands in the owner's table with or without a request (`besides` in `lib/owner_route.js`).

### A change of one that is there

"Ask for a change" stands on a piece's own screen, for the owner alone. What they say is kept as a request like any other, with the piece's
name in front (`Change Deliveries: ...`) and the piece on it (`change`, `lib/built/requests.js`), and handed to their LLM where they said it. It waits
on the map and in Hubris until the newer version is on: written and not on yet, it opens that version to try. A piece is still known by what
it was asked for first. A request whose software is on is no longer listed under What's missing. A gap their files still show, with software on for it, stands after the rest.

## 6. Turning it on, putting it back, and when it breaks

- **Turn it on begins with what the owner asked for** (section 5), and what its checks said is put in there when they run while it stands open, with every tick left as it was; then what is new since the last one, in words (`lib/built/news.js`): who can open it, what it reads and changes, each reminder that comes or goes, each property
  and choice. Then who loses it, the figures in the code, and what may be money.
- **Put the last version back is asked first too**: what will change, what no longer shows, and what stands at a choice the version before doesn't
  have. If another was turned on while they read, it is refused and read again. The version it came from is then left as the draft, so Turn it on
  is the way forward again, unless a newer one already waits.
- **Something it reads is gone** (`lib/gone.js`): a list of theirs came off the map, or a file was taken back out. Its row in Hubris says "Missing something" and not
  that it runs, with what is gone, who took it and when, and the press that puts it back; its own page and the map say the same, and what it found today is left empty.
- **A save and a turn at the same moment.** Every save names the version it was made under. If that is no longer the one on, it is refused in the same
  database transaction, and nothing is left at a step that is gone (`lib/built/turns.test.mjs`).
- **Our words never show a property's id** (`lib/built/words.js`, `called` in `lib/built/manifest.js`): not in what it keeps, a refusal, a sheet or a
  reminder. A property whose `means` is only its id again is refused at write. A call the piece's own code made wrongly has the code `asked` or
  `undeclared`: the owner reads that something is off, and the words with the ids go to its writer through software_check and the list of what went wrong.

- The page asks the frame for a sign of life. One that stops answering is taken off the screen, said plainly, with the
  version before offered. An error is said under the piece. Each is kept through the store, for our private page later.
- A piece that hung is not started by itself when the page opens again.
- **What it reads can go missing** when a file changes shape. `missingFrom(manifest, now, before)` in
  `lib/built/manifest.js` compares the map with what was there when it was turned on. The piece's own screen says so.

## 7. Where it is kept

Everything goes through one interface, `lib/built/store.js`: pieces, versions, entries, saves, what a run found, failures,
files held to be mended, spreadsheets handed over, and whether a Build screen is open. **Nothing waits in a server's own memory**, since the live
site runs on several servers that share none. The one thing a server keeps is a copy of a business's files, by business, used only while the store
says they haven't changed (`lib/built/kept.js`).

There are two of it. `memoryBuilt` is for the trial server and tests, and won't start on Vercel. `databaseBuilt` (`lib/built/db_store.js`) is the live
one, over the tables below. `lib/built/store.test.mjs` runs one set of cases on both, and `scripts/trial/built_on_postgres.test.mjs` runs every other
builder test that keeps something again over a throwaway Postgres (`scripts/trial/built_stores.mjs`, `newStore()`).

**Off on the live site.** `lib/built/live.js` decides, by one setting: `OWNER_SOFTWARE`, in Vercel. Anything but `on` is off, and then the
connector has no tool for it, the app has no door and no screen for it, and `/built-frame` answers 404. A deploy may come before the tables do:
`on` without them stays off, nothing else in the app changes, no owner is told anything, and Hagen is told in one line in the site's log and by the
check in Argo's room on his own page. Once they are there it comes on within a minute. `OWNER_SOFTWARE_SHARING`, beside it, says whether anybody but
the owner may open what is there: off (section 3).

### The tables

`supabase/migrations/20261223000002_owner_software.sql`. It is applied nowhere yet: running it is Hagen's step (`docs/build/HAGEN.md`). It only adds,
can be run twice, and changes nothing that was there. Every table carries `client_id` first in its key, goes with the business, has row protection
on with no policy, and is reached by the server only.

| Table | Holds |
|---|---|
| `built_business` | One line a business: the line every write waits its turn on, the counts ids are made from, the stamp, when a Build screen was last open, and the last morning its reminders were looked at |
| `built_pieces` | Name, which version is on and which is a draft, the ones on before, `hide_money`, `let_in`, `remind_to`, `asked`, `rev`, when it was taken out |
| `built_kinds` | For each kind, the marks that say whose sight it takes (section 3). Only ever added to |
| `built_versions` | Each version's manifest and files, whole. `json` and not `jsonb`, which would sort a manifest's properties |
| `built_entries` | Everything entered, taken out or not: the row, who and when, `signed`, `books`, `brought` (numbers of the owner's own), `wrote` (what a sheet said where a box is empty or half read, section 9), `came` (who put it there, section 3), `agreed` (who said yes to a rule that asks first), `rev`. One index gives a name to one thing among those that stand |
| `built_tried` | What was entered while trying a draft, over the real entry whose `rev` was `base_rev`, and the examples, told apart by `came`. `ties` holds the key of what each link named |
| `built_reminded` | What each reminder last said of each thing: the day it was due, the morning, and whether it went to the outbox |
| `built_numbers` | The next number of each kind Hubricon numbers |
| `built_saves`, `built_changes` | Who saved what, and both sides of each change: the history, and undo |
| `built_runs`, `built_held`, `built_sheets`, `built_failures` | What a check found, with its pictures until the answer takes them, files held to be mended (the last 20), sheets handed over, what went wrong (the last 500) |

- **One save is one database function**, `built_commit`. It waits its turn on the business's line, looks at the `rev` of every row, the numbers, the
  names and the piece, and then writes all of it or none. Of two at once, one wins and the other is told. A number is taken in the same step as the
  save that uses it, so none is given twice, and none is given back.
- **What is signed stays**, whatever asks (`lib/built/signs.js`). The bridge says so in words, both stores refuse, and in the database the table itself
  does, so no path round the rules can change it: not undo, a sheet, a draft, a renamed choice, a renamed customer, a newer version or the one before.
  A sign-off comes off in a save of its own.
- **There is no limit of 5,000 things.** Each thing is its own row. The live database hands over 1,000 lines a read and says nothing of the rest, so
  every list is read in pages, and a list of several pages is read again if something was saved in between.
- **Export and deletion are whole.** The free export (`engine/src/hubricon_engine/cli.py`, `build_export`) has a folder for each version with its own
  files, a sheet for each kind of thing entered, taken out or not, and every table. Deleting the business takes every line of it along.

## 8. Trying it here

On an invented company, held in memory (section 7). Nothing is sent, and no model is asked.

- `node scripts/trial/serve.mjs --port 4267 --mcp-key` prints the app's address, then a connector link. Opening the address signs
  that browser in as the owner; `/as/warehouse#business?piece=p1` signs one in as a role.
- `node scripts/trial/mcp.mjs <link>` lists the tools. `node scripts/trial/mcp.mjs <link> <tool> args.json` calls one.
  `software_write` takes `--files <folder>` too, with the files as they are.
- `#business?piece=new` in the app opens the next piece written, `piece=p1` that one, `piece=all` lists them, as Build does. software_check needs one of these
  open. `node scripts/trial/screen.mjs http://127.0.0.1:4267 piece=new --shot screen.png` keeps one open with nobody at it.
- `npm run verify:frame` runs the pieces that mean harm, in real Chrome (about 100 seconds).

## 9. The spreadsheet they already keep

- **In a piece** (`lib/built/sheet.js`, `lib/built/sheet_door.js`, `assets/made-sheet.js`): "Bring in a spreadsheet" beside a draft or one that
  is on takes a file, or lines pasted. What would be kept is shown line by line, with what can't be read and what is left out. One press keeps
  it, in one save. What is shown ticked is what that press does, and the button and the note after it say all of it: "Add 1 job and change 2". What stands
  here because somebody typed it here, or another list brought it, is shown unticked and stays until it is ticked (`waits` in `lookAt`).
- **A total its lines don't add up to** (`sumsOff` in `lib/built/sheet_lines.js`): the owner is told on the page that takes the sheet and when it is brought in, and their Claude in
  `software_sheets` and `software_check`: "Line 5 says 116 under Hours. The lines above it come to 103.5." Each total is held to the lines since the total before it, since any heading over
  it, and all of them; one that is a count or an average of them, or whose column has a box that can't be read, is let be.
- **A newer file of a list it keeps** (`lib/built/newer_file.js`). Sent with Add files it lands on the map. The map, the list and the piece say so and open this look on it
  (`&bring=<its kind>/<list>`): the same lines added and changed, nothing of theirs overwritten unticked, the same press back out. How many it says are the look's own counts. Where one kind was filled from two
  lists of theirs, what the other one brought is never said to be gone from this one.
- **A list that is on the map already comes in by itself** (`lib/built/from_map.js`, `lib/built/fill.js`). When `software_write` has written a version whose kind has a `sheet` that fits
  one of them, its lines go into the draft down the road above, as if the owner had chosen the file and pressed Add: the same rules, links and counts, the same "came in from", the same press
  that takes it out, the same list at Turn it on. The list the request was about goes first, then the one most of whose headings are named. Two that fit the same are never guessed between: the
  page asks, one press each. It happens once: not for a newer version, not after it was taken out, and not where something is entered already. "Bring in a spreadsheet" offers the list again, and
  the same file sent later changes those lines as any sheet does. A list that software which is on keeps is not copied into another. `software_write` says what is in, so nobody is asked for the file, and
  `build_guide` gives each list's headings. The file's own text is not kept, and the words of a box that couldn't be read when it was dropped ("ASAP" under a day) are kept beside it (`_wrote`, `lib/pile_keep.js`), so they come as `as_written` and the software can show them. A day that had a time with it comes with its time (`lib/day_time.js`): `build_guide` and `software_sheets` say which headings hold both, a property of type `time` holds them, and beside a `date` the time is in `as_written`. Only the owner's
  draft is filled, and money is marked as money on the way in, so it is hidden from the roles it is hidden from on any sheet.
- **Before a piece exists**, the owner puts the sheet on the page where new software opens (`piece=new`). `software_sheets` then tells their Claude its
  shape and never a line of it. The words of a short list are told, since they become the choices. At most five are held.
  A piece offers only the ones it could be filled from, by their headings.
- **It fills the kinds the piece adds**, through the bridge's own save, so every rule of `hub.save` holds: types, choices, unique names, who may change
  what. `sheet` on a kind says which heading fills what. Without it the headings are matched by their words. The owner can change either.
- **Every table on it is shown** (`lib/built/sheet_tables.js`, `sheet_ways.js`), found before any heading is matched: side by side, one under another, a title over each. The page lists
  each with its headings and how many lines it has, and reads the one that fits best. The owner can pick another, say which line holds the headings (or that none does),
  where another table starts, or that all of it is one. A heading never comes from another table. Headings and page names that come round again are left out and said.
- **It can be read three ways**: a line each, a box each (sizes down the side and quantities across the top: `sheet` names "The heading across the top" and "What each box holds"), or a column
  each, where the headings run down the side. The owner can change it, and what they say of a sheet handed over is kept with it (`areas`, `do: "hand_say"`), so their Claude sees the same tables.
- **No line is out of reach.** Whatever isn't an entry is listed in its own words under "Left out". One tick makes it an entry, and "Type it in" gives it by hand
  (`hand`). Lines the work goes by ("setup $45, smallest order $100") are listed apart, since the software needs a place for them.
- **What doesn't belong with its column is said** (`lib/built/sheet_odd.js`): "lost??" among states, capitals among small letters, a word among days. There is no list of words: what sets a box apart is the
  rest of its column. A word that is one of the property's own choices is never odd, however seldom it stands there. The owner sees each and can leave its line out, and their Claude is told to settle it.
- **Nothing is guessed.** What can't be read is left empty and said. A total, a second page's headings, a title and a line that says nothing are left
  out and said. A name that isn't on the map stays as written, with the nearest one offered;
  a short one the map already joined to its full name is read as that name. A day alone in a column of times stays empty.
  A day with a word before it ("done 2/20") is read as the day, and the words stay beside it.
- **What stands in the sheet and is no value is said, by line** (`marks`, from `lib/formats.js`). A hidden line and one struck through aren't kept until
  the owner ticks them. A hidden column is read and said, a hidden sheet isn't read and is said, and colored lines are named, since a color isn't read. A
  formula that shows an error or was never worked out, and one box drawn over several lines, leave the box empty; the owner can have the box said on each.
  Ditto marks are read as what stands above. Tabs under the same headings, a month on each, are read as one, and any of them can be picked alone.
- **Every line is used, or left out and said.** One count, from one function (`countOf` in `lib/built/sheet_lines.js`), is what the panel, the sheet's page,
  `software_sheets` and `software_check` all say, with what isn't in it: "The sheet has 23 lines. Not counted: the headings, 4 headings over other lines, 1 note."
- **A sheet in sections.** A word alone over a run of lines is a heading, not an entry, and a foot note is a note (`sortLines`, the one reader). What it says is kept as a
  column of its own, "The heading above each line", and "The heading over that one" where there are two levels. Either fills a property like any other column, for the owner and
  in `sheet`. The owner can say a heading is an entry after all, or a line a heading.
- **A line can be left out.** Every line has a tick before yes, and how many the owner left out is said. Lines with only a name, or that read like a note, have a tick each: likely
  headings and notes start unticked, and a name among names starts ticked.
- **What it can't read is kept beside the empty box** (`wrote` on an entry, `as_written` in `hub.read`): "every yr by March 1", "240 or up". So is the time of a day that went into a `date` ("4/9/26 7:40 PM"), and another time on the same day in a newer sheet is a change of that line. It is said on the panel, listed under
  "Still empty, with what your sheet said" until somebody fills the box, and gone once they do. "n/a" is kept the same way, so a piece can tell "doesn't apply" from "not filled in",
  but isn't listed as something to put right. Struck through words, a formula's error and one box over several lines are said, and their words aren't kept.
- **Half a value is read where it is plain, and said** (`lib/built/sheet_parts.js`): "Nov 2026" takes the first day of the month, or the last if the owner picks it. "12/16" takes the year
  the sheet's other days have, and stays empty where it could be a month and a year. "2 cans" and "10M" are read as a number only on the owner's tick, for that column. The words are kept beside all of them. Where only some days of a column
  say their year, the panel, `software_check` and `software_sheets` say by line which did, and the first two which got one, what year, and which of those now come after today. `as_written` is on those, and on a day that had a time with it, so a button of the piece that moves a year can leave the others be.
- **A column with no heading** is named by its place, "column 7" or "column G", in the panel and in `sheet`. A `sheet` line that fills nothing is refused with what the sheet has.
  One heading may fill two properties, a day and a text: each reads it its own way.
- **A sheet handed over is said to be waiting only on a piece it is for**, and only until its lines are in, whichever piece took them.
- **Nothing kept already changes or goes by itself.** What a sheet says differently of something here, a box it emptied and a line it no longer has are each listed. The first two are ticked, and theirs to untick; what left the sheet stays unless they press "take out" beside Add, one press for all of it. Saying "it is the same one, changed" of a line picks it.
  Another table of the same file is another list: its kind is found afresh, and what the first one brought isn't missing from it (`of` on the save says which table it was).
- **The same sheet again never doubles.** A line is matched by the property that names each thing. With no such column the whole line is matched first,
  then its words and days where only one line and one thing here say them. What a line said last time is kept with the save, so a change somebody made here
  since isn't undone by an old sheet.
- **What somebody removed here stays removed.** A line of the sheet for one that was removed by hand is listed by itself, with who removed it and when, and is
  added again only with a tick. One that a sheet took out, or that went with a sheet taken back out, is new when it comes again.
- **A column whose heading isn't found is said.** What stands here keeps what it has, and those lines are called the same "in the columns that were found".
- **The look shows what is kept.** A figure stands there to its last decimal. How many boxes hold only "-" or "n/a" under a figure or a day is said, by line. So is
  how many days have passed already, to the owner, where a reminder before or after that day reads them.
- **Numbers a spreadsheet program spoiled are asked about** (`lib/built/sheet_keys.js`): 00417 kept as 417, 3-4 as 4-Mar, a long one as 1.23E+10, and 1040
  beside J-1040. "Is this the same number, written another way?" A changed line whose own number is blank is asked about too.
- **A sheet of the same shape and mostly the same lines is the same list**, whatever the file is called: what differs in it is asked about, line by line.
  Where no line is exactly as it was (next week's sheet), the lines come in as new, how many are close to one here is said, and one tick asks about each.
- **A line changed in several boxes is still that line** (`lib/line_pairs.js`), where no column names each one: what a new line and one that is gone both say counts by how rarely it is said.
  The same number of its own, said once in the sheet and once here, with half of all else the same and no other line as like it, is that line, and comes in as a change.
- **What can't be told is asked.** A new line beside one that is gone and differs in one thing, shares a number that stands on several lines, or says mostly the same, is asked about: "Is this the same one, changed?" Until
  they answer it isn't kept, whichever button is pressed, and a newer file with nothing else in it is offered all the same. A box emptied in the sheet, and a line no longer in it, are listed by name, the first ticked. A newer file that only lost lines is offered too, and lines off two files each say which line of which file they are.
- **Money somebody isn't shown** is dropped from the kind before a sheet is read for them, so no change, count or right guess gives it away.
- **Numbers.** The owner's own job numbers fill a numbered property as they are (`sheet` may name their heading), blank ones get the next, and the next is past the highest. A number
  another thing ever had is left out and said by line. A number that stands on two lines of the sheet leaves both in: the second gets a new one, with what the sheet said kept beside it, and that is said. Only the owner's sheet does this: for anybody else, and in `hub.save`, Hubricon gives the number. What is
  signed is closed to a sheet: the rest still comes in, and which ones stayed is said. A number far past the others is asked about before it may lead the numbering.
- **Take it back out** removes what it added and puts back what it changed or took out, and the numbering too when nothing has been numbered since. What was changed by hand since stays, and that is said.
- **What its reminders would say is said before the sheet is kept** (`sheetReminds` in `lib/built/remind_run.js`): how many of its lines they would name the next morning, all in one alert.
  A line with no day for a reminder to go by is said there too: "3 tasks can't warn you: no next due date on them."
  A line held by a question reminds nobody. Taking the sheet out takes its reminders along, and a later sheet that moves a day moves the reminder.
- **In a draft** the entries stay in the draft (section 3), and are kept or not when it is turned on.
- At most 5,000 lines and 8,000,000 characters at a time. The rest is said, and can come as another sheet.

## 10. On paper, and as a spreadsheet

- **Paper with examples in it says so over every sheet** ("3 made-up examples are in this. Not for use."), in the margin at its top and its foot, which the piece can't reach. A browser
  that draws nothing there has it at the top of each page. No spreadsheet is made from a draft while examples are in it.
- **Paper.** The page can't read the frame, and the browser's own Print doesn't wait. So the frame keeps telling the page what is drawn, as words, sizes
  and a short list of tags (`assets/built-paper.js`). It says at once that something changed, and a moment later what is drawn now: printed in between,
  the paper says it was still catching up. The page builds the sheet from that (`assets/made-paper.js`) when a print starts and takes it away
  after. Nothing the piece says is read as markup, an address or code. Hubricon's own bar and buttons are never on it.
- **The paper is held against the screen before it is printed.** `assets/built-seen.js` goes through the piece by itself and lists every piece of text an eye would
  see and where it stands: not what is folded, covered, clipped or slid out, and all of a list that rolls. Once the paper is laid out,
  `assets/made-check.js` looks for each one on it: there, once, over nothing else, in the same row and under the same heading. A part that comes apart is
  set again with each word where it stood. Too wide for one sheet, it comes in parts that each repeat the names of the rows. Too small to read, it is a
  list that names the row and the column of each thing. What still isn't as on the screen is said at the top of the paper and before the print window, by
  the heading it stands under. The browser's own menu asks nobody: there it is said on the paper only.
- **Paper is laid out for the paper's own width.** A part that fills the narrow sheet at the side is read as it stands with 700 px of room, and put back before
  anything is drawn, so no column is as thin on paper as it was in there. A column is never narrower than a number or a day in it. Each `data-sign` has a line of its own.
- **No two pieces of text stand over each other and none runs past the edge**, on any page of any piece. `assets/clash.js` measures every line of text by itself, and
  knows nothing of tables or forms. It runs over the paper before it is printed: what fails is laid out plainly, and where even that fails the words are named in the
  question before the print window. `software_check` runs it over what each look and check hands to `hub.print`, over the piece as it stands at the end of each, and
  over the screens themselves, each also in a frame as wide as a 1,280 px screen leaves it. Words turned on their side aren't measured, nor on a screen what stands behind a sheet or a list that opened over it.
- **Then every word on the paper is counted against the screen**, repeats too, and pages with nothing on them are looked for. Paper that says a line twice,
  loses one, or comes out with empty pages is laid out plainly instead, with nothing set again. What is still wrong is said before the print window.
- **A form to fill in by hand is no blank page.** A row with nothing in it, or a table with a column to fill in, keeps a height a person can write in (28 px at
  least). Boxes, boxes to type in and notes keep the size they have on the screen, and ruled lines print, also those drawn as a pattern. What has a line
  under it or round it counts as something on the page; a page with neither words nor lines is empty, and that is said.
- **A row stands again at the top of each page only where the piece says it is a heading**: `th`, `thead`, `role="columnheader"`, or a `header` outside the
  lines of the list, with no title and no figure in it. Any other first row, bold or not, is printed once. A list without one has no headings on its second page.
- **A single list over several pages says at the foot which page each is** ("Page 2 of 3"). Several papers in one print aren't counted as one.
- **A sheet that runs over several pages says at the top of each what it belongs to**: its own heading and the short lines beside or under it, before its first list,
  table or figure; without any, the piece's name. Nobody has to write that. It stands in the edge of the page, which Chrome and Edge print and Safari and Firefox don't yet.
- **What the check can't see**: where the browser ends a page, the printer's own margins, colors that mean something, what is written inside a picture or a
  canvas, a shape drawn with `use`, and which of two things that already stood over each other was meant to be read.
- **Type keeps the size it has on the screen**, up to what fits on the paper, so a label can be big. Columns of a `kit.table` that were given shares of the width
  (`wide`) keep them. Other widths, and heights with nothing to write in, are the paper's own.
- **What prints** is what `hub.print` was given, else what is marked `data-page`, else the whole piece under its name. Where parts are marked, `software_check`
  names the figures and totals on the screen that stand in none of them, since no paper will have them. Only what is shown: a hidden
  column isn't on paper, and a price this person may not see never reached the frame. A `kit.table` prints every row, those behind "Show more" too.
  Words the look adds (`::before`, `::after`, list markers, counters) are printed, and what is struck out is struck out.
- **Letter paper, black on white**, white words on a dark bar too. Rows aren't cut across a page. A table of more than eight columns
  turns the sheet on its side. A number, a day or an amount is never broken in two: what is too wide is turned on its side, then made smaller, down to half,
  and past that the table is printed in parts with its first column on each.
  `data-sign` is a line to sign on.
- **Spreadsheet.** `hub.sheet` sends rows the piece has read to `made { do: "file" }`. The server checks the person may open the piece and makes the file
  (`lib/built/file.js`, `docs/build/OUT.md`). At most 20,000 rows and 60 columns. A time is written in words.
- **Only on a press in the piece.** The frame tells the page of each press and key a person made in it, the piece has to be where the keys go, and the
  browser has to agree somebody just pressed. One press is good for one print and one file, and the second half of a double press for neither. The press in our own list that opened it doesn't count. A key typed in
  the piece does, so a piece could open the print window while somebody types in it.
- A run of the checks does neither, and says nothing is wrong.

## 11. Reminders

What the owner wants told with the software closed: "60 days before the contract ends", "every 90 days check the gauge", "more than 40 pallets out
at one customer". The manifest declares the rule and the server works it out. Nothing of the piece's own code runs, and a rule can't loop or grow: it is
one of three shapes, over one kind the piece keeps, and nothing else is taken.

| Shape | Written as |
|---|---|
| Days before or after a date | `{ kind, before or after: 0 to 3650, date, done }` |
| A repeat | `{ kind, every: { days, weeks or months }, date, done, next: "done" or "schedule" }`, at most 3,650 days, 520 weeks or 120 months |
| Over a limit | `{ kind, over, sum or count: true, by }`. `by` is a link: a limit for each customer apart |

Each may have `where` (conditions as in `today`), `to` (who hears it; the owner when left out) and `says` (120 characters of the writer's own words, with
`{property}` in them). `lib/built/remind.js` has the rules and is pure; `lib/built/remind_run.js` runs them.

- **Only software that is on, in the version that is on.** A draft never reminds. Turn it on shows each rule in our words, how many it would say the first
  morning, the next days, who hears it and who can't, and the owner ticks who does. The same is on the page of a piece that is on.
- **Days are the business's own**, by its time zone. **Months:** a month too short for the day has it on its last day, always counted from the start day.
  From January 31, monthly: February 28, March 31, April 30. From February 29, yearly: February 28, and February 29 when there is one. Counted from the day it
  was done, it goes from that day.
- **Done** is a date the piece keeps, filled in by an ordinary save: on Today, or in the piece itself. The
  button on Today is the change it makes, never a reminder put away: Set “day it came back” to Tue Jan 5, with what stands there now beside it, and after the
  press what it is now and what it was, with Undo. Two people pressing at once count once.
  It can be undone. Before or after a date, done is done whatever the day: a bill paid early is never said. Whoever moves the date of a thing already done clears
  its done day too, or nothing is said of the new date. In a repeat, `"done"` counts from that day. `next: "schedule"` goes on from the schedule: a done day
  counts for the round it came after, or for the next one where it falls in the last third before that. A done day still to come counts once it is here.
- **The morning.** The hourly job's step for morning notices looks at each business once a day, between 7:00 and 11:59 there. It claims the day and what it
  will say in one database function, `built_remind`, then writes one event a person to the outbox, as the other morning notices do. Two passes at once say it
  once, and one that stopped half way is finished by the next. A morning missed is made up at the next, once, with the real day. The hourly job's own times
  and limits are as they were.
- **One alert a person a morning**, however many there are: the count, and the first few. The outbox holds no name and no words. They are worked out as
  it is sent, when the piece, the thing, the person, their role and their sight of money are all asked again. Nothing left to say is nothing sent.
- **Who hears.** While software is the owner's alone (section 3), the owner, who can stop one with a tick. With sharing on: the owner as an alert or an email, anybody else by email only. Never somebody who can't open the piece, or may not see money that the rule,
  its conditions or its words rest on: they get nothing, and not a vaguer line. Somebody who has never signed in gets no email, and Turn it on says so. The owner is told
  on Today when nobody hears one.
- **A number its writer typed** into `says`, or a limit (`over`), reaches only people who see both costs and prices, unless it is plainly a count of days, weeks
  or months with no word of money or of a rate beside it, or a date. The owner can open it to somebody by name where the very words are quoted. That ends when the words or that person's role change. A
  number from a `{property}` follows the property. A number written out in words isn't found, though words that name money are held too.
- **A tick means they hear it.** A role or a person who can't hear one stands unticked beside why, though its writer chose them, and is ticked once they can.
- **Which rule is which.** A rule has an identity of its own, never its place in the list (`named` in `remind.js`), and the owner's choice of who hears it hangs on
  that. In a new version it is the same rule when it says the same, looks at the same things in the same way, or is the only one of its sort in both. Where
  one of the last version is left without its like, a new one may be it: then only the owner hears it until they choose again.
- **The mail.** The subject is ours alone: how many, and the software's name in quotes. In the text whatever somebody typed or their Claude wrote stands in quotes, the
  names of things and fields too, under a line that says where it came from. One reminder a line, and never cut inside a word.
- **A business whose plan has ended** is reminded of nothing, and what was written before that isn't sent after it. Only the database knows it is over
  (`clients.status`).
- **No flood.** A rule turned on over hundreds of entries is one alert the first morning. A day that had
  gone by before there was a rule isn't sent, unless the rule is for days after it and it was never marked done: Today says on how many the day has passed
  with no reminder sent, and no more, since a missed morning looks the same. A limit is said
  when it is crossed, and again only after it has been back under at a morning's look. A rule that is certainly the same one doesn't say again what it said.
- **No more than is known.** It says the day and how far off it is, and never "overdue". A thing with no day, or one that can't be read as a day, is named on
  Today, in one line for all of them: there is no reminder for it. Names and the writer's words stand in quotes there as in the mail, said to be typed in or written by the owner's own Claude (the company's, to anyone else). No quote mark typed into one ends them (`inQuotes`). On Today the Day is the thing's own day, not the morning it was said. A name goes out as plain words with no address in it.
- **The lines in `today`** stand in the same folder, for as long as they are so. The server works them out from what is entered each time somebody opens
  Today (`onToday` in `lib/built/bridge.js`), so the software can be closed, and none of its code runs. Everybody it is open to sees them, and a rule that
  turns on something a person may not see says nothing to them. They send no message. Where one adds up what a piece that was taken out kept,
  `software_check` and the draft say so, and so does the owner's Today.
- **On paper** Today prints the folder that is open as a list, with its day and why it is there, and none of the screen round it (`assets/owner.css`).
- **Not here:** looks more often than once a morning (a limit crossed and gone back in between isn't seen), a limit that differs by customer, a total
  under a floor, a rule over the owner's files, and texts.

## 12. Its code in the owner's own GitHub

At the foot of Your software an owner presses Connect GitHub, and the code of every piece that is on is kept in a private repository of their own. A
version is saved there when it is turned on, or put back. A change made there comes back in with one press, as a draft. Built 2027-01-01 and **off**:
nothing is offered and `/api/owner` answers 404 unless `OWNER_GITHUB` is exactly `on` and the four settings of our GitHub App are there. What Hagen
does first is in `HAGEN.md`. `lib/owner_github.js` decides, `lib/github_app.js` is the only file that talks to GitHub, `assets/own-github.js` draws the row.

- **Who.** The owner alone, by their own sign-in and from our own page: no role of theirs, no setup sitting.
- **There and back.** What they carry is signed with a key made from the app's secret, for that person and that business, and is good for ten minutes. An
  `installation_id` in an address is read by nobody: it says only that they are back. The page goes on by itself only where this browser went there.
  Their token is used inside that one request, to see which repositories they may write to and our app is let into, and is then let go.
- **Which repository.** One private one is taken at once. Of several they pick, and the list they pick from is signed. A public one is refused, and one
  that is made public later is no longer saved to.
- **What we keep** is in the business's setup, under `github`: the installation, the repository's number and name, when and by whom, the last save
  (`at`, `versions`, `url`) and what went wrong since (`wrong`). No secret, and no new table.
- **What goes there.** A folder for each piece, its name and a short number of its own, so a renamed piece keeps its folder. In it `manifest.json`,
  `index.html`, `style.css`, `app.js`, `checks.js` and a short README. Never `answers.json`, which holds the owner's request, nothing entered, and no line of
  their files. What their LLM wrote into the code itself goes with the code: a name in `app.js`, a heading of their sheet or a choice in the manifest.
- **A save is one commit** on the default branch, and none where nothing changed. It is never forced: a branch that moved is read again, four times at most.
  Nothing outside our folders is written. The files travel inside the tree and not one by one, since GitHub takes about 80 writes a minute. An
  empty repository gets its first README through the contents address, as a branch has to be there first.
- **Nothing of theirs is saved over.** Where a folder holds code that is no version we have, it is left as it is, and the row says to bring the change in.
- **Turning on never waits on it for long:** five seconds at most, and what went wrong is kept and said on the row. Save now puts it right.
- **Bring in changes** compares by git's own name for each file, measures before it reads, and holds what it reads to the checks `software_write` has
  (`heldToAll` in `lib/mcp/software.js`). What fails is said by piece, in those words. Nothing turns on. A draft that was waiting gives way to it, and that is said.

`lib/owner_github.test.mjs` walks all of it over the real route, against a GitHub of our own (`lib/github_fakes.mjs`). Nothing in the tests or the trial
server reaches the real one, so the first real connection is still to be looked at.
