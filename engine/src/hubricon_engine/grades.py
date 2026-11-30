"""The one list of grades a measured dollar can carry, in the words the Record prints.

The red team (29 Nov 2026, R9): the pages named three kinds of grade (direct,
price realised, forecast check), the attribution block four (direct, isolated,
attributable, unmeasurable), and `hubricon measure` stamped every number typed
by hand `direct`, the strongest kind, counted in full. This is the one list. The
engine writes a grade only as a key from it (directives.attribution, and the
measured entry's `grade` on the Seal, which prints its word), and a grade typed
by hand names its kind (`hubricon measure --kind`, required).

  key             the Record says     what it rests on
  direct          direct              the platform's or the bank's own record shows the money
                                      moved: a charge stopped or fell on the next statement, a
                                      reimbursement paid
  price_realised  price realised      what customers paid at the new price, and how many jobs were
                                      done at it, on the owner's own invoices or the prices and job
                                      counts he sends
  forecast_check  forecast check      the owner's own later numbers landed inside or outside the
                                      sealed range: a check of the call, not dollars separated
                                      from everything else that moved
  isolated        isolated            the exact line the move named, against that line's own level
                                      before the change, times the volume actually sold
  attributable    attributable        a stated counterfactual, at the least favourable end of the
                                      model's own range
  none            unmeasurable        the move cannot be separated from everything else: nothing
                                      is counted, and the Record says so

The first three are the referee's (REFEREE.md: what he charges is graded
"price realised", what he pays "direct", any other move says what kind it is).
A store's model writes the last four (measurement.py). directives.attribution
admits price_realised and forecast_check from migration MIGRATION; until it is
applied the database refuses a grade of either kind and nothing is recorded.
"""

from __future__ import annotations

KINDS: dict[str, str] = {
    "direct": "direct",
    "price_realised": "price realised",
    "forecast_check": "forecast check",
    "isolated": "isolated",
    "attributable": "attributable",
    "none": "unmeasurable",
}

MEANS: dict[str, str] = {
    "direct": "the platform's or the bank's own record shows the money moved",
    "price_realised": "what customers paid at the new price, and how many jobs were done at it",
    "forecast_check": "your own later numbers, inside or outside the sealed range",
    "isolated": "the exact line the move named, against its own level before the change",
    "attributable": "a stated counterfactual, at the least favourable end of the model's range",
    "none": "it cannot be separated from everything else, so nothing is counted",
}

# The referee's three (an owner-operator's call is graded by one of them).
REFEREE = ("direct", "price_realised", "forecast_check")
# A call names how it will be graded: any kind but unmeasurable, which is a
# verdict found afterwards, never a plan.
CALLABLE = tuple(k for k in KINDS if k != "none")

MIGRATION = "20261129000002_referee_calls.sql"


def label(kind: str | None) -> str:
    """The word the Record prints for a stored key."""
    return KINDS.get(kind or "", kind or "unrecorded")


def parse(word) -> str | None:
    """A key from a key or the Record's word ("price realised", "price-realised",
    "unmeasurable"), or None when it is neither."""
    w = " ".join(str(word or "").strip().lower().replace("-", " ").replace("_", " ").split())
    for key, said in KINDS.items():
        if w in (key.replace("_", " "), said):
            return key
    return None
