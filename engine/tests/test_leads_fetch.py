"""The call list's fetcher: a page that is missing, errored or cut off is None, never an error that ends the night."""

import urllib.error
import zlib

from hubricon_engine.leads.fetch import Fetcher


def _fetcher(transport, slept=None):
    slept = [] if slept is None else slept
    return Fetcher(transport=transport, sleep=slept.append, clock=lambda: 0.0)


def test_a_page_is_its_text_and_is_counted():
    f = _fetcher(lambda url, headers, timeout: (200, "<html>ok</html>"))
    assert f.get("https://example.test/") == "<html>ok</html>"
    assert f.stats["ok"] == 1 and f.stats["chars"] == len("<html>ok</html>")


def test_a_page_cut_off_on_the_way_is_none_not_an_error():
    # on 2026-12-04 one such site ended the list engine's whole night
    def cut(url, headers, timeout):
        raise zlib.error("incomplete or truncated stream")

    f = _fetcher(cut)
    assert f.get("https://example.test/") is None
    assert f.stats["errors"] == 1


def test_a_missing_page_is_none_and_counted_as_missing():
    def missing(url, headers, timeout):
        raise urllib.error.HTTPError(url, 404, "Not Found", {}, None)

    f = _fetcher(missing)
    assert f.get("https://example.test/gone") is None
    assert f.stats["missing"] == 1


def test_a_throttled_host_is_waited_on_once_and_tried_once_more():
    calls, slept = [], []

    def busy_then_ok(url, headers, timeout):
        calls.append(url)
        if len(calls) == 1:
            raise urllib.error.HTTPError(url, 429, "Too Many Requests", {}, None)
        return 200, "fine"

    f = _fetcher(busy_then_ok, slept)
    assert f.get("https://example.test/") == "fine"
    assert len(calls) == 2 and f.stats["throttled"] == 1 and f.throttle_pause in slept


def test_each_host_keeps_its_own_pace():
    slept = []
    f = Fetcher(transport=lambda u, h, t: (200, "x"), sleep=slept.append, clock=lambda: 0.0, jitter=0.0)
    f.get("https://a.test/1")
    f.get("https://b.test/1")
    assert slept == []                      # two hosts, no wait
    f.get("https://a.test/2")
    assert slept == [f.min_interval]        # the same host again waits its interval
