# How Hubricon sells: a commission team of cold callers

Set by the founder on 2026-12-17. Hagen does not sell. A team of callers paid on commission does, and the business
builds everything that team needs, from finding the callers to paying them.

This file is the plan. Nothing in it is built yet, and three decisions in "Open questions" wait for Hagen. Where it
says what the law requires, it is a reading of public sources for planning, not legal advice: a lawyer reads the
agreement before the first caller signs.

## In his words (2026-12-17)

"We need to be able, for me, to build a big 40% commission team and make it easy to manage my employees. And train
them on cold calls, cold voice mails, cold voice memos, and just hyperscale with a team of cold callers. Commission
only, of course, because I have no money. But what needs to happen now, all the way to finding the employees and
getting them paid, needs to be built properly."

And why: "I'm not good at sales, not good at pitches, so why would I waste my time? Instead, I'll find people that can
do it, incentivize them with the money that they can make and potentially can make, and grow."

## The one fact the whole design rests on

**Commission-only works for independent contractors, not for employees.** [sourced, see "The law" below]

- An employee who sells by phone is an *inside* salesperson. The federal outside-sales exemption covers only people
  who sell away from the employer's place of business, and a home office used to make calls counts as a place of
  business. So a commission-only phone employee must still be paid at least the minimum wage ($7.25 an hour in Texas)
  for every hour worked, every week, whatever they close. Hubricon cannot pay that today.
- So callers are **independent sales contractors** (1099), and the system is built so they really are: they choose
  their hours, use their own phone and computer, may sell other things, and are paid per result. Hagen manages
  **results**, not hours.

What this changes from the request: the words "employees" and "manage my employees" become "callers" and "see every
caller's results". No required shifts, no "300 dials a day" quota, no timed blocks imposed on a caller, no mandatory
training hours. The 300-a-day blocks in the caller dashboard stay as Hagen's own settings and a caller's optional ones.
Training is offered and certified, not clocked. Each of these is a factor the IRS, the Department of Labor and the
Texas Workforce Commission weigh when deciding whether a contractor is really an employee. [sourced]

## The pay, worked out (recommended, waiting on Hagen's yes)

**40% of every dollar a customer actually pays, for the first 12 months of that customer, to the caller who brought
them.** [inference: recommendation]

| What the customer pays | The caller earns | When |
| --- | --- | --- |
| The $1,000 that starts it (kept, no refund) | $400 | 14 days after the charge clears |
| Each month proven at $1,000 in sales or savings, months 2 to 12 | $400 each | 14 days after that charge clears |
| A month not proven | $0 | Nothing was charged, so nothing is owed |
| Month 13 on | $0 | Hubricon keeps the account |

Why this shape [inference]:
- **Paid only from cash in.** Hagen has no money, so no commission is ever paid before the customer's money has
  arrived. The 14-day hold covers card failures and early disputes.
- **Clawback on a chargeback.** If a customer disputes a charge and wins within 120 days, that commission comes off the
  caller's next payout. (No refund exists in the offer, so a chargeback is the only way money goes back.)
- **Every proven month pays the caller,** so callers want customers Hubris can actually help, not anyone with a card.
  That keeps them aligned with the offer's own promise.
- **12 months, not forever,** keeps 60% for Hubricon in year one and 100% after it, which pays for Hubris, the data
  and a future sales manager. A caller with 10 customers live and all months proven earns $4,000 a month from them.
  [inference: arithmetic on the offer's $1,000]
- **Setter and closer.** If Hagen does not want to run demos (his words: "not good at pitches"), the 40% splits:
  **10% to the caller who books the demo that happens, 30% to the closer who runs it and signs the customer.** A
  caller who does both earns all 40%. The demo deck at `/demo` and `manuals/How to run a demo call.pdf` are what a
  closer is certified on.

## End to end: the six pieces

### 1. Finding callers

- **Where.** Free postings first (Hagen spends nothing without his yes): Indeed's free job post, LinkedIn, Facebook
  sales groups, r/salesjobs, and college sales clubs in Texas. Every posting says "commission only, independent
  contractor" in its first line, with the real numbers: "$400 for each customer you bring, and $400 more for each month
  they stay and we've brought them $1,000, for 12 months."
- **The application page,** `/join`, built like the booking funnel (one question a screen): name, where they are,
  sales experience, hours they expect to call, and a **60-second voice recording of them reading the opener**. The
  recording is the screen: tone and certainty are the job.
- **The tryout.** Hagen, or later a lead caller, listens to the recordings, and the best get a 15-minute role-play over
  Google Meet with the objection table. Pass, and they sign.
- **Not a fit:** no recording, or reading it flat. They get a polite no by email, which Hagen approves the wording of
  once.

### 2. Signing them

- **The independent sales representative agreement** (a draft written for a lawyer's review before anyone signs):
  contractor status; commission terms exactly as above; the honesty rules as a condition (a caller who claims a
  client or result that does not exist is let go and loses unpaid commission on deals tied to the false claim); the
  do-not-call rules; confidentiality of leads and customer data; no authority to change the offer or sign on
  Hubricon's behalf; what is owed when they leave (commission keeps paying for customers they brought, for the rest
  of each customer's 12 months, as long as the agreement was not broken).
- **Signed online** on the same page as onboarding, with a typed name and the date stored, like the existing consent
  pages (`lib/consent_page.js`).
- **Tax and bank details** are collected by Stripe, not by Hubricon (piece 6), so no Social Security or bank number
  is ever stored in Hubricon's own database.

### 3. Training: calls, voicemails, voice memos

The words come from `OFFER.md` (the terms), `PROBLEMS.md` (what the customer feels) and `RULES.md` (what is never
said). Training is a course in the caller app with a certification at the end of each part; a caller unlocks live
leads only after the cold-call part is passed.

1. **The offer in 90 seconds.** What Hubricon is (an AI forward-deployed engineer that builds around how a
   distributor works), the terms word for word, and what counts as sales or savings.
2. **The cold call.** The nine steps in `lib/caller.js`, rewritten for a caller who is not Hagen: no "I'm Hagen, I'm
   20, I'm building". The caller says their own name and "I work with Hubricon". The opener, the questions, the
   close, the objection table. Certified by a recorded role-play graded against a checklist.
3. **The cold voicemail.** Left live, by the caller, after the beep: 15 seconds, name, Hubricon, one line on the
   problem, the callback number. Never a prerecorded drop (see "The law").
4. **The voice memo.** A short recorded audio sent by text **only to a lead who said yes to "Can I text you?" on the
   call**, logged on the dashboard. Never to a cold number. This keeps the project rule that the software sends no
   texts and a cold lead gets calls and voicemails only (`docs/history/SPEC.md` section 8).
5. **The demo** (closers only). The deck at `/demo`, run on the prospect's own numbers, ending on the charge line.
6. **What never gets said.** `RULES.md`: no clients, results or partnerships that do not exist; never that Hubricon
   works with or for Palantir; the offer only in its exact words.

Fixes the scripts need before any caller reads them [measured: read today]:
- `calls/cold-call-sheet.md` and the objection answers in it still say "a month we've **made** you $1,000". The offer
  since 2026-12-13 is "a month we've **brought you $1,000 in sales or savings**", and `scripts/offer-terms.test.mjs`
  fails a surface that says "made". The sheet is in project files, outside the test's reach, so it drifted.
- The voicemail in `docs/history/SPEC.md` section 13.3, "I'm calling in reference to [competitor]", suggests a
  connection to that competitor that does not exist. For a team it becomes "I'm calling about how distributors
  around [city] take orders."
- Every line spoken as Hagen ("I'm 20", "I'm building", "here in Dallas") gets a caller's version.

### 4. The list and the work

- **The caller dashboard becomes multi-caller.** Today `lib/caller.js` and the `call_attempts` table assume one
  caller (Hagen) behind the Forest's door. Each caller gets their own login (magic link), their own queue and their
  own stats. `call_attempts`, `call_leads` and `meets` gain a `caller_id`.
- **One lead, one caller.** A lead is held by the caller who dials it for 30 days; nobody else is offered it.
  The do-not-call list is shared by everyone, at once.
- **The list engine scales with the team.** Today it refills 300 a night for one caller. It refills 300 per active
  caller per working day, and warns when the buffer is under five days.
- **A booked demo carries the caller's name** through the funnel: meet, checkout, customer. That is what pays them.

### 5. Managing them: what Hagen sees

One screen in the Forest, a row per caller, for today, the week and all time: dials, conversations, demos booked,
demos held, customers signed, cash collected, commission owed and paid, and certification status. Under it, a
leaderboard callers also see (their own row in full, others by first name and customers signed). Alerts only for what
Hagen must act on: a do-not-call complaint, a caller's claim flagged as untrue, a chargeback.

Hagen's management is three things: approve new callers after the tryout, listen to a sample of recorded demos (with
the prospect's consent to record), and let go of a caller who breaks the honesty rules.

### 6. Paying them

- **Stripe Connect, Express accounts.** Hubricon already charges customers through Stripe. Each caller makes a Stripe
  Express account in onboarding; Stripe collects their W-9 and bank details, sends their payouts, and files their
  1099-NEC. [sourced: Stripe's Connect docs; to be confirmed before building]
- **A commission ledger.** Each customer charge that clears writes a row: customer, caller (or setter and closer),
  amount, commission, the day it is payable. A chargeback writes a negative row. Payouts go **weekly**, of every row
  past its 14-day hold, and only after Hagen's live switch is on.
- **Each caller sees their own ledger,** row by row, with the customer charge it rests on, the same way a customer can
  check their Record.
- **The 1099 line:** for payments made in 2026 on, a Form 1099-NEC is due for a contractor paid $2,000 or more in the
  year (up from $600). [sourced]

## The law, as far as this plan touches it

Not legal advice. Each item names what to ask a lawyer.

| Point | What it means here | Source |
| --- | --- | --- |
| Inside phone sales is not "outside sales" | A commission-only employee who sells by phone must still get minimum wage. So callers are contractors, set up as truly independent. | [DOL Fact Sheet 17F](https://www.dol.gov/agencies/whd/fact-sheets/17f-overtime-outside-sales) |
| Contractor or employee | Federal (IRS, DOL) and Texas (Texas Workforce Commission) tests weigh control over hours and methods, who owns the tools, and whether they can work for others. Ask: does required script certification count as control? | [DOL overtime and exemption guide](https://webapps.dol.gov/elaws/whd/flsa/overtime/s1.htm) |
| Ringless voicemail drops | The FCC ruled in 2022 that a ringless voicemail is a call under the TCPA, so a prerecorded drop to a cell phone needs prior consent. Voicemails are left live, by hand. | [FCC 22-85](https://docs.fcc.gov/public/attachments/FCC-22-85A1_Rcd.pdf), [Goodwin](https://www.goodwinlaw.com/en/insights/blogs/2022/12/fcc-confirms-ringless-voicemails-are-subject-to-the-tcpa) |
| Texas telemarketing law (SB 140, from September 2025) | Texas widened its telephone-solicitation law to cover texts and made breaking it actionable under its consumer-protection law. Ask: does the business-purchaser exemption in Business and Commerce Code chapter 302 cover calls to distributors, or does Hubricon need to register as a telephone solicitor? | [SB 140](https://capitol.texas.gov/tlodocs/89R/billtext/html/SB00140F.htm), [Orrick](https://www.orrick.com/en/insights/2025/08/navigating-changes-to-texas-telemarketing-law) |
| Texts and voice memos | Sent only to a lead who agreed on the call, and logged. Never by software. | `docs/history/SPEC.md` section 8 |
| 1099 threshold | $2,000 a year for payments from 2026. | [CPA Practice Advisor](https://cpapracticeadvisor.com/2025/07/30/one-big-beautiful-bill-act-changes-1099-thresholds/165863/), [Stripe](https://support.stripe.com/express/questions/whats-new-for-the-2026-tax-season) |

## The build, in order

Each step its own pull request into `build/hubris-distributors`. Nothing is posted, sent or paid without Hagen's yes.

1. **Fix the scripts** (the three fixes in piece 3) and write the caller's version of the call, voicemail and voice
   memo. Hold them with `scripts/offer-terms.test.mjs`.
2. **The agreement draft and the job posting,** for Hagen and a lawyer to read.
3. **Callers in the database:** a `callers` table, `caller_id` on leads, attempts and meets, one-lead-one-caller.
4. **The caller app:** login, the course with its certifications, the multi-caller dashboard.
5. **`/join`:** the application with the voice recording, and the tryout list in the Forest.
6. **The commission ledger,** written from the Stripe events the checkout already receives, with the 14-day hold and
   clawback, and each caller's own view of it.
7. **Payouts through Stripe Connect Express,** off until the live switch.
8. **Hagen's team screen** in the Forest.

## Open questions for Hagen

1. **40% of what?** Recommended: 40% of every dollar a customer pays for their first 12 months. (Other choices: the
   first $1,000 only, or every month for as long as the customer stays.)
2. **Paid when?** Recommended: weekly, 14 days after each charge clears, clawed back on a lost chargeback.
3. **Who runs the demo?** Recommended: callers who pass the demo certification run their own (all 40%); otherwise a
   10% setter and 30% closer split.
4. **Contractors, not employees.** Recommended, because commission-only phone employees must get minimum wage. A
   lawyer reads the agreement before the first caller signs.
