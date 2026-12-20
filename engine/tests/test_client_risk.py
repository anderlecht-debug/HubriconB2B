"""The client's own risk tolerance and cash buffer, stated rather than assumed."""


from hubricon_engine.models.pricing_engine import RISK_BUDGET_SHARE, price_move

MARGIN = {"sku": "X", "period_start": "2026-07-01", "period_end": "2026-07-28", "units": 300, "revenue": 6000.0,
          "amazon_fees": 1350.0, "cogs": 1500.0, "net_margin": 3000.0}
FIT = {"level": "sku", "item_id": "X", "status": "ok", "elasticity": -2.2, "std_err": 0.35,
       "details": {"ci95": [-3.1, -1.3], "dof": 6, "t_critical": 2.447, "residual_sd_log": 0.2}}
INVENTORY = [{"sku": "X", "daily_velocity_mean": 10.0, "daily_velocity_std": 3.0, "lead_time_days": 30,
              "on_hand_units": 200, "inbound_units": 0, "reorder_qty": 300, "reorder_point": 320}]
CASH_MARGIN = [{**MARGIN, "ad_spend_allocated": 200.0}]


def test_a_lower_share_walks_a_shorter_step_and_the_default_reproduces_todays_numbers():
    default = price_move(MARGIN, FIT)
    same = price_move(MARGIN, FIT, risk_share=None)
    assert same == default and default["policy"]["risk_budget_share"] == RISK_BUDGET_SHARE
    assert default["policy"]["risk_budget_share_basis"] == "default"
    cautious = price_move(MARGIN, FIT, risk_share=0.05)
    bold = price_move(MARGIN, FIT, risk_share=0.30)
    assert cautious["policy"]["risk_budget_share_basis"] == "client"
    steps = [abs(m["step_fraction"]) if m else 0.0 for m in (cautious, default, bold)]
    assert steps[0] <= steps[1] <= steps[2]


