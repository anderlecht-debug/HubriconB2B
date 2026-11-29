"""Go-live: the card is saved at checkout and charged $1,000 the day the
client's first sealed call is delivered (Hagen, 29 Nov 2026). A client still
waiting golive.DEADLINE_DAYS after checkout is cancelled with nothing charged.

Every path runs on the fake database and a fake Stripe that keeps one
subscription's state. Nothing here reaches Supabase, Stripe or Resend."""

import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

import pytest

from hubricon_engine import billing, cli, golive, operator, seal, selfserve
from fakedb import FakeDB

NOW = datetime.now(timezone.utc)
FEE_CENTS = 100000


def _iso(d: datetime) -> str:
    return d.isoformat()


class FakeStripe:
    """One card subscription, as Stripe would answer for it."""

    def __init__(self, status="trialing", started=None, declined=False, fail=None, **extra):
        started = started or NOW - timedelta(days=2)
        self.sub = {"id": "sub_1", "status": status, "trial_start": int(started.timestamp()),
                    "trial_end": int((started + timedelta(days=730)).timestamp()),
                    "cancel_at_period_end": False, "cancel_at": None, **extra}
        self.declined, self.fail = declined, fail
        self.calls = []

    def __call__(self, path, data=None, idempotency_key=None, method=None):
        verb = method or ("POST" if data is not None else "GET")
        self.calls.append((verb, path, data, idempotency_key))
        if self.fail and self.fail in (verb, path):
            raise RuntimeError(f"Stripe {path}: HTTP 500 boom")
        if path != "subscriptions/sub_1":
            raise AssertionError(f"unexpected Stripe call: {verb} {path}")
        if verb == "DELETE":
            self.sub.update(status="canceled", canceled_at=int(NOW.timestamp()), ended_at=int(NOW.timestamp()))
        elif verb == "POST":
            assert data == {"trial_end": "now", "expand[]": "latest_invoice"}, data
            self.sub["trial_end"] = int(NOW.timestamp())
            if self.declined:
                self.sub.update(status="past_due", latest_invoice={"id": "in_1", "status": "open", "amount_paid": 0})
            else:
                self.sub.update(status="active",
                                latest_invoice={"id": "in_1", "status": "paid", "amount_paid": FEE_CENTS})
        return dict(self.sub)

    def writes(self):
        return [c for c in self.calls if c[0] != "GET"]


def _client(**kw):
    base = {"id": "c1", "company_name": "Cool Air Co", "contact_email": "owner@coolair.com", "contact_name": "Ollie",
            "status": "pending", "plan": "self_serve", "platform": "shopify", "monthly_fee_usd": 1000,
            "free_months": 0, "retainer_started_at": _iso(NOW - timedelta(days=2)), "retainer_source": "first_invoice",
            "stripe_customer_id": "cus_1", "stripe_subscription_id": "sub_1",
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


# -- hubricon golive: every refusal charges nothing ------------------------------------------

def test_no_sealed_call_on_the_record_is_no_go_live(monkeypatch):
    fake = _stripe(monkeypatch)
    res = golive.go_live(_db(), _client())
    assert res["status"] == "no_sealed_call" and res["charged"] is False
    assert "no sealed call on its Record yet" in res["detail"] and "Nothing was charged." in res["detail"]
    assert fake.calls == []                                     # Stripe is not even asked


def test_a_record_that_cannot_be_read_is_never_taken_for_nothing_sealed(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()])
    real = db.table

    def table(name):
        if name == seal.TABLE:
            raise RuntimeError('relation "public.record_seals" does not exist')
        return real(name)

    db.table = table
    res = golive.go_live(db, _client())
    assert res["status"] == "record_unreadable" and res["charged"] is False and fake.calls == []


def test_a_cancelled_or_cancelling_subscription_is_never_charged(monkeypatch):
    for extra, status in (({"status": "canceled"}, "cancelled"), ({"cancel_at_period_end": True}, "cancelling"),
                          ({"cancel_at": int(NOW.timestamp()) + 86400}, "cancelling"),
                          ({"status": "incomplete_expired"}, "cancelled")):
        fake = _stripe(monkeypatch, **extra)
        db = _db(seals=[_seal_row()], moves=[_move()])
        res = golive.go_live(db, _client())
        assert res["status"] == status and res["charged"] is False, extra
        assert fake.writes() == [], "only read, never ended"
        assert "Nothing was charged." in res["detail"]


def test_not_the_card_plan_or_no_subscription_is_refused_without_asking_stripe(monkeypatch):
    fake = _stripe(monkeypatch)
    assert golive.go_live(_db(), _client(plan="retainer"))["status"] == "not_card"
    assert golive.go_live(_db(), _client(stripe_subscription_id=None))["status"] == "no_subscription"
    assert fake.calls == []


def test_a_call_delivered_after_the_deadline_is_not_a_go_live(monkeypatch):
    started = NOW - timedelta(days=20)
    fake = _stripe(monkeypatch, started=started)
    late = NOW - timedelta(days=2)                              # 18 days after checkout
    db = _db(clients=[_client(retainer_started_at=_iso(started))], seals=[_seal_row(sealed_at=late)],
             moves=[_move(when=late)])
    res = golive.go_live(db, db.rows("clients")[0])
    assert res["status"] == "past_deadline" and res["charged"] is False and fake.writes() == []
    assert "`hubricon cancel`" in res["detail"]


def test_go_live_ends_the_trial_now_and_charges_the_first_thousand_once(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_move()])
    res = golive.go_live(db, _client())
    assert res["status"] == "live" and res["charged"] is True and res["amount_paid_usd"] == 1000
    [(verb, path, data, key)] = fake.writes()
    assert (verb, path, data, key) == ("POST", "subscriptions/sub_1", {"trial_end": "now", "expand[]": "latest_invoice"},
                                       "golive-sub_1")
    assert db.rows("clients")[0]["status"] == "active"
    [event] = db.rows("funnel_events")
    assert event["kind"] == golive.GOLIVE_EVENT and event["payload"]["amount_paid_usd"] == 1000
    assert event["payload"]["directive_id"] == "d1" and event["payload"]["via"] == "cli"
    assert "$1,000 charged" in res["detail"]

    # Asked again: Stripe says it is past its trial, so nothing more is charged.
    again = golive.go_live(db, db.rows("clients")[0])
    assert again["status"] == "already_live" and len(fake.writes()) == 1


def test_a_declined_card_at_go_live_is_past_due_while_stripe_retries(monkeypatch):
    _stripe(monkeypatch, declined=True)
    db = _db(seals=[_seal_row()], moves=[_move()])
    res = golive.go_live(db, _client())
    assert res["status"] == "charge_failed" and res["charged"] is False
    assert db.rows("clients")[0]["status"] == "past_due"
    assert "retries the card" in res["detail"] and "cancels the subscription" in res["detail"]


def test_a_dry_go_live_reads_and_writes_nothing(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_move()])
    res = golive.go_live(db, _client(), dry=True)
    assert res["status"] == "dry" and fake.writes() == [] and db.rows("clients")[0]["status"] == "pending"
    assert db.rows("funnel_events") == []


def test_a_row_that_lags_stripe_is_brought_in_step_without_a_charge(monkeypatch):
    fake = _stripe(monkeypatch, status="active")
    db = _db(seals=[_seal_row()], moves=[_move()])
    assert golive.go_live(db, _client())["status"] == "already_live"
    assert db.rows("clients")[0]["status"] == "active" and fake.writes() == []


def test_the_operator_needs_the_notice_to_have_reached_them(monkeypatch):
    _stripe(monkeypatch)
    db = _db(seals=[_seal_row()], moves=[_move(notified=False)])
    assert golive.first_sealed_call(db, "c1", delivered=True) is None
    assert golive.first_sealed_call(db, "c1")["directive_id"] == "d1"    # the founder's command takes the seal
    assert golive.go_live(db, _client(), delivered_only=True)["status"] == "no_sealed_call"


# -- the command line -------------------------------------------------------------------------

def _run(monkeypatch, cmd, db, **args):
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    monkeypatch.setattr(cli.dbmod, "resolve_client", lambda _db, ident: {
        k: v for k, v in db.rows("clients")[0].items() if k in ("id", "company_name", "contact_email", "status")})
    cmd(SimpleNamespace(client="owner@coolair.com", **args))


def test_hubricon_golive_refuses_without_a_sealed_call_and_charges_once_with_one(monkeypatch, capsys):
    fake = _stripe(monkeypatch)
    db = _db()
    with pytest.raises(SystemExit) as stop:
        _run(monkeypatch, cli.cmd_golive, db, dry=False)
    assert stop.value.code == 1 and "no sealed call on its Record yet" in capsys.readouterr().out
    assert fake.calls == []

    db = _db(seals=[_seal_row()], moves=[_move()])
    _run(monkeypatch, cli.cmd_golive, db, dry=False)
    assert "went live on sealed call abababababab: $1,000 charged" in capsys.readouterr().out
    assert len(fake.writes()) == 1 and db.rows("clients")[0]["status"] == "active"


def test_hubricon_golive_without_the_stripe_key_charges_nothing(monkeypatch):
    monkeypatch.delenv("STRIPE_SECRET_KEY")
    with pytest.raises(SystemExit) as stop:
        _run(monkeypatch, cli.cmd_golive, _db(seals=[_seal_row()]), dry=False)
    assert "Nothing was charged." in str(stop.value.code)


def test_hubricon_cancel_before_go_live_ends_the_trial_with_nothing_charged(monkeypatch, capsys):
    fake = _stripe(monkeypatch)
    db = _db()
    _run(monkeypatch, cli.cmd_cancel, db, emailed=None)
    assert [(v, p) for v, p, *_ in fake.writes()] == [("DELETE", "subscriptions/sub_1")]
    assert db.rows("clients")[0]["status"] == "churned"
    assert "ended inside its trial, so nothing was charged" in capsys.readouterr().out


def test_hubricon_clients_says_who_is_waiting_for_their_first_sealed_call(monkeypatch, capsys):
    db = _db(clients=[_client(created_at="1"), _client(id="c2", status="active", created_at="2",
                                                        contact_email="live@x.com")])
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    cli.cmd_clients(SimpleNamespace())
    lines = capsys.readouterr().out.splitlines()
    assert lines[0].endswith("(waiting for its first sealed call)") and "waiting" not in lines[1]


# -- the operator's pass: go-live on delivery, cancel at the deadline --------------------------

def _mail(monkeypatch):
    sent = []

    def fake(db, client, kind, ref_id, subject, blocks, send):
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
    assert db.rows("clients")[0]["status"] == "active" and len(fake.writes()) == 1
    assert any("went live" in n for n in p.notes) and p.warnings == []
    assert db.rows("funnel_events")[0]["payload"]["via"] == "operator"
    operator.Pass(db, send=True, dry=False).golive()           # no longer waiting: nothing more
    assert len(fake.writes()) == 1


def test_the_pass_leaves_a_client_inside_the_deadline_with_no_call_alone(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(clients=[_client(retainer_started_at=_iso(NOW - timedelta(days=golive.DEADLINE_DAYS - 1)))])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert fake.calls == [] and p.notes == [] and db.rows("clients")[0]["status"] == "pending"


def test_at_the_deadline_the_pass_cancels_with_nothing_charged_and_the_letter_says_so(monkeypatch):
    started = NOW - timedelta(days=golive.DEADLINE_DAYS, hours=1)
    fake = _stripe(monkeypatch, started=started)
    sent = _mail(monkeypatch)
    trial_invoice = {"id": "i0", "client_id": "c1", "stripe_invoice_id": "in_0", "status": "paid",
                     "amount_due": 0, "amount_paid": 0, "stripe_customer_id": "cus_1"}
    db = _db(clients=[_client(retainer_started_at=_iso(started))], invoices=[trial_invoice])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert [(v, path) for v, path, *_ in fake.writes()] == [("DELETE", "subscriptions/sub_1")]
    assert db.rows("clients")[0]["status"] == "churned"
    assert db.rows("funnel_events")[0]["kind"] == golive.EXPIRED_EVENT
    assert any("Nothing was charged" in n for n in p.notes)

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


def test_the_deadline_is_stripes_clock_and_only_a_trial_is_ever_cancelled(monkeypatch):
    # The row says 15 days, Stripe's trial says 3: Stripe decides, nothing is cancelled.
    fake = _stripe(monkeypatch, started=NOW - timedelta(days=3))
    db = _db(clients=[_client(retainer_started_at=_iso(NOW - timedelta(days=15)))])
    operator.Pass(db, send=True, dry=False).golive()
    assert fake.writes() == [] and db.rows("clients")[0]["status"] == "pending"

    # Stripe says it went live already (a missed webhook): the row catches up, nothing is cancelled.
    fake = _stripe(monkeypatch, status="active", started=NOW - timedelta(days=20))
    db = _db(clients=[_client(retainer_started_at=_iso(NOW - timedelta(days=20)))])
    operator.Pass(db, send=True, dry=False).golive()
    assert fake.writes() == [] and db.rows("clients")[0]["status"] == "active"


def test_a_call_that_reached_them_late_is_cancelled_not_charged(monkeypatch):
    started = NOW - timedelta(days=20)
    fake = _stripe(monkeypatch, started=started)
    late = NOW - timedelta(days=1)
    db = _db(clients=[_client(retainer_started_at=_iso(started))], seals=[_seal_row(sealed_at=late)],
             moves=[_move(when=late)])
    operator.Pass(db, send=True, dry=False).golive()
    assert [(v, path) for v, path, *_ in fake.writes()] == [("DELETE", "subscriptions/sub_1")]
    assert db.rows("clients")[0]["status"] == "churned"


def test_a_trial_set_to_cancel_is_never_charged_and_is_ended_at_once(monkeypatch):
    # Their notice reached them, but they had already asked to leave (a cancel at
    # period end, from the portal): go-live refuses, and the pass ends the trial now
    # rather than leave it to run out Stripe's 730 days.
    fake = _stripe(monkeypatch, cancel_at_period_end=True)
    db = _db(seals=[_seal_row()], moves=[_move()])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert [(v, path) for v, path, *_ in fake.writes()] == [("DELETE", "subscriptions/sub_1")]
    assert db.rows("clients")[0]["status"] == "churned"
    assert db.rows("funnel_events")[0]["kind"] == golive.CANCELLED_IN_TRIAL_EVENT
    assert any("asked to cancel before go-live" in n and "Nothing was charged" in n for n in p.notes)
    assert not golive.expired(db, "c1"), "a client who asked is not told the deadline passed"


def test_a_dry_pass_asks_stripe_nothing_and_says_what_it_would_do(monkeypatch):
    fake = _stripe(monkeypatch)
    db = _db(clients=[_client(), _client(id="c2", contact_email="late@x.com", stripe_subscription_id="sub_2",
                                         retainer_started_at=_iso(NOW - timedelta(days=30)))],
             seals=[_seal_row()], moves=[_move()])
    p = operator.Pass(db, send=True, dry=True)
    p.golive()
    assert fake.calls == [] and all(c["status"] == "pending" for c in db.rows("clients"))
    assert any(n.startswith("[dry]") and "charge $1,000" in n for n in p.notes)
    assert any(n.startswith("[dry]") and "would cancel with nothing charged" in n for n in p.notes)


def test_without_the_stripe_key_the_pass_warns_and_charges_or_cancels_nothing(monkeypatch):
    monkeypatch.delenv("STRIPE_SECRET_KEY")
    db = _db(seals=[_seal_row()], moves=[_move()])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert any("STRIPE_SECRET_KEY" in w and "Nothing was charged" in w for w in p.warnings)
    assert db.rows("clients")[0]["status"] == "pending"


def test_a_stripe_failure_at_the_deadline_is_a_warning_and_the_next_pass_tries_again(monkeypatch):
    started = NOW - timedelta(days=30)
    _stripe(monkeypatch, started=started, fail="DELETE")
    db = _db(clients=[_client(retainer_started_at=_iso(started))])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert any("next pass tries again" in w for w in p.warnings)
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
    assert golive.was_charged(db, "c1") is False                       # the trial's $0 invoice only
    db = _db(invoices=[{"client_id": "c1", "amount_paid": 0}, {"client_id": "c1", "amount_paid": 1000}])
    assert golive.was_charged(db, "c1") is True
    assert golive.was_charged(_db(), "c1") is None                     # no evidence either way
