"""No test reaches the network, whatever is on this machine's disk.

The call list's fetcher (leads/fetch.py) is a real HTTP client. Its transport
is disarmed for the whole session: any test that constructs a real Fetcher and
calls it fails loudly with the URL it tried, instead of going out to the
internet. Tests inject their own transport and are unaffected.
"""

import pytest

from hubricon_engine.leads import fetch as fetchmod


class NetworkAccessInTest(RuntimeError):
    pass


@pytest.fixture(autouse=True)
def _no_network(monkeypatch):
    def refuse(target, *args, **kwargs):
        raise NetworkAccessInTest(f"a test tried to reach {target!r}. Inject a transport instead.")

    monkeypatch.setattr(fetchmod, "_urllib_transport", lambda jar: refuse)


@pytest.fixture(autouse=True)
def _live_paths(monkeypatch):
    """The suite tests the live paths: a prospect that clears every gate, a charge, an email. TEST_MODE
    (test_mode.py) is on by default everywhere else, so here it is off unless a test turns it on;
    tests/test_test_mode.py tests test mode itself."""
    monkeypatch.setenv("TEST_MODE", "off")
