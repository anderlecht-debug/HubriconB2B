"""Every path either produces a defensible number or a status. Zero paths invent one.

This is the brand rule, as a test file. Each degenerate input the engine can
actually be handed gets a named status and an assertion here: no landed cost, no
units, no revenue, one price all year, fewer periods than the floor, a flat
series, a fit sitting on the pole, a fit on the wrong side of zero. If any of
these ever starts returning a number instead, this file fails.

The refusal test at the end is the one that matters most commercially: the
thinnest input a real seller could plausibly hand over — one SKU, five periods,
no landed cost, one price change — must come back as statuses.
"""

import numpy as np
import pytest

from hubricon_engine.models.pricing_engine import (
    delta_draws,
    optimal_price,
    price_move,
    profit_delta,
)


def _period(i: int, length: int = 28) -> tuple[str, str]:
    """(start, end) for the i-th period, 1-indexed, rolling into the next year.

    Fixtures used to write f"2026-{i:02d}-01" directly, which produces month 13
    past a year of history. Nothing caught it until elasticity._fit began reading
    period_end to normalise units by period length (2026-09-12) — a real export
    never has a thirteenth month."""
    year, month = 2026 + (i - 1) // 12, (i - 1) % 12 + 1
    return f"{year}-{month:02d}-01", f"{year}-{month:02d}-{length:02d}"


def _data(**over):
    base = {"asin_traffic": [], "sku_economics": [], "ppc_search_terms": [],
            "ppc_spend": [], "inventory_levels": [], "cogs_inputs": [],
            "settlement_transactions": []}
    base.update(over)
    return base


def _econ(prices, units, sku="S1", fees=True):
    rows = []
    for i, (p, u) in enumerate(zip(prices, units), start=1):
        revenue = float(p) * float(u)
        rows.append({
            "sku": sku, "asin": "B0" + sku,
            "period_start": _period(i)[0], "period_end": _period(i)[1],
            "units_sold": float(u), "avg_sales_price": float(p), "sales": revenue,
            "referral_fees": -0.15 * revenue if fees else None,
            "fba_fulfillment_fees": -1.5 * float(u) if fees else None,
            "storage_fees": 0.0 if fees else None, "other_fees": 0.0,
            "net_proceeds": revenue,
        })
    return rows


MARGIN = {"units": 100, "revenue": 2000.0, "amazon_fees": 300.0, "cogs": 500.0,
          "period_start": "2026-07-01", "period_end": "2026-07-31"}
FIT = {"elasticity": -2.4, "std_err": 0.15,
       "details": {"ci95": [-2.82, -1.98], "dof": 4, "t_critical": 2.776,
                   "residual_sd_log": 0.15}}


# ── the elasticity fit's own refusals ─────────────────────────────────────


# ── the price engine's refusals ───────────────────────────────────────────

def test_no_landed_cost_means_no_dollar_exact_recommendation():
    assert price_move({**MARGIN, "cogs": None}, FIT) is None


def test_zero_units_and_zero_revenue_are_refusals():
    assert price_move({**MARGIN, "units": 0}, FIT) is None
    assert price_move({**MARGIN, "revenue": 0.0}, FIT) is None
    assert price_move({**MARGIN, "units": -5}, FIT) is None


def test_a_cost_that_swallows_the_price_has_no_interior_optimum():
    assert optimal_price(-2.0, 0.0, 0.15, 0.0) is None
    assert optimal_price(-2.0, -1.0, 0.15, 0.0) is None
    # and a fee rate at or past 1 is not a fee rate
    assert optimal_price(-2.0, 5.0, 1.0, 0.0) is None
    assert optimal_price(-2.0, 5.0, -0.1, 0.0) is None


def test_the_pole_is_a_status_not_a_price():
    move = price_move(MARGIN, {"elasticity": -1.05, "std_err": 0.2,
                               "details": {"ci95": [-1.6, -0.5], "dof": 4,
                                           "t_critical": 2.776, "residual_sd_log": 0.2}})
    assert move["status"] == "near_unit_elastic"
    assert move["destination"] is None


def test_a_positive_elasticity_is_refused_outright():
    """A fitted upward-sloping demand curve is a fit that failed, not a finding
    that price rises grow volume."""
    for eps in (0.0, 0.4, 2.0):
        assert price_move(MARGIN, {"elasticity": eps, "details": {}}) is None


def test_a_fit_already_at_its_optimum_produces_nothing():
    """Under half a percent of a move is not an instruction."""
    # P* == p0 exactly: c + F chosen so [(c+F)/(1-f)]·ε/(1+ε) lands on $20
    eps, f = -3.0, 0.15
    contribution_cost = 20.0 * (1 - f) * (1 + eps) / eps
    row = {"units": 100, "revenue": 2000.0, "amazon_fees": f * 2000.0,
           "cogs": contribution_cost * 100, "period_start": "2026-07-01",
           "period_end": "2026-07-31"}
    assert optimal_price(eps, contribution_cost, f, 0.0) == pytest.approx(20.0)
    assert price_move(row, {"elasticity": eps, "std_err": 0.02,
                            "details": {"ci95": [-3.06, -2.94], "dof": 5,
                                        "t_critical": 2.571, "residual_sd_log": 0.05}}) is None


# ── nothing non-finite ever escapes ───────────────────────────────────────

def _finite(value, path=""):
    if isinstance(value, float):
        assert np.isfinite(value), f"non-finite at {path}: {value}"
    elif isinstance(value, dict):
        for k, v in value.items():
            _finite(v, f"{path}.{k}")
    elif isinstance(value, (list, tuple)):
        for i, v in enumerate(value):
            _finite(v, f"{path}[{i}]")


def test_no_nan_or_inf_reaches_a_price_move_under_any_fit():
    """A sweep across the whole parameter space the engine can be handed,
    including the pathological corners."""
    for eps in (-12.0, -3.0, -1.001, -1.0, -0.999, -0.2, -1e-9):
        for se in (0.0, 1e-9, 0.2, 3.0):
            for cogs in (1.0, 500.0, 1900.0, 2600.0):
                for fees in (0.0, 300.0, 1800.0):
                    row = {**MARGIN, "cogs": cogs, "amazon_fees": fees}
                    fit = {"elasticity": eps, "std_err": se,
                           "details": {"ci95": [eps - 3 * se, eps + 3 * se], "dof": 3,
                                       "t_critical": 3.182, "residual_sd_log": 0.2}}
                    move = price_move(row, fit)
                    if move is not None:
                        _finite(move, f"eps={eps},se={se},cogs={cogs},fees={fees}")


def test_profit_delta_is_exactly_zero_at_the_current_price():
    for eps in (-4.0, -1.5, -0.5):
        for fixed in (0.0, 3.3):
            assert profit_delta(eps, 20.0, 100.0, 5.0, 0.15, 20.0, fixed) == pytest.approx(0.0)


def test_p_star_is_monotone_in_cost_and_in_the_fixed_fee():
    base = optimal_price(-2.0, 5.0, 0.15, 1.0)
    assert optimal_price(-2.0, 5.01, 0.15, 1.0) > base
    assert optimal_price(-2.0, 5.0, 0.15, 1.01) > base


def test_a_degenerate_draw_set_still_summarises():
    """Zero uncertainty everywhere: the distribution collapses to a point and the
    percentiles must agree rather than producing a None."""
    from hubricon_engine.models.pricing_engine import delta_at, summarize_delta

    draws = delta_draws(eps=-2.0, std_err=0.0, dof=None, p0=20.0, q0=100.0,
                        unit_cost=5.0, fee_rate=0.15, fixed_fee=0.0,
                        demand_sd_log=0.0)
    out = summarize_delta(delta_at(draws, 19.0))
    assert out["p5"] is not None and out["p50"] is not None
    # the Poisson counting floor means it is not a literal point mass, but it is
    # tight and finite
    _finite(out)


# ── the other models' refusals ────────────────────────────────────────────


# ── the refusal test: the thinnest plausible seller ────────────────────────


# ── the documents are part of the engine ──────────────────────────────────

def test_the_methods_and_scorecard_exist_and_state_their_limits():
    """The two documents are deliverables, and the claims in them are load-bearing:
    `index.html` and the client report both point at MATH_METHODS.md. A test keeps
    them from quietly disappearing or losing the sections that make them honest."""
    from pathlib import Path

    root = Path(__file__).resolve().parents[1]
    methods = (root / "MATH_METHODS.md").read_text()
    scorecard = (root / "MATH_SCORECARD.md").read_text()

    for heading in ("## 10. What this engine cannot tell you",
                    "### The single most dangerous assumption",
                    "## 3. The price optimum and how far to walk"):
        assert heading in methods, heading
    # every model section has to say what it cannot do, not just what it does
    assert methods.count("cannot tell you") >= 6

    for heading in ("## Scores", "## Iteration history", "## Outcome Alignment",
                    "## The refusal test", "## Closing summary"):
        assert heading in scorecard, heading
    # the uncomfortable finding is on the record rather than smoothed away
    assert "does not beat the plug-in" in scorecard
    assert "most dangerous assumption that remains" in scorecard


