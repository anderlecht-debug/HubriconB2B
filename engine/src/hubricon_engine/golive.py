"""Go-live and the money-back promise: the card plan's charges.

Hagen, 6 Dec 2026 ("we need to prove the money instantly for the first client
because I need the cash right now"), choosing "charge on the call, money back":
Stripe Checkout (lib/checkout.js) runs in payment mode. It charges the first
$1,000 when the client signs, saves the card for later charges, and makes no
subscription. lib/provision.js files the client as WAITING ('pending': no
monthly billing yet). This module settles that first month and starts the
monthly charge, these ways and no other:

  money back  each call is graded on the client's own files over the 30 days
              after it goes out (lib/agent.js MEASURE_AFTER_DAYS), so nothing
              can be proven inside 30 days of signing. The first month is
              decided by the calls made in the MONEY_BACK_DAYS after the charge
              (month_one_proof): unless their landed dollars reach
              PROVEN_TO_CHARGE_USD, the $1,000 is refunded in full,
              automatically, once every one of them is graded or on day
              MONEY_BACK_LAST_DAY, whichever comes first, and at once if the
              client cancels before it is proven (settle_month_one). Stripe is
              the record of what was paid and refunded (billing.first_month);
              the refund carries the payment's own idempotency key, so it is
              made once whoever asks. The client is told once
              (selfserve.money_back_blocks).
  kept        the first 30 days' calls proved $1,000: the first month stands.
  go-live     the monthly $1,000 subscription is made on the saved card
              (billing.start_card_subscription), its first invoice charged at
              once, monthly from that day. For a client whose first month was
              kept, that is the day it was proven (never before day 30, the end
              of the month already paid). For a client who never paid at
              signing (a card saved in setup mode, before 6 Dec 2026) or whose
              first month was refunded, it is the day the proven total first
              reaches the fee: nothing more is charged until then. The operator's hourly pass asks each pass;
              `hubricon golive <client>` asks the same. The go-live event
              records the charge day, the day the total crossed the fee and the
              days between. Delivering a call charges nothing.
  cancel      the client cancels before go-live (api/billing.js, `hubricon
              cancel`): marked churned, the card detached, and the first month
              settled as above on the next pass.
  declined    the bank declined the go-live charge. With
              payment_behavior=error_if_incomplete Stripe makes no
              subscription, so nothing was charged and nothing is left that
              could charge later. The client is told once
              (selfserve.declined_blocks), the card is tried again once a day,
              and still declined RETRY_DAYS after the first decline, the client
              is marked expired.

Every refusal is a named status with a sentence, and charges nothing.
"""

from __future__ import annotations

from .dates import nopad
import os
from datetime import datetime, timedelta, timezone

from . import lifecycle, selfserve

# What must be proven on the client's own files: by the calls of the first
# MONEY_BACK_DAYS to keep the first month, and before any monthly charge (docs/build/SPEC.md 7.7).
PROVEN_TO_CHARGE_USD = 1000.0
# The calls made in this many days after the first month's charge decide it.
MONEY_BACK_DAYS = 30
# The day after the charge by which the first month is decided at the latest: the last call of the
# window goes out after its day's stop window (lib/agent.js STOP_WINDOW_HOURS), is graded over the
# 30 days after it (MEASURE_AFTER_DAYS), and its files get 14 days to arrive. 30 + 1 + 30 + 14.
MONEY_BACK_LAST_DAY = 75
# A call in one of these states is graded or will never be (lib/agent.js DONE).
CALL_DONE = ("landed", "missed", "stopped")
# An engine move (directive) in one of these states went out and is graded later; a draft, declined, closed or
# lapsed one never is (supabase/migrations directives_status_check).
DIRECTIVE_OUT = ("issued", "approved", "done")
# The note on an order Hubris typed from a buyer's message (lib/defense.js TYPED_NOTE): the owner still took
# that order, so it saves no order entry and credits no hours.
TYPED_NOTE = "Typed by Hubris from a message"
# A declined go-live is tried once a day for this many days, then expired.
RETRY_DAYS = 7
WAITING = "pending"
WAITING_LABEL = "not on monthly billing yet: its first month paid at signing, or waiting for $1,000 proven"
GOLIVE_EVENT = "self_serve_golive"
DECLINED_EVENT = "self_serve_golive_declined"
DECLINED_OUT_EVENT = "self_serve_golive_declined_out"
CANCELLED_EVENT = "self_serve_cancelled_before_golive"
MONEY_BACK_EVENT = "self_serve_money_back"
KEPT_EVENT = "self_serve_month_one_kept"
FEE_USD = selfserve.MONTHLY_FEE_USD
# The $1,000 monthly price (scripts/stripe-setup.mjs), the one the pay button
# names too (lib/checkout.js CHECKOUT_ENV).
PRICE_ENV = "STRIPE_CHECKOUT_PRICE_ID"

# A subscription's status in Stripe, as the client row records it.
ROW_STATUS = {"trialing": WAITING, "active": "active", "past_due": "past_due", "unpaid": "past_due",
              "incomplete": "past_due", "canceled": "churned", "incomplete_expired": "churned"}
ENDED = ("canceled", "incomplete_expired")
# go_live's `month` when the caller has not asked Stripe about the first month yet
_ASK = object()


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


def hours_saved(db, client: dict, start: datetime | None = None, until: datetime | None = None) -> list:
    """Hours saved on order entry (docs/build/SPEC.md 7.2, 2; terms.html, "What counts toward the
    first"): each order a buyer placed on the ordering page between `start` and `until` credits the
    minutes one order takes by hand at the hourly cost the owner gave at setup (lib/defense.js
    hoursSaved), graded attributable. At the cautious end: an order Hubris typed from a message
    (TYPED_NOTE) and a standing order's runs credit nothing, and with no minutes or no hourly cost
    in the setup nothing is credited. Returns [(placed_at, usd, "order <number>")]. A read that
    fails raises, as every read here does."""
    setup = (db.table("hubris_inputs").select("kind, rows").eq("client_id", client["id"]).eq("kind", "setup")
             .execute().data) or []
    entry = ((setup[0].get("rows") or {}) if setup else {}).get("order_entry") or {}
    try:
        minutes, hourly = float(entry.get("minutes_per_order")), float(entry.get("hourly_usd"))
    except (TypeError, ValueError):
        return []
    if not (minutes > 0 and hourly > 0):
        return []
    each = minutes / 60 * hourly
    orders = (db.table("hubris_orders").select("*").eq("client_id", client["id"]).execute().data) or []
    out = []
    for o in orders:
        if o.get("standing_id") or (o.get("note") or "") == TYPED_NOTE:
            continue
        when = lifecycle.ts(o.get("placed_at"))
        if when is None or (start is not None and when < start) or (until is not None and when > until):
            continue
        out.append((when, each, f"order {o.get('number') or o.get('id')}"))
    return out


def proven_total(db, client: dict) -> dict:
    """What Hubricon has proven for this client since the card was saved: the
    credited dollars of every graded call, added in the order they were
    measured. A graded call is a directive with a measurement, any grade but
    unmeasurable (the engine's Record), or one of Hubris's calls in
    public.hubris_calls graded landed, at the dollars it credited (lib/agent.js
    grades them on the client's own files; a missed call counts nothing, as the
    owner's feed and the Forest say), and the hours saved by each order a buyer placed on the
    ordering page since then (hours_saved). Returns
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
    graded += hours_saved(db, client, start=start)
    graded.sort()
    total, crossed, did = 0.0, None, None
    for when, usd, i in graded:
        total += usd
        if crossed is None and reached(total):
            crossed, did = when, i
    return {"usd": round(total, 2), "crossed_at": crossed, "directive_id": did}


def reached(total_usd: float) -> bool:
    """Has a running total of proven dollars reached PROVEN_TO_CHARGE_USD? Compared in whole cents, the unit
    every credit is graded in: added as floats, $180.26 + $400.59 + $419.15 is 999.9999999999999, and a
    month proven at exactly $1,000.00 was refunded as "short of $1,000" (test_money_back_counterexamples.py)."""
    return round(total_usd * 100) >= round(PROVEN_TO_CHARGE_USD * 100)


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


def month_one_ends(month: dict) -> datetime:
    """The end of the month paid at signing, MONEY_BACK_DAYS after the charge: the
    calls made until then decide it, and month two is never charged before it."""
    return month["paid_at"] + timedelta(days=MONEY_BACK_DAYS)


def money_back_last(month: dict) -> datetime:
    """The day the first month is decided at the latest: MONEY_BACK_LAST_DAY after the charge."""
    return month["paid_at"] + timedelta(days=MONEY_BACK_LAST_DAY)


def month_one_open(month: dict | None) -> bool:
    """A first month paid at signing and not yet refunded."""
    return bool(month) and float(month.get("refunded_usd") or 0) < float(month.get("amount_usd") or 0)


def month_one_proof(db, client: dict, month: dict) -> dict:
    """What the calls made in the MONEY_BACK_DAYS after the first month's
    charge have proven on the client's own files, whenever they were graded:
    Hubris's calls in public.hubris_calls graded landed, at the dollars they
    credited, the engine's directives with a measurement (as proven_total
    counts them), and the hours saved by the orders buyers placed on the
    ordering page in those days (hours_saved). A call counts by the day it was made (issued_at). Returns
    {usd, crossed_at, directive_id, pending}: crossed_at and directive_id as
    proven_total's, and pending the number of the window's moves not yet graded:
    Hubris's calls in any state but CALL_DONE, and directives in DIRECTIVE_OUT
    with no measurement. A read that fails raises, so "could not
    look" is never taken for "nothing proven"."""
    start, ends = month["paid_at"], month_one_ends(month)

    def made_in_window(*stamps) -> bool:
        made = next((t for t in (lifecycle.ts(s) for s in stamps) if t is not None), None)
        return made is not None and start <= made <= ends

    graded, pending = [], 0
    rows = (db.table("directives").select("id, measured_impact_usd, attribution, measured_at, issued_at, created_at")
            .eq("client_id", client["id"]).execute().data) or []
    for r in rows:
        if not made_in_window(r.get("issued_at"), r.get("created_at")):
            continue
        when, usd = lifecycle.ts(r.get("measured_at")), r.get("measured_impact_usd")
        if r.get("attribution") == "unmeasurable":
            continue
        if when is None or usd is None:
            # out and not graded yet: it holds the refund like one of Hubris's calls ("once they are graded")
            pending += r.get("status") in DIRECTIVE_OUT
            continue
        if float(usd) > 0:
            graded.append((when, float(usd), str(r["id"])))
    calls = (db.table("hubris_calls").select("id, state, issued_at, call").eq("client_id", client["id"])
             .execute().data) or []
    for r in calls:
        call = r.get("call") or {}
        if not made_in_window(r.get("issued_at"), call.get("issued_at")):
            continue
        if r.get("state") not in CALL_DONE:
            pending += 1
            continue
        when, cents = lifecycle.ts((call.get("measured") or {}).get("at")), call.get("credited_cents")
        if r.get("state") != "landed" or when is None or cents is None:
            continue
        if int(cents) > 0:
            graded.append((when, int(cents) / 100, str(r["id"])))
    graded += hours_saved(db, client, start=start, until=ends)
    graded.sort()
    total, crossed, did = 0.0, None, None
    for when, usd, i in graded:
        total += usd
        if crossed is None and reached(total):
            crossed, did = when, i
    return {"usd": round(total, 2), "crossed_at": crossed, "directive_id": did, "pending": pending}


def settle_month_one(db, client: dict, *, proof: dict | None = None, month: dict | None = None,
                     now: datetime | None = None, dry: bool = False, cancelled: bool = False, stripe=None) -> dict:
    """The money-back promise on the first month paid at signing (terms, the
    card plan): kept once the calls of the first MONEY_BACK_DAYS have proven
    the fee on the client's own files (month_one_proof), refunded in full
    otherwise: once every one of those calls is graded, on day
    MONEY_BACK_LAST_DAY at the latest, and at once when the client has
    cancelled. Refunds only, never a charge. `proof` is month_one_proof's, when
    the caller has read it.

    Returns {status, charged: False, detail, ...}. status is one of
      kept          the first 30 days' calls proved the fee: the first month stands
      month_one     not proven yet, with calls still to make or to grade, not cancelled: it waits
      refunded      the first month refunded in full now (`refunded_usd`, `why`: not_proven or cancelled)
      settled       already refunded in full
      no_month_one  nothing was paid at signing (a card saved before 6 Dec 2026)
      dry           would refund; nothing was changed
    or not_card, stripe_error, record_unreadable."""
    from . import billing, outbound
    now = now or _now()
    name = _name(client)
    if not selfserve.is_self_serve(client):
        return _no("not_card", f"{name} is not on the card plan, so there is no first month to settle.")
    if month is None:
        customer = client.get("stripe_customer_id")
        if not customer:
            return _no("no_month_one", f"{name} has no Stripe customer, so there is no first month to settle.")
        try:
            month = billing.first_month(customer, stripe)
        except Exception as err:
            return _no("stripe_error", f"Stripe could not say whether {name} paid its first month ({err}). "
                                       f"Nothing was refunded.")
    if not month:
        return _no("no_month_one", f"{name} paid nothing at signing (a card saved before 6 Dec 2026), so there is "
                                   f"no first month to settle.")
    paid = float(month["amount_usd"])
    if not month_one_open(month):
        return _no("settled", f"{name}'s first ${paid:,.0f} is already refunded in full.")
    if proof is None:
        try:
            proof = month_one_proof(db, client, month)
        except Exception as err:
            return _no("record_unreadable", f"{name}'s graded calls cannot be read ({err}), so what is proven "
                                            f"cannot be shown. Nothing was refunded.")
    ends, last = month_one_ends(month), money_back_last(month)
    paid_on = f"{nopad(month['paid_at']):%b %-d}"
    pending = int(proof.get("pending") or 0)
    facts = {"proven_usd": proof["usd"], "paid_on": month["paid_at"].date().isoformat(),
             "due": last.isoformat(), "payment_intent": month["payment_intent"]}
    if proof["usd"] >= PROVEN_TO_CHARGE_USD and proof.get("crossed_at") is not None:
        crossed = lifecycle.ts(proof["crossed_at"])
        return {"status": "kept", "charged": False, "refunded_usd": 0.0, **facts,
                "detail": f"{name}: the calls of its first {MONEY_BACK_DAYS} days from {paid_on} proved "
                          f"${proof['usd']:,.2f}, reaching the fee {nopad(crossed):%b %-d}, so the first "
                          f"${paid:,.0f} stands."}
    decided = now >= last or (now >= ends and pending == 0)
    if not decided and not cancelled:
        if now < ends:
            wait = (f"{name} paid ${paid:,.0f} for its first month on {paid_on}, with ${proof['usd']:,.2f} proven so "
                    f"far. The calls it makes until {nopad(ends):%b %-d} decide it: unless they prove "
                    f"${PROVEN_TO_CHARGE_USD:,.0f}, the ${paid:,.0f} is refunded in full once they are graded, by "
                    f"{nopad(last):%b %-d} at the latest.")
        else:
            wait = (f"{name}'s first {MONEY_BACK_DAYS} days' calls have proven ${proof['usd']:,.2f} so far, with "
                    f"{pending} still to be graded. Unless they prove ${PROVEN_TO_CHARGE_USD:,.0f}, the "
                    f"${paid:,.0f} is refunded in full once they are, by {nopad(last):%b %-d} at the latest.")
        return _no("month_one", wait, pending=pending, **facts)
    why = "not_proven" if decided else "cancelled"
    owed = round(paid - float(month.get("refunded_usd") or 0), 2)
    ungraded = f", {pending} of them never graded by day {MONEY_BACK_LAST_DAY}" if pending else ""
    reason = (f"cancelled before ${PROVEN_TO_CHARGE_USD:,.0f} was proven" if why == "cancelled" else
              f"the calls of its first {MONEY_BACK_DAYS} days from {paid_on} proved ${proof['usd']:,.2f}{ungraded}, "
              f"short of ${PROVEN_TO_CHARGE_USD:,.0f}")
    if dry:
        return _no("dry", f"{name}: {reason}; would refund the first ${owed:,.2f} in full. Nothing was changed.",
                   **facts)
    try:
        refund = billing.refund_first_month(month, why, stripe)
    except Exception as err:
        return _no("stripe_error", f"Stripe did not confirm {name}'s money-back refund ({err}). The next pass asks "
                                   f"again with the same key, so it is refunded once at most. Nothing was refunded "
                                   f"here.", **facts)
    outbound.log_event(db, MONEY_BACK_EVENT, note=month["payment_intent"], client_id=client["id"], payload={
        **facts, "why": why, "refunded_usd": owed, "refund": (refund or {}).get("id"), "pending": pending,
        "at": now.isoformat()})
    return {"status": "refunded", "charged": False, "refunded_usd": owed, "why": why,
            "refund": (refund or {}).get("id"), **facts,
            "detail": f"{name}: {reason}, so the first ${owed:,.2f} is refunded in full to the card it came from. "
                      f"Nothing more is charged until ${PROVEN_TO_CHARGE_USD:,.0f} is proven."}


def money_back_given(db, client_id: str) -> bool:
    """Was this client's first month refunded under the money-back promise?"""
    return _has_event(db, client_id, MONEY_BACK_EVENT)


def money_back_facts(db, client_id: str) -> dict | None:
    """What the money-back refund recorded (why, refunded_usd, paid_on, ...),
    for the letter that tells the client; None when there was none or the
    record cannot be read."""
    try:
        rows = (db.table("funnel_events").select("payload").eq("client_id", client_id)
                .eq("kind", MONEY_BACK_EVENT).limit(1).execute().data) or []
    except Exception:
        return None
    return (rows[0].get("payload") or None) if rows else None


def go_live(db, client: dict, *, proven: dict | None = None, dry: bool = False, via: str = "cli",
            stripe=None, now: datetime | None = None, month=_ASK) -> dict:
    """Make the $1,000 monthly subscription on the saved card and charge its
    first invoice, if and only if every rule holds. A first month paid at
    signing is settled first (settle_month_one): refunded if the calls of its
    first 30 days did not prove the fee, waiting while they may, and if it was
    kept, the subscription is made that day, never before day 30, the end of
    the month already paid. `month` is what billing.first_month said, when the
    caller has asked already (None: nothing was paid at signing).

    Returns {status, charged, detail, ...}. status is one of
      live            the subscription is made; `charged` says whether its first invoice is paid yet
      already_live    a subscription already exists: nothing more is charged
      dry             every rule holds; nothing was changed
      month_one       the first month paid at signing waits: for its calls to prove the fee, or for day 30
      refunded        the first month refunded in full under the money-back promise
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
    asked = month is not _ASK
    if not asked and (stripe is not None or billing.stripe_configured()):
        try:
            month, asked = billing.first_month(customer, stripe), True
        except Exception as err:
            return _no("stripe_error", f"Stripe could not say whether {name} paid its first month ({err}). "
                                       f"Nothing was charged.")
    prepaid = asked and month_one_open(month)
    if prepaid:
        settled = settle_month_one(db, client, month=month, now=now, dry=dry, stripe=stripe)
        if settled["status"] != "kept":
            return settled
        ends = month_one_ends(month)
        if now < ends:
            return _no("month_one", f"{name}: its first calls proved ${settled['proven_usd']:,.2f}, so the first "
                                    f"${float(month['amount_usd']):,.0f} stands. The next ${FEE_USD:,.0f} is charged "
                                    f"on {nopad(ends):%b %-d}, the end of the month paid, then monthly.",
                       proven_usd=settled["proven_usd"], due=ends.isoformat())
    if proven["usd"] < PROVEN_TO_CHARGE_USD or proven.get("crossed_at") is None:
        return _no("not_proven",
                   f"{name} has ${proven['usd']:,.2f} proven so far. The card is charged once "
                   f"${PROVEN_TO_CHARGE_USD:,.0f} is proven on {name}'s own files, and not before. Nothing was charged.",
                   proven_usd=proven["usd"])
    proven_at = lifecycle.ts(proven["crossed_at"])
    if dry:
        unasked = "" if asked else " Stripe was not asked whether a first month was paid at signing."
        return {"status": "dry", "charged": False,
                "detail": f"{name}: every rule holds (${proven['usd']:,.2f} proven, the fee reached "
                          f"{nopad(proven_at):%b %-d}). Go-live would make the ${FEE_USD:,.0f} monthly subscription "
                          f"on the saved card and charge {'month two' if prepaid else 'the first month'} now. "
                          f"Nothing was changed.{unasked}"}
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
               "first_month_paid": bool(prepaid), **charge_dates(proven_at, now)}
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
    if prepaid:
        return {**out, "status": "live", "first_month_paid": True,
                "detail": (f"{name}'s first month stands (its first {MONEY_BACK_DAYS} days' calls proved the fee) and "
                           f"month two "
                           + (f"is charged: ${amount:,.0f} today, {nopad(now):%b %-d}" if paid else
                              f"is invoiced today ({invoice.get('status') or 'raised'}); Stripe collects it from the "
                              f"saved card and the webhook records the payment")
                           + ". Monthly from today.")}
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


def paid_at_signing(db, client_id: str) -> bool | None:
    """Did checkout take the first month when this client signed? Read from the
    note lib/provision.js writes when a card page makes or takes over the
    client (funnel_events self_serve_paid, `charged`; payment mode since 6 Dec
    2026). A note from setup mode carries no `charged`: nothing was taken.
    None when the notes cannot be read."""
    try:
        rows = (db.table("funnel_events").select("payload").eq("client_id", client_id)
                .eq("kind", "self_serve_paid").execute().data) or []
    except Exception:
        return None
    return any((r.get("payload") or {}).get("charged") is True for r in rows)


def was_charged(db, client_id: str, client: dict | None = None) -> bool | None:
    """Was this card client's card ever charged? True when checkout took the
    first month at signing (paid_at_signing; a refund later does not undo the
    charge, money_back_given says that), or when any invoice in the mirror took
    money (what Stripe collected, lib/stripe_events.js). False when the mirror
    holds their invoices and none did, or when the client row (given) never had
    a subscription and nothing was taken at signing; None when neither can be
    said, so a letter never says "not charged" on missing evidence."""
    signed = paid_at_signing(db, client_id)
    if signed:
        return True
    try:
        rows = db.table("invoices").select("amount_paid").eq("client_id", client_id).execute().data or []
    except Exception:
        return None
    if any(float(r.get("amount_paid") or 0) > 0 for r in rows):
        return True
    if rows:
        return False
    if client is not None and not client.get("stripe_subscription_id") and signed is False:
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
