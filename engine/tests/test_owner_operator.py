"""The owner-operator (the referee offer, 29 Nov 2026): a client who paid on
/start with a bank statement or typed prices, and no store.

Their two files (ingest.BY_HAND_KINDS) are read by the intake when they land
(lib/intake.js settleByHand) and by no parser here: ingest leaves them exactly
as they are, Read stays Read and a refusal stays the intake's own sentence.
"""

from fakedb import FakeDB

from hubricon_engine import cli, storage
from hubricon_engine.ingest import BY_HAND_KINDS, PARSERS


def test_the_two_kinds_have_no_parser():
    assert BY_HAND_KINDS == {"bank_statement", "price_list"}
    assert not BY_HAND_KINDS & set(PARSERS)


def test_ingest_leaves_a_statement_and_a_price_list_as_the_intake_left_them(monkeypatch):
    uploads = [
        {"id": "u1", "client_id": "c1", "report_type": "bank_statement", "original_filename": "stmt.csv",
         "status": "parsed", "row_count": 340, "storage_path": "c1/u1/stmt.csv", "created_at": "2026-11-30T10:00:00Z"},
        {"id": "u2", "client_id": "c1", "report_type": "price_list", "original_filename": "five-numbers.csv",
         "status": "uploaded", "storage_path": "c1/u2/five-numbers.csv", "created_at": "2026-11-30T10:01:00Z"},
        {"id": "u3", "client_id": "c1", "report_type": "bank_statement", "original_filename": "old.csv",
         "status": "failed", "parse_error": "refused: Line 4 holds a run of 6 or more digits.",
         "storage_path": "c1/u3/old.csv", "created_at": "2026-11-30T09:00:00Z"},
    ]
    db = FakeDB(uploads=uploads)
    monkeypatch.setattr(storage, "download", lambda *_a, **_k: (_ for _ in ()).throw(AssertionError("never downloaded")))
    for reparse in (False, True):
        assert cli._ingest_client(db, {"id": "c1"}, reparse=reparse) == (0, 0)
    assert [w for w in db.writes if w[0] == "uploads"] == [], "no row is touched"
    assert {u["id"]: u["status"] for u in db.rows("uploads")} == {"u1": "parsed", "u2": "uploaded", "u3": "failed"}
