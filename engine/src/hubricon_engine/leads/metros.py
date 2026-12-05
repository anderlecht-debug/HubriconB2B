"""The metros the list engine works, one at a time (SPEC 13.1: "one state at a time, starting in Texas,
one metro at a time").

County codes are the Texas Comptroller's, numbered alphabetically (Dallas 057, Harris 101), as they
appear in the sales-tax permit data's outlet_county_code. Each metro's leads are offered only during
business hours in its own time zone (task 9b), so the zone is kept here.

Each metro's area codes (NANPA's assignments) tell a local line from a head office elsewhere: a business
whose website lists only an out-of-state number is a branch of a business based there, not an owner who
answers in Texas.
"""

from __future__ import annotations

METROS: dict[str, dict] = {
    "dfw": {"name": "Dallas-Fort Worth", "state": "TX", "tz": "America/Chicago",
            "counties": {"057": "Dallas", "220": "Tarrant", "043": "Collin", "061": "Denton"},
            "places_area": "Dallas-Fort Worth, Texas", "area_codes": ("214", "469", "972", "945", "817", "682", "940")},
    "houston": {"name": "Houston", "state": "TX", "tz": "America/Chicago",
                "counties": {"101": "Harris", "079": "Fort Bend", "170": "Montgomery"},
                "places_area": "Houston, Texas", "area_codes": ("713", "281", "832", "346", "936", "979")},
    "austin": {"name": "Austin", "state": "TX", "tz": "America/Chicago",
               "counties": {"227": "Travis", "246": "Williamson", "105": "Hays"},
               "places_area": "Austin, Texas", "area_codes": ("512", "737", "254")},
    "san-antonio": {"name": "San Antonio", "state": "TX", "tz": "America/Chicago",
                    "counties": {"015": "Bexar", "046": "Comal", "094": "Guadalupe"},
                    "places_area": "San Antonio, Texas", "area_codes": ("210", "726", "830")},
}

TEXAS_AREA_CODES = frozenset(("210", "214", "254", "281", "325", "346", "361", "409", "430", "432", "469", "512", "682",
                              "713", "726", "737", "806", "817", "830", "832", "903", "915", "936", "940", "945", "956",
                              "972", "979"))
TOLL_FREE = frozenset(("800", "833", "844", "855", "866", "877", "888"))


def phone_place(phone: str | None, metro: dict) -> str | None:
    """'local', 'texas', 'toll-free' or 'elsewhere', from a ten-digit number's area code."""
    if not phone:
        return None
    code = phone[:3]
    if code in metro.get("area_codes", ()):
        return "local"
    if code in TEXAS_AREA_CODES:
        return "texas"
    return "toll-free" if code in TOLL_FREE else "elsewhere"


def metro(key: str) -> dict:
    if key not in METROS:
        raise SystemExit(f"No metro called {key!r}. Known: {', '.join(METROS)}.")
    return {"key": key, **METROS[key]}
