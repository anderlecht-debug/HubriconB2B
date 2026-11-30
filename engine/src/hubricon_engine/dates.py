"""Dates written without a leading zero, the same on every platform.

`%-d` ("September 1", not "September 01") is a glibc and macOS extension to strftime. Windows'
C library refuses it with "ValueError: Invalid format string", which broke every email, notice
and test that prints a date on the founder's Windows desktop (2026-11-30). CI and the scheduled
jobs run on Ubuntu, where it works, so nothing in production was affected.

Wrap the date and keep the format as written:

    f"due by {nopad(due):%b %-d}"            # in an f-string
    nopad(day).strftime("%b %-d")            # as a call

`%-d`, `%-m`, `%-H` and `%-I` are written out here from the date's own fields; every other code
goes to the platform's strftime unchanged.
"""
from __future__ import annotations

import re

_NOPAD = re.compile(r"%-([dmHI])")


def _field(d, code: str) -> str:
    if code == "d":
        return str(d.day)
    if code == "m":
        return str(d.month)
    if code == "H":
        return str(d.hour)
    return str(d.hour % 12 or 12)  # I: the 12-hour clock


def expand(d, spec: str) -> str:
    """The format with each %-X replaced by its value, safe for any platform's strftime."""
    return _NOPAD.sub(lambda m: _field(d, m.group(1)).replace("%", "%%"), spec)


class nopad:
    """A date or datetime whose strftime and format() understand %-d, %-m, %-H and %-I."""

    __slots__ = ("_d",)

    def __init__(self, d):
        self._d = d

    def strftime(self, spec: str) -> str:
        return self._d.strftime(expand(self._d, spec))

    def __format__(self, spec: str) -> str:
        return format(self._d, expand(self._d, spec))
