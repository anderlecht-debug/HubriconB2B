"""`hubricon call <client> --file move.json` (referee.py): the red team's R1 and
R4. A buyer who paid on /start with a bank statement or typed prices receives a
sealed call: written on the Record, sealed before anything is sent, emailed
and marked delivered. Delivering it charges nothing: the first month is paid at
signing, and a month after it is charged only once its calls prove $1,000 on the
client's own files (golive.py, 12 Dec 2026).

Fakes for everything: the database (fakedb), Stripe (test_golive.FakeStripe)
and the email path (cli._send_client_email). Nothing leaves the process."""

import copy
import json
from datetime import timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest
from fakedb import FakeDB
from test_golive import NOW, FakeStripe, _iso, _mail, _paid_note
from test_golive import _proven as _graded

from hubricon_engine import billing, cli, golive, grades, measurement, referee, seal

ROOT = Path(__file__).resolve().parents[2]
TODAY = NOW.date()


def _move(**over) -> dict:
    m = copy.deepcopy(referee.MOVE_EXAMPLE)
    m["grade"]["by"] = (TODAY + timedelta(days=45)).isoformat()
    m.update(over)
    return m


def _owner(**kw):
    base = {"id": "c1", "company_name": "Cool Air Co", "contact_email": "owner@coolair.com", "contact_name": "Ollie",
            "status": "pending", "plan": "self_serve", "platform": "any", "monthly_fee_usd": 1000, "free_months": 0,
            "retainer_started_at": _iso(NOW - timedelta(days=2)), "retainer_source": "first_invoice",
            "stripe_customer_id": "cus_1", "stripe_subscription_id": None}
    base.update(kw)
    return base


def _db(client=None, **tables):
    base = dict(clients=[client or _owner()], directives=[], record_seals=[], funnel_events=[_paid_note()],
                client_emails=[], invoices=[])
    base.update(tables)
    return FakeDB(**base)


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.setenv(golive.PRICE_ENV, "price_card")
    monkeypatch.setenv("RESEND_API_KEY", "re_test")
    monkeypatch.setattr(billing, "_stripe", lambda *a, **k: pytest.fail(f"no Stripe call expected: {a}"))


def _in_month_two(**kw):
    """A card client who signed 40 days ago: its paid first month is over and month 2 began 10 days ago."""
    return _owner(retainer_started_at=_iso(NOW - timedelta(days=40)), **kw)


def _proven_db(client=None, usd=1000.0):
    """A client in month 2 with `usd` already proven on an earlier call of that month."""
    return _db(client or _in_month_two(), directives=[_graded(usd, measured=NOW - timedelta(hours=3),
                                                              directive_id="d0", when=NOW - timedelta(days=1))])


def _stripe(monkeypatch, **kw):
    fake = FakeStripe(**kw)
    monkeypatch.setattr(billing, "_stripe", fake)
    return fake


def _text(blocks) -> str:
    return " ".join(b.get("p", "") + " ".join(b.get("ol", [])) for b in blocks)


# -- the move file ----------------------------------------------------------------------------

def test_the_example_move_checks_out_and_comes_back_tidy():
    m = referee.check(_move(move="  Raise the tune-up from $89 to $99.  "), TODAY)
    assert m["kind"] == "price" and m["move"] == "Raise the tune-up from $89 to $99."
    assert (m["low_usd"], m["expected_usd"], m["high_usd"], m["per"]) == (900.0, 1050.0, 1200.0, "month")
    assert m["grade"]["kind"] == "price_realised" and m["grade"]["by"] == (TODAY + timedelta(days=45)).isoformat()
    assert m["rests_on"] == [{"file": "price_list", "says": "Tune-up, $89, 120 a month", "lines": [2]}]
    # the grade's kind may be written as the Record says it
    assert referee.check(_move(grade={**_move()["grade"], "kind": "Forecast check"}), TODAY)["grade"]["kind"] == \
        "forecast_check"


def test_every_problem_in_a_move_is_named_at_once():
    bad = {"kind": "hire", "move": "", "expected_usd": 2000, "low_usd": 900, "high_usd": "lots", "per": "week",
           "grade": {"kind": "unmeasurable", "on": "", "by": TODAY.isoformat(), "when": "soon"},
           "rests_on": [{"file": "", "says": "x", "lines": [0]}], "note": "typo"}
    with pytest.raises(referee.MoveError) as err:
        referee.check(bad, TODAY)
    text = "\n".join(err.value.problems)
    for needle in ("unknown key 'note'", 'kind: "price"', "move: the move in words", "high_usd: a number",
                   'per: "month" or "once"', "grade: unknown key 'when'", "grade.kind: one of",
                   "grade.on:", "grade.by: a day after today", "rests_on[1].file", "rests_on[1].lines"):
        assert needle in text, needle
    with pytest.raises(referee.MoveError, match=r"low_usd ≤ expected_usd ≤ high_usd"):
        referee.check(_move(expected_usd=5000), TODAY)
    with pytest.raises(referee.MoveError, match="rests_on: at least one row"):
        referee.check(_move(rests_on=[]), TODAY)
    with pytest.raises(referee.MoveError, match="within a year"):
        referee.check(_move(grade={**_move()["grade"], "by": (TODAY + timedelta(days=400)).isoformat()}), TODAY)
    # a price realised grade compares 6 weeks after with 6 before, so it cannot be due sooner
    soon = (TODAY + timedelta(days=20)).isoformat()
    with pytest.raises(referee.MoveError, match="at least 6 weeks from today"):
        referee.check(_move(grade={**_move()["grade"], "by": soon}), TODAY)
    assert referee.check(_move(grade={"kind": "direct", "on": "the next statement", "by": soon}), TODAY)
    for v in (True, float("nan"), None):
        with pytest.raises(referee.MoveError):
            referee.check(_move(expected_usd=v), TODAY)
    with pytest.raises(referee.MoveError, match="one JSON object"):
        referee.check([1, 2], TODAY)


def test_a_file_that_is_not_json_or_not_there_is_refused(tmp_path):
    broken = tmp_path / "move.json"
    broken.write_text("{not json")
    with pytest.raises(referee.MoveError, match="not JSON"):
        referee.read_move(broken)
    with pytest.raises(referee.MoveError, match="no such file"):
        referee.read_move(tmp_path / "missing.json")
    good = tmp_path / "good.json"
    good.write_text(json.dumps(_move()))
    assert referee.read_move(good)["kind"] == "price"


# -- delivery ---------------------------------------------------------------------------------

def test_a_bank_or_prices_buyer_gets_a_sealed_call_delivered_and_is_charged_nothing_for_it(monkeypatch):
    sent = _mail(monkeypatch)
    fake = _stripe(monkeypatch)
    db = _db(_in_month_two())
    move = referee.check(_move(), TODAY)
    res = referee.deliver(db, _in_month_two(), move, now=NOW)
    assert res["status"] == "delivered" and res["delivered"] is True and res["charged"] is False

    # 1. on the Record: issued, explicit, the owner-operator's channel, the range as the sealed band
    [d] = db.rows("directives")
    assert (d["channel"], d["kind"], d["module"], d["status"], d["mandate"]) == \
        ("any", "referee_price", "pricing", "issued", "explicit")
    assert d["action_text"] == move["move"] and d["expected_impact_usd"] == 1050.0
    assert (d["evidence"]["delta_p5"], d["evidence"]["delta_p95"]) == (900.0, 1200.0)
    assert d["evidence"]["grade"]["kind"] == "price_realised" and d["evidence"]["rests_on"] == move["rests_on"]
    # 2. sealed, before the email: the called entry carries the move, its dollars and its band
    [entry] = db.rows(seal.TABLE)
    doc = entry["document"]
    assert doc["entry"] == "called" and doc["directive_id"] == d["id"] and doc["expected_usd"] == "1050.00"
    assert doc["band_usd"] == {"p5": "900.00", "p95": "1200.00"} and doc["channel"] == "any"
    assert seal.verify(db, "c1")["status"] == "ok"
    # 3. emailed, once, with its short seal
    [mail] = sent
    assert mail["kind"] == referee.EMAIL_KIND and mail["subject"] == "Your sealed call: $1,050 a month expected"
    text = _text(mail["blocks"])
    assert f"Its seal is {entry['leaf'][:12]}." in text and "The move: Raise the tune-up from $89 to $99." in text
    assert "in a range of $900 to $1,200 a month" in text
    assert "How it is graded: price realised, on what customers paid for tune-ups" in text
    assert ("It compares the 6 weeks after the change against the 6 weeks before, with the season not taken out: "
            "a busier or slower time of year moves the grade too.") in text
    assert "price_list, line 2: Tune-up, $89, 120 a month" in text
    assert ("This is your first sealed call. Your card is not charged for it. It is graded on your own files over "
            "the 30 days after it. After your first month, you only pay in a month whose calls prove $1,000.") in text
    assert "charged $1,000 for it" not in text
    # 4. marked delivered, with the time
    assert d["notified_at"] == NOW.isoformat() and res["delivered_at"] == NOW.isoformat()
    assert any(e["kind"] == referee.DELIVERED_EVENT for e in db.rows("funnel_events"))
    # 5. then the month charge is asked, and charges nothing: nothing is proven yet, and Stripe is not asked
    [month] = res["golive"]["months"]
    assert month["status"] == "open" and month["month"] == 2 and month["proven_usd"] == 0 and fake.writes() == []
    assert "$0.00 proven so far" in res["detail"]
    assert db.rows("clients")[0]["status"] == "pending" and db.rows("clients")[0]["stripe_subscription_id"] is None
    assert not [e for e in db.rows("funnel_events") if e["kind"] == golive.MONTH_CHARGED_EVENT]
    # 6. once the call is graded and $1,000 is proven, its month is charged, once, on that call
    db.rows("directives")[0].update(measured_impact_usd=1050.0, measured_at=(NOW + timedelta(days=45)).isoformat(),
                                    attribution="price_realised")
    later = NOW + timedelta(days=46)
    live = golive.go_live(db, db.rows("clients")[0], now=later)
    assert live["status"] == "charged" and live["charged"] is True and len(fake.charges()) == 1
    assert db.rows("clients")[0]["status"] == "pending" and db.rows("clients")[0]["stripe_subscription_id"] is None
    [event] = [e for e in db.rows("funnel_events") if e["kind"] == golive.MONTH_CHARGED_EVENT]
    assert event["payload"]["month"] == 2 and event["payload"]["directive_id"] == d["id"]
    assert event["payload"]["proven_usd"] == 1050.0 and event["payload"]["days_after_proven"] == 1
    again = golive.go_live(db, db.rows("clients")[0], now=later)
    assert again["status"] == "open" and again["charged"] is False and len(fake.charges()) == 1
    # what a store's sweep measures never closes it: it is graded by hand
    assert measurement.measure([{**d, "status": "approved"}], {}, [], [], [], today=TODAY) == []


def test_running_it_again_resumes_and_never_writes_seals_sends_or_charges_twice(monkeypatch):
    sent = _mail(monkeypatch)
    fake = _stripe(monkeypatch)
    db = _db()
    move = referee.check(_move(), TODAY)
    referee.deliver(db, _owner(), move, now=NOW)
    again = referee.deliver(db, db.rows("clients")[0], move, now=NOW + timedelta(hours=1))
    assert again["status"] == "already_delivered"
    assert len(db.rows("directives")) == 1 and len(db.rows(seal.TABLE)) == 1 and len(sent) == 1
    assert fake.writes() == [] and db.rows("directives")[0]["notified_at"] == NOW.isoformat()


def test_a_call_delivered_once_its_month_has_proven_a_thousand_charges_the_month_once_and_never_twice(monkeypatch):
    sent = _mail(monkeypatch)
    fake = _stripe(monkeypatch)
    db = _proven_db()
    move = referee.check(_move(), TODAY)
    res = referee.deliver(db, _in_month_two(), move, now=NOW)
    assert res["status"] == "delivered" and res["charged"] is True and res["golive"]["status"] == "charged"
    assert len(fake.charges()) == 1 and db.rows("clients")[0]["status"] == "pending"
    [event] = [e for e in db.rows("funnel_events") if e["kind"] == golive.MONTH_CHARGED_EVENT]
    assert event["payload"]["via"] == "call" and event["payload"]["directive_id"] == "d0"
    assert "so $1,000 is charged for it today" in res["detail"]
    again = referee.deliver(db, db.rows("clients")[0], move, now=NOW + timedelta(hours=1))
    assert again["status"] == "already_delivered" and again["charged"] is False
    assert len(fake.charges()) == 1 and len(sent) == 1 and len(db.rows(seal.TABLE)) == 1


def test_a_call_that_cannot_be_sealed_is_never_sent_and_goes_back_to_a_draft(monkeypatch):
    sent = _mail(monkeypatch)
    fake = _stripe(monkeypatch)
    db = _db()
    real = db.table

    def table(name):
        if name == seal.TABLE:
            raise RuntimeError('relation "public.record_seals" does not exist')
        return real(name)

    db.table = table
    res = referee.deliver(db, _owner(), referee.check(_move(), TODAY), now=NOW)
    assert res["status"] == "not_sealed" and res["charged"] is False and sent == [] and fake.calls == []
    [d] = db.rows("directives")
    assert d["status"] == "draft" and not d.get("notified_at")


def test_an_email_that_does_not_go_out_is_not_a_delivery_and_charges_nothing_and_neither_does_the_delivery(monkeypatch):
    fake = _stripe(monkeypatch)
    monkeypatch.setattr(cli, "_send_client_email", lambda *a, **k: False)
    db = _db()
    move = referee.check(_move(), TODAY)
    res = referee.deliver(db, _owner(), move, now=NOW)
    assert res["status"] == "not_sent" and res["charged"] is False and fake.calls == []
    assert "golive" not in res
    assert len(db.rows(seal.TABLE)) == 1 and not db.rows("directives")[0].get("notified_at")
    # the month charge agrees: inside the month paid at signing, nothing is due
    assert golive.go_live(db, db.rows("clients")[0])["status"] == "open"
    sent = _mail(monkeypatch)
    later = NOW + timedelta(hours=2)
    done = referee.deliver(db, db.rows("clients")[0], move, now=later)
    assert done["status"] == "delivered" and done["charged"] is False and done["golive"]["status"] == "open"
    assert len(sent) == 1 and len(db.rows(seal.TABLE)) == 1 and fake.writes() == []
    assert db.rows("directives")[0]["notified_at"] == later.isoformat()


def test_without_the_stripe_keys_a_call_is_still_delivered_and_without_email_nothing_is_written(monkeypatch):
    # Delivering charges nothing, so it needs no Stripe key or price; the month charge,
    # asked after, finds nothing due before it would ask Stripe anything.
    sent = _mail(monkeypatch)
    move = referee.check(_move(), TODAY)
    monkeypatch.delenv("STRIPE_SECRET_KEY")
    monkeypatch.delenv(golive.PRICE_ENV)
    db = _db()
    res = referee.deliver(db, _owner(), move, now=NOW)
    assert res["status"] == "delivered" and res["charged"] is False and res["golive"]["status"] == "open"
    assert len(sent) == 1 and db.rows("clients")[0]["status"] == "pending"
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.delenv("RESEND_API_KEY")
    db = _db()
    res = referee.deliver(db, _owner(), move, now=NOW)
    assert res["status"] == "cannot_send" and "Nothing was written." in res["detail"] and db.writes == []


def test_who_may_receive_a_call(monkeypatch):
    _mail(monkeypatch)
    move = referee.check(_move(), TODAY)
    for c, status in ((_owner(status="churned"), "not_agreed"), (_owner(status="declined"), "not_agreed"),
                      (_owner(contact_email=None), "no_email")):
        db = _db(c)
        assert referee.deliver(db, c, move, now=NOW)["status"] == status
        assert db.writes == []
    # a client weeks after signing still receives its call, charged nothing: its month has proven nothing yet
    long_ago = _owner(retainer_started_at=_iso(NOW - timedelta(days=42)))
    db = _db(long_ago)
    res = referee.deliver(db, long_ago, move, now=NOW)
    assert res["status"] == "delivered" and res["charged"] is False and res["golive"]["status"] == "open"


def test_a_dry_run_writes_nothing_and_shows_the_email(monkeypatch):
    sent = _mail(monkeypatch)
    db = _db()
    res = referee.deliver(db, _owner(), referee.check(_move(), TODAY), dry=True, now=NOW)
    assert res["status"] == "dry" and db.writes == [] and sent == []
    assert res["subject"] == "Your sealed call: $1,050 a month expected"
    assert ("Delivering it charges nothing: after the first month, a month is charged only once its calls prove "
            "$1,000.") in res["detail"]
    assert "Nothing was written." in res["detail"]


def test_a_declined_card_still_delivers_the_call_and_charges_nothing(monkeypatch):
    _mail(monkeypatch)
    fake = _stripe(monkeypatch, declined=True)
    db = _proven_db()                                           # month 2 proved $1,000, so the card is asked
    res = referee.deliver(db, _in_month_two(), referee.check(_move(), TODAY), now=NOW)
    assert res["status"] == "delivered" and res["charged"] is False and res["golive"]["status"] == "declined"
    assert len(fake.charges()) == 1
    assert fake.subs == {} and db.rows("clients")[0]["status"] == "pending"


def test_a_live_store_client_gets_the_call_on_its_store_and_no_go_live(monkeypatch):
    sent = _mail(monkeypatch)
    store = _owner(plan="retainer", platform="shopify", status="active", stripe_subscription_id="sub_r")
    db = _db(store)
    res = referee.deliver(db, store, referee.check(_move(kind="cost", grade={**_move()["grade"], "kind": "direct"}),
                                                   TODAY), now=NOW)
    assert res["status"] == "delivered" and "golive" not in res
    [d] = db.rows("directives")
    assert (d["channel"], d["kind"], d["module"]) == ("shopify", "referee_cost", "general")
    assert "first sealed call" not in _text(sent[0]["blocks"])


def test_a_database_without_the_migration_refuses_the_owner_operator_call_and_names_it(monkeypatch):
    _mail(monkeypatch)
    _stripe(monkeypatch)
    db = _db()
    real = db.table

    def table(name):
        q = real(name)
        if name == "directives":
            def refuse(_row):
                raise RuntimeError('new row violates check constraint "directives_channel_check"')
            q.insert = refuse
        return q

    db.table = table
    res = referee.deliver(db, _owner(), referee.check(_move(), TODAY), now=NOW)
    assert res["status"] == "not_written" and grades.MIGRATION in res["detail"]


# -- the command line -------------------------------------------------------------------------

def _run(monkeypatch, db, **args):
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    monkeypatch.setattr(cli.dbmod, "resolve_client", lambda _db, _i: {"id": "c1"})
    cli.cmd_call(SimpleNamespace(client="owner@coolair.com", **args))


def test_hubricon_call_names_every_problem_and_writes_nothing(monkeypatch, tmp_path, capsys):
    path = tmp_path / "move.json"
    path.write_text(json.dumps({**_move(), "per": "week"}))
    db = _db()
    with pytest.raises(SystemExit) as stop:
        _run(monkeypatch, db, file=str(path), dry=False)
    assert "Nothing was written" in str(stop.value.code) and 'per: "month" or "once"' in str(stop.value.code)
    assert db.writes == []


def test_hubricon_call_delivers_and_charges_nothing_until_a_thousand_is_proven(monkeypatch, tmp_path, capsys):
    _mail(monkeypatch)
    fake = _stripe(monkeypatch)
    path = tmp_path / "move.json"
    path.write_text(json.dumps(_move()))
    db = _db()
    _run(monkeypatch, db, file=str(path), dry=True)
    assert db.writes == [] and "Subject: Your sealed call" in capsys.readouterr().out
    _run(monkeypatch, db, file=str(path), dry=False)            # a delivery is a success, not a refusal
    out = capsys.readouterr().out
    assert "sealed, emailed to owner@coolair.com and marked delivered" in out and "nothing is due" in out
    assert fake.writes() == [] and db.rows("clients")[0]["status"] == "pending"


def test_hubricon_call_delivers_and_charges_the_month_when_it_has_already_proven_a_thousand(monkeypatch, tmp_path,
                                                                                            capsys):
    _mail(monkeypatch)
    fake = _stripe(monkeypatch)
    path = tmp_path / "move.json"
    path.write_text(json.dumps(_move()))
    db = _proven_db()
    _run(monkeypatch, db, file=str(path), dry=False)
    out = capsys.readouterr().out
    assert "sealed, emailed to owner@coolair.com and marked delivered" in out
    assert "so $1,000 is charged for it today" in out and len(fake.charges()) == 1


def test_the_inner_loop_ends_with_the_command_for_a_real_client():
    doc = (ROOT / "docs" / "agents" / "INNER_LOOP.md").read_text()
    last = [line for line in doc.splitlines() if line.startswith("| 8 |")]
    assert last and "hubricon call <client> --file" in last[0], "the last step of the route names the command"
