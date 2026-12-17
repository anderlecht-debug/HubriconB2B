#!/usr/bin/env python3
"""A made-up store's files, for testing the inner loop (docs/history/SUPPLY_VARIABILITY.md section 10, steps 6 and 7).

    python3 tools/make_test_data.py --seed 1 --out DIR [--days 180] [--skus 5] [--lead-time 45]
    python3 tools/make_test_data.py --grade DIR

The first form writes a store that does not exist. Nothing in it came from a brand, and
nothing computed from it is a result. The same seed and options always write the same bytes.

    DIR/products.csv            sku, price_usd, unit_cost_usd, typed_lead_time_days
    DIR/sales.csv               date, sku, units_sold, on_hand_end   (on_hand_end 0 = sold out that day)
    DIR/orders.csv              po, sku, placed, sellable, units     (sellable is empty while an order is on its way)
    DIR/held-back/demand.csv    date, sku, units_wanted              (the 30 days after the history)
    DIR/held-back/truth.json    the numbers the store was made from

`DIR/held-back/` is the outcome. A run is given the three files above and never this folder:
the prediction is sealed first (`tools/check_run.py <run> --seal ...`), and only then does
`--grade` read the held-back days. That keeps "predicted before the outcome" true on test
data the same way it has to be true on a brand's.

What the store looks like: each product sells at its own daily rate with a weekly rhythm and
noise. The store reorders the habitual way, from a lead time somebody typed in and "20% extra",
at the speed its own sales report shows. That report counts sold-out days as slow days, so the
store under-orders its best sellers and runs out, which is the fault the agents are there to
find. The supplier's real lead time is longer than the typed one and swings.

The second form prints, as JSON, what the held-back days earned:

    actual_dollars   gross profit over the held-back days if the store never ran out:
                     units wanted x (price - unit cost), summed over products and days
    days             how many days were held back
    censored_days    sold-out days inside the held-back days: always 0, since it is true demand
"""
from __future__ import annotations

import argparse
import csv
import datetime
import json
import math
import random
import sys
from pathlib import Path

HISTORY_ENDS = datetime.date(2026, 10, 31)  # fixed, so a seed always writes the same dates
HELD_BACK_DAYS = 30
BURN_IN_DAYS = 240  # orders placed before the sales history starts are in the order list too
SAFETY_HABIT = 1.2  # the "20% extra" of section 1.2
HELD_BACK = "held-back"
WEEK = (0.92, 0.95, 0.98, 1.0, 1.08, 1.12, 0.95)  # Monday to Sunday


def _rng(seed: int, *stream) -> random.Random:
    """One stream of random numbers per purpose, so adding a column never moves another."""
    return random.Random(":".join(str(part) for part in (seed, *stream)))


def _products(seed: int, skus: int, lead_time: int) -> list[dict]:
    """The made-up catalogue: a rate, a noise level, a price and a cost per product."""
    out = []
    for i in range(skus):
        rng = _rng(seed, "product", i)
        rate = round(math.exp(rng.uniform(math.log(3), math.log(60))), 1)
        price = round(rng.uniform(12, 60), 2)
        out.append({
            "sku": f"P{i + 1:02d}",
            "rate": rate,
            "noise": round(rng.uniform(0.25, 0.55), 2),
            "price_usd": price,
            "unit_cost_usd": round(price * rng.uniform(0.3, 0.6), 2),
            "cycle_days": rng.choice((30, 45, 60)),
            "typed_lead_time_days": lead_time,
        })
    return out


def _wanted(rng: random.Random, rate: float, noise: float, day: datetime.date) -> int:
    """Units shoppers wanted that day, whether or not there was stock."""
    mean = rate * WEEK[day.weekday()]
    spread = max(math.sqrt(mean), noise * mean)
    return max(0, int(round(rng.gauss(mean, spread))))


def _lead_time(rng: random.Random, mean: float, spread: float) -> int:
    """Days from placing an order to being able to sell it. One order in ten is badly late."""
    days = rng.gauss(mean, spread)
    if rng.random() < 0.1:
        days += 0.3 * mean
    return max(3, int(round(days)))


def build(seed: int, days: int = 180, skus: int = 5, lead_time: int = 45) -> dict:
    """The whole made-up store as rows, ready to write."""
    if days < 30 or skus < 1 or lead_time < 3:
        raise ValueError("needs at least 30 days, 1 product and a lead time of 3 days")
    store = _rng(seed, "store")
    true_mean = round(lead_time * store.uniform(1.05, 1.25), 1)
    true_spread = round(true_mean * store.uniform(0.12, 0.28), 1)
    first_day = HISTORY_ENDS - datetime.timedelta(days=days - 1)
    start = first_day - datetime.timedelta(days=BURN_IN_DAYS)
    products = _products(seed, skus, lead_time)
    sales, orders, held_back = [], [], []
    po = 0
    for p in products:
        demand, supply = _rng(seed, "demand", p["sku"]), _rng(seed, "supply", p["sku"])
        on_hand = int(round(p["rate"] * lead_time * 1.5))
        open_orders: list[tuple[datetime.date, int]] = []
        recent: list[int] = []
        day = start
        while day <= HISTORY_ENDS:
            arrived = sum(units for due, units in open_orders if due == day)
            open_orders = [(due, units) for due, units in open_orders if due != day]
            on_hand += arrived
            sold = min(_wanted(demand, p["rate"], p["noise"], day), on_hand)
            on_hand -= sold
            recent = (recent + [sold])[-30:]
            if day >= first_day:
                sales.append({"date": day.isoformat(), "sku": p["sku"], "units_sold": sold, "on_hand_end": on_hand})
            # The habit: the store's own sales speed, the typed lead time, and 20% extra.
            speed = sum(recent) / len(recent)
            position = on_hand + sum(units for _, units in open_orders)
            if position <= speed * lead_time * SAFETY_HABIT:
                units = max(1, int(round(speed * p["cycle_days"])))
                due = day + datetime.timedelta(days=_lead_time(supply, true_mean, true_spread))
                open_orders.append((due, units))
                po += 1
                orders.append({
                    "po": f"PO{po:04d}",
                    "sku": p["sku"],
                    "placed": day.isoformat(),
                    "sellable": due.isoformat() if due <= HISTORY_ENDS else "",
                    "units": units,
                })
            day += datetime.timedelta(days=1)
        for n in range(1, HELD_BACK_DAYS + 1):
            day = HISTORY_ENDS + datetime.timedelta(days=n)
            held_back.append({"date": day.isoformat(), "sku": p["sku"], "units_wanted": _wanted(demand, p["rate"], p["noise"], day)})
    orders.sort(key=lambda o: (o["placed"], o["po"]))
    sales.sort(key=lambda s: (s["date"], s["sku"]))
    held_back.sort(key=lambda s: (s["date"], s["sku"]))
    truth = {
        "made_up": True,
        "seed": seed,
        "days": days,
        "skus": skus,
        "typed_lead_time_days": lead_time,
        "true_lead_time_mean_days": true_mean,
        "true_lead_time_spread_days": true_spread,
        "products": [{k: p[k] for k in ("sku", "rate", "noise", "cycle_days")} for p in products],
    }
    return {
        "products": [{k: p[k] for k in ("sku", "price_usd", "unit_cost_usd", "typed_lead_time_days")} for p in products],
        "sales": sales,
        "orders": orders,
        "held_back": held_back,
        "truth": truth,
    }


def _write_csv(path: Path, rows: list[dict]) -> None:
    with path.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def write(out: Path, seed: int, days: int = 180, skus: int = 5, lead_time: int = 45) -> list[Path]:
    """Write the store under `out` and return the three files a run is given."""
    store = build(seed, days, skus, lead_time)
    (out / HELD_BACK).mkdir(parents=True, exist_ok=True)
    given = []
    for name in ("products", "sales", "orders"):
        _write_csv(out / f"{name}.csv", store[name])
        given.append(out / f"{name}.csv")
    _write_csv(out / HELD_BACK / "demand.csv", store["held_back"])
    (out / HELD_BACK / "truth.json").write_text(json.dumps(store["truth"], indent=2) + "\n", encoding="utf-8")
    return given


def grade(out: Path) -> dict:
    """What the held-back days earned, from the files `write` left under `out`."""
    with (out / "products.csv").open(encoding="utf-8", newline="") as fh:
        margin = {row["sku"]: float(row["price_usd"]) - float(row["unit_cost_usd"]) for row in csv.DictReader(fh)}
    with (out / HELD_BACK / "demand.csv").open(encoding="utf-8", newline="") as fh:
        rows = list(csv.DictReader(fh))
    dollars = sum(int(row["units_wanted"]) * margin[row["sku"]] for row in rows)
    return {"actual_dollars": round(dollars, 2), "days": len({row["date"] for row in rows}), "censored_days": 0}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Write a made-up store's files, or grade its held-back days.")
    parser.add_argument("--seed", type=int, help="which made-up store")
    parser.add_argument("--out", type=Path, help="the folder to write into")
    parser.add_argument("--days", type=int, default=180, help="days of sales history (default 180)")
    parser.add_argument("--skus", type=int, default=5, help="how many products (default 5)")
    parser.add_argument("--lead-time", type=int, default=45, help="the lead time the store typed in, in days (default 45)")
    parser.add_argument("--grade", type=Path, metavar="DIR", help="print what the held-back days of DIR earned")
    args = parser.parse_args(argv)
    if args.grade:
        try:
            print(json.dumps(grade(args.grade), indent=2))
        except (OSError, KeyError, ValueError) as err:
            print(f"make_test_data: cannot grade {args.grade}: {err}", file=sys.stderr)
            return 2
        return 0
    if args.seed is None or args.out is None:
        parser.error("--seed and --out are needed, or --grade DIR")
    try:
        given = write(args.out, args.seed, args.days, args.skus, args.lead_time)
    except ValueError as err:
        print(f"make_test_data: {err}", file=sys.stderr)
        return 2
    for path in given:
        print(path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
