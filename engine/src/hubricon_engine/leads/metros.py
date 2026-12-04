"""The metros the list engine works, one at a time (SPEC 13.1: "one state at a time, starting in Texas,
one metro at a time").

County codes are the Texas Comptroller's, numbered alphabetically (Dallas 057, Harris 101), as they
appear in the sales-tax permit data's outlet_county_code. Each metro's leads are offered only during
business hours in its own time zone (task 9b), so the zone is kept here.
"""

from __future__ import annotations

METROS: dict[str, dict] = {
    "dfw": {"name": "Dallas-Fort Worth", "state": "TX", "tz": "America/Chicago",
            "counties": {"057": "Dallas", "220": "Tarrant", "043": "Collin", "061": "Denton"},
            "places_area": "Dallas-Fort Worth, Texas"},
    "houston": {"name": "Houston", "state": "TX", "tz": "America/Chicago",
                "counties": {"101": "Harris", "079": "Fort Bend", "170": "Montgomery"},
                "places_area": "Houston, Texas"},
    "austin": {"name": "Austin", "state": "TX", "tz": "America/Chicago",
               "counties": {"227": "Travis", "246": "Williamson", "105": "Hays"},
               "places_area": "Austin, Texas"},
    "san-antonio": {"name": "San Antonio", "state": "TX", "tz": "America/Chicago",
                    "counties": {"015": "Bexar", "046": "Comal", "094": "Guadalupe"},
                    "places_area": "San Antonio, Texas"},
}


def metro(key: str) -> dict:
    if key not in METROS:
        raise SystemExit(f"No metro called {key!r}. Known: {', '.join(METROS)}.")
    return {"key": key, **METROS[key]}
