"""Who qualifies for Hagen's call list (SPEC 13.1), every threshold in CRITERIA so it is easy to tune.

- Type: wholesale distributors and makers selling to businesses; US merchant wholesalers are NAICS 423
  and 424, makers (manufacturing) 31 to 33. A maker qualifies on the same website signals a wholesaler
  does, which are what show it sells to businesses; the kinds that sell mostly to the public (retail
  bakeries, jewelers) are left off by their code.
- Size: up to 100 employees, with no smallest size (Hagen, 2026-12-22: "so that you didn't discount
  smaller shops"; it was 5). A website rarely says its headcount, so an unknown size passes and the lead
  says so.
- Website signals: "wholesale", "foodservice", "we deliver", "open an account". A link to an ordering
  portal is noted, since Hubris works alongside the software a business already runs.
- Exclude: national giants, retail-only shops, franchise locations, and anyone over about 200 employees.
  A public company is a giant the list of names does not know: its own site prints a stock ticker or an
  investor relations page, outside a person's history.
  A taxpayer with CRITERIA["chain_outlets"] or more outlets in the metro is a chain, and is left off
  before its website is read (on 2026-12-04, 128 of Dallas-Fort Worth's wholesale taxpayers held 1,301 of
  its 12,134 outlets: Grainger, Cintas, Core & Main and their like).

Every line a lead card shows is read aloud or acted on by Hagen on a live call, so the words here are
strict: a customer kind counts only in the plural phrases a distributor uses ("restaurants", "bars and
restaurants", never "bar", which is also steel bar stock), and a kind of goods from the site's words only
in phrases that name goods ("fresh produce", never the verb "produce").

qualify(business, site) -> {"ok", "out", "why", "category", "sells", "app", "fact"}
"""

from __future__ import annotations

import re

CRITERIA: dict = {
    "naics_prefixes": ("423", "424", "31", "32", "33"),
    # makers whose code says they sell to the public
    "maker_exclude": {"311811": "a retail bakery", "339910": "a jeweler"},
    "employees_min": 1,
    "employees_max": 100,
    "employees_never": 200,
    "size_unknown_ok": True,
    "min_signals": 1,
    "chain_outlets": 4,
    "giants": ("sysco", "us foods", "gordon food service", "performance food", "mclane", "core-mark",
               "chefs' warehouse", "chefs warehouse", "unfi", "united natural foods", "kehe", "c&s wholesale",
               "grainger", "fastenal", "uline", "hd supply", "ferguson", "wesco", "cintas", "restaurant depot",
               "costco", "sam's club", "walmart", "webstaurant", "staples", "office depot", "home depot", "lowe's",
               # makers
               "coca-cola", "pepsi", "frito-lay", "bimbo bakeries", "tyson foods", "flowers foods", "keurig",
               "anheuser", "molson coors", "kraft", "nestle", "cemex", "martin marietta", "vulcan materials",
               "holcim", "lennox", "caterpillar", "lockheed", "bell textron", "general dynamics", "texas instruments",
               "baker hughes", "halliburton", "schlumberger", "national oilwell"),
}

SIGNALS: dict[str, re.Pattern] = {
    "wholesale": re.compile(r"\bwholesale\b", re.I),
    "foodservice": re.compile(r"\bfood\s?service\b", re.I),
    "we deliver": re.compile(r"\bwe deliver\b|\bdelivery (?:routes?|trucks?|fleet)\b|\bour (?:own )?trucks\b", re.I),
    "open an account": re.compile(r"\bopen (?:an|a new|your|a wholesale|a trade) account\b|\bapply for (?:an|a) (?:wholesale |trade |credit )?account\b|\bnew customer application\b|\bcredit application\b", re.I),
    "distributor": re.compile(r"\bdistribut(?:e|es|ed|ing|or|ors|ion)\b", re.I),
    "supplier": re.compile(r"\bsuppliers?\b|\bsupply (?:company|house|store)\b|\bsupplying\b", re.I),
    "trade": re.compile(r"\btrade (?:customers?|accounts?|pricing|only)\b|\bB2B\b|\bbulk (?:orders?|pricing|quantities)\b|\b(?:dealers|resellers) (?:and|&|welcome|program|inquir)", re.I),
}
# a business whose own name says what it is ("Adams Supply of Dallas", "Gulf Coast Distributors")
NAME_SIGNAL = re.compile(r"\b(?:suppl(?:y|ies)|wholesale|wholesalers|distribut\w*|jobbers?|purveyors?)\b", re.I)
ORDER_ONLINE = re.compile(r"\border online\b|\bonline ordering\b|\bcustomer portal\b|\bplace (?:an|your) order online\b", re.I)
RETAIL = re.compile(r"\badd to cart\b|\bshop now\b|\bfree shipping on orders\b", re.I)
# a maker whose name says it sells to the public: a jeweler, or a bakery that does not call itself wholesale
RETAIL_MAKER = re.compile(r"\bjewel(?:er|ers|ry|lery|lers)\b|^(?!.*\b(?:wholesale|commercial)\b).*\bbakery\b", re.I)
FRANCHISE = re.compile(r"\bfranchise (?:opportunit|information|inquir)|\bown a franchise\b|\bindependently owned and operated franchise\b", re.I)
# a company with a stock ticker or an investor relations page answers to shareholders, not an owner on the phone:
# "Motorola Solutions (NYSE: MSI)" is no lead, whatever its permit's name ("Motorola Solutions Video Manufacturing")
TICKER = re.compile(r"\b(?:NYSE|NASDAQ|Nasdaq)(?: American)?\s*:\s*[A-Z]{1,5}\b")
# a menu's "Investor Relations", never a title's "General Manager, Investor Relations and Corporate Development"
INVESTORS = re.compile(r"(?<!, )(?<!and )(?<!of )\bInvestor [Rr]elations\b(?! and\b)")
# a person's history names other companies: "She worked with Computer Science Corporation (NYSE:CSC)"
BIO = re.compile(r"\b(?:he|she|his|her|worked|working|served|career|background|consulting|previously|prior to|former|"
                 r"formerly|joined|was responsible)\b", re.I)


def is_public(text: str) -> bool:
    """The business's own site says it answers to shareholders: a stock ticker or an investor relations page."""
    return any(not BIO.search(text, max(0, m.start() - 150), m.end() + 60)
               for pat in (TICKER, INVESTORS) for m in pat.finditer(text))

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
    # codes the first real Dallas-Fort Worth run met that the table lacked (2026-12-04); the xxx00 codes are
    # the industry groups some older permits carry
    "424320": "apparel", "424330": "apparel", "424110": "paper and packaging", "424100": "paper and packaging",
    "424600": "chemicals and janitorial", "424510": "grain", "424520": "livestock", "424590": "farm products",
    "423110": "vehicles", "423140": "used auto parts", "423410": "photographic equipment", "423460": "ophthalmic goods",
    "423620": "appliances", "423860": "transportation equipment", "423520": "coal and minerals",
    "423400": "commercial equipment", "423700": "hardware", "423800": "industrial supplies", "423900": "durable goods",
}
# what a maker makes, named as goods so its card reads "Makes machined parts" and "Machined parts to
# contractors"; never the same words as a wholesaler's kind, so a maker's rival is another maker
MAKERS: dict[str, str] = {
    "311812": "bread and baked goods", "311813": "baked goods", "311821": "cookies and crackers",
    "311824": "dough and pasta", "311830": "tortillas", "311919": "snack foods", "311911": "roasted nuts",
    "311920": "coffee and tea", "311941": "sauces and dressings", "311942": "spices and seasonings",
    "311991": "prepared foods", "311999": "food products", "311421": "canned and preserved foods",
    "311411": "frozen food products", "311412": "frozen meals", "311511": "milk and dairy products",
    "311513": "cheese", "311520": "ice cream", "311611": "processed meats", "311612": "processed meats",
    "311615": "poultry products", "311710": "seafood products", "311340": "candy", "311351": "chocolate",
    "311352": "chocolate candy", "311111": "pet food", "311119": "animal feed",
    "312111": "soft drinks", "312112": "bottled water", "312113": "packaged ice", "312120": "craft beer",
    "312130": "wine", "312140": "spirits",
    "314110": "carpets and rugs", "314120": "curtains and linens", "314910": "textile bags", "314999": "textile products",
    "315210": "garments", "315990": "apparel accessories",
    "321113": "milled lumber", "321214": "trusses", "321911": "wood windows and doors", "321918": "millwork",
    "321920": "pallets and crates", "321999": "wood products",
    "322211": "corrugated boxes", "322220": "paper bags and packaging",
    "323111": "printed goods", "323113": "screen-printed goods", "323117": "printed books",
    "324121": "asphalt paving mix", "324122": "roofing materials", "324191": "lubricants",
    "325611": "soap and cleaning products", "325612": "cleaning compounds", "325620": "cosmetics and personal care",
    "325510": "paint and coatings", "325520": "adhesives", "325998": "chemical products", "325412": "pharmaceuticals",
    "325120": "industrial gases", "325311": "fertilizer",
    "326199": "plastic products", "326111": "plastic bags and film", "326113": "plastic film", "326122": "plastic pipe",
    "326150": "foam products", "326160": "plastic bottles", "326291": "rubber products", "326299": "rubber products",
    "327320": "ready-mix concrete", "327331": "concrete block and brick", "327390": "concrete products",
    "327991": "cut stone", "327215": "glass products", "327110": "pottery and ceramics", "327999": "mineral products",
    "332710": "machined parts", "332721": "precision turned parts", "332312": "structural steel", "332311": "metal buildings",
    "332322": "sheet metal parts", "332323": "ornamental metalwork", "332321": "metal doors and windows",
    "332812": "coated metal parts", "332813": "plated metal parts", "332994": "firearms", "332999": "metal products",
    "332618": "wire products", "332722": "bolts and fasteners", "332911": "industrial valves", "332996": "pipe fittings",
    "332119": "metal stampings",
    "333132": "oilfield machinery", "333999": "machinery", "333415": "HVAC equipment", "333120": "construction machinery",
    "333111": "farm machinery", "333912": "compressors", "333914": "pumps", "333514": "dies and tooling",
    "333519": "metalworking machinery",
    "334412": "circuit boards", "334418": "electronic assemblies", "334419": "electronic components",
    "334513": "control instruments", "334515": "test instruments", "334519": "measuring instruments",
    "334220": "communications equipment",
    "335311": "transformers", "335312": "motors and generators", "335313": "switchgear", "335314": "electrical controls",
    "335999": "electrical equipment", "335122": "lighting fixtures", "335129": "lighting fixtures", "335139": "lighting fixtures",
    "336211": "truck bodies", "336212": "trailers", "336214": "RV and travel trailers", "336390": "vehicle parts",
    "336412": "aircraft parts", "336413": "aircraft parts", "336612": "boats",
    "337110": "cabinets and countertops", "337121": "upholstered furniture", "337122": "wood furniture",
    "337127": "institutional furniture", "337215": "store fixtures and shelving", "337910": "mattresses",
    "337920": "blinds and shades",
    "339112": "surgical instruments", "339113": "surgical appliances", "339114": "dental equipment",
    "339116": "dental restorations", "339920": "sports equipment", "339930": "toys and games",
    "339940": "office and art supplies", "339950": "signs", "339991": "gaskets and seals", "339992": "musical instruments",
    "339994": "brooms and brushes", "339999": "manufactured goods",
}
# a maker's code the table lacks, by its industry group
MAKER_GROUPS: dict[str, str] = {
    "311": "food products", "312": "drinks", "313": "fabrics and yarn", "314": "textile products", "315": "garments",
    "316": "leather goods", "321": "wood products", "322": "paper products", "323": "printed goods",
    "324": "refined petroleum products", "325": "chemical products", "326": "plastic and rubber products",
    "327": "stone, clay and glass products", "331": "metal castings and mill products", "332": "fabricated metal products",
    "333": "machinery", "334": "electronic products", "335": "electrical equipment", "336": "vehicle and aircraft parts",
    "337": "furniture and fixtures", "339": "manufactured goods",
}
# kinds too broad to make two businesses rivals: "other durable goods" puts a band-instrument maker beside a
# luggage shop, so a lead of one of these kinds is never given a competitor
BROAD_KINDS = frozenset(("durable goods", "general merchandise", "wholesale goods", "manufactured goods"))
WORDS: list[tuple[re.Pattern, str]] = [
    (re.compile(r"\bfresh produce\b|\bproduce (?:company|distribut\w*|wholesal\w*|house|department)\b|\bfruits? (?:and|&) vegetables\b", re.I), "produce"),
    (re.compile(r"\bseafood\b|\bfresh fish\b", re.I), "seafood"),
    (re.compile(r"\bmeats\b|\bmeat (?:company|distribut\w*|wholesal\w*|purveyor\w*|market)\b|\bbutcher\w*\b|\bbeef\b", re.I), "meat"),
    (re.compile(r"\bjanitorial\b|\bcleaning supplies\b", re.I), "chemicals and janitorial"),
    (re.compile(r"\brestaurant (?:supply|equipment)\b", re.I), "janitorial and restaurant equipment"),
    (re.compile(r"\bpaper (?:products|goods)\b|\bpackaging\b|\bdisposables\b", re.I), "paper and packaging"),
    (re.compile(r"\bbakery\b|\bbaked goods\b|\bbread\b", re.I), "bakery"),
    (re.compile(r"\bcoffee\b", re.I), "coffee"),
    (re.compile(r"\bbeverage (?:company|distribut\w*|wholesal\w*)\b|\bsoft drinks\b|\bbottled water\b", re.I), "beverages"),
    (re.compile(r"\bdairy products\b|\bdairy (?:company|distribut\w*)\b|\bcheeses\b", re.I), "dairy"),
    (re.compile(r"\bpackaged ice\b|\bice (?:company|delivery|manufactur\w*)\b", re.I), "ice"),
]
CUSTOMERS: list[tuple[re.Pattern, str]] = [
    (re.compile(r"\brestaurants\b", re.I), "restaurants"), (re.compile(r"\bschools\b|\bschool districts\b", re.I), "schools"),
    (re.compile(r"\bhotels\b", re.I), "hotels"), (re.compile(r"\bhospitals\b|\bhealthcare facilities\b", re.I), "hospitals"),
    (re.compile(r"\bcaf[eé]s\b|\bcoffee shops\b", re.I), "cafés"), (re.compile(r"\bgrocers\b|\bgrocery stores\b|\bsupermarkets\b", re.I), "grocers"),
    (re.compile(r"\bcontractors\b", re.I), "contractors"),
    (re.compile(r"\bbars (?:and|&) restaurants\b|\brestaurants,? (?:and|&) bars\b|\bbreweries\b|\btaverns\b", re.I), "bars"),
    (re.compile(r"\bcaterers\b", re.I), "caterers"), (re.compile(r"\bconvenience stores\b", re.I), "convenience stores"),
    (re.compile(r"\bchurches\b", re.I), "churches"),
]


def naics_ok(code) -> bool:
    return str(code or "").startswith(CRITERIA["naics_prefixes"])


def is_maker(code) -> bool:
    return str(code or "")[:2] in ("31", "32", "33")


def category_of(naics, text: str = "") -> str:
    if is_maker(naics):
        code = str(naics)
        return MAKERS.get(code) or MAKER_GROUPS.get(code[:3]) or "manufactured goods"
    by_code = NAICS.get(str(naics or ""))
    if by_code and by_code not in ("specialty foods", "general merchandise", "durable goods", "groceries"):
        return by_code
    for pat, name in WORDS:
        if pat.search(text or ""):
            return name
    return by_code or "wholesale goods"


def customers_of(text: str) -> list[str]:
    return [name for pat, name in CUSTOMERS if pat.search(text or "")][:3]


def sells_line(category: str, customers: list[str], maker: bool = False) -> str:
    if not customers:
        return f"{category[0].upper()}{category[1:]}, " + ("to businesses" if maker else "wholesale")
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


def screen(business: dict) -> str | None:
    """Why a business is off the list before its website is read, or None: what the source alone shows."""
    emp = business.get("employees")
    if business.get("naics") and not naics_ok(business["naics"]):
        return "not a wholesaler or a maker (NAICS 423, 424 or 31 to 33)"
    if str(business.get("naics") or "") in CRITERIA["maker_exclude"]:
        return f"{CRITERIA['maker_exclude'][str(business['naics'])]} (NAICS {business['naics']})"
    if is_maker(business.get("naics")) and RETAIL_MAKER.search(business.get("name") or ""):
        # a jeweler filed under metals ("Hinz Jewelers", NAICS 331410) still sells to the public
        return "a retail maker, by its name"
    if is_giant(business.get("name")) or is_giant(business.get("legal_name")):
        return "a national giant"
    if (business.get("chain") or 0) >= CRITERIA["chain_outlets"]:
        return f"a chain with {business['chain']} outlets in the metro"
    home, here = business.get("taxpayer_state"), business.get("state")
    if home and here and home != here:
        # the permit's taxpayer files from another state: a branch of a business run from there
        return f"run from out of state ({home})"
    if emp and emp > CRITERIA["employees_never"]:
        return f"about {emp} employees, over {CRITERIA['employees_never']}"
    return None


def qualify(business: dict, site: dict | None) -> dict:
    """Whether this business goes on the list, and if not, why not; with the lines a lead card shows."""
    name = business.get("name") or ""
    text = (site or {}).get("text") or ""
    category = category_of(business.get("naics"), text)
    maker = is_maker(business.get("naics"))
    sells = sells_line(category, customers_of(text), maker)
    out = {"ok": False, "out": None, "why": None, "category": category, "sells": sells,
           "app": (site or {}).get("app"), "fact": fact_of(site or {})}
    emp = business.get("employees") or (site or {}).get("employees")
    early = screen(business)
    if early:
        out["out"] = early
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
    elif is_public(text):
        out["out"] = "a public company"
    else:
        sig = signals_in(text)
        named = NAME_SIGNAL.search(name)
        if len(sig) + bool(named) < CRITERIA["min_signals"]:
            out["out"] = "retail only" if RETAIL.search(text) else "its website says nothing of wholesale"
        else:
            out["ok"] = True
            quoted = " and ".join(f'"{s}"' for s in sig[:3])
            said = f"its site says {quoted}" if sig else f'its name says "{named.group(0)}"'
            code = f" (NAICS {business['naics']})" if business.get("naics") else ""
            size = f"about {emp} employee{'s' if emp > 1 else ''}" if emp else "size not published"
            app = f"; orders through {out['app']}" if out["app"] else ""
            kind = f"Makes {category}" if maker else f"{category[0].upper()}{category[1:]} wholesaler"
            out["why"] = f"{kind}{code}; {said}; {size}{app}."
    return out
