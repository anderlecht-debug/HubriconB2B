"""One set of grade names (red team R9, 29 Nov 2026): the engine and the Record
write a grade only as a key from grades.py and print its one word, and a grade
typed by hand is stamped with the kind it is, never `direct` by default."""

import re
from pathlib import Path
from types import SimpleNamespace

import pytest
from fakedb import FakeDB

from hubricon_engine import cli, grades, seal

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "engine" / "src" / "hubricon_engine"


def test_the_one_list_names_the_referee_three_and_the_store_four():
    assert grades.KINDS == {"direct": "direct", "price_realised": "price realised", "forecast_check": "forecast check",
                            "isolated": "isolated", "attributable": "attributable", "none": "unmeasurable"}
    assert grades.REFEREE == ("direct", "price_realised", "forecast_check")
    assert "none" not in grades.CALLABLE and set(grades.CALLABLE) | {"none"} == set(grades.KINDS)
    assert set(grades.MEANS) == set(grades.KINDS)
    assert seal.GRADES is grades.KINDS, "the Seal prints the same words"


def test_a_key_or_its_word_reads_back_as_the_key():
    for said, key in (("price realised", "price_realised"), ("Price-Realised", "price_realised"),
                      ("forecast_check", "forecast_check"), ("Forecast check", "forecast_check"),
                      ("unmeasurable", "none"), ("none", "none"), (" direct ", "direct")):
        assert grades.parse(said) == key, said
    for bad in (None, "", "proven", "measured", "directly"):
        assert grades.parse(bad) is None, bad
    assert grades.label("price_realised") == "price realised" and grades.label(None) == "unrecorded"


def test_the_database_admits_exactly_the_one_list():
    sql = (ROOT / "supabase" / "migrations" / grades.MIGRATION).read_text()
    allowed = re.search(r"check \(attribution in \(([^)]*)\)\)", sql).group(1)
    assert [s.strip().strip("'") for s in allowed.split(",")] == list(grades.KINDS)
    assert "check (channel in ('amazon', 'shopify', 'any'))" in sql
    assert "Not applied by the build" in sql


def test_every_grade_the_engine_writes_is_on_the_list():
    for name in ("measurement.py", "cli.py", "referee.py", "golive.py"):
        text = (SRC / name).read_text()
        for word in re.findall(r"""attribution["']?\s*[:=]\s*["']([a-z_]+)["']""", text):
            assert word in grades.KINDS, f"{name} writes attribution {word!r}"


# -- hubricon measure, by hand ----------------------------------------------------------------

def _db(evidence=None):
    return FakeDB(clients=[{"id": "c1", "contact_email": "o@x.com", "contact_name": "O"}],
                  directives=[{"id": "d1aaaaaa", "client_id": "c1", "status": "approved", "action_text": "Raise it",
                               "issued_at": "2026-11-30T10:00:00+00:00", "measured_at": None,
                               "evidence": evidence or {}, "expected_impact_usd": 100}],
                  record_seals=[])


def _measure(monkeypatch, db, **kw):
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    monkeypatch.setattr(cli.dbmod, "resolve_client", lambda _db, _i: {"id": "c1"})
    args = dict(client="o@x.com", auto=False, directive="d1", impact=90.0, notes=None, force=False, remeasure=False,
                dry_run=False, kind=None)
    args.update(kw)
    cli.cmd_measure(SimpleNamespace(**args))


def test_a_number_typed_by_hand_without_its_kind_is_refused_and_nothing_is_recorded(monkeypatch):
    db = _db()
    with pytest.raises(SystemExit) as stop:
        _measure(monkeypatch, db)
    assert "Pass --kind" in str(stop.value.code) and "Nothing was recorded." in str(stop.value.code)
    assert db.rows("directives")[0]["measured_at"] is None and db.writes == []
    with pytest.raises(SystemExit):
        _measure(monkeypatch, db, kind="proven")


def test_a_hand_grade_is_stamped_and_sealed_as_the_kind_it_is(monkeypatch, capsys):
    db = _db(evidence={"grade": {"kind": "price_realised", "on": "invoices", "by": "2027-01-15"}})
    _measure(monkeypatch, db, kind="forecast check")
    row = db.rows("directives")[0]
    assert row["attribution"] == "forecast_check" and row["status"] == "done"
    assert "Recorded by hand as forecast check." in row["measurement_notes"]
    assert "the call said it would be graded price realised" in row["measurement_notes"]
    assert "graded forecast check" in capsys.readouterr().out
    [called, measured] = sorted(db.rows(seal.TABLE), key=lambda r: r["seq"])
    assert measured["document"]["grade"] == "forecast check" and measured["document"]["sealed"] == seal.BY_HAND


def test_the_database_refusing_a_referee_grade_names_the_migration(monkeypatch):
    db = _db()
    real = db.table

    def table(name):
        q = real(name)
        if name == "directives":
            update = q.update

            def refuse(patch):
                if patch.get("attribution") == "price_realised":
                    raise RuntimeError('new row violates check constraint "directives_attribution_check"')
                return update(patch)
            q.update = refuse
        return q

    db.table = table
    with pytest.raises(SystemExit) as stop:
        _measure(monkeypatch, db, kind="price_realised")
    assert grades.MIGRATION in str(stop.value.code) and "Nothing was recorded." in str(stop.value.code)
