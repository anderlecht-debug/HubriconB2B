"""Polite fetching of the public pages the call list reads: a business's own website.

One request a second per host, a little jitter, a named agent, and a page that is missing, errored or cut off is
None rather than an error. The night's refill reads hundreds of hosts at once, so each keeps its own pace.
`transport(url, headers, timeout) -> (status, text)` is injectable for tests.
"""

from __future__ import annotations

import gzip
import http.client
import http.cookiejar
import random
import time
import urllib.error
import urllib.parse
import urllib.request
import zlib

# A named agent with somewhere to complain to.
USER_AGENT = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) "
              "Chrome/128.0.0.0 Safari/537.36 (+https://gethubricon.com/bot)")


def _urllib_transport(jar: http.cookiejar.CookieJar):
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

    def transport(url: str, headers: dict, timeout: int) -> tuple[int, str]:
        req = urllib.request.Request(url, headers=headers)
        with opener.open(req, timeout=timeout) as res:
            raw = res.read()
            if raw[:2] == b"\x1f\x8b":
                raw = gzip.decompress(raw)
            return res.status, raw.decode("utf-8", "replace")

    return transport


class Fetcher:
    """`get(url)` → page text, or None when the page is missing or errored."""

    def __init__(self, min_interval: float = 1.0, jitter: float = 0.5, timeout: int = 20,
                 throttle_pause: float = 20.0, transport=None, sleep=time.sleep, clock=time.monotonic,
                 user_agent: str = USER_AGENT):
        self.transport = transport or _urllib_transport(http.cookiejar.CookieJar())
        self.min_interval, self.jitter, self.timeout = min_interval, jitter, timeout
        self.throttle_pause = throttle_pause  # 429/503: wait once, retry once
        self.sleep, self.clock, self.ua = sleep, clock, user_agent
        self._last: dict[str, float] = {}
        self.stats = {"requests": 0, "ok": 0, "missing": 0, "errors": 0, "throttled": 0, "chars": 0}

    def _pace(self, host: str) -> None:
        last = self._last.get(host)
        if last is not None:
            wait = self.min_interval + random.random() * self.jitter - (self.clock() - last)
            if wait > 0:
                self.sleep(wait)
        self._last[host] = self.clock()

    def get(self, url: str, headers: dict | None = None) -> str | None:
        host = urllib.parse.urlparse(url).netloc
        self._pace(host)
        hdrs = {
            "User-Agent": self.ua,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            "Accept-Encoding": "gzip",
            **(headers or {}),
        }
        self.stats["requests"] += 1
        for attempt in (1, 2):
            try:
                status, text = self.transport(url, hdrs, self.timeout)
                break
            except urllib.error.HTTPError as err:
                if err.code in (429, 503) and attempt == 1:
                    self.stats["throttled"] += 1
                    self.sleep(self.throttle_pause)
                    continue
                self.stats["missing" if err.code == 404 else "errors"] += 1
                return None
            # a page cut off or garbled on the way (a gzip body that ends early, a broken chunk) is a
            # failed fetch like any other: on 2026-12-04 one such site ended the list engine's whole night
            except (urllib.error.URLError, TimeoutError, OSError, ValueError,
                    EOFError, zlib.error, http.client.HTTPException):
                self.stats["errors"] += 1
                return None
        self.stats["chars"] += len(text)
        self.stats["ok"] += 1
        return text
