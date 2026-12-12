"""The nightly refill (SPEC 13.1, "Never run dry"): pull new businesses, check each website against the
criteria, remove duplicates, find the competitor, and add at least 300.

    refill(store, metro, sources, get, resolve, now, want=300) -> report
    competitor_for(lead, pool) -> (name, fact, url) or None
    buffer_days(store, metro) -> days of new leads at 300 a day

A source is (name, next) where next(cursor) -> (businesses, cursor, exhausted); the pass takes them in
order and stops once `want` leads are added. Every business read is written, qualified or not, so no
night reads one twice. No single failure costs the night: a website that breaks the reader costs that
business (left unwritten, so it is offered again), a source that fails stops where it was while the others
go on, and the cursors are saved only after the rows, so a night that dies skips nothing. A night that loses
the network (`online`, checked whenever a business shows no website and after every batch) stops at the first
business it could not read and writes none of those: offline, every business looks like one with no website.
A lead's competitor is the biggest business of the same kind in the same metro
that the engine has read, with one true fact from that business's own website; a lead whose kind has
no such business yet waits ("no local competitor read yet") and is matched on a later night.
"""

from __future__ import annotations

import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from .criteria import BROAD_KINDS, qualify, screen
from .metros import phone_place
from .names import is_given_name
from .store import WAITING, digits, group_of, namecity
from .website import find_site, read_site, resolves

PER_DAY = 300
TOO_BROAD = "its kind is too broad to name a competitor"
# what a business looks like when the network, not the business, is missing
OFFLINE_LOOKS = frozenset(("no website found", "no published phone"))
DUPLICATE = "a duplicate of a business already read"


def competitor_for(lead: dict, pool: list[dict]):
    """The biggest business of the same kind in the same metro, with a fact from its own site; the one
    taking orders through an app before another of the same size. None for a kind too broad to have rivals."""
    if lead.get("category") in BROAD_KINDS:
        return None
    same = [b for b in pool if b.get("fact") and b.get("category") == lead.get("category")
            and b.get("source_key") != lead.get("source_key")
            and not (b.get("domain") and b.get("domain") == lead.get("domain"))
            and namecity(b.get("business"), "") != namecity(lead.get("business"), "")]
    if not same:
        return None
    b = min(same, key=lambda x: (-(x.get("employees") or 0), "through" not in x["fact"], (x.get("business") or "").lower()))
    return b["business"], b["fact"], b.get("website")


def _priority(row: dict, metro: dict | None = None) -> int:
    """Answer-rate proxies (SPEC 13.1): the owner's own line, an owner-run business and a local number first."""
    local = 1 if metro and phone_place(row.get("phone"), metro) == "local" else 0
    return (2 if row.get("owner_name") else 0) + (2 if row.get("phone_kind") == "direct" else 0) + (1 if row.get("ordering_app") else 0) + local


PLACE_RANK = {"local": 0, "texas": 1, "toll-free": 2, "elsewhere": 3}


def read_business(b: dict, metro: dict, get, resolve, at: str) -> dict:
    b = {k: v for k, v in b.items() if k != "_pos"}
    # what the source alone rules out (a chain, a giant, not a wholesaler) costs no website read
    url = None if screen(b) else find_site(get, b, resolve)
    site = read_site(get, url, rank=lambda d: PLACE_RANK[phone_place(d, metro)]) if url else None
    q = qualify(b, site)
    # the state's permit names a sole owner, a directory its contact; a website's owner only when the name is a
    # person's (website.py). Hagen opens with the first name, so a source's owner is kept only when its first word is
    # a given name: a sole owner filed as "ACME PRODUCE" or a directory's "Acme Holdings LLC" would have him ask for
    # "Acme" (lead counterexamples, 2026-12-11)
    owner = next((o for o in (b.get("owner"), (site or {}).get("owner")) if o and is_given_name(o.split()[0])), None)
    listed = digits(b.get("phone"))
    # the owner's own line off the website beats a directory's main number; else the directory's, else the site's
    if site and site.get("phone_kind") == "direct":
        phone, kind = site["phone"], "direct"
    elif listed:
        phone, kind = listed, "main"
    else:
        phone, kind = (site or {}).get("phone"), (site or {}).get("phone_kind")
    row = {
        "source_key": b["source_key"], "source": b["source"], "metro": metro["key"], "tz": metro["tz"],
        "business": b["name"], "legal_name": b.get("legal_name"), "owner_name": owner,
        "owner_first": owner.split()[0] if owner else None,
        "phone": phone, "phone_kind": kind if phone else None,
        "city": b.get("city"), "state": b.get("state") or metro["state"], "naics": b.get("naics"),
        "category": q["category"], "sells": q["sells"], "employees": b.get("employees") or (site or {}).get("employees"),
        "website": (site or {}).get("url"), "domain": (site or {}).get("domain"), "ordering_app": q["app"],
        "fact": q["fact"], "why": q["why"], "qualified": q["ok"], "out_reason": q["out"], "read_at": at,
    }
    if row["qualified"] and not phone:
        row["qualified"], row["out_reason"] = False, "no published phone"
    elif row["qualified"] and phone_place(phone, metro) == "elsewhere":
        # every number it publishes is another state's: a branch of a business run from there
        row["qualified"], row["out_reason"] = False, "its only number is out of state"
    return row


def refill(store, metro: dict, sources, get, resolve=resolves, now: datetime | None = None, want: int = PER_DAY,
           max_reads: int = 6000, deadline_s: float | None = None, clock=time.monotonic, log=print,
           workers: int = 1, online=None) -> dict:
    at = (now or datetime.now(timezone.utc)).isoformat()
    start = clock()
    known, suppressed = store.known(metro["key"]), store.suppressed_phones()
    pool = store.pool(metro["key"])
    added, read, dup, skipped, lost = [], [], 0, [], []

    def full():
        return bool(lost) or len(added) >= want or len(read) >= max_reads or (
            deadline_s is not None and clock() - start > deadline_s)

    def look(b):
        # one website that breaks the reader costs that business, never the night: it is not written, so the
        # source offers it again when it next comes round
        try:
            row = read_business(b, metro, get, resolve, at)
        except Exception as err:  # noqa: BLE001 - any one site's fault
            skipped.append(f"{b.get('name')}: {type(err).__name__}: {err}")
            known["keys"].discard(b["source_key"])
            return None
        if online and row["out_reason"] in OFFLINE_LOOKS and not online():
            lost.append(b)
            return None
        return row

    def take(row):
        nonlocal dup
        if row["qualified"] and row["phone"] in suppressed:
            row["qualified"], row["out_reason"] = False, "on the do-not-call list"
        if (row["domain"] and row["domain"] in known["domains"]) or (row["qualified"] and row["phone"] in known["phones"]):
            # kept, so no later night reads it again, but never offered
            row["qualified"], row["out_reason"], row["fact"] = False, DUPLICATE, None
            read.append(row)
            dup += 1
            return
        if row["domain"]:
            known["domains"].add(row["domain"])
        if row["qualified"]:
            known["phones"].add(row["phone"])
        read.append(row)
        pool.append(row)
        if row["qualified"]:
            added.append(row)

    # where each source resumes, saved only once the night's rows are written: a night that dies before
    # then has moved no cursor past a business it never saved
    cursors, failed = {}, []
    for name, nxt in sources:
        cursor, exhausted = store.cursor(name, metro["key"]), False
        while not full() and not exhausted:
            prev = cursor
            try:
                batch, cursor, exhausted = nxt(cursor)
            except Exception as err:  # noqa: BLE001 - the state's server timing out, a key refused
                # a source that fails stops for the night where it was; the other sources go on
                failed.append(f"{name}: {type(err).__name__}: {err}")
                break
            fresh_batch, stopped_at = [], None
            for pos, b in enumerate(batch):
                b = {**b, "_pos": pos}
                key_nc, group = namecity(b.get("name"), b.get("city")), group_of(b["source_key"])
                # one outlet of a taxpayer is read: its other outlets are the same business, the same owner
                if b["source_key"] in known["keys"] or key_nc in known["names"] or group in known["groups"]:
                    dup += 1
                    continue
                known["keys"].add(b["source_key"])
                known["names"].add(key_nc)
                known["groups"].add(group)
                fresh_batch.append(b)
            # each business's website is read in parallel (each host keeps its own pace); the checks
            # against what is already known run in order, so the result is the same as one at a time
            for i in range(0, len(fresh_batch), max(workers, 1) * 4):
                if full():
                    stopped_at = fresh_batch[i]["_pos"]
                    break
                chunk = fresh_batch[i:i + max(workers, 1) * 4]
                if workers > 1:
                    with ThreadPoolExecutor(max_workers=workers) as pool_ex:
                        rows = list(pool_ex.map(look, chunk))
                else:
                    rows = [look(b) for b in chunk]
                if online and not lost and not online():
                    # the network went while this batch was read: none of it is trusted
                    lost.extend(chunk)
                    rows = []
                for row in rows:
                    if row:
                        take(row)
                if lost:
                    # the next night starts at the first business the network cost this one
                    stopped_at = min(b["_pos"] for b in lost)
                    break
            if stopped_at is not None and isinstance(cursor, int):
                # the night ended inside this page: the next one starts at the first business not read
                cursor, exhausted = int(prev or 0) + stopped_at, False
                for b in fresh_batch:
                    if b["_pos"] >= stopped_at:
                        known["keys"].discard(b["source_key"])
                        known["groups"].discard(group_of(b["source_key"]))
            # an exhausted source starts over on its next night: only permits it has not read are new
            cursors[name] = 0 if exhausted and isinstance(cursor, int) else cursor
        if full():
            break

    # each lead's competitor, from everything read in this metro; leads still waiting from earlier nights too
    fresh = {id(r) for r in read}
    waiting = [r for r in pool if not r.get("qualified") and r.get("out_reason") == WAITING and id(r) not in fresh]
    was_waiting = {id(r) for r in waiting}
    matched = []
    for row in added + waiting:
        c = competitor_for(row, pool)
        if c:
            row["competitor"], row["competitor_fact"], row["competitor_url"] = c
            row["qualified"], row["out_reason"] = True, None
            row["priority"] = _priority(row, metro)
            if id(row) in was_waiting:
                matched.append(row)
        else:
            # a broad kind never finds a rival, so it does not wait for one night after night
            row["qualified"], row["out_reason"] = False, TOO_BROAD if row.get("category") in BROAD_KINDS else WAITING
    for row in read:
        row.setdefault("competitor", None)
        row.setdefault("competitor_fact", None)
        row.setdefault("competitor_url", None)
        row.setdefault("priority", _priority(row, metro) if row["qualified"] else 0)
    store.write(read)
    for r in matched:
        store.update(r["source_key"], {k: r[k] for k in ("competitor", "competitor_fact", "competitor_url", "qualified", "out_reason", "priority")})
    for name, value in cursors.items():
        store.set_cursor(name, metro["key"], value)
    new_leads = [r for r in added if r["qualified"]] + matched
    out_after = Counter(r["out_reason"] for r in read if not r["qualified"] and r["out_reason"] != DUPLICATE)
    report = {"metro": metro["key"], "read": len(read), "added": len(new_leads), "duplicates": dup,
              "skipped": len(skipped), "failed_sources": failed, "out": dict(out_after.most_common()),
              "buffer": store.buffer(metro["key"]), "buffer_days": round(store.buffer(metro["key"]) / PER_DAY, 1)}
    report["offline"] = bool(lost)
    if lost:
        log(f"  the network went down: the night stopped at {lost[0].get('name')}, and the next one starts there")
    for why in failed:
        log(f"  a source failed and stopped for the night: {why}")
    for why in skipped[:20]:
        log(f"  not read, offered again later: {why}")
    log(f"{metro['name']}: read {report['read']}, added {report['added']} leads, {dup} duplicates skipped; "
        f"buffer {report['buffer']} leads, {report['buffer_days']} days.")
    return report


def refill_metros(store, metros: list[dict], sources_for, get, want: int = PER_DAY, deadline_s: float | None = None,
                  clock=time.monotonic, min_left_s: float = 60, **kw) -> list[dict]:
    """A night across several metros, one at a time and in order: each takes what is still wanted in the time
    still left, so a metro whose permits are all read hands the night to the next one."""
    start, reports = clock(), []
    for m in metros:
        left = None if deadline_s is None else deadline_s - (clock() - start)
        if want <= 0 or (left is not None and left < min_left_s):
            break
        report = refill(store, m, sources_for(m), get, want=want, deadline_s=left, clock=clock, **kw)
        reports.append(report)
        want -= report["added"]
        if report.get("offline"):
            break   # the next metro would only lose the network too
    return reports


def buffer_days(store, metro_key: str) -> float:
    return round(store.buffer(metro_key) / PER_DAY, 1)
