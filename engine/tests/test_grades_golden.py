"""lib/mcp/grades.golden.json is the engine's grade list, word for word.

The MCP connector tells a client's own AI how a call is graded in the Record's words. If
grades.py changes, regenerate: cd engine && uv run python scripts/grades_golden.py
"""
import importlib.util
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "grades_golden.py"


def _script():
    spec = importlib.util.spec_from_file_location("grades_golden", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_the_golden_file_is_current():
    mod = _script()
    assert mod.OUT.read_text(encoding="utf-8") == mod.text(), (
        "lib/mcp/grades.golden.json is stale: cd engine && uv run python scripts/grades_golden.py")
