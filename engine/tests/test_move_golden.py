"""lib/mcp/move.golden.json is the engine's referee move rules, case for case.

The MCP connector checks a move a client's own AI proposes exactly as `hubricon call` checks it. If
referee.py changes, regenerate: cd engine && uv run python scripts/move_golden.py
"""
import importlib.util
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "move_golden.py"


def _script():
    spec = importlib.util.spec_from_file_location("move_golden", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_the_golden_file_is_current():
    mod = _script()
    assert mod.OUT.read_text(encoding="utf-8") == mod.text(), (
        "lib/mcp/move.golden.json is stale: cd engine && uv run python scripts/move_golden.py")
