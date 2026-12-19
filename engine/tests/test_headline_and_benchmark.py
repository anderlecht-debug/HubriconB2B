"""The headline number with a range, and the client against the book."""

from datetime import date

import numpy as np
import pytest


from hubricon_engine import narrate, value

CLIENT = {"id": "c1", "company_name": "Acme", "monthly_fee_usd": 6000.0, "free_months": 0,
          "retainer_started_at": "2026-06-01T00:00:00+00:00"}


def _step(i, usd, p5, p95, attribution="attributable"):
    return {"id": f"d{i}", "kind": "price_step", "status": "done", "measured_impact_usd": usd, "attribution": attribution,
            "expected_impact_usd": usd * 1.2, "executed_at": "2026-07-01T00:00:00+00:00",
            "evidence": {"sku": f"S{i}", "after": {"measured_distribution": {"p5": p5, "p95": p95}}}}


def test_the_headline_carries_a_band_when_most_of_the_dollars_have_one():
    ds = [_step(1, 400.0, 100.0, 900.0), _step(2, 300.0, 50.0, 700.0),
          {"id": "r", "kind": "recovery_filing", "status": "done", "measured_impact_usd": 200.0, "attribution": "direct",
           "expected_impact_usd": 150.0, "executed_at": "2026-07-01T00:00:00+00:00", "evidence": {}}]
    ledger = value.compute(CLIENT, ds, [], [], today=date(2026, 9, 1))
    assert ledger["value_total"] == 900.0
    assert ledger["value_p5"] == pytest.approx(150.0 + 200.0) and ledger["value_p95"] == pytest.approx(1600.0 + 200.0)
    assert ledger["value_interval_basis"]["banded_share_of_measured"] == pytest.approx(700 / 900, abs=1e-4)
    measured = value.proven_from(CLIENT, ledger, [], date(2026, 9, 1))
    line = value.record_line(ledger, measured)
    assert "(range $350–$1,800)" in line
    facts = narrate.build_facts("Acme", "Ann", None, [], [], 900.0, 3, 1, value=ledger, proven=measured)
    assert facts["value_range"]["value"] == "$350 to $1,800"
    # The band belongs to the measured figure: once a month has closed it is not printed.
    months = value.proven_from(CLIENT, ledger, [{"month_index": 0, "month_end": "2026-08-31",
                                                 "attributed_usd": 700.0, "moves": []}], date(2026, 9, 1))
    assert "(range" not in value.record_line(ledger, months)
    assert "value_range" not in narrate.build_facts("Acme", "Ann", None, [], [], 0, 0, 1, value=ledger, proven=months)
    # recoveries only: a point, and the basis says no dollar carried a band
    only = value.compute(CLIENT, [ds[2]], [], [], today=date(2026, 9, 1))
    assert only["value_p5"] == only["value_p95"] == only["value_total"]
    assert only["value_interval_basis"]["banded_share_of_measured"] == 0.0
    assert "(range" not in value.record_line(only, value.proven_from(CLIENT, only, [], date(2026, 9, 1)))
    assert "value_range" not in narrate.build_facts("Acme", "Ann", None, [], [], 200.0, 1, 1, value=only)


def _ratios(seed):
    rng = np.random.default_rng(seed)
    return {"tacos": float(rng.uniform(0.05, 0.35)), "net_margin_pct": float(rng.uniform(0.02, 0.25)),
            "stockout_share": float(rng.uniform(0.0, 0.5)), "fee_bleed_share": float(rng.uniform(0.0, 0.05)),
            "realisation_ratio": float(rng.uniform(0.3, 1.3))}


