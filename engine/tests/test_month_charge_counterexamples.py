"""Counterexamples to the hidden assumptions in the card plan's month charges (docs/history/SPEC.md 0.11;
CLAUDE.md, "Amended by the founder, 2026-12-12"): the first $1,000 is charged at signing and kept; each month
after it runs 30 days; each move is graded on the client's own numbers over the 30 days after it goes out; a
month whose moves prove $1,000 is charged $1,000 that day, once; a month that doesn't, once its moves are graded
and by day 75 after it began at the latest, is not charged, ever.

Ported from the money-back counterexamples of 2026-12-11 (the "hunt every hidden assumption" pass), each to the
rule that replaced the refund. The clock is pinned: every date is fixed, nothing reads today. Nothing reaches
Stripe, Supabase or the network: the only Stripe calls allowed are a month's charge and the reads it rests on,
answered by a fake."""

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


class Charges:
    """What settle_month may ask Stripe: the saved card, the customer's PaymentIntents, and a month's charge."""

    def __init__(self):
        self.made = []

    def __call__(self, path, data=None, idempotency_key=None, method=None):
        base = path.split("?")[0]
        if base == "customers/cus_1":
            return {"id": "cus_1", "invoice_settings": {"default_payment_method": "pm_1"}}
        if base == "payment_intents" and data is None:
            return {"data": [p for p, _ in self.made]}
        assert base == "payment_intents", path
        pi = {"id": f"pi_{len(self.made) + 1}", "status": "succeeded", "amount": data["amount"],
              "amount_received": data["amount"],
              "metadata": {k[9:-1]: v for k, v in data.items() if k.startswith("metadata[")}}
        self.made.append((pi, idempotency_key))
        return dict(pi)


def _iso(d):
    return d.isoformat()


def day(n, paid=PAID):
    return paid + timedelta(days=n)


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


def _db(calls=(), directives=(), paid=PAID, charged_at_signing=True, **tables):
    note = {"client_id": "c1", "kind": "self_serve_paid",
            "payload": {"charged": True} if charged_at_signing else {"outcome": "create"}}
    base = dict(clients=[_client(paid)], hubris_calls=list(calls), directives=list(directives),
                hubris_inputs=[], hubris_orders=[], funnel_events=[note])
    base.update(tables)
    return FakeDB(**base)


def _month(k, paid=PAID):
    return golive.month_window(paid, k)


def _settle(db, k, now, paid=PAID, **kw):
    stripe = Charges()
    res = golive.settle_month(db, db.rows("clients")[0], _month(k, paid), now=now, stripe=stripe, **kw)
    return res, stripe


# -- 1. cents: exactly $1,000.00 proven, added in floating point ---------------------------------------------------
# Counterexample run (2026-12-11): three landed calls of $180.26, $400.59 and $419.15 are exactly $1,000.00 in cents,
# but their floating-point sum is 999.9999999999999. Compared as floats, the month read "proved $1,000.00, short of
# $1,000". Fixed in golive.reached: the running total is compared in whole cents.

def test_exactly_a_thousand_in_cents_charges_the_month_even_when_floats_add_it_to_999_point_999():
    assert 180.26 + 400.59 + 419.15 < 1000      # the trap, in plain Python
    calls = [_call("h1", 18026, day(32), day(62)), _call("h2", 40059, day(35), day(65)),
             _call("h3", 41915, day(38), day(68))]
    db = _db(calls)
    proof = golive.month_proof(db, db.rows("clients")[0], _month(2))
    assert proof["usd"] == 1000.0 and proof["crossed_at"] == day(68) and proof["directive_id"] == "h3"
    res, stripe = _settle(db, 2, day(68))
    assert res["status"] == "charged" and len(stripe.made) == 1


def test_proven_total_counts_in_cents_too():
    calls = [_call("h1", 18026, day(40), day(70)), _call("h2", 40059, day(41), day(71)),
             _call("h3", 41915, day(42), day(72))]
    got = golive.proven_total(_db(calls), _client())
    assert got["usd"] == 1000.0 and got["crossed_at"] == day(72)


def test_a_cent_short_is_free_and_the_cent_itself_charges_the_month():
    short = _db([_call("h1", 99999, day(33), day(63))])
    res, stripe = _settle(short, 2, day(64))
    assert res["status"] == "free" and "proved $999.99" in res["detail"] and stripe.made == []
    exact = _db([_call("h1", 100000, day(33), day(63))])
    res, stripe = _settle(exact, 2, day(64))
    assert res["status"] == "charged" and stripe.made[0][0]["amount"] == 100000
    assert stripe.made[0][1] == f"hubricon-month-c1-2-{day(64).date().isoformat()}"


# -- 2. the month is 30 x 24 hours from the charge: its first instant in, its last instant the next month's ---------

def test_a_move_made_on_the_last_day_of_a_month_and_graded_thirty_days_later_counts_toward_it():
    db = _db([_call("h1", 100000, day(59), day(89))])
    assert _settle(db, 2, day(89))[0]["status"] == "charged"


def test_a_move_at_the_first_instant_of_a_month_is_its_own_and_one_at_its_end_is_the_next_month_s():
    first = _db([_call("h1", 100000, day(30), day(60))])
    assert golive.month_proof(first, first.rows("clients")[0], _month(2))["usd"] == 1000.0
    assert golive.month_proof(first, first.rows("clients")[0], _month(1))["usd"] == 0.0
    at_end = _db([_call("h1", 100000, day(60), day(90))])
    assert golive.month_proof(at_end, at_end.rows("clients")[0], _month(2)) == \
        {"usd": 0.0, "crossed_at": None, "directive_id": None, "pending": 0}
    assert golive.month_proof(at_end, at_end.rows("clients")[0], _month(3))["usd"] == 1000.0


def test_a_move_of_the_paid_first_month_graded_in_month_two_never_counts_toward_month_two():
    db = _db([_call("h1", 100000, day(29), day(59))])
    assert golive.month_proof(db, db.rows("clients")[0], _month(2))["usd"] == 0.0
    res = golive.go_live(db, db.rows("clients")[0], now=day(59), stripe=Charges())
    assert [m["status"] for m in res["months"]] == ["open"] and res["charged"] is False


def test_the_month_is_hours_from_the_charge_not_the_texas_calendar_day():
    # Signed 11:30 pm on Dec 1 in Texas. Month 2 starts 30 days after the charge, at 11:30 pm on Dec 31, Texas time.
    # A move at 11:45 pm that evening is month 2's; one at 10 pm is still month 1's (paid at signing). Which one
    # the terms mean is Hagen's call; this test holds what the code does so a change to it is deliberate.
    assert PAID.astimezone(CHICAGO).date().isoformat() == "2026-12-01"
    late_evening = datetime(2026, 12, 31, 23, 45, tzinfo=CHICAGO)
    evening = datetime(2026, 12, 31, 22, 0, tzinfo=CHICAGO)
    db = _db([_call("h-late", 100000, late_evening, day(61)), _call("h-early", 50000, evening, day(61))])
    assert golive.month_proof(db, db.rows("clients")[0], _month(2))["usd"] == 1000.0


@pytest.mark.parametrize("paid, month2, last", [
    (datetime(2027, 1, 31, 15, tzinfo=timezone.utc), "2027-03-02", "2027-05-16"),   # signed on the 31st
    (datetime(2028, 2, 29, 15, tzinfo=timezone.utc), "2028-03-30", "2028-06-13"),   # signed on 29 February
    (datetime(2027, 3, 13, 15, tzinfo=timezone.utc), "2027-04-12", "2027-06-26"),   # over the spring clock change
])
def test_signing_on_the_31st_or_29_february_counts_days_not_months(paid, month2, last):
    w = golive.month_window(paid, 2)
    assert w["start"].date().isoformat() == month2 and w["last"].date().isoformat() == last
    assert w["start"] - paid == timedelta(days=30) and w["end"] - w["start"] == timedelta(days=30)
    assert w["last"] - w["start"] == timedelta(days=75)


# -- 3. day 75: a move still out holds the month open until then, and not one second longer -------------------------

def test_a_move_still_out_holds_the_month_until_the_hour_of_day_75_and_then_it_is_free():
    db = _db([_call("h1", None, day(40))])
    res, stripe = _settle(db, 2, day(30 + 75) - timedelta(seconds=1))
    assert res["status"] == "open" and res["pending"] == 1 and stripe.made == []
    res, stripe = _settle(db, 2, day(30 + 75))
    assert res["status"] == "free" and "1 of them never graded by" in res["detail"] and stripe.made == []


# -- 4. an engine move (directive) not graded yet holds the month like one of Hubris's calls -------------------------

def test_an_ungraded_engine_move_holds_the_month_until_it_is_graded():
    db = _db(directives=[_directive("d1", day(40))])
    res, _ = _settle(db, 2, day(61))
    assert res["status"] == "open" and res["pending"] == 1
    db.rows("directives")[0].update(measured_impact_usd=1000.0, measured_at=_iso(day(70)), attribution="direct")
    res, stripe = _settle(db, 2, day(71))
    assert res["status"] == "charged" and len(stripe.made) == 1


@pytest.mark.parametrize("status", ["draft", "declined", "closed", "lapsed"])
def test_a_directive_that_never_goes_out_does_not_hold_the_month(status):
    db = _db(directives=[_directive("d1", day(40), status=status)])
    res, stripe = _settle(db, 2, day(61))
    assert res["status"] == "free" and stripe.made == []


def test_a_directive_graded_unmeasurable_is_done_and_counts_nothing():
    db = _db(directives=[_directive("d1", day(40), usd=5000.0, graded=day(70), attribution="unmeasurable")])
    res, _ = _settle(db, 2, day(71))
    assert res["status"] == "free" and "proved $0.00" in res["detail"]


# -- 5. a losing move: proven is the sum of the winners (what the code does; Hagen's call) ---------------------------

def test_a_move_that_lost_money_is_not_subtracted_from_what_was_proven():
    db = _db(calls=[_call("h1", 120000, day(33), day(63))],
             directives=[_directive("d1", day(34), usd=-300.0, graded=day(64))])
    assert golive.month_proof(db, db.rows("clients")[0], _month(2))["usd"] == 1200.0
    assert _settle(db, 2, day(65))[0]["status"] == "charged"


# -- 6. a month is decided once: charged or free, never both, never twice ------------------------------------------

def test_a_month_charged_is_never_charged_twice_and_a_free_month_is_never_charged_later():
    db = _db([_call("h1", 100000, day(33), day(63)), _call("h2", 40000, day(65), day(70))])
    stripe = Charges()
    golive.go_live(db, db.rows("clients")[0], now=day(64), stripe=stripe)
    golive.go_live(db, db.rows("clients")[0], now=day(64), stripe=stripe)
    golive.go_live(db, db.rows("clients")[0], now=day(95), stripe=stripe)     # month 3: $400, every move graded
    assert len(stripe.made) == 1
    # month 3 is free; a move graded after that, made in month 3, cannot reopen it
    db.rows("hubris_calls").append(_call("h3", 90000, day(80), day(100)))
    golive.go_live(db, db.rows("clients")[0], now=day(101), stripe=stripe)
    assert len(stripe.made) == 1
    assert {k: v["outcome"] for k, v in golive.settled_months(db, "c1").items()} == {2: "charged", 3: "free"}


# -- 7. proven early in a month: charged that day, not at the month's end -------------------------------------------

def test_proven_on_day_12_of_a_month_its_charge_is_that_day_and_the_next_month_starts_from_zero():
    # ten calls made and landed on days 31 to 40, $100 each: the tenth, on day 40 (day 10 of month 2), proves it.
    # (Until 2026-12-12 this was ten orders on the ordering page at an hour each; hours saved count toward no month now.)
    db = _db([_call(f"h{i}", 10000, day(31 + i), day(31 + i)) for i in range(10)])
    stripe = Charges()
    res = golive.go_live(db, db.rows("clients")[0], now=day(42), stripe=stripe)
    assert res["status"] == "charged" and res["proven_on"] == day(40).date().isoformat()
    assert golive.month_proof(db, db.rows("clients")[0], _month(3))["usd"] == 0.0


def test_a_paid_first_month_is_never_charged_again_but_a_setup_mode_first_month_is():
    calls = [_call("h1", 100000, day(3), day(20))]
    paid_db, setup_db = _db(calls), _db(calls, charged_at_signing=False)
    stripe = Charges()
    assert golive.go_live(paid_db, paid_db.rows("clients")[0], now=day(21), stripe=stripe)["status"] == "open"
    assert stripe.made == []
    assert golive.go_live(setup_db, setup_db.rows("clients")[0], now=day(21), stripe=stripe)["status"] == "charged"
    assert stripe.made[0][0]["metadata"]["hubricon_month"] == "1"
