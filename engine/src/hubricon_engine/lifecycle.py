"""Where a client stands, and what the machine may send them because of it.

Five stages, read from rows that already exist:

    booked    a call is booked and has not happened yet (or has no time on it)
    called    the call has happened; no yes or no is recorded
    agreed    the client said yes: the card is saved and the first $1,000 paid
              (the row's retainer_started_at column, named before the card plan)
    declined  the client said no: status 'declined'
    churned   the client left: status 'churned' (cancelled online)

Every automated client email asks `may_send(stage, kind)` first. The founder's
own replies, the month-charge letters (which follow money, not a stage) and the
exit letter are outside this table on purpose.
"""

from __future__ import annotations

from datetime import datetime, timezone

STAGES = ("booked", "called", "agreed", "declined", "churned")

# What the machine may send, unasked, at each stage. Anything not listed waits.
# Nothing, at any stage: the hand-made moves it once emailed were taken out on
# 2026-12-20 (docs/history/DECISIONS.md). What Hubris builds shows in the
# owner's app; nothing goes to a customer.
ALLOWED: dict[str, frozenset[str]] = {
    "booked": frozenset(),
    "called": frozenset(),
    "agreed": frozenset(),
    "declined": frozenset(),
    "churned": frozenset(),
}


def ts(v) -> datetime | None:
    """A timestamp from the database (ISO text, a trailing Z, or a datetime) as
    an aware UTC datetime; None when empty or unreadable."""
    if not v:
        return None
    if isinstance(v, datetime):
        return v if v.tzinfo else v.replace(tzinfo=timezone.utc)
    try:
        d = datetime.fromisoformat(str(v).replace("Z", "+00:00"))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def stage(client: dict, call_at=None, now: datetime | None = None) -> str:
    """The client's stage from their row and the time of their call."""
    now = now or datetime.now(timezone.utc)
    status = (client.get("status") or "pending").lower()
    if status == "churned":
        return "churned"
    if status == "declined":
        return "declined"
    if client.get("retainer_started_at") or status in ("active", "past_due"):
        return "agreed"
    when = ts(call_at)
    if when and when <= now:
        return "called"
    return "booked"


def may_send(stage_name: str, kind: str) -> bool:
    return kind in ALLOWED.get(stage_name, frozenset())
