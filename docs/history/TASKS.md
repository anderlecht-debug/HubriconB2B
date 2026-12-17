# Tasks

The build order of `docs/history/SPEC.md` section 16, split into sub-tasks that each ship one working
thing in one pull request into `build/hubris-distributors`. A task passes when all its checks pass
and the "Done means" list of each section it names is true. Status is one of failing, passing or
blocked.

## 1a. The spec, the state files and the founder's amendments
Status: passing
Spec: sections 0, 0.5, 2, 3, 17
Branch: build/task-1a-spec
Checks:
- [x] `docs/history/SPEC.md` is the founder's document, word for word
- [x] TASKS, PROGRESS, DECISIONS and HAGEN exist in `docs/build/`
- [x] Section 0 re-checked against the code; corrections in DECISIONS.md
- [x] "Amended by the founder, 2026-12-02" in CLAUDE.md, docs/history/HUBRICON_SPEC.md, BRAND.md and docs/agents/CONTEXT.md; SPEC.md first in CLAUDE.md's reading order
- [x] npm test is green
Notes:

## 1b. TEST_MODE
Status: passing
Spec: section 3
Branch: build/task-1b-test-mode
Checks:
- [x] One `TEST_MODE` setting, on unless set to exactly "off"; `lib/test_mode.js` and the engine read the same value
- [x] With it on, every outgoing email goes to FOUNDER_EMAIL, Stripe refuses a live key, COLD_DRY_RUN stays on
- [x] A test for each of the three
- [x] npm run check is green (627 Node, 1538 engine)
Notes:

## 1c. Henderson Supply, the made-up distributor, and init.sh
Status: passing
Spec: section 6 ("Sample data", "Henderson Supply, exactly")
Branch: build/task-1c-henderson
Checks:
- [x] `scripts/fixtures/henderson/make.mjs` writes every MADE-UP file and a golden file of planted answers, built on Monday 30 November 2026
- [x] Every planted fact in the section 6 table is in the files, each with a test that finds it in the raw rows (scripts/henderson.test.mjs)
- [x] Running it twice gives byte-identical files
- [x] `scripts/init.sh` runs npm ci, npm run hooks, the Henderson script and npm test from a clean checkout
Notes:

## 1d. The golden-path test
Status: passing
Spec: section 1 (the golden path)
Branch: build/task-1d-golden-path
Checks:
- [x] `scripts/golden-path.test.mjs` walks the eight steps on Henderson Supply
- [x] Each step not built yet is a todo naming the task that builds it; nothing built is skipped
- [x] npm test is green (633 pass, 8 todo)
Notes:

## 2a. The importer
Status: passing
Spec: section 6 (the data contract, one importer), section 0.4
Branch: build/task-2a-importer
Checks:
- [x] Henderson's export in three shapes (accounting CSV, plain spreadsheet, a report copied from a photo) lands as the same contract rows (lib/importer.test.mjs)
- [x] A file missing a column gets the plain-sentence ask, naming the column
- [x] npm test is green
Notes: a photo copy is used only when its lines tie to the report's printed total, as lib/photo_statement.js does for statements.

## 2b. First-run mode
Status: passing
Spec: section 7.1, section 7 (the shape of a find, the named rules), section 5 (the cost of waiting)
Branch: build/task-2b-first-run
Checks:
- [x] First-run returns the stacked yearly total (a range, labelled an estimate) and ranked finds in under ten seconds
- [x] It finds Henderson's planted slipping, lapsed and old-price accounts and the slow payer, each a find of the shape in section 7 with its named rule
- [x] The weekly cost-of-waiting line, worked out from the slipping accounts' rhythm
- [x] A file whose middle is under $12,000 a year gets the honest note and no demo
Notes:

## 3. Infrastructure savings and defense
Status: passing
Spec: sections 7.2, 7.3
Branch: build/task-3-defense
Checks:
- [x] Each module finds the answer planted in Henderson's data (lib/defense.test.mjs)
- [x] A module with missing inputs stays silent, and says what it needs
- [x] A stopped tool charge is credited in full
Notes: hours saved is measured from orders on the ordering page (task 11 supplies the count).

## 4. Attack and outreach
Status: passing
Spec: sections 7.4, 7.6, 8
Branch: build/task-4-attack
Checks:
- [x] The planted slipping and lapsed accounts are found and ranked (lib/attack.test.mjs)
- [x] Cross-sell suggestions are produced (Joe's Diner and fryer oil)
- [x] Email routes to Hagen in test mode; the share button opens a prepared message
- [x] Each house rule has a test that it cannot be broken
Notes: the scheduled run's learned rhythm (engine models/clv.py) is wired in task 5's agent; first-run's rule serves until then. The consented holdout of 7.6 waits for clients who consent.

## 5a. The rosette
Status: passing
Spec: section 9.3
Branch: build/task-5a-rosette
Checks:
- [x] The same seal always draws the same rosette; a changed call draws a different one (lib/rosette.test.mjs)
- [x] A landed call carries the blue thread; a missed one stays ink
Notes: woven guilloché bands; the inner band's density is refined in task 6's design pass.

## 5b. Seal and grade a distributor's call
Status: passing
Spec: sections 7, 7.5
Checks:
- [x] A find becomes a call sealed before its action, and the existing verifier passes (lib/calls.test.mjs)
- [x] Each grading rule (never above the promise, nothing under $25, credited once, it has to last) has a test
- [x] The call's states (coming up, needs your yes, called, out, due, landed, missed, stopped) move only forward
- [x] The engine and the browser seal the same call to the same leaf (lib/calls.golden.json, written by engine/scripts/calls_golden.py)
Notes:

## 5c-1. The billing trigger in the engine
Status: passing
Spec: sections 5, 7.7
Branch: build/task-5c-billing
Checks:
- [x] golive.proven_total(db, client): the credited dollars of graded calls (directives measured since the card was saved, attribution not unmeasurable); tool and hours credits arrive as graded directives
- [x] go_live charges only once proven_total reaches $1,000: exactly one Stripe test charge, and the subscription starts
- [x] The 14-day expiry is gone (overdue, deadline, first_delivered_call, expire(reason="no_call") and the operator's and referee's calls to them); the decline retry stays
- [x] Cancel and failed-card recovery work; test_golive.py, test_referee.py and test_owner_operator.py hold the new rule (engine 1,543 pass)
Notes: pause arrives with The Wiring (task 7). DEADLINE_DAYS and the old expired letter are deleted in 5c-2 with the checkout's 14-day line (Hagen: drop an old rule that blocks growth).
Notes: callers: engine/src/hubricon_engine/operator.py (around lines 1050 to 1115, and 1394), cli.py (around 3176). Today's rule is in golive.py's docstring.

## 5c-2. The charge line everywhere it is said
Status: passing
Spec: sections 5, 7.7, 14
Checks:
- [x] data/offer.json, terms.html, privacy.html, lib/checkout.js (GOLIVE_NOTE, SETUP_DESCRIPTION), lib/provision.js's welcome email, /start's card-saved screen and selfserve.py's letters say the card is charged once $1,000 is proven, with no 14-day rule
- [x] The 14-day rule's code is deleted, not kept as legacy: GOLIVE_DEADLINE_DAYS, firstCallBy and first_call_by, FIRST_CALL_DAYS, golive.DEADLINE_DAYS, EXPIRED_EVENT, expired(), selfserve.expired_opening and EXPIRED_SUBJECT, and billing's expired_days
- [x] Their tests hold the new words (npm test 809, engine all pass); every page that typed the old charge line says the new one
Notes: no lawyer item (Hagen, 2 Dec: no money for legal review). The pages are still the A/C-shop and store pages until task 10 rebuilds them; only their charge line changed here.

## 5d. The agent
Status: passing
Spec: section 7.8
Checks:
- [x] A new file or order triggers the agent at once (POST /api/hubris runs it inside the request; lib/agent.test.mjs)
- [x] One client's failure does not stop another's (runAll runs each client on its own; the broken one reaches the Forest's outbox)
- [x] Every call is sealed before its action and the Record verifies; two runs for one client cannot both seal
- [x] The house rules decide "coming up" or "needs your yes"; nothing is sent from the agent (messages are queued in the outbox)
Notes: the tables (supabase/migrations/20261203000001_hubris_agent.sql) are written, not applied; switching on is in HAGEN.md. The outbox is delivered by the owner app (task 7). Measuring the defense kinds is task 5e.

## 5e. Measuring every kind of call
Status: passing
Spec: sections 7.2, 7.5
Checks:
- [x] A price call (stale price, small drop, cost to serve) is measured on the invoices after it: the price realised on the account's next orders (lib/agent_measure.test.mjs)
- [x] A supplier call (rebate, price creep) is measured on the bills or statement after it: the credit received, the price held
- [x] A slow payer is measured on the paid dates after it
- [x] A cross-sell is measured on what the account bought of the offered product after it
- [x] A due call whose files do not yet reach the end of its thirty days waits, and is graded and sealed once when they do
Notes: re-measuring a graded call every month ("it has to last", section 7.5) is not built yet; it belongs with the monthly proven total (section 7.7).

## 6a. Design system: the tokens, and no red or green
Status: passing
Spec: section 9.2
Checks:
- [x] Tokens and fonts come from the repo; no red or green anywhere (visuals test rewritten: scripts/visuals.test.mjs reads every colour in the stylesheet and in every file the site serves, by hue)
- [x] A landed call's ✓ is blue, a missed call's ✗ is ink, the card-saved tick is ink
- [x] The engraving line tokens (`--line-fine`, `--line-branch`, `--line-trunk`) are in assets/hubricon.css
- [x] No timing curve bounces or overshoots
Notes: split from task 6 on 2026-12-03, so the tree's still frame is its own pull request.

## 6b. The tree's still frame
Status: passing
Spec: sections 9, 10.2
Checks:
- [x] Still-frame screenshots at all three levels of detail in `docs/review/`, noted in HAGEN.md
- [x] The still frame's checklist (section 10.2) passes; nothing from the avoid list appears
- [x] Drawing Henderson Supply twice gives the same SVG
Notes: lib/tree_data.js reads the tree from the client's files, lib/tree.js draws it, assets/tapestry.js
holds the fixed ornaments; `node scripts/tapestry-still.mjs` re-takes the screenshots. lib/tree.test.mjs
holds the checklist: same SVG twice, no branch crossing a branch, limb or the trunk, each state drawn as
itself, every root named, blue a small share, path budgets, the list in words. Hagen's look decides the
rest before task 16 adds motion.

## 7. Owner app
Status: passing
Spec: sections 10, 9.5
Checks:
- [x] Section 10's "Done means" list is true, apart from motion
Notes: split on 2026-12-03 into 7a to 7g, one room or piece per pull request. The rail lists only the
rooms that exist, so no emblem leads nowhere. Readable at a glance on a 366px phone and a 1120px laptop since the
7 fix of 2026-12-04 (lib/tree.test.mjs); the motion and its reduced-motion version are task 16.

## 7a. The frame, Home and every state
Status: passing
Spec: sections 10 (the frame), 9.5, 9.7
Checks:
- [x] `/app` signs the owner in with the magic link and keeps them signed in; `/api/owner` shows a signed-in owner their own business and never another's
- [x] Home: the greeting, the tree at a level a glance can read, and each section 9.5 state (empty, loading, broken, stale, quiet) with one sentence and one action
- [x] A file dropped or chosen is told apart (invoices, supplier bills, bank statement), kept, and read by the agent inside the request
- [x] The app installs (manifest, service worker, icons from the Range H)
- [x] Stills of every state in `docs/review/owner-*.png`, noted in HAGEN.md
Notes: a connection that stops (QuickBooks and the like) joins with The Wiring in 7f, where its "Fix this" leads.

## 7b. Setup, on the call
Status: passing
Spec: section 10.1
Checks:
- [x] One screen, three panels (sales, bank, rules), a seedling that grows a root per finished panel, "Open my tree"

## 7c. The Calls
Status: passing
Spec: section 10.3
Checks:
- [x] The feed, the three cards with "See what it made you", Coming up with "Stop this" and Yes/No; rooms glide

## 7d. The Accounts
Status: passing
Spec: section 10.4
Checks:
- [x] An account's page: the branch left to right with its orders, expected orders and calls; what I see, the facts, what you can do

## 7e. The Verdict
Status: passing
Spec: section 10.5
Checks:
- [x] The rings, the list, the certificate, "Download my Record" and "Check it yourself"

## 7f. The Wiring
Status: passing
Spec: section 10.7
Checks:
- [x] The roots with their plates (live, stale with "Send the new file", broken with "Fix this", a tool's plaque), "Take this over" in two sentences, "Add a source", the house rules edited in place, and the plan: update card, pause a month, cancel in two clicks with the one exit question
Notes: split on 2026-12-04 from The Audience (7f-2), one room per pull request. YOUR LLM's panel waits for
task 13: docs/mcp/PLAN.md keeps the connector off every page until its step 4.

## 7f-2. The Audience
Status: passing
Spec: section 10.6
Checks:
- [x] The path of bookings for the next two weeks, the stones, "Add a booking", and a booking moved or cancelled
Notes: buyers booking from their ordering link, and telling both sides, are task 15. The table is
`owner_bookings` (written, not applied).

## 7g. Ask Hubris
Status: passing
Spec: section 10.3 (Ask Hubris)
Checks:
- [x] Ask Hubris answers from the owner's own files, naming the file and lines behind every figure, under every room; a question the files cannot answer is said plainly
Notes: split on 2026-12-04 into 7g (Ask Hubris), 7g-2 (push) and 7g-3 (the portal retired), one piece a
pull request.

## 7g-2. Push
Status: passing
Spec: sections 7 (who hears what), 10 (push)
Checks:
- [x] A win reaches the owner as a push carrying its rosette; every push is also a feed line, and an owner with no push subscription gets it by email

## 7g-3. The portal retired
Status: passing
Spec: section 10
Checks:
- [x] portal.html moves to archive/ with its tests (scripts/portal.test.mjs), and /portal leads to /app
Notes: scripts/client-surfaces.test.mjs stays: it holds the sign-in email, welcome.html and every client
email, which are all still served; none of it reads portal.html (docs/history/DECISIONS.md).

## 8. The Forest
Status: passing
Spec: section 12
Checks:
- [x] Section 12's "Done means" list is true
Notes: split on 2026-12-04 into 8a (the Forest's page and its door), 8b (the deeper views) and 8c (push to
Hagen), one piece a pull request. It passes when all three do.

## 8a. The Forest's page and its door
Status: passing
Spec: section 12
Checks:
- [x] The north star, the three figures, the forest of clients, alerts, today's calls and the activity tail, from the tables, on a desktop and a phone
- [x] Founder-only, decided in the database, with two-factor; a non-founder account loads none of it
- [x] Its own address (forest.hubricon.com), installs to a home screen, updates without a refresh
- [x] Every client and every alert one tap away: a tree opens that client's own screens, read-only
Notes: Today's calls read "—" until the caller (task 9) writes them; Start calling is drawn disabled.

## 8b. The Forest's deeper views
Status: passing
Spec: section 12 (deeper views; the page's three columns)
Checks:
- [x] The activity log, searchable; Money; Learning; the Attack, Defense and Infrastructure columns
Notes: Learning, the pipeline's first two stages and the ordering-page figures read funnel_events kinds
that tasks 9, 10 and 11 write (lib/forest_rooms.js names them); until then each says what will show there.

## 8c. Push to Hagen
Status: passing
Spec: section 12 (push notifications to Hagen)
Checks:
- [x] A Meet booked, a card saved, a first $1,000, a broken connection, the ordering fallback and a pause or cancel each reach Hagen's devices, in test mode
Notes: a Meet booked (task 9 writes meet_booked) and the ordering fallback (task 11 writes ordering_fallback)
are read from funnel_events kinds those tasks write; the alert is built and tested on invented rows.

## 9. List engine and caller dashboard
Status: passing
Spec: section 13
Checks:
- [x] Section 13's "Done means" list is true
Notes: start from `lib/call_log.js` on `auto/2026-11-30-call-log-want`. Split on 2026-12-04 into 9a (the list
engine), 9b (the caller dashboard and the script) and 9c (Meet booked), one piece a pull request. It passes
when all three do.

## 9a. The list engine
Status: passing
Spec: section 13.1
Checks:
- [x] The nightly refill adds at least 300 qualified, de-duplicated leads from a test metro, each with a competitor and its fact
- [x] Free sources stacked (the Texas permit list, directory CSVs, Google Places inside a nightly cap); no Google Maps pages read
- [x] A do-not-call number is never offered; the Forest warns under five days of buffer
Notes: the test metro is invented (engine/tests/test_leads.py). The caller's warning comes with 9b, referrals and
pickups per lead with the calls that record them.

## 9b. The caller dashboard and the script
Status: passing
Spec: sections 13.2, 13.3, 13.4
Checks:
- [x] With nobody answering, a dial, an outcome and the next lead take under 90 seconds, with no typing beyond a one-line note
- [x] Every script step and every objection appears word for word
Notes: lib/caller.test.mjs reads sections 13.3 and 13.4 from SPEC.md and fails on any quoted line the caller lacks.
Enter dials (a tel: link, and a QR code beside it), one key records the outcome, and the next lead is already in
the browser, so the 90 seconds are the ringing. "Meet booked" records the outcome; what it then does is 9c.

## 9c. Meet booked
Status: passing
Spec: section 13.2 ("Meet booked does the rest")
Checks:
- [x] "Meet booked" produces the invite, the prepared message, the personalised demo and the pipeline entry
Notes: the invite is a Google Calendar link that opens Hagen's own calendar with the guest and his fixed Meet link
(Google sends it from his account when he saves) and a calendar file; the message is an sms: link to the lead's
number, only once they said yes to texting. The demo is #demo=<Meet> in the Forest: Henderson Supply's sample
screens with the prospect's name and city, under SAMPLE DATA. Its presenter strip and steps are task 10's.

## 10. Website, See my numbers, booking, demo mode
Status: passing
Spec: sections 14.1 to 14.4
Checks:
- [x] Section 14's "Done means" list is true, apart from the course
Notes: split into 10a to 10e, booking first because the home page and /start both open it. The minute, measured
(2026-12-04, docs/history/PROGRESS.md): landing to the stacked total in 0.62 s unthrottled and 5.22 s on an emulated
mid-range phone on 4G (`node scripts/visitor-still.mjs start-timed [--phone]`); scripts/start-page.test.mjs holds the
first screen to a budget of bytes and requests. A Meet booked on a call carries the prospect's file figures (#110).
The course (task 14) is counted there.

## 10a. Booking a Meet from the site
Status: passing
Spec: section 14.3
Checks:
- [x] /book: the visitor picks a time, drops their export, answers the two questions, and Hubris runs on the file before the call
- [x] A file under the $12,000 bar gets the honest note and no booking
- [x] The booking reaches Hagen at once with the number, and opens the same booked panel as a Meet booked on a call
Notes: the open times are The Audience's stepping stones (drawPath); the file is read in the visitor's browser and
only lib/book.js keptOf's figures are sent; migration 8 adds source, the two answers, the figures and ok_to_text to
public.meets. Hagen's push opens /forest#meet=<id>.

## 10b. See my numbers
Status: passing
Spec: section 14.2
Checks:
- [x] The invoice export leads on /start, and its result changes in place as section 14.2 lays it out
- [x] "Walk me through it" offers today's Meet times; a file under the bar gets no booking offer
- [x] A drop reaches Hagen at once, with a follow-up message prepared
Notes: lib/found.js shapes first-run mode's result for the page; the bank and store paths stay, each one fold down
under the invoice export and the four columns it reads; the five typed numbers, an A/C shop's, are in archive/ since
2026-12-04. The drop note to /api/book carries the figures only, and the
visitor's number only with the box ticked. Hagen's push opens /forest#drop=<event id>, the text prepared there.

## 10c. Home page
Status: passing
Spec: section 14.1
Checks:
- [x] The headline, the line under it, the live sample tree of Henderson Supply, "See my numbers →" and "Book a Meet", and the closing blue band
- [x] scripts/build-pages.test.mjs and scripts/site-blocks.test.mjs hold the new page; CLAUDE.md and BRAND.md say it
Notes: the tree is drawn whole at build time from assets/demo-henderson.json (the far level, 1200 by 820);
assets/home-tree.js redraws it at a phone's width and, at a stop, draws the close level once and moves only its
viewBox (lib/tree.js focusOn). The four stops' sentences are read from the tree, and the build fails if
Henderson's made-up files stop showing a slipping account, a won-back one or a grey root. The v4 page and its
builders and tests are in archive/.

## 10d. Demo mode
Status: passing
Spec: section 14.4
Checks:
- [x] The presenter strip: the six steps, minutes left, the next line, the discovery fields; arrow keys move between steps
- [x] Each step puts its one thing on the shared screen, with the prospect's own file figures when they booked from the site
Notes: lib/demo.js holds the steps, the replace line and the answers; lib/demo_page.js draws the shared screen
(#demo=<Meet>) and the strip (#present=<Meet>, its own window); the two windows move together over a
BroadcastChannel. "Save the answers" writes a demo_done event the learning room reads. The LLM beat is in the
future tense until task 13 gives a client a key (docs/mcp/PLAN.md).

## 10e. Legal pages
Status: passing
Spec: section 14 ("Legal pages change with the offer")
Checks:
- [x] terms.html, privacy.html and your-data.html say the distributor offer; scripts/legal-pages.test.mjs holds them
Notes: the card plan is charged once what Hubris has proven reaches $1,000; four kinds count toward it (a tool
no longer paid for, hours saved on order entry, a leak fixed, an account won back); buyers' names, contacts and
orders are the distributor's data, held for them; email sent for a client carries the client's postal address
and an unsubscribe link; the software sends no texts; ordering links run 30 days after cancelling and the tree
waits 90. Managed Profit's sections stay as agreed. Every change is listed in HAGEN.md for Hagen's read before
the live switch; the clauses that need later tasks to be true are named there.

## 11. Buyer ordering page, part one
Status: passing
Spec: section 11
Checks:
- [x] Section 11's "Done means" list is true (11a, 11b and 11c all passing)
Notes: split into 11a (the rules and the link), 11b (the page and where an order goes) and 11c (turning it on
in The Wiring, the buyers' links, out of stock, the export file).

## 11a. Ordering rules and the buyer's link
Status: passing
Spec: section 11
Checks:
- [x] Each account's usuals from the invoice lines (six months, most frequent first) at its own last price; the last order; at most one suggestion, from Hubris's cross-sell
- [x] The safeguards' rules: an unusual quantity and a double order within the hour are asked about; out-of-stock and hidden items never show; a stale price is flagged; after the cut-off the next delivery day is shown
- [x] A buyer's link is signed, names one account, and stops when revoked or when ordering is off
Notes: lib/ordering.js (pure, shared by the route and the tests) and lib/order_link.js (HMAC, as lib/checkout.js
signs its links). A placed order becomes invoice-contract rows (orderRows), so it grows as a leaf on the tree.

## 11b. The ordering page and where an order goes
Status: passing
Spec: section 11
Checks:
- [x] /order#<link> draws the flow at 390px: the header, the repeat panel and its button on the first screen, the usuals, the one suggestion, the bottom bar, review and done
- [x] Placing an order writes it to the store, grows a leaf on the tree, shows in the feed and emails the distributor; with the database off the buyer sees the phone-number fallback, and the Forest hears of it
- [x] The page is rate-limited and shows only that one account's items and prices
Notes: order.html and assets/order.js draw lib/order_page.js; POST /api/order (lib/order_route.js) answers view and
place. Orders live in hubris_orders (migration 20261204000009, written, not applied) and join the invoice rows at
the store, so the tree, the feed and Hubris read them as orders. The email to the distributor goes from the
outbox (lib/order_mail.js), at once and again on the hourly catch-up. Stills: docs/review/order-*.png.

## 11c. Turning ordering on, and the buyers' links
Status: passing
Spec: section 11
Checks:
- [x] The Wiring turns ordering on in one screen: delivery days, the cut-off and items to hide; no link exists until then
- [x] Each buyer's link can be shared from the owner's phone and revoked; an item can be marked out of stock with one tap
- [x] Orders export as a file an accounting system can import
Notes: lib/owner_ordering.js (the view, the settings and the answers), drawn by lib/owner_page.js orderingPanel and
driven by assets/owner-app.js; POST /api/owner {ordering} and GET /api/owner?orders=csv (lib/owner_route.js).
Stills: docs/review/owner-desktop-wiring.png and owner-phone-wiring.png.

## 12. Golden path
Status: passing
Spec: section 1
Checks:
- [x] The whole golden-path test passes in test mode
Notes: scripts/golden-path.test.mjs runs the eight steps as one story on fakes: the list engine's lead, the call, the
Meet, the drop, the card and setup on the call, Hubris's calls sealed, approved and graded, the first $1,000, a
buyer's two-tap reorder, and the Forest with Hagen's alerts. The chain crosses into Python twice, through two files
under scripts/fixtures/golden-path/ that each side holds to (engine/tests/test_golden_path.py writes the lead and
charges the card from Hubris's calls). Building it found that go-live never read Hubris's calls; it does now.

## 13. Connect your LLM
Status: passing
Spec: section 15
Checks:
- [x] Section 15's "Done means" list is true
Notes: split in three. 13a (the distributor tools, connector 1.11.0: slipping_accounts, account_rhythm,
stale_prices, todays_orders through `mcp_hubris`, with the two-client isolation test in
lib/mcp/hubris.test.mjs) is built. 13b (the "Connect your LLM" button in The Wiring and beside the Ask Hubris
bar, its panel, the one-line setups and the setup file; lib/owner_mcp.test.mjs connects Claude with the one line
and asks which accounts are slipping) is built. 13c (the owner's key made and turned off in the Forest's activity
log beside every question the LLM asks; the YOUR LLM root from the key's first question, gone when it is turned
off; the connector in the present tense on /offer, /terms, /privacy and /your-data) is built.

## 14. Education
Status: passing
Spec: section 14.5
Checks:
- [x] The old courses are archived (14b): the six courses written for Amazon and Shopify sellers keep their URLs and are listed on /learn/archive, off the nav, the hub and the footer; /learn's shelf is the plan's six distributor courses, five of them Planned and linking nowhere
- [x] The Account Rhythm is complete with its spreadsheet (14a): eight lessons on Henderson Supply's invented invoices, every figure Hubris's own reading (scripts/learn/account_rhythm.mjs), the worksheet recalculated and checked against Hubris (scripts/learn/account-rhythm.stamp.json), the one-page card, and the plan's closing line and See my numbers
- [x] The other five are written (14c to 14g): The Stale Price is written (14c: eight lessons on Henderson Supply's invented invoices and bills, every figure Hubris's own reading by scripts/learn/stale_price.mjs, the worksheet checked against Hubris in scripts/learn/stale-price.stamp.json, the one-page card); The Small Drop is written (14d: eight lessons on the same invented invoices, bills and drive times, every figure Hubris's own small-drop reading by scripts/learn/small_drop.mjs, the worksheet checked against Hubris in scripts/learn/small-drop.stamp.json, the one-page card); The Slow Payer is written (14e: eight lessons on the same invented invoices and the bank statement, every figure Hubris's own slow-payer reading by scripts/learn/slow_payer.mjs, the worksheet checked against Hubris in scripts/learn/slow-payer.stamp.json, the one-page card); The Forgotten Rebate is written (14f: eight lessons on the same invented supplier bills, setup and bank statement, every figure Hubris's own unclaimed-rebate reading by scripts/learn/forgotten_rebate.mjs, the worksheet checked against Hubris in scripts/learn/forgotten-rebate.stamp.json, the one-page card); Cost to Serve is written (14g: eight lessons on the same invented invoices, bills and drive times, every figure Hubris's own reading of the whole book by scripts/learn/cost_to_serve.mjs over lib/defense.js serveLedger, the worksheet checked against Hubris in scripts/learn/cost-to-serve.stamp.json, the one-page card)
Notes: 14a built 2026-12-04. The Account Rhythm is the featured course (first live in data/library.json), so the nav, the hub and the home page's course link lead to it. 14c built 2026-12-04: The Stale Price is live, second on the shelf. 14d built 2026-12-04: The Small Drop is live, third on the shelf. 14e built 2026-12-04: The Slow Payer is live, fourth on the shelf. 14f built 2026-12-04: The Forgotten Rebate is live, fifth on the shelf. 14g built 2026-12-04: Cost to Serve is live, sixth on the shelf, so every course on the shelf is live and the hub and the menu show no Planned column. Henderson's book has no account costly to serve: its two accounts below zero are small drops, reported once, so the course shows the whole book, the two counted once, and the account closest to the line, and says it has no cost-to-serve call to show.

## 15. Buyer ordering part two, and The Audience
Status: passing
Spec: sections 11, 10.6
Checks:
- [x] Standing orders, and invoices and notifications to both sides, work
- [x] A buyer books from their ordering link, and the booking appears on the path
Notes: split into 15a (booking from the ordering link) and 15b (standing orders, and invoices and notifications to both
sides). 15a built 2026-12-04: under the usuals, quietly, "Book a time" offers the owner's booking types on the days and
times lib/owner_audience.js buyerBookView opens (from the next day the cut-off allows to two weeks out, deliveries on the
delivery days, the rest Monday to Friday, 6:00 AM to 4:00 PM on the half hour, never a slot already booked, at most four
of the account's own ahead); POST /api/order { do: "book" } writes it by "buyer" for the signed link's own account, and
any failure is the phone-number fallback. It stands on The Audience's path and day list, its stone names the buyer and
their note, the owner moves or cancels it as their own, and it shows in the owner's feed as a BOOKING row, the way an
order does. No new table (owner_bookings already has made_by). The distributor's email for a booking is 15b's. Stills:
docs/review/order-book-phone.png, order-booked-phone.png, owner-desktop-audience-buyer.png and
owner-phone-audience-buyer.png. The second check stays open with the first until 15b.
15b built 2026-12-04: "Make this a standing order" on the done screen, and the STANDING ORDERS section on the page, set
up, skip, put back, pause, resume, change and stop a buyer's standing order (every delivery day, or every week on one
of them; at most four an account). lib/standing.js says when each run goes in: six hours before the cut-off on the day
before delivery, at the account's own prices that day, by the hourly catch-up (lib/order_place.js placeStanding), once
per standing order and delivery day (the store and a unique index refuse a second), an out-of-stock or hidden item
dropped and said, a run past its cut-off said missed and never placed late, a revoked link placing nothing, and the
buyer's own same order for that day never doubled. Each run is an ordinary order: the store, the leaf, the feed, the
distributor's email, the Forest. The buyer may leave an email on the page; then each order brings a confirmation with
its invoice (lib/buyer_mail.js), each booking a receipt, a standing order a reminder the day before it goes in and a
note if the owner stops it, each with the distributor's postal address and a one-click unsubscribe, and none at all
until the distributor gives the postal address (The Wiring's ordering settings, which say so). The distributor gets
an email for each buyer booking and each standing order set up, changed, skipped, paused, resumed, stopped, missed or
emptied, and the feed shows each as a STANDING row; The Wiring lists every live standing order with Stop. Migration:
supabase/migrations/20261204000011_standing_orders.sql (not applied). Stills: docs/review/order-standing-phone.png,
order-standing-done-phone.png, order-standing-new-phone.png, order-standing-stop-phone.png, order-invoice-desktop.png,
order-invoice-phone.png, owner-desktop-wiring-standing.png and owner-phone-wiring-standing.png.

## 16. The tree's motion
Status: passing
Spec: section 10.2
Checks:
- [x] Starts only when HAGEN.md shows the still frame approved
- [x] Every animation in the motion table plays on its real event; the reduced-motion version works
Notes: unblocked 2026-12-04, Hagen: "go on the still frame, build 16". Split in two: 16a, the at-rest pulse
up the trunk, the zoom glide and the reduced-motion version; 16b, the five event animations (new order, slips,
lost, won back, takeover) on their real events.
16a built 2026-12-04 (attempt 1): a faint blue pulse rises from the money roots up the trunk every 6 s, drawn by
lib/tree.js (the tp-rise group) and played by CSS only once the script makes the tree live (lib/motion.js
breathe), paused in a hidden tab, on the owner app, the home sample tree and the demo; the top-bar Hubris ring
breathes every 4 s. Every camera move is lib/motion.js glide, 0.5 s on --ease-out, shared by the owner app
(assets/owner-tree.js), home-tree.js and the demo. The owner tree had no zoom ("Use" was not built), so it now has
scroll and pinch zoom, a drag when zoomed in, + and −, "The whole tree" and "Go to an account". For less motion
nothing travels and every glide is a cut. Tests: lib/motion.test.mjs and lib/tree.test.mjs; frames from
`node scripts/owner-still.mjs --motion`. The second check stays open until 16b plays the five events.
16b built 2026-12-04 (attempt 1), and the second check ticked: lib/tree_events.js finds what changed since the
owner last saw Home, as pure functions of two views (seenOf, eventsBetween, stepsOf, actedLine, treeBefore). The
snapshot is kept in the owner's browser (localStorage, one per business) and saved each time Home is drawn,
before anything plays, so a refresh replays nothing and the first visit plays nothing. A new order engraves its
leaf with a small blue glint (1 s), a slip frays the branch's lines (2 s), a lost account's soot creeps from the
tip while its blue thread drains (3 s), a won-back account is stitched in blue and its lines re-knit (1.5 s), a
taken-over tool's grey root inks itself in toward the trunk (2 s); when Hubris has sent a call the top-bar pulse
gives one brighter ring and says "Reminded Acme Foods" (or "Wrote to …, and N more"). They play in a calm order
(takeovers, then won back, slips and lost one at a time, then the orders together), with the camera flying only
to a branch off screen and back. Every animation is a class and CSS variables on top of the drawing, and its end
is the still frame exactly (checked in the browser); with less motion nothing plays and the line still shows.
Tests: lib/tree_events.test.mjs. Frames: docs/review/motion-order-1 to -5, motion-slip-*, motion-lost-*,
motion-wonback-*, motion-takeover-* and motion-acted-1 to -3, from `node scripts/owner-still.mjs --motion`.

## 17. Stock, steps 1 to 3 (added 2026-12-11)
Status: passing
Spec: docs/build/STOCK.md
Branch: claude/project-thread-zao7dj
Checks:
- [x] What each product sells, its biggest buyers and its trend, from the invoices alone (lib/stock.test.mjs)
- [x] On hand from one count plus the bills less the invoices since; a product never counted has no reading
- [x] Lead time measured from purchase orders, the quote said beside it, the quote used under 3 orders
- [x] Henderson's planted product is the one running low; its draft order goes up to the level, the case pack and the minimum
- [x] A running-low line is never sealed or billed
- [x] The connector's `stock` tool answers for its own key only; a stock count and purchase orders are told apart in Settings' file drop
- [x] npm test is green
Notes: 17a (lib/stock.js, the connector's stock tool, the two file kinds) built 2026-12-11. 17b, the stock card on Today (lib/owner_stock.js, stockCard), built 2026-12-11; stills docs/review/owner-desktop-stock.png and owner-phone-stock.png. Migration 20261211000001_stock_inputs.sql is not applied (HAGEN.md).

## 18. Your own, through the connector (added 2026-12-12)
Status: passing
Spec: docs/build/OWN.md
Branch: claude/project-thread-zao7dj
Checks:
- [x] Eight measures worked out on the owner's own files, the furthest first, past the owner's line only (lib/own.test.mjs)
- [x] An item or account the owner names is matched to the invoices, or the assistant is told which ones it could be
- [x] Each watch reads back as one plain sentence; what an assistant gets wrong is said in plain words
- [x] make_my_own tries (try_only) and saves; my_own lists with today's rows; drop_my_own takes one away; one client's watches never reach another; at most 12 (lib/mcp/own.test.mjs)
- [x] Today's card shows the ones due today in the owner's words, with no word the owner's screens keep out
- [x] A watch sends, seals and charges nothing, and the agent never reads it
- [x] npm test is green
Notes: 18a built 2026-12-12 (PR 233). Migration 20261212000001_own_watches.sql is not applied (HAGEN.md). 18b built 2026-12-12: the demo's fifth screen, "Built your way", one ask tried and saved with today's rows and two more with their counts, every trade's own item (scripts/demo-view.mjs ownAsks, lib/demo.test.mjs); their morning shows it; /offer and the paid page name the fifth piece "Built your way". 18c built 2026-12-12: the demo as a guided slideshow, the deck along the top, numbered pins and "What you're looking at" on the app, the five and the morning, POINT TO in the presenter (lib/demo_page.js, assets/demo.css, lib/demo.test.mjs). 18d built 2026-12-12: the demo rebuilt around the one pain Hagen named (SPEC 14.4, second amendment of 12 Dec): the cover, discovery about their systems and gaps, what an FDE is, template software against Hubricon, "creative freedom", "When you pay" on his terms; the cost-of-waiting screen gone. The same PR brings PR 232's one-offer commits (terms, pages, checkout, engine billing) onto the build branch, so no surface promises money back.

