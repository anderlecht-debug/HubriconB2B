"""Excess stock three ways — hold, liquidate, mark down — and the stretch."""

from datetime import date

import numpy as np


TODAY = date(2026, 9, 1)
FIT = {"level": "sku", "item_id": "X", "status": "ok", "elasticity": -2.0, "std_err": 0.2,
       "details": {"ci95": [-2.5, -1.5], "dof": 6, "t_critical": 2.447, "residual_sd_log": 0.15}}


def _draws(n=2000, rate=3.0):
    return (np.full(n, rate), np.full(n, -2.0), np.full(n, 0.15), np.full(n, 1.5))


def test_thinned_draws_have_less_variance_than_independent_poissons():
    rng = np.random.default_rng(0)
    lam = rng.uniform(80, 120, 20000)
    d0 = rng.poisson(lam)
    thinned = rng.binomial(d0, 0.9)
    independent = rng.poisson(lam * 0.9)
    assert np.var(d0 - thinned) < np.var(d0 - independent)


def _econ_row(sku="X", excess=500, rate=3.0, price=20.0, min_price=19.0, aged=120.0, storage=40.0, stockout=0.05):
    return {"sku": sku, "status": "ok", "price": price, "fee_rate": 0.15, "fixed_fee": 1.5, "rate_mean": rate,
            "rate_sd": 0.4, "excess_units": excess, "item_volume_cuft": 0.4, "weighted_age": 200.0,
            "size_tier": "standard", "min_observed_price": min_price, "aged_surcharge_month": aged,
            "storage_next_month": storage, "stockout_probability": stockout, "position": excess + rate * 90}


MARGIN = {"sku": "X", "period_start": "2026-08-01", "period_end": "2026-08-28", "units": 84, "revenue": 1680.0,
          "amazon_fees": 378.0, "cogs": 420.0, "net_margin": 800.0,
          "fee_split": {"basis": "itemized", "proportional_rate": 0.15, "fixed_per_unit": 1.5}}


def _md_row(depth=0.10, gain=(150.0, 600.0, 1100.0), beyond=False):
    return {"sku": "X", "status": "ok", "decision": "markdown", "depth": depth, "p0": 20.0, "p_new": round(20 * (1 - depth), 2),
            "excess_units": 500, "months_to_clear": {"hold": 8.0, "markdown": 3.0},
            "npv": {"hold": {"p50": 5000.0}, "liquidate": {"p50": 1000.0}, f"markdown_{int(depth * 100)}": {"p50": 5600.0}},
            "delta_vs_hold": {"p5": gain[0], "p50": gain[1], "p95": gain[2], "mc_se": {}},
            "delta_vs_liquidate": {"p50": 4600.0}, "delta_p5": gain[0], "delta_p50": gain[1], "delta_p95": gain[2],
            "p_loss": 0.03, "mc_se": {}, "mc_inputs": {"draws": 4000, "seed": 1}, "carry_saving_p50": 800.0,
            "carry_month_now": 160.0, "beyond_observed_range": beyond, "elasticity": -2.0, "std_err": 0.2,
            "ci95": [-2.5, -1.5], "fee_rate": 0.15, "fixed_fee_per_unit": 1.5}


