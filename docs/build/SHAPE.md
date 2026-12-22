# The tool builder

An owner makes or changes a tool with a form drawn on their own files. No AI, no key, nothing sent. The form is
`lib/shape.js` (server) and `assets/shape.js` (browser); what is kept is a spec `lib/tool.js` accepts, in the owner's own
lists (`lib/own.js`). Who may build: `docs/build/ACCESS.md`.

## Many tools

- A business keeps up to 60 [sourced: lib/own.js MAX_OWN]. Past six, Built is a line for each, with a box to find one and
  the owner's own groups (`lib/shelf_page.js`, `lib/shelf.js`, `assets/shelf.js`). A tool is in one group or none. The
  group is a few words on the kept list; it is not part of a version, so changing a tool, renaming it or putting back an
  earlier version leaves it where it is.
- Today shows eight lists in full, those with someone new or anyone on them first, and a line for each of the rest. An
  alert names twelve at most and says how many more there are.
- The owner's own assistant can keep, change or drop lists only while at most 12 are kept [sourced: lib/argo.js AI_LISTS]:
  the database refuses a longer save from it (`mcp_own_swap`). Past that the connector says so and points to the app.
  Raising it needs a migration, which waits for Hagen.
- Today and Built work each list out once and share one map. `node scripts/trial/kept_bench.mjs` times it. On 11,768
  invoice lines [measured: kept_bench, on this machine]:

| 60 tools | Before | After |
|---|---|---|
| Today and Built | 1,881 ms | 1,237 ms |
| The morning's look | 462 ms | 322 ms |
| The hourly check | 409 ms | 274 ms |

  With no tools kept the same page took 1,323 ms, so what is left is the page itself, not the tools.
