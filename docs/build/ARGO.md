# Argo: how what Hubris builds reaches each business, safely

Argo is Hubricon's delivery layer. Hagen asked for it, "And then we also need to build Apollo." (Hagen, a voice call,
2026-12-20), and named it, "Keep Argo and Hermes." (Hagen, the same call, 2026-12-20). It is drawn from Palantir Apollo, the system
Palantir uses to ship, update and watch its software in every customer's environment. Palantir's names stay in this
file as the reference; nothing a customer sees uses them (`RULES.md`).

Every business on Hubricon runs its own tools, built from its owner's gaps, on one set of shared parts: the ontology
(Poneglyph, `lib/ontology.js`) and the building blocks (`lib/tool.js`). Two kinds of change reach a business:

- **A change to the shared parts.** Merged to `main` by Hagen, it reaches every business at once.
- **A change to one business's tools.** Hubris builds a tool, changes one, or the owner removes one.

Argo makes sure each kind goes live only when it is safe, can be put back, and is watched every day.

## How Apollo works, and what each part is here

Read from Palantir's public Apollo docs on 2026-12-20 [sourced: palantir.com/docs/apollo/core/how-apollo-works,
plans-and-constraints, release-channels].

| Apollo | What it does there | Argo, sized to now |
|---|---|---|
| Hub | One control plane over every environment | Our one deployment (Vercel and the database) holds every business's state; the founder's status page reads it |
| Spoke environment, with agents | A customer's install; agents report state and carry out plans | A business: one customer's Hubris. All businesses live in the one deployment today, so a business's "agent" is its morning run, not a separate install |
| Product and its releases | Something shipped and versioned | Two kinds. The shared parts: a release is a commit merged to `main`. A built tool: a release is a version of its spec (a tool is data, never code) |
| Entity | A product installed in one environment, following a channel, not a pinned version | A kept tool in one business |
| Release channels (`DEV`, `RELEASE_CANDIDATE`, `RELEASE`) | A release moves to the next channel only once it passes health criteria | Shared parts: the test companies (a pull request and its preview), then everyone (after Hagen's merge). A tool: a draft the owner looks at, then kept |
| Health promotion criteria | Gate each promotion | Shared parts: the release check (built, below). A tool: it passes its check, runs, and is not empty without a reason |
| Reported state | Version, config, liveness, readiness, sent to the Hub | Each kept tool's morning run: the parts' commit, the tool's version, ran or failed, rows shown, the files' last day |
| Plan | One unit of change: install, upgrade, change config, uninstall | Keep a tool, move it to a new version, put an earlier version back, remove it |
| Constraints | Preconditions a plan must pass: maintenance window, product dependencies, suppression window after a failure, artifacts present | The owner's yes (nothing changes in their business without it); what a tool depends on (the parts and the files it reads: a tool that reads open invoices waits for a receivables file); a quiet day after a failed change to the same tool |
| Recall | A release failing health is rolled off every environment | A kept list whose latest version this release cannot work out shows the version before its last change, and says so; a list no version of which works out is held (no rows, one plain line), never dropped without a word. A shared-parts release that breaks waits for Hagen's yes to roll production back (`RULES.md`) |
| Rollback plan | Puts an environment back as it was when a plan fails | Each kept list carries its earlier versions; "Put back the earlier version" in Hubris restores the one before its last change |
| Orchestration engine | Works out, all the time, which plans are safe to issue | Not yet. At a handful of businesses, Hubris and the owner make each change by hand through the steps above |

## What is delivered

Two kinds of thing reach a business, and Argo watches both:

- **The shared parts**, one code base for every business, built from GitHub by Vercel. A release is a commit; the
  release a business runs is the commit its last run was on (`releaseOf` in `lib/agent.js`: Vercel's commit, GitHub's
  when the hourly job runs it, "local" elsewhere).
- **What a business keeps.** Today that is its kept lists (`lib/own.js`: a recipe, a composed tool, a measure, a query, a shared reading), saved
  per business in `hubris_inputs` kind `own` and changed only by the owner's press: by hand in Hubris, or their yes to what their own AI built
  through Hermes (`keep_list`, until 2026-12-29). The recipe book's tools (`lib/tool.js`) are checked too, ready for the day a business keeps one.

## The pieces

The order is Claude's [inference], Hagen's to change.

| Step | Piece | State |
|---|---|---|
| One | **Release check.** Before a change to the shared parts merges, every saved tool and every kept list is checked again and worked out again, exactly as it was kept, on four invented companies, and set beside what it showed. A thing the parts now refuse, or whose result moved, fails the pull request | Built: `lib/argo.js` releaseCheck, listPrint; `scripts/argo.mjs`; `scripts/argo.test.mjs` |
| Two | **Versions.** A list replaced under its name (by hand, or by the owner's yes to their AI's) keeps the one it replaced, with the day, up to three [count] [sourced: lib/argo.js MAX_VERSIONS]; the same list kept again is no new version, and the oldest go first when a business's lists near the most the database takes. "Put it back", on the Argo card of the list's own screen, restores the newest one that works on this release, and is offered only when there is one; the version it replaces is kept behind the others and logged, so a second tap can bring it back. The press says which version its screen showed (`versionOf`); where the list has changed since, nothing is put back and the owner sees it as it is now | Built: `keepVersion`, `putBack`, the owner route's `put_back`. No migration: versions ride inside the kept list |
| Three | **Recall.** Today and Built work a list out through `keptResult` (`lib/own.js`): its latest version, else the newest earlier one that works (said so), else held. The Monday push leaves out one that is held or waiting on a file, Hermes tells the owner's AI which list it is, and no save through Hermes drops one | Built |
| Four | **Reported state.** The agent logs `argo` once a day for each business, and on the next run after anything in it changed: the release, the files' last day, and each kept list's state (shows, quiet, needs a file, recalled, held) with why, names and counts only, never a row of the owner's data | Built: `listHealth`, `lib/agent.js` |
| Five | **The Argo room** on Hagen's private page (`/admin`): the releases running and how many businesses on each, then every business with its release, whether a file is due (`lib/stale.js`, as every other room counts it), whether it has gone silent (no word for two days [sourced: lib/admin_rooms.js SILENT_AFTER_DAYS]) or its last run failed, each list's state, held first, and what changed over the month | Built: `argoView`, `historyOf` (`lib/admin_rooms.js`), `argoRoom` (`lib/admin_page.js`), `?room=argo` |
| Six | **The check of what is live.** One press in the same room puts a made-up business's invoices and bills through the release that is answering, and sets what it reads, the map it draws and every tool it can build beside what is known to be true; then it asks the database and Stripe for an answer, and says which parts are switched on (set or not set, never a setting's value). It works with no customers, saves nothing and costs nothing | Built 2026-12-22: `lib/argo_probe.js`, `lib/argo_live.js`, `?check=1` |

**Not now** (they come at dozens of businesses): staged rollouts of the shared parts to groups of customers, a
separate install per customer, the orchestration engine, maintenance windows.

People and access, who in a business sees and does what, is Argo's too: `docs/build/ACCESS.md`.

## The release check today

Saved on each of four invented companies in four trades (Henderson's food distribution, metals, packaging, a machine
shop): the recipe book's 20 tools and 114 kept lists each, 456 in all [count] [sourced: scripts/fixtures/argo/record.json]:
every list Built offers that company, what Hubris found, every shared reading,
every measure (on the company's own item where it watches one), and queries that between them read every field of every
table and ask every condition, sum, sort and line a list can. Measures and readings are worked out twice more, on the
same files most of a year on and on the company's first weeks, where the rules about accounts long gone and buyers too
new to judge decide. The map itself is recorded too: every property and link of every kind of thing, the lines of file
they rest on, what an owner enters in Hubris, and a kind of the business's own. Each result is kept as a line a person reads and a digest of everything it showed.

- `npm test` runs it with every other Node test (`scripts/argo.test.mjs`, about 10 seconds [measured]).
- `node scripts/argo.mjs` prints what would change for a customer, one line per tool or list.
- If a change moves one on purpose, `node scripts/argo.mjs --accept` records it again. The pull request's diff of
  `record.json` shows the reviewer which moved and how. A new recipe, reading or measure joins the saved set the same
  way, and the test fails until it has.
- How sharp it is, on single faults put into `lib/own.js`, `lib/model.js` and `lib/ontology.js` on purpose: it caught
  30 of 30 [count] [measured, 2026-12-21], where the version a day before caught 4 of the same 30 [count] [measured].
  A second agent chose the faults, and a kind of fault nobody thought of can still get through.

Customer data never goes into git, so a business's own lists are checked where they are kept: by the agent's run,
under the release it runs, and shown in the Argo room.

A step an AI takes (reading an owner's words, picking a recipe) can't be checked this way, because the same words can
come back different. Those steps have their own gate, scored on questions with known answers: `docs/build/AI_TESTS.md`.

## Argo and Hermes

Hermes is the connector an owner's AI reaches the business through (`lib/mcp/server.js`). A list its `keep_list` (gone since 2026-12-29)
builds turns nothing on: Argo works it out on the owner's files, sets it beside the one it would replace, and both wait on
the list's own screen for the owner's yes (`lib/ai_draft.js`, `docs/build/TOGETHER.md`). The same card then says which version is
on, what happened to it, who asked, and what was checked, held or put back (`lib/argo_page.js`, `lib/build_history.js`).

## Next action

| Step | What |
|---|---|
| Hermes | A read-only block that reports each kept list's versions and state, with the Hubris and Hermes thread |
| Promotion | One script that runs the benches a change touches and fails under their bar, as a release channel's gate |
