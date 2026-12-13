"""The card plan: $1,000 a month, the card saved on the page, set up with no call.

A client on this plan (clients.plan = 'self_serve', written by lib/provision.js
when a Stripe Checkout Session completes) differs from a Managed Profit client
in four ways, and every one of them is a sentence the old letters would get wrong:

  1. Checkout charges the first $1,000 when the client signs (since 6 Dec
     2026) and makes no subscription; the row stays 'pending' (on the card
     plan, no subscription). That first $1,000 pays for the first month and is
     kept. After it, each month is charged $1,000 only once the calls made in
     it, each graded on the client's own files over the 30 days after it, have
     proven $1,000; a month not proven by day 75 after it began is free
     (golive.settle_month, the founder's terms of 12 Dec 2026). There is no
     refund, no Proving Month and no invoice held at draft.
  2. There was no call. The yes is the card saved at checkout
     (retainer_started_at), so nothing here waits on a booking.
  3. Hubricon holds no seat in their store. It reads the exports they upload
     and changes nothing: every move is the owner's to make, so no move ever
     "goes live unless you say no", and silence is never a yes.
  4. They leave by cancelling online. Nothing more is charged and the exit owes no true-up.

This module holds the plan's name, its guards and its words, so the modules
that branch on it stay a line or two each. It imports nothing of the engine's.
No model, forecast or pricing maths lives here or changes because of it.
"""

PLAN = "self_serve"
MONTHLY_FEE_USD = 1000.0
FREE_MONTHS = 0


def is_self_serve(client: dict | None) -> bool:
    return ((client or {}).get("plan") or "") == PLAN


# -- the owner-operator (the referee offer, 29 Nov 2026) ---------------------------
# A card client who paid on /start with a bank statement or typed prices, and no
# store: lib/checkout.js files the route "bank", "prices" or "tree" as platform 'any'
# (migration 20261129000001). channels.py knows two stores and treats any other
# platform as Amazon, so every place that would run a model for a client asks
# `by_hand` first and stops: the run (cli._run_models raises ByHand), the
# sweep, the issue job and the operator's first read, each saying so in its log
# rather than failing. Their files are read by the intake when they land
# (lib/intake.js settleByHand); their moves are prepared by hand through the
# inner loop (docs/agents/INNER_LOOP.md), then written on the Record, sealed,
# emailed and marked delivered by `hubricon call` (referee.py). Go-live and
# the 14-day backstop (golive.py) read the plan and the Record, never the
# platform, so they work for them unchanged.
BY_HAND = "any"
BY_HAND_NOTE = ("a bank statement or typed prices and no store, so no Amazon or Shopify model runs; "
                "its moves are prepared by hand through the inner loop (docs/agents/INNER_LOOP.md) "
                "and delivered with `hubricon call`")


def by_hand(platform_or_client) -> bool:
    """True for an owner-operator: platform 'any', given as the platform or the client row."""
    p = platform_or_client.get("platform") if isinstance(platform_or_client, dict) else platform_or_client
    return str(p or "").strip().lower() == BY_HAND


def free_months(client: dict | None, default: int = 1) -> int:
    """The free months on the client's row. A stored 0 is 0: `or 1` read it as
    one free month, which is the Proving Month this plan does not have."""
    v = (client or {}).get("free_months")
    return default if v is None else int(v)


# -- the exit ---------------------------------------------------------------------

EXIT_SUBJECT = "Your Hubricon plan has ended"
EXIT_OUTCOME = "card plan ended: nothing voided; exit letter sent"

# The card line of the letter, by what Stripe charged: True (the first month at
# signing or a proven month), False (it never was: a card saved in setup mode), None (the
# invoices could not be read, so the sentence that is true either way).
_CARD_LINE = {
    True: "Your card is not charged again.",
    False: "Your card was not charged, and it will not be.",
    None: "Your card is not charged from here on.",
}


def exit_opening(charged: bool | None = True) -> list[dict]:
    """What is true the day the card plan ends. No date is printed (the row
    holds the day the cancel was heard, which may not be the day they see)."""
    line = _CARD_LINE[charged]
    return [
        {"p": f"Your Hubricon plan has ended. {line}"},
        {"p": "Nothing new is written for you from here: no Profit Brief, no weekly note and no move notice. "
              "Hubricon worked from the exports you uploaded and changed nothing in your account, so there is "
              "nothing to undo."},
    ]


# The bank declined a proven month's charge (golive.settle_month). Nothing was
# charged; the card is tried once a day until the day named.
DECLINED_KIND = "self_serve_golive_declined"
DECLINED_SUBJECT = "Your card was declined: nothing was charged"
DECLINED_OUT_SUBJECT = "Your Hubricon plan has ended: your card was declined, nothing more was charged"


def declined_blocks(until) -> list[dict]:
    """The one letter after the first decline: what happened, what is tried
    next and until when, and what happens if it never goes through."""
    return [
        {"p": "The moves Hubris made in a month have proven $1,000 on your own numbers, so your card was due "
              "that month's $1,000. Your bank declined it, so nothing was charged."},
        {"p": f"I try the card again once a day until {until:%B} {until.day}. If it is still declined then, your "
              f"plan ends and nothing more is charged."},
        {"p": "Reply to this email and it reaches me."},
    ]


def declined_out_opening(days: int) -> list[dict]:
    """The short letter when every daily try was declined for `days` days."""
    return [
        {"p": f"Your bank declined a month's $1,000 charge each day for {days} days, so I have ended your plan."},
        {"p": "Nothing more is charged to your card."},
    ]


# -- a month after the first, decided (golive.settle_month) ----------------------
MONTH_CHARGED_KIND = "self_serve_month_charged"
MONTH_FREE_KIND = "self_serve_month_free"


def _span(start, end) -> str:
    return f"{start:%B} {start.day} to {end:%B} {end.day}"


def month_charged_subject(k: int, fee: float = MONTHLY_FEE_USD) -> str:
    return f"Month {k} brought you ${fee:,.0f} in sales or savings: ${fee:,.0f} charged"


def month_charged_blocks(k: int, start, end, proven_usd: float, amount_usd: float,
                         fee: float = MONTHLY_FEE_USD) -> list[dict]:
    """The one letter when a month is charged: which month, what its moves proved, and what was charged.
    `start` and `end` are dates."""
    return [
        {"p": f"The moves Hubris made in month {k}, {_span(start, end)}, have proven ${proven_usd:,.2f} in sales or savings on your "
              f"own numbers, so your card was charged ${amount_usd:,.0f} for that month."},
        {"p": f"You only pay in a month Hubris has brought you ${fee:,.0f} in sales or savings. Every move and its grade is on your "
              f"Record, in your app."},
        {"p": "Reply to this email and it reaches me."},
    ]


def month_free_subject(k: int) -> str:
    return f"Month {k} is not charged"


def month_free_blocks(k: int, start, end, proven_usd: float, fee: float = MONTHLY_FEE_USD) -> list[dict]:
    """The one letter when a month is decided free: which month, what its moves proved, and that it is not
    charged. `start` and `end` are dates."""
    return [
        {"p": f"The moves Hubris made in month {k}, {_span(start, end)}, proved ${proven_usd:,.2f} in sales or savings on your own "
              f"numbers, short of ${fee:,.0f}, so month {k} is not charged. You did not have to ask."},
        {"p": "What they brought in or saved stays on your Record, in your app."},
        {"p": "Reply to this email and it reaches me."},
    ]


# -- the call (referee.py) ----------------------------------------------------------

def first_call_line(fee: float = MONTHLY_FEE_USD) -> str:
    """Printed in a card client's first sealed call: what it does and does not
    start. A call charges nothing: the first month was paid at signing, and a
    month after it is charged only once its calls prove the fee."""
    return (f"This is your first sealed call. Your card is not charged for it. It is graded on your own files over "
            f"the 30 days after it. After your first month, you only pay in a month whose calls prove "
            f"${fee:,.0f}. Cancel online any time with the link in your welcome email.")


EXIT_CLOSE = {"p": "If anything here looks wrong, reply and it reaches me."}


# -- the first read ---------------------------------------------------------------

FIRST_READ_NEXT = ("Hubricon changes nothing in your account: every move is yours to make. Any moves this read "
                   "found are listed in their own notice, each with its expected dollars, written down before you "
                   "make it. Say yes to a move in Hubricon when you make it, and it is graded on your own later "
                   "reports.")

READ_READY_CLOSE = ("Read it, then tell me where you disagree; a reply reaches me. Any moves it found come in their "
                    "own notice, each with its expected dollars, written down before you make it. Hubricon changes "
                    "nothing in your account.")


# -- the move notice --------------------------------------------------------------

def moves_subject(chosen: list[dict], store: str | None = None) -> str:
    """How many moves, whose they are to make, and what they are expected to
    earn. Never "go live": nothing does unless the owner does it."""
    n = len(chosen)
    total = sum(float(d.get("expected_impact_usd") or 0) for d in chosen)
    money = f" — ${total:,.0f} expected" if total > 0 else ""
    return f"{n} {store + ' ' if store else ''}move{'s' if n != 1 else ''} for you to make{money}"


def moves_intro(place: str | None = None) -> str:
    where = f" in your {place}" if place else ""
    return (f"Here are the moves this read found{where}, each with the dollars expected, written down before you "
            f"make it. Hubricon changes nothing in your account: you make each move yourself, or leave it.")


def moves_how(lapse_days: int) -> str:
    return ("When you make one, say yes to it in Hubricon. That marks the day, and it is graded from then on your "
            "own later reports. Decline one and it is recorded the moment you click. One you leave unanswered "
            f"lapses after {lapse_days} days: silence is never a yes. A reply to this email reaches Hagen.")


MOVES_AFTER = ("Each move you make lands on your Record afterwards with what it actually earned, including "
               "the ones that come in under.")

# The Profit Brief's line about the moves it lists (briefing.MANDATE_SENTENCE's
# place): no standing mandate, no window, nothing that goes live on silence.
MOVES_SENTENCE = ("Each move is written down with its expected dollars before you make it. Hubricon changes "
                  "nothing in your account: a move happens only if you make it.")


def no_standing(mandate: dict) -> dict:
    """The mandate a card client has: none. Every module waits for the owner,
    because Hubricon holds no seat in their store and cannot make a move for
    them, so a move can never be 'inside a standing yes' (issue.issue_drafts)."""
    return {module: {**terms, "standing": False} for module, terms in (mandate or {}).items()}


def on_card_plan(db, client: dict | None) -> bool:
    """Is this client on the card plan? Read from the row a caller holds, or,
    when that row was selected without `plan`, from the database. A failed read
    is not the card plan: the managed path is the one the code had before."""
    client = client or {}
    if "plan" in client:
        return is_self_serve(client)
    try:
        rows = db.table("clients").select("plan").eq("id", client.get("id")).execute().data
    except Exception:
        return False
    return bool(rows) and is_self_serve(rows[0])
