"""Leaving never means going blind (2026-10-01).

The export a client asks for is built, stored and emailed by the machine
(terms §11, within one working day); the client who leaves gets one letter,
billed or not, with the true-up, the export and what to keep watching; and the
refund owed at the exit runs on a seven-day clock the digest and `hubricon
promises` count (terms §5). All on the fake database and a fake storage bucket:
nothing here reaches Supabase, Stripe or Resend."""

import io
import zipfile
from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace

import pytest

from hubricon_engine import cli, operator
from fakedb import FakeDB


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_x")
    monkeypatch.delenv("RESEND_API_KEY", raising=False)


class FakeBucket:
    def __init__(self, store, name):
        self.store, self.name = store, name

    def upload(self, path, blob, options=None):
        if self.store.fail:
            raise RuntimeError(f"Bucket not found: {self.name}")
        self.store.objects[(self.name, path)] = (bytes(blob), dict(options or {}))
        return {"Key": f"{self.name}/{path}"}

    def create_signed_url(self, path, expires_in, options=None):
        self.store.signed.append((self.name, path, expires_in, dict(options or {})))
        return {"signedURL": f"https://store.test/{self.name}/{path}?token=t&ttl={expires_in}"}

    def download(self, path):
        if (self.name, path) not in self.store.objects:
            raise RuntimeError("Object not found")
        return self.store.objects[(self.name, path)][0]

    def list(self, path=None, options=None):
        if self.store.fail:
            raise RuntimeError(f"Bucket not found: {self.name}")
        return []


class FakeStorage:
    def __init__(self, fail=False):
        self.fail = fail
        self.objects, self.signed = {}, []

    def from_(self, name):
        return FakeBucket(self, name)


NOW = datetime.now(timezone.utc)
START = date.today() - timedelta(days=100)


def _utc_today() -> date:
    """The day the operator stamps (its timestamps are UTC). date.today() is the
    machine's local day, which differs between UTC midnight and local midnight,
    and failed this test every evening in Chicago (found 2026-10-01)."""
    return datetime.now(timezone.utc).date()


def _client(**kw):
    base = {"id": "c1", "company_name": "Alpha", "contact_email": "a@alpha.com", "contact_name": "Ana Alpha",
            "status": "active", "platform": "amazon", "plan": "retainer", "monthly_fee_usd": 6000, "free_months": 1,
            "retainer_started_at": START.isoformat(), "stripe_customer_id": None, "stripe_subscription_id": None,
            "exit_trued_up_at": None, "exit_refund_usd": None}
    base.update(kw)
    return base


def _req(rid, kind, client_id="c1", hours_ago=1, due_in_days=1, **kw):
    return {"id": rid, "client_id": client_id, "kind": kind, "requester_email": "a@alpha.com",
            "opened_at": (NOW - timedelta(hours=hours_ago)).isoformat(),
            "due_at": (NOW + timedelta(days=due_in_days)).isoformat(), "closed_at": None, **kw}


def _db(**tables):
    base = dict(clients=[_client()], data_requests=[], client_emails=[], directives=[], recovery_claims=[],
                invoices=[], record_months=[], uploads=[], briefings=[])
    base.update(tables)
    return FakeDB(**base)


def _mail(monkeypatch, ok=True):
    """Every client email, captured and logged as the real sender logs it."""
    sent = []

    def fake(db, client, kind, ref_id, subject, blocks, send):
        if not send:
            return False
        if db.table("client_emails").select("id").eq("client_id", client["id"]).eq("kind", kind) \
                .eq("ref_id", str(ref_id)).execute().data:
            return False
        if not ok:
            return False
        sent.append({"to": client["contact_email"], "kind": kind, "ref": str(ref_id), "subject": subject,
                     "blocks": blocks})
        db.table("client_emails").insert({"client_id": client["id"], "kind": kind, "ref_id": str(ref_id),
                                          "subject": subject}).execute()
        return True

    monkeypatch.setattr(cli, "_send_client_email", fake)
    monkeypatch.setattr(operator, "email_configured", lambda: True)
    return sent


def _text(blocks) -> str:
    return " ".join(b.get("p", "") + " ".join(b.get("ol", [])) + b.get("button", "") for b in blocks)


# -- the export: one zip, this client's rows and nothing else ------------------------------

def test_the_export_holds_this_clients_rows_and_nothing_else():
    db = _db(directives=[{"id": "d1", "client_id": "c1", "action_text": "Raise the tune-up"},
                         {"id": "d2", "client_id": "c2", "action_text": "Another client's move"}],
             client_emails=[{"client_id": "c1", "kind": "agreed", "ref_id": "c1", "subject": "Your yes"}],
             uploads=[{"id": "up-000001", "client_id": "c1", "storage_path": "c1/a.csv", "original_filename": "a.csv"}])
    db.storage = FakeStorage()
    db.storage.objects[("intake", "c1/a.csv")] = (b"sku,units\nA,1\n", {})
    z = zipfile.ZipFile(io.BytesIO(cli.build_export(db, "c1")))
    names = set(z.namelist())
    for table in ("directives", "client_emails", "uploads"):
        assert f"tables/{table}.csv" in names, table
    assert "c2" not in z.read("tables/directives.csv").decode()        # one client's rows, never another's
    assert {"MANIFEST.txt", "raw/up-00000-a.csv"} <= names
    # the sealed proof went on 2026-12-21: no seal file, verifier or how-to rides in the export any more
    assert not names & {"proof-seal.json", "verify-proof.mjs", "HOW-TO-VERIFY.txt", "ledger.json", "profit-record.json"}
    assert z.read("raw/up-00000-a.csv") == b"sku,units\nA,1\n"
    manifest = z.read("MANIFEST.txt").decode()
    assert "record_seals" not in manifest and "raw/ — 1 uploaded file(s)" in manifest
    assert set(cli.EXPORT_TABLES) == {"uploads", "directives", "invoices", "consents", "client_emails"}


def test_the_export_holds_the_software_their_claude_wrote_and_all_that_was_entered_in_it():
    db = _db()
    db.store["built_pieces"] = [{"client_id": "c1", "seq": 1, "id": "p1", "name": "Job board!", "on_version": 2},
                                 {"client_id": "c2", "seq": 2, "id": "p1", "name": "Theirs"}]
    db.store["built_versions"] = [
        {"client_id": "c1", "seq": n, "piece_id": "p1", "n": n, "manifest": {}, "files": {"app.js": f"// v{n}", "index.html": "<p>"}}
        for n in (1, 2)] + [{"client_id": "c2", "seq": 3, "piece_id": "p1", "n": 1, "files": {"app.js": "// secret"}}]
    db.store["built_entries"] = [
        {"client_id": "c1", "seq": i, "kind": "job", "key": f"k{i}", "name": f"J-{i}", "row": {"price": i}, "made_by": "Pat",
         "gone_at": "2026-06-05" if i == 7 else None} for i in range(2500, 0, -1)] + [
        {"client_id": "c2", "seq": 9999, "kind": "job", "key": "x", "name": "Not yours", "row": {}}]
    db.store["built_entries"].append({"client_id": "c1", "seq": 3000, "kind": "task", "key": "t1", "name": "Blade check", "row": {"due": None},
                                      "wrote": {"due": "every yr by March 1"}})
    db.store["built_tried"] = [
        {"client_id": "c1", "seq": 1, "kind": "task", "key": "x1", "name": "Made up leak", "row": {}, "came": {"way": "claude"}},
        {"client_id": "c1", "seq": 2, "kind": "task", "key": "x2", "name": "Now theirs", "row": {}, "came": {"way": "claude", "changed": True}}]
    db.store["built_changes"] = [{"client_id": "c1", "seq": 1, "save_n": 1, "kind": "job", "key": "k1", "after": {"row": {}}}]
    db.store["built_reminded"] = [{"client_id": "c1", "seq": 1, "piece_id": "p1", "rule": "r", "subject": "k1", "due": "2026-06-05"}]
    z = zipfile.ZipFile(io.BytesIO(cli.build_export(db, "c1")))
    assert z.read("software/job-board-p1/version-1/app.js") == b"// v1"
    assert z.read("software/job-board-p1/version-2/app.js") == b"// v2"
    entered = z.read("software/entered/job.csv").decode().splitlines()
    assert len(entered) == 2501 and entered[0] == "_entered_at,_entered_by,_name,_signed,_taken_out_at,price"
    assert entered[1].endswith(",J-1,,,1")                             # in order, over the page of 1,000
    assert next(line for line in entered if ",J-7," in line).split(",")[4] == "2026-06-05"      # taken out, and still theirs
    assert "every yr by March 1" in z.read("software/entered/task.csv").decode()             # the words their sheet had, beside the empty box
    tried = z.read("tables/built_tried.csv").decode()                                         # an example is in no export, and that is said
    assert "Now theirs" in tried and "Made up leak" not in tried and "1 made-up example(s)" in z.read("MANIFEST.txt").decode()
    assert {"tables/built_changes.csv", "tables/built_reminded.csv"} <= set(z.namelist())
    assert not any(b"secret" in z.read(n) or b"Not yours" in z.read(n) for n in z.namelist())
    assert "1 piece(s) of your own software" in z.read("MANIFEST.txt").decode()


def test_the_export_holds_every_list_of_their_own_and_the_lines_of_every_file_they_sent():
    db = _db()
    db.store["hubris_inputs"] = [
        {"client_id": "c1", "kind": "setup", "rows": {
            "kinds": {"mold": {"name": "Mold", "plural": "Molds"}}, "kinds_off": {"rack": {"spec": {"plural": "Racks"}}},
            "entered": {"mold": [{"mold": "M-1", "price_a_shot": 1.25, "_is": "ab12"}], "rack": [{"rack": "R-9"}], "press": []},
            "taken_out": {"mold": [{"row": {"mold": "M-2"}, "at": "2026-05-01"}]}}},
        {"client_id": "c1", "kind": "invoices", "rows": [{"who": "Harrow Pump", "cents": 1250}]},
        {"client_id": "c2", "kind": "setup", "rows": {"kinds": {}, "entered": {"mold": [{"mold": "Not yours"}]}}}]
    z = zipfile.ZipFile(io.BytesIO(cli.build_export(db, "c1")))
    molds = z.read("lists/molds.csv").decode()
    assert "M-1" in molds and "1.25" in molds and "M-2" in molds and "ab12" not in molds        # taken out, and still theirs
    assert "R-9" in z.read("lists/racks.csv").decode()                                          # a list off the map, and still theirs
    assert "Harrow Pump" in z.read("sent/invoices.csv").decode()
    assert not any(b"Not yours" in z.read(n) for n in z.namelist())
    assert "lists/molds.csv" in z.read("MANIFEST.txt").decode()


def test_the_export_goes_out_while_the_software_tables_are_not_there(monkeypatch):
    db, real = _db(), cli.dbmod.fetch_all

    def fetch(db, table, *a, **k):
        if table.startswith("built_"):
            raise RuntimeError(f"Could not find the table 'public.{table}' in the schema cache")
        return real(db, table, *a, **k)
    monkeypatch.setattr(cli.dbmod, "fetch_all", fetch)
    z = zipfile.ZipFile(io.BytesIO(cli.build_export(db, "c1")))
    assert "built_entries: unavailable" in z.read("MANIFEST.txt").decode()
    assert not any(n.startswith("software/") for n in z.namelist())


def test_hubricon_export_writes_the_same_zip(monkeypatch, tmp_path, capsys):
    db = _db()
    monkeypatch.setattr(cli.dbmod, "connect", lambda: db)
    out = tmp_path / "alpha.zip"
    cli.cmd_export(SimpleNamespace(client="a@alpha.com", out=str(out), no_files=True))
    assert "MANIFEST.txt" in zipfile.ZipFile(out).namelist()
    assert "It is theirs, free, any time." in capsys.readouterr().out


# -- the export request, fulfilled by the machine --------------------------------------------

def test_an_export_request_is_built_stored_and_emailed_to_the_client_and_closed(monkeypatch):
    sent = _mail(monkeypatch)
    db = _db(data_requests=[_req("req-export-1", "access", requester_email="someone@else.test")])
    db.storage = FakeStorage()
    p = operator.Pass(db, send=True, dry=False)
    p.data_requests()
    [(bucket, path)] = list(db.storage.objects)
    assert (bucket, path) == ("exports", "c1/req-export-1.zip")
    blob, options = db.storage.objects[(bucket, path)]
    assert options["content-type"] == "application/zip" and "MANIFEST.txt" in zipfile.ZipFile(io.BytesIO(blob)).namelist()
    [(_, _, ttl, sign_opts)] = db.storage.signed
    assert ttl == 7 * 86400 and sign_opts["download"].startswith("alpha-hubricon-export-")
    [mail] = sent
    assert mail["to"] == "a@alpha.com" and mail["kind"] == "export_ready"   # the contact email, never the requester's
    assert {"button": "Download your export", "url": f"https://store.test/exports/{path}?token=t&ttl=604800"} in mail["blocks"]
    assert "works for seven days" in _text(mail["blocks"]) and "forward it with care" in _text(mail["blocks"])
    req = db.rows("data_requests")[0]
    assert req["closed_at"] and "seven" not in req["outcome"] and "7-day download link to a@alpha.com" in req["outcome"]
    assert p.human == [] and p.warnings == []
    # Closed: the next pass does nothing.
    operator.Pass(db, send=True, dry=False).data_requests()
    assert len(sent) == 1 and len(db.storage.objects) == 1


def test_without_the_bucket_the_request_stays_open_and_the_founder_is_told(monkeypatch):
    sent = _mail(monkeypatch)
    db = _db(data_requests=[_req("req-export-2", "access")])
    db.storage = FakeStorage(fail=True)
    p = operator.Pass(db, send=True, dry=False)
    p.data_requests()
    assert sent == [] and db.rows("data_requests")[0]["closed_at"] is None
    assert any("could not be stored" in w and "hubricon export" in w for w in p.warnings)
    assert p.human == ["New access request from a@alpha.com — due in 0d (req-expo). Run: hubricon export <client>"]


def test_a_pass_that_cannot_send_email_builds_nothing_and_a_dry_run_only_says(monkeypatch):
    _mail(monkeypatch)
    monkeypatch.setattr(operator, "email_configured", lambda: False)
    db = _db(data_requests=[_req("req-export-3", "access")])
    db.storage = FakeStorage()
    p = operator.Pass(db, send=True, dry=False)
    p.data_requests()
    assert db.storage.objects == {} and any("Run: hubricon export" in h for h in p.human)
    p = operator.Pass(db, send=True, dry=True)
    p.data_requests()
    assert db.storage.objects == {} and db.rows("data_requests")[0]["closed_at"] is None
    assert any("would build the export" in n for n in p.notes)


# -- the exit letter, always ----------------------------------------------------------------


def test_the_export_promise_is_judged_on_the_requests_actually_waiting(monkeypatch):
    db = _db(data_requests=[_req("r-ok", "access", due_in_days=1)])
    row = {r[0]: r for r in cli.promise_rows(db)}["Your export within one working day"]
    assert row[2] is True and "1 open, none late" in row[3] and "by hand" in row[3]   # the fake has no bucket
    db.storage = FakeStorage()
    row = {r[0]: r for r in cli.promise_rows(db)}["Your export within one working day"]
    assert "emails the client a seven-day link" in row[3]
    db = _db(data_requests=[_req("r-late", "access", hours_ago=60, due_in_days=-1)])
    row = {r[0]: r for r in cli.promise_rows(db)}["Your export within one working day"]
    assert row[2] is False and "PAST the one working day" in row[3]


# -- hubricon cancel starts the clock -----------------------------------------------------------


# -- what the export holds of the founder's drafts, and the clocks beside the exit ---------------


def test_a_late_exit_is_not_read_as_a_late_privacy_request():
    """An exit's clock is not a privacy request: counted in the privacy clocks,
    one late exit would read as a late privacy request. The digest carries it."""
    late = _db(data_requests=[_req("exit-9", "exit", hours_ago=24 * 9, due_in_days=-2)])
    rows = {r[0]: r for r in cli.promise_rows(late)}
    clocks = rows["Deletion in 30d · DSAR in 7d · breach in 72h"]
    assert clocks[2] is True and "no open request is past its deadline" in clocks[3]
    both = _db(data_requests=[_req("exit-9", "exit", hours_ago=24 * 9, due_in_days=-2),
                              _req("del-1", "deletion", hours_ago=24 * 40, due_in_days=-10)])
    clocks = {r[0]: r for r in cli.promise_rows(both)}["Deletion in 30d · DSAR in 7d · breach in 72h"]
    assert clocks[2] is False and "1 request(s) PAST" in clocks[3]


def test_a_data_request_is_named_the_day_it_opens_not_only_when_its_clock_is_short():
    """privacy.html gives each request a deadline. The founder hears about a
    request the day it is opened (with the export to run), and again in the
    last two days; a request three days old with weeks to run is quiet."""
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc)
    # Deadlines a minute short of whole days, so "due in" reads the same on every clock. The
    # pass reads its own now a moment after this one; on Windows the clock can return the same
    # tick (it advances every ~15 ms), which put "1 day" exactly on the boundary and printed 1d.
    short = timedelta(minutes=1)
    fresh = {"id": "req-fresh-1", "kind": "access", "requester_email": "dana@acme.test",
             "opened_at": (now - timedelta(hours=1)).isoformat(),
             "due_at": (now + timedelta(days=7) - short).isoformat(), "closed_at": None}
    settled = {"id": "req-settled", "kind": "deletion", "requester_email": "sam@beta.test",
               "opened_at": (now - timedelta(days=3)).isoformat(),
               "due_at": (now + timedelta(days=27)).isoformat(), "closed_at": None}
    closing = {"id": "req-closing", "kind": "correction", "requester_email": "kim@gamma.test",
               "opened_at": (now - timedelta(days=5)).isoformat(),
               "due_at": (now + timedelta(days=1) - short).isoformat(), "closed_at": None}
    done = {"id": "req-done", "kind": "access", "requester_email": "old@delta.test",
            "opened_at": (now - timedelta(hours=2)).isoformat(),
            "due_at": (now + timedelta(days=7)).isoformat(), "closed_at": now.isoformat()}
    p = operator.Pass(FakeDB(data_requests=[fresh, settled, closing, done]), send=False, dry=False)
    p.data_requests()
    assert p.human == [
        "correction request from kim@gamma.test is due in 0d (req-clos).",
        "New access request from dana@acme.test — due in 6d (req-fres). Run: hubricon export <client>",
    ]
    assert p.warnings == []
    assert not any("sam@beta.test" in h or "old@delta.test" in h for h in p.human)


# -- the hourly job's log is on a public repository: it names nobody --------------------------------

def _pass_with_a_client(monkeypatch):
    _mail(monkeypatch)
    monkeypatch.delenv("FOUNDER_EMAIL", raising=False)
    db = _db(data_requests=[_req("req-export-9", "access")])
    db.storage = FakeStorage(fail=True)
    monkeypatch.setattr(operator.dbmod, "connect", lambda: db)
    monkeypatch.setattr(operator.Pass, "promises", lambda self: (_ for _ in ()).throw(RuntimeError("a@alpha.com broke it")))
    return db


def test_on_github_the_log_names_nobody_and_the_words_are_kept_privately(monkeypatch, capsys):
    db = _pass_with_a_client(monkeypatch)
    monkeypatch.setenv("GITHUB_ACTIONS", "true")
    text = operator.run(send=True, digest=True)
    out = "".join(capsys.readouterr())
    assert "a@alpha.com" in text and "a@alpha.com" in str(db.rows("funnel_events"))
    assert "alpha" not in out.lower() and "Operator pass done" in out and "RuntimeError" in out


def test_on_the_founders_own_machine_it_still_says_everything(monkeypatch, capsys):
    _pass_with_a_client(monkeypatch)
    monkeypatch.delenv("GITHUB_ACTIONS", raising=False)
    operator.run(send=True)
    assert "a@alpha.com" in capsys.readouterr().out


def test_an_email_that_fails_on_github_does_not_print_its_address(monkeypatch, capsys):
    import io
    import urllib.error
    from hubricon_engine import notify

    def refuse(*_a, **_k):
        raise urllib.error.HTTPError("u", 403, "no", {}, io.BytesIO(b"a@alpha.com is not allowed"))
    monkeypatch.setenv("RESEND_API_KEY", "x")
    monkeypatch.setenv("GITHUB_ACTIONS", "true")
    monkeypatch.setattr(notify.test_mode, "route_email", lambda to, subject: (to, subject))
    monkeypatch.setattr(notify.urllib.request, "urlopen", refuse)
    assert notify.send_email("a@alpha.com", "s", "t") is False
    err = capsys.readouterr().err
    assert "HTTP 403" in err and "alpha" not in err
