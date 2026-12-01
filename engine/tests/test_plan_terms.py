"""Managed Profit's terms only where they hold (selfserve.plan_of: the rule of planOf,
which PR #40 adds to portal.html).

A 'retainer' row made since midnight in Dallas on 28 November 2026 is the column's
default (onboarding.provision, api/gate.js's recovery intent, scripts/new-client.mjs),
not a yes to Managed Profit. Once such a row reaches 'agreed' (`hubricon retainer`), the
engine used to give it every Managed Profit term: a standing mandate that approves on
silence, a Proving Month, a month judged against $6,000 and the letters that name them.
Each test here holds one of those paths: a post-28-Nov row at 'agreed' gets none of it,
a pre-28-Nov one with a yes still gets its terms, and the rule's edge is the minute."""

from datetime import date, datetime, timedelta, timezone

import pytest

from fakedb import FakeDB as Rows
from hubricon_engine import billing, briefing, issue, onboarding, referral, selfserve

PRE = {"id": "c1", "plan": "retainer", "status": "pending", "contact_email": "dana@acme.test", "company_name": "Acme",
       "contact_name": "Dana Reyes", "platform": "amazon", "free_months": 1, "monthly_fee_usd": 6000,
       "created_at": "2026-10-01T15:00:00+00:00", "retainer_started_at": "2026-10-05T00:00:00+00:00"}
# A 'retainer' row made today and given a yes with `hubricon retainer`: the column's default.
POST = {**PRE, "created_at": "2026-11-30T15:00:00+00:00", "retainer_started_at": "2026-11-30T00:00:00+00:00"}


# -- the rule ----------------------------------------------------------------------

def test_the_rule_is_portal_planOf():
    assert selfserve.plan_of(PRE) == "managed"
    assert selfserve.plan_of(POST) is None
    assert selfserve.plan_of({**PRE, "plan": "self_serve"}) == "card"
    assert selfserve.plan_of({**PRE, "plan": "recovery"}) is None
    no_plan = {k: v for k, v in PRE.items() if k != "plan"}
    assert selfserve.plan_of(no_plan) is None, "a row read without its plan says nothing"
    assert selfserve.plan_of(None) is None


def test_the_edge_is_midnight_in_dallas():
    before = {**POST, "created_at": "2026-11-28T05:59:59Z", "retainer_started_at": None}
    at = {**POST, "created_at": "2026-11-28T06:00:00Z", "retainer_started_at": None}
    call = datetime(2026, 11, 27, 18, 0, tzinfo=timezone.utc)
    assert selfserve.plan_of(before, call) == "managed"
    assert selfserve.plan_of(at, call) is None
    # the same moment in another offset reads the same
    assert selfserve.plan_of({**before, "created_at": "2026-11-27T23:59:59-06:00"}, call) == "managed"
    assert selfserve.plan_of({**at, "created_at": "2026-11-28T00:00:00-06:00"}, call) is None


def test_a_yes_dated_before_the_day_holds_even_on_a_later_row():
    started = {**POST, "retainer_started_at": "2026-11-27T00:00:00+00:00"}
    assert selfserve.plan_of(started) == "managed"
    assert selfserve.plan_of({**started, "retainer_started_at": "2026-11-28T00:00:00+00:00"}) is None


def test_before_a_yes_only_a_call_on_the_books_makes_it_managed():
    prospect = {**PRE, "retainer_started_at": None}
    assert selfserve.plan_of(prospect) is None
    assert selfserve.plan_of(prospect, datetime(2026, 10, 3, tzinfo=timezone.utc)) == "managed"
    assert selfserve.plan_of({**prospect, "status": "declined"}) == "managed"


def test_a_partial_row_is_read_again_and_a_failed_read_is_not_managed():
    db = Rows(clients=[PRE])
    assert selfserve.managed_plan(db, {"id": "c1"}) is True
    assert selfserve.managed_plan(Rows(clients=[POST]), {"id": "c1"}) is False

    class Broken:
        def table(self, _name):
            raise RuntimeError("down")
    assert selfserve.managed_plan(Broken(), {"id": "c1"}) is False


# -- the standing mandate (issue.py) ------------------------------------------------

def _draft(**kw):
    return {"id": "d1", "client_id": "c1", "channel": "amazon", "status": "draft", "module": "advertising",
            "mandate": "standing", "action_text": "Cut the bid", "expected_impact_usd": 100.0,
            "issued_at": None, "notified_at": None, "veto_closes_at": None, **kw}


@pytest.mark.parametrize("row,standing", [(PRE, True), (POST, False)])
def test_only_managed_profit_issues_a_standing_move(monkeypatch, row, standing):
    sent = []
    monkeypatch.setattr("hubricon_engine.notify.email_configured", lambda: True)
    monkeypatch.setattr("hubricon_engine.notify.send_email", lambda *a, **k: sent.append(a) or True)
    monkeypatch.setattr(issue, "_seal_promises", lambda *a, **k: {"status": "skipped"})
    monkeypatch.setattr(issue, "_record_line", lambda *a, **k: None)
    db = Rows(clients=[row], directives=[_draft()], mandates=[])
    res = issue.issue_drafts(db, row, "amazon", "https://x/portal", send=True)
    assert res["issued"] == 1 and res["notified"] is True
    d = db.rows("directives")[0]
    assert (d["mandate"] == "standing") is standing
    _to, subject, text = sent[0][:3]
    assert ("unless you say no" in text) is standing
    assert ("for you to make" in subject) is not standing


@pytest.mark.parametrize("row,approved", [(PRE, 1), (POST, 0)])
def test_silence_is_a_yes_only_inside_managed_profit(row, approved):
    past = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    db = Rows(clients=[row], directives=[_draft(status="issued", notified_at=past, veto_closes_at=past,
                                                issued_at=past)])
    assert issue.close_veto_windows(db, row, "amazon")["auto_approved"] == approved
    assert db.rows("directives")[0]["status"] == ("approved" if approved else "issued")


# -- the Profit Brief's sentence about moves (briefing.py) ---------------------------

def test_the_brief_names_a_mandate_only_for_managed_profit():
    for row, mandate in ((PRE, True), (POST, False)):
        moves = [_draft(status="issued", module="pricing", action_text="Raise SKU-1 to $21.99",
                        evidence={})]
        memo = briefing.build_memo("Acme", "Dana", {}, moves, [], [], 0.0, 0, issue_number=2,
                                   card=not selfserve.is_managed(row))
        assert (briefing.MANDATE_SENTENCE in memo) is mandate
        assert (selfserve.MOVES_SENTENCE in memo) is not mandate


# -- the months and the $6,000 gate (cli._close_months, billing.due_to_start) ---------

def test_no_month_is_written_for_a_row_not_on_managed_profit():
    from hubricon_engine import cli
    old_post = {**POST, "retainer_started_at": "2026-12-01T00:00:00+00:00"}
    assert cli._close_months(Rows(clients=[old_post]), old_post, "run1", "amazon", today=date(2027, 3, 1)) == []


def test_no_fee_starts_for_a_row_not_on_managed_profit():
    due, why, first = billing.due_to_start(POST, date(2027, 3, 1))
    assert due is False and first is None and "Managed Profit" in why
    due, _why, first = billing.due_to_start(PRE, date(2027, 3, 1))
    assert due is True and first is not None


# -- the Proving Month and its letter (onboarding.py) -------------------------------

def test_the_proving_month_is_managed_profits_alone():
    assert onboarding.proving_month(PRE) is not None
    assert onboarding.proving_month(POST) is None


def test_no_agreed_letter_confirms_a_proving_month_that_does_not_exist():
    ok, why = onboarding.deliver_agreed(Rows(clients=[POST]), POST, live=True,
                                        now=datetime(2026, 11, 30, 18, tzinfo=timezone.utc))
    assert ok is False and "Managed Profit" in why


# -- the letters (onboarding.email_spec) --------------------------------------------

def _text(kind, **ctx):
    return onboarding.render_text(onboarding.email_spec(kind, "Sam", "https://x/intake?t=1", **ctx))


def test_the_files_letter_names_the_fee_only_on_managed_profit():
    assert "$6,000" in _text("files", managed=True)
    assert "$6,000" not in _text("files") and "Managed Profit" not in _text("files")


def test_no_letter_says_managed_profit_stays_open():
    for kind in ("recovery_welcome", "downsell"):
        assert "stays open" not in _text(kind)
    assert "Managed Profit" not in _text("recovery_welcome")


# -- the referral month (referral.py) -----------------------------------------------

def test_the_referral_month_is_asked_only_on_managed_profit(monkeypatch):
    monkeypatch.setattr(referral, "ask_due", lambda *a, **k: True)
    monkeypatch.setattr(referral, "touched", lambda *a, **k: False)
    assert referral.ask_if_due(Rows(clients=[POST], consents=[]), POST, {}, [], send=False) == []
    assert referral.ask_if_due(Rows(clients=[PRE], consents=[]), PRE, {}, [], send=False) != []


# -- the edges the red team asked for ----------------------------------------------

def test_postgrest_fractional_seconds_read_the_same():
    call = datetime(2026, 11, 27, 18, 0, tzinfo=timezone.utc)
    row = {**POST, "retainer_started_at": None}
    assert selfserve.plan_of({**row, "created_at": "2026-11-28T05:59:59.999999+00:00"}, call) == "managed"
    assert selfserve.plan_of({**row, "created_at": "2026-11-28T06:00:00.000001+00:00"}, call) is None
    assert selfserve.plan_of({**row, "created_at": "2026-11-28T06:00:00.5Z"}, call) is None


def test_a_row_made_since_cannot_have_its_yes_backdated_onto_managed_profit(monkeypatch):
    from types import SimpleNamespace
    from hubricon_engine import cli
    row = {**POST, "retainer_started_at": None}
    db = Rows(clients=[row], client_touches=[], funnel_events=[])
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    monkeypatch.setattr(cli, "_full_client", lambda _db, _ident: dict(row))
    with pytest.raises(SystemExit) as stop:
        cli.cmd_retainer(SimpleNamespace(client="dana@acme.test", started="2026-11-27", source="client_yes",
                                         show=False))
    assert "cannot be dated 2026-11-27" in str(stop.value)
    assert db.rows("clients")[0]["retainer_started_at"] is None


def test_an_unknown_plan_prospect_is_promised_no_call_and_no_notice():
    from hubricon_engine import operator
    memo = "Dear Dana,\n\nNothing needs your decision this period — the watch continues either way.\n"
    letter = operator.Pass._first_read_letter(memo, [], "booked", card=False, managed=False)
    assert "Managed Profit" not in letter and "notice" not in letter
    assert "Nothing in this read changes anything in your account." in letter
    close = onboarding._read_ready_close("booked", None, card=False, managed=False)
    assert "call" not in close and "notice" not in close
    # a Managed Profit prospect with a call on the books keeps the words of their terms
    assert "on your call" in onboarding._read_ready_close("booked", None, card=False, managed=True)
