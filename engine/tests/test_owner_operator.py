"""The owner-operator (the referee offer, 29 Nov 2026): a client who paid on
/start with a bank statement or typed prices, and no store.

Their platform is 'any' (lib/checkout.js; migration 20261129000001). No Amazon
or Shopify model runs for them: the run refuses, the sweep, the issue job and
the operator's first read each say so in the log rather than failing, and the
founder is told the first call is theirs to prepare through the inner loop.
The card plan's month charges (golive.py) work for them unchanged: the first
$1,000 is paid at signing, and a month after it is charged only once its calls
prove $1,000 on their own files.

Their two files (ingest.BY_HAND_KINDS) are read by the intake when they land
(lib/intake.js settleByHand) and by no parser here: ingest leaves them exactly
as they are, Read stays Read and a refusal stays the intake's own sentence.
"""

from datetime import timedelta
from pathlib import Path

import pytest
from fakedb import FakeDB
from test_golive import NOW, FakeStripe, _iso, _move, _proven, _seal_row

from hubricon_engine import billing, golive, operator, selfserve

ROOT = Path(__file__).resolve().parents[2]


def _owner(**kw):
    base = {"id": "c1", "company_name": "Cool Air Co", "contact_email": "owner@coolair.com", "contact_name": "Ollie",
            "status": "pending", "plan": "self_serve", "platform": "any", "monthly_fee_usd": 1000,
            "free_months": 0, "retainer_started_at": _iso(NOW - timedelta(days=2)), "retainer_source": "first_invoice",
            "stripe_customer_id": "cus_1", "stripe_subscription_id": None,
            "exit_trued_up_at": None, "exit_refund_usd": None}
    base.update(kw)
    return base


# -- their two files --------------------------------------------------------------------------


# -- the platform: 'any', and no model ever runs for it ----------------------------------------

def test_an_owner_operator_is_platform_any_on_every_side():
    assert selfserve.BY_HAND == "any"
    for p in ("any", "ANY", " any ", {"platform": "any"}):
        assert selfserve.by_hand(p), p
    for p in ("amazon", "shopify", "both", None, "", {"platform": "shopify"}, {}):
        assert not selfserve.by_hand(p), p
    js = (ROOT / "lib" / "checkout.js").read_text()
    assert 'export const BY_HAND_PLATFORM = "any";' in js
    assert "bank: BY_HAND_PLATFORM, prices: BY_HAND_PLATFORM" in js, "a bank statement or prices files the client as any"
    migration = (ROOT / "supabase" / "migrations" / "20261129000001_owner_operator.sql").read_text()
    assert "check (platform in ('amazon', 'shopify', 'both', 'any'))" in migration


# -- a month charged only once proven, unchanged for them ---------------------------------------

def _golive_db(clients, seals=(), moves=()):
    return FakeDB(clients=clients, record_seals=list(seals), directives=list(moves), invoices=[],
                  funnel_events=[{"client_id": "c1", "kind": "self_serve_paid", "payload": {"charged": True}}],
                  client_emails=[], data_requests=[], record_months=[])


def _stripe(monkeypatch, **kw):
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.setenv(golive.PRICE_ENV, "price_card")
    fake = FakeStripe(**kw)
    monkeypatch.setattr(billing, "_stripe", fake)
    return fake


def test_a_month_is_charged_for_an_owner_operator_once_its_calls_prove_a_thousand_on_their_files(monkeypatch):
    # Signed 40 days ago: month 2 began 10 days ago. A delivered call alone charges nothing; the same call graded at
    # $1,000 charges month 2, once.
    fake = _stripe(monkeypatch)
    made = NOW - timedelta(days=5)
    owner = _owner(retainer_started_at=_iso(NOW - timedelta(days=40)))
    db = _golive_db([owner], seals=[_seal_row()], moves=[_move(when=made)])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert fake.writes() == [] and p.notes == []
    db.rows("directives")[0].update(measured_impact_usd=1000, measured_at=_iso(NOW - timedelta(hours=1)),
                                    attribution="direct")
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert len(fake.charges()) == 1 and p.warnings == []
    assert any("so $1,000 is charged for it today" in n for n in p.notes)
    operator.Pass(db, send=True, dry=False).golive()
    assert len(fake.charges()) == 1, "charged once"
    # `hubricon golive` makes the same call
    fake2 = _stripe(monkeypatch)
    res = golive.go_live(_golive_db([owner], seals=[_seal_row()], moves=[_proven(when=made)]), owner)
    assert res["status"] == "charged" and res["charged"] is True and len(fake2.charges()) == 1


def test_an_owner_operator_inside_the_month_paid_at_signing_is_left_alone(monkeypatch):
    # The first month is paid at signing: with a delivered call and nothing proven, nothing is charged, nothing
    # is expired and Stripe is never asked.
    monkeypatch.delenv("STRIPE_SECRET_KEY", raising=False)
    monkeypatch.setattr(billing, "_stripe", lambda *a, **k: pytest.fail("no Stripe call: nothing is due"))
    started = NOW - timedelta(days=20)
    db = _golive_db([_owner(retainer_started_at=_iso(started))], seals=[_seal_row()], moves=[_move()])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert db.rows("clients")[0]["status"] == "pending"
    assert db.writes == [] and p.notes == [] and p.warnings == []
