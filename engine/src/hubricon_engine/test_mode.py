"""TEST_MODE: the one switch between building and going live (docs/history/SPEC.md section 3).

The same setting lib/test_mode.js reads, read the same way: on unless TEST_MODE is exactly "off".
While it is on, nothing reaches a real person or a real card: every email goes to FOUNDER_EMAIL,
with the intended recipient named in the subject; Stripe takes a test key only and refuses a live
one; and cold email stays in dry run. Only Hagen turns it off.
"""
from __future__ import annotations

import os

_TEST_KEY_PREFIXES = ("sk_test_", "rk_test_")


def is_test_mode(env=None) -> bool:
    env = os.environ if env is None else env
    return str(env.get("TEST_MODE", "")).strip().lower() != "off"


def stripe_key(env=None) -> str | None:
    """The Stripe key this mode allows, or None. In test mode never a live key."""
    env = os.environ if env is None else env
    if not is_test_mode(env):
        return env.get("STRIPE_SECRET_KEY") or None
    for k in (env.get("STRIPE_TEST_SECRET_KEY"), env.get("STRIPE_SECRET_KEY")):
        if k and k.startswith(_TEST_KEY_PREFIXES):
            return k
    return None


def route_email(to: str, subject: str, env=None) -> tuple[str | None, str]:
    """Where an email actually goes: in test mode to FOUNDER_EMAIL, naming who it was meant for."""
    env = os.environ if env is None else env
    if not is_test_mode(env):
        return to, subject
    founder = (env.get("FOUNDER_EMAIL") or "").strip()
    return (founder or None), f"[TEST, meant for {to}] {subject}"
