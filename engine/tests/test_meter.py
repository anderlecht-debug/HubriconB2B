"""The meter: every cost driver counted where it is incurred, attributed to the
account whose work it was, and never able to break the work it counts."""

import io
import types

import pytest

from hubricon_engine import meter
from econdb import EconDB

GITHUB_ENV = ("GITHUB_ACTIONS", "GITHUB_RUN_ID", "GITHUB_RUN_ATTEMPT", "GITHUB_JOB", "GITHUB_WORKFLOW")


@pytest.fixture(autouse=True)
def _fresh(monkeypatch):
    for k in GITHUB_ENV:
        monkeypatch.delenv(k, raising=False)
    meter.unbind()
    yield
    meter.unbind()


def _usage(**kw):
    base = {"input_tokens": 0, "output_tokens": 0, "cache_creation_input_tokens": 0,
            "cache_read_input_tokens": 0, "iterations": None}
    base.update(kw)
    return types.SimpleNamespace(**base)


def _events(db, **match):
    return [r for r in db.rows("usage_events") if all(r.get(k) == v for k, v in match.items())]


class _Response(io.BytesIO):
    status = 200

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def _fake_anthropic(monkeypatch, text, model, usage):
    """The SDK client, answering on both the plain and the beta surface."""
    import anthropic

    class Messages:
        def create(self, **kw):
            return types.SimpleNamespace(stop_reason="end_turn", model=model, usage=usage,
                                         content=[types.SimpleNamespace(type="text", text=text)])

    class Client:
        def __init__(self, **kw):
            self.messages = Messages()
            self.beta = types.SimpleNamespace(messages=Messages())

    monkeypatch.setattr(anthropic, "Anthropic", Client)


def test_tokens_come_from_the_responses_own_usage_and_belong_to_the_account_in_scope():
    db = EconDB()
    meter.bind(db)
    reply = types.SimpleNamespace(model="claude-fable-5-1",
                                  usage=_usage(input_tokens=1200, output_tokens=340, cache_read_input_tokens=None))
    with meter.account(client_id="c1", component="issue", timed=False):
        meter.anthropic(reply, "narrate", requested_model="claude-fable-5-1")
    rows = _events(db)
    assert [(r["unit"], r["quantity"]) for r in rows] == [("input_tokens", 1200), ("output_tokens", 340)]
    assert {(r["service"], r["item"], r["client_id"], r["component"], r["runner"]) for r in rows} == \
        {("anthropic", "claude-fable-5-1", "c1", "narrate", "local")}
    assert all(r["detail"] == {"attempt": "served"} for r in rows)
    # Counted outside any scope, it is the machine's own.
    meter.anthropic(reply, "narrate")
    assert _events(db)[-1]["client_id"] is None and _events(db)[-1]["prospect_id"] is None
    # A cache write and a cache read are their own units.
    meter.anthropic(types.SimpleNamespace(model="claude-opus-5", usage=_usage(
        input_tokens=10, cache_creation_input_tokens=4000, cache_read_input_tokens=9000)), "triage")
    assert [(r["unit"], r["quantity"]) for r in _events(db, item="claude-opus-5")] == \
        [("input_tokens", 10), ("cache_write_tokens", 4000), ("cache_read_tokens", 9000)]


def test_a_fallback_reply_is_counted_once_per_attempt_at_the_model_that_ran_it():
    db = EconDB()
    meter.bind(db)
    declined = types.SimpleNamespace(type="message", model="claude-fable-5-1", input_tokens=800, output_tokens=0,
                                     cache_creation_input_tokens=0, cache_read_input_tokens=0)
    served = types.SimpleNamespace(type="fallback_message", model="claude-opus-4-8", input_tokens=900,
                                   output_tokens=300, cache_creation_input_tokens=0, cache_read_input_tokens=0)
    reply = types.SimpleNamespace(model="claude-opus-4-8",
                                  usage=_usage(input_tokens=900, output_tokens=300, iterations=[declined, served]))
    meter.anthropic(reply, "narrate", requested_model="claude-fable-5-1")
    got = [(r["item"], r["unit"], r["quantity"], r["detail"]["attempt"]) for r in _events(db)]
    assert got == [("claude-fable-5-1", "input_tokens", 800, "declined"),
                   ("claude-opus-4-8", "input_tokens", 900, "served"),
                   ("claude-opus-4-8", "output_tokens", 300, "served")]
    # The top-level usage is the served attempt again, and is not added twice.
    assert sum(r["quantity"] for r in _events(db, unit="input_tokens")) == 1700
    assert _events(db)[-1]["detail"]["requested"] == "claude-fable-5-1"


class _Exploding:
    def __getattr__(self, name):
        raise RuntimeError(f"no {name}")


def test_nothing_in_the_capture_path_can_raise_into_the_caller(monkeypatch):
    class Hostile:
        def table(self, name):
            raise TypeError("a client in a state nobody expected")

    meter.bind(Hostile())
    weird = [None, object(), _Exploding(), types.SimpleNamespace(usage=_Exploding()),
             types.SimpleNamespace(model=7, usage=_usage(input_tokens="12", output_tokens=float("nan"),
                                                          iterations=[_Exploding()])),
             types.SimpleNamespace(usage=types.SimpleNamespace(input_tokens=-5, output_tokens=True,
                                                               iterations="not a list"))]
    for reply in weird:
        assert meter.anthropic(reply, "narrate", requested_model="claude-opus-5") is None
    assert meter.characters("elevenlabs", "many", "tts") is None
    assert meter.characters("elevenlabs", 10 ** 12, "tts") is None
    assert meter.email() is None
    # And a quantity that is not a finite count never becomes a row.
    counted = EconDB()
    meter.bind(counted)
    meter.characters("elevenlabs", float("inf"), "tts")
    meter.anthropic(types.SimpleNamespace(model="m", usage=_usage(input_tokens=float("inf"), output_tokens=-3)),
                    "narrate")
    assert counted.rows("usage_events") == []
    meter.bind(Hostile())

    # The meter's own parts failing outright, one by one.
    for part in ("_row", "_write", "_enter", "_leave", "_start_job", "_end_job"):
        monkeypatch.setattr(meter, part, lambda *a, **k: 1 / 0)
    assert meter.anthropic(types.SimpleNamespace(model="m", usage=_usage(input_tokens=5)), "narrate") is None
    assert meter.email() is None
    with meter.account(client_id="c1", component="issue"):
        pass
    with meter.job("sweep"):
        pass
    assert meter.metered("issue")(lambda db, client: "published")(None, {"id": "c1"}) == "published"
    # ...while the work's own failure is still its own, untouched.
    with pytest.raises(KeyError, match="the work's own error"):
        with meter.account(client_id="c1"):
            raise KeyError("the work's own error")


def test_metered_work_keeps_its_own_result_and_its_own_errors_and_is_timed_once():
    db = EconDB()
    meter.bind(db)

    @meter.metered("issue")
    def publish(db_, client, n):
        with meter.account(client_id=client["id"], component="letter"):   # same account: no second clock
            return n * 2

    @meter.metered("sweep")
    def sweep(db_, client):
        raise ValueError("the sweep's own failure")

    assert publish(None, {"id": "c1"}, 21) == 42 and publish.__name__ == "publish"
    with pytest.raises(ValueError, match="own failure"):
        sweep(None, {"id": "c2"})
    secs = _events(db, unit="seconds")
    assert [(r["client_id"], r["component"], r["service"]) for r in secs] == \
        [("c1", "issue", "engine"), ("c2", "sweep", "engine")]
    assert all(r["quantity"] >= 0 and r["detail"]["started_at"] for r in secs)
    # A second argument that is not a client row is nobody's, and the work still runs.
    assert meter.metered("x")(lambda db_, c: "ran")(None, "not-a-row") == "ran"
    assert len(_events(db, unit="seconds")) == 2                         # untimed: no account to time


def test_a_scheduled_command_is_one_job_event_carrying_its_github_run(monkeypatch):
    db = EconDB()
    meter.bind(db)
    env = {"GITHUB_ACTIONS": "true", "GITHUB_RUN_ID": "991", "GITHUB_RUN_ATTEMPT": "1",
           "GITHUB_JOB": "operator", "GITHUB_WORKFLOW": "Hourly operator"}
    for k, v in env.items():
        monkeypatch.setenv(k, v)
    with meter.job("operator"):
        meter.email()
    jobs = _events(db, component="job")
    assert len(jobs) == 1 and jobs[0]["item"] == "operator" and jobs[0]["runner"] == "github_actions"
    assert jobs[0]["client_id"] is None and jobs[0]["unit"] == "seconds"
    assert jobs[0]["detail"] == {"outcome": "ok", "github_run_id": "991", "github_run_attempt": "1",
                                 "github_job": "operator", "github_workflow": "Hourly operator"}
    assert _events(db, unit="emails")[0]["job"] == "operator"
    # A command that exits non-zero is counted, and still exits.
    with pytest.raises(SystemExit):
        with meter.job("leads"):
            raise SystemExit("the night's refill stopped")
    assert _events(db)[-1]["item"] == "leads" and _events(db)[-1]["detail"]["outcome"] == "exit"
    # A command nobody schedules is no job event, though what it does is named for it.
    with meter.job("script"):
        meter.email()
    assert _events(db)[-1]["unit"] == "emails" and _events(db)[-1]["job"] == "script"
    assert not _events(db, item="script")
    meter.email()
    assert _events(db)[-1]["job"] is None                                # the name ends with the command


def test_connecting_to_the_database_is_what_binds_the_meter(monkeypatch):
    from hubricon_engine import db as dbmod
    bound = EconDB()
    monkeypatch.setattr(dbmod.config, "load", lambda: {"supabase_url": "https://x", "service_role_key": "k"})
    monkeypatch.setattr(dbmod, "create_client", lambda url, key: bound)
    assert dbmod.connect() is bound
    meter.email()
    assert len(bound.rows("usage_events")) == 1


def test_with_no_database_bound_nothing_is_written_and_nothing_is_left_behind():
    reply = types.SimpleNamespace(model="m", usage=_usage(input_tokens=5))
    meter.anthropic(reply, "narrate")
    meter.email()
    meter.characters("elevenlabs", 5, "tts")
    with meter.account(client_id="c1"):
        meter.email()
    with meter.job("operator"):
        pass
    assert meter._scopes.get() == () and meter._job.get() is None
