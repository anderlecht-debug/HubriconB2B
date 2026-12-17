# Hubricon: master build prompt for Claude Code

This document is your complete brief for building Hubricon. It is written to you, Claude Code, and it replaces every earlier instruction, including the planning notes it was distilled from. Section 0 describes the repository as it stands today. Sections 1 to 4 say how to work. Sections 5 to 15 say what to build. Section 16 is the build order with its checks. Section 17 tells you where to start.

The reasons behind the rules are included on purpose. When you meet a case this document does not cover, use those reasons to choose what Hagen would choose.

## 0. The repository as it stands

Checked against `main` at commit `5482b72` (30 November 2026). If `main` has moved, re-check this section in task 1 and correct it in `docs/history/DECISIONS.md`.

### 0.1 Read the repo's own rules first

Read `CLAUDE.md`, then `docs/history/HUBRICON.md`, `MONOPOLY.md`, `BRAND.md` and `docs/history/OPERATIONS.md`. Read `engine/MATH_SCORECARD.md` before any model change.

Those files, and `docs/history/HUBRICON_SPEC.md` and `docs/agents/CONTEXT.md`, still describe earlier offers: a $6,000 retainer for Amazon and Shopify brands, then a $1,000 "referee" for an A/C shop. This document is the founder's newer direction, set on 2 December 2026. Order of authority:

1. The honesty rules in `docs/history/HUBRICON.md` and `CLAUDE.md`. They override everything, this document included.
2. This document, on the offer, the niche, the product and the design.
3. The rest of the repo's documents.

### 0.2 The stack. Stay inside it.

There is no front-end framework and no bundler. Add none.

| Layer | What it is | Where |
| --- | --- | --- |
| Pages | Static HTML at the repo root, built from data by `scripts/build-pages.mjs`. No number is typed into a page. | `*.html`, `data/`, `scripts/` |
| Style | One stylesheet with every token. No page keeps a private palette. | `assets/hubricon.css` |
| Browser code | Plain ES modules | `assets/` |
| Shared logic | Pure functions with their tests beside them. Runs in the browser and in Node. | `lib/` |
| Server | Vercel functions | `api/`, `vercel.json` |
| Database | Supabase, 65 migrations, row-level security | `supabase/migrations/` |
| Engine | Python, run with `uv`, command line `hubricon`, 23 models written for Amazon and Shopify exports | `engine/` |
| Schedule | The hourly operator, a GitHub Actions workflow. GitHub runs it late, sometimes by hours. | `.github/workflows/operator.yml`, `engine/src/hubricon_engine/operator.py` |
| Email | Resend | `engine/src/hubricon_engine/notify.py`, `lib/tool_email.js` |
| Payments | Stripe Checkout in setup mode: it saves the card and creates no subscription | `lib/checkout.js`, `api/checkout.js`, `api/stripe-webhook.js` |

One consequence matters for speed. A full Python engine run has been timed at about 29 to 75 seconds on made-up catalogues. Anything a person waits for, such as the first-run finds, runs in the browser or a Vercel function from `lib/`, the way `/start` already reads a bank file in the visitor's own browser.

### 0.3 How this repo ships

- Once per clone: `npm ci`, then `npm run hooks`.
- Tests: `npm run t` while you work (only the tests that read what changed), `npm test` (Node, about 40 s; give it no folders), `npm run test:engine` (about 50 s on four cores), `npm run check` for both. A test that reads the clock pins its day.
- Work on a branch. One change per pull request, small enough to read in one sitting. Fix any document the change makes untrue in the same pull request.
- Every commit body carries a moat line: `Moat: tech`, `network`, `scale`, `brand`, or `none (why)`.
- CI runs on every pull request. Red means not ready. Fix the stale side; never weaken the check.
- Vercel builds a preview for each pull request. Look at it.
- Merging to `main` deploys production. Only Hagen merges to `main`.
- Any change to elasticity, pricing, forecast, inventory, the ad models or measurement re-runs `engine/bench` on seeds 101/202/303 and 404/505/606.
- Client-facing text passes `python3 tools/agent_check.py <file> --client` before anyone sees it.
- `scripts/says-what-it-is.test.mjs` checks every served page: each thing says what it is, never what it is not. No page announces an absence such as "no clients yet".
- Client data never goes into git. Made-up test files are named `MADE-UP-...` and live under `scripts/fixtures/`.

### 0.4 What exists, and what it becomes

| Exists on `main` | Where | Becomes |
| --- | --- | --- |
| "See my numbers": reads a bank statement, invoices or a store export in the browser, shows the figures, saves the card | `start.html`, `lib/start.js`, `assets/start.js`, `api/checkout*.js` | Section 14.2 and the start of owner setup |
| Bank statement reader, including a photographed statement | `lib/bank.js`, `lib/photo_statement.js` | Part of the importer |
| Invoice export reader and raise sizing | `lib/mcp/maths.js` (`readInvoices`, `sizeRaise`) | Part of the importer; stale pricing |
| Who owes money and which regulars went quiet, each with a message the owner sends from his own phone | `lib/money.js` (`moneyOnTable`, `textFor`, `smsLink`, `mailLink`), `money.html` | Slow payers, lapsed accounts, and the share button |
| Repeat-order model, already backtested on a real wholesaler's public orders | `engine/.../models/clv.py`, `engine/scripts/store_case_study.py`, `data/store-study.json` | Account rhythm and slipping accounts |
| The sealed Record, its chain and its public checker | `engine/.../seal.py`, tables `directives`, `record_seals`, `record_months`, `verify.html`, `scripts/verify-record.mjs` | The Verdict and the billing proof |
| One sealed call, delivered | `engine/.../referee.py` (`hubricon call <client> --file move.json`) | Seal, act, grade |
| The one list of grades | `engine/.../grades.py`: direct, price realised, forecast check, isolated, attributable, unmeasurable | Unchanged |
| The card plan and its first charge | `engine/.../selfserve.py`, `golive.py`, `lib/provision.js`, `data/offer.json` | Record-triggered billing. Today it charges when the first sealed call is delivered. Section 7.7 changes that. |
| Client portal with magic-link sign-in, and the welcome page | `portal.html`, `welcome.html`, `supabase/templates/magic-link.html`, table `client_users` | The owner app |
| Client stages | `engine/.../lifecycle.py` | The pipeline in the Forest |
| MCP connector, live at `/mcp`, version 1.9.1, with per-client keys | `lib/mcp/`, `api/mcp.js`, `docs/mcp/PLAN.md`, `npm run mcp-key` | Section 15 |
| Hourly operator and the founder's daily digest | `operator.py`, `operator.yml` | Hubris's background agent |
| Lead sourcing for Shopify stores, with a Google Sheet | `engine/.../sourcing/`, table `sourcing_prospects`, `docs/history/LEAD_SOURCING.md`, `scripts/sheet-sync.gs` | The plumbing for the list engine |
| Cost per client and founder time | `hubricon economics`, table `founder_time` | The Forest's money view |
| Six courses and their build scripts | `learn/`, `scripts/learn/`, `data/learn-*.json` | Section 14.5 |
| The Range H mark | `BRAND.md`, "the mark is the Range H" | The seal mark |
| Nine subagents, the checker and the run log | `.claude/agents/`, `tools/`, `docs/agents/` | Use them as `CLAUDE.md` says |

**Not on `main`.** Do not assume these exist.

- **A call sheet.** `call.html` is something else: a page that reads a prospect's own reports live during a call. Look for Hagen's call sheet on other branches, `auto/2026-11-30-call-log-want` first. If you find none, build the caller dashboard new.
- **A founder app.** `console.py` makes a briefing deck for recordings. The Forest is new.
- **A distributor path in the Python engine.** The engine reads Amazon and Shopify exports. Invoices and bank files are read only in JavaScript today.
- **Buyer ordering, bookings and the tree.** All new.

### 0.5 Founder amendments to record in task 1

The repo's documents and tests encode earlier decisions. Before building, add a dated section, "Amended by the founder, 2026-12-02", to `CLAUDE.md`, `docs/history/HUBRICON_SPEC.md`, `BRAND.md` and `docs/agents/CONTEXT.md`, and put `docs/history/SPEC.md` first in `CLAUDE.md`'s reading order. When a test holds an old rule, change the test to hold the new rule in the same pull request. That is updating a check to a new decision, which is different from weakening one.

Hagen dictated these by voice. Quote only the words given here, and never invent others.

| Decision of 2 December 2026 | Replaces | His words, where exact |
| --- | --- | --- |
| The buyer is a wholesale distributor or a maker selling to businesses | A/C shops; Amazon and Shopify brands |  |
| Hubricon is infrastructure | The referee | "I'm the infrastructure behind your business, not a software, not another software for you to use." |
| The pitch | "See the dollars before you raise a price." | "we find the money you're losing and build a system that keeps it and then add a risk reversal" |
| The card is charged when the first $1,000 is proven | Charged when the first sealed call is delivered, and the 14-day rule |  |
| Hagen books a Google Meet on a cold call, and "See my numbers" may offer one after the numbers | No call to book anywhere (28 November) | "We're booking a demo, so we need to replicate what the companies that book demos actually say." |
| The software builds the lead list | "Hagen gets the phone numbers himself. Agents do not source them." | "We need to make sure it never runs dry." |
| The software sends no text messages |  | "We let our clients deal with the text messages because that's what they already do." |
| The feature rule |  | "I'm not going to ship features that nobody cares about. That's a trap." |
| The tree is home |  | "it'll grow upwards from the roots, like a real tree." |
| The courses | The Amazon and Shopify courses | "We archive the old ones and we just create new ones." |

**Two more written rules are replaced as well.** After seeing that the repo's rules conflicted with the decisions above, Hagen said on 2 December 2026: "not all rules are meant to not be broken. We can break those rules. Now it's time to do that." So where an older written rule conflicts with this document, this document wins, and you change the rule's text and its test in the same pull request.

| Replaced rule | Where it is written and tested | What replaces it |
| --- | --- | --- |
| The home page standard: one button, a headline of at most 8 words, a line of at most 13, the 120-word and 77-word caps, the three-screen reel and the card-saved band | `CLAUDE.md`, `BRAND.md` (v4), `scripts/build-pages.test.mjs`, `scripts/site-blocks.test.mjs` | Section 14.1 |
| A green and a red on hit and miss marks | `BRAND.md` (30 November), `--hit` and `--miss` in `assets/hubricon.css`, `scripts/visuals.test.mjs` | Section 9.2: no red and no green anywhere |

**What is not replaced.** The honesty rules, client data staying out of git, one client's data never advising another, and the rule that nothing is sent, spent, merged to `main` or changed in production without Hagen's yes. None of those conflicts with anything decided on 2 December.

### 0.6 Amended by the founder, 2026-12-06: charge on the call, money back

*Terms 2 to 5 below are replaced by section 0.11 (2026-12-12): no refund; after the first month, a month is charged only once proven.*

Hagen, 6 December 2026: "we need to prove the money instantly for the first client because I need the cash right now". Offered three ways, he chose "Charge on the call, money back". Where this document said the card is saved at $0 and charged once $1,000 is proven, this replaces it:

1. $1,000 is charged to the card when the client signs, on the Meet's link or on `/start`.
2. Each move Hubris makes is graded on the client's own numbers over the 30 days after it goes out. If the moves made in the client's first 30 days don't prove $1,000, the $1,000 is refunded in full, automatically, once they are graded, and by day 75 at the latest: nothing to ask for. An email says so.
3. Once $1,000 is proven, it is $1,000 a month from that day (never before day 30).
4. After a refund, nothing more is charged until $1,000 is proven on their own numbers; then $1,000 a month from that day.
5. Cancel online any time. Cancel before $1,000 is proven and the $1,000 comes back in full, within a day. After it is proven, cancelling stops the next charge, and the paid month runs to its end.

Why the first 30 days' moves, and not 30 days to prove it: a move is graded over the 30 days after it (lib/agent.js `MEASURE_AFTER_DAYS`), so nothing can be proven inside 30 days of signing; the first 30 days' moves decide the first month. Day 75 is the last of them going out a day after day 30, its 30 days, and 14 days for the files that grade it (`golive.py` `MONEY_BACK_LAST_DAY`). (Amended 7 December 2026: the first version of these terms said "proven within 30 days of signing", which no call could meet.)

The home page's promise becomes "If our first 30 days don't make you $1,000, you get your $1,000 back." and the charge line "$1,000 today. Back in full if our first 30 days don't prove $1,000 on your own numbers. Cancel online." (both from `data/offer.json`). The sections below are amended in place and marked "(amended 2026-12-06, section 0.6)"; the rules they replaced are named there. What does not change: the $1,000 a month, the four kinds of proven dollars (section 7.7; three since 2026-12-12, when hours saved on the ordering page left with ordering, section 7.2), and TEST_MODE staying on until Hagen flips it.

### 0.7 Amended by the founder, 2026-12-07: the engineer, not the CFO

Hagen, 7 December 2026: "the dream outcome is not really expressed very well especially on the landing page. What they want is the FDE: We express the infrastricture. We don't have acess to the bank account so lets stop acting like we do and become the FDE instead of the CFO". The same day, of the demo: "Show them the actual value instead of letters and numbers: Give them their dream outcome." What changes:

1. The pitch becomes "We build the system that takes your orders and keeps your accounts." It names what Hubris builds, in plain ink: it names no money, and blue is money alone (section 9.2). Where this document quotes "We find the money you're losing and build the system that keeps it", read this.
2. The home page gains a section between the promise and the tree, "Your morning, once it's built.": Hubris works like an engineer deployed inside the business, and the morning it leaves behind (orders typed by the customers, a note to the account going quiet, this year's prices on the next invoice), each account named from Henderson Supply's made-up files and labelled "An invented example".
3. The promise, the price and the money-back terms of section 0.6 do not change.

### 0.8 Amended by the founder, 2026-12-07: the screens say what the owner gets

Hagen, 7 December 2026: "rename the screens. Everything should be founder-sided." Each screen of the owner app is named by what the owner gets from it, one name, with no second label under it in the rail:

| This document's name (sections 10.2 to 10.7, 15) | What the owner sees |
|---|---|
| Home: The Tapestry | Today |
| The Calls | Activity |
| The Verdict | Scorecard |
| The Audience | Bookings |
| The Wiring | Settings |
| Connect your LLM | Ask from ChatGPT or Claude |
| The YOUR LLM root | CHATGPT OR CLAUDE |

The old names stay in this document and in the code as the sections' names (`ROOMS` keys, function names, the hash routes) and never reach a screen, a message or an email. A screen tells the owner where something is by the new name ("It is in Bookings", "Turn them on in Settings"). The Accounts stays what section 10.4 says: the tree zoomed in on one customer, with no rail entry of its own.

The public pages say it the same way: /offer names the fifth thing it builds "Your AI" ("Ask Claude or ChatGPT about your accounts."; since 2026-12-12 "Built your way", "Your words, built on your invoices.": the owner's own watches, docs/build/OWN.md), and /terms, /privacy and /your-data say "ChatGPT, Claude or another AI app you use" where they said "your own LLM". What the connector may and may not do is unchanged. /offer stays under its 180 words.

**/offer, redrawn 2026-12-09, by best judgment on Hagen's instruction** ("if questions arise then use best judgment"; his to reverse). A $50M distributor told Hagen the site "doesn't even make sense", and Hagen asked for every page at 4 of 5 or better on each UI score, graded by fresh screenshot graders, with a seventh score: it converts only if the best-converting founders would do it. The terms and the price did not change; only how they are shown. The page is now: the headline "Orders taken. Accounts kept. $1,000 a month." with the promise under it; the main button with "Book a Meet" as a quiet link beside it, and under them what the next page asks and gives ("Next: drop in your invoice export and see who's slipping. No charge."); Henderson Supply's ordering page on a customer's phone, labelled "An invented example"; **Included**, the five things Hubris builds by their titles in `lib/demo.js`, one line each; the blue band "Your first 30 days decide it." (today, days 1 to 30, then the two outcomes side by side: "If $1,000 is proven" and "If not, by day 75"); and the close, with the main button, the promise, and three links to where the promises are written (the terms, your data, check our work). "Your part" folded into the band's first stop, the three trust tiles became the close's links, and the drawn phone screen is counted out of the 180 words like the other drawn screens (its caption still counts). The old page and its build code are in `archive/`.

**Setup, redrawn 2026-12-09, by best judgment on the same instruction** (his to reverse; Hagen, the same day: "make it as easy as possible for them to tailor hubris to their needs"). Section 10.1's one screen and its three steps stand; how they are shown changed. The headline is the outcome ("Your ordering page for every customer, built from your invoices."), and the page's one filled button chooses the invoice export, marked NEEDED, with the export steps for their system open under it and the line that Hubris reads it and never changes their books. The other two steps sit under "LATER, IF YOU LIKE" as one row each, "Your bank and bills" and "Your rules", each marked Optional with what it adds. Beside them, before a file: what they will see once it is in, on the invented sample, said so. Once the invoices are in, the main column is one card: WHAT HUBRIS HAS (the three steps as rows), WHAT HUBRIS BUILT FROM THEM, counted from the invoices (the customers, each with their last order ready to repeat; the items on the ordering page; the accounts gone quiet, the biggest by name), one customer's ordering page as their phone shows it, and WHAT HUBRIS FOUND once the bank and bills are in (software it could replace, a supplier's price rise). The way in is under the headline, "Turn on your ordering page →" with "Your customers see nothing until you send them the link.", and on a phone once more under the card; it opens Today (section 0.8's name for Home). Beside the card, what comes next on Today. The seedling and its engraved frame left setup; the empty state's seedling stays; the paste box is on Today. The welcome email says the same, in the same order: "Setup is three steps, and only the first is needed", each step marked needed or optional, "The app opens once your invoice export is in. Hubris builds the rest from it.", under the subject "Your Hubricon app, and what happens next" (the app, never the tree).

### 0.11 Amended by the founder, 2026-12-12: one offer everywhere, no refund

Said again the same day, 14:25 UTC, when the demo still showed the money back: "Okay, again, we've talked about risk reversal, and you went right back to what it was. Stop. I'm just going to put it here right now. The risk reversal is they don't pay that month unless we do it. We keep working for them no matter what. If we don't make them the $1,000 that month, which won't happen, by the way, they don't pay. We don't give them money back they're with us. They will never pay again. If we never made them that money back theoretically. Get rid of that." The terms below are his; every surface, the demo included, now says them, and "We keep working for you no matter what" is said beside them on the demo.

Hagen, 12 December 2026, of the risk reversal: "The only risk reversal we have is after their first $1,000 charge, which is their initiation. They will never be charged again until that $1,000 is proven every single month. So the risk reversal is it's free until we pay for it, with proper wording, of course." Asked whether the refund should come off the site and terms too, he chose "Yes, one offer everywhere". This replaces section 0.6's terms 2 to 5 (the money back):

1. $1,000 is charged to the card when the client signs, on the Meet's link or on `/start`, as in section 0.6. It pays for the first month and is kept: it is not refunded, except where the law requires it.
2. Each month after the first runs 30 days from that charge (`golive.month_window`). Each move Hubris makes is graded on the client's own numbers over the 30 days after it goes out, and counts toward the month it goes out in, and only that month.
3. The day a month's moves prove $1,000, the saved card is charged $1,000 for that month, once (`golive.settle_month`, `billing.charge_month`: one PaymentIntent per month, never a subscription).
4. A month whose moves don't prove $1,000, once they are all graded and by day 75 after it began at the latest, is not charged, ever. Nothing to ask for; an email says so either way.
5. Cancel online any time: nothing more is charged, a month in progress or not yet decided included, and the saved card is removed. A month already paid is not refunded.

Day 75 is the same arithmetic as before (a move out a day after the month ends, its 30 days, and 14 days for the files that grade it), now `golive.MONTH_DECIDED_DAY` and `data/offer.json`'s `month_decided_day`. The home page's promise becomes "Your first $1,000 starts it. After that, you only pay in a month we've made you $1,000." and the charge line "$1,000 today starts it. After that, $1,000 only for a month that's made you $1,000. Cancel online." (both from `data/offer.json`). Wherever this document still says the $1,000 comes back, this section wins. What does not change: the $1,000 a month, the four kinds of proven dollars (section 7.7; three since 2026-12-12, when hours saved on the ordering page left with ordering, section 7.2), and TEST_MODE staying on until Hagen flips it.

### 0.12 Amended by the founder, 2026-12-13: "in sales or savings", and the held-back twin

The red team found the promise of 0.11 untrue as built: the Record credits a won-back account on the sales it orders,
not on profit, so "a month we've made you $1,000" claimed more than the code counts. Hagen chose to keep counting sales
and change the words. The promise is now "Your first $1,000 starts it. After that, you only pay in a month we've brought
you $1,000 in sales or savings." and the charge line "$1,000 today starts it. After that, $1,000 only for a month that's
brought you $1,000 in sales or savings. Cancel online." (`data/offer.json`). Every kind of dollar the Record counts is a
sale (orders won back above what would have come anyway, an item bought again, a cross-sell, a higher price actually
paid) or a saving (a supplier's price rise caught, a rebate claimed, a tool cancelled, a cheaper drop, the cost of cash
a slow payer kept waiting). Where a client surface said "Profit Record", it says "Record". Of the red team's other
findings, the code now keeps the terms: a cross-sell counts above how often accounts start buying on their own; a
come-back rate is taken at the cautious end of its range; one invoice line counts toward one call only, across kinds;
a price is graded on its own products over 6 weeks against the 6 weeks before, with lost orders against it. And Hagen
said "Build it" of the held-back twin: about one account in four of the kinds slipping, lapsed, item stopped and slow
payer is held back by a draw from its call's fingerprint, sealed, sent nothing for 30 days, and a win of that kind is
credited above the held-back accounts that came back anyway (`lib/agent.js` HOLD_BACK; terms.html, "The accounts held
back"). A house rule turns it off. CLAUDE.md records the decision. Wherever this document still says "made you $1,000",
this section wins. Later that day, on the estimation scientist's held-out backtest: a come-back note (a reminder, a
win-back, a note about an item, an offer) is graded as its 30 days' orders less what an account in its state orders with
no note, and a month's notes of a kind are counted together, never one by one and never below nothing; and a reminder to
an account only late on its usual order is called with no dollar range, because most late orders come anyway.

## 1. Mission and context

You are building the product behind Hubricon, a one-person company. Come back to this section whenever you have to judge a trade-off.

**The founder.** Hagen Simmons, Dallas, trained in applied mathematics. No capital, no clients yet, no team. He will spend his days making 300 cold calls to wholesale distributors, so he is on the phone while you build. That is why this document asks you to decide and keep moving instead of stopping to ask.

**The company.** Hubricon is infrastructure, not software: the system a distributor's business runs on. Its engine is called Hubris. The pitch, word for word: "We build the system that takes your orders and keeps your accounts. Your first $1,000 starts it, and after that you only pay in a month we've made you $1,000." (amended 2026-12-12, section 0.11; from 2026-12-06 its second sentence was "If our first 30 days don't make you $1,000, you get your $1,000 back."; amended 2026-12-07, section 0.7: it was "We find the money you're losing and build the system that keeps it", and before 2026-12-06 its second sentence was "You pay nothing until we've made you $1,000.")

**The chain everything serves.** A lead appears on Hagen's caller dashboard. He calls. A good call ends in a same-day Google Meet. The demo shows the prospect their own money. A yes ends with $1,000 charged and setup finished on the call (amended 2026-12-06, section 0.6). The $1,000 pays for the first month. After it, a month is charged $1,000 only once Hubris's moves in it prove $1,000 (amended 2026-12-12, section 0.11). The client's buyers order through Hubricon, and the client never wants to leave. A feature that does not move someone along this chain waits (section 4).

**What matters most, in this order.**

1. Money and orders are correct. A wrong dollar on a client's Record or a lost restaurant order costs trust that cannot be bought back.
2. The chain works end to end.
3. It looks like hubricon.com (section 9).
4. Breadth. Build for 1,000 clients; launch with what 10 need.

**Finished means** every task in section 16 passes its checks or is logged as blocked, and the golden path below runs green in test mode.

**The golden path.** Automate this as one end-to-end test early, and keep it passing as you build.

1. The list engine adds a qualified lead, and it shows in the caller dashboard.
2. "Meet booked" creates the invite, prepares the file link, and fills the demo with the lead's company name and city.
3. A sample invoice export dropped on "See my numbers" returns a stacked yearly total and ranked finds within seconds.
4. Owner setup completes, roots appear on the tree, and the first-run finds show.
5. Hubris seals a call, acts inside the house rules, and later grades it. Its rosette draws, and turns blue when the call lands.
6. Proven dollars cross $1,000 and Stripe, in test mode, charges the saved card.
7. A buyer opens their link and repeats an order in two taps. The order lands in the Foundation, on the tree as a leaf, in the feed, and in the distributor's email.
8. The Forest shows all of it, and Hagen receives the push notifications.

## 2. How you work

Run straight through. Do not ask Hagen questions while you build. A stalled build costs him more than a wrong guess, and every guess here can be undone (section 3).

**State lives in files, not in your memory.** You will work across many context windows. Keep these files in docs/build/ and trust them over what you recall.

| File | Holds |
| --- | --- |
| `docs/history/SPEC.md` | This document, saved word for word. |
| `docs/history/TASKS.md` | One entry per task in section 16: the spec sections it draws on, its checks, and a status of failing, passing or blocked. Every task starts as failing. |
| `docs/history/PROGRESS.md` | A short log, newest first: what was done, what was verified, what comes next. |
| `docs/history/DECISIONS.md` | One line for each decision you made where this document was silent: what, why, and where in the code. |
| `docs/build/HAGEN.md` | What only Hagen can supply or approve (section 3). |
| `scripts/init.sh` | Runs `npm ci` and `npm run hooks`, seeds the sample data, and runs `npm test`. |

**What an entry in each file looks like.** Use these shapes, so a fresh session can read them at a glance. The content is an example; the shape is fixed.

A task in `TASKS.md`:

```
## 2a. Importer: invoice exports
Status: failing
Spec: section 6 (data contract, importer), section 0.4
Branch: build/task-2a-importer
Checks:
- [ ] Henderson's invoice export in three shapes lands as the same contract rows
- [ ] A file with no date column gets the one-sentence ask, naming the column
- [ ] npm test is green
Notes:
```

An entry in `PROGRESS.md`, newest at the top:

```
2026-12-03 14:10 · 2a passing · pull request 31 merged into the build branch
Verified: dropped all three Henderson files on the preview; 4,812 lines read;
  screenshot at docs/review/2a-importer.png
Next: 2b, first-run ranking
```

A line in `DECISIONS.md`:

```
2026-12-03 · 2a · A date with a two-digit year is read as 20xx · the simplest
  reading that fits every fixture · lib/importer.js, parseDate
```

An item in `HAGEN.md`:

```
- [ ] Google Places API key · unblocks 9a, the nightly refill · built against
  a recorded sample response until it arrives
```

Every pull request description says four things, in this order: what now works, in one sentence a non-engineer could read; how you verified it, with the screenshot or the test named; which documents you changed because of it; and the moat line.

**At the start of every session, get your bearings.** Read `PROGRESS.md` and `TASKS.md`, look at the last ten commits, run `init.sh`, and re-run the checks of the most recently finished task. If something is broken, fix it before starting anything new, because building on a broken base multiplies the damage.

**Then loop, one task at a time.**

1. Take the first task in `TASKS.md` that is neither passing nor blocked.
2. Read only the spec sections that task names and only the files it touches.
3. Build the simplest version that passes its checks, inside the existing stack (section 0.2).
4. Verify it the way a user would. Run `npm test`, and `npm run test:engine` when the engine changed. Then go through the flow in a browser, and take a screenshot of anything visual. Unit tests alone often pass while the feature fails end to end.
5. Ship it the way this repo ships (section 0.3): a task branch, a pull request into `build/hubris-distributors`, the moat line in the commit body, and any document the change makes untrue fixed in the same pull request. When CI is green and you have looked at the Vercel preview, merge the pull request into the build branch yourself. Never merge into `main`.
6. Update `TASKS.md` and `PROGRESS.md`. Leave the build branch in a state Hagen could merge.

**Split the big tasks.** Section 16's tasks are too large for one pull request, and this repo wants each one small enough to read in one sitting. In `TASKS.md`, break every task into sub-tasks that each ship one working thing, with the task's checks shared among them. One sub-task, one branch, one pull request.

**Make sure the checks run.** Before task 2, confirm that `.github/workflows/ci.yml` runs on pull requests into `build/hubris-distributors` and that Vercel builds a preview for them. If CI only runs for `main`, widen its trigger in task 1.

**Decide, don't ask.** Where this document is silent, choose the simplest option that fits its reasons, record it in `DECISIONS.md`, and continue. Hagen reads that file at the end and reverses anything he disagrees with.

**When you need something only Hagen has,** such as a key, an account or an approval, add it to `HAGEN.md`, build against a placeholder or a mock, and continue.

**Three attempts per task.** After a third failed attempt, mark the task blocked in `TASKS.md` with the error and what you tried, then move to the next task. Long retry loops burn compute and rarely end differently.

**Checks are the definition of done.** Do not edit or remove a check to make it pass. If a check is wrong, say why in `DECISIONS.md` and mark the task blocked.

**Pace.** Ship and move on. No refactors, no polishing, no features outside this document. When your context window is nearly full, write your state to `PROGRESS.md` and carry on; do not stop early because of it.

**When every task is passing or blocked,** write DONE at the top of `PROGRESS.md` with a one-page summary: what works, what is blocked and why, what is waiting in `HAGEN.md`, and where the tree's still frame is saved for his review.

## 3. Save points, test mode, and what waits for Hagen

You can work without asking because every step has a save point.

- **Code:** one long-lived branch, `build/hubris-distributors`, cut from `main`. Each task is its own branch and pull request into it, so any task can be reverted. `main` is never touched; Hagen merges the build branch when he is ready, and that merge is what deploys.
- **The site:** Vercel builds a preview for every pull request. Production only changes when `main` does.
- **The database:** production Supabase is live and the hourly operator reads it. Build against a Supabase branch or a separate test project, never production. Every schema change is a new file in `supabase/migrations/`, tried there first.

**Test mode until the live switch.** A few real-world actions have no undo: a message that reaches a real person, and a charge on a real card. So build and test everything behind one `TEST_MODE` setting that is on by default.

- Stripe uses `STRIPE_TEST_SECRET_KEY` only.
- Every outgoing email goes through Resend to `FOUNDER_EMAIL`, and every push notification to Hagen's own devices, whoever the intended recipient is.
- `COLD_DRY_RUN` stays on. Cold email stays off.
- No production data is read, changed or deleted, and no real client's data enters git.

Going live is one switch, and only Hagen flips it. Leave `TEST_MODE` on. This matches the repo's standing rule, which this build keeps: never send an email or message to a real person, spend money or credits, merge to `main`, or touch production without Hagen's explicit yes.

**Two things wait for Hagen. Neither blocks other work.**

1. **The tree's still frame** (section 10). Build it, save screenshots to `docs/review/`, note it in `HAGEN.md`, and continue with other tasks. The tree's animation is the last task, and it starts only once `HAGEN.md` shows his approval.
2. **The live switch.**

**Start `HAGEN.md` with what he is already known to owe.** For each item, say what it unblocks, and add to the list as you find more.

- A Supabase branch or test project to build against.
- A Stripe test price for the $1,000 plan, if `npm run stripe:setup` cannot make one with the test key.
- A Google Places API key for the list engine.
- Access to create Google Meet invites on his calendar.
- DNS records so Resend can send from a subdomain per client.
- His call sheet, if it is on no branch.
- His own read, before the live switch, of the changed card plan in `terms.html` (the first $1,000 charged at signing and refunded in full if the moves of the first 30 days don't prove $1,000, section 0.6), the data agreement, and the consent wording, each listed in `HAGEN.md` (amended 2026-12-02: no lawyer's check, Hagen has no money for one). `docs/offer/legal-review.md` holds the earlier review.

## 4. Standing rules for every task

**The feature rule.** A feature ships only if it makes the client money, saves them time, or answers something a real owner said on a call. Everything else waits. These are already waiting, so leave them unbuilt: QR codes on invoices, push reorder reminders for buyers, delivery and route tools, a direct bank connection, and a listed QuickBooks app.

**Reuse before writing.** Much of the foundation already exists, and section 0.4 maps it to what it becomes. Extend those files and keep their tests green. Where browser code repeats engine arithmetic, hold the two together with a golden file written by the engine, as `lib/call.golden.json` and `lib/mcp/grades.golden.json` already do.

**Maths for money, language models for words.** Slipping accounts, pricing, leaks, crediting and grading are deterministic calculations that anyone can check. A language model writes message wording and answers "Ask Hubris", and nothing else. This keeps the numbers auditable and the running cost low.

**Run on events, not timers.** Hubris runs for a client when a new file or order arrives, plus one light daily pass to catch accounts that have gone late. Store each run's results. Screens read stored results and never recompute on page load. Write a run's message wording in one model call, not one per account.

**Each client is walled off.** One shared database with row-level security per client. One client's bad file or failed run must never stop another's or leak into it.

**The honesty rules carry over from hubricon.com.** Every figure says where it came from. Estimates are ranges. Invented examples are labelled "An invented example". Misses stay on the Record. The grading rules on the repo's terms page stay the source of truth for how a dollar counts.

**One look, one voice.** Every screen follows section 9, and so does every sentence a person reads. When you need a string that is not listed there, write it to those voice rules and log it in `DECISIONS.md`.

**No text messages from software.** Section 8 sets out the channels.

**Keep the operator.** The existing hourly operator becomes Hubris's background agent. Remove only its approval queue, so nothing waits on Hagen.

**Estimates are ranges.** The repo's rule is that an estimate is a range, never a point, rounded down. That covers the stacked yearly total, the cost of waiting, hours saved and every call's expected dollars. Where one figure must lead, show the range and label it an estimate.

**Read the database before adding to it.** Sixty-five migrations already define tables whose names sound like what you need, among them `orders`, `customer_orders`, `bookings`, `prospects`, `suppressions`, `mandates`, `consents` and `alerts`. They were built for earlier offers. Read a table's migration before you use it. Reuse it where the meaning matches, such as `suppressions` for people who must not be contacted. Otherwise add a new, clearly named table. Never give an old table a second meaning.

**Cap what language models cost.** Ask Hubris and message wording are the only model calls. Ask Hubris answers only from the client's own data, through the same functions the MCP tools use, and says so when the data cannot answer. Rate-limit it with `lib/ratelimit.js`, set a daily spend cap per client, and show model cost per client in the Forest.

**Every client has a time zone,** set from their city at setup. Greetings, delivery cut-offs, "this week" and the daily pass all use it.

**What counts toward the first $1,000.** Founder's decision, 2 December 2026: every dollar Hubricon can prove it helped with counts. That includes recovered and protected revenue, tools cancelled, and hours saved on order entry. Hours count only when they are measured, never assumed: the number of orders that actually came in through the ordering page, times the minutes per order the owner confirmed at setup, times the hourly cost the owner gave. The Record shows each kind of money on its own line, with hours saved labelled as time saved and the owner's own figures beside it, so the owner can see exactly how the $1,000 was reached.

**Spend compute carefully while you build.**

- Open only the files a task touches. Do not re-read the whole repo.
- Run the cheapest check first: types and unit tests, then the browser flow, then screenshots for visual tasks only.
- Use the one fixed sample dataset for every test (section 6).
- Hand mechanical work, such as wiring, boilerplate and tests, to a cheaper model or a subagent. Keep the strongest model for design and the maths.
- Generate engraved patterns once and cache them.

## 5. The business you are building for

You need this to make good decisions. None of it is a task by itself.

**Who buys.** Small wholesale distributors and makers who sell to other businesses: food producers supplying restaurants, janitorial and industrial supply, makers whose products shops stock. The same buyers reorder again and again, orders are large, and agencies ignore them. A fit has roughly 50 or more active accounts, regular reorders, and an owner who can decide alone. Hagen works state by state, starting in Texas.

**What they get, in three parts.**

1. **Infrastructure (the Foundation).** One system their business runs on: their accounts, their buyers' ordering page, their bookings, and a connection for their own AI. It gradually replaces paid tools such as ordering apps (Fresho from $499 a month, Ordermentum $200 to $1,050), CRMs and booking tools. This is the core, and it should pay for the subscription by itself.
2. **Attack.** Save slipping accounts, win back lapsed ones, cross-sell.
3. **Defense.** Fix stale pricing and the other leaks in section 7.

**Price.** $1,000 a month by card (amended 2026-12-06, section 0.6). The first $1,000 is charged on the call, with a signed agreement, and the card is saved. Each move is graded on the client's own numbers over the 30 days after it. If the moves made in the first 30 days don't prove $1,000, the $1,000 is refunded in full, automatically, once they are graded and by day 75 at the latest, and nothing more is charged until $1,000 is proven. Once $1,000 is proven, Stripe charges $1,000 that day (never before day 30) and automatically every month after. A cancel before $1,000 is proven refunds the $1,000 within a day. (Until 6 December this read: the card saved at $0, nothing charged until the first $1,000 is proven, and no refunds.)

**How the $1,000 is proven, fastest and surest first.**

1. Tools cancelled: the charge stops on their statement.
2. Hours saved on order entry: every order a buyer places themselves is one nobody typed in.
3. Defense: a fixed price or a cut cost shows on the next invoice or statement.
4. Attack: slower to prove, and credited cautiously (section 7).

Where the first two do not apply, the last two carry it.

**Month one.** Finds appear within seconds of the first file. In week one their accounts are live in the Foundation and the first slipping accounts are flagged. Weeks one and two bring infrastructure and defense wins. Weeks two to four bring attack campaigns. The aim is $1,000 proven inside the first month.

**Owner effort.** About two minutes of setup on the call, then nothing. Hubris acts by default inside house rules the owner sets once (section 10), and every planned move has a "Stop this" button.

**Urgency is the cost of waiting, in their own numbers.** No deadlines, countdowns or scarcity. After a first run, show one line worked out from the slipping accounts' normal rhythm: "Each week these accounts stay quiet, about $780 in orders doesn't come back." It appears in the demo, under the yearly total on "See my numbers", and in Hagen's follow-up, where it updates: "Since Tuesday, Acme's missed another order."

**Leaving is clean on purpose.** The hold comes from value. Hagen says on the call: "Leave any time, and take everything with you."

- Pause, cancel or update a card online from The Wiring, in two clicks, with no call.
- A pause stops billing for a month and keeps the tree, for slow seasons.
- A declined or expired card gets a polite reminder and a one-tap card update before anything is cancelled.
- Cancelling before the first $1,000 is proven costs nothing and removes the saved card.
- They take everything: the Record with its rosettes and checker, and all their data in standard files.
- Their buyers' ordering links keep working for 30 days, then show the distributor's own phone number.
- The tree stays dormant for 90 days. If they return, it resumes where it stopped.
- One question on the way out: "What didn't work for you?" The answer is stored for Hagen.

**How Hagen keeps learning.** Store demo discovery answers, the points where buyers get stuck on the ordering page, objections logged on calls, and exit answers. Show them in the Forest (section 12).

## 6. Platform and data

**One system for every client.** All clients share one Supabase database, with row-level security so each sees only its own rows. There is one codebase and one template, so an improvement reaches every client at once. Hagen's founder access is enforced in the database, not only in the interface.

**The data contract.** Hubris is built around data, not around any one piece of software. Every distributor can export invoice lines with four columns.

| Column | Meaning |
| --- | --- |
| Who | The buying account |
| When | The invoice date |
| What | The product |
| How much | The amount |

Optional columns unlock more checks: payment date, product cost, delivery cost, supplier bills and the bank statement.

**One account, one name.** The same buyer appears as "Joe's Diner", "Joes Diner LLC" and "JOE'S DINER #2" across files. Match them conservatively: merge only on a shared customer number, or an exact match after trimming punctuation, case and company suffixes. List the near-matches for the owner to confirm in one screen. Never merge on a guess, because a wrong merge hides a slipping account inside a healthy one.

**Contact details may be missing.** Many invoice exports carry no email or phone for the buyer. Where there is none, the share button is the only channel for that account, and Hubris says so instead of guessing an address.

**One importer.** Every file, whether from QuickBooks, Xero, NetSuite, Sage or a plain spreadsheet, passes through one importer that maps it to the contract. Build it in `lib/` from the readers that already exist: `lib/bank.js` and `lib/photo_statement.js` for statements, `readInvoices` in `lib/mcp/maths.js` and `readCustomers` in `lib/money.js` for invoice exports. Their column-name lists already cover exports from QuickBooks, Jobber, Square, Housecall and ServiceTitan; extend them for distributor exports and add a made-up fixture for each. Nothing after the importer knows which software the client uses. It runs in the visitor's browser before they are a client, as `/start` does today, so a prospect's file is not uploaded. If it cannot find the four columns, it says so in one plain sentence and asks for them by name. Direct read-only connections (QuickBooks, Xero, Shopify, Square, Stripe) are shortcuts into the same importer. Build one only where the connection is free and needs no outside review; otherwise list it in `HAGEN.md`.

**Bank statements.** For now the owner forwards their monthly statement email to an address unique to their account, or uploads the statement.

**Email sent for a client** goes through Resend, which the repo already uses, from a sending address in that client's business name on its own subdomain, so one client's complaints cannot hurt another's delivery. The Instantly cold-email campaign in the repo is a separate thing and stays off.

**Sample data.** Create one made-up distributor, Henderson Supply of Dallas, the way the repo already makes its fixtures: a script that writes the files (see `scripts/fixtures/money/make.mjs`), every file named `MADE-UP-...` under `scripts/fixtures/henderson/`. Give it about 40 accounts (Acme Foods and Joe's Diner among them), 18 months of invoice lines, a price list, supplier bills, a bank statement, an ordering app costing $499 a month, and someone typing in orders three hours a day. Its accounts must cover every state: healthy, slipping, lost and won back. Use it for every test, for the demo and for the site's examples, built on a fixed day so pages change only when the code or the file does. Label it "An invented example" wherever a person sees it. It replaces the made-up A/C shop that the site's examples use today.

**Henderson Supply, exactly.** The fixed day for every example is Monday 30 November 2026. The script plants the facts below, so that every module has a known answer to find and every screen has something true to show. The names are invented. If one turns out to match a real business, change it.

| Planted | Detail | What must find or show it |
| --- | --- | --- |
| Acme Foods, slipping | Ordered every 9 days for 14 months at about $2,100 an order. Its last three orders were $1,900, $1,500 and $1,300, and the last was 18 days before the fixed day. | Slipping accounts. A frayed branch with one dotted leaf. "Acme is 9 days late on its usual order." |
| Joe's Diner, healthy | Orders every 7 days, about $640, never missed. Buys no fryer oil. | A crisp branch. The cross-sell bud. |
| Blue Door Catering, lost | Ordered every 14 days until June 2026, then nothing. | Lapsed accounts. A sooted branch. |
| Marigold Café, won back | Stopped for ten weeks in the summer of 2026 and has ordered again since 12 October. | The blue stitch. A landed call. |
| Three accounts on old prices | Their prices last changed in 2025, while the cost of what they buy has risen 6%. | Stale pricing, together about $640 a month. |
| The fryer oil supplier | Its price rose 6% from 2 November 2026, in the supplier bills. | Supplier price creep. |
| Northside Grill, slow payer | Terms are 30 days. It pays in about 58. | Slow payers. |
| Two small drops | Weekly orders under $90 to addresses 40 minutes out. | Small drops. |
| A missed rebate | Purchases passed a supplier's volume tier in the third quarter, and no credit followed. | Unclaimed rebates. |
| An ordering app | "FRESHO" at $499 on the bank statement every month. | The grey root, and tools cancelled. |
| Order entry by hand | Three hours a day at $20 an hour, five minutes an order. | Hours saved, once orders move to the ordering page. |
| Six sealed calls | Four landed and two missed, across the last three months. | Acorns, rosettes and The Verdict's rings. |
| Three bookings | Deliveries on the three days after the fixed day. | The path. |

The other 32 or so accounts are healthy, with varied sizes and rhythms. Their first orders are spread from June 2025 to October 2026, so the tree has several limbs and grows upward. The script also writes a golden file with the answer each module should give. No expected figure is typed by hand into a test or a page.

**What already exists** is mapped in section 0.4, checked against the code.

## 7. Hubris, the engine

Hubris reads a client's data, finds money, says in advance what each move should earn, acts, and then grades itself where the owner can see.

**The shape of a find.** Every module returns finds of the same shape, so every screen can draw any of them.

| Part | What it holds |
| --- | --- |
| Kind | Which module found it: slipping, lapsed, cross-sell, stale price, small drop, slow payer, rebate, price creep, cost to serve, tool, or hours saved |
| Who | The account, supplier or tool it is about |
| Evidence | The file it came from and the line numbers it rests on, so the owner or their AI can open the lines |
| Worth | A range, low and high, per month and per year. Never a single figure. |
| Assumption | The one assumption that makes the range, in plain words: "if one in three of these comes back" |
| Move | What Hubris would do about it, in one sentence |
| Grade | The kind of grade the dollars would carry if the move is made (section 7.5) |
| Rule | The name of the rule that produced it |

**Rules are named constants, and the owner can read them.** Each threshold below lives in one place in `lib/`, under a name, with a plain-words sentence beside it that the screens show: "I call an account late when it has gone one and a half times its usual gap." The repo already does this with `ROSE_RULE` and `CREEP_RULE`. These are starting values. Tune them on real files, and log every change in `DECISIONS.md`.

| Find | Starting rule |
| --- | --- |
| Slipping: late | At least 5 orders in the last 12 months, and the days since the last order exceed 1.5 times the account's median gap |
| Slipping: ordering less | The average of the last three orders is under 70% of the average of the nine before them |
| Lapsed | No order for three times the median gap and for at least 60 days. Counted to the file's last date, and never for a gap the account has gone before. |
| Won back | A lapsed account that orders again |
| Cross-sell | A product bought by at least 60% of at least five similar accounts, and never by this one. Similar means the same kind of business and a comparable yearly spend. |
| Stale price | No price change for the account in 12 months, while the cost of what it buys has risen 3% or more |
| Small drop | The order's margin is under the delivery cost in three of the last six deliveries |
| Slow payer | The median days to pay runs 15 or more days past the account's terms, over its last six invoices |
| Supplier price creep | The existing `CREEP_RULE`, applied to supplier bills |
| Unclaimed rebate | Purchases passed a tier the owner told us about, and no credit appeared within 60 days |
| Cost to serve | The account's margin after delivery cost and payment delay is negative over six months |

**The life of a call.** A find becomes a call when Hubris decides to act on it. A call moves through these states, and every screen uses these words for them.

| State | Meaning | What the owner sees |
| --- | --- | --- |
| Coming up | Planned, inside the house rules, not yet sealed | A line under "Coming up" with a "Stop this" button |
| Needs your yes | Planned, outside the house rules | The same line, with "Yes" and "No" |
| Called | Sealed on the Record with its range | A feed line beginning "Called it:", with its rosette in ink |
| Out | The action was taken: an email sent, a message prepared and sent by the owner, a price changed | A feed line saying what was done |
| Due | Its thirty days are up, or the file that can grade it has arrived | Nothing new |
| Landed | Graded inside or above its range | "Landed." The rosette gains its blue thread. A push notification. |
| Missed | Graded below its range, or unmeasurable | "Missed." The rosette stays ink. It stays on the Record. |
| Stopped | The owner pressed "Stop this" before it went out | Removed from "Coming up". Nothing is sealed. |

### 7.1 First-run mode (the wow)

On a client's or a prospect's first file, Hubris:

- Runs in seconds, in the browser, from `lib/`. The Python engine is too slow for this (section 0.2), so first-run is JavaScript, held to the engine's arithmetic by golden files.
- Returns every find ranked by dollars, biggest first.
- Leads with one stacked total across infrastructure, defense and attack, stated per year as a range and labelled an estimate. A $200-a-month price fix and three slipping accounts read as one yearly figure.
- Adds the weekly cost-of-waiting line (section 5).
- Says plainly that this is what it found. Billing depends only on what it later proves.
- Offers no demo if the middle of that range is under $12,000 a year. The prospect sees: "Your accounts look healthy. I'll check back in a quarter."

It grows out of `lib/start.js`, which already produces the reading on `/start`, and `moneyOnTable` in `lib/money.js`, which already finds who owes money and which regulars went quiet.

### 7.2 Infrastructure savings

1. **Tools cancelled.** At setup the owner lists the tools they pay for. Hubris watches the bank statement, and when a charge stops it counts in full (grade: direct).
2. **Hours saved on order entry.** At setup the owner agrees how long one manually taken order takes (default five minutes) and the hourly cost of whoever takes them. Each order placed on the buyer ordering page credits that time, at the cautious end (grade: attributable). Built 2026-12-07: the engine counts them toward the first $1,000 and after (`golive.py` `hours_saved`), and the Infrastructure card shows the month's (`lib/owner_calls.js` `cards`). At the cautious end, an order Hubris typed from a message and a standing order's runs credit nothing.

   **No longer counts, since 2026-12-12 (Hagen).** "Get rid of we build the system that takes your orders and keeps your accounts. We are no longer doing that." "Get rid of the whole ordering thing. That's not what they're paying for." Hours saved on order entry count toward no month: the terms ("What counts toward a month's $1,000") list three kinds of dollars, a tool no longer paid for, a leak fixed and an account won back, each still a graded call; `golive.py` no longer has `hours_saved`, so `proven_total` and `month_proof` count only graded calls and directives; and the setup no longer asks for the time and cost of an order taken by hand in the terms' list of what you send. The owner app's Infrastructure card (`lib/owner_calls.js` `cards`, `lib/defense.js` `hoursSaved`) still shows the month's hours saved under what was made and kept; that is for whoever next works on the owner app.

### 7.3 Defense modules

These are calculations on the data contract and its optional columns. A module whose inputs are missing stays silent; it does not guess.

1. **Stale account pricing:** each account's price against current cost.
2. **Small drops:** delivery cost against order margin.
3. **Slow payers:** payment dates against invoice dates and the account's terms.
4. **Unclaimed supplier rebates:** volume discounts qualified for but never claimed.
5. **Supplier price creep:** rising costs in supplier bills.
6. **Cost to serve:** accounts that cost more to serve than they pay.

### 7.4 Attack modules

1. **Slipping accounts.** Learn each account's reorder rhythm (one orders every nine days, another every three weeks) and flag any that is late or ordering less. The engine's `models/clv.py` already does this: `engine/scripts/store_case_study.py` backtested it on a real wholesaler's public orders, naming regulars who were slipping. It is the only learned model in Hubris. The scheduled run uses the engine; the first-run in the browser uses a simple rhythm rule in `lib/`, and says which one produced a figure.
2. **Lapsed accounts.** Accounts that stopped, ranked by what winning them back is worth. `lib/money.js` already counts "gone quiet" to the file's last date and never for a gap the account has gone before. Keep those rules.
3. **Cross-sell.** Products that similar accounts order and this one does not.
3a. **An item gone quiet** (added 2026-12-11, from the competitor research in `docs/build/COMPETITORS.md`). An account that still orders, at least twice since, but has stopped buying one item it bought at least 3 times in the year, gone more than twice its usual gap and 21 days without it (`RULES.ITEM_STOPPED`, the rule "Ask Hubris" already answered with). Only the account's largest such item, and only one it spent $500 or more on in the year. When the account also reads as ordering less, the item is the find, never "your usual order hasn't come in". It is graded on what the account buys of that item in the 30 days after the note, above the share of spells that long without an item, in the client's own files, that ended with no note (`lib/attack.js` itemComeBackRate); with no such history nothing is credited.
4. **Outreach.** Prepare the message, send it by the channel in section 8, and log what happened.

### 7.5 Seal, act, grade

Every move goes through three steps.

1. **Seal.** Before acting, write the call to the Record: the move, and the dollars it should earn in its first thirty days, as a range. Use what exists: `referee.py` checks a move file and writes the call as a `directives` row, and `seal.py` fingerprints it onto the chain before any notice goes out. Then generate its rosette (section 9).
2. **Act,** inside the house rules (section 10). A move outside them appears under "Coming up" as needing the owner's yes.
3. **Grade,** on the client's later data, with a key from the one list in `grades.py`: direct, price realised, forecast check, isolated, attributable, or unmeasurable, which counts nothing. The rules on the terms page apply to every dollar: never above the promise; nothing under $25; credited once; and it has to last, re-measured every month. A miss stays on the Record at what it earned.

### 7.6 Crediting attack wins

A small client cannot spare a meaningful holdout. With 15 slipping accounts, holding three back proves nothing and annoys the owner. So:

- Credit an attack win against the account's own history: the share of accounts this quiet that came back unprompted in the client's past data. Count only wins above that rate, at the cautious end.
- Keep one small random holdout across the clients who have given the consent the terms name. Once it holds enough accounts, use its measured lift as the rate those clients are credited at. No single owner leaves many accounts unchased. A client who has not consented is credited on their own history only, because one client's data never advises another without that consent.

### 7.7 Billing trigger

**Amended 2026-12-06 (section 0.6).** Checkout charges the first $1,000 at signing (Stripe payment mode) and saves the card. The engine settles the first month (`golive.py` `settle_month_one`) on the calls issued in the first 30 days, each graded over the 30 days after it: once their landed dollars reach $1,000, the $1,000 stands and the monthly subscription starts that day (never before day 30); once they are all graded short of it, or on day 75, the $1,000 is refunded in full, the client is emailed, and the rule below applies from then on: when the proven total reaches $1,000, the saved card is charged and the monthly subscription starts. A cancel before $1,000 is proven refunds the $1,000 within a day. What counts toward the $1,000 is unchanged. The text of 2 December follows.

When a client's proven total first reaches $1,000, charge the saved card through Stripe and start the monthly subscription. This changes what the repo does today. `golive.py` creates the subscription the day the first sealed call is delivered, and `data/offer.json` says "Charged when your first sealed call arrives" and that nothing is charged if no call is delivered within 14 days. Change the trigger in `golive.py` and `selfserve.py`, the charge line in `data/offer.json`, the card plan in `terms.html`, and the tests that hold them, together in one pull request, and note the terms change in `HAGEN.md` for Hagen's read. Checkout stays in setup mode. From go-live on, compute each month's proven total once, about a week after the month ends, and show it against the fee. Pauses, cancellations and failed payments follow section 5.

### 7.8 The agent

The agent is the existing operator with a new job. On each new file or order, it runs the modules, ranks the finds, seals, acts, grades what is due, writes the feed lines, sends the owner's push notifications, updates the tree, and reports anything broken to the Forest. It logs every action for the Forest's activity log. Anything a person is waiting on is triggered at once by a Vercel function when the file or order arrives. The hourly GitHub schedule is only the catch-up pass and the daily check, because GitHub runs it late.

## 8. How messages travel

Hagen's own experience sets the rule: a text from a business gets an eye-roll, and a message from someone you already deal with gets read. So Hubricon's software sends no text messages at all. That also keeps the product clear of carrier registration.

| To | What | Channel |
| --- | --- | --- |
| The owner | Wins, alerts, moves needing a yes | Push notification from the installed app, carrying the call's rosette. Also in the feed. |
| A client's buyer | Reorder nudges, win-back notes, the ordering link | The share button, or email from the client's sending address |
| The distributor | A copy of every order | Email |
| Hagen | Meet booked, a client paying the first $1,000 at signing (section 0.6), first $1,000 proven, something broken, a client pausing or leaving | Push notification from the Forest |
| Hagen's leads | Links and follow-ups | Hagen sends them by hand from his own phone |

**How push notifications work.** The repo has no service worker today, so this is new: a service worker, a web app manifest, and web push with VAPID keys (add the keys to `HAGEN.md`). An iPhone delivers web push only to a site added to the home screen, so owner setup ends with an "Add to Home Screen" step, with the taps spelled out for iPhone and Android. Nothing depends on push alone. Every notification is also a line in the feed, and an owner with no push subscription gets the same message by email.

**The share button.** Every account has one. When Hubris wants a nudge sent, the owner or their rep taps "Send to Joe's Diner", and their own messaging app opens with the message and link already written. It takes one tap and comes from a number the buyer already knows. Hubris records that it was sent. This pattern is already built: `textFor`, `smsLink` and `mailLink` in `lib/money.js` write a message in the owner's voice and open his own phone to send it. Reuse them.

**Email to buyers** is the one channel Hubris may use by itself, inside the house rules: at most one message per buyer per week, never the owner's top five accounts without a heads-up, and an unsubscribe link in every email.

**Hagen's leads: the software prepares, Hagen sends.** Wherever a lead needs a link or a follow-up, the app opens his messaging app with the message written, exactly like the share button. It prepares a text only for a lead whose consent is recorded: a ticked box on "See my numbers" or the booking page, or the "Can I text you the link?" confirmation ticked on the caller dashboard. A lead who has consented gets a prepared follow-up twice a day until they reply. A cold lead gets calls and voicemails only. When a lead asks to stop, record it and prepare nothing more for them.

## 9. Design system

Everything Hubricon shows a person is built from this section. It exists so that nothing looks or reads like a generic machine-made dashboard. Hagen's standard is that the product should look like something a serious business gladly pays for.

### 9.1 The world

- **It looks like hubricon.com does today,** not like a new brand: the same paper, ink and blue, the same three typefaces, the same framed figures with "FIG. 01" tags. Every value comes from the tokens in assets/hubricon.css, listed in 9.2; do not approximate them. BRAND.md is the fuller reference, and this build adds a dated section to it.
- **Hubris is the pride of saying something out loud before it is proven.** The product does exactly that when it seals a call before acting. The line is "Bold enough to say it first."
- **The unifying picture is a world tree.** Hubricon's infrastructure is the roots, Hubris is the trunk, and the client's accounts are the branches. The Foundation is the name for the whole thing the client's business stands on.
- **Hubris feels present** the way a good assistant does: always there, plain-spoken, its work visible. No holograms and no robot imagery.

Every screen has a Hubris name, with a small plain label under it so nobody is lost.

| What it is | Name on screen | Plain label |
| --- | --- | --- |
| Home, the tree | The Tapestry | Home |
| What Hubris did and plans to do | The Calls | Activity |
| One account, the tree zoomed in | The Accounts | Customers |
| The sealed Record | The Verdict | Record |
| Bookings | The Audience | Bookings |
| Settings and connections | The Wiring | Settings |
| Hagen's founder app | The Forest |  |

### 9.2 Tokens

**Colours. These tokens and no others.**

| Token in `assets/hubricon.css` | Value | Used for |
| --- | --- | --- |
| `--paper` | #f8f7f3 | Every page's ground |
| `--paper-2` | #f0eee8 | A quiet panel, a step darker |
| `--paper-3` | #ffffff | A sheet lifted off the paper: a card, the product mock |
| `--ink` | #0a0e17 | Headlines, buttons, the mark, all engraving |
| `--ink-2`, `--ink-3` | #3b4250, #636b7a | Body copy; captions and labels |
| `--ink-4` | #9aa1ae | The second neutral: inactive things, misses, grey takeover roots |
| `--rule`, `--rule-2` | #e6e3db, #d3cfc4 | Warm hairlines |
| `--blue` | #0b5fff | Money, landed calls, and the mark's dot. Nothing else. |

There is no red and no green anywhere. A problem is shown by texture and by words, so that blue stays the only colour the eye is drawn to, and it always means money. This replaces the green and red marks of 30 November (section 0.5). Remove `--hit` and `--miss` from `assets/hubricon.css` and from every place they are used: a call that landed gets a ✓ in the blue, a call that missed gets a ✗ in ink, and the card-saved tick is ink. Rewrite `scripts/visuals.test.mjs` to hold the new rule: no green or red value appears in the stylesheet or on any served page. Any new token goes into `assets/hubricon.css`, never into a page.

**Type.**

| Use | Face | Token |
| --- | --- | --- |
| Headlines and big numbers | Newsreader, weight 400 | `--font-display`, sized with `--t-display-s` to `--t-display-xl` and `--t-giant` |
| Body | Inter | `--font`, `--t-16` |
| Labels and figure tags | Geist Mono, uppercase, wide tracking | `--font-mono`, `--t-12`, `--track-mono` |

Use tabular figures for every dollar amount, and semibold for dollar amounts in running text. Set Hubris's own words slightly heavier than body text, so they read as a voice and not a system log.

**Spacing.** The existing scale, `--s-1` to `--s-10` (4, 8, 12, 16, 24, 32, 48, 64, 96, 128px). No other gaps.

**Corners.** `--radius`, 10px. Only the Hubris pulse is fully round.

**Engraving lines.** Add three tokens beside the existing `--line-hair`: 0.5px for fine hatching, 1px for branches, 1.5px for trunk and roots. All in ink, and never thinner than one screen pixel when rendered.

**Motion.** The existing `--ease-out` curve everywhere, with no bounce or overshoot. Every animation stands for a real event in the data. A reduced-motion setting shows the same states with no animation. As `CLAUDE.md` requires, nothing that moves is ever blank before it plays.

### 9.3 Engraving as identity

The craft is fine banknote engraving. It stands for trust: precise, valuable, hard to fake.

**Restraint.** Engraving appears only on things of value: the tree, seals and money. Everything else stays as clean as today's site. That contrast is what makes the engraved parts feel special.

**The rosette, one per sealed call.**

- A guilloché rosette generated deterministically from the call's seal fingerprint, which sets its petal count, rings, twist and spacing. The same seal always draws the same rosette, and any change to the call draws a completely different one.
- Drawn in ink at sealing, before the outcome is known.
- At grading, a landed call gets a blue thread wound through it. A missed call stays ink, and stays on the Record.
- It appears wherever the call does: small beside the call in the feed, as the mark on The Verdict's rings, in the owner's win notification, and large on the exported Record, like a certificate.

**The Hubricon band.** One fixed border, the same everywhere so it becomes recognisable: a strip of fine interlocking waves about 8px wide, in ink, like the edge of a certificate. Use it only around the big number, the exported Record and invoices.

**The seal mark.** The Range H, whose geometry is in `BRAND.md`: two stems for the two ends of a call's range, the bar between them, and the blue dot where the result landed. For the seal, fill the stems and bar with fine horizontal engraving lines, keep the dot, and set it inside a circular ring that reads "HUBRICON" and "SEALED" in the monospace. The plain Range H remains the logo. The seal mark appears only where something is stamped: email footers, invoices and the foot of the ordering page.

### 9.4 Levels of detail

1. **Far away, or on a phone:** bold, simple lines and no fine hatching. Roots, trunk and main branches only, with the largest accounts named. It reads as a clean line drawing.
2. **Middle:** hatching fades in on the trunk and roots, and more branches and names appear.
3. **Up close, or on a large screen:** the full engraving, every fine line, with rosettes on the branches.

Text never sits directly on engraving. Every name and number gets a soft strip of paper behind it.

### 9.5 Every state

There is never a blank screen and never jargon. Each state gets one plain sentence and one action.

| State | What the person sees |
| --- | --- |
| Empty: a new client with no data | One small engraved seedling. "Drop your first file and Hubris starts growing your tree." Roots appear as each source connects. |
| Loading: Hubris reading a file | The blue pulse travels up from the roots, with a live count: "Reading your invoices: 4,812 lines." No spinner. |
| Broken connection | That root's engraved lines snap at one point. "Your QuickBooks connection stopped yesterday." One button to fix it. |
| Stale data | The root's lines thin and dry out. "Last file arrived 12 days ago." A reminder of how to send the next one. |
| A quiet week | The tree breathes. "All accounts on rhythm this week." |

### 9.6 References

**Take the spirit of these.**

- Banknote and stock-certificate engraving: fine linework, guilloché, certificate borders.
- hubricon.com today: the base for everything.
- Old botanical engravings: a hand-drawn tree that is precise and alive at once.
- Linear and Stripe: restraint, generous space, few colours, type doing the work.
- Playlist Agent and Liquid Death: one world, carried through every word.

**Avoid these. Each is a mark of generic machine-made design.**

- A grid of identical dashboard cards with tiny charts.
- Gradients, glassy blur, neon glow, purple sparkle.
- Emoji, stock photos, 3D blobs, cartoon illustrations.
- Red or green anywhere, as a status colour or otherwise.
- Charts added as decoration.
- "AI-powered" badges and hype copy.
- Dark mode as the default.

Before you mark any screen done, look at its screenshot and ask two questions: would it belong on hubricon.com, and does it show anything from the avoid list?

### 9.7 Hubris's voice

- First person and short: "I flagged Acme." Not "The system has detected..."
- Specific: a name, a dollar figure and a date in almost every line.
- Its own vocabulary everywhere: called, sealed, landed, missed, the verdict.
- Quiet confidence. No exclamation marks, no hype words, and never the word "AI".
- Plain about misses, with no excuses.

**Core strings.** The pattern of each is fixed. Names, dollars and dates are examples.

| Where | Words |
| --- | --- |
| Greeting on login | "Morning, Mike. $1,240 made and kept this week." |
| Feed: called | "Called it: Acme reorders by Friday. Sealed at 9:02." |
| Feed: slipping | "Acme is 9 days late on its usual order. I sent the reminder." |
| Feed: landed | "Landed. Acme ordered $2,140. I called $1,800 to $2,400." |
| Feed: missed | "Missed. I called $900; it made $410." |
| Feed: order | "Joe's Diner ordered $640, arriving Thursday." |
| Feed: defense | "Your fryer oil supplier raised prices 6% on Nov 2. I flagged it." |
| Coming up | "Next week: reprice 3 accounts still on last year's prices, about $640 a month." |
| Buttons | "See what it made you" · "Stop this" · "Connect your LLM" · "Repeat last order" |
| Win notification | "Acme Foods came back with a $2,300 order. Called on Nov 4, landed." |

**The voice, by example.** When you write a new string, write it the way the left column does.

| Write | Not |
| --- | --- |
| "Acme is 9 days late. I sent the reminder." | "A potential churn risk has been detected for one of your accounts." |
| "I can't read this file. I need a date on each line." | "Error: invalid file format (missing required column)." |
| "Missed. I called $900; it made $410." | "Unfortunately this one didn't quite reach our projected target." |
| "Northside Grill pays 28 days late. That ties up about $3,100." | "Optimise your accounts receivable with smart insights!" |
| "Nothing to call this week. All accounts on rhythm." | "No data available." |
| "Your QuickBooks connection stopped yesterday." | "Sync failure. Please reconnect your integration." |

Three habits make the difference. Start with the account or the money, not with Hubris. Use the number, not an adjective for it. Stop when the fact is said.

## 10. The owner app

**Amended by the founder, 2026-12-12: three tabs.** Hagen: "I want it to be clutter-free. Not a ton of tabs, 3 max. And just as simple and easy as possible." Of ordering: "That's not what they're paying for. If they want to build that, they can." And of the FDE: "All that matters for the FDE is that they end up connecting their LLM." The owner's own AI (Claude, ChatGPT, Gemini or another) is the only place to ask. The app is three rooms, replacing section 0.8's five (Today, Activity, Scorecard, Bookings, Settings); where sections 10.2 to 10.8 and 15 describe more, this note wins:

1. **Today** (`#home`). What needs the owner: every move waiting for a yes, each with Yes and Not now (the first three in sight, the rest folded), its reason opened in place under "Why": what Hubris saw in their invoices (a late account's usual gap and how late it is), the note in their name, the rule that holds it; then, folded, the moves that go ahead inside the house rules, each with Stop this. Under them one line for the month: the dollars proven so far, counted as the engine's month proof counts them (`lib/owner_month.js`, `golive.month_proof`: calls made in the month, graded landed, and the ordering page's hours), the month counted from the charge at signing (`clients.retainer_started_at`), "of $1,000" from month two, the calendar month and no fee named before a card is on file. Then their own lists due today, what is running low, and at the foot the Record (the line, every call folded under it with its certificate, Download my Record and /verify; no rings) and the tree of their customers (no find-an-account, no booking stones, no ordering root).
2. **Yours** (`#yours`). Every list they built with their own AI (`lib/own.js`, the `own` row), each in their own words with what it shows on their latest files and **Take it out** (`POST /api/owner { own: { do: "drop", name } }`, signed-in only, its words kept in the log); three questions to try next, written from their own top items, each with Copy; and the connection: connected or not, and when it was last used, from the connector's log (time and tool only). With nothing built, one line on how to start.
3. **Settings** (`#wiring`). One line each: their AI (Connect your AI opens the panel and makes the key on that press when none is on, so there is no "Make my key" step; a key is never made on a page load, because it shows once and a new one turns off the one their AI uses; Turn the key off is there), their files and how old, their rules (opened in place), their plan; then this device's alerts.

Gone, in writing: Activity (its feed and three cards), the Scorecard and its rings, Bookings, the ordering card and panel, a pasted order, the postal-address request, the Ask bar, its microphone and find-an-account, "Take this over", the developer setup lines in the AI panel, and the tree as the first screen. Setup no longer promises an ordering page: its way in is "Open Today →". `lib/owner_rooms.test.mjs` holds the three rooms.

A private web app for each client, grown out of what exists: `portal.html` with its magic-link sign-in, `welcome.html`, and the card-saved screen on `/start`. It installs to a phone or laptop home screen, sends push notifications, and keeps the owner signed in. The owner should feel they are looking at their own business, alive, with Hubris holding it up. `scripts/portal.test.mjs` and `scripts/client-surfaces.test.mjs` hold today's portal; move them with it.

**The frame every room shares.** On a desktop, a slim rail 72px wide runs down the left edge. It holds the Range H at the top and one small engraved emblem for each room, with the room's name under it (section 0.8: one name, what the owner gets from it). The room you are in is marked by a short blue rule beside its emblem. A top bar 56px tall holds the business name in Newsreader on the left and the Hubris pulse on the right. On a phone, the rail becomes a bar along the bottom with the same emblems, and the top bar shrinks to 48px. Rooms change with the same half-second glide the tree uses, never a hard cut, so the owner feels they are moving around one place. Every room is laid out on the site's 1120px measure, centred, on bare paper.

**What the owner must never meet.** A table of raw rows, a settings form with twenty fields, a chart with no sentence beside it, a spinner, an error code, or a word from this document's engineering vocabulary such as "module", "find", "run" or "importer". Hubris speaks in the words of section 9.7 and names accounts, dollars and dates.

### 10.1 Setup, on the call

Setup happens right after the owner says yes on the Google Meet, while Hagen shares his screen. Hagen sends the link from his own phone. The budget is about two minutes.

1. **Card and agreement.** The first $1,000 is charged, the card saved and the money-back agreement accepted, on the existing Stripe card page (amended 2026-12-06, section 0.6; it was "The card is saved at $0 and the charge-on-proof agreement accepted").
2. **Welcome.** "Welcome, \[business name\]." The three steps below are shown at once, with progress.
3. **Sales data.** Buttons for direct read-only connections where they exist, or "Upload an export": drag a file or take a photo. A plain note: "We can read, never change."
4. **Bank and tools.** Forward the monthly statement email to the account's own address, or upload a statement. List the tools they pay for. Give the two order-entry numbers: minutes per order (default five) and the hourly cost of whoever takes orders.
5. **House rules,** pre-filled and editable, with one "Looks good" button: no price raise above 5% without asking; the top five accounts get a heads-up before any contact; win-back discounts capped at 10%; at most one message per buyer per week.
6. **Done.** Each connected source appears as a root, and the first-run finds appear within minutes, ranked by dollars.

Rules: nothing to install before starting, no passwords handed over, only read-only connection tokens stored, and every step except one sales data source can be skipped and finished later.

**What setup looks like.** One screen, not a wizard of pages. The welcome line sits at the top in Newsreader. Under it, three numbered panels stand side by side on a desktop and stack on a phone: "01 YOUR SALES", "02 YOUR BANK", "03 YOUR RULES", each tag in the monospace. A panel that is done shows an ink tick and one sentence saying what was received, such as "4,812 invoice lines, June 2025 to November 2026." The panel in progress is on the lifted white sheet; the others sit on the quiet panel colour. Below the three panels, a seedling is already drawn. Each time a panel completes, a root grows from the seedling toward that panel, so the owner watches their tree begin while Hagen is still on the call with them. When the first file lands, the count of lines read runs live beside the seedling. The final button reads "Open my tree".

### 10.2 Home: The Tapestry

Home is a living tree of the business. The feeling to capture is a hand-made family tapestry, where every name is lettered along its branch and the whole thing is old, valuable and alive. Render it as banknote engraving on paper (section 9). The engraving carries the infrastructure, and a blue thread carries the money.

**Layout.** A top bar holds the H mark, the business name and the Hubris pulse. Under it, the big number inside the Hubricon band. The tree fills the screen below, growing upward. The feed from The Calls slides in beside the tree. The Ask Hubris bar is fixed at the bottom. A slim side menu lists the rooms.

**The pulse.** A small blue dot about the size of a fingertip, with a soft ring that breathes outward and fades every few seconds. When Hubris acts, the ring gives one brighter pulse and a short line slides in beside it, such as "Reminded Acme Foods", then it settles.

**The big number.** The money Hubris has proven this month: "$4,820 made and kept for you in November." Smaller text beneath shows the $1,000 fee, the difference, and "checked on your own invoices and statements".

**What the tree shows.**

| Part | Stands for |
| --- | --- |
| Roots | Where data and money come in: the accounting export, the bank, the ordering page, the owner's AI. A new root grows for each new source. |
| Grey roots from outside | Tools the owner still pays for, each labelled with its monthly cost. When Hubricon takes over that job, the root turns to ink and joins the tree, and its cost moves into the big number. |
| Trunk | Hubris. Everything flows through it. |
| Branches | Accounts. Thickness is what the account buys in a year. |
| Leaves | Orders. |
| Blue thread | Money, thicker where more flows. |

Roots and trunk use dense, interlocking engraved lines, like the security pattern on a banknote, so they look solid and engineered. Branches and leaves use finer line work. The tree itself uses only paper, ink, blue and the second neutral.

**Account states, shown by texture.**

| State | Look |
| --- | --- |
| Healthy | Crisp, tight engraved lines |
| Slipping | Lines loosen and part, as if fraying |
| Lost | Soot creeps from the tip, lines darken, the blue thread is gone |
| Won back | A blue thread stitched along the branch, lines re-knitted |

**Lettering.** Account names in the serif, set along each branch and following its curve. Zoomed out, only the largest accounts are named, and others appear as you zoom in. At each branch tip, the account's yearly value in small blue figures. Dates and labels in the monospace.

**Motion.**

| Event | Animation | Duration |
| --- | --- | --- |
| At rest | A faint blue pulse travels from the roots up the trunk | Every 6 s |
| New order | A leaf engraves itself line by line, with a small blue glint | About 1 s |
| Account slips | Lines loosen and part, then stay frayed | 2 s |
| Account lost | Soot creeps from the tip, and the blue thread fades | 3 s |
| Account won back | A blue thread stitches along the branch, and the lines re-knit | 1.5 s |
| Takeover | A grey root inks itself in toward the trunk | 2 s |
| Zoom | A smooth camera glide | About 0.5 s |

**Use.** Pinch or scroll to zoom. Tap a branch to walk into that account. One tap returns to the whole tree. A search bar flies the camera to any account by name. Decoration never covers a number or a name. New capabilities are added as roots or branches of this tree, not as separate apps.

**How it is drawn.** Draw the tree as SVG, generated by a pure function in `lib/` from the stored results, with no charting library. The layout is deterministic: the same data always draws the same tree, an account keeps its place from one visit to the next, and a new account grows at the edge instead of reshuffling the rest. An owner should come to know where Acme sits. Test it by drawing Henderson Supply twice and comparing the output. For screen readers and keyboard use, the same accounts are available as a plain list with each state in words.

**What the tree looks like, exactly.** Follow this part to the letter. Where it is silent, choose what an engraver of banknotes would do, and log it in `DECISIONS.md`.

**The kind of tree.** An old, broad oak, drawn flat and from the front, the way a tree is drawn on a family tapestry or a coat of arms. There is no perspective, no depth, no sky and no landscape. It is ornamental and balanced: left and right carry about the same weight without being mirror images. It must never read as an org chart, a mind map, a radial diagram, a circuit board, clip art, a cartoon or a photograph.

**The canvas.**

| Thing | Desktop (1440 by 900) | Phone (390 by 844) |
| --- | --- | --- |
| Ground line, a single hairline in `--rule-2` | 70% down the tree area | 72% down |
| Crown, above the ground line | A wide dome, about 80% of the width | Taller and narrower, limbs rising more steeply |
| Roots, below the ground line | About a quarter of the tree's height, spreading as wide as half the crown | The same proportions |
| Trunk width at the ground | About 9% of the width | About 14% |
| Trunk width at the first limb | About half its width at the ground | The same |

The tree sits on bare paper inside the site's usual figure frame, with a tag in the monospace: "FIG. 01 · THE TAPESTRY · HENDERSON SUPPLY". The ground behind the tree stays bare paper. The imagery described below sits around the tree and on it, never behind it.

**How it is engraved.** Everything is made of ink lines. There are no filled shapes, no gradients, no shadows and no blur. Shade comes only from how close the lines are and how heavy they are.

- Lines follow the form: along a branch they run its length, and around the trunk they curve as if wrapping it.
- Light comes from the upper left. The lower and right sides of the trunk and every limb carry closer lines; the upper left carries wider ones, with paper showing through.
- Line weights are the three tokens in section 9.2: 1.5px for the outline of trunk and roots, 1px for branches, 0.5px for hatching. Line ends are rounded and taper off; no line ends in a hard square.
- Cross-hatching, lines laid over lines, is used in two places only: the darkest side of the trunk, and soot on a lost branch.
- The trunk and roots carry the guilloché: two families of fine waves that interlock, clipped to the trunk's shape, like the security pattern on a banknote. Generate it once and cache it. A band of plain paper about a sixth of the trunk's width runs up the centre for the blue thread.

**How the crown is built.** This decides where every account sits, so it is fixed.

- Limbs leave the trunk alternately left and right, the lowest first. Each limb sweeps outward and then up in one long curve, and ends in a small inward curl, like the scroll at the end of a banner. No limb or branch ever crosses another, and at default zoom neighbouring branches stay at least 12px apart.
- Each account is one branch on a limb. Accounts are placed in the order they first ordered: the oldest accounts sit on the lowest limbs, nearest the trunk, and the newest at the top and the tips. The tree grows upward, as Hagen asked.
- A limb carries up to 8 account branches. A tree has up to 9 limbs. Past 72 accounts, limbs fork into boughs of 8 instead of adding a tenth limb, the oldest limb forking first.
- An account's limb and position are stored the first time it is seen and never recomputed. A lost account keeps its place.
- Branch thickness comes in five steps by what the account buys in a year. Branch length comes in three steps by how many orders it placed in the last twelve months.
- A small client still looks like a tree: with under 20 accounts the trunk is drawn a third thinner and the limbs shorter, so the crown is full instead of bare.

**Leaves.** One leaf per order in the last twelve months, set along the branch in date order, alternating sides. A leaf is a simple pointed oval about 10px long at full zoom, with a centre line and three or four hatch lines, in ink. It comes in three sizes by order value. At the far level leaves are not drawn one by one; a branch with orders shows a light fringe of short strokes instead.

**The blue thread.** One continuous blue line, the only colour on the tree. It starts in the roots that bring money in, runs up the plain band in the centre of the trunk, and turns into every branch that ordered in the last 30 days. It comes in three widths, 1px, 2px and 3px, by dollars. Seen from a step back, blue should be about a tenth of what is drawn, never more.

**Roots.** Each connected source is one root, curving down and outward from the base of the trunk and splitting once or twice, engraved like the trunk. Its label sits at its tip in the monospace: "INVOICE EXPORT", "BANK STATEMENT", "ORDERING PAGE", "YOUR LLM". A tool the owner still pays for is a grey root in `--ink-4`: it comes in from the edge of the frame, is drawn with broken lines and no guilloché, and stops short of the trunk with a clear gap. Its label reads like "FRESHO · $499/MO".

**Name banners.** Every account name sits on a small strip of paper laid along its branch, like the name scrolls on a family tapestry: paper colour, a hairline edge, its two ends cut to a shallow notch. The name is in Newsreader and follows the branch's curve, never steeper than 35 degrees, so it stays readable. The yearly value sits at the branch tip in the blue, in tabular figures. Names are 15px at default zoom on desktop and never under 13px on a phone. At the far level only the eight largest accounts carry a banner.

**The four account states, drawn precisely.**

| State | Lines | Tip | Leaves | Blue | Banner |
| --- | --- | --- | --- | --- | --- |
| Healthy | Tight and even, about 2px apart | A neat inward curl | One per order, evenly spaced | Present if it ordered in 30 days | Ink |
| Slipping | Spread to about 4px apart toward the tip, with short gaps, as if fraying | The curl opens and droops | Each missed order is a dotted leaf outline where the leaf should be | Thinner, and stops where the fraying starts | Ink |
| Lost | Cross-hatched dark from the tip inward over the outer 60% | Blunt, no curl | None | None | `--ink-3` |
| Won back | Tight again | Curl restored | New leaves from the return date | A blue running stitch, short dashes, along the part that was frayed | Ink |

A paused or dormant client's whole tree is drawn in `--ink-4` with no blue.

**The imagery.** A tapestry is more than a tree. It has a border, a title, emblems and small pictures worked into it, and this one does too. Two rules govern all of it. Every picture on the tree stands for something true in the client's data. And the frame around the tree is the same for every client, so it becomes recognisable as Hubricon's. All of it is engraved in ink like the tree; blue appears only where the picture is money.

| Picture | Where | What it stands for |
| --- | --- | --- |
| The woven border | Around the whole tapestry, about 28px wide on desktop and 12px on a phone | Fixed ornament: a running vine of oak leaves and acorns between two hairlines. It is a different pattern from the Hubricon band, which stays reserved for the big number, the Record and invoices. |
| Corner medallions | The border's four corners | Fixed ornament: one round guilloché rosette in each corner, the same four on every tree. |
| The title scroll | Top centre, overlapping the border | A long banner with curled ends carrying the business name in Newsreader capitals, and under it in the monospace the span of its records, such as "RECORDS FROM JUNE 2025". |
| The crest | On the trunk, at about a third of its height | A small shield carrying the client's initials. It is their tree, so it carries their mark. The Hubris pulse sits just above it. |
| Account medallions | Where an account's branch leaves its limb | A round medallion, like the portraits on a family tapestry: the account's initials in Newsreader inside a fine ring whose pattern is generated from that account, so each is its own. The 12 largest accounts get one at the middle level, and every account gets one up close. A lost account's medallion is hatched over. |
| Acorns | Hanging under a branch | One acorn for each sealed call about that account. A landed call is a full acorn with a blue thread around its cap. A missed call is an empty cap, in ink, and it stays. Up close, the call's rosette is engraved on the cap. |
| Buds | At the tip side of a branch | A cross-sell Hubris has spotted: a closed bud that opens into a leaf when the account buys it (section 10.4). |
| Takeover plaques | On a root that used to be grey | A small engraved plate where the root joins the trunk, reading like "FRESHO · TAKEN OVER NOV 2026 · $499/MO KEPT", with the dollars in blue. |
| The ground | Along the ground line | A narrow strip of engraved earth: short hatch strokes and a few tufts of grass, heavier under the trunk and fading toward the edges. |
| The path | Crossing the ground toward the trunk from the lower left | The Audience (section 10.6): a line of flat stepping stones, one per upcoming booking, the nearest stone the soonest. With no bookings there is no path. |
| The motto ribbon | Bottom centre, overlapping the border | Fixed ornament: a ribbon reading "BOLD ENOUGH TO SAY IT FIRST" in the monospace. |

**Keeping the imagery in hand.**

- No picture ever covers a name or a number, and none sits behind text.
- At the far level and on a phone, show only the border in its thin form, the title scroll, the crest and the ground. Medallions, acorns, buds and plaques arrive at the middle level and reach full detail up close.
- Add no picture that is not in this table. No birds, animals, suns, clouds, faces or people. If something new seems needed, log it in `DECISIONS.md` and leave it out.
- Draw each fixed ornament once, as its own reusable piece in `assets/`, so the border, corners and ribbon are identical everywhere, including the sample tree on the home page and each small tree in the Forest.

**Keeping it fast.** Draw only what is on screen at the current level of detail. Keep the far level under about 1,500 drawn paths and any one view under about 8,000. The tree must pan and zoom smoothly on a mid-range phone.

**The still frame's checklist.** Before saving the screenshots for Hagen, check each one against this list and fix what fails.

1. Squint at it: it reads as one old tree, not a diagram.
2. Turn the blue off: everything left is ink, grey and paper. Turn it on: the eye goes to the money first.
3. Acme Foods is visibly frayed with at least one dotted leaf, Joe's Diner is crisp, one account is sooted, and one carries the blue stitch. A stranger can point to each without being told.
4. Four roots are labelled, and the grey Fresho root stops short of the trunk with its $499.
5. Every name and number can be read without zooming, and none touches a line.
6. No two branches cross.
7. Drawing it twice gives the same picture.

One more check for the still frame: the border, the title scroll, the crest, at least twelve account medallions, a full acorn, an empty cap, a bud, a takeover plaque and the path are all present at the close level, and each one can be traced to a row in Henderson's made-up data.

**Build it in two steps.** First build one still frame of Henderson Supply showing every state and one grey takeover root, at all three levels of detail, and save the screenshots for Hagen (section 3). Taste cannot be fully specified in words, so his look at the still frame comes before any animation. The motion is the final task.

**The moves wait on Home (added 2026-12-07).** Under the sentence, the first three moves that wait for a yes, each with Yes and No exactly as in The Calls, and a link to the rest. A grader found the stale prices, the late payers and the quiet accounts sat behind a button on the first open (`lib/owner_page.js` waitingMoves). Each move says what its range is ("Hubris expects $1,695 to $3,390 from it in the next 30 days.", since 2026-12-09: the note under it speaks in the owner's name, so the range says whose it is) and shows, before the yes, the note it sends, word for word as Hubris sends it, in the owner's name (`lib/notes.js` messageFor). When the sentence counts waiting moves, those moves are its action and no button leaves Home for them; when only an account is late, the action is "Open Acme Foods"; otherwise it is the week's file. While the ordering page is off, its card comes first; once it is on, the moves do. On that first open (2026-12-09, by best judgment on Hagen's "make it as easy as possible for them to tailor hubris to their needs"), the sentence is "First, turn on your ordering page below.", the card's headline is the outcome ("Your customers order in two taps, not a phone call.") with "Nothing goes to anyone until you send a link." under its button, the moves under the card are headed "THEN, WAITING FOR YOUR YES" and each is numbered ("1 of 5"), and the tree below has its heading, "Your customers".

### 10.3 The Calls

What Hubris did and what it plans.

- **The feed.** A running list in Hubris's voice, newest first. Each line says what it noticed, what it did and the dollars that followed, with the call's rosette and a badge: attack, defense or order. Orders from the buyer ordering page appear here too.
- **Three cards: Attack, Defense, Infrastructure.** Each card leads with the story of what Hubris did. The number sits behind a clear "See what it made you" button. Opening a card shows the full story: which accounts, what was sent, who replied, what they ordered, and how each dollar is known. The Infrastructure card also shows which tools have been taken over, the hours saved, and whether every connection is healthy. Record whether owners tap straight through to the number, so Hagen can decide later whether to show it up front.
- **Coming up.** What Hubris plans next. It goes ahead by default inside the house rules, and every item has a "Stop this" button. A move outside the rules waits here for a yes.
- **Ask Hubris.** The owner types or speaks a question in plain English, such as "Why did Acme order less this month?", and gets an answer from their own data. It knows the owner's items from their invoice lines (added 2026-12-07, `docs/build/FDE.md`): "Who stopped buying fryer oil?", "Who is buying less chicken breast?" and "Who buys gloves?" are answered about that item, with the rule beside the answer (`ITEM_STOPPED`, `ITEM_LESS` in `lib/rules.js`), and never with the list of late accounts. When a word fits two items, it asks which.

**What The Calls looks like.** Two columns on a desktop, one on a phone.

- **The left column, about two thirds of the width, is the feed.** Each entry is one row on bare paper, separated by a hairline, not a card. On the left of the row sits the call's rosette at 40px. Beside it, Hubris's sentence in the slightly heavier body weight, with the dollars in the blue. Under the sentence, in the monospace: the badge ("ATTACK", "DEFENSE", "ORDER"), the date, and the call's state from section 7. Tapping a row opens it in place to show the evidence: the lines of the file it rests on, the range it called, and, once graded, what it made and how that is known. Days are grouped under a small date tag. The feed never shows more than 30 rows before a "Earlier" link.
- **The right column holds the three cards, stacked,** each on the lifted white sheet: "ATTACK", "DEFENSE", "INFRASTRUCTURE". A card shows a two or three sentence story in Hubris's voice, for example "I chased four accounts that had gone quiet. Two have ordered again. One has not answered." Under the story is the button "See what it made you". Pressing it turns the card over to show the proven dollars for the month as a range-free figure, because proven money is counted, not estimated, with each account's share listed beneath.
- **"Coming up" sits under the cards.** Each planned move is one line with its expected range and a "Stop this" button in ink outline. A move that needs a yes shows "Yes" as a solid ink button and "No" as an outline.
- **The Ask Hubris bar** is fixed to the bottom of every room, 56px tall, with a single field that reads "Ask Hubris about your business" and a microphone. Answers open as a panel above the bar, and every figure in an answer names the file and lines it came from.

When there is nothing to show yet, the feed reads "Nothing called yet. Your first call follows your first file." and the cards say what each will hold.

### 10.4 The Accounts

This is the tree zoomed in, not a separate list. Tap a branch, the camera glides in, and the branch becomes the account's page.

- **Leaves along the branch are orders,** spaced over time, so the rhythm is visible. Even spacing is healthy. Where a leaf should be and is not, the branch frays, and Hubris marks the order it expected.
- **Buds are cross-sells:** a product similar accounts order and this one does not. A bud opens into a leaf when they buy it.
- **Hubris's notes are pinned along the branch** at the moment they happened: what it noticed, what it did, each sealed call with its rosette.
- **A small panel beneath holds the facts:** contact, margin after freight, their price against current cost, how fast they pay, their ordering link, and the share button (section 8).

**What an account's page looks like.** The branch now runs left to right across the upper half of the screen, drawn at the close level of detail, with time running along it: the oldest order at the trunk end on the left, today at the tip on the right. A faint ruler in the monospace under the branch marks the months. Each leaf sits at its order's date. Hovering or tapping a leaf shows that order's date, total and items. A dotted leaf outline marks each order Hubris expected and did not see, with the date it was expected. Acorns hang under the branch at the dates their calls were sealed.

Under the branch, the lower half is three plain columns on bare paper.

- **"WHAT I SEE"**: two or three sentences from Hubris about this account. "Acme orders every 9 days. It is 9 days late, and its last three orders shrank from $1,900 to $1,300."
- **"THE FACTS"**: yearly value in the blue, usual gap between orders, usual order size, margin after freight, days to pay against terms, and the date its prices last changed. Each is a label in the monospace over a figure in Newsreader.
- **"WHAT YOU CAN DO"**: the share button, "Send to Acme Foods", with the prepared message shown in full above it so the owner reads it before sending; the account's ordering link with a copy button; and any call that is coming up for this account, with its "Stop this".

A back arrow at the top left, and the Escape key, glide the camera back out to the whole tree.

### 10.5 The Verdict

The sealed Record, drawn as a cross-section of the trunk.

- Each month is a ring, with the newest outside.
- Each sealed call is its rosette on that month's ring: blue-threaded if it landed, ink if it missed. Misses stay.
- Tapping a rosette shows the call, what it said it would earn, what it earned, and how that is known.
- Export and verify live here. The owner downloads the Record, with its checker, whenever they like.

**What The Verdict looks like.** It should feel like opening a ledger kept by someone who cannot lie.

- **At the top, inside the Hubricon band,** one line in Newsreader: "31 calls. 24 landed. 7 missed. $18,400 proven since June 2025." The dollars are in the blue.
- **On the left, the cross-section of the trunk:** concentric rings drawn as engraved lines, one ring per month, the newest outermost, each ring tagged with its month in the monospace at the twelve o'clock position. Rosettes sit on their month's ring, spaced evenly around it. A ring for a month with no calls is drawn thinner and left bare.
- **On the right, the same calls as a plain list,** newest first, for anyone who prefers to read. Each row: the rosette, the call in one sentence, what it called as a range, what it made, the grade in words, and "Landed" or "Missed". Tapping a rosette on the rings scrolls the list to its row, and tapping a row lights its rosette.
- **Opening a call** shows the certificate: the rosette large, the call's words, the time it was sealed, its fingerprint in the monospace, the lines of the file it was graded on, and one sentence on how the dollars are known. A missed call's certificate is exactly as complete as a landed one.
- **At the foot:** "Download my Record" and "Check it yourself", which opens `/verify`. One line beside them: "This file is yours. It carries its own checker."

### 10.6 The Audience

Bookings, in place of a tool like Calendly. The owner picks their booking types at setup to suit what they distribute: deliveries, pickups, sales visits, tastings, equipment demos. It is drawn as a path leading up to the tree, with each upcoming booking a stepping stone showing its date and type. Buyers book from the same link they order from.

**What The Audience looks like.** The path from the tree, drawn large: a line of flat engraved stepping stones winding from the lower left toward the foot of the trunk at the right. The nearest stone is the soonest booking and is drawn largest. Each stone carries the day and time in Newsreader, and under it in the monospace the type and the account: "DELIVERY · JOE'S DINER". Today's stones sit on a slightly darker strip of ground with the tag "TODAY". Tapping a stone opens the booking: who, what, when, any note the buyer left, and buttons to move or cancel it. Beside the path, a plain list shows the same bookings by day for the next two weeks. A button, "Add a booking", opens a short form: account, type, day, time. With no bookings, the path is not drawn, and the room says "Nothing booked. Buyers book from their ordering link."

### 10.7 The Wiring

Settings, reached by scrolling down past the roots. Each root is a connection shown with its health: live, stale or broken. The house rules are edited here. "Connect your LLM" is here (section 15). So are pause, cancel and card update (section 5).

**What The Wiring looks like.** The view is below ground. The ground line runs across the top of the screen with the base of the trunk just showing above it, and the roots spread downward through engraved earth.

- **Each root ends in a small plate:** the source's name in the monospace, its state in one plain sentence, and when it last brought anything in. "INVOICE EXPORT. Live. Last file yesterday, 4,812 lines." A stale root's lines are drawn thin and broken. A broken root is drawn snapped, with one button, "Fix this".
- **A grey root carries its tool's name and monthly cost** and one button, "Take this over", which explains in two sentences what Hubricon would replace and what the owner would cancel. Since 2026-12-09 (by best judgment on Hagen's "make it as easy as possible for them to tailor hubris to their needs", his to reverse) the button names what it saves ("Save $499 a month") and sits in Settings' NEEDS YOU, with a stale or broken file and a missing postal address; the plates under the roots say status only.
- **"Add a source"** is a faint dotted root with a plus at its tip.
- **Under the roots, three plain panels on the lifted white sheet:**
  - "YOUR RULES": the four house rules, each a sentence with its number editable in place, saved the moment it changes. "Never raise a price more than 5% without asking me."
  - "YOUR LLM": the "Connect your LLM" button with its small line (section 15), and a list of what their AI has done lately.
  - "YOUR PLAN": the fee, the next charge date, the card's last four digits, and three plain links: "Update card", "Pause for a month", "Cancel". Cancel takes two clicks and asks the one exit question.

### Done means

- An owner finishes setup in about two minutes on a call, and the first-run finds are on their tree within minutes of the first file.
- At default zoom, every number and name on the tree can be read at a glance, on a mid-range phone and on a laptop.
- Every state in section 9.5 is reachable and looks as described.
- Every animation corresponds to a real event in the data, and the reduced-motion version works.
- A win reaches the owner as a push notification carrying its rosette.

### 10.8 Type an order for me (added 2026-12-07)

Hagen, 7 December 2026: "Keep working on client side wow factor for instant sucess. The moment onboarding happens I want to to be what they want. Look into what they're missing from the current softwares the companies are likly using on the list and build out what they need". The research behind it is in `docs/history/DECISIONS.md` (2026-12-07). Its first finding: orders still arrive by text, voicemail, email and photo, and someone types every line in again. Ordering portals don't end that, because many buyers keep texting.

1. **The box.** On Home, under the greeting, and on the setup screen as "TRY IT NOW: Got an order in a text? Paste it here." The owner pastes a text, an email or what a voicemail said. Under the empty box sits a finished example, there before the first tap (a grader's finding, 2026-12-07): a message their own biggest account might send, in their own items, already typed up at that account's prices with the reply, labelled "AN EXAMPLE, MADE FROM YOUR OWN ITEMS". It has no button that places an order, and it steps aside once they paste a real one (`lib/owner_text_order.js` exampleDraft).
2. **The draft.** Hubris reads the message against the owner's own invoice lines (`lib/text_order.js`). It finds the account the message names, or asks which. Each line is priced at that account's own last price; an item it never ordered gets the last price anyone paid, and the draft says so. It never guesses silently:
   - a word that fits two items is asked ("chicken": which one?);
   - a word that fits no item is shown as not in the order;
   - a line with no number takes the account's usual count and says so;
   - "same as last time" is the last order.
3. **The reply.** The confirmation in plain words, the delivery day and the owner's sign-off, to copy and send from their own phone. The software sends no texts. The reply never says an order is complete when it isn't (a grader's finding, 2026-12-07). It asks each "which one?" for the owner ("Which chicken did you mean: chicken breast or chicken thighs?"), and for what it couldn't place it says "Paper towels: I'll check on that and come back to you." Nothing goes in today's orders while a "which one?" is open: the owner picks one, or taps Neither and it joins what to check on. An item the account never ordered is priced at the last price anyone paid, by one rule (`lib/ordering.js` lastPaid) shared with the buyer page's suggestion, so one customer never sees two prices for one item.
4. **Placed.** "Add to today's orders" places it like an order from the ordering page (`lib/order_place.js`): priced again from the file, never from the browser, then into the day's orders, their export and the account's branch.
5. **On the setup call.** Reading a pasted order is allowed in the setup sitting. Placing one waits for the owner's own sign-in, like everything else that lasts.

## 11. The buyer ordering page

This page is what makes Hubricon infrastructure. Once a distributor's customers order through it, the business does not run the same without Hubricon. It also takes over what ordering apps charge $200 to $1,050 a month for, and every order placed here is one nobody types in.

**Who uses it.** A buyer at the client's customer, for example a restaurant manager. Assume they are on a phone, in a hurry, at 6 a.m., and have never heard of Hubricon. The bar is that ordering here is faster than texting the rep.

**Look.** Hubricon's look, with the distributor's name set large at the top so the buyer knows at once who they are ordering from. The seal mark sits small at the foot.

**The flow.**

1. **Open from a link.** The distributor sends it from their own phone with the share button. It opens in the phone's browser with no app, no login and no account to create. Each buyer has their own secret link, which the distributor can revoke.
2. **Header.** "\[Distributor name\]" large, and under it "Order for \[buyer's business\]".
3. **One big button: "Repeat last order".** Under it, the items, the total and the delivery day.
4. **Usual items,** each with large plus and minus buttons. Prices are that account's own prices.
5. **At most one suggestion,** the cross-sell from Hubris: "Places like yours also order fryer oil." One tap adds it.
6. **Confirm.** A done screen: "Arriving Thursday." with the order summary and an order number.

A normal reorder takes two taps: Repeat last order, then Confirm. There is no card entry, because payment stays on the buyer's usual invoice terms with the distributor.

**What the buyer sees, on a phone 390px wide.** One column, top to bottom, and the whole reorder fits on the first screen without scrolling.

1. **The header, about 96px tall.** The distributor's name in Newsreader at the display size, centred. Under it, in the monospace: "ORDER FOR JOE'S DINER".
2. **The repeat panel,** on the lifted white sheet with the site's corner radius. A tag in the monospace, "YOUR LAST ORDER · MON 23 NOV". Then up to five lines, each an item and its quantity: "Chicken thighs, 40 lb · 2 cases". If there are more, a line reads "and 6 more", which opens the full list. Then the total in Newsreader, and under it "Arrives Thursday 3 December".
3. **The button,** full width, 56px tall, solid ink with paper-coloured words: "Repeat last order". It sits within reach of a thumb, in the lower half of the screen.
4. **Below the fold, "YOUR USUALS":** every item this account has ordered in the last six months, most frequent first. Each row is 64px tall: the item and pack size on the left, the account's price under it in the smaller size, and on the right a minus button, the quantity, and a plus button, each at least 44px square.
5. **The suggestion,** if there is one, sits between the repeat panel and the usuals as a single line on the quiet panel colour: "Places like yours also order fryer oil. $38 a case." with one small "Add" button. Never more than one, and never a picture.
6. **A bar fixed to the bottom** once anything is changed: the number of items, the running total, and "Review order".
7. **The review screen:** the lines, the total, the delivery day, an optional note field ("Leave at the back door"), and one button, "Confirm order".
8. **The done screen:** a large ink tick, "Order placed.", "Arrives Thursday 3 December.", the order number in the monospace, and the distributor's phone number for changes. At the foot, the seal mark, small.

There is no menu, no account area, no search until the list passes 30 items, no photographs, and nothing that asks the buyer to sign up for anything.

**Orders must not go wrong.** A restaurant that runs out of stock because of this page would end the client relationship, so the page prevents the usual mistakes.

1. **Unusual quantity.** Far above the account's normal amount, it asks: "You usually order 4 cases. Did you mean 40?"
2. **Double orders.** The same order twice within an hour asks before sending the second.
3. **Out of stock.** The distributor marks an item unavailable with one tap, and it stops showing.
4. **Prices.** Always from the account's own price list. Hubris flags any that look stale.
5. **Cut-off.** After the delivery cut-off, the next delivery day is shown before confirming.
6. **No lost orders.** Every order is written to the Foundation and a copy is emailed to the distributor.
7. **Failure fallback.** If anything fails, the buyer never sees an error. They see "Call \[distributor\] to place this order" with the phone number, so no delivery depends on Hubricon being perfect. Each use of the fallback is reported to the Forest.

**Where the order goes.** Into the Foundation at once. Hubris sees it, it grows as a leaf on the tree, it appears as an order line in the feed, and it syncs to the distributor's accounting system where a connection exists. Otherwise it is exported in a file their system can import.

**What the page needs before it is switched on.** Build the catalog and each account's prices from the invoice lines: the products that account has bought and the last price it paid. The owner turns ordering on from The Wiring in one screen, where they confirm delivery days, the cut-off time and any items to hide. Until they do, no link is created. Sign each buyer's link with `lib/token.js` and rate-limit the page with `lib/ratelimit.js`, both of which exist. A link shows only that one account's items and prices, and never another buyer's.

**Ready on the first open (added 2026-12-07).** The owner doesn't have to find the page to want it. Home shows it before it is on: the page their biggest account (the most orders in six months) would open, built from their own invoices and drawn exactly as that buyer would see it, with that account's last order, usuals, prices and next delivery day. The switch sits beside it, the settings it would keep in one line ("Delivering Mon to Fri, orders in by 2:00 PM for the next delivery day") with Change to open the same fields as The Wiring. It reads "Nothing goes to anyone until you send a link." Once the page is on, the card lists the five accounts that order most, each with its "Send their link" button (the phone's share sheet, or the link copied). Once three of those links are out, the card steps aside and The Wiring holds the rest. A buyer who still texts an order gets their link back: when "Type an order for me" (10.8) reads a message from an account whose link is already out, the reply ends with "Next time you can order here in two taps:" and that link. It is never a link the owner hasn't sent, and never one that was revoked (`lib/owner_ordering.js` pagePreview and topAccounts, `lib/owner_page.js` readyCard, `lib/owner_text_order.js` liveLink).

**Built in two parts.** Part one: the per-account catalog and prices, the link, the flow above, the safeguards and the accounting sync. Part two: standing orders, and invoices and notifications to both sides.

### Done means

- A first-time buyer completes a repeat order in two taps with no instructions.
- The page loads in under two seconds on a phone connection and works on a mid-range phone, with large tap targets and nothing that needs zooming.
- Every price shown is that account's own.
- Each safeguard has a test that triggers it.
- With the database switched off in a test, the buyer sees the phone-number fallback and not an error.
- The order reaches the Foundation, the tree, the feed and the distributor's email within seconds.

## 12. The Forest: Hagen's founder app

Hagen's biggest frustration so far has been running the business from a terminal and raw database tables. The Forest is his window into everything, and it has to open like any app on his phone.

Today Hagen gets one daily digest email from the operator and runs everything else from the command line: `npm run new-client`, `npm run mcp-proposals`, `hubricon call`, `hubricon economics`. The Forest puts those jobs behind buttons and reads the same tables. Keep the commands working.

**How he reaches it.** A private, hosted web app at its own address, for example forest.hubricon.com. It is never a local file or a script. He signs in once with two-factor authentication, and founder-only access is enforced in the database. It installs to his phone and laptop home screens, updates live without refreshing, and opens straight to the view below.

**The idea.** Each client is a tree, and Hagen sees the forest, in the same engraved style. A healthy client's tree stands crisp. A client whose results are slipping visibly frays.

**The page, top to bottom.**

1. **The north star,** the largest thing on the page: total dollars Hubris has proven across all clients this month, beside what has been billed.
2. **The daily three.** Cash in the bank. The pipeline, drawn as seedlings growing into trees: booked, demoed, signed (the first $1,000 paid, section 0.6), first $1,000 proven, paying. Clients whose results are slipping, by name.
3. **Three columns.** Attack: accounts saved, accounts won back, cross-sell revenue. Defense: leaks found, leaks fixed, dollars kept. Infrastructure: each client's connections and their health, tools taken over, orders placed through the ordering page, and what clients' own AI is doing through the MCP.
4. **Calling.** Today's dials, pickups, conversations and Meets booked, and the list engine's buffer in days, with a warning under five. The caller dashboard opens from here.
5. **Alerts.** Broken connections, stale data, failed runs, uses of the ordering fallback, slipping clients.

**What the Forest looks like.** On a desktop it is one screen with little scrolling.

- **Across the top, inside the Hubricon band,** the north star in Newsreader at the largest display size: "$41,200 proven for clients in December", with "$23,000 billed" beside it at half the size in the body ink.
- **Under it, a row of three plain figures,** each a monospace label over a Newsreader number: "CASH", "PIPELINE", "SLIPPING". The pipeline is drawn as a row of five small engravings growing left to right, from a seed to a full tree, with the count of prospects or clients at each stage under it: booked, demoed, card saved, first $1,000 proven, paying. Slipping lists up to three client names; more than three shows a count.
- **The middle of the page is the forest itself:** every client as a small tree, about 120px tall, drawn at the far level of detail, set in rows on a shared ground line, each with the client's name on a small banner beneath it and its proven dollars this month in the blue. Trees are ordered by the date the client joined, oldest at the left. A client whose results are slipping is drawn frayed. A paused client is drawn in the second neutral. A client that has not yet reached $1,000 is drawn as a sapling. Past about 60 clients, the forest scrolls sideways and gains a search field.
- **Down the right side, a column 320px wide:** "ALERTS" at the top, each one a plain sentence with the client's name and one button that goes to the fix; then "TODAY'S CALLS" with dials, pickups, conversations and Meets booked, the list buffer in days, and a button "Start calling"; then the last ten lines of the activity log.
- **A rail down the left,** the same as the owner's, with four emblems: the Forest, Money, Learning and the Caller.

On a phone, the north star and the three figures come first, then alerts, then the forest as a single scrolling row. Tapping a tree anywhere opens that client's own tree, read-only, with a strip across the top that says "Viewing as Henderson Supply" and a way back.

**Deeper views.**

- **View as client.** Tap any tree to see that client's screens exactly as they do, read-only.
- **Activity log.** Every Hubris action, every order, and every agent or MCP action across all clients, newest first and searchable.
- **Money.** Monthly recurring revenue, proven against billed, pauses and cancellations with their exit answers, failed payments, and cost per client.
- **Learning.** Discovery answers from demos, objections logged on calls, and where buyers get stuck on the ordering page.

**Push notifications to Hagen:** a Meet booked, a client paying the first $1,000 at signing (section 0.6), a client's first $1,000 proven, a broken connection, the ordering fallback used, and a client pausing or cancelling.

### Done means

- Hagen can tell within five seconds of opening it whether the business is healthy today.
- Every client and every alert is one tap away.
- It is reachable at its own address, installed on a phone, with live updates and working push notifications in test mode.
- A non-founder account cannot load any of it.

## 13. Calling: list engine, caller dashboard and script

Cold calling is Hagen's full-time job until he has about 100 clients. He calls 300 new businesses every day, plus the previous day's callbacks. If the list runs dry, his day stops, so the list engine matters as much as the script.

### 13.1 The list engine

The repo already has a sourcing pipeline for Shopify stores: `hubricon source`, the code in `engine/src/hubricon_engine/sourcing/`, the `sourcing_prospects` table and the Google Sheet. Reuse its stages (discover, qualify, contact, promote) and its rules: published contact details only, nothing sent by the pipeline. Replace only where the businesses come from and how they qualify.

**Who qualifies.**

- **Type:** wholesale distributors and makers selling to businesses. The US merchant wholesaler industry codes begin 423 and 424.
- **Where:** one state at a time, starting in Texas, one metro at a time.
- **Size:** roughly 5 to 100 employees, as a stand-in for 50 or more accounts. Treat this as a starting guess and make it easy to tune.
- **Website signals:** "wholesale", "foodservice", "we deliver", "open an account". A link to an ordering portal is a plus, because that is a takeover target.
- **Exclude:** national giants such as Sysco, retail-only shops, franchise locations, and anyone over about 200 employees.

**Each lead carries:** owner name, the most direct phone number available, city, what they sell and to whom, an employee estimate, website, the ordering app if visible, one line on why it qualified, and its biggest local competitor (same category, same metro) with one true fact about that competitor, such as "takes orders online".

**Never run dry.**

1. Build a buffer of about 3,000 qualified leads before calling starts.
2. Refill every night: pull new businesses, check each website against the criteria, remove duplicates, find the competitor, and add at least 300.
3. Stack free sources so no single one can choke supply: the Google Places API within its free allowance, trade association directories, chamber of commerce listings and state business filings. Use official APIs and public directories within their terms. Do not scrape Google Maps pages.
4. Warn in the caller dashboard and the Forest when the buffer falls below five days.
5. Add referrals from calls straight to the list.

**Answer rate.** Hagen wants 30 to 40% of dials answered. No source lists that, so aim for it with proxies: prefer the owner's direct or mobile line, prefer owner-run businesses, track pickups per lead, and drop numbers that never answer after several attempts.

### 13.2 The caller dashboard

A page inside the Forest, behind the founder's sign-in, so it is never a public page. Start from Hagen's call sheet if you find it on a branch (section 0.4); it has five outcome buttons and a few lines to say. Otherwise build it new. Hagen reads from it mid-call, so it is calm, in large type, and fits one screen with no scrolling.

- **The day.** Yesterday's callbacks first, then 300 new leads, in timed blocks (default 50 minutes on, 10 off) with the timer on screen.
- **Left: the lead card.** Owner name, business, city, what they sell and to whom, ordering app, the competitor and its fact, past attempts and notes. The phone number is large, with one-click call.
- **Centre: the script,** one step at a time with the current step highlighted. The space bar or arrow keys advance it. The voicemail and the callback line appear filled in with this lead's names.
- **Right: objections.** One button per objection, the clarify-first line on top, a keyboard shortcut each, and a quick search. Pressing one fills the panel with the answer in large text. A "New objection" button logs anything not on the list, so Hagen can rewrite the script from real calls each week.
- **Bottom: outcomes.** No answer, voicemail left, wrong number, not interested, callback at a chosen time, do not call, Meet booked. Choosing one saves it and loads the next lead at once.
- **A consent tick,** "OK to text", set when the lead says yes to "Can I text you the link?" (section 8).
- **Meet booked does the rest.** It picks the time, same day by default, creates the Google Meet invite, prepares the file-link message for Hagen to send, fills the demo with the prospect's company name and city, and moves them into the pipeline.
- **On a no,** a referral prompt: "Who else in the business should I talk to?" Any name goes into the list.
- **Tracking.** Pickups per lead. Dials, pickups, conversations and Meets booked for each block and day. Which script steps calls end on, and which objections come up most.

**Three practical rules.**

- **Do not call.** That outcome writes the number to the suppression list at once. The list engine never returns a suppressed number, and the dashboard refuses to load one. Leads are offered only during business hours in their own time zone.
- **Dialing.** Hagen calls from his iPhone. The number is a `tel:` link, which dials through his phone when the computer is paired with it. He runs the dashboard on his desktop computer and sometimes his laptop, so build it for those screens first, with keyboard shortcuts for the outcomes. Beside the number, show a small QR code that opens the phone's dialer when scanned, so he never types a number by hand.
- **The Meet invite.** Creating a Google Meet needs access to his calendar. Until that is granted, fall back to a fixed Meet link stored in the Forest's settings and an emailed calendar file.

**What the caller dashboard looks like, on a desktop.** Three columns under a thin top strip, filling the window, with nothing that scrolls while a call is live.

- **The top strip, 48px:** the block timer counting down, today's count as "112 of 300", pickups, conversations, Meets booked, and the buffer in days.
- **The left column, a quarter of the width, is the lead.** The owner's first name in Newsreader at the display size, because it is the first word Hagen says. Under it the business, the city, and one line on what they sell and to whom. Then the phone number in the monospace at 28px with a "Call" button and the QR code. Then, each as a monospace label over a line of body text: ordering app, competitor and its one fact, why this lead qualified, and past attempts with their dates and outcomes. A notes field takes one line.
- **The centre column, half the width, is the script.** The current step fills it: the step's name as a monospace tag, then the words to say in Newsreader at about 28px, with the lead's name, city and competitor already filled in. Words Hagen says are in ink. Stage directions such as "Pause." or "Then stop talking." are in the caption ink and italic. The step before sits above in small caption ink, and the step after sits below, so he can see where he is going. Nine small dots across the bottom show progress.
- **The right column, a quarter of the width, is the objections,** as a list of buttons, each showing the objection's first words and its shortcut key. Pressing one replaces the centre column with the clarify-first line at the top and the answer below in the same large type, and a "Back to script" button returns to the step he was on.
- **Across the bottom, the outcomes,** as six wide buttons with shortcut keys 1 to 6, plus "Do not call" set apart at the right.

Nothing here is decorative. There is no tree, no engraving and no blue except on a dollar figure. It is a tool for reading aloud under pressure.

### 13.3 The script

Show these words exactly. They draw on Jeremy Miner (calm, problem-first questions), Jordan Belfort (certainty, looping back to the close), Dale Carnegie (their name, genuine interest, their idea), Robert Greene (say less, let them come to you) and Alex Hormozi (the offer, the voicemail). The one belief to plant: their business isn't a template, and the software they get sold makes them bend to one.

**Rewritten on the founder's ask, 2026-12-12, twice** (his words are in `docs/history/DECISIONS.md`): a lever that puts him on a pedestal, built on being a 20-year-old founder borrowing Palantir's forward-deployed engineer, an opener unlike the usual one, scripted for someone who is not neurotypical. The first rewrite opened on his name, his age and a request for 30 seconds; he turned it down the same hour as the same old pattern. The open now starts on the owner: a blunt opinion about the ordering apps he is sold, and a request to be told if it is wrong. Hagen's name and age come only when the owner asks who is calling. Palantir's forward-deployed engineer comes once the owner has talked, as a borrowed idea, never an affiliation. The questions ask for his expertise first. Stage directions say exactly what to do next, so the script can be leaned on mid-call. `docs/manual/CALLS.md` is the same script as a one-page sheet with the off-script cues.

**Tone note, shown above the script:** calm, certain, a little slower than normal. Voice drops at the end of statements. Curious on questions. No "how are you". Ready to walk away. You are a 20-year-old founder asking someone who knows the business: say it plainly, then let them talk.

**The honesty rules cover what Hagen says aloud.** No line may imply clients or results that do not exist yet, or any tie to Palantir: the idea is borrowed and said so. Step 3 is written for today, with no clients. Keep a second version of it in the script's data, switched on by a setting in the Forest once it is true: "We work with distributors who got tired of bending the way they work to fit someone else's template. Palantir sends an engineer into a business to build what that one business needs. We do that for distributors."

**Gatekeeper:** "Hi, this is Hagen calling for Mike. Is he around?" If asked what it is about: "I'm a 20-year-old founder here in Dallas, building something for distributors. I'd like two minutes to tell him about it and get his take. Is he in?"

1. **Open.** "Hey, is this Mike?" Pause. "Mike, quick one, and I want you to be blunt with me. I think every ordering app sold to distributors, Choco, Pepper, all of them, makes you bend the way you run your business to fit their template. Am I right, or am I wrong?" Stop. Let him answer. Do not say your name first.
2. **His answer.** If he says you're right: "What does yours make you do by hand?" If he says you're wrong: "Huh. Tell me why. You know this better than I do." If he asks who this is: "Sorry, I'm Hagen. I'm 20, I'm building a company for distributors here in Dallas, so I call people who've actually run one. So, am I right about the apps?" Write down his exact words. You will say them back at the close.
3. **Why I'm building this.** Once he's talked: "That's exactly why I'm building this. Palantir sends an engineer into a business to build what that one business needs, instead of handing it a template. They call it a forward-deployed engineer. I'm doing that for distributors." Then straight on to the questions.
4. **Questions.** "Can I ask you something, since you've built this and I'm just starting? How'd you land your very first customer?" Let him tell it. "And besides that, what else does your setup make you or your team do by hand?" "If you could have one thing built exactly your way, what would it be?" If he says they are fine: "That's great to hear. Just out of curiosity, if you could change one thing about how orders come in, what would it be?"
5. **The consequence.** "And if that's still how it works a year from now, what does that cost you?" Let the silence sit.
6. **Decision maker, gently.** "Is that something you'd look at yourself, or would anyone else usually be involved?"
7. **The fix.** "That's the kind of gap we build around." Pause. When he asks how: "Hubris, our engine, works from your own invoices: an ordering page for your customers, a flag on the accounts going quiet, the prices that haven't moved since your costs went up. And you can tell it, in your own words, what else to keep an eye on. That's the creative freedom: it gets built your way, not ours. It's easier to show you than explain."
8. **The deal.** "We build the system that takes your orders and keeps your accounts. Your first $1,000 starts it, and after that you only pay in a month we've brought you $1,000 in sales or savings. We keep working for you no matter what." (amended 2026-12-06, section 0.6, 2026-12-07, section 0.7, and 2026-12-12, section 0.11)
9. **The close.** "So Mike, from what you said, that's the part your setup still makes you do by hand. Would it be worth 20 minutes on a Google Meet to see what we'd build around it, on your own numbers? And if there's nothing there, I'll tell you straight. I've actually got time this afternoon. Does 2 or 4 work better?" Say his words back where it says "that's the part". Send the invite while he is on the line and ask him to accept it. Then: "Are you near your computer? Can I text you the link? It takes two minutes to drop the export."

**If the call is going nowhere:** "Can I send you our free guide on spotting slipping accounts?"

**Voicemail:** "Hi \[first name\], it's Hagen. I'm calling in reference to \[competitor\]. Please give me a call back at \[number\]."

**When they call back:** "Hey \[first name\], thanks for calling back. I'm Hagen, I'm 20, and I'm building something for distributors. I was looking at distributors around \[city\], including \[competitor\], and it got me wondering how you take orders." Then step 1's question: am I right or wrong about the apps.

### 13.4 Objections

Shown above every answer: clarify first, calm and curious. "What do you mean by that?" Then acknowledge, ask, and return to the Meet. Loop back to the close up to three times, then thank them and move on. Lost your place? "Sorry, let me back up. The short version: I build the system your business runs on, around the way you already work, instead of handing you a template."

| They say | Hagen says |
| --- | --- |
| "Send me some info." | "Happy to. So I send the right thing, what would you need to see to know it's worth 20 minutes?" Then: "Honestly, the best info is your own numbers. Send the export and the Meet is the info." |
| "Not interested." | "Totally fair. Before I go, since you know this business better than I do: what's the one thing your setup makes you do by hand that drives you nuts?" If he answers, go to step 2. If not: "Thanks for picking up. Have a good one." (2026-12-12) |
| "We already have software." | "Makes sense. What does it still make you do by hand?" Then: "That's the gap we build around. We sit underneath what you've got. Nothing to switch off on day one." (2026-12-12) |
| "I already use AI." | "Good. This isn't a chatbot. It's sealed predictions on your own numbers, with proof, and your own AI can plug straight into it." |
| "How much is it?" | "Your first $1,000 starts it, and after that you only pay in a month we've brought you $1,000 in sales or savings, on your own invoices. We keep working for you no matter what. Whether it's worth it depends on what's in your numbers, which is what the Meet's for." If he asks whether the first month comes back: "No, the first month is what starts it. After that, if a month doesn't make you that much, you don't pay for it." (section 0.11) |
| "I don't share our data." | "I get that. It's read-only and walled off, and you see exactly what we see. Or I can send you a sample run on a made-up distributor right now." |
| "I'm busy, call me later." | "No problem. Is later today better, or tomorrow morning?" Pin an exact time. |
| "We're doing fine." | "Good to hear, most of the ones we talk to are. The question is whether a few accounts are quietly slipping underneath that. Would it hurt to know?" |
| "Who else are you working with?" | "We're new with distributors. That's exactly why, after your first $1,000, you only pay in a month we've brought you $1,000 in sales or savings. If a month doesn't bring you that, we don't get paid for it." |
| "How'd you get my number?" | "Your business listing. I'm calling distributors around \[city\]." Then back to the problem. |
| "We're too small." | "How many accounts do you have?" Under about 50: agree, thank him, move on. Over: "That's right in the range where a few slipping ones really add up." |
| "I don't trust AI with my customers." | "Fair. Nothing goes out past the limits you set, and you can stop anything. Mostly it's maths on your invoices." |
| "We tried something like this." | "What happened?" Let him explain. Then: "The difference is that after your first $1,000, you only pay in a month our moves have proven $1,000 on your own numbers." (amended 2026-12-06, section 0.6) |
| "Call me next quarter." | "Sure. Out of curiosity, what changes next quarter?" |
| "We already use Pepper, Choco or an ordering app." | "Good, then your customers already order online. What does it still make you do by hand, and are you on a contract?" Let him answer. Then: "That's the difference: that app is one template for everyone, and we build around the way you work. We set up on the call, month to month, and after the first month you only pay in a month that's paid for itself. We can sit next to what you have. Nothing to switch off on day one." (added 2026-12-11, from the competitor research in `docs/build/COMPETITORS.md`; the template line 2026-12-12) |
| "Our app already reads our texts and emails." | "Then keep it doing that. Does it also tell you who's ordering less, who stopped buying one of their usual items, whose prices are a year old, and who's paying late? That's what Hubris reads from the invoices you already have." (added 2026-12-11) |
| "You're 20? What do you know about distribution?" | "Not as much as you. That's why I call people like you." Then, plainly: "I'm trained in applied math, and I don't tell you how to run your business. What we build gets built around how you already work." (added 2026-12-12) |
| "Are you with Palantir?" | "No. Hubricon is my company. I borrowed one idea from how Palantir works: the engineer goes to the business, not the other way round." (added 2026-12-12) |

### Done means

- The nightly refill adds at least 300 qualified, de-duplicated leads from a test metro, each with a competitor and its fact.
- With nobody answering, a dial, an outcome and the next lead take under 90 seconds, with no typing beyond a one-line note.
- Every script step and every objection above appears word for word.
- "Meet booked" produces the invite, the prepared message, the personalised demo and the pipeline entry.

## 14. Website, demo and education

Build these on the existing hubricon.com and keep its look. The site's examples today are a made-up A/C shop and Amazon sellers; they give way to Henderson Supply everywhere. Keep the honesty page, the terms, the data page and the Record verifier. Pages are generated: change `data/` and the build scripts, run `node scripts/build-pages.mjs`, and keep `scripts/build-pages.test.mjs`, `scripts/site-blocks.test.mjs` and `scripts/says-what-it-is.test.mjs` green, updating a test only where section 0.5 changed its rule.

**Legal pages change with the offer.** Update `terms.html`, `privacy.html` and `your-data.html` for distributors: the card plan (since 2026-12-06, section 0.6: the first $1,000 charged at signing, refunded in full if the moves of the first 30 days don't prove $1,000), what counts toward it, the buyers who order through the page (their names and orders are the distributor's data, held for the distributor), and email sent on a client's behalf, which carries the client's postal address and an unsubscribe link. `scripts/legal-pages.test.mjs` holds these pages; move it with them. List every change in `HAGEN.md` for Hagen's read before the live switch.

### 14.1 Home page

**Replaced on 2026-12-12 (evening), the founder's call (CLAUDE.md, "Amended by the founder, 2026-12-12 (evening)"):** the
home page is Hubricon as the forward-deployed engineer and nothing else. The promise in his words, centred, with one
button, "Book a demo →", to `/book`; template software against Hubricon; what an FDE does; creative freedom and the button
again. Items 1 to 5 below, and 2a to 3d, are history: the order-taking headline, "See my numbers", "Book a Meet", the
phone, the morning, the math, the offer stack, the steps after yes, the tree and the blue band are off the page.

The home page is rebuilt to the decisions of 2 December. The older home page standard, with its single button and its word caps, is replaced (section 0.5). Rewrite `scripts/build-pages.test.mjs` and `scripts/site-blocks.test.mjs` to hold the page described here, and update the home page paragraphs in `CLAUDE.md` and `BRAND.md` in the same pull request.

1. **Headline, the pitch in full:** "We build the system that takes your orders and keeps your accounts." In plain ink: it names no money (amended 2026-12-07, section 0.7; it was "We find the money you're losing and build the system that keeps it.", its money word in the blue).
2. **Under it:** "If our first 30 days don't make you $1,000, you get your $1,000 back." (amended 2026-12-06, section 0.6; it was "You pay nothing until we've brought you $1,000 in sales or savings.")
3. **Your morning, once it's built** (added 2026-12-07, section 0.7): Hubris as an engineer deployed inside the business, and the morning it leaves, line by line, on Henderson Supply's made-up files, labelled "An invented example". Beside the lines (added 2026-12-08, by best judgment; his to reverse), the owner's first screen of the day as `/app` draws it on the same sample: the greeting and the first move of each kind waiting for a yes, its note in the owner's name. Two graders of how the page converts found the owner's side described but never shown.
2a. **Your business isn't a template** (added 2026-12-12, on Hagen's "concentration on how Hubricon does the FDE part of the business and how we give them creative freedom. We need to make that be shown on our main landing page"): the demo's own words (section 14.4, `lib/demo_page.js`), so the page and the call say the same thing. Hubricon as the forward-deployed engineer, the drawing of one template for everyone against a business built to fit, template software set against Hubricon in four rows, what an FDE does in three steps with where the role comes from, and "Creative freedom." on the marker. Ink and the marker only: nothing in it is money.
3c. **Our math, in plain sight** (added 2026-12-12, the same message: "showing them, or at least telling them, about our math"): one move on Henderson's sample, start to finish. The range written down and sealed before the note goes; the account's own rhythm and the share of quiet accounts that come back with no note, which comes off; graded at 30 days, never above the top of the range and nothing under $25; and the month it counts toward. Then the three ways a move is counted, and links to the terms and `/verify`. Every figure is read from the sample, `lib/calls.js`, `lib/agent.js` and `data/offer.json`.
3d. **The offer, as a grand slam** (added 2026-12-12, on Hagen's "make sure the Grand Slam offer shows ... That Alex Hormozi would think it's a great offer"; graded by the hormozi-offer-architect agent against the value equation): named "The Same-Day Build, for distributors" (the name by best judgment, his to change). Every problem a distributor has on the way to orders that keep coming, each beside the piece built to end it (`lib/demo.js` BUILT, the stack `/offer` shows), with Henderson Supply's yearly worth on the two rows the sample has one for; then four tiles: their own numbers first at no charge, built the same day, one file then a yes, and whose risk in the term's own words with "We keep working for you no matter what"; then the sample's $28,000 to $61,000 a year against $1,000 a month, labelled. No guarantee, refund or invented urgency.
3b. **After you say yes** (added 2026-12-08, by best judgment on Hagen's instruction "if questions arise then use best judgment"; his to reverse): three steps, the day they start (pay, add the export, the tree and the ordering page open), each morning (Hubris drafts each move, they approve or skip it) and the grade (each move on their own numbers, with the promise), the days and dollars `data/offer.json`'s, then the main button and the price line. A grader of how the page converts found nothing on it said what happens after paying; the best-converting pages say it next to the button.
3a. **A live sample tree** of Henderson Supply, labelled "An invented example", that a visitor can explore in 30 seconds: a slipping branch, a stitched-back one, a grey takeover root. It replaces the three-screen reel and the card-saved band.
4. **One main button, "See my numbers →", to `/start`.** A quieter second one, "Book a Meet", which opens the booking page (section 14.3).
5. **A closing blue band** with the headline, the main button, and the price line from `data/offer.json`.

Three things from the old page carry over, because they are honesty and craft, not caps. No number is typed into the page: every figure on the tree comes from Henderson's made-up files through the build scripts, on a fixed day. Nothing that moves is blank before it plays. And the page uses plain words: a distributor who has just hung up from a cold call and opens the link on his phone should understand it in five seconds. `/offer` carries the value stack, and `/how-it-works` explains sealing and grading.

### 14.2 See my numbers

1. This is `/start`, which exists. Today it reads a bank statement, an invoicing export or a store export in the visitor's browser. Add the distributor's invoice export as the leading case, and keep the photo option. A consent box for follow-up texts sits beside the drop zone (section 8).
2. First-run mode (section 7.1) answers in seconds: the stacked yearly total on top, the weekly cost of waiting under it, then the three biggest finds. The file is read in the browser. The page says plainly what is stored and what is not.
3. If the file cannot be read, ask for the four columns by name.
4. Under $12,000 a year, show the honest note and stop.
5. Otherwise the visitor can save their card on the page, as today, or take the offer: "Want me to walk you through it?" with same-day Meet times. Every headline on `/start` stays within 8 words, as `lib/start.js` requires.

**What the result looks like.** The page changes in place, without a reload, the moment the file is read.

1. **While it reads,** the drop zone becomes the live count: "Reading your invoices: 4,812 lines."
2. **The headline,** within eight words: "Here's what your invoices show."
3. **The total,** inside the Hubricon band, as a range in the blue at the largest display size: "$31,000 to $48,000 a year". Under it, in body ink: "to win back, found in the file you just dropped. An estimate, from the lines listed below." (amended 2026-12-08: "to win back" added, so the total says what it is for, as the sample's line already does; it was "found in the file you just dropped. …")
4. **The cost of waiting,** one line: "Each week these accounts stay quiet, about $780 in orders doesn't come back."
5. **The three biggest finds,** each a row on the lifted white sheet: a monospace tag for the kind ("ACCOUNT GONE QUIET", "PRICE LEFT BEHIND", "PAYING LATE"), the account's name in Newsreader, one sentence of evidence ("Ordered every 9 days for 14 months. Nothing for 18 days."), its range in the blue at the right, and a link, "Show the lines", that opens the file's own rows.
6. **A link under them:** "See all 11", which lists the rest in the same form, smaller.
7. **A small still of their tree,** drawn from the file at the far level, with the tag "YOUR TREE, FROM THIS FILE". This is the first time they see their own business as the tapestry, and it is what they will remember.
8. **The two ways forward,** side by side: "Pay $1,000 and start" as the solid ink button (amended 2026-12-06, section 0.6; it was "Save my card. $0 today."), with the charge line from `data/offer.json` under it; and "Walk me through it" as the outline button, which opens today's Meet times.
9. **What happens to the file,** in one caption line: "Read in your browser. Nothing was uploaded."

When anyone drops a file or books, Hagen gets a push notification at once, with a follow-up message prepared for him to send.

### 14.3 Booking a Meet

The booking page is built on The Audience, so the booking itself shows what Hubricon builds. The visitor picks a time, drops their export, and answers two questions: how many active accounts they have, and which tools they pay for now. Hubris runs on the file before the call, so Hagen knows the number in advance and only demos when it clears $12,000 a year.

**Amended 2026-12-08, by best judgment on Hagen's instruction** ("if questions arise then use best judgment"; his to reverse). The export is optional. The best-converting booking pages ask for nothing before the time, and an owner with the export on another computer was being turned away. A visitor with no file books anyway; Hagen's push says so, and the call runs on the sample of their trade until they share their own. A dropped file still goes with the booking, and a file under the bar still gets the honest note and no booking. The two questions (active accounts, tools paid for) are optional too: asked, and checked when answered, but a booking needs only the time, a first name, the business and an email, and the form asks for those first: the time, then about you, then the optional file, so the path to the button never waits on an optional step. A visitor who booked with no file can drop it on the done page: it is read there, and its figures go onto that Meet by its own token, as the file link in Hagen's invite does.

### 14.4 Demo mode

**Amended by the founder, 2026-12-12, a second time.** Hagen: "Also, the demo is still atrocious looking. Not as much in looks, as in it doesn't encompass our company at all. Reading all that, none of that is a pain point. No, they don't care about that. The only pain point I want it to go after is what I said before. Other companies don't build themselves around you. We are the FDE. Explain what an FDE is to them on one page. And then the rest of it will be around how we beat out our competitors by molding ourselves to their business instead of giving them a template. And we allow them the creative freedom, literally say that, to get their systems built. By any gaps they feel by their current systems." The demo is now thirteen screens: a cover ("Your business isn't a template. So we don't hand you one."), discovery about the systems they run on and the gaps those leave, what an FDE is on one page, template software against Hubricon with their gaps in their own words and "creative freedom" said in so many words, the five things Hubris builds around them (each headed "Built around you", the fifth "Creative freedom: name the gap in your own words. Hubris builds it on your invoices."), their morning, the price, when they pay (section 0.11) and the close. The cost-of-waiting screen is gone. `docs/manual/DEMO.md` section 2 says each screen; `lib/demo.test.mjs` holds them. Where this and the older amendments below disagree, this wins.

**Amended by the founder, 2026-12-12.** Hagen: "I want the demo to show them what makes us different. And what makes us different is that our MCP can allow them to create their own workflow straight for their business... We allow them to create whatever they need atop of our template." The fifth piece of the offer, once "Your AI", is now "Built your way": the owner asks their own Claude or ChatGPT, in their words, for what to keep an eye on, and Hubris builds it on their invoices and shows it on their Today (docs/build/OWN.md, task 18). The demo's fifth screen shows one such ask tried and saved, with today's rows from the sample, and two more with their counts; their morning shows it on its day. Every row is lib/own.js's on the sample.

**Amended by the founder, 2026-12-07.** Hagen: "I want the demo to be more offer related, and showing them the grand slam, because that's the point of the demo. I want them to be wowed the entire time." The demo is now its own page, hubricon.com/demo, with no sign-in (the Forest's booked panel opens it with the Meet's figures), and its steps are: Frame; Discovery, the answers on screen as Hagen types them; the offer, one piece per screen (the Foundation, Attack, Defense, the Proof, Your AI), each with what it is worth a year and the total counting up; the price, the whole of it against $1,000 a month; the money back, the promise and when each part of it happens; the cost of waiting; the close. The prospect's raw rows are still never shown, every sample figure still says it is one, and the lines Hagen says live in `lib/demo_script.js` for him to rewrite. `docs/manual/DEMO.md` walks it. The text below is the plan as first written.

**Amended again by the founder, 2026-12-07.** Hagen: "The visuals give a wow factor but the actual value leaves much to be desired. Take the FDE approach and have hubris be the FDE: Show them the actual value instead of letters and numbers: Give them their dream outcome. That is the signal all the numbers you made are noise." Each screen of the offer now shows what Hubris built for them, not what it is worth: their ordering page with their words about today under it, the note to the slipping account rising beside the tree, signed with their name, and the notes to an old price and a late payer. These are the very words lib/notes.js writes. A new step, Your morning, shows the dream outcome in their names. The price is the five things for $1,000 a month, and the cost of waiting is said from what they told Hagen. No yearly figure, total or multiple is shown or said.

**Amended by the founder, 2026-12-07, a third time.** Hagen, 7 December 2026: "nothing else matters besides looking through the CSV and seeing our potential clients and making hubris for them. Trained for them and built for them. The whole system needs to attack, defend and grow their business." Henderson Supply is a food distributor, and most of the call list is not: the demo now runs on the sample of the prospect's own trade, the same invented story told in that trade's products and customers (`scripts/fixtures/trades.mjs`; `lib/trades.js` picks it from the lead's category; Henderson's for a trade with no sample yet). Industrial supply is the first after food, because it is the largest group on the list.

A screen Hagen shares on a 20-minute Google Meet. It is the finished owner app running on the sample of the prospect's trade (Henderson Supply's data for food), so it looks polished, with the prospect's own company name and city across the top, filled in automatically when the Meet is booked. A small "Sample data" tag stays visible. The prospect's raw rows are never shown. Only figures computed from their file appear.

The screen follows the order of the call and prompts Hagen at each step.

1. **Frame, 2 minutes.** "I ask a few questions, show you what Hubris found, and at the end you tell me yes or no."
2. **Discovery, 5 minutes.** Hagen types the answers in as the prospect talks: how many active accounts, what a good account is worth in a year, when they last lost one without noticing. Then: "How do your customers place orders today?" (amended 2026-12-07: it was "your restaurants"; the demo now speaks to every trade, lib/trades.js) "How's that working for you?" "What's that costing you each month?" "Who takes the orders, and how long does that take each day?" "What do you pay for the tools you use?" Store every answer.
3. **The reveal, 7 minutes, in this order.** First, the infrastructure paying for itself, computed from the answers just typed: "You pay $499 for Fresho and someone spends three hours a day typing orders. That's about $1,800 a month we replace." Second, attack and defense as the bonus: the stacked total from their own file, with the slipping accounts and the leaks. Third, the future: "And if you or your team use AI, it can build anything you want on top of this."
4. **The cost of waiting,** one line from their file (section 5).
5. **Proof and money back, 3 minutes.** How a call is sealed before and graded after, with a rosette on screen. Then: "If the calls of our first 30 days don't make you $1,000, you get your $1,000 back. Leave any time, and take everything with you." (amended 2026-12-06, section 0.6)
6. **The close, 3 minutes.** A button that starts owner setup (section 10.1), beginning with the first $1,000 charged and the card saved. Said aloud: "It's $1,000 a month. The first $1,000 is charged today. If the moves Hubris makes in your first 30 days don't prove $1,000 on your own numbers, you get the $1,000 back, automatically. You don't have to ask." (amended 2026-12-06, section 0.6; it began with the card saved at $0)

**What the demo screen looks like.** Hagen shares one browser window, and the prospect sees only the left part of it.

- **The shared part** is the owner app itself, exactly as a client sees it, with the prospect's company name on the tree's title scroll and their city in the figure tag. A small tag in the monospace at the top right reads "SAMPLE DATA" throughout.
- **A presenter strip** runs down the right edge, 280px wide, in a separate window or a part of the screen Hagen does not share. It shows the six steps as a list with the current one marked, the minutes left in the step, the next line to say, and the discovery fields to type into: active accounts, value of a good account, ordering tool and its monthly cost, who takes orders, hours a day. As he types the tool and the hours, the shared screen updates: a grey root labelled with their tool and its cost grows in beside the tree, and the infrastructure line appears.
- **Each step puts one thing on the shared screen.** Frame: the tree at the far level. Discovery: the tree still, while Hagen listens. Reveal, first: the grey root and the line "About $1,800 a month we replace", in the blue. Reveal, second: the camera glides to a frayed branch, and the prospect's own stacked range from their file appears inside the Hubricon band. Reveal, third: the "Connect your LLM" panel, opened. Cost of waiting: the one line, alone on the paper. Proof: one rosette drawn large, ink first, then gaining its blue thread. Close: the setup screen with their business name in the welcome line.
- **Arrow keys move between steps,** so Hagen never hunts for a tab while the prospect watches.

### 14.5 Education

The principle, after Hormozi, is to give the best material away. Teach the what and the why generously, so that doing it by hand looks hard and letting Hubris do it looks easy.

Move the six existing courses, which were written for Amazon and Shopify sellers, to an archive that is off the main navigation, with their build scripts in `scripts/learn/` and their data in `data/learn-*.json`. Build the new shelf the same way those were built: figures computed by a script into `data/`, a spreadsheet generated by a script, a stamp file, and a test beside each. A course that is not written yet says Planned and links nowhere.

| Course | The pain it teaches |
| --- | --- |
| The Account Rhythm | Spotting a slipping account from your own invoices |
| The Stale Price | Repricing accounts after costs rise, without losing them |
| The Small Drop | When a delivery costs more than the order earns |
| The Slow Payer | What 30-day terms paid in 60 really cost |
| The Forgotten Rebate | Volume discounts qualified for but never claimed |
| Cost to Serve | Customers who cost more than they pay |

Every course has short lessons that each answer one question in about five minutes of reading. Henderson Supply runs through all of them as the worked example. Each has one "do it tonight" lesson with a free spreadsheet the reader uses on their own numbers. Every number is labelled by where it came from. Each cover is its own engraved rosette, so the shelf reads like a set of certificates. Each ends: "That's how to do it by hand. Or drop your file and Hubris does it in seconds." with the "See my numbers" button.

Write The Account Rhythm in full first, because it is the guide Hagen offers on calls. Then write the other five.

### Done means

- A visitor goes from landing on the site to their own stacked total in under a minute.
- A file under the $12,000 bar gets the honest note and no booking offer.
- Booking a Meet from the caller dashboard or the site produces a demo screen with the prospect's name, city and file figures, with no manual preparation.
- Every figure on the site says where it came from, and every invented example is labelled.
- The Account Rhythm is complete, with a working spreadsheet.

## 15. Connect your LLM

This is what sets Hubricon apart from tools like HubSpot. Those make a business change to fit the software. Here, the owner's own AI can read their business and reshape the system around it. Most distributor owners do not use AI tools yet, so this is the differentiator and the future, not the proof of the $1,000.

The connector already exists. It is live at `/mcp`, version 1.9.1, in `lib/mcp/`, with per-client keys from `npm run mcp-key` and tools such as `this_week`, `money_moves`, `money_on_the_table`, `size_a_raise`, `check_seal` and `propose_move`. `docs/mcp/PLAN.md` records what is built and its rule that no page mentions the connector, and no real client gets a key, until its step 4 ships. This task is that step 4, plus distributor tools.

- **Keep the one address,** `/mcp`, and the per-client key. Each key reaches only its own client's data.
- **Add distributor tools** beside the existing ones: slipping accounts, an account's rhythm and orders, stale prices, and today's orders. Each figure names its source, as the existing tools do.
- **A button labelled "Connect your LLM",** with a small line under it: "Claude, ChatGPT, and others." It sits in The Wiring and beside the Ask Hubris bar.
- **It opens a small panel** that makes the client's key and shows the address, a copy button, and a one-line setup for Claude, ChatGPT or Cursor.
- **A setup file** the owner hands to their AI, carrying the goal, the steps and the checkpoints, so the AI connects itself.
- **Every action an owner's AI takes** is already written to `mcp_log`. Show it in the Forest.
- **Nothing an AI sends seals a call, sends a message or charges.** `propose_move` stores a proposal and nothing more. Keep that.

### Done means

- A test client connects Claude with the one line and can ask which of their accounts are slipping.
- That client cannot read any other client's data through the MCP.
- The actions show in the Forest's activity log.

## 16. Build order

Copy these into `TASKS.md` in this order. Each task is done when the checks in its row pass and the "Done means" list of each section it names is true. The order puts the demo's wow first, then the proof that gets Hagen paid, then what he needs to start calling, then the ordering takeover.

| # | Task | Sections | Done when |
| --- | --- | --- | --- |
| 1 | Foundations | 0, 2, 3, 6 | The spec is saved. Section 0 is re-checked against the code and corrected. The amendments in section 0.5 are recorded in the four documents, and npm run check is green on the build branch. `init.sh` starts the app and seeds Henderson Supply from a clean checkout. `TEST_MODE` exists and is on. The golden-path test exists and fails only because features are missing. |
| 2 | Importer and first-run mode | 6, 7.1 | Henderson's export in three shapes (accounting CSV, plain spreadsheet, statement photo) lands as the same contract rows. First-run returns the stacked total and ranked finds in under ten seconds. A file missing a column gets the plain-sentence ask. |
| 3 | Infrastructure savings and defense | 7.2, 7.3 | Each module finds the answer planted in Henderson's data. A module with missing inputs stays silent. A stopped tool charge is credited in full. |
| 4 | Attack and outreach | 7.4, 7.6, 8 | The planted slipping and lapsed accounts are found and ranked. Cross-sell suggestions are produced. Email routes to Hagen in test mode. The share button opens a prepared message. Each house rule has a test that it cannot be broken. |
| 5 | Seal, grade, rosettes, billing, agent | 5, 7.5, 7.7, 7.8, 9.3 | A call is sealed before its action and the existing verifier passes. The same seal always draws the same rosette, and a changed call draws a different one. Each grading rule has a test. Crossing $1,000 fires exactly one Stripe test charge and starts the subscription. Pause, cancel and failed-card recovery work. A new file or order triggers the agent, and one client's failure does not stop another's. |
| 6 | Design system and the tree's still frame | 9, 10.2 | Tokens and fonts come from the repo. Still-frame screenshots at all three levels of detail are in `docs/review/` and noted in `HAGEN.md`. Nothing from the avoid list appears. |
| 7 | Owner app | 10, 9.5 | Section 10's list is true, apart from motion. |
| 8 | The Forest | 12 | Section 12's list is true. |
| 9 | List engine and caller dashboard | 13 | Section 13's list is true. |
| 10 | Website, See my numbers, booking, demo mode | 14.1 to 14.4 | Section 14's list is true, apart from the course. |
| 11 | Buyer ordering page, part one | 11 | Section 11's list is true. |
| 12 | Golden path | 1 | The whole golden-path test passes in test mode. |
| 13 | Connect your LLM | 15 | Section 15's list is true. |
| 14 | Education | 14.5 | The old courses are archived. The Account Rhythm is complete with its spreadsheet. The other five are written. |
| 15 | Buyer ordering part two, and The Audience | 11, 10.6 | Standing orders, and invoices and notifications to both sides, work. A buyer books from their ordering link, and the booking appears on the path. |
| 16 | The tree's motion | 10.2 | Start only when `HAGEN.md` shows the still frame approved. Every animation in the motion table plays on its real event, and the reduced-motion version works. If there is no approval yet, leave this task waiting and finish. |

## 17. Start here

1. Read `CLAUDE.md` and the documents it names. Run `npm ci` and `npm run hooks`.
2. Create the branch `build/hubris-distributors` from `main`, and save this document, unchanged, as `docs/history/SPEC.md`.
3. Do task 1. Re-check section 0 against the code and record the founder's amendments before you write any feature code, because the repo's documents and tests still hold the earlier offer.
4. Follow the loop in section 2, task by task, until every task is passing, blocked, or waiting on Hagen. Then write DONE and the summary, and open one pull request from the build branch into `main` for Hagen to review. Do not merge it.

Keep four things in mind the whole way through. Money and orders must be correct. The chain from lead to paying client must work end to end. Everything must look and sound like Hubricon. And when this document is silent, decide, write the decision down, and keep building.
