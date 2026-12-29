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
`docs/build/PROVING.md` says how each works.

| Bench | After a change to | Takes about |
|---|---|---|
| `gaps` | what reads an owner's words, the parts a list is made of, the data model | under 1 min |
| `ontology_bench` | `lib/ontology.js`, `lib/tool.js`, `lib/tool_recipes.js` | 45 s |
| `gaps_bench` | `lib/map_gaps.js`, a recipe it reads | 15 s |
| `pipeline_bench` | an importer, `lib/resolve.js`, how the ontology reads its inputs | 4 min |
| `paper_bench` | `lib/paper.js` | 10 s |
| `own_kinds` | `lib/own_kind_lists.js`, `lib/figures_said.js`, how a kind is set up | 2 s |
| `ear` | `data/ear.json`, `lib/ear.js`, `lib/own_intents.js` | 5 s |
| `layout_bench` | `lib/layouts.js`, how the importer finds its columns | 5 s |
| `blind_bench` | `lib/columns.js` | 5 s |
| `search_bench` | `lib/ontology_search.js`, `lib/trade_words.js`, its word book | a few s |
| `ask_bench` | `lib/ask.js`, a word or name reader it uses | 15 to 70 s |
| `twins_bench` | `lib/same_item.js`, `lib/resolve.js` | 1 s |
| `groups_bench` | `lib/sort_text.js`, `lib/groups_book.js` | under 1 s |
| `trend_bench` | `lib/trend.js` | 15 s |
| `odd_bench` | `lib/odd.js` | 30 s |
| `flow_bench` | `lib/flow.js` | 40 s |
| `buying_bench` | `lib/stock.js`, `lib/buying.js` | 20 s |
| `counts_bench` | `lib/came.js`, `lib/units.js`, `lib/stock.js`, `lib/buying.js`, `lib/made_orders.js` | 10 s |
| `crude_bench` | `lib/crude.js` | 15 s |
| `big_bench` | what a screen reads | 1 min |

- `counts_bench --before` and `--easy` make plainer shops; `--units` is for prices by the hundred and suppliers who changed to boxes. For a change made only for speed, run
  `big_bench --lines 20000 --keep <folder>` before and after, then `diff -r`: every answer must be the same.
- `serve` runs the signed-in product live on a test company.
- `ai_score` shows where each AI step stands and spends nothing. `--run` spends on Hagen's key and waits for his yes.
- After a new migration: `node --test scripts/trial/first_client.test.mjs` (15 s) walks one invented client from the
  payment to the cancel, on a throwaway Postgres with every migration applied.
