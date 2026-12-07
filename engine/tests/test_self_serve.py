"""The card plan: $1,000 a month, paid on the page, no call (2026-11-28).

A client on plan 'self_serve' is charged by Stripe each month whatever the
month measured. So none of the guarantee's machinery may touch them: no free
month to end, no subscription started from here, no invoice gated, voided or
refunded, no Proving Month letter, no upload reminder that counts from a call,
no referral ask priced in free months. The one thing this code owes when they
leave is a true letter with the full export.

All on the fake database. A Stripe call from any of these paths fails the test:
nothing here reaches Supabase, Stripe or Resend."""

import re
from datetime import date, datetime, timedelta, timezone

import pytest

from hubricon_engine import billing, briefing, cli, issue, monthly, onboarding, operator, referral, selfserve, value
from fakedb import FakeDB


NOW = datetime.now(timezone.utc)
START = date.today() - timedelta(days=100)

# Words the old offer's letters carry and the card plan must never read.
UNTRUE = ("Managed Profit", "Proving Month", "free month", "refund", "bank", "ACH", "seat", "invoice",
          "kickoff", "call", "$6,000", "6,000")


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.setenv("STRIPE_PRICE_ID", "price_retainer")
    monkeypatch.delenv("RESEND_API_KEY", raising=False)
    monkeypatch.setattr(billing, "_stripe", lambda *a, **k: pytest.fail(f"no Stripe call expected: {a}"))


def _client(**kw):
    base = {"id": "c1", "company_name": None, "contact_email": "owner@store.com", "contact_name": "Olive Owner",
            "status": "active", "platform": "shopify", "plan": "self_serve", "monthly_fee_usd": 1000,
            "free_months": 0, "retainer_started_at": START.isoformat(), "retainer_source": "first_invoice",
            "stripe_customer_id": "cus_1", "stripe_subscription_id": "sub_1",
            "exit_trued_up_at": None, "exit_refund_usd": None}
    base.update(kw)
    return base


def _db(**tables):
    base = dict(clients=[_client()], data_requests=[], client_emails=[], client_touches=[], directives=[],
                recovery_claims=[], invoices=[], record_months=[], uploads=[], briefings=[], bookings=[])
    base.update(tables)
    return FakeDB(**base)


def _mail(monkeypatch, ok=True):
    """Every client email, captured and logged as the real sender logs it."""
    sent = []

    def fake(db, client, kind, ref_id, subject, blocks, send):
        if not send:
            return False
        if db.table("client_emails").select("id").eq("client_id", client["id"]).eq("kind", kind) \
                .eq("ref_id", str(ref_id)).execute().data:
            return False
        if not ok:
            return False
        sent.append({"to": client["contact_email"], "kind": kind, "ref": str(ref_id), "subject": subject,
                     "blocks": blocks})
        db.table("client_emails").insert({"client_id": client["id"], "kind": kind, "ref_id": str(ref_id),
                                          "subject": subject}).execute()
        return True

    monkeypatch.setattr(cli, "_send_client_email", fake)
    monkeypatch.setattr(operator, "email_configured", lambda: True)
    return sent


def _text(blocks) -> str:
    return " ".join(b.get("p", "") + " ".join(b.get("ol", [])) + b.get("button", "") for b in blocks)


def _no_old_words(text: str) -> None:
    # "Sealed call" is the card plan's own word for a move called and sealed
    # (go-live, 29 Nov 2026), not the phone call the old offer sold.
    text = re.sub(r"\bsealed calls?\b", "", text, flags=re.IGNORECASE)
    for word in UNTRUE:
        whole = r"(?<![A-Za-z0-9])" + re.escape(word) + r"(?![A-Za-z0-9])"
        assert not re.search(whole, text, re.IGNORECASE), f"“{word}” is untrue on the card plan: {text}"


# -- the plan's own facts ---------------------------------------------------------------------

def test_the_plan_is_a_thousand_dollars_a_month_with_no_free_month():
    assert selfserve.PLAN == "self_serve" and selfserve.MONTHLY_FEE_USD == 1000 and selfserve.FREE_MONTHS == 0
    assert selfserve.is_self_serve(_client()) and not selfserve.is_self_serve(_client(plan="retainer"))
    assert not selfserve.is_self_serve({}) and not selfserve.is_self_serve(None)


def test_a_stored_zero_free_months_is_zero_and_a_missing_one_is_the_default():
    assert selfserve.free_months({"free_months": 0}) == 0
    assert selfserve.free_months({"free_months": None}) == 1 and selfserve.free_months({}) == 1
    assert selfserve.free_months({"free_months": 2}) == 2
    # The month list reads it the same way: with none free, the first month is billable.
    first = monthly.billing_months(_client(), date.today())[0]
    assert first["free"] is False
    assert monthly.billing_months(_client(plan="retainer", free_months=None), date.today())[0]["free"] is True


# -- billing: Stripe charges the card; nothing here starts, gates, voids or refunds -----------

def test_the_billing_pass_never_starts_or_gates_a_card_subscription(monkeypatch):
    sent = _mail(monkeypatch)
    # Months past any free month, a draft invoice on file, and once with no
    # subscription id at all: the retainer road would start one, or gate the draft.
    draft = {"id": "i1", "client_id": "c1", "stripe_invoice_id": "in_1", "status": "draft", "amount_due": 1000,
             "amount_paid": 0, "period_start": (date.today() - timedelta(days=5)).isoformat(),
             "stripe_customer_id": "cus_1"}
    for sub in ("sub_1", None):
        db = _db(clients=[_client(stripe_subscription_id=sub)], invoices=[dict(draft)])
        before = dict(db.rows("clients")[0])
        p = operator.Pass(db, send=True, dry=False)
        p.billing()
        assert db.rows("clients")[0] == before and db.rows("invoices")[0]["status"] == "draft"
        assert p.warnings == [] and sent == []


def test_due_to_start_refuses_the_card_plan_before_anything_else():
    ok, why, first = billing.due_to_start(_client(stripe_subscription_id=None))
    assert ok is False and first is None and "card plan" in why


def test_a_failed_card_gets_no_returned_bank_payment_letter(monkeypatch):
    sent = _mail(monkeypatch)
    db = _db(clients=[_client(status="past_due")],
             invoices=[{"id": "i1", "client_id": "c1", "stripe_invoice_id": "in_1", "status": "open",
                        "amount_due": 1000, "amount_paid": 0, "stripe_customer_id": "cus_1",
                        "period_start": (date.today() - timedelta(days=3)).isoformat()}])
    said = []
    p = operator.Pass(db, send=True, dry=False)
    monkeypatch.setattr(p, "say", said.append)
    p.billing()
    assert sent == [] and p.warnings == []
    assert any("card plan" in line and "no letter goes from here" in line for line in said)
    assert db.rows("invoices")[0]["status"] == "open" and db.rows("clients")[0]["status"] == "past_due"


def test_no_month_row_is_written_for_the_card_plan():
    class Untouched:
        def table(self, name):
            pytest.fail(f"the card plan closes no month, so nothing reads {name}")

    assert cli._close_months(Untouched(), _client(), "run-1", "shopify") == []


# -- leaving: one true letter with the export, and nothing in Stripe ----------------------------

def test_a_card_client_who_leaves_gets_one_true_letter_and_no_stripe_call(monkeypatch):
    sent = _mail(monkeypatch)
    # Charged on go-live, as the invoice mirror shows: the letter says "not charged again".
    paid = {"id": "i1", "client_id": "c1", "stripe_invoice_id": "in_1", "status": "paid", "amount_due": 1000,
            "amount_paid": 1000, "stripe_customer_id": "cus_1", "period_start": START.isoformat()}
    db = _db(clients=[_client(status="churned")], invoices=[paid])
    for _ in range(3):
        p = operator.Pass(db, send=True, dry=False)
        p.billing()
        p.data_requests()
        assert p.warnings == [] or all("export" in w for w in p.warnings)
    [mail] = sent                                                           # never twice
    assert mail["kind"] == "exit_true_up" and mail["subject"] == "Your Hubricon subscription has ended"
    text = _text(mail["blocks"])
    assert "Your card is not charged again." in text and "changed nothing in your account" in text
    assert "Profit Record export" in text                                   # the export, stored or on its way
    _no_old_words(mail["subject"] + " " + text)
    row = db.rows("clients")[0]
    assert row["exit_trued_up_at"] and row["exit_refund_usd"] == 0


def test_the_row_is_stamped_only_once_the_letter_has_gone(monkeypatch):
    # A pass with no mail key says so and leaves the row for the next one.
    db = _db(clients=[_client(status="churned")])
    said = []
    p = operator.Pass(db, send=False, dry=False)
    monkeypatch.setattr(p, "say", said.append)
    p.billing()
    assert db.rows("clients")[0]["exit_trued_up_at"] is None and db.rows("client_emails") == []
    assert any("waits for a pass that can send email" in line for line in said)

    # A send that fails warns, and still does not stamp.
    _mail(monkeypatch, ok=False)
    p = operator.Pass(db, send=True, dry=False)
    p.billing()
    assert db.rows("clients")[0]["exit_trued_up_at"] is None
    assert any("did not send" in w for w in p.warnings)

    # The pass that can send does both.
    sent = _mail(monkeypatch)
    operator.Pass(db, send=True, dry=False).billing()
    assert len(sent) == 1 and db.rows("clients")[0]["exit_trued_up_at"]


def test_a_dry_run_says_what_would_go_and_changes_nothing(monkeypatch):
    sent = _mail(monkeypatch)
    db = _db(clients=[_client(status="churned")])
    said = []
    p = operator.Pass(db, send=True, dry=True)
    monkeypatch.setattr(p, "say", said.append)
    p.billing()
    assert sent == [] and db.rows("clients")[0]["exit_trued_up_at"] is None and db.rows("client_emails") == []
    assert any(line.startswith("[dry]") and "Nothing is voided or refunded" in line for line in said)


def test_the_exit_clock_of_a_cancelled_card_client_closes_with_the_letter(monkeypatch):
    sent = _mail(monkeypatch)
    clock = {"id": "exit-1", "client_id": "c1", "kind": "exit", "requester_email": "owner@store.com",
             "opened_at": (NOW - timedelta(hours=1)).isoformat(),
             "due_at": (NOW + timedelta(days=7)).isoformat(), "closed_at": None}
    db = _db(clients=[_client(status="churned")], data_requests=[clock])
    p = operator.Pass(db, send=True, dry=False)
    p.billing()
    p.data_requests()
    assert len(sent) == 1
    closed = [r for r in db.rows("data_requests") if r["kind"] == "exit"][0]
    assert closed["closed_at"] and closed["outcome"] == selfserve.EXIT_OUTCOME
    # a first month may have come back under the money-back promise, so the outcome never says nothing was refunded
    assert "nothing voided" in closed["outcome"] and "refunded" not in closed["outcome"]


def test_the_exit_letter_reads_true_with_a_stored_export_and_with_none():
    until = datetime(2026, 12, 5, tzinfo=timezone.utc)
    for export in ({"url": "https://store.test/x.zip", "expires_at": until}, {"pending": True}, None):
        for charged in (True, False, None):
            subject, blocks = billing.self_serve_exit_letter(export, (None, []), charged=charged)
            text = _text(blocks)
            assert subject == selfserve.EXIT_SUBJECT and blocks[-1] == selfserve.EXIT_CLOSE
            assert "Profit Record" in text
            _no_old_words(subject + " " + text)
    # Go-live never came because the card was declined every day: the short letter, as true.
    subject, blocks = billing.self_serve_exit_letter(None, (None, []), charged=False, declined_days=7)
    assert subject == selfserve.DECLINED_OUT_SUBJECT and blocks[-1] == selfserve.EXIT_CLOSE
    text = _text(blocks)
    assert "first sealed call" not in text and "Your bank declined your first $1,000 charge" in text
    assert not re.search(r"\b(refund|invoice|Managed Profit|Proving Month|\$6,000)\b", text, re.I)


def test_a_card_client_who_leaves_before_go_live_is_told_nothing_was_charged(monkeypatch):
    sent = _mail(monkeypatch)
    trial = {"id": "i0", "client_id": "c1", "stripe_invoice_id": "in_0", "status": "paid", "amount_due": 0,
             "amount_paid": 0, "stripe_customer_id": "cus_1", "period_start": START.isoformat()}
    db = _db(clients=[_client(status="churned")], invoices=[trial])
    operator.Pass(db, send=True, dry=False).billing()
    [mail] = sent
    assert mail["subject"] == selfserve.EXIT_SUBJECT
    assert "Your card was not charged, and it will not be." in _text(mail["blocks"])
    assert "not charged again" not in _text(mail["blocks"])


# -- no Proving Month, no call, no ask priced in free months ----------------------------------

def test_there_is_no_proving_month_and_no_agreed_letter():
    c = _client(retainer_started_at=NOW.isoformat())
    assert onboarding.proving_month(c) is None
    ok, why = onboarding.deliver_agreed(_db(clients=[c]), c, live=True)
    assert ok is False and "card plan" in why
    # A retainer row keeps its Proving Month; one stored with none free has none to name.
    assert onboarding.proving_month(_client(plan="retainer", free_months=1))["free_months"] == 1
    assert onboarding.proving_month(_client(plan="retainer", free_months=0)) is None


def test_the_nudges_pass_writes_nothing_to_a_card_client_with_no_files(monkeypatch):
    sent = _mail(monkeypatch)
    # Paid two weeks ago, nothing uploaded, a welcome on file: the retainer road
    # would send the files reminder and then the $6,000 downsell.
    paid = (NOW - timedelta(days=20)).isoformat()
    db = _db(clients=[_client(retainer_started_at=paid, retainer_source=None)],
             client_touches=[{"client_id": "c1", "kind": "welcome", "sent_at": paid}])
    p = operator.Pass(db, send=True, dry=False)
    monkeypatch.setattr(p, "_reonboard", lambda *a, **k: pytest.fail("no reminder goes to the card plan"))
    monkeypatch.setattr(onboarding, "deliver_agreed", lambda *a, **k: pytest.fail("no agreed letter either"))
    p.nudges()
    assert sent == [] and len(db.rows("client_touches")) == 1


def test_the_referral_ask_is_never_appended_for_the_card_plan():
    class Untouched:
        def table(self, name):
            pytest.fail(f"the ask is not considered for the card plan, so nothing reads {name}")

    ledger = {"roi_multiple": 9.0, "value_total": 9000.0}
    assert referral.ask_if_due(Untouched(), _client(), ledger, [], send=True) == []


def test_the_measured_figure_carries_no_first_month_clock():
    ledger = {"value_total": 420.0, "as_of": date.today().isoformat()}
    card = value.proven_from(_client(retainer_started_at=date.today().isoformat()), ledger, [])
    assert card["label"] == value.MEASURED_LABEL and card["usd"] == 420.0
    held = value.proven_from(_client(plan="retainer", retainer_started_at=date.today().isoformat()), ledger, [])
    assert "your first month closes" in held["label"]


# -- moves: the owner makes every one, and nothing goes live on silence -----------------------

def _move(i, module="pricing", kind="price_step", **kw):
    base = {"id": f"d{i}", "client_id": "c1", "channel": "shopify", "status": "draft", "module": module,
            "kind": kind, "mandate": "standing", "action_text": f"Raise SKU-{i} by 4%.",
            "expected_impact_usd": 100.0 * i, "issued_at": None, "notified_at": None, "veto_closes_at": None,
            "evidence": {}}
    base.update(kw)
    return base


# What only Managed Profit can say: Hubricon holds a seat and moves inside a standing yes.
MANAGED_ONLY = ("standing", "mandate", "go ahead", "goes live", "go live", "unless you say no", "window",
                "Managed Profit", "seat", "kickoff", "Proving Month")


def _no_managed_words(text: str) -> None:
    for words in MANAGED_ONLY:
        assert words.lower() not in text.lower(), f"“{words}” is untrue on the card plan: {text}"


def _capture_notices(monkeypatch) -> list:
    mails = []
    monkeypatch.setattr("hubricon_engine.notify.email_configured", lambda: True)
    monkeypatch.setattr("hubricon_engine.notify.send_email",
                        lambda to, subject, text, html=None, **k: mails.append((subject, text)) or True)
    return mails


def test_a_card_clients_moves_are_theirs_to_make_and_none_goes_live_on_silence(monkeypatch):
    mails = _capture_notices(monkeypatch)
    db = _db(directives=[_move(1), _move(2, module="advertising", kind="ad_bleed_terms")])
    # The caller's row may carry no plan: the gate reads the client as they are now.
    res = issue.issue_drafts(db, {"id": "c1", "contact_email": "owner@store.com", "platform": "shopify"},
                             "shopify", "https://x/portal", send=True)
    assert res["issued"] == 2 and res["notified"] is True
    # Pricing and advertising are standing by default (issue.DEFAULT_MANDATE); not here.
    assert all(d["mandate"] == "explicit" for d in db.rows("directives"))
    [(subject, text)] = mails
    assert subject == "2 moves for you to make — $300 expected"
    assert "Hubricon changes nothing in your account" in text and "silence is never a yes" in text
    assert "say yes to it in Hubricon" in text
    _no_managed_words(subject + " " + text)

    # The window passes: nothing is approved for them. Three weeks on, it lapses.
    for d in db.rows("directives"):
        d["veto_closes_at"] = (NOW - timedelta(hours=1)).isoformat()
    assert issue.close_veto_windows(db, _client(), "shopify")["auto_approved"] == 0
    assert all(d["status"] == "issued" for d in db.rows("directives"))
    for d in db.rows("directives"):
        d["issued_at"] = (NOW - timedelta(days=issue.EXPLICIT_LAPSE_DAYS + 1)).isoformat()
    assert issue.close_veto_windows(db, _client(), "shopify")["lapsed"] == 2


def test_a_managed_clients_notice_is_unchanged(monkeypatch):
    mails = _capture_notices(monkeypatch)
    db = _db(clients=[_client(plan="retainer")], directives=[_move(1)])
    issue.issue_drafts(db, _client(plan="retainer"), "shopify", "https://x/portal", send=True)
    assert db.rows("directives")[0]["mandate"] == "standing"
    [(subject, text)] = mails
    assert "unless you say no" in subject and "Inside your standing mandate" in text


def test_nobody_at_hubricon_is_chased_to_make_a_move_the_owner_made():
    said_yes = (date.today() - timedelta(days=issue.EXECUTION_SLA_DAYS + 3)).isoformat()
    made = _move(1, status="approved", responded_at=said_yes, executed_at=None)
    assert issue.overdue_executions(_db(directives=[made]), _client(), "shopify") == []
    # Read from the database when the caller's row carries no plan.
    assert issue.overdue_executions(_db(directives=[made]), {"id": "c1"}, "shopify") == []
    managed = _db(clients=[_client(plan="retainer")], directives=[made])
    assert len(issue.overdue_executions(managed, _client(plan="retainer"), "shopify")) == 1


def test_the_first_read_and_its_email_say_the_moves_are_the_owners():
    stock = "Nothing needs your decision this period — the watch continues either way."
    memo = f"Profit Brief No. 001\n\nDear Olive,\n\n{stock}\n\n— Hubricon"
    card = operator.Pass._first_read_letter(memo, [], "agreed", card=True)
    assert selfserve.FIRST_READ_NEXT in card and stock not in card
    _no_managed_words(card)
    assert "standing yes" in operator.Pass._first_read_letter(memo, [], "agreed")

    spec = onboarding.email_spec("teardown_ready", "Olive", "https://x/intake", "https://x/portal", "shopify",
                                 stage="agreed", call_at=None, missing=[], card_plan=True)
    assert spec["blocks"][-1] == {"p": selfserve.READ_READY_CLOSE}
    text = _text(spec["blocks"])
    _no_managed_words(text)
    assert not re.search(r"\bcall\b", text, re.I)


def test_the_profit_brief_and_its_video_name_no_mandate_for_the_card_plan():
    issued = [_move(1, status="issued", mandate="explicit")]
    made = [_move(2, status="approved", mandate="explicit", responded_at=NOW.isoformat())]
    memo = briefing.build_memo("Store", "Olive", None, issued, [], [], 0.0, 0, issue_number=2,
                               channel="shopify", card=True)
    assert selfserve.MOVES_SENTENCE in memo and briefing.MANDATE_SENTENCE not in memo
    _no_managed_words(memo)
    beats = briefing.build_beats("Store", "Olive", None, issued + made, [], [], 0.0, 0, card=True)
    spoken = " ".join(b["speech"] + " " + " ".join(" ".join(p) for p in b["points"]) for b in beats)
    assert "GOING LIVE" not in spoken and "standing" not in spoken
    # A managed client's brief keeps its going-live line.
    managed = briefing.build_beats("Store", "Olive", None, issued + made, [], [], 0.0, 0)
    assert any(p[0] == "GOING LIVE" for b in managed for p in b["points"])


def test_the_weekly_note_says_a_card_clients_yes_is_a_move_they_made():
    since = NOW - timedelta(days=7)
    rows = [_move(1, status="approved", mandate="explicit", created_at=NOW.isoformat()),
            _move(2, status="issued", mandate="explicit", created_at=NOW.isoformat()),
            _move(3, status="draft", created_at=NOW.isoformat())]
    lines = " ".join(briefing.note_found_lines(rows, since, card=True))
    assert "you made it" in lines and "yours to make" in lines and "before you make it" in lines
    assert "going live" not in lines and "goes live" not in lines
    assert "approved; going live" in " ".join(briefing.note_found_lines(rows, since))
