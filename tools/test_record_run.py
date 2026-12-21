#!/usr/bin/env python3
"""Tests for keeping a run's record (tools/record_run.py) and for the notes and trace rules
of tools/check_run.py: a client view computes nothing new.

    python3 -m unittest discover -s tools -p 'test_*.py'

Every run here is built from made-up data in a temporary folder. None is a result, and none
describes a client.
"""
from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import check_run  # noqa: E402
import new_run  # noqa: E402
import record_run  # noqa: E402
from test_run_log import VERDICT, Case, load, quiet, rules, save  # noqa: E402

PHYSICIST = "factory-physicist"
RED_TEAM = "feynman-red-team"
DESIGNER = "jobs-product-designer"
# A physicist's note that passes the checker: the golden answer on the worked example.
# A physicist's note that passes the checker: made-up, one item, every number labelled.
NOTE = """# One item, priced for variability

Made-up data. Not a client. Not a result.

The lead time drives this buffer, and nobody has measured it. Measure the supplier before
changing the order.

## The table

| Item | Variance share: lead time | Variance share: demand | Buffer cost | Cheapest lever | Expected saving |
|---|---|---|---|---|---|
| The example item | 92.4% of the variance, on an assumed swing [inference] | 7.6% of the variance [inference] | $1,540 a year to hold 616 units of spare stock [inference] | Measure the supplier: two dates per order | Unknown until the lead time is measured |

## Formula and inputs

- The reorder point is 2,416 units at a 95% service level, from μd = 40 units a day, σd = 15.4 units a day, μL = 45 days and σL = 9 days, all assumed [inference].
- Spare stock is 616 units, and holding it at a made-up $10 a unit and 25% a year costs $1,540 a year [inference].

## Plain reading

Almost all of the spare stock this item needs is there because the supplier's timing swings, not because sales do. The timing was typed in, not measured, so the cheapest thing to do is to write down two dates for every order and size the spare stock from those.

## Next action

- Record the order date and the received date for the next six orders from this supplier.
"""


def view(spare: int = 620) -> str:
    """A client view whose numbers are the note's, one of them rounded (616 units of spare stock)."""
    return (
        f"{new_run.NOT_A_RESULT['made-up']}\n\n"
        "Order again when 2,416 units are left [inference].\n\n"
        "You sell 40 units a day, and an order takes about 45 days to become sellable, both assumed [inference].\n\n"
        f"Spare stock for bad luck is about {spare} units [inference].\n"
    )


class Loop(Case):
    """One run taken through the inner loop the way docs/agents/INNER_LOOP.md says."""

    def note(self, folder: Path, agent: str = PHYSICIST, text: str = NOTE, logged: bool = True) -> Path:
        path = folder / check_run.NOTES_DIR / f"{agent}.md"
        path.parent.mkdir(exist_ok=True)
        path.write_text(text, encoding="utf-8")
        if logged:
            self.log(folder, f"{check_run.NOTES_DIR}/{agent}.md", "--agent", agent)
        return path

    def through(self, folder: Path, spare: int = 620) -> Path:
        """Everything but `finish`: note, seal, verdict, client view, outcome."""
        self.note(folder)
        record_run.step(folder, PHYSICIST, "Order at 2,416 units.", "The lead time drives the buffer.",
                        ["reorder point|2,416|units|inference"], tokens=1000, finished="2026-11-20T10:03:00Z")
        check_run.seal(folder, 1000, 800, 1200, 900, at="2026-11-20T10:04:00Z")
        (folder / "verdict.md").write_text(VERDICT, encoding="utf-8")
        self.log(folder, "verdict.md", "--agent", RED_TEAM)
        record_run.step(folder, RED_TEAM, "Labelled, and made up.", "No claim goes past the data.",
                        tokens=400, finished="2026-11-20T10:06:00Z")
        (folder / "client_view.md").write_text(view(spare), encoding="utf-8")
        self.log(folder, "client_view.md", "--client", "--json", str(folder / "numbers.json"))
        record_run.step(folder, DESIGNER, "One answer: order at 2,416 units.", "It only translates the note.",
                        tokens=300, finished="2026-11-20T10:08:00Z")
        record_run.outcome(folder, 1100, censored_days=0, at="2026-11-20T10:09:00Z")
        return folder


class RecordRun(Loop):
    def test_a_run_kept_with_record_run_is_clean(self):
        folder = self.through(self.draft())
        r = record_run.finish(folder, note="The orchestrator's own tokens are not counted.", at="2026-11-20T10:10:00Z")
        self.assertEqual(r.problems, [])
        self.assertTrue(r.clean)
        run = load(folder)
        self.assertEqual([e["agent"] for e in run["agents_run"]], [PHYSICIST, RED_TEAM, DESIGNER])
        self.assertEqual(run["agents_run"][1]["started"], "2026-11-20T10:03:00Z")
        self.assertEqual(run["conclusions"][PHYSICIST]["key_numbers"],
                         [{"name": "reorder point", "value": 2416, "unit": "units", "label": "inference"}])
        self.assertEqual((run["cost"]["tokens_total"], run["cost"]["tokens_checking"]), (1700, 400))
        self.assertEqual(run["cost"]["share_checking"], round(400 / 1700, 4))
        self.assertEqual(run["cost"]["cycle_time_upload_to_first_dollar"], 240)
        self.assertEqual(run["cost"]["wall_time"], 600)
        self.assertEqual(run["outcome"]["vs_baseline"], 200.0)
        self.assertEqual(run["status"], "ok")

    def test_an_agent_that_ran_twice_is_listed_twice_and_its_last_word_stands(self):
        folder = self.draft()
        record_run.step(folder, PHYSICIST, "First.", "Because.", finished="2026-11-20T10:01:00Z")
        record_run.step(folder, PHYSICIST, "Second.", "Because the red team said so.", finished="2026-11-20T10:02:00Z")
        run = load(folder)
        self.assertEqual(len(run["agents_run"]), 2)
        self.assertEqual(run["conclusions"][PHYSICIST]["summary"], "Second.")

    def test_passes_are_read_from_the_checker_log(self):
        folder = self.draft()
        self.note(folder, text="Sixty units. No label.\n")
        self.note(folder)
        entry = record_run.step(folder, PHYSICIST, "Order at 2,416 units.", "The lead time drives the buffer.")
        self.assertEqual(entry["passes"], 2)

    def test_a_step_is_refused_for_an_unknown_agent_or_times_out_of_order(self):
        folder = self.draft()
        with self.assertRaises(ValueError):
            record_run.step(folder, "nobody", "A.", "B.")
        with self.assertRaises(ValueError):
            record_run.step(folder, PHYSICIST, "A.", "B.", started="2026-11-20T10:05:00Z", finished="2026-11-20T10:01:00Z")
        with self.assertRaises(ValueError):
            record_run.step(folder, PHYSICIST, "A.", " ")
        self.assertEqual(load(folder)["agents_run"], [])

    def test_a_key_number_is_name_value_unit_label(self):
        self.assertEqual(record_run.parse_number("gross profit|$64,543.96|dollars|measured"),
                         {"name": "gross profit", "value": 64543.96, "unit": "dollars", "label": "measured"})
        for bad in ("gross profit|64543", "gross profit|lots|dollars|measured", "gross profit|1|dollars|guess", "|1|dollars|measured"):
            with self.assertRaises(ValueError, msg=bad):
                record_run.parse_number(bad)

    def test_a_send_back_is_counted_and_written_down(self):
        folder = self.draft()
        code, out, _ = quiet(record_run.main, [str(folder), "send-back", "--topic", "the baseline", "--reason", "It flatters the result."])
        self.assertEqual(code, 0, out)
        run = load(folder)
        self.assertEqual(run["loop"]["red_team_send_backs"], 1)
        self.assertEqual(run["disagreements"]["items"], [{"topic": "the baseline", "winner": RED_TEAM, "reason": "It flatters the result."}])
        self.assertIn("## Sent back by the red team: the baseline", (folder / "disagreements.md").read_text(encoding="utf-8"))

    def test_a_disagreement_names_who_prevailed_and_is_not_a_send_back(self):
        folder = self.draft()
        record_run.disagree(folder, "which buffer pays", PHYSICIST, "The data has no freight rate.")
        run = load(folder)
        self.assertEqual(run["loop"]["red_team_send_backs"], 0)
        self.assertEqual(run["disagreements"]["items"][0]["winner"], PHYSICIST)

    def test_an_outcome_waits_for_the_seal_and_is_never_replaced(self):
        folder = self.draft()
        with self.assertRaises(ValueError):
            record_run.outcome(folder, 1100)
        check_run.seal(folder, 1000, 800, 1200, 900, at="2026-11-20T10:04:00Z")
        result = record_run.outcome(folder, 1100, at="2026-11-20T10:09:00Z")
        self.assertEqual((result["baseline_dollars"], result["vs_baseline"]), (900.0, 200.0))
        with self.assertRaises(ValueError):
            record_run.outcome(folder, 5000)

    def test_a_finished_record_is_not_edited(self):
        folder = self.through(self.draft())
        record_run.finish(folder, at="2026-11-20T10:10:00Z")
        before = (folder / "run.json").read_text(encoding="utf-8")
        code, _, err = quiet(record_run.main, [str(folder), "step", PHYSICIST, "--summary", "Again.", "--why", "No reason."])
        self.assertEqual(code, 2)
        self.assertIn("finished", err)
        self.assertEqual((folder / "run.json").read_text(encoding="utf-8"), before)

    def test_a_run_that_does_not_check_stays_a_draft(self):
        folder = self.through(self.draft())
        (folder / "verdict.md").write_text(VERDICT.replace("Verdict: ship", "Verdict: fix first"), encoding="utf-8")
        code, out, err = quiet(record_run.main, [str(folder), "finish"])
        self.assertEqual(code, 1)
        self.assertIn("[verdict]", out)
        self.assertIn("still a draft", err)
        self.assertIsNone(load(folder)["status"])
        (folder / "verdict.md").write_text(VERDICT, encoding="utf-8")
        code, out, _ = quiet(record_run.main, [str(folder), "finish"])
        self.assertEqual(code, 0, out)
        self.assertEqual(load(folder)["status"], "ok")

    def test_a_stuck_run_finishes_valid_and_not_clean(self):
        folder = self.through(self.draft())
        (folder / "verdict.md").write_text(VERDICT.replace("Verdict: ship", "Verdict: fix first"), encoding="utf-8")
        for topic in ("the baseline", "the baseline, again"):
            record_run.disagree(folder, topic, RED_TEAM, "It flatters the result.", send_back=True)
        code, out, _ = quiet(record_run.main, [str(folder), "finish", "--status", "stuck"])
        self.assertEqual(code, 0, out)
        self.assertIn("[stuck]", out)
        self.assertIn("- ", "\n".join(self.alerts()))

    def test_no_such_folder_exits_2(self):
        code, _, err = quiet(record_run.main, [str(self.root / "t001" / "nowhere"), "finish"])
        self.assertEqual(code, 2)
        self.assertIn("no such run folder", err)


class Trace(Loop):
    def finished(self, folder: Path) -> check_run.Report:
        return record_run.finish(folder, at="2026-11-20T10:10:00Z")

    def test_a_number_may_be_rounded_from_a_note(self):
        for shown, written in ((620, 616), (616, 616), (64544, 64543.96), (64500, 64543.96), (65000, 64543.96), (48, 47.6), (47.6, 47.62), (0.3, 0.27)):
            self.assertTrue(check_run.rounds_to(shown, written), (shown, written))

    def test_a_number_may_not_be_made_up_from_a_note(self):
        for shown, written in ((700, 616), (64000, 64543.96), (617, 616), (47, 47.6), (1232, 616)):
            self.assertFalse(check_run.rounds_to(shown, written), (shown, written))

    def test_a_view_whose_numbers_are_all_in_the_notes_passes(self):
        r = self.finished(self.through(self.draft()))
        self.assertNotIn("trace", rules(r))
        self.assertTrue(r.clean)

    def test_a_view_with_a_number_of_its_own_fails(self):
        folder = self.through(self.draft(), spare=700)
        r = self.finished(folder)
        self.assertEqual(rules(r), ["trace"])
        self.assertIn("client_view.md:7: `700` is in no note", r.problems[0][1])
        self.assertIsNone(load(folder)["status"])

    def test_a_number_in_the_verdict_only_does_not_count(self):
        folder = self.through(self.draft(), spare=700)
        (folder / "verdict.md").write_text(
            VERDICT.replace("Verdict: ship", "Spare stock of 700 units is fine [inference].\n\nVerdict: ship"), encoding="utf-8")
        self.assertIn("trace", rules(self.finished(folder)))

    def test_a_note_needs_a_checker_pass(self):
        folder = self.through(self.draft())
        self.note(folder, "stein-estimation-scientist", logged=False)
        record_run.step(folder, "stein-estimation-scientist", "Same answer.", "The data is not censored.")
        r = self.finished(folder)
        self.assertEqual(rules(r), ["notes"])
        self.assertIn("--agent stein-estimation-scientist", r.problems[0][1])

    def test_a_note_is_named_after_an_agent_that_ran(self):
        folder = self.through(self.draft())
        self.note(folder, "scratch", logged=False)
        # The physicist's text under another agent's name: logged, but that agent never ran.
        self.note(folder, "stein-estimation-scientist")
        said = [message for rule, message in self.finished(folder).problems if rule == "notes"]
        self.assertEqual(len(said), 2, said)
        self.assertIn("named after the agent", said[0])
        self.assertIn("not in `agents_run`", said[1])

    def test_a_run_without_notes_is_not_traced(self):
        r = check_run.check(self.clean())
        self.assertTrue(r.clean, r.problems)

    def test_the_trace_flag_checks_a_draft_before_it_is_finished(self):
        folder = self.through(self.draft())
        code, out, _ = quiet(check_run.main, [str(folder), "--trace"])
        self.assertEqual(code, 0, out)
        (folder / "client_view.md").write_text(view(700), encoding="utf-8")
        code, out, _ = quiet(check_run.main, [str(folder), "--trace"])
        self.assertEqual(code, 1)
        self.assertIn("[trace] client_view.md:7: `700` is in no note", out)
        self.assertIsNone(json.loads((folder / "run.json").read_text(encoding="utf-8"))["status"])

    def test_the_trace_flag_needs_notes(self):
        code, _, err = quiet(check_run.main, [str(self.draft()), "--trace"])
        self.assertEqual(code, 2)
        self.assertIn("no notes", err)


class Rounds(Loop):
    """C7: the cap of three checker passes is per text per round; a send-back starts a round."""

    def passes(self, folder, target, *rows):
        """Append passes to checker.txt at fixed times: rows of (time, exit)."""
        log = folder / "checker.txt"
        before = log.read_text(encoding="utf-8") if log.is_file() else ""
        n = sum(1 for line in before.splitlines() if line.startswith("== pass") and f"| {target} |" in line)
        with log.open("a", encoding="utf-8") as fh:
            for at, code in rows:
                n += 1
                fh.write(f"== pass {n} | {at} | {target} | exit {code}\n\n")

    def test_a_send_back_is_timed(self):
        folder = self.draft()
        record_run.disagree(folder, "the dates", "feynman-red-team", "two answers", send_back=True, at="2026-11-20T10:05:00Z")
        loop = load(folder)["loop"]
        self.assertEqual((loop["red_team_send_backs"], loop["send_back_at"]), (1, ["2026-11-20T10:05:00Z"]))

    def test_a_verdict_rewritten_after_send_backs_is_not_out_of_passes(self):
        folder = self.through(self.draft())
        target = "verdict.md --agent feynman-red-team"
        self.passes(folder, target, ("2026-11-20T10:05:00Z", 1))
        record_run.disagree(folder, "round one", "feynman-red-team", "fix first", send_back=True, at="2026-11-20T10:06:00Z")
        self.passes(folder, target, ("2026-11-20T10:07:00Z", 0), ("2026-11-20T10:07:30Z", 0))
        record_run.disagree(folder, "round two", "feynman-red-team", "fix first", send_back=True, at="2026-11-20T10:08:00Z")
        self.passes(folder, target, ("2026-11-20T10:09:00Z", 0))
        r = record_run.finish(folder, at="2026-11-20T10:10:00Z")
        self.assertTrue(r.valid and r.clean, r.problems)
        self.assertEqual(load(folder)["loop"]["checker_passes"], 2)

    def test_four_passes_in_one_round_are_still_over_the_cap(self):
        folder = self.through(self.draft())
        record_run.disagree(folder, "round one", "feynman-red-team", "fix first", send_back=True, at="2026-11-20T10:06:00Z")
        self.passes(folder, "verdict-draft.md --agent feynman-red-team", *[(f"2026-11-20T10:0{m}:00Z", 0) for m in (7, 8, 9)])
        self.passes(folder, "verdict-draft.md --agent feynman-red-team", ("2026-11-20T10:09:30Z", 0))
        r = record_run.finish(folder, at="2026-11-20T10:10:00Z")
        self.assertIn("4 checker passes on one text in one round: the cap is 3 (O7)", [m for _, m in r.problems])

    def test_a_text_still_failing_at_three_passes_in_its_last_round_is_stuck(self):
        folder = self.through(self.draft())
        record_run.disagree(folder, "round one", "feynman-red-team", "fix first", send_back=True, at="2026-11-20T10:06:00Z")
        self.passes(folder, "notes/x.md --agent factory-physicist", *[(f"2026-11-20T10:0{m}:00Z", 1) for m in (7, 8, 9)])
        r = record_run.finish(folder, at="2026-11-20T10:10:00Z")
        self.assertTrue(any("still fails after 3 checker passes in its last round" in m for _, m in r.problems), r.problems)

    def test_send_back_times_must_match_the_count(self):
        folder = self.through(self.draft())
        record_run.disagree(folder, "round one", "feynman-red-team", "fix first", send_back=True, at="2026-11-20T10:06:00Z")
        run = load(folder); run["loop"]["red_team_send_backs"] = 2; save(folder, run)
        r = record_run.finish(folder, at="2026-11-20T10:10:00Z")
        self.assertIn("`loop.send_back_at` holds one UTC time per send-back", [m for _, m in r.problems])


if __name__ == "__main__":
    unittest.main()
