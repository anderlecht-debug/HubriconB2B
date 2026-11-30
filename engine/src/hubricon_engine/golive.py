"""Go-live: the card plan's first charge, the day the client's first sealed call
is delivered.

Hagen, 29 Nov 2026, for the referee offer: "card now, charged at go-live".
Stripe Checkout (lib/checkout.js) runs in setup mode: it saves the card and
makes no subscription, so before go-live nothing exists in Stripe that could
charge it. lib/provision.js files the client as WAITING ('pending'), which every
reader of the row already takes to mean "has not started paying". This module
ends the wait one of three ways, and no other:

  go-live   the client's first sealed call has been DELIVERED: its notice
            reached them (directives.notified_at, written by `hubricon call`,
            referee.py, or by a store's move notice, issue.py). The $1,000
            monthly subscription is made now on the saved card
            (billing.start_card_subscription), its first invoice charged at
            once, monthly from that day. `hubricon call` asks for it the moment
            it delivers, so its charge falls on the delivery day; the operator's
            hourly pass asks on the pass after a store's move notice is
            delivered. `hubricon golive <client>` asks the same on the day it is
            run, which can be later than the delivery: it still charges then,
            and the go-live event records both days (charged_on, delivered_on,
            days_after_delivery), so the record never says the charge fell on
            the delivery day when it did not. A call sealed and never delivered
            is not a go-live: a seal alone charges nothing.
  deadline  still waiting DEADLINE_DAYS after the card was saved, with no call
            delivered: the client is marked expired (churned) and the billing
            pass sends the short letter. No subscription was ever made, so
            there is nothing to cancel and no Stripe call: the backstop needs no
            key, no webhook and no hourly job, because nothing could charge.
  declined  the bank declined the go-live charge. With
            payment_behavior=error_if_incomplete Stripe makes no subscription,
            so nothing was charged and nothing is left that could charge later.
            The client is told once (selfserve.declined_blocks), the card is
            tried again once a day, and still declined RETRY_DAYS after the
            first decline, the client is marked expired the same way.

A cancel before go-live (api/billing.js, `hubricon cancel`) marks the client
churned and detaches the card. A call delivered after the deadline is not a
go-live either: the welcome email promised that case is cancelled with
nothing charged. A call delivered before the card was saved (a client who left
and paid again) does not count for the new wait.

Every refusal is a named status with a sentence, and charges nothing.
"""

from __future__ import annotations

from .dates import nopad
import os
from datetime import datetime, timedelta, timezone

from . import lifecycle, selfserve

# lib/checkout.js GOLIVE_DEADLINE_DAYS tells the buyer the same number; a test holds them equal.
DEADLINE_DAYS = 14
# A declined go-live is tried once a day for this many days, then expired.
RETRY_DAYS = 7
WAITING = "pending"
WAITING_LABEL = "waiting for its first sealed call"
GOLIVE_EVENT = "self_serve_golive"
EXPIRED_EVENT = "self_serve_golive_expired"
DECLINED_EVENT = "self_serve_golive_declined"
DECLINED_OUT_EVENT = "self_serve_golive_declined_out"
CANCELLED_EVENT = "self_serve_cancelled_before_golive"
FEE_USD = selfserve.MONTHLY_FEE_USD
# The $1,000 monthly price (scripts/stripe-setup.mjs), the one the pay button
# names too (lib/checkout.js CHECKOUT_ENV).
PRICE_ENV = "STRIPE_CHECKOUT_PRICE_ID"

# A subscription's status in Stripe, as the client row records it.
ROW_STATUS = {"trialing": WAITING, "active": "active", "past_due": "past_due", "unpaid": "past_due",
              "incomplete": "past_due", "canceled": "churned", "incomplete_expired": "churned"}
ENDED = ("canceled", "incomplete_expired")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _name(client: dict) -> str:
    return client.get("company_name") or client.get("contact_email") or str(client.get("id"))


def is_waiting(client: dict | None) -> bool:
    """A card client whose card is saved and not yet charged."""
    return selfserve.is_self_serve(client) and (client or {}).get("status") == WAITING


def started_at(client: dict) -> datetime | None:
    """When the wait began: the card saved at checkout (retainer_started_at)."""
    return lifecycle.ts(client.get("retainer_started_at"))


def deadline(client: dict) -> datetime | None:
    start = started_at(client)
    return start + timedelta(days=DEADLINE_DAYS) if start else None


def overdue(client: dict, now: datetime | None = None) -> bool:
    """Waiting, and the deadline has passed."""
    end = deadline(client)
    return is_waiting(client) and end is not None and (now or _now()) >= end


def first_delivered_call(db, client: dict) -> dict | None:
    """The client's first sealed call that has been delivered, with
    `delivered_at`: a `called` entry on the Record whose notice reached them
    (directives.notified_at) on or after the card was saved. A call sealed and
    never delivered is not one. Raises seal.SealError when the Record cannot be
    read, so "could not look" is never taken for "nothing delivered"."""
    from . import seal
    calls = seal.called_entries(db, client["id"])
    if not calls:
        return None
    ids = [str(c["directive_id"]) for c in calls if c.get("directive_id")]
    rows = (db.table("directives").select("id, notified_at").in_("id", ids).execute().data) if ids else []
    told = {str(r["id"]): r["notified_at"] for r in rows or [] if r.get("notified_at")}
    start = started_at(client)
    for c in calls:
        when = told.get(str(c.get("directive_id")))
        if when and (start is None or lifecycle.ts(when) >= start):
            return {**c, "delivered_at": when}
    return None


def _no(status: str, detail: str, **extra) -> dict:
    return {"status": status, "charged": False, "detail": detail, **extra}


def _sync_row(db, client: dict, stripe_status: str | None) -> None:
    """Bring a lagging row in step with what Stripe says (a missed webhook)."""
    row = ROW_STATUS.get(stripe_status or "")
    if row and row != client.get("status"):
        db.table("clients").update({"status": row}).eq("id", client["id"]).execute()


def _declined(err: Exception) -> bool:
    """Stripe's answer to a card it could not charge: HTTP 402 (a decline, or a
    bank asking for an authentication the buyer is not there to give)."""
    return "HTTP 402" in str(err)


def declines(db, client_id: str) -> list[datetime]:
    """When each go-live charge was declined, oldest first."""
    try:
        rows = (db.table("funnel_events").select("payload, created_at").eq("client_id", client_id)
                .eq("kind", DECLINED_EVENT).execute().data) or []
    except Exception:
        return []
    out = [lifecycle.ts((r.get("payload") or {}).get("at") or r.get("created_at")) for r in rows]
    return sorted(t for t in out if t)


def retry_until(db, client_id: str, now: datetime | None = None) -> datetime:
    """The day the daily tries stop: RETRY_DAYS after the first decline."""
    seen = declines(db, client_id)
    return (seen[0] if seen else (now or _now())) + timedelta(days=RETRY_DAYS)


def go_live(db, client: dict, *, call: dict | None = None, dry: bool = False, via: str = "cli",
            stripe=None, now: datetime | None = None) -> dict:
    """Make the $1,000 monthly subscription on the saved card and charge the
    first month, if and only if every rule holds.

    Returns {status, charged, detail, ...}. status is one of
      live            the subscription is made; `charged` says whether its first invoice is paid yet
      already_live    a subscription already exists: nothing more is charged
      dry             every rule holds; nothing was changed
    or a refusal that charges nothing: not_card, not_waiting, no_card, record_unreadable,
    no_delivered_call, past_deadline, no_price, declined, stripe_error, cancelled."""
    from . import billing, outbound, seal
    now = now or _now()
    name = _name(client)
    if not selfserve.is_self_serve(client):
        return _no("not_card", f"{name} is not on the card plan, so there is no go-live to charge. Nothing was charged.")
    sub_id = client.get("stripe_subscription_id")
    if sub_id:
        # Go-live has happened (or a checkout from before setup mode charged at
        # once): Stripe says where the subscription stands, nothing is made.
        try:
            sub = billing.get_subscription(sub_id, stripe)
        except Exception as err:
            return _no("stripe_error", f"Stripe could not say where {sub_id} stands ({err}). Nothing was charged.")
        status = sub.get("status")
        _sync_row(db, client, status)
        if status in ENDED:
            return _no("cancelled", f"{name}'s subscription {sub_id} is {status}: there is nothing to go live. "
                                    f"Nothing was charged.")
        return {"status": "already_live", "charged": False,
                "detail": f"{name} already has its subscription {sub_id} ({status}): go-live has happened. "
                          f"Nothing more was charged."}
    if client.get("status") != WAITING:
        return _no("not_waiting", f"{name} is {client.get('status')}, not waiting for its first sealed call. "
                                  f"Nothing was charged.")
    customer = client.get("stripe_customer_id")
    if not customer:
        return _no("no_card", f"{name} has no saved card on file. Nothing was charged.")
    if call is None:
        try:
            call = first_delivered_call(db, client)
        except seal.SealError as err:
            return _no("record_unreadable", f"{name}'s Record cannot be read ({err}), so no delivered call can be "
                                            f"shown. Nothing was charged.")
    if not call:
        return _no("no_delivered_call",
                   f"{name} has no sealed call delivered to them yet. Go-live is the day the first sealed call is "
                   f"delivered: `hubricon call <client> --file move.json` seals one, emails it and marks it "
                   f"delivered. A call that is sealed and not delivered charges nothing. Nothing was charged.")
    end = deadline(client)
    delivered_at = lifecycle.ts(call.get("delivered_at"))
    if end and delivered_at and delivered_at > end:
        return _no("past_deadline",
                   f"{name}'s first sealed call reached them on {nopad(delivered_at):%b %-d}, after the {DEADLINE_DAYS} "
                   f"days the welcome email names (to {nopad(end):%b %-d}). That email says nothing is then charged: the "
                   f"operator's pass marks it expired. Nothing was charged.")
    leaf = str(call.get("leaf") or "")[:12]
    if dry:
        return {"status": "dry", "charged": False,
                "detail": f"{name}: every rule holds (sealed call {leaf}, delivered {nopad(delivered_at):%b %-d}). "
                          f"Go-live would make the ${FEE_USD:,.0f} monthly subscription on the saved card and "
                          f"charge the first month now. Nothing was changed."}
    price_id = os.environ.get(PRICE_ENV)
    if not price_id:
        return _no("no_price", f"{PRICE_ENV} is not set, so the ${FEE_USD:,.0f} price cannot be named. Nothing "
                               f"was charged.")
    try:
        card = billing.saved_card(customer, stripe)
    except Exception as err:
        return _no("stripe_error", f"Stripe could not say which card {name} saved ({err}). Nothing was charged.")
    if not card:
        return _no("no_card", f"{name} has no saved card in Stripe (removed at a cancel, or never saved). Nothing "
                              f"was charged.")
    payload = {"via": via, "directive_id": call.get("directive_id"), "leaf": call.get("leaf"),
               "delivered_at": str(call.get("delivered_at") or ""), "at": now.isoformat(),
               **charge_dates(delivered_at, now)}
    try:
        sub = billing.start_card_subscription(client, price_id, card, stripe, day=now.date().isoformat())
    except Exception as err:
        if _declined(err):
            outbound.log_event(db, DECLINED_EVENT, note=customer, client_id=client["id"],
                               payload={**payload, "detail": str(err)[:300]})
            until = retry_until(db, client["id"], now)
            return _no("declined",
                       f"{name}: the bank declined the first ${FEE_USD:,.0f}. No subscription was made and nothing "
                       f"was charged. The card is tried again once a day until {nopad(until):%b %-d}; still declined "
                       f"then, the client is marked expired with nothing charged. They are told once.",
                       retry_until=until.isoformat())
        return _no("stripe_error",
                   f"Stripe did not confirm the subscription ({err}). Look in Stripe before running this again; a "
                   f"rerun today is the same request, so it charges once at most. Nothing was charged here.")
    invoice = sub.get("latest_invoice") if isinstance(sub.get("latest_invoice"), dict) else {}
    paid = invoice.get("status") == "paid"
    amount = (invoice.get("amount_paid") or 0) / 100
    after = sub.get("status")
    patch = {"stripe_subscription_id": sub["id"]}
    if ROW_STATUS.get(after or ""):
        patch["status"] = ROW_STATUS[after]
    db.table("clients").update(patch).eq("id", client["id"]).execute()
    if sub.get("_existing"):
        return {"status": "already_live", "charged": False, "subscription": sub["id"],
                "detail": f"{name} already has its subscription {sub['id']} ({after}); the row now says so. "
                          f"Nothing more was charged."}
    outbound.log_event(db, GOLIVE_EVENT, note=sub["id"], client_id=client["id"], payload={
        **payload, "subscription": sub["id"], "subscription_status": after,
        "invoice": invoice.get("id") or sub.get("latest_invoice"), "invoice_status": invoice.get("status"),
        "amount_paid_usd": amount,
    })
    out = {"charged": paid and amount > 0, "subscription": sub["id"], "subscription_status": after,
           "invoice": invoice.get("id"), "amount_paid_usd": amount, "directive_id": call.get("directive_id"),
           **charge_dates(delivered_at, now)}
    when = when_charged(delivered_at, now)
    return {**out, "status": "live",
            "detail": (f"{name} went live on sealed call {leaf}: ${amount:,.0f} charged {when}, monthly from today."
                       if paid else
                       f"{name} went live on sealed call {leaf}: the first ${FEE_USD:,.0f} invoice is "
                       f"{invoice.get('status') or 'raised'} {when}, and Stripe collects it from the saved card; "
                       f"the webhook records the payment. Monthly from today.")}


def charge_dates(delivered_at, now: datetime) -> dict:
    """The two days a go-live charge rests on, as the record keeps them: the day
    it was charged, the day the call was delivered, and the days between. They
    are the same day when `hubricon call` charges at delivery; `hubricon golive`
    run later charges on its own day, and this says so. `delivered_at` is a
    datetime or the database's ISO text."""
    delivered_at = lifecycle.ts(delivered_at)
    if not delivered_at:
        return {"charged_on": now.date().isoformat(), "delivered_on": None, "days_after_delivery": None}
    return {"charged_on": now.date().isoformat(), "delivered_on": delivered_at.date().isoformat(),
            "days_after_delivery": (now.date() - delivered_at.date()).days}


def when_charged(delivered_at, now: datetime) -> str:
    """The charge's day in words: "today, Nov 29, the day the call was
    delivered", or "today, Nov 29, 3 days after the call was delivered on
    Nov 26"."""
    delivered_at = lifecycle.ts(delivered_at)
    days = charge_dates(delivered_at, now)["days_after_delivery"]
    if days is None:
        return f"today, {nopad(now):%b %-d}"
    if days <= 0:
        return f"today, {nopad(now):%b %-d}, the day the call was delivered"
    return (f"today, {nopad(now):%b %-d}, {days} day{'s' if days != 1 else ''} after the call was delivered on "
            f"{nopad(delivered_at):%b %-d}")


def expire(db, client: dict, *, reason: str = "no_call", dry: bool = False, now: datetime | None = None) -> dict:
    """End the wait with nothing charged: no call delivered in DEADLINE_DAYS
    (reason 'no_call'), or the go-live charge declined every day for
    RETRY_DAYS (reason 'declined'). No subscription exists, so nothing is
    cancelled in Stripe and no key is needed: the row is marked churned and the
    event names why, so the billing pass sends the letter that says so.

    Returns {status, charged: False, detail}: expired, declined_out, dry,
    not_due, not_waiting or not_card."""
    from . import outbound
    now = now or _now()
    name = _name(client)
    if not selfserve.is_self_serve(client):
        return _no("not_card", f"{name} is not on the card plan.")
    if client.get("stripe_subscription_id") or client.get("status") != WAITING:
        return _no("not_waiting", f"{name} is not waiting for go-live ({client.get('status')}): nothing was marked.")
    if reason == "no_call" and not overdue(client, now):
        return _no("not_due", f"{name} waits until {nopad(deadline(client)):%b %-d}.")
    why = ("still no sealed call delivered " + f"{DEADLINE_DAYS} days after checkout" if reason == "no_call" else
           f"the go-live charge declined each day for {RETRY_DAYS} days")
    if dry:
        return _no("dry", f"{name}: {why}; would mark it expired with nothing charged. Nothing was changed.")
    db.table("clients").update({"status": "churned"}).eq("id", client["id"]).execute()
    outbound.log_event(db, EXPIRED_EVENT if reason == "no_call" else DECLINED_OUT_EVENT,
                       note=client.get("stripe_customer_id"), client_id=client["id"], payload={
                           "reason": reason, "deadline_days": DEADLINE_DAYS, "retry_days": RETRY_DAYS,
                           "started_at": str(started_at(client) or ""), "expired_at": now.isoformat(),
                       })
    if reason == "no_call":
        return _no("expired", f"{name}: no sealed call reached them in the {DEADLINE_DAYS} days after checkout, so "
                              f"it is marked expired. No subscription was ever made and nothing was charged; the "
                              f"exit letter says so.")
    return _no("declined_out", f"{name}: the go-live charge was declined each day for {RETRY_DAYS} days, so it is "
                               f"marked expired. No subscription was made and nothing was charged; the exit "
                               f"letter says so.")


def was_charged(db, client_id: str, client: dict | None = None) -> bool | None:
    """Was this card client's card ever charged? Read from the invoice mirror
    (what Stripe actually collected, lib/stripe_events.js). True when any of
    their invoices took money; False when the mirror holds their invoices and
    none did, or when the client row (given) never had a subscription, since
    in setup mode nothing but go-live's subscription can charge the card; None
    when neither can be said, so a letter never says "not charged" on missing
    evidence."""
    try:
        rows = db.table("invoices").select("amount_paid").eq("client_id", client_id).execute().data or []
    except Exception:
        return None
    if any(float(r.get("amount_paid") or 0) > 0 for r in rows):
        return True
    if rows:
        return False
    if client is not None and not client.get("stripe_subscription_id"):
        return False
    return None


def _has_event(db, client_id: str, kind: str) -> bool:
    try:
        return bool(db.table("funnel_events").select("id").eq("client_id", client_id)
                    .eq("kind", kind).limit(1).execute().data)
    except Exception:
        return False


def expired(db, client_id: str) -> bool:
    """Was this client ended by the deadline (expire), rather than by a person?"""
    return _has_event(db, client_id, EXPIRED_EVENT)


def declined_out(db, client_id: str) -> bool:
    """Was this client ended because every daily go-live charge was declined?"""
    return _has_event(db, client_id, DECLINED_OUT_EVENT)
