# At 1pm: from the first dial to a saved card

For Hagen, 1 Dec 2026. Every step was run or read on this machine on 1 Dec, with made-up data only.
Steps only you can do are marked **YOU**. Nothing here was run against Stripe or the live site.

## Before 1pm (10 minutes)

1. **YOU: test the card button (2 min).** On your phone open https://www.hubricon.com/start, type
   two made-up jobs, tap **Start my Record**.
   - Stripe's page opens: good. Close it; do not enter a real card.
   - It says *Card payment is not switched on yet. Nothing was charged.*: the Stripe settings are
     missing in Vercel (Project, Settings, Environment Variables, Production). Add these seven, then
     redeploy: `STRIPE_SECRET_KEY`, `STRIPE_CHECKOUT_PRICE_ID`, `STRIPE_WEBHOOK_SECRET`,
     `CHECKOUT_TOKEN_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`
     [measured: `lib/checkout.js` CHECKOUT_ENV; with none set the handler returns 503 and logs this
     list, run here]. Until it works, run the calls but do not offer a card; take the owner's email
     and send the page later.
2. **YOU: text yourself the /money link** and tap **See it with a made-up shop** on your phone. The
   Text button has not been tried on a real iPhone or Android (docs/offer/MONEY.md); do it now.
3. **YOU: Stripe, Settings, Billing, Customer portal: Save it with cancel at period end**, or "cancel online" fails after a yes [sourced: lib/checkout.js portalProblems].
4. **Open the call list (below).**

## 1. The list

File: `C:\Users\Hagen\HB2B\HubriconB2B\.claude\worktrees\2026-11-30-sourcing-want\leads\dfw-ac-2026-11-30.csv`
(410 A/C shops in DFW, best first; gitignored, so it exists only on this PC). Columns that matter:
`rank`, `phone`, `business`, `licence_holder`, `why_this_one`. Do not open it in Excel to dial; use
the call log, which reads it for you. The phones come from each shop's own site [measured: PR #36];
some may be cell numbers (flag 1 below).

## 2. The call log (dial, log, evening count)

Run once, in Git Bash. It copies the list into the call-log folder, builds the page and opens it:

```
cd /c/Users/Hagen/HB2B/HubriconB2B/.claude/worktrees/2026-11-30-call-log-want
cp ../2026-11-30-sourcing-want/leads/dfw-ac-2026-11-30.csv leads/
npm run call-log -- leads/dfw-ac-2026-11-30.csv
start leads/call-log.html
```

Expected last line begins: `Wrote leads\call-log.html (410 leads from dfw-ac-2026-11-30.csv)`
[measured: run here on the real list and on a made-up 3-row file]. The page dials from the first
lead; after each call tap where it got to: *No answer, dial next*, *Not the owner, next*, *Bad number*,
*Heard the opener*, *Named an amount or a person*, *Opened /money or /start on the call*, *Card saved*.
**Evening view** counts them. **Export the log (CSV)** each evening: the log lives in that one
browser. Keep the same browser all day. The worktree has uncommitted edits from another job; the
build still passed, so do not run `git` there.

## 3. What you say

**First ten seconds**
> Hi, it's Hagen with Hubricon. I can make you a free list of who owes you money. Got thirty seconds?
> How much is out there that's over 30 days late?

Say *over 30 days late*, never *collect*. He is on a job: *What time's better today?*, write it
down, hang up. (Opener A, docs/offer/MONEY.md; the 30-day figure is from Intuit QuickBooks' 2026
Late Payments Report.)

**One qualifying question**
> Are you the one who sets your prices and pays the shop's bills?

"Yeah, me": go on. "My wife does the books": ask once whether she signs off.

**The free part, on the call.** If he names a person or an amount: https://www.hubricon.com/money,
type each name and amount, open *Typing this for someone?*, put his cell in, tap **Text them this
list**. (Step 4.)

**The bridge to the price**
> The list is free. What I charge for is your prices. Your two most common jobs, what you charge for
> each, how many a month, and roughly what share of the price is parts and labor?

Type them into https://www.hubricon.com/start as he talks. Read back the total on your screen.

**The price, as the terms say it** [sourced: terms.html card plan, data/offer.json, 1 Dec 2026]. The 14 days run from checkout. After a charge there is no refund except where the law requires.
> It's a thousand dollars a month on your card. Nothing is charged today. Your card is charged the
> day my first move for you arrives. If none arrives within 14 days, nothing is ever charged. You
> can cancel online.

**Three objections**
- *A thousand a month is a lot.* You have seen your numbers free. Nothing is charged until my first
  move reaches you, nothing ever if none comes in 14 days, and you cancel online.
- *I don't put my card into a link.* Fair: don't tap mine. Type hubricon.com/start yourself. The
  card page is Stripe's and says nothing is charged now.
- *I already have Jobber, QuickBooks or ServiceTitan.* Keep them. I'll size a price change in dollars
  before you make it and check it afterwards on your own statements or invoices.

## 4. The links you text

All use `www.` (the apex redirects). Send from your own phone.

| Link | Text to send | What he sees |
|---|---|---|
| https://www.hubricon.com/money | "Hagen at Hubricon. Type who owes you here, each one gets a text you send yourself: https://www.hubricon.com/money" | "Who owes you, and who stopped coming." A box to type names and amounts (or a CSV), then two lists, largest owed first, each with a text in his voice. Read in his browser only. |
| The call link from /money | Built for you: type the names on the call, tap **Text them this list**; your phone's Messages opens with the link filled in | His phone opens /money already holding his list, headed "Typed by Hagen at Hubricon on your call. Check each name and amount before you send." The list rides after `#`, which no server sees [measured: assets/money.js]. |
| https://www.hubricon.com/start | "Hagen at Hubricon. Your numbers and the card page: https://www.hubricon.com/start" | "Costs that crept up. What a raise keeps." He types five numbers (two jobs, prices, counts, parts-and-labor share), sees the dollars, then the button **Start my Record** and "$1,000 a month. Your card is charged when your first sealed call arrives. Cancel online." |

The page you texted does not fill in his numbers: he types the same five he told you. (A link that
pre-fills /start was built in a killed job and is not on this branch.) Let him choose: you text it,
or he types the address himself.

## 5. Taking the card

Button **Start my Record** posts to `/api/checkout`, which asks Stripe for a Checkout page in setup
mode: it only saves the card. He lands back on /start on the "Card saved" screen, which says nothing
was charged. The $1,000 subscription is created later, the day your first sealed call is delivered
(`hubricon call`); no call within 14 days means nothing is ever charged [read: api/checkout.js,
lib/checkout.js, lib/checkout_page.js, data/offer.json]. Needed in Vercel: the seven names in the
first step above. **YOU** must do the test there; I did not call Stripe or the live site.

## 6. After a yes, and tonight

1. He sees "Card saved". Say: "My first move for you comes by email. Text me last month's bank
   statement tonight, a photo of every page." Send him: "Hagen at Hubricon. Text me a photo of each
   page of last month's business bank statement. I'll read it myself and send your first call by
   email." (docs/offer/NO_FILE.md)
2. **YOU, tonight:** read the statement (skill `statement-photo`), then seal and send the first move
   with `hubricon call <client> --file <run>/move.json --dry`, read it, then the same without
   `--dry`. That delivery is what charges the card (docs/agents/INNER_LOOP.md). The PC that runs `hubricon call` needs `STRIPE_SECRET_KEY`, `STRIPE_CHECKOUT_PRICE_ID` and the Supabase keys in its own environment; `--dry` does not test this [sourced: red team, golive.py].
3. **YOU, tonight:** Export the call log CSV and note who said yes, who named an amount and who hung up.

## 7. Legal flags, not advice (docs/offer/legal-review.md, docs/loop/LEDGER.md)

1. The list's numbers may be cell phones; the Do Not Call registries may apply. Not checked.
2. Texas telemarketing registration: a caller is exempt only if the sale is not completed on the
   call, per legal-review.md A1, unchecked. Saving a card on the line may need registration.
   A lawyer has not answered.
3. Whether charging after the card is saved, on the day the first call arrives, needs a reminder before the first charge is open (A2).

## Not verified for 1pm

- Card button: unknown until your 2-minute test [inference].
- Text button on real phones: untried [inference].
- No real export from Jobber, QuickBooks or Square has been read: say "type the names", not "send me your export" [measured: docs/offer/MONEY.md].

## Next action

Before the first dial, press the card button on your phone at hubricon.com/start and, if it says not switched on, add the seven Vercel variables.
