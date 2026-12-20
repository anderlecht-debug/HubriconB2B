"""Stripe, for the card plan: $1,000 at signing, then a month charged only once its
result is proven (golive.py decides; this file only talks to Stripe).

Checkout saves the buyer's card and makes no subscription. charge_month charges a
proven month on it at once, off session, once and never twice (an idempotency key
per client and month). A cancel detaches every saved card. The retainer gate, the
exit true-up and the Amazon recovery invoicing that lived here left on 2026-12-20,
with the offers they served (docs/history/DECISIONS.md).
"""

from . import test_mode
import json
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timezone

STRIPE_API = "https://api.stripe.com/v1"
# Every call is made at the version the webhook's Node SDK pins (stripe@18.5 in
# package.json), so the engine and api/stripe-webhook.js read the same shapes.
# Unpinned, each call takes the account's default version, which is whatever
# it was the day the account was opened.
STRIPE_VERSION = "2025-08-27.basil"
TIMEOUT = 30


def stripe_configured() -> bool:
    # in TEST_MODE only a test key counts (test_mode.py)
    return bool(test_mode.stripe_key())


def _stripe(path: str, data: dict | None = None, idempotency_key: str | None = None,
            method: str | None = None) -> dict:
    key = test_mode.stripe_key()
    if not key:
        raise RuntimeError("No Stripe key this mode allows: in TEST_MODE only a test key (sk_test_) is used.")
    url = f"{STRIPE_API}/{path}"
    body = urllib.parse.urlencode(data, doseq=True).encode() if data is not None else None
    req = urllib.request.Request(url, data=body, method=method or ("POST" if body is not None else "GET"))
    req.add_header("Authorization", f"Bearer {key}")
    req.add_header("Content-Type", "application/x-www-form-urlencoded")
    req.add_header("Stripe-Version", STRIPE_VERSION)
    if idempotency_key:
        req.add_header("Idempotency-Key", idempotency_key)
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as res:
            return json.loads(res.read())
    except urllib.error.HTTPError as err:
        raise RuntimeError(f"Stripe {path}: HTTP {err.code} {err.read().decode(errors='replace')[:200]}")


def ensure_customer(client: dict, stripe=None) -> str:
    """The Stripe customer for this client: recorded, found by email, or created."""
    call = stripe or _stripe
    customer = client.get("stripe_customer_id")
    if customer:
        return customer
    found = call(f"customers?{urllib.parse.urlencode({'email': client['contact_email'], 'limit': 1})}")
    customer = (found.get("data") or [{}])[0].get("id")
    if not customer:
        customer = call("customers", {
            "email": client["contact_email"],
            "name": client.get("company_name") or client["contact_email"],
            "metadata[hubricon_client_id]": client["id"],
        }, idempotency_key=f"customer-{client['id']}")["id"]
    return customer


def get_subscription(subscription_id: str, stripe=None) -> dict:
    """The subscription as Stripe has it now (a card subscription made before
    12 Dec 2026: golive.go_live asks before anything else)."""
    call = stripe or _stripe
    return call(f"subscriptions/{subscription_id}")


def saved_card(customer_id: str, stripe=None) -> str | None:
    """The card saved at checkout (lib/checkout.js): the customer's default
    payment method, which the webhook sets from the session's PaymentIntent
    (or, for a card saved in setup mode before 6 Dec 2026, its SetupIntent),
    else the card on the customer. None when there is none: a deleted
    customer, or a cancel that removed it."""
    call = stripe or _stripe
    customer = call(f"customers/{customer_id}")
    if customer.get("deleted"):
        return None
    pm = (customer.get("invoice_settings") or {}).get("default_payment_method")
    if isinstance(pm, dict):
        pm = pm.get("id")
    if pm:
        return pm
    listed = call(f"customers/{customer_id}/payment_methods?{urllib.parse.urlencode({'type': 'card', 'limit': 1})}")
    return ((listed.get("data") or [{}])[0]).get("id")


# What a proven month's charge carries on its PaymentIntent (charge_month).
MONTH_CHARGE = "month"


def charge_month(client: dict, payment_method: str, k: int, amount_usd: float, stripe=None,
                 day: str | None = None) -> dict:
    """A proven month's charge (golive.settle_month): `amount_usd` for month `k` of the card plan, charged now,
    off session, on the card saved at checkout. No subscription: each month is its own PaymentIntent, made only
    once that month's calls have proven the fee, so nothing in Stripe can charge the card for a month that has
    not.

    confirm=true with off_session=true: if the bank declines, or asks for an authentication the buyer is not
    there to give, Stripe answers HTTP 402 and nothing is charged. Never twice: a succeeded PaymentIntent already
    carrying this client's id and month is returned instead (with `_existing`), and the create carries an
    idempotency key per client, month and day, so a charge asked twice in a day (the founder's command and the
    operator's pass) is one request; a decline is tried again the next day, on the next day's key."""
    call = stripe or _stripe
    customer = client["stripe_customer_id"]
    listed = call(f"payment_intents?{urllib.parse.urlencode({'customer': customer, 'limit': 100})}")
    for pi in listed.get("data") or []:
        meta = pi.get("metadata") or {}
        if (pi.get("status") == "succeeded" and meta.get("hubricon_client_id") == client["id"]
                and meta.get("hubricon_charge") == MONTH_CHARGE and str(meta.get("hubricon_month")) == str(k)):
            return {**pi, "_existing": True}
    day = day or date.today().isoformat()
    return call("payment_intents", {
        "amount": int(round(float(amount_usd) * 100)),
        "currency": "usd",
        "customer": customer,
        "payment_method": payment_method,
        "off_session": "true",
        "confirm": "true",
        "description": f"Hubricon: month {k}, proven on your own numbers",
        "metadata[hubricon_client_id]": client["id"],
        "metadata[hubricon_plan]": "self_serve",
        "metadata[hubricon_charge]": MONTH_CHARGE,
        "metadata[hubricon_month]": str(k),
    }, idempotency_key=f"hubricon-month-{client['id']}-{k}-{day}")


# What lib/checkout.js stamps on the PaymentIntent of the $1,000 charged at
# signing (payment_intent_data.metadata.hubricon_charge, since 6 Dec 2026).
FIRST_MONTH = "first_month"


def first_month(customer_id: str, stripe=None) -> dict | None:
    """The first month paid at signing (Checkout in payment mode, lib/checkout.js,
    since 6 Dec 2026): the earliest succeeded PaymentIntent on the customer that
    checkout marked hubricon_charge=first_month, as
    {payment_intent, amount_usd, paid_at, refunded_usd}. Stripe is the record:
    what it collected and what it has refunded. None for a client who saved a
    card without paying (setup mode, before 6 Dec 2026)."""
    call = stripe or _stripe
    query = urllib.parse.urlencode([("customer", customer_id), ("limit", 100), ("expand[]", "data.latest_charge")])
    listed = call(f"payment_intents?{query}")
    paid = [p for p in listed.get("data") or []
            if p.get("status") == "succeeded" and (p.get("metadata") or {}).get("hubricon_charge") == FIRST_MONTH]
    if not paid:
        return None
    p = min(paid, key=lambda x: x.get("created") or 0)
    charge = p.get("latest_charge") if isinstance(p.get("latest_charge"), dict) else {}
    when = charge.get("created") or p.get("created")
    return {"payment_intent": p["id"],
            "amount_usd": round((p.get("amount_received") or p.get("amount") or 0) / 100, 2),
            "paid_at": datetime.fromtimestamp(int(when), timezone.utc) if when else None,
            "refunded_usd": round((charge.get("amount_refunded") or 0) / 100, 2)}


def detach_cards(customer_id: str, stripe=None) -> int:
    """A cancel on the card plan: every card saved on the customer is detached,
    so nothing can ever charge it. Returns how many were removed."""
    call = stripe or _stripe
    listed = call(f"customers/{customer_id}/payment_methods?{urllib.parse.urlencode({'type': 'card', 'limit': 100})}")
    n = 0
    for pm in listed.get("data") or []:
        call(f"payment_methods/{pm['id']}/detach", {})
        n += 1
    return n


# -- what the economics read off the Stripe mirror -----------------------------------------

BILLED_STATUSES = ("open", "paid", "uncollectible")


def still_billed(inv: dict) -> float:
    """What an invoice still bills: its amount, less anything refunded on it."""
    return max(0.0, float(inv.get("amount_due") or 0) - float(inv.get("refunded_usd") or 0))
