"""The one list of grades a measured dollar can carry, in the words the proof prints.

The red team (29 Nov 2026, R9): the pages named three kinds of grade (direct,
price realised, forecast check), the attribution block four (direct, isolated,
attributable, unmeasurable), and `hubricon measure` stamped every number typed
by hand `direct`, the strongest kind, counted in full. This is the one list. The
engine writes a grade only as a key from it (directives.attribution, and the
measured entry's `grade` on the Seal, which prints its word), and a grade typed
by hand names its kind (`hubricon measure --kind`, required).

  key             the proof says     what it rests on
  direct          direct              the platform's or the bank's own statement shows the money
                                      moved: a charge stopped or fell on the next statement, a
                                      reimbursement paid
  price_realised  price realised      the price paid and the jobs done, on the owner's own invoices
                                      (the invoices upload) or the prices and job counts he sends:
                                      the 6 weeks after the change against the 6 weeks before. The
                                      season is not taken out (WINDOW below)
  forecast_check  forecast check      the owner's own later numbers landed inside or outside the
                                      sealed range: a check of the call, not dollars separated
                                      from everything else that moved
  isolated        isolated            the exact line the move named, against that line's own level
                                      before the change, times the volume actually sold: a card-fee
                                      rate change is graded on the rate (fees over card sales) on
                                      the next statement times card sales, never on the fee alone
  attributable    attributable        a stated counterfactual, at the least favourable end of the
                                      model's own range
  none            unmeasurable        the move cannot be separated from everything else: nothing
                                      is counted, and the proof says so

The first three graded the hand-made moves an operator once sealed (what he
charged was graded "price realised", what he paid "direct"), and a card-fee
rate was graded "isolated" (red team R10). Those moves were taken out on
2026-12-20; the kinds stay so the seals made before still read. The last
three are recorded by hand or by the owner app's reading of a list. HAND says what the
number typed by hand is for each kind; the note on the proof repeats it. directives.attribution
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

# The price grade's comparison window (red team R8). The invoices upload asks
# for the last 12 months (lib/intake.js), so the same weeks a year before the
# 6 weeks after a raise sit at or past the oldest line it holds: a year-earlier
# comparison is not something the files reliably support. The grade compares
# the 6 weeks after the change with the 6 weeks before, and says the season is
# not taken out, so a busy or slow time of year moves it too.
WINDOW_WEEKS = 6
WINDOW = (f"the {WINDOW_WEEKS} weeks after the change against the {WINDOW_WEEKS} weeks before, with the season "
          f"not taken out: a busier or slower time of year moves the grade too")

MEANS: dict[str, str] = {
    "direct": "the platform's or the bank's own statement shows the money moved",
    "price_realised": f"the price paid and the jobs done on his invoices, {WINDOW}",
    "forecast_check": "your own later numbers, inside or outside the sealed range",
    "isolated": "the exact line the move named, against its own level before the change: a card-fee rate "
                "change is the rate on the next statement times card sales",
    "attributable": "a stated counterfactual, at the least favourable end of the model's range",
    "none": "it cannot be separated from everything else, so nothing is counted",
}

# What the number typed with `hubricon measure --impact N --kind K` is, per
# kind: the founder works it out this way, and the note on the proof says so.
HAND: dict[str, str] = {
    "direct": "the dollars the next statement or the platform shows stopped or paid, counted in full",
    "price_realised": f"the new price paid less the old, times the jobs done at it, from the invoices in the "
                      f"{WINDOW_WEEKS} weeks after the change against the invoices in the {WINDOW_WEEKS} weeks "
                      f"before; jobs that went away count against it, and the season is not taken out, so a "
                      f"busier or slower time of year moves it too",
    "forecast_check": "the dollars his own later numbers show, set beside the sealed range: inside or outside it",
    "isolated": "the change on the line named, times the volume actually sold: for card fees, the old "
                "effective rate (fees over card sales) less the new, times card sales on the next statement, "
                "so a slow month is never counted as a saving",
    "attributable": "the result against the stated counterfactual, at the least favourable end of the range",
    "none": "nothing: the move could not be separated from everything else",
}

# The three the hand-made moves were graded by (taken out 2026-12-20; kept so
# the seals made before still read).
REFEREE = ("direct", "price_realised", "forecast_check")
# A call names how it will be graded: any kind but unmeasurable, which is a
# verdict found afterwards, never a plan.
CALLABLE = tuple(k for k in KINDS if k != "none")

MIGRATION = "20261129000002_referee_calls.sql"


def label(kind: str | None) -> str:
    """The word the proof prints for a stored key."""
    return KINDS.get(kind or "", kind or "unrecorded")


def parse(word) -> str | None:
    """A key from a key or the proof's word ("price realised", "price-realised",
    "unmeasurable"), or None when it is neither."""
    w = " ".join(str(word or "").strip().lower().replace("-", " ").replace("_", " ").split())
    for key, said in KINDS.items():
        if w in (key.replace("_", " "), said):
            return key
    return None
