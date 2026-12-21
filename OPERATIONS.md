# Operations: how the machine runs

What runs today, where, and what to set by hand. Some of what runs was built for earlier offers (the agent's
win-back and price moves, the Forest); it is described here because it runs, not because it is the offer
(`docs/foundation/COMPANY.md`, "Not the offer"). The full history of the machine (the Amazon and Shopify lead
harvest, the cold email engine, the courses, the call page, the September billing design, the store models and the
weekly sweep, which left on 2026-12-19, and the QuickBooks connection, the engine's Amazon and Shopify models,
the retainer's billing and the consent page's free month, which left on 2026-12-20) is in `docs/history/OPERATIONS.md`
and `docs/history/README.md`. That file explains why older code works
as it does; it is not the current direction.

## What runs, and where

| Job | Where | Does |
|---|---|---|
| `operator` | GitHub Actions, hourly (`.github/workflows/operator.yml`) | The engine's hourly pass: each month charged once its results show, a card whose charge failed named for a call, the closing letter and export for a client who left, data requests on their clocks, the founder's daily digest |
| `hubris` | the same workflow, hourly, only while the repository variable `HUBRIS_AGENT` is `on` | Hubris's catch-up for every client, one at a time |
| `booking` | the same workflow, hourly | Reminders and follow-ups for booked demos (`scripts/book-reminders.mjs`) |
| `leads` | GitHub Actions, nightly (`.github/workflows/leads.yml`) | The reps' call list: qualified wholesalers and makers from public listings, written to `public.call_leads`. It contacts no one |
| The site and its API | Vercel (`vercel.json`, `api/`) | Pages, the booking funnel, checkout, the owner app's server, the MCP connector at `/mcp` |
| The database | Supabase (`supabase/migrations/`), row-level security | Everything the jobs and the site share |

## The booking funnel, and what the first client needs (2026-12-15)

A visitor books a demo on `/book` in three steps: an application (one question a screen, saved from the first), the
calendar (only for a business at or above `min_annual_revenue_usd` in `data/booking.json`), and `/book/confirmed`.
`api/book.js` is the one endpoint (`lib/book.js`); the words of every email and text are `lib/book_mail.js`.

- **Where it is kept.** `public.applications` (every application, finished or not), `public.meets` (the booked call,
  with `cancelled_at`, `moved_at`, `no_show_at`), `public.meet_messages` (what was sent, claimed before sending, so
  nothing goes twice). Migration `20261215000001_applications.sql`, applied to production on 2026-12-15. The whole path
  was run that day against the production database with fake senders (apply, qualify, book, the confirmed page's read,
  the reminders pass, move, cancel) and its test rows removed.
- **What is sent.** The confirmation email, from the booking itself. The day-before email, only to a visitor who ticked
  the reminders box, from the hourly job `booking` in `.github/workflows/operator.yml` (`scripts/book-reminders.mjs`).
  One follow-up after a call is marked a no-show, then nothing. A moved or cancelled call sends a notice to
  `FOUNDER_EMAIL`. The sender is `Hubricon <hagen.simmons@hubricon.com>` (`BOOKING_EMAIL_FROM` overrides it).
- **TEST_MODE** is off since 2026-12-16 (the founder): in Vercel, which runs the site, and as the repository
  variable `TEST_MODE`, which all three hourly jobs are handed (the engine, the agent's catch-up, the reminders). Set
  either back to anything but `off` and that side returns to test mode: every email to `FOUNDER_EMAIL` and a test
  Stripe key only.
- **A no-show** is never guessed. Mark one with `POST /api/book {"task":"no_show","meet":"<id>"}` and the
  `x-booking-secret` header (`BOOKING_CRON_SECRET`), or set `meets.no_show_at`; the next pass sends the follow-up.
- **Texts are off** (`data/booking.json` `sms.enabled`). Turning them on needs a provider (`SMS_PROVIDER_URL`,
  `SMS_PROVIDER_KEY`, `SMS_FROM`), a pass every five minutes instead of every hour (the text 15 minutes before a call),
  the provider's row in the privacy policy, and the terms' line that the software sends no text messages changed.

Still to set, by hand, before a visitor's booking is complete without anyone stepping in:

1. **The call link.** `operator_state.caller.meetLink` is empty in production (Forest, Settings). Until it is set, the
   confirmation says the link to join will be emailed before the call, and someone has to send it.
2. **Vercel's variables.** `RESEND_API_KEY`, `FOUNDER_EMAIL` and `CHECKOUT_TOKEN_SECRET` must be there (the last signs
   the reschedule and cancel links; without it the page and the emails say "reply to this email").
   `BOOKING_CRON_SECRET` only matters for the no-show mark and a faster reminders pass.
3. **The minimum.** `min_annual_revenue_usd` is 250000, a placeholder.

## The agent: Hubris on each new file or order (since 2026-12-03)

`lib/agent.js` runs one client at a time: it reads the client's files, finds (attack, defense, the
tools on the statement) for the lists ready to keep, reads what the lists the owner keeps showed, seals it on the
proof, and grades what is due. It sends nothing to anyone. Every step goes to `hubris_log`; push notices, the
tree's states and anything broken go to `hubris_outbox` for the owner app and the Forest.

Hubris makes no move of its own (Hagen, 2026-12-19: "Only what owners name or keep"; the code for its moves, the house
rules and the stop window was taken out on 2026-12-20). What a run seals is what the lists the owner keeps showed: a call of kind `built` for each kept list of costs or prices and each month, with the
rows and the first day of each, sent to nobody. It is read off the owner's files once the month is over and the
invoices reach a week past it (`lib/own_proof.js`), and graded and sealed like any call.

- **At once:** `POST /api/hubris` with `HUBRIS_AGENT_SECRET`, called from the server when a file or an
  order arrives.
- **Catch-up:** the `hubris` job in `operator.yml`, hourly, only while the repository variable
  `HUBRIS_AGENT` is `on`. Every client runs on its own: one failure is reported and the rest run.
- **By hand:** `node --env-file=.env scripts/hubris-catchup.mjs`.
- **Off until:** the migration `20261203000001_hubris_agent.sql` is applied and the secret is set
  (docs/build/HAGEN.md).

## The proof: every move sealed before it goes live

Each move Hubris makes is written to the client's proof before anything is done about it, with its expected dollars,
then graded on the client's own numbers over the 30 days after it goes out. Each entry is canonical JSON hashed into a
chain per client and across all clients (`engine/src/hubricon_engine/seal.py`), so anyone can recompute it from the
client's export (`scripts/verify-proof.mjs`, and `/verify`). The proof is what a month's charge rests on
(`docs/foundation/OFFER.md`). What a kept list brought is on it the same way: sealed the day the list first shows a
row, and sealed again when its month is read, so the charge counts it with no rule of its own. The chain is dated by
Hubricon's own clock: no outside timestamp anchors it yet.

## Charging

One plan: $2,500 a month (Hagen, 2026-12-21). Stripe Checkout (`lib/checkout.js`) makes a subscription on the one
price `STRIPE_CHECKOUT_PRICE_ID` names and charges the first month; Stripe charges every month after. The webhook
(`api/stripe-webhook.js`, `lib/stripe_events.js`) files the client as active, marks it past due when a renewal fails,
and churned when Stripe ends the subscription. A cancel sets the subscription to end with the month paid. Stripe's keys
live in Vercel and in GitHub's Production environment. `npm run stripe:setup` makes the price, archives every other one
and subscribes the webhook. `TEST_MODE` refuses a live key while it is on. When a client leaves, the hourly pass sends
one closing letter with their export (`selfserve.exit_letter`) and stamps the client so it goes once (`operator.py`,
billing). Nothing is refunded.

## Running it by hand

    node --env-file=.env scripts/hubris-catchup.mjs     # Hubris for every client, now
    node --env-file=.env scripts/book-reminders.mjs     # the booking reminders pass
    cd engine && uv run hubricon --help                 # the engine's commands

What is still waiting on the founder (keys, migrations to apply, looks to give) is listed in `docs/build/HAGEN.md`.
