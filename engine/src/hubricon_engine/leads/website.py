"""A business's own website: finding it, and reading what it publishes (SPEC 13.1).

    find_site(get, business, resolves)  -> the home page URL, or None
    read_site(get, url, rank)           -> {url, domain, text, phone, phone_kind, owner, employees, app}

A source that gives no website (the state's permit list gives none) is matched to one by the names a
business's domain is usually made of, and a guess counts only when the page names the business and
its city or state. Only what the site itself publishes is kept: the phone it lists (the best by `rank`,
so the metro's own area codes before a toll-free line, then a line marked cell, mobile or direct before
a main one), the owner it names when the name is a person's (leads/names.py) and stands beside an owner's
title, after "owned by" or "Meet", or as a founder since 1990, and the size it states.

`get(url)` returns the page's text or None, as harvest.fetch.Fetcher.get does; `resolves(host)`
says whether a domain exists, so guesses that do not resolve cost no request.
"""

from __future__ import annotations

import html as htmlmod
import re
import socket
import time
import urllib.parse

from .criteria import APPS
from .metros import TOLL_FREE
from .names import is_given_name

STOP = {"the", "and", "of", "inc", "llc", "co", "company", "corp", "ltd", "a", "an", "de", "del", "la", "los", "las", "y", "&"}
GENERIC = {"supply", "supplies", "distribution", "distributing", "distributors", "distributor", "wholesale", "foods",
           "food", "company", "trading", "products", "services", "service", "group", "enterprises", "international",
           "texas", "tx", "usa", "america", "american", "global", "sales"}
TRUNCATED_AT = 33
FILLER = {"group", "enterprises", "international", "usa", "holdings"}
PAGE_LINK = re.compile(r"about|contact|team|leadership|history|our-story|who-we-are|people|staff", re.I)
PAGES = 5   # the home page and up to four of its own about, contact, team or history pages
PHONE = re.compile(r"(?<!\d)(?:\+?1[\s.\-]?)?\(?([2-9]\d{2})\)?[\s.\-]?([2-9]\d{2})[\s.\-]?(\d{4})(?!\d)")
DIRECT = re.compile(r"\b(?:cell|mobile|direct(?: line)?|owner)\b[^0-9\n]{0,24}$", re.I)
# a surname that is a word off the page, not a person's: "Convenience Store, Owner"
NOT_SURNAME = {"store", "stores", "supply", "supplies", "company", "services", "service", "group", "sales", "office",
               "team", "inc", "llc", "street", "road", "drive", "avenue", "boulevard", "parkway", "texas", "dallas",
               "houston", "austin", "worth", "county", "center", "products", "industries", "distribution", "solutions",
               "jr", "sr", "ii", "iii", "construction", "equipment", "manufacturing", "electric", "electrical",
               "plumbing", "foods", "trading", "industrial", "systems", "technologies", "enterprises", "materials",
               "metals", "chemical", "chemicals", "medical", "oil", "motors", "tools", "parts", "fasteners",
               "packaging", "lumber", "logistics", "imports", "brands", "farms", "produce", "wholesale",
               "distributors", "partners", "associates", "holdings", "international", "usa"}
# a person's name as a page prints it: "Mike Garza", "Rosa M. Nguyen", "Henry Van Beber"
NAME = r"([A-Z][a-z]+(?: [A-Z]\.)? (?:(?:Van|Von|De|Del|Da|Di|La|Le) )?[A-Z][a-zA-Z'\-]+)"
# the titles that mean the person who decides; a general or business manager is not one
TITLE = r"(?:Owner/Operator|Co-Owner|Owner|Co-Founder|Founder|President|CEO|Proprietor|Managing Partner)"
# "Todd Nickerson President of OralID" heads a line of business, not the business
OWNER_AFTER = re.compile(r"\b" + NAME + r"(?:,?\s+|\s*[\-–—|:]\s*)(?:the\s+)?" + TITLE + r"\b(?!\s+of\b)")
OWNER_BEFORE = re.compile(r"(?<!Vice )(?<!Vice-)(?<!Former )(?<!Past )\b" + TITLE + r"(?:\s*[:,\-–—|]\s*|\s+)" + NAME + r"\b")
OWNED_BY = re.compile(r"\b(?:[Oo]wned and operated|[Oo]wned|[Oo]perated) by " + NAME + r"\b")
# "Arami Gates Founder & CEO Anna Hernandez General Manager": a title a name already stands before is that
# person's, not the next one's; "Meet The Team CEO Russell Willingham" has a heading there, not a name
TITLE_CHAIN = re.compile(r"(?:" + TITLE + r"\s*(?:&|and|/|,)\s*)*$")
NAME_BEFORE = re.compile(r"\b([A-Z][a-z]+) ([A-Z][a-zA-Z'\-]+),?\s*$")
HEADING = {"Team", "Leadership", "Management", "Staff", "People", "Us", "Officers", "Executives", "Principals",
           "Directors", "Board", "Ownership", "Founders", "Owners"}
# "Meet Steve Enright, the visionary leader behind ..." and never "Meet Leroy, our rescue pup"
MEET = re.compile(r"\bMeet " + NAME + r",\s+(?:[a-z]+\s+){0,3}(?:[Oo]wner|[Ff]ounder|[Pp]resident|CEO|[Ll]eader|[Pp]roprietor)\b")
FOUNDED_BY = re.compile(r"\b(?:[Ff]ounded|[Ss]tarted|[Ee]stablished)(?: in \d{4})? by " + NAME + r"\b")
# a founder is the owner to ask for only when the founding is recent enough that they still run it, and a
# "Sr." or a "II" says the business has passed down: "founded in 1968 by William Williamson" is history
FOUNDER_SINCE = 1990
YEAR = re.compile(r"\b(1[89]\d{2}|20\d{2})\b")
PASSED_DOWN = re.compile(r"\s*,?\s*(?:Sr|II|III|IV)\b")
# "Founded by Miguel Francisco Badamasi in 2021": a middle name is a given name, and the surname follows it
SURNAME_AFTER_MIDDLE = re.compile(r" (?!(?:Sr|Jr|II|III|IV)\b)([A-Z][a-zA-Z'\-]+)(?=\s*[,.;]|\s+[a-z]|\s+(?:Sr|Jr|II|III|IV)\b)")
NOT_FIRST = {"Our", "The", "Meet", "About", "Contact", "Call", "Email", "Your", "Texas", "Dallas", "Houston", "Austin", "San", "Fort"}
EMPLOYEES = re.compile(r"\b(\d{1,4})\+?\s+(?:full[- ]time\s+)?(?:employees|team members|staff members|people on our team)\b|\bteam of (\d{1,4})\b", re.I)


def resolves(host: str) -> bool:
    try:
        socket.getaddrinfo(host, 443)
        return True
    except OSError:
        return False


# hosts that are up whenever the internet is: the state's open-data server the list comes from, and a
# public resolver reached by its address, so the check needs no name lookup of its own
SENTINELS = (("data.texas.gov", 443), ("1.1.1.1", 443))


_last_up = [float("-inf")]
UP_FOR_S = 3.0   # a yes holds this long, so a night asks at most every few seconds; a no is never kept


def online(timeout: float = 4.0, clock=time.monotonic) -> bool:
    """Whether this machine reaches the internet at all. With the network down every domain fails to
    resolve, which looks exactly like a business with no website (Windows gives both the same error)."""
    if clock() - _last_up[0] < UP_FOR_S:
        return True
    for host, port in SENTINELS:
        try:
            socket.create_connection((host, port), timeout=timeout).close()
            _last_up[0] = clock()
            return True
        except OSError:
            continue
    return False


def tokens(name: str) -> list[str]:
    return [w for w in re.sub(r"[^a-z0-9 ]+", " ", (name or "").lower().replace("&", " and ")).split() if w not in STOP]


def guesses(name: str) -> list[str]:
    """The domains a business called this most likely owns, best first."""
    t = tokens(name)
    if not t:
        return []
    slugs = ["".join(t), "-".join(t)]
    if len(t) > 2:
        slugs += ["".join(t[:2]), "".join(t[:3])]
    if len(t) > 1 and t[-1] in GENERIC:
        slugs.append("".join(t[:-1]))
    out = []
    for s in slugs:
        for tld in (".com", ".net"):
            d = s + tld
            if 4 <= len(s) <= 40 and d not in out:
                out.append(d)
    return out[:8]


def page_text(page: str) -> str:
    s = re.sub(r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", page or "")
    s = re.sub(r"(?s)<[^>]+>", " ", s)
    return re.sub(r"\s+", " ", htmlmod.unescape(s)).strip()


def links(page: str, base: str) -> list[tuple[str, str]]:
    out = []
    for m in re.finditer(r"""(?is)<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>(.*?)</a>""", page or ""):
        out.append((urllib.parse.urljoin(base, htmlmod.unescape(m.group(1).strip())), page_text(m.group(2))))
    return out


def names_business(text: str, business: dict) -> bool:
    """The page names this business, and its city or its state."""
    low = re.sub(r"[^a-z0-9 ]+", " ", (text or "").lower().replace("&", " and "))
    # every word of the name but legal filler: "Blackland Bakery Supply" is not "Blackland Bakery Supply Wholesale"
    words = [w for w in tokens(business.get("name") or "") if w not in FILLER]
    # the state's list cuts a name at 35 characters ("Arlington Fastener & Industrial Sup"): its last word is a prefix
    cut = len(business.get("name") or "") >= TRUNCATED_AT
    pats = [r"\b" + re.escape(w) + (r"\w*" if cut and i == len(words) - 1 else r"\b") for i, w in enumerate(words)]
    if not words or not all(re.search(p, low) for p in pats):
        return False
    city = (business.get("city") or "").lower()
    return (bool(city) and city in low) or "texas" in low or re.search(r"\btx\b", low) is not None


def find_site(get, business: dict, resolve=resolves) -> str | None:
    if business.get("website"):
        url = business["website"]
        return url if re.match(r"https?://", url) else f"https://{url}"
    # the outlet's name first, then the legal name when it is another one ("Hupaco" trades as The Hudson Paper)
    # and not a sole owner's own name; a page must name whichever name found it
    names = [business.get("name") or ""]
    legal = business.get("legal_name") or ""
    if legal and not business.get("owner") and tokens(legal) != tokens(names[0]):
        names.append(legal)
    tried = set()
    for name in names:
        for d in guesses(name):
            if d in tried or not resolve(d):
                continue
            tried.add(d)
            for url in (f"https://{d}/", f"https://www.{d}/", f"http://www.{d}/"):
                page = get(url)
                if page and names_business(page_text(page), {**business, "name": name}):
                    return url
    return None


def _person(name: str) -> bool:
    words = name.split()
    return words[0] not in NOT_FIRST and is_given_name(words[0]) and words[-1].lower() not in NOT_SURNAME


def _whole(text: str, m) -> tuple[str, int]:
    """The name with its surname when the match stopped at a middle name, and where the name ends."""
    name, words = m.group(1), m.group(1).split()
    rest = SURNAME_AFTER_MIDDLE.match(text, m.end(1)) if len(words) == 2 and is_given_name(words[1]) else None
    return (f"{name} {rest.group(1)}", rest.end(1)) if rest else (name, m.end(1))


def _founder_runs_it(text: str, start: int, end: int) -> bool:
    years = [int(y) for y in YEAR.findall(text[max(0, start - 80):end + 40])]
    return bool(years) and min(years) >= FOUNDER_SINCE and not PASSED_DOWN.match(text, end)


def _someone_elses_title(text: str, start: int) -> bool:
    before = TITLE_CHAIN.sub("", text[max(0, start - 80):start])
    m = NAME_BEFORE.search(before)
    return bool(m) and m.group(1) not in NOT_FIRST and m.group(2) not in HEADING


def _owner(text: str) -> str | None:
    # a title beside the name first, then "owned by" and "Meet ...", and a founder last
    for pat in (OWNER_AFTER, OWNER_BEFORE, OWNED_BY, MEET, FOUNDED_BY):
        for m in pat.finditer(text):
            if not _person(m.group(1)) or (pat is OWNER_BEFORE and _someone_elses_title(text, m.start())):
                continue
            name, end = _whole(text, m)
            if pat is FOUNDED_BY and not _founder_runs_it(text, m.start(), end):
                continue
            return name
    return None


def _phones(page: str, text: str) -> list[tuple[str, str]]:
    found = []
    for m in re.finditer(r"""href\s*=\s*["']tel:([^"']+)["']""", page or "", re.I):
        d = re.sub(r"\D", "", m.group(1))[-10:]
        if len(d) == 10:
            found.append((d, "main"))
    for m in PHONE.finditer(text):
        d = "".join(m.groups())
        found.append((d, "direct" if DIRECT.search(text[max(0, m.start() - 40):m.start()]) else "main"))
    return found


def read_site(get, url: str, rank=None) -> dict | None:
    home = get(url)
    if not home:
        return None
    domain = urllib.parse.urlparse(url).netloc.lower().removeprefix("www.")
    pages = [(url, home)]
    seen = {url.rstrip("/")}
    for href, label in links(home, url):
        u = href.split("#")[0].rstrip("/")
        if len(pages) >= PAGES or u in seen or urllib.parse.urlparse(u).netloc.lower().removeprefix("www.") != domain:
            continue
        if PAGE_LINK.search(u) or PAGE_LINK.search(label):
            seen.add(u)
            p = get(href)
            if p:
                pages.append((href, p))
    text = " ".join(page_text(p) for _, p in pages)
    all_links = [h for u, p in pages for h, _ in links(p, u)]
    app = None
    for h in all_links:
        host = urllib.parse.urlparse(h).netloc.lower()
        app = next((name for d, name in APPS.items() if host == d or host.endswith("." + d)), None)
        if app:
            break
    # a toll-free number is a switchboard, never the owner's own line; the best number is the metro's own
    # (rank), then a direct line before a main one, then the first the site lists
    phones = [(d, "main" if d[:3] in TOLL_FREE else kind) for _, p in pages for d, kind in _phones(p, page_text(p))]
    order = rank or (lambda _d: 0)
    best = min(phones, key=lambda x: (order(x[0]), x[1] != "direct", phones.index(x))) if phones else (None, None)
    emp = None
    m = EMPLOYEES.search(text)
    if m:
        emp = int(m.group(1) or m.group(2))
    return {"url": url, "domain": domain, "text": text[:60000], "phone": best[0], "phone_kind": best[1],
            "owner": _owner(text), "employees": emp, "app": app}
