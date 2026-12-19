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

## What is built (`lib/ontology.js`)

| Part | What it is |
|---|---|
| `THINGS` | Fourteen kinds of thing. Ten come from files: customer, item, price, order, order line, payment, supplier bill, stock and purchase order stand on the tables of `lib/model.js` (so their properties are the same fields, with type, unit and meaning); supplier is worked out from the bills, purchase orders and stock count. Four are filled by what the owner enters in Hubris: agreed price, quote, job and material, the ones makers need and no file the product reads carries yet |
| `LINKS` | Twenty-two links, each with the words it reads in both ways ("places" and "placed by"), how many on each side, and what is matched. An item named by its name on a form reaches the item by its code |
| `ACTIONS` | Eleven actions, each on one kind of thing (or any): keep a watch, add a note, draft a note, draft a price change, draft an order, set an agreed price, log a quote, mark a quote won or lost, log a job, finish a job, add a material. Each writes inside Hubricon only or makes a draft. None sends, charges or changes the owner's books; a draft goes only with the owner's tap in the app, as every draft does (FDE.md) |
| `ontologyOf(inputs, asOf)` | One business's map: `things(kind)`, `get(kind, key)`, `linked(thing, link)` (either way), `walk(start, path)` and `describe()`, which gives each kind's count and state (live, waiting for a file, ready to fill, entered) and how many pairs each link matches |
| `checkAction` and `applyAction` | An action checked against the map (its kind, its target, every input's type, and every name matched to one of the owner's own), then what it writes: a new thing entered, a property set, or a draft or watch handed to the part that keeps it (`lib/mcp/drafts.js`, `lib/own.js`). Pure: the caller keeps it |

What the owner enters is read from `setup.entered`, one list a kind, beside the house rules and the gaps, at most 500 of each [count] [sourced: lib/ontology.js MAX_ENTERED];
a table of its own needs a migration, which is Hagen's yes.

The whole map of Henderson's 7,195 made-up invoice lines takes about 120 ms [count] [measured: one cloud container].
`lib/ontology.test.mjs` holds it under two seconds.

## Next action

| Step | What |
|---|---|
| Building blocks | A tool as a short spec: its name, the owner's words it came from, and a few blocks (table, check, calculation, form, schedule, dashboard, connection), each pointed at things, properties, links and actions here. A validator refuses any spec that names something the map does not have |
| The owner's words | A word list for each business from its own files and what it says, the word rules of `lib/own_propose.js` moved onto the map, and the hand-off Hubris's AI builder uses (the gap thread builds the builder; it writes a tool spec and runs it through the validator, so the AI never writes code) |
| What the owner sees | Every thing gets its own page (properties, links, actions), built tools sit in Yours and on Today, and a map of the business at the top of Yours, in the workspace look |
| Filled from files | The importer side for agreed prices (a price list), quotes, jobs and materials (the gap thread) |
