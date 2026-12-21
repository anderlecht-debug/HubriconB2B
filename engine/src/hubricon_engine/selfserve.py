"""The plan, which is the offer: $2,500 a month, no contract (docs/foundation/OFFER.md).

A client on this plan (clients.plan = 'self_serve', written by lib/provision.js
when a Stripe Checkout Session completes):

  1. Checkout charges the first month and makes the subscription; Stripe
     charges each month after it on the same card. The figure lives in
     data/offer.json, never here.
  2. Hubricon changes nothing in the software the owner runs: everything it
     builds is the owner's to use, so silence is never a yes.
  3. They leave by cancelling online. The month paid for runs to its end,
     nothing more is charged, and they get one letter that says so, with their
     export (exit_letter).

This module holds the plan's name, its guard and its words, so the modules
that branch on it stay a line or two each. It imports nothing of the engine's
but the date format.
"""

from .dates import nopad

PLAN = "self_serve"


def is_self_serve(client: dict | None) -> bool:
    return ((client or {}).get("plan") or "") == PLAN


# -- the exit ---------------------------------------------------------------------

EXIT_SUBJECT = "Your Hubricon plan has ended"
EXIT_OUTCOME = "plan ended: nothing voided; exit letter sent"

def exit_opening() -> list[dict]:
    """What is true the day the plan ends. No date is printed (the row holds
    the day the cancel was heard, which may not be the day they see)."""
    return [
        {"p": "Your Hubricon plan has ended. Your card is not charged again."},
        {"p": "Nothing new is built or sent for you from here. Hubricon worked from what you shared and changed "
              "nothing in the software you run, so there is nothing to undo."},
    ]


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


def exit_letter(export: dict | None) -> tuple[str, list[dict]]:
    """The one letter when the plan ends: (subject, blocks). Stripe charges
    nothing after the month paid for, so there is nothing to judge, void or
    refund."""
    return EXIT_SUBJECT, exit_opening() + _export_blocks(export) + [EXIT_CLOSE]
