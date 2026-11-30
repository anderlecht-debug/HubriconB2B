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
    assert set(grades.MEANS) == set(grades.KINDS) == set(grades.HAND)
    assert seal.GRADES is grades.KINDS, "the Seal prints the same words"


def test_isolated_and_price_realised_say_what_they_rest_on_and_how_a_hand_grade_records_them():
    # a card-fee rate change: the rate on the next statement times card sales, never the fee alone (R10)
    assert "rate on the next statement times card sales" in grades.MEANS["isolated"]
    assert "effective rate (fees over card sales)" in grades.HAND["isolated"]
    assert "a slow month is never counted as a saving" in grades.HAND["isolated"]
    # a price change: the price paid and the jobs done, the 6 weeks after against the 6 before,
    # with the season not taken out (R8), said in the description and in the Record's note
    assert grades.WINDOW_WEEKS == 6
    assert grades.WINDOW == ("the 6 weeks after the change against the 6 weeks before, with the season not taken "
                             "out: a busier or slower time of year moves the grade too")
    assert grades.MEANS["price_realised"].endswith(grades.WINDOW)
    assert ("times the jobs done at it, from the invoices in the 6 weeks after the change against the invoices "
            "in the 6 weeks before") in grades.HAND["price_realised"]
    assert "the season is not taken out" in grades.HAND["price_realised"]


def test_the_price_window_is_the_one_the_invoices_upload_can_fill():
    # The upload asks for the last 12 months of invoices, so the same weeks a year
    # before the 6 weeks after a raise are at or past its oldest line: the grade
    # compares the 6 weeks before instead, and says the season is not taken out.
    intake = (ROOT / "lib" / "intake.js").read_text()
    assert "Export your invoices for the last 12 months" in intake
    for page in ("portal.html", "scripts/blocks/attribution.html"):
        text = " ".join((ROOT / page).read_text().split())
        assert "6 weeks after" in text and "6 weeks before" in text and "season" in text, page


def test_every_grade_the_example_shop_shows_is_on_the_list():
    example = __import__("json").loads((ROOT / "data" / "referee-example.json").read_text())
    kinds = [c["kind"] for c in example["calls"]]
    assert kinds and all(grades.parse(k) in grades.CALLABLE for k in kinds), kinds
    assert grades.parse("Isolated") == "isolated" and "isolated" not in grades.REFEREE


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
    assert f"Recorded by hand as forecast check: {grades.HAND['forecast_check']}." in row["measurement_notes"]
    assert "the call said it would be graded price realised" in row["measurement_notes"]
    assert "graded forecast check" in capsys.readouterr().out
    [called, measured] = sorted(db.rows(seal.TABLE), key=lambda r: r["seq"])
    assert measured["document"]["grade"] == "forecast check" and measured["document"]["sealed"] == seal.BY_HAND


def test_a_price_grade_on_the_record_says_its_window_and_that_the_season_is_in_it(monkeypatch):
    db = _db(evidence={"grade": {"kind": "price_realised", "on": "invoices", "by": "2027-01-15"}})
    _measure(monkeypatch, db, kind="price realised", impact=1010.0)
    note = db.rows("directives")[0]["measurement_notes"]
    assert "in the 6 weeks after the change against the invoices in the 6 weeks before" in note
    assert "the season is not taken out" in note


def test_a_card_fee_rate_graded_isolated_is_recorded_and_sealed_as_isolated(monkeypatch):
    db = _db(evidence={"grade": {"kind": "isolated", "on": "the rate on the next statement", "by": "2027-01-15"}})
    _measure(monkeypatch, db, kind="Isolated", impact=185.0)
    row = db.rows("directives")[0]
    assert row["attribution"] == "isolated" and "the call said" not in row["measurement_notes"]
    assert "times card sales on the next statement" in row["measurement_notes"]
    measured = [r for r in db.rows(seal.TABLE) if r["entry"] == "measured"][0]
    assert measured["document"]["grade"] == "isolated"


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
