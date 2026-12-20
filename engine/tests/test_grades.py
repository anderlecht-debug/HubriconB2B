"""One set of grade names (red team R9, 29 Nov 2026): the engine and the proof
write a grade only as a key from grades.py and print its one word, and a grade
typed by hand is stamped with the kind it is, never `direct` by default."""

import re
from pathlib import Path

from fakedb import FakeDB

from hubricon_engine import grades, seal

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
    # with the season not taken out (R8), said in the description and in the proof's note
    assert grades.WINDOW_WEEKS == 6
    assert grades.WINDOW == ("the 6 weeks after the change against the 6 weeks before, with the season not taken "
                             "out: a busier or slower time of year moves the grade too")
    assert grades.MEANS["price_realised"].endswith(grades.WINDOW)
    assert ("times the jobs done at it, from the invoices in the 6 weeks after the change against the invoices "
            "in the 6 weeks before") in grades.HAND["price_realised"]
    assert "the season is not taken out" in grades.HAND["price_realised"]


def test_a_grade_no_call_can_take_is_not_on_the_list():
    # The invented shop whose calls this once read (data/referee-example.json) left the site with the old home
    # page on 2026-12-15; what it held about the list itself stays.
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
    for name in ("cli.py", "golive.py"):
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


def test_no_customer_page_holds_the_price_window_of_the_moves():
    # a hand grade of a price compared the 6 weeks after a raise with the 6 before; the moves it graded ended on
    # 2026-12-20, and a price on a kept list is read as lib/own_proof.js reads it, which the terms now say
    for page in ("terms.html", "scripts/blocks/attribution.html"):
        text = " ".join((ROOT / page).read_text().split())
        assert "6 weeks" not in text and "Price realised" not in text, page
