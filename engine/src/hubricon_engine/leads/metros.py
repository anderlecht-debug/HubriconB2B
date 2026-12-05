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
    # the rest of Texas, largest first (wholesale permit outlets counted 2026-12-05); the four above hold about
    # five days of calls, so a night moves down this list once a metro's permits are all read
    "el-paso": {"name": "El Paso", "state": "TX", "tz": "America/Denver",   # El Paso County keeps Mountain time
                "counties": {"071": "El Paso"}, "places_area": "El Paso, Texas", "area_codes": ("915",)},
    "rio-grande-valley": {"name": "Rio Grande Valley", "state": "TX", "tz": "America/Chicago",
                          "counties": {"108": "Hidalgo", "031": "Cameron"}, "places_area": "McAllen, Texas", "area_codes": ("956",)},
    "laredo": {"name": "Laredo", "state": "TX", "tz": "America/Chicago",
               "counties": {"240": "Webb"}, "places_area": "Laredo, Texas", "area_codes": ("956",)},
    "corpus-christi": {"name": "Corpus Christi", "state": "TX", "tz": "America/Chicago",
                       "counties": {"178": "Nueces"}, "places_area": "Corpus Christi, Texas", "area_codes": ("361",)},
    "midland-odessa": {"name": "Midland-Odessa", "state": "TX", "tz": "America/Chicago",
                       "counties": {"165": "Midland", "068": "Ector"}, "places_area": "Midland, Texas", "area_codes": ("432",)},
    "lubbock": {"name": "Lubbock", "state": "TX", "tz": "America/Chicago",
                "counties": {"152": "Lubbock"}, "places_area": "Lubbock, Texas", "area_codes": ("806",)},
    "waco-killeen": {"name": "Waco and Killeen-Temple", "state": "TX", "tz": "America/Chicago",
                     "counties": {"161": "McLennan", "014": "Bell"}, "places_area": "Waco, Texas", "area_codes": ("254",)},
    "tyler-longview": {"name": "Tyler-Longview", "state": "TX", "tz": "America/Chicago",
                       "counties": {"212": "Smith", "092": "Gregg"}, "places_area": "Tyler, Texas", "area_codes": ("903", "430")},
    "beaumont": {"name": "Beaumont", "state": "TX", "tz": "America/Chicago",
                 "counties": {"123": "Jefferson"}, "places_area": "Beaumont, Texas", "area_codes": ("409",)},
    "amarillo": {"name": "Amarillo", "state": "TX", "tz": "America/Chicago",
                 "counties": {"188": "Potter", "191": "Randall"}, "places_area": "Amarillo, Texas", "area_codes": ("806",)},
    "bryan-college-station": {"name": "Bryan-College Station", "state": "TX", "tz": "America/Chicago",
                              "counties": {"021": "Brazos"}, "places_area": "Bryan, Texas", "area_codes": ("979",)},
    "abilene": {"name": "Abilene", "state": "TX", "tz": "America/Chicago",
                "counties": {"221": "Taylor"}, "places_area": "Abilene, Texas", "area_codes": ("325",)},
    "san-angelo": {"name": "San Angelo", "state": "TX", "tz": "America/Chicago",
                   "counties": {"226": "Tom Green"}, "places_area": "San Angelo, Texas", "area_codes": ("325",)},
    "wichita-falls": {"name": "Wichita Falls", "state": "TX", "tz": "America/Chicago",
                      "counties": {"243": "Wichita"}, "places_area": "Wichita Falls, Texas", "area_codes": ("940",)},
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


def metros(spec: str) -> list[dict]:
    """'dfw' -> that metro; 'dfw,houston' -> those, in that order; 'texas' -> every Texas metro, largest first."""
    keys = [k for k in METROS if METROS[k]["state"] == "TX"] if spec.strip().lower() == "texas" else \
        [k.strip() for k in spec.split(",") if k.strip()]
    return [metro(k) for k in keys]


def metro(key: str) -> dict:
    if key not in METROS:
        raise SystemExit(f"No metro called {key!r}. Known: {', '.join(METROS)}.")
    return {"key": key, **METROS[key]}
