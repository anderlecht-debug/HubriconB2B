#!/usr/bin/env python3
"""Tests for the team's memory: NUMBERS.md and CORRECTIONS.md.

    python3 -m unittest tools.test_memory
    python3 -m unittest discover -s tools -p 'test_*.py'

They hold two things still, and that no client file is in git. Every number in docs/agents/CONTEXT.md is a row of
docs/agents/NUMBERS.md, and a number the register keeps from clients is kept from them. Every
entry in agents/CORRECTIONS.md has its six fields.

Nothing here is a result.
"""
from __future__ import annotations

import contextlib
import io
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import agent_check  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CONTEXT = ROOT / "docs" / "agents" / "CONTEXT.md"
NUMBERS = ROOT / "docs" / "agents" / "NUMBERS.md"
CORRECTIONS = ROOT / "agents" / "CORRECTIONS.md"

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
        self.assertGreaterEqual(len(numbers), 1)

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

    def test_the_log_names_no_client(self):
        # Client codes are c or t and three to six digits. None belongs here yet.
        self.assertEqual(re.findall(r"\b[ct]\d{3,6}\b", read(CORRECTIONS)), [])


class ClientFiles(unittest.TestCase):
    def test_git_tracks_no_client_file(self):
        out = subprocess.run(["git", "ls-files", "runs", "brands"], cwd=ROOT, capture_output=True, text=True, check=True)
        self.assertEqual(out.stdout, "", "a client's files never go into git")


if __name__ == "__main__":
    unittest.main()
