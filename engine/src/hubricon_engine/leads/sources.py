"""Where the businesses come from (SPEC 13.1: "Stack free sources so no single one can choke supply").

Each source returns businesses in one shape, {source, source_key, name, owner, phone, website, city,
state, naics, employees}, any of them None, and a cursor to resume from the next night:

- texas_permits: the Texas Comptroller's "Sales Tax Permit Holders" open data (data.texas.gov,
  dataset jrea-zgmq): every outlet with its NAICS code, so the 423 and 424 wholesalers, and the makers
  (31 to 33), can be asked for by county. Free, official, no key. It carries no phone or website: website.py finds those.
- places: the Google Places API (New) text search, when GOOGLE_PLACES_API_KEY is set, held to
  PLACES_DAILY_CALLS requests a night so it stays inside Google's free monthly allowance.
- directory: a trade association, chamber of commerce or state filing list saved as a CSV in
  LEADS_DIRECTORY_DIR, read by its headers.

Official APIs and public directories within their terms; no Google Maps pages are scraped.
"""

from __future__ import annotations

import csv
import io
import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path

PERMITS_URL = "https://data.texas.gov/resource/jrea-zgmq.json"
PLACES_URL = "https://places.googleapis.com/v1/places:searchText"
PLACES_FIELDS = ("places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,"
                 "places.websiteUri,places.businessStatus,nextPageToken")
PLACES_TERMS = ("wholesale food distributor", "foodservice distributor", "produce wholesaler", "meat wholesaler",
                "seafood wholesaler", "restaurant supply wholesale", "janitorial supply distributor",
                "paper and packaging distributor", "beverage distributor", "bakery wholesale",
                "wholesale distributor")
UA = "Hubricon-leads/1.0 (+https://www.hubricon.com)"

# the Mexican forms too ("S. de R.L. de C.V.", "S.A. de C.V."): El Paso and the Valley hold their outlets
SUFFIX = re.compile(r"[,\s]+(?:l\.?l\.?c\.?|inc\.?|incorporated|corp\.?|corporation|co\.?|company|ltd\.?|l\.?p\.?|lp|llp|pllc|p\.?c\.?|plc|"
                    r"s\.?\s?a\.?\s?de\s?c\.?\s?v|s\.?\s?de\s?r\.?\s?l\.?(?:\s?de\s?c\.?\s?v)?)\.?$", re.I)
SMALL = {"and", "of", "the", "de", "la", "los", "las", "del", "y", "for", "a", "an", "in", "on", "by"}
# read aloud, an acronym is said letter by letter: "Rexel USA", "DFW HVAC Supply", never "Rexel Usa"
ACRONYMS = {"usa", "us", "tx", "llc", "ii", "iii", "iv", "hvac", "ac", "dfw", "ups", "rv", "bbq", "cnc", "pvc", "lng", "led", "tv"}
# short words without a vowel that are abbreviations, not acronyms: "Ft Worth", "St. Louis", "Mfg"
NOT_ACRONYM = {"st", "mr", "mrs", "ms", "dr", "mt", "ft", "jr", "sr", "rd", "ln", "mfg", "hwy", "pkwy", "blvd", "ctr", "whse",
               "whsl", "whls", "svc", "svcs", "sq", "wm", "bldg", "mgmt", "mktg", "pkg", "pkgs", "dstr", "distr", "bros", "std"}
# an outlet's store number ("QUIKTRIP #851", "SCRUBS & BEYOND # 22") is the state's bookkeeping, not the business's name
STORE_NO = re.compile(r"\s*#\s*\d+$")


def _cased(part: str) -> str:
    """One word (or one side of a hyphen) of an all-capitals name, as it is written and said."""
    core = re.sub(r"[^a-z]", "", part)
    if core in ACRONYMS or re.fullmatch(r"\([a-z]{2,3}\)[,.]?", part) or (
            re.fullmatch(r"\(?[a-z]{2,4}[),.]?", part) and not re.search(r"[aeiouy]", core) and core not in NOT_ACRONYM):
        return part.upper()
    if re.fullmatch(r"[a-z]{1,2}(?:&[a-z]{1,2})+[,.]?", part):   # "A&M", "H&R", said letter by letter
        return part.upper()
    out = re.sub(r"^([^a-z0-9]*)([a-z])", lambda m: m.group(1) + m.group(2).upper(), part)
    # "O'Brien", "D'Angelo" and "McAllen", as their owners write them; "Joe's" and "Int'l" stay as they are
    out = re.sub(r"^([^a-z0-9]*[OD]')([a-z])", lambda m: m.group(1) + m.group(2).upper(), out)
    return re.sub(r"^([^a-z0-9]*Mc)([a-z])(?=[a-z]{2})", lambda m: m.group(1) + m.group(2).upper(), out)


def clean_name(raw: str | None) -> str:
    """'B. C. WILLIAMS BAKERY SERVICE, INC.' -> 'B. C. Williams Bakery Service'; a DBA wins over the legal name.
    A suffix that is part of the name stays: 'BARSE & CO., INC.' -> 'Barse & Co', never 'Barse &'. A store number
    goes and an acronym stays one: 'REXEL USA, INC. #2550' -> 'Rexel USA'."""
    s = re.sub(r"\s+", " ", str(raw or "")).strip()
    m = re.search(r"\b(?:d/?b/?a|doing business as)\b[:\s]+(.+)$", s, re.I)
    if m:
        s = m.group(1)
    s = STORE_NO.sub("", s).strip() if re.search(r"[A-Za-z]", STORE_NO.sub("", s)) else s
    for _ in range(3):
        cut = SUFFIX.sub("", s).strip(" ,.")
        if re.search(r"(?:&|\band)$", cut, re.I):
            break
        s = cut
    s = s.strip(" ,.")
    if s.isupper() or s.islower():
        words = []
        for i, w in enumerate(s.lower().split(" ")):
            if i and w in SMALL:
                words.append(w)
            elif re.fullmatch(r"(?:[a-z]\.)+", w):
                words.append(w.upper())
            else:
                words.append("-".join(_cased(p) for p in w.split("-")))
        s = " ".join(words)
    return s


def person_of(taxpayer: str | None, org_type: str | None) -> str | None:
    """A sole owner's name from the permit ('JONATHAN PECK', listed first name first), else None."""
    if (org_type or "").upper() not in ("IS", "PI"):
        return None
    first = re.split(r"\s+(?:and|&)\s+", str(taxpayer or ""), flags=re.I)[0].strip()
    words = first.split()
    if not 2 <= len(words) <= 4 or SUFFIX.search(first) or any(len(w) == 1 and not w.isalpha() for w in words):
        return None
    return clean_name(first)


def _get_json(url: str, params: dict) -> list | dict:
    req = urllib.request.Request(f"{url}?{urllib.parse.urlencode(params)}", headers={"user-agent": UA, "accept": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:   # noqa: S310 - fixed https host
        return json.loads(r.read().decode("utf-8"))


def _post_json(url: str, body: dict, headers: dict) -> dict:
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST",
                                 headers={"user-agent": UA, "content-type": "application/json", **headers})
    with urllib.request.urlopen(req, timeout=60) as r:   # noqa: S310 - fixed https host
        return json.loads(r.read().decode("utf-8"))


# the permit list's industry codes: merchant wholesalers, and makers (manufacturing)
WHOLESALE = ((423000, 424999),)
MAKERS = ((311000, 339999),)


def _permits_in(metro: dict, ranges=WHOLESALE) -> str:
    counties = ",".join(f"'{c}'" for c in metro["counties"])
    codes = " OR ".join(f"outlet_naics_code between {lo} and {hi}" for lo, hi in ranges)
    return f"{codes if len(ranges) == 1 else f'({codes})'} AND outlet_county_code in({counties})"


def texas_chains(metro: dict, min_outlets: int = 4, get_json=_get_json) -> dict[str, int]:
    """The taxpayers holding `min_outlets` or more of the metro's wholesale and maker outlets, with how many:
    one aggregate query, so a chain is known before any of its outlets is read."""
    rows = get_json(PERMITS_URL, {
        "$select": "taxpayer_number, count(*) as n", "$where": _permits_in(metro, WHOLESALE + MAKERS), "$group": "taxpayer_number",
        "$having": f"count(*) >= {int(min_outlets)}", "$limit": "50000",
    })
    return {str(r["taxpayer_number"]): int(r["n"]) for r in rows}


def texas_permits(metro: dict, cursor: int = 0, limit: int = 1000, get_json=_get_json,
                  chains: dict[str, int] | None = None, ranges=WHOLESALE) -> tuple[list[dict], int, bool]:
    """One page of the metro's outlets in `ranges` (the 423 and 424 wholesalers, or MAKERS), in a fixed order;
    (businesses, next cursor, exhausted). `chains` (texas_chains) marks each outlet of a chain with its
    taxpayer's outlet count."""
    rows = get_json(PERMITS_URL, {
        "$where": _permits_in(metro, ranges),
        "$order": "taxpayer_number, outlet_number", "$offset": str(cursor), "$limit": str(limit),
    })
    out = []
    for r in rows:
        out.append({
            "source": "tx_permits", "source_key": f"tx:{r.get('taxpayer_number')}:{r.get('outlet_number')}",
            "name": clean_name(r.get("outlet_name") or r.get("taxpayer_name")),
            "legal_name": clean_name(r.get("taxpayer_name")),
            "owner": person_of(r.get("taxpayer_name"), r.get("taxpayer_organization_type")),
            "phone": None, "website": None,
            "city": clean_name(r.get("outlet_city")), "state": r.get("outlet_state") or metro["state"],
            "naics": str(r.get("outlet_naics_code") or "") or None, "employees": None,
            "chain": (chains or {}).get(str(r.get("taxpayer_number"))), "taxpayer_state": r.get("taxpayer_state"),
        })
    return out, cursor + len(rows), len(rows) < limit


def places(metro: dict, key: str, state: dict | None = None, calls: int = 30, post_json=_post_json) -> tuple[list[dict], dict, bool]:
    """Up to `calls` text searches across PLACES_TERMS; state carries which term and page come next."""
    st = dict(state or {"term": 0, "page": None})
    out, used = [], 0
    while used < calls and st["term"] < len(PLACES_TERMS):
        body = {"textQuery": f"{PLACES_TERMS[st['term']]} in {metro['places_area']}", "pageSize": 20}
        if st.get("page"):
            body["pageToken"] = st["page"]
        got = post_json(PLACES_URL, body, {"X-Goog-Api-Key": key, "X-Goog-FieldMask": PLACES_FIELDS})
        used += 1
        for p in got.get("places", []):
            if p.get("businessStatus") not in (None, "OPERATIONAL"):
                continue
            addr = p.get("formattedAddress") or ""
            parts = [x.strip() for x in addr.split(",")]
            out.append({
                "source": "places", "source_key": f"places:{p.get('id')}",
                "name": clean_name((p.get("displayName") or {}).get("text")), "legal_name": None, "owner": None,
                "phone": p.get("nationalPhoneNumber"), "website": p.get("websiteUri"),
                "city": parts[-3] if len(parts) >= 3 else None, "state": metro["state"], "naics": None, "employees": None,
            })
        st["page"] = got.get("nextPageToken")
        if not st["page"]:
            st["term"] += 1
    return out, st, st["term"] >= len(PLACES_TERMS)


HEAD = {
    "name": ("company", "company name", "business", "business name", "name", "member", "organization", "dba"),
    "phone": ("phone", "telephone", "phone number", "main phone", "direct", "mobile", "cell"),
    "website": ("website", "web", "url", "site", "web site"),
    "city": ("city", "town"),
    "owner": ("owner", "contact", "contact name", "president", "principal", "primary contact"),
    "employees": ("employees", "employee count", "staff", "size"),
}


def directory(path: Path, metro: dict) -> list[dict]:
    """A saved directory CSV, its columns found by their headers."""
    text = Path(path).read_text(encoding="utf-8-sig", errors="replace")
    rows = list(csv.reader(io.StringIO(text)))
    if not rows:
        return []
    head = [h.strip().lower() for h in rows[0]]
    col = {k: next((i for i, h in enumerate(head) if h in names), None) for k, names in HEAD.items()}
    if col["name"] is None:
        return []
    out = []
    for n, r in enumerate(rows[1:], start=2):
        cell = lambda k: (r[col[k]].strip() if col[k] is not None and col[k] < len(r) and r[col[k]].strip() else None)  # noqa: E731
        if not cell("name"):
            continue
        emp = cell("employees")
        out.append({
            "source": f"dir:{Path(path).stem}", "source_key": f"dir:{Path(path).stem}:{n}",
            "name": clean_name(cell("name")), "legal_name": None, "owner": cell("owner"),
            "phone": cell("phone"), "website": cell("website"), "city": cell("city"), "state": metro["state"],
            "naics": None, "employees": int(re.sub(r"\D", "", emp)) if emp and re.search(r"\d", emp) else None,
        })
    return out


def directories(metro: dict, folder: str | None = None) -> list[dict]:
    folder = folder or os.environ.get("LEADS_DIRECTORY_DIR")
    if not folder or not Path(folder).is_dir():
        return []
    out = []
    for p in sorted(Path(folder).glob("*.csv")):
        out.extend(directory(p, metro))
    return out
