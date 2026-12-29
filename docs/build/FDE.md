# Hubris as the forward deployed engineer

The agent team's design of 7 December 2026, after the red team's review, and the order it is built in. Hagen's
words that started it: "We are going to have our FDEs be Hubris itself. How will Hubris work with the clients and get
the clients on board with the fact that they can build out their engine and their system, their CRMs and everything
else using the MCP and Hubris itself from their side?" (Hagen, 2026)

Who wrote what: a research agent (Palantir), `jobs-product-designer` (what the owner sees),
`musk-first-principles-engineer` (the mechanism), `thiel-monopoly-strategist` (the moat), `hormozi-offer-architect`
(onboarding), each separately, then `feynman-red-team` on all of it. Nothing here is built unless the table at the end
says so.

## What Palantir did (sourced)

- **Dev and Delta.** A product engineer works on "one capability, many customers"; a forward deployed engineer on
  "one customer, many capabilities", and measures success "in terms of impact on the customer's goal" (Palantir,
  "Dev versus Delta", as quoted by Gergely Orosz, The Pragmatic Engineer, 12 Aug 2025).
- **On site, then product** (Nabeel Qureshi, "Reflections on Palantir", 15 Oct 2024). FDEs were expected to go on
  site to the customer's offices and work from there three to four days a week [sourced: Qureshi, 2024]. They did the
  "cruft work" by hand (Qureshi, 2024), product engineers then built tools that automated it, and "This is how much of
  the Foundry product took initial shape" (Qureshi, 2024).
- **The Ontology.** "an operational layer for the organization": the business as "objects, properties, and links",
  with actions written back to the systems underneath (Palantir docs, Ontology overview).
- **Bootcamps.** From 2023 they replaced pilots, delivering working workflows on the customer's own data in five days
  or less [sourced: Palantir Q3 2023 earnings call, 2 Nov 2023], built by the customer's own staff with Palantir
  engineers alongside. No conversion rate was stated.
- **The warning.** Copying only the embedding produces "thousands of bespoke deployments" (Marc Andrusko, "The
  Palantirization of Everything", a16z, 16 Jan 2026).

## The one rule

Hubris composes each owner's system from a fixed set of parts on one data model, and never writes code for one
client. Objects: account, buyer, item, dated price, order, invoice, payment, delivery, supplier bill. Parts the
owner can keep: a list, a follow-up on a list, a note. Hubris is the Delta (one owner, many
capabilities); the build branch is the Dev (one capability, every owner). A request no part can serve is counted for
Hagen and built once for everyone (proposed: when three owners have asked). The count is `npm run part-asks`: the
gaps owners said in the signed-in app, each with what was built from it, and what their own assistants asked for
through the connector.

## What the owner sees

- **They ask in plain words, and the answer is their own business, item by item.** The Ask bar knows the owner's
  items from their invoice lines: who buys fryer oil, who stopped, who is buying less, each with its rule and lines.
  When a word fits two items it asks which. (Built: the first pull request.)
- **An answer they want to keep becomes part of their system** with one tap, "Keep this on Home", and is checked
  again on every file they send. It sends nothing. "Take it out" removes it
  and keeps its history. One changed since it was kept keeps its earlier versions, and "Put it back"
  restores the one before its last change (Argo, `docs/build/ARGO.md`).
- **The owner's own AI** (ChatGPT, Claude) reads through the connector and can hand over a list as a link the owner
  opens and keeps. Only the owner's tap in the signed-in app keeps anything. The AI never seals, sends, charges or
  keeps; the one thing it stores is a proposal for Hagen (`propose_move`). (Changed 2026-12-12: the connector is now
  nine building blocks, and four of them keep something inside Hubricon; see "The connector's building blocks" below.)
- **On the Meet,** the owner sees their own workspace built from a sample of their trade. In the first week Hubris
  offers to keep what the owner told Hagen they track by hand.
- **They say a gap any day,** in their own words, in the Build tab, and see each one heard, ready or built ("Your
  gaps" below; built 2026-12-19).

## Corrections the red team made (and the words that replace them)

| Proposed | Why it can't ship | Use instead |
|---|---|---|
| `Nothing goes out until you tap Send.` | A list has no Send, and nothing in the app has one | `This list sends nothing.` |
| `It refreshes each morning from your invoice file.` | No file arrives each morning; files come when the owner sends them | `Checked again on every file you send.` |
| `I've written it down for Hagen.` | Hagen's private page shows "asked a question" without the words or whether it was answered | `I can't answer that from your files yet.` until the private page lists unanswered asks with their words |
| `typed by nobody`, `he typed none of it` | Someone typed every invoice | `Built from the invoices you already have.` |
| A line asking for a delivery log (hormozi-offer-architect's draft, 2026) | No delivery-log reader exists | Name only the files Hubris reads |
| The owner's AI "writes nothing" | `propose_move` stores a proposal for Hagen | "stores only a proposal for Hagen" |
| Fresho's price given as one figure | Fresho's pricing page lists two plans, OrderPilot from $200 and Operations from $499 a month [sourced: fresho.com/us/pricing, read by the red team 2026-12-07] | Cite the page and give both |
| Palantir's 14 days read as time to a working system with engineers on site | The S-1 measures time "to start working with their data" (Palantir S-1, 2020) [sourced: Palantir S-1, 2020]; "on site" is Qureshi's | Quote the S-1 exactly |
| `Ten times better` on setup effort | Unmeasured [inference]: a file pasted into ChatGPT also takes minutes | Time the first client from yes to the first list kept |

A list the owner keeps counts toward nothing: the plan is one monthly fee, and since 2026-12-21 nothing a list shows is
sealed or counted. Hours saved on order entry left the terms on 2026-12-12, and the setup's minutes an order and hourly cost, with `lib/defense.js` `hoursSaved`, left the code on
2026-12-20.

## The order it is built in

In this order:

| Piece | State |
|---|---|
| Ask knows the owner's items (who buys, who stopped, who buys less; asks which when two items share a word; never the late list for a named item) | Built (this pull request) |
| Hours saved on the ordering page counted toward the first month's fee, as the terms and the plan's section on infrastructure savings promise | Built (the second pull request). Superseded 2026-12-12: ordering is out (Hagen), and hours saved count toward no month (terms; SPEC 7.2; `golive.py`) |
| Kept lists: "Keep this on Home", YOUR LISTS on Home, the owner's AI's read-only preview and keep link | After hours saved, with the fixes below. Built 2026-12-13 without an AI: three lists proposed in Build and turned on with a tap ("Ready on day one" below) |
| Each name on a kept list opens its own page on the map (`lib/own_pages.js`) | Built 2026-12-21, on Hagen's choice ("The name opens its own page"), in place of a note drafted when an account enters a list: Hubris writes no message by itself |
| The private page lists what owners asked that Hubris couldn't answer, with their words and a count | With kept lists |

Fixes the kept list must carry (red team): the list's name written by code, never free text from a link; an item it
names must be one of the owner's own; a link carries conditions, never matched accounts; caps on a link's size, its
conditions and the lists an owner keeps (the red team proposed 2 KB, six conditions and twenty lists [inference]); the `#keep` link survives sign-in; setup saved only if it has not changed since it was read (or lists
in their own row), so a list never overwrites a house-rules change; a Meet sitting cannot keep one; a test that client
B posting client A's link changes nothing.

## The connector's building blocks (2026-12-12)

Decided by Hagen, 2026-12-12: the FDE is the owner's own assistant (Claude, Gemini, ChatGPT or any other) connected to
Hubricon through the MCP connector, molding the business with it. "We give them the resources to mold their business in
whatever way they want." Ordering is no longer sold: "If they want to build that, they can." Nothing the connector does
may send to a buyer or a supplier, charge money, seal a call or change the owner's books; those need the owner's own tap
in the signed-in app. The connector is now thirteen building blocks on one data model built from the owner's own files
(`lib/model.js`: accounts, items, prices, orders, invoice_lines, payments, bills, stock, purchase_orders), the one
rule above made into code, and since 2026-12-20 three more on the owner's map, with `propose` since 2026-12-21 and `recall` since 2026-12-22 (`lib/ontology.js`; `docs/build/SYSTEMS.md`, Hermes). Connector version 2.0.0 (`lib/mcp/server.js`).

| Block | Reads or writes | What it is for |
|---|---|---|
| `describe` | Reads | The owner's tables in a line each (rows, days covered, fields by type), which files are missing, the lists kept; with `table`, one table's fields in full, each with its unit and meaning |
| `query` | Reads | A JSON query (never SQL) on one table: where, group_by (a date by week or month too), count, sum, avg, median, min, max, sort, fields; 10 rows unless `limit` asks for up to 200; each row cites its file lines; checked by `lib/mcp/schema.js` and `lib/model.js` checkQuery |
| `map` | Reads | The owner's map: each kind of thing with its count, properties, links and actions, and the interfaces (party, line, deal) |
| `objects` | Reads | Things of a kind or interface: by key (one in full, with its links, the file lines it rests on and its page in the app), by name, filtered, walked along links, sorted; at most 50 |
| `act` | Reads | An action checked against the map as the app checks it; ready or what to fix, and the app page where the owner takes it. Writes nothing |
| `recall` | Reads | What the owner has told Hubris (`lib/memory.js`, `docs/build/MEMORY.md`): the passages that answer a question, quoted with where each was said, or that nothing told answers it |
| `readings` | Reads | The shared readings, picked with `which`: slipping, lapsed, stale_prices, slow_payers, stock, one account, hindsight; 10 rows each unless `limit` asks for up to 200; no dollar estimate on any row (2026-12-21); `as_of` reads them as the files stood on a day (2026-12-13, "The hindsight test" below) |
| `try_list` | Reads | A list worked out once, kept nowhere: the one Hubris picks from the owner's words alone, or a recipe, a composed tool, a measure, a query or a reading |
| `keep_list` | Writes, Hubricon only | Leaves a list as a draft in the owner's app; it is not on until they turn it on there (since 2026-12-22); caps: 60 lists, as in the app, 10 rows shown, a kept query at most 6 conditions and 2 KB |
| `drop_list` | Writes, Hubricon only | Asks the owner to take a list out; it stays on until they say yes in the app |
| `draft` | Writes, Hubricon only | A note to an account, a price change or an order to a supplier, kept for the owner; every name checked against the owner's files; nothing leaves from Hubricon: it waits on Today, said to be the AI's words and beside what that customer owes by the owner's files, for the owner to copy and send themselves, or drop |
| `propose` | Writes, Hubricon only | An action on the owner's map, checked as `act` checks it, left waiting for the owner's yes in the app (`lib/mcp/proposals.js`); at most twenty waiting and thirty a day; one the owner said no to can't come back for thirty days |
| `ask_for_a_part` | Writes, Hubricon only | The owner's words for something no block does yet, kept for Hagen (`npm run part-asks` reads them) |

What was removed from the connector, with its code and tests (git keeps them): the statement and trades tools
(`money_moves`, `every_check`, `check_a_deal`, `can_i_afford_this`, `money_on_the_table`, `what_my_changes_did`,
`this_week`, `my_reading`, `my_files`, `check_my_files`, `read_bank_statement`, `read_invoices`, `compare_months`,
`get_lines`, `size_a_raise`), `get_call`, `check_seal` and `my_proof` (with the sealed proof, 2026-12-21), `slipping_accounts`,
`account_rhythm`, `stale_prices` and `stock` (folded into `readings`), `todays_orders` and every read of the ordering
page's orders, `make_my_own`, `my_own` and `drop_my_own` (now `try_list`, `keep_list` and `drop_list`), `propose_move`
(`scripts/mcp-proposals.mjs`, which read the proposals stored before, went on 2026-12-20), the seven prompts, the `hubricon://rules`,
`hubricon://grading` and `hubricon://seal` documents, and the trades instructions. `lib/checks.js` and `lib/deal.js` went with them: nothing else used them.
tools/list went from about 41 KB to under 19 KB.

2026-12-13, lean answers (Hagen, 2026-12-12: "We need to save compute. Especially for clients."): each answer travels
once, as readable text that carries every row and figure (`lib/mcp/text.test.mjs`), plus structuredContent from protocol
2025-06-18; describe is short, with `table` for one table in full; query and readings show 10 rows unless asked for more;
tools/list is about 12 KB and the instructions keep only the rules. On the live test's seven calls the connector went
from about 14,900 tokens to 5,600, each counted once, and a modelled 8-turn session from about 87,600 to 36,100
[inference: characters / 4, `scripts/mcp-tokens.mjs`; docs/history/PROGRESS.md has the table].

The connect steps an owner sees (`lib/mcp/keys.js`, `lib/owner_mcp.js`): Claude Code first (since 2026-12-24, when Hagen decided the owner's own Claude
Code builds with everything Hubricon knows of the business; before that no line for it was shown): one line to paste in a terminal, the key in a request
header and never in an address, `claude mcp get hubricon` to check it, and the line that takes an older key off. It is named in plain words, with no mark of
theirs and no sign-in of theirs in our app. Then Claude (Customize → Connectors → + → Add custom
connector; the Free plan allows one custom connector), ChatGPT (chatgpt.com, Plugins → + → Add custom MCP server, on plans
that allow custom connectors; no developer mode), Gemini (Settings → Connected Apps → Add a custom app; a personal Google
account, in the US, 18 or over, in English) and any other assistant that takes a custom connector. No Cursor lines.

The draft and ask stores (`supabase/migrations/20261212000002_connector_parts.sql`) have been in production since
2026-12-13. A draft waits on Today for the owner ("The inbox", below); no screen sends one.

## Ready on day one, with or without the owner's AI (2026-12-13)

Decided by Hagen, 2026-12-13: "Works without AI; the owner's AI amplifies." Fewer than one US firm in five used AI as of
May 2026 [sourced: Census, as Hagen cited it], wholesale lower. So the owner's lists and the morning's finds work with no
AI at all; connecting their own AI stays the creative-freedom layer. Two tabs since 2026-12-19 (Today and
Built, with Settings in the company menu: "What the signed-in screen shows" below). The design
agent's four proposals, built (branch `fde/ready-day-one`):

| Piece | What it does | Where |
|---|---|---|
| Built is ready before the owner lifts a finger | Proposed lists, each one of lib/own.js's kinds, checked by readOwn and worked out by ownResult on the owner's own file, with today's names. First what the owner told Hagen on the demo (where their software makes them work its way, what they still do by hand, what they'd have built), read by the ear ("The ear", below), each thing asked for its own list, six at most; then, up to three in all, what Hubris found in the files and their own top items ("Who usually buys fryer oil and hasn't in over 14 days?", twice the gap most of its buyers keep); then accounts spending less. Proposals until the owner taps **Turn it on** (`POST /api/owner { own: { do: "keep", key } }`, signed in only, built as Take it out is): the request names a key and nothing else, and the server works the proposals out again from the owner's files, so no words or conditions come from the request (the red team's fix). Today shows "READY FOR YOU · 3" until one is kept | `lib/own_propose.js`, `lib/owner_yours.js`, `lib/built_table.js`, `lib/owner_page.js` readyCard, `lib/owner_route.js` |
| The demo's answers reach the client | Hagen saves the discovery answers on the Meet (`demo_done`, for a booked Meet). The pay link carries only the business (`hubricon_business`). When that Checkout Session sets the client up, the newest `demo_done` from the last 30 days for the same business (by `paySlug`) is written for the client as a `demo_carried` funnel event, once; the owner app reads it. No setup row is written before a file (it would put the client in the agent's hourly pass with nothing to read, reported broken every hour), and no migration (funnel_events takes any kind) | `lib/discovery_carry.js`, `lib/provision.js`, `lib/agent_store.js` discovery |
| The first morning names the lists ready | One push the first morning after Today opens (7:00 to 11:59 where the owner is) names the lists ready in Build; by email when no device takes pushes, once the owner has signed in. Until 2026-12-20 it led with an account that had stopped buying an item, from Hubris's own moves, which are gone | `lib/owner.js`, `lib/owner_mornings.js` firstMorning |
| The Monday push | Each Monday morning, one push with what the owner's kept lists show on their latest files; none when no list is kept or none shows anybody | `lib/owner_mornings.js` mondayLists, `scripts/hubris-catchup.mjs` |
| The weekly report | The owner picks lists and a morning; that morning Today shows it, one push says it is ready (in place of Monday's when it is a Monday), and it opens as a page to print and a spreadsheet (`docs/build/OUT.md`) | `lib/weekly_report.js`, `lib/report_page.js`, `lib/owner_mornings.js` weeklyReport |
| What Hubris watches | Once each morning, every kept list due that day is set beside what it held at its last look. Who came onto it goes out as one push that names them; nobody new, no push, and none beside Monday's. Today marks each new name for a week, puts it first, and says who is no longer on the list; a file that lands later in the day marks its new names at once. On a Monday, Monday's own push names them. An item is known by its code and a business by its key, so a changed spelling is not somebody new. A query list that reaches the 200 rows a query hands back is not watched. The first look only learns the list. The memory is one `lists_watched` line in the client's log, written only when something moved, so there is no migration. One name is one entry: a second late invoice from an account already on the list is not told as new. `lib/ontology_alerts.js` does the same for a built tool's check, and joins this pass once tools are kept per business (ARGO.md, step two) | `lib/own_watch.js`, `lib/owner_mornings.js` newOnLists |
| The inbox | Everything that waits for the owner's yes is one card on Today: a list their own AI built or asks to take out, each opening on its own screen (`docs/build/TOGETHER.md`); a change to the map it proposed, with Keep it and No; a draft it kept, whole, with Copy it, I sent it and Drop it; and two names that may be one thing, three at a time, with The same and Not the same. Until 2026-12-21 a draft was on no screen, and the names were only on Your business. Hubricon sends none of it: the owner copies a draft and sends it from their own email, and "I sent it" is their word, kept in the log. A manager's card holds the names and the lists only: what the owner's AI drafted or proposed is the owner's alone (`docs/build/ACCESS.md`). A list built from their own words and not kept yet changes nothing, so it is named in one line at the card's foot, each opening the list, and not counted (2026-12-22). Hubris's own suggested lists stay out of the card, as Hagen asked ("Only what owners name or keep") | `lib/owner_needs.js`, `lib/owner_needs_card.js`, `lib/owner_route.js` (`draft`, `join`) |
| No AI needed anywhere in this path | The "Try next" (paste into your AI) is gone; connecting an AI is one line in Build leading to Settings, and Settings says "If you use one". /offer's What you get ("Your lists, ready the first morning"; "Ask your AI, if you use one"), /how-it-works (its steps, and "Do I need an AI app?", which said "yes" and named the Ask box that went on 2026-12-12, now "No"), the demo's fifth piece and the card-saved page say the same | `scripts/pages-v2.mjs`, `lib/demo.js`, `lib/paid.js`, `lib/demo_script.js`, `lib/demo_page.js` |

What a proposal is not: a call. Keeping one sends nothing, like every list (OWN.md), and counts toward nothing.
Where no demo answers were carried (a card saved on /start, a Meet nobody saved answers for, a pay link whose business
was typed differently from the booked Meet's), the lists come from the owner's top items.

## The hindsight test (2026-12-13)

Accepted from `hormozi-offer-architect` and `feynman-red-team`, 2026-12-13: cut the owner's own invoice file back N days
(90 by default), let the same rules name who was slipping or quiet that day, then show what the file says happened
after: who stopped, who came back, who kept ordering. It shows how the rules read lapsing on the owner's own history. It
is hindsight: it measures no win-back, and no dollar is credited or promised, and it says so in those words.

Built (branch `fde/hindsight`):

| Piece | Where |
|---|---|
| `as_of` on `readings`: "YYYY-MM-DD" or "N days ago" from the invoices' last day; every reading worked out from the files as they stood that day | `lib/mcp/readings.js`; `lib/model.js` `cutAt` (no line, bill, statement line or purchase order after the day; a paid or received date after it reads as not yet; a stock count after it left out), `asOfFrom`; `tablesOf` applies the cut whenever asked for a day before the last |
| `readings` `which: ["hindsight"]`: the summary first, then at most 10 named accounts (usual gap, days quiet that day, what happened after, the lines it rests on) and how many more, the steady accounts that stopped, the item line, the limit said in plain words | `lib/hindsight.js` (`hindsight`, `summaryOf`, `kindsSaid`, `afterSaid`, `itemsSaid`); 1,115 characters on Henderson, about 280 tokens [inference: characters / 4] |
| Who counts: a regular has the rules' own minimum before the day (3 orders that are not credits); named is a regular the rules call slipping or lapsed that day; steady is every other regular; stopped is no order after the day, to the file's last day. A Hubricon note that went out after the day and before the comeback is shown beside it, so a comeback after a note is never said to have come with none; a draft waiting for a yes is not a note | `lib/hindsight.js` |
| The demo: "Show hindsight on the sample file" in the presenter puts it on the shared window, in the workspace of the screen it was opened from, on a tab of its own; the next arrow key takes it off. The 10 screens are unchanged, and it is the one place the demo shows a sample | `lib/demo_page.js` `hindsightStage`, `assets/demo-app.js`, `scripts/demo-view.mjs` (`demoHindsight`, once per trade's sample) |

The labels. The connector says "Hindsight on your own file"; the demo says "Hindsight on the sample file · An invented
example", because a booked prospect's own file reaches the demo as totals and finds, never rows, so the demo's
hindsight is always the sample's. The words "not a result" asked for in the brief are not used: docs/history/HUBRICON.md's rule of
2026-11-29 ("each thing says what it is, never what it isn't") bans them from every client surface, and
`scripts/lib/says-what-it-is.mjs` fails "Not a client · Not a result" by name. The limit is said as what the view rests
on instead: "Hindsight reads who ordered again after the day, from the invoices alone. It measures no win-back, and no
dollar is credited or promised." No dollar figure appears in it at all.

On the store study's own data (Modeled from public data · Not a client · Not a result: Online Retail II, a UK online
retailer's 2009 to 2011 order lines, UCI, CC BY 4.0; `scripts/hindsight-store-study.mjs`, run on the cached CSV, which
is never committed). The rows are read as the engine reads them (cancellations, returns and lines that are not products
left out, one order a customer a day), and the JavaScript rules run unchanged:

| Cut, and the days after it | Regulars | Named | Of them, no order by Dec 9, 2011 | Steady | Of them, no order |
|---|---|---|---|---|---|
| The engine (BG/NBD, `data/store-study.json`): Jun 7, 2011, 185 days | 2,444 | 498 | 274 (55%) | 1,946 | 386 (20%) |
| The JavaScript rules: Jun 7, 2011, 185 days | 2,444 | 682 (467 lapsed, 215 slipping) | 266 (39%): lapsed 251 of 467 (54%), slipping 15 of 215 (7%) | 1,762 | 394 (22%) |
| The JavaScript rules: Sep 10, 2011, 90 days (the default) | 2,698 | 835 (566 lapsed, 269 slipping) | 398 (48%): lapsed 355 of 566 (63%), slipping 43 of 269 (16%) | 1,863 | 648 (35%) |

[measured, on public data] The regulars match the engine's count exactly at its cut, so the two name from the same
pool. The lapsed rule alone reads lapsing about as the engine's named list does (54% against 55%, steady 22% against
20%). The slipping rule does not on this store: the accounts it named came back more often than the steady ones (7%
stopped against 22%), so together the rules separate less sharply than the engine (39% against 22%, where the engine
has 55% against 20%). [inference] On a wholesale-and-retail store, "late on its rhythm" or "ordering less" marks a
customer still buying irregularly, not one leaving; on a distributor's standing accounts it may read differently, which
is what the hindsight on the owner's own file shows them. That is why the answer gives each kind's share apart when the
rules named both. Whether the slipping rule should change is a model question for Hagen, not changed here.

A large file is slow: 800,000 lines took 16 to 29 seconds [measured, one Mac], because the item-stopped pass in
`lib/attack.js` walks every line once per account. A distributor's file (Henderson's 7,195 lines,
40 accounts) takes about 30 ms.

## Signing in through the company (2026-12-18)

Decided by Hagen, 2026-12-18 ("Sign-in now, connections next"): each company gets its own Hubris, reached with the work account it already has. The plan, with the shape and the screens, is the Claude Doc "Hubris: what the system looks like".

| Piece | State | Where |
|---|---|---|
| Hubricon's own sign-in (2026-12-19, replacing Google, Microsoft and the emailed link): a passkey opens the app, an emailed code lets a new device make one, sessions of 12 hours at most. See `docs/build/SIGN_IN.md` | Built; Hagen applies the migration and sets `SIGN_IN_SECRET` (HAGEN.md) | `lib/sign_in_server.js`, `assets/sign-in.js`, `app.html` |
| The company workspace made from the email domain; Today cut by role | Next | |
| People and roles (owner, manager, sales, office, warehouse), costs and prices held back, a log of who saw what, and staff's own Today and lists (`docs/build/ACCESS.md`) | Built | `lib/access.js`, `lib/people.js`, `lib/access_lists.js`, `lib/staff_today.js` |
| Read-only connections, never the bank; the site's promise and the terms change the day the first ships | Built, not switched on: QuickBooks Online, a storage folder, Postgres | `docs/build/LIVE.md` |
| The shape: the H mark in five states (quiet, reading, waiting on you, acting, measured) in the top bar and on pushes | Four states built in the top bar (below); measured and the pushes next | `lib/hubris_state.js`, `lib/owner_page.js` topBar |

## What the signed-in screen shows (2026-12-18)

Hagen, 2026-12-18: "skip auth and move onto building what they see on the other side." Built from the Today drawing in
the plan ("Hubris: what the system looks like"), now Today and Built (Hagen, 2026-12-19) and Your business.

| Piece | What it does | Where |
|---|---|---|
| The top bar | No rail. On the left Hubris's mark in its ring, the company's own Hubris by name ("Henderson Supply · Hubris") and its state in words; the tabs beside it (along the bottom on a phone); a search box across the whole business on every screen ("/" goes to it; on a phone a button opens it over the bar), which opens the results on Your business; the person's name and initial on the right | `lib/owner_page.js` topBar, `assets/owner.css` |
| On a narrow screen | The signed-in software is for a desktop (Hagen, 2026-12-22), and no journey runs it on a phone. The layout that folds is still there: under 760px every row of a list, of the map's tables and of a document stacks, each value under its column's name, so no figure is hidden. A chosen row opens above its list with the way back, filters fold to one line, search is a button in the bar, buttons and boxes are 44px and boxes 16px type. At every width: a line under the bar while a screen is on its way, a late answer never replaces the screen opened since, and going back lands where the list was left. The parts said for every width are held by `npm run verify -- app/list-whole app/map-figures app/job-and-quote app/slow-line` | `assets/owner.css`, `assets/owner-app.js` waiting, leftAt |
| Hubris's state | Reading (a file is read: the ring draws round), waiting (a file must be sent again, or lists are due or ready), quiet. Said in words beside the mark, so nothing is told by colour, and still for anyone who asked for less motion | `lib/hubris_state.js` |
| Three tabs: Today, Build, Your business (the map, in the bar since 2026-12-22; before, only a card in Build opened it) | Hagen, 2026-12-19, "Yes." on a call to "Today, for what's happening, and Built, for what Hubris has made for the business". Built takes the place of Yours and the Record: the owner's gaps, each list they keep with the day it was kept and whose words it came from, the lists ready for them, the one line on their own AI, and, once a call is sealed, what it brought in (its line, the proof to download, check it yourself, every call open on its certificate). An old #yours or #record link opens Built | `lib/owner.js` ROOMS, `lib/owner_page.js` builtRoom |
| The company menu | Behind the person's initial: Settings (every way to connect their business, their files among them, then their AI and plan; QuickBooks, storage and a database show once switched on: `docs/build/LIVE.md`), then Sign out, which ends the session on our side, clears its cookie and forgets any sitting on this device. People and connections join it as they are built; nothing in it leads nowhere | `lib/owner.js` MENU, `lib/owner_page.js` companyMenu, `assets/owner-app.js` |

Since 2026-12-19 the signed-in screens are drawn as a workspace (Hagen: "build that software side, make it look like
Palantir's"; BRAND.md v10): the bar is dark slate with the tabs in it, the ground light grey, each part a white panel on
a hairline, and Today's customers a table (`lib/owner_page.js` customersTable) in place of the drawn tree, which stays
on a customer's own page. The same tabs, the same parts, the same words.

Since Hagen's card of 2026-12-19 ("Only what owners name or keep") Hubris makes no move of its own: no win-back note,
reorder reminder or price change is sealed, queued or sent, and on 2026-12-20 the code that made them was taken out
(the house rules, the stop window, Coming up, the share button and the notes to buyers with it). What it finds in the files is
offered in Build as a list to keep (`lib/own_propose.js` `FOUND`: prices behind cost, suppliers that went up, slow
payers, accounts gone quiet), after what the owner said and before their own items. So the screen changed with it:

| Piece | Now |
|---|---|
| Today, worked where it stands (2026-12-23) | Folders on the left, rows in the middle, the open one on the right with its picture, its work and its choice (`docs/build/HANDS.md`). Open holds the gaps on their map (`docs/build/GAPS.md`); each list and each piece of software they turned on is a folder; what to order, what waits for a yes, who has what and the reports stand under "This week". The customers table moved to Your business (`lib/customers_table.js`) |
| Today's sentence, said when nothing is open (2026-12-23) | What looks wrong or is stuck, counted, with its dollars, and then a list due today (2026-12-22); with nothing wrong, a list the owner keeps with names on it today, else a list built from what they said, else the lists ready from their invoices, else this week's orders when there are any to make, else "Nothing needs you right now." (`lib/owner.js` `todayLine`, `ordersLine`). No account is named late on its usual order on its own; one with money unpaid past its usual time to pay is named. There is no month's line: nothing is counted toward the fee (2026-12-21). |
| Hubris's state | The same, said short: "2 of your lists have names today.", "Lists are ready in Build." |
| Built (was Yours and the Record) | What was built for the owner: each kept list, the day it was kept, whose words it came from (the call, a day in the app, or found in their files and kept), and what it brings. At its foot, what it brought in: what each kept list of costs or prices showed and what each of its months counted, and the calls made before the change. |
| The first morning | Names the lists ready in Build. |
| Customers | "Came back" for an account that stopped and came back; the Calls column only where a call was made. |

The ordering page, the buyers' bookings, standing orders and their emails were taken out of the code on 2026-12-19
(Hagen: "After 275 and 276 merge"), and Hubris's own moves on 2026-12-20 (Hagen, on a card: "Rewrite the demo, then
remove moves"). The Meet demo's sample screens are drawn from kept lists.

## Your gaps: the owner says one any day (2026-12-19)

Hagen, 2026-12-19, on what the product is: the owner tells us their gaps and Hubricon builds into their business, with
nothing ready-made. Round three of the proving ground (`docs/build/PROVING.md`) found the product read three answers
typed on the call and nothing after it. So the Build tab opens with the box they say one in. Where the words make a list, or a bigger ask with a plan, its own screen opens (`docs/build/BUILD.md`).

| Piece | What it does | Where |
|---|---|---|
| The gaps | In Build's one table, with the lists. The call's three answers are marked "on the call", and each gap said in the app has its day. A gap a list was made from is that list's row, with the owner's words under the name, **Ready to turn on** until they do and **Running** after. One nothing is built from yet has a row of its own in their words, **Not built yet**, with what would move it. Only the owner turning it on makes a gap built: a list the owner has not looked at is never called running, because the ear can still take the words for another list than the one meant (PROVING.md) | `lib/owner_gaps.js` gapsView, `lib/built_table.js`, `assets/owner.css` |
| Tell Hubris | A box at the top of Built: the owner types a sentence (12 to 300 characters, at most 24 gaps [count]) and presses Tell Hubris. `POST /api/owner { gap: { do: "say", words } }`, signed in only, never in a Meet sitting, and only once invoices are in. The words are kept as said and shown back escaped. The same ear that reads the call's answers reads them; where it is sure and the owner's files make a list, it is ready to turn on, outside the limit of three proposals; where it is not sure, the closest choices are offered to pick from. The answer carries `open`, the address of what was built or of the plan, and the browser goes there; with neither, it says the gap is kept and cannot be built from the owner's files today. No screen says anyone is working on it | `lib/owner_route.js`, `lib/own_propose.js` proposeForGaps, `assets/owner-app.js` |
| Turn it on | A list made from a gap is turned on as every list is (`own: { do: "keep", key }`), with a key `g:<the gap's id>`. The server works the list out again from the stored words and the owner's files, so nothing in the request carries words or conditions | `lib/owner_route.js` |
| Set it up first | Where a gap asks which of a thing the map has none of yet ("which machines need a service"), it says so and links to the screen where the owner sets that kind up, its name filled in. So does a gap whose list the ear is unsure of ("which machines are down? I walk the floor" alone reads as stock running low). A thing their invoices already sell is never offered. Once it is on the map and filled, the same gap is read again | `lib/owner_gaps.js` (`missing`), `lib/own_kind_lists.js` notOnMap, `lib/own_kind.js` |
| Take it out | `POST { gap: { do: "drop", id } }` removes a gap said in the app. The call's answers cannot be taken out here | `lib/owner_route.js`, `lib/owner_gaps.js` dropGap |
| Where it is kept | In the client's setup, as `setup.gaps`: `hubris_inputs.kind` takes no new kind without a migration. Setup is read and written whole in one request, so two saves in the same instant could lose one. A row of its own is the fix and needs a migration, which is Hagen's yes | `lib/owner_route.js` |
| What Hagen reads | Each gap said goes in the log (`gap_said`, with the words and the list made from it or none; `gap_dropped`). `npm run part-asks` prints them newest first with each business's name | `scripts/part-asks.mjs` |

Nothing here sends. A list kept from a gap is kept as any list is, and counts toward nothing.

**The ear (2026-12-21).** What a sentence asks for is learned, not matched: `lib/ear.js` weighs its words, its pairs of
words and what the word rules heard against about 2,200 invented sentences in `data/ear.json`, each under what it [measured] [count]
means or under none. It uses no AI service and no customer's words, and gives the same answer every time. Then three
things of the owner's own settle what the words leave open (`lib/own_propose.js`): an item, a customer or a supplier
they name, and a material they buy and never sell. The numbers they say are put in the list and in its name (`lib/figures_said.js`), on the side of the line they said:
"in under ten days" is never shown as "over ten days", and where no part draws that side no list is offered.
What comes out is one of the recipe book's lists, a reading, a measure or a query. On 72 sentences it was never taught [measured] [count]
it makes the list meant for 45, where the rules alone made it for 2 (`docs/build/PROVING.md`, "The ear"). [measured: on invented sentences] [count]
Teach it by adding a sentence where one is misheard, then run `node scripts/trial/ear.mjs` and `node scripts/trial/said_bench.mjs`.

**The nearest, never a verdict (2026-12-23).** What they type is kept, and up to three lists or boards near it are shown by what each
shows, with a button to open one and their own Claude beside them. A list opens by itself only where it is all of what they said. No sentence of ours says what theirs meant (`lib/nearest.js`, `docs/build/BUILD.md`). To know something
from files they already send is a list. To keep track of something, plan it or run it is a piece of software, and so is a thing named with
the steps it moves through (`lib/takes.js` namesSteps): that only decides which is shown first. A plain question gets the search box's
answer. Where nothing is near it says so, and their own AI can build it. The app and the
owner's own AI go through the same choice, and a test holds them to one answer. In a sentence that asks for
two or three things, a list near any of them can be shown.

**What only one business has (2026-12-22).** No lesson can teach the ear a press or a bee yard, because each business names
its own kinds and what is kept on them (`setup.kinds`). `lib/own_kind_lists.js` reads those sentences against that one
business's map: which kind is asked for, then a state, a yes or no, a customer, a day, a number, something missing, or the
most or least of something, each matched to a property by its name, its unit and what it means. The list is a tool of
that kind, checked and kept like any other. A sentence that names the kind and asks for a cost, a cause or a thing done
gets no list, and no list of customers in its place. Where any word that asks is left out of the list it is not sure: the
list's own line names the word, and the AI builder is asked once it is on. Days are counted from today where the
business is (`lib/local_time.js` `withDay`), because a permit runs out on the calendar and not on the last invoice day.
A condition on a thing one link away is read there: trucks asked for by their driver's license are the trucks, by
the day kept on each one's driver, and where nothing kept on the driver answers, no list is made from the truck's own days.
On 80 sentences it had never seen it made the right list for 57 (`docs/build/PROVING.md`, "Their own kinds"). [measured: on invented sentences] [count]
Asked in a roundabout way, a story and then the ask, it made 1 of 70: those are the AI builder's to read. [measured: on invented sentences] [count]

**Built, opened (2026-12-21).** Every list, kept or only ready, opens from Today and Built as a screen of its own at
`#business?tool=<its name>`: its figures and charts, every row, filters, and the chosen row's details with what can be
done about it (`lib/owner_tool.js`, drawn by `lib/tool_page.js`). A list that is only ready has "Turn it on" on it, so the owner
sees what they are turning on. What it stands on, and one of its rows followed back to their files, is the screen before it, `#business?build=<its name>` (`docs/build/BUILD.md`). On a kept list each row can be given to someone, marked waiting or done, dated and noted, and
it closes by itself when a new file settles it (`docs/build/WORK.md`). A rule the owner sets does it for them each time something new matches
(`docs/build/RULE_BOOK.md`).
What each month came to is a page of its own (`docs/build/MONTH.md`).

**Built by the owner (2026-12-22; `docs/build/SHAPE.md`).** Hagen: "for us to be able to have them build their dream outcome solutions, and
that will make the grand slam." An owner builds a tool, or changes any they keep, on a screen of their own with no AI and
no engineer (`lib/shape.js`, `assets/shape.js`; "Build a tool" on Built, on the map and on every kind's page; "Change it"
on every list). They choose what it is about, their own kinds included, which ones are in it, its columns and their
order, columns worked out for them (from two numbers, from days, a place in line, or from what a thing is linked to),
charts, totals, a grid, filters, and the day it shows on Today, or only when they open it (`every: 0`). Each change is
drawn on their own files within a moment and nothing is kept until they say so.

- What is kept is a spec `checkTool` accepts, the same as Hubris builds. Every recipe opens in the boxes and comes back
  unchanged (`lib/shape.test.mjs`). A part the boxes have no words for is shown as a sentence and kept as it was.
- A change keeps the version before it ("Put back the earlier version"), is refused when the list was changed since it was
  opened, and is saved with a compare and swap. A recipe changed only in its name, question or days stays that recipe.
- A list that is one measure or reading has only its name, question, days and line to change.
- The owner and a manager who sees costs and prices may build; nobody else, and nobody before signing in.
- Conditions are all met; beside them, one group of which any one is enough (`any` in the spec).
- A worked-out column may go through two links (a supplier: the order lines of the items it supplies). A thing two ways
  lead to counts once.
- A new tool can start from a recipe in the book, a list that is only ready, or a copy of one they keep. Untouched, it stays
  the recipe it was; what it started from never changes.
- Several of them go on one screen, a page, given to a person or left open on the shop wall (`docs/build/PAGES.md`).
- Not yet: starting from a recipe that asks for one item first (the item's own list, once ready, can be started from).

**Two parts added for gaps that had none (2026-12-19),** built once for every owner, as the one rule asks
(`lib/own.js`). Each is a part a list is made of, reached through `try_list` and `keep_list` like the others:

- `reading: "supplier_rises"`: each item a supplier put up lately and kept there, from the owner's supplier bills, with
  the cost before and after and an estimate of what it adds in a year. The line is the one `lib/defense.js` already
  draws for a price that crept.
- `measure: "item_fit_pct"` with an `item`: accounts with none of that item on any invoice, whose own
  repeat buying is mostly what the item's buyers buy and other accounts mostly do not. No trade is stored for an
  account; the item's buyers stand in for it.

A supplier's rises said in the owner's words now become the recipe of that name, which shows every item whose cost rose.
An item named with words that ask who never bought it makes the second; words that say an account once bought it ("any
more", "stopped", "lately") make the watch on who stopped. How each did against what is true on the invented companies
is in `docs/build/PROVING.md`.

**Nothing built is counted toward a month (2026-12-21).** The rule that read a kept list's month off the owner's files
(`lib/own_proof.js`), the result each thing built named for the count (`lib/results.js`), the calls the agent sealed for
them, the month's line on Today and the Record went with the plan's proof step: one monthly fee, and Hubris builds what
the owner names or keeps (`docs/history/DECISIONS.md`, 2026-12-21).

## The first hour: one path from sign-in to the first thing built (2026-12-21)

Hagen: "make it easy for client onboarding and the foundation of their business" (project message, 2026-12-21). Setup was one
file and a door: the owner reached Today without having seen what was read, said a gap or kept a list. It became four steps, and
on 2026-12-22 three, when Hagen saw his own test company's sales added up on the second one: "all this is stuff that they
already would have in their QuickBooks anyway. So we're just regurgitating information that's not helping them." They
are shown along the top, and each is finished by something that happened (`lib/onboarding.js` `pathOf`, drawn by
`lib/onboarding_page.js`):

| Step | What the owner does | Finished when |
|---|---|---|
| Your books | Connects what the business runs on, or sends their sales file | Its lines are in |
| What's missing | Reads what their books don't tell them (`lib/unseen.js`), each named in one line with what to do now, Build, and a picture drawn from their own orders and bills (`lib/unseen_pic.js`: two short bars: their usual wait and this one, or a price and a cost). Once built, its first row keeps its picture. Under it, says what they still do outside their books, in their own words. A gap said on the sales call already counts | One is built, or a list is ready from their words |
| Built for you | Looks at the list, with today's names, and turns it on or says it another way. The next ones are offered under it | They turn one on |

- **What may be on that screen.** Only what no list of papers can show: something that did not happen (an item missing
  from an order that came, an order that never came), two papers nothing puts side by side (a supplier's bill and a
  customer's price), or a paper against months of its own past. What is overdue, what was sold and who buys the most are
  in every accounting program, so they are never on it. Where nothing qualifies, the question leads and nothing is made up.
- **Build builds what was shown.** Each is one of the lists of `lib/own.js`, worked out again on the server from the owner's own
  files, so the names on the kept list are the names on the screen.
- What was read is one line at the foot, and opens to the figures and the map for whoever wants to check it. No yes is asked for.
- The step is worked out from their files on every view, so a closed browser opens on the same one.
- A gap the files can't answer is kept in their words and says so. What Hubris found in their files is offered beside
  the box, so nobody is stuck. A list that needs another file names the file.
- A file that is not a sales file is named for what it is, with the one report to run instead (`lib/file_kind.js`): a
  summary, a P&L, a customer or item list, a PDF, a Numbers file, an old or locked workbook. A report of purchases is
  kept as supplier bills, and lines typed as estimates or payments are left out of sales and said.
- What could be read wrongly in silence is checked (`lib/importer.js`): the lines against the report's own total, an
  invoice's total repeated on each line, a customer's sub-customers, and dates that read either way, which the owner is
  asked about once. What was read opens to what they sold, a year at a time, for them to set against what they know.
- Several files chosen together are all read and kept first. Those with a question wait until the last is in, then are asked about one by
  one, with how many wait and which. Leaving at a question loses none of the others. Words that ask for nothing ("no idea") are met with the lists
  made from their files, and the box is never the only way on.
- "Open Today now" is there from the first file on. Nobody has to finish.
- In a setup sitting (`lib/sitting.js`) the owner sends files and looks. Saying a gap, a join, Build and Turn it on wait
  for their own sign-in, one button away, and they come back to the same step.
- A manager the owner added (`docs/build/ACCESS.md`) sends files, answers joins, says gaps and keeps lists on the same path.
  Opening Today stays the owner's: the server refuses it, and the page says whose it is.
- The map is the ontology, and the lists come from their words and files. The four looks in `lib/unseen.js` are the same for every
  owner and are a way in, never the offer: what is on them is only ever this owner's own, and the box under them, for what only this
  business does, is what the company sells (`docs/foundation/COMPANY.md`, no ready-made templates).

To walk it: `node scripts/trial/serve.mjs --new` starts an invented company that has sent nothing, with its exports at
`/files/invoices.csv`, `/files/bills.csv` and `/files/statement.csv`. Reading paper and PDFs joins at
the first step, in `readAnyFile`, and needs no change to the path.

## The introduction: getting used to it (2026-12-22)

Once Today is open, four short jobs on their own business teach the app, with no tour and nobody there. What it is, why,
and what was looked at first: `docs/build/INTRO.md`.

## The ontology (2026-12-19)

Hagen, 2026-12-19: a Palantir-style ontology under everything Hubris builds, "a very important layer". The data model
above becomes the things of a map with the links between them and the actions on each, plus four kinds the owner
fills by entering them (agreed price, quote, job, material). Built: `lib/ontology.js` (things, links, actions, a
business's map, actions checked and applied). Next: building blocks and the tool spec, the owner's words, and what the
owner sees. All of it is in `docs/build/ONTOLOGY.md`.

## What Hubris remembers (2026-12-21)

What the owner has told Hubris and the documents they gave it, found again by asking and quoted with where each came
from: `lib/memory.js`, all of it in `docs/build/MEMORY.md`.

## Hubris builds on Hagen's key, inside $50 a business a month (2026-12-19)

Hagen, 2026-12-19, on a voice call: Hubris's builder runs on his own hosted API key (open-sourced later, at a few
hundred clients), with "the limit to $50" a business a month, cost he can see, and built work that looks like the rest
of the software. Off until `HUBRIS_BUILDER=on` and `ANTHROPIC_API_KEY` are both set in Vercel (`docs/build/HAGEN.md`).

| Piece | What it does | Where |
|---|---|---|
| When it runs | Only for a gap said in Yours that the ear makes no list from, or is less sure of than `SURE`. The ear goes first and costs nothing. Where the model says no part shows what was asked, the ear's guess is not offered either | `lib/owner_route.js` (gap say), `lib/ai_build.js` buildForGap |
| What it builds | One list from the connector's own parts (`lib/mcp/server.js` TRY_SCHEMA): a recipe with its inputs, a measure, a query, a reading, or a tool composed from the owner's map. It writes no code, page or style: readOwn checks the list, ownResult works it out, and the app's own panels draw it, so a built list looks like every other. A list readOwn refuses gets one more try with readOwn's words, then the gap stays Heard | `lib/ai_build.js` buildGap, `lib/own_propose.js` proposeForGaps (`g.spec`) |
| What the model is sent | The fixed parts (the same bytes every time, cached by the API), then the owner's sentence, the files' last day, which files are in and up to 40 item names, and the kinds of thing the business set up for itself (names, what is kept on each, units and choices). No account name, no amount and nothing entered under those kinds | `lib/ai_build.js` buildPrompt |
| Where a build is kept | On the gap, `setup.gaps[].spec`, beside its words: checked again on every view and when it is turned on, never built twice. The request never carries it | `lib/owner_route.js` |
| The count | Every reply's tokens, as the API reports them, written to `usage_events` against the business (component `builder`), the same rows the engine's meter writes | `lib/ai_budget.js` recordUsage |
| The limit | $50 a business per calendar month in Chicago, counting every Anthropic event of that business (the builder's and the engine's). A build starts only if its worst case (every turn at the token cap, input counted at a token for each 3 characters) still fits, so the month is never passed. A spend that cannot be read builds nothing. At the limit the owner reads "I can't build more for you this month; say it again after the 1st." | `data/ai.json`, `lib/ai_budget.js` |
| What Hagen sees | The private page (`/admin`), Money: "AI THIS MONTH", each client's spend of $50, builds made, and "near the limit" from $40. Each build is also in the log (`gap_said`, `detail.ai`: state, cost, the month so far) | `lib/admin_rooms.js` moneyView, `lib/admin_page.js` moneyRoom |
| The cost | Model `claude-opus-5-6` at low effort, 4,000 tokens out at most, two tries at most. One build at its worst is about $0.25; a usual one, with the fixed part cached, a few cents [inference: from the prompt's size and the list prices in `data/ai.json`; no build has run on a real key]. A business can hold 24 gaps, so the builder alone cannot near $50 | `data/ai.json` |

Two builds started in the same instant for one business could each see room the other then uses: the overrun is at
most one build's worst case. The engine makes no Anthropic call of its own.

The same key, setting, limit and count cover the paper reader (component `paper`, `docs/build/PAPER.md`), so what one
spends leaves less for the other.

## For Hagen to decide

- Decided 2026-12-07 (Hagen asked for every screen to be named from the owner's side): the screens are now Today,
  Activity, Scorecard, Bookings and Settings, and "Connect your LLM" is "Ask from ChatGPT or Claude" (SPEC section 0.8).
  Replaced 2026-12-12 ("clutter-free ... 3 max"): three rooms, Today, Yours and Settings, and no Ask bar in the app; the
  owner's own AI is the only place to ask (SPEC section 10, "three tabs"). From 2026-12-18 the three tabs were Today,
  Yours and the Record; since 2026-12-19 two, Today and Built, with Settings behind the person's initial ("What the
  signed-in screen shows").
- Whether the owner's AI may put proposals in the owner's "Needs your yes" line. The red team advises against: a yes
  there sends a note in the owner's name, so a misled AI or a leaked key would be one tap from a buyer. Its cheapest
  test: ask owners on the next ten Meets whether they use ChatGPT or Claude for the business; if fewer than two say
  yes, the AI path waits [inference: the red team's threshold].
- The strategist's first market: food-service distributors selling to restaurants in Dallas-Fort Worth, the size the
  plan already targets, counted on the list engine before committing.

## Next action

Build the kept list with the red team's fixes above, and with it the private page's list of what owners asked that Hubris
could not answer.
