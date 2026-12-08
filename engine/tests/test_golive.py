"""Go-live and the money-back promise. Since 6 Dec 2026 (Hagen: "charge on the
call, money back") Checkout charges the first $1,000 at signing and makes no
subscription. That $1,000 is refunded in full, automatically, unless the
dollars proven for the client reach golive.PROVEN_TO_CHARGE_USD within
golive.MONEY_BACK_DAYS of it, or at once when the client cancels before they
do. Proven in time, the $1,000 monthly subscription starts on day 30. A card
saved without paying (setup mode, before 6 Dec 2026), or a first month
refunded, waits as before: the subscription is made, and its first month
charged, once the proven dollars reach the fee. Delivering a call charges
nothing. There is no deadline on that wait. A card declined every day for
golive.RETRY_DAYS is marked expired with nothing charged, and that needs no
Stripe call at all: nothing exists to cancel.

Every path runs on the fake database and a fake Stripe that keeps one
customer's cards and subscriptions. Nothing here reaches Supabase, Stripe or
Resend."""

from hubricon_engine.dates import nopad
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import parse_qsl

import pytest

from hubricon_engine import billing, cli, golive, lifecycle, operator, seal, selfserve
from fakedb import FakeDB

NOW = datetime.now(timezone.utc)
FEE_CENTS = 100000


def _iso(d: datetime) -> str:
    return d.isoformat()


class FakeStripe:
    """One customer, as Stripe would answer for it: the card saved at checkout,
    and whatever subscriptions go-live made."""

    def __init__(self, card="pm_1", default=True, declined=False, fail=None, subs=None, deleted=False, paid=None):
        self.pis = [paid] if paid else []
        self.cards = [card] if card else []
        self.default = card if (card and default) else None
        self.declined, self.fail, self.deleted = declined, fail, deleted
        self.subs = dict(subs or {})
        self.calls = []

    def __call__(self, path, data=None, idempotency_key=None, method=None):
        verb = method or ("POST" if data is not None else "GET")
        self.calls.append((verb, path, data, idempotency_key))
        if self.fail and self.fail in (verb, path.split("?")[0]):
            raise RuntimeError(f"Stripe {path}: HTTP 500 boom")
        base, _, query = path.partition("?")
        if base == "payment_intents" and verb == "GET":
            assert dict(parse_qsl(query))["customer"] == "cus_1"
            return {"data": [dict(p) for p in self.pis]}
        if base == "refunds" and verb == "POST":
            pi = next(p for p in self.pis if p["id"] == data["payment_intent"])
            pi["latest_charge"] = {**pi["latest_charge"],
                                   "amount_refunded": pi["latest_charge"]["amount_refunded"] + data["amount"]}
            return {"id": f"re_{len(self.calls)}", "amount": data["amount"], "status": "succeeded"}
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
        if base == "subscriptions" and verb == "GET":
            assert dict(parse_qsl(query))["customer"] == "cus_1"
            return {"data": list(self.subs.values())}
        if base == "subscriptions" and verb == "POST":
            assert data["customer"] == "cus_1" and data["items[0][price]"] == "price_card"
            assert data["payment_behavior"] == "error_if_incomplete" and data["off_session"] == "true"
            assert data["collection_method"] == "charge_automatically" and data["metadata[hubricon_plan]"] == "self_serve"
            if self.declined:
                raise RuntimeError('Stripe subscriptions: HTTP 402 {"error": {"code": "card_declined"}}')
            sub = {"id": f"sub_{len(self.subs) + 1}", "status": "active", "customer": "cus_1",
                   "default_payment_method": data["default_payment_method"],
                   "metadata": {"hubricon_client_id": data["metadata[hubricon_client_id]"],
                                "hubricon_plan": "self_serve"},
                   "latest_invoice": {"id": "in_1", "status": "paid", "amount_paid": FEE_CENTS}}
            self.subs[sub["id"]] = sub
            return dict(sub)
        if base.startswith("subscriptions/") and verb == "GET":
            return dict(self.subs[base.split("/")[1]])
        raise AssertionError(f"unexpected Stripe call: {verb} {path}")

    def writes(self):
        return [c for c in self.calls if c[0] != "GET"]

    def made(self):
        return [c for c in self.calls if c[:2] == ("POST", "subscriptions")]


def _paid(days_ago=5, refunded=0, pid="pi_1"):
    """The first month as Stripe keeps it: checkout's PaymentIntent, `days_ago` days old."""
    created = int((NOW - timedelta(days=days_ago)).timestamp())
    return {"id": pid, "status": "succeeded", "amount": FEE_CENTS, "amount_received": FEE_CENTS, "created": created,
            "metadata": {"hubricon_charge": "first_month", "hubricon_plan": "self_serve"},
            "latest_charge": {"id": "ch_1", "created": created, "amount_refunded": refunded}}


def _client(**kw):
    base = {"id": "c1", "company_name": "Cool Air Co", "contact_email": "owner@coolair.com", "contact_name": "Ollie",
            "status": "pending", "plan": "self_serve", "platform": "shopify", "monthly_fee_usd": 1000,
            "free_months": 0, "retainer_started_at": _iso(NOW - timedelta(days=2)), "retainer_source": "first_invoice",
            "stripe_customer_id": "cus_1", "stripe_subscription_id": None,
            "exit_trued_up_at": None, "exit_refund_usd": None}
    base.update(kw)
    return base


def _seal_row(directive_id="d1", seq=1, sealed_at=None):
    return {"global_seq": seq, "client_id": "c1", "seq": seq, "entry": "called", "entry_key": f"called:{directive_id}",
            "directive_id": directive_id, "leaf": "ab" * 32, "head": "cd" * 32,
            "sealed_at": _iso(sealed_at or NOW - timedelta(days=1))}


def _move(directive_id="d1", notified=True, when=None, proven=None, measured=None, attribution="direct",
          client_id="c1"):
    """A call on the Record. With `proven`, it has been graded: `proven`
    dollars credited (measured_impact_usd), measured at `measured` (default:
    the day it was delivered), with `attribution` as the grade."""
    when = when or NOW - timedelta(days=1)
    row = {"id": directive_id, "client_id": client_id, "status": "issued", "issued_at": _iso(when),
           "notified_at": _iso(when) if notified else None}
    if proven is not None:
        row.update(measured_impact_usd=proven, measured_at=_iso(measured or when), attribution=attribution)
    return row


def _proven(usd=1000.0, measured=None, directive_id="d1", **kw):
    """A delivered call graded with `usd` proven: by default the whole fee."""
    return _move(directive_id, proven=usd, measured=measured, **kw)


def _db(clients=None, seals=(), moves=(), **tables):
    base = dict(clients=clients or [_client()], record_seals=list(seals), directives=list(moves),
                funnel_events=[], invoices=[], client_emails=[], data_requests=[], record_months=[])
    base.update(tables)
    return FakeDB(**base)


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.setenv(golive.PRICE_ENV, "price_card")
    # Asking whether a first month was paid at signing is a read; anything else fails the test.
    monkeypatch.setattr(billing, "_stripe", lambda *a, **k: {"data": []} if str(a[0]).startswith("payment_intents?")
                        and len(a) == 1 else pytest.fail(f"no Stripe call expected: {a}"))


def _stripe(monkeypatch, **kw) -> FakeStripe:
    fake = FakeStripe(**kw)
    monkeypatch.setattr(billing, "_stripe", fake)
    return fake


# -- the constants ----------------------------------------------------------------------------

def test_the_constants_are_the_numbers_checkout_and_the_buyer_are_told():
    js = (Path(__file__).resolve().parents[2] / "lib" / "checkout.js").read_text()
    assert "DEADLINE" not in js and not hasattr(golive, "DEADLINE_DAYS"), "there is no deadline"
    assert golive.PROVEN_TO_CHARGE_USD == 1000 == golive.FEE_USD, "kept, and charged monthly, once the fee is proven"
    assert golive.MONEY_BACK_DAYS == 30 and "export const MONEY_BACK_DAYS = 30;" in js, "the same 30 days"
    agent = (Path(__file__).resolve().parents[2] / "lib" / "agent.js").read_text()
    # a call is graded over the 30 days after it, so the first 30 days' calls are decided by day 75 at the latest
    assert "export const MEASURE_AFTER_DAYS = 30;" in agent and "export const GRADED_OVER_DAYS = 30;" in js
    assert "export const STOP_WINDOW_HOURS = 24;" in agent
    assert golive.MONEY_BACK_LAST_DAY == 75 == golive.MONEY_BACK_DAYS + 1 + 30 + 14
    assert "export const MONEY_BACK_LAST_DAY = 75;" in js
    assert golive.CALL_DONE == ("landed", "missed", "stopped") and 'DONE = ["landed", "missed", "stopped"]' in agent
    assert golive.WAITING == "pending" and golive.WAITING_LABEL.startswith("not on monthly billing yet")
    assert 'mode: "payment"' in js and 'setup_future_usage: "off_session"' in js, \
        "Checkout charges the first month, saves the card and makes no subscription"
    assert billing.FIRST_MONTH == "first_month" and 'FIRST_MONTH = "first_month"' in js
    assert "trial_period_days" not in js and "trial_end" not in js, "no trial exists that could charge"
    assert f'"{golive.PRICE_ENV}"' in js, "go-live's price is the one the pay button requires"


# -- go-live fires once $1,000 is PROVEN, never on a call alone --------------------------------

def test_nothing_on_the_record_is_not_proven_and_nothing_is_written_in_stripe(monkeypatch):
    fake = _stripe(monkeypatch)
    res = golive.go_live(_db(), _client())
    assert res["status"] == "not_proven" and res["charged"] is False and res["proven_usd"] == 0
    assert "$0.00 proven so far" in res["detail"] and "once $1,000 is proven" in res["detail"]
    assert "Nothing was charged." in res["detail"]
    # Stripe is only asked whether a first month was paid at signing
    assert [p.split("?")[0] for _, p, *_ in fake.calls] == ["payment_intents"] and fake.writes() == []


def test_a_delivered_call_charges_nothing_until_its_dollars_are_proven(monkeypatch):
    # Sealed and delivered, sealed and not delivered, or graded with nothing yet
    # measured: none of them charges the card.
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_move(), _move("d2", notified=False)])
    assert golive.proven_total(db, _client()) == {"usd": 0, "crossed_at": None, "directive_id": None}
    res = golive.go_live(db, _client())
    assert res["status"] == "not_proven" and res["charged"] is False and fake.writes() == []


def test_below_a_thousand_proven_is_refused_and_the_call_that_reaches_it_charges_exactly_once(monkeypatch):
    fake = _stripe(monkeypatch)
    first, second = NOW - timedelta(days=1, hours=2), NOW - timedelta(days=1)
    db = _db(seals=[_seal_row()], moves=[_proven(600, measured=first)])
    res = golive.go_live(db, _client(), now=NOW)
    assert res["status"] == "not_proven" and res["proven_usd"] == 600 and fake.writes() == []
    assert "$600.00 proven so far" in res["detail"] and db.writes == []

    db.rows("directives").append(_proven(400, measured=second, directive_id="d2"))
    total = golive.proven_total(db, _client())
    assert total["usd"] == 1000 and total["directive_id"] == "d2", "the call that took it to $1,000"
    assert total["crossed_at"] == second
    assert golive.go_live(db, _client(), now=NOW)["status"] == "live" and len(fake.made()) == 1
    again = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert again["status"] == "already_live" and len(fake.made()) == 1, "charged once"


def test_only_graded_positive_dollars_measured_since_the_card_was_saved_count(monkeypatch):
    # A client who left and paid again: dollars measured before this card was
    # saved are not this wait's. Unmeasurable grades, losses and calls with no
    # measurement add nothing.
    fake = _stripe(monkeypatch)
    saved = NOW - timedelta(days=2)
    old = NOW - timedelta(days=40)
    db = _db(moves=[_proven(5000, measured=old, directive_id="d_old", when=old),
                    _proven(5000, directive_id="d_unmeasurable", attribution="unmeasurable"),
                    _proven(-300, directive_id="d_loss"),
                    _proven(0, directive_id="d_zero"),
                    _move("d_open"),
                    _proven(999.99, directive_id="d_real")])
    client = _client(retainer_started_at=_iso(saved))
    assert golive.proven_total(db, client) == {"usd": 999.99, "crossed_at": None, "directive_id": None}
    assert golive.go_live(db, client)["status"] == "not_proven" and fake.writes() == []


def _hubris(call_id, state, cents, measured, client_id="c1"):
    """One of Hubris's calls as public.hubris_calls holds it (lib/agent.js): graded, it carries credited_cents and measured.at."""
    call = {"credited_cents": cents, "measured": {"at": _iso(measured), "says": "an invented grade"} if measured else None}
    return {"id": call_id, "client_id": client_id, "state": state, "call": call}


def test_hubris_s_graded_calls_are_proven_dollars_too(monkeypatch):
    # A distributor's calls are Hubris's (docs/build/SPEC.md 7.5, 7.7): the hourly pass counts what the landed ones
    # credited, measured since the card was saved, alongside the engine's own directives. A missed call counts nothing,
    # even when it carries the little it made under its range.
    fake = _stripe(monkeypatch)
    saved = NOW - timedelta(days=40)
    first, second = NOW - timedelta(days=3), NOW - timedelta(days=1)
    calls = [_hubris("h-old", "landed", 90000, NOW - timedelta(days=60)),       # before this card: not this wait's
             _hubris("h-due", "due", None, None), _hubris("h-out", "out", None, None),
             _hubris("h-stopped", "stopped", None, None), _hubris("h-nothing", "missed", 0, first),
             _hubris("h-under", "missed", 12100, first),
             _hubris("h-other", "landed", 90000, first, client_id="c2"),         # another client's
             _hubris("h-1", "landed", 49900, first), _hubris("h-2", "landed", 50100, second)]
    db = _db(hubris_calls=calls, moves=[])
    client = _client(retainer_started_at=_iso(saved))
    total = golive.proven_total(db, client)
    assert total == {"usd": 1000.0, "crossed_at": second, "directive_id": "h-2"}
    assert golive.go_live(db, client, now=NOW)["status"] == "live" and len(fake.made()) == 1


def test_directives_and_hubris_calls_add_up_in_the_order_they_were_measured(monkeypatch):
    _stripe(monkeypatch)
    early, late = NOW - timedelta(days=5), NOW - timedelta(days=2)
    db = _db(moves=[_proven(600, measured=early)], hubris_calls=[_hubris("h-1", "landed", 40000, late)])
    assert golive.proven_total(db, _client(retainer_started_at=_iso(NOW - timedelta(days=10)))) ==         {"usd": 1000.0, "crossed_at": late, "directive_id": "h-1"}


def _setup(minutes=5, hourly=20, client_id="c1"):
    """The owner's setup as hubris_inputs keeps it, with the two order-entry numbers agreed at setup."""
    entry = {k: v for k, v in (("minutes_per_order", minutes), ("hourly_usd", hourly)) if v is not None}
    return {"client_id": client_id, "kind": "setup", "rows": {"business": "Henderson Supply", "order_entry": entry}}


def _order(number, placed, note=None, standing_id=None, client_id="c1"):
    """An order in public.hubris_orders: placed on the ordering page by a buyer unless it says otherwise."""
    return {"id": f"o{number}", "number": number, "client_id": client_id, "account": "Joe's Diner", "placed_at": _iso(placed),
            "note": note, "standing_id": standing_id, "total_cents": 18000}


def test_hours_saved_on_the_ordering_page_count_toward_the_thousand_as_the_terms_say(monkeypatch):
    # terms.html, "What counts toward the first": each order a buyer places on the ordering page credits the minutes an
    # order takes by hand at the owner's hourly cost (docs/build/SPEC.md 7.2). An order Hubris typed from a message, a
    # standing order's run, another client's order and one placed before the card was saved credit nothing.
    _stripe(monkeypatch)
    saved = NOW - timedelta(days=10)
    orders = [_order(1001, NOW - timedelta(days=3)), _order(1002, NOW - timedelta(days=2)),
              _order(1003, NOW - timedelta(days=2), note=golive.TYPED_NOTE),
              _order(1004, NOW - timedelta(days=1), standing_id="s1"),
              _order(1005, NOW - timedelta(days=1), client_id="c2"),
              _order(1000, NOW - timedelta(days=20))]
    db = _db(hubris_orders=orders, hubris_inputs=[_setup(minutes=6, hourly=30), _setup(minutes=60, hourly=500, client_id="c2")])
    client = _client(retainer_started_at=_iso(saved))
    assert golive.hours_saved(db, client, start=saved) == [(NOW - timedelta(days=3), 3.0, "order 1001"), (NOW - timedelta(days=2), 3.0, "order 1002")]
    assert golive.proven_total(db, client) == {"usd": 6.0, "crossed_at": None, "directive_id": None}
    # with a landed call it adds up, and the order that takes the total to $1,000 is the one named
    db = _db(hubris_orders=orders, hubris_inputs=[_setup(minutes=6, hourly=30)],
             hubris_calls=[_hubris("h-1", "landed", 99700, NOW - timedelta(days=4))])
    assert golive.proven_total(db, client) == {"usd": 1003.0, "crossed_at": NOW - timedelta(days=3), "directive_id": "order 1001"}
    # no hourly cost given at setup: nothing is assumed
    db = _db(hubris_orders=orders, hubris_inputs=[_setup(hourly=None)])
    assert golive.hours_saved(db, client) == [] and golive.proven_total(db, client)["usd"] == 0.0


def test_hours_saved_in_the_first_thirty_days_count_toward_keeping_the_first_month(monkeypatch):
    _stripe(monkeypatch, paid=_paid(days_ago=31))
    paid = NOW - timedelta(days=31)
    orders = [_order(1001, paid + timedelta(days=2)), _order(1002, paid + timedelta(days=29)),
              _order(1003, paid + timedelta(days=30, hours=1))]          # after the thirty days: not the first month's
    db = _db(clients=[_signed(31)], hubris_orders=orders, hubris_inputs=[_setup(minutes=5, hourly=24)])
    proof = golive.month_one_proof(db, db.rows("clients")[0], {"paid_at": paid})
    assert proof["usd"] == 4.0 and proof["pending"] == 0 and proof["crossed_at"] is None


def test_the_typed_order_note_is_the_one_the_owner_app_writes():
    # the engine skips orders Hubris typed by their note, so the note it looks for must be the one lib/defense.js names
    js = (Path(__file__).resolve().parents[2] / "lib" / "defense.js").read_text(encoding="utf-8")
    assert f'export const TYPED_NOTE = "{golive.TYPED_NOTE}";' in js


def test_hubris_s_calls_that_cannot_be_read_are_never_taken_for_nothing_proven(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(moves=[])
    real = db.table

    def table(name):
        if name == "hubris_calls":
            raise RuntimeError('relation "public.hubris_calls" does not exist')
        return real(name)

    db.table = table
    with pytest.raises(RuntimeError):
        golive.proven_total(db, _client())
    assert golive.go_live(db, _client())["status"] == "record_unreadable" and fake.calls == []


def test_a_record_that_cannot_be_read_is_never_taken_for_nothing_proven(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_proven()])
    real = db.table

    def table(name):
        if name == "directives":
            raise RuntimeError('relation "public.directives" does not exist')
        return real(name)

    db.table = table
    with pytest.raises(RuntimeError):
        golive.proven_total(db, _client())
    res = golive.go_live(db, _client())
    assert res["status"] == "record_unreadable" and res["charged"] is False and fake.calls == []


def test_not_the_card_plan_not_waiting_or_no_card_is_refused_without_a_charge(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_proven()])
    assert golive.go_live(db, _client(plan="retainer"))["status"] == "not_card"
    assert golive.go_live(db, _client(status="churned"))["status"] == "not_waiting"
    assert golive.go_live(db, _client(stripe_customer_id=None))["status"] == "no_card"
    assert fake.calls == []


def test_there_is_no_deadline_a_thousand_proven_long_after_checkout_still_goes_live(monkeypatch):
    started = NOW - timedelta(days=60)
    fake = _stripe(monkeypatch)
    late = NOW - timedelta(days=2)                              # 58 days after checkout
    db = _db(clients=[_client(retainer_started_at=_iso(started))], seals=[_seal_row(sealed_at=late)],
             moves=[_proven(when=late)])
    res = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "live" and res["charged"] is True and len(fake.made()) == 1


def test_go_live_makes_the_subscription_on_the_saved_card_and_charges_the_first_thousand_once(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_proven()])
    res = golive.go_live(db, _client(), now=NOW)
    assert res["status"] == "live" and res["charged"] is True and res["amount_paid_usd"] == 1000
    [(verb, path, data, key)] = fake.made()
    assert data["default_payment_method"] == "pm_1" and data["metadata[hubricon_client_id]"] == "c1"
    assert key == f"golive-c1-{NOW.date().isoformat()}", "one idempotency key per client and day"
    row = db.rows("clients")[0]
    assert row["status"] == "active" and row["stripe_subscription_id"] == "sub_1"
    [event] = db.rows("funnel_events")
    assert event["kind"] == golive.GOLIVE_EVENT and event["payload"]["amount_paid_usd"] == 1000
    assert event["payload"]["directive_id"] == "d1" and event["payload"]["via"] == "cli"
    assert event["payload"]["proven_usd"] == 1000 == res["proven_usd"]
    assert lifecycle.ts(event["payload"]["proven_at"]) == \
        lifecycle.ts(db.rows("directives")[0]["measured_at"]), "the charge logs when $1,000 was proven"
    assert "with $1,000.00 proven: $1,000 charged" in res["detail"]

    # Asked again: the row holds the subscription, Stripe says it is live, nothing more is made.
    again = golive.go_live(db, db.rows("clients")[0])
    assert again["status"] == "already_live" and len(fake.made()) == 1


def test_go_live_run_after_the_day_of_proof_still_charges_and_the_record_names_both_days(monkeypatch):
    # `hubricon golive` run three days after the $1,000 was proven charges that
    # day; the event and the line say the charge day, the day of proof and the gap.
    fake = _stripe(monkeypatch)
    proven = NOW - timedelta(days=3)
    db = _db(seals=[_seal_row(sealed_at=proven)], moves=[_proven(when=proven)])
    res = golive.go_live(db, _client(retainer_started_at=_iso(NOW - timedelta(days=5))), now=NOW)
    assert res["status"] == "live" and res["charged"] is True and len(fake.made()) == 1
    [event] = db.rows("funnel_events")
    assert event["payload"]["charged_on"] == NOW.date().isoformat() == res["charged_on"]
    assert event["payload"]["proven_on"] == proven.date().isoformat() == res["proven_on"]
    assert event["payload"]["days_after_proven"] == 3 == res["days_after_proven"]
    assert (f"$1,000 charged today, {nopad(NOW):%b %-d}, 3 days after the first $1,000 was proven on "
            f"{nopad(proven):%b %-d}") in res["detail"]


def test_go_live_on_the_day_of_proof_says_it_was_that_day():
    same = golive.charge_dates(NOW.isoformat(), NOW)
    assert same == {"charged_on": NOW.date().isoformat(), "proven_on": NOW.date().isoformat(),
                    "days_after_proven": 0}
    assert golive.charge_dates(None, NOW) == {"charged_on": NOW.date().isoformat(), "proven_on": None,
                                              "days_after_proven": None}
    assert golive.when_charged(NOW, NOW) == f"today, {nopad(NOW):%b %-d}, the day the first $1,000 was proven"
    assert golive.when_charged(NOW - timedelta(days=1), NOW).endswith(
        f"1 day after the first $1,000 was proven on {nopad(NOW - timedelta(days=1)):%b %-d}")


def test_hubricon_golive_help_says_it_charges_once_a_thousand_is_proven_and_names_the_day_it_runs():
    text = cli.GOLIVE_HELP
    assert "once $1,000 is proven on the client's own files" in text
    assert "There is no deadline." in text
    assert "This command charges on the day it is run, which can be later than the day the total reached $1,000" in text
    assert "charged_on, proven_on and days_after_proven" in text
    assert "delivered" not in text and "14 days" not in text, "the old rule is gone from the help"


def test_the_hourly_operator_is_given_every_secret_the_go_live_path_reads():
    # N1: without STRIPE_CHECKOUT_PRICE_ID every operator go-live refused with
    # no_price, so a store client was never charged. Each secret the go-live path
    # reads is passed from the Production environment and named in the comment.
    yml = (Path(__file__).resolve().parents[2] / ".github" / "workflows" / "operator.yml").read_text()
    assert "environment: Production" in yml
    head, _, rest = yml.partition("\non:")
    run_step = rest[rest.index("- name: Run the operator"):]
    for name in ("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "RESEND_API_KEY", "STRIPE_SECRET_KEY",
                 golive.PRICE_ENV):
        assert f"{name}: ${{{{ secrets.{name} }}}}" in run_step, f"{name} reaches the operator"
        assert name in head, f"{name} is named in the workflow's comment"
    assert golive.PRICE_ENV == "STRIPE_CHECKOUT_PRICE_ID"


def test_a_subscription_already_made_is_found_and_never_made_twice(monkeypatch):
    # go-live made it, then the row write was lost: the next go-live finds it in Stripe.
    fake = _stripe(monkeypatch, subs={"sub_9": {"id": "sub_9", "status": "active",
                                                  "metadata": {"hubricon_client_id": "c1"}}})
    db = _db(seals=[_seal_row()], moves=[_proven()])
    res = golive.go_live(db, _client())
    assert res["status"] == "already_live" and fake.made() == []
    assert db.rows("clients")[0]["stripe_subscription_id"] == "sub_9" and db.rows("funnel_events") == []


def test_the_default_card_is_used_and_a_customer_card_is_the_fallback(monkeypatch):
    fake = _stripe(monkeypatch, card="pm_only", default=False)
    db = _db(seals=[_seal_row()], moves=[_proven()])
    assert golive.go_live(db, _client())["status"] == "live"
    assert fake.made()[0][2]["default_payment_method"] == "pm_only"


def test_no_saved_card_or_a_deleted_customer_charges_nothing(monkeypatch):
    for kw in ({"card": None}, {"deleted": True}):
        fake = _stripe(monkeypatch, **kw)
        res = golive.go_live(_db(seals=[_seal_row()], moves=[_proven()]), _client())
        assert res["status"] == "no_card" and res["charged"] is False and fake.made() == [], kw


def test_without_the_price_nothing_is_charged(monkeypatch):
    monkeypatch.delenv(golive.PRICE_ENV)
    fake = _stripe(monkeypatch)
    res = golive.go_live(_db(seals=[_seal_row()], moves=[_proven()]), _client())
    assert res["status"] == "no_price" and fake.writes() == []


def test_a_declined_card_makes_nothing_is_logged_and_says_when_it_is_tried_again(monkeypatch):
    fake = _stripe(monkeypatch, declined=True)
    db = _db(seals=[_seal_row()], moves=[_proven()])
    res = golive.go_live(db, _client(), now=NOW)
    assert res["status"] == "declined" and res["charged"] is False
    assert fake.subs == {} and db.rows("clients")[0]["status"] == "pending"
    assert db.rows("clients")[0]["stripe_subscription_id"] is None
    [event] = db.rows("funnel_events")
    assert event["kind"] == golive.DECLINED_EVENT
    assert golive.declines(db, "c1") == [datetime.fromisoformat(NOW.isoformat())]
    assert f"until {nopad(NOW + timedelta(days=golive.RETRY_DAYS)):%b %-d}" in res["detail"]
    assert "No subscription was made and nothing was charged." in res["detail"]


def test_a_stripe_failure_charges_nothing_and_says_a_rerun_is_the_same_request(monkeypatch):
    _stripe(monkeypatch, fail="POST")
    db = _db(seals=[_seal_row()], moves=[_proven()])
    res = golive.go_live(db, _client())
    assert res["status"] == "stripe_error" and "charges once at most" in res["detail"]
    assert db.rows("funnel_events") == [] and db.rows("clients")[0]["status"] == "pending"


def test_a_dry_go_live_writes_nothing_in_stripe_or_the_database(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_proven()])
    res = golive.go_live(db, _client(), dry=True)
    assert res["status"] == "dry" and fake.writes() == [] and db.rows("clients")[0]["status"] == "pending"
    assert db.rows("funnel_events") == []


def test_a_row_that_lags_stripe_is_brought_in_step_without_a_charge(monkeypatch):
    fake = _stripe(monkeypatch, subs={"sub_1": {"id": "sub_1", "status": "active"}})
    db = _db(clients=[_client(stripe_subscription_id="sub_1")])
    assert golive.go_live(db, db.rows("clients")[0])["status"] == "already_live"
    assert db.rows("clients")[0]["status"] == "active" and fake.writes() == []


# -- no deadline: only a card declined every day ends the wait, with no Stripe call -------------

def test_no_deadline_ends_a_wait_and_only_a_declined_card_is_marked_expired_with_no_stripe_call(monkeypatch):
    monkeypatch.delenv("STRIPE_SECRET_KEY")                    # marking it needs no key
    started = NOW - timedelta(days=56)
    db = _db(clients=[_client(retainer_started_at=_iso(started))])
    # The old 14-day deadline is gone: however long ago the card was saved, it is not due.
    old = golive.expire(db, db.rows("clients")[0], reason="no_call", now=NOW)
    assert old["status"] == "not_due" and old["charged"] is False and "there is no deadline" in old["detail"]
    assert db.writes == [] and db.rows("clients")[0]["status"] == "pending"

    res = golive.expire(db, db.rows("clients")[0], now=NOW)    # reason="declined" is the default
    assert res["status"] == "declined_out" and res["charged"] is False
    assert db.rows("clients")[0]["status"] == "churned"
    assert golive.declined_out(db, "c1")
    assert "No subscription was made and nothing was charged" in res["detail"]
    # A dry run, not waiting, or with a subscription: nothing is marked.
    fresh = _db()
    assert golive.expire(fresh, _client(), dry=True, now=NOW)["status"] == "dry"
    assert golive.expire(fresh, _client(stripe_subscription_id="sub_1"), now=NOW)["status"] == "not_waiting"
    assert golive.expire(fresh, _client(plan="retainer"), now=NOW)["status"] == "not_card"
    assert fresh.writes == []


# -- the command line -------------------------------------------------------------------------

def _run(monkeypatch, cmd, db, **args):
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    monkeypatch.setattr(cli.dbmod, "resolve_client", lambda _db, ident: {
        k: v for k, v in db.rows("clients")[0].items() if k in ("id", "company_name", "contact_email", "status")})
    cmd(SimpleNamespace(client="owner@coolair.com", **args))


def test_hubricon_golive_refuses_below_a_thousand_proven_and_charges_once_at_it(monkeypatch, capsys):
    fake = _stripe(monkeypatch)
    for db, said in ((_db(), "$0.00 proven so far"),
                     (_db(seals=[_seal_row()], moves=[_move()]), "$0.00 proven so far"),
                     (_db(seals=[_seal_row()], moves=[_proven(999)]), "$999.00 proven so far")):
        with pytest.raises(SystemExit) as stop:
            _run(monkeypatch, cli.cmd_golive, db, dry=False)
        out = capsys.readouterr().out
        assert stop.value.code == 1 and said in out and "Nothing was charged." in out
    assert fake.writes() == []

    db = _db(seals=[_seal_row()], moves=[_proven()])
    _run(monkeypatch, cli.cmd_golive, db, dry=False)
    assert "went live with $1,000.00 proven: $1,000 charged" in capsys.readouterr().out
    assert len(fake.made()) == 1 and db.rows("clients")[0]["status"] == "active"


def test_hubricon_golive_without_the_stripe_key_charges_nothing(monkeypatch):
    monkeypatch.delenv("STRIPE_SECRET_KEY")
    with pytest.raises(SystemExit) as stop:
        _run(monkeypatch, cli.cmd_golive, _db(seals=[_seal_row()], moves=[_proven()]), dry=False)
    assert "Nothing was charged." in str(stop.value.code)


def test_hubricon_cancel_before_go_live_removes_the_card_and_nothing_is_charged(monkeypatch, capsys):
    fake = _stripe(monkeypatch)
    db = _db()
    _run(monkeypatch, cli.cmd_cancel, db, emailed=None)
    assert [(v, p) for v, p, *_ in fake.writes()] == [("POST", "payment_methods/pm_1/detach")]
    assert fake.cards == [] and fake.made() == []
    assert db.rows("clients")[0]["status"] == "churned"
    assert any(e["kind"] == golive.CANCELLED_EVENT for e in db.rows("funnel_events"))
    out = capsys.readouterr().out
    assert "not on monthly billing yet, so nothing more is charged" in out and "1 saved card(s) removed" in out
    assert "paid nothing at signing" in out                    # a card saved before 6 Dec 2026: nothing to refund


def test_hubricon_clients_says_who_is_waiting_for_their_first_thousand_proven(monkeypatch, capsys):
    db = _db(clients=[_client(created_at="1"), _client(id="c2", status="active", created_at="2",
                                                        contact_email="live@x.com")])
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    cli.cmd_clients(SimpleNamespace())
    lines = capsys.readouterr().out.splitlines()
    assert lines[0].endswith(f"({golive.WAITING_LABEL})") and "monthly billing" not in lines[1]


# -- the operator's pass: go-live once $1,000 is proven, never a deadline ----------------------

def _mail(monkeypatch):
    sent = []

    def fake(db, client, kind, ref_id, subject, blocks, send, **_kw):
        if not send or db.table("client_emails").select("id").eq("client_id", client["id"]).eq("kind", kind) \
                .eq("ref_id", str(ref_id)).execute().data:
            return False
        sent.append({"kind": kind, "subject": subject, "blocks": blocks})
        db.table("client_emails").insert({"client_id": client["id"], "kind": kind, "ref_id": str(ref_id)}).execute()
        return True

    monkeypatch.setattr(cli, "_send_client_email", fake)
    monkeypatch.setattr(operator, "email_configured", lambda: True)
    return sent


def _text(blocks) -> str:
    return " ".join(b.get("p", "") + " ".join(b.get("ol", [])) + b.get("button", "") for b in blocks)


def test_the_pass_charges_a_waiting_client_once_their_proven_dollars_reach_a_thousand(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_proven()])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert db.rows("clients")[0]["status"] == "active" and len(fake.made()) == 1
    assert any("went live with $1,000.00 proven" in n for n in p.notes) and p.warnings == []
    event = db.rows("funnel_events")[0]["payload"]
    assert event["via"] == "operator" and event["directive_id"] == "d1" and event["proven_usd"] == 1000
    operator.Pass(db, send=True, dry=False).golive()           # no longer waiting: nothing more
    assert len(fake.made()) == 1


def test_the_pass_leaves_a_client_below_a_thousand_proven_alone(monkeypatch):
    # A delivered call, one not delivered, and $999.99 proven: the card waits.
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_move(notified=False), _proven(999.99, directive_id="d2")])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert fake.writes() == [] and p.notes == [] and p.warnings == [] and db.writes == []
    assert db.rows("clients")[0]["status"] == "pending"


def test_a_waiting_client_with_nothing_proven_however_long_after_checkout_is_left_alone(monkeypatch):
    # No deadline: no Stripe key, no call and two months since the card was saved,
    # and the pass neither charges nor expires nor writes anything.
    monkeypatch.delenv("STRIPE_SECRET_KEY")
    started = NOW - timedelta(days=60)
    sent = _mail(monkeypatch)
    db = _db(clients=[_client(retainer_started_at=_iso(started))])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert db.rows("clients")[0]["status"] == "pending" and db.writes == []
    assert p.notes == [] and p.warnings == [] and sent == []
    assert not golive.declined_out(db, "c1")


def test_a_thousand_proven_twenty_days_after_checkout_is_charged_not_expired(monkeypatch):
    started = NOW - timedelta(days=20)
    fake = _stripe(monkeypatch)
    late = NOW - timedelta(days=1)
    db = _db(clients=[_client(retainer_started_at=_iso(started))], seals=[_seal_row(sealed_at=late)],
             moves=[_proven(when=late)])
    operator.Pass(db, send=True, dry=False).golive()
    assert len(fake.made()) == 1 and db.rows("clients")[0]["status"] == "active"


def test_a_declined_go_live_is_told_once_tried_daily_and_expired_after_the_retry_days(monkeypatch):
    sent = _mail(monkeypatch)
    fake = _stripe(monkeypatch, declined=True)
    db = _db(seals=[_seal_row()], moves=[_proven()])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert db.rows("clients")[0]["status"] == "pending" and len(fake.made()) == 1
    assert any("declined" in w for w in p.warnings)
    [mail] = sent
    assert mail["subject"] == selfserve.DECLINED_SUBJECT == "Your card was declined: nothing was charged"
    text = _text(mail["blocks"])
    assert "Your Record has proven $1,000 for you, so your card was due its first $1,000 charge." in text
    assert "Your bank declined it, so nothing was charged." in text
    assert "I try the card again once a day until" in text

    # The same day: no second try, no second letter.
    operator.Pass(db, send=True, dry=False).golive()
    assert len(fake.made()) == 1 and len(sent) == 1

    # A later day: tried again; the card still fails, still one letter.
    db.rows("funnel_events")[0]["payload"]["at"] = _iso(NOW - timedelta(days=1))
    operator.Pass(db, send=True, dry=False).golive()
    assert len(fake.made()) == 2 and len(sent) == 1

    # RETRY_DAYS after the first decline: expired, nothing charged, no Stripe call.
    for e in db.rows("funnel_events"):
        e["payload"]["at"] = _iso(NOW - timedelta(days=golive.RETRY_DAYS, hours=1))
    operator.Pass(db, send=True, dry=False).golive()
    assert len(fake.made()) == 2 and db.rows("clients")[0]["status"] == "churned"
    assert golive.declined_out(db, "c1")
    subject, blocks = billing.self_serve_exit_letter(None, (None, []), charged=False,
                                                     declined_days=golive.RETRY_DAYS)
    assert subject == selfserve.DECLINED_OUT_SUBJECT
    assert "Your card was not charged, and it will not be." in _text(blocks)


def test_a_dry_pass_asks_stripe_nothing_and_says_what_it_would_do(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(clients=[_client(), _client(id="c2", contact_email="late@x.com", stripe_customer_id="cus_2",
                                         retainer_started_at=_iso(NOW - timedelta(days=30)))],
             seals=[_seal_row()], moves=[_proven()])
    p = operator.Pass(db, send=True, dry=True)
    p.golive()
    assert fake.calls == [] and all(c["status"] == "pending" for c in db.rows("clients")) and db.writes == []
    [said] = p.notes                                            # c1 only: c2, nothing proven, waits unmentioned
    assert said.startswith("[dry] Cool Air Co: $1,000.00 proven") and "settle any first month paid at signing" in said
    assert "1 day after the first $1,000 was proven on" in said    # proven yesterday (_proven's default)
    assert not any("expired" in n for n in p.notes + p.warnings)


def test_a_dry_pass_without_the_card_price_says_go_live_would_refuse(monkeypatch):
    monkeypatch.delenv(golive.PRICE_ENV)
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_proven()])
    p = operator.Pass(db, send=True, dry=True)
    p.golive()
    assert fake.calls == [] and db.writes == []
    assert any(golive.PRICE_ENV in w and "no_price" in w for w in p.warnings)
    assert not any("would make" in n for n in p.notes)


def test_without_the_stripe_key_a_thousand_proven_waits_and_nothing_is_charged(monkeypatch):
    monkeypatch.delenv("STRIPE_SECRET_KEY")
    db = _db(seals=[_seal_row()], moves=[_proven()])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert any("$1,000.00 proven" in w and "STRIPE_SECRET_KEY" in w and "Nothing was charged" in w
               for w in p.warnings)
    assert db.rows("clients")[0]["status"] == "pending"


def test_the_pass_never_charges_blind_when_the_graded_calls_cannot_be_read(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_proven()])
    real = db.table

    def table(name):
        if name == "directives":
            raise RuntimeError("connection reset")
        return real(name)

    db.table = table
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert fake.calls == [] and db.rows("clients")[0]["status"] == "pending"
    assert any("graded calls cannot be read" in w and "Nothing was charged." in w for w in p.warnings)


def test_the_go_live_step_runs_before_billing_in_every_pass():
    import inspect
    src = inspect.getsource(operator.run)
    assert src.index("p.golive") < src.index("p.billing")


# -- the exit letter tells the truth about the card --------------------------------------------

def test_the_exit_letter_says_what_the_card_was_charged():
    lines = {}
    for charged in (True, False, None):
        _, blocks = billing.self_serve_exit_letter(None, (None, []), charged=charged)
        lines[charged] = blocks[0]["p"]
    assert lines[True] == "Your Hubricon subscription has ended. Your card is not charged again."
    assert lines[False] == "Your Hubricon subscription has ended. Your card was not charged, and it will not be."
    assert lines[None] == "Your Hubricon subscription has ended. Your card is not charged from here on."


def test_charged_is_read_from_what_stripe_collected_and_never_guessed():
    db = _db(invoices=[{"client_id": "c1", "amount_paid": 0}])
    assert golive.was_charged(db, "c1") is False
    db = _db(invoices=[{"client_id": "c1", "amount_paid": 0}, {"client_id": "c1", "amount_paid": 1000}])
    assert golive.was_charged(db, "c1") is True
    assert golive.was_charged(_db(), "c1") is None                     # no evidence either way
    # Setup mode: a row that never had a subscription was never charged.
    assert golive.was_charged(_db(), "c1", _client()) is False
    assert golive.was_charged(_db(), "c1", _client(stripe_subscription_id="sub_1")) is None


def test_a_first_month_paid_at_signing_counts_as_charged():
    db = _db(funnel_events=[{"client_id": "c1", "kind": "self_serve_paid", "payload": {"charged": True}}])
    assert golive.was_charged(db, "c1", _client()) is True
    # a card saved in setup mode, before 6 Dec 2026: its note says nothing was taken
    db = _db(funnel_events=[{"client_id": "c1", "kind": "self_serve_paid", "payload": {"outcome": "create"}}])
    assert golive.was_charged(db, "c1", _client()) is False


def test_the_exit_letter_says_the_first_month_was_refunded():
    _, blocks = billing.self_serve_exit_letter(None, (None, []), charged=True, refunded=True)
    assert blocks[0]["p"] == ("Your Hubricon subscription has ended. Your first $1,000 is refunded in full to the "
                              "card it came from, and your card is not charged again.")


# -- the money-back promise: the first $1,000 is charged at signing ------------------------------

def _signed(days_ago, **kw):
    return _client(retainer_started_at=_iso(NOW - timedelta(days=days_ago)), **kw)


def test_a_first_month_inside_its_thirty_days_waits_and_nothing_is_charged_or_refunded(monkeypatch):
    fake = _stripe(monkeypatch, paid=_paid(days_ago=10))
    db = _db(clients=[_signed(10)])
    res = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "month_one" and res["charged"] is False and fake.writes() == []
    assert "paid $1,000 for its first month" in res["detail"] and "decide it" in res["detail"]
    assert "refunded in full once they are graded, by" in res["detail"] and "at the latest" in res["detail"]
    assert db.rows("funnel_events") == []


def test_not_proven_within_thirty_days_the_first_thousand_is_refunded_in_full_once(monkeypatch):
    fake = _stripe(monkeypatch, paid=_paid(days_ago=31))
    db = _db(clients=[_signed(31)], seals=[_seal_row()], moves=[_proven(400, when=NOW - timedelta(days=20))])
    res = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "refunded" and res["charged"] is False and res["refunded_usd"] == 1000
    assert res["why"] == "not_proven" and "first 30 days from" in res["detail"]
    assert "proved $400.00, short of $1,000" in res["detail"]
    [(verb, path, data, key)] = fake.writes()
    assert (verb, path) == ("POST", "refunds") and data["payment_intent"] == "pi_1" and data["amount"] == FEE_CENTS
    assert key == "money-back-pi_1" and fake.made() == []
    [event] = db.rows("funnel_events")
    assert event["kind"] == golive.MONEY_BACK_EVENT and event["payload"]["refunded_usd"] == 1000
    # Asked again: Stripe says it is refunded, so the wait is today's rule: $400 proven, nothing charged.
    again = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert again["status"] == "not_proven" and len(fake.writes()) == 1
    assert golive.settle_month_one(db, db.rows("clients")[0], now=NOW)["status"] == "settled"


def test_proven_inside_thirty_days_the_month_stands_and_month_two_is_charged_on_day_thirty(monkeypatch):
    fake = _stripe(monkeypatch, paid=_paid(days_ago=20))
    db = _db(clients=[_signed(20)], seals=[_seal_row()], moves=[_proven(when=NOW - timedelta(days=8))])
    res = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "month_one" and "so the first $1,000 stands" in res["detail"] and fake.writes() == []
    day30 = NOW + timedelta(days=10, hours=1)
    res = golive.go_live(db, db.rows("clients")[0], now=day30)
    assert res["status"] == "live" and res["first_month_paid"] is True and len(fake.made()) == 1
    assert "month two is charged: $1,000 today" in res["detail"]
    assert not any(p == "refunds" for _, p, *_ in fake.writes())
    assert db.rows("funnel_events")[0]["payload"]["first_month_paid"] is True


def test_a_move_made_after_the_thirty_days_cannot_keep_the_first_month_but_starts_billing_from_its_proof(monkeypatch):
    fake = _stripe(monkeypatch, paid=_paid(days_ago=40))
    db = _db(clients=[_signed(40)], seals=[_seal_row()], moves=[_proven(when=NOW - timedelta(days=2))])
    assert golive.go_live(db, db.rows("clients")[0], now=NOW)["status"] == "refunded"
    res = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "live" and len(fake.made()) == 1 and "went live with $1,000.00 proven" in res["detail"]


def _made(call_id, state, cents, measured, made, client_id="c1"):
    """One of Hubris's calls made (issued_at) on `made`; graded, it carries credited_cents and measured.at."""
    return {**_hubris(call_id, state, cents, measured, client_id=client_id), "issued_at": _iso(made)}


def test_a_call_made_in_the_first_thirty_days_and_graded_after_them_keeps_the_month(monkeypatch):
    # A call is graded over the 30 days after it (lib/agent.js MEASURE_AFTER_DAYS), so nothing is ever proven
    # inside 30 days of signing: the calls made in them decide the first month, whenever they are graded.
    fake = _stripe(monkeypatch, paid=_paid(days_ago=45))
    signed = NOW - timedelta(days=45)
    calls = [_made("h-1", "landed", 60000, NOW - timedelta(days=9), signed + timedelta(days=4)),
             _made("h-2", "landed", 40000, NOW - timedelta(days=5), signed + timedelta(days=12)),
             _made("h-late", "landed", 90000, NOW - timedelta(days=1), signed + timedelta(days=31))]  # after day 30
    db = _db(clients=[_signed(45)], hubris_calls=calls, moves=[])
    month = billing.first_month("cus_1")
    proof = golive.month_one_proof(db, db.rows("clients")[0], month)
    assert proof == {"usd": 1000.0, "crossed_at": NOW - timedelta(days=5), "directive_id": "h-2", "pending": 0}
    kept = golive.settle_month_one(db, db.rows("clients")[0], month=month, now=NOW)
    assert kept["status"] == "kept" and "proved $1,000.00" in kept["detail"] and fake.writes() == []
    res = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "live" and res["first_month_paid"] is True and len(fake.made()) == 1
    assert not any(p == "refunds" for _, p, *_ in fake.writes())


def test_a_call_of_the_first_thirty_days_still_to_be_graded_holds_the_money_back_until_day_seventy_five(monkeypatch):
    fake = _stripe(monkeypatch, paid=_paid(days_ago=40))
    signed = NOW - timedelta(days=40)
    calls = [_made("h-1", "landed", 30000, NOW - timedelta(days=6), signed + timedelta(days=3)),
             _made("h-2", "out", None, None, signed + timedelta(days=25))]
    db = _db(clients=[_signed(40)], hubris_calls=calls, moves=[])
    res = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "month_one" and res["pending"] == 1 and fake.writes() == []
    assert "have proven $300.00 so far, with 1 still to be graded" in res["detail"]
    # graded missed: every call of the window is graded, short of $1,000, so it is refunded that pass
    db.rows("hubris_calls")[1].update(state="missed", call={"credited_cents": 0, "measured": {"at": _iso(NOW)}})
    res = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "refunded" and res["why"] == "not_proven" and "proved $300.00, short of" in res["detail"]


def test_on_day_seventy_five_a_call_never_graded_no_longer_holds_the_refund(monkeypatch):
    fake = _stripe(monkeypatch, paid=_paid(days_ago=76))
    signed = NOW - timedelta(days=76)
    db = _db(clients=[_signed(76)], hubris_calls=[_made("h-1", "due", None, None, signed + timedelta(days=20))],
             moves=[])
    res = golive.settle_month_one(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "refunded" and res["why"] == "not_proven" and res["refunded_usd"] == 1000
    assert "1 of them never graded by day 75" in res["detail"]
    assert [p for _, p, *_ in fake.writes()] == ["refunds"]


def test_with_no_call_made_in_the_first_thirty_days_the_money_comes_back_on_day_thirty(monkeypatch):
    fake = _stripe(monkeypatch, paid=_paid(days_ago=31))
    db = _db(clients=[_signed(31)], hubris_calls=[], moves=[])
    res = golive.settle_month_one(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "refunded" and "proved $0.00, short of $1,000" in res["detail"]
    assert [p for _, p, *_ in fake.writes()] == ["refunds"]


def test_another_client_s_calls_and_calls_from_before_the_charge_never_count(monkeypatch):
    _stripe(monkeypatch, paid=_paid(days_ago=40))
    signed = NOW - timedelta(days=40)
    calls = [_made("h-before", "landed", 100000, NOW - timedelta(days=30), signed - timedelta(days=2)),
             _made("h-other", "landed", 100000, NOW - timedelta(days=5), signed + timedelta(days=2), client_id="c2"),
             _made("h-other-out", "out", None, None, signed + timedelta(days=2), client_id="c2")]
    db = _db(clients=[_signed(40)], hubris_calls=calls, moves=[])
    proof = golive.month_one_proof(db, db.rows("clients")[0], billing.first_month("cus_1"))
    assert proof == {"usd": 0.0, "crossed_at": None, "directive_id": None, "pending": 0}


def test_a_cancel_before_a_thousand_is_proven_refunds_at_once_and_after_it_keeps_the_month(monkeypatch):
    fake = _stripe(monkeypatch, paid=_paid(days_ago=5))
    db = _db(clients=[_signed(5, status="churned")])
    res = golive.settle_month_one(db, db.rows("clients")[0], now=NOW, cancelled=True)
    assert res["status"] == "refunded" and res["why"] == "cancelled" and res["refunded_usd"] == 1000
    assert "cancelled before $1,000 was proven" in res["detail"] and len(fake.writes()) == 1
    assert golive.settle_month_one(db, db.rows("clients")[0], now=NOW, cancelled=True)["status"] == "settled"
    fake = _stripe(monkeypatch, paid=_paid(days_ago=5))
    db = _db(clients=[_signed(5, status="churned")], seals=[_seal_row()], moves=[_proven()])
    kept = golive.settle_month_one(db, db.rows("clients")[0], now=NOW, cancelled=True)
    assert kept["status"] == "kept" and fake.writes() == []


def test_a_dry_settle_says_it_would_refund_and_changes_nothing(monkeypatch):
    fake = _stripe(monkeypatch, paid=_paid(days_ago=31))
    db = _db(clients=[_signed(31)])
    res = golive.settle_month_one(db, db.rows("clients")[0], now=NOW, dry=True)
    assert res["status"] == "dry" and "would refund the first $1,000.00 in full" in res["detail"]
    assert fake.writes() == [] and db.writes == []


def test_a_failed_refund_refunds_nothing_and_says_the_next_pass_asks_again(monkeypatch):
    _stripe(monkeypatch, paid=_paid(days_ago=31), fail="POST")
    db = _db(clients=[_signed(31)])
    res = golive.go_live(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "stripe_error" and "refunded once at most" in res["detail"]
    assert db.rows("funnel_events") == []


def test_the_money_back_letter_says_why_how_much_and_what_is_charged_next():
    from datetime import date
    text = _text(selfserve.money_back_blocks("not_proven", 1000.0, date(2026, 12, 6), proven_usd=420.0))
    assert "The moves Hubris made in your first 30 days from December 6 proved $420.00 on your own numbers" in text
    assert "short of $1,000" in text and "$1,000.00 you paid that day is refunded in full" in text
    assert "You did not have to ask." in text and "Nothing more is charged until $1,000 is proven" in text
    text = _text(selfserve.money_back_blocks("cancelled", 1000.0, date(2026, 12, 6)))
    assert text.startswith("You cancelled before $1,000 was proven") and "not charged again" in text


def test_the_pass_refunds_a_first_month_not_proven_in_thirty_days_and_tells_the_client_once(monkeypatch):
    fake = _stripe(monkeypatch, paid=_paid(days_ago=31))
    sent = _mail(monkeypatch)
    db = _db(clients=[_signed(31)])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert [path for _, path, *_ in fake.writes()] == ["refunds"] and fake.made() == []
    [mail] = sent
    assert mail["kind"] == selfserve.MONEY_BACK_KIND and mail["subject"] == "Your $1,000 is refunded in full"
    assert "You did not have to ask." in _text(mail["blocks"])
    assert any("refunded in full to the card it came from" in n for n in p.notes)
    operator.Pass(db, send=True, dry=False).golive()           # refunded once, told once
    assert len(fake.writes()) == 1 and len(sent) == 1 and db.rows("clients")[0]["status"] == "pending"


def test_the_pass_leaves_a_first_month_inside_its_thirty_days_alone(monkeypatch):
    fake = _stripe(monkeypatch, paid=_paid(days_ago=12))
    sent = _mail(monkeypatch)
    db = _db(clients=[_signed(12)])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert fake.writes() == [] and sent == [] and p.warnings == [] and p.notes == []


def test_the_pass_refunds_a_client_who_cancelled_before_a_thousand_was_proven(monkeypatch):
    fake = _stripe(monkeypatch, paid=_paid(days_ago=3))
    sent = _mail(monkeypatch)
    db = _db(clients=[_signed(3, status="churned")])
    operator.Pass(db, send=True, dry=False).golive()
    assert [path for _, path, *_ in fake.writes()] == ["refunds"]
    [mail] = sent
    assert _text(mail["blocks"]).startswith("You cancelled before $1,000 was proven")
    operator.Pass(db, send=True, dry=False).golive()
    assert len(fake.writes()) == 1 and len(sent) == 1


def test_a_cancel_after_a_thousand_was_proven_keeps_the_month_and_stripe_is_asked_once(monkeypatch):
    fake = _stripe(monkeypatch, paid=_paid(days_ago=10))
    db = _db(clients=[_signed(10, status="churned")], seals=[_seal_row()], moves=[_proven()])
    operator.Pass(db, send=True, dry=False).golive()
    assert fake.writes() == [] and any(e["kind"] == golive.KEPT_EVENT for e in db.rows("funnel_events"))
    asked = len(fake.calls)
    operator.Pass(db, send=True, dry=False).golive()
    assert len(fake.calls) == asked


def test_hubricon_cancel_in_the_first_month_refunds_it_and_removes_the_card(monkeypatch, capsys):
    fake = _stripe(monkeypatch, paid=_paid(days_ago=4))
    db = _db(clients=[_signed(4)])
    _run(monkeypatch, cli.cmd_cancel, db, emailed=None)
    assert [path for _, path, *_ in fake.writes()] == ["refunds", "payment_methods/pm_1/detach"]
    assert "refunded in full to the card it came from" in capsys.readouterr().out
    assert db.rows("clients")[0]["status"] == "churned"
