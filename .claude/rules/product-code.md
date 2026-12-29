---
paths:
  - "lib/**"
  - "assets/**"
  - "api/**"
  - "data/**"
  - "engine/**"
  - "scripts/trial/**"
---

# Changing the product: what to read first, and which bench to run after

This loads by itself when a file under those folders is opened with the Read tool. Working through the shell, open it yourself.

## Read first

| Before touching | Read |
|---|---|
| A job, the database or billing | `OPERATIONS.md` |
| The FDE or the owner app | `docs/build/FDE.md` |
| What Hubris builds on | `docs/build/ONTOLOGY.md` |
| How a PDF, a photo or an email is read | `docs/build/PAPER.md` |
| How a built tool ships, is versioned or is checked | `docs/build/ARGO.md` |
| Software the owner's own Claude writes (`lib/built/`, `lib/mcp/`) | `docs/build/BUILDER.md` |
| The map (Poneglyph), delivery (Argo), the connector (Hermes) | `docs/build/SYSTEMS.md` |
| A live connection | `docs/build/LIVE.md` |
| What can be downloaded or printed, the weekly report | `docs/build/OUT.md` |
| The screen a build opens on, the Built room | `docs/build/BUILD.md` |
| The gaps on Today, what a bigger ask is told | `docs/build/GAPS.md` |
| Who has a row of a list | `docs/build/WORK.md` |
| A page of several lists | `docs/build/PAGES.md` |
| The rules an owner sets | `docs/build/RULE_BOOK.md` |
| How someone new learns the app | `docs/build/INTRO.md` |
| A file that asks a model for something | `docs/build/AI_TESTS.md`: without a scored test, `npm test` fails |

## Run after, once

Each is `node scripts/trial/<name>.mjs`, on invented companies, and sets what the product says beside what is true.
`docs/build/PROVING.md` says how each works. **What decides a release is the path** (`docs/build/NEXT.md`): data in, mapped,
gaps, built by the owner's own Claude.

| The path | After a change to | Takes about |
|---|---|---|
| `pipeline_bench` | an importer, `lib/resolve.js`, how the ontology reads its inputs | 4 min |
| `layout_bench`, `blind_bench` | `lib/layouts.js`, `lib/columns.js`, how the importer finds its columns | 5 s each |
| `paper_bench` | `lib/paper.js` | 10 s |
| `twins_bench`, `groups_bench` | `lib/same_item.js`, `lib/resolve.js`, `lib/sort_text.js`, `lib/groups_book.js` | 1 s each |
| `own_kinds` | how a kind of the business's own is set up | 2 s |
| `truth_bench` | anything that says a figure or a day | 1 min |
| `software_bench`, `npm run verify:frame` | `lib/built/`, `lib/mcp/`, `assets/built-*.js` | minutes: on GitHub |
| `big_bench` | what a screen reads | 1 min |

**The ready-made lists** (`gaps`, `gaps_bench`, `ontology_bench`, `ear`, `search_bench`, `ask_bench`, `trend_bench`, `odd_bench`,
`flow_bench`, `buying_bench`, `counts_bench`, `crude_bench`): run one only when you changed the very file it measures, to see that
nothing broke. A better score there is no reason to do any work, and a poor one holds up no release unless a figure an owner sees is wrong.

- For a change made only for speed, run `big_bench --lines 20000 --keep <folder>` before and after, then `diff -r`: every answer
  must be the same.
- `serve` runs the signed-in product live on a test company.
- `ai_score` shows where each AI step stands and spends nothing. `--run` spends on Hagen's key and waits for his yes.
- After a new migration: `node --test scripts/trial/first_client.test.mjs` (15 s) walks one invented client from the
  payment to the cancel, on a throwaway Postgres with every migration applied.
