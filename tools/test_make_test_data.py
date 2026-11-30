#!/usr/bin/env python3
"""Tests for the made-up store the inner loop is tested on (tools/make_test_data.py).

    python3 -m unittest discover -s tools -p 'test_*.py'

Nothing here is a brand's data, and nothing computed from it is a result.
"""
from __future__ import annotations

import csv
import datetime
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import make_test_data  # noqa: E402
import new_run  # noqa: E402
from test_run_log import Case, quiet  # noqa: E402


def rows(path: Path) -> list[dict]:
    with path.open(encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh))


def day(text: str) -> datetime.date:
    return datetime.date.fromisoformat(text)


class MakeTestData(Case):
    def store(self, name: str = "s1", seed: int = 1, **options) -> Path:
        out = self.tmp / name
        make_test_data.write(out, seed, **options)
        return out

    def files(self, out: Path) -> dict[str, bytes]:
        return {p.relative_to(out).as_posix(): p.read_bytes() for p in sorted(out.rglob("*")) if p.is_file()}

    def test_the_same_seed_writes_the_same_bytes(self):
        self.assertEqual(self.files(self.store("a")), self.files(self.store("b")))

    def test_another_seed_writes_another_store(self):
        self.assertNotEqual(self.files(self.store("a"))["sales.csv"], self.files(self.store("b", seed=2))["sales.csv"])

    def test_a_run_is_given_three_files_and_the_outcome_is_kept_apart(self):
        out = self.tmp / "s1"
        given = make_test_data.write(out, 1)
        self.assertEqual([p.name for p in given], ["products.csv", "sales.csv", "orders.csv"])
        self.assertEqual(sorted(self.files(out)), ["held-back/demand.csv", "held-back/truth.json", "orders.csv", "products.csv", "sales.csv"])
        self.assertTrue(all(p.parent == out for p in given))

    def test_the_run_log_accepts_the_files(self):
        given = make_test_data.write(self.tmp / "s1", 1)
        folder = new_run.create(self.root, "t001", "made-up", "When to order again?", given, "tools/make_test_data.py --seed 1 (made-up)", "a1", "2026-11-20")
        self.assertEqual(len(list((folder / "inputs").iterdir())), 3)

    def test_the_history_ends_where_the_held_back_days_start(self):
        out = self.store(days=90)
        sales, held = rows(out / "sales.csv"), rows(out / "held-back" / "demand.csv")
        self.assertEqual(max(day(r["date"]) for r in sales), make_test_data.HISTORY_ENDS)
        self.assertEqual(len({r["date"] for r in sales}), 90)
        self.assertEqual(min(day(r["date"]) for r in held), make_test_data.HISTORY_ENDS + datetime.timedelta(days=1))
        self.assertEqual(len({r["date"] for r in held}), make_test_data.HELD_BACK_DAYS)

    def test_the_store_runs_out_which_is_the_fault_to_find(self):
        sales = rows(self.store() / "sales.csv")
        sold_out = [r for r in sales if int(r["on_hand_end"]) == 0]
        self.assertTrue(sold_out)
        self.assertTrue(all(int(r["units_sold"]) >= 0 and int(r["on_hand_end"]) >= 0 for r in sales))

    def test_an_order_on_its_way_has_no_sellable_date(self):
        orders = rows(self.store() / "orders.csv")
        arrived = [o for o in orders if o["sellable"]]
        self.assertTrue(arrived)
        self.assertTrue(any(not o["sellable"] for o in orders))
        self.assertTrue(all(day(o["placed"]) < day(o["sellable"]) <= make_test_data.HISTORY_ENDS for o in arrived))
        self.assertEqual(len({o["po"] for o in orders}), len(orders))

    def test_the_real_lead_time_is_longer_than_the_typed_one(self):
        out = self.store()
        truth = json.loads((out / "held-back" / "truth.json").read_text(encoding="utf-8"))
        self.assertTrue(truth["made_up"])
        self.assertGreater(truth["true_lead_time_mean_days"], truth["typed_lead_time_days"])
        self.assertEqual({r["typed_lead_time_days"] for r in rows(out / "products.csv")}, {"45"})

    def test_the_grade_is_the_margin_on_what_shoppers_wanted(self):
        out = self.store(skus=3)
        margin = {r["sku"]: float(r["price_usd"]) - float(r["unit_cost_usd"]) for r in rows(out / "products.csv")}
        wanted = sum(int(r["units_wanted"]) * margin[r["sku"]] for r in rows(out / "held-back" / "demand.csv"))
        graded = make_test_data.grade(out)
        self.assertEqual(graded, {"actual_dollars": round(wanted, 2), "days": 30, "censored_days": 0})
        code, printed, _ = quiet(make_test_data.main, ["--grade", str(out)])
        self.assertEqual((code, json.loads(printed)), (0, graded))

    def test_the_command_prints_the_three_files(self):
        out = self.tmp / "s2"
        code, printed, _ = quiet(make_test_data.main, ["--seed", "2", "--out", str(out), "--days", "75", "--skus", "4", "--lead-time", "21"])
        self.assertEqual(code, 0)
        self.assertEqual(printed.split(), [str(out / f"{name}.csv") for name in ("products", "sales", "orders")])
        self.assertEqual(len(rows(out / "products.csv")), 4)

    def test_options_that_make_no_store_exit_2(self):
        for bad in (["--days", "10"], ["--skus", "0"], ["--lead-time", "1"]):
            code, _, err = quiet(make_test_data.main, ["--seed", "1", "--out", str(self.tmp / "bad"), *bad])
            self.assertEqual(code, 2, bad)
            self.assertIn("make_test_data:", err)
        code, _, err = quiet(make_test_data.main, ["--grade", str(self.tmp / "nowhere")])
        self.assertEqual(code, 2)
        self.assertIn("cannot grade", err)


if __name__ == "__main__":
    unittest.main()
