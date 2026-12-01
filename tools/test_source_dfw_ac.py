#!/usr/bin/env python3
"""Tests for the DFW A/C call list (tools/source_dfw_ac.py).

    python3 -m unittest discover -s tools -p 'test_*.py'

Every business, person and number here is invented. No network is touched.
"""
from __future__ import annotations

import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import source_dfw_ac as s  # noqa: E402

TODAY = dt.date(2026, 11, 30)


def lic(name, owner, number, subtype="BE", county="ROCKWALL", exp="05/01/2027"):
    return {"license_type": "A/C Contractor", "business_name": name, "owner_name": owner, "license_number": number,
            "license_subtype": subtype, "business_county": county, "license_expiration_date_mmddccyy": exp}


ROWS = [
    lic("MADEUP KOWALSKI AIR & HEAT", "KOWALSKI, MADEUP", "11111"),
    lic("INVENTED COOLING LLC", "SMITH, INVENTED", "150000", "AC"),
    lic("FAKE BIG MECHANICAL INC", "ONE, A", "20001", "AC"),
    lic("FAKE BIG MECHANICAL, INC.", "TWO, B", "20002", "AC"),
    lic("FAKE BIG MECHANICAL INC", "THREE, C", "20003", "AE"),
    lic("ONE HOUR HEATING & AIR OF NOWHERE", "FRAN, CHISE", "30000"),
    lic("COLD ROOM ONLY CO", "ICE, COLD", "40000", "BR"),
    lic("EXPIRED AIR", "GONE, LONG", "50000", exp="06/20/2025"),
    lic("JOHN DOE DBA DOE FAMILY AIR", "DOE, JOHN", "60000"),
    lic("SAMENAME AIR", "FIRST, ONE", "70001", county="DALLAS"),
    lic("SAMENAME AIR", "SECOND, TWO", "70002", county="TARRANT"),
]
K = "madeup kowalski air and heat|ROCKWALL"


def by_key():
    return {b["key"]: b for b in s.group_businesses(ROWS, TODAY)}


class LicenceRecord(unittest.TestCase):
    def test_expired_rows_are_left_out(self):
        self.assertNotIn("expired air|ROCKWALL", by_key())

    def test_suffixes_and_punctuation_group_one_business(self):
        self.assertEqual(len(by_key()["fake big mechanical|ROCKWALL"]["licences"]), 3)

    def test_same_name_in_two_counties_stays_two_businesses(self):
        bs = by_key()
        self.assertEqual(len(bs["samename air|DALLAS"]["licences"]), 1)
        self.assertEqual(len(bs["samename air|TARRANT"]["licences"]), 1)

    def test_dba_uses_the_trade_name(self):
        self.assertEqual(s.trade_name("JOHN DOE DBA DOE FAMILY AIR"), "DOE FAMILY AIR")

    def test_drops(self):
        why = {k: s.drop_reason(b) for k, b in by_key().items()}
        self.assertIn("franchise", why["one hour heating and air of nowhere|ROCKWALL"])
        self.assertIn("3 or more", why["fake big mechanical|ROCKWALL"])
        self.assertIn("process-cooling", why["cold room only|ROCKWALL"])
        self.assertIsNone(why[K])

    def test_owner_in_name_checks_every_holder(self):
        self.assertTrue(s.owner_in_name("MADEUP KOWALSKI AIR & HEAT", ["X, Y", "KOWALSKI, MADEUP"]))
        self.assertFalse(s.owner_in_name("INVENTED COOLING LLC", ["SMITH, INVENTED"]))

    def test_lower_licence_number_ranks_older(self):
        rank = s.licence_rank(list(by_key().values()))
        self.assertLess(rank[K], rank["invented cooling|ROCKWALL"])


class Robots(unittest.TestCase):
    TXT = "User-agent: *\nDisallow: /private\nDisallow: /*.pdf$\nAllow: /private/contact\n\nUser-agent: badbot\nDisallow: /\n"

    def test_star_group_longest_match_and_wildcards(self):
        self.assertTrue(s.robots_allows(self.TXT, "/"))
        self.assertFalse(s.robots_allows(self.TXT, "/private/x"))
        self.assertTrue(s.robots_allows(self.TXT, "/private/contact"))
        self.assertFalse(s.robots_allows(self.TXT, "/files/a.pdf"))
        self.assertTrue(s.robots_allows(self.TXT, "/files/a.pdf?x=1"))

    def test_our_own_group_wins(self):
        txt = "User-agent: *\nAllow: /\n\nUser-agent: HubriconLeadBuilder\nDisallow: /\n"
        self.assertFalse(s.robots_allows(txt, "/"))

    def test_a_group_for_a_substring_of_our_name_is_not_ours(self):
        txt = "User-agent: lead\nDisallow: /\n\nUser-agent: *\nAllow: /\n"
        self.assertTrue(s.robots_allows(txt, "/"))

    def test_groups_for_the_same_agent_are_combined(self):
        txt = "User-agent: *\nDisallow: /wp-admin/\n\nUser-agent: *\nDisallow: /\n"
        self.assertFalse(s.robots_allows(txt, "/"))
        txt = "User-agent: a\nUser-agent: *\nDisallow: /x\n\nUser-agent: *\nDisallow: /y\n"
        self.assertFalse(s.robots_allows(txt, "/x"))
        self.assertFalse(s.robots_allows(txt, "/y"))
        self.assertTrue(s.robots_allows(txt, "/z"))

    def test_empty_robots_allows(self):
        self.assertTrue(s.robots_allows("", "/contact"))


class FakeWeb:
    """A tiny offline web: {url: (status, content_type, body or Location)}. Records every request."""

    def __init__(self, pages):
        self.pages, self.asked = pages, []

    def open(self, req, timeout=None):
        import email.message
        import io
        import urllib.error
        url = req.full_url
        self.asked.append(url)
        status, ctype, body = self.pages.get(url, (404, "text/html", ""))
        headers = email.message.Message()
        headers["Content-Type"] = ctype
        if status in (301, 302):
            headers["Location"] = body
            raise urllib.error.HTTPError(url, status, "moved", headers, None)
        if status >= 400:
            raise urllib.error.HTTPError(url, status, "err", headers, None)

        class R(io.BytesIO):
            def __init__(self):
                super().__init__(body.encode())
                self.status, self.headers = status, headers

            def geturl(self):
                return url
        return R()


class FindSite(unittest.TestCase):
    B = {"business": "MADEUP KOWALSKI AIR & HEAT", "licences": ["11111"], "county": "ROCKWALL"}

    def run_with(self, pages):
        web = FakeWeb(pages)
        saved = (s._OPENER, s._wait_turn, s.socket.getaddrinfo, s.domain_candidates)
        s._OPENER, s._wait_turn = web, (lambda host, gap=1.0: None)
        s.socket.getaddrinfo = lambda *a, **k: [("ok",)]
        s.domain_candidates = lambda name: ["madeup.example"]
        try:
            return s.find_site(self.B), web.asked
        finally:
            s._OPENER, s._wait_turn, s.socket.getaddrinfo, s.domain_candidates = saved

    def test_confirmed_site_gives_its_phone_and_source(self):
        site, asked = self.run_with({
            "https://madeup.example/robots.txt": (200, "text/plain", "User-agent: *\nDisallow: /admin\n"),
            "https://madeup.example/": (200, "text/html", '<a href="/contact">Contact</a> TACLA11111E'),
            "https://madeup.example/contact": (200, "text/html", "Call (469) 201-4455"),
        })
        self.assertEqual((site["phone"], site["identity"]), ("4692014455", "licence number"))
        self.assertEqual(site["phone_source_url"], "https://madeup.example/contact")
        self.assertEqual(asked[0], "https://madeup.example/robots.txt")

    def test_plain_text_robots_disallow_is_obeyed(self):
        site, asked = self.run_with({"https://madeup.example/robots.txt": (200, "text/plain", "User-agent: *\nDisallow: /\n")})
        self.assertIsNone(site)
        self.assertEqual(asked, ["https://madeup.example/robots.txt"])

    def test_redirect_target_host_must_allow_us_too(self):
        site, asked = self.run_with({
            "https://madeup.example/robots.txt": (200, "text/plain", ""),
            "https://madeup.example/": (301, "text/html", "https://other.example/"),
            "https://other.example/robots.txt": (200, "text/plain", "User-agent: *\nDisallow: /\n"),
        })
        self.assertIsNone(site)
        self.assertNotIn("https://other.example/", asked)

    def test_refused_robots_means_stay_out(self):
        site, asked = self.run_with({"https://madeup.example/robots.txt": (403, "text/plain", "")})
        self.assertIsNone(site)
        self.assertEqual(asked, ["https://madeup.example/robots.txt"])


class Website(unittest.TestCase):
    def test_domain_candidates(self):
        c = s.domain_candidates("D & E HEATING & AIR LLC")
        self.assertIn("deheatingair.com", c)
        self.assertIn("deheatingandair.com", c)
        self.assertLessEqual(len(c), 8)

    def test_identity_by_licence_number(self):
        b = {"business": "MADEUP KOWALSKI AIR & HEAT", "licences": ["11111"], "county": "ROCKWALL"}
        self.assertEqual(s.identity("Regulated by TDLR. TACLA11111E", b), "licence number")
        self.assertEqual(s.identity("License # 011111C", b), "licence number")
        self.assertIsNone(s.identity("TACLA111110E is someone else", b))

    def test_identity_by_name_needs_a_dfw_place(self):
        b = {"business": "MADEUP KOWALSKI AIR & HEAT", "licences": ["11111"], "county": "ROCKWALL"}
        self.assertEqual(s.identity("Madeup Kowalski Air and Heat, serving Rowlett, TX", b), "name")
        self.assertEqual(s.identity("Madeup Kowalski Air and Heat, proudly North Texas", b), "name")
        self.assertIsNone(s.identity("Madeup Kowalski Air and Heat, serving Tampa", b))
        self.assertIsNone(s.identity("Madeup Kowalski Air and Heat, Arlington, VA", b))
        self.assertIsNone(s.identity("Madeup Kowalski Air and Heat, a wise choice, member Chamber of Commerce", b))
        self.assertIsNone(s.identity("This domain is for sale", b))

    def test_trade_words_alone_never_confirm(self):
        b = {"business": "COOL AIR", "licences": ["1"], "county": "DALLAS"}
        self.assertIsNone(s.identity("Stay cool air conditioning in Dallas", b))
        b = {"business": "HEATING AND AIR CONDITIONING", "licences": ["1"], "county": "DALLAS"}
        self.assertIsNone(s.identity("Heating and air conditioning in Dallas", b))

    def test_phones_tel_first_brackets_and_junk(self):
        raw = '<a href="tel:+1-972-555-0100">x</a> Call (469)201-4455 or 800-201-4455 or 111-111-1111 id 2142014455'
        nums = s.phones(raw)
        self.assertEqual(nums[0], "4692014455")  # 555 numbers are fictional and dropped
        self.assertIn("8002014455", nums)
        self.assertNotIn("1111111111", nums)
        self.assertNotIn("2142014455", nums)  # a bare digit run is not a published number

    def test_tel_link_extension_is_not_part_of_the_number(self):
        self.assertEqual(s.phones('<a href="tel:972-201-4455;ext=12">x</a>'), ["9722014455"])
        self.assertEqual(s.phones('<a href="tel:+19722014455,12">x</a>'), ["9722014455"])

    def test_best_number_across_pages(self):
        pages = [("https://x.example/", "Call 800-201-4455"), ("https://x.example/contact", "Office: 214-201-4455")]
        self.assertEqual(s.pick_phone(pages), ("2142014455", "local", "https://x.example/contact"))
        self.assertEqual(s.pick_phone(pages[:1]), ("8002014455", "toll-free", "https://x.example/"))

    def test_site_signals_keep_the_words_and_split_24_7(self):
        sig = s.site_signals("Family owned since 1990. Join our Comfort Club maintenance plan. 24/7 emergency service.")
        self.assertIn("family_owned", sig)
        self.assertIn("maintenance_plan", sig)
        self.assertIn("open_24_7", sig)
        self.assertNotIn("dispatch_staff", sig)
        self.assertIn("dispatch_staff", s.site_signals("Our dispatch team will route a tech."))


class Scores(unittest.TestCase):
    def setUp(self):
        self.b = by_key()[K]
        self.site = {"phone": "4692014455", "phone_type": "local", "phone_source_url": "https://madeup.example/contact",
                     "website": "https://madeup.example/", "identity": "licence number",
                     "signals": {"family_owned": "family owned", "maintenance_plan": "comfort club"}}

    def test_every_reason_is_labelled(self):
        r = s.score(self.b, 0.0, dict(self.site, signals={k: "x" for k in s.SITE}))
        for why in r["why_answer"] + r["why_need"]:
            self.assertRegex(why, r"\[(measured|inference)")

    def test_owner_run_shop_scores_high_on_answer(self):
        r = s.score(self.b, 0.0, self.site)
        self.assertEqual(r["answer"], 2 + 2 + 1 + 1 + 1)
        self.assertEqual(s.tier(r["answer"], s.ANSWER_CUTS), "A")

    def test_24_7_alone_costs_nothing_dispatch_staff_costs_two(self):
        base = s.score(self.b, 0.0, dict(self.site, signals={}))["answer"]
        open247 = s.score(self.b, 0.0, dict(self.site, signals={"open_24_7": "24/7"}))["answer"]
        staff = s.score(self.b, 0.0, dict(self.site, signals={"dispatch_staff": "dispatch team"}))["answer"]
        self.assertEqual(open247, base)
        self.assertEqual(base - staff, 2)

    def test_points_stay_small_and_scores_stay_apart(self):
        for w in list(s.ANSWER.values()) + list(s.NEED.values()):
            self.assertLessEqual(abs(w), 2)
        self.assertEqual(s.score(by_key()[K], 1.0, None)["need"], 0)  # class B, one licence, no site: no need points

    def test_score_version_covers_signal_definitions(self):
        old = s.SITE["open_24_7"]
        self.assertEqual(s.score_version(), s.SCORE_VERSION)
        try:
            s.SITE["open_24_7"] = __import__("re").compile("changed")
            self.assertNotEqual(s.score_version(), s.SCORE_VERSION)
        finally:
            s.SITE["open_24_7"] = old


class Build(unittest.TestCase):
    SITE = {"phone": "4692014455", "phone_type": "local", "phone_source_url": "u", "website": "w",
            "identity": "name", "signals": {}}

    def test_no_phone_no_row_and_counts(self):
        bs = s.group_businesses(ROWS, TODAY)
        rows, counts = s.build(bs, {K: self.SITE, "invented cooling|ROCKWALL": None}, seed="t")
        self.assertEqual([r["business"] for r in rows], ["MADEUP KOWALSKI AIR & HEAT"])
        self.assertEqual(counts["dialable rows"], 1)
        self.assertEqual(counts["left off: no confirmed site with a published phone"], 4)
        self.assertEqual(rows[0]["score_version"], s.SCORE_VERSION)
        self.assertEqual(rows[0]["county"], "ROCKWALL")
        self.assertTrue(rows[0]["why_this_one"])

    def test_name_only_match_needs_a_dfw_number(self):
        bs = s.group_businesses(ROWS, TODAY)
        away = dict(self.SITE, phone="8132014455", phone_type="other area code")
        rows, counts = s.build(bs, {K: away}, seed="t")
        self.assertEqual(rows, [])
        self.assertEqual(counts["left off: site matched by name only, number outside DFW"], 1)
        rows, _ = s.build(bs, {K: dict(away, identity="licence number")}, seed="t")
        self.assertEqual(len(rows), 1)  # the licence number on the page proves it is this business

    def test_name_only_match_with_a_fringe_area_code_is_left_off(self):
        bs = s.group_businesses(ROWS, TODAY)
        rows, _ = s.build(bs, {K: dict(self.SITE, phone="9032014455")}, seed="t")
        self.assertEqual(rows, [])

    def test_one_number_is_one_dial(self):
        bs = s.group_businesses(ROWS, TODAY)
        rows, counts = s.build(bs, {"samename air|DALLAS": dict(self.SITE, identity="licence number"),
                                    "samename air|TARRANT": dict(self.SITE, identity="licence number")}, seed="t")
        self.assertEqual(len(rows), 1)
        self.assertEqual(counts["left off: same number as a row above"], 1)

    def test_dial_line_shows_negatives_and_phone_comes_first(self):
        bs = s.group_businesses(ROWS, TODAY)
        site = dict(self.SITE, identity="licence number", phone="8002014455", phone_type="toll-free")
        rows, _ = s.build(bs, {K: site}, seed="t")
        self.assertIn("toll-free only", rows[0]["why_this_one"])
        self.assertEqual(s.FIELDS[:2], ["rank", "phone"])

    def test_size_proxies_raise_need(self):
        small = s.score(by_key()[K], 1.0, None)["need"]                         # class B, one licence
        big = s.score(by_key()["invented cooling|ROCKWALL"], 1.0, None)["need"]  # class A
        self.assertEqual(big - small, s.NEED["class_a"])
        two = dict(by_key()[K], licences=["1", "2"], owners=["A, B", "C, D"])
        self.assertEqual(s.score(two, 1.0, None)["need"] - small, s.NEED["two_licences"])

    def test_oldest_licence_never_reads_100_percent(self):
        r = s.score(by_key()[K], 0.0, None)
        self.assertIn("older than 99%", r["why_need"][0])

    def test_rank_passed_in_is_used(self):
        bs = s.group_businesses(ROWS, TODAY)
        rows, _ = s.build(bs, {K: self.SITE}, seed="t", rank={K: 0.9})
        self.assertNotIn("older than", rows[0]["why_need"])

    def test_every_fifth_dial_is_random_and_nothing_is_lost(self):
        ranked = [{"id": i} for i in range(23)]
        out = s.dial_order([dict(r) for r in ranked], seed="2026-11-30")
        self.assertEqual(sorted(r["id"] for r in out), list(range(23)))
        self.assertEqual([r["picked_by"] for r in out[:5]], ["rank"] * 4 + ["random"])
        self.assertEqual(out, s.dial_order([dict(r) for r in ranked], seed="2026-11-30"))


if __name__ == "__main__":
    unittest.main()
