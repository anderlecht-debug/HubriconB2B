"""The owner-operator (the referee offer, 29 Nov 2026): a client who paid on
/start with a bank statement or typed prices, and no store.

Their platform is 'any' (lib/checkout.js; migration 20261129000001). No Amazon
or Shopify model runs for them: the run refuses, the sweep, the issue job and
the operator's first read each say so in the log rather than failing, and the
founder is told the first call is theirs to prepare through the inner loop.
The card plan's month charges (golive.py) work for them unchanged: the first
$1,000 is paid at signing, and a month after it is charged only once its calls
prove $1,000 on their own files.

Their two files (ingest.BY_HAND_KINDS) are read by the intake when they land
(lib/intake.js settleByHand) and by no parser here: ingest leaves them exactly
as they are, Read stays Read and a refusal stays the intake's own sentence.
"""

import sys
from datetime import timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest
from fakedb import FakeDB
from test_golive import NOW, FakeStripe, _iso, _move, _proven, _seal_row

from hubricon_engine import billing, cli, golive, operator, seal, selfserve, storage
from hubricon_engine.ingest import BY_HAND_KINDS, PARSERS

ROOT = Path(__file__).resolve().parents[2]


def _owner(**kw):
    base = {"id": "c1", "company_name": "Cool Air Co", "contact_email": "owner@coolair.com", "contact_name": "Ollie",
            "status": "pending", "plan": "self_serve", "platform": "any", "monthly_fee_usd": 1000,
            "free_months": 0, "retainer_started_at": _iso(NOW - timedelta(days=2)), "retainer_source": "first_invoice",
            "stripe_customer_id": "cus_1", "stripe_subscription_id": None,
            "exit_trued_up_at": None, "exit_refund_usd": None}
    base.update(kw)
    return base


# -- their two files --------------------------------------------------------------------------

def test_the_three_kinds_have_no_parser_and_the_database_admits_them():
    assert BY_HAND_KINDS == {"bank_statement", "price_list", "invoices"}
    assert not BY_HAND_KINDS & set(PARSERS)
    migration = (ROOT / "supabase" / "migrations" / "20261129000001_owner_operator.sql").read_text()
    assert "'bank_statement', 'price_list', 'invoices'" in migration


def test_ingest_leaves_a_statement_and_a_price_list_as_the_intake_left_them(monkeypatch):
    uploads = [
        {"id": "u1", "client_id": "c1", "report_type": "bank_statement", "original_filename": "stmt.csv",
         "status": "parsed", "row_count": 340, "storage_path": "c1/u1/stmt.csv", "created_at": "2026-11-30T10:00:00Z"},
        {"id": "u2", "client_id": "c1", "report_type": "price_list", "original_filename": "five-numbers.csv",
         "status": "uploaded", "storage_path": "c1/u2/five-numbers.csv", "created_at": "2026-11-30T10:01:00Z"},
        {"id": "u3", "client_id": "c1", "report_type": "bank_statement", "original_filename": "old.csv",
         "status": "failed", "parse_error": "refused: Line 4 holds a run of 6 or more digits.",
         "storage_path": "c1/u3/old.csv", "created_at": "2026-11-30T09:00:00Z"},
        {"id": "u4", "client_id": "c1", "report_type": "invoices", "original_filename": "jobber.csv",
         "status": "parsed", "row_count": 118, "storage_path": "c1/u4/jobber.csv", "created_at": "2026-11-30T10:02:00Z"},
    ]
    db = FakeDB(uploads=uploads)
    monkeypatch.setattr(storage, "download", lambda *_a, **_k: pytest.fail("never downloaded"))
    for reparse in (False, True):
        assert cli._ingest_client(db, {"id": "c1"}, reparse=reparse) == (0, 0)
    assert [w for w in db.writes if w[0] == "uploads"] == [], "no row is touched"
    assert {u["id"]: u["status"] for u in db.rows("uploads")} == \
        {"u1": "parsed", "u2": "uploaded", "u3": "failed", "u4": "parsed"}


# -- the platform: 'any', and no model ever runs for it ----------------------------------------

def test_an_owner_operator_is_platform_any_on_every_side():
    assert selfserve.BY_HAND == "any"
    for p in ("any", "ANY", " any ", {"platform": "any"}):
        assert selfserve.by_hand(p), p
    for p in ("amazon", "shopify", "both", None, "", {"platform": "shopify"}, {}):
        assert not selfserve.by_hand(p), p
    js = (ROOT / "lib" / "checkout.js").read_text()
    assert 'export const BY_HAND_PLATFORM = "any";' in js
    assert "bank: BY_HAND_PLATFORM, prices: BY_HAND_PLATFORM" in js, "a bank statement or prices files the client as any"
    assert 'export const BY_HAND = { platform: "any"' in (ROOT / "lib" / "intake.js").read_text()
    migration = (ROOT / "supabase" / "migrations" / "20261129000001_owner_operator.sql").read_text()
    assert "check (platform in ('amazon', 'shopify', 'both', 'any'))" in migration


def test_no_model_run_is_made_for_an_owner_operator_whatever_channel_is_asked():
    db = FakeDB(model_runs=[])
    for channel in (None, "amazon", "shopify"):
        with pytest.raises(cli.ByHand, match="no Amazon or Shopify model runs"):
            cli._run_models(db, _owner(), set(cli.ALL_MODELS), 10, 1, channel)
    assert db.writes == [], "refused before anything is written"


def test_hubricon_run_says_so_and_runs_nothing(monkeypatch, capsys):
    monkeypatch.setattr(cli.dbmod, "connect", lambda: FakeDB(clients=[_owner()]))
    monkeypatch.setattr(cli.dbmod, "resolve_client", lambda _db, _ident: _owner())
    monkeypatch.setattr(cli, "_run_models", lambda *a, **k: pytest.fail("no model run"))
    args = SimpleNamespace(client="owner@coolair.com", models=cli.DEFAULT_MODELS, channel="amazon", simulations=10, seed=1)
    assert cli.cmd_run(args) is None
    out = capsys.readouterr().out
    assert "Cool Air Co: a bank statement or typed prices and no store" in out and "Nothing was run." in out


def test_hubricon_platform_takes_any_and_says_what_runs(monkeypatch, capsys):
    db = FakeDB(clients=[_owner(platform="shopify")])
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    monkeypatch.setattr(cli.dbmod, "resolve_client", lambda _db, _ident: db.rows("clients")[0])
    monkeypatch.setattr(sys, "argv", ["hubricon", "platform", "owner@coolair.com", "any"])
    cli.main()
    assert db.rows("clients")[0]["platform"] == "any"
    out = capsys.readouterr().out
    assert "inner loop (docs/agents/INNER_LOOP.md)" in out and "next run reads: nothing" in out


def test_the_sweep_ingests_and_runs_nothing_for_them_and_still_catches_their_record_up(monkeypatch, capsys):
    caught = []
    monkeypatch.setattr(cli, "_ingest_client", lambda *a, **k: pytest.fail("nothing ingested"))
    monkeypatch.setattr(cli, "_sweep_channel", lambda *a, **k: pytest.fail("no channel swept"))
    monkeypatch.setattr(seal, "catch_up", lambda _db, cid: caught.append(cid) or {"status": seal.NOTHING})
    out = cli._sweep_client(FakeDB(clients=[_owner(status="active")]), _owner(status="active"), send_alerts=False)
    assert out["by_hand"] is True and out["ran"] is False and out["parsed"] == 0 and out["failed"] == 0
    assert caught == ["c1"], "a move sealed by hand is caught up onto the Record like any other"
    assert "no Amazon or Shopify model runs" in capsys.readouterr().out

    # and the Monday digest says why, rather than "no data yet"
    db = FakeDB(clients=[_owner(status="active")])
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    cli.cmd_sweep(SimpleNamespace(client=None, alert=False, issue=False))
    digest = capsys.readouterr().out
    assert "Cool Air Co: a bank statement or typed prices and no store" in digest
    assert "no data yet" not in digest and "FAILED" not in digest


def test_the_issue_job_drafts_no_brief_for_them(monkeypatch, capsys):
    db = FakeDB(clients=[_owner(status="active")], briefings=[], client_emails=[])
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    monkeypatch.setattr(cli, "_publish_issue", lambda *a, **k: pytest.fail("no Profit Brief"))
    cli.cmd_issue(SimpleNamespace(client=None, force=True, dry_run=False, send=False))
    assert "no Profit Brief is drafted for it" in capsys.readouterr().out


def test_the_first_read_pass_says_so_and_tells_the_founder_what_is_theirs(monkeypatch):
    uploads = [{"id": "u1", "client_id": "c1", "report_type": "bank_statement", "status": "parsed"},
               {"id": "u2", "client_id": "c1", "report_type": "price_list", "status": "failed"}]
    monkeypatch.setattr(cli, "_ingest_client", lambda *a, **k: pytest.fail("nothing ingested"))
    monkeypatch.setattr(cli, "_run_models", lambda *a, **k: pytest.fail("no model run"))
    db = FakeDB(clients=[_owner()], uploads=uploads, briefings=[], model_runs=[])
    p = operator.Pass(db, send=True, dry=False)
    p.teardowns()
    assert p.warnings == [], "said, never failed"
    [note] = [n for n in p.notes if n.startswith("Cool Air Co:")]
    assert "no Amazon or Shopify model runs" in note and "1 file(s) read on arrival; no model ran." in note
    [todo] = p.human
    assert ("prepare its first call through the inner loop (docs/agents/INNER_LOOP.md) and deliver it with "
            "`hubricon call <client> --file move.json`") in todo
    assert "After its first month, the card is charged only for a month whose calls prove $1,000 on its own files." in todo
    assert "expired" not in todo and "backstop" not in todo
    assert db.writes == []

    # nothing in yet, or live already: nothing for the founder; a dry pass writes nothing either
    for c, ups in ((_owner(), []), (_owner(status="active"), uploads)):
        q = operator.Pass(FakeDB(clients=[c], uploads=ups, briefings=[]), send=True, dry=False)
        q.teardowns()
        assert q.human == [] and q.warnings == []
    dry = FakeDB(clients=[_owner()], uploads=uploads, briefings=[])
    operator.Pass(dry, send=False, dry=True).teardowns()
    assert dry.writes == []


# -- a month charged only once proven, unchanged for them ---------------------------------------

def _golive_db(clients, seals=(), moves=()):
    return FakeDB(clients=clients, record_seals=list(seals), directives=list(moves), invoices=[],
                  funnel_events=[{"client_id": "c1", "kind": "self_serve_paid", "payload": {"charged": True}}],
                  client_emails=[], data_requests=[], record_months=[])


def _stripe(monkeypatch, **kw):
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.setenv(golive.PRICE_ENV, "price_card")
    fake = FakeStripe(**kw)
    monkeypatch.setattr(billing, "_stripe", fake)
    return fake


def test_a_month_is_charged_for_an_owner_operator_once_its_calls_prove_a_thousand_on_their_files(monkeypatch):
    # Signed 40 days ago: month 2 began 10 days ago. A delivered call alone charges nothing; the same call graded at
    # $1,000 charges month 2, once.
    fake = _stripe(monkeypatch)
    made = NOW - timedelta(days=5)
    owner = _owner(retainer_started_at=_iso(NOW - timedelta(days=40)))
    db = _golive_db([owner], seals=[_seal_row()], moves=[_move(when=made)])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert fake.writes() == [] and p.notes == []
    db.rows("directives")[0].update(measured_impact_usd=1000, measured_at=_iso(NOW - timedelta(hours=1)),
                                    attribution="direct")
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert len(fake.charges()) == 1 and p.warnings == []
    assert any("so $1,000 is charged for it today" in n for n in p.notes)
    operator.Pass(db, send=True, dry=False).golive()
    assert len(fake.charges()) == 1, "charged once"
    # `hubricon golive` makes the same call
    fake2 = _stripe(monkeypatch)
    res = golive.go_live(_golive_db([owner], seals=[_seal_row()], moves=[_proven(when=made)]), owner)
    assert res["status"] == "charged" and res["charged"] is True and len(fake2.charges()) == 1


def test_an_owner_operator_inside_the_month_paid_at_signing_is_left_alone(monkeypatch):
    # The first month is paid at signing: with a delivered call and nothing proven, nothing is charged, nothing
    # is expired and Stripe is never asked.
    monkeypatch.delenv("STRIPE_SECRET_KEY", raising=False)
    monkeypatch.setattr(billing, "_stripe", lambda *a, **k: pytest.fail("no Stripe call: nothing is due"))
    started = NOW - timedelta(days=20)
    db = _golive_db([_owner(retainer_started_at=_iso(started))], seals=[_seal_row()], moves=[_move()])
    p = operator.Pass(db, send=True, dry=False)
    p.golive()
    assert db.rows("clients")[0]["status"] == "pending"
    assert db.writes == [] and p.notes == [] and p.warnings == []
