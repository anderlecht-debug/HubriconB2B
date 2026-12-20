from datetime import date, datetime, timezone

from hubricon_engine.onboarding import is_internal


def test_internal_addresses_never_become_prospects_or_clients():
    assert is_internal("hagen.hds@gmail.com")
    assert is_internal("HAGEND.S25@gmail.com")
    assert is_internal("dryrun@hubricon.internal")
    assert is_internal("anyone@gethubricon.com")
    assert is_internal("someone@example.com")
    assert is_internal("real@brand.com", "John Doe")
    assert not is_internal("real@brand.com", "Priya Patel")
    assert is_internal("")


CALL = datetime(2026, 10, 2, 15, 0, tzinfo=timezone.utc)
AGREED = {"start": date(2026, 10, 1), "end": date(2026, 10, 31), "free_end": date(2026, 10, 31), "fee": 6000.0,
          "first_read": False, "has_files": False, "drafts": 0, "next_sweep": datetime(2026, 10, 5, 11, tzinfo=timezone.utc),
          "kickoff_at": None, "veto_hours": 72}


