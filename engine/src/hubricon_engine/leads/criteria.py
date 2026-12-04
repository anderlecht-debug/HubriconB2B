"""Who qualifies for Hagen's call list (SPEC 13.1), every threshold in CRITERIA so it is easy to tune.

- Type: wholesale distributors and makers selling to businesses; US merchant wholesalers are NAICS 423
  and 424.
- Size: roughly 5 to 100 employees, as a stand-in for 50 or more accounts. The plan calls this a
  starting guess. A website rarely says its headcount, so an unknown size passes and the lead says so.
- Website signals: "wholesale", "foodservice", "we deliver", "open an account". A link to an ordering
  portal is a plus: it is a takeover target.
- Exclude: national giants, retail-only shops, franchise locations, and anyone over about 200 employees.

qualify(business, site) -> {"ok", "out", "why", "category", "sells", "app", "fact"}
"""

from __future__ import annotations

import re

CRITERIA: dict = {
    "naics_prefixes": ("423", "424"),
    "employees_min": 5,
    "employees_max": 100,
    "employees_never": 200,
    "size_unknown_ok": True,
    "min_signals": 1,
    "giants": ("sysco", "us foods", "gordon food service", "performance food", "mclane", "core-mark",
               "chefs' warehouse", "chefs warehouse", "unfi", "united natural foods", "kehe", "c&s wholesale",
               "grainger", "fastenal", "uline", "hd supply", "ferguson", "wesco", "cintas", "restaurant depot",
               "costco", "sam's club", "walmart", "webstaurant", "staples", "office depot", "home depot", "lowe's"),
}

SIGNALS: dict[str, re.Pattern] = {
    "wholesale": re.compile(r"\bwholesale\b", re.I),
    "foodservice": re.compile(r"\bfood\s?service\b", re.I),
    "we deliver": re.compile(r"\bwe deliver\b|\bdelivery (?:routes?|trucks?|fleet)\b|\bour (?:own )?trucks\b", re.I),
    "open an account": re.compile(r"\bopen (?:an|a new|your|a wholesale|a trade) account\b|\bapply for (?:an|a) (?:wholesale |trade |credit )?account\b|\bnew customer application\b|\bcredit application\b", re.I),
    "distributor": re.compile(r"\bdistribut(?:or|ors|ion)\b", re.I),
}
ORDER_ONLINE = re.compile(r"\border online\b|\bonline ordering\b|\bcustomer portal\b|\bplace (?:an|your) order online\b", re.I)
RETAIL = re.compile(r"\badd to cart\b|\bshop now\b|\bfree shipping on orders\b", re.I)
FRANCHISE = re.compile(r"\bfranchise (?:opportunit|information|inquir)|\bown a franchise\b|\bindependently owned and operated franchise\b", re.I)

# ordering apps a distributor's buyers use, known by the host a site links to
APPS: dict[str, str] = {
    "fresho.com": "Fresho", "choco.com": "Choco", "usepepper.com": "Pepper", "bluecart.com": "BlueCart",
    "notch.financial": "Notch", "orderease.com": "OrderEase", "handshake.com": "Handshake",
    "nuorder.com": "NuORDER", "faire.com": "Faire", "rep-portal.com": "RepPortal", "ordermentum.com": "Ordermentum",
    "foodbam.com": "FoodBAM", "provi.com": "Provi", "sevenfifty.com": "SevenFifty", "cutanddry.com": "Cut+Dry",
}

# the category, from the six-digit NAICS code first and the site's words second; the same category in
# the same metro is what makes two businesses competitors
NAICS: dict[str, str] = {
    "424410": "groceries", "424420": "frozen foods", "424430": "dairy", "424440": "poultry",
    "424450": "candy and snacks", "424460": "seafood", "424470": "meat", "424480": "produce",
    "424490": "specialty foods", "424810": "beer", "424820": "wine and spirits", "424130": "paper and packaging",
    "424120": "office supplies", "424690": "chemicals and janitorial", "424910": "farm supplies",
    "424930": "flowers", "424990": "general merchandise", "424210": "pharmacy supplies", "424310": "fabric",
    "424340": "footwear", "424350": "apparel", "424720": "petroleum products", "424710": "fuel", "424610": "plastics",
    "424950": "paint", "424920": "books and periodicals", "424940": "tobacco",
    "423850": "janitorial and restaurant equipment", "423440": "commercial equipment", "423450": "medical supplies",
    "423710": "hardware", "423720": "plumbing supplies", "423730": "HVAC supplies", "423610": "electrical supplies",
    "423310": "lumber", "423320": "building materials", "423330": "roofing and siding", "423390": "building materials",
    "423830": "industrial machinery", "423840": "industrial supplies", "423820": "farm equipment",
    "423810": "construction equipment", "423120": "auto parts", "423130": "tires", "423210": "furniture",
    "423220": "home furnishings", "423420": "office equipment", "423430": "computer equipment",
    "423490": "professional equipment", "423510": "metals", "423690": "electronics", "423740": "refrigeration equipment",
    "423910": "sporting goods", "423920": "toys", "423930": "recyclables", "423940": "jewelry", "423990": "durable goods",
}
WORDS: list[tuple[re.Pattern, str]] = [
    (re.compile(r"\bproduce\b|\bfruits? (?:and|&) vegetables\b", re.I), "produce"),
    (re.compile(r"\bseafood\b|\bfish\b", re.I), "seafood"),
    (re.compile(r"\bmeats?\b|\bbutcher\b|\bbeef\b", re.I), "meat"),
    (re.compile(r"\bjanitorial\b|\bcleaning supplies\b", re.I), "chemicals and janitorial"),
    (re.compile(r"\brestaurant (?:supply|equipment)\b", re.I), "janitorial and restaurant equipment"),
    (re.compile(r"\bpaper (?:products|goods)\b|\bpackaging\b|\bdisposables\b", re.I), "paper and packaging"),
    (re.compile(r"\bbakery\b|\bbaked goods\b|\bbread\b", re.I), "bakery"),
    (re.compile(r"\bcoffee\b", re.I), "coffee"),
    (re.compile(r"\bbeverages?\b|\bdrinks\b", re.I), "beverages"),
    (re.compile(r"\bdairy\b|\bcheese\b", re.I), "dairy"),
    (re.compile(r"\bice\b", re.I), "ice"),
]
CUSTOMERS: list[tuple[re.Pattern, str]] = [
    (re.compile(r"\brestaurants?\b", re.I), "restaurants"), (re.compile(r"\bschools?\b|\bschool districts?\b", re.I), "schools"),
    (re.compile(r"\bhotels?\b", re.I), "hotels"), (re.compile(r"\bhospitals?\b|\bhealthcare\b", re.I), "hospitals"),
    (re.compile(r"\bcaf[eé]s?\b|\bcoffee shops?\b", re.I), "cafés"), (re.compile(r"\bgrocer(?:s|y stores?)\b|\bmarkets\b", re.I), "grocers"),
    (re.compile(r"\bcontractors?\b", re.I), "contractors"), (re.compile(r"\bbars?\b|\bbreweries\b", re.I), "bars"),
    (re.compile(r"\bcaterers?\b|\bcatering\b", re.I), "caterers"), (re.compile(r"\bconvenience stores?\b", re.I), "convenience stores"),
    (re.compile(r"\bchurches\b", re.I), "churches"), (re.compile(r"\boffices\b|\bbusinesses\b", re.I), "offices"),
]


def naics_ok(code) -> bool:
    return str(code or "").startswith(CRITERIA["naics_prefixes"])


def category_of(naics, text: str = "") -> str:
    by_code = NAICS.get(str(naics or ""))
    if by_code and by_code not in ("specialty foods", "general merchandise", "durable goods", "groceries"):
        return by_code
    for pat, name in WORDS:
        if pat.search(text or ""):
            return name
    return by_code or "wholesale goods"


def customers_of(text: str) -> list[str]:
    return [name for pat, name in CUSTOMERS if pat.search(text or "")][:3]


def sells_line(category: str, customers: list[str]) -> str:
    if not customers:
        return f"{category[0].upper()}{category[1:]}, wholesale"
    who = customers[0] if len(customers) == 1 else ", ".join(customers[:-1]) + f" and {customers[-1]}"
    return f"{category[0].upper()}{category[1:]} to {who}"


def signals_in(text: str) -> list[str]:
    return [name for name, pat in SIGNALS.items() if pat.search(text or "")]


def fact_of(site: dict) -> str | None:
    """One true thing about a business, read from its own website, as the plan's "takes orders online"."""
    if not site:
        return None
    text = site.get("text") or ""
    if site.get("app"):
        return f"takes orders online through {site['app']}"
    if ORDER_ONLINE.search(text):
        return "takes orders online"
    if SIGNALS["open an account"].search(text):
        return "lets new accounts apply on its website"
    if SIGNALS["we deliver"].search(text):
        return "delivers to its customers"
    return None


def is_giant(name: str) -> bool:
    n = (name or "").lower()
    return any(g in n for g in CRITERIA["giants"])


def qualify(business: dict, site: dict | None) -> dict:
    """Whether this business goes on the list, and if not, why not; with the lines a lead card shows."""
    name = business.get("name") or ""
    text = (site or {}).get("text") or ""
    category = category_of(business.get("naics"), text)
    sells = sells_line(category, customers_of(text))
    out = {"ok": False, "out": None, "why": None, "category": category, "sells": sells,
           "app": (site or {}).get("app"), "fact": fact_of(site or {})}
    emp = business.get("employees") or (site or {}).get("employees")
    if business.get("naics") and not naics_ok(business["naics"]):
        out["out"] = "not a merchant wholesaler (NAICS 423 or 424)"
    elif is_giant(name):
        out["out"] = "a national giant"
    elif emp and emp > CRITERIA["employees_never"]:
        out["out"] = f"about {emp} employees, over {CRITERIA['employees_never']}"
    elif emp and not (CRITERIA["employees_min"] <= emp <= CRITERIA["employees_max"]):
        out["out"] = f"about {emp} employees, outside {CRITERIA['employees_min']} to {CRITERIA['employees_max']}"
    elif not emp and not CRITERIA["size_unknown_ok"]:
        out["out"] = "size unknown"
    elif not site:
        out["out"] = "no website found"
    elif FRANCHISE.search(text):
        out["out"] = "a franchise location"
    else:
        sig = signals_in(text)
        if len(sig) < CRITERIA["min_signals"]:
            out["out"] = "retail only" if RETAIL.search(text) else "its website says nothing of wholesale"
        else:
            out["ok"] = True
            said = " and ".join(f'"{s}"' for s in sig[:3])
            code = f" (NAICS {business['naics']})" if business.get("naics") else ""
            size = f"about {emp} employees" if emp else "size not published"
            app = f"; orders through {out['app']}, a takeover target" if out["app"] else ""
            out["why"] = f"{category[0].upper()}{category[1:]} wholesaler{code}; its site says {said}; {size}{app}."
    return out
