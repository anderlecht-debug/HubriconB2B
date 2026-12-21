"""Stripe, as the engine reads it. Checkout (lib/checkout.js) makes the
subscription and Stripe charges every month itself, so nothing here charges a
card: the engine only reads what Stripe billed (the economics).
"""

from . import test_mode


def stripe_configured() -> bool:
    # in TEST_MODE only a test key counts (test_mode.py)
    return bool(test_mode.stripe_key())


# -- what the economics read off the Stripe mirror -----------------------------------------

BILLED_STATUSES = ("open", "paid", "uncollectible")


def still_billed(inv: dict) -> float:
    """What an invoice still bills: its amount, less anything refunded on it."""
    return max(0.0, float(inv.get("amount_due") or 0) - float(inv.get("refunded_usd") or 0))
