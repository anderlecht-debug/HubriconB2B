# Legal review: the card plan's terms and privacy policy

> **Superseded on billing again, 12 Dec 2026.** There is no refund: the first $1,000 is charged when
> the client signs and kept, and after it each 30-day month is charged $1,000 only once the moves made
> in it prove $1,000 on the client's own numbers; a month that doesn't, by day 75 after it began at the
> latest, is not charged (docs/history/SPEC.md section 0.11). The note of 6 Dec below describes 6 to 12
> December.

> **Superseded on billing again, 6 Dec 2026.** The first $1,000 is now charged when the client
> signs and refunded in full, automatically, if the moves Hubris makes in the first 30 days don't
> prove $1,000 on their own numbers once graded, by day 75 at the latest (docs/history/SPEC.md
> section 0.6). Where the note below says the card is charged once
> $1,000 is proven, it describes the plan of 2 to 6 December.
>
> **Superseded on billing, 2 Dec 2026.** The card is now charged once $1,000 is proven on the
> client's own numbers, with no 14-day wait (docs/history/SPEC.md 7.7; tasks 5c-1 and 5c-2).
> Where this review describes a charge on the first sealed call delivered or a 14-day wait, it
> describes the earlier plan. Kept for the record; Hagen decided on 2 Dec 2026 there is no lawyer
> review.

A draft for Hagen, and for an attorney if one can read it, written on 29 Nov 2026 on the branch
`fix/referee-legal` (from `origin/launch/v2`). It changes `terms.html` and `privacy.html` to match
Hagen's three decisions of 29 Nov 2026 and the red team's table
(`scratchpad/council/feynman-on-launch-v2.md`). The pages describe what the product does. Nothing
here is legal or tax advice: every question for a lawyer or an accountant is asked below, not
answered. This folder is never deployed (`.vercelignore` lists `/docs`), so these notes stay out of
the public page source, where the two review comments used to sit (R28).

Hagen's decisions, as this file names them:

- **H1, AI processing:** allow it, and say so. The privacy policy names Anthropic as a provider
  beside Stripe and Supabase, says what is sent and why, and drops the sentence that files never go
  to an AI provider.
- **H2, names:** keep them, disclose, delete on request.
- **H3, retention:** bank and invoice files deleted after a client leaves, or at once on request;
  the Record of sealed calls and grades stays [sourced: H3, 30 days after cancelling].

## What changed on the pages

Terms (`terms.html`):

- The review comment at the top of the page is gone; every point in it is under "Carried over"
  below (R28).
- The wait for the first call is stated in the summary panel, *What Hubricon does* and *The price,
  and how it is charged*: if no sealed call reaches the client within the wait, nothing is ever
  charged and the plan ends (R29). The wait is 14 days of checkout [sourced: lib/checkout.js GOLIVE_DEADLINE_DAYS].
- Payment is written as what happens, whatever Stripe does underneath. The card is saved at
  checkout. The first charge falls the day the first sealed call is delivered, then monthly.
  The fee is $1,000 a month [sourced: lib/checkout.js MONTHLY_FEE_USD]. Cancelling before that charges nothing; cancelling
  later stops the next charge and the paid month runs to its end. A failed charge is tried again,
  with an email, and then the plan ends.
- Cancelling now reads *online, with the link in the email: open it and confirm*, which holds for
  both routes the code takes (Stripe's billing page at its cancel step, or our own one-button page,
  `lib/checkout_routes.js`).
- What the client sends now includes an invoicing export, rewritten to date, description and amount.
- A price is graded on what invoices show: the price paid and the number of jobs done, before the
  raise and after it. *How many said yes* is gone from both pages (R8), and the pooling example now
  reads *how a price raise changed the number of jobs done*.
- The card plan no longer names *price realised* or *direct* as its own grades. Each grade names
  its kind from the list in *How your Profit Record counts a dollar* (R9; see U8).
- Another move the client is weighing (a hire, a truck, an ad contract, a tip): the client replies
  to any email with it, and it is sealed with its dollars and what its grade will rest on (R33).
- *The founder checks each call before it reaches you* is stated, as REFEREE.md's Delivery section
  and the welcome email already say.
- Bank statements and invoicing exports are deleted after cancelling, or at once on request, and
  the Record stays [sourced: H3, 30 days after cancelling].
- Lines that announced an absence now say what is there: *every one of them is on this page*, *You
  start it online*, *It runs month to month*, *Leaving is free*. Both meta descriptions say
  *started online* in place of *with no call*.

Privacy (`privacy.html`):

- The review comment at the top is gone (R28).
- Section 3 is now *AI processing* (`#ai`). It names Anthropic's Claude, says what it reads (the
  dates, descriptions and amounts in the files a client sends, after the browser's rewrite and mask,
  and typed prices) and why (to prepare the calls), and that the founder reviews every call before it
  is sent. The sentence that raw reports and uploaded files are never sent to an AI provider is gone,
  and the Anthropic row in section 4 says the same as section 3 (H1, R24).
- Names: a description can name a private person; descriptions are stored as they appear, names
  included, and used only to match payees and jobs. A call's notice and the Record carry the name of
  the vendor or payee the call is about (H2, R27).
- Retention: bank statements and invoicing exports are deleted after cancelling, or at once on
  request, with the founder's working copy; the Record stays; anything else is deleted within thirty
  days of a request, as before [sourced: H3, 30 days after cancelling].
- What is stored is the three-column rewrite, and the original file stays on the client's computer
  (R26). The mask is described as the code does it: every run of six or more digits masked to its
  last four (see U1).
- From an invoicing export: the date, description and amount of each line. The old list (what the
  job was, whether it was accepted or paid, customer columns left unread) is gone (R7).
- A working copy of a call's lines sits on the founder's computer while the call is prepared, in a
  folder kept out of git (`tools/new_run.py` copies each input into `runs/<code>/inputs/`).
- *Billing* in section 1 states the wait too [sourced: lib/checkout.js GOLIVE_DEADLINE_DAYS, 14 days].

A new test, `scripts/legal-pages.test.mjs`, holds both pages to this: no comment but the build
markers, the wait equal to the checkout's constant, no *said yes*, Anthropic named in the providers'
table, and the deletion sentences.

## Points I was unsure of

- **U1, the mask.** `lib/bank.js` masks runs of six or more digits in a row. A card number written in
  groups of four, such as `4111 1111 1111 1111`, passes it and the server's check [sourced: R25].
  H1 says account and card numbers are masked first in the browser; the pages describe the mechanism
  instead, so they stay true. Once the mask catches long digit runs split by spaces or dashes, the
  pages can say *account and card numbers*.
- **U2, the invoicing export is not on launch/v2.** `api/intake.js` takes `bank_statement` and
  `price_list` only (R7). The pages describe it as the brief does: rewritten in the browser to date,
  description and amount, digit runs masked, the rewrite stored. Check each sentence against the
  reader when it lands, and merge with it, not before. Which page rewrites it (/start, the upload
  page, or both) is not known here.
- **U3, Anthropic's training sentence.** *Anthropic's commercial terms prohibit it from training on
  data submitted through its API* is kept as it was. It covers the brief narrator and the reply
  triage, which use `ANTHROPIC_API_KEY`. The agents that prepare calls run in Claude Code today
  (`docs/agents/INNER_LOOP.md`). If that runs on a personal Pro or Max plan, Anthropic's consumer
  terms apply, and they treat training differently [inference: not checked against Anthropic's
  current terms]. Confirm the account is an API, Team or Enterprise one, or change the sentence.
  How long Anthropic keeps what it is sent is set by its terms for that account; the pages say
  nothing about it.
- **U4, store exports and Claude.** Section 3 says Claude reads the dates, descriptions and amounts
  in the files a client sends. If the agents also read a store client's raw Shopify orders export,
  that file carries customer names, emails and addresses as Shopify stores them, and section 3 then
  needs a line. Say whether the inner loop reads store exports or only the engine's tables.
- **U5, deletion has no code behind it.** No code deletes a client's files [sourced: a search of
  engine/, lib/ and api/ on 29 Nov 2026]. Deleting after cancelling needs a scheduled job or a dated
  step on your list, and it has to reach the local run folder too. *At once if you ask* needs a
  command: today `hubricon request open --kind deletion` starts a clock
  [sourced: engine cli.py DATA_REQUEST_DAYS, 30 days]. Either add a same-day kind, or say what *at
  once* means (for example, the same working day).
- **U6, typed prices.** H3 names bank and invoice files. Typed prices follow the general rule
  (deleted within thirty days of a request, not on their own after cancelling). Say if they should
  follow the bank files.
- **U7, names on the sealed Record.** A call names the vendor or payee it is about, and the Record
  refuses every edit and deletion (`seal.py`; migration `20260925000002_record_seal.sql`). A call
  about a payee who is a private person keeps that name after the files are deleted, and the privacy
  page now says the Record carries the name. Two ways out: calls name a private person by role (*a
  payee*), or the attorney confirms the sealed Record may keep it (A5).
- **U8, grade names (R9).** The home page, /offer, /how-it-works and /start name *direct*, *price
  realised* and *forecast check*. The terms' list (`scripts/blocks/attribution.html`, carried word
  for word by the terms, /honesty and the portal) names direct, isolated, attributable and
  unmeasurable. The card plan now points to that list. Decide: add the new kinds to the block, or use
  the four on the pages. Also open: `hubricon measure` stamps a typed number *direct* (R9), and a
  smaller card fee on the next statement is not a direct dollar (R10).
- **U9, the stop rests on the hourly job.** The job needs `STRIPE_SECRET_KEY` in GitHub's Production
  environment, which docs/history/HUBRICON.md recorded as absent on 2026-09-25. Without it the trial runs to
  Stripe's limit and then charges the fee [sourced: R2; lib/checkout.js TRIAL_BACKSTOP_DAYS, 730 days].
  The terms now state the wait plainly, so this has to hold before the first card is saved: confirm
  the key, or move the stop inside Stripe as R2 proposes.
- **U10, the charge day for a by-hand client.** Run from the command line, `hubricon golive` counts
  a call as delivered on the day it was sealed (R4). The terms say the charge falls on the day it is
  delivered. Run go-live on the day the call reaches the client, or make the command refuse without a
  sent notice.
- **U11, a bank or prices buyer cannot be served yet.** Nothing in the code seals and delivers a
  call for platform `any` (R1), so today every such buyer reaches the end of the wait and is
  cancelled with nothing charged. The terms stay true, because that is the safe failure, but they
  describe a service that needs the `hubricon call` command R1 proposes.
- **U12, a failed charge.** *Tried again over the following days, and you are emailed; if it still
  fails, the plan ends* is true only if the Stripe dashboard's retry and failed-payment email settings
  are on and end the subscription after the last retry. Those settings are not in the repo. Confirm.
- **U13, cancelling after go-live.** *The month already paid for runs to its end* needs the Stripe
  billing portal's cancel mode set to the end of the period. That is a dashboard setting, not in the
  repo. Before go-live the code ends the subscription at once (R5).
- **U14, who can see the files.** The pages say the founder alone, plus Anthropic's Claude while a
  call is prepared and the weekly GitHub job in memory (section 4). Confirm no one else, a contractor
  or an assistant, will be given production access or the run folders.
- **U15, your earlier rule.** *Ask for nothing that contains customer personal data* (Hagen, 23 Nov
  2026, docs/history/SUPPLY_VARIABILITY.md section 8.1). Bank and invoice lines can name customers, and H2 keeps
  them, disclosed. Say whether H2 replaces the earlier rule for these files.
- **U16, privacy section 7** (CCPA, GDPR, processor for *your store's data*) is unchanged. Whether it
  fits bank and invoice lines that name private people is A5.
- **U17, pages outside this branch that say otherwise.** `your-data.html` still says raw reports and
  uploads never go to an AI provider [sourced: your-data.html, the Never tile and the paragraph
  under it]. /start's one-day storage sentence says less than the privacy page (R22). The home page,
  /offer, /how-it-works and /start still carry *how many said yes*, *plus your invoices* and *price
  realised* (R7, R8, R9). The welcome email still opens its last paragraph with *What I said on the
  phone stands. Hubricon is new.* (R30).

## Carried over from the review comments that were in the HTML

Every point of the two comments removed under R28, and where it stands now. T is the terms'
comment, P the privacy policy's, each in its old order.

Terms comment:

- **T1, the code under the terms was not on the branch.** The go-live trial, `hubricon golive` and
  the bank and price readers are now on launch/v2 (lib/checkout.js, golive.py, api/intake.js). The
  invoicing reader is still to come (U2).
- **T2, the charge day.** Still open (U10).
- **T3, cancelling before go-live.** Done in code: the cancel link ends a trialing subscription at
  once (R5). The portal's cancel mode is U13.
- **T4, a deadline if go-live never happens.** Chosen and stated:
  14 days of checkout [sourced: lib/checkout.js GOLIVE_DEADLINE_DAYS].
- **T5, a failed charge.** U12.
- **T6, the refund line.** *Not refunded, except where the law requires it* is kept word for word
  (A6).
- **T7, price realised.** U8.
- **T8, a move the client brings, and advice.** The reply route is now written (A4).
- **T9, Texas telemarketing.** A1.
- **T10, pooling.** A3.
- **T11, acceptance.** The terms say *By starting the card plan at checkout*; /start says *Paying
  means you agree to the card plan's terms* (`scripts/start-page.test.mjs` holds it). Nothing is paid
  at checkout now, so make the two match when /start next changes.
- **T12, the effective date and the approval line.** Both pages say *Effective November 30, 2026*;
  the terms' meta line says *Approved by Hagen Simmons, founder*, which is true once you merge. Change
  the date to the merge day if that is later. If anyone started the card plan on 28 Nov 2026 or
  29 Nov 2026 under the earlier wording, their terms need a line.
- **T13, not covered, and nothing added.** A change of price, sales tax (see the accountant),
  receipts, and the four-to-eight-week grading window REFEREE.md gives a price move. The first call
  still has no set date; what is new is what happens at the end of the wait.
- **T14, pages that should say the same.** U17.

Privacy comment:

- **P1, the readers were not on the branch.** The bank and price readers are now there; the
  invoicing reader is U2.
- **P2, AI providers.** Settled by H1.
- **P3, account numbers and *stored as sent*.** Settled: the three-column rewrite is what is stored
  (R26). The mask's gap is U1.
- **P4, people's names.** Settled by H2. Section 7's fit is A5, and the earlier rule is U15.
- **P5, retention.** Settled by H3. The code to do it is U5.
- **P6, who can see the files.** U14.
- **P7, the upload link's life.** Stated as one year for a link sent at card checkout and ninety days
  for any other [sourced: lib/provision.js TOKEN_DAYS].
- **P8, /start's day in the browser.** Unchanged on the privacy page; /start's own sentence is R22.
- **P9, pooling.** A3.
- **P10, *before you check out* and the effective date.** Kept; the date is T12.

## For the attorney

The four the red team named:

- **A1, a card taken during a Texas cold call.** REFEREE.md records that a caller is exempt from
  Texas telemarketing registration only if the sale is not completed on the call, and that
  registration costs $200 plus $10,000 of security [sourced: REFEREE.md, not checked here].
  The terms say the plan starts at checkout on hubricon.com/start and say nothing about
  calls. May Hagen stay on the line while an owner pays on the page, or must the owner pay after
  hanging up?
- **A2, the charge timing as described.** The card is saved at checkout and nothing is charged that
  day. The first charge falls on a day Hubricon's delivery decides (the first sealed call), within
  the wait or never, then monthly until cancelled [sourced: terms.html; lib/checkout.js, 14 days].
  Do automatic-renewal and negative-option rules, and the card networks' rules for a free period that
  turns into a paid subscription, apply here? If they do, are the line beside the pay button,
  Stripe's page note and the terms enough, or is a reminder before the first charge needed?
- **A3, pooling outcomes across competing shops.** With the separate consent in section 10, a card
  client's account adds outcomes only: what a kind of move did, as a share or a rate, never one
  business's prices. REFEREE.md names a pooled price book across competitors in one metro as an
  antitrust risk. Is pooling the outcome of price raises among A/C contractors in one metro safe, and
  with what minimum number of businesses and what delay? No code pools a referee outcome today.
- **A4, advice on moves such as a hire or a loan.** The terms say any money move a client is
  weighing can be called, sealed and graded. Is a dollar call on a hire, a truck or a loan financial,
  tax or accounting advice that needs a licence, or a line in the terms? The terms have no line on
  advice, and this draft adds none.

Added by this draft:

- **A5, names of private persons in bank and invoice lines.** They are stored as sent, used only to
  match, read by Claude, and deleted after cancelling or on request, except a name a sealed call
  carries, which stays on a Record that refuses deletion (U7). Which privacy laws reach these people,
  who never dealt with Hubricon, and does section 7 of the policy fit them?
- **A6, the refund line and the cap.** *Not refunded, except where the law requires it*, and the
  liability cap in section 12, which on the card plan is at least one month's fee
  [sourced: terms.html section 12, $1,000].

## For an accountant

- **Texas sales tax.** Does Texas sales tax apply to this service at its monthly fee, for example as
  a data processing or information service, and if so on how much of the charge [inference: the red
  team's framing, not checked]? The terms and the checkout say nothing about tax today; if it applies,
  both need a line, and the tax needs collecting.

## Next action

- Answer U3, U5 and U9 first: they decide whether three sentences on the pages are true on the day the first card is saved (Claude's training terms, the deletion after cancelling, and the stop at the end of the wait).
