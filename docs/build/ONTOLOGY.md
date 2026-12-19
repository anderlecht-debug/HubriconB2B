# The ontology

Hagen, 2026-12-19: an ontology layer for Hubris, modelled on Palantir's Ontology, "that is a very important layer".
A map of each business's real things (customers, jobs, orders, suppliers, prices, materials), how they connect, and
the actions possible on them. Hubris maps the owner's own words onto it and combines fixed building blocks (forms,
calculations, schedules, dashboards, connections) to build tools, all in the workspace look (BRAND.md v10). The plan,
for Hagen to read: the Claude Doc "Hubris ontology: the plan".

Palantir describes its Ontology as "an operational layer for the organization": the business as "objects, properties,
and links", with actions written back to the systems underneath [sourced: Palantir docs, Ontology overview, as cited
in docs/build/FDE.md]. Ours is the same idea for a manufacturer, wholesaler or maker, held to the one rule
(`docs/foundation/COMPANY.md`): one map for every business, so a tool is a choice of parts on it and never code for
one customer.

## The four parts, as Hubricon builds them

Hagen, 2026-12-19, pointed us at a public four-part field guide to building on Palantir Foundry (Emmanuel Oyekanlu,
github.com/manuelbomi, MIT licence; an independent author, not Palantir's own material): data pipelines, the
ontology, Workshop apps, and the FDE playbook. "The data pipelines need to be copied. The ontology needs to be copied.
The workshop apps and the FDE playbook, especially." (Hagen, 2026) Its method, taken as reference and built our own way:

| The guide's part | What it does there | What it is in Hubris |
|---|---|---|
| Data pipelines | Clean each source on its own, join to a master list of customers, union into one governed dataset | The importers (`lib/importer.js`, `lib/stock.js`, and the gap thread's `lib/entered_import.js`) clean each file; `lib/model.js` makes one set of tables; the crosswalk joins every spelling of a customer, supplier or item into one |
| Ontology | Find the noun, not the table; a key at the right grain; a title a person would say out loud; actions added once real use shows them | `THINGS`, `LINKS` and `ACTIONS` in `lib/ontology.js`: fourteen nouns of a business that makes or moves goods, each keyed at its grain and titled the way the owner says it |
| Workshop apps | An operational screen assembled from widgets (a table, a shared filter, a summary chart, a risk chart, a details panel with action buttons) on one set of objects, no custom code | A tool: a short spec of blocks on the ontology (`lib/tool.js`, `lib/tool_page.js`), one shared set driving the table and charts so they never disagree, a details panel whose buttons are the ontology's actions |
| The FDE playbook | Integrate, model, operationalize, govern the actions (who, guardrails, an audit trail), extend with AI; a discovery checklist for the first week | Hubris works in that order for each owner: read their files, map them, build the screen they act from, take actions only through checked ones with a log, and only then let the AI builder compose tools on the same map. The first-week questions join the demo's discovery questions |

## What is built (`lib/ontology.js`)

| Part | What it is |
|---|---|
| `THINGS` | Fourteen kinds of thing [count]. Ten come from files: customer, item, price, order, order line, payment, supplier bill, stock and purchase order stand on the tables of `lib/model.js` (so their properties are the same fields, with type, unit and meaning); supplier is worked out from the bills, purchase orders and stock count. Four are filled by what the owner enters in Hubris: agreed price, quote, job and material, the ones makers need and no file the product reads carries yet |
| `LINKS` | Twenty-two links [count], each with the words it reads in both ways ("places" and "placed by"), how many on each side, and what is matched. An item named by its name on a form reaches the item by its code |
| `ACTIONS` | Eleven actions [count], each on one kind of thing (or any): keep a watch, add a note, draft a note, draft a price change, draft an order, set an agreed price, log a quote, mark a quote won or lost, log a job, finish a job, add a material. Each writes inside Hubricon only or makes a draft. None sends, charges or changes the owner's books; a draft goes only with the owner's tap in the app, as every draft does (FDE.md) |
| `ontologyOf(inputs, asOf)` | One business's map: `things(kind)`, `get(kind, key)`, `linked(thing, link)` (either way), `walk(start, path)` and `describe()`, which gives each kind's count and state (live, waiting for a file, ready to fill, entered) and how many pairs each link matches |
| `checkAction` and `applyAction` | An action checked against the map (who may take it, its guardrail on the thing, its target, every input's type, and every name matched to one of the owner's own), then what it writes: a new thing entered, a property set, or a draft or watch handed to the part that keeps it (`lib/mcp/drafts.js`, `lib/own.js`), with a log line of who did what to which thing on what day. Pure: the caller keeps it |
| The crosswalk | `setup.aliases`: other spellings of a customer, supplier or item ("Anns Diner LLC" for "Ann's Diner"), so a name on a form, a bank line or a second system reaches the one thing the files use |

What the owner enters is read from `setup.entered`, one list a kind, beside the house rules and the gaps, at most 500 of each [count] [sourced: lib/ontology.js MAX_ENTERED];
a table of its own needs a migration, which is Hagen's yes.

The whole map of Henderson's 7,195 made-up invoice lines takes about 120 ms [count] [measured: one cloud container].
`lib/ontology.test.mjs` holds it under two seconds.

## Tools (`lib/tool.js`, `lib/tool_page.js`)

A tool is a short spec, never code: `{ name, words, of, where, filters, blocks }`. It names one kind of thing, and that
one set drives the whole screen, as the guide's "object set variable" does, so the figures, charts and table never
disagree. The blocks: calculation (a new property, which can walk links: a job's materials cost from what its item is
made of, each at the bill's cost or as entered), figures, pie, bar (by a number, a date by week or month, or a word,
stacked by a second property), table, details (one thing's properties and buttons for its actions, a button greyed out
with the guardrail's words when the guardrail refuses), schedule, check (on Today when the set's count passes a line),
form (one of the ontology's actions) and connection (where the set comes from). `checkTool` refuses anything the map
does not have, in words a builder can act on; `runTool` works it out on one business with the filter rail's choices
and the chosen thing; `toolScreen` draws it as the guide's Workshop screens are laid out, figures and charts across
the top, the table with the details panel beside it, the filters down the right, in the workspace colours.

The chart colours run in a fixed order: the workspace's blue, rose, lime, orange, violet, teal. The dataviz
validator passes every adjacent pair for colour blindness; lime has low contrast on white [measured: scripts/validate_palette.js of the dataviz skill], so every chart carries a legend
with its numbers and every bar and slice says its number on hover.

An item is now anything sold or bought: a material that only appears on supplier bills is an item with its last cost,
so a bill of materials can reach it.

## The map, drawn (`lib/ontology_page.js`)

Laid out as the object-type screens in the guide: a side list of what the map holds with its counts and where each
kind stands, a drawing of how the kinds connect (grouped as selling, items, buying, making; a link in use is a solid
line, one with nothing in it yet is dotted, and each says its pairs on hover), a card for each kind (its count, its
links and actions, what it means or the file it needs), and one kind's own page with its properties (the one that
names it marked), its actions and its links. The screen says "Your business, mapped": things, links and actions, in
plain words.

## One thing's page, search and where it comes from

- **One thing's page** (`objectScreen`): a customer, an order, a supplier, a job, each on its own page, as the object
  view in the guide. Its properties, its action buttons (a guardrail that refuses greys the button and says why), and
  a table for every linked kind, newest first.
- **Search** (`lib/ontology_search.js`): one box across everything on the map. Words that name a kind narrow to it; an
  item found also brings the suppliers it is bought from and the customers who pay for it, each saying why it came up.
- **Where it comes from** (`ont.source`): every thing reads back the lines of the owner's own file it rests on (line
  number, date, who, what, quantity, price, amount), and a thing the owner entered says so with its day. On a thing's
  page this is the "Where this comes from" card, newest line first, so any number on the page can be checked against
  the owner's own file. A column that reads the same on every line is left out.

## Alerts (`lib/ontology_alerts.js`)

The part that watches. A kept tool with a check block is a watch on its set: on the check's days, when the count
passes its rule, it shows on Today in a "Watching" card. It says what is new in the set since the owner last looked
and how many left it, so the same open invoice is not news every morning; the first look only says what the set
holds. The caller keeps what each watch last held (`seen`, a list of keys per tool, at most `MAX_WATCHED` of `lib/tool.js` per tool) and passes
the owner's own day, so the module reads no clock. A check may offer one action on each new thing (`then`, an action
of the set's kind, refused otherwise). It is offered as a button and never done on its own.

## Next action

| Step | What |
|---|---|
| The owner's words | A word list for each business from its own files and what it says, the word rules of `lib/own_propose.js` moved onto the map, and the hand-off Hubris's AI builder uses (the gap thread builds the builder; it writes a tool spec and runs it through the validator, so the AI never writes code) |
| What the owner sees | Kept tools in Built and on Today (a tool's screen opened from there; the two tabs since PR 280), every thing's own page, and a map of the business at the top of Built; the details panel's buttons and the forms wired to `checkAction` and `applyAction` through the owner's signed-in route |
| Filled from files | The importer side for agreed prices (a price list), quotes, jobs and materials (the gap thread) |
