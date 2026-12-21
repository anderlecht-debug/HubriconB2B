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
client. Objects: account, buyer, item, dated price, order, invoice, payment, delivery, supplier bill, move. Parts the
owner can keep: a list, a follow-up on a list, a note, a house rule. Hubris is the Delta (one owner, many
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
  and keeps its history.
- **The owner's own AI** (ChatGPT, Claude) reads through the connector and can hand over a list as a link the owner
  opens and keeps. Only the owner's tap in the signed-in app keeps anything. The AI never seals, sends, charges or
  keeps; the one thing it stores is a proposal for Hagen (`propose_move`). (Changed 2026-12-12: the connector is now
  nine building blocks, and four of them keep something inside Hubricon; see "The connector's building blocks" below.)
- **On the Meet,** the owner sees their own workspace built from a sample of their trade. In the first week Hubris
  offers to keep what the owner told Hagen they track by hand.
- **They say a gap any day,** in their own words, in the Built tab, and see each one heard, ready or built ("Your
  gaps" below; built 2026-12-19).

## Corrections the red team made (and the words that replace them)

| Proposed | Why it can't ship | Use instead |
|---|---|---|
| `Nothing goes out until you tap Send.` | A list has no Send; elsewhere a "Coming up" move goes out after its stop window with no tap | `This list sends nothing.` |
| `It refreshes each morning from your invoice file.` | No file arrives each morning; files come when the owner sends them | `Checked again on every file you send and every order on your ordering page.` |
| `I've written it down for Hagen.` | The Forest shows "asked a question" without the words or whether it was answered | `I can't answer that from your files yet.` until the Forest lists unanswered asks with their words |
| `typed by nobody`, `he typed none of it` | Someone typed every invoice | `Built from the invoices you already have.` |
| A line asking for a delivery log (hormozi-offer-architect's draft, 2026) | No delivery-log reader exists | Name only the files Hubris reads |
| The owner's AI "writes nothing" | `propose_move` stores a proposal for Hagen | "stores only a proposal for Hagen" |
| Fresho's price given as one figure | Fresho's pricing page lists two plans, OrderPilot from $200 and Operations from $499 a month [sourced: fresho.com/us/pricing, read by the red team 2026-12-07] | Cite the page and give both |
| Palantir's 14 days read as time to a working system with engineers on site | The S-1 measures time "to start working with their data" (Palantir S-1, 2020) [sourced: Palantir S-1, 2020]; "on site" is Qureshi's | Quote the S-1 exactly |
| `Ten times better` on setup effort | Unmeasured [inference]: a file pasted into ChatGPT also takes minutes | Time the first client from yes to first move |

A list the owner keeps is not a call, so it proves nothing toward the first month's fee by itself. The red team's
finding: the terms (`terms.html`, "What counts toward the first" fee) promise that hours saved on order entry
count, and `golive.py` `month_one_proof` counts only graded calls and directives; `lib/defense.js` `hoursSaved` has no
caller outside its tests. That gap comes before the kept list.

## The order it is built in

In this order:

| Piece | State |
|---|---|
| Ask knows the owner's items (who buys, who stopped, who buys less; asks which when two items share a word; never the late list for a named item) | Built (this pull request) |
| Hours saved on the ordering page counted toward the first month's fee, as the terms and the plan's section on infrastructure savings promise | Built (the second pull request). Superseded 2026-12-12: ordering is out (Hagen), and hours saved count toward no month (terms; SPEC 7.2; `golive.py`) |
| Kept lists: "Keep this on Home", YOUR LISTS on Home, the owner's AI's read-only preview and keep link | After hours saved, with the fixes below. Built 2026-12-13 without an AI: three lists proposed in Built and kept with a tap ("Ready on day one" below) |
| A follow-up on a list: a note drafted when an account enters it, waiting for a yes, sealed and graded where its kind has a worth | After kept lists |
| The Forest lists what owners asked that Hubris couldn't answer, with their words and a count | With kept lists |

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
in the signed-in app. The connector is now twelve building blocks on one data model built from the owner's own files
(`lib/model.js`: accounts, items, prices, orders, invoice_lines, payments, bills, stock, purchase_orders), the one
rule above made into code, and since 2026-12-20 three more on the owner's map (`lib/ontology.js`; `docs/build/SYSTEMS.md`, Hermes). Connector version 2.0.0 (`lib/mcp/server.js`).

| Block | Reads or writes | What it is for |
|---|---|---|
| `describe` | Reads | The owner's tables in a line each (rows, days covered, fields by type), which files are missing, the lists kept; with `table`, one table's fields in full, each with its unit and meaning |
| `query` | Reads | A JSON query (never SQL) on one table: where, group_by (a date by week or month too), count, sum, avg, median, min, max, sort, fields; 10 rows unless `limit` asks for up to 200; each row cites its file lines; checked by `lib/mcp/schema.js` and `lib/model.js` checkQuery |
| `map` | Reads | The owner's map: each kind of thing with its count, properties, links and actions, and the interfaces (party, line, deal) |
| `objects` | Reads | Things of a kind or interface: by key (one in full, with its links, the file lines it rests on and its page in the app), by name, filtered, walked along links, sorted; at most 50 |
| `act` | Reads | An action checked against the map as the app checks it; ready or what to fix, and the app page where the owner takes it. Writes nothing |
| `readings` | Reads | The shared readings, picked with `which`: slipping, lapsed, stale_prices, slow_payers, stock, one account, hindsight; 10 rows each unless `limit` asks for up to 200; each worth labelled Estimate; `as_of` reads them as the files stood on a day (2026-12-13, "The hindsight test" below) |
| `my_proof` | Reads | Calls and grades, Hubris's calls on the accounts, and the seal check folded in |
| `try_list` | Reads | A list (a measure, a query or a reading, with a line and a day) worked out once, kept nowhere |
| `keep_list` | Writes, Hubricon only | Keeps a list on the owner's Today; caps: 12 lists, 10 rows shown, a kept query at most 6 conditions and 2 KB |
| `drop_list` | Writes, Hubricon only | Takes a list off Today |
| `draft` | Writes, Hubricon only | A note to an account, a price change or an order to a supplier, kept for the owner; every name checked against the owner's files; nothing leaves until the owner taps it in the app |
| `ask_for_a_part` | Writes, Hubricon only | The owner's words for something no block does yet, kept for Hagen (`npm run part-asks` reads them) |

What was removed from the connector, with its code and tests (git keeps them): the statement and trades tools
(`money_moves`, `every_check`, `check_a_deal`, `can_i_afford_this`, `money_on_the_table`, `what_my_changes_did`,
`this_week`, `my_reading`, `my_files`, `check_my_files`, `read_bank_statement`, `read_invoices`, `compare_months`,
`get_lines`, `size_a_raise`), `get_call` and `check_seal` (folded into `my_proof`), `slipping_accounts`,
`account_rhythm`, `stale_prices` and `stock` (folded into `readings`), `todays_orders` and every read of the ordering
page's orders, `make_my_own`, `my_own` and `drop_my_own` (now `try_list`, `keep_list` and `drop_list`), `propose_move`
(`scripts/mcp-proposals.mjs` still reads the proposals stored before), the seven prompts, the `hubricon://rules`
document, and the trades instructions. `lib/checks.js` and `lib/deal.js` went with them: nothing else used them.
tools/list went from about 41 KB to under 19 KB.

2026-12-13, lean answers (Hagen, 2026-12-12: "We need to save compute. Especially for clients."): each answer travels
once, as readable text that carries every row and figure (`lib/mcp/text.test.mjs`), plus structuredContent from protocol
2025-06-18; describe is short, with `table` for one table in full; query and readings show 10 rows unless asked for more;
tools/list is about 12 KB and the instructions keep only the rules. On the live test's seven calls the connector went
from about 14,900 tokens to 5,600, each counted once, and a modelled 8-turn session from about 87,600 to 36,100
[inference: characters / 4, `scripts/mcp-tokens.mjs`; docs/history/PROGRESS.md has the table].

The connect steps an owner sees (`lib/mcp/keys.js`, `lib/owner_mcp.js`): Claude (Customize → Connectors → + → Add custom
connector; the Free plan allows one custom connector), ChatGPT (chatgpt.com, Plugins → + → Add custom MCP server, on plans
that allow custom connectors; no developer mode), Gemini (Settings → Connected Apps → Add a custom app; a personal Google
account, in the US, 18 or over, in English) and any other assistant that takes a custom connector. No Cursor or Claude Code
lines for an owner.

Not built yet: the draft and ask stores need `supabase/migrations/20261212000002_connector_parts.sql` applied (written,
not applied; HAGEN.md), and the owner app's screen where the owner sees a draft and taps to send it. The distributor's
own sealed record (`hubris_records`) is not handed to the connector, so `my_proof` lists Hubris's calls with their
states and checks the seals of the proof `mcp_proof` returns.

## Ready on day one, with or without the owner's AI (2026-12-13)

Decided by Hagen, 2026-12-13: "Works without AI; the owner's AI amplifies." Fewer than one US firm in five used AI as of
May 2026 [sourced: Census, as Hagen cited it], wholesale lower. So the owner's lists and the morning's finds work with no
AI at all; connecting their own AI stays the creative-freedom layer. Two tabs since 2026-12-19 (Today and
Built, with Settings in the company menu: "What the signed-in screen shows" below). The design
agent's four proposals, built (branch `fde/ready-day-one`):

| Piece | What it does | Where |
|---|---|---|
| Built is ready before the owner lifts a finger | Three proposed lists, each one of lib/own.js's kinds, checked by readOwn and worked out by ownResult on the owner's own file, with today's names. First what the owner told Hagen on the demo (where their software makes them work its way, what they still do by hand, what they'd have built), read by plain word rules (an item of theirs named, stock, payments, a supplier's rises, prices, spending, reorders); then their own top items ("Who usually buys fryer oil and hasn't in over 14 days?", twice the gap most of its buyers keep); then accounts spending less. Proposals until the owner taps **Keep** (`POST /api/owner { own: { do: "keep", key } }`, signed in only, built as Take it out is): the request names a key and nothing else, and the server works the proposals out again from the owner's files, so no words or conditions come from the request (the red team's fix). Today shows "READY FOR YOU · 3" until one is kept | `lib/own_propose.js`, `lib/owner_yours.js`, `lib/owner_page.js` builtRoom and readyCard, `lib/owner_route.js` |
| The demo's answers reach the client | Hagen saves the discovery answers on the Meet (`demo_done`, for a booked Meet). The pay link carries only the business (`hubricon_business`). When that Checkout Session sets the client up, the newest `demo_done` from the last 30 days for the same business (by `paySlug`) is written for the client as a `demo_carried` funnel event, once; the owner app reads it. No setup row is written before a file (it would put the client in the agent's hourly pass with nothing to read, reported broken every hour), and no migration (funnel_events takes any kind) | `lib/discovery_carry.js`, `lib/provision.js`, `lib/agent_store.js` discovery |
| The first morning leads with what the owner can't see from their chair | An account still ordering but no longer buying an item it bought again and again (`item_stopped`) is first on Today, under STOPPED BUYING AN ITEM with its reason open, and the line names it; then late accounts, then quiet ones (before: by when each move was made). One push the first morning after Today opens (7:00 to 11:59 where the owner is) names it, or the late account, or the quiet one, or the lists ready in Built; by email when no device takes pushes, once the owner has signed in | `lib/owner_calls.js` RANK and byRank, `lib/owner_page.js` waitingMoves, `lib/owner.js`, `lib/owner_mornings.js` firstMorning |
| The Monday push | Each Monday morning, one push with what the owner's kept lists show on their latest files; none when no list is kept or none shows anybody | `lib/owner_mornings.js` mondayLists, `scripts/hubris-catchup.mjs` |
| No AI needed anywhere in this path | The "Try next" (paste into your AI) is gone; connecting an AI is one line in Built leading to Settings, and Settings says "If you use one". /offer's What you get ("Your lists, ready the first morning"; "Ask your AI, if you use one"), /how-it-works (its steps, and "Do I need an AI app?", which said "yes" and named the Ask box that went on 2026-12-12, now "No"), the demo's fifth piece and the card-saved page say the same | `scripts/pages-v2.mjs`, `lib/demo.js`, `lib/paid.js`, `lib/demo_script.js`, `lib/demo_page.js` |

What a proposal is not: a call. Keeping one sends nothing, like every list (OWN.md). Since 2026-12-19 what a kept list
of costs or prices shows is sealed and counted ("What a kept list brought, on the Record", below).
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
| Google and Microsoft beside the emailed link on /app. Each button shows only once Supabase's `/auth/v1/settings` reports it on; the session comes back in the address's fragment as the emailed link's does, and the provider's own token is never kept. Supabase links the sign-in to the user already made for that email address, so an owner's seat opens with any of the three; an address with no seat gets a 403 and the session is forgotten. A refusal in the address is matched, never shown: the owner reads one of three lines of ours | Built; Hagen switches each provider on (HAGEN.md) | `lib/sign_in.js`, `assets/owner-app.js`, `app.html` |
| The company workspace made from the email domain; people and roles (owner, manager, sales, office, warehouse); Today cut by role; the Record naming who said yes | Next; one migration | |
| Read-only connections, accounting first, never the bank; the site's promise and the terms change the day the first ships | After | |
| The shape: the H mark in five states (quiet, reading, waiting on you, acting, measured) in the top bar and on pushes | Four states built in the top bar (below); measured and the pushes next | `lib/hubris_state.js`, `lib/owner_page.js` topBar |

## What the signed-in screen shows (2026-12-18)

Hagen, 2026-12-18: "skip auth and move onto building what they see on the other side." Built from the Today drawing in
the plan ("Hubris: what the system looks like"), now two tabs (Hagen, 2026-12-19).

| Piece | What it does | Where |
|---|---|---|
| The top bar | No rail. On the left Hubris's mark in its ring, the count of moves waiting for a yes on the ring, the company's own Hubris by name ("Henderson Supply · Hubris") and its state in words; the two tabs in the middle (along the bottom on a phone); the person's name and initial on the right | `lib/owner_page.js` topBar, `assets/owner.css` |
| Hubris's state | Reading (a file is read: the ring draws round), waiting (moves wait for a yes, the account Today shows first named; or a file must be sent again), acting (moves go ahead inside the house rules unless stopped), quiet. Said in words beside the mark, so nothing is told by colour, and still for anyone who asked for less motion. Measured (a move graded) waits for the moment a grade lands to be kept | `lib/hubris_state.js` |
| Two tabs: Today, Built | Hagen, 2026-12-19, "Yes." on a call to "Today, for what's happening, and Built, for what Hubris has made for the business". Built takes the place of Yours and the Record: the owner's gaps, each list they keep with the day it was kept and whose words it came from, the lists ready for them, the one line on their own AI, and, once a call is sealed, what it brought in (its line, the proof to download, check it yourself, every call open on its certificate). An old #yours or #record link opens Built | `lib/owner.js` ROOMS, `lib/owner_page.js` builtRoom |
| The company menu | Behind the person's initial: Settings (their AI, files, rules and plan), then Sign out, which forgets the session and any sitting on this device and tells Supabase. People and connections join it as they are built; nothing in it leads nowhere | `lib/owner.js` MENU, `lib/owner_page.js` companyMenu, `assets/owner-app.js` |

Since 2026-12-19 the signed-in screens are drawn as a workspace (Hagen: "build that software side, make it look like
Palantir's"; BRAND.md v10): the bar is dark slate with the tabs in it, the ground light grey, each part a white panel on
a hairline, and Today's customers a table (`lib/owner_page.js` customersTable) in place of the drawn tree, which stays
on a customer's own page. The same tabs, the same parts, the same words.

Since Hagen's card of 2026-12-19 ("Only what owners name or keep") Hubris makes no move of its own: no win-back note,
reorder reminder or price change is sealed, queued or sent (`lib/agent.js` `OWN_MOVES`). What it finds in the files is
offered in Built as a list to keep (`lib/own_propose.js` `FOUND`: prices behind cost, suppliers that went up, slow
payers, accounts gone quiet), after what the owner said and before their own items. So the screen changed with it:

| Piece | Now |
|---|---|
| Today's sentence | A list the owner keeps with names on it today, else a list built from what they said, else the lists ready from their invoices, else "Nothing needs you right now." (`lib/owner.js` `todayLine`). No account is named late on its own. The month's line counts what the lists the owner keeps brought ("What a kept list brought, on the Record", below): it is drawn once a card is on file, or once a kept list of costs or prices is being read. |
| Hubris's state | The same, said short: "2 of your lists have names today.", "Lists are ready in Built." |
| Built (was Yours and the Record) | What was built for the owner: each kept list, the day it was kept, whose words it came from (the call, a day in the app, or found in their files and kept), and what it brings. At its foot, what it brought in: what each kept list of costs or prices showed and what each of its months counted, and the calls made before the change. |
| The first morning | Names the lists ready in Built. |
| Customers | "Came back" for an account that stopped and came back; the Calls column only where a call was made. |

The ordering page, the buyers' bookings, standing orders and their emails were taken out of the code on 2026-12-19
(Hagen: "After 275 and 276 merge"). The old moves' code stays until it is taken out with the store code. `setup.own_moves: true`, which no screen sets, runs it for the tests of that machinery and for the Meet demo's
sample screens until the demo no longer reads them.

## Your gaps: the owner says one any day (2026-12-19)

Hagen, 2026-12-19, on what the product is: the owner tells us their gaps and Hubricon builds into their business, with
nothing ready-made. Round three of the proving ground (`docs/build/PROVING.md`) found the product read three answers
typed on the call and nothing after it. So the Built tab opens with the owner's gaps.

| Piece | What it does | Where |
|---|---|---|
| The gaps | Beside the lists in Built, a panel headed "Your gaps" with a count, "N of M built". First the call's three answers, marked "On the call", then each gap the owner has said in the app with its day. Each has one state in words: **Heard** (kept as said, nothing built from it), **Ready** (a list was made from the words and waits under Ready for you) or **Built** (the owner kept that list and it is on Today). Only the owner's Keep makes a gap built: a list the owner has not looked at is never called built, because the word rules often make another list than the one meant (PROVING.md) | `lib/owner_gaps.js` gapsView, `lib/owner_page.js` gapsRail, `assets/owner.css` |
| Tell Hubris | A box under the gaps: the owner types a sentence (12 to 300 characters, at most 24 gaps [count]) and presses Tell Hubris. `POST /api/owner { gap: { do: "say", words } }`, signed in only, never in a Meet sitting, and only once invoices are in. The words are kept as said and shown back escaped. The same word rules that read the call's answers read them; where they and the owner's files make a list, it is ready to keep, outside the limit of three proposals. The answer says which: a list is ready, or the gap is kept and cannot be built from the owner's files today. No screen says anyone is working on it | `lib/owner_route.js`, `lib/own_propose.js` proposeForGaps, `assets/owner-app.js` |
| Keep | A list made from a gap is kept as every list is (`own: { do: "keep", key }`), with a key `g:<the gap's id>`. The server works the list out again from the stored words and the owner's files, so nothing in the request carries words or conditions | `lib/owner_route.js` |
| Take it out | `POST { gap: { do: "drop", id } }` removes a gap said in the app. The call's answers cannot be taken out here | `lib/owner_route.js`, `lib/owner_gaps.js` dropGap |
| Where it is kept | In the client's setup, as `setup.gaps`, beside the house rules: `hubris_inputs.kind` takes no new kind without a migration. Setup is read and written whole in one request, as the house rules are, so two saves in the same instant could lose one. A row of its own is the fix and needs a migration, which is Hagen's yes | `lib/owner_route.js` |
| What Hagen reads | Each gap said goes in the log (`gap_said`, with the words and the list made from it or none; `gap_dropped`). `npm run part-asks` prints them newest first with each business's name | `scripts/part-asks.mjs` |

Nothing here uses an AI or sends, and saying a gap seals nothing. A list kept from a gap is sealed and counted as any
kept list is ("What a kept list brought, on the Record", below). What it does not do yet: compose a list from words the rules do not
know. On the proving ground's ten later gaps it makes the list meant for three, another list for two, and none for
five [measured: seed 101, on invented companies]. Two of the three come from rules written for that round's own
sentences (below), so the count shows a part reached and not yet an ear for how owners talk.

**Two parts added for gaps that had none (2026-12-19),** built once for every owner, as the one rule asks
(`lib/own.js`). Each is a part a list is made of, reached through `try_list` and `keep_list` like the others:

- `reading: "supplier_rises"`: each item a supplier put up lately and kept there, from the owner's supplier bills, with
  the cost before and after and an estimate of what it adds in a year. The line is the one `lib/defense.js` already
  draws for a price that crept.
- `measure: "item_fit_pct"` with an `item`: accounts with none of that item on any invoice, whose own
  repeat buying is mostly what the item's buyers buy and other accounts mostly do not. No trade is stored for an
  account; the item's buyers stand in for it.

Each has a word rule, so an owner's sentence on the call or in Your gaps can make it (`lib/own_propose.js`). A
supplier or vendor named as the one that went up makes the first. An item of the owner's named with words that ask
who is not buying it, never bought it or should be buying it makes the second; words that say an account once bought
it ("any more", "stopped", "lately") still make the watch on who stopped. How each part did against what is true on
the invented companies is in `docs/build/PROVING.md`.

**The rule that counts a kept list toward a month (2026-12-19),** `lib/own_proof.js`. Hagen set that a month counts
anything built, in every month a result keeps paying off. The rule reads two results off the owner's files for the
days of a month: a supplier's cost under what it was when a kept list first showed the rise, and a price an account
pays above its old one since a kept list first showed it, counted whole (Hagen, 2026-12-19). It is told the rows a
list showed and the first day it showed each (`rowsShown`, `firstShown`), and never what the owner did. A list that
watches for an account leaving is credited nothing by it. What it read on the invented companies is in
`docs/build/PROVING.md`, "The rule that counts a month".

**What each thing built brings (2026-12-19),** `lib/results.js`. Hagen: a month is counted from the value of whatever
Hubris built, nailed to what already works. So every thing built names its result on the owner's numbers: less spent
with a supplier, more taken in on what a customer already buys, a customer buying again, cash in sooner, stock that
doesn't run out, or time back. A result counts toward the month's $1,000 only where the owner's files show it beyond
what would have come anyway; today that is the first two (round four, `docs/build/PROVING.md`). The rest are shown on
Built with why they don't count yet, and each is added to the count once it has a proof, for every owner at once. A
new kind of thing built (the ontology's tools) names its result there too.

**What a kept list brought, on the Record (2026-12-19),** `lib/agent.js` steps 6d and 7, `lib/own_proof.js`. The
terms say every counted dollar is on the owner's Record with its working, so the rule is wired through the Record and
through nothing else. On each run the agent seals a call of kind `built` for each kept list whose result counts and
each month: the rows the list has shown and the first day of each are in the call's sealed evidence, it names no
dollar range, and nothing is sent. A row that first shows in the middle of a month is sealed that day, in a call of
its own. So the first day a row was shown is the day it was sealed, and it cannot be moved afterwards without the
Record showing it. Once the month is over and the invoices reach a week past its last day, the call is read by the
rule, graded landed or missed (a list's month under $25 counts nothing, as for any call), and sealed again as a
measurement. A line of an invoice or a bill counts for one call only. A graded call is what the month's line
(`lib/owner_month.js`) and the charge (`engine` `golive.month_proof`) already count, so neither has a rule of its own
for what was built, no charge code changed, and no table or kind of file was added. While a month's calls are still
out, the line shows what their rows have brought so far on the files as they stand, and says it is read again when
the month is over. A list the owner stops keeping shows nothing new; what it showed while kept is still read each
month. These calls are kept out of the moves on Today and have their own words on the Record tab: never "called",
"sent" or held to a range.

## The ontology (2026-12-19)

Hagen, 2026-12-19: a Palantir-style ontology under everything Hubris builds, "a very important layer". The data model
above becomes the things of a map with the links between them and the actions on each, plus four kinds the owner
fills by entering them (agreed price, quote, job, material). Built: `lib/ontology.js` (things, links, actions, a
business's map, actions checked and applied). Next: building blocks and the tool spec, the owner's words, and what the
owner sees. All of it is in `docs/build/ONTOLOGY.md`.

## Hubris builds on Hagen's key, inside $50 a business a month (2026-12-19)

Hagen, 2026-12-19, on a voice call: Hubris's builder runs on his own hosted API key (open-sourced later, at a few
hundred clients), with "the limit to $50" a business a month, cost he can see, and built work that looks like the rest
of the software. Off until `HUBRIS_BUILDER=on` and `ANTHROPIC_API_KEY` are both set in Vercel (`docs/build/HAGEN.md`).

| Piece | What it does | Where |
|---|---|---|
| When it runs | Only for a gap said in Yours that the word rules make no list from. The word rules go first and cost nothing | `lib/owner_route.js` (gap say), `lib/ai_build.js` buildForGap |
| What it builds | One list from the connector's own parts (`lib/mcp/server.js` LIST_SCHEMA): a measure, a query or a reading. It writes no code, page or style: readOwn checks the list, ownResult works it out, and the app's own panels draw it, so a built list looks like every other. A list readOwn refuses gets one more try with readOwn's words, then the gap stays Heard | `lib/ai_build.js` buildGap, `lib/own_propose.js` proposeForGaps (`g.spec`) |
| What the model is sent | The fixed parts (the same bytes every time, cached by the API), then the owner's sentence, the files' last day, which files are in and up to 40 item names. No account name and no amount | `lib/ai_build.js` buildPrompt |
| Where a build is kept | On the gap, `setup.gaps[].spec`, beside its words: checked again on every view and on Keep, never built twice. The request never carries it | `lib/owner_route.js` |
| The count | Every reply's tokens, as the API reports them, written to `usage_events` against the business (component `builder`), the same rows the engine's meter writes | `lib/ai_budget.js` recordUsage |
| The limit | $50 a business per calendar month in Chicago, counting every Anthropic event of that business (the builder's and the engine's). A build starts only if its worst case (every turn at the token cap, input counted at a token for each 3 characters) still fits, so the month is never passed. A spend that cannot be read builds nothing. At the limit the owner reads "I can't build more for you this month; say it again after the 1st." | `data/ai.json`, `lib/ai_budget.js` |
| What Hagen sees | The Forest, Money: "AI THIS MONTH", each client's spend of $50, builds made, and "near the limit" from $40. Each build is also in the log (`gap_said`, `detail.ai`: state, cost, the month so far) | `lib/forest_rooms.js` moneyView, `lib/forest_page.js` moneyRoom |
| The cost | Model `claude-opus-5-5` at low effort, 4,000 tokens out at most, two tries at most. One build at its worst is about $0.25; a usual one, with the fixed part cached, a few cents [inference: from the prompt's size and the list prices in `data/ai.json`; no build has run on a real key]. A business can hold 24 gaps, so the builder alone cannot near $50 | `data/ai.json` |

Two builds started in the same instant for one business could each see room the other then uses: the overrun is at
most one build's worst case. The engine's own Anthropic calls (narrate, triage) count toward the month but are not
stopped by it.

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

Build the kept list with the red team's fixes above, and with it the Forest's list of what owners asked that Hubris
could not answer.
