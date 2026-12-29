# What to build next

Hagen, by voice, 2026-12-29: "What we have is a data pipeline, where we literally just take what they have, all their
data, and we map it out. With our poneglyph, and then from there, we take that data and we determine the gaps. And we
literally just do what Claude Code does. It is that simple. It's a harness, and you're worried about supplier bills. And
all this crap that is still from the old offer."

## The path

| Step | What the owner gets | Where |
|---|---|---|
| 1. Their data in | Whatever they have, sent once, read right or asked about | `lib/importer.js`, `lib/formats.js`, `lib/file_kind.js` |
| 2. Mapped (Poneglyph) | Their business as one drawing, their own kinds of things included | `lib/ontology.js`, `lib/ontology_page.js` |
| 3. The gaps | What their business is missing: what they say, and what the map shows | `lib/map_gaps.js`, the box in Build |
| 4. Built (Hermes, Argo) | Their own Claude writes the software on their map; a person turns it on | `docs/build/BUILDER.md`, `lib/built/`, `lib/mcp/` |

## The test for any piece of work

Say which of the four steps it makes better for an owner whose business we have never seen. If the honest answer is none, or
"it makes one ready-made list better", don't do it. This holds for a fix, a test and a finding in a review too.

- **No new ready-made list, recipe or word rule,** and no tuning of one that is there. They stay as they are until
  Hagen says otherwise. A wrong figure on one is stopped the shortest way there is.
- **A review scores the path,** on asks and businesses nobody here has seen. How well a ready-made list does decides nothing.
- When a client's own gaps disagree with this page, theirs win.

## In order

1. **The release:** the path working from end to end on the live site, then Hagen building something from their own Claude.
2. **Before the first client:** deleting a client's data when it is due, and backups.
3. **Parts their Claude lacks,** in the order real owners ask for them. `ask_for_a_part` counts the asks (`npm run part-asks`).
   Expected first [inference]: photos and files on an entry, labels and scanning, pieces that share kinds, a shared screen on
   the shop floor.
4. **Files that arrive by themselves** (`docs/build/LIVE.md`), once Hagen has approved the wording and the tables.
