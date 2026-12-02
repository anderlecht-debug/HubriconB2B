# Operations: the machine that looks for product-market fit

Nothing here needs a person at Hubricon during the week. The only thing the
founder still does by hand is make the calls: he dials the numbers on a list himself, and nobody books
a time (terms §2 covers only a call booked before 28 November 2026).

Internal names: issue = Profit Brief (client-facing), directive = move, ledger/value ledger = Profit Record, desk/portal = Hubricon. DB columns and CLI verbs keep the internal names.

## The loop

```
content · the site ──► /start, paid on the page (until 2026-11-28: /apply ──► Calendly ──► booking ──► call prep email)
cold replies (paused) ──► triage ──► the call and the free course; a TEARDOWN reply provisions nothing
                                                                │
                                         the call ──► `hubricon retainer` (yes: agreed letter) · `hubricon declined` (no: silence)
                                                                │
                                           uploads ──► models ──► Profit Brief No. 001 in Hubricon ──► "it's ready" email
                                                                │                (moves go with it, for a client who said yes)
                                                                ▼
                                   Monday: weekly note drafted ──► `hubricon approve` ──► sent · month close ──► invoice or void
                                                                │
                                                                ▼
                                                 Stripe (paid) ──► renewed past the free month = PMF signal
```

Three components, each doing only what it is placed to do:

| Component | Where it runs | Sees | Does |
|---|---|---|---|
| `hubricon operator` | GitHub Actions, hourly (`.github/workflows/operator.yml`) | every secret | Instantly campaign (held paused unless `HUBRICON_COLD=on`), reply sync + rule/Claude triage, sending replies, provisioning bookings (the call prep), Recovery Only requests, nudges after the call, first reads, billing gates, exports, exit letters, the daily digest |
| Cloud routine "Hubricon operator — inbox & triage" | claude.ai routines, every 2 h 8 am–6 pm Chicago | Gmail, Google Calendar, Supabase connectors | parses Calendly "New Event" emails into `bookings` (retired 2026-11-28: nothing books a call, and `operator.CALENDLY_BOOKINGS` is off, so a parsed booking provisions and sends nothing; the routine's Calendly step can come out); writes replies for anything still `pending_review` |
| `hubricon sweep` | GitHub Actions, Mondays | secrets | the existing weekly ingest / models / alerts pass for active clients, once per channel a client sells on |
| `hubricon harvest` | the founder's machine (the Linux desktop since 2026-10-03; systemd timer, daily 06:10 and 18:10, not installed while the Amazon crawl is off) | `.env` (Supabase; Instantly key optional) | free leads: Best Sellers → product pages → seller profiles → brand sites; rows wait as `enriched` until the operator pushes them to the Instantly list. Every read is also appended to `harvest_product_observations`, which is the cold engine's price history |
| `hubricon teardown` | the founder's machine, by hand (cold outreach is paused) | `.env` (Supabase, `POSTAL_ADDRESS`) | the cold engine: a priced finding on a harvested seller, a page at `/t/<token>`, and the email that links to it. Sends nothing; records what you sent |

The routine never sends email. The operator never reads the inbox. Both talk
through Supabase (`bookings`, `prospect_messages`, `funnel_events`,
`operator_state`).

## The call log: each dial logged where it happens

The calls are where PMF is measured (`docs/loop/SCORECARD.md`, "The call log"), so each dial is
logged as it happens, on one computer:

```
npm run call-log -- leads/dfw-ac-<date>.csv    # writes leads/call-log.html with that list in it
```

Open `leads/call-log.html` in the browser on that computer. It shows the next lead with a dial
button (a `tel:` link: the computer hands it to whatever places calls there, or dial the number
shown on the phone by hand) and logs each call at the furthest stage it reached. No answer, not
the owner and a bad number are one tap each, and the page moves on and dials the next number. An
owner reached (said no, heard the opener, opened /money or /start on the call, card saved) is one tap,
then the call stays on screen for whether the owner named an amount or a person, their words, the amount,
the reason for a no, what they take cards with, a callback time and "Text him the /money link (logs it
as texted)", until Next. That one tap opens Messages to the lead's number with
https://hubricon.com/money in the text (asking him to load his invoices file there), copies the same
text, and logs the step; "Not sent? Take it back" removes it. A computer with no app for `sms:` links
opens nothing (this Windows PC has none registered, while `tel:` has one [measured 2026-11-30]): paste
the copied text into a text to him, or take it back. The list number may be a landline, so ask for his
cell: the one "His cell" field on the open call is where it goes. The text goes to that number when it is
10 digits, else to the list number, and the page says which of the two it is texting before the tap. The
link texts the page, not a list: the link that carries the names Hagen typed is made on /money itself
("Text them this list"), and those names are not in this log. What this log does hold, in this browser
and in its CSV exports and nowhere else: the owner's words as typed (opener B can put a customer's name
in them), the one customer name the "sent" step stores in `who`, and the cell the owner gave. Treat an
export like the list: it stays out of git. "Not the owner" puts "Owner in: ..." times on its notice for a few seconds; one tap sets a
callback on that call. Under the business name: who to ask for (a licence holder, owner or contact
column), the city or county, and why the lead is on the list, when the list has those columns (the
sourcing tool's `licence_holder`, `county` and `why_this_one` do). Keys: Space, G, B,
1 to 4, M for named, T for texted, W for the owner's words, N for next, Z to undo the last call (while its notice shows),
F for the evening view, E to export. The opener is A on 2026-12-01 and then turns B, C, A by day
(`docs/offer/MONEY.md`); tap to change it.

After the call, each step is one tap on the same page, under "Due today" at the top when it comes
due: texted the /money link, then "Who did you text from that list?" the next day [inference], then "Did any of
them pay or book? Who, and how much or what day?" 14 days after the link (MONEY.md's 14 days), then
the card, then go-live 7 days after the card [inference] (a card is never charged 14 days after checkout,
`lib/checkout.js`), then "did his second month clear?" a month after go-live. Each has Yes, No (his
words go with it) and not yet (asked again tomorrow; three times and it ends as not reached). A yes
on the text or the money counts only with a name. A card saved on the call goes straight to go-live,
so every owner past the card has a due day. Callbacks set for today are listed there too. The card
folds for the rest of the day.

Who comes next: a callback when its time comes (it stays on the list until the owner is reached
again, or 6 rings go unanswered), then leads never dialled, then the ones that rang out, at most
3 tries, 2 hours apart.

The evening view (F) opens with "Renewed past month one: n of 3" (the PMF bar) and the owners at
each step: on the call (reached, texted the link), used it (sent a text, money in or a booking, both
named), paid us (card saved, charged at go-live, renewed). Every count is what was tapped; Stripe
holds the charges. A paid step counts only on the one before it (no go-live without a card). Under it the calls, Today or All, count owners, not
dials: an owner called twice is one owner, at the furthest the calls got. It shows dials and the answer rate, the owner steps with the rate at each and,
from 10 owners on, the biggest drop; how many owners named an amount or a person; each opener on
the owners who first heard it, against MONEY.md's 1-in-3 pass mark (judged from 30 owners an
opener, the first-customers agent's proposal); on all calls, the pivot counter (of the first 100
owners reached, how many named more than $2,000 owed, and once the 100 are in, whether the list
moves, with how many of them heard opener A, the only one that asks what is owed); reasons for no,
card tools, calls that reached an owner by hour, and the owners' words (on the calls and on an
after-call no), those with a dollar figure first, all folded under one "Openers, reasons..." line.

The log lives in that browser's storage on that computer. Export it (E) every evening and keep every
evening's CSV: it is the only other copy, and Import reads it back, merging each call once. After an
export, "clear rings older than 30 days (owner calls and answers stay)" removes every no answer, not
the owner and bad number older than 30 days (one with words or an amount typed on it stays), and keeps
a small summary with the log: for each lead, what those rings decided (tries, the last ring, closed or
not, an open callback), and the dials, owners reached and hours they added up to. Who comes next, every
count in the evening view and the PMF line stay what the whole log gives (`lib/call_log_clear.test.mjs`:
60 made-up days of 300 dials, cleared each evening, then exported and imported into an empty browser;
and 300 small made-up logs cleared one to three times). Each cleared ring is, one by one, only in the
CSVs saved before the clearing that removed it; later exports carry it as counts in the summary, so an
import into a fresh browser picks up where this one is. Import works for one computer's own exports:
it does not combine two computers' logs. The log and its summary are one value in storage, so a
clearing fits whenever the rings it drops outweigh the summary it adds, as in every run so far, and the clearing lives with the log under the new storage key.
Where the log lives: under the key `hubricon.calllog.v3`. In Chrome and Edge every page opened from disk shares
one storage, so a copy of the page built earlier can still be open or be opened later. The first load of this
build moves a log kept under the old key `hubricon.calllog.v2` into the new key once, without loss (calls
an older page logged there since are folded in by call id), and leaves in the old key a note that is not a
log. An older build that reads that note takes it for a log it cannot read and writes nothing; one whose
clear step writes the old key without reading it (the build of b4e115f) overwrites only the note, never the
new key, and this build folds whatever it wrote into the log on its next load (`lib/call_log_storage.test.mjs`
runs a model of both builds' storage code against a made-up storage; no older page was opened in a real browser for this). Moving the log needs room for a second copy while the first is still there: if the browser has none, the page says so, writes nothing, and the log stays whole under the old key, for the page that made it to export. A cell typed as more than one number is read as its first number; the number is also placed in the `sms:` link the page opens.
How long it lasts: before the clearing, two graders filled Edge's storage with made-up calls in 45 and
87 days of 300 dials, depending on how much was typed per call [measured, job 2]. Owner calls and
after-call answers are kept whole, so the cleared log still grows. In made-up runs with a fifth of
dials reaching the owner, it was 2.7 to 3.2 million characters at day 60 (light or heavy typing), then
grew about 25,000 a day with light typing, against a store of 5,242,272 characters for a page opened
from disk in Edge [measured 2026-11-30]. So it fills near day 120 to 160 of dialling every day at the
typing simulated, against day 73 to 83 uncleared in the same runs; at the graders' heavier typing (45
days uncleared) it could fill near day 50 [inference from the simulation; real typing sets it]. At the fill the page asks for an export; if the clearing after it frees nothing (only owner calls and
answers are left), the page stays stopped with a red banner. Clearing old owner calls is the next thing
to build. Every write re-reads the log first, so a second open tab never overwrites it; a write the browser
refuses puts up a red banner and stops the dialling until the log is exported and cleared. In Chrome and Edge, every page opened
from disk shares one storage, so open no downloaded HTML file in the browser profile that holds
the log. A lead is known by its 10-digit number, so tomorrow's list in another order keeps its
history. `leads/` is gitignored and in `.vercelignore`: no list, record or number goes into git
or onto the site. The code is `lib/call_log.js` (tested in `lib/call_log.test.mjs` and
`lib/call_log_after.test.mjs` and `lib/call_log_clear.test.mjs`), `lib/call_log_page.js` and `scripts/call-log.mjs` (tested in `scripts/call-log.test.mjs`).

## The journey, stage by stage (since 2026-10-01)

Hagen's brief that day: at every rung from 1 to 11, find what the customer gets that costs us
nothing at the margin, and build the machine behind it. The audit behind it found the machine had
no idea whether anyone had said yes: every booking became a client, got "You're in" before the
call, nudges off the booking date, and could get move notices the mandate approves after 72 hours.

**The stages** (`engine/src/hubricon_engine/lifecycle.py`, read from rows that already exist):
`booked` (call ahead) · `called` (call passed, no answer recorded) · `agreed` (`retainer_started_at`
set) · `declined` · `churned`. Every automated client email asks `lifecycle.may_send(stage, kind)`.

| Stage | What the machine may send, unasked | What the founder does |
|---|---|---|
| booked | the call prep (what the call is, what to request in Seller Central first, the upload link as an option); the first read if they sent files | take the call |
| called | the first read; the upload link again 3 and 7 days after the call; Recovery Only 14 days after it (Amazon, once) | `hubricon retainer <client>` on a yes · `hubricon declined <client>` on a no |
| agreed | the agreed letter (the Proving Month's first and last day as `monthly.billing_months` counts them, what happens next, dated); the first read with its moves; move notices; the weekly note and Briefs, once approved | `hubricon approve all --show` after the digest |
| declined / churned | nothing; the exit letter and billing letters follow money, not a stage | — |

**What runs where.**
- *Booking.* The call prep is retried on later passes until it goes. A second booking from an
  address that is already a client (a reschedule) is linked, and nothing is re-sent.
- *Uploads.* `/intake` remembers every file (Received / Read / Needs a fix, with what to fix in
  plain words, `lib/intake.js`) and shows the client's own status line: call, files, first read,
  Proving Month dates and first move notices, only dates the code schedules. An upload wakes the
  operator (`workflow_dispatch`) when `GITHUB_DISPATCH_TOKEN` and `GITHUB_DISPATCH_REPO` are set on
  Vercel; the daily digest goes only from the scheduled 13:17 UTC run.
- *The first read* (Issue 001) publishes when the core files are in (Amazon: business report and
  SKU economics; Shopify: orders and products) or a day after the last upload, and names what is
  missing. For a client who said yes, its moves go out in the same pass.
- *Monday.* The sweep drafts a weekly note per agreed client: found, sealed and holding, watching
  (quiet weeks included). From Brief No. 002 the daily issue job drafts and never sends. Nothing
  reaches a client until `hubricon approve` (drafts over ten days old, or whose Record figure has
  moved, are refused unless `--stale`). The digest lists what is waiting.
- *One figure.* Every client surface that says "proven" uses `value.proven_since_day_one`: the
  sum of `record_months` after disputes, or before the first month closes "Measured so far". Billing
  letters carry no cumulative footer.
- *The portal* shows the same figure, each month's real invoice state, leaks named in the client's
  own SKU names and grouped (sealed and holding, called, missed), each move's seal, the Record head,
  a heartbeat (last checked, next check), one quiet line for the freshest warning, a straight-line
  forward line after a month closes (labelled not a forecast), one-click permission withdrawal, and
  a one-page print whose footer carries the full Record head for /verify.
- *Watching.* `alerts.py` flags stock in the 91–180-day bucket that its own sell-through will not
  clear before day 181, with the surcharge that would start (an estimate from the bucket midpoint).
- *Export.* An `access` request is fulfilled by the operator: the zip (`cli.build_export`, now
  with `record_months`, `record_seals` and HOW-TO-VERIFY.txt) is stored at
  `exports/<client>/<request>.zip` and a seven-day signed link goes to the contact email only. If
  storage or email fails, the digest says `Run: hubricon export <client>`.
- *Leaving.* `hubricon cancel [--emailed YYYY-MM-DD]` ends the subscription, marks the client
  churned and opens an exit clock (`data_requests` kind 'exit', seven days); the next pass trues up
  and sends the exit letter once, billed or not, with the export link and "what to keep watching"
  (each leak still held shut in the last closed month, worded as a condition). The digest and
  `hubricon promises` show each refund owed, OVERDUE past seven days.
- *Links.* An upload link opens only `/intake` and a consent link only `/say` (`lib/token.js`);
  rotating upload links spares consent links.
- *Proof anyone can check.* `/verify` checks a Record export in the browser with the same core as
  `scripts/verify-record.mjs` (test-enforced, byte for byte), shows the published head, and finds a
  pasted head or seal in a verified export. It says what the Seal cannot prove yet.
- *Prospects.* `triage.py`'s fact sheet offers only the call and the free course; a TEARDOWN reply
  is answered with both and provisions nothing.

**Waiting on the founder's go** (none is applied or set; each degrades safely without it):

| Item | What it switches on |
|---|---|
| migration `20261001000003_journey_lifecycle.sql` | `declined`, the call-prep and agreed touches (until then the agreed letter waits and `declined` refuses) |
| migration `20261001000004_notes_approved.sql` | the weekly note and the approval gate on Briefs (until then Briefs send as before and the digest warns APPROVAL GATE OFF) |
| migration `20261001000005_exit_and_export.sql` | the exit clock and the private `exports` bucket (if the role cannot create it, make a private bucket `exports` in the dashboard) |
| migration `20261001000006_portal_consents.sql` | the portal's call date and one-click withdrawal |
| migration `20261001000007_token_purpose.sql` | single-purpose links (privacy §5 is true from here) |
| ~~`STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID` in GitHub, then `npm run stripe:setup`~~ done 2026-10-05; Vercel's two Stripe values still wait (see "Stripe, live (2026-10-05)") | billing, refunds and the exit true-up |
| `RESEND_API_KEY` on Vercel | the /learn welcome email (the operator's emails run in GitHub, which has the key) |
| `GITHUB_DISPATCH_TOKEN`, `GITHUB_DISPATCH_REPO` on Vercel | uploads wake the operator |
| ~~Calendly: the confirmation and 24-hour reminder text (below); name the kickoff event with "kickoff"~~ retired 2026-11-28 with the booked call | ~~prep before the call~~ |
| Supabase → Auth → Email Templates: paste `supabase/templates/magic-link.html` | the sign-in email on the design system |
| the inbox routine's prompt: read `fit:q2` as below the band, `fit:a7` as in it | the fit tag survives the new codes |

**Retired 2026-11-28** (Hagen: "get rid of Calendly. It does not have a place on our site anymore.
Not until I get capital."). Nothing books a call now; the two texts below are kept for the record.

**Calendly's confirmation email** (subject `Your call with Hubricon, [Event Date] at [Event Time]`):

> Hi [Invitee First Name],
> Your call is booked: [Event Date], [Event Time] ([Time Zone]), twenty minutes, at [Location].
> We open your own reports together and price, in your browser, what public pages can't show. If
> the arithmetic won't clear our bill at your size, we say so on the call. No card, no contract to
> sign on it.
> **If you sell on Amazon:** 1. Request Fee Preview and Inventory Age in Seller Central today
> (Reports, Fulfillment, Fee Preview; Reports, Fulfillment, Manage Inventory Health). Amazon builds
> both on request, which can take a while. Download each as .txt or .csv. 2. Have your Sponsored
> Products campaign or search-term report, by day, as .csv. 3. Know your landed cost as a % of price
> and the ACoS you aim for; a CSV with a sku and a landed cost works too.
> **If you sell on Shopify:** 1. Be signed in to Shopify admin on the computer you take the call
> from, able to export Products (Products, Export, All products, CSV). 2. Know your landed cost as a
> % of price.
> Nothing is uploaded on the call; it is priced in your browser.
> Another time: [Reschedule Link] · [Cancel Link]
> Hagen, Hubricon

**The 24-hour reminder** (subject `Tomorrow: your Hubricon call at [Event Time]`):

> Hi [Invitee First Name], your call is tomorrow, [Event Date] at [Event Time], twenty minutes:
> [Location]. Amazon: if you haven't yet, request Fee Preview and Inventory Age in Seller Central
> now, so they have time to build, and have your campaign or search-term report, landed cost % and
> target ACoS to hand. Shopify: be signed in to Shopify admin where you take the call, able to export
> Products, and know your landed cost %. Nothing is uploaded on the call; it is priced in your
> browser. Need another time? [Reschedule Link]

## The one-time setup (five minutes, once)

GitHub → repo → Settings → Environments → **Production** → add:

| Secret | Why |
|---|---|
| `INSTANTLY_API_KEY` | Instantly → Settings → Integrations → API keys → v2 key with `all:all`. Outbound is OFF until this exists. Needs the Growth plan or above. |
| `POSTAL_ADDRESS` | A mailing address (PO box is fine). CAN-SPAM requires one in every cold email; the operator refuses to create the campaign without it. It must be real, and it must match the one in `.env` on the founder's machine — the two write different messages. Change it and the live campaign's copy is re-pushed on the next pass; teardowns already drafted keep the address they were built with, so rebuild those. |
| `ANTHROPIC_API_KEY` | Optional. Lets the hourly run answer prospect questions itself instead of waiting up to 2 h for the routine. Same key as `.env`. |
| `ANTHROPIC_WORKSPACE_ID` | Goes with the key above (`wrkspc_…`, shown beside the key in the Console; same value as `.env`). Identity-linked keys are refused without it, and the questions silently wait for the routine. |

The other five secrets (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
`RESEND_API_KEY`, `ALERT_FROM`, `FOUNDER_EMAIL`) are already there from the
sweep.

In Instantly itself: at least one mailbox on gethubricon.com connected with
warmup on. The operator only sends from mailboxes whose warmup is active and
sizes the daily limit to 20 per mailbox (cap 60). Lead lists whose name
contains "Hubricon" are enrolled automatically; SuperSearch is asked for 25
founders a day on top, best effort.

## Two platforms: Amazon and Shopify

Since 2026-09-04 a client sells on Amazon, on Shopify, or on both, and the
same engine reads either. `clients.platform` says which
(`amazon` / `shopify` / `both`); every canonical data row carries a
`channel` (`amazon` / `shopify`) so a brand on both platforms holds the same
SKU twice without the two colliding.

    hubricon platform <client> shopify          # or amazon / both
    hubricon run <client> --channel shopify     # a 'both' client runs once per channel

**The models are channel-blind arithmetic.** A unit is a unit and a fee is a
fee, so margin, elasticity, forecasting, the inventory simulation, ad
response, anomaly detection and the Health Score run unchanged on either
platform. `engine/src/hubricon_engine/channels.py` is the single place the
*mechanics* differ, and nothing else is allowed to test the platform string:

| What | Amazon | Shopify |
|---|---|---|
| Fee stack, in prose | referral, FBA fulfilment, storage | payment processing, shipping labels, apps, 3PL |
| Payout timing (the cash cone) | payable 10 days after the sale (DD+7, 2-day delivery assumed), settled every 14 days, 4 days to the bank; the 14 days Amazon holds on day one counted; ads charged as spent | daily, 4 days from sale to bank |
| Fee cliffs (low-inventory, aged surcharge, peak storage) | priced in | none; the newsvendor still runs |
| Reimbursement recovery | the whole Amazon claims channel | not applicable — no warehouse loses units on your behalf |
| Watched during a price step | Buy Box share | conversion rate |
| The seat | a Seller Central user, four permissions | a staff account (Grow, Advanced or Plus) with a role limited to Orders, Products, Discounts and Analytics reports; no Finance, so payouts come by upload; Meta partner and Google Ads Standard access granted separately |

`margin_results.amazon_fees` keeps its column name on both channels — the
column is older than the second platform. `channels.fee_label()` is what it
is called in front of a client.

**What the client sends.** The upload page reads `clients.platform` and shows
only that platform's cards (`/api/intake` returns it). A Shopify brand sends
its orders export, its products export (unit costs via Cost per item, and the
stock snapshot when the store has a single location), its inventory export
when it has more than one, its payouts export, and its Meta and/or Google Ads
exports. The cost template gained a `fulfillment_per_unit_usd` column: pick,
pack and postage per unit, which no Shopify report itemises and which FBA
sellers leave blank.

**The three Shopify behaviours the intake is built around**, because each one
otherwise costs a client an afternoon and the founder an email:

| Shopify does this | What the page does about it |
|---|---|
| An export sends only what is on screen — a filter or a search silently ships a slice | The primer above the first card says to clear filters first, and so does the onboarding email |
| A dated export never downloads; it is emailed to the exporter *and* the store owner | Same primer. Without it a client waits for a browser download that is never coming |
| `Variant Inventory Qty` is printed only for a single-location store ([Shopify's CSV guide](https://help.shopify.com/en/manual/products/import-export/using-csv)) | A separate `shopify_inventory` card and parser sums Products → Inventory → Export across locations. The products parser now writes no stock row at all for a blank quantity, so coverage cannot read "inventory on file" while the models have nothing |

Three more things make the page cheap to get right: every date input arrives
prefilled to the window its card asks for (`data-window="months:6"` /
`"days:90"`); the orders card repeats, so a store whose six-month export
exceeds the 50 MB cap can send a month per row and land identical rows; and
the browser reads each picked file's header and checks it against the same
required columns the parser will demand. A file on the wrong card is named
and blocked before upload rather than discovered a day later — the four lists
that has to keep in step (parsers, `/api/intake`, the check constraint, the
page's cards and signatures) are held together by
`engine/tests/test_intake_page.py`.

**Customer data.** A Shopify orders export carries the customer's name, email
and address, because that is how the platform stores an order. The parser
reads eleven fields from it (order name, email, financial status, created and
cancelled dates, refund total, and each line's SKU, name, quantity, price and
discount) and writes a per-SKU monthly aggregate plus one row per order with a
customer code: SHA-256 of the lower-cased email joined to the account's
identifier, a pseudonym used only to count repeat orders. The email itself and
every customer name, address, phone or payment detail is never written to the
database. The privacy page says exactly this; deleting the email column costs
only the repeat-customer measure.

**Where the platform comes from.** Until 2026-11-28 the site's application gate asked "Where you
sell" and rode the answer along on the Calendly booking; the operator read
it (`onboarding.platform_from_answers`) and wrote it when it provisioned the
client. A stated answer beats the column default, but never overwrites a
platform someone set by hand. A prospect the harvest found on a Shopify store
is provisioned as Shopify when they reply TEARDOWN, so nobody is ever sent
Seller Central instructions for a store they do not have.

## The free lead harvest (runs on the founder's machine; Amazon steps off since 2026-10-01)

`hubricon harvest` builds the same rows the paid seller databases sell, from
public pages: Amazon Best Sellers lists → product pages (brand, seller id,
rank, price, weight) → the seller profile every professional seller has had
to publish since 2020 (business name, address, country) → the brand's own
site (published contact address, founder's name). GROWTH.md has the
reasoning and the other free channels.

It has to run from a home connection: Amazon answers datacenter ranges
(GitHub Actions included) with a captcha. **Since 2026-10-01 the Amazon steps are off**:
Amazon now answers automated reads with "Continued access by an unauthorized AI agent
violates Amazon's Conditions of Use", so `harvest all`, `crawl`, `listings`, `profiles`
and `requalify` print that and stop (harvest/fetch.py `AMAZON_OFF`); a licensed source
wired into the harvest is what turns them back on. Since 2026-10-03 the founder's machine
is a Linux desktop: `install` writes a systemd user timer there (scheduling.py; on a Mac
it is still the launchd agent). Once a licensed source exists:

```
cd engine
uv run hubricon harvest install        # systemd user timer (launchd on a Mac): 06:10 and 18:10
uv run hubricon harvest all --max-products 40   # first pass by hand, watch it work
uv run hubricon harvest status
```

It runs twice a day (06:10 and 18:10). Each run reads four rotating
categories two levels deep (Kitchen → Bakeware → Muffin Pans is where
$3M–$20M brands rank; page 1 of Kitchen is the giants), up to ~250 product
pages at 7–12 seconds apart, the profiles of the third-party FBA sellers it
found, then the sites of the US founder-run brands among them. About an
hour a run. The pace matters: on 2026-09-03 about 180 Amazon requests in
35 minutes drew captchas, and the run stops for the rest of the day at the
second captcha. Sellers whose profile could not be read that day carry no
country and are neither enriched nor pushed until a later crawl of their
category fills it in. Rows land in
`harvest_sellers` as `candidate` → `enriched` (has an address) → `pushed`
(in the Instantly list "Hubricon harvest (auto)", which the hourly operator
enrolls like any other Hubricon list). Skips are recorded with a reason:
`skip_non_us`, `skip_reseller` (three brands or reseller wording),
`skip_size` (a single listing bigger than the $20M ceiling), `no_website`,
`no_email`. Leads without a found person are addressed "Hi <Brand> team".

Pushing needs the Instantly key. If it is in the root `.env` the founder's machine pushes
at the end of its run; if not, the hourly operator (which has it) pushes
whatever is `enriched` on its next pass. Either way nothing is contacted
twice: Instantly skips addresses already in the workspace, and the campaign
stops for the whole company on any reply.

Knobs (env): `HARVEST_MAX_PRODUCTS` (250 per run), `HARVEST_CATEGORIES_PER_RUN` (4),
`HARVEST_DEPTH` (2), `HARVEST_SUBCATS` (6 child lists per level),
`HARVEST_MIN_MONTHLY_REVENUE` (2500, estimated, below it a row waits),
`HARVEST_MAX_ASIN_MONTHLY_REVENUE` (300000: one listing above it means a
brand past the $20M ceiling; the first pass showed $600k let Unilever-scale
brands through), `HARVEST_PUSH_LIMIT` (40). Sellers of record that are a
conglomerate or an aggregator (Nestlé, Pattern, Thrasio…) are skipped by
name, and child-category lists are read before a category's page 1, where
the giants sit.
**Size is judged by the seller's own feedback count** (since 2026-09-03):
the profile page shows "N ratings in the last 12 months"; buyers rate the
seller on roughly one order in five hundred, so the count tracks the whole
account. Band `HARVEST_MIN_RATINGS_12MO`–`HARVEST_MAX_RATINGS_12MO`
(100–5,000 ≈ $0.5M–$40M a year; Gorilla Grip shows 8,703, MED PRIDE
10,609, a $2M brand ~200) plus a lifetime cap of 80,000. Listing-level
estimates alone let $100M brands through because one listing under the
ceiling says nothing about the other two hundred.

```
uv run hubricon harvest requalify      # re-read live profiles of pushed/enriched/candidate rows with today's band
uv run hubricon harvest prune          # skip_* rows still in Instantly → deleted there (the operator does this hourly)
uv run hubricon harvest wayback        # second source: archived seller profiles, no Amazon request (below)
uv run hubricon harvest listings       # profile-only sellers: read the storefront, keep two live listings (rank, price, weight)
uv run hubricon harvest shopify        # third source: Shopify stores, no Amazon request at all (below)
```

**The named owner comes from SuperSearch, not the website.** Public pages
give a brand's role inbox (hello@, info@), which the campaign gate treats as
a support queue and routes to the founder lane. The brand is the qualified
part, so the operator asks Instantly's SuperSearch for the Founder/Owner/CEO
at exactly the pushed brands' domains (`domains` filter, one lead per
company, verified work email) into the list "Hubricon harvest owners (auto)",
which enrolls like any Hubricon list. `HARVEST_OWNER_LOOKUPS_DAILY` (50)
caps the Instantly lead credits spent a day; each row is asked about once
(`person_source = supersearch:requested`). Rows that never get a named owner
stay in the harvest list for the founder lane.

**Which categories pay, measured 2026-09-04** (share of sellers found that
became a lead): Baby 20% · Beauty & Personal Care 16% · Automotive 12% ·
Home & Kitchen 11% · Health & Household 10% · Kitchen & Dining 9% · Patio,
Lawn & Garden 8%. Office Products, Tools & Home Improvement and Computers
produced nothing from 37 sellers between them, and a 125-page crawl of
Computers returned 6 candidates against Kitchen's 9 from 34 pages. Computers
and electronics are dominated by offshore sellers and resellers. Crawl the
top of that list; the others are not worth the page budget.

**What the archive is worth, measured 2026-09-04.** Best Sellers turns 204
sellers into 34 leads (17%); the archive turns 1,503 into 27 (1.8%). Roughly
20 Amazon pages buy a lead through Best Sellers. `harvest profiles`, which
reads a live profile for each seller id the archive knows (one page per
seller, the cheapest possible), came out at ~120 pages per lead because the
population is dormant accounts and resellers. The archive indexes whoever
got captured, not whoever is trading. Spend the day's Amazon budget on Best
Sellers.

**Second source, the Wayback Machine.** The Internet Archive holds ~1,800
captures of `amazon.com/sp?seller=…` from 2021 on, each with the storefront
name, business name and address, country and feedback counts. `hubricon
harvest wayback` reads them from web.archive.org (three fetchers, ~2
requests a second, never Amazon) into `harvest_sellers` with `source =
'wayback'`; the storefront name stands in for the brand and the size
estimate comes from the feedback count, so the row still has to earn a live
website and contact address in `enrich`. The CDX listing is saved at
`~/.hubricon/harvest/wayback-sellers.cdx`; delete it to re-list.

**Third source, Shopify stores.** Amazon is the adversary; Shopify is not.
Every store serves `/meta.json` (name, city, province, country, currency,
primary domain) and `/products.json?limit=250` (every product, its vendor,
type, variants, prices, weights and dates), and the contact and legal pages
it must publish carry the address and often the founder's name. `hubricon
harvest shopify` walks that chain into `harvest_sellers` with `platform` and
`source` both `shopify`; `harvest all` runs it after `listings`, fenced so an
archive outage costs a log line and not the night's Amazon work.

**Where the stores come from (`--source`, default `search`).** Shopify's own
consumer marketplace, shop.app, lists brands that are paying, trading Shopify
merchants, and search engines index those pages next to the brand's own
domain. So the pass runs `site:shop.app <category>` over a rotating category
list, takes the brand domains out of the results, and asks each one for
`/meta.json`. A domain that answers is a live Shopify store, and it has its
own domain — which is the difference between a lead we can write to and
`hello@…myshopify.com`, which bounces.

`--source archive` is the old path: the Wayback listing of myshopify.com
homepages. It is kept because it costs nothing, but it is close to worthless.
A store that succeeds buys a domain, so the archive captures that instead and
the myshopify index keeps the dev stores, the abandoned shops and the hobby
projects. Reading five of its handles on 2026-09-04 produced no lead with both
a size estimate and a real inbox; the same day, five category searches produced
four live US stores at their own domains from twenty-three probed candidates.

What a live pass actually does, measured on 2026-09-04:

- **It must go through Chrome.** Every `/meta.json` and `/products.json`
  fetched with a plain urllib session answered **429** — large stores and
  small, custom domains and myshopify ones alike — while the same URLs
  returned their JSON in headless Chrome from the same connection. It is the
  Amazon lesson again: the client is fingerprinted, not just the pace. The
  fetcher takes `chrome_hosts`, and the Shopify pass passes `("",)` so every
  host goes through Chrome. About six seconds a page, so a store's four or
  five pages take under a minute.
- **Chrome hands back the DOM, not the bytes.** `--dump-dom` wraps JSON in
  `<pre>…</pre>` with the entities escaped, so `shopify.json_payload` unwraps
  that before parsing. A password page or a React app is not a payload and
  returns None.
- **The catalogue is read from the myshopify host.** A headless storefront
  (Hydrogen/Oxygen) serves a React app at its own domain, so `/products.json`
  there answers with HTML — thehydrojug.com did exactly that, while
  hydrojug.myshopify.com returned all 250 products. The brand's own domain is
  still the row's website and where the contact pages are read.
- **The primary domain can be the checkout host.** That same store reports
  `checkout.thehydrojug.com` in meta.json; `store_domain` strips the label so
  the founder-lane email never points at a checkout.
- **The archive is read with plain HTTP, the stores with Chrome.** They are
  two fetchers on purpose. `store_fetcher()` routes every host through Chrome,
  and Chrome answers web.archive.org's plain-text page count with its viewer
  (`<pre>42897</pre>` instead of `42897`), which reads as zero pages — the
  first live run listed nothing at all for exactly this reason.
- **Discovery samples the archive, it does not sweep it.** The Wayback CDX
  index of `*.myshopify.com` homepages runs to **42,897 pages**, sorted
  alphabetically: page 0 is `0-5-yas-…`, page 200 is `0c2e44-cb`. Reading the
  first N returns nothing but Shopify's own generated dev stores, so the pass
  spreads its page budget across the whole index and drops handles that are
  blobs rather than names (`ctq2ua-gn` out, `ruggit-collars` in). Ask for the
  page count on its own: add `fl=` or `collapse=` and the archive answers
  `- -` instead of a number. The listing is cached at
  `~/.hubricon/harvest/shopify-stores.cdx`; delete it to re-list.

**A store with no custom domain is not a lead.** `myshopify.com` has an MX
record, so a guessed `hello@<store>.myshopify.com` passes every cheap check
and hard-bounces. Such rows are `no_email`, never `enriched`. The push's
revenue floor would have caught them anyway (they carry no revenue estimate),
but bounces are the one cost a two-month-old sending domain cannot absorb, so
the guess is refused at the source.

Two things are **not** calibrated, and the founder owns them:

- `HARVEST_SHOPIFY_ORDERS_PER_REVIEW` (50) is a guess, unlike the Amazon
  `REVENUE_PER_RATING` figure which was checked against named brands. The
  whole `$500k–$40M` band rides on it. Check ten stores of known size and
  adjust before pushing anything to Instantly.
- **Many stores publish no review count.** The size estimate comes from
  `aggregateRating` in a product page's JSON-LD, and a store whose review app
  renders client-side has none — HydroJug, a brand far above the ceiling, came
  back with no estimate at all. As on the Amazon side an unknown never
  disqualifies, so such a row stays a candidate with no size on it and waits
  in the founder lane rather than entering the campaign. Read the note before
  writing to one.

Knobs (env): `HARVEST_SHOPIFY_LIMIT` (120 stores a CLI run),
`HARVEST_SHOPIFY_CDX_PAGES` (40 index pages sampled), `HARVEST_SHOPIFY_SAMPLE`
(3 product pages a store), `HARVEST_SHOPIFY_ORDERS_PER_REVIEW` (50),
`HARVEST_SHOPIFY_MIN_ANNUAL` / `HARVEST_SHOPIFY_MAX_ANNUAL` (500,000 /
40,000,000), `HARVEST_RUN_ALL_SHOPIFY` (60 stores per scheduled run).

The founder lane's hook changes with the platform: an Amazon seller gets the
FBA weight band, a Shopify brand gets the USPS/UPS one ("ships at 17.2 oz; the
1-lb band ends at 16 oz, so every unit pays the 2-lb rate"). `hubricon
outreach` picks the right one from the row's platform, and the verify
checklist points at the store's own product and contact-information pages.
`harvest requalify` and `harvest listings` skip Shopify rows: there is no
Amazon profile or storefront to re-read.

Parsed pages are cached in `~/.hubricon/harvest` for 30 days, so a re-run
costs only what is new. If Amazon starts answering with captchas the run
waits ten minutes once, then stops for the day; the digest says so.

**Amazon pages went through the machine's own Chrome** (2026-09-03 to 2026-10-01, when the Amazon steps were switched off; on the Linux desktop it finds a system Chrome or Playwright's Chromium). Amazon
fingerprints the client, not just the pace: a plain Python session drew a
captcha on its second product page while the same pages loaded cleanly in
headless Chrome from the same connection. The fetcher runs one headless
Chrome process per Amazon page (`--dump-dom`, private profile under
`~/.hubricon/chrome-profile`, ~6 s a page) whenever Chrome is installed;
every other host stays on plain HTTP. `HARVEST_AMAZON_CLIENT=urllib` turns
it off, `HARVEST_CHROME=/path` points at another binary.

Amazon's conditions of use discourage automated access. The harvester reads
public pages at a human's pace from a home connection, never pushes through
a captcha, and never runs from a datacenter. That is the whole risk posture;
the founder owns it.

## Sourcing Shopify leads: `hubricon source`

The harvest finds companies on Amazon. `hubricon teardown` models a Shopify
store and writes the email. What was missing between them was a way to *find*
Shopify stores at any volume: `harvest shopify` runs six Bing searches against
`site:shop.app` and samples a Wayback index of `*.myshopify.com` homepages,
about 120 stores a run with every page through Chrome at six seconds each.

`hubricon source` is the funnel in front of that. Three narrowing stages, and
only the first is genuinely unlimited:

```
DISCOVERY        Tranco top-1M -> DNS -> HTTP     free
QUALIFICATION    ~2% survive                      free
CONTACT          ~40% of those resolve            free, and honest about the rest
```

```
cd engine
uv run hubricon source discover --limit 2000    # domains -> live Shopify stores
uv run hubricon source qualify --limit 200      # catalogue, stack, score
uv run hubricon source contact --limit 60       # a named person, published address
uv run hubricon source sheet                    # -> Google Sheet + leads.csv
uv run hubricon source push --dry-run           # -> Instantly holding pen
uv run hubricon source promote                  # -> harvest_sellers, for the teardown
uv run hubricon source all                      # all of the above, one pass
uv run hubricon source status
uv run hubricon source install                  # systemd user timer (launchd on a Mac): 07:40 and 19:40
```

### Nothing here sends anything

This lane exists to fill a sheet and a list, not an outbox, and that is
enforced rather than intended. `outbound.enroll_from_lists` enrols **any**
Instantly list whose name contains `INSTANTLY_LIST_MATCH` (default `hubricon`)
into the live campaign, and the hourly operator runs with `COLD_DRY_RUN=false`
— so a list called "Hubricon sourcing" would start cold-emailing strangers
within the hour. Four fences, each with a test in `tests/test_sourcing.py`:

1. The list is named **`Sourcing holding pen (manual enroll only)`**. No
   "hubricon" token, so the enrolment cannot match it. It is a constant in
   `sourcing/push.py`, not an environment knob.
2. `push` re-reads the name Instantly reports and raises `WouldEnroll` if it
   has been renamed to something enrollable. A rename becomes an error.
3. Only `add_leads(list_id=…)`. `campaign_id` is never passed and `create_lead`
   — the per-prospect dispatch path — is never called from this package.
4. Only `published`, non-role addresses are pushed at all.

`promote` writes rows into `harvest_sellers` at **`candidate`**, not
`enriched`, because `harvest/run.py::push` selects `enriched` and pushes it to
the auto-enrolled list. From there a teardown is built as a `draft` and goes
through `hubricon teardown review` / `approve` like every other one.

It does **not** overwrite a skip. `promote` re-reads the store through
`harvest/shopify.py::read_store`, and where that returns `skip_reseller`,
`skip_non_us` or `skip_size`, the verdict stands and the store is not promoted —
its judgement is the one the cold engine trusts, not this package's score. The
first live run wrote `candidate` unconditionally and promoted Boston Scally,
which `read_store` had just rejected as a multi-brand catalogue; that is
laundering a reseller into the prospect table on our own say-so, and the two
classifiers disagreeing is information rather than something to paper over.

### Where the domains come from

**Not the Meta Ad Library**, which LEAD_SOURCING.md ranks first. Meta's own
`ads_archive` documentation: *"Ads that did not reach any location in the EU
will only return if they are about social issues, elections or politics."*
`ad_type=ALL` — ordinary product ads — is an EU-only dataset, and
`COLD_SUPPRESSED_JURISDICTIONS` suppresses EU/UK/EEA/CH entirely for want of a
documented legitimate-interest basis. The only geography the API covers is the
only one we will not write to. There is no free ad-spend signal on this
platform; the app stack stands in for it.

**Not Common Crawl** either. Free to read, but the columnar index wants Athena
(billed per query) or a local pull in the hundreds of gigabytes, and what comes
back is a domain with no size signal at all.

**Tranco plus DNS**, measured 2026-09-05. Every Shopify store on its own domain
either resolves into `23.227.38.0/24` or CNAMEs `www` to `shops.myshopify.com`
— `allbirds.com` → `23.227.38.32`, `gymshark.com` → `23.227.38.65`. The Tranco
top-1M is a free download, a million DNS lookups is minutes of concurrency, and
**not one request touches a store**. The rank is not a by-product: it is the
traffic proxy that a bulk web crawl cannot give, and it carries most of the
weight in the score.

DNS is precise but not complete. A store behind Cloudflare or Vercel shows its
proxy instead (`ridge.com` → `104.20.21.75`, `bombas.com` → `76.76.21.21`, both
real Shopify stores), so a second pass asks `/meta.json` — one request that
settles both "is this Shopify" and "what is the myshopify handle", which is the
row key everywhere downstream. `--source search` still runs the shop.app route,
which reaches brands Tranco's ranks never see.

**Where in the ranking the stores are**, measured 2026-09-07 over the full
top-1M, 600 domains sampled per band, DNS only:

| rank band | Shopify | what is in it |
|---|---|---|
| 1 – 10,000 | 0.00% | Google, Microsoft, the CDNs. Nothing. |
| 10,000 – 50,000 | 0.50% | Toys R Us, Native Instruments — brands, not DTC |
| 50,000 – 150,000 | 1.00% | Smartwool, Orthofeet |
| 150,000 – 400,000 | 2.83% | Scotch & Soda, Storelli |
| 400,000 – 1,000,000 | 4.50% | the long tail, and increasingly non-US |

So the head of the list is waste and the tail is mostly foreign, and the window
(`SOURCING_RANK_FROM` / `_TO`, 20,000–600,000) is where a US brand doing
$3M–$20M can rank. Extrapolated, the whole list holds roughly **35,000
Shopify stores**. A live pass over ranks 150,000–210,514 returned **1,250 stores
from 40,000 domains** and did not touch one of them to do it.

A cursor in `operator_state` (`sourcing.tranco_cursor`) remembers where the last
pass stopped, so successive runs walk down the ranking instead of re-probing the
head; it wraps to the top of the window when it runs off the end, because the
list is rebuilt daily and a store that was not there in March is there now.
**Every DNS hit is written as a row**, not just the ones a pass has HTTP budget
to probe — the first live run kept 25 of 1,250 and moved the cursor past the
rest, which would have lost them for good. The unprobed rows carry no handle and
`qualify` fills it in when it reaches them.

### Plain HTTP first, Chrome only on a refusal

`harvest/shopify.py` sends every Shopify request through Chrome, on the
strength of a 2026-09-04 pass where every plain `/meta.json` answered 429.
Re-measured 2026-09-05 across seven stores and three user agents — a browser
UA, a named bot UA, and `Python-urllib/3.12`:

| store | meta.json | products.json |
|---|---|---|
| allbirds.com | 200 | 200 |
| brooklinen.com | 200 | 200 |
| drinkolipop.com | 200 | 200 |
| gymshark.com | 404 | 403 |
| ridge.com | 403 | 403 |
| bombas.com | 429 | 429 |

The agent made no difference anywhere and the store made all of it: what
refuses is the edge in front of the store, and what answers answers anything.
So `sourcing/fetch.py` tries plain HTTP and escalates only on a refusal — a 404
is not a refusal and does not spend a browser launch. Shopify's own robots.txt
disallows neither endpoint (checked the same day), and the pass runs at one
request a second per host with a contact URL in the agent string.

### The score, and the fact that it is not calibrated yet

Free signals only, weighted, in `sourcing/score.py`: Tranco rank band, the paid
apps the storefront loads, catalogue depth and vendor coherence, median price,
Shopify Plus artifacts, catalogue velocity, and the existing review-based
revenue estimate. The stack is the interesting one — nobody installs Elevar or
Northbeam without media spend worth attributing, or Attentive without a list
worth texting, so a monthly invoice is a spend proxy in a way a free theme with
no apps is a spend proxy in the other direction. Allbirds returns Elevar,
Attentive and Yotpo from one homepage fetch; Gymshark returns Rebuy.

**Read past the first page of the catalogue.** Shopify caps `/products.json` at
250 products, and reading one page made every large catalogue look like exactly
250 items — which silently disabled the best junk filter available, since the
scorer throws out a catalogue over 800 SKUs as a supplier feed and nothing could
ever reach 800. `SOURCING_CATALOG_PAGES` (4) fixes it, and only stores that
filled the first page cost more than one request. It paid for itself on the
first re-run: `donsfurniture.com` had scored 74 and qualified on a truncated
count, and reads as 1,000+ products and disqualified once the pages are read.

**The country is asked first, before a catalogue page is read.** The engine is
US-only and the cold engine suppresses EU/UK/EEA/CH, so a non-US store is not a
prospect at any score — and the deeper Tranco bands are full of them. Without
that gate the scorer put `oglmove.com`, a Hong Kong store, at 76 and a whole
contact pass was spent on a company we can never write to. An *unknown* country
still never disqualifies, the same rule the harvest applies; `promote` catches
those when it re-reads the store.

**Two numbers are guesses and the founder owns them.** `SOURCING_MIN_SCORE`
(55) and the rank bands in `score.py` have never been checked against a labelled
set. Do that before trusting a single lead:

```
uv run hubricon source calibrate --file labels.csv   # csv of domain,good
```

It prints precision and recall at each threshold. Recall is cheap here — there
are always more domains — so take the threshold whose *precision* is
acceptable. The same afternoon should settle
`HARVEST_SHOPIFY_ORDERS_PER_REVIEW` (50), which this pass inherits and which
the Shopify section above already flags as an uncalibrated guess the whole
$500k–$40M band rides on.

### Contact: published only, and role inboxes never

Two rules, both of them decisions rather than code:

**A guessed address is never sent to.** Shopify merchants overwhelmingly run
Google Workspace with catch-all, so `dana@brand.com` is accepted by the domain
whether or not anybody reads it, and every free check — syntax, MX, disposable
lists — passes it. Paid verification is the only thing that separates a real
mailbox from a catch-all and there is none in this build, so a guess is stored
with `email_confidence = 'pattern'`, written to the sheet marked "do not send",
and refused at the push. It is there so a future batch verification has
something to verify.

**A role inbox is founder-lane inventory, not campaign inventory.** The
2026-09-03 decision stands: `info@`, `hello@` and `support@` reach a
customer-service queue and are never cold-emailed. They still go on the sheet,
with `sendable = no` and the reason, because a qualified brand is worth ninety
seconds of a person's time even when the crawler could not find its owner.

A store with no custom domain is refused at the source: `myshopify.com` has an
MX record, so a guess there resolves and hard-bounces, and bounces are the one
cost a two-month-old sending domain cannot absorb.

### The Google Sheet

One Apps Script web app, no GCP project and no service-account key. Paste
`scripts/sheet-sync.gs` into the sheet (Extensions → Apps Script), deploy it as
a web app with **Execute as: me** and **Who has access: anyone with the link**,
and put the URL and the shared secret in `.env` as `SOURCING_SHEET_URL` /
`SOURCING_SHEET_SECRET`. Rows upsert on `domain`, so re-running refreshes the
sheet rather than duplicating it. `~/.hubricon/sourcing/leads.csv` is written
every pass regardless, so a webhook that is not set up yet never loses a run.

If the engine reports "answered HTML rather than JSON", the deployment has the
wrong access setting — that is the one setup slip worth knowing about.

### One new finding: `permanent_discount`

Shopify rows had two detectors and in practice one: `carrier_band_edge` only
fires above a pound, and `price_cut_no_rank_gain` needs history these rows
rarely have. So most sourced stores would have produced no teardown at all,
and sourcing more of them would have changed nothing.

`/products.json` publishes `compare_at_price` beside `price`, so when a store
lists a product at $32 against its own $45 anchor, the $13 is arithmetic rather
than estimation — no rate card required, which makes it the cheapest honest
finding on the platform. It fires only when most of the catalogue is priced the
same way (one discounted product is marketing; a whole shelf is a price), and
its confidence turns on price history: three readings of the same price a
fortnight apart earns the word "permanent", and until then the finding sits
below `COLD_MIN_CONFIDENCE` and `select` will not send it. `compare_at_price`
is now stored on `harvest_products` and the observation rows accrue on every
pass, so the fortnight starts the first time a store is promoted.

**`price_ladder_gap` was not built.** A gap in the price ladder is real and
visible in one API call, but the dollars behind it are counterfactual AOV,
which no published rate card prices — and `cold/findings.py` refuses anything
it cannot price, so the finding would have been generated and then rejected
every time. The gap is on the sheet as `ladder_gap` instead, where it is a hook
for a person rather than a claim from a machine.

## The cold engine: `hubricon teardown`

The founder lane's old hook was an ounce count — "your listing is 0.6 oz over an
FBA band" — with no dollar attached to it. A seller cannot act on an ounce. The
cold engine prices that ounce off Amazon's published fee schedule, puts the
arithmetic and its chart on a page at `hubricon.com/t/<token>`, and writes the
email that links to it. Same free lead source, a teardown instead of a hint.

### The division of labour: you find them, the engine writes to them

The crawl finds companies. It does not find *people*: a thousand harvested
sellers yielded two named owners, because a founder's name lives in a sentence
on an About page, or on LinkedIn, or nowhere. That was the binding constraint on
this whole lane, and it is the one thing a person does in ninety seconds and a
crawler cannot do at all.

So the split is: **you find the lead, the engine does everything after it.**

```
hubricon teardown add holtzleather.com
hubricon teardown add holtzleather.com --email nora@holtzleather.com --first-name Nora
hubricon teardown add --file leads.csv          one per line: domain, email, name
pbpaste | hubricon teardown add -               straight from the clipboard
```

A lead is a domain, or an Amazon seller id. With an address and a first name if
you found them — which is the whole point, and which lets the engine skip the
enrichment guesswork that gets addresses wrong. The file is forgiving: commas or
tabs, a header row or not, columns in any order, `#` comments, blanks. A company
listed twice is one lead. A line it cannot read is reported, not fatal.

What happens then, in about twenty seconds a store: it resolves the domain to
the store behind it, reads the catalogue and the contact pages, writes the same
rows a crawl would have written, models every listing, and leaves a teardown in
the review queue. A live run of two pasted domains read 308 products and
produced a sendable teardown.

This is cheaper than crawling in every sense. One store is three or four
requests against a host that does not fight you, instead of a day of Best
Sellers pages against one that does. Nothing needs the founder's machine to be awake on a
schedule, and nothing gets fingerprinted.

### The one command

```
cd engine
uv run hubricon teardown
```

Builds whatever is buildable and then shows what is waiting, split into what is
ready to send and what needs ten minutes of looking first. Then:

```
uv run hubricon teardown review              read them one at a time, decide s/n
uv run hubricon teardown show <id>           one in full: the email and the page URL
uv run hubricon teardown open <id>           the page exactly as the prospect sees it
uv run hubricon teardown name <id> --first-name Dana --email dana@brand.com
uv run hubricon teardown approve <id>        publishes the page; the URL goes live
uv run hubricon teardown add <domain>        a lead you found: fetch, model, queue
uv run hubricon teardown sent <id>           after you send it, by hand, from your mailbox
uv run hubricon teardown stats               the gate: how often it stays silent, how often you keep it
```

Nothing here sends an email. `sent` records that you did, which is what makes
the ninety-day and three-touch rules real — a hand-sent email nobody wrote down
is a prospect the automated lane will mail again next week.

`POSTAL_ADDRESS` has to be in `.env` on the founder's machine as well as in the GitHub
environment. CAN-SPAM requires it in the message and the engine refuses to draft
without one.

### Sending: Instantly does it, on both warmed domains

Approved teardowns go out through Instantly, in their own campaign —
**"Hubricon — Profit Teardown (per-prospect)"** — beside the existing one. It is
where both warmed domains already live, and COLD_ENGINE.md §2.4's three
requirements (domain rotation, per-domain daily caps, automatic pause on bounce
or complaint) are things Instantly already does. A second dispatcher would mean
warming domains twice and reconciling two records of who was contacted.

**That campaign's subject and body are a single merge field each.** The bytes a
prospect reads are the bytes you approved. A campaign holding fixed prose with
numbers merged into it would put a second author between the finding and the
inbox, and any divergence would be invisible until a stranger read it.

```
uv run hubricon teardown send --dry-run     who would go, and what they would get
COLD_DRY_RUN=false hubricon teardown send   dispatch now, from this machine
```

You do not have to run it. **The hourly operator dispatches every approved
teardown on its own pass**, because it is the thing that holds
`INSTANTLY_API_KEY` — the `.env` on your machine does not. So the loop is: `add` the leads,
`review` them, `approve` the ones you want, and the next hourly pass sends them.

`COLD_DRY_RUN: "false"` is set on that job in `operator.yml`, and it has to be:
the flag defaults to on and is checked once per teardown, so without it the
campaign is created, the mailboxes are synced, the caps are right, and every
approved teardown is denied one at a time — a lane that looks healthy and sends
nothing. It was exactly that for the first hours it existed. On the founder's machine the flag
is still on by default, which is why `teardown send` there needs it spelled out.

Caps: `COLD_PER_MAILBOX_DAILY` (default 30) times the number of mailboxes past
warmup. Two mailboxes is 60 a day, which is the number you are aiming at. Add
mailboxes and the ceiling rises with them; the campaign's sender list and limits
are re-synced on every pass, so a mailbox that finishes warming is used without
anyone touching anything.

Every lead still goes through `can_contact` immediately before it is pushed. A
teardown that fails keeps its approved status and is reported in the digest
rather than silently skipped — you decided to send it, so the reason it could
not go is something you need to see.

### What it will and will not claim

Five detectors, all computed from pages the seller published themselves:

| Finding | The claim | Where the dollars come from |
|---|---|---|
| `price_band_edge` | a listing at $10.49 nets less than the same listing at $9.99 | the 2026 schedule prices every weight band three times, by sale price; crossing $10 costs 82c–$1.01 a unit |
| `size_tier_edge` | one dimension over the small-standard envelope moves every unit to large-standard rates | the two tiers' fee at that weight |
| `dim_weight_overage` | past a cubic foot the fee is set by the box, not the product | the fee at dimensional weight against the fee at real weight |
| `fee_band_edge` | the published item weight is already over a band edge, before Amazon's packaging | the band step on the schedule |
| `price_cut_no_rank_gain` | a price cut that bought no rank | the cut, net of the referral fee |
| `carrier_band_edge` (Shopify) | a parcel over a pound is billed at two | USPS Notice 123, zones 1–8 |

`price_band_edge` is the strongest and needs nothing but the price the seller
set: two published rates and their own listing. `fee_band_edge` is the honest
version of the old hook — a product page publishes the *item* weight and Amazon
bills the *packed* weight, so the engine says the unit is **at least** in the
band above and prices the step conditionally, rather than asserting a band it
cannot see.

**Roughly half of prospects should produce nothing.** `hubricon teardown stats`
prints that rate and says so when it looks wrong. Sending nothing is a correct
output; a wrong number sent to a $5M seller costs more than the channel earns,
and this ICP talks to each other constantly.

### The rate card

Every dollar the engine claims comes from one table.

```
uv run hubricon teardown ratecard
```

prints it beside its effective window and tells you where to check it. It is the
2026 US non-peak schedule, 15 Jan – 14 Oct, plus the 3.5% fuel surcharge that
started 17 April. **On 15 October the peak card takes over and this one goes
stale**: the engine stops pricing anything and says so rather than quoting a low
number. Update `engine/src/hubricon_engine/cold/priors.py` and it starts again.

### Shopify: the pound, not the ounce

**A claim this business was making stopped being true on 12 July 2026.** Until
then USPS Ground Advantage priced 4, 8, 12 and 15.99 oz separately, and the
Shopify hook quoted those tiers. On that date USPS collapsed all four into one:
at published Commercial rates every parcel under a pound now costs the same
within a zone, whatever it weighs. "You are 1.5 oz over the 8 oz band" is a
false statement about a stranger's business, so those edges are gone from
`harvest/shopify.py` — which removes the sentence from `hubricon outreach` and
the cold engine at once, since both read the same list.

What survives is larger, because USPS rounds anything over a pound up to the
next whole pound. A parcel at 16.5 oz is billed at **two** pounds; the same
parcel at 15.9 oz is billed at the flat sub-pound rate. That step is **96¢ to
$4.47** — the range is the spread across zones 1 to 8, and the teardown page
draws all eight rather than averaging them, because a brand's zone mix is not
public and guessing at it is the one thing worth refusing.

The card is USPS Notice 123 Commercial prices (`pe.usps.com`), effective
2026-07-12, in `cold/priors.py`. Commercial rather than Retail because that is
what a brand buying labels through Shopify Shipping or Pirate Ship pays; Retail
is two to four dollars dearer and would overstate every claim. The 48 oz edge
and above needs the 4 lb row, which is not on file, so it stays unpriced and is
never sent.

Shopify rows usually carry no volume estimate — the harvest reads a catalogue,
not a sales rank — so those findings stand on the per-unit number alone,
gated by `COLD_MIN_PER_UNIT_ONLY_USD` (default 50¢) instead of the monthly floor.

### Price history, for free

`harvest_products` holds one row per listing and the crawl overwrites it, so
last week's price is gone — which is why the price-history detectors normally
need a paid provider. Since 2026-09-04 every crawl also appends what it saw to
`harvest_product_observations`, one row per listing per day. The twice-daily
passes therefore build the price and rank series a subscription would have sold
us, and `price_cut_no_rank_gain` starts firing about a fortnight after the first
run. Nothing to configure; it happens on every `hubricon harvest`.

### Guardrails

`cold/compliance.py` is the only path to a send, and a send object cannot be
constructed without a clearance from it — a caller who forgets the check gets an
exception rather than a delivered email. It checks, in order: `COLD_DRY_RUN`
(on by default), an address, not one of ours, the global `suppressions` table,
jurisdiction (EU/UK suppressed — no documented legitimate-interest basis yet),
a postal address, ninety days and three touches per prospect, and the per-domain
daily cap.

```
uv run hubricon teardown suppress someone@brand.com --reason "replied: remove me"
```

honours an objection immediately, across every lane.

### The gate this is at

COLD_ENGINE.md Phase 3: the founder sends fifty by hand from his own mailbox and
handles every reply.

**Phase 4 is not happening this quarter.** It needs three to five dedicated
sending domains warmed for three weeks before the first send, and never
hubricon.com or gethubricon.com — those carry client mail. The founder's call on
2026-09-04 was not to register them this quarter, so the cold lane stays
hand-sent: `hubricon teardown` builds and `sent` records, and nothing in the
repo dispatches. The dispatch code, domain rotation and bounce/complaint
auto-pause are deliberately unbuilt rather than built and disabled. Phase 5
(video) waits on the page converting.

Answers to COLD_ENGINE.md §6, recorded 2026-09-04: no Keepa (the harvest is the
source); EU/UK suppressed entirely; contact emails come from the harvest's
enrichment, recorded in `harvest_sellers.contact_source`; no sending domains
this quarter.

## The ledger measures itself

The value ledger is the retention case, and until 2026-09-04 every dollar on it
came from the founder typing `hubricon measure --impact`. Nobody types, so the
ledger sat at zero and the portal told paying clients `0.0× — at risk`.

`measurement.py` now runs inside the Monday sweep, reads each approved
directive's captured `evidence` against the client's own later exports, and
labels every dollar with how it was proved:

| Tier | Means | Example |
|---|---|---|
| `direct` | A counterparty's own record shows the money moved | Amazon approved a reimbursement we filed |
| `isolated` | The exact line the directive named, against its own prior level | A negative-matched term's spend went to zero |
| `attributable` | Confounded by demand, so measured against a stated counterfactual at the **least favourable** end of our own confidence interval | A price step |
| `none` | We could not isolate it, and we say so | A campaign that was paused wholesale |

Four guards apply to every family: capped at what we promised, a $25 materiality
floor, the effect must still be present in the latest export, and the same
(sku, period) movement is credited to at most one directive.

    hubricon measure <client> --auto --dry-run    # every verdict, banking nothing
    hubricon measure <client> --auto              # what the sweep would bank, now

The client sees all of this in Hubricon's **"How we know"** column, which
renders `measurement_notes` beside every ledger row.

**What still needs a person.** Recording the retainer start when someone says
yes (`hubricon retainer <client>`), filing reimbursement claims
(`hubricon recover <client> file`), executing approved directives in the client's
account and recording it (`hubricon execute`), the daily Buy Box reading on a
live price test (`hubricon watch`), and confirming when an ad spend step-up was
intended. Everything else measures itself.

## The Seal: every promise written down before it goes live, provably (2026-09-25)

"We write the expected dollars down before a move goes live" was true and
uncheckable: the promise sat in a `directives` row we can edit. `seal.py`
makes it arithmetic a client, a buyer's diligence team or a lender can redo.

Each move gets two entries in `record_seals`: **called**, written by
`issue.issue_drafts` between the status flip and the email (the move, its
target, the expected dollars, the promised band, the mandate, a SHA-256 of the
evidence); and **measured**, written when the sweep banks or closes it
(`cli._measure_for_run`) or a number is recorded by hand (`hubricon measure`,
sealed `by_hand`, a correction superseding the entry before it). Each entry is
RFC 8785 canonical JSON; its leaf is `sha256(document)`; `head_n =
sha256(head_{n-1} || leaf_n)` from 64 zeros, once per client and once across
all clients. The pre-move email prints each move's short seal (the first twelve
hex of its leaf) beside its expected dollars, so the client's inbox dates what
was called. `public_record_seal()` (anon-callable, like `public_results()`)
returns only the global head, its entry count and the last sealed time.

    uv run hubricon seal status                  # the global head, the published head, each client's entries
    uv run hubricon seal verify <client>         # every leaf, link and double entry, plus today's rows; exit 1 at the first broken entry
    uv run hubricon seal verify --global         # the chain across every client, from genesis to the published head
    uv run hubricon seal verify <client> --witness 3f9a1c0b2e7d   # a short seal from their email must be in it
    uv run hubricon seal sync [<client>]         # seal, labelled late, what was issued or measured before the table existed
    node scripts/verify-record.mjs <export.zip>  # what a third party runs; no dependencies
    node --test scripts/verify-record.test.mjs   # the verifier, pinned to scripts/record-seal.golden.json

**What must be applied.** Migration `20260925000002_record_seal.sql`, by hand.
Until it is, nothing breaks: moves are issued and emailed exactly as before,
without seals, and the sweep log, `hubricon promises` and the operator digest
all name the missing migration. After it: `hubricon seal sync` once (or let
Monday's sweep do it; it runs the same catch-up for every client), then
`hubricon seal status` should report the published head equal to the table's.
Moves issued before that day are sealed `late`, and say so wherever they are
read; nothing sealed after the fact can pass for a promise called before.

**What the database enforces.** A row must extend both chains (a trigger
checks its prev heads), its heads must be `sha256(prev || leaf)` (CHECKs), and
nothing may update, delete or truncate a row, the service role included. The
one exception is a client's deletion (privacy §5): the foreign key sets their
rows' client to null, and the trigger drops the document and keeps the leaf, so
every other client's global chain still verifies. Setting a client to null by
hand while the client exists is refused.

**What it cannot do.** Whoever owns the database can still rewrite the table
consistently; the Seal makes that rewrite disagree with the witnesses (the
short seals in client inboxes, any earlier capture of the global head, any
earlier export), which is why `--witness` exists. The short seal is 48 bits: a
receipt a person can read, not a proof; the full leaf is in the export. **The
next step is an external timestamp anchor**: stamp the global head with
OpenTimestamps on each sweep, or have the Wayback Machine capture a GET
endpoint serving `public_record_seal()`, and keep the proofs beside the head's
sequence number. No network call is made for it today. Since 2026-10-01 the
portal shows each move's seal ("Called {date} · seal {12}") and the Record head,
its one-page print carries the full head, and hubricon.com/verify checks a Record
export in any browser with the same core as `scripts/verify-record.mjs`
(test-enforced, byte for byte), shows the published head from
`public_record_seal()`, and finds a pasted head or seal in a verified export.

## The loop past paid: proof, the ask, the month, and what it teaches the cold engine

The business is meant to run as a loop — effort, customers, results, word of
mouth, customers — and until 2026-09-08 it stopped at "results". The day-30
pass inserted two unanswered `consents` rows and nothing asked, collected,
published or credited anything. Five modules close it, all inside the jobs
that already run:

```
value.compute ──► proof.detect ──► results ──► (consent) ──► public_results()
                                                    │              │
                    referral.ask_if_due ◄───────────┘              ├──► results.html
                    rides the Issue, once                          ├──► the campaign copy (outbound)
                           │                                       └──► the teardown page + email (cold)
                    /say/<token> ──► consents, testimonial, referral link
                           │
                    ?ref=<code> on a booking ──► referral.attribute
                           │
                    referred client clears day 30 ──► referral.credit_referrer
```

### Proof (`proof.py`, hourly, after billing)

Every verified event the ledger supports becomes a row in `results`: the first
reimbursement Amazon paid on a claim **we filed**, each directive measured
`direct`, the day-30 gate clearing, the ledger crossing three or five times the
fee. `proof.detect` is pure and keys off `value_total` and `roi_multiple` —
never `billing.verdict`'s total, which counts identified-but-unbanked value and
is the right bar for an invoice and the wrong one for a claim to a stranger.

Nothing is public without `anonymised_results` consent. `public_results()` is
the **first function in the schema anon may execute**; it returns one card per
brand (category, revenue band, platform, amount rounded down to the hundred,
how we know, month), re-checks consent on every read, and never returns a
client id. `results.html` renders it; index.html shows the same cards in its
proof section and hides the section while the list is empty.

A card needs an industry word, which the crawl cannot know:

```
uv run hubricon proof                       # every result row, and the line the copy carries
uv run hubricon proof set <client> --industry kitchen --revenue-band '$1M–$5M'
uv run hubricon proof line                  # the sentence, or "(none)"
```

**The proof line.** One sentence, two templates in `proof.py`, every figure a
`{{placeholder}}` filled from the RPC and checked with `narrate.validate` — the
same guard the Issue letter runs under, so the line can never carry a number
the ledger did not. It goes three places by itself: the campaign email
(`outbound.campaign_spec(proof_line=…)` replaces the "track record isn't"
paragraph, and `effective_copy_version` folds a hash of the line into the copy
version so `sync_copy` PATCHes Instantly on the next pass — a withdrawn consent
moves it back the same way), the cold teardown email, and the teardown page
above its button.

### The ask (`referral.py`, rides the Issue)

`referral.ask_due` is true at the moment of maximum value — the ledger at three
times the fee, or the first recovered dollar — with no consent answered. The
ask is one more paragraph in the fortnightly Issue email (`cli._publish_issue`),
sent once (`client_touches` kind `consent_ask`), never chased. It links to
`/say/<token>` (`api/consent.js`), minted by the intake-token machinery, where
the client ticks or leaves each consent — anonymised results, named results,
calibration, testimonial — writes two lines, and finds their own referral link.
An unticked box is written as `false`; either answer is fine and both are
recorded.

### The month

The link is `hubricon.com/?ref=<code>`. index.html and apply.html kept the code in
`sessionStorage`, and apply.html appended `|ref:<code>` to the Calendly `utm_content`, so it
arrived in `bookings.answers` like the platform does (until /apply and Calendly were retired on
2026-11-28; nothing carries the code into a sale on /start yet). `operator.bookings` calls
`referral.attribute`: `bookings.ref_code`, `clients.referred_by_client_id` (or
`referred_by_partner_id`), a `prospects` row with `source = referral|partner`,
and a line in the digest so the founder knows who sent them before the call.

The credit is paid at the referred client's **own** day-30 gate, in the same
pass that starts their billing, and nowhere else. A referrer already on a
subscription gets a Stripe customer-balance credit for one month
(`Idempotency-Key: referral-<referred id>`), which applies itself to their next
ACH invoice; a referrer still in their free month, or one whose gate came back
`short`, gets `free_months + 1`, which `billing.due_to_start` honours.
Partners are never auto-paid: the digest says "pay the partner per terms".

```
uv run hubricon partner add books --name "A2X Bookkeeping" --kind bookkeeper --terms "one month per renewal"
uv run hubricon partner email books <seller_id>      # drafts GROWTH.md channel 4, with their link
```

### Speed (`speed.py`)

Three set-once timestamps on the client row — `exports_landed_at` (the first
pass that found typed data), `first_issue_at` (Issue 001), `first_value_at`
(the first measured or recovered dollar) — make the 24-hour promise a number.
`hubricon promises` fails a client who has waited longer than
`speed.SLA_HOURS` for Issue 001, and the digest carries the medians. The
promise is Issue 001 inside 24 hours; time to the first dollar is reported and
never promised.

### Calibration (`calibration.py`, Monday, after the sweep)

The cold engine prices a stranger's listing from published cards and two
guesses: units per sales rank, and orders per Shopify review. A client's own
exports are the only ground truth those guesses will get.

terms.html §10 says we never use one client's data to advise another, so:
**nothing is read from a client who has not granted the separate
`calibration` consent** on the /say page, and only while they are a current
client: pending, active or past due (a failed payment does not end the
relationship; under terms §5 only an email from either side does), never after
the work ends. What is written is an aggregate
— a slope, a rate, a ratio — with the number of clients and observations on
the row. Below the floor (two accounts, thirty observations; one account for a
referral rate, which only verifies a published card) the row says
`insufficient` with a null value and the published figure stands. Readers
(`priors.referral_rate`, `harvest/amazon.estimate_units`,
`harvest/shopify.estimate_annual`) fall back to the card when nothing is
loaded, and a finding that used a learned figure says so in its assumptions
and carries `Finding.provenance`.

```
uv run hubricon calibrate          # compute and write; the sweep does this weekly
uv run hubricon calibrate show
```

### The scoreboard, continued (`loop.py`)

`pmf_scoreboard()` now runs past paid: asks sent, consents, testimonials,
results published, referral links, referral bookings, referred clients paying,
partner bookings, median hours to Issue 001, and the teardown lane joined to
what came back (`teardowns_sent / replied / booked`, written by
`loop.attribute_reply` from the reply sync and `loop.attribute_booking` from
the booking pass). `renewed` runs from `retainer_started_at` — the same clock
billing uses — rather than `created_at`.

```
uv run hubricon loop               # every arrow as a conversion from the one before
```

## The rolling gate, and the smaller door

Two founder decisions, 2026-09-08. Both live in `billing.py` and run inside
the hourly `operator.billing` pass, which stays the only code that bills.

### Our invoices never run ahead of the ledger

Day 30 was the only month the guarantee covered. Now every invoice Stripe
raises for a retainer is judged by the same bar as day 30 — measured plus
identified value since the retainer began — against everything billed through
that invoice (`billing.rolling_verdict`). The decision is written on the
`invoices` row (`gate_decision`, `gate_value`, `gate_fees`), so it is taken
exactly once. Since 2026-09-25 the webhook holds each retainer invoice at
draft, so the usual case is a draft: covered, it is finalized and sent
(`billing.release_invoice`); not covered, it is voided unsent and the client
gets no letter, because there is no invoice to explain. An open invoice (a
hold that failed) not covered is **voided**, and one ACH already settled is
**refunded** through a credit note (`billing.waive_invoice`; it used to be a
customer-balance credit), and the client gets one letter saying which and why.
Void invoices and refunded dollars drop out of the ledger's fee denominator
(`invoices.refunded_usd`), so a waived month is a month that was never billed.

Read-only until `STRIPE_SECRET_KEY` is set: without it an uncovered invoice
is a digest warning, never a silent bill. `operator.yml` passes
`STRIPE_SECRET_KEY` and `STRIPE_PRICE_ID`; both are in the GitHub Production
environment since 2026-10-05. terms §3, welcome and the index guarantee say the
sentence; `hubricon promises` tracks it.

### The smaller door: recovery-only

Hormozi's downsell, for the founder who will not commit to $6,000 with a
stranger. No retainer. We file the reimbursements Amazon owes them and
invoice a share (`RECOVERY_SHARE`, 0.25) of what Amazon **actually paid on
claims we filed**, at month end, nothing else (`billing.recovery_due`,
`billing.invoice_recovery_share`). Nothing landed, no invoice; under
`RECOVERY_MIN_INVOICE_USD` (50) it rolls forward. Each paid claim carries the
`recovery_invoices` row that billed it, so it is billed once. It is a `plan`
on the client row, not a second product: same intake, same ledger, same proof
cards, same ask.

**Where it sits in the funnel:**

```
booking ─► call prep (upload link optional) ─► the call
        │                                │
        │                     after the call: day 3 nudge · day 7 files   (never before the call, never after a no)
        │                                │
        │                     14 days after the call, no exports, Amazon ─► DOWNSELL email, once (client_touches 'downsell')
        │
   site gate: under $1M or not own brand ─► books anyway, tagged fit:q2 ─► call ─► Amazon: Hagen offers Recovery Only by hand (or the day-14 DOWNSELL) ─► reply ─► `hubricon downsell`
                                         │
   exports land ─► Issue 001 ─► day-30 gate ─┬─ clears ─► retainer ─► rolling gate on every invoice
                                             └─ short  ─► the letter names the smaller door ─► reply RECOVERY
                                                                                              ─► `hubricon downsell`
   recovery plan: claims filed ─► Amazon pays ─► month end ─► one invoice for the share ─► ledger · proof · the ask
   the way back up: identified value beyond reimbursements ≥ the fee ─► digest: "offer the retainer"
```

The switch is a command, never a keyword the triage acts on: a plan is a
contract, and a person confirms it.

```
uv run hubricon downsell <client>                # recovery-only at RECOVERY_SHARE
uv run hubricon downsell <client> --share 0.2    # a different share, agreed in writing
uv run hubricon downsell <client> --retainer     # back onto the flat fee
```

The site does not show the downsell anywhere. Since 2026-09-18 the application
books every brand that answers its four questions; an Amazon seller under $1M or
on someone else's brand arrives on the calendar tagged `fit:q2` in the
booking's `utm_content` (`fit:a7` = in the band; codes since 2026-10-01, so a
prospect never reads a verdict in a URL), and Hagen offers Recovery Only by hand
after the call.

## Stripe, end to end (2026-09-25)

Until this date Stripe had never run: the production database held zero
invoices, zero Stripe events and zero Stripe customers, and the operator had
no key. The code also had ten faults that would have surfaced on the first
paying client. All are fixed and tested:

1. The webhook endpoint was created with three events, so an **open** invoice
   never reached the mirror and the gate could only ever credit after payment,
   never void. `lib/stripe_events.js` now exports `WEBHOOK_EVENTS`, and
   `npm run stripe:setup` adds any missing event to the existing endpoint.
2. Webhooks arrive in any order; a late `invoice.created` could drag a paid
   invoice back to draft. The mirror now only moves a row forward.
3. `invoice.paid` for an unknown customer **created a client**. It no longer
   creates anything: the operator provisions every booking.
4. A client whose ACH payment failed went `past_due` and fell out of the
   billing pass, so the invoice that most needed voiding stood. The pass now
   includes `past_due`.
5. `invoice.paid` on a client who had left set them `active` again. It no
   longer revives a churned client.
6. `start_billing` had no guard: a DB write failing after Stripe succeeded
   meant a second subscription the next hour. It now finds the live one first
   and carries an idempotency key.
7. The Recovery Only invoice created its line item before its invoice; a
   failure between the two left a pending item that rode along on the next
   invoice. The invoice now comes first, the item attaches by id, and the
   claim set is stamped on the invoice so a retry at any distance finishes it
   rather than billing again.
8. Two gate decisions in one pass did not see each other; a voided month was
   still counted against the next. Decisions now update the pass's own copy.
9. `hubricon downsell` to Recovery Only left the $6,000 subscription running.
   It now clears the row, then ends the subscription (in that order, so the
   webhook does not read the switch as a departure).
10. The setup script told the founder to create subscriptions by hand, which
    bypasses the day-30 gate entirely. It now says never to, and why.

The guarantee stack built on top (terms §2, §3, §5):

- **The hold.** `invoice.created` on a retainer draft sets `auto_advance=false`;
  the gate sends or voids it. A failed hold is a 500, so Stripe retries, and
  Stripe waits on a failing `invoice.created` before it finalizes.
- **Refund, not credit** on a paid invoice the gate did not cover.
- **The exit true-up.** `hubricon cancel <client>` ends the subscription (no
  final invoice, no proration) and marks the client churned; the next operator
  pass voids any held draft, voids unpaid invoices newest first while a gap
  remains, refunds the rest newest first, records `exit_trued_up_at`, and
  sends one letter. A Stripe-side cancellation reaches the same pass through
  `customer.subscription.deleted`.
- **The late-Teardown month**, once per client, on the clock the digest reads.

Schema: `supabase/migrations/20260925000001_guarantee_stack.sql` (additive:
`invoices.refunded_usd`, `clients.exit_trued_up_at`, `clients.exit_refund_usd`,
`clients.late_teardown_month_at`). Apply it before the operator runs this code;
without it the exit pass names the migration in the digest.

### Stripe, live (2026-10-05)

The founder put a live secret key in `.env`. `npm run stripe:setup` ran on the Hubricon account
(`acct_1U7qfw1iZwPRr8FK`, which had no product, price, customer or invoice): product
`prod_VO3jgqasqQf6iV` "Hubricon Managed Profit", price `price_1UNHbt1iZwPRr8FK2nXmLEbW` ($6,000 a
month), and webhook `we_1UNHbu1iZwPRr8FKkNtihZaz` → `/api/stripe-webhook`, all seven events,
pinned to `2025-08-27.basil` (the SDK's version, which `billing.STRIPE_VERSION` matches). The
script now writes `STRIPE_PRICE_ID` and a new endpoint's `STRIPE_WEBHOOK_SECRET` into `.env`
instead of printing them. `STRIPE_SECRET_KEY` and `STRIPE_PRICE_ID` are GitHub Production secrets.
ACH Direct Debit is an active capability; the payment-methods page shows it off, which governs
Checkout only, so the setup script now checks the capability.

**Done 2026-10-06:** `npm run vercel:stripe` copied `STRIPE_SECRET_KEY` and
`STRIPE_WEBHOOK_SECRET` from `.env` into hubricon-b2-b (production and preview) and rebuilt the
production commit (0d7fd93, `dpl_8njw4y8P4puFuRkMbiT6pi5AvPNj`). Auto mode refuses to run it for
Claude; it ran with a per-command approval. A signed test event (`evt_hubricon_selftest_20261006`,
left in `private.stripe_events`) got 200 and a wrongly signed one 400. The old endpoint
`we_1U80dW…` is deleted and the hand-made all-events one posting to the home page,
`we_1U8lQV…`, is disabled, so `we_1UNHbu…` is the only live endpoint.

**Still open, all outside the repo:**

1. **Dashboard settings no API reaches** (Stripe refuses account updates on one's own account:
   "you may only use it on connected accounts"): Billing → Subscriptions and emails: trial-ending and
   upcoming-renewal reminders off (the subscription trials to the end of the first billed month,
   and either email would announce a $6,000 bill before the Record has judged the month);
   Customer emails: successful payments and refunds on; Branding: icon and logo
   `brand/stripe-mark-512.png` (the favicon's ring and H, white on ink), brand colour `#0a0e17`
   (Stripe paints headers with it), accent `#0b5fff` (Stripe's buttons and links, the Pay button
   among them: blue stays on money); Public details: support email.
2. **A test key** (`sk_test_…`) in `.env` lets `hubricon stripe-smoke` run every billing call,
   the invoice's dress included, against Stripe itself. The live key is refused by design.
3. **Least access:** the key is a full secret key. A restricted key with the permissions
   `.env.example` lists would do every job here and nothing else.

**What a client now gets from a bill** (the 11-out-of-5 applied to money):

- *The invoice proves itself* (`billing.invoice_dress`, written onto the held draft before it is
  finalized): its memo says what the Record measured for the month and by how much it clears the
  fee; four header fields give the month billed, the Record's figure, what the client is up after
  paying, and where every move behind the number is; the footer says how a doubted dollar comes
  off. It is the page that reaches a bookkeeper or an investor, so it carries the number first, as
  the spec orders. Stripe's own line shows the subscription's next period (it bills a period ahead,
  we bill in arrears), so the month billed is named in words. If Stripe refuses the dress the
  invoice still goes, plain, and the digest says so. Recovery Only invoices carry the same account.
- *A returned ACH payment is told, once per attempt* (`billing_payment_returned`): the link to pay
  from any US bank account, the fourteen-day line from terms §4, no fee. It runs after the gate,
  so an invoice the gate has just voided is never chased.
- *The scoreboard links each billed month's invoice* (Stripe's page, with the PDF and the
  receipt), and only Stripe's own invoice host.

### Going live, in order

```
npm run stripe:setup                       # with the live key: product, price, all webhook events, ACH check
gh secret set STRIPE_SECRET_KEY --env Production
gh secret set STRIPE_PRICE_ID   --env Production --body price_...
gh secret set STRIPE_CHECKOUT_PRICE_ID --env Production --body price_...   # the card plan's $1,000 price: the operator's go-live names it
cd engine
STRIPE_SECRET_KEY=sk_test_... uv run hubricon stripe-smoke   # every Stripe call, on a TEST key, cleaned up
uv run hubricon promises                   # every billing promise should read ok
```

The Vercel key needs Invoices: write (the hold). The engine pins
`billing.STRIPE_VERSION` to the webhook SDK's version (stripe@18.5 →
2025-08-27.basil); a test fails if they drift. Never create a subscription or
an invoice by hand in the dashboard.
No code path does that; the hourly operator's only automated offer to a booked
client is the day-14 downsell. (`api/gate.js` still accepts a `recovery` request and files it as a
prospect at `wants_teardown` with a `recovery-only (site gate)` note, for which
the operator sends `recovery_welcome` instead of `files`; nothing on the site
posts to it now.) Otherwise it is offered by the day-14 email and the day-30 letter, the places a founder has said "not at that
price" without saying it. Shopify has no reimbursements and so no smaller door
yet; a Shopify founder who stalls gets the day-7 files email and nothing further.

### The case study (index.html §3b)

One client, told in full, or nothing on the page at all. It ships only for a
real client whose Proving Month has closed, who ticked the testimonial and a
publication box on their consent page and wrote both the quote (thirty words
or fewer) and the before-state there in their own words, and whose Record
carries a recorded miss. `named_results` names the brand; `anonymised_results`
alone publishes it as "a <category> brand".

```
uv run hubricon casestudy <client>             # the section as it would read, and every reason it cannot ship yet
uv run hubricon casestudy <client> --publish   # writes case_studies only when no reason is left
uv run hubricon casestudy <client> --unpublish
```

`public_case_study()` re-checks consent on every read, so a revoked box takes
the section down without anyone running anything. Every SKU, ASIN and FNSKU on
the Record rows is masked before the row is written.

## Turning on the 90-second demo

The top of the funnel is built around a demo video that does not exist yet.
Everything for it is in place: a red call to action in the nav, the hero, the
mobile sticky bar, the pricing card, the close and the results page, plus the
overlay it opens in. All of it is hidden behind one constant.

    index.html    const DEMO_VIDEO = null;   →   const DEMO_VIDEO = "/demo.mp4";
    results.html  const DEMO_VIDEO = null;   →   const DEMO_VIDEO = "/demo.mp4";

Drop the file at the repo root as `demo.mp4`, change those two lines, and six
red buttons appear at once. Any URL a `<video>` can play works, so a hosted file
is fine too. While it is null no play button renders anywhere, which is
deliberate: a page must never offer a demo that plays nothing.

Red is the only solid-filled colour on a site that is otherwise navy and amber,
and it is used for nothing else, so the eye has no competition for it. Keep it
that way. If a second thing turns red the device stops working.

The overlay reports two events to analytics: `demo_open` with the section it was
opened from (nav, hero, sticky, pricing, close), and `demo_finished` when the
video plays to the end. Watched-to-the-end is the strongest intent signal on the
page; the booking rate of that group is the number worth reading first.

## The ten decisions taken on 2026-09-11

Three judged rounds (Hormozi, Becker, a burned $6M seller, an honesty audit and
a consistency audit) rewrote every client surface around Managed Profit and the
Profit Record, and left ten questions the copy could not answer by itself. All
ten are now decided. The rule applied to each was the one both Hormozi and
Becker would apply: arm the machine rather than rely on remembering, take the
stronger promise where the code can keep it, and make the number stricter rather
than the claim louder.

**1. The veto queue is armed.** `sweep.yml` now runs `hubricon sweep --alert
--issue`, so the Monday pass drafts the moves, emails the client what is planned
with its expected dollars, and opens the window. "Before it goes live" is a
schedule now, not a habit. Nothing auto-approves on a send that failed:
`issue.py` leaves `veto_closes_at` NULL when the notice does not go out, so a
silent inbox can never become a yes.

**2. The operator can reach Stripe.** `operator.yml` now passes
`STRIPE_SECRET_KEY` and `STRIPE_PRICE_ID`. The values themselves are the one
thing only you can do: add both to Settings → Environments → Production. Until
they are there the day-30 pass and the rolling gate still stop at a digest
warning, and nobody is ever wrongly billed, but no invoice is voided either.

**3. Buy Box is read on a schedule.** `issue.yml` runs `hubricon watch --alert`
daily. The command always existed; nothing ever ran it, so a missed reading was
silent. A missed day now emails you the same day, which is what makes the word
on the page true.

**4. The export promise went back to one working day.** Migration
`20260911000001_export_one_working_day.sql` replaces the seven-day clock with
`next_working_day()`, which skips the weekend so a Friday request is due Monday.
Open requests were pulled forward. terms §11, Hubricon's footer and the pricing
card all say one working day again. This export is the hedge the site sells
against a one-person shop, so it gets the strongest honest version.

**5. The cap at the promise is enforced centrally.** It was documented as a
guard on every measurement family and applied by each family on its own, and
`measure_ad_bleed` never applied it — which made the page stricter than the code
on the most common move we make. `_verdict()` now caps every isolated or
attributable measurement at `expected_impact_usd` and records the excess as
`measured_before_cap`. `direct` stays exempt: a claim pays what Amazon pays.

**6. Both gates read the same, and a tie goes to the client.**
`rolling_verdict` used `>=` while `verdict` used `>`, so the two disagreed on an
exact tie and no single sentence could describe both. Both are `>` now: an
invoice is raised only when the Record is ahead of it.

**7. The seat stays at four permissions.** Filing a case needs a fifth, which
sellers report Amazon labels "Manage Your Cases" under Settings → View & Edit.
Two reasons not to take it. Amazon's help page for user permissions is behind a
login and the label could not be verified first-hand, and a wrong instruction on
welcome.html breaks onboarding on day one. More importantly it buys less than it
used to: since 1 November 2024 Amazon auto-reimburses most warehouse loss and
most return claims without a case at all. "Exactly four permissions, banking
untouchable" is load-bearing in the trust argument and is not worth weakening
for a handful of exception claims a client can submit in one click. If you ever
want it, verify the label on your own screen first, then it is welcome.html
Step 1, terms §6 and privacy §1 together.

**8. The claims pitch was rewritten around the 2024 rule change.** Amazon's own
staff post confirms auto-reimbursement since 1 November 2024, paid at its cost
figure rather than your landed cost. The page no longer sells "Amazon owes you
1–3% and nobody files". It sells what is actually true and what
`models/recovery.py` actually does: reconcile four of the client's own exports
against what Amazon already paid, and file what it missed or underpaid inside
the 60 and 120-day windows.

**9. The statistics now name who says them, and one was deleted.** Research
found no independent study behind any of the three benchmarks. "About 40% dies
unfiled" has a broken citation chain — the pages that print it cite a source
that does not contain it — so it is gone from every surface. Non-converting ad
spend is attributed to the agencies that publish audit data and sell against the
number, and the arithmetic now banks the low end. The recoverable-revenue share
is attributed to GETIDA, which is paid a share of what it finds, with a note
that the estimate predates auto-reimbursement. The fractional-CFO range is
attributed to what those firms publish as their own pricing, with a note that
independent salary data runs higher. Saying that out loud is worth more than a
citation that does not survive being clicked.

**10. The peak card is verified.** Amazon's own announcement confirms the
window (15 October 2026 – 14 January 2027), confirms the shape (an uplift on the
standard card, "averaging $0.32 per unit", not a replacement schedule), and
gives a worked example — small standard, 2–4 oz, under $10, $2.49 → $2.68 —
which is `priors.py`'s 4 oz row to the cent. Differencing the whole table gives
$0.19 to $0.54 a unit, mean $0.29 across 63 cells. Still assumed: the per-4-oz
step above 3 lb.

Two things remain that no decision here can close. Running `npm run
stripe:setup` renames the live product to "Managed Profit" in place, finding it
under its old name and keeping the price id, but it needs the secret key and so
it needs you. And `/results` is honestly empty until a first Proving Month
closes and that client says yes to publishing. Every judge across three rounds
scored that as the largest remaining gap, and the only lever on it is the first
five brands.

Still not printed anywhere, by design, because it is not built: owner-logged
moves on the Record, a "N periods of your data behind these estimates" badge,
measured rows linking to the export line they came from, an Ad Bleed List rung
between the 60-second Teardown and the call, and any seat count, since no
ceiling is ratified and no brand is refused.

## Keeping the promises the site makes

Each of these used to depend on someone remembering. They are now jobs.

| Promise | Where it is made | What keeps it |
|---|---|---|
| A short video with every Profit Brief, every two weeks | index.html, welcome.html, terms.html §2 | `.github/workflows/issue.yml` daily → `hubricon issue --send`; each client's fortnight runs from their own retainer date. The video is generated (slides from the same beats the narration speaks) and never blocks the letter |
| Corrections stated with their dollars **before** they go live, vetoable by reply | terms.html §6 | `sweep --issue` → `issue.issue_drafts`. **If the notification does not send, no veto window opens and nothing can auto-approve** |
| A standing mandate the client sets | welcome.html Step 2 | `hubricon mandate`; `issue.load_mandate` falls back to exactly what the Terms publish, never anything more permissive |
| First fixes live in week one | welcome.html | `hubricon execute` records it; the sweep escalates anything approved and unexecuted past 7 days |
| Buy Box watched daily through a price step | index.html, terms.html §6 | `hubricon watch --alert` |
| "If we don't find you more than we cost, you walk away owing nothing" | 8 surfaces, terms.html §3 | The operator's day-30 pass is the **only** code that starts billing. Below the bar no subscription is created — there is no invoice to write off |
| A month is invoiced only if it clears the fee | index, welcome, terms.html §3 | billing in arrears; `lib/stripe_events.js` holds every retainer draft (`auto_advance=false`); `operator._month_gate` waits until its month is measured (`record_months`), sends it if the month cleared and voids it unsent if not |
| A paid month the Record did not cover is refunded, not credited | terms.html §3, method | `billing.waive_invoice` → a credit note with `refund_amount` |
| Trued up the day you leave | index, welcome, terms.html §5, method | `hubricon cancel` ends the subscription; `operator._exit_true_up` voids the unpaid and refunds the gap, once (`clients.exit_trued_up_at`) |
| A Teardown later than 24h makes the first paid month free | index, apply, terms.html §2, method | `operator._late_teardown_month` on `speed.teardown_late`, once (`clients.late_teardown_month_at`); the clock starts at the first parsed upload's `uploaded_at` |
| Free data + Profit Record export, any time | 11 times across 6 surfaces | `hubricon export <client>`; Hubricon's "Request your export" opens a tracked request |
| Deletion in 30 days · DSAR in 7 · breach notice in 72h · 14 days' notice of a terms change | privacy.html, terms.html §14 | `hubricon request`; the operator escalates anything within two days of its deadline and shouts when one is overdue |
| The 90-day plan drafted from the Teardown | welcome.html Step 2 | `draft_plan_for_run` inside the teardown; it stays `draft` until the founder commits it on the kickoff call |

Secrets this adds, all optional — each degrades to a printed reason rather than
a silent failure:

| Secret | Without it |
|---|---|
| `ELEVENLABS_API_KEY` | Issues publish with the letter and report, no video (or set `HUBRICON_TTS=local` for a local voice) |
| `STRIPE_PRICE_ID` | A client who clears the guarantee is flagged in the digest instead of being billed. Nobody is ever wrongly billed |
| `STRIPE_SECRET_KEY` | Nothing is billed, sent, voided or refunded; each is flagged in the digest instead. Held drafts wait unsent |

    hubricon promises                # which promises the machine can keep, right now
    hubricon promises --client <x>   # …and that client's own clocks

Every gap it finds is repeated in the daily digest, because a promise that fails
for want of a secret fails *quietly* — the client simply does not get the thing
the site says they get, and nothing else would surface it.

## When the campaign is silent: `hubricon doctor`

On 2026-09-03 the campaign had 84 leads enrolled, had been activated twelve
times, and had never sent an email. Nothing said so: the analytics call was
failing and its error was being swallowed, so `operator_state` held no
`instantly.analytics` key at all after twenty hours of hourly passes.

That cannot recur. Every pass now writes `instantly.health` to `operator_state`
with plain-English verdicts, and `hubricon doctor` reads it back. The founder's
machine has no `INSTANTLY_API_KEY`, so the database is the log that reaches both
(the Linux desktop does have the `gh` CLI, so `gh run view` works there too): run `doctor` locally and it reports what the cloud
last saw, with the timestamp.

If activation is not sticking, the answer is almost always in the Instantly
dashboard, not in the code. Check in this order:

1. **The campaign's status badge.** "Account Suspended", "Accounts Unhealthy"
   and "Bounce Protect" are statuses the API reports as negative numbers.
   `POST /activate` returns 200 for all of them and the status snaps back.
2. **Billing.** Sending needs a live paid plan. A lapsed card puts the
   workspace read-only while the API keeps answering 200.
3. **Campaign → Accounts.** Are both mailboxes actually ticked on this
   campaign? `email_list` can be dropped silently at creation.
4. **Campaign → Schedule.** An active campaign with no valid schedule sends
   nothing, forever.
5. **Campaign → Leads.** Leads sitting under "Risky" or "Catch-all" are never
   sent while `allow_risky_contacts` is false, which it should stay.

## Two lanes, and which leads go in which

The automated lane is Instantly. The manual lane is `hubricon outreach`, and it
never sends anything: it prints briefs and drafts that Hagen edits and sends
from his own mailbox.

The split is not about lead quality, it is about the address. Of the 35
harvest-sourced prospects on file on 2026-09-03, every single one was a role
inbox (`info@`, `hello@`, `support@`) that reaches a customer-service queue.
Those are worth real money and worth a human; they are worthless to a cold
sequence. So the harvest is a founder-lane source, not a campaign source, until
enrichment starts finding named owners.

Since 2026-09-04 the founder lane's email comes from `hubricon teardown`, which
prices the hook and gives it a page. `hubricon outreach` still holds the
disqualification pass, the target list and the partner template:

    hubricon outreach dq [--apply]     who should never have been enrolled
    hubricon outreach targets          in-ICP sellers worth a hand-written email
    hubricon outreach brief --seller   one page on a seller, with a verify checklist
    hubricon outreach draft --seller --first-name   the email, to edit and send by hand
    hubricon outreach partner --seller --partner --referral   the partner template

`role_inbox`, `bad_greeting` and `domain_mismatch` mean the *data* is wrong, not
the company. Rhino USA is squarely in the ICP and the harvest had resolved it to
`micah@micahrich.com`. Those go to the founder lane, not the bin.

**Resend is never used for outreach.** It carries client magic links, welcome
mail, teardown notices and this digest on hubricon.com. Cold email through it
would put the onboarding path's deliverability at risk to save some typing.

## What "PMF" means here, in numbers

`hubricon scoreboard` (or the daily digest) prints:

- contacted → replied → interested → bookings → onboarding → teardowns delivered
- paid → **renewed past the free month** → churned

The bar is **3 clients renewed past the free month at full price**. Below
that we are learning; above it, growth tactics are worth running. The
scoreboard excludes every internal address and the dry-run workspace.

## Reading the digest

Arrives at 8:17 am Chicago from the operator. Sections:

- **PMF scoreboard** — the numbers above.
- **Instantly campaign** — sent / replies / bounces as Instantly reports them.
- **Harvest** — sellers on file by status (candidate / enriched / pushed /
  skipped). It does not move while the Amazon steps are off (since 2026-10-01). When a
  scheduled job runs on the founder's Linux desktop: `systemctl --user list-timers | grep
  hubricon`, then `journalctl --user -u hubricon-sourcing` (or `-u hubricon-harvest`).
- **Replies waiting for a written answer** — the routine clears these within
  two hours; if a name sits there for a day, the routine is not running
  (check https://claude.ai/code/routines).
- **Only you can do these** — booked calls with times; teardowns delivered
  (optionally record a Loom and attach it with `hubricon brief … --video`).
- **Warnings** — missing secrets, API errors, a client whose files failed to
  parse.

## Running it by hand

```
cd engine
uv run hubricon operator --dry-run          # read everything, change nothing
uv run hubricon operator --send             # one real pass
uv run hubricon operator --send --digest    # …and email the digest
uv run hubricon scoreboard
```

Actions → "Hourly operator" → Run workflow does the same in the cloud (tick
"dry run" to rehearse).

## Guardrails

- Cold email is one plain-text email and no follow-ups (the founder's call,
  2026-09-03: the first email is the one that gets answered), weekdays 8–5
  Chicago, unsubscribe header on, opens and links untracked, stops for the
  whole company on a reply. Every claim in it is on the site. To change the
  copy, edit `campaign_spec` in `engine/src/hubricon_engine/outbound.py` and
  bump `COPY_VERSION`; the next operator pass updates the live campaign in
  place, so threads already sent keep their history.
- Replies to prospects come from templates or from Claude constrained to the
  fact sheet in `engine/src/hubricon_engine/triage.py`. No numbers the engine
  did not compute, no discounts, no guarantees.
- `not interested`, `unsubscribe`, out-of-office and bounces get no reply and
  the lead is closed in Instantly.
- Internal addresses (hubricon.com, gethubricon.com, hubricon.internal, the
  founder's Gmail, "John Doe") are never prospects, never clients, never
  counted.
- Prospects who say "later" get `follow_up_at` 90 days out; nothing
  re-contacts them automatically yet.
- Nobody is turned away before the founder has talked to them. The site's
  application never declines; every non-test booking is provisioned and
  sent the call prep (since 2026-10-01; until then it was sent "You're in"). The routine's fit flag (`bookings.qualified` / `dq_reason`) is
  informational and shows up in the digest as "sell on this call".

## The 60-second Teardown (`/teardown`)

> **Retired 2026-09-30** (`HUBRICON_SPEC.md`: the per-prospect Teardown is killed). The page
> is in `archive/teardown.html`, `/teardown` redirects home, and nothing on the site links
> to it. `lib/fees.js` stays: the home page's public-data case study runs on it
> (`scripts/case-study.mjs`). `api/quick.js` and `lib/tool_email.js` still exist and still
> link to `/teardown`; nothing posts to them now. The rest of the Teardown went the same day:
> terms §2 is "The call", the operator's late-Teardown month is gone, client emails and the
> portal say "your first full read", and the cold channel is held paused in code
> (`HUBRICON_COLD`, see `HUBRICON.md`).
>
> **The founder's dictated fee figures, re-derived from `ratecard.json` on 2026-09-30.** The
> first three were quoted before Amazon's 3.5% fuel and logistics surcharge (in force since
> 2026-04-17); quote the surcharged figure. The USPS one does not match the card.
>
> | Dictated | On the card, with the surcharge | Verdict |
> |---|---|---|
> | Crossing $10: 82¢ to $1.01 a unit | **$0.85 to $1.05** (every standard row, both cards) | right before the surcharge |
> | Crossing $50: 26¢ | **$0.27** | right before the surcharge |
> | Peak step: 19¢ to 54¢ across 63 cells | **$0.20 to $0.56** (21 rows × 3 price columns, the over-3-lb base included) | right before the surcharge; the $2.81 extra-large figure is off this card |
> | $9.95 → $10.49 nets 46¢ after referral | **+$0.46** at 15% referral, against a $0.85–$1.05 step: the raise loses $0.39–$0.59 a unit | right |
> | USPS 15.9 oz → just over 16 oz: 96¢ to $4.47 | **$0.68 to $2.27** across zones 1–8 (Ground Advantage Commercial, Notice 123, 2026-07-12) | wrong; use the card |

The lead magnet in front of the call. A visitor types five numbers off their
own product page — price, item weight, package dimensions, category, rank,
and optionally a landed cost — and the page prices one unit off Amazon's own
card, in the browser: the fee stack, the cliff (the same four detectors the
cold engine runs), the break-even ACoS and price floor, what 15 October does
to that unit, ten thousand simulated months, and where the listing sits among
everything the crawl has weighed in its category. Then the bridge: what a
public page cannot show, and the full Teardown.

Nothing is fetched from Amazon. Amazon soft-blocks datacenter fetches and the
harvest read pages from the founder's own machine, so the page never tries; the numbers are on
the listing under "Product information" and typing them is the sixty seconds.

**One table, two languages.** `engine/.../cold/priors.py` stays the only place
a published figure is edited. `hubricon teardown ratecard --json > ratecard.json`
writes the browser's copy; `lib/fees.js` is a port of priors/findings/shelf
over that JSON, used by the page and by `api/quick.js`. `lib/fees.test.mjs`
pins the port to `lib/fees.golden.json`, values the Python produced:

    cd engine && uv run hubricon teardown ratecard --json > ../ratecard.json
    node --test lib/fees.test.mjs

When a card changes: edit priors.py, run the pytest suite, regenerate the
JSON, regenerate the golden file, run the node test:

    cd engine && uv run python scripts/fees_golden.py    # writes ../lib/fees.golden.json The peak card (15 Oct 2026 – 14 Jan 2027) was
loaded on 2026-09-08 from a published reproduction and cross-checked against
one of Amazon's own worked examples; verify the rest against Seller Central
before 15 October. `priors.card_for(today)` picks the card in force, so the
cold engine no longer goes dark on the 15th.

**The API route.** `api/quick.js`: `?asin=` prefills from `harvest_products`
(public numbers the crawl already read); `?bench=<category>&oz=&dims=`
computes the category benchmark from `harvest_products` and returns
aggregates only, from 30 listings up; `POST` records a run in `tool_runs`
and creates (or advances) a `prospects` row at `wants_teardown`, source
`tool`. That is the whole deep follow-up: the hourly operator already
provisions every `wants_teardown` prospect and emails the private upload
page, so a tool lead gets the full Teardown path with no new job. (Until
2026-10-01. The Teardown is retired: a `wants_teardown` prospect is now moved
to `interested`, answered with the call and the free course, and nothing is
provisioned.)

The result is reproducible from its URL — the inputs ride in the hash — so
"copy a link" and "send me this" both work without storing anything a
visitor did not ask to keep.

**The Shopify side (2026-09-09).** Same page, a platform toggle. A Shopify
product has no size tier and no rank, so the inputs are the product's own
numbers — price, compare-at, the shipping weight on the variant, units an
order, what the store charges for shipping, the plan (sets the Shopify
Payments rate), and orders a month typed by the merchant, which is why no
Shopify monthly figure is bracketed. The cards are USPS Ground Advantage
commercial by zone (already in priors) and Shopify Payments by plan (added to
priors, `payments_fee`). Outputs: one order through payments and the carrier
as a zone range with the subsidy chart, the pound cliff (`carrier_band_edge`
ported), the anchor gap (`permanent_discount` without the history it needs
to say "permanent"), break-even ROAS and the price floor, and the Shopify
benchmark on the pound boundary — which prints its store count, because 455
weighed parcels from 11 stores is those stores, not the market.

`?product=<url>` prefills: first the crawl's row (`asin` holds
`<domain>/products/<handle>` for Shopify rows), then the store's own
`/products/<handle>.json` and `/products.json?limit=250` with a browser
identity and a four-second timeout. Hosts are validated (public DNS names
only, never an address or a private suffix, and the redirect target is
re-checked) because the server fetches a URL a stranger typed. Stores that
refuse a datacenter fall back to typing; that case is expected and the page
says so. The capture creates the prospect exactly as the Amazon side does;
`teardown_requests` reads the platform from `tool_runs` when the harvest
does not know the address, so a Shopify merchant gets Shopify instructions.

## Unit economics: `hubricon economics` (2026-09-25)

One founder serves every account for a flat $6,000, so whether Hubricon
scales is arithmetic, not opinion: what one more account costs in compute, in
third-party usage and above all in the founder's minutes, and whether that
number falls as the engine automates more. Carnegie's rule is to know the
cost of every unit, every week. Until this date the only unit on file was
`model_runs`' two timestamps.

### What is counted, and where

| Cost | Counted in | How |
|---|---|---|
| Engine compute | `model_runs` (as before); `meter.job` around every scheduled command in `cli.main`; `@meter.metered` on the per-client work (`_sweep_client`, `_publish_issue`, the operator's Teardown) | wall seconds, per account and per GitHub job |
| Anthropic tokens | `narrate.py`, `triage.py` | the response's own `usage`; a server-side fallback's attempts each at their own model (`usage.iterations`) |
| ElevenLabs characters | `tts.py` | on a voiced request only |
| Resend emails | `notify.py` | on an accepted send only; a count, never a recipient |
| Founder minutes | `hubricon log`, and the calendar | below |
| Fixed platform costs | `cost_config` | the founder's figures; placeholders until he sets them |

Everything lands in `usage_events`, attributed to the account whose work it
was (or the prospect, for triage). Anything outside such work, such as the
digest or a `hubricon script` run by hand, is the machine's own. The meter
is never fatal. A capture cannot raise into a brief, an email or a sweep, a
failed write is dropped with one line on stderr, and after three failures in
a row it goes quiet for the rest of the run. Until migration
`20260925000004_unit_economics.sql` is applied that line is all it does, and
the report says what it cannot measure.

### Logging the founder's time

```
cd engine
uv run hubricon log acme 30 pricing review with Dana          # a client: uuid, prefix, email or company name
uv run hubricon log lee@brand.com 15 answered the fee question   # a prospect, by email
uv run hubricon log all 60 Monday review of every account        # work for every account at once
uv run hubricon log acme 20 --on 2026-10-02 the call ran long    # a day other than today
```

Log what serving a client costs you: calls nobody booked, email threads,
executing moves in Seller Central or Shopify, filing claims, recording a
walkthrough, reviewing a draft before it goes out. Log selling against the
prospect. `all` is work done for the whole book at once. Do not log building
Hubricon itself: that is investment, not the cost of an account, and logging
it would hide the very fall in minutes the engine exists to produce.

The calendar logs two things for you. `hubricon economics` writes each of
them into `founder_time` once, the first time it runs after they happen:

- **Every booked call that has happened**, at the length its Calendly event
  names ("20 Minute Meeting"), else the site's stated 20 minutes.
- **Each client's kickoff**: the Kickoff booking, else the day the standing
  mandate was agreed, at 45 minutes (welcome.html).

A booked call counts at its scheduled length whether or not it happened. For
a no-show, set that row's `minutes` to 0 in Supabase. Do not delete the row,
because the next report would write it again. An edited row is never
overwritten.

### Reading it

```
uv run hubricon economics                    # this month, to date
uv run hubricon economics --month 2026-10    # a closed month
uv run hubricon economics --config           # every price, plan fee and rate, and whose each is
uv run hubricon economics --set founder.hourly_rate_usd 200
```

Every figure is tagged. **[m] is measured**: read from the engine's own
records (Stripe's invoices as mirrored, usage the meter wrote, minutes
logged, a booking's own length). **[a] is assumed**: a measured quantity at a
price from `cost_config`, which names its basis (`placeholder`, the length
the site states, or the founder's own figure). The header counts the
placeholders still standing.

An **account** is a client in service, from the yes (`retainer_started_at`)
or the kickoff, whichever came first, until they leave. A client an invoice
bills that month also counts. Time and usage before that are what winning
them cost. They are reported under *Winning accounts*, with a cost per
account won, and never in cost to serve.

- **Per account**: revenue that stood (billed and not voided or refunded),
  voided, compute, third-party (tokens, characters, emails and Stripe's fees
  on paid invoices), founder minutes and their shadow cost at
  `founder.hourly_rate_usd`, cost to serve, contribution. Minutes logged to
  `all` are spread evenly and the page says so.
- **Fixed base**: every `fixed.*` in `cost_config`, the runner minutes that
  were no account's, and usage no account carried. It is spread per account.
  With zero accounts it is carried by nobody, and the page says that
  instead of dividing.
- **Runner minutes**: GitHub bills each job rounded up to the minute. One
  job can run two commands (`issue` then `watch`, `sweep` then `calibrate`),
  so events are grouped by run, and each gets `setup_seconds_per_job` for the
  checkout and install the engine cannot see. If fewer runs were recorded than
  the schedule fired, the minutes are called a floor. With no runs recorded
  at all, the schedule gives the least the month can have cost.
- **Scale curve**: accounts, minutes and cost to serve per account, fixed
  per account and all-in, month over month for up to a year. A month with
  nothing recorded on its accounts reads "—", never zero.

### The three numbers

1. **Founder minutes per account-month.** This decides whether one person
   can serve the book. It should fall as the engine takes work over. If it
   does not, automation is not arriving where the time goes.
2. **Cost to serve per account**, against $6,000. Founder time dominates it.
   Compute and tokens are small change unless something is wrong.
3. **Capacity**: accounts one founder can run in the stated working week
   (`founder.working_hours_per_week`) at the measured minutes. For a month
   still running, it is paced to the whole month. It is marked an upper
   bound when only the calendar's minutes exist, because a founder who logs
   nothing looks infinitely scalable.

### What only the founder can set

Every price ships as a labelled placeholder, not a fact. Replace them with
`--set`, or by editing the row in Supabase, which marks it his figure:

| Key | Placeholder | What it should be |
|---|---|---|
| `founder.hourly_rate_usd` | 150 | what an hour of yours is worth in cost to serve |
| `founder.working_hours_per_week` | 50 | the week you actually intend to work |
| `fixed.*` (supabase, vercel, github, google_workspace, calendly, instantly, elevenlabs, resend) | list prices, unverified | the invoices. Add others with `--set fixed.<name> <usd>` |
| `rate.github_actions.*` | $0.008 a minute, 2,000 included, 60 s setup | your plan's rates; 0 a minute if the repo is public |
| `rate.anthropic.<model>.*` | mid-2026 list prices | the price list; a model with no rate is shown unpriced, never guessed |
| `rate.elevenlabs.*`, `rate.resend.*`, `rate.stripe.*` | plan quotas and overage, Stripe's invoicing and ACH fees | your plans |

What it cannot tell you: minutes nobody logged; whether a booked call
happened; the day a client left (not recorded, so the exit true-up stands in);
anything outside the engine, such as the cloud routine on your claude.ai plan,
the harvest on the founder's machine, or the site's own mail (the 60-second Teardown's copy
from `api/quick.js` and the portal's sign-in links reach Resend without passing
the engine, so the Resend line is the engine's share; add any of these as
`fixed.*` if they should count); and a price. It only ever multiplies by the
ones you give it.

## The network: a change on the platform's side (2026-09-25)

Every consenting account makes every account safer. When Amazon moves a fee it
moves it for every seller at once; one account's own sweep is strict by design and
sees a small step late, or never on a thin catalogue. `fleet.py` asks each
consenting account whether its FBA fee per unit or its referral rate stepped
across its SKUs at once, then whether that many accounts could agree
within the same 45 days by coincidence (the arithmetic, its null and its floors are
in `engine/MATH_METHODS.md` §8c). A change is declared when at least three accounts
agree and the agreement clears a false-discovery level of 1%; every current client
who pays that fee then gets one alert, once, in Hubricon and by email: what changed,
around when, how big on the typical SKU, how many accounts stand behind it, and
whether their own exports show it yet.

**Consent.** Only clients who ticked the separate `network` box on their private
/say page (and have not unticked it), who are current (pending, active, or past due:
a failed payment does not end the relationship, terms §5) and who are not internal are
read as sources. The same current clients receive the alerts. What leaves an account is an event — fee type, direction,
approximate date, size as a ratio — never a figure, a name, a SKU or an ASIN.

**Who is told** is one constant, `fleet.RECIPIENT_POLICY`: `every_client` (the
default — the consent governs the source, not the recipient) or
`contributors_only` (give-to-get). The founder's call; nothing else reads it.

```
uv run hubricon fleet --dry-run     # detect and print; record nothing, alert nobody
uv run hubricon fleet               # record platform_changes and write the alerts (Hubricon only)
uv run hubricon fleet --alert       # …and email each client told, and the founder a digest;
                                    #    an alert written earlier without an email is emailed now, once
uv run hubricon fleet show          # every change recorded, newest first
uv run hubricon book                # realisation by move kind across consenting accounts (report only)
uv run hubricon book --json
```

**Where it runs.** By hand for now: `hubricon fleet --alert` after a Monday sweep.
Its place as the Monday sweep's last step (`.github/workflows/sweep.yml`, after every
client's models and the calibration, `if: always()`, and `|| echo` so a failure warns
and never fails the sweep) is held on the local branch `workflow-fleet`, because GitHub
refuses workflow edits from a token without the `workflow` scope. To land it: run
`~/.local/bin/gh auth refresh -h github.com -s workflow`, then merge that branch into
`main` and push; it also adds `fleet` to `meter.SCHEDULED` so its runner time is
counted. Below
three consenting accounts with a run from the last three weeks it prints
`insufficient_accounts` and does nothing else, which is what it will print until
three clients have said yes.

**Before it can record anything** the founder applies
`supabase/migrations/20260925000003_network.sql` (the consent kind, the alert
module, `platform_changes`, and the one-alert-per-client-per-change index). Without
it the pass says `schema_missing`, names the file, and writes nothing. Apply it
before the /say page's `network` box deploys: until it is, the page saves every
other answer and tells a client who ticked the box that their yes is not saved
yet (the old check constraint on `consents.kind` refuses the new kind).

**`hubricon book`** pools `replay.score`'s realisation ratio — measured over
promised — by move kind across the same consenting accounts, with the accounts and
moves behind each and a band from resampling accounts; under five accounts it
refuses. Report only: no promise, expected dollar or invoice reads it. It is the
data asset a later, bench-validated change will use to price day-one promises.

## The month close (since 2026-09-30)

The guarantee runs per month (`HUBRICON.md`, the guarantee). Each Monday sweep, after
measuring the moves, `cli._close_months` writes a `record_months` row for every retainer
month that ended at least `monthly.CLOSE_LAG_DAYS` (7) days ago and has none, per channel.
The hourly operator's `_month_gate` then judges each held invoice against the month it
bills (in arrears). Two things to know:

- **Apply `supabase/migrations/20261001000001_record_months.sql` before deploying** the
  per-month code. Without the table the sweep prints one line and measures nothing, and
  every invoice waits held: nobody is billed, which is the safe failure, but nobody is
  billed.
- **A dispute** that the record cannot settle comes off the month by raising its
  `disputed_usd` (the trigger allows only that, and only upward). Do it in the Supabase
  editor until a CLI command exists; the gate and the exit true-up read the month after
  disputes.

## /learn: the courses (since 2026-09-30)

`HUBRICON_SPEC.md` ("Education hub"): one complete course before any second, one email to
enter, everything inside open, three columns, templates before videos, linked from footers
only. What exists:

| Piece | Where |
|---|---|
| The hub, one card per course that exists | `learn/index.html` |
| Course 1, **The Fee Staircase**: eight lessons, the five beats of the case study taught end to end | `learn/fee-staircase.html`, `assets/learn.js` |
| Its spreadsheet (six sheets, ~80,000 formulas, values cached) | `learn/files/hubricon-fee-staircase.xlsx` |
| Course 2, **The Price Curve** (2026-10-01): eight lessons, elasticity from one's own sales history to the best price, the break-even on a raise and a discount, steps of at most 5% | `learn/price-curve.html`, the shared course layout in `/assets/hubricon.css` ("course pages") |
| Its spreadsheet (five sheets, values cached) and the figures the page prints | `learn/files/hubricon-price-curve.xlsx`, `data/learn-price-curve.json` |
| Course 3, **Capital & Cash** (2026-10-01): seven lessons, the days a dollar is gone, the low point after a wire, the reorder point and order, the service level each margin pays for, hold against liquidate, the cash a bad month needs, and what a late wire costs | `learn/capital-and-cash.html`, figures in `data/learn-capital-cash.json`, spreadsheet `learn/files/hubricon-capital-and-cash.xlsx` |
| Course 5, **The Operator's Math** (2026-10-01): five lessons for any operator: contribution margin before and after ads, the break-even ROAS your margin sets and the last ad dollar against the average, LTV to CAC on margin, payback, and the numbers that mislead, ranked; the reader's own Shopify Orders export counted in the browser | `learn/operators-math.html`, `assets/learn-operators-math.js`, `assets/cohorts.mjs`, figures in `data/learn-operators-math.json`, spreadsheet `learn/files/hubricon-operators-math.xlsx` |
| Course 4, **The Shopify Margin** (2026-10-01): six lessons for Shopify sellers: an order's money by zone, the pound line, the free-shipping line, the compare-at (with the FTC's former-price rule, 16 CFR 233.1), break-even ROAS, and the Products export read in the browser by /call's own reading | `learn/shopify-margin.html`, `assets/learn-shopify-margin.js`, figures in `data/learn-shopify-margin.json`, spreadsheet `learn/files/hubricon-shopify-margin.xlsx` |
| Each course on one page (2026-10-01): every rule and formula in eight cells, one printed Letter page, each cell linked to its lesson; figures are the course page's own fills | `learn/fee-staircase-card.html`, `learn/price-curve-card.html`, "a course on one page" in `/assets/hubricon.css` |
| The sign-up and the unsubscribe | `api/learn.js`, `lib/learn.js`, table `learners` (`supabase/migrations/20261001000002_learners.sql`) |

**Every figure is built, none typed.** The lessons' numbers are `data-fill` keys and the two
fee cards are build blocks, all computed by `scripts/build-pages.mjs` (`learnFigures`) from
`ratecard.json` and the case study through `lib/fees.js`; the worked examples are invented
listings, priced the same way, and say so. `node scripts/build-pages.mjs` rebuilds the page.

**The spreadsheet is the engine's arithmetic in cells.** `scripts/learn/fee_staircase_template.py`
writes it from `ratecard.json` and the storage schedule; `scripts/learn/verify_fee_staircase.py`
recalculates a copy in LibreOffice and holds it to the 41 golden cases that pin `lib/fees.js` to
the Python (tier, dimensional and billable weight, both cards' fees, the band edge, the rank
curve, all four edges' gap per unit), then `--publish` rebuilds the shipped file with its
values and writes `scripts/learn/fee-staircase.stamp.json`. `scripts/learn/learn.test.mjs`
fails when `ratecard.json` or the file has moved since. When Amazon publishes a new card:

    uv run --no-project --with openpyxl python scripts/learn/verify_fee_staircase.py --publish
    node scripts/build-pages.mjs

**The Price Curve is the engine's pricing in cells, and its figures are the engine's own.**
`scripts/learn/price_curve.py` computes the worked example (an invented listing: invented
history and costs, Amazon's fees from `cold/priors.py`) with `models/elasticity.py`'s `_fit`
and `models/pricing_engine.py`'s `optimal_price`, `profit_delta` and `near_unit_elastic`, plus
the same price test re-run 200 times, into `data/learn-price-curve.json`; it builds the
spreadsheet as formulas, recalculates a copy in LibreOffice and holds it to 80 golden cases (40
random histories through the fit, HC3 error, t-interval and the guard against −1; 40 catalogue
rows through the best price, the step and the profit change) and the example's own sheets.
`--publish` ships the file and `scripts/learn/price-curve.stamp.json`, which pins the hashes of
the two engine modules; `scripts/learn/price-curve.test.mjs` fails when either module or the
file moves. After any change to the elasticity or pricing models (which also re-runs the bench):

    cd engine && uv run --with openpyxl python ../scripts/learn/price_curve.py --publish
    node scripts/build-pages.mjs

**Capital & Cash is the engine's cash and inventory models, run on the course's examples.**
`scripts/learn/capital_cash.py` runs the invented garlic press (The Price Curve's, same rate and
costs) and an invented spatula set through `inventory_sim.run`, `cashflow.run` (10,000 paths),
`inventory_econ.critical_fractile`, `demand_over_cycle` and `hold_vs_liquidate`, and writes
`data/learn-capital-cash.json`; `capitalCashFigures` in `scripts/build-pages.mjs` fills the page
and draws the cash path, the cash band and the late-wire curve. The spreadsheet carries the same
arithmetic as formulas and is checked against the engine on golden cases (the reorder point,
the order and the wire; the service level row by row; hold against liquidate month by month; the
late-wire table). Where the engine counts lead-time demand exactly (a Poisson count on a lognormal
rate), the sheet uses the lognormal alone and the check holds it within a few units; the lessons
print the engine's figure. After any change to those models or to the payout and fee constants:

    cd engine && uv run --with openpyxl python ../scripts/learn/capital_cash.py --publish
    node scripts/build-pages.mjs

`scripts/learn/capital-cash.test.mjs` fails when an engine module the figures came from has moved.

**The Operator's Math is the engine's own models on an invented store.** `scripts/learn/operators_math.py`
simulates a coffee roaster from stated parameters (its customers from a BG/NBD process, its ad curve
from a saturating response) and reads it with `models/clv.py` (repeat orders, the lifetime multiplier,
payback) and `models/ad_efficiency.py` (the last dollar, the break-even spend), on `cold/priors.py`'s
label and payment cards. The page prints the simulation's truth beside the engine's estimate. The
spreadsheet is checked on 54 golden cases, and `assets/cohorts.mjs` (the in-browser customer count)
is held to the script's reference on a synthetic Orders export (`operators-math.golden.json`). When
clv.py, ad_efficiency.py or priors.py move:

    cd engine && uv run --with openpyxl python ../scripts/learn/operators_math.py --publish
    node scripts/build-pages.mjs

**The Shopify Margin is the engine's two Shopify cards.** `scripts/learn/shopify_margin.py`
prices an invented product on `cold/priors.py`'s USPS Ground Advantage rows and Shopify Payments
plan rates (the same cards `lib/fees.js` carries and `/call` reads, held to them by
`lib/fees.golden.json`), writes `data/learn-shopify-margin.json`, and checks its six-sheet
spreadsheet on 132 golden cases. When USPS or Shopify reprices, update `priors.py`, regenerate
the rate card, then:

    cd engine && uv run --with openpyxl python ../scripts/learn/shopify_margin.py --publish
    node scripts/build-pages.mjs

One known difference: on an exact half-cent LibreOffice and JavaScript round the fourth
decimal differently ($5.0612 against $5.0611 on one peak fee). The verify tolerance is a
hundredth of a cent; every figure agrees to the cent.

**Every lesson asks before it tells (2026-10-01).** Each lesson in each live course ends with
"Check yourself": two questions before its "Do this now", each answer behind a click, because
trying to recall before reading is what makes a lesson stay (retrieval practice). The answers'
figures are fills too: The Price Curve's exercise SKU ($20, landed cost $5, fixed fees $4,
referral 15%) is priced in `priceCurveFigures` by `assets/price-curve.mjs`, the port the golden
cases hold to the engine. `scripts/learn/learn.test.mjs` refuses a lesson without its two
questions, a wide table that is not in its own scroll box, and a stylesheet where `hidden`
loses to a panel's own display.

**Open lessons, and the optional email (the founder's call, 2026-10-01).** Every lesson and
spreadsheet is open: no email, no account. The cover's "Start lesson 1" opens it, one lesson
shows at a time, and the cover offers to continue where the reader left off (`localStorage`,
key `hubricon.learn`, this browser only). Without scripts every lesson shows in order. The
email is the opt-in for a little extra, on the featured card, under each cover and at the end
of each last lesson (`joinForm` in `scripts/site-blocks.mjs`, posted by `assets/site.js`). A
new sign-up gets one email (the link and the spreadsheet, Resend, RFC 8058 one-click
unsubscribe); a repeat gets nothing. The form says only what happened: "Sent" only when the
server says the email went. Each sign-up records what it was told would follow
(`funnel_events.payload.promise`, beside `learner`), and after that it gets only notes: when
Amazon changes its fee cards, and when a new course opens. Privacy §1 "Courses" and §8
describe exactly this.

**Sending a note** (`scripts/learn/note.mjs`, dry run by default). A note is a JSON file in
`scripts/learn/notes/`, named for its id, of kind `fee-cards` or `course`; its figures are
`{fill:<course>:<key>}`, read from the built course page, so a note types no number the course
computes (`scripts/learn/learn.test.mjs` holds every draft to that and to "never sells"). A
`fee-cards` note goes only to sign-ups told fee-card notes would come; a `course` note to every
address still subscribed; one per address; once per id.

    node scripts/learn/note.mjs scripts/learn/notes/holiday-card-2026.json                  # who, and the text
    node scripts/learn/note.mjs scripts/learn/notes/holiday-card-2026.json --test you@x.com # one copy to you
    node scripts/learn/note.mjs scripts/learn/notes/holiday-card-2026.json --send           # on the founder's go

When to write one: the week before Amazon's holiday card starts (October 15) and when the
annual card is published, after `verify_fee_staircase.py --publish` has moved the course to
it; and the day a new course goes live. `holiday-card-2026` is drafted and waits for the
founder's go; on 2026-10-01 the list was empty.

**Live since 2026-09-30** (c0d872c), the founder having read the lessons. Migrations
`20261001000001_record_months`, `20261001000002_learners` and the held-back
`20260925000004_unit_economics` were applied that night through the Supabase connector.
**Vercel still needs `RESEND_API_KEY` and `POSTAL_ADDRESS`** (Production): the GitHub
operator has both, the site has neither, so a sign-up is kept and the course opens but no
email goes (`funnel_events.payload.email_error = "RESEND_API_KEY not set"`). The key in
`.env` is a send-only key and was proven against Resend's test inbox the same night.
**2026-10-01: the founder set both in Vercel**; they take effect on the next deploy. After it,
`node scripts/learn/note.mjs --backfill` lists any sign-up the first email never reached
(`--send` sends it, each told only what it was promised); on 2026-10-01 there were none.

**Adding a course:** an entry in `COURSES` (`lib/learn.js`), its page on the fee-staircase
pattern with `data-course`, its page in `PAGES` if it carries figures, and in
`data/library.json` its status changed from `planned` to `live` with a `path`. The hub, the
home page's library, the Education tab and the footer all rebuild from that file
(`node scripts/build-pages.mjs`). `lib/learn.test.mjs` refuses a listed course whose page or
template is missing, and `scripts/learn/learn.test.mjs` and `scripts/site-blocks.test.mjs`
refuse a link to a course that is not live.

## The short home page and the tabs' pages (since 2026-10-01 evening)

The founder's call: "a short first page, not a lot of scrolling … all the other information
about the business on the tabs." `index.html` is five bands (hero, `#proof`, `#offer`,
`#learn` as a strip of covers, `#book`); `scripts/build-pages.test.mjs` caps its own words
(`HOME_WORDS_MAX`) and pins the order. Everything else has a page under a tab, generated once
from the old home page's sections and maintained by hand since:

| Tab | Page | What it holds |
|---|---|---|
| Proof | `case-study.html` | the store study (three calls, figures, the misses, method), then the problem, the staircase and the one-listing Amazon study; `requireAllFills` lives here |
| How it works | `how-it-works.html` | the three steps, the Profit Record illustration (`#record`), who runs it, the FAQ and its JSON-LD |
| The offer | `offer.html` | the creed, the offer, the four guarantee layers (`#guarantee`), the trust tiles (`#trust`) |
| Education | `learn/index.html` | the library and the optional email |

Links to the old home anchors (`/#case-study`, `/#faq`, `/#trust`, `/#results`, …) are sent to
their new pages by `assets/home.js`; clicks, FAQ opens and the strip dates are tracked from
`assets/site.js` on every page. `vercel.json` sends `/method` to `/how-it-works`, and must never
redirect a path the build writes (a test checks).

**The store study.** `cd engine && uv run --with openpyxl python scripts/store_case_study.py`
downloads "Online Retail II" once into `~/.hubricon/uci` (CC BY 4.0; never committed), runs
`models/clv.py` and `models/forecast.py` unmodified, and writes `data/store-study.json` with
totals only. Then `node scripts/build-pages.mjs`. `scripts/store-study.test.mjs` pins the
engine files' hashes, so a change to clv, forecast or seasonality fails until it is re-run.
No Amazon page is read for it: Amazon answers automated reads with "Continued access by an
unauthorized AI agent violates Amazon's Conditions of Use" (2026-10-01).

## The library, the video slots and the results wall (since 2026-10-01)

The founder's call on 2026-10-01: the home page gets Apple-style tabs with an Education tab,
the free training the way Acquisition.com shows it, the trust "in their face", and "the
empty space where we can just plug in the videos eventually". Everything shared lives in
`scripts/site-blocks.mjs` and is baked into every public page by
`node scripts/build-pages.mjs`: the nav, the footer, the library, the slots, the wall.

| To do this | Edit | Then |
|---|---|---|
| Put a video in a slot | `data/library.json`: the slot's `src` (a path under `/media/` or a full `https://` URL) and, if you have one, `poster`. Slots: `films.case_study` (the home page's case-study film), each course's `trailer`, each live lesson's `video` | `node scripts/build-pages.mjs`, then the tests |
| Plan a course | an entry with `"status": "planned"`, a cover (`staircase`, `waterfall`, `trough`, `curve`, `fan`, `bars`) and its lessons. It shows as Planned, links nowhere, names no date | the same |
| Publish a client's words | `data/testimonials.json`: `client`, `quote` (verbatim), `consent_on` (the date of their written yes, terms §9), `record_month`, and `video` if they recorded one. The test refuses an entry without consent, a date or a month | the same |
| Change the scoreboard illustration | `data/scoreboard-illustration.json`; every dollar is counted by the terms' rules in code, so it cannot show a month the terms would not | the same |

**The course's email.** The featured course card on `/learn` (on the home page until it went short)
carries the same email form as the course page: it posts `{email, course, website, source}`
to `/api/learn`, marks the course opened in the visitor's browser (`hubricon.learn`, the
course page's own key) and opens lesson 1. Same table (`learners`), same one email, same
unsubscribe; a sign-up from the home page looks exactly like one from the course page. The
welcome email says "You asked for this on hubricon.com", true from either.

The results wall is off every page since 2026-10-01 evening (the founder: an empty wall "only
hurts us"). Its block (`wall`), the testimonial guard and the `public_results()` code stay;
when a client consents, put the `<!-- build:wall -->` block and a Results tab back; the
site-blocks test allows them once `data/testimonials.json` holds a consented entry. `/media/` is served as is; keep a film under about 50 MB or host
it elsewhere and use the `https://` form.

An earlier draft, *The Reimbursement Playbook* (2026-09-18, content worktree, the retired
look), is parked: it runs on the seller's own reports, so it is not the public-data first
course the spec asks for. It is a candidate for a later course, rebuilt on the design system.

## The call: `/call` (since 2026-10-01)

`HUBRICON_SPEC.md` ("The funnel", "Customer experience"): on the call the prospect's exports
are opened live and the warm-only cliffs priced in front of them, their own named dollars on
the screen before they have paid a cent. `/call` does that, unlinked and not indexed.

**On the call.** Send the link, or share your screen with it open. Ask for two reports, three if
they run ads: Reports → Fulfillment → **Manage Inventory Health** (Inventory Age), Reports →
Fulfillment → **Fee Preview**, and Advertising → Reports → Sponsored Products **Campaign** report
by day. Type a landed cost (share of price) and their target ACoS. The page shows one number,
then the aged-inventory surcharge (Amazon's own estimate where the report carries it), the
cliff at the next snapshot, the low-inventory-level fee by size tier (from Fee Preview), charged only when both the 30- and 90-day supply are under 28, with the exemptions the report shows, units past a
fee edge at their real units, and break-even ACoS per SKU against their target.

**Nothing leaves their browser.** FileReader in, `/lib/call.js` arithmetic, no analytics script,
the only request the public rate card. `scripts/call-page.test.mjs` holds that; privacy §1
"Booking a call" says it.

**The engine's arithmetic.** `/lib/call.js` ports the ingest's report reading and
`inventory_econ.run`'s surcharge and low-inventory fee; `lib/call.test.mjs` holds it to
`lib/call.golden.json`, which `engine/scripts/call_golden.py` writes by running the engine's
own parser and model on its fixtures. Regenerate after any change to `ingest/readers.py`,
`ingest/headers.py`, `ingest/inventory_health.py`, `models/fee_schedule.py` or
`models/inventory_econ.py`:

    cd engine && uv run python scripts/call_golden.py && cd .. && npm test

Two figures are the call's own and say so: the next-snapshot cliff (Amazon's 241–270 day
estimate × (5.45 − 1.50) / 1.50, the learn spreadsheet's rule) and break-even ACoS from Amazon's
own fee estimates in Fee Preview and the typed landed cost. The engine has no per-SKU
break-even ACoS yet; its ad threshold is catalogue-wide (`ad_efficiency`, 1 / average margin).
