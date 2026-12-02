"""The card plan: $1,000 a month, the card saved on the page, set up with no call.

A client on this plan (clients.plan = 'self_serve', written by lib/provision.js
when a Stripe Checkout Session completes) differs from a Managed Profit client
in four ways, and every one of them is a sentence the old letters would get wrong:

  1. Stripe charges the card each month from go-live, the day the client's
     first sealed call is delivered (golive.py), whatever the month measured.
     Until then the row waits (status 'pending'): Checkout saved the card and
     made no subscription, so nothing exists that could charge it. There is
     no Proving Month, no free month, no fee a month must clear, no invoice
     held at draft, nothing voided and nothing refunded by this code.
  2. There was no call. The yes is the card saved at checkout
     (retainer_started_at), so nothing here waits on a booking.
  3. Hubricon holds no seat in their store. It reads the exports they upload
     and changes nothing: every move is the owner's to make, so no move ever
     "goes live unless you say no", and silence is never a yes.
  4. They leave by cancelling the card subscription. The exit owes no true-up.

This module holds the plan's name, its guards and its words, so the modules
that branch on it stay a line or two each. It imports nothing of the engine's.
No model, forecast or pricing maths lives here or changes because of it.

It also holds `plan_of`, the one rule for which plan's terms hold: the card plan's,
Managed Profit's, or, for every other row, neither.
"""

from datetime import datetime, timezone

PLAN = "self_serve"
MONTHLY_FEE_USD = 1000.0
FREE_MONTHS = 0


def is_self_serve(client: dict | None) -> bool:
    return ((client or {}).get("plan") or "") == PLAN


# -- which plan's terms hold (the rule of planOf in portal.html, PR #40) ---------------
# 'card' is the card plan above. 'managed' is Managed Profit, whose terms (terms §1 to §9:
# the Proving Month, the $6,000 month that must clear its fee, the standing mandate, the
# referral month) hold only for a client who agreed to it, or booked a call, before
# 28 November 2026: a row with plan 'retainer' made, or started, before that day, and,
# until the yes is recorded, a call on the books. A 'retainer' row made since is the
# column's default (onboarding.provision, api/gate.js's recovery intent,
# scripts/new-client.mjs), not a yes to Managed Profit; 'recovery' is its own plan; and a
# row read without its plan says nothing. All of these are None, and the engine then
# gives none of Managed Profit's terms: no standing mandate, no Proving Month, no month
# judged against $6,000, no invoice, no referral month, no letter that names them.
# created_at is a moment, compared with midnight in Dallas (CST, UTC-6) on 28 November;
# retainer_started_at is the date of the yes (cli.py writes it as that date's UTC midnight).
MANAGED = "managed"
CARD = "card"
MANAGED_BEFORE_DAY = "2026-11-28"
MANAGED_BEFORE_AT = datetime(2026, 11, 28, 6, 0, tzinfo=timezone.utc)
_YES_STATUSES = ("active", "past_due", "churned", "declined")
# Every column plan_of reads: a row without one of them is read again (managed_plan).
PLAN_COLUMNS = ("plan", "created_at", "retainer_started_at", "status")


def _moment(v) -> datetime | None:
    if not v:
        return None
    if isinstance(v, datetime):
        return v if v.tzinfo else v.replace(tzinfo=timezone.utc)
    try:
        d = datetime.fromisoformat(str(v).strip().replace("Z", "+00:00"))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def plan_of(client: dict | None, call_at=None) -> str | None:
    """'card', 'managed' or None (unknown): which plan's terms the engine may act on.
    `call_at` is the client's call, if one is on the books (lifecycle.call_at)."""
    if is_self_serve(client):
        return CARD
    if not client or client.get("plan") != "retainer":
        return None
    made = _moment(client.get("created_at"))
    made_before = bool(made) and made < MANAGED_BEFORE_AT
    started = str(client.get("retainer_started_at") or "")[:10]
    started_before = bool(started) and started < MANAGED_BEFORE_DAY
    if not made_before and not started_before:
        return None
    status = str(client.get("status") or "pending").lower()
    yes = bool(client.get("retainer_started_at")) or status in _YES_STATUSES
    return MANAGED if yes or call_at else None


def is_managed(client: dict | None, call_at=None) -> bool:
    """True only when Managed Profit's terms hold for this client (plan_of)."""
    return plan_of(client, call_at) == MANAGED


def managed_plan(db, client: dict | None, call_at=None) -> bool:
    """is_managed, read from the row a caller holds, or, when that row was selected
    without a column the rule reads, from the database. A failed read is not
    Managed Profit: an unknown plan gives none of its terms."""
    client = client or {}
    # Only a 'retainer' row can be Managed Profit, so any other stated plan decides
    # without a read, as does a row that carries every column the rule reads.
    if ("plan" in client and client["plan"] != "retainer") or all(k in client for k in PLAN_COLUMNS):
        return is_managed(client, call_at)
    try:
        rows = (db.table("clients").select(",".join(PLAN_COLUMNS)).eq("id", client.get("id"))
                .execute().data)
    except Exception:
        return False
    return bool(rows) and is_managed({**client, **rows[0]}, call_at)


# -- the owner-operator (the referee offer, 29 Nov 2026) ---------------------------
# A card client who paid on /start with a bank statement or typed prices, and no
# store: lib/checkout.js files the route "bank" or "prices" as platform 'any'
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

EXIT_SUBJECT = "Your Hubricon subscription has ended"
EXIT_OUTCOME = "card plan ended: nothing voided or refunded; exit letter sent"
# The letter to a client whose go-live never came (golive.py's deadline).
EXPIRED_SUBJECT = "Your Hubricon subscription is cancelled: nothing was charged"

# The card line of the letter, by what Stripe charged: True (go-live charged
# the card), False (it never did: cancelled before go-live), None (the
# invoices could not be read, so the sentence that is true either way).
_CARD_LINE = {
    True: "Your card is not charged again.",
    False: "Your card was not charged, and it will not be.",
    None: "Your card is not charged from here on.",
}


def exit_opening(charged: bool | None = True) -> list[dict]:
    """What is true the day the card subscription ends. No date is printed (the
    row holds the day the webhook heard, which may not be the day they see),
    and nothing is said about refunds: this code issues none."""
    return [
        {"p": f"Your Hubricon subscription has ended. {_CARD_LINE[charged]}"},
        {"p": "Nothing new is written for you from here: no Profit Brief, no weekly note and no move notice. "
              "Hubricon worked from the exports you uploaded and changed nothing in your account, so there is "
              "nothing to undo."},
    ]


def expired_opening(days: int) -> list[dict]:
    """The short letter when go-live never came: the deadline the welcome
    email named (lib/provision.js) has passed, the subscription is cancelled,
    and the card was never charged."""
    return [
        {"p": f"No sealed call reached you in the first {days} days after you saved your card, so I have "
              f"cancelled your subscription."},
        {"p": _CARD_LINE[False]},
    ]


# The bank declined the go-live charge (golive.py). Nothing was charged and no
# subscription was made; the card is tried once a day until the day named.
DECLINED_KIND = "self_serve_golive_declined"
DECLINED_SUBJECT = "Your card was declined: nothing was charged"
DECLINED_OUT_SUBJECT = "Your Hubricon subscription is cancelled: your card was declined, nothing was charged"


def declined_blocks(until) -> list[dict]:
    """The one letter after the first decline: what happened, what is tried
    next and until when, and what happens if it never goes through."""
    return [
        {"p": "Your first sealed call is on your Record. Your bank declined the $1,000 charge for it, so nothing "
              "was charged."},
        {"p": f"I try the card again once a day until {until:%B} {until.day}. If it is still declined then, your "
              f"subscription is cancelled and nothing is charged."},
        {"p": "Reply to this email and it reaches me."},
    ]


def declined_out_opening(days: int) -> list[dict]:
    """The short letter when every daily try was declined for `days` days."""
    return [
        {"p": f"Your bank declined the $1,000 charge for your first sealed call each day for {days} days, so I "
              f"have cancelled your subscription."},
        {"p": _CARD_LINE[False]},
    ]


# -- the call (referee.py) ----------------------------------------------------------

def first_call_line(fee: float = MONTHLY_FEE_USD) -> str:
    """Printed in a card client's first sealed call: the charge it starts, as
    the welcome email said it would."""
    return (f"This is your first sealed call, so your card is charged ${fee:,.0f} for it, as your welcome email "
            f"said, then once a month from the day it arrived. Cancel online any time with the link in that email.")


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


MOVES_AFTER = ("Each move you make lands on your Profit Record afterwards with what it actually earned, including "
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
