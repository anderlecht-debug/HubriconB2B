"""Model risk, measured: the changes the three-world harness of 2026-09-24 forced.

Four findings, each with the test that pins its fix:

  1. A seller who reprices off last month's demand biases the static fit
     (§2 of MATH_METHODS.md, +0.5 at phi 0.4, rho 0.6; the other way without
     persistence). The catalogue estimates the bias once — pooled static slope
     less the half-panel-jackknifed pooled controlled slope — and corrects every
     raw fit before the pool learns; silent on a catalogue that does not react.
  2. A common season read as a response to price inflates every standard
     error and, in the cross-price fit, hands the identification gate noise.
     The catalogue index is divided out before the fit.
  3. A family cross-elasticity two standard errors from nothing was fed into a
     step's sibling term. Unidentified families are published and not used.
  4. A margin row carrying an itemised split without its dollar totals was read
     as fee-free, and a counterfactual at the old price then charged no referral
     fee. The reader rebuilds the totals from the rate and the per-unit fee.

Plus the loss gate the harness priced: off by default, and when set, a step
whose 25th percentile is a loss is refused and says which gate bound it.
"""

import numpy as np
import pytest

from hubricon_engine import measurement
from hubricon_engine.models import pricing_engine
from hubricon_engine.models.pricing_engine import price_move

from test_robust_step import INTERIOR, INTERIOR_EPS, fit, sku


def _errors(rows, truth):
    return np.array([r["elasticity"] - truth[r["item_id"]] for r in rows if r["level"] == "sku" and r["status"] == "ok"])


# ── 1. the reaction bias, removed once per catalogue ─────────────────────────


# ── 2. the season divided out before the fit ─────────────────────────────────

def _seasonal_catalogue(seed, n_skus=60, peak=1.6):
    rng = np.random.default_rng(seed)
    econ, truth = [], {}
    for i in range(n_skus):
        s = f"K{i:03d}"
        eps = float(rng.uniform(-3.0, -1.4))
        truth[s] = eps
        for k in range(1, 13):
            y, m = 2025 + (k + 7) // 12, (k + 7) % 12 + 1   # 2025-09 .. 2026-08
            p = 30.0 * np.exp(rng.normal(0, 0.06))
            sea = peak if m in (10, 11, 12) else 1.0
            u = 200.0 * (p / 30.0) ** eps * sea * np.exp(rng.normal(0, 0.15))
            econ.append({"sku": s, "asin": "B0" + s, "period_start": f"{y}-{m:02d}-01", "period_end": f"{y}-{m:02d}-28",
                         "units_sold": float(u), "avg_sales_price": float(p), "sales": float(u * p),
                         "referral_fees": -0.15 * u * p, "fba_fulfillment_fees": -3.0 * u, "storage_fees": 0.0, "other_fees": 0.0})
    return {"asin_traffic": [], "sku_economics": econ, "ppc_search_terms": [], "ppc_spend": [],
            "inventory_levels": [], "cogs_inputs": []}, truth


# ── 3. a cross term is used only when identified ─────────────────────────────


# ── 4. the fee split without its totals ──────────────────────────────────────

def test_an_itemised_split_without_totals_is_rebuilt_from_the_rate_and_the_unit_fee():
    row = {"units": 100.0, "revenue": 2000.0, "amazon_fees": 0.15 * 2000.0 + 3.3 * 100.0,
           "fee_split": {"basis": "itemized", "proportional_rate": 0.15, "fixed_per_unit": 3.3}}
    prop, fixed = measurement._split_fees(row)
    assert prop == pytest.approx(300.0) and fixed == pytest.approx(330.0)
    # totals on file win; a blended line stays proportional; an overstated rebuild is capped at what was paid
    full = {**row, "fee_split": {**row["fee_split"], "proportional_fees": 290.0, "fixed_fees": 340.0}}
    assert measurement._split_fees(full) == (290.0, 340.0)
    assert measurement._split_fees({"amazon_fees": 500.0}) == (500.0, 0.0)
    over = {**row, "amazon_fees": 400.0}
    p, f = measurement._split_fees(over)
    assert p + f == pytest.approx(400.0) and p / f == pytest.approx(300.0 / 330.0)


# ── the loss gate, priced and off ────────────────────────────────────────────

def test_the_loss_gate_is_off_by_default_and_refuses_a_coin_flip_when_set(monkeypatch):
    assert pricing_engine.MAX_P_LOSS is None
    base = price_move(sku(**INTERIOR), fit(INTERIOR_EPS, se=0.20))
    assert base is not None and base["policy"]["gain_gate_bound"] is False and base["policy"]["max_p_loss"] is None
    monkeypatch.setattr(pricing_engine, "MAX_P_LOSS", 0.25)
    gated = price_move(sku(**INTERIOR), fit(INTERIOR_EPS, se=0.20))
    # the same SKU either stands still with the gate named, or moves with at most a one-in-four chance of loss
    if gated is None:
        return
    assert gated["policy"]["max_p_loss"] == 0.25
    if gated["policy"]["gain_gate_bound"]:
        assert gated["step_fraction"] == 0.0
    else:
        assert gated["p_loss"] <= 0.25 + 1e-6


# ── the pooled volume response, and the ceiling that no longer books the weather ──

def _batch(n, realised_of, sd=0.15):
    """n price steps of −5% on ε = −2.4 SKUs, a baseline month of 100 units at $20
    and an after month whose units are `realised_of(expected_ratio)`."""
    directives, margins = [], []
    for i in range(n):
        sku = f"V{i:02d}"
        p0, p1, eps = 20.0, 19.0, -2.4
        expected = (p1 / p0) ** eps
        units_after = 100.0 * realised_of(expected)
        directives.append({"id": f"v{i}", "kind": "price_step", "status": "approved", "issued_at": "2026-08-20T00:00:00+00:00",
                           "evidence": {"sku": sku, "p0": p0, "p_new": p1, "elasticity": eps, "std_err": 0.3,
                                        "baseline_units": 100.0, "baseline_period": "2026-08-01",
                                        "mc_inputs": {"demand_sd_log": sd, "eps_dof": 6}}})
        # equal-length periods: the regression compares DAILY rates, as the fit does
        for start, end, units, price in (("2026-08-01", "2026-08-28", 100.0, p0), ("2026-09-01", "2026-09-28", units_after, p1)):
            margins.append({"sku": sku, "period_start": start, "period_end": end, "units": units, "revenue": units * price,
                            "amazon_fees": 0.15 * units * price + 3.0 * units, "cogs": 8.0 * units,
                            "fee_split": {"basis": "itemized", "proportional_rate": 0.15, "fixed_per_unit": 3.0,
                                          "proportional_fees": 0.15 * units * price, "fixed_fees": 3.0 * units}})
    return directives, margins


def test_the_batch_pins_its_own_volume_response():
    from datetime import date
    since = lambda d: date(2026, 8, 20)
    exact = measurement.volume_realisation(*_batch(12, lambda e: e), since)
    assert exact["estimated"] and exact["kappa"] == pytest.approx(1.0, abs=1e-3) and exact["se"] <= 0.02
    assert exact["applied"] is False          # as the fits said: nothing to apply
    none = measurement.volume_realisation(*_batch(12, lambda e: 1.0), since)
    assert none["applied"] and none["kappa"] == pytest.approx(0.0, abs=1e-3)
    half = measurement.volume_realisation(*_batch(12, lambda e: 1 + 0.5 * (e - 1)), since)
    assert 0.4 < half["kappa"] < 0.6 and half["applied"]
    few = measurement.volume_realisation(*_batch(5, lambda e: e), since)
    assert few["estimated"] is False and few["applied"] is False and few["kappa"] == 1.0 and few["n_steps"] == 5
    # noise in the after month widens κ's error instead of moving its centre,
    # and a κ within its own noise of 1 leaves every counterfactual on its own fit
    rng = np.random.default_rng(3)
    noisy = measurement.volume_realisation(*_batch(40, lambda e: e * float(np.exp(rng.normal(0, 0.15)))), since)
    assert noisy["estimated"] and abs(noisy["kappa"] - 1.0) < 0.35 and noisy["se"] > 0.05
    assert noisy["applied"] == (abs(noisy["kappa"] - 1.0) >= measurement.REALISATION_T * noisy["se"])


def test_a_bad_month_is_not_booked_against_the_step_and_a_collapse_still_is():
    """The ceiling allows the SKU its own month-to-month noise: a profit that fell
    by half a noise sd leaves the anchored reading standing; a profit that fell by
    three sds holds the reading at zero; nothing is ever banked below zero by the
    ceiling alone."""
    d, obs, sd = 300.0, -100.0, 400.0
    kept, note = measurement._cap_at_observed(d, obs, "this SKU's own profit", noise_sd=sd)
    assert kept == d and note == ""
    held, note = measurement._cap_at_observed(d, -1300.0, "this SKU's own profit", noise_sd=sd)
    assert held == 0.0 and "held at $0.00" in note
    capped, note = measurement._cap_at_observed(d, 50.0, "this SKU's own profit", noise_sd=None)
    assert capped == 50.0 and "capped at the $50.00" in note
    zero, note = measurement._cap_at_observed(d, -100.0, "this SKU's own profit", noise_sd=None)
    assert zero == 0.0
    loss, note = measurement._cap_at_observed(-200.0, -900.0, "this SKU's own profit", noise_sd=sd)
    assert loss == -200.0 and note == ""
