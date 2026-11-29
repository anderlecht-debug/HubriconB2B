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

from hubricon_engine import billing, cli, monthly, onboarding, operator, referral, selfserve, value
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
    db = _db(clients=[_client(status="churned")])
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
    assert "nothing voided or refunded" in closed["outcome"]


def test_the_exit_letter_reads_true_with_a_stored_export_and_with_none():
    until = datetime(2026, 12, 5, tzinfo=timezone.utc)
    for export in ({"url": "https://store.test/x.zip", "expires_at": until}, {"pending": True}, None):
        subject, blocks = billing.self_serve_exit_letter(export, (None, []))
        text = _text(blocks)
        assert subject == selfserve.EXIT_SUBJECT and blocks[-1] == selfserve.EXIT_CLOSE
        assert "Profit Record" in text
        _no_old_words(subject + " " + text)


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
