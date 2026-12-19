# The Hubricon MCP connector

> **Superseded 2026-12-12.** The connector is now nine building blocks on one data model (docs/build/FDE.md, "The connector's building blocks (2026-12-12)"). The tools this page names were removed from it, with their code and tests; git keeps them. Kept as the record of what was built.

Written 2026-11-30 for Hagen and for the Claude sessions that build it. Status: **steps 2
and 3 built and live** (step 2 on 2026-11-30; on 2026-12-01 "made useful", below, which
includes step 3, propose_move); steps 4 and 5 planned. No page mentions it, and no real
client gets a key, until step 4 ships (see "What can be said, and when").

## Made useful (2026-12-01)

Hagen asked for a usefulness grade, with 4 of 5 as the floor. A fresh red-team grader, who
did not build it, used the live connector as an A/C shop owner's AI on ten real questions and
gave it **3 of 5** (breadth 2, depth 3, friction 2, trust 4, wow 2): fast, correct and
honest, but a client's AI could do most of it alone; it could not read anything Hubricon
already holds, had no "this week", and no way to send a move to be called. Built in answer:

| Tool | What it answers |
|---|---|
| `this_week` | "What do I do this week?": grades due or overdue (and what to send), the move from the owner's reading, the charges coming in the next 7 days, proposals and where each stands |
| `my_reading` | The reading Hagen published (lib/reading.js): this week's one move, what else the statement shows, what comes next, what needs more data and why. Served only while its fingerprint and wording check, as the reading page does |
| `my_files` + `from_upload` | "Use the statement I already sent": every reading tool reads the newest file of its kind from the upload page's store, so nothing is passed again. Only files in the key's client's own folder are ever downloaded |
| `compare_months` | The last whole month against the one before: bank in/out/net and the payees that moved most; invoices by job and every whole month |
| `get_lines` | "What is line 221?": any line, and how it was read |
| `propose_move` (step 3) | The owner's or their accountant's advice, sent to be called: checked by `lib/mcp/move.js` exactly as `referee.check` checks a move file (a golden file written by the engine holds the two together), stored for Hagen, never sealed or sent. `npm run mcp-proposals` lists them, writes the move file `hubricon call --file` takes, and marks each called, declined (with a word for the owner) or withdrawn. Ten a day per client |
| `size_a_raise` what-if | Any raise (`raise_percent`) and jobs lost per job: what comes in, and what is kept, before and after |

Fixed from the grade: a weekly charge is listed every week it falls (also on /start, the same
bug); a file that ends long before today says so; a charge that rose is asked about and
quoted, never cancelled (insurance keeps its cover); the "other recurring charges" total is
listed charge by charge; a grade with no recorded kind or period is never added into a total;
the invoices reading says why its two monthly figures differ. Migration
`20261201000002_mcp_useful.sql` also restates the token purposes as all four, so a replay of
`20261201000001_readings.sql` (which dropped 'mcp') cannot switch connector keys off.

A second fresh grader, on the live connector after #23, still gave **3 of 5** (breadth 4,
depth 3, friction 4, trust 4, wow 2), and found that `propose_move` stored a move "resting on
line 221, AnswerFirst $240" when line 221 is an $845.17 loan payment. Built in answer (#24):
`propose_move` reads every line a move cites from the owner's file on hand and refuses a
citation the file does not bear out, showing the line's real words; `check_my_files` puts the
price list against the invoices (count and price per job) and invoiced against money in over
the same whole months, and `size_a_raise` and `this_week` say where the files disagree;
`this_week` leads with an old statement; `check_seal` tells an empty Record, a chain not read
and a kept value not found apart from a Record that does not hold; exact cents in
`get_lines`; the what-if's break-even at the raise asked about; card fees as a row, so the
repeat table adds up to its headline; payee names said once.

A third fresh grader, after #24, gave a "strong 3" (breadth 4, depth 3, friction 4, trust 4,
wow 3): the citation check and the files put against each other were its "huh" moments. In
answer (#25): a raise from the uploaded prices is sized on what the invoices show was done when
the two disagree, with the price list's count beside it and the cost share's source named;
`compare_months` says when its file is old; `my_reading` stops waiting on prices already on
file; the bank reading ranks where the money goes, biggest first; the card processor's own plan
is never on the list to cut; one dollar formatter, so the what-if and its table read alike.

All three graders put the same thing between this and a 4: who owes the owner money and the
regulars gone quiet. Built after `lib/money.js` merged: `money_on_the_table` (the same rules as
/money, a text for each in the owner's voice, nothing stored or sent) and `money_moves` (every
move the files support, each with a proposal already checked). A fourth grader, on the branch
`mcp/four`, gave a high 3 (trust 3); a fifth, after it fixed the citations and ranges, a strong
3 (breadth 4, the rest 3), on four misleading outputs and on grades that flattered themselves.
In answer, on `mcp/four` (connector 1.5.0):

- An invoicing export with no balance, paid or status column says it cannot show who owes the
  owner, and never "nothing is past due".
- `money_moves` ranks by the middle of each range over the next 12 months and says the low and
  high ends too. A raise's call is the middle of its range, not its best case. A reminder round
  leaves out invoices under 30 days past due (they often pay with no reminder) and, like a
  regular's return, is graded `attributable` against a stated counterfactual, never `direct`.
- `propose_move` takes the export as `invoices_csv`, reads it in memory and checks the lines a
  proposal cites; no customer name goes into a stored proposal. "My accountant's notes" is no
  longer read as a bank account.
- The charges ahead include payroll runs and loan payments, with the total going out and the
  money in at the file's pace beside them.
- A supplier bought as needed whose share of the money in grew (rule in `CREEP_RULE`) is read
  and proposed: ask for contractor pricing and one other quote, graded `isolated` on its share.
- `what_my_changes_did`: every price the owner raised, and every fixed charge stopped or started,
  with what followed. Hindsight, not proof.
- Whole dollars are rounded, not cut; the card-fee row says how its month is counted.

A sixth fresh grader, on 1.5.0, gave **4 of 5** (breadth 4, depth 3, friction 4, trust 3, wow 4):
the first 4. What kept trust and depth at 3, and what 1.6.0 does about it:

- The structured answers carry each move's low, middle and high (`usd_next_12_months`), never
  one end of the range as "the" figure, and say the middle is a middle, not a forecast.
- Money owed and regulars gone quiet run from $0: nobody paying is as possible as everybody,
  so no low end assumes a recovery. The supplier's share is graded `forecast_check`, "the
  season not taken out", never `isolated`. The look-back says what its control cannot rule out.
- `propose_move` says when a cut is graded on the saving only, and when the statement on file
  never shows the payee a move names.
- What goes out counts what is bought as needed (supplies, fuel) at the file's pace, and a
  statement passed with its own Balance column says what is left after the next payroll run
  (the kept copy has no balance column, so `this_week` says how to get the answer).
- `money_moves` names the surest move beside the biggest, and `this_week` says why its reading
  leads with a smaller, surer one. `size_a_raise` names every job and the raise asked about,
  and its tables round alike. One "recurring" total per meaning.

A seventh fresh grader, on 1.6.0, gave **4 of 5** (breadth 4, depth 4, friction 4, trust 3, wow 4).
Trust stayed at 3 on three answers that still leaned optimistic. In 1.7.0:

- The payroll answer leads with what happens if nothing comes in: short by how much, and how
  much must come in by payday. The figure at the file's pace comes second and says it counts on
  money not yet in. A file passed with no balance column is told so.
- Every move's range starts at $0, a bill that rose included (they can say no; the call is still
  that it goes back). A raise's range says from how many jobs lost it goes below $0. "Surest" is
  gone; the answer names the quickest to grade instead.
- `propose_move` takes a newer statement as `bank_csv`, checked in memory, and its refusal asks
  for one when a charge may be newer than the statement on file.
- `get_lines` finds a row by date and amount, since the kept copy is sorted oldest first and its
  line numbers can differ from the owner's own export, which the readings now say.

An eighth fresh grader, on 1.7.0, gave **4 of 5** (breadth 4, depth 4, friction 3, trust 3, wow 4).
In 1.8.0:

- A supplier whose share of money in grew is "worth asking about, not a call yet": not ranked,
  totalled or proposed, since its grade would compare different months of the year and the
  season alone could land it. A year of statements makes it callable.
- `money_moves` ranks firmest grade first (the bank's own record, then the invoices before and
  after, then a stated counterfactual), then by the middle; estimates are shown to the $10. A
  raise's break-even says it counts what comes in only. `this_week` names the next move in that
  order.
- Payroll paid twice a month is counted on its days; payroll on no schedule the file shows is
  named, never left out.
- `size_a_raise` with `from_upload` takes a what-if by job name alone, and its sentence adds up
  to the dollar as printed. `propose_move` does not warn "the saving only" when the grade names
  a second measure. `my_reading` says its line numbers are the kept copy's.

A ninth fresh grader, on 1.8.0, gave **4 of 5** (breadth, depth, friction and wow 4; trust 3) on
one wrong answer: `size_a_raise` from the upload, given one job by name, raised every job on
file, and "AC" matched "Capacitor". In 1.9.0 only the named jobs are sized, names match by whole
word (an ambiguous name is refused with the jobs on file), and the what-if never says "−$184
less". Also: rent, a lease or a mortgage is off the list to cut and out of its total; the seal
says a check without a kept value shows the chain is consistent with itself, and that its times
are Hubricon's own; the raise break-even is said as a percent; `propose_move` points out an
expected figure at the top of an uncertain range and a price graded `direct`; `this_week` names
the largest move beside the next.

A tenth fresh grader, on 1.9.0, gave **4 of 5 with every sub-score 4** (breadth, depth,
friction, trust, wow): the bar Hagen set. Before merging, 1.9.1 fixed the three small things it
named: `what_my_changes_did` with no change of the owner's own says what it looked for and names
the charges that rose on him (it had said everything "held steady"); a bill that rose is shown
as the one-figure call its proposal carries; `money_on_the_table` always says something about
regulars. Its ideas toward a 5, not built: a typed balance for the payroll answer, a scoreboard of
called against graded dollars in `this_week` for a real client, `today` on every tool, and a
payee search in `get_lines`.

Not done, and Hagen's to decide: keeping the statement's ending balance in the upload, so
`this_week` can answer payroll without the statement passed again. The upload page promises
"three columns", and the server checks for exactly them.

A sealed, graded call cannot be shown on the internal test client, which never goes on the chain
(`seal._internal`): it shows on a real client's Record. How soon Hagen answers a proposal is his
to state; the connector promises no time.

`money_on_the_table` was first built apart as `lib/mcp/money.js` (#27, merged to main the same day). The
branch `mcp/four` built it again inside `lib/mcp/moves.js`, with money owed by age, the reminder round
and `money_moves`; when the two met, the graded one was kept, #27's typed input (names and amounts
typed in) and its https-only pay link carried into it, and `lib/mcp/money.js` moved to `archive/`.

**1.10.0 (2026-12-01), the checks.** Three tools from the books Hagen chose (docs/offer/CHECKS.md
maps all forty): `every_check` runs eleven checks on the files on hand (lib/checks.js) and says,
for each, what it found with its lines, that it ran clean, or the file or number it needs; a
payment made twice and a job billed at many prices carry a proposal checked like `money_moves`'.
`check_a_deal` gives a job's cash floor and full-cost floor and its days to cash, and
`can_i_afford_this` weighs a big payment against the owner's worst month (lib/deal.js). One
prompt, `run_every_check`. Not yet graded by a fresh grader.

**1.11.0 (2026-12-04), the distributor tools** (docs/history/SPEC.md section 15, task 13a). Four tools
read what Hubris holds for a wholesale distributor, the invoice export, the supplier bills and the
orders buyers place on the ordering page, through one database function, `mcp_hubris`
(`20261204000010_mcp_hubris.sql`), which, like every function here, takes the key's hash and returns
only that key's client's rows. `slipping_accounts` lists the accounts late on their own rhythm,
ordering less, or lost, each with its estimate, its move, any call already out on it and its lines;
`account_rhythm` shows one account's gap, usual order, margin, days to pay, last orders and missed
ones, and calls; `stale_prices` the accounts whose prices stood still while costs rose;
`todays_orders` the orders placed and delivering on a day. Each answer is worked out by the code the
owner app and Hubris already run (lib/mcp/hubris.js), names its file, and calls a range an estimate.
`lib/mcp/hubris.test.mjs` holds the two clients apart: client B's marker never reaches client A's
answers, and client A's accounts never reach client B's.

**The owner's own (2026-12-12, task 18).** Three more tools let the owner have Hubris keep an eye on whatever
matters to their business, in their own words (docs/build/OWN.md): `make_my_own` turns what they ask for into a
watch from eight measures (lib/own.js), tries it on their files with `try_only`, and saves it; `my_own` lists them
with what each shows today; `drop_my_own` takes one away. A watch shows on the owner's Today and does nothing else.
The list is one more `hubris_inputs` row, kind `own`, written only by `mcp_own_save` through the key's own hash
(`20261212000001_own_watches.sql`). `lib/mcp/own.test.mjs` holds the two clients apart.

**The owner makes the key (2026-12-04, task 13b).** SPEC section 15 puts a "Connect your LLM" button in the
owner app's Wiring and beside its Ask Hubris bar. It opens a panel that makes the key (`mcp_issue_key`,
replacing any key before it), shows the address with a copy button, one line each for Claude, ChatGPT, Cursor
and Claude Code, and a setup file the owner hands their AI (`lib/owner_mcp.js`). This replaces the key emailed
at go-live in "Who gets it, and when" and step 4 below; `npm run mcp-key` still issues one by hand.

## The idea in one paragraph

A card-plan client who already uses an AI (Claude, ChatGPT, Cursor) connects that AI to
Hubricon. The AI can then read the client's own Record, run the same money maths /start
runs on their bank file, invoices and prices, and (step 3) send Hubricon a move to referee.
The AI can write the advice, but it can't referee itself: it has no way to show it called a
number before the move, and it never grades itself on next month's statement. That part
stays Hubricon's. The client's AI becomes one more source of moves, and every move it sends
becomes a sealed call graded on the client's own numbers.

This answers "why pay when I have my own AI?": the AI is a good place to get advice, and
Hubricon is where that advice gets called before the move and graded after it.

## What an MCP is

MCP (Model Context Protocol) is a standard plug between an AI app and an outside service.
The service publishes a short list of **tools**, each with a name, a plain description and
the inputs it takes. The client adds the service's address and a key to their AI app once.
After that, when they ask "which of my bills went up this year?", the AI calls the
`read_bank_statement` tool and gets back the answer our code computed. Claude (claude.ai,
desktop, Claude Code), ChatGPT, Cursor and VS Code all support MCP.

## Who gets it, and when

- **Card-plan clients only.** The key is issued at go-live, the day the first sealed call
  is delivered and the card is first charged (`golive.go_live`). It comes after the
  $1,000, as part of what the $1,000 buys.
- One key per client, shown once, stored only as a SHA-256 hash. Issuing a new key revokes
  the old one at once. It is revoked when the plan ends.
- Using it is optional. A client who never connects an AI loses nothing.

## What is built (step 2)

Six tools, three prompts, three documents. Every tool is read-only.

### Read: the client's own Record

| Tool | What the AI gets back |
|---|---|
| `my_record` | Every call past draft: the move, expected dollars, sealed range, where it stands (open with its grade's due day, graded inside, above or below its range, closed, not made), its seal; the next grade due; graded dollars a month and once |
| `get_call` | One call in full: the move, the dollars and range, how and when it is graded (in the Record's words, from `grades.py`), what it rests on in the client's own files, its grade, its seal |
| `check_seal` | The seal check: it builds the same file a Record export holds (`seal.bundle`) and runs the same verifier /verify and `node verify-proof.mjs` run, then checks the call's words and dollars on the Record today against what was sealed. One call or the whole Record; optionally a seal or head the client kept from earlier |

### Maths: runs on what the AI hands it, stores nothing

| Tool | What it does |
|---|---|
| `read_bank_statement` | /start's bank reading: recurring charges, the yearly figure that goes out on repeat, charges that rose (with the rule), card fees, biggest payees, months, the charges expected in the next 30 days, and the first moves worth a look, labelled as candidates, never as sealed calls. Every figure names the file's line numbers. Long digit runs are cut to their last 4 |
| `read_invoices` | /start's invoices reading: jobs, middle prices, months, and what a 5% to 10% raise keeps |
| `size_a_raise` | /start's typed-prices maths: a 5% to 10% raise on up to five jobs, with the arithmetic and how many jobs could be lost before it keeps less |

A file that belongs to another tool is sent there by name ("This file reads as invoices...
Call read_invoices"). A Shopify or Amazon export is named and pointed at the upload link.

**Prompts** the client's app offers: "Find what goes out on repeat", "Where my calls
stand", "Size my next raise". **Documents** the AI may open: how a call is graded, how the
seal works and how to check it without Hubricon, and the rules behind the readings.

### Kept out, on purpose

- Raw model output. The model tables have been service-role only since 2026-08-27. The
  connector gets the same aperture as the portal, never wider.
- Any other client's data and any pooled figure (terms section 10; SUPPLY_VARIABILITY O13).
- Drafts: a call is shown once it is past draft, as the portal shows it.
- Anything that sends, charges or changes the Record.

## How it fits together

```
 client's AI app (Claude, ChatGPT, Cursor, VS Code)
        |  HTTPS, MCP over Streamable HTTP (plain JSON answers, no session)
        |  key in "Authorization: Bearer hbr_mcp_..." or in the link /mcp/hbr_mcp_...
        v
 www.hubricon.com/mcp  ->  api/mcp.js  ->  lib/mcp/routes.js
        |  maths tools run here, on lib/bank.js and lib/start.js; nothing is stored
        |  Record tools call two database functions with the key's hash, never a client id
        v
 Supabase: mcp_auth, mcp_proof, mcp_global (migrations 20261130000001_mcp_connector.sql, 20261219000001_proof_functions.sql)
        |  key hash -> one client -> only that client's rows
        v
 directives, record_seals, public_proof_seal()
```

| File | What it holds |
|---|---|
| `lib/mcp/protocol.js` | The protocol: JSON-RPC 2.0, version negotiation (2024-11-05 to 2025-11-25), every method, batches, the HTTP edges. Knows nothing about Hubricon |
| `lib/mcp/server.js` | What the AI is told, the tools, prompts and documents |
| `lib/mcp/routes.js` | Sign-in, the plan's state, the switch, the rate limit (120 a minute a key) |
| `lib/mcp/maths.js`, `lib/mcp/record.js` | The answers |
| `lib/mcp/hubris.js` | The distributor tools: slipping accounts, an account's rhythm, stale prices, the day's orders, from what Hubris holds |
| `lib/mcp/keys.js` | Key format, hashing, the connect steps for every app |
| `lib/mcp/schema.js` | The argument check: every problem named at once, with its path |
| `lib/mcp/grades.golden.json` | The grade kinds, written by `engine/scripts/grades_golden.py`; `engine/tests/test_grades_golden.py` fails when `grades.py` changes and it was not regenerated |
| `scripts/mcp-key.mjs` | `npm run mcp-key -- --client <email or id>` issues a key and prints the connect steps; `--revoke` revokes |

### Sign-in

A key, in either of two places, so every app works from step 2:

- **The link**, `https://www.hubricon.com/mcp/hbr_mcp_...`, for claude.ai, the Claude
  desktop app and ChatGPT, which add a custom connector from a link. The link is a password;
  it appears in Vercel's request logs, which only Hagen reads.
- **The header**, `Authorization: Bearer hbr_mcp_...`, for Claude Code, Cursor and VS Code.

Step 5 adds sign-in with the client's Hubricon account (OAuth), so a key never has to be
pasted.

## How it was checked

- `npm test`: 85 new tests in `lib/mcp/*.test.mjs` and `scripts/mcp-key.test.mjs`. Among
  them: every made-up bank and invoices file gives the same figures through the connector
  as through /start; the seal check reproduces the engine's golden export entry for entry,
  holds on it, and fails on every one of the engine's golden tamper cases; one client's
  words never reach another client's answers through any tool; the database is sent the
  key's hash and the tool's name, never the key or a file; everything the connector says
  passes the site's honesty patterns (`scripts/lib/says-what-it-is.mjs`); nothing the
  function loads sits in a folder `.vercelignore` leaves out of the deploy.
- A fresh red-team review (`feynman-red-team`), 2026-11-30, said "fix first" with three
  must-fixes, all fixed with a test each: the seal check imported the verifier from
  `scripts/`, which is never deployed (it now imports `assets/verify.js`, which carries the
  same core byte for byte); a range that was never sealed was called "sealed"; and the full
  leaf `get_call` prints, passed back as a witness, raised a false "does NOT hold". Also
  fixed: a check that could not read the public chain now says so instead of "it holds";
  the check says what it compared against and asks for the seal from the call's email;
  candidates say "if Hubricon calls it"; each answer says how many lines arrived; a limit
  per address runs before any database call; only a pending, active or past-due plan's key
  works; dollars compare the way the engine's `money()` rounds; `mcp_log`'s grants are
  revoked from anon and signed-in users.
- Against a real Postgres (PGlite), once, 2026-11-30: all 63 migrations load; the golden
  Record put in through SQL comes out of `mcp_proof` and `mcp_global` and the seal check
  says it holds; drafts and the other client's rows never come out; a replaced, revoked or
  expired key opens nothing; an MCP key is not an upload or consent link; anon and signed-in
  roles are refused every function and the log. Not in `npm test`: it needs a dependency
  the repo does not carry.
- The official MCP TypeScript SDK client (1.17.4), over HTTP, once, 2026-11-30: connects
  with the key in the header and in the link, lists and calls every tool, prompt and
  document, and is refused with the server's own words on a wrong key.

### Still open from the review

- **Not yet seen on Vercel.** The tests run from the repo; the deployed function has not run.
  Before the merge, on the pull request's preview: issue a test key and call `initialize`,
  `my_record` and `check_seal` (this also confirms `grades.golden.json` is traced into the
  function).
- **How big a file an AI app will pass whole** is untested in Claude and ChatGPT
  themselves: an app writes the file out as its own output, which has a limit. Each answer
  now says how many lines arrived, and the AI is told to ask for a shorter export rather
  than pass part. Test 50 KB, 200 KB and 500 KB statements in each app on the preview.
- **The key in the link** is kept in Vercel's request logs and in the AI app's settings.
  Acceptable for test clients; step 5 (account sign-in) removes it for clients who want that.
- A revoked link pasted into claude.ai may show the app's generic sign-in error rather than
  Hubricon's sentence (unverified). Fine until step 5.
- `grades.py` says "on his invoices"; `get_call` quotes it to the owner. Neutral wording
  there is a one-line engine change, then `uv run python scripts/grades_golden.py`.

## Switching it on

1. Done 2026-11-30, on Hagen's go: the migration is applied to production
   (cgqvdnhgbfxikzdqqaws) and read back. Functions are the service role's only; `mcp_log`
   is closed to anon and signed-in users; the one existing upload link was untouched.
2. Done 2026-11-30: a key for the internal test client, Dry Run Co, is in the main
   checkout's `.env` as `MCP_TEST_KEY` (ignored by git). With it, the real handler on this
   machine, the production database and the official MCP SDK client read all 10 of its calls,
   opened one, ran the seal check and read an invoices file. Two wordings that read badly on
   real rows were fixed.
3. Merge, so `/mcp` is deployed. Then open `https://www.hubricon.com/mcp` in a browser: a
   short JSON message saying the server answers POST only means the function runs on Vercel.
4. Paste `https://www.hubricon.com/mcp/<MCP_TEST_KEY>` into Claude (Settings → Connectors →
   Add custom connector) and ask "Where do my Hubricon calls stand?".

## What can be said, and when

- **Until task 13c (2026-12-04):** nothing on the site, and keys for test clients only. The reading tools read a
  file on Hubricon's server (in memory, never stored) where /start reads it in the browser,
  and /privacy and /terms do not describe that yet. `npm run mcp-key` says so each time.
- **On a call,** if an owner asks whether it works with their AI, the true answer is in the
  future tense: "We're building a connector so your own AI can read your Record and send us
  moves to grade. When it's live, card clients get it."
- **When step 4 ships:** one line on /offer in the present tense, and paragraphs in /terms,
  /privacy and /your-data, in the same pull request. Done 2026-12-04 (build task 13c, on the
  build branch): the owner makes the key in the owner app ("Connect your LLM"), and the four
  pages say so in the present tense. They go live when the build reaches `main`.

## Build order

Each step is its own branch and pull request.

1. The plan. Done (PR #18).
2. **Read and maths tools, key sign-in, the migration, the key script.** Built.
3. **`propose_move`.** Built 2026-12-01 (see "Made useful"): checked against the same rules
   as `referee.check` through `lib/mcp/move.golden.json`, stored as a proposal, read by Hagen
   with `npm run mcp-proposals`, which writes the move file `hubricon call <client> --file`
   seals and delivers. Plus a "Referee this advice" prompt.
4. **Delivery and the pages.** The key and connect steps go out at go-live through the one
   client-email path; the key is revoked when the plan ends; /offer, /terms, /privacy and
   /your-data get their lines. Hagen looks at the Vercel preview first.
5. **Account sign-in (OAuth)** for apps that prefer it over a link.

What Hagen does: apply the migration (or say yes), merge each pull request, look at the
step 4 preview. No new paid tool: it runs on the Vercel and Supabase accounts already in use.

## Later

- `run_model`: run one of the engine's models on files the client uploads, answered through
  the same aggregates the portal shows. This needs the engine to run somewhere other than
  Hagen's machine, so it waits.
- With the `network` consent that terms section 10 names: which kinds of AI
  advice land and miss across clients, as counts and never as another client's figures.

## Moat

- **Tech:** every move a client's AI proposes becomes a sealed, graded call, so the Record
  grows from the client's AI as well as from Hagen's calls, and graded calls are what a
  latecomer can't buy.
- **Brand:** the referee any AI's advice can be held to.
- **Network (later, consent only):** a graded history of which advice works, across clients.
