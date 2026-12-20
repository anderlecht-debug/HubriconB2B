"""The journey's stages in the machine (lifecycle.py), end to end on the fake
database: nudges counted from the call and sent only where the stage allows,
a no that silences everything, the yes confirmed with the billing gate's own
dates, a first read that waits for the core files (or a day), and first moves
that go out with the first read, to a client who said yes and to nobody else."""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace


from fakedb import FakeDB
from hubricon_engine import cli, notify, onboarding, operator


def _ago(days: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


def _client(cid="c1", **kw):
    return {"id": cid, "contact_email": f"{cid}@brand.com", "contact_name": "Ana Alpha", "company_name": "Alpha",
            "status": "pending", "platform": "amazon", "created_at": _ago(30), **kw}


def _call(cid="c1", days_ago=4.0, **kw):
    return {"id": f"b-{cid}", "client_id": cid, "invitee_email": f"{cid}@brand.com", "event_type": "Margin audit",
            "starts_at": _ago(days_ago), "created_at": _ago(days_ago + 2), "provisioned_at": _ago(days_ago + 2),
            "welcome_sent_at": _ago(days_ago + 2), "is_test": False, **kw}


def _touch(cid, kind, days_ago=6.0):
    return {"client_id": cid, "kind": kind, "sent_at": _ago(days_ago)}


def _nudged(monkeypatch, db) -> list:
    sent = []
    monkeypatch.setattr(operator.Pass, "_reonboard", lambda self, c, kind, stage=None: sent.append((c["id"], kind, stage)))
    operator.Pass(db, send=True, dry=False).nudges()
    return sent


def _mail(monkeypatch, db, ok=True) -> list:
    """Resend replaced at the bottom, so every gate above it is the real one."""
    sent = []
    monkeypatch.setattr(notify, "email_configured", lambda: True)
    monkeypatch.setattr(operator, "email_configured", lambda: True)
    monkeypatch.setattr(notify, "send_email", lambda to, subject, text, html=None, **k:
                        sent.append({"to": to, "subject": subject, "text": text}) or ok)
    db.rpcs.setdefault("revoke_intake_tokens", lambda **_k: [])
    db.rpcs.setdefault("create_intake_token", lambda **_k: [])
    return sent


# -- nudges: from the call, by stage ---------------------------------------------------


# -- the no ---------------------------------------------------------------------------

def _cli(monkeypatch, db, client):
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    # resolve_client's fixed column list has no retainer_started_at; the commands re-read the row
    monkeypatch.setattr(cli.dbmod, "resolve_client", lambda _db, _ident: {
        k: client.get(k) for k in ("id", "company_name", "contact_email", "status", "contact_name", "free_months",
                                   "created_at", "platform")})


# -- the yes ----------------------------------------------------------------------------


def test_no_agreed_letter_before_the_migration_or_weeks_late(monkeypatch):
    class Unmigrated(FakeDB):
        def table(self, name):
            q = super().table(name)
            real = q.select
            q.select = lambda *cols, **k: (_ for _ in ()).throw(RuntimeError("no declined_at")) \
                if "declined_at" in cols else real(*cols, **k)
            return q

    db = Unmigrated(clients=[_client("y", retainer_started_at=_ago(1))], client_touches=[], funnel_events=[])
    sent = _mail(monkeypatch, db)
    ok, why = onboarding.deliver_agreed(db, db.rows("clients")[0])
    assert not ok and "20261001000003" in why and sent == []
    db = FakeDB(clients=[_client("y", retainer_started_at=_ago(20))], client_touches=[], funnel_events=[])
    ok, why = onboarding.deliver_agreed(db, db.rows("clients")[0])
    assert not ok and "days old" in why and sent == []


# -- the first read --------------------------------------------------------------------


def _up(cid, kind, hours_ago):
    return {"client_id": cid, "report_type": kind, "status": "parsed",
            "uploaded_at": (datetime.now(timezone.utc) - timedelta(hours=hours_ago)).isoformat()}


# -- first moves with the first read ---------------------------------------------------------

class Stored(FakeDB):
    """The fake database plus a storage bucket that keeps what it is given."""

    def __init__(self, **tables):
        super().__init__(**tables)
        self.files = {}
        bucket = SimpleNamespace(upload=lambda path, data, opts=None: self.files.__setitem__(path, data))
        self.storage = SimpleNamespace(from_=lambda _name: bucket)


