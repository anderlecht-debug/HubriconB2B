"""Write lib/calls.golden.json: one distributor's call, sealed by the engine.

lib/calls.js seals a distributor's call in the browser and in the Vercel functions; seal.py seals in
the engine. Both must give the same leaf for the same call, so this script seals one made-up call
(Henderson Supply, An invented example) with seal.called_document and writes the directive, the
document and its leaf. lib/calls.test.mjs seals the same directive in JavaScript and must match.

    cd engine && uv run python scripts/calls_golden.py
"""
from __future__ import annotations

import json
from pathlib import Path

from hubricon_engine import seal

DIRECTIVE = {
    "id": "golden-1",
    "client_id": "henderson",
    "channel": "hubris",
    "module": "slipping",
    "kind": "slipping",
    "action_text": "A reorder reminder to Acme Foods, with its usual order attached.",
    "expected_impact_usd": 2488.5,
    "mandate": "house_rules",
    "issued_at": "2026-11-30T09:02:00Z",
    "dedupe_key": "slipping:Acme Foods",
    "evidence": {"rule": "SLIPPING_LATE", "file": "MADE-UP-henderson-invoice-lines.csv", "lines": [101, 202, 303],
                 "account": "Acme Foods", "delta_p5": 1659.25, "delta_p95": 3318.5},
}
SEALED_AT = "2026-11-30T09:02:00Z"


def main() -> None:
    doc = seal.called_document(DIRECTIVE, DIRECTIVE["client_id"], SEALED_AT)
    out = {"label": "An invented example", "directive": DIRECTIVE, "sealed_at": SEALED_AT, "document": doc, "leaf": seal.leaf_of(doc)}
    path = Path(__file__).resolve().parents[2] / "lib" / "calls.golden.json"
    path.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {path} leaf {out['leaf'][:12]}")


if __name__ == "__main__":
    main()
