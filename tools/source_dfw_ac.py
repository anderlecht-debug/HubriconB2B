#!/usr/bin/env python3
"""The DFW A/C call list: who is likely to answer, and who is likely to need Hubricon.

    uv run python tools/source_dfw_ac.py              # writes leads/dfw-ac-<date>.csv
    uv run python tools/source_dfw_ac.py --county ROCKWALL

Public data only (docs/loop/SCORECARD.md, "Sourcing"):
  1. TDLR's A/C Contractor licences from the Texas open-data portal (data.texas.gov, dataset
     7358-krk7), one request. Its copy has no phone and no address.
  2. The business's own website, found by guessing domains from its name and kept only when the
     page shows the licence number, or the full business name plus a DFW place name. The phone is
     the one the site publishes, and its URL is kept.
TDLR's own CSV downloads are not fetched: its robots.txt disallows /*.csv.

Every row carries two scores, kept apart (graham-first-customers: the smallest shops answer most
but have the fewest customers who could owe or lapse), and the reasons behind each, labelled
[measured] (read from the licence or the site) or [inference] (what we think it means). The
weights are a first guess (docs/loop/sourcing-dfw-ac.md); the call log decides them. Lists name
real people, so output goes to leads/, which is gitignored.

Standard library only, so CI's `python3 -m unittest` runs the tests with nothing installed.
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import csv
import datetime as dt
import hashlib
import html
import json
import random
import re
import socket
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LEADS = ROOT / "leads"
UA = "HubriconLeadBuilder/0.1 (public business contact finder; +https://hubricon.com/privacy)"
UA_TOKEN = "hubriconleadbuilder"
DATASET = "https://data.texas.gov/resource/7358-krk7.json"
METRO = ("DALLAS", "TARRANT", "COLLIN", "DENTON", "ELLIS", "JOHNSON", "KAUFMAN", "ROCKWALL", "PARKER", "WISE", "HUNT")
DFW_AREA = {"214", "469", "972", "945", "817", "682", "940", "903", "430"}
CORE_DFW_AREA = {"214", "469", "972", "945", "817", "682"}   # 940, 903 and 430 reach well past the metro
TOLL_FREE = {"800", "833", "844", "855", "866", "877", "888"}
# A name-only match must also name a place in the metro (the county names are added per business).
DFW_PLACES = re.compile(
    r"\b(dallas|fort worth|ft\.? worth|dfw|north texas|arlington|plano|irving|garland|frisco|mckinney|grand prairie|"
    r"denton|mesquite|carrollton|richardson|lewisville|allen|flower mound|rockwall|rowlett|wylie|mansfield|euless|"
    r"bedford|grapevine|keller|southlake|coppell|weatherford|cleburne|burleson|waxahachie|midlothian|forney|terrell|"
    r"kaufman|greenville|decatur|prosper|little elm|the colony|royse city|heath|sachse|murphy|duncanville|desoto|"
    r"cedar hill|lancaster|hurst|north richland hills|haltom city|azle|aledo|ennis|red oak|crowley|saginaw|haslet|"
    r"roanoke|argyle|celina|anna|melissa|princeton|sunnyvale|seagoville|balch springs|colleyville|benbrook|"
    r"granbury|joshua|alvarado|ferris|crandall|fate|lavon|corinth|highland village|trophy club|sanger|krum|"
    r"commerce|bridgeport|springtown|willow park|hudson oaks|addison|farmers branch|university park|highland park)\b",
    re.I)

# ---- the weights: a first guess, fixed 2026-11-30 before any call (docs/loop/sourcing-dfw-ac.md) ----
ANSWER = {
    "one_licence": 2, "owner_in_name": 2, "class_b": 1, "local_number": 1, "toll_free": -2,
    "family_owned": 1, "open_24_7": 0, "dispatch_staff": -2, "hiring_page": -2, "many_locations": -2,
}
NEED = {"maintenance_plan": 2, "commercial_work": 1, "older_licence": 1, "financing": -1,
        # size proxies, added 2026-11-30 before the metro list was read (planner, job 1 addendum): a shop too
        # small for a 5% raise to clear $1,000 a month is a poor fit however likely it is to answer [inference]
        "class_a": 1, "two_licences": 1}
# Points are log-odds-like (1 point ~ 0.5 log-odds, stein-estimation-scientist), each signal -2..+2,
# so they add. The caller sees only A/B/C; no percentage until the call log calibrates one.
ANSWER_CUTS, NEED_CUTS = (2, 5), (1, 3)       # C below the first cut, A at or above the second
RANDOM_EVERY = 5                              # every 5th dial is a random pick, so low tiers get learned

# National brands and franchises: an office or a call centre answers (dropped, not scored).
FRANCHISE = re.compile(
    r"\b(one hour|aire serv|service experts|ars\b|rescue rooter|trane|carrier|lennox|goettl|benjamin franklin|"
    r"mister sparky|horizon services|baker brothers|frymire|tdindustries|td industries|comfort systems|"
    r"emcor|johnson controls|siemens|daikin|york international|cool today|abm\b|cbre|jll\b|home depot|lowe'?s|sears)\b",
    re.I)
SUFFIX = re.compile(r"\b(l\.?l\.?c|inc|incorporated|corp|corporation|co|company|ltd|l\.?p|pllc|llp)\b\.?", re.I)
GENERIC = {"and", "the", "of", "services", "service", "texas", "tx", "dfw", "llc", "inc"}
# Trade words do not tell one A/C shop from another, so a name match needs a word outside them.
TRADE = GENERIC | {"air", "ac", "a", "c", "heat", "heating", "cool", "cooling", "conditioning", "hvac", "mechanical",
                   "refrigeration", "comfort", "home", "plumbing", "electric", "systems", "solutions", "pro", "pros",
                   "repair", "contractors", "contractor", "energy", "climate", "temp", "temperature"}

SITE = {
    "family_owned": re.compile(r"family[- ]owned|owner[- ]operated|locally owned and operated|veteran[- ]owned", re.I),
    "open_24_7": re.compile(r"24\s*/\s*7|24 hours a day|24-hour", re.I),
    "dispatch_staff": re.compile(r"dispatch(ers|ed)? (team|center|centre|staff)|our dispatchers|call cent(er|re)|"
                                 r"after[- ]hours team|customer service (team|representatives?)", re.I),
    "hiring_page": re.compile(r"now hiring|join our team|careers\b|we'?re hiring", re.I),
    "many_locations": re.compile(r"\b(our|all|multiple) locations\b|\bbranches\b|offices in", re.I),
    "maintenance_plan": re.compile(r"maintenance (plan|agreement|club|program|membership)|service (agreement|plan|club)|comfort club|membership", re.I),
    "commercial_work": re.compile(r"\bcommercial\b", re.I),
    "financing": re.compile(r"\bfinancing\b|\bfinance (options|your)", re.I),
}

# The version covers every definition that decides a score, not only the weights.
def score_version() -> str:
    """This file's own source (every rule written in code) plus the live signal patterns."""
    src = Path(__file__).read_bytes()
    live = json.dumps({k: v.pattern for k, v in SITE.items()}, sort_keys=True).encode()
    return hashlib.sha256(src + live).hexdigest()[:10]


SCORE_VERSION = score_version()


# ---------------------------------------------------------------- the licence record (pure)

def parse_day(text: str) -> dt.date | None:
    try:
        m, d, y = (int(x) for x in (text or "").split("/"))
        return dt.date(y, m, d)
    except ValueError:
        return None


def trade_name(business: str) -> str:
    """The name the public sees: the part after DBA when there is one."""
    parts = re.split(r"\bd/?b/?a\b", business or "", flags=re.I)
    return parts[-1].strip(" ,.-") or (business or "").strip()


def norm_name(business: str) -> str:
    t = trade_name(business).lower().replace("&", " and ")
    t = SUFFIX.sub(" ", t)
    return " ".join(re.findall(r"[a-z0-9]+", t))


def owner_in_name(business: str, owners: list[str]) -> bool:
    """A licence holder's surname appears as a word in the business name."""
    words = set(re.findall(r"[a-z]+", (business or "").lower()))
    for o in owners:
        last = (o or "").split(",")[0].strip().lower()
        if len(last) >= 3 and last in words:
            return True
    return False


def group_businesses(rows: list[dict], today: dt.date) -> list[dict]:
    """Active licences grouped by trade name within a county: one dict per business.
    Same-named shops in different counties stay apart."""
    out: dict[str, dict] = {}
    for r in rows:
        if r.get("license_type") != "A/C Contractor":
            continue
        exp = parse_day(r.get("license_expiration_date_mmddccyy", ""))
        if not exp or exp < today:
            continue
        name, county = norm_name(r.get("business_name", "")), (r.get("business_county") or "").upper()
        if not name:
            continue
        key = f"{name}|{county}"
        b = out.setdefault(key, {"key": key, "business": trade_name(r["business_name"]), "county": county,
                                 "licences": [], "owners": [], "subtypes": set()})
        b["licences"].append(r.get("license_number", ""))
        b["owners"].append(r.get("owner_name", ""))
        b["subtypes"].add(r.get("license_subtype") or "")
    return list(out.values())


def drop_reason(b: dict) -> str | None:
    if FRANCHISE.search(b["business"]):
        return "national brand or franchise"
    if len(b["licences"]) >= 3:
        return "3 or more licence holders: an office answers"
    kinds = {s for s in b["subtypes"] if s}
    if kinds and kinds <= {"AR", "BR"}:
        return "process-cooling licence only: industrial buyers"
    return None


def licence_rank(businesses: list[dict]) -> dict[str, float]:
    """Share of the given businesses whose oldest licence number is lower (0 = oldest).
    main() passes the whole metro, so the rank means the same under --county."""
    nums = sorted((min(int(n) for n in b["licences"] if n.isdigit()), b["key"])
                  for b in businesses if any(n.isdigit() for n in b["licences"]))
    return {k: i / max(1, len(nums) - 1) for i, (_, k) in enumerate(nums)}


# ---------------------------------------------------------------- the website (pure parts)

def domain_candidates(business: str) -> list[str]:
    words = norm_name(business).split()
    if not words:
        return []
    plain = [w for w in words if w != "and"]
    core = [w for w in plain if w not in GENERIC]
    # "d and e heating and air": the initials join ("de"), the later "and" may stay ("deheatingandair")
    initials = [w for i, w in enumerate(words)
                if not (w == "and" and 0 < i < len(words) - 1 and len(words[i - 1]) == 1 and len(words[i + 1]) == 1)]
    names = ["".join(plain), "".join(initials), "".join(words), "".join(core), "-".join(plain)]
    if len(core) >= 2:
        names.append("".join(core[:2]))
    names += [n + "tx" for n in names[:1]] + [n + "hvac" for n in ("".join(core[:2]),) if core]
    seen, out = set(), []
    for n in names:
        n = n.strip("-")
        if 4 <= len(n) <= 50 and n not in seen:
            seen.add(n)
            out.append(n + ".com")
    return out[:8]


def page_text(raw: str) -> str:
    raw = re.sub(r"(?is)<(script|style|noscript|svg)\b.*?</\1>", " ", raw)
    return " ".join(html.unescape(re.sub(r"(?s)<[^>]+>", " ", raw)).split())


def identity(text: str, b: dict) -> str | None:
    """'licence number' when the page shows one of the business's TDLR numbers; 'name' when it shows
    the whole business name (three or more words, at least one outside the trade's stock words) and
    a DFW place; None otherwise (a parked, unrelated or same-named out-of-state site)."""
    for n in b["licences"]:
        if n and re.search(r"(TACLA|licen[cs]e|lic\.?|#)\D{0,25}0*" + re.escape(n) + r"(?!\d)", text, re.I):
            return "licence number"
    stop = {"and", "the", "of"}
    name = [w for w in norm_name(b["business"]).split() if w not in stop]
    distinctive = [w for w in name if w not in TRADE and len(w) > 2]
    page = [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in stop]
    # a place counts only next to "TX"/"Texas" (Arlington, VA and Decatur, GA are not DFW), or as DFW/North Texas
    place = re.search(r"\b(dfw|dallas[- ]fort worth|north texas)\b", text, re.I) or any(
        re.search(r"\b(tx|texas)\b", text[m.end(): m.end() + 12], re.I) for m in DFW_PLACES.finditer(text))
    if len(name) >= 3 and distinctive and place and f" {' '.join(name)} " in f" {' '.join(page)} ":
        return "name"
    return None


PHONE = re.compile(r"(?<!\d)(?:\+?1[\s.-]?)?(?:\(([2-9]\d{2})\)\s?([2-9]\d{2})[\s.-]?(\d{4})"
                   r"|([2-9]\d{2})[\s.-]([2-9]\d{2})[\s.-](\d{4}))(?!\d)")


def phones(raw: str) -> list[str]:
    """Numbers the page publishes, tel: links first, as 10 digits. A bare run of 10 digits is not a
    published number (it is too often an ID), so text needs brackets or separators."""
    found = []
    for m in re.finditer(r'href=["\']tel:([^"\']+)', raw, re.I):
        d = re.sub(r"\D", "", re.split(r"[;,]|ext|x", m.group(1), flags=re.I)[0])[-10:]
        if len(d) == 10:
            found.append(d)
    for m in PHONE.finditer(page_text(raw)):
        found.append("".join(g for g in m.groups() if g))
    seen, out = set(), []
    for d in found:
        if d[0] in "01" or d[3:6] == "555" or len(set(d)) <= 2 or d in seen:
            continue
        seen.add(d)
        out.append(d)
    return out


def best_phone(nums: list[str]) -> tuple[str, str]:
    for d in nums:
        if d[:3] in DFW_AREA:
            return d, "local"
    for d in nums:
        if d[:3] not in TOLL_FREE:
            return d, "other area code"
    return (nums[0], "toll-free") if nums else ("", "")


def pick_phone(pages: list[tuple[str, str]]) -> tuple[str, str, str]:
    """The best number across every page read (a local number on the contact page beats a toll-free
    one on the home page), with the URL of the page it was read from."""
    where, nums = {}, []
    for url, raw in pages:
        for d in phones(raw):
            if d not in where:
                where[d] = url
                nums.append(d)
    d, kind = best_phone(nums)
    return d, kind, where.get(d, "")


def site_signals(text: str) -> dict[str, str]:
    """Each signal found on the site, with the words that matched (so a person can check it)."""
    out = {}
    for k, rx in SITE.items():
        m = rx.search(text)
        if m:
            out[k] = text[max(0, m.start() - 40): m.end() + 40].strip()
    return out


def robots_allows(robots_txt: str, path: str) -> bool:
    """RFC 9309: the group for our token, else '*'; the longest matching rule wins; Allow wins a tie.
    Handles * and $."""
    groups: dict[str, list] = {}   # every group naming the same agent is combined (RFC 9309 2.2.1)
    agents, in_rules = [], False
    for line in robots_txt.splitlines():
        line = line.split("#", 1)[0].strip()
        if ":" not in line:
            continue
        k, v = (x.strip() for x in line.split(":", 1))
        k = k.lower()
        if k == "user-agent":
            if in_rules:
                agents, in_rules = [], False
            agents.append(v.lower())
            groups.setdefault(v.lower(), [])
        elif k in ("allow", "disallow") and agents:
            in_rules = True
            for a in agents:
                groups[a].append((k, v))
    chosen = groups.get(UA_TOKEN)
    if chosen is None:
        chosen = groups.get("*", [])
    best = (-1, True)
    for kind, pat in chosen:
        if not pat:
            continue
        rx = "^" + re.escape(pat).replace(r"\*", ".*").replace(r"\$", "$")
        if re.match(rx, path):
            cand = (len(pat), kind == "allow")
            if cand[0] > best[0] or (cand[0] == best[0] and cand[1]):
                best = cand
    return best[1]


# ---------------------------------------------------------------- the scores (pure)

ANSWER_WHY = {
    "family_owned": "site says family or owner run [measured]",
    "open_24_7": "site says 24/7: recorded, not scored, since one-man shops say it too [measured]",
    "dispatch_staff": "site names a dispatch or call-centre team: staff answer [inference]",
    "hiring_page": "site is hiring: has staff [inference]",
    "many_locations": "site mentions several locations [measured]",
}
NEED_WHY = {
    "maintenance_plan": "sells a maintenance plan: a customer list that can lapse [inference]",
    "commercial_work": "does commercial work: billed on terms, so money is owed [inference]",
    "financing": "offers financing: a lender pays part of the job [inference]",
}


def score(b: dict, rank: float | None, site: dict | None) -> dict:
    """Two scores, each with its reasons. site is None when no website was confirmed."""
    a, n, why_a, why_n = 0, 0, [], []
    if len(b["licences"]) == 1:
        a += ANSWER["one_licence"]; why_a.append("one A/C licence under this name [measured]")
    if owner_in_name(b["business"], b["owners"]):
        a += ANSWER["owner_in_name"]; why_a.append("licence holder's name is in the business name [measured]")
    if any(s.startswith("B") for s in b["subtypes"]) and not any(s.startswith("A") for s in b["subtypes"]):
        a += ANSWER["class_b"]; why_a.append("class B licence, capped at 25 tons: smaller jobs [measured; size is inference]")
    if any(s.startswith("A") for s in b["subtypes"]):
        n += NEED["class_a"]
        why_n.append("class A licence, no tonnage cap: bigger jobs, more likely to clear the fee [measured; size is inference]")
    if len(b["licences"]) == 2:
        n += NEED["two_licences"]
        why_n.append("two licence holders under this name: more than one licensed person, more likely to clear the fee [measured; size is inference]")
    if rank is not None and rank <= 0.5:
        n += NEED["older_licence"]
        why_n.append(f"licence older than {min(99, round((1 - rank) * 100))}% of the metro's other A/C contractors "
                     "[measured by licence number; more past customers is inference]")
    if site:
        kind = site.get("phone_type")
        if kind == "local":
            a += ANSWER["local_number"]; why_a.append("publishes a local number [measured]")
        elif kind == "toll-free":
            a += ANSWER["toll_free"]; why_a.append("publishes a toll-free number: likely an answering service [inference]")
        for k, why in ANSWER_WHY.items():
            if k in site["signals"]:
                a += ANSWER[k]; why_a.append(why)
        for k, why in NEED_WHY.items():
            if k in site["signals"]:
                n += NEED[k]; why_n.append(why)
    return {"answer": a, "need": n, "why_answer": why_a, "why_need": why_n}


def tier(points: int, cuts: tuple[int, int]) -> str:
    return "A" if points >= cuts[1] else "B" if points >= cuts[0] else "C"


def dial_order(ranked: list[dict], seed: str) -> list[dict]:
    """Ranked order, except every RANDOM_EVERY-th dial is drawn at random from the rows not yet placed.
    Without random picks the low tiers are never dialled and their weights can never be learned."""
    rng, pool, out = random.Random(seed), list(ranked), []
    while pool:
        if len(out) % RANDOM_EVERY == RANDOM_EVERY - 1:
            r = pool.pop(rng.randrange(len(pool)))
            r["picked_by"] = "random"
        else:
            r = pool.pop(0)
            r["picked_by"] = "rank"
        out.append(r)
    return out


def two_second_line(row: dict) -> str:
    tags = (("holder's name", "owner's own name"), ("one A/C licence", "one licence"), ("toll-free", "toll-free only"),
            ("dispatch", "has dispatch"), ("hiring", "hiring"), ("several locations", "several locations"),
            ("maintenance plan", "sells plans"), ("commercial", "commercial"), ("older than", "long-licensed"),
            ("financing", "offers financing"), ("class A licence", "class A"), ("two licence holders", "two licensed"))
    text = " ".join(row["why_answer"] + row["why_need"])
    return ", ".join(t for k, t in tags if k in text) or "no strong signal"


# ---------------------------------------------------------------- the network (thin, rate-limited)

class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


_OPENER = urllib.request.build_opener(_NoRedirect)
_LOCK = threading.Lock()
_LAST: dict[str, float] = {}


def _wait_turn(host: str, gap: float = 1.0) -> None:
    """At most one request a second to any one host, across every thread."""
    while True:
        with _LOCK:
            now = time.monotonic()
            if now - _LAST.get(host, 0.0) >= gap:
                _LAST[host] = now
                return
            pause = gap - (now - _LAST[host])
        time.sleep(pause)


def _get(url: str, budget: list[int], html_only: bool = True, allowed=None) -> tuple[int, str, str]:
    """(status, final url, body). Each hop, redirects included, spends one request of the budget, and
    with `allowed` given each hop must pass its own host's robots.txt first."""
    for _ in range(3):
        if budget[0] <= 0 or (allowed and not allowed(url)):
            return 0, url, ""
        budget[0] -= 1
        _wait_turn(urllib.parse.urlsplit(url).netloc.lower())
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,text/plain"})
            with _OPENER.open(req, timeout=12) as r:
                if html_only and "html" not in (r.headers.get("Content-Type") or ""):
                    return r.status, r.geturl(), ""
                return r.status, r.geturl(), r.read(1_500_000).decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            loc = e.headers.get("Location") if e.code in (301, 302, 303, 307, 308) else None
            if not loc:
                return e.code, url, ""
            url = urllib.parse.urljoin(url, loc)
        except Exception:
            return 0, url, ""
    return 0, url, ""


def find_site(b: dict, max_requests: int = 5) -> dict | None:
    """robots.txt, the home page and one contact page, within max_requests (redirects count).
    None unless the site is confirmed as this business."""
    for dom in domain_candidates(b["business"]):
        try:
            socket.getaddrinfo(dom, 443)
        except OSError:
            continue
        budget, robots = [max_requests], {}

        def allowed(url: str) -> bool:
            """Every host a request touches, redirect targets included, is checked against its own
            robots.txt. RFC 9309: refused, erroring or unreachable robots.txt means stay out."""
            p = urllib.parse.urlsplit(url)
            host = p.netloc.lower()
            if host not in robots:
                code, _, body = _get(f"{p.scheme}://{host}/robots.txt", budget, html_only=False)
                robots[host] = None if (code in (401, 403) or code >= 500 or code == 0) else (body if code == 200 else "")
            return robots[host] is not None and robots_allows(robots[host], (p.path or "/") + (f"?{p.query}" if p.query else ""))

        code, home_url, home = _get(f"https://{dom}/", budget, allowed=allowed)
        if not home:
            continue
        pages = [(home_url, home)]
        m = re.search(r'href=["\']([^"\']*contact[^"\']*)["\']', home, re.I)
        if m:
            url = urllib.parse.urljoin(home_url, m.group(1))
            if urllib.parse.urlsplit(url).netloc == urllib.parse.urlsplit(home_url).netloc:
                _, curl, body = _get(url, budget, allowed=allowed)
                if body:
                    pages.append((curl, body))
        text = " ".join(page_text(p[1]) for p in pages)
        who = identity(text, b)
        if not who:
            continue
        d, kind, src = pick_phone(pages)
        return {"website": home_url, "identity": who, "phone": d, "phone_type": kind,
                "phone_source_url": src, "signals": site_signals(text)}
    return None


# ---------------------------------------------------------------- the run

FIELDS = ["rank", "phone", "business", "licence_holder", "why_this_one", "answer_tier", "need_tier", "county",
          "picked_by", "phone_type", "answer_points", "need_points", "licence_numbers", "licence_classes",
          "phone_source_url", "website", "site_confirmed_by", "why_answer", "why_need", "score_version"]


def _count(counts: dict, k: str) -> None:
    counts[k] = counts.get(k, 0) + 1


def build(businesses: list[dict], sites: dict[str, dict | None], seed: str = "",
          rank: dict[str, float] | None = None) -> tuple[list[dict], dict]:
    counts = {"businesses": len(businesses)}
    rank = licence_rank(businesses) if rank is None else rank
    rows, seen_phones = [], set()
    for b in businesses:
        why = drop_reason(b)
        if why:
            _count(counts, "dropped: " + why)
            continue
        site = sites.get(b["key"])
        if not site or not site.get("phone"):
            _count(counts, "left off: no confirmed site with a published phone")
            continue
        if site["identity"] != "licence number" and site["phone"][:3] not in CORE_DFW_AREA:
            _count(counts, "left off: site matched by name only, number outside DFW")
            continue
        if site["phone"] in seen_phones:  # one shop filed under two counties is one dial
            _count(counts, "left off: same number as a row above")
            continue
        seen_phones.add(site["phone"])
        s = score(b, rank.get(b["key"]), site)
        rows.append({"answer_points": s["answer"], "need_points": s["need"],
                     "answer_tier": tier(s["answer"], ANSWER_CUTS), "need_tier": tier(s["need"], NEED_CUTS),
                     "why_answer": s["why_answer"], "why_need": s["why_need"], "business": b["business"],
                     "licence_holder": " / ".join(sorted(set(b["owners"]))), "county": b["county"],
                     "licence_numbers": " ".join(b["licences"]), "licence_classes": " ".join(sorted(b["subtypes"])),
                     "phone": site["phone"], "phone_type": site["phone_type"], "phone_source_url": site["phone_source_url"],
                     "website": site["website"], "site_confirmed_by": site["identity"]})
    rows.sort(key=lambda r: (r["answer_tier"], r["need_tier"], -r["answer_points"], -r["need_points"], r["business"]))
    rows = dial_order(rows, seed)
    for i, r in enumerate(rows, 1):
        r["rank"] = i
        r["score_version"] = SCORE_VERSION
        r["why_this_one"] = two_second_line(r)
        r["why_answer"] = "; ".join(r["why_answer"])
        r["why_need"] = "; ".join(r["why_need"])
    counts["dialable rows"] = len(rows)
    return rows, counts


def fetch_licences(counties: tuple[str, ...], cache: Path) -> list[dict]:
    if cache.exists():
        return json.loads(cache.read_text(encoding="utf-8"))
    where = "business_county in(" + ",".join(f"'{c}'" for c in counties) + ")"
    q = urllib.parse.urlencode({"license_type": "A/C Contractor", "$where": where, "$limit": 50000})
    with urllib.request.urlopen(urllib.request.Request(f"{DATASET}?{q}", headers={"User-Agent": UA}), timeout=120) as r:
        rows = json.load(r)
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(rows), encoding="utf-8")
    return rows


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--county", action="append", help="limit to these counties (repeatable); default: the 11-county metro")
    ap.add_argument("--top", type=int, default=0, help="write only the first N rows")
    ap.add_argument("--workers", type=int, default=12)
    ap.add_argument("--date", default=dt.date.today().isoformat())
    args = ap.parse_args(argv)
    today = dt.date.fromisoformat(args.date)
    counties = tuple(c.upper() for c in (args.county or METRO))
    metro = group_businesses(fetch_licences(METRO, LEADS / "raw" / f"tdlr-ac-dfw-{today}.json"), today)
    rank = licence_rank(metro)
    businesses = [b for b in metro if b["county"] in counties]
    print(f"{len(businesses)} active businesses in {', '.join(counties)}", file=sys.stderr)
    cache_f = LEADS / "raw" / "sites.json"
    cache = json.loads(cache_f.read_text(encoding="utf-8")) if cache_f.exists() else {}
    todo = [b for b in businesses if b["key"] not in cache and not drop_reason(b)]
    with cf.ThreadPoolExecutor(args.workers) as pool:
        for i, (b, site) in enumerate(zip(todo, pool.map(find_site, todo)), 1):
            cache[b["key"]] = site
            if i % 50 == 0:
                cache_f.write_text(json.dumps(cache), encoding="utf-8")
                print(f"  sites checked {i}/{len(todo)}", file=sys.stderr)
    cache_f.write_text(json.dumps(cache), encoding="utf-8")
    out, counts = build(businesses, cache, seed=str(today), rank=rank)
    if args.top:
        out = out[: args.top]
    dest = LEADS / f"dfw-ac-{today}.csv"
    with dest.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(out)
    for k, v in counts.items():
        print(f"{k}: {v}", file=sys.stderr)
    print(f"wrote {len(out)} rows to {dest} (score version {SCORE_VERSION})", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
