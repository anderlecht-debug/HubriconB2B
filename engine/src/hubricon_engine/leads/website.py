"""A business's own website: finding it, and reading what it publishes (SPEC 13.1).

    find_site(get, business, resolves)  -> the home page URL, or None
    read_site(get, url)                 -> {url, domain, text, phone, phone_kind, owner, employees, app, links}

A source that gives no website (the state's permit list gives none) is matched to one by the names a
business's domain is usually made of, and a guess counts only when the page names the business and
its city or state. Only what the site itself publishes is kept: the phone it lists (a line marked
cell, mobile or direct first, as the most direct number), the owner it names, the size it states.

`get(url)` returns the page's text or None, as harvest.fetch.Fetcher.get does; `resolves(host)`
says whether a domain exists, so guesses that do not resolve cost no request.
"""

from __future__ import annotations

import html as htmlmod
import re
import socket
import urllib.parse

from .criteria import APPS

STOP = {"the", "and", "of", "inc", "llc", "co", "company", "corp", "ltd", "a", "an", "de", "del", "la", "los", "las", "y", "&"}
GENERIC = {"supply", "supplies", "distribution", "distributing", "distributors", "distributor", "wholesale", "foods",
           "food", "company", "trading", "products", "services", "service", "group", "enterprises", "international",
           "texas", "tx", "usa", "america", "american", "global", "sales"}
TRUNCATED_AT = 33
FILLER = {"group", "enterprises", "international", "usa", "holdings"}
PAGE_LINK = re.compile(r"about|contact|team|our-story|who-we-are", re.I)
PHONE = re.compile(r"(?<!\d)(?:\+?1[\s.\-]?)?\(?([2-9]\d{2})\)?[\s.\-]?([2-9]\d{2})[\s.\-]?(\d{4})(?!\d)")
DIRECT = re.compile(r"(?:cell|mobile|direct|owner)[^0-9\n]{0,24}$", re.I)
OWNER_AFTER = re.compile(r"\b([A-Z][a-z]+(?: [A-Z]\.)? [A-Z][a-zA-Z'\-]+),?\s+(?:the\s+)?(?:Owner|Founder|Co-Founder|President|CEO|Proprietor)\b")
OWNER_BEFORE = re.compile(r"\b(?:Owner|Founder|President|CEO|Proprietor)\s*[:,\-–—]\s*([A-Z][a-z]+(?: [A-Z]\.)? [A-Z][a-zA-Z'\-]+)\b")
NOT_FIRST = {"Our", "The", "Meet", "About", "Contact", "Call", "Email", "Your", "Texas", "Dallas", "Houston", "Austin", "San", "Fort"}
EMPLOYEES = re.compile(r"\b(\d{1,4})\+?\s+(?:full[- ]time\s+)?(?:employees|team members|staff members|people on our team)\b|\bteam of (\d{1,4})\b", re.I)


def resolves(host: str) -> bool:
    try:
        socket.getaddrinfo(host, 443)
        return True
    except OSError:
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
    for d in guesses(business.get("name") or ""):
        if not resolve(d):
            continue
        for url in (f"https://{d}/", f"https://www.{d}/", f"http://www.{d}/"):
            page = get(url)
            if page and names_business(page_text(page), business):
                return url
    return None


def _owner(text: str) -> str | None:
    for pat in (OWNER_AFTER, OWNER_BEFORE):
        for m in pat.finditer(text):
            name = m.group(1)
            if name.split()[0] not in NOT_FIRST:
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


def read_site(get, url: str) -> dict | None:
    home = get(url)
    if not home:
        return None
    domain = urllib.parse.urlparse(url).netloc.lower().removeprefix("www.")
    pages = [(url, home)]
    seen = {url.rstrip("/")}
    for href, label in links(home, url):
        u = href.split("#")[0].rstrip("/")
        if len(pages) >= 3 or u in seen or urllib.parse.urlparse(u).netloc.lower().removeprefix("www.") != domain:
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
    phones = [x for _, p in pages for x in _phones(p, page_text(p))]
    direct = next((d for d, kind in phones if kind == "direct"), None)
    emp = None
    m = EMPLOYEES.search(text)
    if m:
        emp = int(m.group(1) or m.group(2))
    return {"url": url, "domain": domain, "text": text[:60000], "phone": direct or (phones[0][0] if phones else None),
            "phone_kind": "direct" if direct else ("main" if phones else None), "owner": _owner(text),
            "employees": emp, "app": app}
