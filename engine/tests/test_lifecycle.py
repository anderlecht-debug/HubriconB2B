"""The five stages and what each may be sent. The rule the machine was missing:
nobody is treated as a client before they say yes, and nobody who said no or
left is sent anything unasked."""

from datetime import datetime, timezone

from hubricon_engine import lifecycle

NOW = datetime(2026, 10, 5, 12, tzinfo=timezone.utc)


def test_a_booking_before_its_call_is_booked():
    assert lifecycle.stage({"status": "pending"}, "2026-10-06T15:00:00Z", NOW) == "booked"
    assert lifecycle.stage({"status": "pending"}, None, NOW) == "booked"


def test_after_the_call_with_no_answer_recorded_it_is_called():
    assert lifecycle.stage({"status": "pending"}, "2026-10-02T15:00:00Z", NOW) == "called"


def test_the_yes_is_the_card_saved():
    c = {"status": "pending", "retainer_started_at": "2026-10-03T00:00:00Z"}
    assert lifecycle.stage(c, "2026-10-02T15:00:00Z", NOW) == "agreed"
    assert lifecycle.stage({"status": "active"}, None, NOW) == "agreed"


def test_no_and_leaving_beat_everything_else():
    assert lifecycle.stage({"status": "declined", "retainer_started_at": "2026-10-03"}, None, NOW) == "declined"
    assert lifecycle.stage({"status": "churned", "retainer_started_at": "2026-10-03"}, None, NOW) == "churned"


def test_nothing_that_belongs_to_a_client_reaches_someone_who_has_not_said_yes():
    for s in ("booked", "called"):
        for kind in ("moves",):
            assert not lifecycle.may_send(s, kind), (s, kind)


def test_only_a_client_who_said_yes_is_sent_a_call():
    assert lifecycle.ALLOWED["agreed"] == {"moves"}
    assert lifecycle.ALLOWED["booked"] == lifecycle.ALLOWED["called"] == frozenset()


def test_a_no_or_an_exit_silences_every_automated_email():
    for s in ("declined", "churned"):
        assert lifecycle.ALLOWED[s] == frozenset()


def test_ts_reads_every_timestamp_the_database_hands_back():
    """lifecycle.ts is public: go-live reads the yes and each grade's day through it."""
    assert lifecycle.ts("2026-10-01T09:30:00Z") == datetime(2026, 10, 1, 9, 30, tzinfo=timezone.utc)
    assert lifecycle.ts("2026-10-01T09:30:00") == datetime(2026, 10, 1, 9, 30, tzinfo=timezone.utc)
    assert lifecycle.ts(datetime(2026, 10, 1)) == datetime(2026, 10, 1, tzinfo=timezone.utc)
    assert lifecycle.ts(None) is None and lifecycle.ts("not a date") is None
