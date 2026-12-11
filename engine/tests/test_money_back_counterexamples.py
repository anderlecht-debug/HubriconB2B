"""Counterexamples to the hidden assumptions in the money-back terms (docs/build/SPEC.md 0.6; CLAUDE.md,
"Amended by the founder, 2026-12-06"): $1,000 charged at signing; each move graded on the client's own
numbers over the 30 days after it goes out; if the moves made in the first 30 days do not prove $1,000,
the $1,000 is refunded in full, automatically, once they are graded and by day 75 at the latest; once
$1,000 is proven, $1,000 a month from that day, never before day 30; after a refund nothing more is
charged until $1,000 is proven.

Each test below was written from a counterexample run against golive.py (2026-12-11, the
"hunt every hidden assumption" pass). The clock is pinned: every date is fixed, nothing reads today.
Nothing reaches Stripe, Supabase or the network: the first month is handed in as the dict
billing.first_month returns, and the only Stripe call allowed is the refund, answered by a fake."""

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest

from hubricon_engine import billing, golive
from fakedb import FakeDB

PAID = datetime(2026, 12, 2, 5, 30, tzinfo=timezone.utc)     # 11:30 pm on Dec 1 in Texas (America/Chicago)
CHICAGO = ZoneInfo("America/Chicago")


@pytest.fixture(autouse=True)
def _no_stripe(monkeypatch):
    monkeypatch.setattr(billing, "_stripe", lambda *a, **k: pytest.fail(f"no real Stripe call: {a}"))


class Refunds:
    """The one Stripe write settle_month_one may make: the refund."""

    def __init__(self):
        self.calls = []

    def __call__(self, path, data=None, idempotency_key=None, method=None):
        assert path == "refunds", path
        self.calls.append((data, idempotency_key))
        return {"id": f"re_{len(self.calls)}", "amount": data["amount"], "status": "succeeded"}


def _iso(d):
    return d.isoformat()


def _month(paid=PAID, refunded=0.0):
    return {"payment_intent": "pi_1", "amount_usd": 1000.0, "paid_at": paid, "refunded_usd": refunded}


def _client(paid=PAID, **kw):
    base = {"id": "c1", "company_name": "Henderson Supply", "status": "pending", "plan": "self_serve",
            "platform": "shopify", "monthly_fee_usd": 1000, "retainer_started_at": _iso(paid),
            "stripe_customer_id": "cus_1", "stripe_subscription_id": None}
    base.update(kw)
    return base


def _call(cid, cents, made, graded=None, state=None):
    """One of Hubris's calls made (issued_at) on `made`; graded on `graded` with `cents` credited."""
    state = state or ("landed" if graded else "out")
    call = {"issued_at": _iso(made)}
    if graded:
        call.update(credited_cents=cents, measured={"at": _iso(graded)})
    return {"id": cid, "client_id": "c1", "state": state, "issued_at": _iso(made), "call": call}


def _directive(did, made, usd=None, graded=None, status="issued", attribution="direct"):
    row = {"id": did, "client_id": "c1", "status": status, "issued_at": _iso(made), "created_at": _iso(made)}
    if graded is not None:
        row.update(measured_impact_usd=usd, measured_at=_iso(graded), attribution=attribution)
    return row


def _db(calls=(), directives=(), paid=PAID):
    return FakeDB(clients=[_client(paid)], hubris_calls=list(calls), directives=list(directives),
                  hubris_inputs=[], hubris_orders=[], funnel_events=[])


def _settle(db, now, paid=PAID, **kw):
    stripe = Refunds()
    res = golive.settle_month_one(db, db.rows("clients")[0], month=_month(paid), now=now, stripe=stripe, **kw)
    return res, stripe


def day(n, paid=PAID):
    return paid + timedelta(days=n)


# -- 1. cents: exactly $1,000.00 proven, added in floating point ---------------------------------------------------
# Counterexample run: three landed calls of $180.26, $400.59 and $419.15 are exactly $1,000.00 in cents, but their
# floating-point sum is 999.9999999999999. Before the fix, month_one_proof said usd 1000.0 (rounded for display)
# and crossed_at None, so settle_month_one refunded a month whose own detail line read "proved $1,000.00, short of
# $1,000". Fixed in golive.py: the running total is compared in whole cents.

def test_exactly_a_thousand_in_cents_keeps_the_month_even_when_floats_add_it_to_999_point_999():
    assert 180.26 + 400.59 + 419.15 < 1000      # the trap, in plain Python
    calls = [_call("h1", 18026, day(2), day(32)), _call("h2", 40059, day(5), day(35)),
             _call("h3", 41915, day(8), day(38))]
    db = _db(calls)
    proof = golive.month_one_proof(db, db.rows("clients")[0], _month())
    assert proof["usd"] == 1000.0 and proof["crossed_at"] == day(38) and proof["directive_id"] == "h3"
    res, stripe = _settle(db, day(61))
    assert res["status"] == "kept" and stripe.calls == []


def test_proven_total_after_the_first_month_counts_in_cents_too():
    calls = [_call("h1", 18026, day(40), day(70)), _call("h2", 40059, day(41), day(71)),
             _call("h3", 41915, day(42), day(72))]
    got = golive.proven_total(_db(calls), _client())
    assert got["usd"] == 1000.0 and got["crossed_at"] == day(72)


def test_a_cent_short_is_refunded_and_the_cent_itself_keeps_the_month():
    short = _db([_call("h1", 99999, day(3), day(33))])
    res, stripe = _settle(short, day(34))
    assert res["status"] == "refunded" and res["why"] == "not_proven" and res["refunded_usd"] == 1000.0
    assert "proved $999.99" in res["detail"] and len(stripe.calls) == 1
    assert stripe.calls[0][0]["amount"] == 100000 and stripe.calls[0][1] == "money-back-pi_1"
    exact = _db([_call("h1", 100000, day(3), day(33))])
    res, stripe = _settle(exact, day(34))
    assert res["status"] == "kept" and stripe.calls == []


# -- 2. the window is 30 x 24 hours from the charge, inclusive at both ends ----------------------------------------

def test_a_move_made_on_day_29_and_graded_on_day_59_keeps_the_month():
    db = _db([_call("h1", 100000, day(29), day(59))])
    assert _settle(db, day(59))[0]["status"] == "kept"


def test_a_move_made_at_the_last_second_of_the_window_counts_and_one_second_later_does_not():
    on_time = _db([_call("h1", 100000, day(30), day(60))])
    assert golive.month_one_proof(on_time, on_time.rows("clients")[0], _month())["usd"] == 1000.0
    late = _db([_call("h1", 100000, day(30) + timedelta(seconds=1), day(60))])
    proof = golive.month_one_proof(late, late.rows("clients")[0], _month())
    assert proof["usd"] == 0.0 and proof["pending"] == 0


def test_the_window_is_hours_from_the_charge_not_the_texas_calendar_day():
    # Signed 11:30 pm on Dec 1 in Texas. A move at 11:45 pm on Dec 31, Texas time, is on the 30th Texas
    # calendar day after signing, but 30 days and 15 minutes after the charge: it does not count. A move at
    # 10 pm that same Texas evening does. Which one the terms mean is Hagen's call (see the report); this test
    # holds what the code does today so a change to it is deliberate.
    assert PAID.astimezone(CHICAGO).date().isoformat() == "2026-12-01"
    late_evening = datetime(2026, 12, 31, 23, 45, tzinfo=CHICAGO)
    evening = datetime(2026, 12, 31, 22, 0, tzinfo=CHICAGO)
    db = _db([_call("h-late", 100000, late_evening, day(61)), _call("h-ok", 50000, evening, day(61))])
    proof = golive.month_one_proof(db, db.rows("clients")[0], _month())
    assert proof["usd"] == 500.0


@pytest.mark.parametrize("paid, ends, last", [
    (datetime(2027, 1, 31, 15, tzinfo=timezone.utc), "2027-03-02", "2027-04-16"),   # signed on the 31st
    (datetime(2028, 2, 29, 15, tzinfo=timezone.utc), "2028-03-30", "2028-05-14"),   # signed on 29 February
    (datetime(2027, 3, 13, 15, tzinfo=timezone.utc), "2027-04-12", "2027-05-27"),   # over the spring clock change
])
def test_signing_on_the_31st_or_29_february_counts_days_not_months(paid, ends, last):
    m = _month(paid)
    assert golive.month_one_ends(m).date().isoformat() == ends
    assert golive.money_back_last(m).date().isoformat() == last
    assert golive.month_one_ends(m) - paid == timedelta(days=30)
    assert golive.money_back_last(m) - paid == timedelta(days=75)


# -- 3. day 75: a move still out holds the refund until then, and not one second longer ------------------------------

def test_a_move_still_out_holds_the_refund_until_the_hour_of_day_75_and_then_it_goes():
    db = _db([_call("h1", None, day(30))])
    res, stripe = _settle(db, day(75) - timedelta(seconds=1))
    assert res["status"] == "month_one" and res["pending"] == 1 and stripe.calls == []
    res, stripe = _settle(db, day(75))
    assert res["status"] == "refunded" and "1 of them never graded by day 75" in res["detail"]
    assert len(stripe.calls) == 1


# -- 4. an engine move (directive) not graded yet holds the refund like one of Hubris's calls -------------------------
# Counterexample run: a directive issued on day 10 and not yet measured on day 31, with no Hubris call. Before the
# fix, pending counted only hubris_calls, so the month was "decided" on day 30 and refunded on day 31, before that
# move was graded, against "refunded ... once they are graded". Fixed in golive.py: an issued, approved or done
# directive of the window with no measurement is pending; a draft, declined, closed or lapsed one never goes out
# to be graded, and one graded unmeasurable is done.

def test_an_ungraded_engine_move_of_the_window_holds_the_refund_until_it_is_graded():
    db = _db(directives=[_directive("d1", day(10))])
    res, stripe = _settle(db, day(31))
    assert res["status"] == "month_one" and res["pending"] == 1 and stripe.calls == []
    db.rows("directives")[0].update(measured_impact_usd=1000.0, measured_at=_iso(day(40)), attribution="direct")
    res, stripe = _settle(db, day(41))
    assert res["status"] == "kept" and stripe.calls == []


@pytest.mark.parametrize("status", ["draft", "declined", "closed", "lapsed"])
def test_a_directive_that_never_goes_out_does_not_hold_the_refund(status):
    db = _db(directives=[_directive("d1", day(10), status=status)])
    res, stripe = _settle(db, day(31))
    assert res["status"] == "refunded" and len(stripe.calls) == 1


def test_a_directive_graded_unmeasurable_is_done_and_counts_nothing():
    db = _db(directives=[_directive("d1", day(10), usd=5000.0, graded=day(40), attribution="unmeasurable")])
    res, _ = _settle(db, day(41))
    assert res["status"] == "refunded" and "proved $0.00" in res["detail"]


# -- 5. a losing move: proven is the sum of the winners (what the code does; Hagen's call, see the report) -----------

def test_a_move_that_lost_money_is_not_subtracted_from_what_was_proven():
    db = _db(calls=[_call("h1", 120000, day(3), day(33))],
             directives=[_directive("d1", day(4), usd=-300.0, graded=day(34))])
    proof = golive.month_one_proof(db, db.rows("clients")[0], _month())
    assert proof["usd"] == 1200.0
    assert _settle(db, day(35))[0]["status"] == "kept"


# -- 6. after a refund: what was proven before it still counts, and a move made after day 30 can start billing -------

def test_after_the_refund_the_same_pass_window_shortfall_plus_a_later_move_starts_monthly_billing_at_once():
    # The window's moves prove $400 (graded day 40); a move made on day 31 proves $700 (graded day 50). Day 61:
    # every window move is graded, short of $1,000, so the $1,000 is refunded. proven_total counts every
    # graded dollar since signing, so it already stands at $1,100, crossed on day 50: the next go-live pass
    # makes the $1,000 subscription and charges it. Refunded and charged within the hour. The terms as written
    # allow it; whether Hagen wants it is in the report.
    db = _db([_call("h1", 40000, day(10), day(40)), _call("h2", 70000, day(31), day(50))])
    res, _ = _settle(db, day(61))
    assert res["status"] == "refunded" and res["refunded_usd"] == 1000.0
    total = golive.proven_total(db, db.rows("clients")[0])
    assert total["usd"] == 1100.0 and total["crossed_at"] == day(50)
    after = golive.go_live(db, db.rows("clients")[0], now=day(61), month=_month(refunded=1000.0), dry=True)
    assert after["status"] == "dry" and "charge the first month now" in after["detail"]


def test_a_refunded_month_is_never_refunded_twice():
    db = _db()
    res = golive.settle_month_one(db, db.rows("clients")[0], month=_month(refunded=1000.0), now=day(80),
                                  stripe=Refunds())
    assert res["status"] == "settled"


# -- 7. never before day 30: proven early on hours saved, the next charge still waits for day 30 --------------------

def test_proven_on_day_12_the_next_charge_waits_for_the_end_of_the_paid_month():
    db = FakeDB(clients=[_client()], hubris_calls=[], directives=[], funnel_events=[],
                hubris_inputs=[{"client_id": "c1", "kind": "setup",
                                "rows": {"order_entry": {"minutes_per_order": 60, "hourly_usd": 100}}}],
                hubris_orders=[{"id": f"o{i}", "client_id": "c1", "number": i, "placed_at": _iso(day(2 + i))}
                               for i in range(10)])
    res = golive.go_live(db, db.rows("clients")[0], now=day(12), month=_month(), stripe=Refunds())
    assert res["status"] == "month_one" and res["due"] == day(30).isoformat()
