"""A Shopify seller reads Shopify words (2026-10-01).

Every move printed "Buy Box watched while the step is live", a Shopify markdown
said storage and the aged surcharge were priced in, and a client on both stores
got two notices, two Briefs and a stream of alerts a week with no store named.
Each sentence now comes from channels.py and says only what the code does: a
Shopify step is read on the client's own orders, never watched daily, and a
two-store client is told which store; a one-store client sees no change.
"""

from datetime import datetime

from hubricon_engine import issue, notify

# -- the moves ---------------------------------------------------------------------------

ELASTICITY = [
    {"level": "sku", "item_id": "INELASTIC", "status": "ok", "elasticity": -0.5,
     "std_err": 0.08, "details": {"ci95": [-0.75, -0.25], "dof": 5, "t_critical": 2.571, "residual_sd_log": 0.12}},
    {"level": "sku", "item_id": "RISKY", "status": "ok", "elasticity": -2.0,
     "std_err": 0.144, "details": {"ci95": [-2.4, -1.6], "dof": 5, "t_critical": 2.571, "residual_sd_log": 0.12}},
]
MARGINS = [
    {"sku": "INELASTIC", "period_start": "2026-07-01", "units": 100, "revenue": 10000.0,
     "amazon_fees": 1500.0, "cogs": 2000.0, "net_margin": 2000.0},
    {"sku": "RISKY", "period_start": "2026-07-01", "units": 100, "revenue": 2000.0,
     "amazon_fees": 300.0, "cogs": 500.0, "net_margin": 400.0},
]
MD_FIT = {"level": "sku", "item_id": "X", "status": "ok", "elasticity": -2.0, "std_err": 0.2,
          "details": {"ci95": [-2.5, -1.5], "dof": 6, "t_critical": 2.447, "residual_sd_log": 0.15}}
MD_MARGIN = {"sku": "X", "period_start": "2026-08-01", "period_end": "2026-08-28", "units": 84, "revenue": 1680.0,
             "amazon_fees": 378.0, "cogs": 420.0, "net_margin": 800.0,
             "fee_split": {"basis": "itemized", "proportional_rate": 0.15, "fixed_per_unit": 1.5}}


def _md_row(depth=0.05):
    return {"sku": "X", "status": "ok", "decision": "markdown", "depth": depth, "p0": 20.0,
            "p_new": round(20 * (1 - depth), 2), "excess_units": 500,
            "months_to_clear": {"hold": 8.0, "markdown": 3.0},
            "npv": {"hold": {"p50": 5000.0}, "liquidate": {"p50": 1000.0}, f"markdown_{int(depth * 100)}": {"p50": 5600.0}},
            "delta_vs_hold": {"p5": 150.0, "p50": 600.0, "p95": 1100.0, "mc_se": {}},
            "delta_vs_liquidate": {"p50": 4600.0}, "delta_p5": 150.0, "delta_p50": 600.0, "delta_p95": 1100.0,
            "p_loss": 0.03, "mc_se": {}, "mc_inputs": {"draws": 4000, "seed": 1}, "carry_saving_p50": 800.0,
            "carry_month_now": 160.0, "beyond_observed_range": False, "elasticity": -2.0, "std_err": 0.2,
            "ci95": [-2.5, -1.5], "fee_rate": 0.15, "fixed_fee_per_unit": 1.5}


# -- the report ---------------------------------------------------------------------------


# -- a client on both stores is told which --------------------------------------------------

MOVES = [{"id": "m1", "mandate": "standing", "expected_impact_usd": 400, "action_text": "Move A.",
          "channel": "shopify"},
         {"id": "m2", "mandate": "standing", "expected_impact_usd": 200, "action_text": "Move B.",
          "channel": "shopify"}]
THU = datetime(2026, 10, 8, 9)


def test_a_move_notice_names_its_store_only_for_a_two_store_client():
    assert issue.veto_subject(MOVES, THU) == "2 moves in your account go live Thursday unless you say no — $600 expected"
    assert issue.veto_subject(MOVES, THU, store="Shopify") == \
        "2 moves in your Shopify store go live Thursday unless you say no — $600 expected"
    assert issue.veto_subject(MOVES, THU, store="Amazon").startswith("2 moves in your Amazon account go live")
    assert issue.veto_subject(MOVES[:1], THU, store="Shopify").startswith("1 move in your Shopify store")
    explicit = [{**m, "mandate": "explicit"} for m in MOVES]
    assert issue.veto_subject(explicit, THU, store="Shopify") == "2 Shopify moves waiting for your yes — $600 expected"
    one, _ = notify.directive_email_body({"contact_name": "Dana", "platform": "shopify"}, MOVES, THU, "https://x/p")
    both, _ = notify.directive_email_body({"contact_name": "Dana", "platform": "both"}, MOVES, THU, "https://x/p")
    assert "Here is what we plan to do next, and what each one is worth." in one
    assert "Here is what we plan to do next in your Shopify store, and what each one is worth." in both


def test_issue_drafts_puts_the_store_in_the_subject(monkeypatch):
    from fakedb import FakeDB
    sent = []
    monkeypatch.setattr(notify, "email_configured", lambda: True)
    monkeypatch.setattr(notify, "send_email", lambda to, subject, text, html=None, **k: sent.append(subject) or True)
    client = {"id": "c1", "contact_email": "dana@acme.com", "contact_name": "Dana", "platform": "both",
              "status": "active", "retainer_started_at": "2026-09-01T00:00:00Z"}
    db = FakeDB(clients=[dict(client)], mandates=[], directives=[
        {**m, "client_id": "c1", "status": "draft", "module": "pricing", "kind": "price_step"} for m in MOVES],
        record_seals=[], record_months=[], recovery_claims=[], invoices=[])
    res = issue.issue_drafts(db, client, "shopify", "https://x/p", send=True)
    assert res["issued"] == 2 and sent and sent[0].startswith("2 moves in your Shopify store go live")


