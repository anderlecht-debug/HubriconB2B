"""The harness above the measurement pass: were the promises calibrated?

measurement.py answers "did this move earn what we said" one directive at a time.
This answers the question that only exists over many of them — is the dollar
figure the engine attaches to a directive an honest forecast, or does it
systematically over-promise — and it answers it by replay, against the client's
own later exports, with no model in the loop.

No real client history exists in this repository, so these tests build one. The
harness is the deliverable; the numbers it reports on a real client arrive when
that client's second export does, and until then it reports pending rather than a
ratio computed on nothing.
"""


from hubricon_engine import replay

FEE_RATE, FIXED_FEE, UNIT_COST, BASE = 0.15, 1.50, 5.00, 20.0


def _period(i: int, length: int = 28) -> tuple[str, str]:
    """(start, end) for the i-th period, 1-indexed, rolling into the next year.

    Fixtures used to write f"2026-{i:02d}-01" directly, which produces month 13
    past a year of history. Nothing caught it until elasticity._fit began reading
    period_end to normalise units by period length (2026-09-12) — a real export
    never has a thirteenth month."""
    year, month = 2026 + (i - 1) // 12, (i - 1) % 12 + 1
    return f"{year}-{month:02d}-01", f"{year}-{month:02d}-{length:02d}"


def _econ_rows(sku, prices, units, start_month=1):
    rows = []
    for i, (p, u) in enumerate(zip(prices, units), start=start_month):
        revenue = float(p) * float(u)
        rows.append({
            "sku": sku, "asin": "B0" + sku,
            "period_start": _period(i)[0], "period_end": _period(i)[1],
            "units_sold": float(u), "avg_sales_price": float(p), "sales": revenue,
            "referral_fees": -FEE_RATE * revenue,
            "fba_fulfillment_fees": -FIXED_FEE * float(u),
            "storage_fees": 0.0, "other_fees": 0.0, "net_proceeds": revenue,
        })
    return rows


def _data(econ, cogs_skus):
    return {"asin_traffic": [], "sku_economics": econ, "ppc_search_terms": [],
            "ppc_spend": [], "inventory_levels": [],
            "cogs_inputs": [{"sku": s, "asin": "B0" + s, "unit_cost_usd": UNIT_COST,
                             "supplier_lead_time_days": 40} for s in cogs_skus],
            "settlement_transactions": []}


# ── promise integrity: can the blob be rebuilt? ───────────────────────────


def test_a_kind_nothing_is_banked_on_is_not_audited_as_a_failure():
    check = replay.completeness({"kind": "conversion_watch", "evidence": {}})
    assert check["checked"] is False
    assert "nothing is banked" in check["reason"]


# ── the harness, end to end ───────────────────────────────────────────────


# ── pending is an answer ──────────────────────────────────────────────────

def test_no_history_reports_pending_and_not_a_ratio():
    card = replay.score([])
    assert card["status"] == "pending"
    assert card["calibrated"] is None
    assert card["realisation_ratio"] is None
    assert str(replay.MIN_SCORED_FOR_CALIBRATION) in card["note"]
    assert "does not report a ratio" in card["note"]


def test_too_little_history_reports_pending_and_still_shows_what_exists():
    """A client with three measured moves sees their three. They do not see a
    calibration claim computed on three."""
    directives = [{"kind": "price_step", "dedupe_key": f"k{i}",
                   "expected_impact_usd": 100.0, "measured_impact_usd": 80.0,
                   "evidence": {"delta_p5": 10.0, "delta_p95": 200.0,
                                "sku": "A", "p0": 20.0, "p_new": 19.0,
                                "elasticity": -2.0, "ci95": [-2.4, -1.6],
                                "baseline_units": 100, "baseline_revenue": 2000.0,
                                "baseline_period": "2026-07-01"}}
                  for i in range(3)]
    card = replay.score(directives)
    assert card["status"] == "pending"
    assert card["n_scored"] == 3
    assert card["measured_total"] == 240.0        # what exists is still reported
    assert card["band_coverage"] == 1.0


def test_the_render_is_readable_without_the_payload():
    card = replay.score([])
    text = replay.render(card)
    assert "Replay:" in text and "pending" in text
    assert "evidence rebuildable" in text
