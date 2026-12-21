"""The plan: one monthly fee, paid on the page, no call (docs/foundation/OFFER.md).

A client on plan 'self_serve' is charged by Stripe each month, whatever the
month measured. So no machinery of an earlier offer may touch them: no free
month to end, no subscription started from here, no invoice gated, voided or
refunded, no Proving Month letter, no upload reminder that counts from a call,
no referral ask priced in free months. The one thing this code owes when they
leave is a true letter with the full export.

All on the fake database: nothing here reaches Supabase, Stripe or Resend, and
the engine holds no Stripe client to call."""

import re
from datetime import date, datetime, timedelta, timezone

import pytest

from hubricon_engine import billing, cli, operator, selfserve
from fakedb import FakeDB


NOW = datetime.now(timezone.utc)
START = date.today() - timedelta(days=100)

# Words the old offer's letters carry and the card plan must never read.
UNTRUE = ("Managed Profit", "Proving Month", "free month", "refund", "bank", "ACH", "seat", "invoice",
          "kickoff", "call", "$6,000", "6,000")


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.delenv("RESEND_API_KEY", raising=False)


def _client(**kw):
    base = {"id": "c1", "company_name": None, "contact_email": "owner@store.com", "contact_name": "Olive Owner",
            "status": "active", "platform": "any", "plan": "self_serve", "monthly_fee_usd": 2500,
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


# -- billing: Stripe charges the card; nothing here starts, gates, voids or refunds -----------

def test_the_billing_pass_never_starts_or_gates_a_card_subscription(monkeypatch):
    sent = _mail(monkeypatch)
    # Months past any free month, a draft invoice on file, and once with no
    # subscription id at all: the pass starts nothing and gates nothing.
    draft = {"id": "i1", "client_id": "c1", "stripe_invoice_id": "in_1", "status": "draft", "amount_due": 2500,
             "amount_paid": 0, "period_start": (date.today() - timedelta(days=5)).isoformat(),
             "stripe_customer_id": "cus_1"}
    for sub in ("sub_1", None):
        db = _db(clients=[_client(stripe_subscription_id=sub)], invoices=[dict(draft)])
        before = dict(db.rows("clients")[0])
        p = operator.Pass(db, send=True, dry=False)
        p.billing()
        assert db.rows("clients")[0] == before and db.rows("invoices")[0]["status"] == "draft"
        assert p.warnings == [] and sent == []


def test_a_failed_card_gets_no_returned_bank_payment_letter(monkeypatch):
    sent = _mail(monkeypatch)
    db = _db(clients=[_client(status="past_due")],
             invoices=[{"id": "i1", "client_id": "c1", "stripe_invoice_id": "in_1", "status": "open",
                        "amount_due": 2500, "amount_paid": 0, "stripe_customer_id": "cus_1",
                        "period_start": (date.today() - timedelta(days=3)).isoformat()}])
    said = []
    p = operator.Pass(db, send=True, dry=False)
    monkeypatch.setattr(p, "say", said.append)
    p.billing()
    assert sent == [] and p.warnings == []
    assert any("Stripe is retrying the card" in line and "no letter goes from here" in line for line in said)
    assert db.rows("invoices")[0]["status"] == "open" and db.rows("clients")[0]["status"] == "past_due"


# -- leaving: one true letter with the export, and nothing in Stripe ----------------------------

def test_a_card_client_who_leaves_gets_one_true_letter_and_no_stripe_call(monkeypatch):
    sent = _mail(monkeypatch)
    # The first month paid at checkout, as the invoice mirror shows: the letter says "not charged again".
    paid = {"id": "i1", "client_id": "c1", "stripe_invoice_id": "in_1", "status": "paid", "amount_due": 2500,
            "amount_paid": 2500, "stripe_customer_id": "cus_1", "period_start": START.isoformat()}
    db = _db(clients=[_client(status="churned")], invoices=[paid])
    for _ in range(3):
        p = operator.Pass(db, send=True, dry=False)
        p.billing()
        p.data_requests()
        assert p.warnings == [] or all("export" in w for w in p.warnings)
    [mail] = sent                                                           # never twice
    assert mail["kind"] == "exit_true_up" and mail["subject"] == "Your Hubricon plan has ended"
    text = _text(mail["blocks"])
    assert "Your card is not charged again." in text and "changed nothing in the software you run" in text
    assert "proof export" in text                                   # the export, stored or on its way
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
    # the outcome says what happened: nothing was voided, and nothing is refunded
    assert "nothing voided" in closed["outcome"] and "refunded" not in closed["outcome"]


# -- the plan, and its exit letter ------------------------------------------------------------

def test_the_plan_is_named_and_guarded_and_holds_no_figure():
    """The figure lives in data/offer.json and Stripe's price, never in the engine."""
    assert selfserve.PLAN == "self_serve" and not hasattr(selfserve, "MONTHLY_FEE_USD")
    assert selfserve.is_self_serve(_client()) and not selfserve.is_self_serve(_client(plan="retainer"))
    assert not selfserve.is_self_serve({}) and not selfserve.is_self_serve(None)


def test_the_exit_letter_reads_true_with_a_stored_export_and_with_none():
    until = datetime(2026, 12, 5, tzinfo=timezone.utc)
    for export in ({"url": "https://store.test/x.zip", "expires_at": until}, {"pending": True}, None):
        subject, blocks = selfserve.exit_letter(export)
        text = _text(blocks)
        assert subject == selfserve.EXIT_SUBJECT and blocks[-1] == selfserve.EXIT_CLOSE
        assert "Your card is not charged again." in text and "proof" in text
        _no_old_words(subject + " " + text)
