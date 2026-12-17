# Progress

Newest first. What was done, what was verified, what comes next.

## 2026-12-13: the owner app is worth opening the first morning, with or without their AI (fde/ready-day-one)

Hagen, 2026-12-13: "Works without AI; the owner's AI amplifies." What was built, one commit each (docs/build/FDE.md,
"Ready on day one"):
- **Yours is ready.** `lib/own_propose.js` (new) proposes three lists from what the owner told Hagen on the demo (read by
  plain word rules), then their top items, then accounts spending less, each worked out by lib/own.js on their file
  with today's names. **Keep** (`POST /api/owner { own: { do: "keep", key } }`) is signed in only; the server works the
  proposals out again, so the request carries a key and nothing else. "Try next" is gone. Today says "YOURS · 3 READY"
  until one is kept.
- **The demo's answers reach the client.** `lib/discovery_carry.js` (new), called from `lib/provision.js`: the newest
  `demo_done` for the pay link's business, from the last 30 days, written for the client as `demo_carried`, once; read by
  `lib/agent_store.js` discovery. No migration, and no setup row before a file.
- **Today leads with the item an account stopped buying**, then late, then quiet (`lib/owner_calls.js` RANK; before, by
  issue time), under STOPPED BUYING AN ITEM, and the line names it.
- **The first morning's push and the Monday push** (`lib/owner_mornings.js`, new, run by `scripts/hubris-catchup.mjs`),
  delivered by `lib/owner_push.js` (email when no device takes pushes).
- **"If you use one"** on /offer, /how-it-works (whose "Do I need an AI app?" said yes and named the Ask box that went on
  2026-12-12), the demo's fifth piece, the card-saved page, setup and Settings.

Verified [measured]: `npm test` 1,115 tests, 1,111 pass, 0 fail, 4 skipped (16 new: `lib/own_propose.test.mjs`,
`lib/discovery_carry.test.mjs`, `lib/today_first.test.mjs`, `lib/owner_mornings.test.mjs`). Stills of Today and Yours on
the first morning at 1440x900 and on a 390px phone (`node scripts/owner-still.mjs day-one --out <folder>`), on
Henderson's invented files with one more invented account, Elm Street Grill (`scripts/fixtures/elm_street.mjs`), and
invented demo answers; none scrolls sideways.

Not done: the pay link carries no Meet id, so a business typed differently on the pay link than on the booked Meet
carries nothing (the lists then come from the top items); a demo with no booked Meet saves no answers; a client row made
by the pay link has no `company_name` (the app's welcome then has no business name). The Monday push skips a week when no
kept list shows anybody.

## 2026-12-13: the hindsight test, on the owner's own file and in the demo (fde/hindsight)

Accepted from the offer architect and the red team: cut the owner's invoice file back 90 days, let the same rules name
who was slipping or quiet that day, then show what happened after. docs/build/FDE.md, "The hindsight test", has the
whole of it.

- **`readings` takes `as_of`** ("YYYY-MM-DD" or "N days ago"): every reading as the files stood that day. `lib/model.js`
  `cutAt` leaves out every line, bill, statement line and purchase order after the day, reads a later paid or received
  date as not yet, and drops a later stock count; `tablesOf` applies it whenever asked for an earlier day (before, a paid
  date after the day still showed). The readings also leave out calls issued after it.
- **`readings` `which: ["hindsight"]`** (`lib/hindsight.js`): the summary first ("Of the 2 accounts the rules named on Sep
  1, 2026 (1 slipping, 1 lapsed), 1 (50%) had not ordered again by Nov 30, 2026; of the 34 steady accounts, every one
  ordered again."), each kind apart when both were named, at most 10 named accounts with what each did after and the
  lines it rests on, then how many more. Counts, days and dates only. tools/list went from 12,134 to 12,349 bytes (cap
  12,500).
- **The demo**: "Show hindsight on the sample file" in the presenter puts it on the shared window beside the slides; the
  next arrow key takes it off; the 13 slides are unchanged. Labelled "Hindsight on the sample file · An invented example".
- **Labels**: "Hindsight on your own file" in the connector. The brief's "not a result" is not used: docs/history/HUBRICON.md's
  2026-11-29 rule and `scripts/lib/says-what-it-is.mjs` ban it on client surfaces; the limit is said as what the view rests
  on ("It measures no win-back, and no dollar is credited or promised.").
- **On the store study's public data** (Modeled from public data · Not a client · Not a result;
  `scripts/hindsight-store-study.mjs` on the cached Online Retail II CSV, never committed): at the engine's own cut (Jun 7,
  2011, 185 days), the same 2,444 regulars; the JavaScript rules named 682, of whom 266 (39%) had not ordered again by
  Dec 9, 2011, against 394 of 1,762 steady (22%). The engine named 498: 274 (55%) against 386 of 1,946 (20%). By kind, the
  rules' lapsed: 251 of 467 (54%); slipping: 15 of 215 (7%) [measured, on public data]. The lapsed rule reads lapsing
  about as the engine does; the slipping rule does not on this store. Not changed: a model question for Hagen.

Verified: `npm test`, 1,106 tests, 1,102 pass, 4 skipped, 0 fail, on Node 22.14 (7 tests new: `lib/hindsight.test.mjs`
5, the readings and the demo 1 each, plus checks added to the server's schema test and the connector's honesty test).
`tools/agent_check.py --client` passes on the hindsight answer's first line. No model changed (the rules, the forecast and
the measurement are untouched), so the bench was not run. Not done: hindsight on a booked prospect's own file in the
demo (the demo keeps their totals and finds, never rows); an `as_of` on `query` (the model takes the day; the connector's
query block does not offer it, to keep tools/list small).

## 2026-12-13: the connector costs an owner's AI a third of the tokens (fde/lean-answers)

Hagen, 2026-12-12: "We need to save compute. Especially for clients." In the live test that day, Claude (as an owner's
own AI, through the Anthropic API's MCP connector) answered one request on Henderson's made-up files with seven tool
calls and 100,084 input tokens [measured, Anthropic API usage]. `scripts/mcp-tokens.mjs` (new) runs the connector
in-process on the same fixture, no network, and counts tokens as characters / 4 [inference: a rule of thumb, applied the
same way before and after]: tools/list, the instructions, and the seven calls of the live test.

| What the assistant reads | Before | After |
|---|---|---|
| tools/list (resent every turn) | 4,750 | 3,034 |
| Instructions (resent every turn) | 586 | 280 |
| describe | 3,873 | 610 |
| query items where item contains "fryer" | 353 | 122 |
| try_list fryer-oil watch | 354 | 174 |
| keep_list fryer-oil watch | 371 | 186 |
| readings account Blue Door Catering | 3,330 | 605 |
| readings slipping and stale_prices | 1,139 | 503 |
| ask_for_a_part | 159 | 113 |
| **Total, each once** | **14,915** | **5,627** (−62%) |
| One question as an 8-turn session [inference] | 87,598 | 36,062 (−59%) |

The session line models what the live test paid for: every turn resends tools/list, the instructions and every answer
before it. It gives 87,598 against the measured 100,084; the rest is the assistant's own system prompt, the owner's
words and its own replies [inference]. The answers count the text blocks; structuredContent (protocol 2025-06-18 and
later) is counted apart by the script, since whether an assistant also hands it to the model is the assistant's choice.

What changed, in the order measured (one commit each):
- **One copy of each answer** (`lib/mcp/protocol.js` toolResult): the JSON text block that repeated every structured
  answer is gone; the readable text carries every row and figure, and structuredContent travels from 2025-06-18. This
  departs on purpose from the specification's SHOULD (also return the serialized JSON as text), said in the comment.
  `lib/mcp/text.test.mjs` (new) walks every value of each answer's structuredContent and finds it in the text, for the
  seven calls and twelve more, both clients: what Gemini (text only) reads is the whole answer. To make that true, query
  shows every column and row it returns, readings each find's move and call reference, stock the supplier, on order and
  the draft's quantities, and a row's data cites exactly the lines its text shows. Totals 14,915 → 9,191.
- **describe is short** (`lib/mcp/data.js`): each table in a line (rows, days covered, fields by type, a unit only where
  the name does not say it), what is missing in one line, the lists kept. `describe` with `table` gives one table in
  full, each field with its unit and meaning. 9,191 → 7,803.
- **10 rows by default**: a query without a limit returns 10 (was 50; `lib/model.js` DEFAULT_ROWS), and readings takes
  `limit` (10 by default, 200 at most), each saying how many are left and how to see them. 7,803 → 7,703 (the fixed
  calls ask for few rows; the default matters on the open-ended queries an assistant writes itself).
- **tools/list and instructions say each thing once** (`lib/mcp/server.js`): the instructions keep the rules and drop
  the second list of blocks; descriptions are tighter; keep_list takes try_list's pieces without their descriptions; a
  list's query points at query's own schema (lib/own.js still checks it with checkQuery); a tool's title travels once.
  7,703 → 5,627. The commit message for this step gives 6,218 and 40,790: measured before its last cut, superseded here.

Kept, on purpose: the tool annotations (about 200 tokens a turn; they tell an assistant which blocks only read), the
query example in its description (about 100 tokens; it shows the JSON shape at once), the input caps (maxLength,
maxItems: the server's guard), and the account reading's order lines (most of its 605 tokens; `limit` lowers them).
my_record's text is unchanged but for its two tables, which no longer stop at 25 rows.

Verified: `npm test`, 1,095 pass, 4 skipped, 0 fail, on Node 22.14. Not run: the engine suite (no engine file changed),
a live assistant (no paid API was called). Next: rerun the live test on this branch's preview and compare its usage with
100,084.

## 2026-12-12 (night): the owner app is three tabs, Today, Yours and Settings (fde/three-tabs)

Hagen: "I want it to be clutter-free. Not a ton of tabs, 3 max." Ordering is out ("That's not what they're paying for"),
and the owner's own AI is the only place to ask. The design is the jobs-product-designer agent's, accepted; the full
note is `docs/history/SPEC.md` section 10, "Amended by the founder, 2026-12-12: three tabs".

- **Today**: what needs the owner, each with Yes and Not now and its reason opened in place; the moves inside the house
  rules, folded, with Stop this; one line for the month from the month proof (`lib/owner_month.js`, mirroring
  `golive.month_proof`, counted from `clients.retainer_started_at`); their own lists due today; what is low; the Record
  and the tree at the foot.
- **Yours** (`lib/owner_yours.js`): every list built with their own AI, in their words, with Take it out (new signed-in
  route, `own: { do: "drop" }`); three questions from their own top items; the connection and when it was last used
  (`store.llmState`, from `mcp_log`'s time and tool).
- **Settings**: their AI (the key is made when they press Connect your AI and none is on; no "Make my key"), files, rules,
  plan, alerts.
- **Removed**: Activity, Scorecard and its rings, Bookings (and the stones on the tree), the ordering card and panel and the
  ordering root, the pasted order (`lib/text_order.js`, `lib/owner_text_order.js`), the postal-address request, the Ask
  bar, microphone and find-an-account (`lib/owner_ask.js`; no question is logged now), "Take this over", the developer
  setup lines. Their routes answer 400. Setup's way in is "Open Today →". /privacy and /your-data lost their Ask-box
  sentences; the buyer booking and standing-order emails no longer point to Bookings or a feed; pushes open `#home`.
  `NEVER_SAY` no longer bans "AI": it names only the owner's own (`OWN_AI`). The demo's drawn No is "Not now".

Verified: `npm test`, 1,286 pass, 4 skipped, 0 fail; `node scripts/owner-still.mjs --out <folder>` shot the three rooms
at 1440x900 and on a 390px phone (DevTools emulation, now the script's own way), no sideways scroll. Not run: the engine
suite (no engine file changed). Open: `lib/mcp/server.js` and `lib/mcp/record.js` still say the Record downloads "from
the Scorecard" (it is at the foot of Today), and `lib/owner_mcp.js`'s key note says "Settings, Ask from ChatGPT or
Claude" (the row is "Your AI"): the connector's files, left to its agent.

## 2026-12-12 (night): the connector, cut to nine building blocks (fde/connector-parts)

Hagen: the FDE is the owner's own assistant connected through the MCP connector, "We give them the resources to mold
their business in whatever way they want", and ordering is out as something sold. docs/build/FDE.md, "The connector's
building blocks (2026-12-12)", has the table.

- **One data model** (`lib/model.js`, new): ten tables built from the owner's own files (accounts, buyers, items, dated
  prices, orders, invoice_lines, payments, bills, stock, purchase_orders), each with its fields and units; a JSON query
  (never SQL) with filters, grouping by week or month, counts, sums, medians, a sort and at most 200 rows, each row citing
  its file lines; a query the data does not have is refused with every problem named.
- **The nine blocks** (`lib/mcp/server.js`, version 2.0.0): describe, query, readings, my_record and try_list read;
  keep_list, drop_list, draft and ask_for_a_part write inside Hubricon only. `lib/mcp/data.js`, `readings.js` (was
  hubris.js), `lists.js` (was own.js), `drafts.js` (new), `record.js` (my_record folds the seal check in). A kept list can
  now be any query or reading with a line, not only the eight measures (`lib/own.js`), under the same caps.
- **Removed**: the 13 statement and trades tools, get_call, check_seal, the four distributor tools (now readings),
  todays_orders and every read of the ordering page's orders, make_my_own, my_own, drop_my_own, propose_move, the seven
  prompts, the rules document, the trades instructions, and with them `lib/mcp/{maths,checks,moves,week,check,files,
  proposals}.js`, `lib/checks.js`, `lib/deal.js`, their tests and `scripts/fixtures/mcp/`. tools/list: about 41 KB to
  under 19 KB.
- **Connect steps** (`lib/mcp/keys.js`, `lib/owner_mcp.js`, `scripts/mcp-key.mjs`): Claude, ChatGPT (Plugins, no
  developer mode, on plans that allow custom connectors), Gemini (Connected Apps), any other assistant; no developer lines
  for an owner. The owner app's exports are unchanged.
- **Privacy**: /privacy (#llm) and /your-data say drafts and the words for a part are kept, and until when.
- **Hagen's reader**: `npm run part-asks` lists what owners asked for, in their words.

Verified: `npm test`, 1,112 tests, 1,108 pass, 4 skipped, 0 fail (the drop from 1,308 is the deleted modules' tests).
New tests: every block read-only unless in the write list; a marker planted in client B's data reaches none of client
A's answers through any of the nine, and B's lists and asks stay B's; describe; query on hand-counted rows and on
Henderson's sample, and a bad query refused before any file is read; readings; try_list keeps nothing where keep_list
keeps the same list; draft and ask_for_a_part. Not run: the engine suite (no engine file changed). Written and not
applied: `supabase/migrations/20261212000002_connector_parts.sql` (HAGEN.md). Open: the owner app's screen to see a draft
and tap it out; its connect panel still says "It only reads", which keep_list already made untrue.

## 2026-12-12 (night): ordering off /offer, /how-it-works and the terms (fde/ordering-out)

Hagen: "Get rid of we build the system that takes your orders and keeps your accounts. We are no longer doing that."
"Get rid of the whole ordering thing. That's not what they're paying for. If they want to build that, they can."

- **/offer** (`offer.html`, `scripts/pages-v2.mjs` offerBlocks), on the home page's white space (`assets/home.css`): "Hubricon
  is your forward-deployed engineer. $1,000 a month.", the promise from `data/offer.json`, the one "Book a demo →" and
  what it does; what you get in four lines (it reads your invoices; you connect your own AI, Claude, ChatGPT, Gemini or
  another; it builds what your systems leave out, from shared parts on your invoices; it shows you first); the
  month-by-month price on the one blue band; the close with the button and The terms, Your data, Check our work. 178
  words of its own (cap 180).
- **/how-it-works** (howBlocks): "How Hubricon molds itself to your business."; three steps from the demo on (the demo
  with Hagen; connect your own AI; ask, and keep what fits) and "a month is paid only once it has made you $1,000"; what
  it never does (change your books; send in your name without showing you first; let your AI send or charge), each as
  the terms say it; what makes a month's $1,000, on three of Henderson's invented moves, none about an order (so the
  footer's "the Record on How it works is an invented example" stays true); six questions, the ordering ones gone.
  "Never sends without a tap" is said as "without showing you first": a move inside the house rules goes out after its
  day's stop window with no tap (`lib/agent.js`), the red team's finding in `docs/build/FDE.md`.
- **Removed**: the ordering-page phone (`homePhone`), the five-piece stack (`OFFER_STACK`, `offerStack`), the grade cards
  (`GRADES`, `gradeCards`), the step cards (`stepCards`) and the "For the owner who still answers the phone" band.
- **The terms**: "Three kinds of dollars count" (a tool you no longer pay for, a leak fixed, an account won back); hours
  saved on order entry is gone from that list and from "What you send us". Noted in `HAGEN.md`'s legal read.
- **The engine**: `golive.py` loses `hours_saved` and `TYPED_NOTE`, so `proven_total` and `month_proof` count graded calls
  and directives only and billing matches the terms; `test_golive.py` holds that orders count toward no month, and the
  day-12 counterexample proves its month with landed calls instead of ordering-page hours.
- **Docs**: SPEC 7.2 carries the dated note (and the "four kinds" line in 0.6 and 0.11 says three since today);
  `FDE.md`'s hours-saved row, `DECISIONS.md`, and `COMPETITORS.md` gaps 2 to 5 are marked superseded.

Verified: `npm test`, 1,306 pass, 3 skipped, 0 fail; the engine suite (`uv run pytest -q`), 1,712 passed, 1 skipped; both pages shot at 1440x900 from a
local server and read top to bottom. Not run: the bench (no model changed). Still selling ordering, left alone on
purpose: the demo (`lib/demo.js` BUILT's "Your ordering page", `lib/demo_page.js`, `lib/demo_script.js`), the call script
(`lib/caller.js` THE DEAL, "We build the system that takes your orders and keeps your accounts.", and
`docs/manual/CALLS.md`, `DEMO.md`, `MANUAL.md`), `/start`'s "Let's build your ordering pages." (`lib/start.js`), the owner
app's Infrastructure card, which still counts hours saved as made and kept (`lib/owner_calls.js`), and the ordering-page
paragraphs of the terms, `/privacy` and `/your-data` (held word for word together by `scripts/legal-pages.test.mjs`).

## 2026-12-12 (evening): the home page is the FDE, and the one button is Book a demo (home/fde-only)

Hagen: "The offer now is we are the FDE ... Your business isn't a template, so we don't hand you one ... Get rid of see my
numbers. It should literally only be book a demo ... It needs to be like acquisition.com."

- **The home page** (`index.html`, `scripts/pages-v2.mjs`, `assets/home.css`): four bands. The promise, centred, in his
  words, "creative freedom" on the marker, one "Book a demo →", the terms from `data/offer.json`, and "Your demo is with
  him"; "Other software hands you a template. Hubricon molds itself to your business." with the demo's drawing and its four
  rows; "A forward-deployed engineer works inside your business, and builds around it." with the three steps and the
  Palantir source; creative freedom and the button again, the price line under it, on the paper. The two middle headlines
  are the demo's own slides. The page went from 308 KB to 18 KB: the morning, the math, the offer stack, the steps after
  yes, the sample tree (and `assets/home-tree.js`), the phone and the blue band are gone, with their builders.
- **One button everywhere**: `CALL` is "Book a demo" to `/book`, so the bar on every page changed; the typed-in "See my
  numbers" buttons on the courses, `/case-study`, `/manifesto` and `/lateness` became "Book a demo", and the courses' "Or
  drop your file and Hubris does it in seconds." became "Or have Hubris do it for you, every week." `/offer` and
  `/how-it-works` lost their second "Book a Meet" link, and the lines under their buttons now say what `/book` does.
- **The share picture** (`og.png`, from `scripts/og.html`) says "Your business isn't a template."

Verified: `npm test`, 1,305 pass, 3 skipped, 0 fail; the home page shot at 1440x900 and on a 390px phone (DevTools
emulation), no sideways scroll. Not run: the engine suite (no engine file changed). Open: `/offer` and `/how-it-works`
still lead with ordering; the FDE itself is still to be designed.

## 2026-12-12: the demo around one pain, and the offer as Hagen said it (claude/project-thread-zao7dj, task 18d)

Hagen, 14:25 UTC: "The risk reversal is they don't pay that month unless we do it. We keep working for them no matter
what ... We don't give them money back" and, of the demo, "The only pain point I want it to go after is ... Other
companies don't build themselves around you. We are the FDE. Explain what an FDE is to them on one page."

- **The offer, everywhere.** PR 232's two offer commits (48a65249, 1880dbe4: pages, terms, checkout, the caller, the
  engine's per-month charge) are brought onto the build branch here, its demo commit left out (this PR rebuilds the
  demo). `/offer`'s hand-set band, which the merge kept on the old words, says the month-by-month terms; `/start`'s
  paid-line comment is shorter so the first screen stays inside its 640,000-byte budget.
- **The demo** (`docs/manual/DEMO.md` section 2): thirteen screens. A cover, "Your business isn't a template. So we don't
  hand you one."; discovery about the systems they run on and the gaps those leave (three new questions: where it makes
  them work its way, what they still do by hand, what they'd have built); what an FDE is on one page (Palantir's "one
  customer, many capabilities", sourced in `docs/build/FDE.md`); template software against Hubricon, naming no one,
  with their gaps quoted back and "Creative freedom." said; the five things Hubris builds, each headed "Built around
  you", the fifth "Creative freedom: name the gap in your own words. Hubris builds it on your invoices."; their
  morning; the price; "When you pay" on his terms with "We keep working for you no matter what"; the close. The
  cost-of-waiting screen and the questions that only fed it are gone.

Verified: `npm test` (all Node tests), the engine suite, every screen shot at 1440x900 and on a phone
(`/mnt/project-files/demo-fde/`).

## 2026-12-12: one offer everywhere, no refund (claude/project-thread-35fenm)

Hagen chose "Yes, one offer everywhere": the refund goes, and after the first $1,000 only a month that has made the
client $1,000 is charged (`docs/history/SPEC.md` section 0.11; CLAUDE.md, "Amended by the founder, 2026-12-12").

- **Pages and terms.** The home page, /offer, /how-it-works, /start, /book, /terms, /privacy, the learn pages, the
  demo and the caller script say: "Your first $1,000 starts it. After that, you only pay in a month we've made you
  $1,000." No surface promises money back; `scripts/offer-terms.test.mjs` fails one that does.
- **Billing.** `engine/src/hubricon_engine/golive.py` charges each month after the first once its own moves prove
  $1,000 (one PaymentIntent per month, `billing.charge_month`), marks a month not proven by day 75 after it began free,
  and tells the client once either way. The refund, the day-30 subscription and their letters are gone. A cancel
  detaches the card and refunds nothing.
- **Tests.** `engine/tests/test_golive.py` rewritten for the month charge (47 tests); the money-back counterexamples
  ported to `engine/tests/test_month_charge_counterexamples.py` (21). The call manual (`docs/manual/MANUAL.md`)
  says the new lines.

Verified: engine 1,713 pass. Live charges stay off until Hagen's switch. Open: "Pause for a month" in the terms has no
self-serve button (by hand), and whether signing day is day 0 or day 1 (HAGEN.md).

## 2026-12-12: The demo as a guided slideshow (claude/project-thread-zao7dj)

Hagen: "it's not good enough. That truly looks like the Claude Code simple design ... use human-like design elements instead ... go as a slideshow and actually explain things to them and make it easy for me to be like, this is what this does, this is what that does." Every screen now sits in a deck: who it's for, the eight chapters with the one on screen underlined by a pen line, the five of "What we build" as numbers, and "07 / 12". The screens that show a thing Hubris builds (the app, the five, the morning) carry yellow numbered pins on its parts, and beside it "What you're looking at" says what each part does in one line; the presenter shows the same list under POINT TO. Each offer slide opens with its number circled by hand, the point of its headline in highlighter, a hand-drawn arrow to the thing, and the terms on a taped note. The marker yellow is a new token, `--mark`, for pointing only; money stays blue (BRAND.md, 2026-12-12). The guide's lines are read from the sample's own finds, and the stop-window test caught one that said every move waits for a yes: fixed to "This one waits for your yes".

Verified: `npm test` passes (lib/demo.test.mjs: the deck on every screen, pins and lines agree, the presenter points at the same parts, no money marked). Stills in the project files: `demo-slideshow/`.

## 2026-12-12: The demo's fifth screen, Built your way (claude/project-thread-zao7dj)

Hagen: "I want the demo to show them what makes us different." The fifth piece of the offer, once "Your AI", is "Built your way": the screen shows the owner asking their assistant, in their own words, for "anyone who buys fryer oil and hasn't in two weeks", the plain sentence it became, today's three accounts, and "Saved. It's on your Today every Monday."; then two more asks with their counts. Every trade's sample asks about its own item (welding wire, floor finish, exam gloves...), all 34 worked out by lib/own.js. Their morning gains a "YOURS · MONDAY" line. /offer and the paid page name the fifth piece the same way. Competitors' customisation (HubSpot and Cin7 workflow builders, on paid tiers) is in `docs/build/COMPETITORS.md`.

Verified: `npm test` passes. Stills in the project files: `demo-built-your-way/`.

## 2026-12-12: Your own, through the connector (claude/project-thread-zao7dj)

Hagen: "our MCP can allow them to create their own workflow straight for their business... We allow them to create whatever they need atop of our template." Built first, so the demo shows something real: the owner tells their own Claude or ChatGPT what to keep an eye on, in their words; the connector's new `make_my_own` tries it on their files, reads it back, and saves it; it shows on their Today on the days they chose (`docs/build/OWN.md`). On Henderson's sample, "every Monday, anyone who buys fryer oil and hasn't in two weeks" shows Blue Door Catering, Acme Foods and Garland Road Tex-Mex.

Verified: `npm test` passes, with 11 new tests in `lib/own.test.mjs` and `lib/mcp/own.test.mjs`. The /start byte budget holds: the card reuses the stock card's styles.

Next: the demo's fifth screen on it (task 18b).

## 2026-12-11: What the competitors have, and the item gone quiet (claude/project-thread-35fenm)

Hagen: "research our competitors, seeing what they have, seeing what we should have built out right now that we can build tonight". Pepper, Choco, Fresho, Cut+Dry, BlueCart and Proton were read; the findings, with sources, are in `docs/build/COMPETITORS.md`. Built from them:

- **An item gone quiet** (SPEC 7.4, 3a). An account that still orders but has stopped buying one item it bought again and again is now an attack find, `item_stopped`, with its own note in the owner's name ("I noticed fryer oil hasn't been on your last few orders..."), graded on what comes back above the client's own come-back rate. No sample plants one, so every demo figure is unchanged.
- **Two objections** for the calls, o and q: "We already use Pepper, Choco or an ordering app." and "Our app already reads our texts and emails."

Verified: `npm run t` passes, with 6 new tests in `lib/item_stopped.test.mjs` and the caller's keys checked against its keyboard.

Next: planting an item gone quiet in the samples so the demo shows one (it rebuilds every sample), and the gaps left in COMPETITORS.md.

## 2026-12-11: The stock card on Today (claude/stock-card-today)

Hagen: "You go ahead and build the stock card." Today now shows what's low, the day it is out, and the order to each supplier with "Copy the order"; before a stock count it shows what's selling most and asks for the count through the same file drop. Henderson's fryer oil shows four days left, out around Friday, December 4, with an order to Lone Star Oils that would arrive a week later. Every trade's demo sample was rebuilt (`node scripts/demo-view.mjs`) and shows the card on its own item.

Verified: `npm test` passes (1,215), with 5 new tests in `lib/owner_stock.test.mjs`, including the owner's never-say words. Stills: `docs/review/owner-desktop-stock.png`, `owner-phone-stock.png`.

Next: steps 4 to 6 of the stock plan.

## 2026-12-11: Stock, steps 1 to 3 (claude/project-thread-zao7dj)

Hagen asked what Cin7 does and where it falls short, then chose "Build steps 1 to 3 now". `lib/stock.js` reads what each product sells and to whom (step 1), what's on hand from one stock count plus the bills less the invoices since, and what's running low (step 2), and each supplier's lead time measured from purchase orders, with a draft order per supplier rounded to its case pack and minimum (step 3). It shows through the connector's new `stock` tool (1.12.0), and the owner's file drop stores a stock count and purchase orders as two new kinds (migration not applied). A running-low line is never billed or sealed. Henderson Supply gains two invented files from a separate seed: fryer oil is planted four days from running out, from a supplier that quotes 5 days and takes about 10. Details in `docs/build/STOCK.md`.

Verified: `npm test` passes, with 11 new tests in `lib/stock.test.mjs`, one in `lib/mcp/hubris.test.mjs` and two file kinds in `lib/owner.test.mjs`.

Next: a stock card on Today, then steps 4 to 6.

## 2026-12-09: /how-it-works tells a distributor's story (ui/hiw-path)

A $50M distributor said the site "doesn't even make sense", and /how-it-works, in the nav of every page, still told the referee's story to an A/C shop. It is rebuilt for a wholesale distributor or a maker selling to businesses. The wording is by best judgment on Hagen's 2026-12-09 "do the pages that matter", and his to reverse.

- **The hero.** "Your invoices in. Your ordering system out." What Hubris does in two sentences, "See my numbers →" with "Book a Meet" beside it, the promise under them, and Henderson Supply's ordering page on a phone, labelled "An invented example".
- **Three steps.** On the call: send your invoice export. The same day: Hubris builds your system. Every morning: you decide. Each says only what the code does.
- **The Record.** Each move is written down with what Hubris expects from it before it goes out, then checked on the owner's own numbers over the 30 days after; the first 30 days' moves decide the money back. Shown on three of Henderson's own moves from `assets/demo-henderson.json`, labelled, none saying what it made.
- **The grades.** The three kinds Hubris's moves are sealed with (direct, price realised, attributable, by the Scorecard's names), in place of the referee's four. A test holds the list to the finds' own grades.
- **Who it is for, six questions, the close.** "Reads every call before it reaches you" is gone; the founder "sets it up with you, on the call". The questions are a distributor owner's (accounting software, what customers see, texts and calls, what goes out without them, cost and money back, cancelling), every figure `data/offer.json`'s. The close is "See what Hubris would build from your invoices."
- **Gone from this page.** The layer stack, the A/C shop's Record, the check as a terminal (/verify stays in the Trust menu) and "See which one paid." The old page and its build code are in `archive/`.

- **After the first fresh grader** (desktop 4, 4, 4, 4 and Converts 3; phone 3s): the hero says what the button does ("Drop in your invoice export and see which accounts are slipping, in your browser. No charge.") over the promise; the Record ends on its own "See my numbers →"; the grades are headed "Every dollar we count, you can find in your own books." with the rules as short sentences; the founder card has its own label, "Who you work with"; the cost question is open by default; on a phone the section headings sit left. The grader's header changes reach every page and stay out of this PR.

Verified: `npm test` passes. The page was rendered on desktop and phone and checked.

Next: /start.

## 2026-12-09: Settings puts what needs the owner first (ui/app-settings)

On Hagen's "make it as easy as possible for them to tailor hubris to their needs", fresh screenshot graders scored the app's Settings screen three times, on desktop and phone. Settings was redrawn between rounds. All of it is by best judgment and Hagen's to reverse.

- **NEEDS YOU comes first.** Each row has what it changes and its button. A stale or unreadable file shows "Last file 12 days ago, 7,195 lines. Until the new one is in, Hubris works from that one." with Send the new file. A tool still charging shows "$499 a month on your bank statement. Hubris could do it instead." with Save $499 a month. That button is the old "Take this over", with the same two sentences and yes opened in place. A missing postal address has "Add it", which jumps to its field.
- **The source plates say status only.** On desktop they are two columns of one-line rows; on a phone the label sits over its value. Dashed means "add" and nothing else.
- **Rules sit beside the plan,** with Alerts and ChatGPT or Claude below; on a phone they are one column. The ChatGPT or Claude card says when it was connected. Cancel is a quiet link under Update card and Pause, and it is always there.
- **Plain words.** The alerts sentence no longer says "rosette", its text is darker, and the Home Screen tip is a link.
- **Budget kept.** The stylesheet stays inside /start's byte budget: rules that repeated the base ones were cut, and the budget was not raised.

Scores:
- Round 2: phone at 4 on every score but Converts (3); desktop at 3 on Layout and Converts.
- Round 3: it marked the phone down on Layout, Polish and Phone with no phone change between rounds. The cheap, clearly better fixes from it are in.

Kept by judgment:
- The short blue mark on the current tab is in SPEC section 10 ("a short blue rule").
- Pause for a month stays a button. It is a term of the plan.
- The plates still list every source, including the ones in NEEDS YOU, because they are the whole list.

Verified: `npm test` passes (1,196). The demo's sample screens are regenerated, and every `docs/review/owner-*.png` still is re-rendered.

Next: /how-it-works, then /start.

## 2026-12-09: Today, the app's first screen, redrawn for the first open and the phone (ui/app-today)

On Hagen's "make it as easy as possible for them to tailor hubris to their needs", fresh screenshot graders scored the app's Today screen five times: desktop and phone, the first open and a normal morning. The screen was redrawn between rounds. All of it is by best judgment and Hagen's to reverse.

- **The first open makes one ask.** The top line is "First, turn on your ordering page below."
- **The card leads with the outcome.** The ordering-page card is the screen's one big card. Its headline is "Your customers order in two taps, not a phone call.", with the sample buyer's phone beside it and a full-width button. Under the button: "Nothing goes to anyone until you send a link." and what comes next. The moves under it are headed "THEN, WAITING FOR YOUR YES" and numbered ("1 of 5").
- **The range says whose it is.** Each move says "Hubris expects $1,695 to $3,390…", because the note under it speaks in the owner's name. The demo already said it that way, so its rewrite is gone.
- **Desktop uses the full width.** Each move puts its note beside it, and the paste panel puts its example beside the box. The link list stays at 46rem.
- **Phone.** The sample page is drawn at four-fifths size. Every Yes, No and Send button and the tree's controls are at least 44px. Long account names stay on one line, so the buttons line up. The tree's turned-off controls are dashed and readable.
- **The tree has a heading,** "Your customers".

Scores: round 4 had every desktop cell at 4 and four phone cells at 3. Those phone cells are fixed above. Round 5 then marked Converts 3 everywhere, with a different list of reasons. Those are fixed where they were cheap and clearly better (the outcome headline, one ask, the promise under the button, "Hubris expects").

Settled by judgment rather than another round:
- Graders asked to rename Yes, drop the Ask bar and recolour the pulse. The founder fixed all three, so they stayed.
- Round 4 asked for long names to truncate and round 5 asked for them to wrap. They truncate, with the full name on hover.
- The tree keeps its own phone drawing, with names at 13px on screen. Spacing its labels on a phone is a separate job.

Verified: `npm test` passes (1,196). Every `docs/review/owner-*.png` still is re-rendered, with two new ones: `owner-desktop-live-whole.png` and `owner-phone-live-whole.png`.

Next: Settings (the Wiring), then /how-it-works and /start.

2026-12-09 · demo · The demo's last five screens (the morning, the price, the money back, the cost of waiting, the close) graded 4 of 5 or better (this pull request)
Screens 8 to 12 of the Meet's demo are the morning Hubris leaves, the price, the money back, what a quiet account costs,
and the close. They now carry the same bar as screens 3 to 7: every score at least 4 of 5, graded by a fresh agent from
screenshots alone. The morning shows the overnight order's own first lines. The price card sets the prospect's own figure
beside Hubricon's $1,000 and ends on what is left over ("One good account covers Hubricon, with about $500 a month
over."). The money back is one promise beside a four-stop timeline (today, days 1 to 30, days 31 to 60, by day 75), with
its two endings under the day-75 question; the saved card says it is charged again only once $1,000 is proven. The cost
of waiting draws one quiet account and Hubricon's fee in blocks of the same money ("Each block is about $346: a week of
one quiet account."). The close puts the terms under the button in three short lines (today $1,000; all of it back,
automatically, by day 75 if the first 30 days don't make it; once they do, $1,000 a month from that day, never before
day 30), then the one step that's needed and the ordering pages it builds, with a picture of one labelled "An invented
example". The bank, the bills and the rules wait for setup itself. The terms are unchanged.
Judgment call: graders kept changing their minds on screen 9's look (4 for three rounds, then 3 with nothing changed);
it was settled by judgment, not redrawn again.
Verified: npm test (all pass), the demo and Meet tests, screenshots at 1440 and 390 graded by a fresh grader each round
(round 22: every cell 4 or above except screen 9's look; screen 10's layout fixed after it), the stills in docs/review.
Next: the app's Today and Settings, then /how-it-works and /start.

2026-12-09 · setup · The owner app's first screen asks for one file and shows what Hubris built from it (this pull request)
After paying, setup is where the owner tailors Hubris (Hagen, 2026-12-09: "make it as easy as possible for them to
tailor hubris to their needs"). It graded under 4 because it opened on three equal steps and said nothing of what each
gave. It now leads with the outcome ("Your ordering page for every customer, built from your invoices."). Its one filled
button chooses the invoice export, marked NEEDED, with the export steps for their system open under it. "Your bank and
bills" and "Your rules" sit under "LATER, IF YOU LIKE", each saying what it adds. Once the invoices are in, the headline
says how many customers have a page ("Your ordering page is ready for 40 customers."), with "Turn on your ordering page →"
under it. One card shows what Hubris has, what it built (customers, items, the account gone quiet, one customer's page as
their phone shows it) and, once the bank and bills are in, what it found. Beside it are the three things to do once it's
on. The welcome email, the manual, the demo's after-the-yes steps, HAGEN.md, SPEC and DECISIONS follow. Nothing is
charged or sent differently; the terms are unchanged.
Verified: npm test (all pass), the owner tests, screenshots at 1440 and 390 graded by a fresh grader each round (round 18:
no cell below 4), the stills in docs/review.
Next: the demo's close slide showing setup as the owner will see it, then Today and Settings.

2026-12-09 · demo · The five screens of what Hubris builds graded 4 of 5 or better on every score (this pull request)
The Meet's demo walks the prospect through the five things Hubris builds for them (screens 3 to 7). Hagen's bar, after
a $50M distributor said the site did not make sense: every screen at least 4 of 5 on all seven scores, each graded by a
fresh agent from screenshots alone, the seventh being whether the best-converting founders would ship it, and never by
changing the price or terms. Over 40 graded rounds: each screen leads with what the owner gets in their own words and
shows the thing itself. The win-back and price notes open one account at a time, each with its money first in a serif
sentence ("Cedar Creek Café is still on last year's prices: about $235 a month left on the table."), the sample label on the
card's edge; the late payer on screen 5 is folded to its one line, its note a tap away. The Record (screen 6) is one
entry in three numbered rows, in time order: what Hubris writes down before the note goes out ($1,695 to $3,390 more in
orders), what is counted on day 30 ($2,500 more than Acme Foods would have ordered on its own), and what it does against
the $1,000 (covers it), with where "on its own" comes from (the owner's own invoices) under the count; then one flat
track from $0 with the $1,000 marked and what was counted inside the estimate, and a key for every mark. Screen 3 says the file's orders a week under the order as it
lands. On a
small phone the customer's ordering page keeps a slim device frame, so its button reads as theirs, not the demo's. The promise sits on a quiet band above the Next button on screens 6 and 7, led by
"This is how your first 30 days are counted." and "All five, on these terms.". The demo's own styles moved to
assets/demo.css. Every sample is labelled an invented example; the terms are unchanged.
Verified: npm test, the demo tests (lib/demo.test.mjs pins each screen's words, the Record's arithmetic against
lib/calls.js and lib/forest.js, and that nothing on it is said to have landed), the last fresh grader's table.
Next: setup (the owner app's first screen after paying), then the demo's close slide showing it.

2026-12-09 · after paying · The paid screen names the outcome, its dates and what Hubris builds (this pull request)
The first screen of the path after paying graded 3 on every score: the headline and button said "tree", which means
nothing to a distributor's owner, the line under the button was hard to read, the right half was empty and nothing said
which steps were needed. A distributor's paid screen now reads "You're in. Let's build your ordering pages." with one
button, "Set up Hubris". Under the headline, the first month with its dates, from the day the card was saved: "$1,000 paid
on December 9, 2026. What Hubris sends out by January 8, 2027 decides your first month: if it doesn't make you $1,000,
your $1,000 comes back, by February 22, 2027 at the latest." (the terms of SPEC section 0.6, days 30 and 75, unchanged).
The line under the button: "invoices.csv goes with you: pressing the button sends its 7,195 lines to your account, so
step 1 is done for you." Steps 02 and 03 say Optional, and "Only step 1 is needed to start." Beside them, "What Hubris
builds from your invoices", the demo's five in its words (lib/demo.js BUILT). The dated line and the five come from
lib/paid.js, fetched only once the card is saved, so /start's first screen stays inside its budget (639,617 of 640,000
bytes; the paid branch's notes moved into lib/paid.js to make room).
Verified: npm test (1,193 pass), the budget check, node scripts/close-walk.mjs (22 of 22 steps).
Next: setup in the owner app (01 sales, 02 bank, 03 rules), the first open, Today and Settings, graded together.

2026-12-09 · site · /offer redrawn, graded 4 of 5 or better on all seven scores (this pull request)
By best judgment on Hagen's instruction (SPEC.md section 0.8, dated 2026-12-09, his to reverse). The price and the
terms are unchanged; only how they are shown. The headline is the deal, "Orders taken. Accounts kept. $1,000 a month.",
with the promise under it, the main button, "Book a Meet" as a quiet link, and what the next page asks and gives ("Next:
drop in your invoice export and see who's slipping. No charge."). Beside it, Henderson Supply's ordering page on a
customer's phone, labelled "An invented example". Then Included, the five things Hubris builds by their titles in
lib/demo.js with one line each; the blue band "Your first 30 days decide it." with today, days 1 to 30 and the two
outcomes side by side; and the close, whose links point at where each promise is written (the terms, your data, check
our work). The old page and its build code moved to archive/. The drawn phone screen is counted out of the 180 words
like the other drawn screens; the page reads 179.
Verified: npm test (1,193 pass); fresh graders on screenshots at 1440 and 390 wide: round 3 had Converts at 3, round 4
scored 4 on all seven. Round 5 took two of its small suggestions (a chat icon for Your AI, "Then $1,000 a month from that
day" so month one doesn't read as charged twice), checked by eye.
Next: the demo, then how-it-works and the rest. Toward 5 here, for later: one card style for Included and the close, and
the band's headline centred on a phone.

2026-12-09 · site · /book books with no file, and its no-file screens graded 4 of 5 or better (this pull request)
Hagen's bar from 2026-12-08 adds a seventh score, Converts: if the best-converting founders would not ship it, it is not
a 4. By best judgment on his instruction (SPEC.md section 14.3, amended 2026-12-08, his to reverse), the invoice export
on /book is optional: the best booking pages ask for nothing before the time, and an owner whose export sits on another
computer was being turned away. A booking needs the time, a first name, the business and an email; the rest sits under
"More about you". With no file, Hagen's push says so, the call runs on the sample of their trade, and the booked screen
asks for the file before what happens next: on a computer a drop box with a solid "Add my invoice file", the labelled
example of what it turns into, and where to find the export; on a phone which file it is, a solid "Email yourself the
upload link", where to find it, then "Or add it from this phone". A file dropped there goes onto that Meet by its own
token. Hagen's card on that screen says what the file changes and leads back to it; nothing else sends the visitor away.
Verified: npm test (1,193 pass); fresh graders on screenshots at 1440 and 390 wide, every one of the seven scores 4 or
above: booked with no file (4.0 desktop, 4.0 phone) and then with a file added (4.3, 4.2). The added-state screenshots
read a file renamed and rescaled from the sample, so a grader can't take the reading for the example's own figures.
Next: the demo, then /offer, how-it-works and the rest. Toward 5 here, for later: Hagen's photo in place of the "HS"
badge if he wants his face on it (the founder stays off camera until he says so), a reason line under each account of
the labelled example, and the drop box's help beside it on a computer.

2026-12-08 · home page · Every cell at 4: the hero beside the page Hubricon builds, the owner's morning shown, and what happens after yes (this pull request)
A prospect at a $50M distributor said the site didn't make sense. Graded by fresh screenshot graders on seven scores
(Modern, Clarity, Layout, Polish, Phone, Task flow and Converts: would the best-converting founders do it this way),
the home page went from Clarity 3 and Converts 3 to 4 on every score at both widths, in four rounds:
- The hero is split: the pitch, the promise, the two buttons and a line saying what "See my numbers" does on the
  left; Henderson Supply's ordering page on a customer's phone on the right (lib/order_page.js on the sample's own
  last order, inert, labelled An invented example).
- "Your morning, once it's built." shows the owner's first screen of the day beside its lines: the greeting and the
  first move of each kind waiting for a yes, its note in the owner's name, as /app draws it on the same sample
  (lib/owner_page.js waitingMoves; SPEC 14.1 item 3, amended and dated). Hubris is named as Hubricon's software
  where it first appears.
- A new band, "After you say yes." (SPEC 14.1 item 3b, CLAUDE.md and BRAND.md): three steps (pay and add the export,
  Hubris drafts each move for a yes or a skip, each move graded with the promise), the days and dollars
  data/offer.json's, then the button and the price line.
- The tree says what it draws ("Each branch is a customer, with what it bought in the last year in blue. The roots
  are the files and tools the business runs on."), its stops speak plainly, the button follows it, the desktop
  names six accounts so no two banners touch, and on a phone the stops are chips above it.
- The sections sit one even step apart, and on a phone a section's lines read from the left.
Verified: npm test (all pass), screenshots at 1440 and 390 graded by a fresh grader each round.
Not done (toward 5): the price shown in the hero, the tree's stops above it on desktop, step 3's promise said once.

2026-12-08 · see my numbers · The total from your own file says what it is for (this pull request)
On /start, the sample's total already read "to win back, found in the invoices of Henderson Supply, an invented
distributor", but a dropped file's total read only "found in the file you just dropped". A grader scoring how the page
converts said the owner's own figure should say what it is for at least as plainly as the sample's. It now reads "to win
back, found in the file you just dropped. An estimate, from the lines listed below." (lib/found.js UNDER; SPEC section
14.2 item 3, amended and dated). The /start first screen is 639,918 of 640,000 bytes.
Verified: npm test (1,192 pass), the budget check.

2026-12-08 · first run · A late account's reason reads as two facts the owner can check (this pull request)
On /book and /start, Acme Foods' reason read "Acme Foods is 9 days late on its usual order. It orders every 9 days,
about $2,095." Two nines in a row read like a template bug to a grader. It now reads "Acme Foods orders every 9 days,
about $2,095 each time. Its last order came 18 days ago.", the same two facts the home page's tree stop gives, and both
can be checked in the owner's own books. lib/firstrun.js no longer computes the days late; the 34 trade samples, the
Account Rhythm lesson's figures and its worksheet were rebuilt from it. The /start first screen is 48 bytes lighter
(639,905 of 640,000).
Verified: npm test (1,192 pass), the firstrun test pins the new sentence against Henderson's golden file.
Next: /book's no-file booking (open), then the home page.

2026-12-08 · site · /book and /start graded 4 of 5 or better on every design score (this pull request)
On a cold call the owner of a $50M distributor said the site did not make sense, /book looked ugly and not like a modern
website, and the invoice drop was badly designed. Hagen set the bar: every page at least 4 of 5 on all six design scores
(modern feel, clarity, layout, polish, phone, task flow), each graded by a fresh agent from screenshots alone, and never
by changing the price or terms. /book now reads like a scheduler: Hagen and what the 20 minutes cover on the left, the
next five weekdays with their dates and open times on the right (bookTimes in lib/book.js takes a max, and the server
accepts the same 30 times the page offers). Before a file, its file step shows Henderson Supply's figures, labelled an
invented example, until the visitor's own range and biggest three take their place; a phone sees "Email yourself this
page" first. The booked screen says where the invite goes, where to write if it is wrong or late, what happens next,
and that the file stayed in the browser. On /start the total and the pay panel sit side by side, the tree names the
three finds first with what each bought in the file's last 12 months (opt-in bought, gap and ground in lib/tree.js),
and the page ends on the price band. The sample has a sticky band ("An invented example", then "Choose your own file"),
the QuickBooks report to export, the sample file to download (samples/, the test fixture unchanged, which a test
checks) and, on a phone, a link to email the page to the computer that has the export. The new styles live in
assets/book.css and assets/found.css, which the first screen never loads: the /start first screen is 639,953 of its
640,000 bytes.
Verified: npm test (1,192 pass); fresh graders on screenshots at 1440 and 390 wide, every score 4 or above: /book as
it opens, filled in and booked (overall 4.0, 4.2, 4.0); /start with a file read (3.9 overall) and on the sample with no
file at hand (4.0 overall); its drop and paid states graded all 4s earlier in this pull request and changed since only in a
few words.
Next: the home page, then demo, offer, how-it-works and the rest, each to 4 on every score. Two for Hagen: whether
/book may book without a file; and the weekly line beside the yearly range, which SPEC.md words as it stands: it counts
all of a late account's usual orders while the range counts a quarter to a half coming back, so $1,620 a week reads
as more than $61,000 a year.

2026-12-08 · first run · A slow payer's half day reads "about 59 days" (#209)
The slow payer line takes the middle of an account's last six paid invoices, and the middle of six can fall on a half
day. Sixteen of the thirty-four samples said "pays in 58.5 days on 30-day terms" on the demo's prices and payments
screen, and the owner's Today reads the same line from lib/firstrun.js. Nobody says a half day. Whole days still read as
they are ("pays in 57 days"); a half day now reads as about the next whole one ("pays in about 59 days"), as SPEC.md
section 6 already words it for Northside Grill. Only the words change: the days, the money tied up and the rule are the
same.
Verified: npm test, with a test in lib/firstrun.test.mjs (Henderson's whole days read as they are; six invoices paid in
58 and 59 days read "about 59 days"); the sixteen demo files rebuilt, and their docs/review/demo-*-05-defense.png taken
again and looked at.
Next: aircraft parts and wood products makers, in order of lead count.

2026-12-08 · demo · Concrete, stone, door, pallet and foam makers see the nearest sample (#208)
Nineteen leads on the Texas list of 5 December make goods whose buyers an existing sample already sells to, and were
shown Henderson Supply's food. Makers of wood windows and doors (2, NAICS 321911), ready-mix concrete (5, 327320),
concrete products (2, 327390) and cut stone (3, 327991) sell to builders and contractors, as Whitcombe Building Supply
does: they now see Whitcombe. Pallet and crate makers (3, 321920) sell to warehouses, as Thibodeaux Paper & Packaging
does: they now see Thibodeaux. Foam makers (3, 326150) and the one plastic and rubber maker NAICS gives no finer code
(326) now see Larkin Plastics Supply, as "plastic products" makers already do. No new sample: three lines in
lib/trades.js. The demo is now told in the lead's own trade, or the nearest one, to 2,135 of the 2,247.
Verified: npm test.
Next: half days in the slow payer line read as a person would say them.

2026-12-08 · demo · Toy and hobby wholesalers are the thirty-fourth trade (#207)
Toy and hobby wholesalers are next on the Texas list by count: 9 of the 2,247 leads on the list of 5 December, all
under "toys" (NAICS 423920: toy and hobby goods wholesalers). With the thirty-three before it, the demo is now told in the
lead's own trade, or the nearest one, to 2,116 of them. Saenz Toy & Hobby (invented, Harlingen) sells by line: plush,
blocks, dinosaurs, bubbles, puzzles, board and card games, science kits, remote control cars and kites to toy stores;
model car kits, paints, glue, science kits, puzzles, card games and dice to hobby shops; board games, card games, dice,
puzzles and paints to game stores; plush, sand buckets, kites, bubbles, dinosaurs, stickers and squishy toys to souvenir
shops; puzzles, games, crayons, stickers, plush and science kits to bookstores; checkout toys to pharmacies; prize-box
toys and stickers to children's dentists. Harlingen Toy Box slipping, Brownsville Hobby Shop lapsed, three accounts on
last year's prices, McAllen Game Den paying late, and Joe's Toy Shop's ordering page suggesting the card games its
neighbours buy (`toystores` in lib/attack.js KIND_GROUPS).
Verified: npm test; `--names` passes for toys, with the suggestion and Repeat last order on the phone;
docs/review/demo-toys-*.png looked at.
Next: aircraft parts and wood products makers, in order of lead count.

2026-12-08 · demo · Lab and field suppliers are the thirty-third trade (#206)
Professional equipment wholesalers are next on the Texas list by count: 13 of the 2,247 leads on the list of
5 December, all under "professional equipment" (NAICS 423490, which takes in lab, scientific and surveying supply
houses). With the thirty-two before it and the furniture and accessory mapping, the demo is now told in the lead's own
trade, or the nearest one, to 2,107 of them. Stroud Lab & Field Supply (invented, San Angelo) sells by line: pipette
tips, sample bottles, beakers, buffer, filter paper, wipes, gloves, lab coats and distilled water to environmental, water
and testing labs; beakers, test tubes, slides, goggles, coats and gloves to school districts; bottles, buffer, filter
paper, gloves and water to water utilities; survey lath, marking paint, flagging tape, survey nails and goggles to land
surveyors; evidence bags, evidence tape, gloves and wipes to police departments. San Angelo Water Lab slipping, Sonora
ISD lapsed, three accounts on last year's prices, Mertzon Environmental Lab paying late, and Joe's Testing Lab's ordering
page suggesting the pipette tips its neighbours buy (`labs` in lib/attack.js KIND_GROUPS).
Verified: npm test; `--names` passes for labsupply, with the suggestion and Repeat last order on the phone;
docs/review/demo-labsupply-*.png looked at.
Next: stone, clay and glass makers, then toys, in order of lead count.

2026-12-08 · demo · Furniture makers see the furnishings sample, accessory makers the apparel one (#205)
Eleven leads on the Texas list of 5 December make goods two samples already sell: furniture makers ("furniture and
fixtures" 6, "upholstered furniture" 2, "wood furniture" 1, the names criteria.py gives NAICS 337, 337121 and 337122)
and apparel accessory makers ("apparel accessories" 2, NAICS 315990). They were shown Henderson Supply's food. Now
furniture makers see Ybarra Home Furnishings, which sells furniture, blinds, linens, rugs and lamps to apartments, hotels,
furniture stores and designers, and accessory makers see Castellano Apparel Wholesale, which sells belts, buckles, bandanas and caps. Plastics
already does the same for "plastic products" makers. No new sample: two lines in lib/trades.js. The demo is now told in
the lead's own trade, or the nearest one, to 2,094 of the 2,247.
Verified: npm test.
Next: professional equipment, in order of lead count.

2026-12-08 · demo · Ironwork and metal building makers are the thirty-second trade (#204)
Ironwork, metal door and metal building makers are next on the Texas list by count: 18 of the 2,247 leads on the list
of 5 December (ornamental metalwork 8, metal doors and windows 6, metal buildings 4). With the thirty-one before it, the demo is now told in its own trade to 2,083 of them. Brandt
Iron Works (invented, Texarkana) sells by line: gate panels, pickets, posts, post caps, hinges and latches to fence
companies, gate installers and ranch supply stores; handrail kits, security doors, window guards and steel door and window
frames to builders and remodelers; hollow metal doors, frames, handrails and screws to general contractors; gate panels,
posts, hardware, roof panels, purlins and trim to ranches; carport kits, roof panels, purlins, trim, anchors and screws to
carport dealers. Texarkana Fence Co slipping, New Boston Builders lapsed, three accounts on last year's prices, Linden
Remodeling paying late, and Joe's Fence Co's ordering page suggesting the post caps its neighbours buy (`fencers` in
lib/attack.js KIND_GROUPS).
Verified: npm test; `--names` passes for ironworks, with the suggestion and Repeat last order on the phone;
docs/review/demo-ironworks-*.png looked at.
Next: professional equipment, in order of lead count.

2026-12-08 · demo · Appliance suppliers are the thirty-first trade (#203)
Appliances are next on the Texas list by count: 13 of the 2,247 leads on the list of 5 December, all under
"appliances" (NAICS 423620: household appliance wholesalers). With the thirty before it, the demo is now told in its own
trade to 2,065 of them. Lindgren Appliance Supply (invented, Amarillo) sells by line: ranges, refrigerators,
dishwashers, range hoods, drip pans, coil burners, bake elements, water filters and door gaskets to apartment
communities, property managers and student housing; ranges, refrigerators, dishwashers, microwaves, hoods and dryer vent
kits to builders and remodelers; belts, igniters, elements, gaskets, pumps, ice makers, filters and hoses to repair
shops; appliances, hoses and vent kits to appliance stores; washers, dryers, belts, pumps, hoses and vent kits to
laundromats. Soncy Road Apartments slipping, Pampa Appliance Repair lapsed, three accounts on last year's prices,
Dalhart Remodeling paying late, and Joe's Rent Houses' ordering page suggesting the drip pans its neighbours buy (the
`apartments` group already in lib/attack.js KIND_GROUPS). "Joe's Rentals" became Joe's Rent Houses and MAKE_READY became
UNIT_TURN: the furnishings sample has the one and another trade declares the other.
Verified: npm test; `--names` passes for appliances, with the suggestion and Repeat last order on the phone;
docs/review/demo-appliances-*.png looked at.
Next: metal building products, then professional equipment, in order of lead count.

2026-12-08 · demo · Valve and fitting makers are the thirtieth trade (#202)
Valve, fitting and fastener makers are next on the Texas list by count: 16 of the 2,247 leads on the list of 5
December (industrial valves 9, pipe fittings 4, bolts and fasteners 3). With the twenty-nine before it, the demo is now told in its own trade to 2,052 of them. Rasmussen
Valve & Fitting (invented, Victoria) sells by line: ball, gate and check valves, weld neck flanges, studs, nuts, gaskets,
hammer unions and valve repair kits to pipeline, saltwater disposal and pressure pumping companies; needle and plug
valves, hammer unions, nipples, unions and swages to well service, oilfield service and pump companies; butterfly, gate
and check valves, gaskets, studs and anchor bolts to water utilities; valves, flanges, elbows, studs and gaskets to
chemical plants and refineries; valves, nipples, unions, elbows, U-bolts and anchor bolts to supply houses. Karnes City
Pipeline Co slipping, Cuero Well Service lapsed, three accounts on last year's prices, Kenedy Oilfield Services paying
late, and Joe's Saltwater Disposal's ordering page suggesting the valve repair kits its neighbours buy (the `midstream`
group already in lib/attack.js KIND_GROUPS). The profile's constant is VALVEMAKERS: VALVES is another trade's line.
Verified: npm test; `--names` passes for valves, with the suggestion and Repeat last order on the phone;
docs/review/demo-valves-*.png looked at.
Next: appliances, in order of lead count.

2026-12-08 · demo · Beer, wine and spirits are the twenty-ninth trade (#201)
Drinks are next on the Texas list by count: 17 of the 2,247 leads on the list of 5 December (wine 6, beer 5, wine and spirits 3, spirits 2, craft beer 1). Some are
distributors and some make what they sell. With the twenty-eight before it, the demo is now told in its own trade to
2,036 of them. Vogel Beverage Co (invented, Fredericksburg) sells by line:
lager and IPA kegs, cans, hard seltzer, vodka, whiskey, tequila, margarita mix, tonic and lime juice to bars, icehouses
and dance halls; wine, sparkling wine and spirits to liquor stores; cans and box wine to corner stores; cans and wine to
grocers; cans, wine, tequila and margarita mix to restaurants; sparkling wine, wine, kegs and vodka to event venues;
cans, seltzer and spirits to golf clubs. Kerrville Dance Hall slipping, Boerne Package Store lapsed, three accounts on
last year's prices, Marble Falls Golf Club paying late, and Joe's Icehouse's ordering page suggesting the hard seltzer
its neighbours buy (`taverns` in lib/attack.js KIND_GROUPS).
Verified: npm test; `--names` passes for beverage, with the suggestion and Repeat last order on the phone;
docs/review/demo-beverage-*.png looked at.
Next: valve, fitting and fastener makers, then appliances, in order of lead count.

2026-12-08 · demo · Office suppliers are the twenty-eighth trade (#200)
Office supplies and equipment are next on the Texas list by count: 20 of the 2,247 leads on the list of 5 December
(office equipment 10, office supplies 9, office and art supplies 1). With the twenty-seven before it, the demo is now told in its own trade to 2,019 of them. Whitfield Office
Products (invented, Wichita Falls) sells by line: copy paper, legal pads, folders, envelopes, toner, binders and
shredder bags to law firms; paper, folders, toner, calculator rolls and shredder bags to accountants; paper, labels,
toner and shredder bags to insurance agencies; paper, labels, toner and coffee pods to dental offices; color toner, ink,
envelopes and labels to churches and real estate offices; paper, color toner, ink, drum units and staples to schools;
folders, binders and staples to title companies. Electra Law Office slipping, Vernon ISD Admin lapsed, three accounts on
last year's prices, Archer City Insurance Agency paying late, and Joe's Tax Service's ordering page suggesting the
shredder bags its neighbours buy (`practices` in lib/attack.js KIND_GROUPS).
Verified: npm test; `--names` passes for office, with the suggestion and Repeat last order on the phone;
docs/review/demo-office-*.png looked at.
Next: stone, vehicles, professional equipment and appliances, in order of lead count.

2026-12-08 · demo · Food makers are the twenty-seventh trade (#199)
The food makers on the Texas list are spread over small categories, and together they are the largest group still told
in Henderson's trade: 36 of the 2,247 leads on the list of 5 December (coffee and tea 10, bread and baked goods 7, spices and seasonings 5, prepared foods 4, chocolate candy 3, food products 3, and one each of candy, processed meats, canned and preserved foods and frozen food products). Henderson is a distributor; these
leads make what they sell. With the twenty-six before it, the demo is now told in its own trade to 1,999 of them.
Ocampo Foods (invented, Lockhart) roasts coffee, bakes kolaches, buns and bread, blends rubs and seasonings, cooks sauces
and candies pecans, and sells by line: brisket rub, buns, Texas toast, chili powder, sauces and tea to barbecue joints
and smokehouses; rubs, seasonings and sauces to meat markets; coffee, cold brew, kolaches, pan dulce and pralines to
coffee houses; seasonings, chips, hot sauce and pan dulce to taquerias; coffee, bread, rubs, sauces, chips and pecans to
grocers; and their own lines to caterers, gift shops and office coffee rooms. Luling Smokehouse slipping, Bastrop Coffee
House lapsed, three accounts on last year's prices, Elgin Taqueria paying late, and Joe's Barbecue's ordering page
suggesting the brisket rub its neighbours buy (`pitmasters` in lib/attack.js KIND_GROUPS). The categories are the
makers' NAICS names that criteria.py writes. Pet food, ice cream and drinks are left out: their makers sell to pet
stores, freezers and distributors, not to these customers.
Verified: npm test; `--names` passes for foodmakers, with the suggestion and Repeat last order on the phone;
docs/review/demo-foodmakers-*.png looked at.
Next: office equipment and supplies, in order of lead count.

2026-12-08 · demo · Apparel wholesalers are the twenty-sixth trade (#198)
Apparel is next on the Texas list by count: 14 of the 2,247 leads on the list of 5 December, all under "apparel".
With the twenty-five before it, the demo is now told in its own trade to 1,963 of them. Castellano Apparel Wholesale
(invented, El Paso) sells by line: dresses, knit tops, jeans, leggings, cardigans, tees and caps to boutiques, clothing
stores and dress shops; pearl snap shirts, leather belts, buckles, bandanas, jeans, caps and socks to western wear
stores; blank tees, hoodies, polos, caps and aprons to screen printers and embroidery shops; work shirts, scrubs, aprons,
hi-vis shirts, polos and socks to uniform shops; tees, hoodies, caps, socks and leggings to school spirit shops. Cielo
Vista Boutique slipping, Socorro Western Wear lapsed, three accounts on last year's prices, Northeast Embroidery Co
paying late, and Joe's Closet's ordering page suggesting the leggings its neighbours buy (`boutiques` in lib/attack.js
KIND_GROUPS). "Santa Teresa Boutique" became Rim Road Boutique: Teresa is another sample's owner, and no sample may name
another's people.
Verified: npm test; `--names` passes for apparel, with the suggestion and Repeat last order on the phone;
docs/review/demo-apparel-*.png looked at.
Next: vehicles, in order of lead count.

2026-12-08 · demo · Construction equipment parts houses are the twenty-fifth trade (#197)
Construction equipment is next on the Texas list by count: 16 of the 2,247 leads on the list of 5 December, all under
"construction equipment" (NAICS 423810: construction and mining equipment and parts). With the twenty-four before it,
the demo is now told in its own trade to 1,949 of them. Holloway Equipment Parts (invented, Abilene) sells by line:
bucket teeth, adapters, cutting edges, pin and bushing kits, filters, hydraulic oil, EP2 grease and hoses to
excavation, site prep and utility contractors; edges, filters, oil, grease, hoses and backup alarms to pavers; filters,
grease, couplers, skid steer tires, LED work lights and alarms to rental yards; teeth, edges and pins to quarries;
teeth, filters, couplers and tires to landscapers; edges, filters, hose, fittings and seal kits to county road
departments. Big Country Excavation slipping, Taylor County Paving lapsed, three accounts on last year's prices,
Callahan County Road Dept paying late, and Joe's Dirt Work's ordering page suggesting the bucket teeth its neighbours
buy (`dirtwork` in lib/attack.js KIND_GROUPS). "Nolan County Road Dept" became Fisher County: Nolan is another
sample's owner, and no sample may name another's people.
Verified: npm test; `--names` passes for construction, with the suggestion and Repeat last order on the phone;
docs/review/demo-construction-*.png looked at.
Next: vehicles and apparel, in order of lead count.

2026-12-08 · demo · Marine supply houses are the twenty-fourth trade (#196)
Transportation equipment is next on the Texas list by count: 20 of the 2,247 leads on the list of 5 December, all
under "transportation equipment" (NAICS 423860: boats, marine supplies, aircraft and rail parts, everything but motor
vehicles). On the Texas coast that is mostly marine supply. With the twenty-three before it, the demo is now told in its
own trade to 1,933 of them. Kessler Marine Supply (invented, Corpus Christi) sells by line: hull zincs, engine oil,
fuel filters, impellers, hose clamps, bilge pumps, batteries, sealant and nav bulbs to boatyards, boat repair shops and
marine mechanics; bottom paint, epoxy, sealant and sanding discs to boat builders and shipyards; oil, filters,
impellers, dock line, shackles, fenders and safety gear to tug operators and shrimpers; line, fenders, zincs and
safety gear to marinas; oil, filters and safety gear to charter captains. Laguna Madre Boatyard slipping, Port Aransas
Charters lapsed, three accounts on last year's prices, Gulf Coast Boat Works paying late, and Joe's Boat Repair's
ordering page suggesting the hull zincs its neighbours buy (`boatyards` in lib/attack.js KIND_GROUPS).
Verified: npm test; `--names` passes for marine, with the suggestion and Repeat last order on the phone;
docs/review/demo-marine-*.png looked at.
Next: construction equipment, in order of lead count.

2026-12-08 · demo · Flower wholesalers are the twenty-third trade (#195)
Flowers are next on the Texas list by count: 22 of the 2,247 leads on the list of 5 December, all under "flowers"
(NAICS 424930: flowers, nursery stock and florists' supplies). With the twenty-two before it, the demo is now told in
its own trade to 1,913 of them. Talley Floral Wholesale (invented, Waco) sells by line: roses, carnations, spray
mums, alstroemeria, lilies, baby's breath, eucalyptus and leatherleaf, with foam, vases, ribbon, cards and sleeves, to
florists, flower shops and floral designers; roses, carnations, mums and sleeves to grocery floral departments;
flowers, foam and vases to event planners and wedding venues; pothos, pansies and boxwood to garden centers. Austin
Avenue Florist slipping, Bellmead Grocery lapsed, three accounts on last year's prices, Woodway Floral Design paying
late, and Joe's Flowers' ordering page suggesting the eucalyptus its neighbours buy, over a weekly order of spray
mums, alstroemeria and red roses. Florists are peers of each other (`florists` in lib/attack.js KIND_GROUPS).
Verified: npm test; `--names` passes for flowers, with the suggestion and Repeat last order on the phone;
docs/review/demo-flowers-*.png looked at.
Next: recyclables, in order of lead count.

2026-12-08 · demo · Commercial equipment wholesalers are the twenty-second trade (#193)
Commercial equipment is next on the Texas list by count: 23 of the 2,247 leads on the list of 5 December, all under
"commercial equipment" (NAICS 423440: restaurant equipment, store fixtures). With the twenty-one before it, the demo
is now told in its own trade to 1,891 of them. Rivas Kitchen & Store Supply (invented, San Antonio) sells by line:
foil steam pans, pan liners, fryer filter paper, hood grease filters, ice machine filters, thermometers, tongs, storage
boxes and can opener blades to restaurants, grills, taquerias and diners; pan liners, sheet pans and smallwares to
coffee shops and bakeries; hotel and sheet pans to school and hospital kitchens; peg hooks, label rolls, shelf tags,
wire shelves and baskets to corner stores and grocers. Mission Road Grill slipping, Southtown Diner lapsed, three
accounts on last year's prices, Alamo Heights Coffee House paying late, and Joe's Taqueria's ordering page suggesting
the fryer filter paper its neighbours buy. The first draft sold sheet pans and fryer baskets every week, which no
kitchen reorders weekly: the kitchen line is now what kitchens use up, and the seed is one whose weekly order is
grease filters, storage boxes and receipt paper.
Verified: npm test; `--names` passes for commercial, with the suggestion and Repeat last order on the phone;
docs/review/demo-commercial-*.png looked at.
Next: flowers, in order of lead count.

2026-12-08 · engine · The notes Hubris writes sign with the owner's first name (#192)
A note to a buyer is meant to be the owner's own ("Hi, it's Dale, Henderson Supply. ..."; lib/notes.js signs with the
owner's first name, then the business). The owner's Today and the agent's queued notes passed `setup.owner`, which
nothing writes, so every note signed with the business alone: "Hi, it's Henderson Supply." The Today now signs with
the owner's first name as the sign-in knows it (the client's contact name), and the agent with the same name from
the client's row (`store.contact`), unless the owner typed one into the setup. In the demo, the notes on the owner's
Today now carry the prospect's own first name, as the presenter's screens already did.
Verified: npm test; the two new tests fail without the change.
Next: commercial equipment, in order of lead count.

2026-12-08 · demo · Plastics wholesalers and makers of plastic products are the twenty-first trade (#191)
Plastics are next on the Texas list by count: 36 of the 2,247 leads on the list of 5 December, 23 under "plastic
products" and 13 under "plastics". With the twenty before it, the demo is now told in its own trade to 1,868 of them.
Larkin Plastics Supply (invented, Tyler) sells by line: acrylic, polycarbonate and PVC sheet, sign blanks, coroplast,
standoffs and vinyl to sign makers, graphics shops and exhibit builders; HDPE, UHMW, nylon rod, wear strips, machine
guards and bushings to machine shops, fabricators and equipment builders; outrigger pads and wear parts to crane and
oilfield companies; cutting boards, sneeze guards and FRP and partition panels to restaurants, food plants, builders
and schools. Broadway Sign Works slipping, Azalea Machine Co lapsed, three accounts on last year's prices, Pine Hill
Builders paying late, and Joe's Graphics' ordering page suggesting the standoffs its neighbours buy. The first seed
made PVC sheet the suggestion; the seed now gives Joe's Graphics coroplast, sign blanks, polycarbonate and PVC sheet.
Verified: npm test; `--names` passes for plastics, with the suggestion and Repeat last order on the phone;
docs/review/demo-plastics-*.png looked at.
Next: commercial equipment, in order of lead count.

2026-12-08 · demo · Hagen says the suggestion on screen 3 (#190)
Screen 3's phone now shows "Places like yours also order ..." in every trade, but the line the presenter gives Hagen
there only said Repeat last order. It ends now with "And see the box above the button: it offers each customer what
places like theirs buy and they don't." That is the part of the ordering page that grows their sales, said where the
prospect can see it. lib/demo_script.js is Hagen's to rewrite; this is one sentence added to both versions of the line.
Verified: npm test.
Next: plastic products, in order of lead count.

2026-12-08 · engine · The owner's moves name products and suppliers the way a person says them (#189)
The first screen a prospect sees in the demo is the owner's Today, and its moves read like a database: "Offer Saginaw
Pawn Polishing cloths, 24 ct.", "Ask LONE STAR FINDINGS to hold the old price on Watch batteries, 100 ct". They now
read "Offer Saginaw Pawn polishing cloths." and "Ask Lone Star Findings to hold the old price on watch batteries". The
product goes through `productSaid` (lib/notes.js, as the cross-sell note and the phone's suggestion already do), and a
supplier the bills print in capitals through a new `nameSaid` ("GULF COAST CHAIN CO" becomes "Gulf Coast Chain Co"; a
word with a digit, an & or no vowel, and a few acronyms such as HVAC and LLC, keep their capitals; a name already in
mixed case is kept as typed). The same goes for each move's reason and for the lines the Scorecard shows once a move
is graded. Words only: no figure, rule or match changed (a rebate still matches its supplier on the bills in capitals).
Every trade's sample and the forgotten-rebate lesson, its worksheet and stamp were rebuilt.
Checked on the way: the range a move shows as "in the next 30 days" is a twelfth of the find's yearly worth
(lib/calls.js callFromFind), so it says what it means.
Verified: npm test.
Next: say the suggestion on screen 3, then plastic products, in order of lead count.

2026-12-08 · demo · The demo's phone shows "Places like yours also order" in every trade (#188)
The ordering page puts its one suggestion under the last order. On the demo's phone, a fixed window with Repeat last
order pinned to its foot, the suggestion sat under the fade or behind the button in every trade, three-line orders
included: measured in the browser, its top was below where the fade starts in all twenty. So the cross-sell, the
"grow" part of the demo, was never seen. The demo's phone now shows the first three lines of the last order with
"and N more" (an `orderScreen` option, `rows`; the real page still shows five), and pins the suggestion, without its
price, on one row with Add just above the button, over a fade. `node scripts/demo-still.mjs --names` now also fails when the suggestion or the button is off the screen or the suggestion
covers the order, with a long business name set on the phone; run against the old stylesheet it fails for food and
metals, as it should. The buyer's page stays under its 24,000-byte budget (23,998).
Verified: npm test; `--names` passes for all twenty trades; every trade's screen 3 retaken, building's and
electronics' looked at.
Next: say the suggestion on screen 3, then plastic products, in order of lead count.

2026-12-08 · demo · Jewelry wholesalers are the twentieth trade (#187)
Jewelry wholesalers are next on the Texas list by count: 23 of the 2,247 leads on the list of 5 December, all under
"jewelry". With the nineteen before it, the demo is now told in its own trade to 1,832 of them. Ashby Jewelry Supply
(invented, Fort Worth) sells by line: chains, sterling, watch bands and batteries, cleaner and gift boxes to jewelry
stores and pawn shops; watch batteries, bands and findings to watch repair shops; fashion earrings, necklaces and
bracelets, charms, pouches and necklace displays to boutiques, gift shops and western wear stores; clasps, jump
rings and charms to bead shops. Camp Bowie Jewelers slipping, Stockyards Western Wear lapsed, three accounts on last
year's prices, Keller Pawn & Loan paying late, and Joe's Jewelers' ordering page suggesting the watch batteries its
neighbours buy. The first seed gave Joe's Jewelers a weekly order of pouches, ring sizers and polishing cloths, which
no jeweler reorders every week: ring sizers became jewelry cleaner, and the seed is one whose order is sterling studs,
bracelets and rings, gift boxes and cleaner. "jewelry" was the test's example of a category with no sample; it is
"durable goods" now.
Verified: npm test; `--names` passes for jewelry; docs/review/demo-jewelry-*.png looked at.
Next: the demo's phone pushes "Places like yours also order" below its edge when the last order has five or more
lines (ten trades today), so the cross-sell is never seen; then plastic products, in order of lead count.

2026-12-08 · demo · Henderson Supply's diced tomatoes fit the demo's phone (#186)
"Diced tomatoes, #10 can, 6 ct" was the one sample name left that the demo's phone cut short. It is "Diced tomatoes,
#10, 6 ct" now, which is how a kitchen orders them. Henderson Supply's files feed the /learn worksheets, which are
stamped with those files' hashes, so the five worksheets that read the invoices, price list or supplier bills
(cost to serve, forgotten rebate, slow payer, small drop, stale price) are rebuilt from the new files in the same
change; the story in them is unchanged.
Verified: npm test (the worksheet stamp tests included); `node scripts/demo-still.mjs --names` passes for every trade;
Henderson's stills retaken and the ordering page looked at.
Next: jewelry wholesalers, then plastic products, in order of lead count.

2026-12-08 · demo · Every sample product's name fits the demo's phone, measured (#185)
The phone shows an order one line per item and cuts a long name with an ellipsis. scripts/trades.test.mjs allowed 32
letters, but "Gear housings, aluminum, 4 ct" (29) was cut: width is the letters, not their count. `node
scripts/demo-still.mjs --names` now sets each trade's product names in turn in the phone's first order line beside a
two-digit quantity, in Chrome with Inter loaded (it refuses to measure on a fallback font, which a first run did), and
lists the ones that overflow. It found 25 across seven trades, all shortened without changing what they are or any
cross-sell word ("Grade 8 bolts, 1/2x2, 50 ct", "Exam gloves, M, 1,000 ct", "Pump housings, 4 ct"); the planted story
in each is unchanged. Henderson Supply's "Diced tomatoes, #10 can, 6 ct" is cut too, but the /learn worksheets are
built from Henderson's files and stamped with their hashes, so it moves in its own pull request with them.
Verified: npm test; `--names` passes for every trade but food, three runs alike; the seven trades' stills retaken and
industrial's looked at.
Next: Henderson's diced tomatoes and the worksheets, then jewelry and plastic products, in order of lead count.

2026-12-08 · demo · Foundries are the nineteenth trade (#184)
Makers of metal castings and mill products are next on the Texas list by count: 25 of the 2,247 leads on the list of 5
December, all under "metal castings and mill products" (five of them name contractors or hospitals as customers). With
the eighteen before it, the demo is now told in its own trade to 1,809 of them. Kubiak Foundry Co (invented, Beaumont;
"an invented foundry") pours castings to each customer's pattern and sells by line: pump housings, impellers, valve
bodies, compressor heads and bushing blanks to pump, valve and compressor makers; counterweights, wear castings,
wheel hubs and plow points to oilfield, farm and trailer makers; manhole frames, grates and meter and valve boxes to
public works, utility and site contractors and the drainage district. Neches Pump Works slipping, Port Arthur Public
Works lapsed, three accounts on last year's prices, Jefferson County Drainage paying late, and Joe's Pump Co's
ordering page suggesting the bushing blanks its neighbours buy. "Gear housings, aluminum, 4 ct" was cut short on the
phone at 29 characters, so it is "Gear housings, 4 ct": the 32-character check in scripts/trades.test.mjs counts
letters, not their width.
Verified: npm test (the story checks and the line check); the other trades' sample files unchanged;
docs/review/demo-castings-*.png looked at.
Next: measure each product name's width on the phone instead of counting letters, then jewelry and plastic products,
in order of lead count.

2026-12-08 · demo · Home furnishings and furniture suppliers are the eighteenth trade (#183)
Home furnishings wholesalers are next on the Texas list by count, 29 of the 2,247 leads on the list of 5 December, and
furniture wholesalers (18) sell the same goods to the same customers, so one sample is told to both: 47 leads, 13 of
them naming contractors, hotels, hospitals, schools or restaurants as customers. With the seventeen before it, the demo
is now told in its own trade to 1,784 of them. Ybarra Home Furnishings (invented, San Antonio; "an invented
distributor") sells by line: blinds, curtains, mats and mirrors to apartment communities, property managers, student
housing, make-ready contractors and the housing authority; sheets, towels, lamps and nightstands to hotels and motels;
rugs, lamps, mirrors, art and casegoods to furniture stores, designers and stagers; linens and blinds to senior
living. Wurzbach Apartments slipping, Nacogdoches Road Inn lapsed, three accounts on last year's prices, Bexar County
Housing paying late, and Joe's Rentals' ordering page suggesting the mini blinds its neighbours buy.
Verified: npm test (the story checks and the line check); the other trades' sample files unchanged;
docs/review/demo-furnishings-*.png looked at.
Next: metal castings and mill products, jewelry, plastic products, in order of lead count.

2026-12-08 · demo · Sporting goods customers buy their own line (#182)
The sporting goods sample drew every customer's order from the whole list, so Joe's Bait & Tackle's last order showed
softballs and golf balls: a sporting goods wholesaler on the call would see at once it isn't a real book. It now uses
the lines the chemical maker brought in: bait shops, tackle shops and marina stores buy tackle, coolers and caps;
school athletic departments, rec centers and the parks department buy team balls and field gear; outfitters and feed
stores buy hunting goods and some tackle; pro shops buy golf balls, gloves and coolers; a sporting goods store buys from
the whole list. The planted story is unchanged: Rayburn Marina Store slipping, Diboll ISD Athletics lapsed, three
accounts on last year's prices, Angelina County Parks paying late, and Joe's Bait & Tackle offered fishing line.
Verified: npm test (the story checks, and the line check now holds two trades); only the sporting sample file changed;
docs/review/demo-sporting-*.png looked at again.
Next: home furnishings, metal castings and mill products, jewelry, in order of lead count.

2026-12-08 · demo · Chemical makers are the seventeenth trade, sold by line (#181)
Chemical product makers are next on the Texas list by count: 30 of the 2,247 leads on the list of 5 December, all
under "chemical products" (six of them name contractors, restaurants, schools, hotels or hospitals as customers).
With the sixteen before it, the demo is now told in its own trade to 1,737 of them. Brannock Chemical Co (invented,
Baytown; "an invented chemical maker") makes three lines, and a car wash's order with boiler treatment in it would
tell a chemical maker the sample isn't real, so a profile may now say which products each kind of customer buys
(`lines`, in scripts/fixtures/henderson/make.mjs; a profile without it is unchanged, and so is every other trade's
sample file). Wash soaps go to car, truck and fleet washes, water treatment to cooling tower and boiler services and
utility districts, shop chemicals to machine shops, and both of the last to plants: Cedar Bayou Truck Wash slipping,
Highlands Cooling Tower Co lapsed, three accounts on last year's prices, Cove Municipal Utility District paying late,
and Joe's Car Wash's ordering page suggesting the wheel cleaner its neighbours buy. lib/trades.js also maps "soap
and cleaning products", a category criteria.py writes that the list has none of yet.
Verified: npm test (the same story checks as the other trades, and a new one that fails when a customer is sold
outside its line); the other trades' sample files unchanged; docs/review/demo-chemicals-*.png looked at.
Next: sell each sporting goods customer its own line (a bait shop's order shows softballs and golf balls today),
then home furnishings and metal castings, in order of lead count.

2026-12-08 · demo · Sporting goods suppliers are the sixteenth trade (#180)
Sporting goods wholesalers are next on the Texas list by count: 31 of the 2,247 leads on the list of 5 December, all
under "sporting goods" (six of them sell to schools, hotels, hospitals or contractors), whose customers restock the
same tackle, balls and seasonal goods all year. With the fifteen before it, the demo is now told in its own trade to
1,707 of them. Tolliver Sporting Goods (invented, Lufkin; "an invented distributor") tells Henderson's story in fishing
line, hooks, lures, rod and reel combos, team balls, hunting goods, coolers and golf goods, to bait and tackle shops,
marina stores, school athletic departments, outfitters, feed stores and pro shops: Rayburn Marina Store slipping,
Diboll ISD Athletics lapsed, three accounts on last year's prices, Angelina County Parks paying late, and Joe's Bait &
Tackle's ordering page suggesting the fishing line its neighbours buy.
Verified: npm test (the same story checks as the other trades); the other trades' sample files unchanged;
docs/review/demo-sporting-*.png looked at.
Next: chemical products, home furnishings, metal castings and mill products, in order of lead count.

2026-12-08 · demo · Auto parts suppliers are the fifteenth trade (#179)
Auto parts wholesalers are next on the Texas list by count: 35 of the 2,247 leads on the list of 5 December, all
under "auto parts", whose customers are garages that reorder the same pads, filters and fluids every week or two.
With the fourteen before it, the demo is now told in its own trade to 1,676 of them. Prochazka Auto Parts (invented,
Corpus Christi; "an invented distributor") tells Henderson's story in brake pads, rotors, filters, batteries, belts,
hoses and fluids, to repair, brake, transmission, body and tire shops, quick lubes and fleet shops: Staples Street
Auto Repair slipping, Flour Bluff Fleet Services lapsed, three accounts on last year's prices, Nueces County Motor
Pool paying late, and Joe's Garage's ordering page suggesting the brake pads its neighbours buy. lib/trades.js also
maps "used auto parts" and "tires" here, categories criteria.py writes that the list has none of yet.
Verified: npm test (the same story checks as the other trades); the other trades' sample files unchanged;
docs/review/demo-auto-*.png looked at.
Next: sporting goods, chemical products, home furnishings, in order of lead count.

2026-12-08 · demo · Electronics and controls makers are the fourteenth trade (#178)
Makers of electronic products, electrical equipment and controls are next on the Texas list by count: 101 of the 2,247
leads on the list of 5 December (electronic products 47, electrical equipment 33, control instruments 9, switchgear 4,
circuit boards 3, electrical controls 3, electronic assemblies 1, communications equipment 1, by the category each
carries), whose customers reorder the same harnesses, panels and boards by the build. With the thirteen before it, the
demo is now told in its own trade to 1,641 of them. Prewitt Electronics Co (invented, Denton; "an invented
electronics maker") tells Henderson's story in wire harnesses, cable assemblies, control panels, circuit boards and
power supplies, to equipment, machine and skid builders, sign companies, HVAC contractors and water utilities:
Corinth Skid Builders slipping, Pilot Point Water District lapsed, three accounts on last year's prices, Lake Dallas
Utility District paying late, and Joe's Machine Co's ordering page suggesting the wire harnesses its neighbours buy.
Verified: npm test (the same story checks as the other trades); the other trades' sample files unchanged;
docs/review/demo-controls-*.png looked at.
Next: auto parts, sporting goods, chemical products, in order of lead count.

2026-12-08 · demo · Equipment makers are the thirteenth trade (#177)
Makers of machinery, oilfield machinery and pumps are next on the Texas list by count: 104 of the 2,247 leads on the
list of 5 December (63, 31, 8 and 2 construction machinery, by the category each carries), whose customers come back
for the parts and rebuild kits of the machines they bought. With the twelve before it, the demo is now told in its own
trade to 1,540 of them. Ekstrom Pump & Machine (invented, Abilene; "an invented equipment maker") tells Henderson's
story in seal kits, plungers, valve kits, gearbox rebuild kits, shaker screens and bearings, to pipeline, saltwater
disposal and pressure pumping companies, quarries, cotton gins, feed mills and water supplies: Clyde Saltwater Disposal
slipping, Sweetwater Gin Co lapsed, three accounts on last year's prices, Shackelford Operating Co paying late, and
Joe's Pipeline Services' ordering page suggesting the seal kits its neighbours buy. Verified: npm test (the same story
checks as the other trades); the other trades' sample files unchanged; docs/review/demo-machinery-*.png looked at.
Next: auto parts, metal castings, electronic products, in order of lead count.

2026-12-08 · demo · Machine and fab shops are the twelfth trade (#176)
Machine, fabrication and sheet metal job shops are the next makers on the Texas list by count: 130 of the 2,247 leads
on the list of 5 December (fabricated metal products 44, machined parts 34, structural steel 15, sheet metal parts 13,
metal products 11, coated metal parts 9, plated metal parts 4, by the category each carries), whose customers reorder
the same parts by the run. With the eleven before it, the demo is now told in its own trade to 1,436 of them.
Dunleavy Machine & Fab (invented, Conroe; "an invented machine shop") tells Henderson's story in bronze bushings,
pump shafts, brackets, wear plates, guards and powder coating, to pump companies, well servicers, oilfield services,
plants and trailer builders: San Jacinto Pump Co slipping, Willis Trailer Works lapsed, three accounts on last year's
prices, Woodlands Energy Partners paying late, and Joe's Well Service's ordering page suggesting the bronze bushings its
neighbours buy. Verified: npm test (the same story checks as the other trades); the other trades' sample files
unchanged; docs/review/demo-fabrication-*.png looked at.
Next: machinery makers (machinery, oilfield machinery, pumps), then auto parts, in order of lead count.

2026-12-08 · demo · Print and sign shops are the eleventh trade, the first maker (#175)
Commercial printers, sign makers and screen printers are the biggest group of makers left on the Texas list: 108 of
the 2,247 leads on the list of 5 December (52, 30 and 26, by the category each carries), whose customers reorder the
same cards, forms, signs and shirts. With the ten distributor trades before it, the demo is now told in its own trade
to 1,306 of them. Hollister Print & Sign (invented, Waco) is the first maker sample, and the presenter calls it "an
invented print shop" (#174): Henderson's story in business cards, NCR forms, banners, yard signs and printed shirts,
to real estate offices, title companies, churches, restaurants and car dealers: Brazos Realty Group slipping, Cameron
Park Church lapsed, three accounts on last year's prices, Woodway Homeowners Association paying late, and Joe's
Realty's ordering page suggesting the yard signs its neighbours buy. Verified: npm test (the same story checks as the
other trades); the other trades' sample files unchanged; docs/review/demo-printing-*.png looked at.
Next: the next makers by lead count (machinery parts, fabricated metal, machined parts).

2026-12-08 · demo · The sample says what it is, not always a distributor (#174)
The presenter's line and panel called every sample "an invented distributor". True for the ten wholesaler trades so
far, untrue for a maker's, and makers selling to businesses are in the plan and most of the Texas list still to tell.
Each sample now carries what it is (demo.made.is, from the trade profile, "distributor" unless it says), and the line
and the panel say "an invented" and that. Every word on screen is unchanged today. Verified: npm test
(lib/demo.test.mjs: a maker's sample says "an invented print shop" in both places; a prospect's own file never takes
the sample's word).
Next: the first maker trade.

2026-12-08 · demo · Electronics is the tenth trade (#173)
Electronics and computer equipment wholesalers are next on the Texas list by count: 75 of the 2,247 leads on the list
of 5 December (37 and 38, by the category each carries), who sell to the same installers, schools and offices. With
the nine before it, the demo is now told in its own trade to 1,198 of them. Kittredge Electronics Supply (invented,
Richardson) tells Henderson's story in Cat6 and coax cable, connectors, patch panels, PoE switches, cameras and UPS
units, to network, security and low-voltage installers, AV integrators, schools, churches and offices: Spring Valley
Cabling slipping, Collin Creek Academy lapsed, three accounts on last year's prices, North Dallas Charter School
paying late, and Joe's Low Voltage's ordering page suggesting the RJ45 connectors its neighbours buy. Verified: npm
test (the same story checks as the other trades); the other trades' sample files unchanged;
docs/review/demo-electronics-*.png looked at.
Next: the makers (machinery, printed goods, fabricated metal), in order of lead count.

2026-12-08 · demo · Oil and lube is the ninth trade (#172)
Petroleum products wholesalers are next on the Texas list by count, with the bulk fuel dealers who sell the same
oil and lube: 60 of the 2,247 leads on the list of 5 December (53 and 7, by the category each carries). With the
eight before it, the demo is now told in its own trade to 1,123 of them, half the list. Whitlock Oil & Lube
(invented, Odessa) tells Henderson's story in diesel and motor oil, hydraulic oil, grease, DEF, coolant and filters,
to trucking companies, hot-shot haulers, oilfield services, auto shops, contractors and farms: Basin Line Trucking
slipping, Penwell Ranch lapsed, three accounts on last year's prices, Ector County Paving paying late, and Joe's
Trucking's ordering page suggesting the DEF its neighbours buy (said in capitals, #169). Verified: npm test (the same
story checks as the other trades); the other trades' sample files unchanged; docs/review/demo-petroleum-*.png looked
at.
Next: electronics, then the makers (machinery, printed goods, fabricated metal), in order of lead count.

2026-12-08 · demo · Medical supply is the eighth trade (#171)
Medical supply wholesalers are next on the Texas list by count, with the pharmacy supply wholesalers who sell much the
same sundries: 91 of the 2,247 leads on the list of 5 December (72 and 19, by the category each carries). With the
seven before it, the demo is now told in its own trade to 1,063 of them. Vandermeer Medical Supply (invented,
Lubbock) tells Henderson's story in exam gloves, syringes, sharps containers, gauze, exam table paper and Rx vials, to
family practices, urgent cares, dentists, vets, pharmacies and nursing homes: Caprock Urgent Care slipping, Ransom
Canyon Dental lapsed, three accounts on last year's prices, South Plains Home Health paying late, and Idalou Clinic's
ordering page suggesting the sharps containers its neighbours buy. Verified: npm test (the same story checks as the
other trades); the other trades' sample files unchanged; docs/review/demo-medical-*.png looked at.
Next: petroleum products, electronics, then the makers, in order of lead count.

2026-12-08 · demo · Electrical supply is the seventh trade (#170)
Electrical supply wholesalers are next on the Texas list by count: 74 of the 2,247 leads on the list of 5 December,
by the category each carries. With the six before it, the demo is now told in its own trade to 972 of them.
Lindqvist Electric Supply (invented, Austin) tells Henderson's story in THHN wire, conduit, breakers, load centers,
boxes and LED lighting, to electrical contractors, electricians, home builders, sign shops and plants: Capital City
Electric slipping, Barton Creek Homes lapsed, three accounts on last year's prices, Northcross Property Group paying
late, and Joe's Electric's ordering page suggesting the GFCI outlets its neighbours buy (said with its capitals, the
pull request before this one). Verified: npm test (the same story checks as the other trades); the other trades'
sample files unchanged; docs/review/demo-electrical-*.png looked at.
Next: medical, petroleum products, electronics, in order of lead count.

2026-12-08 · ordering · A suggestion says a product's acronyms as written (#169)
The ordering page's suggestion ("Places like yours also order fryer oil.") and Hubris's cross-sell note put the
product's name in lower case, which is right for fryer oil and wrong for most of what the call list sells: an
electrical supplier's would have read "gfci outlets", a building supplier's "pex pipe". lib/notes.js productSaid
keeps a word written all in capitals when it has two capitals or a digit (GFCI, PEX, LED, NM-B, A19) and lowers the
rest, and both places use it. Every sample's words are unchanged. Verified: npm test (lib/ordering.test.mjs holds
ten names, from "Fryer oil, 35 lb" to "GFCI outlets, 20 A, 10 ct", and the note's wording).

2026-12-08 · demo · Paper and packaging is the sixth trade (#168)
Paper and packaging wholesalers are next on the Texas list by count: 76 of the 2,247 leads on the list of 5 December,
by the category each carries. With the five before it, the demo is now told in its own trade to 898 of them.
Thibodeaux Paper & Packaging (invented, Stafford) tells Henderson's story in boxes, stretch film, tape, cups and
clamshells, to warehouses, fulfillment centers, bakeries, print shops and restaurants: Gulfgate Distribution Center
slipping, Bayou City Bakery lapsed, three accounts on last year's prices, Clear Lake Medical Supply paying late, and
Joe's Fulfillment's ordering page suggesting the stretch film its neighbours buy. Verified: npm test (the same story
checks as the other trades; it caught a napkin product sharing Henderson's name, renamed); the other trades' sample
files unchanged; docs/review/demo-packaging-*.png looked at.
Next: electrical, medical, petroleum products, in order of lead count.

2026-12-08 · demo · Metals is the fifth trade (#167)
Metals wholesalers are next on the Texas list by count: 82 of the 2,247 leads on the list of 5 December, by the
category each carries. With food, industrial, building and janitorial, the demo is now told in its own trade to 822
of them. Ostrander Metals (invented, Garland) tells Henderson's story in steel angle, tube, plate, sheet, aluminum and
stainless, to fabricators, welding shops, trailer builders and fence contractors: Lone Star Ornamental Iron slipping,
Bluebird Trailers lapsed, three accounts on last year's prices, Gulf Freeport Constructors paying late, and Joe's
Ironworks' ordering page suggesting the aluminum sheet its neighbours buy. Verified: npm test (the same story checks as
the other trades); the other trades' sample files unchanged; docs/review/demo-metals-*.png looked at.
Next: paper and packaging, electrical, medical, in order of lead count.

2026-12-08 · demo · Janitorial supply is the fourth trade (#166)
Cleaning chemicals and janitorial wholesalers, with janitorial and restaurant equipment dealers, are next on the Texas
list by count: 121 of the 2,247 leads on the list of 5 December (99 and 22, by the category each carries). With
food, industrial and building, the demo is now told in its own trade to 740 of them. Pemberton Janitorial Supply
(invented, San Antonio) tells Henderson's story in toilet tissue, liners, disinfectant, floor finish and mops, to
cleaning crews, schools, hotels, clinics and apartment complexes: Mission Building Services slipping, Hillcrest
Apartments lapsed, three accounts on last year's prices, Northpark Property Management paying late, and Joe's
Cleaning Crew's ordering page suggesting the floor finish its neighbours buy. Verified: npm test (the same story
checks as the other trades, and every name fits the phone); the other trades' sample files unchanged;
docs/review/demo-janitorial-*.png looked at.
Next: metals, paper and packaging, electrical, medical, in order of lead count.

2026-12-08 · demo · The demo's phone always shows Repeat last order (#165)
The ordering-page phone on the demo's first screen is a fixed window (at most 640 pixels tall), and long item names
wrap: on the industrial sample, merged in #162, the button the caption names ("tap Repeat last order") was cut in half
at the bottom of the phone, and a janitorial sample in progress lost it entirely. In the demo only (the real ordering
page is unchanged), each item now takes one line and the button is pinned to the bottom of the phone over a fade, so
it shows whatever a trade's item names and the screen's height. The industrial and building samples' longest names are
shortened to fit (the welding wire and construction adhesive suggestions among them), and a test holds every sample
product's name to the 32 characters the phone shows. Verified: npm test; the three ordering-page stills looked at
(Henderson, industrial, building); every other still unchanged.

2026-12-07 · demo · Building supply is the third trade (#164)
Lumber, building materials, roofing, hardware, plumbing and HVAC wholesalers are the largest group on the Texas list
after industrial: 209 of the 2,247 leads on the Texas list of 5 December, counted by the category each carries (industrial 330, food 80). Whitcombe Building Supply (invented, Fort
Worth) tells Henderson's story in studs, drywall, fasteners, PEX and shingles, to builders, remodelers, framers,
roofers and plumbers: Summit Homebuilders slipping, Red Oak Roofing lapsed, three accounts on last year's prices,
Northgate Property Services paying late, and Joe's Remodeling's ordering page suggesting the construction adhesive
its neighbours buy. Also: lib/trades.js now matches a category whatever its capitals, since the engine writes
"HVAC supplies". Verified: npm test (the same story checks as food and industrial); food's and industrial's sample
files unchanged; docs/review/demo-building-*.png looked at.
Next: janitorial and chemicals, metals, electrical, medical, in order of lead count.

2026-12-07 · caller · A Meet booked on the Caller opens the demo in the lead's own trade (#163)
Hagen no longer types the trade. The demo reads it from the booked lead's category when it opens (lib/caller_data.js
demoFor; no new column, so nothing changes in the database), and the booked panel says whose sample it is:
"Halvorsen Industrial Supply's sample screens, in their trade (industrial supplier), with Ridgeway Industrial Co.'s
name". A lead whose trade has no sample yet, and a Meet booked on the site, get Henderson Supply's, said as it is.
Verified: npm test (scripts/trades.test.mjs books an industrial lead, a jewelry lead and a site Meet through the
Forest route and checks the panel, Hagen's alert and the demo each carry the right trade).
Next: more trades (professional equipment, building materials, jewelry, electrical), in order of lead count.

2026-12-07 · demo · The demo is told in the prospect's own trade: industrial supply first (#162)
Hagen, 7 December 2026: "nothing else matters besides looking through the CSV and seeing our potential clients and making hubris for them. Trained for them and built for them. The whole system needs to attack, defend and grow their business." Most of the call list is not food:
industrial supply and machinery is the largest group (392 wholesalers), then professional equipment, building
materials, jewelry and electrical. The sample generator takes a trade profile; Halvorsen Industrial Supply (invented,
Houston) tells Henderson's story in bearings, hose, fasteners and welding wire, to fabricators, machine shops,
contractors and oilfield services. The same finds fire by name: Acme Fabrication slipping, Blue Door Mechanical lapsed,
three accounts on last year's prices, Northside Oilfield Services paying late, and Joe's Welding's ordering page
suggesting the welding wire its neighbours buy. /demo takes &trade=industrial; lib/trades.js maps a lead's category to
its trade. "How do your restaurants place orders today?" is now "your customers" in the demo, as the manual has it.
Verified: npm test (scripts/trades.test.mjs: every trade's story fires, no trade leaks into another, the prospect's
names replace each sample's); food's sample files unchanged byte for byte; docs/review/demo-industrial-*.png looked at.
Next: the Caller sends a booked Meet's trade to the demo, and more trades (electrical, building, janitorial, jewelry).

2026-12-07 · site · The public pages say ChatGPT or Claude, not "your LLM" (#160)
Hagen: "Connect your LLM." /offer's fourth step is "Ask from ChatGPT or Claude.", the same words as the owner app's
button, and its second step is "Say yes or no." so the page stays at its 180-word cap. /terms, /privacy and
/your-data say "ChatGPT, Claude or another AI app you use" where they said "your own LLM"; what the connector reads,
keeps and may do is unchanged, so the effective dates stay. The demo's screenshots retaken with the #159 names.
Verified: npm test; no "LLM" left on /offer, /terms, /privacy or /your-data.

2026-12-07 · owner app · The screens say what the owner gets (#159)
Hagen: "rename the screens. Everything should be founder-sided." The rail, the headings and every line that points
the owner somewhere now say Today, Activity, Scorecard, Bookings and Settings (was Tapestry, Calls, Verdict, Audience,
Wiring, each with a second label under it). "Connect your LLM" is "Ask from ChatGPT or Claude" in the app, the demo,
the setup file and the connector's messages, and the tree's root says CHATGPT OR CLAUDE. The plan keeps its section
names; SPEC 0.8 maps them.
Verified: npm test (the stale names in the tests moved to the new ones; the home page and the demo's sample rebuilt).

2026-12-07 · billing · Hours saved count toward the first $1,000, as the terms say (#158)
The red team's money finding (docs/build/FDE.md): terms.html promises that each order a buyer places on the ordering
page credits the minutes and hourly cost agreed at setup, but golive.py's month_one_proof and proven_total counted only
graded calls and directives, and hoursSaved had no caller outside its tests. A client whose buyers ordered on the page
could be refunded money the terms say they had earned. Now both count it (golive.py hours_saved), and the
Infrastructure card in The Calls shows the month's hours and dollars. An order Hubris typed from a message and a
standing order's runs count nothing; typed orders no longer show as "ordered on your ordering page".
Verified: npm test; engine tests for golive and the golden path (3 new: the credit and what it skips, the first 30
days' window, the typed-order note matching the owner app's).

2026-12-07 · owner app · Hubris as the FDE: the agents' design, and Ask knows your items (#157)
Hagen asked for the agent team to design how Hubris, as the forward deployed engineer, gets owners building their own
system. A research agent read Palantir's FDE model; jobs-product-designer, musk-first-principles-engineer,
thiel-monopoly-strategist and hormozi-offer-architect each designed separately; feynman-red-team reviewed all of it
(verdict on the first slice proposed: fix first). The design, its corrections and the build order are in
docs/build/FDE.md. Its first piece is built here: the Ask bar knew no items, and "who stopped buying fryer oil?" got
the late list (Acme Foods, about every item). Now it reads the owner's items from their invoice lines: who stopped
buying one (ITEM_STOPPED), who buys less of it (ITEM_LESS), who buys it, each with the rule and the lines, and it asks
which item when a word fits two.
Verified: npm test (1 new test: every item in Henderson's files, asked about by name, gets an answer about that item).
Next: hours saved on the ordering page counted toward the first $1,000, as terms.html already promises
(month_one_proof counts only calls and directives today).

2026-12-07 · owner app · The third grade, and its fixes (#156)
A third fresh grader, same brief: ten-second value 3, effort 4, fit 4, clarity 2, trust 3, phone 4, look 3. Trust fell
because of #155: the moves on Home showed bare blue ranges, and a yes sends a note the owner never saw. Fixed here:
- Each move (Home, The Calls and an account's page) says "I expect $X to $Y from it in the next 30 days." and shows the
  note a yes sends, word for word, before the yes.
- The button under the sentence is gone when the moves it counts are answered right under it.
- Before the ordering page is on, its card leads Home; after, the moves do. Its preview fades at the screen's edge
  instead of cutting a line in half, and the phone number no longer breaks.
- The paste stills are tall enough to show the typed-up order again.
Scores over the three rounds (value, effort, fit, clarity, trust, phone, look): 3 4 3 2 3 3 3, then 3 3 3 3 4 3 4,
then 3 4 4 2 3 4 3. Clarity is held at 2 to 3 by the room names (Tapestry, Verdict, Audience, Wiring) and "Connect your
LLM", which the master plan sets: all three graders named them first. They are Hagen's to change.
Verified: npm test; Home, ready, paste, account and Calls stills retaken.

2026-12-07 · owner app · The moves wait on Home (#155)
Next on the second grader's list (fit and ten-second value, both 3): the first three moves that wait for a yes now
sit on Home, each answered with Yes or No right there, as in The Calls, with "The other 2 in The Calls" under them.
On the sample: the reorder reminder to Acme Foods, a cross-sell, and repricing Cedar Creek Café to current cost.
Verified: npm test (the live Home test checks the list); Home stills retaken.

2026-12-07 · owner app · The second grade, and its fixes (#154)
A second fresh grader, on the same brief, after #152 and #153: ten-second value 3, effort 3, fit 3, clarity 3 (was 2),
trust 4 (was 3), phone 3, look 4 (was 3). Fixed here, the cheapest first:
- A price on every typed-up line, on a phone too: "$28.60 each" over the line's amount, so the column adds up to the
  total. The phone used to hide the prices.
- The tree's figures say what they are: "Each branch is a customer. Its figure is their sales over the last twelve
  months." (lib/tree_data.js counts 365 days.)
- The ordering card says what the page is ("on a private link you text them from your phone. It opens straight to
  their page") instead of leading with what it isn't, and folds its settings into one line with Change, so the card
  is the preview and one button.
Left for Hagen, because the master plan sets them: the room names, "Open my tree", the setup's bank panel (section
10.1). Next by the grader's list: the moves on Home as cards with yes and no, and reading voicemail and photos.
Verified: npm test; stills owner-desktop-ready, owner-phone-ready, owner-*-paste and the setup stills retaken.

2026-12-07 · owner app · The example, already typed up (#153)
The grader's third change (ten-second value, scored 3): value before the first tap. Under the empty "Paste it" box on
Home and on the setup screen, a message their biggest account might send, in their own items, is already typed up at
that account's prices with the reply, labelled "AN EXAMPLE, MADE FROM YOUR OWN ITEMS". It has no button that places
an order and steps aside once they paste a real one. The box's faded text says "Paste the message here" instead of
repeating the example.
Verified: npm test (1 new test); stills docs/review/owner-desktop-ready.png and owner-phone-ready.png, now tall enough
to show it, and the setup stills retaken.

2026-12-07 · owner app · First open, graded and fixed (#152)
Hagen: "keep going and score it automatically". A fresh grader, given none of the work, scored the first open from the
stills and the code, 1 to 5 each, never averaged: ten-second value 3, effort to first win 4, fit 3, clarity 2,
trust 3, phone 3, look 3. Fixed here, its two honesty findings first:
- The typed-up reply said "Got it" while a "which one?" was open and a word was dropped. Now it asks the question and
  says the owner will check on what it couldn't place, and nothing goes in today's orders while a question is open
  ("Neither" moves the word to the check list).
- One item showed one customer two prices: the buyer page's suggestion took the first line of a day with two prices,
  a typed-up order the last. One rule now, `lastPaid` in lib/ordering.js.
- "Hubris reads it against each customer's own items and prices" claimed more than it does: now "against your own
  invoices".
- Home's button matched no part of its sentence ("Send this week's file" under "5 moves wait for your yes"). Now
  "See the 5 moves", or "Open Acme Foods" when only an account is late. The week's file is sent from The Wiring.
- Fewer black buttons on Home: "Send their link" and "Type it up" are outlined. On a phone the LLM button leaves the
  fixed bar (it is in The Wiring), so "Ask Hubris about your business" fits, and the ordering page preview shows
  Repeat last order.
Not changed, because the master plan names them: the room names (Tapestry, Verdict, Audience, Wiring; section 9.1) and
the ribbon "BOLD ENOUGH TO SAY IT FIRST" (section 10.2). The grader counted both as jargon. They are Hagen's to change.
Verified: npm test (4 new tests); Home, paste and ready stills retaken, and the buyer page stills.

2026-12-07 · owner app · The ordering page, ready on the first open (#151)
Hagen: "Keep developing.", after "The moment onboarding happens I want to to be what they want". The ordering page
was built (section 11) but sat behind a switch in The Wiring, so an owner could finish setup without ever seeing it.
Now Home shows it on the first open: the page their biggest account would open, drawn from their own invoices at that
account's prices, with "Turn on my ordering page" beside it. Once it's on, the card lists the five accounts that order
most, each with "Send their link", and steps aside at three links out. Gap 2 from the 2026-12-07 research (buyers keep
texting): a typed-up reply to an account whose link is out now ends with that link, never one the owner hasn't sent or
has revoked.
Verified: npm test (3 new tests); stills docs/review/owner-desktop-ready.png and owner-phone-ready.png (before it is on),
owner-desktop-live.png and owner-phone-live.png (on, five accounts), and the Home stills retaken.

2026-12-07 · owner app · Type an order for me (#150)
Hagen: "The moment onboarding happens I want to to be what they want. Look into what they're missing from the current
softwares the companies are likly using on the list and build out what they need". The research (DECISIONS.md,
2026-12-07) found the first gap is re-typing orders that come by text, voicemail and email, which portals don't end
because buyers keep texting. New: paste the message on Home or on the setup screen ("TRY IT NOW"). Hubris reads it
against the owner's own invoice lines into a draft:
- the account it names;
- each line at that account's own price;
- "which one?" when a word fits two items;
- what it couldn't place;
- the usual count where the message gave none;
- "same as last time" as the last order;
- the reply for the owner to send from their phone.
"Add to today's orders" places it like an ordering-page order, priced again from the file. On the setup call reading is
allowed; placing waits for the owner's sign-in. No language model: plain rules, so every line traces to a row.
Verified: npm test; stills docs/review/owner-desktop-paste.png and owner-phone-paste.png, and the setup and Home
stills retaken.

2026-12-07 · home · The engineer, not the CFO (#149)
Hagen: "the dream outcome is not really expressed very well especially on the landing page. What they want is the
FDE: We express the infrastricture. We don't have acess to the bank account so lets stop acting like we do and become
the FDE instead of the CFO". The headline is now "We build the system that takes your orders and keeps your
accounts.", in plain ink (it names no money, and blue is money alone). A new section between the promise and the tree,
"Your morning, once it's built.", says Hubris works like an engineer deployed inside the business and lists the
morning it leaves: orders typed by the customers, Acme Foods hearing from the owner before it slipped, Cedar Creek
Café's next invoice on this year's prices. Each account comes from Henderson Supply's made-up file through
homeMorning() and is labelled "An invented example". The title, the share titles, the cold call's deal line and the
plan (new section 0.7) say the same. The promise, the price and the money-back terms do not change.
Verified: npm test.
Left as is, for Hagen: og.png still shows an older offer ("See the dollars before you raise a price"); the tree's
grey root still reads BANK STATEMENT.

2026-12-07 · demo · Hubris as their forward-deployed engineer (#148)
Hagen: "Take the FDE approach and have hubris be the FDE: Show them the actual value instead of letters and numbers:
Give them their dream outcome. That is the signal all the numbers you made are noise." The yearly figures, the
running total and "about 4 times" are gone. Each screen of the offer now shows the thing Hubris built for them:
- their ordering page, with what they said about today under it;
- the note to the slipping account, rising beside the tree after the glide and signed with their name;
- the notes to the account on last year's prices and the one paying late.
These are the very words Hubris sends: messageFor moved to lib/notes.js, which the browser can load and
lib/outreach.js re-exports. A new step, Your morning, shows the dream outcome in their names. The price is the five
things for $1,000 a month. The cost of waiting comes from what they told Hagen. The discovery field for an hour's
cost is gone. Found on the way: a business name ending in a full stop signed its notes with two ("Trinity Produce
Co.. Your usual order"), in real buyer emails too; fixed in lib/notes.js, with a test. The four stills whose numbers
moved are in archive/demo-2026-12-07-stack/.
Verified: npm test; the stills re-taken (node scripts/demo-still.mjs) and looked at.
Next: Hagen's look, and his "merge" for main.

2026-12-07 · demo · The demo is the offer, at hubricon.com/demo (this pull request)
Hagen: "make it as easy as possible for me to get to it ... I want the demo to be more offer related, and showing
them the grand slam ... make the UI good, and make the demo the wow." The demo left the Forest (which needed a founder
row and a booked Meet, and so opened for no one) for its own page with no sign-in: hubricon.com/demo, the prospect's
name from the address (?for=&first=&city=) or typed in the presenter, P for the presenter window, F for full screen,
the arrows in either window. Opened from a booked Meet (/demo?meet=<id>) in a browser signed in to the Forest, it
takes that Meet's file figures and saves the answers, as before. Eleven screens in seven steps: the frame, discovery
on a board that fills as Hagen types, the offer stacked one piece per screen (the Foundation with their ordering page
in a phone, Attack with the glide to the slipping account, Defense with its finds, the Proof's rosette, Your AI), each
row with what it is worth a year and the total counting up, the price against $1,000 a month with the multiple at the
low end, the money back with its four stops (today, days 1 to 30, 30 days after each, by day 75), the cost of
waiting and the close. The lines Hagen says are in lib/demo_script.js, his to rewrite. Old #demo= and #present= links
in the Forest go to the new page. The old walkthrough and its stills are in archive/demo-2026-12-04/; the new manual
is docs/manual/DEMO.md, its stills docs/review/demo-*.png (node scripts/demo-still.mjs).
Verified: npm test; the page walked in a real headless browser on this machine (every arrow key, the count-up and the
glide, the presenter's typing reaching the shared window, its Next moving both, no script error); node
scripts/pages-open.mjs demo forest.
Next: Hagen's look at the stills and the manual, his own script in lib/demo_script.js, and the merge to main for the
page to be live.

2026-12-06 · offer · Charge on the call, money back (this pull request)
Hagen: "we need to prove the money instantly for the first client because I need the cash right now". He chose
"charge on the call, money back" (docs/history/SPEC.md section 0.6). Stripe Checkout now runs in payment mode: the
first $1,000 is charged when the client signs, the card is saved for the months after, and no subscription is
made. A move is graded on the client's own files over the 30 days after it goes out (lib/agent.js
MEASURE_AFTER_DAYS), so nothing can be proven inside 30 days of signing: the moves made in the first 30 days
decide the first month (engine golive.month_one_proof). Unless they prove $1,000, the engine refunds it in full,
automatically, once they are graded and by day 75 at the latest (golive.settle_month_one, the operator's hourly
pass), and the client gets one email. Proven, monthly billing starts that day, never before day 30. After a
refund nothing is charged until $1,000 is proven. A cancel before $1,000 is proven refunds at once; a second
checkout is refunded in full by the webhook and its card removed. Stripe is the record of the charge and the
refund (no migration); every refund carries the payment's own idempotency key.
Pages, terms, the call script, the demo, the Forest and the docs say the same five terms; the home page's promise
is "If our first 30 days don't make you $1,000, you get your $1,000 back."
Verified: npm test and the engine suite (see the pull request); the golden path now runs the first month paid on
  the call, its calls graded after day 30, the month kept and month two charged.
Next: Hagen's read of the five terms and the 30-day window (HAGEN.md), then the live switch for real money.

2026-12-05 · 9a · The makers are on the list (this pull request)
The makers fill ran on GitHub Actions (run 47561700613, five hours, no failed source, no network stop) and
added 690 leads in 15 metros (Houston 329, Dallas-Fort Worth 215, Austin 85, San Antonio 32, the rest under 10);
its permits are read part of the way, so the nightly goes on from its cursors. The owner and public-company
passes then ran on the new rows (two more owners, each read by eye; no public company). The list to call is
2,247 leads (1,564 wholesalers, 683 makers), 358 with the owner's name: about seven and a half days at 300 a
day. Hagen has it as a folder by email (outside git).
Next: the nightly from main reads with the old owner reader until the build branch is merged to main.

2026-12-05 · 9a fix · Public companies are off the list (#141)
Checking the owners turned up Motorola Solutions as a qualified maker: the giants list names businesses by hand
and cannot know every one. A public company answers to shareholders, not an owner who picks up, so a business
whose own site prints a stock ticker ("NYSE: MSI") or has an investor relations page is now out, "a public
company". A ticker in a person's history ("She worked with Computer Science Corporation (NYSE:CSC)") and a
title's "Investor Relations and Corporate Development" do not count.
Verified: tests/test_leads.py 109 pass; read-only over the list's 2,229 qualified leads with a website, 12
  matched and 11 are public companies or owned by one (Motorola Solutions, Yeti, Perma-Pipe, a business bought
  by Amphenol, one owned by Illinois Tool Works, ...); the twelfth, a bio, is what the history rule now leaves on.
Also: the owner backfill (#139, #140) wrote 73 owners, read by eye, onto leads that had none; three it found
  were left off by hand (a founder the page remembers, a division's president, and Motorola's chief executive).

2026-12-05 · 9a fix · The owner reader, checked against every lead (#140)
A dry run of #139's reader over all 1,917 qualified leads with a website and no owner, nothing written, found 80
names, and each was read by eye against the line it came from. What it got wrong is now a rule:
- half of a title ("Melissa Curtis Vice President" is never "Curtis Vice"), a template's "Antonio Antonio";
- a customer's testimonial ("Paula Mele – Owner at Paula Mele Design", a name after a closing quote, a title
  followed by another company's name);
- an investor ("an investment organization owned by Roy P. Disney": "owned by" counts after "is" or as a
  heading); a company the lead bought ("J&E Aerospace, founded in 1997 by Randy Cairns" after "acquired");
- a name that may be a couple's or end in a middle name ("Billy Bob and Lisa McAdams", "John Tony Corrales") is
  left off; "Our Founder" beside a year before 1990 is history; a name the page remembers ("passed away" after
  it, "the late" before it) is never asked for;
- a zero-width character hid a name before a title; "let's chat. John Clay Wolfe - CEO" keeps John;
- blog, news and shop pages are never read, and a link's words count only when they are a menu's few: one site
  spent its four pages on posts about "procurement teams" and "the people next door".
Verified: tests/test_leads.py 103 pass (each new case a line a real site printed); after the fixes a dry run
  found 76 owners in 1,917 leads, each read by eye; 73 are on the list (the entry above).

2026-12-05 · 9a · More owners by name (#139)
Only 184 of the 1,568 leads named an owner for the caller to ask for. A site that names its owner usually does
it on a team, leadership or history page, beside a title the reader did not know, or in a sentence ("owned and
operated by Darrell Hartman"). The reader (leads/website.py) now:
- reads the home page and up to four of its own about, contact, team, leadership, history, people or staff
  pages (two before);
- takes a name beside Owner, Co-Owner, Owner/Operator, Founder, Co-Founder, President, CEO, Proprietor or
  Managing Partner, with a comma, dash, bar, colon or nothing between; after "owned by", "owned and operated
  by" or "operated by"; after "Meet ..., the founder"; and a founder only when the business was founded in
  1990 or later and no "Sr." or "II" follows the name ("founded in 1968 by William Williamson" is history);
- keeps a middle name's surname ("Miguel Francisco Badamasi") and a "Van" or "De" ("Mary Van Tol");
- leaves a name off when it is a manager's, a vice president's, a division's president ("President of
  OralID"), the next person's in a list ("Arami Gates Founder & CEO Anna Hernandez General Manager"), a rescue
  dog's ("Meet Leroy"), a son's ("Bill Jr") or a business's ("George Construction").
Verified: tests/test_leads.py 80 pass (each new case is a line a real site printed); read-only, on 300 sites
  it was not tuned on (leads with a website and no owner), 15 get a name and all 15 are the right person.
Next: the leads already on the list get the same read (only rows with no owner), then the nightly from main
  once Hagen merges.

2026-12-05 · 9a fix · A night that loses the network loses nothing (this pull request)
The first production fill of the makers read Dallas-Fort Worth for four and a half hours, then failed on one
lookup of the database's address as it wrote (the PC had lost its network), and the night was gone. Nothing
reached the list, so nothing was wrong, but two holes showed:
- Every database call now retries for about eight minutes before it gives up (leads/store.py).
- Offline, every business looks like one with no website (Windows gives a missing domain and a missing
  network the same error), and such a row is never read again. The refill now asks whether the machine
  reaches the internet whenever a business shows no website and after every batch. If it does not, the
  night stops at the first business it could not read, writes none of them, starts there the next time,
  and the metro roll stops.
Verified: tests/test_leads.py 54 pass (4 new: an invented night whose network drops ends with the same list
  as one that never did; the roll stops; the retries; the check itself).

2026-12-05 · 9a · Makers selling to businesses join the list (#136)
Every wholesale permit in the 19 metros is read: 1,568 leads on the production list (Houston 723, Dallas-Fort
Worth 574, Austin 93, San Antonio 82, the rest from the smaller metros), about five days at 300 a day. Four in
five businesses read had no website a guess could find, and wider guesses (a "tx" or city suffix, .us, .biz,
initials kept) found one for 2 of 300 more, so the next leads come from the plan's other half, the makers
(NAICS 31 to 33: 43,225 outlets in the 19 metros, as many as the wholesalers).
- A maker qualifies on the same signals from its own site ("wholesale", "distributor", "supplier", "we
  deliver", trade accounts), which are what show it sells to businesses. Retail bakeries (311811) and jewelers
  (339910, or a maker whose name says jeweler or bakery without "wholesale") are left off before a site is read.
- Its card says what it makes ("Makes machined parts (NAICS 332710); its site says "supplier""), and its rival
  is a maker of the same goods in the same metro: a maker's kind never shares a name with a wholesaler's.
- The makers are their own source (tx_makers) with their own cursor, read after the wholesalers; chains are
  counted across both.
Verified: tests/test_leads.py 50 pass (2 new); a 16-minute dry run on Houston's makers, nothing written: 1,621
  read, 91 leads (5.6%, against about 4% for wholesalers) and 50 more waiting only for a rival.
Also #134: names read aloud as the business says them ("Rexel USA", no "#851"); 4,199 production rows re-cased.

2026-12-05 · 9a · The rest of Texas, one metro at a time (#132)
Dallas-Fort Worth's permit list is read to the end: 574 leads on the production list, under two days at 300 a
day. At that rate the four big metros hold about five days (an estimate from DFW's yield), so:
- leads/metros.py knows fifteen more Texas metros, largest first (El Paso, the Rio Grande Valley, Laredo, Corpus
  Christi, Midland-Odessa, Lubbock, Waco and Killeen-Temple, Tyler-Longview, Beaumont, Amarillo, Bryan-College
  Station, Abilene, San Angelo, Wichita Falls), each with its counties and area codes. El Paso keeps Mountain
  time; the caller already offers each lead in its own zone's hours.
- `hubricon leads refill --metro` takes one metro, a list, or `texas`. A night works them in order, each given
  what is still wanted in the time still left, so a metro read to the end hands the night to the next. The
  nightly default is now `texas`.
Verified: tests/test_leads.py 48 pass (3 new: the roll, the deadline, the metro table); engine 1599 pass; npm
  test 1148 pass. The nightly workflow stays paused until #128 to #131 and this reach main.

2026-12-05 · 9a fix · The list engine on the real Dallas-Fort Worth permit list (#128 and #129)
The first runs on real data (data.texas.gov, an in-memory store, nothing written) found what the invented
metro could not:
- One site's gzip body ended early and the whole night ended with it (#128: a bad page, a failing source and
  a night that dies before it writes now cost only themselves; cursors are saved after the rows).
- The cards were wrong where Hagen reads them aloud: "Convenience Store" and "Worth Zoo" as owners, "Metals to
  bars", 800 numbers marked direct, head offices in other states, and "Undercover Eyewear" as the rival of a
  band-instrument maker. Owners now need a given name (leads/names.py); customer and goods words need the
  phrases distributors use; the metro's own area codes come first and a business whose only number is
  another state's is left off; a broad kind (NAICS 423990, 424990) is never given a competitor.
- Chains, branches and giants cost a website read each. A chain count (one aggregate query: 128 taxpayers
  hold 1,301 of the metro's 12,134 wholesale outlets), the permit's taxpayer state and the giants list now
  screen them first, and one outlet of a taxpayer is read, not all.
Verified: tests/test_leads.py and tests/test_harvest.py 112 pass. Dry run on the real list, 14 minutes:
  1,189 businesses read, 53 leads with a same-trade competitor, 47 more waiting for one (5.3% qualified
  before these rules, 8.4% after, with every owner a person and every number in Texas or toll-free).
The nightly `leads` workflow is paused (gh workflow disable) until these reach main: on main it runs the
  old rules against the production list. `gh workflow enable leads.yml` turns it back on.
Next: fill the production list for Dallas-Fort Worth with these rules; Houston when it runs low.

FIXES · 2026-12-04 · the close, after the demo walkthrough (#119 to #125)

On main since 2026-12-04 night (#126, on Hagen's word), with the engraved tree (#127). Two of them closed holes
that production had until then, marked below.
- #119 The presenter's line when no file was dropped says the figure is the sample's.
- #120 A Meet's own link shows "Save my card" on the first screen, before a file.
- #121 A distributor's card-saved page and welcome email lead to the owner app, not the old upload page.
- #122 From the card straight into setup: the card-saved page leaves that browser a two-hour sitting, so "Set up my
  tree" opens setup with no sign-in. It is given only for the business that card page made, no link carries it, it
  ends at the owner's first sign-in, and no alert is emailed before a first sign-in. A fresh security review found
  seven things in the first version; six are fixed in #122 and the seventh is #123.
- #123 IN PRODUCTION UNTIL #126: the card-saved answer handed a business's cancel link and upload link to any card page
  whose typed email matched an existing client. Now only to the card page that made the business.
- #124 IN PRODUCTION UNTIL #126: hubricon.com/app and hubricon.com/forest opened to a blank page in every browser, since
  task 13b: each page's script reached a server module that imports node:crypto. The unit tests run in Node and
  the stills draw the HTML without the script, so nothing saw it. Fixed, and held by
  scripts/browser-graph.test.mjs (every served page's import graph, in CI).
- #125 The invoice export read on /start goes with the owner into setup: dropped once. The line under "Set up my
  tree" says pressing it sends the file, and 01 Your sales is read when setup opens.

Verified:
- npm test: 1,151 tests, 1,148 pass, 0 fail, 3 skipped. The engine tests in CI on each pull request.
- node scripts/close-walk.mjs: the close walked in a real headless browser against the real pages and routes, on
  the invented export, Stripe's card page stood in for: 22 of 22 steps (the export read, the card saved, the line
  under the button, setup with no sign-in and 01 Your sales already read, the tree). Stills:
  docs/review/close-walk-1-card-saved.png, -2-setup.png, -3-tree.png.
- node scripts/pages-open.mjs: 44 served pages opened in a real browser, each with its script running. Without
  #124, /app and /forest show nothing.
- Not verified: the same path in production, with a real card and a real inbox. That is Hagen's dry run
  (docs/manual/DEMO.md section 6).

Next: Hagen's yes to merge the build branch to main, which deploys it. No migration and no new setting in any of
the seven. Then his list in HAGEN.md.

DONE · 2026-12-04 · every task passing

What works, on the build branch (build/hubris-distributors, not on main, TEST_MODE on): tasks 1 to 16.
- Hubris reads a distributor's invoice export, supplier bills and bank statement, and finds slipping, lost and
  won-back accounts, cross-sells, prices left behind, small drops, cost to serve, slow payers, forgotten rebates,
  a supplier's price creep and tools to take over. Each find becomes a call sealed on the Record before it goes
  out and is graded on the client's own files later; the card is charged once $1,000 is proven.
- The owner app: Home with the tree, The Calls, The Verdict, The Audience, The Wiring, Ask Hubris, setup on the
  call, push alerts, and Connect your LLM. Every name and figure on the tree reads at a glance on a phone (#111).
- The buyer ordering page: a two-tap reorder from a signed, revocable link, standing orders placed before the
  cut-off, bookings onto The Audience's path, and confirmations with an invoice to buyers who leave an email.
- The site: the home page (section 14.1), /start for a distributor (four columns, the stacked total, measured at
  0.62 s unthrottled and 5.22 s on an emulated mid-range phone on Slow 4G, #112), /book, demo mode on the
  prospect's own figures (a Meet booked on a call carries them since #110), six distributor courses with their
  worksheets, and the legal pages.
- Hagen's Forest: the north star, the caller dashboard on the nightly call list, Meets, and every client's tree.
- The tree moves: a pulse up the trunk at rest, a half-second camera glide, and each real change played once, the
  first time the owner sees it: a new order's leaf, a slip, a loss, a win back, a tool taken over, and Hubris's
  ring when it sends a call. With less motion asked for, nothing moves.
- Tests: npm test 1106 pass, 0 fail, 3 skipped; the engine tests in CI; the golden path end to end on fakes.

Waiting in HAGEN.md: a look at the tree's motion, every frame in docs/review/: motion-pulse-1 to -6,
  motion-ring-1 to -3, motion-glide-in-1 to -4, motion-glide-out-1 and -2, motion-calm and motion-calm-cut
  (task 16a); motion-order-1 to -5, motion-slip-1 to -5, motion-lost-1 to -5, motion-wonback-1 to -5,
  motion-takeover-1 to -5 and motion-acted-1 to -3 (task 16b); the
  migrations to apply once the build reaches main (agent, bookings, push, founders, call list, caller, Meets,
  buyer orders, standing orders, MCP); production keys (VAPID, Stripe test price and customer portal, ORDER_LINK_SECRET
  as a GitHub secret, the Resend sending domains); the looks at every room, course and page, each with its stills;
  a read of the legal pages and of Hubris's notes to buyers; and the live switch (TEST_MODE off).

Left for Hagen's judgement, not changed: the $25 grading floor against a slow payer's credit; owners have no way
  yet to enter their suppliers' rebate tiers; two buyers booking one slot at the same instant (no unique index).

2026-12-04 · 16b · The tree moves on its real events; task 16 passing
The events: lib/tree_events.js compares the view with a small snapshot of what the owner last saw of Home (kept
  in the browser's localStorage per business, saved on every Home draw before anything plays) and returns the
  new orders, slips, losses, wins back, tools taken over and calls Hubris sent. No snapshot plays nothing, and a
  refresh plays nothing. stepsOf puts them in a calm order; assets/owner-tree.js play stages each one.
The drawing stays a pure function of the data: lib/tree.js only marks the parts that move (the newest order's
  leaf, the soot, the won-back stitch, each account's thread). For a change of state the old drawing comes from
  the same function (treeBefore) and gives way to the new; each moving line is split per subpath so its stroke is
  timed along the branch. When a step ends the marks are removed and the tree is its still frame exactly; the
  capture script checks that for every kind. With less motion nothing plays.
Hubris acting: the top-bar pulse gives one brighter ring (.is-acting, 1.2 s) and a short line beside it, "Wrote to
  Uptown Breakfast Club, and 9 more" on the sample; the line shows with less motion too, the ring does not.
Frames: docs/review/motion-order-*, -slip-*, -lost-*, -wonback-*, -takeover-* and -acted-* (node scripts/owner-still.mjs
  --motion), each looked at. Four older stills were retaken because they were stale against earlier tasks (the
  Verdict's rebate call now reads $924, the caller's Meet screen its demo line). npm test: 1106 pass, 0 fail, 3 skipped.

2026-12-04 · 16a · The tree at rest breathes, and the camera glides; task 16 still failing (16b next)
The pulse: a faint blue dash rises from the money roots up the trunk every 6 s, on the money thread itself and
  cut around every name, figure and the shield (lib/tree.js, the tp-rise group; CSS keyframes in hubricon.css).
  It plays only once the script makes the tree live (lib/motion.js breathe), pauses in a hidden tab, and rests off
  its path, so every still frame is unchanged. On the owner app, the home sample tree and the demo. The top-bar
  Hubris ring breathes outward every 4 s.
The glide: lib/motion.js glide moves the viewBox in 0.5 s on --ease-out, shared by the owner app, home-tree.js
  (0.7 s before) and the demo (1.4 s before). The owner tree had no camera, so assets/owner-tree.js adds scroll and
  pinch zoom, a drag when zoomed, + and −, "The whole tree" and "Go to an account"; a tapped branch glides in
  before its page opens, and coming back glides out. The tree is redrawn at the level the zoom shows (levelAt).
Less motion: no pulse travels and every glide is an instant cut; both paths are tested.
Verified: npm test 1096 pass, 0 fail, 3 skipped. Frames from `node scripts/owner-still.mjs --motion` looked at:
  motion-pulse-1..6, motion-ring-1..3, motion-glide-in-1..4, motion-glide-out-1..2, motion-calm and -calm-cut
  (with reduced motion emulated: 0 animations, the jump cut at once to the close level). The owner, demo and
  visitor stills retaken (Home now shows the camera controls; visitor stills hold the pulse at rest).
Next: 16b, the five event animations (new order, slips, lost, won back, takeover) and the ring's brighter pulse
  when Hubris acts.

2026-12-04 · 10 fix · /start speaks to a distributor, and the minute is measured; task 10 passing
/start in a distributor's words: the "No file handy? Type five numbers." panel was an A/C shop's (jobs, their
  prices, how many a month, parts and labor). A distributor's prices live on invoice lines, which five typed numbers
  cannot stand in for, so the panel and its result block are retired to archive/start-five-numbers-2026-12-04.html
  and .mjs (README rows added). In its place the first screen names the four columns Hubris reads, Customer, Invoice
  date, Product and Amount, each with the other headers lib/importer.js takes for it (NEEDED now exported); and a
  file it cannot read is answered with what it missed plus "Hubris reads four: the customer, the invoice date, the
  product and the amount." (lib/start.js COLUMNS_LINE). A bank's CSV and a Shopify or Amazon export are each one fold
  down, worded neutrally ("A bank statement reads here too.", "A Shopify or Amazon export reads here too."). The
  objections are a distributor's: Fresho, the accounting system and the reps; whether a price change costs an
  account; whether the invoice file is safe; and $1,000 a month. "Jobs done" became "orders" in the grade line. The
  start-visual is now Henderson Supply's invented export flowing to its top three finds (scripts/pages-v2.mjs
  startExample, labelled "An invented example"); how-it-works and data/inputs.json say the invoice export. BRAND.md's
  /start section says it.
The minute: measured, on this PC (AMD Ryzen 7 2700, 16 GB, Windows 11, Microsoft Edge headless), with
  `node scripts/visitor-still.mjs start-timed [--phone]`: the home page opened cold (no cache, a fresh profile,
  compressed as Vercel sends it), "See my numbers →" pressed, Henderson's invented export dropped on /start, the clock
  stopped when the stacked total shows; the middle of 3 visits. Measured: 0.62 s unthrottled (0.76 s before this
  change); 5.22 s on a mid-range phone on 4G, emulated as DevTools' "Slow 4G" with the CPU slowed 4 times at 390 by
  844 (6.36 s before): landed 2.5 s, /start ready 4.4 s, drop to total 0.8 s. The script's own run does not count the
  seconds a person takes to find their export. Cut: the tree's code (lib/tree.js, lib/tree_data.js, about 117 KB)
  loads when a file is dropped, and the figure stays hidden until it is drawn; lib/meet.js takes digits from a new
  lib/phone.js instead of lib/caller.js (21.6 KB); every module of the first screen is hinted by modulepreload. The
  first screen's module graph went from 19 files and 441,918 bytes to 13 and 302,358.
The budget (scripts/start-page.test.mjs, "the minute"): the first screen (the page, its stylesheet, its static module
  graph and the rate card) measures 582,215 bytes, 156,764 gzipped, in 16 requests; the budget is 640,000 bytes,
  175,000 gzipped and 18 requests. Estimate, not measured: on Slow 4G that is about 0.8 s on the wire plus three
  round trips, under 2 seconds to a working page. The test fails if the tree's code or caller.js joins the first
  screen, or the modulepreload hints stop matching the graph.
Task 10: section 14's "Done means", apart from the course, is true: the minute above; the $12,000 bar's honest note
  (10a, 10b); a Meet booked from the caller or the site shows the prospect's name, city and file figures (#110,
  verified again here: lib/meet_token.test.mjs 5 pass and golden path steps 2, 3 and 8 pass); every figure says where
  it came from and every invented example is labelled (says-what-it-is passes). Task 10 is marked passing.
Verified: npm test 1088 tests, 1085 pass, 0 fail, 3 skipped. scripts/says-what-it-is.test.mjs, build-pages,
  site-blocks and start-page pass; node scripts/build-pages.mjs leaves index.html unchanged. Stills retaken:
  docs/review/start-desktop.png and start-phone.png (the result of Henderson's drop); State A looked at on a desktop
  and a narrow screen, and the four columns set four across on a desktop.
Next: task 16, the tree's motion

2026-12-04 · 7 fix · Every name and figure on the tree reads at a glance on a phone and a laptop; task 7 passing
Verified: npm test 1081 pass, 0 fail, 3 skipped (lib/tree.test.mjs 2 new, each failing on the code before it: the
  phone's Home named 2 of 8 accounts, "FRESHO · $499/MO" read 10.5px on the home page). The new tests read every text
  of the drawing for a 366×695 phone at the far level and a 1120×773 laptop at the middle (Home), the laptop far, the
  three whole-tree stills and the home page's sample on a desktop and a 390px phone: the names drawn are min(8 or 12,
  accounts), also for a five-account business; no name or figure box meets another text; a name or a text holding
  "$" is 11px or more on screen, a small capital label 9px or more. Before, on the 366px phone: 2 names, figures
  10.1px, "$499/MO" 9px, "RECORDS FROM JUNE 2025" 6.3px; on the 1120px laptop's middle: 11 names, the plaque's
  "$79/MO KEPT" 8.5px and it touched the Fresho label. After: 8 and 12 names, every figure 11px or more (names 13px on
  a phone, 15px on a laptop), every small capital 9px or more. lib/tree.js places the name strips after every branch,
  the largest account first, clear of the title scroll, the crest and pulse, the medallions, the root labels and the
  plaque; one with no room by its tip lies level farther out on rings from the tip, traced back by the dotted
  hairline. The plaque reads on two lines, the dollars kept in blue at a figure's size, on a plate set where it covers
  no other label. drawTapestry takes `screen`, the width a page shows it at, so the home page's sample (drawn at
  1200 and shown narrower) is sized for its frame; assets/home-tree.js redraws it for the frame it finds, a phone's
  at the frame's own width. Not covered: a phone drawn at the middle level (only the setup seedling uses it) names 6
  of 12; start.js's found tree and the demo page's close view were not measured.
  Stills retaken: docs/review/tapestry-*.png, owner-desktop-{live,quiet,loading,broken,stale,ask}.png,
  owner-phone-{live,ask,setup-mid}.png, home-desktop.png, home-phone.png, home-stop-desktop.png, home-stop-phone.png.
Next: Hagen's look at the still frame (HAGEN.md), then task 16, the tree's motion
2026-12-04 · 10 fix · A Meet booked on a call shows the prospect's own figures
The gap (an audit of section 14's "Done means"): a Meet booked from the caller had the prospect's name and city, but
  its demo always showed the sample's figures, because the file link Hagen texts was a bare /start, so a file
  dropped there was never tied to the Meet. Now the link is the Meet's own, https://hubricon.com/start?meet=<token>
  (lib/meet_token.js): the Meet's id and the day the link stops (a week after the Meet), sealed with AES-256-GCM
  under a key derived from CHECKOUT_TOKEN_SECRET, so the id never shows in the link and a changed, made-up or expired
  token opens nothing. /start (assets/start.js) reads ?meet= and sends it back, as it came, with the drop notice it
  already sends (lib/found.js dropNotice), adding the figures it already shows the visitor (keptOf: the stacked
  total, the cost of waiting and the finds, never a row). POST /api/book opens the token (lib/book.js dropAnswer,
  given meetOf by api/book.js, since book.js also runs in the browser) and writes the figures onto that Meet's
  existing public.meets.figures column and no other; a token that does not open is ignored and the drop is noted as
  before. The demo (lib/demo.js figuresFor, unchanged) then shows them under "FOUND IN THE FILE YOU SENT", and the
  strip says "Their own file"; without a drop it still shows the sample's under "FOUND IN THE SAMPLE FILE". The
  caller's booked panel shows the text with the Meet's own link to copy and says the link is this Meet's, shows the
  range under THEIR FILE, BEFORE THE CALL once a file lands, and Hagen's drop alert opens that Meet's panel. Without
  CHECKOUT_TOKEN_SECRET the text carries the bare /start, as before. No migration, and no new setting.
Verified: npm test 1084 pass, 0 fail, 3 skipped. lib/meet_token.test.mjs (5 new, each failing on the code before it,
  where lib/meet_token.js did not exist): the link round-trips and shows no raw id; a flipped character, another
  secret, a wrong length or a day past the week opens nothing; the text carries the Meet's own link; a forged token
  writes nothing; the drop with the token writes the figures to that Meet and not to a second one; the demo of that
  Meet shows them as theirs, and before the drop the sample's, labelled as the sample's; /start without the
  parameter sends what it sent before. Golden path step 2 checks the link is the Meet's own and its id sealed;
  step 3 drops Henderson's invented export on it and the Meet's demo shows the figures, and Hagen hears "A file was
  dropped" (step 8's list of alerts gains it). scripts/start-page.test.mjs holds the token in the drop notice. The
  hand-off files did not change.
Next: the other task 10 fix still owed, measuring the minute on /start; then task 16, the tree's motion

2026-12-04 · 15b built · Standing orders, and the buyer's confirmation, invoice and receipts; task 15 passing
Verified: npm test 1079 pass, 0 fail, 3 skipped (lib/standing.test.mjs 9 new and lib/standing_route.test.mjs 14 new,
  each failing on the code before it: neither lib/standing.js nor lib/order_place.js existed). From the done screen,
  "Make this a standing order" opens the usuals with the order's amounts and asks when: every delivery day, or every
  week on one of them; on the page, STANDING ORDERS shows each with its next run and the moment it can still be
  changed, and Skip next, Don't skip, Pause, Resume, Change and Stop (asked once). Only the link's own account's are
  seen or changed. lib/standing.js (pure, tested on fixed dates) places the run for delivery day D six hours before
  the cut-off on the day before, so the hourly catch-up (scripts/hubris-catchup.mjs) has six passes at it; after the
  cut-off it is said missed to the owner and the Forest, never placed late. lib/order_place.js places it as an
  ordinary order at that day's prices, drops and names an item marked out or hidden, refuses to double the buyer's own
  same order, and the store refuses a second run for one delivery day. A buyer may leave an email (shown masked); then
  each order brings a confirmation with its invoice from the distributor (lines at the account's prices, total, order
  number, placed and delivery days, the distributor's name, postal address and phone, "Payable on your usual terms
  with Henderson Supply."; Hubricon is not named), each booking a receipt, a standing order a reminder a day before it
  goes in, and a note if the owner stops it; every one carries the postal address and a one-click unsubscribe
  (RFC 8058 headers), and none goes, nor is offered, until The Wiring has the postal address. The distributor gets an
  email for each booking and each standing-order change, and the feed and The Wiring show them, with Stop. All of it
  through the outbox: claimed, never twice, to FOUNDER_EMAIL while TEST_MODE is on. Found and fixed on the way: the
  memory store gave orders no id, so with two orders waiting the delivery pass could email the first one twice.
  Taking the stills: the bar's button ran off a phone, so it reads "Save it" in the editor, and the stills pin the
  fixed bar to the shot's width. Migration supabase/migrations/20261204000011_standing_orders.sql, not applied.
  Stills: docs/review/order-standing-phone.png, order-standing-done-phone.png, order-standing-new-phone.png,
  order-standing-stop-phone.png, order-invoice-desktop.png, order-invoice-phone.png,
  owner-desktop-wiring-standing.png, owner-phone-wiring-standing.png; order-done-phone.png and owner-*-wiring.png retaken.
Next: task 16, the tree's motion

2026-12-04 · 15a built · A buyer books a time from their ordering link, and it stands on The Audience's path
Verified: npm test 1056 pass, 0 fail, 3 skipped (lib/order_route.test.mjs 6 new, lib/owner_audience.test.mjs 2 new; each
  fails on the code before it). Under the usuals on Joe's Diner's ordering page, behind a hairline and below the reorder,
  BOOKINGS lists the account's own bookings ahead and "Book a time" opens one of Henderson Supply's booking types, a day,
  a time and a note; "Booked." follows with the day, time and type and the distributor's phone for changes. The view
  carries the open days and times (lib/owner_audience.js buyerBookView) and only this account's bookings, never a note;
  POST /api/order { do: "book" } (lib/order_route.js) writes by "buyer" for the signed link's own account, whatever the
  body names, and refuses a day gone by, a day or time not offered, a slot already booked and a fifth booking ahead.
  With the bookings unreadable the order page goes on without the section, and a booking that fails is the phone-number
  fallback ("Call Henderson Supply to book this."), reported to the Forest as before. The owner sees it on The
  Audience's path and day list, its stone naming the buyer and their note, moves or cancels it as their own, and finds
  it in the feed as a BOOKING row (lib/owner_calls.js bookingFeedRow), read from the same store as the room. Taking the
  stills found that four stones close together on the path wrote their labels over each other; lib/tree.js drawPath now
  tries the other side, then beside, before a label runs into another (test in lib/owner_audience.test.mjs; the
  three-stone stills are unchanged). Stills: docs/review/order-book-phone.png, order-booked-phone.png,
  owner-desktop-audience-buyer.png, owner-phone-audience-buyer.png; order-full-phone.png and book-*.png retaken.
Next: 15b, standing orders, invoices and notifications

2026-12-04 · 14 fix · Each order's margin is its own lines'
Verified: npm test 1048 pass, 0 fail, 3 skipped. lib/defense.js serveLedger looked an order's lines up by account and
  invoice, but orders from ordersOf carry no invoice, so it fell back to every line the account had that day: two
  invoices to one account on one day were each credited the whole day's margin, overstating both the small-drop and
  the cost-to-serve figures. An order's margin now comes from its own line numbers (lib/defense.test.mjs, which fails
  on the old code). Henderson has no such day, so no find, course figure or stamp changes.
Next: task 15

2026-12-04 · 14g built · Cost to Serve, the sixth distributor course; task 14 passing
Verified: scripts/learn/cost-to-serve.test.mjs 6 pass; lib/defense.test.mjs 8 pass; npm test 1047 pass, 0 fail, 3
  skipped. Eight lessons, each asking one question, run Henderson Supply's invented invoice lines (the 3,308 of its six
  months, June 1 to November 30, 2026), bills and drive times through Hubris's own cost-to-serve rule (lib/defense.js:
  six months' margin, less a drive for each delivery and the cost of waiting for the money at 8% a year, read from 3
  deliveries; below zero is a find unless the account is already a small drop; worth twice the six months' loss).
  lib/defense.js now exports serveLedger(), the per-account book both delivery rules decide on; defense() reads it,
  its finds are unchanged, and two new tests hold the helper's net to the rule's decision (on Henderson, and on a
  made-up account whose wait sinks it). Henderson's book: 39 of 40 accounts read (Blue Door Catering had 1 delivery),
  $230,133.45 of margin, $37,452.80 of drives, $5,094.79 of waiting, $187,585.86 left. The only two below zero,
  Rowlett Bait & Grill (−$2,065.47) and Lakeview Snack Bar (−$2,005.54), are small drops, reported once, so Hubris
  makes no cost-to-serve call on the book; no costly account was invented and the fixtures are unchanged. The course
  shows the whole book, the two counted once, the account closest to the line (Rockwall Harbor Kitchen, $1,020.06
  left: it would tip at 23 deliveries for the same buying, at a 120-minute drive or at a 5.5% margin), and says the
  example has no cost-to-serve call to show or to judge. Joe's Diner is walked through lessons 1 to 3. Every figure
  is a fill from data/learn-cost-to-serve.json; the script checks every account against serveLedger and defense()
  before it writes, and every chart, table and worked box says "An invented example". The worksheet
  (learn/files/hubricon-cost-to-serve.xlsx, Excel 2010 functions only) was recalculated with the formulas package
  (about eight minutes) and agrees with Hubris on all 40 accounts; its stamp fails the test if the sheet, its
  generator, the example or the fixtures change. The new chart (serveBookSVG) draws the book in ink and the two below
  zero in blue. With every shelf course live, the hub, the library and the menu draw no Planned section. Stills:
  docs/review/cts-course-desktop.png, cts-course-phone.png, cts-lesson-desktop.png, cts-lesson-phone.png
Next: 15, Buyer ordering part two, and The Audience

2026-12-04 · 14 fix · A forgotten rebate is expected whole, its quarter is never skipped, and its feed says it is the owner's
Verified: npm test 1037 pass, 0 fail, 3 skipped. Four bugs the Forgotten Rebate course turned up in Hubris, each with a
  test that fails on the old code. lib/calls.js callFromFind expected a twelfth of every find's worth in a call's 30
  days, so a $924 rebate credit was called at $77 and grade() capped it there; a find marked once (a rebate) is now
  expected whole (lib/calls.test.mjs). lib/defense.js stepped rebate quarters by three months from the tier's start
  date, so a tier entered from March 31 skipped the second quarter; it now steps from each quarter's first day, and
  matches a supplier's name however the owner cased or spaced it (lib/defense.test.mjs). lib/agent.js feedLineOut:
  once a call is out, an internal move the owner makes (a rebate claim, a supplier's price) reads "Yours to send:"
  instead of "On it:" (lib/agent.test.mjs). The demo (assets/demo-henderson.json) now shows the rebate called at
  $924; the course's fills, worksheet stamp and page were regenerated.
Next: the last distributor course, Cost to Serve

2026-12-04 · 14f built · The Forgotten Rebate, the fifth distributor course
Verified: scripts/learn/forgotten-rebate.test.mjs 6 pass; npm test 1034 pass, 0 fail, 3 skipped. Eight lessons, each
  asking one question, run Henderson Supply's invented supplier bills (1,385 lines on 547 bills from 7 suppliers) and
  the one tier its owner told Hubris about (Gulf Coast Poultry, 2% on a quarter's purchases once they reach $37,000,
  from April 1, 2026) through Hubris's own unclaimed-rebate rule (lib/defense.js: a quarter that reached the tier,
  and no credit from the supplier within 60 days of its end; worth the credit itself). The second quarter of 2026
  ($39,109.76) was credited $782.20 on July 20, a credit memo on the bills; the third ($46,224.48) had no credit 61
  days after it ended, worth $924; the fourth is open, $2,164.16 short of the tier with 31 days to go. Lesson 4 shows
  the bank statement: no deposit from the supplier, and each of the 19 payments to it after the credit was one bill
  in full, so the memo had not yet come off a payment. Lesson 8 is the claim to the supplier's rep, the paperwork,
  and what Hubris does: the move is internal, writes to no one, waits 24 hours under Coming up and then reads "Yours to send";
  the claim is the owner's to send. It is judged by running Hubris's own measure as if the call had gone out on
  October 31 ("No credit from GULF COAST POULTRY since the call.", credited $0) and over the 30 days after the second
  quarter ended (its $782 credit). Every figure is a fill from data/learn-forgotten-rebate.json; the script checks
  every quarter against defense() and findAll before it writes, and every chart, table and worked box says "An
  invented example". The worksheet (learn/files/hubricon-forgotten-rebate.xlsx, Excel 2010 functions only) was
  recalculated with the formulas package and agrees with Hubris on every quarter's purchases, state, credit, what
  the tier owes and worth, and on every other supplier's third quarter; its stamp fails the test if the sheet, its
  generator, the example or the fixtures change. The new chart (rebateQuartersSVG) draws the quarters in ink, the
  forgotten one blue and the open one in outline, under the dashed tier. The course ends, after lesson 8 only, with
  the same close as the other courses. Stills: docs/review/fr-course-desktop.png, fr-course-phone.png,
  fr-lesson-desktop.png, fr-lesson-phone.png
Next: the last distributor course, Cost to Serve

2026-12-04 · 14 fix · Buyer emails meet their own move's house rules; phone stills show the phone's own bar
Verified: npm test passes. lib/attack.test.mjs: a 6% price note waits for a yes, a price note to a top account needs
  the heads-up, a price note still counts against one message a week, and each subject says what the note is about.
  The phone stills now show the bar a phone shows (the wordmark, See my numbers and the menu); Sign in over the
  wordmark was the still harness, not the site. All visitor stills re-taken
Next: 14f, The Forgotten Rebate

2026-12-04 · 14e built · The Slow Payer, the fourth distributor course
Verified: scripts/learn/slow-payer.test.mjs 6 pass; npm test 1025 pass, 0 fail, 3 skipped. Eight lessons, each asking
  one question, run Henderson Supply's invented invoices (their due and paid dates) through Hubris's own slow-payer
  rule (lib/firstrun.js: over an account's last six paid invoices, a middle days to pay 15 or more past the middle of
  its terms, 30-day terms where an invoice has no due date; worth the cost of the cash kept waiting, at 5% to 10% a
  year). Northside Grill, number 17 of 40 accounts, pays in a middle of 57 days on 30-day terms, 27 days past, and every
  one of its 61 paid invoices took 54 to 62 days; at $124.31 a day of invoices over the last year ($45,374 on 46
  invoices) that keeps about $3,356 waiting, worth $167 to $335 a year. On the file's last day it has 8 invoices open,
  $7,703.75, 4 of them past due ($3,822.50). Every other account of the 39 with six paid invoices pays inside its terms
  (the next slowest, Trinity Groves Noodle House, in 27 days; Joe's Diner in 22.5). Lesson 6 weighs a 2% discount for
  paying in 10 days ($907 a year on Northside) against the wait. Lesson 1 shows the bank statement agreeing with the
  invoice file's paid dates. Lesson 8 shows the house rules letting the call through, the 24 hours under Coming up,
  the note Hubris writes (quoted from messageFor itself) and how the call is judged, by running Hubris's own measure as
  if it had gone out on October 31: "pays no faster since the call", credited $0. Every figure is a fill from
  data/learn-slow-payer.json; the script checks every account in the book against findAll and every bank deposit
  against its invoice before it writes, and every chart, table and worked box says "An invented example". The worksheet
  (learn/files/hubricon-slow-payer.xlsx, Excel 2010 functions only) was recalculated with the formulas package and
  agrees with Hubris on every account's invoices, paid count, days to pay, terms, days past, year, money waiting,
  state, worth, open and past-due invoices; its stamp fails the test if the sheet, its generator, the example or the
  fixtures change. The new charts (payDaysSVG, payBookSVG) draw the days inside terms in ink and the days past them in
  blue. The course ends, after lesson 8 only, with the same close as the other courses. Stills:
  docs/review/spay-course-desktop.png, spay-course-phone.png, spay-lesson-desktop.png, spay-lesson-phone.png
Next: the next distributor course, The Forgotten Rebate

2026-12-04 · 14 fix · Each call goes out with its own note
Verified: npm test 1017 pass, 0 fail. lib/agent.test.mjs now holds every queued message to the note written for
  its own kind; against the old lib/outreach.js it fails ("small_drop is not a reorder reminder"), with the fix it
  passes. A stale price, a small drop, a costly account and a slow payer each have their own note; a rebate, a
  supplier's rise or a tool has none, and sendBuyerEmail holds rather than sending nothing in particular
Next: 14e, The Slow Payer

2026-12-04 · 14d built · The Small Drop, the third distributor course
Verified: scripts/learn/small-drop.test.mjs 6 pass; npm test 1016 pass, 0 fail, 3 skipped. Eight lessons, each asking
  one question, run Henderson Supply's invented invoice lines, supplier bills and drive times through Hubris's own
  small-drop rule (lib/defense.js: a drop is short when its margin, at each line's cost that day, is under the drive
  there and back at $1.10 a minute; three short in the last six is a small drop). Lakeview Snack Bar (40 minutes away,
  $88.00 a drive) and Rowlett Bait & Grill (41 minutes, $90.20) each take two bags of flour a week that earn $13.96, so
  every one of their last six drops is short; they are worth $1,930 to $3,860 and $1,987 to $3,975 a year, $3,917 to
  $7,835 together, and last year their drops cost $3,940 and $4,011 more than they earned. Joe's Diner, 12 minutes away,
  earns $133.06 or more on every drop. Lesson 6 sizes the order that pays for its stop (13 bags, $393.90; $382.01 in
  sales at Lakeview's margin share) and the fee that closes the gap ($74.04). Lesson 8 shows the house rule (the call
  is Coming up for 24 hours, since Lakeview is not in the top five), the call Hubris makes and how it is judged, by
  running Hubris's own measure on the file's last 30 days as if a call had gone out on October 31: it credits $0 and the
  page says no call was made. Every figure is a fill from data/learn-small-drop.json, the script checks every account
  in the book against defense() and findAll before it writes, and every chart, table and worked box says "An invented
  example". The worksheet (learn/files/hubricon-small-drop.xlsx, Excel 2010 functions only) was recalculated with the
  formulas package and agrees with Hubris on every drive, delivery date, margin, count, shortfall, state, worth and
  margin share checked, and on the course's smallest order that pays; its stamp fails the test if the sheet, its
  generator, the example or the fixtures change. The new charts (dropsSVG, bookSVG) draw what a drop earned in ink
  and the shortfall in blue. The course ends, after lesson 8 only, with the same close as The Account Rhythm. Stills:
  docs/review/sd-course-desktop.png, sd-course-phone.png, sd-lesson-desktop.png, sd-lesson-phone.png
Next: the next distributor course, The Slow Payer

2026-12-04 · 14c built · The Stale Price, the second distributor course
Verified: scripts/learn/stale-price.test.mjs 6 pass; npm test 1008 pass, 0 fail, 3 skipped. Eight lessons, each asking
  one question, run Henderson Supply's invented invoice lines and supplier bills through Hubris's own two rules (the
  check against the other accounts in lib/firstrun.js and the check against cost in lib/defense.js): every cost rose
  6% on the March 2 bills, Henderson repriced on March 16, and Cedar Creek Café, Pecan Street Kitchen and Trinity
  Taqueria kept last year's prices. They are $287, $235 and $231 a month behind their cost ($235, $201 and $189
  behind the others), worth $4,528 to $9,056 a year together, and each 6% rise waits for the owner's yes under the
  5% house rule; Joe's Diner kept up. Every figure is a fill from data/learn-stale-price.json, the script checks each
  account against defense() and findAll before it writes, and every chart, table and worked box says "An invented
  example". The worksheet (learn/files/hubricon-stale-price.xlsx, Excel 2010 functions only) was recalculated with
  the formulas package and agrees with Hubris on every price, state, month and worth checked; its stamp fails the
  test if the sheet, its generator, the example or the fixtures change. The new chart (priceGapSVG) draws the
  account's price in ink and the gap in blue. The course ends, after lesson 8 only, with the same close as The Account
  Rhythm. Stills: docs/review/sp-course-desktop.png, sp-course-phone.png, sp-lesson-desktop.png, sp-lesson-phone.png
Next: 14d, the next distributor course (The Small Drop)

2026-12-04 · 14b built · The shelf swap
Verified: npm test 1000 pass, 0 fail. /learn's shelf is the plan's six distributor courses in its order: The Account
  Rhythm (live, featured) and The Stale Price, The Small Drop, The Slow Payer, The Forgotten Rebate and Cost to Serve,
  each Planned with its lesson plan and a "do it tonight" lesson, linking nowhere, each with its own engraved rosette
  (the hub's mosaic shows the six as a set). The eight old entries carry shelf "archive": the six written ones keep
  their URLs and are listed on /learn/archive, and leave the Education panel, the phone menu, the footer and the hub,
  which links to the archive once at its foot. /learn's heading and description speak to distributors. Stills:
  docs/review/learn-desktop.png, learn-phone.png, archive-desktop.png
Next: 14c, The Stale Price written in full

2026-12-04 · 14a built · The Account Rhythm, the first distributor course
Verified: scripts/learn/account-rhythm.test.mjs 6 pass; npm test passes. Eight lessons, each asking one question, run
  Henderson Supply's invented invoices through Hubris's own rules: Joe's Diner on its 7-day rhythm, Acme Foods 9 days
  late and three orders at 73% of the nine before, Blue Door Catering lost after 174 quiet days, Marigold Café back
  after a 70-day pause, and 96% of quiet spells ending in an order anyway. Every figure is a fill from
  data/learn-account-rhythm.json and every chart and worked box says "An invented example". The worksheet
  (learn/files/hubricon-account-rhythm.xlsx) was recalculated with the formulas package and agrees with Hubris on
  every value checked; its stamp fails the test if the sheet, its generator or the example changes. The course ends,
  after lesson 8 only, with "That's how to do it by hand. Or drop your file and Hubris does it in seconds." and See
  my numbers. Stills: docs/review/learn-desktop.png, course-desktop.png, course-phone.png, course-late-desktop.png,
  course-late-phone.png, course-end-desktop.png, course-card-desktop.png
Next: 14b, the shelf swap (the six distributor courses on /learn, the old six to /learn/archive)

2026-12-04 · task 13 passing · 13c: the connector in the Forest, the YOUR LLM root and the pages
Verified: npm test 989 pass. The Forest's activity log says "The owner made a key for their LLM." and "The owner
  turned their LLM's key off." beside each question the LLM asks (lib/forest.test.mjs). In lib/owner_mcp.test.mjs
  a client's tree has no YOUR LLM root with no key, with a key alone, or after only tools/list; the first question
  grows it ("since" its day), another client's question grows nothing on this one's tree, and turning the key off
  takes it away. /offer's fourth step is "Connect your LLM." (Optional); /terms (card-llm), /privacy (#llm) and
  /your-data say what the key reaches, what is logged and that nothing the LLM sends seals, sends or charges.
  Section 15's three "Done means" are true on fakes
Next: task 14, Education

2026-12-04 · 13b built · Connect your LLM: the button, its panel and the setup file
Verified: lib/owner_mcp.test.mjs 6 pass on fakes. "Connect your LLM" with "Claude, ChatGPT, and others." under it
  sits in The Wiring's YOUR LLM panel and beside the Ask Hubris bar in every room, and opens one panel. Make my
  key keeps only the key's hash, for the owner's own business, and logs it without the key; a second key turns
  the first off. The Claude line's link, sent as Claude sends it, lists the tools and answers slipping_accounts
  for Henderson Supply (Acme Foods, Blue Door Catering); turned off, the same link answers 401. Another client's
  key reads only its own business. The setup file carries the goal, the steps and the checkpoints and passes the
  says-what-it-is check. Stills: docs/review/owner-desktop-connect.png, owner-phone-connect.png
Next: 13c, the connector's actions in the Forest

2026-12-04 · 13a built · The distributor tools of the MCP connector (1.11.0)
Verified: lib/mcp/hubris.test.mjs 8 pass through POST /mcp on the fake database. Client A, holding Henderson
  Supply's invented files, asks slipping_accounts and is told Acme Foods (slipping, with the reminder already
  out) and Blue Door Catering (lost), each with an estimate, its assumption and its invoice lines, and that
  Marigold Café came back; account_rhythm shows Acme's 9-day gap, usual order, margin after freight, days to
  pay, last 12 orders and the two it missed; stale_prices finds the three accounts on old prices against the
  supplier bills; todays_orders lists the ordering-page orders placed and delivering on Nov 30, Dallas time.
  Client B's marker never reaches A's answers and A's accounts never reach B's. Every answer passes the
  says-what-it-is check. npm test 974 pass, 0 fail
Next: 13b, the "Connect your LLM" button, its panel and the setup file

2026-12-04 · 12 passing · The golden path
Verified: scripts/golden-path.test.mjs 9 pass (the 8 todos are real checks now), engine/tests/test_golden_path.py 3
  pass, and 3 new go-live tests. One invented story on fakes, in test mode. The list engine's first lead of an
  invented night on Testville (Blackland Paper Goods Wholesale, its competitor and why) is on the caller at 9 a.m.;
  Meet booked makes the invite, the text with the Meet link and the export link, and the demo under the lead's name
  and city, and Hagen's phone gets "A Meet was booked". The sample export reads in about 0.15 s into one yearly
  range and ranked finds. The card is saved at $0 ("A card was saved" to the phone), setup runs on the call (sales
  file, bank, bills, house rules), the tree opens with its roots and the first run's moves under Coming up, all
  sealed on a Record that verifies. The house rules hold the top account's reminder and three reprices for a yes;
  the owner says yes; a month on the next files grade them: Fresho stopped ($499) and three reprices paid ($212,
  $188, $174) land, $1,074.33 proven, each with its rosette's blue thread; Acme's reorder is credited only $121
  above how often quiet accounts came back anyway, under its range, so it counts nothing. "First $1,000 proven"
  goes to the phone. The engine reads the hand-off and charges the saved card once, on a fake Stripe with a test
  key, and not before the call that crossed $1,000; the paid invoice mirrors in and the Forest shows the client
  Paying. A buyer's link from The Wiring repeats Joe's Diner's last order in two taps: order 1001 joins the
  invoice rows, the tree and the feed, the Forest's funnel hears order_placed, and the order email reaches Hagen
  marked "[TEST, meant for ...]". npm test 974 pass, 0 fail
Fixed on the way: engine golive.proven_total read only `directives`, which Hubris never writes, so a distributor's
  card would never have been charged; it now adds Hubris's graded calls (public.hubris_calls) too
Next: 13, Connect your LLM

2026-12-04 · 11c passing, so 11 passing · Turning ordering on, and the buyers' links
Verified: lib/owner_ordering.test.mjs 5 pass, through the owner route on Henderson Supply's invented files. Before
  ordering is on, The Wiring's YOUR ORDERING PAGE panel is one form (delivery days, the cut-off, the phone buyers
  call, items to hide) and says "No buyer link exists until you turn it on."; asking for a link answers 409.
  Turned on for Mon and Thu by 2 p.m., it says "Delivering Mon and Thu. Orders in by 2:00 PM go on the next
  delivery day from tomorrow." and the tree grows its ORDERING PAGE root. Joe's Diner's link comes with the text
  the owner sends from their own phone ("Hi, it's Henderson Supply. You can order from us here any time, in two
  taps: ..."), is the same link each time it is asked for, opens Joe's page without the hidden item, and after
  Revoke opens nothing (410); the next link is version 2 and opens. Out of stock on eggs takes them off every
  buyer's page and back with one tap. The orders download as a .csv with invoice-export columns that the
  importer reads back as the same lines, and a buyer's note starting "=" is written so it never runs as a
  formula. Stills docs/review/owner-desktop-wiring.png and owner-phone-wiring.png. npm test 966 pass, 0 fail
Next: 12, the golden path

2026-12-04 · 11b passing · The ordering page and where an order goes
Verified: lib/order_route.test.mjs 9 pass. Joe's Diner opens its link at 6 a.m. on Monday 30 November and sees
  "Henderson Supply", "ORDER FOR JOE'S DINER", its last order ($577.20, five lines), "Arrives Thursday 3 December"
  and "Repeat last order" on the first screen of a 390 by 844 phone, then the fryer-oil suggestion and its five
  usuals at its own prices. Two taps place order 1001: it is in the store, it is one more order on Joe's branch,
  the feed says "Joe's Diner ordered on your ordering page: $577, for Thursday 3 December.", the Forest gets an
  order_placed event, and the delivery pass emails the owner "New order from Joe's Diner: $577.20, delivery
  Thursday 3 December" (to Hagen while TEST_MODE is on; an email that can't go waits for the catch-up). Through
  the route: 20 sacks of potatoes ask "Did you mean 20?", the same order 20 minutes later asks "Send it again?",
  a sold-out item stops showing, a price the page sends is ignored, and on Wednesday at 3 p.m. it asks before
  moving the delivery to Monday. With the database refusing connections, both screens answer "Call Henderson
  Supply to place this order." with the number, and the Forest hears of each. A forged, revoked or replaced link
  opens nothing; 61 tries a minute from one address are refused. Stills docs/review/order-phone.png,
  order-full-phone.png, order-review-phone.png and order-done-phone.png (node scripts/visitor-still.mjs order,
  order-full, order-review, order-done). npm test 961 pass, 0 fail
Next: 11c, turning ordering on in The Wiring

2026-12-04 · 11a passing · Ordering rules and the buyer's link
Verified: lib/ordering.test.mjs 8 pass, on Henderson Supply's invented invoices. Joe's Diner's usuals are its five
  items of the last six months, most frequent first, each at the price Joe's last paid; its last order repeats at
  those prices, without anything hidden or out of stock (and says what was left out); the one suggestion is
  Hubris's cross-sell, "Places like yours also order fryer oil." An order placed at 3 p.m. on a Wednesday, past a
  2 p.m. cut-off, arrives Monday and says Thursday moved. Five times the usual quantity asks "Did you mean 20?";
  the same order within the hour asks "You placed this same order at 6:02 AM. Send it again?". A price the page
  sends is never read. A placed order becomes invoice rows, one more order on Joe's branch. A buyer's link is
  signed for one account: another account's name under it, a changed signature, a revoked or replaced link, or
  ordering switched off all fail. npm test 952 pass, 0 fail
Next: 11b, the ordering page

2026-12-04 · 10e passing · Legal pages
Verified: scripts/legal-pages.test.mjs 10 pass (4 new). The terms' card plan is the distributor offer: Hubris
  runs the accounts, the ordering page and the moves inside the house rules; the first $1,000 is charged once
  what Hubris has proven reaches $1,000, with no deadline, and four kinds of dollars count toward it, each by
  the Record's rules; buyers' data is the distributor's, held for them; email sent for a client carries their
  postal address and an unsubscribe link, at most once a week to a buyer and never to a top account without a
  heads-up; the software sends no texts; pause or cancel in two clicks; ordering links run 30 days after
  cancelling, the tree waits 90. The privacy policy adds Booking a Meet, the distributor's invoice export (the
  customer, product, amount and date of each line, kept because Hubris needs them), the buyers and the ordering
  page, email sent on a client's behalf and push notifications, and the providers' rows for them. /your-data
  says the same in fewer words. A price is graded on "the number of orders", not "jobs done", on all three
  pages and in the attribution block. npm test 944 pass, 0 fail
Next: 11, the buyer ordering page

2026-12-04 · 10d passing · Demo mode
Verified: lib/demo.test.mjs 8 pass. The caller's booked panel opens the demo (#demo=<Meet>, the window Hagen
  shares) and the presenter (#present=<Meet>, the window he keeps): the six steps (2, 5, 7, one line, 3 and 3
  minutes, the reveal in three beats), the minutes left, the next line, and the discovery fields. The arrow keys
  and a clicker's page keys move both windows. Typing Fresho at $499 and three hours a day grows a grey root
  "FRESHO · $499/MO" and puts "About $1,800 a month we replace" on the shared screen in the blue. The reveal's
  second beat glides to Acme Foods and shows the prospect's own range when they booked from the site, or the
  sample's ($28,000 to $61,000 a year from Henderson's invented invoices). Then the LLM panel in the future
  tense, the cost of waiting alone, one rosette gaining its thread, and the setup screen welcoming them by name.
  "Save the answers" keeps them for the Forest's learning room. Fixed on the way: a welcome line doubled the
  period after a name ending "Co." (lib/owner.js). Still frames docs/review/forest-desktop-demo-*.png and
  forest-presenter.png (node scripts/forest-still.mjs). npm test 940 pass, 0 fail
Next: 10e, the legal pages

2026-12-04 · 10c passing · Home page
Verified: scripts/build-pages.test.mjs 49 pass. The home page is section 14.1: "We find the money you're losing
  and build the system that keeps it." (money in the blue), "You pay nothing until we've made you $1,000." (from
  data/offer.json, held to the engine's proven-to-charge amount), "See my numbers →" to /start and "Book a Meet"
  to /book; then Henderson Supply's tree (An invented example), whole and finished in the HTML, with four stops:
  the whole tree (40 accounts), Acme Foods slipping (every 9 days, last order 18 days ago), Marigold Café won
  back (ten weeks away, back since October 12, the blue stitch) and Fresho's grey root ($499 a month). A stop glides
  the camera there; with less motion asked for, it cuts. The close is the headline, the button and the price line
  on the blue. The reel and the card-saved band are in archive/. Still frames docs/review/home-desktop.png,
  home-phone.png, home-stop-desktop.png and home-stop-phone.png (node scripts/visitor-still.mjs home and
  home-stop). npm test 932 pass, 0 fail
Next: 10d, demo mode

2026-12-04 · 10b passing · See my numbers
Verified: lib/found.test.mjs 6 pass, scripts/start-page.test.mjs 29 pass. /start leads with the invoice export
  ("See the money in your invoices."); Henderson Supply's invented export (7,195 lines) is read in the browser and
  the page changes in place to "Here's what your invoices show.": $28,000 to $61,000 a year, the weekly cost of
  waiting ($1,620), the three biggest finds with their lines behind a fold, "See all 6", their tree from the file,
  "Save my card. $0 today." (the same card page as the pay button) and "Walk me through it" (today's Meet times,
  booked through /api/book with the figures). Under the $12,000 bar: the honest note and nothing after it. The
  drop tells Hagen at once with the figures only, and the visitor's number only if they ticked the box; his push
  opens /forest#drop=<id> with the follow-up text prepared. A file dropped before the page finished starting is
  no longer covered by State A. An unreadable file is asked for by its four columns. Still frames
  docs/review/start-desktop.png and start-phone.png (node scripts/visitor-still.mjs start). npm test 933 pass, 0 fail
Next: 10c, the home page

2026-12-04 · 10a passing · Booking a Meet from the site
Verified: lib/book.test.mjs 6 pass. /book offers up to six 20-minute Meets an hour or more out, today first, in
  Hagen's zone, none within 20 minutes of a Meet already booked, drawn as The Audience's stones; Henderson
  Supply's invented invoice export is read in the browser and only its totals and finds are sent, never a row;
  a file under $12,000 a year gets the honest note and no booking; a booking writes the Meet (source site, the
  two answers, the figures), a meet_booked event and Hagen's push at once, which names the range and opens the
  same booked panel as a call's (/forest#meet=<id>), with the text prepared only when they said yes to it; a time
  taken in between comes back with the open ones; five tries an hour per address. Still frames
  docs/review/book-desktop.png and book-phone.png (node scripts/visitor-still.mjs book). npm test 927 pass, 0 fail
Next: 10b, See my numbers

2026-12-04 · 9c passing, task 9 passing · Meet booked
Verified: lib/meet.test.mjs 6 pass. The times offered are 2 and 4 this afternoon in the lead's time zone, or the
  next weekday's; booking one through the Forest's door writes the Meet, a meet_booked funnel event the Forest
  counts as Booked, and returns the invite (a calendar file and a Google Calendar link with the guest, the time
  and the Meet link), the text for Hagen to send (an sms: link only with the lead's yes) and the demo link;
  the demo is Henderson Supply's sample screens with the prospect's name everywhere, never Henderson's, and their
  city in the SAMPLE DATA tag; a Meet with no time or a bad email writes nothing. The sample screens file is
  checked fresh against scripts/demo-view.mjs. Still frames forest-desktop-caller-meet.png,
  forest-desktop-caller-booked.png and forest-desktop-demo.png. npm test 921 pass, 0 fail
Next: 10, the website, See my numbers, booking and demo mode

2026-12-04 · 9b passing · The caller dashboard and the script
Verified: lib/caller.test.mjs 12 pass. Every quoted line of SPEC sections 13.3 and 13.4 is in the caller, read
  from the spec itself; step 3's clients line stays off until an invoice is paid, and the door refuses to
  turn it on before then; due callbacks come first, then new leads by priority, never a do-not-call number,
  never outside the lead's business hours; each outcome sets what happens next (no answer: the next weekday,
  four dials at most; do not call: on the list at once and never offered again); a name given on a no goes
  into the list; an objection reaches the Learning room; the day's dials, pickups, conversations and Meets,
  by block, with where calls end and which objections come up. With nobody answering: Enter dials, one key
  saves, and the next lead with its whole script is already in the browser. The QR code decodes in OpenCV
  and its matrix is pinned. Still frames docs/review/forest-desktop-caller.png, forest-laptop-caller.png and
  forest-desktop-caller-objection.png fit one screen at 1440x900 and 1280x720. npm test 915 pass, 0 fail
Next: 9c, Meet booked

2026-12-04 · 9a passing · The list engine
Verified: engine/tests/test_leads.py 17 pass on an invented metro of 600 wholesale outlets in the permit
  list's shape, each with an invented website: one night adds at least 300 qualified leads, no phone or
  site twice, none on the do-not-call list, each with the biggest same-kind business in the metro as its
  competitor and one fact read from that competitor's own site; a national giant, retail-only shops,
  franchises, businesses over 200 employees and ones with no website stay off; the next night reads only
  businesses it has not read; a lead with no competitor yet waits and is matched later; the permit query,
  the Places cap and a directory CSV each read as they should; a guessed domain counts only when the page
  names the business and its place; the site's direct line beats its main one. lib/forest.test.mjs: under
  five days of buffer the Forest warns. npm test 903 pass, 0 fail
Next: 9b, the caller dashboard and the script

2026-12-04 · 8c passing, and with it 8 · Push to Hagen
Verified: lib/founder_push.test.mjs 7 pass on an invented book of three clients on a fixed day (the
  seven alerts of the last two days are built from rows that already exist: a Meet booked, a card saved,
  the ordering fallback, a pause, a cancel, a broken run from the agent's outbox, and the landed call that
  carried a client past $1,000 proven, once; each reaches both of Hagen's invented devices in test mode,
  sealed so only that browser opens it, oldest first, with no [TEST] prefix since they are his; a second
  pass sends nothing; a device the push service says is gone is forgotten and the alert comes by email to
  FOUNDER_EMAIL; with neither, it waits for the next pass; /api/forest turns a device's alerts on and
  off for Hagen alone and still refuses every other write; an arrival tells Hagen even when the run
  broke); npm test 902 pass, 0 fail. Still docs/review/forest-desktop.png shows the switch under ALERTS
Next: 9, the list engine and caller dashboard

2026-12-04 · 8b passing · The Forest's deeper views
Verified: lib/forest_rooms.test.mjs 8 pass on an invented business on a fixed day (Attack counts the
  accounts saved and won back and sums cross-sell landed this month; Defense counts the leaks sealed and
  landed and sums the dollars kept; Infrastructure counts fresh files, tools taken over, ordering-page
  orders and the clients' own AI's MCP requests; Money's MRR counts clients who have paid and are not
  paused, six months of proven against billed, each cancellation with its exit answer, an invoice open
  past a week or given up on, and cost per client from Hagen's logged minutes and the model's tokens at
  cost_config's rates, saying when a rate is a placeholder; Learning keeps the buyers' own words and
  counts where they stop ordering; the activity log merges Hubris's actions, MCP requests and funnel
  events, newest first, and a search matches the client, the words or the kind; each room sits behind
  the same founder gate); npm test 895 pass, 0 fail. Stills docs/review/forest-desktop.png (with the
  three columns), forest-desktop-money.png, forest-desktop-learning.png, forest-desktop-activity.png and
  forest-phone-money.png
Next: 8c, push to Hagen

2026-12-04 · 8a passing · The Forest's page and its door
Verified: lib/forest.test.mjs 14 pass on an invented book of clients on a fixed day (the north star sums
  the calls graded as landed in Hagen's month, America/Chicago, so a call graded at 11pm on 30 November in
  Texas is November's; billed counts this month's invoices that are neither drafts nor void; each client
  is a tree oldest first, a sapling under $1,000 proven, frayed when two of its last three graded calls in
  sixty days missed, grey while a pause holds, gone once churned; the pipeline counts Meets booked, demos,
  cards saved, first $1,000 and paying; alerts come worst first, each with its client and a button to the
  fix; the door answers only when public.forest_access() says "ok": a non-founder gets 403 and Hagen
  without his second factor is asked for the code, and in neither case is anything read; a tree opens
  that client's own screens read-only; forest.hubricon.com's "/" is the Forest; /forest is never
  crawled); npm test 887 pass, 0 fail. Stills docs/review/forest-desktop.png, forest-phone.png and
  forest-desktop-viewing.png (`node scripts/forest-still.mjs`)
Next: 8b, the Forest's deeper views

2026-12-04 · 7g-3 passing · The portal retired
Verified: portal.html is archive/portal-2026-12-04.html and scripts/portal.test.mjs is
  archive/portal-test-2026-12-04.mjs, each with its row in archive/README.md; /portal leads to /app
  (vercel.json); every page's "Sign in" opens /app (scripts/site-blocks.mjs SIGN_IN, pages rebuilt); the
  welcome email, the consent page, start, Stripe's return link, invite-user and the MCP connector's words
  send clients to /app; robots keeps /app out, the sitemap leaves out /app and /portal; app.html is now held
  by the palette and says-what-it-is checks every served page meets; npm test 873 pass, 0 fail (the 31
  portal tests went with the page)
Next: 8, the Forest

2026-12-04 · 7g-2 passing · Push
Verified: lib/owner_push.test.mjs 11 pass on Henderson Supply's made-up files (the sealing reproduces
  RFC 8291's worked example byte for byte, and was also opened by the reference http_ece library in a
  scratch folder; the VAPID signature checks with the public key; Fresho's landed call reaches Dale's
  phone as "A call landed" with its own rosette, opened with the phone's private key, and every push
  the agent wrote has a feed line for the same call; in test mode only Hagen's devices get it, titled
  "[TEST, meant for Henderson Supply]"; with no device the same message is emailed with the rosette, in
  test mode to FOUNDER_EMAIL; a device the push service says is gone is forgotten; an alert that reaches
  nobody waits for the next pass, and two passes at once send each event once; a file sent from the app
  pushes its alerts in the same request; a device is kept only at a known push service's address);
  the rosette refactor leaves every SVG unchanged (same hash); npm test 904 pass, 0 fail. Stills
  docs/review/owner-desktop-wiring.png and owner-phone-wiring.png (ALERTS), owner-desktop-setup-done.png
  (the Home Screen taps)
Next: 7g-3, the portal retired

2026-12-04 · 7g passing · Ask Hubris
Verified: lib/owner_ask.test.mjs 6 pass on Henderson's made-up files ("Why did Acme order less this
  month?" is answered with Acme's 30 days against its usual month, its 9-day rhythm, its last order and
  the days late, and its three shrinking orders, naming the invoice export and lines that are Acme's
  own; "Who's late?", "What are my biggest accounts?" and "How much has Hubris made me?" ($4,576 from 4
  landed calls, as The Verdict says) each name their file and lines; a question the files cannot answer
  is said plainly with what can be asked; the wording model stays off unless HUBRIS_ASK_MODEL is "on",
  and a rewording with a figure of its own is thrown away; the route answers only from the owner's own
  files, keeps each question in the log for Hagen, and stops at 40 a day; the bar sits under every room
  but setup); npm test 893 pass, 0 fail. Stills docs/review/owner-desktop-ask.png and owner-phone-ask.png;
  every owner still re-taken with the bar
Next: 7g-2, push

2026-12-04 · 7f-2 passing · The Audience
Verified: lib/owner_audience.test.mjs 6 pass on Henderson's made-up bookings (the next two weeks from the
  owner's own day in Dallas, soonest first, past, cancelled and later ones left off; the path draws a
  stone a booking, the soonest nearest and largest, today's on a darker strip tagged TODAY, the same every
  time; each stone and line opens its booking with Move and Cancel; "Add a booking" takes an account from
  the owner's list or a new one, a type, a day and a time, and says the one thing to fix; with nothing
  booked there is no path and the room says "Nothing booked. Buyers book from their ordering link.";
  what buyers can book is saved on change; another owner can move or cancel none of them; the Supabase
  store keeps each client's bookings apart); Home's tree draws the same bookings as its stones, now the
  soonest largest; the rail shows each room's Hubris name over its plain label; npm test 887 pass,
  0 fail. Stills docs/review/owner-desktop-audience.png (one booking open) and owner-phone-audience.png;
  Home's and the tapestry's stills re-taken with the stones
Next: 7g, Ask Hubris, push, and the portal retired

2026-12-04 · 7f passing · The Wiring
Verified: lib/owner_wiring.test.mjs 6 pass on Henderson's made-up files (below the ground line each
  source is a root with its plate: a live file says "Live. Last file yesterday, 7,195 lines.", one 12
  days old is a thin dashed root with "Send the new file", one the agent could not read is snapped with
  "Fix this"; Fresho, still on the bank statement, is a grey root with "$499 a month on your bank
  statement." and "Take this over" in two sentences; Dunwell has its plaque; "Add a source" is a dotted
  root; the house rules are edited in place and saved on change; YOUR PLAN reads the fee, the card and
  the next charge from Stripe, opens Stripe's card page, pauses a live plan for a month, and cancels in
  two clicks with "What didn't work for you?", the answer kept as an exit_answer event; before go-live
  there is nothing to pause and a cancel removes the saved card; another owner reaches only their own
  plan); the phone rail now fits every room; npm test 881 pass, 0 fail. Stills
  docs/review/owner-desktop-wiring.png and owner-phone-wiring.png
Next: 7f-2, The Audience

2026-12-04 · 7e passing · The Verdict
Verified: lib/owner_verdict.test.mjs 6 pass on Henderson's made-up sealed calls (the band's line, "6 calls.
  4 landed. 2 missed. $4,576 proven since September 2026.", counts only graded calls and says how many
  more are sealed and waiting; one ring a month from the first call to today, the newest outside, an empty
  month bare; each call its own rosette from its seal on its month's ring, blue-threaded only if it landed,
  the misses drawn too; the list newest first; a missed call's certificate as complete as a landed one:
  the words, when sealed, the fingerprint, the range, what it made, the grade, the lines it rests on, the
  days it was graded on and how the dollars are known; "Download my Record" sends a .zip of the owner's
  own Record with verify-record.mjs and how to run it, and it passes the same check /verify runs; another
  owner gets only their own); npm test 875 pass, 0 fail. Stills docs/review/owner-desktop-verdict.png and
  owner-phone-verdict.png
Next: 7f, The Audience and The Wiring

2026-12-04 · 7d passing · The Accounts
Verified: lib/owner_account.test.mjs 6 pass on Henderson (a tap on a branch opens that account: its
  branch runs left to right through time, a leaf at each order's date naming its date, total and items,
  a dotted leaf at each order expected and not seen, an acorn with its rosette at each call, the months
  beneath; WHAT I SEE says the rhythm and the days late in two or three sentences; THE FACTS give the
  yearly value in blue, the usual gap, the usual order, the margin after freight, days to pay against
  terms and when its prices last changed; WHAT YOU CAN DO shows the prepared message in full above
  "Send to" the account's own number, with email beside it; a healthy account gets a check-in; a name
  that is not this client's opens nothing, and another owner asking for it gets nothing); a new guard test
  checks the browser script answers every control the pages draw; npm test 869 pass, 0 fail. Stills
  docs/review/owner-desktop-account.png and owner-phone-account.png
Next: 7e, The Verdict

2026-12-04 · 7c passing · The Calls
Verified: lib/owner_calls.test.mjs 6 pass on Henderson (before anything goes out the feed says "Nothing
  called yet. Your first call follows your first file." and Coming up holds every planned move, those
  waiting for a yes first with Yes solid and No in outline, the rest with "Stop this" and the hours
  left; a day later one row a call, newest first under its day, what it noticed then what it did then the
  dollars in blue, with its rosette from its own seal, its badge and SENT, opening to the file and lines
  it rests on; the cards tell a story and keep the month's counted dollars and each account's share
  behind "See what it made you"; the feed stops at 30 rows before "Earlier"; Stop and No end a move, Yes
  sends it at once, nothing is answered twice, and a tap on a card is kept in the log); the rail gains
  Calls; npm test 862 pass, 0 fail. Stills docs/review/owner-desktop-calls.png and owner-phone-calls.png
Next: 7d, The Accounts

2026-12-04 · 7b passing · setup, on the call
Verified: lib/owner.test.mjs 18 pass (a business that has sent nothing opens on the one setup screen:
  the welcome, "01 YOUR SALES", "02 YOUR BANK", "03 YOUR RULES", the sales panel on the lifted sheet, no
  rail, the seedling with no root, "Open my tree" held; each panel finished says what arrived beside an
  ink tick, such as "7,195 invoice lines, June 2025 to November 2026.", and grows its own root toward
  it; the tools, the order-entry numbers and the house rules are kept where the agent reads them; a rule
  out of range is answered in plain words; the bank and the rules can be left for later, the sales file
  cannot; opening the tree brings the rooms); npm test 856 pass, 0 fail. Four more stills in
  docs/review/owner-*-setup-*.png
Next: 7c, The Calls

2026-12-03 · 7a passing · the owner app's frame, Home and every state
Verified: lib/owner.test.mjs 13 pass on Henderson (live names Acme 9 days late and the moves waiting for
  a yes; empty draws a seedling; loading counts the lines; broken snaps the root and asks for the file
  again; stale says 12 days and dries the root; quiet says all accounts on rhythm; the greeting counts
  only landed money this week; no engineering word on any state; the route shows an owner only their
  own business; a file sent is told apart and read at once; the app installs); npm test all pass.
  Seven stills in docs/review/owner-*.png
Next: 7b, setup on the call

2026-12-03 · 6b passing · the tree's still frame of Henderson Supply, for Hagen's look
Verified: lib/tree.test.mjs 11 pass (the same SVG twice at every level and on a phone; no branch
  crosses another, a limb or the trunk in any view; Acme slipping, Blue Door lost, Marigold won back,
  Joe's Diner healthy, each drawn as itself; five roots named, Dunwell's plaque, Fresho's grey root
  at $499 a month; blue under 15% of what is drawn and none on a paused tree; path budgets; no red or
  green; the list in words); npm test all pass. Six stills in docs/review/
Next: task 7, the owner app; task 16 (motion) waits on Hagen's look at the stills

2026-12-03 · 6a passing · no red and no green anywhere; the engraving line tokens
Verified: scripts/visuals.test.mjs 12 pass (every served file read by hue: none red or green; a
  landed ✓ blue, a missed ✗ ink, the card-saved tick ink; no overshooting curve; the three faces only
  through their tokens); npm test all pass
Next: 6b, the tree's still frame of Henderson Supply at three levels of detail, for Hagen's look

2026-12-03 · 5e passing · every kind of call is measured on the client's own files after it
Verified: lib/agent_measure.test.mjs 8 pass on Henderson with made-up rows after the call (a price
  realised, a small drop with and without a delivery fee, a rebate on the bills and on the statement,
  a price held, a slow payer paying faster, a cross-sell bought; each waits while its file ends too
  soon; the agent keeps a due call waiting, then grades and seals it once and the Record verifies);
  npm test all pass
Next: task 6, the design system and the tree's still frame

2026-12-03 · 5d passing · the agent: a file or an order runs it at once; each client runs on its own
Verified: lib/agent.test.mjs 9 pass on Henderson (sealed before action, Record verifies, house rules,
  nothing sent, Fresho graded landed at $499, a broken client reaches the Forest while the others run,
  two runs at once seal once, the route needs the secret, the Supabase store keeps clients apart);
  npm test all pass
Next: 5e, measuring the defense kinds of call; then task 6, the design system and the tree's still frame

2026-12-03 · 5c-2 passing · the card plan says "charged once $1,000 is proven" everywhere; the 14-day rule's code is gone
Verified: npm test 809 pass, 0 fail; engine 1,542 passed, 1 skipped (one test, the old expired letter, deleted with its rule); no "first sealed call arrives", "within 14 days
  of checkout" or GOLIVE_DEADLINE left outside archive/ and the plan itself
Next: 5d, the agent (event-triggered runs, client isolation)

2026-12-02 · 5c-1 passing · the engine charges once $1,000 is proven; the 14-day expiry is gone
Verified: engine 1,543 passed, 1 skipped (the go-live, referee and owner-operator tests rewritten to
  the new rule, none weakened; a bug the rewrite found, `hubricon call` exiting 1 on a first
  delivery, fixed); npm test 809
Next: 5c-2, the charge line in the offer, terms, checkout and welcome email; DEADLINE_DAYS deleted

2026-12-02 · checkpoint · tasks 1 to 4, 5a and 5b passing; merged into the build branch through #61
Open: #62 (5b, seal and grade), its CI to check and merge. Branch build/task-5c-billing is cut from
  build/task-5b-seal and holds nothing yet.
Next: 5c-1, the engine's billing trigger (TASKS.md names the callers), then 5c-2, the words, then 5d,
  the agent; then task 6, the design system and the tree's still frame

2026-12-02 · 5b passing · sealing and grading a distributor's call
Verified: lib/calls.test.mjs: Acme's find sealed, measured and verified "ok" by assets/verify.js; an
  edit breaks it; every grading rule; states only forward; the engine's golden leaf matches;
  npm test 809; engine seal tests 83
Next: 5c, the billing trigger (charged once $1,000 is proven)

2026-12-02 · 5a passing · the rosette, a woven guilloché drawn from a call's seal fingerprint
Verified: lib/rosette.test.mjs (same seal, same rosette; a changed call, a different one; landed
  carries the blue thread); looked at in Edge headless, two fingerprints side by side, ink and landed
Next: 5b, sealing and grading a distributor's call

2026-12-02 · task 4 passing · attack and outreach
Verified: lib/attack.test.mjs on Henderson: Acme slipping and Blue Door lost, ranked; Marigold won
  back; Joe's Diner offered fryer oil; a win credited above the own-history come-back rate; email to
  a buyer goes to FOUNDER_EMAIL in test mode with an unsubscribe link; the share button opens a
  written message; each house rule holds; npm test 800
Next: task 5, seal, grade, rosettes, billing and the agent

2026-12-02 · task 3 passing · defense and infrastructure savings
Verified: lib/defense.test.mjs on Henderson: the three accounts on 2025 prices (within 15% of the
  planted $659 a month), the two small drops, Northside, the 2026 Q3 poultry rebate never credited,
  fryer oil up 6% on Nov 2, Fresho a $5,988-a-year takeover and, once cancelled, credited in full;
  hours saved measured; every module silent without its inputs; npm test 794
Next: task 4, attack and outreach (slipping, lapsed, cross-sell, the share button, house rules)

2026-12-02 · task 2 passing · 2b, first-run mode: the finds, the stacked range, the cost of waiting
Verified: lib/firstrun.test.mjs on Henderson: exactly the planted finds (Acme 9 days late, Blue Door
  lapsed, the three on old prices, Northside slow), none for Joe's or Marigold; $27,000 to $61,000 a
  year, $1,560 a week of waiting; the healthy account alone gets the honest note; npm test 789
Next: task 3, infrastructure savings and defense (tools cancelled, hours saved, the six defense modules)

2026-12-02 · 2a passing · the importer: any invoice export to the four-column contract
Verified: lib/importer.test.mjs, Henderson's 7,195 lines in three shapes give identical contract
  rows; a copy one line short does not tie; a missing column is asked for by name; npm test 784
Next: 2b, first-run mode

2026-12-02 · task 1 passing · 1d, the golden-path test, eight steps as todos naming their tasks
Verified: npm test 633 pass, 8 todo
Next: task 2, the importer and first-run mode

2026-12-02 · 1c passing · Henderson Supply of Dallas, the made-up distributor, and scripts/init.sh
Verified: scripts/henderson.test.mjs finds every planted fact in the raw rows (Acme 9 days late,
  Joe's every 7 days with no fryer oil, Blue Door gone since June, Marigold's ten-week pause, three
  accounts on 2025 prices, fryer oil up 6% on Nov 2, Northside paying in about 58 days, two small
  drops at about $61 against an $88 delivery, the missing third-quarter rebate, Fresho at $499 a
  month, six calls and three bookings); built twice, byte-identical; npm test 632 green
Next: 1d, the golden-path test

2026-12-02 · 1b passing · TEST_MODE, stacked on 1a (the loop guard refuses merges into the build branch)
Verified: npm test 627 green; engine 1538 passed, 1 skipped; lib/test_mode.test.mjs and
  engine/tests/test_test_mode.py hold the three rules
Next: 1c, Henderson Supply and init.sh

2026-12-02 · 1a ready · the spec, the state files and the founder's amendments
Verified: section 0 re-checked against `main` at 5482b72 (DECISIONS.md); npm test green (624);
  `tools/agent_check.py docs/agents/CONTEXT.md --only numbers` passes
Next: merge PR #52 (the readers from levers/forty-books) into the build branch, then 1b, TEST_MODE
