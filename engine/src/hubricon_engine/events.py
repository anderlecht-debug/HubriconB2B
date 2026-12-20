"""The business's own event log and the operator's small key/value state.

funnel_events holds one row per thing that happened (a month charged, a move delivered, a pass run);
operator_state holds what a pass needs to remember between runs. Both tables live in Supabase.
"""

from datetime import datetime, timezone


def get_state(db, key: str, default=None):
    rows = db.table("operator_state").select("value").eq("key", key).execute().data
    return rows[0]["value"] if rows else default


def set_state(db, key: str, value) -> None:
    db.table("operator_state").upsert(
        {"key": key, "value": value, "updated_at": datetime.now(timezone.utc).isoformat()}, on_conflict="key"
    ).execute()


def log_event(db, kind: str, note: str | None = None, **refs) -> None:
    payload = refs.pop("payload", {})
    db.table("funnel_events").insert({"kind": kind, "note": note, "payload": payload, **refs}).execute()
