# What Hubris remembers

The second Hubris section of the catalog map (Hagen, 2026-12-21: a separate thread for each section of Hubris,
Poneglyph, Argo and Hermes). An owner tells Hubris how their business runs, or gives it the document that says so, and
finds it again by asking. Every answer is the owner's own words quoted, with where they came from. Code: `lib/memory.js`.

## What it holds

| Kind | Where it is said | Kept in | Its source reads |
|---|---|---|---|
| The call's answers | The demo call | `setup.discovery`, or carried (`lib/discovery_carry.js`) | You said this on the call |
| A gap | Your gaps, in Built | `setup.gaps` | You said this in Your gaps, and the day |
| Words typed with a quote, a job or an agreed price | A thing's page | `setup.entered` | You typed this with quote Q-1, and the day |
| A note | What you've told Hubris, or Add a note on any thing's page | `setup.memory.notes` | Your note, on what, and the day |
| A document | What you've told Hubris: pasted in, or a text file | `setup.memory.documents` | Its name, its lines and the day it was kept |

How many notes and documents, and how long each may be, are the constants at the top of `lib/memory.js`. They sit in the
setup row, which needs no change to the database. If owners near the caps, a table of its own is the next step, and a
migration waits for Hagen.

## Where the owner meets it

- **The search box on Your business.** A question in plain words, such as when a customer goes on hold, brings the
  passage above whatever the map finds by name.
- **A thing's page.** What was noted on it, or names it, shows at the top: a customer's page says what the owner told
  Hubris about that customer. Add a note is now one of the page's actions.
- **Their own AI app.** Hermes's `recall` (`lib/mcp/recall.js`) asks the same finder, so it quotes the same passage with
  the same source, and says so when nothing told answers. It only reads; only the owner writes a note, in the app.
- **What you've told Hubris** (`#business?told=1`), linked from the map: everything held, two forms to add to it, and
  Take it out on each note and document.

## How it finds

- A document is cut into passages of whole lines, each knowing its line numbers and the heading above it. No line is
  left out: a heading with nothing under it is a passage of its own, and short lines set apart by blank ones, as Word
  pastes a list, stay together. A line too long to quote whole is cut where a sentence ends.
- A search that names a customer or supplier in full brings back only what names them too.
- Words are cut to their stems and matched, a rarer word counting for more. A small fixed list of trade words that ask
  for one another ("freight" and "shipping") counts for less than the word itself.
- A passage is shown only if it holds at least half of what the question asks, by weight. Below that nothing is shown.
- Of two that answer as well, the one told last comes first, and both carry their day. Hubris does not decide which one
  is true.
- No AI reads or writes anything here, so it costs nothing and sends nothing outside.

**How well it does.** Tried on invented words only: one document, four notes and the questions below, 2026-12-21
(`MEMORY_SCORES=1 node --test lib/memory.test.mjs`):

| Questions | Right |
|---|---|
| Written after the finder was tuned | 21 of 24 questions [measured] |
| The ones it was tuned on | 36 of 38 questions [measured] |

Right means the passage that answers came first, or nothing was shown where nothing told answers it. Two of the three
newer misses found nothing. The third, on an aluminum supplier, showed the passage on steel suppliers. No owner has
used it, so how real owners phrase things is unknown.

## Rules it keeps

- One business's memory is read only with that business's own setup, by the owner's own sign-in or their own AI app's key. A setup sitting can
  neither read nor add to it.
- The log says that something was kept or taken out, by id (and a document by its name), never the words. Taking one out
  removes it from the setup.
- A build from a gap takes seconds, so the setup is read again before the gap is saved, and anything kept meanwhile stays.
  Two saves in the same instant can still each write over the other, as with every part of the setup row.

## Next action

Keep the words read from PDFs, scans and email with `keepDocument`. After it: what was told handed to Hubris's builder with the gap it is building
from; and a finder that reads meaning, only if real questions show the word rules missing.
