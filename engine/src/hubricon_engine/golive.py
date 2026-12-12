"""The card plan's charges after the first $1,000: a month is charged only once it is proven.

Hagen, 12 Dec 2026, choosing "Yes, one offer everywhere" (replacing the money
back of 6 Dec): "The only risk reversal we have is after their first $1,000
charge, which is their initiation. They will never be charged again until that
$1,000 is proven every single month." Stripe Checkout (lib/checkout.js) runs in
payment mode: it charges the first $1,000 when the client signs, saves the card
for later charges, and makes no subscription. lib/provision.js files the client
as WAITING ('pending': on the card plan, no subscription). This module charges
what is owed after that, these ways and no other:

  month 1     paid at signing (billing.first_month is Stripe's record of it),
              and kept: there is no refund.
  month k     each month runs MONTH_DAYS from the charge at signing
              (month_window). The calls made in it, each graded on the
              client's own files over the 30 days after it goes out
              (lib/agent.js MEASURE_AFTER_DAYS), decide it (month_proof). The
              day their landed dollars reach PROVEN_TO_CHARGE_USD, the saved
              card is charged FEE_USD for that month, off session, once
              (settle_month, billing.charge_month: an idempotency key per
              client, month and day, and a succeeded charge for the month found
              in Stripe is never made twice). A month not proven once every one
              of its calls is graded, or by MONTH_DECIDED_DAY after it began at
              the latest, is free, for good. The operator's hourly pass asks
              each pass (go_live); `hubricon golive <client>` asks the same.
              Delivering a call charges nothing.
  setup mode  a card saved without paying (2 to 6 Dec 2026) has month 1
              charged the same way, once proven (first_billed_month).
  cancel      the client cancels (api/billing.js, `hubricon cancel`): marked
              churned and the card detached. No month is charged after it, one
              not yet decided included, and nothing is refunded.
  declined    the bank declined a month's charge: nothing was charged. The
              client is told once (selfserve.declined_blocks), the card is
              tried again once a day, and still declined RETRY_DAYS after the
              first decline, the plan ends (expire) with nothing more charged.

Every refusal is a named status with a sentence, and charges nothing.
"""

from __future__ import annotations

from .dates import nopad
import os
from datetime import datetime, timedelta, timezone

from . import lifecycle, selfserve

# What the calls made in a month must prove on the client's own files for that month to be charged
# (docs/build/SPEC.md 0.11).
PROVEN_TO_CHARGE_USD = 1000.0
# A month's days, counted from the charge at signing: the calls made in a month decide it.
MONTH_DAYS = 30
# The day after a month began by which it is decided at the latest: the month's last call goes out
# after its day's stop window (lib/agent.js STOP_WINDOW_HOURS), is graded over the 30 days after it
# (MEASURE_AFTER_DAYS), and its files get 14 days to arrive. 30 + 1 + 30 + 14.
MONTH_DECIDED_DAY = 75
# A call in one of these states is graded or will never be (lib/agent.js DONE).
CALL_DONE = ("landed", "missed", "stopped")
# An engine move (directive) in one of these states went out and is graded later; a draft, declined, closed or
# lapsed one never is (supabase/migrations directives_status_check).
DIRECTIVE_OUT = ("issued", "approved", "done")
# The note on an order Hubris typed from a buyer's message (lib/defense.js TYPED_NOTE): the owner still took
# that order, so it saves no order entry and credits no hours.
TYPED_NOTE = "Typed by Hubris from a message"
# A declined month's charge is tried once a day for this many days, then the plan ends.
RETRY_DAYS = 7
WAITING = "pending"
WAITING_LABEL = "on the card plan: its first month paid at signing, each month after charged only once $1,000 is proven in it"
GOLIVE_EVENT = "self_serve_golive"
DECLINED_EVENT = "self_serve_golive_declined"
DECLINED_OUT_EVENT = "self_serve_golive_declined_out"
CANCELLED_EVENT = "self_serve_cancelled_before_golive"
MONTH_CHARGED_EVENT = "self_serve_month_charged"
MONTH_FREE_EVENT = "self_serve_month_free"
FEE_USD = selfserve.MONTHLY_FEE_USD
# The $1,000 price (scripts/stripe-setup.mjs) the pay button names (lib/checkout.js CHECKOUT_ENV). A proven
# month's charge names its amount itself (billing.charge_month), so nothing here reads it any more.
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
    month proven at exactly $1,000.00 was decided as "short of $1,000" (test_month_charge_counterexamples.py)."""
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
    """When each month's charge was declined, oldest first."""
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


def month_window(paid_at: datetime, k: int) -> dict:
    """Month `k` of the card plan, counted from the charge at signing (k = 1 is the month the first $1,000
    pays for): {k, start, end, last}. It runs MONTH_DAYS from `start`; the calls made in it decide it; and it is
    decided by `last`, MONTH_DECIDED_DAY after `start`, at the latest. Days, not calendar months: a client who
    signs on the 31st has 30-day months like everyone else."""
    start = paid_at + timedelta(days=MONTH_DAYS * (k - 1))
    return {"k": k, "start": start, "end": start + timedelta(days=MONTH_DAYS),
            "last": start + timedelta(days=MONTH_DECIDED_DAY)}


def first_billed_month(db, client_id: str) -> int | None:
    """The first month a proven month's charge can fall on: 2 when checkout took the first $1,000 at signing (it
    pays for month 1, and is kept), 1 for a card saved without paying (setup mode, 2 to 6 Dec 2026). None when
    the notes cannot be read, so a month is never charged on missing evidence."""
    signed = paid_at_signing(db, client_id)
    if signed is None:
        return None
    return 2 if signed else 1


def month_proof(db, client: dict, window: dict) -> dict:
    """What the calls made in one month (window, from month_window) have proven on the client's own files,
    whenever they were graded: Hubris's calls in public.hubris_calls graded landed, at the dollars they
    credited, the engine's directives with a measurement (as proven_total counts them), and the hours saved by
    the orders buyers placed on the ordering page in that month (hours_saved). A call counts toward the month
    it was made in (issued_at), and only that month. Returns {usd, crossed_at, directive_id, pending}:
    crossed_at is when the month's running total first reached PROVEN_TO_CHARGE_USD and directive_id the call
    that took it there (both None until it does), and pending the number of the month's moves not yet graded:
    Hubris's calls in any state but CALL_DONE, and directives in DIRECTIVE_OUT with no measurement. A read that
    fails raises, so "could not look" is never taken for "nothing proven"."""
    start, ends = window["start"], window["end"]

    def made_in_month(*stamps) -> bool:
        made = next((t for t in (lifecycle.ts(s) for s in stamps) if t is not None), None)
        return made is not None and start <= made < ends

    graded, pending = [], 0
    rows = (db.table("directives").select("id, measured_impact_usd, attribution, measured_at, issued_at, created_at, "
                                          "status").eq("client_id", client["id"]).execute().data) or []
    for r in rows:
        if not made_in_month(r.get("issued_at"), r.get("created_at")):
            continue
        when, usd = lifecycle.ts(r.get("measured_at")), r.get("measured_impact_usd")
        if r.get("attribution") == "unmeasurable":
            continue
        if when is None or usd is None:
            # out and not graded yet: it holds the month open like one of Hubris's calls ("once they are graded")
            pending += r.get("status") in DIRECTIVE_OUT
            continue
        if float(usd) > 0:
            graded.append((when, float(usd), str(r["id"])))
    calls = (db.table("hubris_calls").select("id, state, issued_at, call").eq("client_id", client["id"])
             .execute().data) or []
    for r in calls:
        call = r.get("call") or {}
        if not made_in_month(r.get("issued_at"), call.get("issued_at")):
            continue
        if r.get("state") not in CALL_DONE:
            pending += 1
            continue
        when, cents = lifecycle.ts((call.get("measured") or {}).get("at")), call.get("credited_cents")
        if r.get("state") != "landed" or when is None or cents is None:
            continue
        if int(cents) > 0:
            graded.append((when, int(cents) / 100, str(r["id"])))
    graded += [h for h in hours_saved(db, client, start=start, until=ends) if h[0] < ends]
    graded.sort()
    total, crossed, did = 0.0, None, None
    for when, usd, i in graded:
        total += usd
        if crossed is None and reached(total):
            crossed, did = when, i
    return {"usd": round(total, 2), "crossed_at": crossed, "directive_id": did, "pending": pending}


def settled_months(db, client_id: str) -> dict[int, dict]:
    """Every month already decided for this client, as {k: the event's payload, with `outcome` "charged" or
    "free"}. A read that fails raises, so a month is never charged twice on a failed read."""
    rows = (db.table("funnel_events").select("kind, payload").eq("client_id", client_id)
            .in_("kind", [MONTH_CHARGED_EVENT, MONTH_FREE_EVENT]).execute().data) or []
    out: dict[int, dict] = {}
    for r in rows:
        p = r.get("payload") or {}
        try:
            k = int(p.get("month"))
        except (TypeError, ValueError):
            continue
        if r.get("kind") == MONTH_CHARGED_EVENT or k not in out:
            out[k] = {**p, "outcome": "charged" if r.get("kind") == MONTH_CHARGED_EVENT else "free"}
    return out


def _on(t: datetime) -> str:
    return f"{nopad(t):%b %-d}"


def settle_month(db, client: dict, window: dict, *, proof: dict | None = None, now: datetime | None = None,
                 dry: bool = False, stripe=None, via: str = "cli") -> dict:
    """Decide one month after the first (terms, the card plan): once the calls made in it have proven
    PROVEN_TO_CHARGE_USD on the client's own files (month_proof), the saved card is charged FEE_USD for that
    month, that day; a month not proven once every one of its calls is graded, or by its `last` day at the
    latest, is free. Never a refund.

    Returns {status, charged, detail, ...}. status is one of
      charged      the month's FEE_USD is charged now (`payment_intent`, `amount_usd`)
      free         the month is decided and not charged, ever
      open         not proven yet, with calls still to make or to grade: it waits
      dry          would charge or would mark free; nothing was changed
    or a refusal that charges nothing: no_card, declined, stripe_error, record_unreadable."""
    from . import billing, outbound
    now = now or _now()
    name, k = _name(client), window["k"]
    if proof is None:
        try:
            proof = month_proof(db, client, window)
        except Exception as err:
            return _no("record_unreadable", f"{name}'s graded calls cannot be read ({err}), so what month {k} has "
                                            f"proven cannot be shown. Nothing was charged.", month=k)
    pending = int(proof.get("pending") or 0)
    span = f"month {k} ({_on(window['start'])} to {_on(window['end'])})"
    facts = {"month": k, "start": window["start"].isoformat(), "end": window["end"].isoformat(),
             "last": window["last"].isoformat(), "proven_usd": proof["usd"], "pending": pending}
    if reached(proof["usd"]) and proof.get("crossed_at") is not None:
        crossed = lifecycle.ts(proof["crossed_at"])
        if dry:
            return _no("dry", f"{name}: the calls of {span} proved ${proof['usd']:,.2f}, reaching the fee "
                              f"{_on(crossed)}; would charge ${FEE_USD:,.0f} for it on the saved card now. Nothing "
                              f"was changed.", **facts)
        customer = client.get("stripe_customer_id")
        try:
            card = billing.saved_card(customer, stripe) if customer else None
        except Exception as err:
            return _no("stripe_error", f"Stripe could not say which card {name} saved ({err}). Nothing was "
                                       f"charged.", **facts)
        if not card:
            return _no("no_card", f"{name}: {span} proved ${proof['usd']:,.2f}, but there is no saved card "
                                  f"(removed at a cancel, or never saved). Nothing was charged.", **facts)
        payload = {**facts, "via": via, "directive_id": proof.get("directive_id"),
                   "proven_at": crossed.isoformat() if crossed else "", "at": now.isoformat(),
                   **charge_dates(crossed, now)}
        try:
            paid = billing.charge_month(client, card, k, FEE_USD, stripe, day=now.date().isoformat())
        except Exception as err:
            if _declined(err):
                outbound.log_event(db, DECLINED_EVENT, note=customer, client_id=client["id"],
                                   payload={**payload, "detail": str(err)[:300]})
                until = retry_until(db, client["id"], now)
                return _no("declined",
                           f"{name}: the bank declined the ${FEE_USD:,.0f} for {span}. Nothing was charged. The card "
                           f"is tried again once a day until {_on(until)}; still declined then, the plan ends with "
                           f"nothing more charged. They are told once.", retry_until=until.isoformat(), **facts)
            return _no("stripe_error",
                       f"Stripe did not confirm the charge for {span} ({err}). Look in Stripe before running this "
                       f"again; a rerun today is the same request, so it charges once at most. Nothing was "
                       f"charged here.", **facts)
        amount = round((paid.get("amount_received") or paid.get("amount") or 0) / 100, 2)
        outbound.log_event(db, MONTH_CHARGED_EVENT, note=f"month {k}", client_id=client["id"], payload={
            **payload, "payment_intent": paid.get("id"), "amount_usd": amount, "existing": bool(paid.get("_existing"))})
        return {"status": "charged", "charged": not paid.get("_existing"), "payment_intent": paid.get("id"),
                "amount_usd": amount, **facts, **charge_dates(crossed, now),
                "detail": (f"{name}: the calls of {span} proved ${proof['usd']:,.2f}, so ${amount:,.0f} is charged "
                           f"for it {when_charged(crossed, now)}."
                           if not paid.get("_existing") else
                           f"{name}: {span} was already charged in Stripe ({paid.get('id')}); the record now says "
                           f"so. Nothing more was charged.")}
    decided = now >= window["last"] or (now >= window["end"] and pending == 0)
    if not decided:
        if now < window["end"]:
            wait = (f"{name}: {span} has ${proof['usd']:,.2f} proven so far. It is charged ${FEE_USD:,.0f} once its "
                    f"calls prove ${PROVEN_TO_CHARGE_USD:,.0f}; not proven by {_on(window['last'])}, it is free.")
        else:
            wait = (f"{name}: {span}'s calls have proven ${proof['usd']:,.2f} so far, with {pending} still to be "
                    f"graded. It is charged once they prove ${PROVEN_TO_CHARGE_USD:,.0f}; not proven by "
                    f"{_on(window['last'])}, it is free.")
        return _no("open", wait, **facts)
    ungraded = f", {pending} of them never graded by {_on(window['last'])}" if pending else ""
    reason = f"the calls of {span} proved ${proof['usd']:,.2f}{ungraded}, short of ${PROVEN_TO_CHARGE_USD:,.0f}"
    if dry:
        return _no("dry", f"{name}: {reason}; would mark it free. Nothing was changed.", **facts)
    outbound.log_event(db, MONTH_FREE_EVENT, note=f"month {k}", client_id=client["id"],
                       payload={**facts, "via": via, "at": now.isoformat()})
    return _no("free", f"{name}: {reason}, so it is free: nothing is charged for it, ever.", **facts)


def go_live(db, client: dict, *, dry: bool = False, via: str = "cli", stripe=None,
            now: datetime | None = None) -> dict:
    """Charge what the card plan owes today, and nothing else (terms, the card plan): every month after the
    first whose calls have proven the fee is charged FEE_USD once (settle_month), oldest first; a month not
    proven by its last day is marked free; a month still open waits. The first month was paid at signing and is
    kept. A client from before 6 Dec 2026 who paid nothing at signing has month 1 charged the same way, once
    proven. Nothing is charged to a client who is not waiting (cancelled, expired) or not on the card plan.

    Returns {status, charged, detail, months: [settle_month's results]}. status is the newest month's that
    decided anything: charged, free, open (nothing due today), dry, already_live (a subscription from before
    12 Dec 2026 exists: Stripe bills it, nothing is made here), or a refusal that charges nothing: not_card,
    not_waiting, no_card, declined, stripe_error, record_unreadable."""
    from . import billing
    now = now or _now()
    name = _name(client)
    if not selfserve.is_self_serve(client):
        return _no("not_card", f"{name} is not on the card plan, so there is nothing to charge. Nothing was charged.")
    sub_id = client.get("stripe_subscription_id")
    if sub_id:
        # A monthly subscription made before 12 Dec 2026: Stripe says where it stands, nothing is made here.
        try:
            sub = billing.get_subscription(sub_id, stripe)
        except Exception as err:
            return _no("stripe_error", f"Stripe could not say where {sub_id} stands ({err}). Nothing was charged.")
        status = sub.get("status")
        _sync_row(db, client, status)
        if status in ENDED:
            return _no("cancelled", f"{name}'s subscription {sub_id} is {status}. Nothing was charged.")
        return {"status": "already_live", "charged": False, "months": [],
                "detail": f"{name} has its subscription {sub_id} ({status}) from before 12 Dec 2026, which Stripe "
                          f"bills. Nothing more was charged."}
    if client.get("status") != WAITING:
        return _no("not_waiting", f"{name} is {client.get('status')}, not on the card plan's monthly charge. "
                                  f"Nothing was charged.", months=[])
    start = started_at(client)
    if start is None:
        return _no("record_unreadable", f"{name} has no signing date on file, so its months cannot be counted. "
                                        f"Nothing was charged.", months=[])
    first = first_billed_month(db, client["id"])
    try:
        done = settled_months(db, client["id"]) if first is not None else None
    except Exception as err:
        done = None
        first = None
        why = str(err)
    else:
        why = "the note of what checkout took cannot be read"
    if first is None or done is None:
        return _no("record_unreadable", f"{name}'s billing record cannot be read ({why}), so no month is charged "
                                        f"blind. Nothing was charged.", months=[])
    results, k = [], first
    while True:
        w = month_window(start, k)
        if w["start"] > now:
            break
        if k not in done:
            res = settle_month(db, client, w, now=now, dry=dry, stripe=stripe, via=via)
            results.append(res)
            if res["status"] in ("declined", "stripe_error", "no_card", "record_unreadable"):
                break
        k += 1
    if not results:
        nxt = month_window(start, max(first, k))
        return {"status": "open", "charged": False, "months": [],
                "detail": f"{name}: nothing is due. The first ${FEE_USD:,.0f} covers its first month; month "
                          f"{nxt['k']} begins {_on(nxt['start'])} and is charged only once its calls prove "
                          f"${PROVEN_TO_CHARGE_USD:,.0f}."}
    charged = [r for r in results if r["status"] == "charged"]
    worst = next((r for r in results if r["status"] in ("declined", "stripe_error", "no_card", "record_unreadable")), None)
    lead = worst or (charged[-1] if charged else None) or next(
        (r for r in reversed(results) if r["status"] in ("free", "dry")), results[-1])
    return {**{k2: v for k2, v in lead.items() if k2 not in ("detail",)}, "status": lead["status"],
            "charged": any(r.get("charged") for r in results), "months": results,
            "detail": " ".join(r["detail"] for r in results if r["status"] != "open") or lead["detail"]}


def charge_dates(proven_at, now: datetime) -> dict:
    """The two days a month's charge rests on, as the record keeps them: the day
    it was charged, the day the month's proven total first reached the fee, and
    the days between. `proven_at` is a datetime or the database's ISO text."""
    proven_at = lifecycle.ts(proven_at)
    if not proven_at:
        return {"charged_on": now.date().isoformat(), "proven_on": None, "days_after_proven": None}
    return {"charged_on": now.date().isoformat(), "proven_on": proven_at.date().isoformat(),
            "days_after_proven": (now.date() - proven_at.date()).days}


def when_charged(proven_at, now: datetime) -> str:
    """The charge's day in words: "today, Dec 9, the day its $1,000 was
    proven", or "today, Dec 9, 2 days after its $1,000 was proven on Dec 7"."""
    proven_at = lifecycle.ts(proven_at)
    days = charge_dates(proven_at, now)["days_after_proven"]
    if days is None:
        return f"today, {nopad(now):%b %-d}"
    if days <= 0:
        return f"today, {nopad(now):%b %-d}, the day its ${PROVEN_TO_CHARGE_USD:,.0f} was proven"
    return (f"today, {nopad(now):%b %-d}, {days} day{'s' if days != 1 else ''} after its "
            f"${PROVEN_TO_CHARGE_USD:,.0f} was proven on {nopad(proven_at):%b %-d}")


def expire(db, client: dict, *, reason: str = "declined", dry: bool = False, now: datetime | None = None) -> dict:
    """End the plan with nothing more charged: a month's charge declined every
    day for RETRY_DAYS (reason 'declined'; terms, "If it still fails, the plan
    ends"). Any other reason is refused: a month not proven is free, and there
    is no deadline. No subscription exists, so nothing is cancelled in Stripe
    and no key is needed: the row is marked churned and the event names why, so
    the billing pass sends the letter that says so.

    Returns {status, charged: False, detail}: declined_out, dry, not_due,
    not_waiting or not_card."""
    from . import outbound
    now = now or _now()
    name = _name(client)
    if not selfserve.is_self_serve(client):
        return _no("not_card", f"{name} is not on the card plan.")
    if client.get("stripe_subscription_id") or client.get("status") != WAITING:
        return _no("not_waiting", f"{name} is not on the card plan's monthly charge ({client.get('status')}): "
                                  f"nothing was marked.")
    if reason != "declined":
        return _no("not_due", f"{name} is charged only for a month that proves ${PROVEN_TO_CHARGE_USD:,.0f}, and a "
                              f"month that doesn't is free: there is no deadline.")
    why = f"a month's charge declined each day for {RETRY_DAYS} days"
    if dry:
        return _no("dry", f"{name}: {why}; would mark it expired with nothing charged. Nothing was changed.")
    db.table("clients").update({"status": "churned"}).eq("id", client["id"]).execute()
    outbound.log_event(db, DECLINED_OUT_EVENT,
                       note=client.get("stripe_customer_id"), client_id=client["id"], payload={
                           "reason": reason, "retry_days": RETRY_DAYS,
                           "started_at": str(started_at(client) or ""), "expired_at": now.isoformat(),
                       })
    return _no("declined_out", f"{name}: a month's charge was declined each day for {RETRY_DAYS} days, so the plan "
                               f"ends, marked expired, with nothing more charged; the exit letter says so.")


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
    first month at signing (paid_at_signing), when a proven month was charged
    (MONTH_CHARGED_EVENT), or when any invoice in the mirror took
    money (what Stripe collected, lib/stripe_events.js). False when the mirror
    holds their invoices and none did, or when the client row (given) never had
    a subscription and nothing was taken at signing; None when neither can be
    said, so a letter never says "not charged" on missing evidence."""
    signed = paid_at_signing(db, client_id)
    if signed or _has_event(db, client_id, MONTH_CHARGED_EVENT):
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
    """Was this client ended because every daily try of a month's charge was declined?"""
    return _has_event(db, client_id, DECLINED_OUT_EVENT)
