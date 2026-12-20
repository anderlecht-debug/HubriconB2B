"""BG/NBD and Gamma–Gamma on a store that knows its customers, and what they
do to the allowable cost of acquiring one."""

from datetime import date, timedelta

import numpy as np

from hubricon_engine.models import ad_efficiency


def _customers(n=2000, r=0.6, alpha=8.0, a=0.8, b=3.0, weeks=78, seed=1, p=6.0, q=4.0, gamma=40.0):
    """Orders simulated from the BG/NBD + Gamma–Gamma story: a Poisson buying
    rate per customer, a dropout coin after each purchase, Gamma order values."""
    rng = np.random.default_rng(seed)
    end = date(2026, 9, 1)
    orders = []
    for i in range(n):
        lam = rng.gamma(r, 1 / alpha)
        drop = rng.beta(a, b)
        nu = rng.gamma(q, 1 / gamma)
        first = end - timedelta(weeks=float(rng.uniform(4, weeks)))
        t = first
        k = 0
        alive = True
        while alive:
            value = rng.gamma(p, 1 / nu)
            orders.append({"customer_key": f"c{i}", "order_name": f"#{i}-{k}", "order_date": t.isoformat(),
                           "revenue": round(float(value), 2), "units": 1})
            k += 1
            if rng.random() < drop:
                alive = False
                break
            gap = min(float(rng.exponential(7.0 / max(lam, 1e-6))), 3650.0)
            t = t + timedelta(days=gap)
            if t > end:
                break
    return orders


def test_a_calibrated_multiplier_moves_the_break_even_and_an_uncalibrated_one_does_not():
    rng = np.random.default_rng(2)
    spend = np.linspace(10, 300, 12)
    sales = 1000 * spend / (50 + spend) + rng.normal(0, 8, 12)
    ppc = [{"campaign_name": "C", "campaign_id": "C", "spend": float(s), "sales": float(v),
            "report_date": f"2026-08-{i + 1:02d}"} for i, (s, v) in enumerate(zip(spend, sales))]
    data = {"asin_traffic": [], "sku_economics": [], "ppc_search_terms": [], "ppc_spend": ppc,
            "inventory_levels": [], "cogs_inputs": []}
    plain = ad_efficiency.run(data, avg_margin=0.35)[0]
    with_clv = ad_efficiency.run(data, avg_margin=0.35, clv_multiplier=2.0, clv_basis="calibrated")[0]
    # a customer worth two orders halves the marginal return an ad needs: the
    # break-even spend rises
    assert with_clv["breakeven_spend"] > plain["breakeven_spend"]
    assert with_clv["breakeven_spend_attributed"] == plain["breakeven_spend"]
    assert with_clv["details"]["clv_multiplier"] == 2.0
    unc = ad_efficiency.run(data, avg_margin=0.35, clv_multiplier=2.0, clv_basis=None)[0]
    assert unc["breakeven_spend"] == plain["breakeven_spend"]


