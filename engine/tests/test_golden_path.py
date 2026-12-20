"""The golden path's two crossings into the engine (docs/history/SPEC.md section 1; the chain itself is
scripts/golden-path.test.mjs, in Node).

Step 1: the list engine's first lead of an invented night on Testville, written as the caller reads it
from public.call_leads, to scripts/fixtures/golden-path/list-engine-lead.json. The Node test calls it.
This test fails when the engine would now write a different lead.

Step 6: the client and what its kept lists brought, sealed as graded calls, that the Node story leaves
(hubris-calls.json), read the way the hourly pass reads them. The story's calls are sealed the day the client
pays, so they fall in the first month,
which the $1,000 at signing pays for: they prove $1,000 and nothing more is charged. The same calls made in
month 2 charge the saved card exactly once for it, in test mode, on a fake Stripe, and not a cent sooner than
the call that took that month's proven total to $1,000.

After a change that moves either file, rerun both sides with GOLDEN_WRITE=1 (the Node test's header
says how). Nothing here reaches Supabase, Stripe or the web.
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from hubricon_engine import golive, lifecycle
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


def _db(h: dict, calls: list | None = None) -> FakeDB:
    """The client as provision left it: the first $1,000 paid at signing (lib/provision.js writes the note)."""
    paid = {"client_id": h["client"]["id"], "kind": "self_serve_paid", "payload": {"charged": True}}
    return FakeDB(clients=[dict(h["client"])], hubris_calls=calls if calls is not None else h["hubris_calls"],
                  directives=[], funnel_events=[paid], invoices=[], client_emails=[], data_requests=[],
                  record_months=[], record_seals=[])


def _a_month_later(calls: list) -> list:
    """The same calls, each made and graded 30 days later: in month 2."""
    def later(t):
        return (lifecycle.ts(t) + timedelta(days=golive.MONTH_DAYS)).isoformat() if t else t
    out = []
    for r in calls:
        call = dict(r["call"])
        if call.get("measured"):
            call["measured"] = {**call["measured"], "at": later(call["measured"]["at"])}
        out.append({**r, "issued_at": later(r.get("issued_at")), "call": call})
    return out


@pytest.fixture(autouse=True)
def _test_mode_stripe(monkeypatch):
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_golden")   # a test-mode key: Stripe charges nothing real
    monkeypatch.setenv(golive.PRICE_ENV, "price_card")


def test_step_6_the_first_months_calls_prove_a_thousand_and_nothing_more_is_charged_for_it(monkeypatch):
    h = _handoff()
    client = h["client"]
    assert client["status"] == golive.WAITING and client["plan"] == "self_serve" and client["stripe_subscription_id"] is None
    db = _db(h)
    paid, graded = lifecycle.ts(h["paid_at"]), lifecycle.ts(h["graded_at"])
    assert graded - paid > timedelta(days=golive.MONTH_DAYS), "graded after the first 30 days, as every call is"
    one = golive.month_proof(db, client, golive.month_window(paid, 1))
    assert one["usd"] >= golive.PROVEN_TO_CHARGE_USD, one
    crossing = next(r for r in h["hubris_calls"] if r["id"] == one["directive_id"])
    assert crossing["state"] == "landed" and one["crossed_at"] == lifecycle.ts(crossing["call"]["measured"]["at"])
    fake = g._stripe(monkeypatch)
    res = golive.go_live(db, client, now=graded)
    assert res["charged"] is False and fake.writes() == [], "the first month was paid at signing, and is kept"
    assert [m["month"] for m in res["months"]] == [2] and res["months"][0]["status"] == "open"


def test_step_6_the_same_calls_made_in_month_two_charge_it_exactly_once(monkeypatch):
    h = _handoff()
    client = h["client"]
    db = _db(h, _a_month_later(h["hubris_calls"]))
    graded = lifecycle.ts(h["graded_at"]) + timedelta(days=golive.MONTH_DAYS)
    fake = g._stripe(monkeypatch)
    res = golive.go_live(db, client, now=graded)
    [two] = [m for m in res["months"] if m["month"] == 2]
    assert two["status"] == "charged" and res["charged"] is True, res
    assert len(fake.charges()) == 1 and fake.charges()[0][2]["metadata[hubricon_month]"] == "2"
    again = golive.go_live(db, db.rows("clients")[0], now=graded)
    assert again["charged"] is False and len(fake.charges()) == 1, "charged once"


def test_step_6_before_the_call_that_crosses_it_is_graded_nothing_is_charged(monkeypatch):
    h = _handoff()
    client = h["client"]
    later = _a_month_later(h["hubris_calls"])
    paid = lifecycle.ts(h["paid_at"])
    crossing = golive.month_proof(_db(h, later), client, golive.month_window(paid, 2))["directive_id"]
    # the crossing call still out, waiting for the files that grade it: month 2 stays open
    before = [r if r["id"] != crossing else {**r, "state": "out", "call": {**r["call"], "measured": None,
                                                                           "credited_cents": None}}
              for r in later]
    fake = g._stripe(monkeypatch)
    res = golive.go_live(_db(h, before), client, now=lifecycle.ts(h["graded_at"]) + timedelta(days=golive.MONTH_DAYS))
    [two] = [m for m in res["months"] if m["month"] == 2]
    assert two["status"] == "open" and two["pending"] >= 1 and res["charged"] is False, res
    assert fake.writes() == []
