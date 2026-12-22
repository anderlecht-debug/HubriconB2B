# The tool builder

An owner makes or changes a tool with a form drawn on their own files. No AI, no key, nothing sent. The form is
`lib/shape.js` (server) and `assets/shape.js` (browser); what is kept is a spec `lib/tool.js` accepts, in the owner's own
lists (`lib/own.js`). Who may build: `docs/build/ACCESS.md`.

## The first minute

"Build a tool" asks what it is about, or offers what is there to start from: the lists only ready, and the recipes that ask
for nothing first and show something on the files today. A kept tool has "Copy it". Each opens in the form filled in and
is kept as a new one; untouched, it stays the recipe it was (`startOf` in `lib/shape.js`).

On a kind, the form opens with its columns, one chart that suits it and up to five examples in one tap, each with its count
(`lib/shape_first.js`). An example that would show nothing, or everything, is not offered. For a business's own kinds the
examples are read off what is on it: its rarest state, its high numbers, the days coming up.

## What a tool can say

- Which ones are in it: conditions that all hold (`where`), and beside them one group of which any one is enough (`any`).
  A tool without that group is the spec it always was. A role that may not see what a condition reads does not see the tool.
- A worked-out column from two numbers, days, a place in line, or what a thing is linked to, one or two links away. The
  engine follows a path a step at a time and keeps each thing it reaches once, so an order holding two of a supplier's
  items is one order (`reach` in `lib/tool.js`, tested in `lib/shape.test.mjs`). A path of three links or more is kept as
  it was and shown as a sentence.

## Many tools

- A business keeps up to 60 [sourced: lib/own.js MAX_OWN] [count]. Past six, Built is a line for each, with a box to find one and
  the owner's own groups (`lib/shelf_page.js`, `lib/shelf.js`, `assets/shelf.js`). A tool is in one group or none. The
  group is a few words on the kept list; it is not part of a version, so changing a tool, renaming it or putting back an
  earlier version leaves it where it is.
- Today shows eight lists in full, those with someone new or anyone on them first, and a line for each of the rest. An
  alert names twelve at most and says how many more there are.
- The owner's own assistant can keep, change or drop lists only while at most 12 are kept [sourced: lib/argo.js AI_LISTS] [count]:
  the database refuses a longer save from it (`mcp_own_swap`). Past that the connector says so and points to the app.
  Raising it needs a migration, which waits for Hagen.
- Today and Built work each list out once and share one map. `node scripts/trial/kept_bench.mjs` times it. Its
  files hold 11,768 invoice lines [measured: kept_bench] [count]:

| With 60 tools [count] [measured] | Before | After |
|---|---|---|
| Today and Built | 1,881 ms [measured] | 1,237 ms [measured] |
| The morning's look | 462 ms [measured] | 322 ms [measured] |
| The hourly check | 409 ms [measured] | 274 ms [measured] |

  With no tools kept the same page took 1,323 ms [measured], so what is left is the page itself, not the tools.

## Next action

Ask Hagen whether the owner's own assistant should save more than 12 lists [count] [sourced: lib/argo.js AI_LISTS]: that is a migration to `mcp_own_swap`.
