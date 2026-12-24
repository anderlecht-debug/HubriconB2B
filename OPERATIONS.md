# Operations: how the machine runs

What runs today, where, and what to set by hand. Some of what runs was built for earlier offers (the agent's
win-back and price moves); it is described here because it runs, not because it is the offer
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
| `hourly` | Vercel's schedule, 47 minutes past each hour (`vercel.json`, `api/hourly.js`, `lib/hourly.js`) | Hubris's pass over every client whose plan hasn't ended, their morning and weekly notices, the reminders of software their own Claude wrote (off until `OWNER_SOFTWARE` is on; `docs/build/BUILDER.md`, section 11), the booking reminders and Hagen's alerts. GitHub's "hourly" jobs below start when GitHub has room (7.3 hours apart at the median, measured 6 to 23 December 2026), so they are the backup; nothing is sent twice. Last, it makes Home ready for whoever opened it in the last two weeks (`lib/home_kept.js`), so the first look of a day reads one saved screen |
| `hubris` | the same workflow, hourly, only while the repository variable `HUBRIS_AGENT` is `on` | The backup for the row above: the same pass, one client at a time. While `HUBRIS_LIVE` is also `on`, it first reads each live connection (`docs/build/LIVE.md`) |
| `booking` | the same workflow, hourly | Reminders and follow-ups for booked demos (`scripts/book-reminders.mjs`, which runs `lib/book_reminders.js`) |
| `leads` | GitHub Actions, nightly (`.github/workflows/leads.yml`) | The reps' call list: qualified wholesalers and makers from public listings, written to `public.call_leads`. It contacts no one |
| The site and its API | Vercel (`vercel.json`, `api/`) | Pages, the booking funnel, checkout, the owner app's server, the MCP connector at `/mcp` |
| The database | Supabase (`supabase/migrations/`), row-level security | Everything the jobs and the site share |

## The booking funnel, and what the first client needs (2026-12-15)

A visitor books a demo on `/book` in three steps: an application (one question a screen, saved from the first), the
calendar (only for a trade marked `serve` in `data/booking.json`; `min_annual_revenue_usd` there is 0, so size turns nobody away), and `/book/confirmed`.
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

1. **The call link.** One Google Meet link, kept in `operator_state.caller.meetLink`. While a demo coming up has none, hubricon.com/admin
   asks for it on Today and under Demos, and pasting it there opens every demo already booked. Until then an owner who presses
   their link gets a page that says when their call is and waits with them (`lib/join.js`).
2. **Vercel's variables.** `RESEND_API_KEY`, `FOUNDER_EMAIL` and `CHECKOUT_TOKEN_SECRET` must be there (the last signs
   the reschedule and cancel links; without it the page and the emails say "reply to this email").
   `BOOKING_CRON_SECRET` only matters for the no-show mark and a faster reminders pass.

## The agent: Hubris on each new file or order (since 2026-12-03)

`lib/agent.js` runs one client at a time: it reads the client's files and finds (attack and defense) for
the lists ready to keep. It sends nothing to anyone, and seals, grades and counts nothing. Every step goes to `hubris_log`; push notices, the
tree's states and anything broken go to `hubris_outbox` for the owner app and Hagen's private page (`/admin`).

Hubris makes no move of its own (Hagen, 2026-12-19: "Only what owners name or keep"; the code for its moves, the house
rules and the stop window was taken out on 2026-12-20). The calls it once sealed for what a kept list showed, the
month's count read from them and the sealed proof went on 2026-12-21: the plan is one monthly fee, and nothing a list
brings is counted toward a month.

- **At once:** `POST /api/hubris` with `HUBRIS_AGENT_SECRET`, called from the server when a file or an
  order arrives.
- **Catch-up:** `api/hourly.js` on Vercel's schedule, every hour. The `hubris` job in `operator.yml` is the backup, only
  while the repository variable `HUBRIS_AGENT` is `on`. Every client runs on its own: one failure is reported and the rest run.
- **By hand:** `node --env-file=.env scripts/hubris-catchup.mjs`.
- **Off until:** the migration `20261203000001_hubris_agent.sql` is applied and the secret is set
  (docs/build/HAGEN.md).

## Charging

One plan: $2,500 a month (Hagen, 2026-12-21). Stripe Checkout (`lib/checkout.js`) makes a subscription on the one
price `STRIPE_CHECKOUT_PRICE_ID` names and charges the first month; Stripe charges every month after. The webhook
(`api/stripe-webhook.js`, `lib/stripe_events.js`) files the client as active, marks it past due when a renewal fails,
and churned when Stripe ends the subscription. When the last try at a renewal fails, the webhook ends the subscription
itself, so no Stripe setting has to. A cancel sets the subscription to end with the month paid. Stripe's keys
live in Vercel and in GitHub's Production environment. `npm run stripe:setup` makes the price, archives every other one
except those a pay link's code names, and subscribes the webhook. A pay link may end in such a code
(`/pay/<business>/<code>`, `lib/checkout.js` `codedPrice`): it charges the active monthly price under the lookup key
`hubricon_<code>`, and a code no price carries charges nothing. `TEST_MODE` refuses a live key while it is on. When a client leaves, the hourly pass sends
one closing letter with their export (`selfserve.exit_letter`) and stamps the client so it goes once (`operator.py`,
billing). Nothing is refunded.

## Running it by hand

    node --env-file=.env scripts/hubris-catchup.mjs     # Hubris for every client, now
    node --env-file=.env scripts/book-reminders.mjs     # the booking reminders pass
    cd engine && uv run hubricon --help                 # the engine's commands

What is still waiting on the founder (keys, migrations to apply, looks to give) is listed in `docs/build/HAGEN.md`.
