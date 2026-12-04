"""Go-live: the card plan's first charge, the day the client's first $1,000 is
proven on their own files.

Hagen, 2 Dec 2026, the master build plan (docs/build/SPEC.md section 7.7): "You
pay nothing until we've made you $1,000." Stripe Checkout (lib/checkout.js) runs
in setup mode: it saves the card and makes no subscription, so before go-live
nothing exists in Stripe that could charge it. lib/provision.js files the client
as WAITING ('pending'). This module ends the wait one of three ways, and no other:

  go-live   the dollars Hubricon has proven for the client since the card was
            saved first reach the fee: every graded call's credited dollars
            (proven_total), in the order they were measured. The $1,000 monthly
            subscription is made now on the saved card
            (billing.start_card_subscription), its first invoice charged at
            once, monthly from that day. The operator's hourly pass asks for it
            each pass; `hubricon golive <client>` asks the same on the day it is
            run. The go-live event records the charge day, the day the total
            crossed the fee and the days between, so the record never says the
            charge fell on the day of proof when it did not. Delivering a call
            charges nothing: only proven dollars do.
  cancel    the client cancels before go-live (api/billing.js, `hubricon
            cancel`): marked churned, the card detached, nothing charged.
  declined  the bank declined the go-live charge. With
            payment_behavior=error_if_incomplete Stripe makes no subscription,
            so nothing was charged and nothing is left that could charge later.
            The client is told once (selfserve.declined_blocks), the card is
            tried again once a day, and still declined RETRY_DAYS after the
            first decline, the client is marked expired.

There is no deadline. A client waits, charged nothing, until $1,000 is proven
or they cancel.

Every refusal is a named status with a sentence, and charges nothing.
"""

from __future__ import annotations

from .dates import nopad
import os
from datetime import datetime, timedelta, timezone

from . import lifecycle, selfserve

# The card is charged once this much is proven on the client's own files (docs/build/SPEC.md 7.7).
PROVEN_TO_CHARGE_USD = 1000.0
# A declined go-live is tried once a day for this many days, then expired.
RETRY_DAYS = 7
WAITING = "pending"
WAITING_LABEL = "waiting for its first $1,000 proven"
GOLIVE_EVENT = "self_serve_golive"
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


def proven_total(db, client: dict) -> dict:
    """What Hubricon has proven for this client since the card was saved: the
    credited dollars of every graded call, added in the order they were
    measured. A graded call is a directive with a measurement, any grade but
    unmeasurable (the engine's Record), or one of Hubris's calls in
    public.hubris_calls graded landed, at the dollars it credited (lib/agent.js
    grades them on the client's own files; a missed call counts nothing, as the
    owner's feed and the Forest say). Returns
    {usd, crossed_at, directive_id}: crossed_at is when the running total first
    reached PROVEN_TO_CHARGE_USD, and directive_id the call that took it there;
    both None until it does. A read that fails raises, so "could not look" is
    never taken for "nothing proven"."""
    rows = (db.table("directives").select("id, measured_impact_usd, attribution, measured_at")
            .eq("client_id", client["id"]).execute().data) or []
    start = started_at(client)
    graded = []
    for r in rows:
        when = lifecycle.ts(r.get("measured_at"))
        usd = r.get("measured_impact_usd")
        if when is None or usd is None or r.get("attribution") == "unmeasurable":
            continue
        if start is not None and when < start:
            continue
        if float(usd) > 0:
            graded.append((when, float(usd), str(r["id"])))
    # Hubris's calls (docs/build/SPEC.md 7.5 and 7.7): a distributor's dollars are proven here
    calls = (db.table("hubris_calls").select("id, state, call").eq("client_id", client["id"]).execute().data) or []
    for r in calls:
        call = r.get("call") or {}
        if r.get("state") != "landed":
            continue
        when = lifecycle.ts((call.get("measured") or {}).get("at"))
        cents = call.get("credited_cents")
        if when is None or cents is None or (start is not None and when < start):
            continue
        if int(cents) > 0:
            graded.append((when, int(cents) / 100, str(r["id"])))
    graded.sort()
    total, crossed, did = 0.0, None, None
    for when, usd, i in graded:
        total += usd
        if crossed is None and total >= PROVEN_TO_CHARGE_USD:
            crossed, did = when, i
    return {"usd": round(total, 2), "crossed_at": crossed, "directive_id": did}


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


def go_live(db, client: dict, *, proven: dict | None = None, dry: bool = False, via: str = "cli",
            stripe=None, now: datetime | None = None) -> dict:
    """Make the $1,000 monthly subscription on the saved card and charge the
    first month, if and only if every rule holds.

    Returns {status, charged, detail, ...}. status is one of
      live            the subscription is made; `charged` says whether its first invoice is paid yet
      already_live    a subscription already exists: nothing more is charged
      dry             every rule holds; nothing was changed
    or a refusal that charges nothing: not_card, not_waiting, no_card, record_unreadable,
    not_proven, no_price, declined, stripe_error, cancelled."""
    from . import billing, outbound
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
        return _no("not_waiting", f"{name} is {client.get('status')}, not waiting for its first $1,000 proven. "
                                  f"Nothing was charged.")
    customer = client.get("stripe_customer_id")
    if not customer:
        return _no("no_card", f"{name} has no saved card on file. Nothing was charged.")
    if proven is None:
        try:
            proven = proven_total(db, client)
        except Exception as err:
            return _no("record_unreadable", f"{name}'s graded calls cannot be read ({err}), so what is proven "
                                            f"cannot be shown. Nothing was charged.")
    if proven["usd"] < PROVEN_TO_CHARGE_USD or proven.get("crossed_at") is None:
        return _no("not_proven",
                   f"{name} has ${proven['usd']:,.2f} proven so far. The card is charged once "
                   f"${PROVEN_TO_CHARGE_USD:,.0f} is proven on {name}'s own files, and not before. Nothing was charged.",
                   proven_usd=proven["usd"])
    proven_at = lifecycle.ts(proven["crossed_at"])
    if dry:
        return {"status": "dry", "charged": False,
                "detail": f"{name}: every rule holds (${proven['usd']:,.2f} proven, the fee reached "
                          f"{nopad(proven_at):%b %-d}). Go-live would make the ${FEE_USD:,.0f} monthly subscription "
                          f"on the saved card and charge the first month now. Nothing was changed."}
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
    payload = {"via": via, "directive_id": proven.get("directive_id"), "proven_usd": proven["usd"],
               "proven_at": proven_at.isoformat() if proven_at else "", "at": now.isoformat(),
               **charge_dates(proven_at, now)}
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
           "invoice": invoice.get("id"), "amount_paid_usd": amount, "directive_id": proven.get("directive_id"),
           "proven_usd": proven["usd"], **charge_dates(proven_at, now)}
    when = when_charged(proven_at, now)
    return {**out, "status": "live",
            "detail": (f"{name} went live with ${proven['usd']:,.2f} proven: ${amount:,.0f} charged {when}, monthly "
                       f"from today."
                       if paid else
                       f"{name} went live with ${proven['usd']:,.2f} proven: the first ${FEE_USD:,.0f} invoice is "
                       f"{invoice.get('status') or 'raised'} {when}, and Stripe collects it from the saved card; "
                       f"the webhook records the payment. Monthly from today.")}


def charge_dates(proven_at, now: datetime) -> dict:
    """The two days a go-live charge rests on, as the record keeps them: the day
    it was charged, the day the proven total first reached the fee, and the days
    between. `proven_at` is a datetime or the database's ISO text."""
    proven_at = lifecycle.ts(proven_at)
    if not proven_at:
        return {"charged_on": now.date().isoformat(), "proven_on": None, "days_after_proven": None}
    return {"charged_on": now.date().isoformat(), "proven_on": proven_at.date().isoformat(),
            "days_after_proven": (now.date() - proven_at.date()).days}


def when_charged(proven_at, now: datetime) -> str:
    """The charge's day in words: "today, Dec 9, the day the first $1,000 was
    proven", or "today, Dec 9, 2 days after the first $1,000 was proven on
    Dec 7"."""
    proven_at = lifecycle.ts(proven_at)
    days = charge_dates(proven_at, now)["days_after_proven"]
    if days is None:
        return f"today, {nopad(now):%b %-d}"
    if days <= 0:
        return f"today, {nopad(now):%b %-d}, the day the first ${PROVEN_TO_CHARGE_USD:,.0f} was proven"
    return (f"today, {nopad(now):%b %-d}, {days} day{'s' if days != 1 else ''} after the first "
            f"${PROVEN_TO_CHARGE_USD:,.0f} was proven on {nopad(proven_at):%b %-d}")


def expire(db, client: dict, *, reason: str = "declined", dry: bool = False, now: datetime | None = None) -> dict:
    """End the wait with nothing charged: the go-live charge declined every day
    for RETRY_DAYS (reason 'declined'). Any other reason is refused: there is
    no deadline. No subscription
    exists, so nothing is cancelled in Stripe and no key is needed: the row is
    marked churned and the event names why, so the billing pass sends the letter
    that says so.

    Returns {status, charged: False, detail}: declined_out, dry, not_due,
    not_waiting or not_card."""
    from . import outbound
    now = now or _now()
    name = _name(client)
    if not selfserve.is_self_serve(client):
        return _no("not_card", f"{name} is not on the card plan.")
    if client.get("stripe_subscription_id") or client.get("status") != WAITING:
        return _no("not_waiting", f"{name} is not waiting for go-live ({client.get('status')}): nothing was marked.")
    if reason != "declined":
        return _no("not_due", f"{name} waits, charged nothing, until ${PROVEN_TO_CHARGE_USD:,.0f} is proven or they "
                              f"cancel: there is no deadline.")
    why = f"the go-live charge declined each day for {RETRY_DAYS} days"
    if dry:
        return _no("dry", f"{name}: {why}; would mark it expired with nothing charged. Nothing was changed.")
    db.table("clients").update({"status": "churned"}).eq("id", client["id"]).execute()
    outbound.log_event(db, DECLINED_OUT_EVENT,
                       note=client.get("stripe_customer_id"), client_id=client["id"], payload={
                           "reason": reason, "retry_days": RETRY_DAYS,
                           "started_at": str(started_at(client) or ""), "expired_at": now.isoformat(),
                       })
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


def declined_out(db, client_id: str) -> bool:
    """Was this client ended because every daily go-live charge was declined?"""
    return _has_event(db, client_id, DECLINED_OUT_EVENT)
