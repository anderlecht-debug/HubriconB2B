"""The card plan, which is the offer: $1,000 at signing, then $1,000 only for a month proven.

A client on this plan (clients.plan = 'self_serve', written by lib/provision.js
when a Stripe Checkout Session completes):

  1. Checkout charges the first $1,000 when the client signs and makes no
     subscription; the row stays 'pending'. That first $1,000 starts the work and
     is kept. After it, each month is charged $1,000 only once the moves made in
     it, each graded on the client's own numbers over the 30 days after it, have
     proven $1,000; a month not proven by day 75 after it began is free
     (golive.settle_month, the founder's terms of 12 Dec 2026). There is no
     refund and no invoice.
  2. The yes is the card saved at checkout (the row's retainer_started_at
     column, named before this plan), so nothing here waits on a call.
  3. Hubricon changes nothing in the software the owner runs: every move is the
     owner's to make, so silence is never a yes.
  4. They leave by cancelling online. Nothing more is charged, and they get one
     letter that says so, with their export (exit_letter).

This module holds the plan's name, its guards and its words, so the modules
that branch on it stay a line or two each. It imports nothing of the engine's
but the date format.
"""

from .dates import nopad

PLAN = "self_serve"
MONTHLY_FEE_USD = 1000.0


def is_self_serve(client: dict | None) -> bool:
    return ((client or {}).get("plan") or "") == PLAN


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
        {"p": "Nothing new is built or sent for you from here. Hubricon worked from what you shared and changed "
              "nothing in the software you run, so there is nothing to undo."},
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
              f"proof, in your app."},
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
        {"p": "What they brought in or saved stays on your proof, in your app."},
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


def _export_blocks(export: dict | None) -> list[dict]:
    """The export paragraph of the exit letter, by what could be made: a stored
    file with its seven-day link, a request opened instead, or the standing offer."""
    if export and export.get("url"):
        return [
            {"p": "Everything we hold on you is in one file: what you shared, everything built from it, your whole "
                  "proof, and the seal file with the verifier that lets anyone check it."},
            {"button": "Download your full proof", "url": export["url"]},
            {"p": f"The link works for seven days, until {nopad(export['expires_at']):%B %-d}, and anyone holding it "
                  f"can download the file, so forward it with care. After that, reply any day and a fresh one is "
                  f"made, free."},
        ]
    if export and export.get("pending"):
        return [{"p": "Your full proof export, with everything we hold on you, is on its way: it reaches this inbox "
                      "within one working day."}]
    return [{"p": "Your full proof export stays free, any day: reply to this email and it reaches you within one "
                  "working day."}]


def exit_letter(export: dict | None, charged: bool | None = True,
                declined_days: int | None = None) -> tuple[str, list[dict]]:
    """The one letter when the plan ends: (subject, blocks). A month was charged
    only once proven (golive.settle_month), so there is nothing to judge, void
    or refund. `charged` is whether the card was ever charged (None when that
    could not be read). `declined_days` is set when the bank declined a month's
    charge every day for that many days (golive.py): then the letter is the short
    one that says so, with the standing export offer."""
    if declined_days:
        return DECLINED_OUT_SUBJECT, declined_out_opening(declined_days) + _export_blocks(None) + [EXIT_CLOSE]
    return EXIT_SUBJECT, exit_opening(charged) + _export_blocks(export) + [EXIT_CLOSE]
