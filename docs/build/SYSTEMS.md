# The three systems: Poneglyph, Argo and Hermes

Hagen, 2026-12-20, on a call: Palantir's Foundry, "build and manage ontology powered software with a complete developer
platform... That is exactly what we need to build. That is what HuberCon is" (Hagen, 2026). Built for the businesses
that have never heard of Palantir, "because our offer is fundamentally different and a lot cheaper" (Hagen, 2026).
"These things will all be named differently. It's just their framework" (Hagen, 2026). "Design the systems. Create
them the same way Palantir has it" (Hagen, 2026).

So each system below follows how Palantir's own system works, from Palantir's public docs, under Hubricon's own name.
No Palantir product name appears where a customer or a rep sees it. Ours do: on the site since 2026-12-21, and in the
signed-in app since 2026-12-22, when Hagen asked to "really distinguish Poneglyph, Argo, and everything else from one
another". Each has one mark, one colour and one job (`SYSTEMS` in `lib/icons.js`), and its name never stands without
the job. Still open: Poneglyph is a name from the One Piece manga and has had no trademark check.

| Ours | Palantir's | What it is |
|---|---|---|
| Poneglyph | The Ontology (in Foundry) | Each business as one map: its things, their properties, the links between them, and the actions on them |
| Argo | Apollo | How a change reaches every business safely: release channels, health checks before promotion, recall |
| Hermes | Ontology MCP (and, for builders, Palantir MCP) | How an outside AI, the owner's own assistant, reads the map and checks actions on it |

## Poneglyph, the map (`lib/ontology.js`; the detail is in `docs/build/ONTOLOGY.md`)

Palantir's core concepts, each with where ours stands [sourced: palantir.com/docs/foundry/ontology/core-concepts, read
2026-12-20]:

| Palantir's concept | Its definition there | Ours | State |
|---|---|---|---|
| Object type | "the schema definition of a real-world entity or event" (Palantir docs, 2026) | A kind of thing in `THINGS`: customer, item, order, supplier, quote, job and the rest | Built, fifteen kinds [count] |
| Object types a builder adds | Each customer's ontology has the object types its builders define | The business's own kinds (`setup.kinds`, `checkKind`, `ownKindsOf`, `checkEntry`): a machine, a mold, defined for one business, with typed properties and links to the shared kinds or to each other, on its map, in its tools, in search and on pages of their own | Built 2026-12-21. Since 2026-12-22 filled from a sheet (`lib/own_sheet.js`), and set up and changed by the owner on a screen of their own, with no engineer (`lib/own_kind.js`). Next: Hermes tools to define and enter them |
| Property | One characteristic of an object type | A field, with its type, unit and meaning (`propertiesOf`) | Built |
| Shared property | One property reused across object types | The interfaces' properties (below) name what is the same across kinds | Built through interfaces |
| Link type | A relationship between two object types | `LINKS`, each read both ways ("places" and "placed by") | Built, twenty-five [count] |
| Action type | A set of changes a user applies at once, with side effects on submission | `ACTIONS`, checked by `checkAction` (who, guardrail, types, every name one of the owner's own) and kept by `applyAction` with a log line | Built, fourteen [count] |
| Object set | A group of objects | `walk(start, path)`, and Hermes's `objects` (filter, walk, sort) | Built |
| Interfaces | The shape several object types share, for polymorphism | `INTERFACES`: party (customer, supplier), line (order line, supplier bill, purchase order), deal (agreed price, quote, job); `asInterface` reads a thing through one | Built 2026-12-20 |
| Functions | Code that takes objects and returns a value | The tool blocks (`lib/tool.js`: sums, counts, rankings on a set) and the shared readings (`lib/readings`) | Built as blocks, not yet named as functions |
| Object Views | A hub for one object: links, metrics, related apps | One thing's page in the owner app (`lib/ontology_page.js` objectScreen), with where each number comes from | Built |
| Roles | Who may see and do what | `lib/access.js` and `WHO`: owner, manager, sales, office, warehouse; costs and prices held back; who saw what (`docs/build/ACCESS.md`) | Built |
| Building applications by hand (Workshop) | A builder puts widgets on a screen and sees it on live data | "Build a tool" and "Change it" in the owner app: the boxes of `lib/shape.js`, drawn on the owner's own files on every change, kept as a spec `checkTool` accepts, with the version before it | Built 2026-12-22 |
| Decisions kept as edits | What people decide is written back to the ontology and builds up there | "I've handled this" on a gap (`setup.handled`, logged with what was at stake), "This is right" on an odd line (`setup.right`), a join refused (`setup.apart`) | Part built 2026-12-22: the decision is kept, what came of it is not yet measured (`docs/build/GAPS.md`) |
| Edits over backing data | An object's edits kept beside its source | `setup.edits` over the file's value | Built |

What Poneglyph adds that Palantir's doesn't need: every thing cites the lines of the owner's own file it rests on
(`source`), because the owner pays only on what their files show.

## Argo, delivery (design; Palantir's Apollo)

How Apollo works [sourced: palantir.com/docs/apollo/core/how-apollo-works, read 2026-12-20]: a hub holds the settings;
an agent in each environment reports each entity's state ("running deployed version, current configuration, liveness
and readiness" (Palantir docs, 2026)); a release moves from one release channel to the next only when it passes health criteria; one that
fails is recalled and environments roll off it; plans run only when their constraints hold, and a failed plan is
rolled back.

For Hubricon the environments are the businesses, and what is delivered is two things: the product (one code base for
every business, built from GitHub by Vercel) and each business's own built things (the tools and lists it keeps, each
made from the recipe book). Argo, as designed:

| Apollo | Argo | State |
|---|---|---|
| Product release | A pull request: one change to a block, recipe, importer or rule | In use |
| Release channels | Three: the proving ground (invented companies that answer back, `docs/build/PROVING.md`), preview (Vercel's preview link, looked at before the merge), production (`main`, merged only by Hagen) | In use, by hand |
| Health promotion criteria | Each channel's bar, as numbers: CI green (Node, engine, agent tools, four hundred days ahead); the bench a change touches holds its bar, as `docs/build/ONTOLOGY.md` "The goal" sets them (lists true, real lines read exactly, the layout book asking no more than before) [sourced: docs/build/ONTOLOGY.md] | Benches exist; the gate is a person reading them. Next: one script that runs the benches a change touches and fails under a bar |
| Reported state | Each business's kept lists, worked out on its own files on every run of the agent and logged once a day and on any change: the release, the files' last day, each list's state (shows, quiet, needs a file, recalled, held), names and counts only | Built (`lib/argo.js` listHealth, logged as `argo`); shown in the Argo room of Hagen's private page |
| Constraints | A kept list moves to a new version only by the owner's own press. What their AI builds (Hermes `keep_list`, `drop_list`) waits as a draft, with what Argo checked beside it, until then; the one it replaced is kept | Built |
| Recall and rollback | A list whose latest version this release cannot work out shows the version before its last change, said so; with none that works it is held, never dropped. "Put it back" on the Argo card of that list's own screen restores the newest that works. Production: revert the merge | Built |

Before a change merges, the release check (`scripts/argo.mjs`, `scripts/argo.test.mjs`) works out every recipe tool,
every kept list and the map itself again on four invented companies and sets each beside its record. A change to the
shared parts that moves any of them fails `npm test` until it is accepted on purpose (`node scripts/argo.mjs --accept`).
The whole of Argo is in `docs/build/ARGO.md`.

## Hermes, the connector (`lib/mcp/`; Palantir's Ontology MCP)

Palantir's split [sourced: palantir.com/docs/foundry/ontology-mcp/overview, read 2026-12-20]: Ontology MCP is for
consumers. An external agent can "read objects, execute actions, and query ontology data" (Palantir docs, 2026), within the signed-in user's
permissions, and it "enables controlled writes to ontology data". Palantir MCP is for builders: it "enables
modifications to ontology structure". Each action used as a tool carries an "Agent tool description" the agent reads.

Hermes is the consumer side, on the owner's own key, for the owner's own assistant:

| Block | Palantir's equivalent | What it does |
|---|---|---|
| `map` | The ontology's types, as tools see them | Each kind with its count, properties, links and actions, the business's own kinds beside every map's, the inputs each action takes, and the interfaces. With `build`: also the recipe book (each recipe, what it shows, its inputs and defaults) and how a tool is composed (`lib/mcp/build.js`) |
| `objects` | Reading objects and object sets | Things of a kind or an interface, by key, by name, filtered, walked along links, sorted, at most fifty [count] a page, `page` for the next; a date in `where` is a day, "today", so many days ago or so many days ahead; a key or name that matches nothing answers up to three near ones; one thing in full with its links, the file lines it rests on and its page in the app |
| `act` | Executing an action | The action checked exactly as the app checks it. It writes nothing: it answers the app page where the owner takes it. Palantir's controlled writes are the owner's own tap here, as every draft already is (FDE.md) |
| `propose` | An action kept only once a person approves it | The same check as `act`, then the change waits in the owner's app. Their yes there checks it again and keeps it; their no keeps it out, and the same change can't come back for thirty days |
| `try_list`, `keep_list`, `drop_list` | Functions, and the applications built on them | A gap in the owner's own words becomes a list: see below. `try_list` works it out; the other two turn nothing on and take nothing off: each leaves a draft for the owner's yes, and `describe` tells the assistant what they answered (`docs/build/TOGETHER.md`) |
| `recall` | Search over documents an agent may read | What the owner has told Hubris, found as the app's search box finds it and quoted with where it was said (`lib/mcp/recall.js`, `docs/build/MEMORY.md`) |
| `describe`, `query`, `readings`, `draft`, `ask_for_a_part` | Queries, functions and the owner's lists | As before (`docs/build/FDE.md`) |

Each action's `means` is its agent tool description. The builder side (Palantir MCP) is Hubricon's own: the team, and
Hubris's builder, change the map and the recipe book in this repository, never one business's copy.

**From the owner's words to a list in one call** (2026-12-21). The assistant sends `try_list` only `asked`, the owner's
sentence, and Hubris picks the list with the same ear the app uses (`lib/own_propose.js` `proposeForGaps`), names it and
says what it shows today. The answer carries `pieces`, exactly what to send `keep_list`, so the list tried is the list
put to the owner even if the ear learns something in between. Where the ear is under 60% sure [sourced: lib/ai_build.js `SURE`] the
answer says so and asks for the owner's yes, and `keep_list` on the words alone refuses. What the words were taken to mean
and what the list leaves out are both named in the answer, a list the words contradict is not picked at all, and words that mean
two lists as readily get both named, for the owner to choose: the app's own rule (`lib/covers.js`, `lib/taken.js`). Where the words pick nothing
the refusal points to `map` with `build`; the assistant then sends `recipe` with `inputs`, or `tool`, a spec
`lib/tool.js` checks. The ready measures, queries and readings still work as before. A list Hubris named never replaces
another the owner keeps by that name unless the name is given.

A tool may be of a kind of thing only this business has (a machine, a mold): `map` with `build` lists it, and the same
shape (`lib/ontology.js` `mapShape`) checks the list wherever it is kept, shown, opened or put back. The owner's
words alone build from them too: `try_list` and the app's gap box read a sentence about a machine or a mold against
that business's own map (`lib/own_kind_lists.js`).

The recipe book and the grammar are about 6.7 KB [measured: map with build less map, lib/mcp/objects.test.mjs, 2026-12-21],
so they are fetched when wanted and never sit on a card, which is resent on every turn.
Every card together is 15.5 KB [measured: lib/mcp/server.test.mjs, 2026-12-22], 0.5 KB of it for `recall` and 0.9 KB for `propose`.
The test's ceiling is 15.5 KB [sourced: lib/mcp/server.test.mjs].

A write through Hermes (the owner's assistant logging a quote, or building a list) is a proposal: `propose` since 2026-12-21, `keep_list` and `drop_list` since 2026-12-22
(`lib/mcp/proposals.js`, `lib/owner_proposals.js`): the assistant proposes and the owner's tap keeps. It needs the table
in `supabase/migrations/20261221000002_connector_proposals.sql` (`mcp_changes`), applied to production on Hagen's yes
on 2026-12-21. `mcp_proposals` there is an earlier offer's table and nothing reads it now.

## Next action

Argo: one script that runs the benches a change touches and fails under their bar. Hermes: a read-only block that
reports each kept list's version and state.
