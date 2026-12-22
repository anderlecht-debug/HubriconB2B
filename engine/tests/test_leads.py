"""The list engine (docs/history/SPEC.md section 13.1, task 9a), on an invented metro.

"Done means: the nightly refill adds at least 300 qualified, de-duplicated leads from a test metro,
each with a competitor and its fact." Testville is made up: six hundred invented wholesale outlets in
the shape of the Texas Comptroller's permit list, each with an invented website served by a fake
fetcher, among them the ones the plan says to leave off (a national giant, retail-only shops,
franchises, businesses too big, ones with no website), duplicates, and numbers on the do-not-call
list. Nothing here reaches the network.
"""

from __future__ import annotations

import random
from datetime import datetime, timezone

import pytest

from hubricon_engine.leads import criteria, metros, sources, store as storemod, website
from hubricon_engine.leads.refill import WAITING, competitor_for, read_business, refill, refill_metros
from hubricon_engine.leads.store import MemoryStore, digits

NOW = datetime(2026, 12, 5, 7, 0, tzinfo=timezone.utc)
METRO = {"key": "testville", "name": "Testville", "state": "TX", "tz": "America/Chicago",
         "counties": {"999": "Test"}, "places_area": "Testville, Texas"}
KINDS = [("424480", "Produce"), ("424460", "Seafood"), ("424470", "Meats"), ("424690", "Janitorial Supply"),
         ("424130", "Paper Goods"), ("424490", "Bakery Supply"), ("424490", "Coffee Roasters"), ("424810", "Beverage")]
PLACES = ["Brazos", "Pecan", "Cedar", "Trinity", "Llano", "Comal", "Blackland", "Gulf", "Lone Oak", "Mesquite",
          "Caddo", "Sabine", "Frio", "Nueces", "Bosque", "Lampasas", "Pedernales", "Guadalupe", "Medina", "Navasota",
          "Hondo", "Concho", "Paluxy", "Leon", "Lavaca"]
FIRST = ["Mike", "Dale", "Rosa", "Tom", "Ana", "Luis", "Kim", "Ray", "June", "Hank"]
LAST = ["Garza", "Henderson", "Nguyen", "Patel", "Brooks", "Ortiz", "Walker", "Reyes", "Cole", "Shah"]
APPS = ["fresho.com", "choco.com", "usepepper.com", None, None, None]


def invented_metro(n=600, seed=7, start=0):
    """Permit rows, and the websites behind them, for an invented metro; `start` gives a second metro its own businesses."""
    rng = random.Random(seed)
    permits, sites, suppressed = [], {}, []
    for i in range(start, start + n):
        code, kind = KINDS[i % len(KINDS)]
        place = PLACES[(i // len(KINDS)) % len(PLACES)]
        extra = ["", " Wholesale", " Company", " Distributors", " Supply Co"][(i // (len(KINDS) * len(PLACES))) % 5]
        name = f"{place} {kind}{extra}"
        kind_of = rng.random()
        row = {"taxpayer_number": f"{10000000000 + i}", "outlet_number": "1", "outlet_name": f"{name.upper()}, LLC",
               "taxpayer_name": f"{name.upper()}, LLC", "taxpayer_organization_type": "CL",
               "outlet_city": "TESTVILLE", "outlet_state": "TX", "outlet_naics_code": code}
        if i % 9 == 0:   # a sole owner, named on the permit, first name first
            who = f"{FIRST[i % 10]} {LAST[(i // 10) % 10]}"
            row.update(taxpayer_name=who.upper(), taxpayer_organization_type="IS")
        permits.append(row)
        domain = website.guesses(name)[0]
        phone = f"214555{i:04d}"
        app = APPS[i % len(APPS)]
        owner = f"<p>{FIRST[(i + 3) % 10]} {LAST[(i + 5) % 10]}, Owner</p>" if i % 3 == 0 else ""
        direct = f"<p>Owner's cell: (469) 555-{i:04d}</p>" if i % 4 == 0 else ""
        size = f"<p>Our {5 + i % 90} employees</p>" if i % 5 == 0 else ""
        if kind_of < 0.07:
            continue   # no website
        if kind_of < 0.11:
            body = f"<h1>{name}</h1><p>Testville, TX</p><a href='/cart'>Shop now</a><p>Add to cart</p>"
        elif kind_of < 0.14:
            body = f"<h1>{name}</h1><p>Testville, Texas. Wholesale. Franchise opportunities available.</p>"
        elif kind_of < 0.17:
            body = f"<h1>{name}</h1><p>Testville, TX. Wholesale foodservice with 450 employees.</p>"
        else:
            body = (f"<h1>{name}</h1><p>Wholesale {kind.lower()} for restaurants and schools in Testville, TX. "
                    f"We deliver six days a week. Open an account today.</p>{size}"
                    + (f"<a href='https://{app}/order/{i}'>Order here</a>" if app else ""))
        sites[f"https://{domain}/"] = (f"<html><body>{body}<a href='tel:{phone}'>Call</a>"
                                       f"<a href='/contact'>Contact us</a></body></html>")
        sites[f"https://{domain}/contact"] = f"<html><body>{owner}{direct}<p>Testville, TX</p></body></html>"
        if i % 50 == 1:
            suppressed.append(phone)
    # a national giant with a Testville outlet, and the same business listed twice under two outlets
    permits.append({**permits[20], "taxpayer_number": "99999999999", "outlet_name": "SYSCO TESTVILLE, INC.",
                    "taxpayer_name": "SYSCO CORPORATION"})
    sites[f"https://{website.guesses('Sysco Testville')[0]}/"] = "<p>Sysco Testville. Wholesale foodservice, Testville TX.</p>"
    permits.append({**permits[40], "outlet_number": "2"})
    return permits, sites, suppressed


class FakeWeb:
    def __init__(self, sites):
        self.sites, self.calls = sites, []

    def get(self, url, headers=None):
        self.calls.append(url)
        return self.sites.get(url)

    def resolves(self, host):
        return any(u.startswith(f"https://{host}/") for u in self.sites)


def permit_source(permits, metro=METRO, after_page=None):
    def get_json(url, params):
        assert url == sources.PERMITS_URL
        off, lim = int(params["$offset"]), int(params["$limit"])
        if after_page:
            after_page()
        return permits[off:off + lim]
    return ("tx_permits", lambda cur: sources.texas_permits(metro, int(cur or 0), limit=100, get_json=get_json))


def night(store, permits, web, want=300, workers=1):
    return refill(store, METRO, [permit_source(permits)], web.get, resolve=web.resolves, now=NOW, want=want, log=lambda *_: None,
                  workers=workers)


def test_a_night_adds_300_qualified_deduplicated_leads_each_with_a_competitor_and_its_fact():
    permits, sites, suppressed = invented_metro()
    store, web = MemoryStore(suppressed=suppressed), FakeWeb(sites)
    report = night(store, permits, web)
    leads = [r for r in store.rows.values() if r["qualified"]]
    assert report["added"] >= 300 and len(leads) == report["added"]
    phones = [r["phone"] for r in leads]
    assert len(set(phones)) == len(phones)
    assert len({r["domain"] for r in leads}) == len(leads)
    assert not set(phones) & {digits(p) for p in suppressed}
    for r in leads:
        assert r["competitor"] and r["competitor_fact"] and r["competitor"] != r["business"]
        rival = next(x for x in store.rows.values() if x["business"] == r["competitor"])
        assert rival["category"] == r["category"]
        # the fact is the rival's own site's: an app it links to, or what its pages say
        page = " ".join(v for k, v in sites.items() if rival["domain"] in k)
        if "through" in r["competitor_fact"]:
            assert r["competitor_fact"].split("through ")[1] in {"Fresho", "Choco", "Pepper"}
            assert any(a in page for a in ("fresho.com", "choco.com", "usepepper.com"))
        elif r["competitor_fact"] == "lets new accounts apply on its website":
            assert "Open an account" in page
        # what a lead card shows
        assert r["why"] and r["sells"] and r["city"] == "Testville" and r["tz"] == "America/Chicago"
        assert len(r["phone"]) == 10
    assert report["buffer"] == len(leads)
    assert report["buffer_days"] == round(len(leads) / 300, 1)


def test_the_plan_s_exclusions_stay_off_the_list():
    permits, sites, suppressed = invented_metro()
    store, web = MemoryStore(suppressed=suppressed), FakeWeb(sites)
    night(store, permits, web, want=2000)
    rows = list(store.rows.values())
    reasons = {r["out_reason"] for r in rows if not r["qualified"]}
    for said in ("a national giant", "retail only", "a franchise location", "about 450 employees, over 200",
                 "no website found", "on the do-not-call list", "a duplicate of a business already read"):
        assert said in reasons, said
    assert not any(r["qualified"] and "sysco" in r["business"].lower() for r in rows)


def test_the_next_night_reads_only_what_is_new_and_adds_more():
    permits, sites, suppressed = invented_metro()
    store, web = MemoryStore(suppressed=suppressed), FakeWeb(sites)
    first = night(store, permits, web, want=150)
    seen = len(web.calls)
    second = night(store, permits, web, want=150)
    assert second["added"] >= 150
    assert second["buffer"] == first["buffer"] + second["added"]
    # no business is read twice: the second night's rows are all new ones, and none takes a site the first night found
    assert len(store.rows) == first["read"] + second["read"]
    first_sites = {r["domain"] for r in list(store.rows.values())[:first["read"]] if r["domain"]}
    assert not first_sites & {r["domain"] for r in list(store.rows.values())[first["read"]:] if r["qualified"]}
    assert len(web.calls) > seen
    assert store.cursor("tx_permits", "testville") > 0


def test_reading_in_parallel_gives_the_same_list_as_one_at_a_time():
    permits, sites, suppressed = invented_metro()
    one, many = MemoryStore(suppressed=suppressed), MemoryStore(suppressed=suppressed)
    a = night(one, permits, FakeWeb(sites), want=200)
    b = night(many, permits, FakeWeb(sites), want=200, workers=8)
    assert b["added"] >= 200
    lead = lambda s: {k: (r["phone"], r["competitor"]) for k, r in s.rows.items() if r["qualified"]}  # noqa: E731
    shared = set(lead(one)) & set(lead(many))
    assert len(shared) >= 200 and all(lead(one)[k][0] == lead(many)[k][0] for k in shared)
    assert a["added"] >= 200


def test_a_website_that_breaks_the_reader_costs_that_business_never_the_night():
    # real sites send what no test thought of; the night reads the rest, and the broken one is offered again later
    permits, sites, suppressed = invented_metro()
    broken = next(u for u in sites if u.endswith("/contact"))

    class Breaks(FakeWeb):
        def get(self, url, headers=None):
            if url == broken:
                raise RuntimeError("a page nobody expected")
            return super().get(url, headers)

    store = MemoryStore(suppressed=suppressed)
    report = night(store, permits, Breaks(sites), want=300, workers=4)
    assert report["added"] >= 300 and report["skipped"] == 1
    domain = broken.split("/")[2]
    assert not any(r.get("domain") == domain for r in store.rows.values())


def test_a_source_that_fails_stops_where_it_was_and_the_night_keeps_what_it_read():
    permits, sites, suppressed = invented_metro()

    def flaky(fail_from):
        def get_json(url, params):
            off, lim = int(params["$offset"]), int(params["$limit"])
            if off >= fail_from:
                raise TimeoutError("data.texas.gov took too long")
            return permits[off:off + lim]
        return ("tx_permits", lambda cur: sources.texas_permits(METRO, int(cur or 0), limit=100, get_json=get_json))

    store, web = MemoryStore(suppressed=suppressed), FakeWeb(sites)
    report = refill(store, METRO, [flaky(200)], web.get, resolve=web.resolves, now=NOW, want=300, log=lambda *_: None)
    assert report["failed_sources"] and "TimeoutError" in report["failed_sources"][0]
    assert report["added"] > 0 and len(store.rows) == 200          # the two pages it read are written
    assert store.cursor("tx_permits", "testville") == 200          # and the next night starts at the third
    report = refill(store, METRO, [flaky(10_000)], web.get, resolve=web.resolves, now=NOW, want=300, log=lambda *_: None)
    assert not report["failed_sources"] and report["added"] > 0 and len(store.rows) > 200


def test_a_night_that_dies_before_it_writes_moves_no_cursor():
    permits, sites, suppressed = invented_metro()

    class Down(MemoryStore):
        def write(self, rows):
            raise ConnectionError("the database went away")

    store = Down(suppressed=suppressed)
    with pytest.raises(ConnectionError):
        night(store, permits, FakeWeb(sites), want=50)
    assert store.cursor("tx_permits", "testville") is None   # tomorrow reads the same businesses again


def test_a_night_that_stops_inside_a_page_resumes_at_the_first_business_it_did_not_read():
    permits, sites, suppressed = invented_metro()
    store, web = MemoryStore(suppressed=suppressed), FakeWeb(sites)
    night(store, permits, web, want=10)
    cur = store.cursor("tx_permits", "testville")
    assert cur == len(store.rows)   # every permit before the cursor was read, none after it
    night(store, permits, web, want=10)
    assert store.cursor("tx_permits", "testville") == len(store.rows)


def test_a_lead_whose_kind_has_no_competitor_waits_and_is_matched_later():
    lone = {"source_key": "a", "business": "Frio Ice", "category": "ice", "domain": "frioice.com", "fact": "delivers to its customers"}
    assert competitor_for(lone, [lone]) is None
    store = MemoryStore(rows=[{**lone, "metro": "testville", "qualified": False, "out_reason": WAITING, "phone": "2145550000",
                               "status": "new"}])
    rival = {"source_key": "b", "business": "Gulf Coast Ice", "category": "ice", "domain": "gulfcoastice.com",
             "fact": "takes orders online", "employees": 40, "website": "https://gulfcoastice.com/", "metro": "testville",
             "qualified": False, "out_reason": "about 450 employees, over 200"}
    store.rows["b"] = rival
    report = refill(store, METRO, [], lambda u: None, now=NOW, log=lambda *_: None)
    assert store.rows["a"]["qualified"] and store.rows["a"]["competitor"] == "Gulf Coast Ice"
    assert store.rows["a"]["competitor_fact"] == "takes orders online"
    assert report["added"] == 1


def test_a_waiting_lead_keeps_its_number_so_two_leads_never_share_one():
    # the table holds one lead per number (call_leads_phone): a business read on a later night with the
    # waiting lead's number is a duplicate, and the waiting lead is the one matched
    lone = {"source_key": "a", "business": "Frio Ice", "category": "ice", "domain": "frioice.com", "fact": "delivers to its customers",
            "metro": "testville", "qualified": False, "out_reason": WAITING, "phone": "2145550000", "status": "new"}
    store = MemoryStore(rows=[lone])
    assert "2145550000" in store.known("testville")["phones"]
    web = FakeWeb({"https://gulfcoastice.com/": "<h1>Gulf Coast Ice</h1><p>Packaged ice delivery, wholesale. Testville, TX. "
                                                "Order online. <a href='tel:2145550000'>Call</a></p>"})
    twin = {"source": "dir:x", "source_key": "dir:x:2", "name": "Gulf Coast Ice", "city": "Testville", "website": "https://gulfcoastice.com/"}
    refill(store, METRO, [("dir", lambda cur: ([twin], None, True))], web.get, resolve=web.resolves, now=NOW, log=lambda *_: None)
    leads = [r for r in store.rows.values() if r.get("qualified")]
    assert len({r["phone"] for r in leads}) == len(leads)
    assert store.rows["dir:x:2"]["out_reason"] == "a duplicate of a business already read"


def test_the_biggest_local_competitor_is_chosen_and_an_app_breaks_a_tie():
    lead = {"source_key": "x", "business": "Brazos Produce", "category": "produce", "domain": "brazosproduce.com"}
    pool = [lead,
            {"source_key": "1", "business": "Small Produce", "category": "produce", "fact": "takes orders online", "employees": 8},
            {"source_key": "2", "business": "Big Produce", "category": "produce", "fact": "delivers to its customers", "employees": 90},
            {"source_key": "3", "business": "Bigger Seafood", "category": "seafood", "fact": "takes orders online", "employees": 150},
            {"source_key": "4", "business": "Even Produce", "category": "produce", "fact": "takes orders online through Fresho", "employees": 90}]
    assert competitor_for(lead, pool)[:2] == ("Even Produce", "takes orders online through Fresho")


def test_names_from_the_state_s_permit_list():
    assert sources.clean_name("B. C. WILLIAMS BAKERY SERVICE, INC.") == "B. C. Williams Bakery Service"
    assert sources.clean_name("COMMUNITY COFFEE COMPANY, L.L.C.") == "Community Coffee"
    assert sources.clean_name("DISTRIBUCION DE LOS CUATES LLC") == "Distribucion de los Cuates"
    assert sources.clean_name("JOHN SMITH DBA SEAFOOD SUPPLY HOUSE") == "Seafood Supply House"
    # a suffix that is part of the name stays: Hagen's voicemail named "Barse &" on 13 cards (2026-12-05)
    assert sources.clean_name("BARSE & CO., INC.") == "Barse & Co"
    assert sources.clean_name("J. D. FIELDS & COMPANY, INC.") == "J. D. Fields & Company"
    assert sources.clean_name("BLANCHARD AND CO") == "Blanchard and Co"
    # read aloud: an acronym is one, a store number is the state's bookkeeping (2026-12-05: "Rexel Usa, Inc. #2550")
    for raw, said in (("REXEL USA, INC. #2550", "Rexel USA"), ("NTW, LLC #766", "NTW"), ("SCRUBS & BEYOND # 22", "Scrubs & Beyond"),
                      ("SHELL TRADING (US) COMPANY", "Shell Trading (US)"), ("TA CHEN INT'L (CA), INC.", "Ta Chen Int'l (CA)"),
                      ("HOUSE OF SPICES (INDIA INC)", "House of Spices (India Inc)"), ("ANSUNG-USA", "Ansung-USA"),
                      ("DFW HVAC SUPPLY", "DFW HVAC Supply"), ("2ND STREET BAKERY", "2nd Street Bakery"),
                      ("ST. JOHN MFG FT WORTH", "St. John Mfg Ft Worth"), ("MANUEL'S USED AUTO PARTS #1", "Manuel's Used Auto Parts"),
                      ("NW CNC TOOLING", "NW CNC Tooling"), ("BBQ PITS BY KLOSE", "BBQ Pits by Klose")):
        assert sources.clean_name(raw) == said, raw
    # the state's list cuts a name at 35 characters; the site's full name still matches it
    cut = {"name": sources.clean_name("ARLINGTON FASTENER & INDUSTRIAL SUP"), "city": "Arlington"}
    assert website.names_business("Arlington Fastener & Industrial Supply, Arlington TX", cut)
    assert not website.names_business("Blackland Bakery Supply, Testville TX", {"name": "Blackland Bakery Supply Wholesale", "city": "Testville"})
    assert sources.person_of("JONATHAN PECK", "IS") == "Jonathan Peck"
    assert sources.person_of("FRED KNOPP AND TAMMIE KNOPP", "PI") == "Fred Knopp"
    assert sources.person_of("OM GLOBAL FOODS LLC", "CL") is None


def test_the_permit_query_asks_for_the_metro_s_423_and_424_outlets_in_a_fixed_order():
    asked = {}

    def get_json(url, params):
        asked.update(params)
        return [{"taxpayer_number": "1", "outlet_number": "2", "outlet_name": "SEAFOOD SUPPLY HOUSE", "taxpayer_name": "JONATHAN PECK",
                 "taxpayer_organization_type": "IS", "outlet_city": "DALLAS", "outlet_state": "TX", "outlet_naics_code": "424460"}]
    dfw = {"key": "dfw", "state": "TX", "counties": {"057": "Dallas", "220": "Tarrant"}}
    got, cur, done = sources.texas_permits(dfw, 1000, limit=500, get_json=get_json)
    assert asked["$where"] == "outlet_naics_code between 423000 and 424999 AND outlet_county_code in('057','220')"
    assert asked["$order"] == "taxpayer_number, outlet_number" and asked["$offset"] == "1000"
    assert got[0] == {"source": "tx_permits", "source_key": "tx:1:2", "name": "Seafood Supply House", "legal_name": "Jonathan Peck",
                      "owner": "Jonathan Peck", "phone": None, "website": None, "city": "Dallas", "state": "TX",
                      "naics": "424460", "employees": None, "chain": None, "taxpayer_state": None}
    assert (cur, done) == (1001, True)


def test_places_stays_inside_its_nightly_cap_and_resumes_where_it_stopped():
    sent = []

    def post_json(url, body, headers):
        sent.append(body)
        assert headers["X-Goog-Api-Key"] == "k" and "nationalPhoneNumber" in headers["X-Goog-FieldMask"]
        return {"places": [{"id": f"p{len(sent)}", "displayName": {"text": "Trinity Produce"}, "businessStatus": "OPERATIONAL",
                            "formattedAddress": "1 Main St, Dallas, TX 75201, USA", "nationalPhoneNumber": "(214) 555-0101",
                            "websiteUri": "https://trinityproduce.com/"}], "nextPageToken": "t" if len(sent) % 2 else None}
    dfw = {"key": "dfw", "state": "TX", "places_area": "Dallas-Fort Worth, Texas"}
    got, state, done = sources.places(dfw, "k", None, calls=3, post_json=post_json)
    assert len(sent) == 3 and not done
    assert sent[0]["textQuery"] == "wholesale food distributor in Dallas-Fort Worth, Texas"
    assert sent[1]["pageToken"] == "t" and "pageToken" not in sent[2]
    assert got[0]["phone"] == "(214) 555-0101" and got[0]["city"] == "Dallas"
    _, state2, _ = sources.places(dfw, "k", state, calls=1, post_json=post_json)
    assert sent[3]["textQuery"] == sent[2]["textQuery"] and state2["term"] >= state["term"]


def test_a_directory_csv_is_read_by_its_headers(tmp_path):
    f = tmp_path / "tx-produce-association.csv"
    f.write_text("Company Name,Main Phone,Website,City,Primary Contact,Employees\n"
                 "Hill Country Produce Inc.,(512) 555-0110,hillcountryproduce.com,Austin,Rosa Garza,25\n,,,,,\n")
    got = sources.directory(f, {"key": "austin", "state": "TX"})
    assert got == [{"source": "dir:tx-produce-association", "source_key": "dir:tx-produce-association:2", "name": "Hill Country Produce",
                    "legal_name": None, "owner": "Rosa Garza", "phone": "(512) 555-0110", "website": "hillcountryproduce.com",
                    "city": "Austin", "state": "TX", "naics": None, "employees": 25}]


def test_a_website_is_found_only_when_it_names_the_business_and_its_place():
    web = FakeWeb({"https://brazosproduce.com/": "<p>Brazos Produce, wholesale to restaurants. Dallas, TX</p>",
                   "https://pecanseafood.com/": "<p>Pecan Seafood of Seattle, Washington</p>"})
    assert website.guesses("Brazos Produce Company")[:2] == ["brazosproduce.com", "brazosproduce.net"]
    assert website.find_site(web.get, {"name": "Brazos Produce", "city": "Dallas"}, web.resolves) == "https://brazosproduce.com/"
    assert website.find_site(web.get, {"name": "Pecan Seafood", "city": "Dallas"}, web.resolves) is None
    assert website.find_site(web.get, {"name": "Nowhere Foods", "city": "Dallas"}, web.resolves) is None
    # a guess that does not resolve costs no request
    assert not any("nowhere" in u for u in web.calls)


def test_reading_a_site_keeps_what_it_publishes_the_direct_line_first():
    web = FakeWeb({
        "https://brazosproduce.com/": "<a href='tel:2145550100'>Call</a><a href='/about-us'>About</a>"
                                      "<a href='https://brazos.fresho.com/login'>Order</a><p>Our 35 employees deliver.</p>",
        "https://brazosproduce.com/about-us": "<p>Mike Garza, Owner, started us in 1998.</p><p>Mike's cell: 469-555-0199</p>",
    })
    s = website.read_site(web.get, "https://brazosproduce.com/")
    assert (s["phone"], s["phone_kind"], s["owner"], s["employees"], s["app"]) == ("4695550199", "direct", "Mike Garza", 35, "Fresho")


@pytest.mark.parametrize("text,emp,out", [
    ("Wholesale produce for restaurants, Dallas TX", None, None),
    ("Shop now. Add to cart. Dallas TX", None, "retail only"),
    ("Wholesale. Franchise opportunities. Dallas TX", None, "a franchise location"),
    ("Distributor and supplier. Motorola Solutions (NYSE: MSI). Dallas TX", None, "a public company"),
    ("Wholesale produce. Investor Relations. Dallas TX", None, "a public company"),
    ("Wholesale produce for restaurants. She worked with Computer Science Corporation (NYSE:CSC). Dallas TX", None, None),
    ("Wholesale produce for restaurants. Kim also has a consulting background working for General Electric (NYSE:GE).",
     None, None),
    ("Wholesale produce for restaurants. Vice President/General Manager, Investor Relations and Corporate Development. Dallas TX",
     None, None),
    ("Wholesale produce for restaurants, Fortune 500 kitchens among them. Dallas TX", None, None),   # serving one is not being one
    ("Wholesale produce for restaurants. Dallas TX", 3, None),   # a small shop is called like any other
    ("Wholesale produce. Dallas TX", 150, "about 150 employees, outside 1 to 100"),
    ("Wholesale produce. Dallas TX", 250, "about 250 employees, over 200"),
])
def test_qualify(text, emp, out):
    q = criteria.qualify({"name": "Brazos Produce", "naics": "424480", "employees": emp}, {"text": text})
    assert q["out"] == out and q["ok"] is (out is None)
    if q["ok"]:
        assert q["sells"] == "Produce to restaurants"
        assert q["why"].startswith("Produce wholesaler (NAICS 424480); its site says \"wholesale\"")


def test_every_threshold_is_in_one_table():
    assert criteria.CRITERIA["naics_prefixes"] == ("423", "424", "31", "32", "33")   # wholesalers, then makers
    assert criteria.CRITERIA["maker_exclude"] == {"311811": "a retail bakery", "339910": "a jeweler"}
    assert (criteria.CRITERIA["employees_min"], criteria.CRITERIA["employees_max"], criteria.CRITERIA["employees_never"]) == (1, 100, 200)
    assert "sysco" in criteria.CRITERIA["giants"]


# -- what the first real Dallas-Fort Worth run (2026-12-04) got wrong, each now a rule ------------------

DFW = {"key": "dfw", "name": "Dallas-Fort Worth", "state": "TX", "tz": "America/Chicago", "counties": {"057": "Dallas"},
       "area_codes": ("214", "469", "972", "945", "817", "682", "940")}


@pytest.mark.parametrize("page,owner", [
    ("<p>Mike Garza, Owner</p>", "Mike Garza"),
    ("<p>President: Rosa Nguyen</p>", "Rosa Nguyen"),
    ("<p>Convenience Store, Owner? Call us.</p>", None),         # two capitalised words, not a person
    ("<p>Visit the Fort Worth Zoo, President's Day hours</p>", None),
    ("<p>Certificate Close, President</p>", None),
    ("<p>Chernoff Simon, CEO</p>", None),                        # a name the list does not know loses the line, not the lead
    # what a sample of 200 real sites printed (2026-12-05), each now a rule
    ("<p>Tom Decker — CEO Dani Decker — COO</p>", "Tom Decker"),
    ("<p>Meet The Team CEO Russell Willingham Having served</p>", "Russell Willingham"),
    ("<p>Our Team Mike Chase - CEO Mike Chase is the CEO</p>", "Mike Chase"),
    ("<p>Vice President / General Manager Jessica Zonneveld, LLM – Business Manager</p>", None),
    ("<p>Executive Vice President Mark Lee</p>", None),
    ("<p>Ben Treffinger General Manager</p>", None),            # a manager is not the person who decides
    ("<p>Owned and operated by Mike Garza since 2001.</p>", "Mike Garza"),
    ("<p>Meet Steve Enright, the visionary leader behind the company.</p>", "Steve Enright"),
    ("<p>Meet Leroy LeRoy is one lucky little rescue pup!</p>", None),
    ("<p>A Texas company started by Sean Willis in 1998.</p>", "Sean Willis"),
    ("<p>A printing company started in 1999 by Henry Van Beber.</p>", "Henry Van Beber"),
    ("<p>Williamson Supply was founded in 1968 by William Williamson.</p>", None),
    ("<p>Founded in 2004 by Mark Lee Sr., with one truck.</p>", None),
    ("<p>Founded by Rosa Nguyen.</p>", None),                   # no year: a founder may be long gone
    ("<p>Founded by Miguel Francisco Badamasi in 2021, we supply clinics.</p>", "Miguel Francisco Badamasi"),
    ("<p>Founded in 2004 by Mark Anthony Lee Sr. with one truck.</p>", None),
    ("<p>President Mary Van Tol General Manager Todd Klutts</p>", "Mary Van Tol"),
    ("<p>Knightly Resources LLC is operated by Alfonso Caballero , an independent broker.</p>", "Alfonso Caballero"),
    # and what a second sample of 300 got wrong
    ("<p>Arami Gates Founder &amp; CEO Anna Hernandez General Manager Sydney McCray Technician</p>", None),
    ("<p>Todd Nickerson President of OralID</p>", None),
    ("<p>A European distribution office in France run by Mark Holmes.</p>", None),
    ("<p>His son, Bill Jr, President since 1987</p>", None),
    ("<p>George Construction, Owner? Call today.</p>", None),
    ("<p>Along with our President Bill Hall, the leadership team</p>", "Bill Hall"),
    ("<p>Swipe to meet the team SG Owner Sandy Garner sgarner@garneroil.com</p>", "Sandy Garner"),
    # and what a read of all 1,848 leads with a website and no owner got wrong
    ("<p>Roy Thomas Vice President, Finance and Accounting</p>", None),
    ("<p>Melissa Curtis Vice President, Executive Operations</p>", None),
    ("<p>Paula Mele – Owner at Paula Mele Design</p>", None),
    ("<p>The Apogee Group is a private investment organization owned by Roy P. Disney.</p>", None),
    ("<p>Today, the family business is operated by Billy Bob and Lisa McAdams along with their son.</p>", None),
    ("<p>ACT Pipe & Supply is led by CEO Harry Kirk and President Andy Zizinia.</p>", "Harry Kirk"),
    ("<p>Eli Hernandez – President &amp; Owner at TGC Marketing helped my company</p>", None),
    ("<p>Our Founder Jose Benjamin Perez Benny graduated as a machinist in 1961 from the school.</p>", None),
    ("<p>Customer Service Carol Teschera cteschera@cortec.com Owner/CEO John Tony Corrales Corporate Executive</p>", None),
    ("<p>CEO Mike Chase Sales Manager Bob Ray</p>", "Mike Chase"),
    ("<p>for many years into the future.” Frank Johnson President, CompTech Systems Ltd</p>", None),
    ("<p>The Owner Meet John Vela, Our Founder John Vela's journey with the pottery</p>", "John Vela"),
    ("<p>Wag Tantrum was created by Founder Barbara Marshall as a desperate attempt to find nutritious food. "
     "She is missed, but her legacy lives on in Wag Tantrum!</p>", None),
    ("<p>Sell your car online, let’s chat. John Clay Wolfe - CEO Why have John buy your car?</p>", "John Clay Wolfe"),
    ("<p>Ambrish Kamdar President Parker Blair \ufeff CEO Michael Lantz Chief Technology Officer</p>", None),   # the CEO is Parker Blair, never the next name
    ("<p>In 2018, Greer Industries acquired J&amp;E Aerospace. J&amp;E Aerospace, founded in 1997 by Randy Cairns, "
     "specialized in fasteners.</p>", None),
    ("<p>Ryan Dill | Founder, Fifty X Technology</p>", None),
    ("<p>– Steve Paxton President, Astro Steve Paxton PRESIDENT</p>", "Steve Paxton"),
    ("<p>Coastal Doors Inc. is owned and operated by Darrell Hartman, who has worked in the industry.</p>",
     "Darrell Hartman"),
    ("<p>President Antonio Antonio is focused on the day to day.</p>", None),
    ("<p>Our Founder Jose Benjamin Perez graduated as a machinist in 1961.</p>", None),
    ("<p>Danny Aronov - Founder and CEO since 1985</p>", "Danny Aronov"),   # he still runs it: the CEO says so
])
def test_an_owner_is_kept_only_when_the_name_is_a_person_s(page, owner):
    web = FakeWeb({"https://a.com/": page})
    assert website.read_site(web.get, "https://a.com/")["owner"] == owner


def test_the_owner_is_read_off_a_leadership_page_four_links_in():
    home = ('<a href="/about">About</a><a href="/contact">Contact</a><a href="/history">Our history</a>'
            '<a href="/leadership">Leadership</a><a href="/products">Products</a>')
    web = FakeWeb({"https://a.com/": home, "https://a.com/about": "<p>Since 2001.</p>", "https://a.com/contact": "<p>Call us.</p>",
                   "https://a.com/history": "<p>Two trucks.</p>", "https://a.com/leadership": "<p>Rosa Nguyen, President</p>",
                   "https://a.com/products": "<p>Mike Garza, Owner</p>"})
    assert website.read_site(web.get, "https://a.com/")["owner"] == "Rosa Nguyen"
    assert "https://a.com/products" not in web.calls          # a page that is not about the business is never read


def test_a_blog_post_or_a_headline_is_never_read_for_the_owner():
    home = ('<a href="/pages/about-us">About us</a>'
            '<a href="/blogs/insights/learning-from-the-people-next-door">Learning from the people next door</a>'
            '<a href="/stories/x">Read why procurement teams trust a supplier like us</a>')
    web = FakeWeb({"https://a.com/": home, "https://a.com/pages/about-us": "<p>Since 2001.</p>",
                   "https://a.com/blogs/insights/learning-from-the-people-next-door": "<p>Brad Hanson, President</p>",
                   "https://a.com/stories/x": "<p>Rosa Nguyen, Owner</p>"})
    assert website.read_site(web.get, "https://a.com/")["owner"] is None
    assert web.calls == ["https://a.com/", "https://a.com/pages/about-us"]


def test_the_phone_is_the_metro_s_own_and_a_toll_free_line_is_never_direct():
    rank = lambda d: {"local": 0, "texas": 1, "toll-free": 2, "elsewhere": 3}[metros.phone_place(d, DFW)]  # noqa: E731
    web = FakeWeb({
        "https://a.com/": "<p>Toll free 1-800-622-9663. Get directions: 908-686-8401</p><p>Dallas office (214) 555-0101</p>",
        "https://b.com/": "<p>Direct line 800-555-0100</p>",
        "https://c.com/": "<p>Directions 214 555 0102</p>",
    })
    a = website.read_site(web.get, "https://a.com/", rank=rank)
    assert (a["phone"], a["phone_kind"]) == ("2145550101", "main")
    assert website.read_site(web.get, "https://b.com/", rank=rank)["phone_kind"] == "main"
    assert website.read_site(web.get, "https://c.com/", rank=rank)["phone_kind"] == "main"   # "Directions" is not "direct"
    assert [metros.phone_place(p, DFW) for p in ("9725550100", "5125550100", "8885550100", "9086868401")] == \
        ["local", "texas", "toll-free", "elsewhere"]


def test_a_business_whose_only_number_is_another_state_s_is_left_off():
    web = FakeWeb({"https://lynchmetals.com/": "<h1>Lynch Metals</h1><p>Metals distributor. Arlington, TX. Call 908-686-8401</p>"})
    b = {"source": "tx_permits", "source_key": "tx:9:1", "name": "Lynch Metals", "city": "Arlington", "naics": "423510",
         "website": "https://lynchmetals.com/"}
    row = read_business(b, DFW, web.get, web.resolves, NOW.isoformat())
    assert (row["qualified"], row["out_reason"]) == (False, "its only number is out of state")


@pytest.mark.parametrize("text,sells", [
    ("Steel bars, rebar and plate. Distributor to contractors.", "Metals to contractors"),
    ("We distribute aluminum to bars and restaurants.", "Metals to restaurants and bars"),
    ("Our offices serve businesses across Texas. Distributor.", "Metals, wholesale"),
    ("Markets we serve: oil and gas. Distributor.", "Metals, wholesale"),
])
def test_a_sells_line_names_only_customers_a_distributor_means(text, sells):
    q = criteria.qualify({"name": "Barnsco", "naics": "423510"}, {"text": text})
    assert q["sells"] == sells


@pytest.mark.parametrize("naics,text,category", [
    ("424990", "We produce custom health products. Distributor.", "general merchandise"),   # the verb is not the goods
    ("424990", "Fresh produce for restaurants, wholesale.", "produce"),
    ("424990", "Fishing sunglasses. Wholesale to dealers.", "general merchandise"),
    ("424990", "Compressed air for drinks makers. Wholesale.", "general merchandise"),
])
def test_goods_from_a_site_s_words_only_in_phrases_that_name_goods(naics, text, category):
    assert criteria.category_of(naics, text) == category


def test_a_distributor_whose_site_never_says_wholesale_still_qualifies():
    # Texas Bakery Supply and Adams Supply of Dallas were left off for want of the word "wholesale"
    q = criteria.qualify({"name": "Adams Supply of Dallas", "naics": "423320"}, {"text": "Building materials since 1962. Dallas, TX."})
    assert q["ok"] and 'its name says "Supply"' in q["why"]
    q = criteria.qualify({"name": "Texas Bakery", "naics": "424490"}, {"text": "The bakery supplier to restaurants. Dallas, TX."})
    assert q["ok"] and '"supplier"' in q["why"]
    q = criteria.qualify({"name": "Crow Chandeliers", "naics": "423990"}, {"text": "Lighting showroom. Dallas, TX."})
    assert q["out"] == "its website says nothing of wholesale"


def test_a_chain_is_counted_once_and_none_of_its_outlets_is_read():
    asked = {}

    def get_json(url, params):
        asked.update(params)
        return [{"taxpayer_number": "17", "n": "12"}]
    assert sources.texas_chains(DFW, get_json=get_json) == {"17": 12}
    assert asked["$group"] == "taxpayer_number" and asked["$having"] == "count(*) >= 4"
    # a taxpayer's wholesale and maker outlets are counted together
    assert asked["$where"].startswith("(outlet_naics_code between 423000 and 424999 OR outlet_naics_code between 311000 and 339999)")
    web = FakeWeb({"https://brazosbearing.com/": "<p>Brazos Bearing, distributor, Dallas TX 214-555-0100</p>"})
    b = {"source": "tx_permits", "source_key": "tx:17:3", "name": "Brazos Bearing", "city": "Dallas", "naics": "423840", "chain": 12}
    row = read_business(b, DFW, web.get, web.resolves, NOW.isoformat())
    assert row["out_reason"] == "a chain with 12 outlets in the metro" and web.calls == []


def test_only_one_outlet_of_a_taxpayer_is_read():
    permits, sites, suppressed = invented_metro()
    twin = {**permits[3], "outlet_number": "2", "outlet_name": "SOMEWHERE ELSE ENTIRELY", "outlet_city": "OTHERTOWN"}
    permits = permits[:4] + [twin] + permits[4:]
    store = MemoryStore(suppressed=suppressed)
    night(store, permits, FakeWeb(sites), want=20)
    assert f"tx:{permits[3]['taxpayer_number']}:1" in store.rows and f"tx:{twin['taxpayer_number']}:2" not in store.rows


def test_a_broad_kind_is_never_given_a_rival():
    pool = [{"source_key": "a", "business": "Undercover Eyewear", "category": "durable goods", "fact": "takes orders online"},
            {"source_key": "b", "business": "Ami Metals", "category": "metals", "fact": "delivers to its customers"}]
    assert competitor_for({"source_key": "c", "business": "Rhythm Band Instruments", "category": "durable goods"}, pool) is None
    assert competitor_for({"source_key": "d", "business": "Lynch Metals", "category": "metals"}, pool)[0] == "Ami Metals"
    assert criteria.category_of("423860") == "transportation equipment" and criteria.category_of("424330") == "apparel"


def test_a_business_run_from_another_state_is_left_off_before_its_site_is_read():
    web = FakeWeb({"https://majesticsteel.com/": "<p>Majestic Steel, distributor, Grand Prairie TX 972-555-0100</p>"})
    b = {"source": "tx_permits", "source_key": "tx:5:1", "name": "Majestic Steel", "city": "Grand Prairie", "state": "TX",
         "naics": "423510", "taxpayer_state": "OH"}
    row = read_business(b, DFW, web.get, web.resolves, NOW.isoformat())
    assert row["out_reason"] == "run from out of state (OH)" and web.calls == []


def test_a_site_is_found_by_the_legal_name_when_the_outlet_s_name_finds_none():
    web = FakeWeb({"https://hudsonpaper.com/": "<p>The Hudson Paper Company, Dallas, Texas</p>"})
    b = {"name": "Hupaco", "legal_name": "The Hudson Paper", "city": "Dallas"}
    assert website.find_site(web.get, b, web.resolves) == "https://hudsonpaper.com/"
    # a sole owner's own name is never guessed as a domain
    assert website.find_site(web.get, {**b, "legal_name": "Jonathan Peck", "owner": "Jonathan Peck"}, web.resolves) is None


OTHER = {**METRO, "key": "otherville", "name": "Otherville", "counties": {"998": "Other"}}


def test_a_night_across_metros_works_them_in_order_and_moves_on_when_one_is_read():
    small, small_sites, _ = invented_metro(n=200)
    big, big_sites, _ = invented_metro(n=400, start=600)
    web = FakeWeb({**small_sites, **big_sites})
    store = MemoryStore()

    def sources_for(m):
        if m["key"] == "never":
            raise AssertionError("a third metro is never opened once the night has its leads")
        return [permit_source(small if m is METRO else big, m)]

    reports = refill_metros(store, [METRO, OTHER, {**OTHER, "key": "never"}], sources_for, web.get, resolve=web.resolves,
                            now=NOW, want=300, log=lambda *_: None)
    first, second = reports
    assert (first["metro"], second["metro"]) == ("testville", "otherville")
    assert 0 < first["added"] < 300 and first["added"] + second["added"] >= 300
    assert store.cursor("tx_permits", "testville") == 0   # read to the end, so it starts over next time
    leads = [r for r in store.rows.values() if r["qualified"]]
    assert {r["metro"] for r in leads} == {"testville", "otherville"}
    assert len({r["phone"] for r in leads}) == len(leads)
    # each lead's rival is from its own metro
    for r in leads:
        assert next(x for x in store.rows.values() if x["business"] == r["competitor"])["metro"] == r["metro"]


def test_a_night_whose_time_is_up_opens_no_further_metro():
    permits, sites, _ = invented_metro(n=300)
    now = [0.0]

    def late():
        now[0] += 1000

    opened = []

    def sources_for(m):
        opened.append(m["key"])
        return [permit_source(permits, m, after_page=late)]

    reports = refill_metros(MemoryStore(), [METRO, OTHER], sources_for, FakeWeb(sites).get, now=NOW, want=300,
                            deadline_s=100, clock=lambda: now[0], log=lambda *_: None)
    assert opened == ["testville"] and len(reports) == 1


def test_texas_is_every_metro_largest_first_each_county_in_one_metro_and_each_zone_its_own():
    texas = metros.metros("texas")
    assert [m["key"] for m in texas[:4]] == ["dfw", "houston", "austin", "san-antonio"]
    assert {m["key"] for m in texas} == set(metros.METROS)
    counties = [c for m in texas for c in m["counties"]]
    assert len(counties) == len(set(counties))   # a county read by two metros would be read twice
    for m in texas:
        assert m["area_codes"] and set(m["area_codes"]) <= metros.TEXAS_AREA_CODES, m["key"]
        assert all(len(c) == 3 and c.isdigit() for c in m["counties"]), m["key"]
    assert metros.metro("el-paso")["tz"] == "America/Denver"   # El Paso keeps Mountain time
    assert [m["key"] for m in metros.metros("houston, dfw")] == ["houston", "dfw"]
    with pytest.raises(SystemExit):
        metros.metros("dfw,atlantis")


def test_a_maker_selling_to_businesses_qualifies_on_the_same_signals_and_its_card_says_what_it_makes():
    q = criteria.qualify({"name": "Gulf Coast Bread", "naics": "311812"},
                         {"text": "Wholesale bread for restaurants and hotels across Houston, TX. We deliver daily."})
    assert q["ok"] and q["category"] == "bread and baked goods"
    assert q["sells"] == "Bread and baked goods to restaurants and hotels"
    assert q["why"].startswith('Makes bread and baked goods (NAICS 311812); its site says "wholesale" and "we deliver"')
    q = criteria.qualify({"name": "Lone Star Machine", "naics": "332710"}, {"text": "ISO 9001 machine shop and supplier to OEMs. Houston, TX."})
    assert q["ok"] and q["sells"] == "Machined parts, to businesses"
    # a code the table lacks takes its industry group's name; a maker's kind is never a wholesaler's
    assert criteria.category_of("332700") == "fabricated metal products"
    assert not set(criteria.MAKERS.values()) & set(criteria.NAICS.values())
    assert not set(criteria.MAKER_GROUPS.values()) & set(criteria.NAICS.values())
    # the makers that sell to the public are left off before a website is read, and so is a maker selling only online
    assert criteria.screen({"name": "Rosa's Bakery", "naics": "311811"}) == "a retail bakery (NAICS 311811)"
    assert criteria.screen({"name": "Diamond Row", "naics": "339910"}) == "a jeweler (NAICS 339910)"
    assert criteria.screen({"name": "Hinz Jewelers", "naics": "331410"}) == "a retail maker, by its name"
    assert criteria.screen({"name": "Rosa's Bakery", "naics": "311812"}) == "a retail maker, by its name"
    assert criteria.screen({"name": "Gulf Coast Wholesale Bakery", "naics": "311812"}) is None
    assert criteria.screen({"name": "Lone Star Jewelry Supply", "naics": "423940"}) is None   # a jewelry wholesaler sells to the trade
    assert criteria.screen({"name": "Auto Body Shop", "naics": "811121"}) == "not a wholesaler or a maker (NAICS 423, 424 or 31 to 33)"
    q = criteria.qualify({"name": "Hill Country Candles", "naics": "339999"}, {"text": "Hand-poured candles. Shop now. Add to cart. Austin, TX."})
    assert q["out"] == "retail only"
    # a maker of too broad a kind gets no rival: "other manufactured goods" puts candles beside caskets
    assert competitor_for({"source_key": "x", "business": "Hill Country Candles", "category": "manufactured goods"},
                          [{"source_key": "y", "business": "Acme Caskets", "category": "manufactured goods", "fact": "delivers to its customers"}]) is None


def test_the_makers_are_asked_for_by_their_own_codes_with_their_own_place_in_the_list():
    asked = {}

    def get_json(url, params):
        asked.update(params)
        return []
    dfw = {"key": "dfw", "state": "TX", "counties": {"057": "Dallas"}}
    assert sources.texas_permits(dfw, 0, limit=500, get_json=get_json, ranges=sources.MAKERS) == ([], 0, True)
    assert asked["$where"] == "outlet_naics_code between 311000 and 339999 AND outlet_county_code in('057')"


class Outage(FakeWeb):
    """The invented web, whose network goes down after `up_for` page reads."""

    def __init__(self, sites, up_for):
        super().__init__(sites)
        self.up_for = up_for

    def up(self):
        return len(self.calls) < self.up_for

    def get(self, url, headers=None):
        self.calls.append(url)
        return self.sites.get(url) if self.up() else None

    def resolves(self, host):
        return self.up() and super().resolves(host)


def test_a_night_that_loses_the_network_marks_nobody_and_the_next_starts_where_it_stopped():
    permits, sites, _ = invented_metro(n=400)
    web, store = Outage(sites, up_for=300), MemoryStore()
    report = refill(store, METRO, [permit_source(permits)], web.get, resolve=web.resolves, now=NOW, want=5000,
                    log=lambda *_: None, online=web.up)
    assert report["offline"] and 0 < report["read"] < 400
    # every business written as having no website truly has none the engine can find
    full = FakeWeb(sites)
    for r in store.rows.values():
        if r["out_reason"] == "no website found":
            assert website.find_site(full.get, {"name": r["business"], "city": r["city"]}, full.resolves) is None, r["business"]
    stopped = store.cursor("tx_permits", "testville")
    assert 0 < stopped < len(permits)
    # the network is back: the next night reads on from there, and in the end every business is read once
    web.up_for = 10 ** 9
    again = refill(store, METRO, [permit_source(permits)], web.get, resolve=web.resolves, now=NOW, want=5000,
                   log=lambda *_: None, online=web.up)
    assert not again["offline"]
    one_night = MemoryStore()
    refill(one_night, METRO, [permit_source(permits)], FakeWeb(sites).get, resolve=FakeWeb(sites).resolves, now=NOW,
           want=5000, log=lambda *_: None)
    assert set(store.rows) == set(one_night.rows)
    assert {k for k, r in store.rows.items() if r["qualified"]} == {k for k, r in one_night.rows.items() if r["qualified"]}


def test_a_night_across_metros_stops_when_the_network_does():
    permits, sites, _ = invented_metro(n=300)
    web, opened = Outage(sites, up_for=100), []

    def sources_for(m):
        opened.append(m["key"])
        return [permit_source(permits, m)]
    reports = refill_metros(MemoryStore(), [METRO, OTHER], sources_for, web.get, resolve=web.resolves, now=NOW,
                            want=300, log=lambda *_: None, online=web.up)
    assert opened == ["testville"] and reports[0]["offline"]


def test_the_database_is_tried_again_while_the_network_is_down(monkeypatch):
    import httpx
    waits = []
    monkeypatch.setattr(storemod, "_sleep", waits.append)

    class Query:
        def __init__(self, fails, error=httpx.ConnectError("getaddrinfo failed")):
            self.fails, self.error, self.tries = fails, error, 0

        def execute(self):
            self.tries += 1
            if self.tries <= self.fails:
                raise self.error
            return "done"
    q = Query(fails=3)
    assert storemod.run(q) == "done" and q.tries == 4 and waits == [5, 15, 30]
    with pytest.raises(httpx.ConnectError):
        storemod.run(Query(fails=100))
    assert sum(storemod.RETRY_DELAYS) >= 7 * 60   # a laptop waking, a router restarting
    # any other error is the database's answer, not the network's: raised at once
    waits.clear()
    with pytest.raises(ValueError):
        storemod.run(Query(fails=1, error=ValueError("duplicate key")))
    assert waits == []


def test_online_asks_the_internet_itself_keeps_a_yes_a_few_seconds_and_never_keeps_a_no(monkeypatch):
    import socket as socketmod
    asked, up, now = [], [False], [100.0]

    class Conn:
        def close(self):
            pass

    def connect(addr, timeout=None):
        asked.append(addr)
        if not up[0]:
            raise OSError("network is unreachable")
        return Conn()
    monkeypatch.setattr(socketmod, "create_connection", connect)
    monkeypatch.setattr(website, "_last_up", [float("-inf")])
    clock = lambda: now[0]  # noqa: E731
    assert website.online(clock=clock) is False and asked == list(website.SENTINELS)
    up[0] = True
    assert website.online(clock=clock) is True
    n = len(asked)
    now[0] += 1
    assert website.online(clock=clock) is True and len(asked) == n   # a yes is kept for a moment
    up[0], now[0] = False, now[0] + website.UP_FOR_S
    assert website.online(clock=clock) is False                      # and then asked again
