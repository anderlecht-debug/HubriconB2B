"""Counterexamples to the list engine's hidden assumptions (Hagen, 2026-12-11: "Hunt down every hidden assumption
in our plan and test it with counterexamples").

Each business, owner and number here is invented; every number is a 555 one. Nothing reaches the network. The
ones marked "fixed" put a wrong line on Hagen's call card before the fix of the same day; the rest hold already
and are kept so they keep holding.
"""

from __future__ import annotations

import pytest

from hubricon_engine.leads import metros, sources
from hubricon_engine.leads.refill import read_business, refill
from hubricon_engine.leads.store import MemoryStore, digits, group_of, namecity

DFW = metros.metro("dfw")
AT = "2026-12-11T06:00:00+00:00"
PAGE = ("<html><body><h1>Brazos Produce</h1><p>Wholesale produce for restaurants in Dallas, TX. We deliver six days a "
        "week. Open an account today.</p>{extra}</body></html>")


def _read(business, page, metro=DFW):
    sites = {"https://brazosproduce555.com/": page}
    return read_business(business, metro, lambda u, headers=None: sites.get(u),
                         lambda h: any(u.startswith(f"https://{h}/") for u in sites), AT)


BASE = {"source": "dir:test", "source_key": "dir:test:2", "name": "Brazos Produce", "legal_name": None, "owner": None,
        "phone": None, "website": "https://brazosproduce555.com/", "city": "Dallas", "state": "TX", "naics": "424480",
        "employees": None}


# ── the owner Hagen asks for by first name ──

@pytest.mark.parametrize("taxpayer,org", [("ACME PRODUCE", "IS"), ("SMITH FAMILY TRUST", "IS"), ("BIG TEX FOODS", "PI"),
                                          ("GARCIA MARIA", "IS")])
def test_fixed_a_sole_owner_filed_under_a_company_s_or_a_surname_first_name_is_never_the_first_name_said(taxpayer, org):
    owner = sources.person_of(taxpayer, org)   # the permit reader still passes these on
    row = _read({**BASE, "source": "tx_permits", "source_key": "tx:15550000001:1", "owner": owner, "phone": "214-555-0100"},
                PAGE.format(extra=""))
    assert row["owner_name"] is None and row["owner_first"] is None
    assert row["qualified"]   # the lead stays; only the line goes


def test_fixed_a_directory_s_contact_that_is_a_company_is_never_the_first_name_said():
    row = _read({**BASE, "owner": "Acme Holdings LLC", "phone": "214-555-0100"}, PAGE.format(extra=""))
    assert row["owner_first"] is None


def test_a_real_sole_owner_and_a_spanish_one_keep_their_first_name():
    for name, first in (("ROSA DELGADO", "Rosa"), ("MARIA DE LA CRUZ", "Maria"), ("HANK BROOKS", "Hank")):
        row = _read({**BASE, "owner": sources.person_of(name, "IS"), "phone": "214-555-0100"}, PAGE.format(extra=""))
        assert row["owner_first"] == first, name


def test_a_company_owner_falls_back_to_the_person_its_website_names():
    row = _read({**BASE, "owner": "Acme Holdings LLC", "phone": "214-555-0100"}, PAGE.format(extra="<p>Rosa Delgado, Owner</p>"))
    assert row["owner_first"] == "Rosa"


# ── the business's name, read aloud ──

@pytest.mark.parametrize("raw,said", [
    ("O'BRIEN FOODS INC", "O'Brien Foods"),                    # fixed: was "O'brien Foods"
    ("MCALLEN MEAT CO", "McAllen Meat"),                       # fixed: was "Mcallen Meat"
    ("A&M SUPPLY", "A&M Supply"),                              # fixed: was "A&m Supply"
    ("DISTRIBUIDORA LA FRONTERA S DE RL DE CV", "Distribuidora la Frontera"),   # fixed: kept "S de RL de CV"
    ("ABARROTES DEL NORTE, S.A. DE C.V.", "Abarrotes del Norte"),               # fixed
    ("JOE'S PRODUCE, LLC", "Joe's Produce"),
    ("TA CHEN INT'L (CA), INC.", "Ta Chen Int'l (CA)"),
    ("J & J SEAFOOD", "J & J Seafood"),
    ("PRODUCTOS ALIMENTICIOS GARCIA Y HIJOS", "Productos Alimenticios Garcia y Hijos"),
    ("TRES HERMANOS #2", "Tres Hermanos"),
])
def test_names_with_apostrophes_ampersands_and_spanish_are_said_as_written(raw, said):
    assert sources.clean_name(raw) == said


# ── the number Hagen dials ──

def test_a_number_written_with_plus_one_is_the_same_ten_digits():
    assert digits("+1 (214) 555-0100") == digits("214.555.0100") == "2145550100"


def test_a_number_with_an_extension_is_not_read_as_another_number():
    # known gap (written up): the lead loses the directory's number rather than dialling a wrong one
    assert digits("214-555-0100 ext 12") is None
    row = _read({**BASE, "phone": "214-555-0100 ext 12"}, PAGE.format(extra=""))
    assert row["phone"] is None and not row["qualified"]


def test_known_gap_a_business_whose_only_number_is_toll_free_is_still_a_lead():
    # written up for Hagen: an 800 number on its own usually rings a call centre, not an owner
    row = _read(BASE, PAGE.format(extra="<p>Call 1-800-555-0100</p>"))
    assert (row["qualified"], row["phone"], metros.phone_place(row["phone"], DFW)) == (True, "8005550100", "toll-free")


def test_known_gap_a_division_of_a_national_company_is_still_a_lead():
    # written up for Hagen: no ticker, no franchise words, a Texas taxpayer and a local number
    row = _read(BASE, PAGE.format(extra="<p>A division of Example Foods Holdings, 40 branches nationwide.</p><p>(214) 555-0100</p>"))
    assert row["qualified"]


# ── one business, two ways in ──

def test_one_business_with_two_permits_is_one_lead():
    assert group_of("tx:15550000001:1") == group_of("tx:15550000001:2")
    # the same business under its legal name and its listing's name, in one city
    assert namecity("Joe's Produce", "Dallas") == namecity(sources.clean_name("JOES PRODUCE, LLC"), "Dallas")


def test_one_business_on_two_sources_with_one_number_is_offered_once():
    page = PAGE.format(extra="<p>(214) 555-0100</p>")
    sites = {"https://brazosproduce555.com/": page, "https://brazosfresh555.com/": page.replace("Brazos Produce", "Brazos Fresh")}
    get = lambda u, headers=None: sites.get(u)   # noqa: E731
    resolve = lambda h: any(u.startswith(f"https://{h}/") for u in sites)   # noqa: E731
    rows = [{**BASE, "source_key": "dir:a:2"},
            {**BASE, "source_key": "dir:b:2", "name": "Brazos Fresh", "website": "https://brazosfresh555.com/", "city": "Plano"}]
    store = MemoryStore(rows=[{"source_key": "rival", "metro": "dfw", "business": "Rival Produce", "category": "produce",
                               "fact": "delivers to its customers", "employees": 50, "qualified": False}])
    refill(store, DFW, [("dir", lambda cur: (rows, None, True))], get, resolve=resolve, want=10, log=lambda *_: None)
    leads = [r for r in store.rows.values() if r.get("qualified")]
    assert [r["phone"] for r in leads] == ["2145550100"]


def test_a_closed_business_never_comes_in_from_places():
    def post(url, body, headers):
        return {"places": [
            {"id": "p1", "displayName": {"text": "Closed Foods"}, "formattedAddress": "1 Main St, Dallas, TX 75201, USA",
             "nationalPhoneNumber": "(214) 555-0101", "businessStatus": "CLOSED_PERMANENTLY"},
            {"id": "p2", "displayName": {"text": "Paused Foods"}, "formattedAddress": "1 Main St, Dallas, TX 75201, USA",
             "nationalPhoneNumber": "(214) 555-0102", "businessStatus": "CLOSED_TEMPORARILY"}]}
    got, _, _ = sources.places(DFW, "key", post_json=post, calls=1)
    assert got == []


# ── where the lead is ──

def test_el_paso_keeps_mountain_time_on_every_lead():
    row = _read({**BASE, "phone": "915-555-0100", "city": "El Paso"}, PAGE.format(extra=""), metro=metros.metro("el-paso"))
    assert row["tz"] == "America/Denver" and metros.phone_place("9155550100", metros.metro("el-paso")) == "local"
