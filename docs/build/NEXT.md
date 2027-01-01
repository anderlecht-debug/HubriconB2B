# What to build next

Hagen, by voice, 2026-12-29: "What we have is a data pipeline, where we literally just take what they have, all their
data, and we map it out. With our poneglyph, and then from there, we take that data and we determine the gaps. And we
literally just do what Claude Code does. It is that simple. It's a harness, and you're worried about supplier bills. And
all this crap that is still from the old offer."

## The path

| Step | What the owner gets | Where |
|---|---|---|
| 1. Their data in | Whatever they have, in one drop, read right or asked about. The map is the very next thing on screen | `lib/pile.js` and the files beside it (`docs/build/ONTOLOGY.md`, "Everything at once"), `assets/pile.js`, `lib/onboarding.js`, `lib/formats.js` |
| 2. Mapped (Poneglyph) | Their business as one drawing, their own kinds of things included | `lib/ontology.js`, `lib/ontology_page.js` |
| 3. The gaps | What their business is missing: what they say, then each list they keep by hand on a spreadsheet. Nothing about their customers, payments or prices. Each has one button, Build it (`docs/build/GAPS.md`) | `lib/by_hand.js`, `lib/gaps_now.js`, the box in Hubris |
| 4. Built (Hermes, Argo) | Their own Claude writes the software on their map; a person turns it on | `docs/build/BUILDER.md`, `lib/built/`, `lib/mcp/` |

## The test for any piece of work

Say which of the four steps it makes better for an owner whose business we have never seen. If the honest answer is none, or
"it makes one ready-made list better", don't do it. This holds for a fix, a test and a finding in a review too.

- **No ready-made list, recipe or word rule.** An owner and their AI are offered none since 2026-12-29. Some of the code is still
  there and nothing leads to it. Don't tune it, and don't bring it back.
- **A review scores the path,** on asks and businesses nobody here has seen. How well a ready-made list does decides nothing.
- When a client's own gaps disagree with this page, theirs win.

## In order

1. **Their data in with one drop,** and the map as the very next thing they see. Connect QuickBooks is built and stays off
   until Intuit has approved it and Hagen says so.
2. **The release:** the path working from end to end on the live site, then Hagen building something from their own Claude.
3. **Before the first client:** deleting a client's data when it is due.
4. **Parts their Claude lacks,** in the order real owners ask for them. `ask_for_a_part` counts the asks (`npm run part-asks`).
   Expected first [inference]: photos and files on an entry, labels and scanning, pieces that share kinds, a shared screen on
   the shop floor.
5. **Files that arrive by themselves** (`docs/build/LIVE.md`), once Hagen has approved the wording and the tables.
