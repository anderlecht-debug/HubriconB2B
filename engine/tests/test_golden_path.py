"""The golden path's two crossings into the engine (docs/history/SPEC.md section 1; the chain itself is
scripts/golden-path.test.mjs, in Node).

Step 1: the list engine's first lead of an invented night on Testville, written as the caller reads it
from public.call_leads, to scripts/fixtures/golden-path/list-engine-lead.json. The Node test calls it.
This test fails when the engine would now write a different lead.

(Until 2026-12-21 a second crossing read the kept lists' graded calls the Node story left, and charged month two
once they proved $1,000. The plan is one monthly fee now, which Stripe charges, so there is nothing to hand over.)

After a change that moves the file, rerun with GOLDEN_WRITE=1. Nothing here reaches Supabase, Stripe or the web.
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path

from hubricon_engine.leads.store import MemoryStore
import test_leads as leads

DIR = Path(__file__).resolve().parents[2] / "scripts" / "fixtures" / "golden-path"
# Monday 30 November 2026, 1 a.m. in Dallas: the night before Hagen's call at 9
NIGHT = datetime(2026, 11, 30, 7, 0, tzinfo=timezone.utc)


def _first_lead() -> dict:
    permits, sites, suppressed = leads.invented_metro()
    store, web = MemoryStore(suppressed=suppressed), leads.FakeWeb(sites)
    leads.refill(store, leads.METRO, [leads.permit_source(permits)], web.get, resolve=web.resolves, now=NIGHT, want=300,
                 log=lambda *_: None, workers=1)
    qualified = [r for r in store.rows.values() if r["qualified"]]
    # the caller offers the highest priority first (lib/caller.js pick); ties by name, so the file never wobbles
    qualified.sort(key=lambda r: (-(r.get("priority") or 0), r["business"]))
    return qualified[0]


def test_step_1_the_list_engine_writes_the_lead_the_caller_calls():
    lead = _first_lead()
    assert lead["qualified"] and lead["competitor"] and lead["competitor_fact"] and lead["why"]
    text = json.dumps(lead, indent=2, sort_keys=True, default=str) + "\n"
    path = DIR / "list-engine-lead.json"
    if os.environ.get("GOLDEN_WRITE"):
        DIR.mkdir(parents=True, exist_ok=True)
        path.write_bytes(text.encode("utf-8"))   # LF on every OS, as the Node side writes
    assert path.read_text(encoding="utf-8") == text, "the golden path's lead is stale: GOLDEN_WRITE=1 uv run pytest tests/test_golden_path.py"
