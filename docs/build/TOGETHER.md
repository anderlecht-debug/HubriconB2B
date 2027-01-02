# Working as one: Hubris, Poneglyph, Argo and Hermes on the owner's own business

Hagen, 2026-12-22, by voice: "how are you going to build the platform in a way that allows Hubris, Poneglyph, Argo, and
Hermes to all be right there working together in tandem" (Hagen, 2026-12-22). And: "they see all through our platform how
all their data is being worked" (Hagen, 2026-12-22).

Each system had a name and a line of text in its own corner. Now one thing is seen passing through all of them: a file,
a name, or a list. A system's name never stands without its job: Hubris reads every line, Poneglyph maps it, Argo checks
every change, Hermes connects their own AI.

Read this before touching `lib/passage.js`, `lib/together.js`, `lib/passage_page.js`, `lib/watched.js`, `lib/ai_draft.js`, `lib/draft_parts.js`,
`lib/ai_words.js`, `lib/ai_read_back.js`, `lib/our_words.js`, `lib/headings.js`, `lib/doc_number.js`, `lib/waiting.js`, `lib/file_picture.js`, `lib/whole_set.js`, `lib/one_bill.js`, `lib/paid_day.js`, `lib/one_supplier.js`, `lib/ai_yes.js`, `lib/said_no.js`, `lib/typed_in.js`, `lib/worked_out.js`, `lib/ai_gate.js`, `lib/ai_here.js`,
`lib/argo_page.js`, `lib/arrived.js`, `lib/build_history.js`, `assets/together.js` or `assets/ai-here.js`.

## One file, watched

A file sent from the app is answered while the work goes on (`lib/watched.js`): each stage is sent the moment the server
has done it, with its own count and the time it took. Nothing is slowed down, and nothing is said before it is so.

| Stage | What it says |
|---|---|
| Read | Lines and columns read, what was left out, with why, and each column nobody reads, by name. A column that looks like the number of a bill, an order or an invoice is asked about before a line is kept, and never called unused. A heading only suggests: `Ref`, `No` or `Number` is taken for the number when its values behave like one (figures in them, one value never on two days or for two customers, no phone number, date or item code). If not, it is asked about with what was seen, `KM stands on 6 different days` (`lib/doc_number.js`, one rule for invoices, bills and orders). The values are judged over the lines already here and the new file together (`lib/number_said.js`), so a customer's number that stands once in each week's file is asked about at the second one. Every such column is judged that way, not only the first, and one is chosen for them only where it alone holds. The answer is kept for every column that was there to choose, and asked for once: one is the number, or none is. It is put to the lines already here too, and is changed under the file's name, above the drawing. The box shows up to three values of each column before one is chosen, and what choosing does (`assets/pick-number.js`). One said to be the number is asked about once more if most of a later file's numbers come back on another day. Where one file is read by `No` and the next by `Doc`, both are read by the one that holds over all the files, and where neither does it is asked, so a week in both files counts once. Suppliers number their own bills, so on bills a few shared numbers are no sign. A vendor's invoice number is the bill's number on bills, and somebody else's on invoices |
| Set beside what you had | How many are new, already here, or changed. A stock count, purchase orders or what customers owe: which file it takes the place of, and how many are changed, new or not in this one, item by item. The day of the count is not a change. A count from before the one in use is not taken unless the owner says it is the right one, and in one with both older and newer days each item stands on its own newest. "As it was" is said only of the columns that are read |
| Names joined | Which were found to be one, and which are asked about. A bare name where both a Co and an Inc are held is asked about, picked for neither, and left out of the counts until it is answered |
| Laid on your map | What is new and what it changed, by kind and by name, beside the map as it was just before. Lines dated after today are said, with their days and whether they count yet: a sale or a bill counts at once, an order or a stock count on its day |
| Your software worked out again | On each list, how many came on, went off, or stayed with another amount, counted from just before the file, so what the owner did by hand is not put on it. Any held |
| On Today | What needs them now, and what is new because of this file |

A count is only what that file moved: the map is read before and after it, as of the same day (`lib/passage.js` movedOf). A supplier's
bill and a purchase order are on the map a line at a time, so they are said as lines, with how many bills or orders they came on.

A file that can't be read stops at the first stage and says why. While setting up, the picture stands above the steps
and can be opened again; someone setting up for the owner sees it with no links.

## A file that waits (`lib/waiting.js`)

A file Hubris has to ask about is not kept until the owner answers. What stands is then what the files before it say, so
nothing may read as if it were the newest. That the file came is remembered in setup, with its name, days and lines:

- Today says so first, in one line, with the days they hold and how many answers they wait on. So do setup and
  Settings. Beside it is the way to send the files again, where the question is asked, and the way to leave them out.
- The page of what came in says how many files wait and names them. Several dropped at once are all read first, and those with a question
  are asked about after the last one is in, so leaving at a question loses none of the others.
- Every question starts with the name of its file.
- Every other room says the day the invoices reach, and that files wait. So do a customer who owes nothing, a
  statement, a draft of the owner's AI, an answer to a question, and whatever their own AI reads.
- Files that wait on the same column wait on one answer. Once a column is said to be the number, the rest go in with nothing asked. They
  may come in any order.
- One that waits is settled when its lines are in: up to 100 [count] [sourced: lib/waiting.js] of them are remembered by a short mark, and each has to be among the
  lines kept, or said again at a newer figure by the file just kept. Its days alone prove nothing: another customer's month covers
  them too. Else the owner leaves it out.
- Sales with no invoice numbers that aren't every sale are not added at all (`docs/build/ONTOLOGY.md`, "Sales with no invoice numbers"). They
  stand in the same line on Today, by name, with the one export that settles them, until a file covers their days or they press "Let it go". So
  does a file that waited on the column of its number, once that column is said to be none.
- While a file of supplier bills waits, a supplier's and an item's own page and an answer about bills say so. A download says it on its
  last sheet and a morning note at its end. It is never printed on a customer's statement.

The file itself is not kept, so it has to be sent again. Keeping it needs a change to the rule on `hubris_inputs.kind`,
which is a migration, and waits for a yes.

## Followed, both ways

| Address | What opens |
|---|---|
| `#business?moved=1` | Everything that came in, by any way, the newest first (`lib/came_in.js`), with what each file changed on a line that was there, what was taken out with the way to put it back, and the whole drawing with the software that is on |
| `#business?moved=<time>` | One file, forward: everything it moved |
| `#business?thing=<kind>&key=<key>&trail=1` | One name, back: the lines of their files it stands on, and on to Today |

It is the build screen's drawing for the whole business (`lib/build_page.js`), lit where something moved. Today and each
build screen link into it. Each file's passage is one line of the business's own log (`file_passed` in `hubris_log`), names and
counts, never a dollar. It is read again for the person looking: a kind, list or name they may not see is left out, and a file that isn't
theirs to open isn't there (`seenPassage`, `docs/build/ACCESS.md`).

A list of their own that came in a file stands under that file's name (`filesOf`, `lib/built/sources.js`), here, in what a piece
of software works with and in what their LLM is told. "What you enter" is only what somebody typed. That nothing is built yet
is said to the owner alone: anybody else may only not be let into what is.

## Their own AI builds, and they say yes

**Nothing on a page moves because their AI did something** (`assets/ai-here.js`). The "Your LLM" button in the bar carries a mark
while it is at work and how many things are new. The panel the button opens says what they are, with "Look at it" beside each.

| What it does through Hermes | What happens |
|---|---|
| Reads (`describe`, `query`, `map`, `objects`, `readings`, `recall`, `act`) | An answer. Nothing is kept |
| `drop_list` | A draft in the app. The list stays on until the owner presses |
| `propose`, `draft` | Waits on Today, as before |

Since 2026-12-29 their AI proposes no list: it writes software (`docs/build/BUILDER.md`). A list one proposed before (`keep_list`) still waits, and what follows is how it is answered.

The draft shows up on whatever screen they are on, within seconds, and opens on the build screen: the words their AI says they
used, what it reads, what it shows on their files today, what Argo checked, and the one it would replace beside it. Turn it
on, change it first, or leave it off. It is checked again at the yes. `describe` then tells their AI what they answered. The same list
can't be asked again for 30 days after a no [sourced: lib/said_no.js, supabase/migrations/20261221000002_connector_proposals.sql] [count]. A list is
known by what it is: what it reads, which things are on it, how each figure is worked out, what it shows and when. Another name,
other words or other labels are still the same list. One that differs in what it is (a later day past due, a board and not a table) may be asked. A list
that could not have gone on is only cleared, so their AI may put it right and ask again.

A yes carries which list its screen showed beside the draft (`over`, lib/argo.js versionOf), or that it showed none. Where a list of that
name was made or changed since, nothing is done, and the draft is drawn again beside the list as it is now. So a draft shown as
new never takes the place of a list they made meanwhile. When their AI asks for the same name again, the newest one waits, and
the address of an earlier one opens it, then the list it became.

A yes to a change on the map carries what its card showed standing there (`standsNow` in `lib/owner_proposals.js`), and the change
keeps what stood there when it was proposed. Where that was changed since, by the owner in another tab or by a newer file, nothing
is done and the card is drawn again.

A yes to a list is two saves, the list and the answer (`lib/ai_yes.js`). A no that gets in between them wins: the list is put back as
it was and the yes is told so. Once an answer is kept, a log or a page that fails after it never turns it into a failure, and a yes
pressed again finishes what was cut short.

### What stands in front of them before the yes

Everything the list holds (`lib/draft_parts.js`): how each figure is worked out, in words; what can be filled in or pressed; what
else is drawn on it; and the names and labels their AI wrote, said to be its words. "It only shows" is said only of a list with
nothing to fill in or press.

Nothing is judged by its words. Until 2026-12-23 names, labels and reasons were refused by which words they used.
Of 98 honest lists, 14 were turned away [measured: independent test, 2026-12-23] [count], and an invented debt still got through. What is certain is said instead.

- **Every sum their AI made says how it is worked out** (`lib/worked_out.js`), in our words, made from the sum itself and never from
  what the AI says of it: that what it calls Still owed is money open, times orders. A typed number in the sum is printed there with
  the rest. A figure that is one plain field of the map is said by the map's own name for it wherever the AI's label is another.
  It is one line over the rows: on the draft, on Today, on the list, on one thing's page, on paper, and in a download's heading.
- **It stays after the yes.** The kept list carries which sums and which words are the AI's (`ai`), through Copy it, Change it first
  and Put it back, until the owner changes that sum or that word by hand. It is not part of what a list is, so it never makes a new version.
- **What an AI wrote is marked as its words.** It says so by the list's name and by its reason. It is plain text,
  never a link of its own and never beside a line of ours that seems to vouch for it.
- **It is marked by the field it filled, whatever it says.** A sum, "OK" or "Gone quiet" can't be told from ours by what it says, so
  an entry keeps what the AI gave each field (`ai` on the entry, and on a list the marks of `lib/worked_out.js`). Where the field is read it goes on
  between two characters nothing else can hold (`aiText` in `lib/ai_words.js`), and `lib/ai_gate.js` turns them into quotes on the way out. A new
  screen that names a list says `quoted(own)`, or `namedIn(lists, name)` where only the name is at hand. An amount or a day counts as much as a word.
- **No quote mark comes in with it.** At the door and again when it is read back (`lib/ai_read_back.js`), every quote mark, control, direction and
  hidden character is taken out of the AI's words, so nothing in them can close our quote and read on as ours.
- **Under that, a net for sentences** (`lib/ai_gate.js`). Every screen, answer, push, spreadsheet and reply of the connector's goes through it. It
  knows the AI's longer phrases from what was read to make that answer, and quotes any that nobody marked. A phrase that is also one of ours
  (`lib/our_words.js`) is left to its field, so our own headings are never put in quotes for it.
- **Changed by hand, a field is the owner's.** It no longer holds what the AI gave, so the mark goes with it, for that field alone.
- **The same for a quote, a job, a price or a note their AI entered.** After the yes the entry keeps which words are the AI's, so
  its page says "From your AI", not "You typed this". On a paper for a customer the words stand plain, and the owner's screen names
  above it each field the AI filled with what it gave, amounts and days too, each once, and says to read them first. That line is not printed.
- **Where nobody can say who wrote it, we don't guess.** An entry from before 2026-12-23 in a business that has said yes to a proposal is never said to be
  typed by the owner, and the paper made from it is warned over. Its words stay as they were typed, quote marks too.
- **A value that has to match their files is kept as the files write it** (`namesKnown`, `lib/ai_read_back.js`): `Harlan’s` and `Harlan's` find the
  same customer. The connector's door keeps those values beside the proposal, so it reads back the same.
- **A list whose trial found rows and which finds none now, on the same files, is held.** It says how many its AI found, can't be turned on, and is never shown as empty.
  Where their files have changed since (`lib/files_mark.js`), the one unpaid invoice was paid: it says nothing is on it today and can be turned on.
  Their AI trying it again leaves a new proposal, which stands for the older ones of its name.
- **A second one of the same is asked about.** If the owner logged the AI's quote by hand meanwhile, the card asks whether this is a second one before a yes.
- **When the owner changes one step of a sum, only that step becomes theirs.** The sums built on it keep their working.
- **Argo says only what it checked:** that every figure is worked out from their files, with how shown beside each. No tick says a figure is right.
- **A sum of an AI's is not added into the month** (`lib/work.js`), and nor is a number typed in.
- **What is refused is refused for what it is, not what it says:** a number and nothing else standing in for a figure
  (`lib/typed_in.js`, which gives everything the formula reads other values and sees whether the answer moves) is said to be one to
  look at; a field the map does not have, or more than the length allowed, is refused. A character that can't be seen is taken out of every word.

An owner with no AI connected sees none of this, and nothing says it is missing.

When the connection drops, the page does not say the file failed: it stopped hearing, which is another thing. It asks the server for
that one sending, by the name it gave it (`GET /api/owner?sent=`, `lib/arrived.js`), for as long as the work may still be going on. If the
file is there, the picture and the numbers stand as if nothing had happened. If it is not, the owner is told to send it again. If
the server can't be reached, the page says it can't tell yet. When something fails after the lines are saved, the owner is told
that they are saved and how many.

## Argo, on each piece of software

Under each list: the version that is on and since when, whether it works on today's files, what happened to it, who asked
and in whose words, and the version before with "Put it back", one press. Read from the log and the kept list, never typed.
The press goes back from the version on that screen only, so two people pressing at once go back one, not two.

## Checks

- `node --test scripts/trial/together.test.mjs lib/passage.test.mjs lib/ai_draft.test.mjs lib/draft_parts.test.mjs lib/typed_in.test.mjs lib/worked_out.test.mjs lib/ai_gate.test.mjs lib/said_no.test.mjs`: the real route and the real connector,
  and the ways to break it (an empty file, the same one twice, a cut-off person, an AI that sends nonsense).
- `node --test scripts/trial/telltale.test.mjs`: an invented word in every field an AI can write, a yes to each, then every screen,
  answer, print, spreadsheet, push, email and connector reply read for it. A new action an AI can propose, or a new address on a
  screen, fails it until it has a case. `TELL=1` prints each place found.
  Pushes are really posted, as the email they become, to an invented service, and read there. The mark has to be on the text itself.
- `node --test scripts/trial/telltale_twin.test.mjs`: one invented company twice. In one the AI writes made-up words, in the other what is hard to
  tell from ours: a quote mark and a claim, digits, a sum, a percent, two letters, our own phrases, a direction mark. Every way out has to say the
  same in both, so a text of the AI's left bare fails it, and so does a sentence of ours put in quotes.
- `node --test scripts/trial/whose_words.test.mjs`: the door, the read-back, the paper's line, a field changed by hand, an entry nobody can place.
- `node --test scripts/fast/names.test.mjs`: no file uses a name it never defines or imports.
- `node --test scripts/trial/passage_truth.test.mjs`: two invented companies send files in several orders, and every figure said to
  have moved is set beside what moved, counted from the lines themselves. Run it after a change to what a
  file is said to do.
- `npm run verify -- app/file-through app/file-cut app/follow-back app/first-file-watched app/several-files app/ai-builds`.

## Not covered

- What the net alone would catch, in a place no field marks and the two tests don't open: a short text, digits or one of our own phrases goes out bare there.
- An order marked as come, or still coming, from an AI's proposal does not say on the order that the AI proposed it. The log does.
- What was entered from an AI's proposal before 2026-12-23 does not say which words were the AI's.
- A purchase order file that waits is said on Today and on the page of what came in, and nowhere else.
- Live connections and paper bills are read, but write no passage yet.
- Whether Vercel sends each stage as it happens has not been seen. If it holds them back, they all show at the end.
- `mcp_own_swap` and `mcp_own_save` are still in the database, and nothing calls them.
- A file sent before 2026-12-22 has no passage, so the screen starts with the next one.

## Next action

Look at the preview link while a file goes in, and see whether the stages come one at a time.
