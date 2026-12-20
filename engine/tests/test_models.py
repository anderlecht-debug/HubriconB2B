import numpy as np
import pytest

from hubricon_engine.models import ad_efficiency


def _period(i: int, length: int = 28) -> tuple[str, str]:
    """(start, end) for the i-th period, 1-indexed, rolling into the next year.

    Fixtures used to write f"2026-{i:02d}-01" directly, which produces month 13
    past a year of history. Nothing caught it until elasticity._fit began reading
    period_end to normalise units by period length (2026-09-12) — a real export
    never has a thirteenth month."""
    year, month = 2026 + (i - 1) // 12, (i - 1) % 12 + 1
    return f"{year}-{month:02d}-01", f"{year}-{month:02d}-{length:02d}"


def _month(i: int) -> tuple[str, str]:
    return _period(i)[0], _period(i)[1]


def _econ_rows(prices, units, sku="S1"):
    rows = []
    for i, (p, u) in enumerate(zip(prices, units), start=1):
        start, end = _month(i)
        rows.append({
            "sku": sku, "asin": "B0TEST", "period_start": start, "period_end": end,
            "units_sold": u, "avg_sales_price": p, "sales": p * u,
            "referral_fees": 0, "fba_fulfillment_fees": 0, "storage_fees": 0,
            "other_fees": 0, "net_proceeds": p * u,
        })
    return rows


def _data(**overrides):
    base = {
        "asin_traffic": [], "sku_economics": [], "ppc_search_terms": [],
        "ppc_spend": [], "inventory_levels": [], "cogs_inputs": [],
    }
    base.update(overrides)
    return base


# ── elasticity ────────────────────────────────────────────────────────────


def _traffic_rows(prices, units, sessions):
    rows = []
    for i, (p, u, s) in enumerate(zip(prices, units, sessions), start=1):
        start, end = _month(i)
        rows.append({
            "child_asin": "B0TEST", "parent_asin": None, "period_start": start, "period_end": end,
            "units_ordered": u, "ordered_product_sales": p * u, "sessions": s,
        })
    return rows


# ── ad efficiency ─────────────────────────────────────────────────────────

def test_hill_fit_recovers_parameters():
    a, k, h = 1000.0, 50.0, 1.2
    spend = np.array([10, 25, 40, 60, 90, 130, 170, 200], dtype=float)
    sales = a * spend**h / (k**h + spend**h)
    model, params = ad_efficiency._fit_curve(spend, sales)
    assert model == "hill"
    assert params[0] == pytest.approx(a, rel=0.05)
    assert params[1] == pytest.approx(k, rel=0.10)


def test_marginal_roas_decreases_and_breakeven_found():
    params = (1000.0, 50.0, 1.2)
    m_low = ad_efficiency._marginal("hill", params, 20.0)
    m_high = ad_efficiency._marginal("hill", params, 150.0)
    assert m_low > m_high  # diminishing returns
    breakeven = ad_efficiency._breakeven("hill", params, 200.0, threshold=1.0)
    assert breakeven is not None
    assert ad_efficiency._marginal("hill", params, breakeven) == pytest.approx(1.0, abs=0.15)


def test_sparse_campaign_reported_not_fitted():
    ppc = [{"campaign_name": "Tiny", "campaign_id": "Tiny", "spend": 10.0, "sales": 30.0,
            "report_date": "2026-08-01"}]
    results = ad_efficiency.run(_data(ppc_spend=ppc))
    assert results[0]["status"] == "insufficient_data"


def test_bleed_terms_flagged():
    terms = [
        {"campaign_name": "C", "period_start": "2026-07-01", "period_end": "2026-07-31",
         "search_term": "wasted term", "spend": 80.0, "sales_7d": 0.0, "clicks": 40},
        {"campaign_name": "C", "period_start": "2026-07-01", "period_end": "2026-07-31",
         "search_term": "good term", "spend": 90.0, "sales_7d": 400.0, "clicks": 50},
    ]
    results = ad_efficiency.run(_data(ppc_search_terms=terms))
    bleed = results[0]["bleed_terms"]
    assert [b["search_term"] for b in bleed] == ["wasted term"]


# ── inventory ─────────────────────────────────────────────────────────────

def _inventory_data(lead_days: int):
    return _data(
        sku_economics=_econ_rows([20.0] * 3, [300, 300, 300]),
        inventory_levels=[{
            "sku": "S1", "snapshot_date": "2026-08-01",
            "fulfillable_quantity": 400, "inbound_quantity": 0,
        }],
        cogs_inputs=[{
            "sku": "S1", "asin": "B0TEST", "unit_cost_usd": 5.0,
            "supplier_lead_time_days": lead_days,
        }],
    )


# ── margin ────────────────────────────────────────────────────────────────


