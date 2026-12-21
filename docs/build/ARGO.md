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
| Recall | A release failing health is rolled off every environment | A tool version that fails its morning run goes back to the last good version and leaves Today, with one plain line why. A shared-parts release that breaks waits for Hagen's yes to roll production back (`RULES.md`) |
| Rollback plan | Puts an environment back as it was when a plan fails | Every version of a tool is kept; one step puts the last good one back |
| Orchestration engine | Works out, all the time, which plans are safe to issue | Not yet. At a handful of businesses, Hubris and the owner make each change by hand through the steps above |

## The pieces, in order

The order is Claude's [inference], Hagen's to change.

| Step | Piece | State |
|---|---|---|
| One | **Release check.** Before a change to the shared parts merges, every saved tool is checked again and run again, exactly as it was kept, on the invented companies, and set beside what it showed. A tool the parts now refuse, or whose numbers moved, fails the pull request | Built: `lib/argo.js`, `scripts/argo.mjs`, `scripts/argo.test.mjs` |
| Two | **Tool history.** Each kept tool is saved with its versions, the parts' commit it was built on and who made it. A change is a new version; the owner sees what changed before keeping it; one step puts the last good one back | Waits for kept tools to be saved per business (the Built tab), then a migration for Hagen |
| Three | **Morning health.** Each kept tool runs every morning and writes its reported state. If it fails, comes up empty without a reason, or its files go stale, it leaves Today and the owner reads why; a failed new version is recalled to the last good one | After two |
| Four | **Status page.** One room in the Forest: every business, the parts' commit it runs, each tool's version and health | After three |

**Not now** (they come at dozens of businesses): staged rollouts of the shared parts to groups of customers, a
separate install per customer, the orchestration engine, maintenance windows.

People and access, who in a business sees and does what, is Argo's too: `docs/build/ACCESS.md`.

## The release check today

The saved tools are the recipe book's (`lib/tool_recipes.js`), 19 of them [count] [sourced: `scripts/fixtures/argo/record.json`], frozen as built, run on four
invented companies in four trades (Henderson's food distribution, metals, packaging, a machine shop) [sourced:
`scripts/fixtures/argo/record.json`]. Each block's result is kept as a line a person reads and a digest of everything
it showed.

- `npm test` runs it with every other Node test (`scripts/argo.test.mjs`, about 1 second [measured]).
- `node scripts/argo.mjs` prints what would change for a customer, one line per tool.
- If a change moves a tool on purpose, `node scripts/argo.mjs --accept` records it again. The pull request's diff of
  `record.json` then shows the reviewer which tools moved and how. A new recipe joins the saved set the same way, and
  the test fails until it has.

Customer data never goes into git, so once businesses keep tools, their tools are checked where they are kept, by
the same `releaseCheck`, before a shared-parts change is promoted to them.

## Argo and Hermes

Hermes is the connector an owner's AI reaches the business through (`lib/mcp/server.js`). Argo will tell Hermes what
is running: each kept tool's version and its health, read-only. Any change an AI asks for through Hermes goes in as an
Argo plan, under the same constraints, the owner's yes first.

## Next action

| Step | What |
|---|---|
| Hermes | Agree with the ontology thread how Argo reports through Hermes, once kept tools are saved per business |
| Tool history | The versions table and its migration, for Hagen, once the Built tab saves kept tools |
