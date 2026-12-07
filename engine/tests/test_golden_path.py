"""The golden path's two crossings into the engine (docs/build/SPEC.md section 1; the chain itself is
scripts/golden-path.test.mjs, in Node).

Step 1: the list engine's first lead of an invented night on Testville, written as the caller reads it
from public.call_leads, to scripts/fixtures/golden-path/list-engine-lead.json. The Node test calls it.
This test fails when the engine would now write a different lead.

Step 6: the client and Hubris's graded calls the Node story leaves (hubris-calls.json), read the way the
hourly pass reads them. Go-live charges the saved card exactly once, in test mode, on a fake Stripe, and
not a cent sooner than the call that took the proven total to $1,000.

After a change that moves either file, rerun both sides with GOLDEN_WRITE=1 (the Node test's header
says how). Nothing here reaches Supabase, Stripe or the web.
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from hubricon_engine import billing, golive, lifecycle
from hubricon_engine.leads.store import MemoryStore
from fakedb import FakeDB
import test_golive as g
import test_leads as leads

DIR = Path(__file__).resolve().parents[2] / "scripts" / "fixtures" / "golden-path"
# Monday 30 November 2026, 1 a.m. in Dallas: the night before Hagen's call at 9
NIGHT = datetime(2026, 11, 30, 7, 0, tzinfo=timezone.utc)


def _first_lead() -> dict:
    permits, sites, suppressed = leads.invented_metro()
    store, web = MemoryStore(suppressed=suppressed), leads.FakeWeb(sites)
    leads.refill(store, leads.METRO, [leads.permit_source(permits)], web.get, resolve=web.resolves, now=NIGHT, want=300,
                 log=lambda *_: None, workers=1)
    qualified = [r for r in store.rows.values() if r["qualified"]]
    # the caller offers the highest priority first (lib/caller.js pick); ties by name, so the file never wobbles
    qualified.sort(key=lambda r: (-(r.get("priority") or 0), r["business"]))
    return qualified[0]


def test_step_1_the_list_engine_writes_the_lead_the_caller_calls():
    lead = _first_lead()
    assert lead["qualified"] and lead["competitor"] and lead["competitor_fact"] and lead["why"]
    text = json.dumps(lead, indent=2, sort_keys=True, default=str) + "\n"
    path = DIR / "list-engine-lead.json"
    if os.environ.get("GOLDEN_WRITE"):
        DIR.mkdir(parents=True, exist_ok=True)
        path.write_bytes(text.encode("utf-8"))   # LF on every OS, as the Node side writes
    assert path.read_text(encoding="utf-8") == text, "the golden path's lead is stale: GOLDEN_WRITE=1 uv run pytest tests/test_golden_path.py"


def _handoff() -> dict:
    h = json.loads((DIR / "hubris-calls.json").read_text(encoding="utf-8"))
    # the fake Stripe (tests/test_golive.py FakeStripe) keeps one customer, cus_1: the card the first month was paid with
    h["client"]["stripe_customer_id"] = "cus_1"
    return h


def _first_month(h: dict) -> dict:
    """The first $1,000 as Stripe keeps it: checkout's PaymentIntent, paid on the call (lib/checkout.js)."""
    created = int(lifecycle.ts(h["paid_at"]).timestamp())
    return {"id": "pi_golden", "status": "succeeded", "amount": 100000, "amount_received": 100000, "created": created,
            "metadata": {"hubricon_charge": "first_month", "hubricon_plan": "self_serve"},
            "latest_charge": {"id": "ch_golden", "created": created, "amount_refunded": 0}}


@pytest.fixture(autouse=True)
def _test_mode_stripe(monkeypatch):
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_golden")   # a test-mode key: Stripe charges nothing real
    monkeypatch.setenv(golive.PRICE_ENV, "price_card")


def test_step_6_the_first_thirty_days_calls_prove_a_thousand_so_the_month_stands_and_month_two_is_charged_once(monkeypatch):
    h = _handoff()
    client = h["client"]
    assert client["status"] == golive.WAITING and client["plan"] == "self_serve" and client["stripe_subscription_id"] is None
    db = FakeDB(clients=[dict(client)], hubris_calls=h["hubris_calls"], directives=[], funnel_events=[], invoices=[],
                client_emails=[], data_requests=[], record_months=[], record_seals=[])
    total = golive.proven_total(db, client)
    assert total["usd"] >= golive.PROVEN_TO_CHARGE_USD, total
    crossing = next(r for r in h["hubris_calls"] if r["id"] == total["directive_id"])
    assert crossing["state"] == "landed"
    assert total["crossed_at"] == lifecycle.ts(crossing["call"]["measured"]["at"])

    graded = lifecycle.ts(h["graded_at"])
    paid = lifecycle.ts(h["paid_at"])
    assert graded - paid > timedelta(days=golive.MONEY_BACK_DAYS), "graded after the first 30 days, as every call is"
    fake = g._stripe(monkeypatch, paid=_first_month(h))
    proof = golive.month_one_proof(db, client, billing.first_month("cus_1"))
    assert proof["usd"] >= golive.PROVEN_TO_CHARGE_USD and proof["crossed_at"] == total["crossed_at"], proof
    res = golive.go_live(db, client, now=graded)
    assert res["status"] == "live" and res["charged"] is True and res["first_month_paid"] is True, res
    assert len(fake.made()) == 1, "one subscription, month two charged at once"
    assert not any(path == "refunds" for _, path, *_ in fake.writes()), "the first month stands"
    again = golive.go_live(db, db.rows("clients")[0], now=graded)
    assert again["status"] == "already_live" and len(fake.made()) == 1, "charged once"


def test_step_6_before_the_call_that_crosses_it_is_graded_nothing_is_charged_or_refunded(monkeypatch):
    h = _handoff()
    client = h["client"]
    crossing = golive.proven_total(FakeDB(hubris_calls=h["hubris_calls"]), client)["directive_id"]
    # the crossing call still out, waiting for the files that grade it: it holds the money back
    before = [r if r["id"] != crossing else {**r, "state": "out", "call": {**r["call"], "measured": None,
                                                                           "credited_cents": None}}
              for r in h["hubris_calls"]]
    db = FakeDB(clients=[dict(client)], hubris_calls=before, funnel_events=[], invoices=[])
    fake = g._stripe(monkeypatch, paid=_first_month(h))
    res = golive.go_live(db, client, now=lifecycle.ts(h["graded_at"]))
    assert res["status"] == "month_one" and res["charged"] is False and res["pending"] >= 1, res
    assert fake.writes() == []
