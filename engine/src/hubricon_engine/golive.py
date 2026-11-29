"""Go-live: the card plan's first charge, the day the client's first sealed call
is delivered.

Hagen, 29 Nov 2026, for the referee offer: "card now, charged at go-live".
Stripe Checkout (lib/checkout.js) saves the card and starts the $1,000
subscription in a trial that charges nothing; lib/provision.js files the client
as WAITING ('pending'), which every reader of the row already takes to mean
"has not started paying". This module ends the wait one of two ways, and no
other:

  go-live   the client's first sealed call is delivered: the trial ends now
            (billing.end_trial, trial_end=now), Stripe charges the first $1,000
            to the saved card, and the monthly cycle runs from that day.
            `hubricon golive <client>` (the founder, who delivered it), or the
            operator's pass once a sealed call's notice has reached them
            (operator.Pass.golive).
  deadline  still waiting DEADLINE_DAYS after checkout: the subscription is
            cancelled at once and nothing is charged (operator.Pass.golive),
            and the exit letter says so (billing.self_serve_exit_letter).

A sealed call is a `called` entry on the client's Record, read the way the seal
module reads it (seal.called_entries). The seal is the go-live event: with no
entry, nothing is charged. Before anything is charged Stripe is asked where the
subscription stands, and one that is cancelled, set to cancel, or out of its
trial is never charged from here. A call delivered after the deadline is not a
go-live either: the welcome email promised that case is cancelled with nothing
charged. A charge that fails follows the account's Revenue recovery settings
(Stripe retries, then cancels, as the terms say) and the webhook keeps the row
in step (lib/stripe_events.js).

Every refusal is a named status with a sentence, and charges nothing.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from . import lifecycle, selfserve

# lib/checkout.js GOLIVE_DEADLINE_DAYS tells the buyer the same number; a test holds them equal.
DEADLINE_DAYS = 14
WAITING = "pending"
WAITING_LABEL = "waiting for its first sealed call"
GOLIVE_EVENT = "self_serve_golive"
EXPIRED_EVENT = "self_serve_golive_expired"
CANCELLED_IN_TRIAL_EVENT = "self_serve_cancelled_in_trial"
FEE_USD = selfserve.MONTHLY_FEE_USD

# A subscription's status in Stripe, as the client row records it.
ROW_STATUS = {"trialing": WAITING, "active": "active", "past_due": "past_due", "unpaid": "past_due",
              "incomplete": "past_due", "canceled": "churned", "incomplete_expired": "churned"}
ENDED = ("canceled", "incomplete_expired")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _unix(v) -> datetime | None:
    return datetime.fromtimestamp(int(v), tz=timezone.utc) if v else None


def _name(client: dict) -> str:
    return client.get("company_name") or client.get("contact_email") or str(client.get("id"))


def is_waiting(client: dict | None) -> bool:
    """A card client whose card is saved and not yet charged."""
    return selfserve.is_self_serve(client) and (client or {}).get("status") == WAITING


def started_at(client: dict, sub: dict | None = None) -> datetime | None:
    """When the wait began: Stripe's trial start, else the row's yes (the card saved at checkout)."""
    return _unix((sub or {}).get("trial_start")) or lifecycle.ts(client.get("retainer_started_at"))


def deadline(client: dict, sub: dict | None = None) -> datetime | None:
    start = started_at(client, sub)
    return start + timedelta(days=DEADLINE_DAYS) if start else None


def overdue(client: dict, now: datetime | None = None) -> bool:
    """Waiting, and the deadline has passed on the row's clock. Stripe's own
    clock is read again before anything is cancelled (expire)."""
    end = deadline(client)
    return is_waiting(client) and end is not None and (now or _now()) >= end


def first_sealed_call(db, client_id: str, delivered: bool = False) -> dict | None:
    """The client's first sealed call, with `delivered_at`.

    delivered=False (the founder's command): the first `called` entry on the
    Record; delivered_at is when its notice reached them, or when it was sealed.
    delivered=True (the operator): the first one whose move notice reached
    them (directives.notified_at). Raises seal.SealError when the Record cannot
    be read, so "could not look" is never taken for "nothing sealed"."""
    from . import seal
    calls = seal.called_entries(db, client_id)
    if not calls:
        return None
    ids = [str(c["directive_id"]) for c in calls if c.get("directive_id")]
    rows = (db.table("directives").select("id, notified_at").in_("id", ids).execute().data) if ids else []
    told = {str(r["id"]): r["notified_at"] for r in rows or [] if r.get("notified_at")}
    for c in calls:
        when = told.get(str(c.get("directive_id")))
        if when or not delivered:
            return {**c, "delivered_at": when or c.get("sealed_at")}
    return None


def _no(status: str, detail: str) -> dict:
    return {"status": status, "charged": False, "detail": detail}


def _sync_row(db, client: dict, stripe_status: str | None) -> None:
    """Bring a lagging row in step with what Stripe says (a missed webhook)."""
    row = ROW_STATUS.get(stripe_status or "")
    if row and row != client.get("status"):
        db.table("clients").update({"status": row}).eq("id", client["id"]).execute()


def go_live(db, client: dict, *, delivered_only: bool = False, call: dict | None = None, dry: bool = False,
            via: str = "cli", stripe=None) -> dict:
    """End the trial and charge the first $1,000, if and only if every rule holds.

    Returns {status, charged, detail, ...}. status is one of
      live            the trial ended; `charged` says whether the invoice is paid yet
      charge_failed   the trial ended and the card was declined: past due, Stripe retries
      already_live    Stripe says the trial was already over: nothing more is charged
      dry             every rule holds; nothing was changed
    or a refusal that charges nothing: not_card, no_subscription, record_unreadable,
    no_sealed_call, stripe_error, cancelled, cancelling, past_deadline, cancelled_at_golive."""
    from . import billing, outbound, seal
    name = _name(client)
    if not selfserve.is_self_serve(client):
        return _no("not_card", f"{name} is not on the card plan, so there is no go-live to charge. Nothing was charged.")
    sub_id = client.get("stripe_subscription_id")
    if not sub_id:
        return _no("no_subscription", f"{name} has no card subscription on file. Nothing was charged.")
    if call is None:
        try:
            call = first_sealed_call(db, client["id"], delivered=delivered_only)
        except seal.SealError as err:
            return _no("record_unreadable", f"{name}'s Record cannot be read ({err}), so no sealed call can be "
                                            f"shown. Nothing was charged.")
    if not call:
        return _no("no_sealed_call",
                   f"{name} has no sealed call on its Record yet. Go-live is the day the first sealed call is "
                   f"delivered: seal and deliver one first. Nothing was charged." if not delivered_only else
                   f"{name} has no sealed call whose notice has reached them yet. Nothing was charged.")
    try:
        sub = billing.get_subscription(sub_id, stripe)
    except Exception as err:
        return _no("stripe_error", f"Stripe could not say where {sub_id} stands ({err}). Nothing was charged.")
    status = sub.get("status")
    if status in ENDED:
        _sync_row(db, client, status)
        return _no("cancelled", f"{name}'s subscription {sub_id} is {status}: there is nothing to go live. "
                                f"Nothing was charged.")
    if sub.get("cancel_at_period_end") or sub.get("cancel_at"):
        return _no("cancelling", f"{name}'s subscription {sub_id} is set to cancel: the client asked to leave, so "
                                 f"go-live never charges it. Nothing was charged.")
    if status != "trialing":
        _sync_row(db, client, status)
        return {"status": "already_live", "charged": False,
                "detail": f"{name}'s subscription {sub_id} is {status}, past its trial: go-live has happened. "
                          f"Nothing more was charged."}
    end = deadline(client, sub)
    delivered_at = lifecycle.ts(call.get("delivered_at"))
    if end and delivered_at and delivered_at > end:
        return _no("past_deadline",
                   f"{name}'s first sealed call reached them on {delivered_at:%b %-d}, after the {DEADLINE_DAYS} "
                   f"days the welcome email names (to {end:%b %-d}). That email says the subscription is then "
                   f"cancelled with nothing charged: `hubricon cancel` it. Nothing was charged.")
    leaf = str(call.get("leaf") or "")[:12]
    if dry:
        return {"status": "dry", "charged": False,
                "detail": f"{name}: every rule holds (sealed call {leaf}, subscription {sub_id} in its trial). "
                          f"Go-live would end the trial now and charge ${FEE_USD:,.0f}. Nothing was changed."}
    try:
        live = billing.end_trial(sub_id, stripe)
    except Exception as err:
        return _no("stripe_error",
                   f"Stripe did not confirm the end of {sub_id}'s trial ({err}). Look at it in Stripe before "
                   f"running this again; a rerun inside 24 hours is the same request, so it charges once at most.")
    invoice = live.get("latest_invoice") if isinstance(live.get("latest_invoice"), dict) else {}
    paid = invoice.get("status") == "paid"
    amount = (invoice.get("amount_paid") or 0) / 100
    after = live.get("status")
    _sync_row(db, client, after)
    outbound.log_event(db, GOLIVE_EVENT, note=sub_id, client_id=client["id"], payload={
        "via": via, "subscription": sub_id, "subscription_status": after,
        "invoice": invoice.get("id") or live.get("latest_invoice"), "invoice_status": invoice.get("status"),
        "amount_paid_usd": amount, "directive_id": call.get("directive_id"), "leaf": call.get("leaf"),
        "delivered_at": str(call.get("delivered_at") or ""),
    })
    out = {"charged": paid and amount > 0, "subscription_status": after, "invoice": invoice.get("id"),
           "amount_paid_usd": amount, "directive_id": call.get("directive_id")}
    if after in ENDED:
        return {**out, "status": "cancelled_at_golive", "charged": False,
                "detail": f"{name}: Stripe cancelled {sub_id} at the end of its trial instead of charging (no card "
                          f"on file). Nothing was charged."}
    if after in ("past_due", "unpaid", "incomplete"):
        return {**out, "status": "charge_failed",
                "detail": f"{name} went live on sealed call {leaf}, and the first ${FEE_USD:,.0f} was declined. "
                          f"Stripe emails them and retries the card; if every retry fails it cancels the "
                          f"subscription. They are past due until then."}
    return {**out, "status": "live",
            "detail": (f"{name} went live on sealed call {leaf}: ${amount:,.0f} charged, monthly from today."
                       if paid else
                       f"{name} went live on sealed call {leaf}: the first ${FEE_USD:,.0f} invoice is "
                       f"{invoice.get('status') or 'raised'}, and Stripe collects it from the saved card; the "
                       f"webhook records the payment. Monthly from today.")}


def expire(db, client: dict, *, dry: bool = False, stripe=None, now: datetime | None = None,
           asked: bool = False) -> dict:
    """The deadline: cancel a card client still waiting DEADLINE_DAYS after
    checkout, with nothing charged. Stripe's own trial start decides, and only
    a subscription still in its trial is cancelled. The row is marked churned,
    so the next billing pass sends the exit letter that says so.

    asked=True: the client already asked to leave (their trial is set to
    cancel), so it ends now, deadline or not; a trial left to run to its end
    would wait out Stripe's 730 days with the row still waiting.

    Returns {status, charged: False, detail}: expired (cancelled_in_trial when
    asked), dry, not_due, not_waiting (Stripe says it is live or already
    ended), no_subscription, not_card, or stripe_error."""
    from . import billing, outbound
    now = now or _now()
    name = _name(client)
    if not selfserve.is_self_serve(client):
        return _no("not_card", f"{name} is not on the card plan.")
    sub_id = client.get("stripe_subscription_id")
    if not sub_id:
        return _no("no_subscription", f"{name} has no card subscription on file, so nothing can be charged.")
    try:
        sub = billing.get_subscription(sub_id, stripe)
    except Exception as err:
        return _no("stripe_error", f"Stripe could not say where {sub_id} stands ({err}); the next pass tries again. "
                                   f"Nothing was charged.")
    status = sub.get("status")
    if status != "trialing":
        _sync_row(db, client, status)
        return _no("not_waiting", f"{name}'s subscription {sub_id} is {status}, not waiting for go-live: "
                                  f"nothing was cancelled.")
    end = deadline(client, sub)
    if not asked and end and now < end:
        return _no("not_due", f"{name} waits until {end:%b %-d} by Stripe's clock.")
    if dry:
        return _no("dry", f"{name}: " + ("asked to cancel" if asked else
                                         f"still waiting {DEADLINE_DAYS} days after checkout")
                   + f"; would cancel {sub_id} now with nothing charged. Nothing was changed.")
    try:
        billing.cancel_subscription(sub_id, stripe)
    except Exception as err:
        if "canceled" not in str(err):
            return _no("stripe_error", f"Stripe would not cancel {sub_id} ({err}); the next pass tries again. "
                                       f"Nothing was charged.")
    db.table("clients").update({"status": "churned"}).eq("id", client["id"]).execute()
    outbound.log_event(db, CANCELLED_IN_TRIAL_EVENT if asked else EXPIRED_EVENT, note=sub_id,
                       client_id=client["id"], payload={
                           "subscription": sub_id, "deadline_days": DEADLINE_DAYS,
                           "started_at": str(started_at(client, sub) or ""), "cancelled_at": now.isoformat(),
                       })
    if asked:
        return _no("cancelled_in_trial", f"{name} asked to cancel before go-live: {sub_id} is ended now, inside "
                                         f"its trial. Nothing was charged.")
    return _no("expired", f"{name}: no sealed call reached them in the {DEADLINE_DAYS} days after checkout, so "
                          f"{sub_id} is cancelled. Nothing was charged; the exit letter says so.")


def was_charged(db, client_id: str) -> bool | None:
    """Was this card client's card ever charged? Read from the invoice mirror
    (what Stripe actually collected, lib/stripe_events.js). True when any of
    their invoices took money; False only when the mirror holds their invoices
    (the trial's $0 one at least) and none did; None when it holds none or
    cannot be read, so a letter never says "not charged" on missing evidence."""
    try:
        rows = db.table("invoices").select("amount_paid").eq("client_id", client_id).execute().data or []
    except Exception:
        return None
    if any(float(r.get("amount_paid") or 0) > 0 for r in rows):
        return True
    return False if rows else None


def expired(db, client_id: str) -> bool:
    """Was this client cancelled by the deadline (expire), rather than by a person?"""
    try:
        return bool(db.table("funnel_events").select("id").eq("client_id", client_id)
                    .eq("kind", EXPIRED_EVENT).limit(1).execute().data)
    except Exception:
        return False
