"""An owner who paid on /start with an invoice export, a bank statement or typed
prices, and no store: their platform is 'any' (lib/checkout.js; migration
20261129000001). The card plan's month charges (golive.py) work for them: the
first $1,000 is paid at signing, and a month after it is charged only once its
calls prove $1,000 on their own numbers.
"""

from datetime import timedelta
from pathlib import Path

import pytest
from fakedb import FakeDB
from test_golive import NOW, FakeStripe, _iso, _move, _proven, _seal_row

from hubricon_engine import billing, golive, operator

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
