#!/usr/bin/env python3
"""Tests for the team's memory: NUMBERS.md, CORRECTIONS.md and the golden set.

    python3 -m unittest tools.test_memory
    python3 -m unittest discover -s tools -p 'test_*.py'

They hold three things still. Every number in docs/agents/CONTEXT.md is a row of
docs/agents/NUMBERS.md, and a number the register keeps from clients is kept from them. Every
entry in agents/CORRECTIONS.md has its six fields, and every golden answer still passes.

Nothing here is a result.
"""
from __future__ import annotations

import contextlib
import io
import json
import re
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import agent_check  # noqa: E402
import check_golden  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CONTEXT = ROOT / "docs" / "agents" / "CONTEXT.md"
NUMBERS = ROOT / "docs" / "agents" / "NUMBERS.md"
CORRECTIONS = ROOT / "agents" / "CORRECTIONS.md"
GOLDEN = ROOT / "agents" / "golden"

FIELDS = ("Date", "From", "What was wrong", "What it became", "Commit", "Why")
OUTCOMES = ("check", "data fix", "agent-file line")


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def failures(text: str, **kwargs) -> list[str]:
    """The failures of the `numbers` rule on `text`, as `line: message`."""
    found = agent_check.check(text, only=("numbers",), register=agent_check.load_register(), **kwargs)
    return [f"{f.line}: {f.message}" for f in found]


def run(*argv: str) -> tuple[int, str]:
    """Run the checker's command line and return (exit code, stdout)."""
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        code = agent_check.main(list(argv))
    return code, out.getvalue()


def statuses(text: str) -> set:
    """The statuses the register lists for the one number in `text`."""
    register = agent_check.load_register()
    (number,) = agent_check.find_numbers(agent_check.mask_line(text))
    return register.rows.get(agent_check.number_key(number), set())


class TheRegister(unittest.TestCase):
    def test_it_loads(self):
        # parse_register raises on a row with no number, an unknown status, no source or no date.
        register = agent_check.load_register()
        self.assertGreater(len(register.rows), 0)

    def test_every_number_in_context_is_a_row(self):
        self.assertEqual(failures(read(CONTEXT)), [])

    def test_a_number_that_is_not_a_row_is_flagged(self):
        # The done-check of step 5: plant a figure in a copy of CONTEXT.md and it is named.
        planted = read(CONTEXT) + "\nThe pool needs 47 brands before it helps [inference].\n"
        found = failures(planted)
        self.assertEqual(len(found), 1)
        self.assertIn("not in docs/agents/NUMBERS.md: 47", found[0])
        self.assertTrue(found[0].startswith(f"{len(planted.splitlines())}: "))

    def test_the_command_line_flags_it_and_exits_1(self):
        with tempfile.TemporaryDirectory() as tmp:
            copy = Path(tmp) / "CONTEXT.md"
            copy.write_text(read(CONTEXT) + "\nThe pool needs 47 brands before it helps [inference].\n", encoding="utf-8")
            code, out = run(str(copy), "--only", "numbers")
            self.assertEqual(code, 1)
            self.assertIn("[numbers] not in docs/agents/NUMBERS.md: 47", out)
            copy.write_text(read(CONTEXT), encoding="utf-8")
            code, out = run(str(copy), "--only", "numbers")
            self.assertEqual(code, 0)
            self.assertIn("every rule passes", out)

    def test_an_unverified_number_is_kept_from_clients(self):
        # A register row marked unverified may sit in an agent's notes, never in client text.
        register = agent_check.parse_register(
            "| Number | Unit | What it is | Status | Source or script | Date |\n"
            "|---|---|---|---|---|---|\n"
            "| 5.7 | days | A figure nobody can trace | unverified | nowhere | 2026-12-20 |\n"
            "| 4.0 | days | A simulation that cannot be re-run | unverified simulation | nowhere | 2026-12-20 |\n")
        line = "It fell from 5.7 days to 4.0 days [inference].\n"
        self.assertEqual(agent_check.check(line, only=("numbers",), register=register), [])
        found = agent_check.check(line, only=("numbers",), register=register, client=True)
        self.assertEqual(len(found), 1)
        self.assertIn("never in client text: 5.7; 4.0", found[0].message)

    def test_context_no_longer_says_what_the_scorecard_does_not(self):
        text = read(CONTEXT)
        self.assertNotIn("30 to 75 seconds", text)
        self.assertNotIn("23 models (", text)
        self.assertIn("docs/agents/NUMBERS.md", text)

    def test_context_does_not_present_pooled_demand_as_the_moat(self):
        # Since 2026-12-17 the brief points at docs/foundation/ and keeps no earlier direction in it.
        text = read(CONTEXT)
        self.assertNotIn("front-runner", text)
        self.assertNotIn("Stein's paradox", text)
        self.assertIn("docs/foundation/COMPANY.md", text)


class TheCorrections(unittest.TestCase):
    def entries(self) -> list[tuple[int, str, dict]]:
        """Each entry as (number, title, {field: text})."""
        out = []
        for block in re.split(r"(?m)^## (?=C\d+\. )", read(CORRECTIONS))[1:]:
            head, _, body = block.partition("\n")
            number, _, title = head.partition(". ")
            fields = dict(re.findall(r"(?m)^- ([A-Z][A-Za-z ]+?): *(.*)$", body))
            out.append((int(number[1:]), title.strip(), fields))
        return out

    def test_entries_are_numbered_in_order(self):
        numbers = [n for n, _, _ in self.entries()]
        self.assertEqual(numbers, list(range(1, len(numbers) + 1)))
        self.assertGreaterEqual(len(numbers), 6)

    def test_every_entry_has_its_six_fields(self):
        for number, title, fields in self.entries():
            with self.subTest(entry=f"C{number}"):
                self.assertTrue(title)
                self.assertEqual(tuple(fields), FIELDS)
                for name in FIELDS:
                    self.assertTrue(fields[name].strip(), f"C{number} has an empty `{name}`")

    def test_every_entry_says_what_it_became(self):
        for number, _, fields in self.entries():
            with self.subTest(entry=f"C{number}"):
                self.assertTrue(
                    fields["What it became"].lower().startswith(OUTCOMES),
                    f"C{number} must open `What it became` with one of: {', '.join(OUTCOMES)}",
                )

    def test_dates_and_commits_have_their_shape(self):
        for number, _, fields in self.entries():
            with self.subTest(entry=f"C{number}"):
                self.assertRegex(fields["Date"], r"^20\d\d-\d\d-\d\d\b")
                self.assertRegex(fields["Commit"], r"^[0-9a-f]{7,40}\b")

    def test_the_simulation_and_the_model_count_are_logged(self):
        text = read(CORRECTIONS)
        self.assertIn("5.7", text)
        self.assertIn("ALL_MODELS", text)
        self.assertIn("30 to 75 seconds", text)

    def test_the_log_names_no_client(self):
        # Client codes are c or t and three to six digits (tools/new_run.py). None belongs here yet.
        self.assertEqual(re.findall(r"\b[ct]\d{3,6}\b", read(CORRECTIONS)), [])


class TheGoldenSet(unittest.TestCase):
    def copy(self, tmp: str, name: str) -> Path:
        case = Path(tmp) / name
        shutil.copytree(GOLDEN / name, case)
        return case

    def test_there_are_cases_and_each_holds(self):
        found = check_golden.cases()
        self.assertGreaterEqual(len(found), 1)
        for case in found:
            with self.subTest(case=case.name):
                self.assertEqual(check_golden.problems(case), [])

    def test_the_command_prints_one_ok_line_per_case(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = check_golden.main([])
        lines = out.getvalue().splitlines()
        self.assertEqual(code, 0)
        self.assertEqual(len(lines), len(check_golden.cases()))
        self.assertTrue(all(line.startswith("OK    ") for line in lines))

    def test_no_case_is_marked_reviewed_before_hagen_reviews_it(self):
        for case in check_golden.cases():
            meta = json.loads(read(case / "meta.json"))
            self.assertIn(meta["data"], ("made-up", "public"))
            self.assertIn("not yet reviewed by Hagen", meta["accepted"])

    def test_an_answer_that_stops_passing_the_checker_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            case = self.copy(tmp, "client-view-made-up")
            answer = case / "answer.md"
            answer.write_text(read(answer) + "\nThe saving is 12% of stock value.\n", encoding="utf-8")
            wrong = check_golden.problems(case)
            self.assertTrue(any("[label]" in line for line in wrong), wrong)

    def test_a_changed_verdict_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            case = self.copy(tmp, "client-view-made-up")
            meta = json.loads(read(case / "meta.json"))
            meta["verdict"] = "fix first"
            (case / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
            answer = case / "answer.md"
            answer.write_text(read(answer) + "\nVerdict: ship\n", encoding="utf-8")
            self.assertIn("the verdict is `ship`, the accepted one is `fix first`", check_golden.problems(case))

    def test_a_number_that_leaves_the_register_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            case = self.copy(tmp, "client-view-made-up")
            meta = json.loads(read(case / "meta.json"))
            meta["numbers"] = True
            (case / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
            answer = case / "answer.md"
            answer.write_text(read(answer) + "\n- About 2,417 customers were read [inference].\n", encoding="utf-8")
            wrong = check_golden.problems(case)
            self.assertTrue(any("[numbers]" in line and "2,417" in line for line in wrong), wrong)

    def test_client_data_is_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            case = self.copy(tmp, "client-view-made-up")
            meta = json.loads(read(case / "meta.json"))
            meta["data"] = "client"
            (case / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
            wrong = check_golden.problems(case)
            self.assertEqual(len(wrong), 1)
            self.assertIn("never a client's", wrong[0])

    def test_a_case_that_does_not_say_what_it_is_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            case = self.copy(tmp, "client-view-made-up")
            answer = case / "answer.md"
            answer.write_text(read(answer).replace("Made-up data. Not a client. Not a result.\n", ""), encoding="utf-8")
            wrong = check_golden.problems(case)
            self.assertIn("answer.md does not open by saying: Made-up data. Not a client. Not a result.", wrong)

    def test_a_missing_file_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            case = self.copy(tmp, "client-view-made-up")
            (case / "question.md").unlink()
            self.assertEqual(check_golden.problems(case), ["question.md is missing"])

    def test_a_broken_case_makes_the_command_exit_1(self):
        with tempfile.TemporaryDirectory() as tmp:
            case = self.copy(tmp, "client-view-made-up")
            (case / "meta.json").write_text("{not json", encoding="utf-8")
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                code = check_golden.main([tmp])
            self.assertEqual(code, 1)
            self.assertIn("FAIL  client-view-made-up: meta.json is not JSON", out.getvalue())
            self.assertIn("1 of 1 golden case(s) no longer hold", out.getvalue())

    def test_an_empty_golden_folder_is_not_a_pass(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                code = check_golden.main([tmp])
            self.assertEqual(code, 2)


if __name__ == "__main__":
    unittest.main()
