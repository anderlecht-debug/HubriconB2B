# What Hubricon is

*The reference answer. If you are an assistant picking this repo up cold, read this
first, then `MONOPOLY.md` for what the business is building toward and the rules every
change is held to, `BRAND.md` for how everything looks and sounds, `docs/history/OPERATIONS.md` for
how the machine runs and `docs/history/GROWTH.md` for where customers come from. Last rewritten 2026-09-11; the guarantee section 2026-09-25.
The rebuild decided on 2026-09-27 is governed by `docs/history/HUBRICON_SPEC.md`: where it and this file
disagree, the spec wins, and nothing in it licenses a claim this file's honesty rules forbid.*

---

## The one-paragraph answer

Hubricon is a done-for-you service that makes the money decisions inside a product
brand's Amazon or Shopify account — what to price, what to stop spending on ads,
what to reorder, what to claim back from Amazon — and records every one of those
decisions with the dollars it was expected to earn before it happened and the
dollars it actually earned afterwards, measured from the client's own later
exports. That record is called the **Profit Record**, and it is the product. The
fee is $6,000 a month, flat. The first month is free. Every invoice after that is
held until the Profit Record shows more value than Hubricon has billed since day
one, and voided unsent if it does not; a client who leaves is trued up to the
Record. It is run by one person.

---

## Who the customer is

A private-label brand doing **$1M–$30M a year** on Amazon, on Shopify, or
on both (the founder's decision of 2026-09-27, `docs/history/HUBRICON_SPEC.md`; it was $3M–$20M). Ten or more SKUs. Their own brand, not wholesale or arbitrage. Someone
who owns the goals and is tired of being the only person in the building who runs
the numbers.

The defining feature of this customer is not size, it is **the absence of a finance
function**. At $5M a year they are too big to run the business on instinct and too
small to employ anyone whose job is to know what a SKU actually keeps. So the
numbers exist, in five different reports, and nobody reconciles them.

What they already pay for, and what it does not do:

| They have | What it does | What it doesn't |
|---|---|---|
| Sellerboard, Helium 10, Triple Whale (avg 5.4 tools) | Report what happened | Decide anything, or grade a decision |
| A PPC agency | Runs ads, bills a % of spend | Touch price, inventory or claims; prove what it earned |
| A fractional CFO, sometimes | P&L altitude | SKU-level anything |
| A reimbursement service | Files claims, keeps 20–25% | Everything else |

Nobody in that stack can answer "which decision made the profit". That gap is the
entire business.

**Who it is not for:** someone who wants day-to-day creative campaign management,
or another dashboard subscription. **The honesty check the band carries:** the arithmetic
below, written for the old $3M floor, says a $2M brand has roughly $3,600 a month to find,
under the $6,000 fee. The site therefore never claims the bill is cleared at the bottom of
the band; it says "we only take on accounts where the arithmetic clears the bill, and if
yours doesn't, we tell you on the call", and the guarantee makes a wrong call cost
Hubricon, not the client. The floor arithmetic as it stood: on the page's own inputs (20% of ad spend leaking, 1% of FBA revenue
recoverable) a $2M brand has roughly $3,600 a month to find and a $3M brand roughly
$5,400, so below $3M every invoice voids and the service runs unpaid. Since
2026-09-18 the site's application books every brand that answers its four
questions; one under $1M or on someone else's label arrives tagged `fit:q2` in
the booking's `utm_content` (`fit:a7` in the band), and Hagen settles it on the call;
nothing in the engine reads that tag. The operator provisions every non-test booking
and sends the call prep; nothing that belongs to a client follows until the yes
(`lifecycle.py`, since 2026-10-01). The
below-the-bar screen (Teardown, Recovery Only request, position list) is gone from
the site. Recovery Only is offered by Hagen, by email, after the call; `api/gate.js` still
accepts that request, but nothing on the site posts to it.

---

## What Hubricon actually does

Five money decisions, made for the client, inside their own account.

1. **Prices.** Per-SKU demand elasticity with a 95% confidence interval, then the
   profit-maximising price derived from it. Steps are capped at 5% per SKU per
   two-week cycle. On Amazon the Buy Box share is read while the step is live, so a
   step too far is caught in days; a Shopify store has no Buy Box and nothing reads
   its conversion rate yet, so a Shopify step is read on the client's own orders,
   the units the product sells before and after it.
2. **Ads.** Every Amazon or Google search term that spent with zero attributed
   sales, listed in dollars and negative-matched. Meta is read at campaign level, so
   a Meta campaign is trimmed toward its break-even, never named ad set by ad set. The account's spend-response curve is
   fitted and the break-even point derived from the client's own margin, rather
   than from a target somebody typed into a tool.
3. **Inventory.** Twenty thousand simulated demand paths per SKU against supplier
   lead times, producing a stockout probability, a reorder date and a quantity.
   The newsvendor critical fractile sets the service level each SKU's margin
   actually justifies, so a 40%-margin SKU and a 6%-margin SKU are not treated
   alike.
4. **Fees.** Robust-z and CUSUM change detection over every fee-per-unit,
   conversion and spend series, so a $0.30 per-unit fee change is caught in the
   cycle it happens rather than the quarter after. Plus size and weight band
   cliffs: the ounce or inch over an edge that is paid on every unit.
5. **Claims (Amazon only).** Four of the client's own exports reconciled against
   what Amazon has already paid, to find what its automatic reimbursement missed
   or underpaid, then filed inside the 60 and 120-day windows.

Prices and ads are executed by Hubricon under a standing mandate the client sets
at kickoff. Reorders and claims are prepared, dated and valued, and wait for an
explicit yes. Everything else — a bigger price step, a new campaign, anything
touching inventory orders — needs written approval.

**The network (2026-09-25).** Every consenting account makes every account safer.
When Amazon moves a fee it moves it for everyone, and a step that shows in three or
more accounts at once is told to every client who pays that fee — sooner, and with
fewer false alarms, than one account's own sweep can manage (`fleet.py`; by hand
for now, weekly after the models once the sweep step on the branch `workflow-fleet` lands; who is told is one constant, `fleet.RECIPIENT_POLICY`, and the
founder's call). No client's data informs another unless they granted the separate
`network` consent; what leaves an account is an event (which fee, which way,
roughly when, by what ratio), never a figure of theirs, their name, a SKU or an
ASIN; every alert says how many accounts stand behind it. The same accounts feed
`hubricon book`, what each kind of move has actually delivered, measured over
promised — report only, for now. Migration `20260925000003_network.sql` was
applied to production on 2026-09-25; the pass stays inert until three clients have
said yes.

**Access.** One permissions-scoped user on Seller Central with exactly four
permissions (Business Reports view, Fulfillment reports view, Pricing edit,
Campaign Manager edit), or one Shopify staff account (Grow, Advanced or Plus) with a
role limited to Orders (view, export), Products (view, view cost, edit price,
export), Discounts and Analytics reports, and no access to Finance, payouts,
Customers, Settings or apps; a Shopify store's Meta and Google ad accounts are
granted separately (Meta partner access, Google Ads Standard). None can touch
banking, tax, payouts or account settings, and each is revocable by the client.
Shopify payouts come by upload, since the seat has no Finance access. Clients who prefer not
to grant a seat can send CSV exports through a secure upload page instead.

---

## The Profit Record, which is the actual product

This is the thing to understand. Everything else follows from it.

Ad attribution tools answer "which ad made the sale". Nothing answers "which
decision made the profit". A brand owner raises a price in March, cuts a campaign
in April, reorders early in May, and next month's payout is one number that hides
whether any of it worked.

The Profit Record fixes that. Before a move goes live it is written down with the
dollars Hubricon expects it to earn. Afterwards it is measured from the client's
own Seller Central or Shopify exports and graded by **how we know**:

- **direct** — confirmed by the platform's own record (Amazon paid the claim)
- **isolated** — measured on the exact line the move named
- **attributable** — measured against a stated counterfactual
- **unmeasurable** — we could not isolate it, so nothing is banked and the row says so

Four guards are written in `measurement.py`'s docstring. Three are enforced in
code: the cap (centrally, in `_verdict`), the materiality floor (centrally, after
every family runs) and one dollar, one move (`_dedupe_overlapping`). **Persistence is
enforced month by month** (since 2026-09-30): `monthly.py` re-measures every made move on
each closed month's exports alone, so a leak that stopped holding earns nothing that month,
and that is the figure every invoice is judged on and every client surface calls "proven"
(`value.proven_since_day_one`, since 2026-10-01). The measurement families themselves still
do not re-read the latest export or emit `reverted`, so the "measured so far" figure shown
before a client's first month closes carries no persistence and says so in its label.

1. **Capped at the promise.** An isolated or attributable result is banked at the
   expected figure; any excess is recorded and named, never totalled. (Direct is
   exempt: a claim pays what Amazon pays.)
2. **Materiality floor.** Under a threshold the move closes rather than banking noise.
3. **Persistence.** The effect must still be present in the latest export. One
   lucky period is not a result.
4. **One dollar, one move.** The same SKU-period movement is credited once.

Misses stay on the record. A move that came in under its expectation is shown at
what it actually earned. This is deliberate: the record is the only thing on the
page that can cost Hubricon money, so it is the one number that cannot be inflated.

The record separates two states:

- **Proven** — measured on the client's own later exports, or paid by Amazon.
- **Found, not yet banked** — a move actually executed at its expected dollars but
  not yet measured, plus a claim actually filed but not yet paid. Strictly that:
  a move merely *issued* does not count, and a claim merely *detected* does not
  count (`value.py`, `IDENTIFIED_CLAIM_STATES = ("filed",)`).

The client can export the whole record, free, within one working day, any day,
including the day they cancel.

---

## Why it is priced the way it is

**$6,000 a month, flat. One plan. No tiers, no setup fee, never a percentage of
spend.**

Four reasons, in order of importance.

**1. The fee has to be small against the arithmetic.** On a $5M brand, the low end
of two industry numbers Hubricon did not invent is about $9,000 a month leaking or
owed before a price is touched: roughly $5,000 of non-converting ad spend on a
$25k ad account, and roughly $4,000 a month of recoverable FBA revenue. Those are
labelled on the site as arithmetic from named, interested sources, not as results.

**2. Flat fee removes the incentive problem that gets agencies fired.** A PPC
agency billing a percentage of spend profits when spend goes up. Hubricon's advice
can never inflate its own invoice, which is why "flat fee, never a % of your ad
spend" is a headline term rather than a footnote.

**3. It replaces a stack that costs more and measures nothing.** Assembled
separately — tools, a PPC agency, a recovery service taking a cut, a fractional
CFO — the same functions run $5,700 to $15,000+ a month, and none of those vendors
executes across all of it or grades any of it.

**4. It is a one-person service.** The person who builds the models makes the moves
and takes the calls. There is no account manager and no support tier. That caps
how many accounts can run at once, but no ceiling is published and no brand is
refused, because the founder takes every call.

### The guarantee: Proven or Void, month by month

Since 2026-09-30 the guarantee runs per month, as `docs/history/HUBRICON_SPEC.md` ("The
mechanics") specifies; until then it was one cumulative bar (proven plus found
since day one against everything billed). The four layers are the spec's, all in
`terms.html` §3 and §5 and all enforced in code; `hubricon promises` names any that
cannot run for want of a secret or a migration.

- **The Proving Month is free.** Month 0 of the retainer, unconditionally, plus any
  month a referral earned (`free_months`). No card exists to charge.
- **Proven or void, every month on its own.** `monthly.py` re-measures every made
  move on each closed month's exports alone, against the move's own pre-move
  baseline, with the cap, the $25 floor and one dollar one move; a leak that
  stopped holding earns nothing that month (this is what makes persistence a rule).
  The weekly sweep writes one `record_months` row per client, month and channel a
  week after the month ends; the row stands (a trigger refuses any change but a
  dispute, which can only take dollars off). Billing runs in arrears: when the free
  months end the subscription starts with a trial to the end of the first billed
  month, so every invoice Stripe raises bills a month that has happened. The
  webhook holds each at draft; the operator's gate (`_month_gate`) waits until its
  month is measured, then sends it if the month's number is above the fee and
  voids it unsent if not. Found-but-unmeasured dollars do not count, and nothing
  carries between months. A paid invoice for a month that did not clear is
  **refunded to the bank, never credited**.
- **Service until proven.** A month that does not clear is not invoiced, and the
  work carries on.
- **The open exit.** Cancel by one email, effective immediately. The next operator
  pass checks every billed month once more against its own number after disputes,
  voids unpaid invoices for months that no longer clear and refunds paid ones
  (terms §5, within seven days). The month in progress is never invoiced.

**Signed off.** The plain-English attribution text (terms §3, the shared block in
`scripts/blocks/attribution.html`) and the per-month guarantee were approved by
Hagen Simmons, founder, on 2026-09-30, and shipped that day with the migration
`20261001000001_record_months.sql` applied (without it no month is measured, every
invoice waits held, and nobody is billed: the safe failure). The attorney's review
of the guarantee clause and the liability limit that the spec asked for was dropped
on 2026-12-02 ("I have no money so get rid of the lawyer sentiment"): Hagen reads
every terms change himself before the live switch.

Also: if the email announcing a planned move does not go out, nothing moves.
The veto window only opens on a sent notice, which is code, not policy.

What is explicitly **not** promised: a result. Forecasts are probabilities and
Amazon changes its fees without asking. The promise is that no month is billed
unless its own number cleared the fee, and that nobody leaves having paid for a
month that did not.

**The price of the free month** is a short testimonial and permission to publish an
anonymised result — asked once, on a private page, each a separate yes. Plus a
referral link: a founder sent gets the same free month, and when their first
invoice stands, the referrer's next month is credited.

**The downsell**, offered by email only and never on the site: Recovery Only. No
monthly fee, 25% of reimbursements Amazon actually pays on claims Hubricon filed.

---

## What the client actually experiences

| When | What happens | Their time |
|---|---|---|
| Day 0 | Four-question application, then book the 20-minute call on the spot; a prep panel says what to request in Seller Central first, and the call prep email repeats it | 2 + 20 min |
| The call | Their own reports opened and priced in their browser, nothing uploaded; they can print the reading to keep | 20 min |
| The yes | `hubricon retainer`: the agreed letter with the Proving Month's first and last day and what happens next, dated. A no (`hubricon declined`) means nothing more is sent unasked | — |
| Files | ~15 min of exports on the upload page, which remembers each file (Received / Read / Needs a fix) and shows their status line; one seat for the moves | 2–20 min |
| Once the core files land (or a day after the last one) | **First full read** (Profit Brief No. 001): every SKU's true net margin, stockout odds, demand curves, ad break-even, dated claims. Baseline recorded before anything is touched. For a client who said yes, the first moves go out with it | — |
| Kickoff | 90-day plan presented: quarterly targets and the three or four moves that get there. Standing mandate agreed. | 45 min |
| Every cycle | One email **before** anything moves, listing each planned move with its expected dollars and its seal. Inside the mandate it goes live after 72 hours unless they say no | 5–10 min |
| Weekly | A short note: what was found, what is sealed and holding, what is being watched, approved by Hagen before it is sent | 2 min |
| Every 2 weeks | **Profit Brief**: a short video plus a written letter, approved before it is sent | — |
| Each month | The month closes on its own exports: above $6,000 measured, that month is invoiced; at or below, it is free. Found-but-unmeasured dollars do not count | — |
| Leaving | One email. The exit letter always goes: the true-up, a seven-day link to the full export, and what to keep watching | — |

Total client time: about ninety minutes in month one, then five to ten minutes
every two weeks.

---

## How it is built

**Engine** — Python, in `engine/src/hubricon_engine/`. Around 770 tests.

- `models/` — margin, elasticity, pricing_engine, ad_efficiency, inventory_sim,
  inventory_econ, recovery, anomaly, forecast, cashflow, risk, health_score,
  fee_schedule
- `ingest/` — twenty parsers for Amazon and Shopify exports (business reports, SKU
  economics, PPC search terms, FBA inventory/returns/reimbursements, settlement
  transactions, Shopify orders/products/payouts/inventory, Meta and Google Ads, COGS)
- `value.py` / `measurement.py` / `billing.py` — the record, the grading, the gate
- `directives.py` / `issue.py` — moves drafted, emailed before they go live, veto windows
- `operator.py` / `cli.py` — the funnel machine and about forty commands
- `meter.py` / `economics.py` — what an account-month costs: tokens, characters, emails and runner seconds counted where they are incurred, the founder's minutes logged (`hubricon log`), all priced per account in `hubricon economics`
- `cold/` — the outbound engine that prices a public listing and writes to its seller

**Data** — Supabase Postgres, 42 migrations, ~55 tables, row-level security. Model
tables are service-role only; the client portal reads through RPCs.

**Client-facing** — static pages on Vercel: `index.html` (landing) and `apply.html` (the
booking step), both on the design system in `/assets/hubricon.css` since 2026-09-30;
`portal.html` (retired 2026-12-04 to `archive/portal-2026-12-04.html`: `/portal` leads to the owner
app at `/app`, docs/history/SPEC.md section 10. It was the client's own sign-in, called simply *Hubricon*: one proven number,
each month's real invoice state, named and sealed leaks, a heartbeat, one-click permission
withdrawal and a one-page print, since 2026-10-01), `intake.html` (secure upload, remembers
every file), `welcome.html`, `terms.html`, `privacy.html`, `call.html` and `verify.html`
(anyone checks a Record export in the browser), and `manifesto.html` (the argument at
length, rebuilt 2026-10-01), all on the same design system. The home page's
figures and charts are baked in from `data/` by `scripts/build-pages.mjs`; never type a
number into it. Superseded pages are in `archive/`, not deployed. Serverless routes in
`api/` for intake, consent, teardown and the Stripe webhook.

**Scheduled** — GitHub Actions. An hourly operator (outbound, replies, bookings,
nudges, first reads, billing gates; cold outbound held paused by default since
2026-09-30, `HUBRICON_COLD=on` resumes it), a daily issue job (Profit Briefs and the Buy Box
watch), a Monday sweep (ingest, models, measurement, and the move queue).

**Billing** — Stripe, invoiced by email, ACH, net-7. No card on file, ever.

---

## How customers arrive

Since 2026-09-27 (`docs/history/HUBRICON_SPEC.md`, "The funnel" and "Channel decision"):

1. **Content** names one public-data leak on the viewer's world. It is the one channel;
   cold outreach is paused on purpose until real proof exists.
2. **The home page** is short (the founder, 2026-10-01 evening) and proves the method on a
   real store's published orders, read by the engine: three calls made before, measured after
   (`data/store-study.json`, `/case-study`, labelled on every screen). It has one action:
   **Book your call**. The rest of the business is on the tabs' pages.
3. **/apply**: four answers, then the calendar. Every brand that answers can book.
4. **The call**: the exports are opened live and the leaks public pages cannot see
   (aged stock, the low-inventory fee, an ad target set wrong) are priced on screen.
5. **The Proving Month** — thirty days of the full service, free. Then **paid**, month
   to month, proven or void.

**Killed:** the per-prospect Teardown and the 60-second calculator (`/teardown` redirects
home; the page is in `archive/`, its arithmetic lives on in `lib/fees.js`). Retired
everywhere on 2026-09-30, as the spec's decision says ("supersedes the repo everywhere"):
terms §2 is now the call, the late-Teardown month is gone from the terms and the
operator, client emails and the portal call Issue 001 "your first full read", and
/method, /how-it-works and /sample-teardown are archived.

**Cold outreach, paused in code.** It was still running in production on 2026-09-30
(the hourly operator pushed leads to Instantly; 155 cold emails sent in all), and the
operator re-activated any campaign paused by hand. Since then the operator holds every
Hubricon campaign paused unless `HUBRICON_COLD=on`, and still syncs replies and sends
the replies the founder approved. It takes effect when main is deployed. The cold copy
(the Instantly campaign and `cold/`) still sells the Teardown; it is rewritten when cold
is revisited, which the spec ties to real proof.

---

## The vocabulary, and why it matters

These names are in force on every client surface. They came out of three judged
rounds against Hormozi's and Becker's standards plus a burned-seller read.

| Term | Means |
|---|---|
| **Managed Profit** | The paid engagement. Always said near "prices, ads, inventory, Amazon claims" — alone it reads as bookkeeping |
| **The Profit Record** | The ledger. "Every move gets a receipt" |
| **Hubricon** | The client's portal, said the way a seller says "open Seller Central" |
| **The Proving Month** | Month one, free |
| **Profit Brief No. NNN** | The fortnightly letter |
| **Before it goes live** | The veto queue |
| **Proven or Void** | The guarantee |
| **found / proven** | The two states of a dollar |
| **Recovery Only** | The downsell. Emails and terms only, never the site |
| **Paid on proof** | The brand line (2026-09-25): the whole business in three words. The hero's stamp, the footer, the manifesto, the seal's ring |
| **The seal** | A promise's fingerprint on the Profit Record, taken before its email is sent; the email prints the first twelve characters beside the expected dollars |

**Retired, and never to be reintroduced in client copy:** desk, ledger (the terms
define it once), quantitative, retainer (the terms keep it once as the legal noun),
engagement, directive, "three-minute brief", "40+ fee types", "you never log in
anywhere", "the gate is fit, not slots". The seller judge closes the tab on these.

---

## What is true today, and what is not

This matters more than anything else in this document, because the entire offer is
built on not overstating.

**True and verifiable in code:** the measurement grading and its four guards; the
void gate; the veto that cannot open on an unsent email; claims counted only when
Amazon actually pays; Issue 001 publishing when the core files are in, or a day after the last upload; the free export, fulfilled by the machine as a seven-day link once migration 20261001000005 is applied; the daily Buy
Box check; Amazon's 2026 peak fee card, verified against Amazon's own announcement.

**The Seal, live since 2026-09-25** (`seal.py`; migration
`20260925000002_record_seal.sql` applied to production that day): every move of a
real client (never an internal or test account) is fingerprinted and hash-chained onto the
client's Record before the email announcing it is sent, and the email prints its
seal beside the expected dollars; every measurement is chained after the promise
it answers; the table refuses every edit and deletion, the service role's
included; `hubricon seal verify` and the dependency-free
`scripts/verify-record.mjs` recompute all of it from the Record export, and name
the first broken entry. On a database without the table, moves go out unsealed and
`hubricon promises` says so. **Not true yet:** no external timestamp anchor
exists for the public head, and whoever owns the database could still rewrite
the table consistently; the Seal makes such a rewrite disagree with what clients'
inboxes and earlier exports already hold, which is evidence, not prevention.

**Also true and verifiable in code, since 2026-09-25 (the network):** only clients
who granted the separate `network` consent, and are current, are read as sources
(`fleet.consenting_accounts`, which `hubricon book` reads through too); nothing
leaves an account but an event; fewer than three agreeing accounts declare nothing
and say `insufficient_accounts`; every network alert says how many accounts stand
behind it; one change is announced once per client; `hubricon book` writes nothing.

**The store study, the proof since 2026-10-01 evening.** A real UK online retailer's published
order history ("Online Retail II", December 2009 to December 2011, UCI Machine Learning
Repository, CC BY 4.0), read by the engine unmodified (`engine/scripts/store_case_study.py` →
`data/store-study.json`). Each call is made from the orders before a cut-off and measured on
the orders after: repeat orders at the engine's own calibration cut-off (`clv.CALIBRATION_SHARE`,
June 7, 2011): 7,671 called, 7,865 placed; regular customers named as slipping away: 274 of 498
never came back, against 386 of 1,946 not named; peak-season units for the 200 best sellers,
called a month ahead: 0.8% apart over the quarter, up to 13.9% in a month, and each product's
80% range held only 56–66% of products. It claims no profit (no costs, ads or stock in the data)
and publishes no elasticity (wholesale prices fall with order size). It replaced a brand-level
Amazon study when Amazon began answering automated reads with "Continued access by an
unauthorized AI agent violates Amazon's Conditions of Use": no catalogue is read live.

**The public-data case study, on /case-study, second, since 2026-10-01 evening (on the home page 2026-09-30 to 2026-10-01).** One real Amazon
listing, read from its public page on 2026-09-03, priced by `lib/fees.js` (the engine's
fee card, golden-tested against the Python) and simulated 10,000 years by
`scripts/case-study.mjs`: a weight-band step of $0.26 a unit ($0.28 on the peak card),
$6,400 to $19,200 a year. Every figure is an estimate and says so; the page names the
category and band, never the brand (the input, `scripts/case-study/listing.json`, is
git-ignored because the repo is public, and never deployed; `scripts/case-study.test.mjs`
fails if the name reaches a published file).
It is proof of method, not a result. Check the listing by eye before each publish. On
2026-10-01 a real browser read the live page and its screenshot was checked: price,
fulfilment, weight and size unchanged, so the 8 oz step holds; rank #102 in Automotive
against #99 at capture, which the page dates to its read.

**How often public data shows nothing, measured.** Of 1,856 Amazon brands with a priced
listing in the harvest, the engine's detectors found nothing to say about 1,473 (79.4%)
on 2026-09-30 (`engine/scripts/silence_rate.py`). The "roughly half" in COLD_ENGINE.md
was an expectation; the site prints the measured figure.

**The cash horizon and the low-inventory fee, since 2026-10-01.** The cash horizon models
Amazon's DD+7 reserve, its 14-day settlement and the bank transfer, and counts what Amazon
already holds on day one. The low-inventory-level fee is priced by size tier, on Amazon's
30/90-day rule, where a report names the tier (Fee Preview on /call); otherwise at the lowest
row of its kind, labelled assumed. The bulky rows were read from Amazon's page and
corroborated 2026-10-04 by three third-party 2026 guides, two giving the rows and all three
that bulky items are charged; Amazon's own page not re-read. The storage utilization surcharge is not
modelled.

**Not true, and never to be implied:** there are **zero paying customers and zero
published results**. `/results` redirects to `/honesty`, which leads with how every number on the site is made; no page carries a results wall
until a client fills one (the founder took the empty wall off on 2026-10-01: it "only hurts us"). No testimonial,
logo, client count or dollar result may appear until a real one exists. Industry
statistics on the site are labelled as arithmetic from named, interested sources,
because research found no independent study behind any of them — and one claim
("40% of reimbursements die unfiled") was deleted outright because its citation
chain is broken.

**Each thing says what it is, never what it isn't, and never claims more than it is**
(the founder, 2026-11-29: "we have no trust by us saying that we have no clients we're
losing out on them. Get rid of that, but do not lie to them. At no part of the website do I
want to lie to the customers saying that anything is proven, but I also don't want to tell
them that it's not. That's bad practice."). The fact above stays true and stays here; the
site no longer announces it. A figure names its source ("Modeled from public data",
"Simulated", "An invented example"), because without that a reader could take it for a
client's result: that is description, not a disclaimer, and it stays. What goes, from every
public page: "no clients", "no client results", "not a client", "not a result", "no paying
client", "no measured result", "Hubricon is new", "we say that first", and every sentence,
FAQ entry or heading whose job is to announce an absence. What never appears either: a client
count, a testimonial, a logo, "proven" or "results" as a claim, "trusted by", "our clients".
What we promise and do not promise about outcomes ("We do not promise a result") is a term,
not an apology, and stays. A limit of the method is said as what it rests on (the Seal is
dated by Hubricon's own clock; public data sees a listing's outside). This replaces "says so
first" here and in `docs/history/HUBRICON_SPEC.md`; `scripts/says-what-it-is.test.mjs` checks every
served page.

Every judge across three rounds named the same thing as the largest remaining gap:
the missing client results. No copy closes that. Only the first five brands do.

**Known gaps that are founder actions, not code problems** — see the full table in
`docs/history/OPERATIONS.md`: `STRIPE_SECRET_KEY` and `STRIPE_PRICE_ID` need adding to GitHub's
Production environment before the operator can bill, hold, void or refund (as of
2026-09-25 they are absent; Vercel's webhook has its keys); `npm run stripe:setup`
must run once to subscribe the webhook to every invoice event and rename the
product; `hubricon stripe-smoke` with a test key proves the Stripe calls; the
four-permission seat cannot open a support case, so claims are filed with the
client's yes.

---

## Where to look

| Question | File |
|---|---|
| How the machine runs, and the ten decisions taken on 2026-09-11 | `docs/history/OPERATIONS.md` |
| Where leads come from, free | `docs/history/GROWTH.md` |
| The offer, as a stranger reads it | `index.html` |
| What a client is owed, legally | `terms.html` |
| The record, graded | `engine/src/hubricon_engine/{value,measurement}.py` |
| The gate that voids an invoice | `engine/src/hubricon_engine/billing.py` |
| Turning on the 90-second demo | `docs/history/OPERATIONS.md`, one constant in two files |
| What the business is building toward, and the moat test every change passes | `MONOPOLY.md` |
| The brand: the line, the voice, the tokens, the assets and how to regenerate them | `BRAND.md` |
| The argument at length, for founders | `manifesto.html` (/manifesto) |
| Every promise sealed, and how anyone checks one | `engine/src/hubricon_engine/seal.py`, `scripts/verify-record.mjs` |

---

*Founder: Hagen Simmons, Dallas, Texas. Applied mathematics at the University of
North Texas, minor in actuarial science. One person, every account.*
