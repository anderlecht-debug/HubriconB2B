"""The card plan's month charges. Since 12 Dec 2026 (Hagen, choosing "Yes, one offer
everywhere": "They will never be charged again until that $1,000 is proven every
single month") Checkout charges the first $1,000 at signing; it pays for the first
month and is kept. Each month after it runs golive.MONTH_DAYS from that charge, and
the calls made in it decide it: the day they prove golive.PROVEN_TO_CHARGE_USD on
the client's own files, the saved card is charged $1,000 for that month, once. A
month not proven once all its calls are graded, and by golive.MONTH_DECIDED_DAY
after it began at the latest, is free, for good. There is no refund. A cancel
detaches the card and nothing more is charged. A card saved without paying (setup
mode, before 6 Dec 2026) has month 1 charged the same way, once proven. A card
declined every day for golive.RETRY_DAYS ends the plan with nothing more charged.

Every path runs on the fake database and a fake Stripe that keeps one customer's
cards and PaymentIntents. Nothing here reaches Supabase, Stripe or Resend."""

from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import parse_qsl

import pytest

from hubricon_engine import billing, cli, golive, operator, selfserve
from fakedb import FakeDB

NOW = datetime.now(timezone.utc)
FEE_CENTS = 100000


def _iso(d: datetime) -> str:
    return d.isoformat()


class FakeStripe:
    """One customer, as Stripe would answer for it: the card saved at checkout, its PaymentIntents, and any
    subscription made before 12 Dec 2026. A PaymentIntent asked twice with one idempotency key is made once."""

    def __init__(self, card="pm_1", default=True, declined=False, fail=None, subs=None, deleted=False, pis=()):
        self.pis = [dict(p) for p in pis]
        self.keys = {}
        self.cards = [card] if card else []
        self.default = card if (card and default) else None
        self.declined, self.fail, self.deleted = declined, fail, deleted
        self.subs = dict(subs or {})
        self.calls = []

    def __call__(self, path, data=None, idempotency_key=None, method=None):
        verb = method or ("POST" if data is not None else "GET")
        self.calls.append((verb, path, data, idempotency_key))
        base, _, query = path.partition("?")
        if self.fail and self.fail in (verb, base, f"{verb} {base}"):
            raise RuntimeError(f"Stripe {path}: HTTP 500 boom")
        if base == "payment_intents" and verb == "GET":
            assert dict(parse_qsl(query))["customer"] == "cus_1"
            return {"data": [dict(p) for p in self.pis]}
        if base == "payment_intents" and verb == "POST":
            meta = {k[len("metadata["):-1]: v for k, v in data.items() if k.startswith("metadata[")}
            assert data["customer"] == "cus_1" and data["currency"] == "usd"
            assert data["off_session"] == "true" and data["confirm"] == "true", "charged now, without the buyer"
            assert meta["hubricon_charge"] == billing.MONTH_CHARGE and meta["hubricon_plan"] == "self_serve"
            assert idempotency_key.startswith(f"hubricon-month-{meta['hubricon_client_id']}-{meta['hubricon_month']}-")
            if idempotency_key in self.keys:
                return dict(self.keys[idempotency_key])
            if self.declined:
                raise RuntimeError('Stripe payment_intents: HTTP 402 {"error": {"code": "card_declined"}}')
            pi = {"id": f"pi_m{len(self.pis) + 1}", "status": "succeeded", "amount": data["amount"],
                  "amount_received": data["amount"], "customer": "cus_1", "payment_method": data["payment_method"],
                  "metadata": meta}
            self.pis.append(pi)
            self.keys[idempotency_key] = pi
            return dict(pi)
        if base == "customers/cus_1" and verb == "GET":
            return {"id": "cus_1", "deleted": True} if self.deleted else \
                {"id": "cus_1", "invoice_settings": {"default_payment_method": self.default}}
        if base == "customers/cus_1/payment_methods":
            return {"data": [{"id": c} for c in self.cards]}
        if base.startswith("payment_methods/") and base.endswith("/detach"):
            pm = base.split("/")[1]
            self.cards.remove(pm)
            self.default = None if self.default == pm else self.default
            return {"id": pm}
        if base.startswith("subscriptions/") and verb == "GET":
            return dict(self.subs[base.split("/")[1]])
        raise AssertionError(f"unexpected Stripe call: {verb} {path}")

    def writes(self):
        return [c for c in self.calls if c[0] != "GET"]

    def charges(self):
        return [c for c in self.calls if c[:2] == ("POST", "payment_intents")]


def _client(**kw):
    base = {"id": "c1", "company_name": "Cool Air Co", "contact_email": "owner@coolair.com", "contact_name": "Ollie",
            "status": "pending", "plan": "self_serve", "platform": "shopify", "monthly_fee_usd": 1000,
            "free_months": 0, "retainer_started_at": _iso(NOW - timedelta(days=2)), "retainer_source": "first_invoice",
            "stripe_customer_id": "cus_1", "stripe_subscription_id": None,
            "exit_trued_up_at": None, "exit_refund_usd": None}
    base.update(kw)
    return base


def _signed(days_ago, **kw):
    """A card client who signed (and paid the first $1,000) `days_ago` days ago."""
    return _client(retainer_started_at=_iso(NOW - timedelta(days=days_ago)), **kw)


def _paid_note(client_id="c1", charged=True):
    """The note lib/provision.js writes when checkout makes the client: `charged` when it took the first month."""
    payload = {"charged": True, "outcome": "create"} if charged else {"outcome": "create"}
    return {"client_id": client_id, "kind": "self_serve_paid", "payload": payload}


def _move(directive_id="d1", when=None, proven=None, measured=None, attribution="direct", client_id="c1",
          status="issued"):
    """A directive on the Record, issued `when`. With `proven`, it has been graded: `proven` dollars credited,
    measured at `measured` (default: a day after it went out), with `attribution` as the grade."""
    when = when or NOW - timedelta(days=1)
    row = {"id": directive_id, "client_id": client_id, "status": status, "issued_at": _iso(when),
           "notified_at": _iso(when)}
    if proven is not None:
        row.update(measured_impact_usd=proven, measured_at=_iso(measured or when + timedelta(days=1)),
                   attribution=attribution)
    return row


def _proven(usd=1000.0, measured=None, directive_id="d1", **kw):
    """A delivered directive graded with `usd` proven: by default the whole fee."""
    return _move(directive_id, proven=usd, measured=measured, **kw)


def _seal_row(directive_id="d1", seq=1, sealed_at=None):
    return {"global_seq": seq, "client_id": "c1", "seq": seq, "entry": "called", "entry_key": f"called:{directive_id}",
            "directive_id": directive_id, "leaf": "ab" * 32, "head": "cd" * 32,
            "sealed_at": _iso(sealed_at or NOW - timedelta(days=1))}


def _call(call_id, state, cents=None, measured=None, issued=None, client_id="c1"):
    """One of Hubris's calls as public.hubris_calls holds it (lib/agent.js): made `issued`; graded, it carries
    credited_cents and measured.at."""
    call = {"credited_cents": cents, "measured": {"at": _iso(measured), "says": "an invented grade"} if measured else None}
    return {"id": call_id, "client_id": client_id, "state": state, "issued_at": _iso(issued) if issued else None,
            "call": call}


def _setup(minutes=5, hourly=20, client_id="c1"):
    """The owner's setup as hubris_inputs keeps it, with the two order-entry numbers agreed at setup."""
    entry = {k: v for k, v in (("minutes_per_order", minutes), ("hourly_usd", hourly)) if v is not None}
    return {"client_id": client_id, "kind": "setup", "rows": {"business": "Henderson Supply", "order_entry": entry}}


def _order(number, placed, note=None, standing_id=None, client_id="c1"):
    """An order in public.hubris_orders: placed on the ordering page by a buyer unless it says otherwise."""
    return {"id": f"o{number}", "number": number, "client_id": client_id, "account": "Joe's Diner",
            "placed_at": _iso(placed), "note": note, "standing_id": standing_id, "total_cents": 18000}


def _db(clients=None, moves=(), events=None, **tables):
    base = dict(clients=clients or [_client()], directives=list(moves), record_seals=[],
                funnel_events=list(events if events is not None else [_paid_note()]), invoices=[], client_emails=[],
                data_requests=[], record_months=[], hubris_calls=[], hubris_orders=[], hubris_inputs=[])
    base.update(tables)
    return FakeDB(**base)


def _events(db, kind):
    return [e for e in db.rows("funnel_events") if e["kind"] == kind]


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.setenv(golive.PRICE_ENV, "price_card")
    monkeypatch.setattr(billing, "_stripe", lambda *a, **k: pytest.fail(f"no Stripe call expected: {a}"))


def _stripe(monkeypatch, **kw) -> FakeStripe:
    fake = FakeStripe(**kw)
    monkeypatch.setattr(billing, "_stripe", fake)
    return fake


def _month2_proven(signed=40, usd_cents=100000, measured_days_ago=1):
    """A client who signed `signed` days ago, and one landed call made in month 2 that credited `usd_cents`."""
    made = NOW - timedelta(days=signed - 31)
    return _db(clients=[_signed(signed)],
               hubris_calls=[_call("h-1", "landed", usd_cents, NOW - timedelta(days=measured_days_ago), made)])


# -- the constants ----------------------------------------------------------------------------

def test_the_constants_are_the_numbers_checkout_and_the_buyer_are_told():
    root = Path(__file__).resolve().parents[2]
    js = (root / "lib" / "checkout.js").read_text()
    assert golive.PROVEN_TO_CHARGE_USD == 1000 == golive.FEE_USD, "a month is charged the fee once it proves the fee"
    assert golive.MONTH_DAYS == 30 and "export const MONTH_DAYS = 30;" in js, "the same 30-day months"
    agent = (root / "lib" / "agent.js").read_text()
    # a call is graded over the 30 days after it, so a month's calls are decided by day 75 at the latest
    assert "export const MEASURE_AFTER_DAYS = 30;" in agent and "export const GRADED_OVER_DAYS = 30;" in js
    assert golive.MONTH_DECIDED_DAY == 75 == golive.MONTH_DAYS + 1 + 30 + 14
    assert "export const MONTH_DECIDED_DAY = 75;" in js
    assert golive.CALL_DONE == ("landed", "missed", "stopped") and 'DONE = ["landed", "missed", "stopped"]' in agent
    assert golive.WAITING == "pending" and golive.WAITING_LABEL.startswith("on the card plan")
    assert 'mode: "payment"' in js and 'setup_future_usage: "off_session"' in js, \
        "Checkout charges the first month, saves the card and makes no subscription"
    assert billing.FIRST_MONTH == "first_month" and 'FIRST_MONTH = "first_month"' in js
    assert "trial_period_days" not in js and "trial_end" not in js, "no trial exists that could charge"
    for gone in ("refund_first_month", "start_card_subscription"):
        assert not hasattr(billing, gone), f"{gone} is gone: there is no refund and no subscription"
    for gone in ("settle_month_one", "month_one_proof", "MONEY_BACK_EVENT", "KEPT_EVENT"):
        assert not hasattr(golive, gone), f"{gone} is gone with the money back"


# -- the months -------------------------------------------------------------------------------

def test_a_month_is_thirty_days_from_the_charge_at_signing_and_decided_by_day_seventy_five():
    paid = datetime(2026, 12, 12, 15, 0, tzinfo=timezone.utc)
    one, two = golive.month_window(paid, 1), golive.month_window(paid, 2)
    assert one == {"k": 1, "start": paid, "end": paid + timedelta(days=30), "last": paid + timedelta(days=75)}
    assert two["start"] == one["end"] and two["end"] == paid + timedelta(days=60)
    assert two["last"] == paid + timedelta(days=105)
    # days, not calendar months: a client who signs on the 31st has 30-day months too
    jan31 = datetime(2027, 1, 31, tzinfo=timezone.utc)
    assert golive.month_window(jan31, 2)["start"] == datetime(2027, 3, 2, tzinfo=timezone.utc)


def test_the_first_billed_month_is_two_when_the_first_was_paid_at_signing_and_one_in_setup_mode():
    assert golive.first_billed_month(_db(), "c1") == 2
    assert golive.first_billed_month(_db(events=[_paid_note(charged=False)]), "c1") == 1
    assert golive.first_billed_month(_db(events=[]), "c1") == 1
    db = _db()
    real = db.table
    db.table = lambda name: (_ for _ in ()).throw(RuntimeError("reset")) if name == "funnel_events" else real(name)
    assert golive.first_billed_month(db, "c1") is None, "unreadable notes never decide a month"


def test_a_call_counts_toward_the_month_it_was_made_in_whenever_it_is_graded():
    paid = NOW - timedelta(days=70)
    w2 = golive.month_window(paid, 2)                         # days 30 to 60: NOW-40 to NOW-10
    calls = [_call("h-before", "landed", 90000, NOW - timedelta(days=5), w2["start"] - timedelta(seconds=1)),
             _call("h-first", "landed", 30000, NOW - timedelta(days=20), w2["start"]),        # the first instant
             _call("h-late", "landed", 70000, NOW - timedelta(days=2), w2["end"] - timedelta(seconds=1)),
             _call("h-after", "landed", 90000, NOW - timedelta(days=1), w2["end"]),            # month 3's
             _call("h-missed", "missed", 12100, NOW - timedelta(days=3), w2["start"] + timedelta(days=1)),
             _call("h-stopped", "stopped", None, None, w2["start"] + timedelta(days=2)),
             _call("h-other", "landed", 90000, NOW - timedelta(days=3), w2["start"] + timedelta(days=1),
                   client_id="c2")]
    db = _db(clients=[_signed(70)], hubris_calls=calls)
    proof = golive.month_proof(db, db.rows("clients")[0], w2)
    # graded after the month ended, h-late still counts toward it; a missed call counts nothing
    assert proof == {"usd": 1000.0, "crossed_at": NOW - timedelta(days=2), "directive_id": "h-late", "pending": 0}


def test_calls_still_out_hold_a_month_open_and_unmeasurable_ones_do_not():
    paid = NOW - timedelta(days=70)
    w2 = golive.month_window(paid, 2)
    made = w2["start"] + timedelta(days=3)
    db = _db(clients=[_signed(70)],
             moves=[_move("d-out", when=made), _move("d-done", when=made, status="done"),
                    _move("d-unmeasurable", when=made, proven=500, attribution="unmeasurable"),
                    _move("d-draft", when=made, status="draft"),
                    _move("d-graded", when=made, proven=400.0)],
             hubris_calls=[_call("h-due", "due", issued=made), _call("h-out", "out", issued=made)])
    proof = golive.month_proof(db, db.rows("clients")[0], w2)
    assert proof["usd"] == 400.0 and proof["crossed_at"] is None
    assert proof["pending"] == 4, "two directives out and two of Hubris's calls not yet graded"


def test_an_account_held_back_neither_holds_a_month_open_nor_counts():
    # lib/agent.js HOLD_BACK: an account held back by the draw is sealed, sent nothing and measured to compare; it is
    # not a move, so a month waits for none of them and none of their dollars count, measured or not
    paid = NOW - timedelta(days=70)
    w2 = golive.month_window(paid, 2)
    made = w2["start"] + timedelta(days=2)
    held = _call("h-held", "held_back", issued=made)
    measured = _call("h-held-2", "held_back", 90000, w2["start"] + timedelta(days=33), made)
    db = _db(clients=[_signed(70)], hubris_calls=[held, measured, _call("h-1", "landed", 40000, w2["start"] + timedelta(days=33), made)])
    proof = golive.month_proof(db, db.rows("clients")[0], w2)
    assert proof["usd"] == 400.0 and proof["pending"] == 0
    assert golive.proven_total(db, db.rows("clients")[0])["usd"] == 400.0


def test_losses_are_not_subtracted_and_only_positive_grades_count():
    paid = NOW - timedelta(days=70)
    w2 = golive.month_window(paid, 2)
    made = w2["start"] + timedelta(days=1)
    db = _db(clients=[_signed(70)], moves=[_move("d-loss", when=made, proven=-800.0),
                                           _move("d-win", when=made, proven=1000.0)])
    assert golive.month_proof(db, db.rows("clients")[0], w2)["usd"] == 1000.0


def test_orders_on_the_ordering_page_count_toward_no_month():
    # Hagen, 2026-12-12: "Get rid of the whole ordering thing." Hours saved on order entry left the terms
    # (terms.html, "What counts toward a month's $1,000": three kinds, none of them an order) and docs/history/SPEC.md
    # 7.2, so an order a buyer places on an ordering page credits nothing toward any month, whatever the owner agreed
    # at setup, and a month's total is its landed calls alone.
    paid = NOW - timedelta(days=70)
    w2 = golive.month_window(paid, 2)
    orders = [_order(1000 + i, w2["start"] + timedelta(days=1 + i)) for i in range(20)]
    db = _db(clients=[_signed(70)], hubris_orders=orders, hubris_inputs=[_setup(minutes=60, hourly=500)])
    client = db.rows("clients")[0]
    assert golive.month_proof(db, client, w2) == {"usd": 0.0, "crossed_at": None, "directive_id": None, "pending": 0}
    assert golive.proven_total(db, client)["usd"] == 0.0
    # a landed call short of $1,000 stays short, however many orders came in beside it
    db = _db(clients=[_signed(70)], hubris_orders=orders, hubris_inputs=[_setup(minutes=60, hourly=500)],
             hubris_calls=[_call("h-1", "landed", 99700, w2["start"], w2["start"])])
    proof = golive.month_proof(db, client, w2)
    assert proof["usd"] == 997.0 and proof["crossed_at"] is None and proof["directive_id"] is None
    assert not hasattr(golive, "hours_saved"), "nothing in the engine credits hours saved"


def test_proven_total_still_adds_every_graded_dollar_since_signing():
    # the owner's running total (not a charge): directives and Hubris's calls in the order they were measured
    early, late = NOW - timedelta(days=5), NOW - timedelta(days=2)
    db = _db(moves=[_move(proven=600, measured=early)], hubris_calls=[_call("h-1", "landed", 40000, late)])
    assert golive.proven_total(db, _signed(10)) == {"usd": 1000.0, "crossed_at": late, "directive_id": "h-1"}


# -- one month, decided -----------------------------------------------------------------------

def test_a_proven_month_is_charged_a_thousand_once_on_the_saved_card_that_day(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _month2_proven()
    client = db.rows("clients")[0]
    w2 = golive.month_window(golive.started_at(client), 2)
    res = golive.settle_month(db, client, w2, now=NOW, via="cli")
    assert res["status"] == "charged" and res["charged"] is True and res["amount_usd"] == 1000.0
    [(_, _, data, key)] = fake.charges()
    assert data["amount"] == FEE_CENTS and data["payment_method"] == "pm_1"
    assert data["metadata[hubricon_month]"] == "2" and data["metadata[hubricon_client_id]"] == "c1"
    assert key == f"hubricon-month-c1-2-{NOW.date().isoformat()}"
    [event] = _events(db, golive.MONTH_CHARGED_EVENT)
    p = event["payload"]
    assert p["month"] == 2 and p["proven_usd"] == 1000.0 and p["payment_intent"] == res["payment_intent"]
    assert p["via"] == "cli" and p["directive_id"] == "h-1" and p["days_after_proven"] == 1
    assert "1 day after its $1,000 was proven on" in res["detail"]
    assert golive.settled_months(db, "c1")[2]["outcome"] == "charged"


def test_a_month_already_charged_in_stripe_is_never_charged_twice(monkeypatch):
    # the record lost the event (a crash between Stripe's answer and the write): Stripe holds the month's charge,
    # so nothing more is made and the record now says so
    done = {"id": "pi_old", "status": "succeeded", "amount": FEE_CENTS, "amount_received": FEE_CENTS,
            "metadata": {"hubricon_client_id": "c1", "hubricon_charge": "month", "hubricon_month": "2"}}
    fake = _stripe(monkeypatch, pis=[done])
    db = _month2_proven()
    client = db.rows("clients")[0]
    res = golive.settle_month(db, client, golive.month_window(golive.started_at(client), 2), now=NOW)
    assert res["status"] == "charged" and res["charged"] is False and res["payment_intent"] == "pi_old"
    assert fake.charges() == [] and "Nothing more was charged." in res["detail"]
    assert _events(db, golive.MONTH_CHARGED_EVENT)[0]["payload"]["existing"] is True


def test_the_same_charge_asked_twice_in_a_day_is_one_request(monkeypatch):
    fake = _stripe(monkeypatch)
    client = _signed(40)
    a = billing.charge_month(client, "pm_1", 2, 1000, day="2026-12-12")
    fake.pis.clear()                                      # Stripe's list lags: the key still holds
    b = billing.charge_month(client, "pm_1", 2, 1000, day="2026-12-12")
    assert a["id"] == b["id"] and len(fake.keys) == 1


def test_a_month_short_of_a_thousand_waits_while_it_runs(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _month2_proven(usd_cents=99999)
    client = db.rows("clients")[0]
    res = golive.settle_month(db, client, golive.month_window(golive.started_at(client), 2), now=NOW)
    assert res["status"] == "open" and res["charged"] is False and "$999.99 proven so far" in res["detail"]
    assert fake.calls == [] and _events(db, golive.MONTH_FREE_EVENT) == []


def test_after_the_month_its_calls_still_out_hold_it_open_until_day_seventy_five(monkeypatch):
    fake = _stripe(monkeypatch)
    signed = 80                                           # month 2 ran NOW-50 to NOW-20; decided by NOW+25
    made = NOW - timedelta(days=45)
    db = _db(clients=[_signed(signed)], hubris_calls=[_call("h-1", "landed", 50000, NOW - timedelta(days=15), made),
                                                     _call("h-2", "out", issued=made)])
    client = db.rows("clients")[0]
    w2 = golive.month_window(golive.started_at(client), 2)
    res = golive.settle_month(db, client, w2, now=NOW)
    assert res["status"] == "open" and "1 still to be graded" in res["detail"] and res["pending"] == 1
    # graded landed later, it proves the month, and the month is charged that day
    db.rows("hubris_calls")[1].update(state="landed", call={"credited_cents": 50000,
                                                           "measured": {"at": _iso(NOW - timedelta(hours=2))}})
    assert golive.settle_month(db, client, w2, now=NOW)["status"] == "charged" and len(fake.charges()) == 1


def test_what_a_kept_list_brought_counts_as_any_graded_call_does(monkeypatch):
    # lib/agent.js steps 6d and 7 (2026-12-19): what a list the owner keeps showed is sealed as a call of kind "built",
    # one for a list and a month, with no dollar range and sent to nobody, and read a week after the month ends.
    # Nothing here asks a call its kind: the month waits for one still out, and counts what it credited once it lands
    fake = _stripe(monkeypatch)
    signed = 80                                           # month 2 ran NOW-50 to NOW-20; decided by NOW+25
    made = NOW - timedelta(days=45)

    def built(call_id, state, cents=None, measured=None, reads="cost"):
        row = _call(call_id, state, cents, measured, made)
        row["call"].update(kind="built", module="built", band=None, expected_impact_usd=None, mandate="kept_list",
                           evidence={"list": "Suppliers that went up", "reads": reads, "rows": [], "delta_p5": None})
        return row

    db = _db(clients=[_signed(signed)], hubris_calls=[built("b-costs", "out"), built("b-prices", "out", reads="price")])
    client = db.rows("clients")[0]
    w2 = golive.month_window(golive.started_at(client), 2)
    res = golive.settle_month(db, client, w2, now=NOW)
    assert res["status"] == "open" and res["pending"] == 2 and fake.charges() == []
    # read a week after the month ended: the two lists' months together reach the line, and the month is charged
    read = NOW - timedelta(days=13)
    db.rows("hubris_calls")[0].update(built("b-costs", "landed", 70000, read))
    db.rows("hubris_calls")[1].update(built("b-prices", "landed", 35000, read, reads="price"))
    proof = golive.month_proof(db, client, w2)
    assert proof["usd"] == 1050.0 and proof["pending"] == 0 and proof["directive_id"] in ("b-costs", "b-prices")
    assert golive.settle_month(db, client, w2, now=NOW)["status"] == "charged" and len(fake.charges()) == 1


def test_a_kept_list_month_that_counted_nothing_charges_nothing(monkeypatch):
    # a list's month under the grading floor is graded missed at nothing credited (lib/agent.js step 6d)
    fake = _stripe(monkeypatch)
    made = NOW - timedelta(days=45)
    row = _call("b-costs", "missed", 0, NOW - timedelta(days=13), made)
    row["call"].update(kind="built", band=None, expected_impact_usd=None)
    db = _db(clients=[_signed(80)], hubris_calls=[row])
    client = db.rows("clients")[0]
    res = golive.settle_month(db, client, golive.month_window(golive.started_at(client), 2), now=NOW)
    assert res["status"] == "free" and fake.calls == []


def test_on_day_seventy_five_a_call_never_graded_no_longer_holds_the_month(monkeypatch):
    fake = _stripe(monkeypatch)
    signed = 30 + 75 + 1                                  # month 2's last day was yesterday
    made = NOW - timedelta(days=signed - 32)
    db = _db(clients=[_signed(signed)], hubris_calls=[_call("h-1", "out", issued=made)])
    client = db.rows("clients")[0]
    res = golive.settle_month(db, client, golive.month_window(golive.started_at(client), 2), now=NOW)
    assert res["status"] == "free" and "1 of them never graded by" in res["detail"]
    assert fake.calls == [] and _events(db, golive.MONTH_FREE_EVENT)[0]["payload"]["month"] == 2


def test_a_month_over_with_every_call_graded_and_short_is_free_at_once(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(clients=[_signed(65)], hubris_calls=[_call("h-1", "landed", 40000, NOW - timedelta(days=3),
                                                        NOW - timedelta(days=30))])
    client = db.rows("clients")[0]
    res = golive.settle_month(db, client, golive.month_window(golive.started_at(client), 2), now=NOW)
    assert res["status"] == "free" and res["charged"] is False
    assert "proved $400.00, short of $1,000, so it is free: nothing is charged for it, ever." in res["detail"]
    assert fake.calls == [] and golive.settled_months(db, "c1")[2]["outcome"] == "free"


def test_a_declined_month_charges_nothing_logs_it_and_says_when_it_is_tried_again(monkeypatch):
    _stripe(monkeypatch, declined=True)
    db = _month2_proven()
    client = db.rows("clients")[0]
    res = golive.settle_month(db, client, golive.month_window(golive.started_at(client), 2), now=NOW)
    assert res["status"] == "declined" and res["charged"] is False and "Nothing was charged." in res["detail"]
    assert "tried again once a day until" in res["detail"]
    assert len(_events(db, golive.DECLINED_EVENT)) == 1 and _events(db, golive.MONTH_CHARGED_EVENT) == []
    assert golive.settled_months(db, "c1") == {}, "a decline decides nothing: the month is still owed once proven"


def test_a_stripe_failure_charges_nothing_and_says_a_rerun_is_the_same_request(monkeypatch):
    _stripe(monkeypatch, fail="POST payment_intents")
    db = _month2_proven()
    client = db.rows("clients")[0]
    res = golive.settle_month(db, client, golive.month_window(golive.started_at(client), 2), now=NOW)
    assert res["status"] == "stripe_error" and "charges once at most" in res["detail"]
    assert _events(db, golive.MONTH_CHARGED_EVENT) == [] and _events(db, golive.DECLINED_EVENT) == []


def test_no_saved_card_or_a_deleted_customer_charges_nothing(monkeypatch):
    for kw in ({"card": None}, {"deleted": True}):
        fake = _stripe(monkeypatch, **kw)
        db = _month2_proven()
        client = db.rows("clients")[0]
        res = golive.settle_month(db, client, golive.month_window(golive.started_at(client), 2), now=NOW)
        assert res["status"] == "no_card" and fake.charges() == []


def test_a_dry_settle_writes_nothing_in_stripe_or_the_database(monkeypatch):
    fake = _stripe(monkeypatch)
    for db, says in ((_month2_proven(), "would charge $1,000"),
                     (_db(clients=[_signed(65)]), "would mark it free")):
        client = db.rows("clients")[0]
        res = golive.settle_month(db, client, golive.month_window(golive.started_at(client), 2), now=NOW, dry=True)
        assert res["status"] == "dry" and says in res["detail"] and db.writes == []
    assert fake.calls == []


# -- go_live: every month owed today, and nothing else ------------------------------------------

def test_the_first_month_paid_at_signing_is_never_charged_again_however_much_it_proves(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(clients=[_signed(10)], hubris_calls=[_call("h-1", "landed", 500000, NOW - timedelta(days=1),
                                                        NOW - timedelta(days=8))])
    res = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "open" and res["charged"] is False and res["months"] == []
    assert "month 2 begins" in res["detail"] and fake.calls == []


def test_a_card_saved_without_paying_has_month_one_charged_once_proven(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(clients=[_signed(10)], events=[_paid_note(charged=False)],
             hubris_calls=[_call("h-1", "landed", 100000, NOW - timedelta(days=1), NOW - timedelta(days=8))])
    res = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "charged" and [m["month"] for m in res["months"]] == [1]
    assert fake.charges()[0][2]["metadata[hubricon_month]"] == "1"


def test_every_month_due_is_decided_oldest_first_and_a_rerun_charges_nothing_more(monkeypatch):
    fake = _stripe(monkeypatch)
    signed = 100                                     # month 2: NOW-70..NOW-40; month 3: NOW-40..NOW-10; month 4 runs
    calls = [_call("h-2", "landed", 120000, NOW - timedelta(days=30), NOW - timedelta(days=60)),
             _call("h-3", "landed", 30000, NOW - timedelta(days=5), NOW - timedelta(days=35)),
             _call("h-4", "landed", 20000, NOW - timedelta(days=1), NOW - timedelta(days=5))]
    db = _db(clients=[_signed(signed)], hubris_calls=calls)
    client = db.rows("clients")[0]
    res = golive.go_live(db, client, now=NOW, via="operator")
    assert [(m["month"], m["status"]) for m in res["months"]] == [(2, "charged"), (3, "free"), (4, "open")]
    assert res["status"] == "charged" and res["charged"] is True and len(fake.charges()) == 1
    assert {k: v["outcome"] for k, v in golive.settled_months(db, "c1").items()} == {2: "charged", 3: "free"}
    again = golive.go_live(db, client, now=NOW)
    assert [m["month"] for m in again["months"]] == [4] and again["status"] == "open"
    assert len(fake.charges()) == 1 and len(_events(db, golive.MONTH_CHARGED_EVENT)) == 1


def test_a_decline_stops_the_pass_before_any_later_month(monkeypatch):
    fake = _stripe(monkeypatch, declined=True)
    calls = [_call("h-2", "landed", 100000, NOW - timedelta(days=30), NOW - timedelta(days=60)),
             _call("h-3", "landed", 100000, NOW - timedelta(days=5), NOW - timedelta(days=35))]
    db = _db(clients=[_signed(100)], hubris_calls=calls)
    res = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "declined" and [m["month"] for m in res["months"]] == [2]
    assert len(fake.charges()) == 1


def test_a_cancelled_or_expired_client_or_one_off_the_card_plan_is_never_charged(monkeypatch):
    fake = _stripe(monkeypatch)
    for client, status in ((_signed(40, status="churned"), "not_waiting"),
                           (_signed(40, plan="managed"), "not_card")):
        db = _month2_proven()
        db.rows("clients")[0].update(client)
        res = golive.go_live(db, db.rows("clients")[0], now=NOW)
        assert res["status"] == status and res["charged"] is False and "Nothing was charged." in res["detail"]
    assert fake.calls == []


def test_a_record_that_cannot_be_read_is_never_taken_for_nothing_proven(monkeypatch):
    for broken in ("hubris_calls", "directives", "funnel_events"):
        fake = _stripe(monkeypatch)
        db = _month2_proven()
        real = db.table

        def table(name, real=real, broken=broken):
            if name == broken:
                raise RuntimeError(f'relation "public.{broken}" does not exist')
            return real(name)

        db.table = table
        res = golive.go_live(db, db.rows("clients")[0], now=NOW)
        status = res["months"][0]["status"] if res["months"] else res["status"]
        assert status == "record_unreadable" and res["charged"] is False, broken
        assert fake.charges() == [] and "Nothing was charged." in res["detail"]


def test_a_subscription_from_before_twelve_december_is_left_to_stripe(monkeypatch):
    sub = {"id": "sub_1", "status": "active", "customer": "cus_1"}
    fake = _stripe(monkeypatch, subs={"sub_1": sub})
    db = _db(clients=[_signed(40, stripe_subscription_id="sub_1")])
    res = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "already_live" and fake.writes() == []
    assert db.rows("clients")[0]["status"] == "active", "a row lagging Stripe is brought in step"


def test_a_month_charged_on_a_later_day_says_both_days():
    proven, now = datetime(2026, 12, 7, 9, tzinfo=timezone.utc), datetime(2026, 12, 9, 13, tzinfo=timezone.utc)
    assert golive.charge_dates(proven, now) == {"charged_on": "2026-12-09", "proven_on": "2026-12-07",
                                                "days_after_proven": 2}
    assert golive.when_charged(proven, now) == "today, Dec 9, 2 days after its $1,000 was proven on Dec 7"
    assert golive.when_charged(now, now) == "today, Dec 9, the day its $1,000 was proven"


# -- a declined card: told once, tried daily, then the plan ends --------------------------------

def test_only_a_card_declined_every_day_ends_the_plan_and_no_stripe_call_is_made():
    db = _db(clients=[_signed(200)])
    client = db.rows("clients")[0]
    assert golive.expire(db, client, reason="deadline")["status"] == "not_due"
    res = golive.expire(db, client, reason="declined", now=NOW)
    assert res["status"] == "declined_out" and res["charged"] is False
    assert db.rows("clients")[0]["status"] == "churned" and golive.declined_out(db, "c1")


# -- the command line -------------------------------------------------------------------------

def _run(monkeypatch, cmd, db, **args):
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    monkeypatch.setattr(cli.dbmod, "resolve_client", lambda _db, ident: {
        k: v for k, v in db.rows("clients")[0].items() if k in ("id", "company_name", "contact_email", "status")})
    cmd(SimpleNamespace(client="owner@coolair.com", **args))


def test_hubricon_golive_help_says_only_a_proven_month_is_charged_and_names_the_day_it_runs():
    text = cli.GOLIVE_HELP
    assert "the first $1,000 was paid at signing and is kept" in text
    assert "whose calls have proven $1,000 on the client's own files, once" in text
    assert "mark free a month not proven by day 75 after it began" in text
    assert "charged_on, proven_on and days_after_proven" in text
    assert "refund" not in text.lower() and "subscription" not in text.lower()


def test_hubricon_golive_charges_a_proven_month_once_and_says_an_open_one_is_waiting(monkeypatch, capsys):
    fake = _stripe(monkeypatch)
    _run(monkeypatch, cli.cmd_golive, _month2_proven(usd_cents=50000), dry=False)
    assert "$500.00 proven so far" in capsys.readouterr().out and fake.charges() == []
    db = _month2_proven()
    _run(monkeypatch, cli.cmd_golive, db, dry=False)
    assert "so $1,000 is charged for it today" in capsys.readouterr().out
    _run(monkeypatch, cli.cmd_golive, db, dry=False)
    assert len(fake.charges()) == 1


def test_hubricon_golive_without_the_stripe_key_charges_nothing(monkeypatch):
    monkeypatch.delenv("STRIPE_SECRET_KEY")
    with pytest.raises(SystemExit) as stop:
        _run(monkeypatch, cli.cmd_golive, _month2_proven(), dry=False)
    assert "Nothing was charged." in str(stop.value.code)


def test_hubricon_cancel_removes_the_card_refunds_nothing_and_no_month_is_charged_after(monkeypatch, capsys):
    fake = _stripe(monkeypatch)
    db = _month2_proven()
    _run(monkeypatch, cli.cmd_cancel, db, emailed=None)
    assert [(v, p) for v, p, *_ in fake.writes()] == [("POST", "payment_methods/pm_1/detach")]
    assert fake.cards == [] and db.rows("clients")[0]["status"] == "churned"
    assert len(_events(db, golive.CANCELLED_EVENT)) == 1
    out = capsys.readouterr().out
    assert "nothing more is charged once it is cancelled" in out and "1 saved card(s) removed" in out
    assert "Nothing is refunded." in out
    # month 2 had proven $1,000, but after the cancel it is never charged
    res = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "not_waiting" and fake.charges() == []


def test_hubricon_clients_says_who_is_on_the_card_plan(monkeypatch, capsys):
    db = _db(clients=[_client(created_at="1"), _client(id="c2", status="active", created_at="2",
                                                        contact_email="live@x.com")])
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    cli.cmd_clients(SimpleNamespace())
    lines = capsys.readouterr().out.splitlines()
    assert lines[0].endswith(f"({golive.WAITING_LABEL})") and golive.WAITING_LABEL not in lines[1]


# -- the operator's pass ----------------------------------------------------------------------

def _mail(monkeypatch):
    sent = []

    def fake(db, client, kind, ref_id, subject, blocks, send, **_kw):
        if not send or db.table("client_emails").select("id").eq("client_id", client["id"]).eq("kind", kind) \
                .eq("ref_id", str(ref_id)).execute().data:
            return False
        sent.append({"kind": kind, "ref_id": ref_id, "subject": subject, "blocks": blocks})
        db.table("client_emails").insert({"client_id": client["id"], "kind": kind, "ref_id": str(ref_id)}).execute()
        return True

    monkeypatch.setattr(cli, "_send_client_email", fake)
    monkeypatch.setattr(operator, "email_configured", lambda: True)
    return sent


def _text(blocks) -> str:
    return " ".join(b.get("p", "") + " ".join(b.get("ol", [])) + b.get("button", "") for b in blocks)


def test_the_pass_charges_a_proven_month_once_and_tells_the_client_once(monkeypatch):
    sent = _mail(monkeypatch)
    fake = _stripe(monkeypatch)
    db = _month2_proven()
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert len(fake.charges()) == 1 and p.warnings == []
    assert any("so $1,000 is charged for it today" in n for n in p.notes)
    [mail] = sent
    assert mail["subject"] == "Month 2 brought you $1,000 in sales or savings: $1,000 charged" and mail["ref_id"] == "c1:2"
    assert "have proven $1,000.00 in sales or savings on your own numbers, so your card was charged $1,000 for that month" in \
        _text(mail["blocks"])
    assert db.rows("clients")[0]["status"] == "pending", "still on the card plan: next month is decided the same way"
    operator.Pass(db, send=True, dry=False).golive()
    assert len(fake.charges()) == 1 and len(sent) == 1


def test_the_pass_marks_a_month_short_of_a_thousand_free_and_tells_the_client_once(monkeypatch):
    sent = _mail(monkeypatch)
    fake = _stripe(monkeypatch)
    db = _db(clients=[_signed(65)], hubris_calls=[_call("h-1", "landed", 40000, NOW - timedelta(days=3),
                                                        NOW - timedelta(days=30))])
    operator.Pass(db, send=True, dry=False).golive()
    operator.Pass(db, send=True, dry=False).golive()
    assert fake.charges() == []
    [mail] = sent
    assert mail["subject"] == "Month 2 is not charged"
    assert "proved $400.00 in sales or savings on your own numbers, short of $1,000, so month 2 is not charged" in _text(mail["blocks"])


def test_the_pass_leaves_a_month_that_is_still_running_alone(monkeypatch):
    sent = _mail(monkeypatch)
    fake = _stripe(monkeypatch)
    db = _month2_proven(usd_cents=60000)
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert fake.calls == [] and p.notes == [] and p.warnings == [] and db.writes == [] and sent == []


def test_a_declined_month_is_told_once_tried_daily_and_ends_the_plan_after_the_retry_days(monkeypatch):
    sent = _mail(monkeypatch)
    fake = _stripe(monkeypatch, declined=True)
    db = _month2_proven()
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert len(fake.charges()) == 1 and any("declined" in w for w in p.warnings)
    [mail] = sent
    assert mail["subject"] == selfserve.DECLINED_SUBJECT == "Your card was declined: nothing was charged"
    text = _text(mail["blocks"])
    assert "so your card was due that month's $1,000. Your bank declined it, so nothing was charged." in text
    assert "I try the card again once a day until" in text

    # the same day: no second try, no second letter
    operator.Pass(db, send=True, dry=False).golive()
    assert len(fake.charges()) == 1 and len(sent) == 1

    # a later day: tried again; the card still fails, still one letter
    _events(db, golive.DECLINED_EVENT)[0]["payload"]["at"] = _iso(NOW - timedelta(days=1))
    operator.Pass(db, send=True, dry=False).golive()
    assert len(fake.charges()) == 2 and len(sent) == 1

    # RETRY_DAYS after the first decline: the plan ends, nothing charged, no Stripe call
    for e in _events(db, golive.DECLINED_EVENT):
        e["payload"]["at"] = _iso(NOW - timedelta(days=golive.RETRY_DAYS, hours=1))
    operator.Pass(db, send=True, dry=False).golive()
    assert len(fake.charges()) == 2 and db.rows("clients")[0]["status"] == "churned"
    assert golive.declined_out(db, "c1")
    subject, blocks = billing.self_serve_exit_letter(None, (None, []), charged=True,
                                                     declined_days=golive.RETRY_DAYS)
    assert subject == selfserve.DECLINED_OUT_SUBJECT
    assert "Nothing more is charged to your card." in _text(blocks)


def test_a_dry_pass_asks_stripe_nothing_and_says_what_it_would_do(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _month2_proven()
    p = operator.Pass(db, send=True, dry=True)
    p.golive()
    assert fake.calls == [] and db.writes == []
    [said] = p.notes
    assert said.startswith("[dry] Cool Air Co: the calls of month 2") and "would charge $1,000" in said


def test_without_the_stripe_key_a_proven_month_waits_and_nothing_is_charged(monkeypatch):
    monkeypatch.delenv("STRIPE_SECRET_KEY")
    db = _month2_proven()
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert any("STRIPE_SECRET_KEY" in w and "Nothing was charged" in w for w in p.warnings)
    assert db.writes == []


def test_the_pass_never_charges_blind_when_the_graded_calls_cannot_be_read(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _month2_proven()
    real = db.table

    def table(name):
        if name == "hubris_calls":
            raise RuntimeError("connection reset")
        return real(name)

    db.table = table
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert fake.calls == [] and any("graded calls cannot be read" in w and "Nothing was charged." in w
                                    for w in p.warnings)


def test_the_month_charge_step_runs_before_billing_in_every_pass():
    import inspect
    src = inspect.getsource(operator.run)
    assert src.index("p.golive") < src.index("p.billing")


def test_the_hourly_operator_is_given_every_secret_the_month_charge_path_reads():
    yml = (Path(__file__).resolve().parents[2] / ".github" / "workflows" / "operator.yml").read_text()
    assert "environment: Production" in yml
    head, _, rest = yml.partition("\non:")
    run_step = rest[rest.index("- name: Run the operator"):]
    for name in ("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "RESEND_API_KEY", "STRIPE_SECRET_KEY"):
        assert f"{name}: ${{{{ secrets.{name} }}}}" in run_step, f"{name} reaches the operator"
        assert name in head, f"{name} is named in the workflow's comment"


# -- the exit letter tells the truth about the card --------------------------------------------

def test_the_exit_letter_says_what_the_card_was_charged():
    lines = {}
    for charged in (True, False, None):
        _, blocks = billing.self_serve_exit_letter(None, (None, []), charged=charged)
        lines[charged] = blocks[0]["p"]
    assert lines[True] == "Your Hubricon plan has ended. Your card is not charged again."
    assert lines[False] == "Your Hubricon plan has ended. Your card was not charged, and it will not be."
    assert lines[None] == "Your Hubricon plan has ended. Your card is not charged from here on."


def test_charged_is_read_from_what_stripe_collected_and_never_guessed():
    db = _db(events=[], invoices=[{"client_id": "c1", "amount_paid": 0}])
    assert golive.was_charged(db, "c1") is False
    db = _db(events=[], invoices=[{"client_id": "c1", "amount_paid": 0}, {"client_id": "c1", "amount_paid": 1000}])
    assert golive.was_charged(db, "c1") is True
    assert golive.was_charged(_db(events=[]), "c1") is None                   # no evidence either way
    assert golive.was_charged(_db(events=[]), "c1", _client()) is False       # setup mode, nothing taken
    assert golive.was_charged(_db(events=[]), "c1", _client(stripe_subscription_id="sub_1")) is None


def test_a_first_month_paid_at_signing_or_a_month_charged_counts_as_charged():
    assert golive.was_charged(_db(), "c1", _client()) is True
    db = _db(events=[_paid_note(charged=False),
                     {"client_id": "c1", "kind": golive.MONTH_CHARGED_EVENT, "payload": {"month": 1}}])
    assert golive.was_charged(db, "c1", _client()) is True
    assert golive.was_charged(_db(events=[_paid_note(charged=False)]), "c1", _client()) is False


def test_no_letter_promises_money_back():
    for name in dir(selfserve):
        value = getattr(selfserve, name)
        if isinstance(value, str):
            assert "refunded in full" not in value and "money back" not in value.lower(), name
    assert "refund" not in selfserve.first_call_line().lower()
