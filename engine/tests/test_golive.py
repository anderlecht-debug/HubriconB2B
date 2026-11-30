"""Go-live: Checkout saves the card in setup mode and makes no subscription; the
$1,000 monthly subscription is made, and its first month charged, the day the
client's first sealed call is DELIVERED (Hagen, 29 Nov 2026). A client with no
call delivered golive.DEADLINE_DAYS after checkout is marked expired with
nothing charged, and that needs no Stripe call at all: nothing exists to cancel.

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

from hubricon_engine import billing, cli, golive, operator, seal, selfserve
from fakedb import FakeDB

NOW = datetime.now(timezone.utc)
FEE_CENTS = 100000


def _iso(d: datetime) -> str:
    return d.isoformat()


class FakeStripe:
    """One customer, as Stripe would answer for it: the card saved at checkout,
    and whatever subscriptions go-live made."""

    def __init__(self, card="pm_1", default=True, declined=False, fail=None, subs=None, deleted=False):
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


def _move(directive_id="d1", notified=True, when=None):
    when = when or NOW - timedelta(days=1)
    return {"id": directive_id, "client_id": "c1", "status": "issued", "issued_at": _iso(when),
            "notified_at": _iso(when) if notified else None}


def _db(clients=None, seals=(), moves=(), **tables):
    base = dict(clients=clients or [_client()], record_seals=list(seals), directives=list(moves),
                funnel_events=[], invoices=[], client_emails=[], data_requests=[], record_months=[])
    base.update(tables)
    return FakeDB(**base)


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.setenv(golive.PRICE_ENV, "price_card")
    monkeypatch.setattr(billing, "_stripe", lambda *a, **k: pytest.fail(f"no Stripe call expected: {a}"))


def _stripe(monkeypatch, **kw) -> FakeStripe:
    fake = FakeStripe(**kw)
    monkeypatch.setattr(billing, "_stripe", fake)
    return fake


# -- the constants ----------------------------------------------------------------------------

def test_the_deadline_is_the_number_the_buyer_is_told():
    js = (Path(__file__).resolve().parents[2] / "lib" / "checkout.js").read_text()
    told = re.search(r"export const GOLIVE_DEADLINE_DAYS = (\d+);", js)
    assert told and int(told.group(1)) == golive.DEADLINE_DAYS == 14
    assert golive.WAITING == "pending" and golive.WAITING_LABEL == "waiting for its first sealed call"
    assert 'mode: "setup"' in js, "Checkout saves the card and makes no subscription"
    assert "trial_period_days" not in js and "trial_end" not in js, "no trial exists that could charge"
    assert f'"{golive.PRICE_ENV}"' in js, "go-live's price is the one the pay button requires"


# -- go-live fires on a DELIVERED call, never on a seal alone ---------------------------------

def test_no_sealed_call_on_the_record_is_no_go_live(monkeypatch):
    fake = _stripe(monkeypatch)
    res = golive.go_live(_db(), _client())
    assert res["status"] == "no_delivered_call" and res["charged"] is False
    assert "`hubricon call <client> --file move.json`" in res["detail"] and "Nothing was charged." in res["detail"]
    assert fake.calls == []                                     # Stripe is not even asked


def test_a_sealed_call_that_was_never_delivered_charges_nothing(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_move(notified=False)])
    assert golive.first_delivered_call(db, _client()) is None
    res = golive.go_live(db, _client())
    assert res["status"] == "no_delivered_call" and "sealed and not delivered charges nothing" in res["detail"]
    assert fake.calls == []


def test_a_call_delivered_before_the_card_was_saved_does_not_count(monkeypatch):
    # A client who left and paid again: the old delivered call is not this wait's.
    _stripe(monkeypatch)
    old = NOW - timedelta(days=40)
    db = _db(seals=[_seal_row(sealed_at=old)], moves=[_move(when=old)])
    assert golive.first_delivered_call(db, _client()) is None
    assert golive.go_live(db, _client())["status"] == "no_delivered_call"


def test_a_record_that_cannot_be_read_is_never_taken_for_nothing_delivered(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_move()])
    real = db.table

    def table(name):
        if name == seal.TABLE:
            raise RuntimeError('relation "public.record_seals" does not exist')
        return real(name)

    db.table = table
    res = golive.go_live(db, _client())
    assert res["status"] == "record_unreadable" and res["charged"] is False and fake.calls == []


def test_not_the_card_plan_not_waiting_or_no_card_is_refused_without_a_charge(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_move()])
    assert golive.go_live(db, _client(plan="retainer"))["status"] == "not_card"
    assert golive.go_live(db, _client(status="churned"))["status"] == "not_waiting"
    assert golive.go_live(db, _client(stripe_customer_id=None))["status"] == "no_card"
    assert fake.calls == []


def test_a_call_delivered_after_the_deadline_is_not_a_go_live(monkeypatch):
    started = NOW - timedelta(days=20)
    fake = _stripe(monkeypatch)
    late = NOW - timedelta(days=2)                              # 18 days after checkout
    db = _db(clients=[_client(retainer_started_at=_iso(started))], seals=[_seal_row(sealed_at=late)],
             moves=[_move(when=late)])
    res = golive.go_live(db, db.rows("clients")[0])
    assert res["status"] == "past_deadline" and res["charged"] is False and fake.calls == []


def test_go_live_makes_the_subscription_on_the_saved_card_and_charges_the_first_thousand_once(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_move()])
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
    assert event["payload"]["delivered_at"] == db.rows("directives")[0]["notified_at"], "the charge logs its delivery"
    assert "$1,000 charged" in res["detail"]

    # Asked again: the row holds the subscription, Stripe says it is live, nothing more is made.
    again = golive.go_live(db, db.rows("clients")[0])
    assert again["status"] == "already_live" and len(fake.made()) == 1


def test_go_live_run_after_the_delivery_day_still_charges_and_the_record_names_both_days(monkeypatch):
    # `hubricon golive` run three days after the call was delivered charges that
    # day; the event and the line say the charge day, the delivery day and the gap.
    fake = _stripe(monkeypatch)
    delivered = NOW - timedelta(days=3)
    db = _db(seals=[_seal_row(sealed_at=delivered)], moves=[_move(when=delivered)])
    res = golive.go_live(db, _client(retainer_started_at=_iso(NOW - timedelta(days=5))), now=NOW)
    assert res["status"] == "live" and res["charged"] is True and len(fake.made()) == 1
    [event] = db.rows("funnel_events")
    assert event["payload"]["charged_on"] == NOW.date().isoformat() == res["charged_on"]
    assert event["payload"]["delivered_on"] == delivered.date().isoformat() == res["delivered_on"]
    assert event["payload"]["days_after_delivery"] == 3 == res["days_after_delivery"]
    assert f"$1,000 charged today, {nopad(NOW):%b %-d}, 3 days after the call was delivered on {nopad(delivered):%b %-d}" \
        in res["detail"]


def test_go_live_on_the_delivery_day_says_it_was_the_delivery_day():
    same = golive.charge_dates(NOW.isoformat(), NOW)
    assert same == {"charged_on": NOW.date().isoformat(), "delivered_on": NOW.date().isoformat(),
                    "days_after_delivery": 0}
    assert golive.when_charged(NOW, NOW) == f"today, {nopad(NOW):%b %-d}, the day the call was delivered"
    assert golive.when_charged(NOW - timedelta(days=1), NOW).endswith(
        f"1 day after the call was delivered on {nopad(NOW - timedelta(days=1)):%b %-d}")


def test_hubricon_golive_help_says_it_charges_the_day_it_runs_and_call_charges_at_delivery():
    text = cli.GOLIVE_HELP
    assert f"{golive.DEADLINE_DAYS} days after checkout" in text
    assert "the card is charged the day the call is delivered, as the terms say" in text
    assert "This command charges on the day it is run, which can be later than the delivery." in text
    assert "charged_on, delivered_on and days_after_delivery" in text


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
    db = _db(seals=[_seal_row()], moves=[_move()])
    res = golive.go_live(db, _client())
    assert res["status"] == "already_live" and fake.made() == []
    assert db.rows("clients")[0]["stripe_subscription_id"] == "sub_9" and db.rows("funnel_events") == []


def test_the_default_card_is_used_and_a_customer_card_is_the_fallback(monkeypatch):
    fake = _stripe(monkeypatch, card="pm_only", default=False)
    db = _db(seals=[_seal_row()], moves=[_move()])
    assert golive.go_live(db, _client())["status"] == "live"
    assert fake.made()[0][2]["default_payment_method"] == "pm_only"


def test_no_saved_card_or_a_deleted_customer_charges_nothing(monkeypatch):
    for kw in ({"card": None}, {"deleted": True}):
        fake = _stripe(monkeypatch, **kw)
        res = golive.go_live(_db(seals=[_seal_row()], moves=[_move()]), _client())
        assert res["status"] == "no_card" and res["charged"] is False and fake.made() == [], kw


def test_without_the_price_nothing_is_charged(monkeypatch):
    monkeypatch.delenv(golive.PRICE_ENV)
    fake = _stripe(monkeypatch)
    res = golive.go_live(_db(seals=[_seal_row()], moves=[_move()]), _client())
    assert res["status"] == "no_price" and fake.calls == []


def test_a_declined_card_makes_nothing_is_logged_and_says_when_it_is_tried_again(monkeypatch):
    fake = _stripe(monkeypatch, declined=True)
    db = _db(seals=[_seal_row()], moves=[_move()])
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
    db = _db(seals=[_seal_row()], moves=[_move()])
    res = golive.go_live(db, _client())
    assert res["status"] == "stripe_error" and "charges once at most" in res["detail"]
    assert db.rows("funnel_events") == [] and db.rows("clients")[0]["status"] == "pending"


def test_a_dry_go_live_asks_stripe_nothing_and_writes_nothing(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_move()])
    res = golive.go_live(db, _client(), dry=True)
    assert res["status"] == "dry" and fake.calls == [] and db.rows("clients")[0]["status"] == "pending"
    assert db.rows("funnel_events") == []


def test_a_row_that_lags_stripe_is_brought_in_step_without_a_charge(monkeypatch):
    fake = _stripe(monkeypatch, subs={"sub_1": {"id": "sub_1", "status": "active"}})
    db = _db(clients=[_client(stripe_subscription_id="sub_1")])
    assert golive.go_live(db, db.rows("clients")[0])["status"] == "already_live"
    assert db.rows("clients")[0]["status"] == "active" and fake.writes() == []


# -- the deadline: marked expired, no Stripe call at all ---------------------------------------

def test_the_deadline_marks_the_client_expired_with_no_stripe_call(monkeypatch):
    monkeypatch.delenv("STRIPE_SECRET_KEY")                    # the backstop needs no key
    started = NOW - timedelta(days=golive.DEADLINE_DAYS, hours=1)
    db = _db(clients=[_client(retainer_started_at=_iso(started))])
    res = golive.expire(db, db.rows("clients")[0], now=NOW)
    assert res["status"] == "expired" and res["charged"] is False
    assert db.rows("clients")[0]["status"] == "churned" and golive.expired(db, "c1")
    assert "No subscription was ever made and nothing was charged" in res["detail"]
    # Not yet due, not waiting, or with a subscription: nothing is marked.
    fresh = _db()
    assert golive.expire(fresh, _client(), now=NOW)["status"] == "not_due"
    assert golive.expire(fresh, _client(stripe_subscription_id="sub_1"), now=NOW)["status"] == "not_waiting"
    assert fresh.writes == []


# -- the command line -------------------------------------------------------------------------

def _run(monkeypatch, cmd, db, **args):
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    monkeypatch.setattr(cli.dbmod, "resolve_client", lambda _db, ident: {
        k: v for k, v in db.rows("clients")[0].items() if k in ("id", "company_name", "contact_email", "status")})
    cmd(SimpleNamespace(client="owner@coolair.com", **args))


def test_hubricon_golive_refuses_without_a_delivered_call_and_charges_once_with_one(monkeypatch, capsys):
    fake = _stripe(monkeypatch)
    for db in (_db(), _db(seals=[_seal_row()], moves=[_move(notified=False)])):
        with pytest.raises(SystemExit) as stop:
            _run(monkeypatch, cli.cmd_golive, db, dry=False)
        assert stop.value.code == 1 and "no sealed call delivered to them yet" in capsys.readouterr().out
    assert fake.calls == []

    db = _db(seals=[_seal_row()], moves=[_move()])
    _run(monkeypatch, cli.cmd_golive, db, dry=False)
    assert "went live on sealed call abababababab: $1,000 charged" in capsys.readouterr().out
    assert len(fake.made()) == 1 and db.rows("clients")[0]["status"] == "active"


def test_hubricon_golive_without_the_stripe_key_charges_nothing(monkeypatch):
    monkeypatch.delenv("STRIPE_SECRET_KEY")
    with pytest.raises(SystemExit) as stop:
        _run(monkeypatch, cli.cmd_golive, _db(seals=[_seal_row()], moves=[_move()]), dry=False)
    assert "Nothing was charged." in str(stop.value.code)


def test_hubricon_cancel_before_go_live_removes_the_card_and_nothing_is_charged(monkeypatch, capsys):
    fake = _stripe(monkeypatch)
    db = _db()
    _run(monkeypatch, cli.cmd_cancel, db, emailed=None)
    assert [(v, p) for v, p, *_ in fake.writes()] == [("POST", "payment_methods/pm_1/detach")]
    assert fake.cards == [] and fake.made() == []
    assert db.rows("clients")[0]["status"] == "churned"
    assert any(e["kind"] == golive.CANCELLED_EVENT for e in db.rows("funnel_events"))
    assert "nothing was charged and nothing will be" in capsys.readouterr().out


def test_hubricon_clients_says_who_is_waiting_for_their_first_sealed_call(monkeypatch, capsys):
    db = _db(clients=[_client(created_at="1"), _client(id="c2", status="active", created_at="2",
                                                        contact_email="live@x.com")])
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    cli.cmd_clients(SimpleNamespace())
    lines = capsys.readouterr().out.splitlines()
    assert lines[0].endswith("(waiting for its first sealed call)") and "waiting" not in lines[1]


# -- the operator's pass: go-live on delivery, expiry at the deadline --------------------------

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


def test_the_pass_charges_a_waiting_client_once_their_first_sealed_call_has_reached_them(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_move()])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert db.rows("clients")[0]["status"] == "active" and len(fake.made()) == 1
    assert any("went live" in n for n in p.notes) and p.warnings == []
    assert db.rows("funnel_events")[0]["payload"]["via"] == "operator"
    operator.Pass(db, send=True, dry=False).golive()           # no longer waiting: nothing more
    assert len(fake.made()) == 1


def test_the_pass_leaves_a_client_inside_the_deadline_with_no_call_alone(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(clients=[_client(retainer_started_at=_iso(NOW - timedelta(days=golive.DEADLINE_DAYS - 1)))],
             seals=[_seal_row()], moves=[_move(notified=False)])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert fake.calls == [] and p.notes == [] and db.rows("clients")[0]["status"] == "pending"


def test_at_the_deadline_the_pass_marks_it_expired_with_no_stripe_key_and_the_letter_says_so(monkeypatch):
    monkeypatch.delenv("STRIPE_SECRET_KEY")                    # the 25 Sep gap: the backstop still holds
    started = NOW - timedelta(days=golive.DEADLINE_DAYS, hours=1)
    sent = _mail(monkeypatch)
    db = _db(clients=[_client(retainer_started_at=_iso(started))])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert db.rows("clients")[0]["status"] == "churned" and p.warnings == []
    assert db.rows("funnel_events")[0]["kind"] == golive.EXPIRED_EVENT
    assert any("nothing was charged" in n for n in p.notes)

    # The same pass's billing step sends the short letter, once.
    for _ in range(2):
        operator.Pass(db, send=True, dry=False).billing()
    [mail] = sent
    assert mail["subject"] == selfserve.EXPIRED_SUBJECT == "Your Hubricon subscription is cancelled: nothing was charged"
    text = _text(mail["blocks"])
    assert text.startswith(f"No sealed call reached you in the first {golive.DEADLINE_DAYS} days after you saved "
                           f"your card, so I have cancelled your subscription.")
    assert "Your card was not charged, and it will not be." in text
    assert "export stays free" in text and len(mail["blocks"]) == 4          # short: two lines, export, close
    assert not re.search(r"\b(refund|invoice|Managed Profit|Proving Month|\$6,000)\b", text, re.I)
    assert db.rows("clients")[0]["exit_trued_up_at"]


def test_a_call_that_reached_them_late_is_expired_not_charged(monkeypatch):
    started = NOW - timedelta(days=20)
    fake = _stripe(monkeypatch)
    late = NOW - timedelta(days=1)
    db = _db(clients=[_client(retainer_started_at=_iso(started))], seals=[_seal_row(sealed_at=late)],
             moves=[_move(when=late)])
    operator.Pass(db, send=True, dry=False).golive()
    assert fake.made() == [] and db.rows("clients")[0]["status"] == "churned"


def test_a_declined_go_live_is_told_once_tried_daily_and_expired_after_the_retry_days(monkeypatch):
    sent = _mail(monkeypatch)
    fake = _stripe(monkeypatch, declined=True)
    db = _db(seals=[_seal_row()], moves=[_move()])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert db.rows("clients")[0]["status"] == "pending" and len(fake.made()) == 1
    assert any("declined" in w for w in p.warnings)
    [mail] = sent
    assert mail["subject"] == selfserve.DECLINED_SUBJECT == "Your card was declined: nothing was charged"
    text = _text(mail["blocks"])
    assert "Your bank declined the $1,000 charge for it, so nothing was charged." in text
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
    assert golive.declined_out(db, "c1") and not golive.expired(db, "c1")
    subject, blocks = billing.self_serve_exit_letter(None, (None, []), charged=False,
                                                     declined_days=golive.RETRY_DAYS)
    assert subject == selfserve.DECLINED_OUT_SUBJECT
    assert "Your card was not charged, and it will not be." in _text(blocks)


def test_a_dry_pass_asks_stripe_nothing_and_says_what_it_would_do(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(clients=[_client(), _client(id="c2", contact_email="late@x.com", stripe_customer_id="cus_2",
                                         retainer_started_at=_iso(NOW - timedelta(days=30)))],
             seals=[_seal_row()], moves=[_move()])
    p = operator.Pass(db, send=True, dry=True)
    p.golive()
    assert fake.calls == [] and all(c["status"] == "pending" for c in db.rows("clients")) and db.writes == []
    assert any(n.startswith("[dry]") and "charge the first month" in n for n in p.notes)
    assert any("would mark it expired with nothing charged" in n for n in p.notes)


def test_a_dry_pass_without_the_card_price_says_go_live_would_refuse(monkeypatch):
    monkeypatch.delenv(golive.PRICE_ENV)
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_move()])
    p = operator.Pass(db, send=True, dry=True)
    p.golive()
    assert fake.calls == [] and db.writes == []
    assert any(golive.PRICE_ENV in w and "no_price" in w for w in p.warnings)
    assert not any("would make" in n for n in p.notes)


def test_without_the_stripe_key_a_delivered_call_waits_and_nothing_is_charged(monkeypatch):
    monkeypatch.delenv("STRIPE_SECRET_KEY")
    db = _db(seals=[_seal_row()], moves=[_move()])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert any("STRIPE_SECRET_KEY" in w and "Nothing was charged" in w for w in p.warnings)
    assert db.rows("clients")[0]["status"] == "pending"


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
