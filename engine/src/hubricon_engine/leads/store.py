"""Where the list lives: public.call_leads, one row for every business the engine has read (qualified
or not, so none is read twice), public.lead_cursors, where each source resumes, and the phone column
of public.suppressions, the do-not-call list (supabase/migrations/20261205000001_call_leads.sql).

MemoryStore is the same thing in a dict, for the tests and a dry run.
"""

from __future__ import annotations

import re

TABLE = "call_leads"
# a lead that qualified but has no competitor yet: stored as not qualified, matched on a later night
WAITING = "no local competitor read yet"
POOL_COLUMNS = "source_key, business, domain, category, employees, fact, website, qualified, out_reason, phone, city"


def digits(phone) -> str | None:
    d = re.sub(r"\D", "", str(phone or ""))
    if len(d) == 11 and d[0] == "1":
        d = d[1:]
    return d if len(d) == 10 else None


def _taken(r: dict) -> bool:
    """A number already a lead's, or a waiting lead's: a waiting lead becomes a lead the night its
    competitor is read, and the table holds one lead per number (call_leads_phone)."""
    return bool(r.get("phone")) and (bool(r.get("qualified")) or r.get("out_reason") == WAITING)


def namecity(name, city) -> str:
    return re.sub(r"[^a-z0-9]", "", f"{name or ''}|{city or ''}".lower())


def group_of(source_key: str) -> str:
    """The business a source row belongs to: every outlet on one Texas taxpayer number is one business
    ('tx:<taxpayer>:<outlet>' -> 'tx:<taxpayer>'); any other source's row is its own."""
    return source_key.rsplit(":", 1)[0] if source_key.startswith("tx:") else source_key


class MemoryStore:
    def __init__(self, rows=None, suppressed=(), cursors=None):
        self.rows = {r["source_key"]: dict(r) for r in rows or []}
        self.suppressed = {digits(p) for p in suppressed}
        self.cursors = dict(cursors or {})

    def known(self, metro_key):
        rows = self.rows.values()
        return {"keys": set(self.rows), "groups": {group_of(k) for k in self.rows},
                "phones": {r["phone"] for r in rows if _taken(r)},
                "domains": {r["domain"] for r in rows if r.get("domain")},
                "names": {namecity(r.get("business"), r.get("city")) for r in rows}}

    def suppressed_phones(self):
        return set(self.suppressed)

    def pool(self, metro_key):
        return [dict(r) for r in self.rows.values() if r.get("metro") == metro_key]

    def cursor(self, source, metro_key):
        return self.cursors.get((source, metro_key))

    def set_cursor(self, source, metro_key, value):
        self.cursors[(source, metro_key)] = value

    def write(self, rows):
        for r in rows:
            self.rows[r["source_key"]] = {**self.rows.get(r["source_key"], {}), **r}
        return len(rows)

    def update(self, source_key, fields):
        self.rows[source_key].update(fields)

    def buffer(self, metro_key):
        return sum(1 for r in self.rows.values() if r.get("metro") == metro_key and r.get("qualified")
                   and (r.get("status") or "new") == "new" and r.get("phone") not in self.suppressed)


class SupabaseStore:
    def __init__(self, db):
        self.db = db

    def _all(self, columns, **eq):
        out, start = [], 0
        while True:
            q = self.db.table(TABLE).select(columns)
            for k, v in eq.items():
                q = q.eq(k, v)
            page = q.range(start, start + 999).execute().data or []
            out += page
            if len(page) < 1000:
                return out
            start += 1000

    def known(self, metro_key):
        rows = self._all("source_key, phone, domain, business, city, qualified, out_reason")
        return {"keys": {r["source_key"] for r in rows}, "groups": {group_of(r["source_key"]) for r in rows},
                "phones": {r["phone"] for r in rows if _taken(r)},
                "domains": {r["domain"] for r in rows if r.get("domain")},
                "names": {namecity(r.get("business"), r.get("city")) for r in rows}}

    def suppressed_phones(self):
        rows = self.db.table("suppressions").select("phone").not_.is_("phone", "null").execute().data or []
        return {digits(r["phone"]) for r in rows}

    def pool(self, metro_key):
        return self._all(POOL_COLUMNS, metro=metro_key)

    def cursor(self, source, metro_key):
        rows = self.db.table("lead_cursors").select("cursor").eq("source", source).eq("metro", metro_key).execute().data or []
        return rows[0]["cursor"] if rows else None

    def set_cursor(self, source, metro_key, value):
        self.db.table("lead_cursors").upsert({"source": source, "metro": metro_key, "cursor": value}, on_conflict="source,metro").execute()

    def write(self, rows):
        for i in range(0, len(rows), 200):
            self.db.table(TABLE).upsert(rows[i:i + 200], on_conflict="source_key").execute()
        return len(rows)

    def update(self, source_key, fields):
        self.db.table(TABLE).update(fields).eq("source_key", source_key).execute()

    def buffer(self, metro_key):
        got = (self.db.table(TABLE).select("source_key", count="exact").eq("metro", metro_key).eq("qualified", True)
               .eq("status", "new").limit(1).execute())
        return got.count or 0
