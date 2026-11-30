"""`hubricon call <client> --file move.json`: one sealed call, delivered.

The red team (29 Nov 2026, R1 and R4): a buyer who paid on /start with a bank
statement or typed prices could not be served. No model runs for them
(selfserve.BY_HAND), the inner loop's seal is a hash in a local run folder,
not a Record entry, and nothing wrote the call, sealed it on the Record or
marked when it reached them, so go-live could only ever charge on the day a
person happened to run it. This is the one path that does, in this order:

  1. read the move file and check it; every problem is named at once and
     nothing is written (check);
  2. write the call on the client's Record: a directives row, issued, its
     mandate explicit (the owner makes every move: selfserve.py), the range
     as its sealed band, and how and when it will be graded;
  3. seal it (seal.seal_called) before anything is sent: a call that is not on
     the chain is never delivered, and goes back to a draft nobody sees;
  4. email it to the client through the one client-email path
     (cli._send_client_email), with its short seal;
  5. mark it delivered: directives.notified_at, the moment the email was
     accepted for delivery.

Then, for a card client still waiting, go-live (golive.go_live) at once: the
card is charged the day the call is delivered, never on a seal alone.

Run again with the same file and it resumes where it stopped: the call is found
by its fingerprint (dedupe_key), never written twice, sealed once and sent
once. `--dry` checks everything and prints the email, writing nothing.

The move file (one JSON object; MOVE_EXAMPLE below):

  kind          "price" (what he charges), "cost" (what he pays) or "other"
  move          the move in words, as the owner will read it
  expected_usd  the dollars expected; low_usd and high_usd the range around it
  per           "month" (each month from the move) or "once"
  grade         {kind, on, by}: the grade's kind from grades.py (direct, price
                realised, forecast check, isolated or attributable), what it
                will be measured on, and the day (YYYY-MM-DD) it is due
  rests_on      [{file, lines?, says}]: the rows of his own files the call
                rests on, each with what it says
"""

from __future__ import annotations

from .dates import nopad
import hashlib
import json
import math
import os
from datetime import date, datetime, timedelta, timezone

from . import channels, golive, grades, lifecycle, selfserve

MOVE_KINDS = ("price", "cost", "other")
MODULE = {"price": "pricing", "cost": "general", "other": "general"}
PER = ("month", "once")
FIELDS = ("kind", "move", "expected_usd", "low_usd", "high_usd", "per", "grade", "rests_on")
GRADE_FIELDS = ("kind", "on", "by")
ROW_FIELDS = ("file", "lines", "says")
MAX_TEXT = 500
MAX_ROWS = 50
KIND_PREFIX = "referee_"          # measurement.REFEREE_PREFIX: graded by hand, never closed by a sweep
CHANNEL_ANY = "any"               # an owner-operator's call (migration 20261129000002)
EMAIL_KIND = "referee_call"
DELIVERED_EVENT = "referee_call_delivered"
PORTAL_URL = os.environ.get("INTAKE_BASE_URL", "https://www.hubricon.com") + "/portal"

MOVE_EXAMPLE = {
    "kind": "price",
    "move": "Raise the tune-up from $89 to $99.",
    "expected_usd": 1050,
    "low_usd": 900,
    "high_usd": 1200,
    "per": "month",
    "grade": {"kind": "price_realised",
              "on": "what customers paid for tune-ups, and how many you did, on your invoices",
              "by": "2027-01-17"},
    "rests_on": [{"file": "price_list", "lines": [2], "says": "Tune-up, $89, 120 a month"}],
}


class MoveError(ValueError):
    """A move file that cannot be sealed, with every problem in it."""

    def __init__(self, problems: list[str]):
        self.problems = problems
        super().__init__("; ".join(problems))


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _text(v) -> str | None:
    return v.strip() if isinstance(v, str) and v.strip() else None


def _money(v) -> float | None:
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
        return None
    return float(v)


def check(move, today: date | None = None) -> dict:
    """The move, checked and tidied, or MoveError naming every problem."""
    today = today or date.today()
    if not isinstance(move, dict):
        raise MoveError(["the file must hold one JSON object"])
    problems = [f"unknown key {k!r}: the keys are {', '.join(FIELDS)}" for k in move if k not in FIELDS]
    kind = move.get("kind")
    if kind not in MOVE_KINDS:
        problems.append('kind: "price" (what he charges), "cost" (what he pays) or "other"')
    text = _text(move.get("move"))
    if not text:
        problems.append("move: the move in words, as the owner will read it")
    elif len(text) > MAX_TEXT:
        problems.append(f"move: at most {MAX_TEXT} characters")
    money = {k: _money(move.get(k)) for k in ("expected_usd", "low_usd", "high_usd")}
    for k, v in money.items():
        if v is None:
            problems.append(f"{k}: a number of dollars")
    if None not in money.values() and not money["low_usd"] <= money["expected_usd"] <= money["high_usd"]:
        problems.append("the range: low_usd ≤ expected_usd ≤ high_usd")
    per = move.get("per")
    if per not in PER:
        problems.append('per: "month" or "once"')

    grade = move.get("grade")
    clean_grade = {}
    if not isinstance(grade, dict):
        problems.append("grade: {kind, on, by}")
    else:
        problems += [f"grade: unknown key {k!r}" for k in grade if k not in GRADE_FIELDS]
        g = grades.parse(grade.get("kind"))
        if g not in grades.CALLABLE:
            problems.append("grade.kind: one of " + ", ".join(f"{k} ({grades.KINDS[k]})" for k in grades.CALLABLE))
        on = _text(grade.get("on"))
        if not on:
            problems.append("grade.on: what the grade will be measured on")
        elif len(on) > MAX_TEXT:
            problems.append(f"grade.on: at most {MAX_TEXT} characters")
        by = None
        try:
            by = date.fromisoformat(str(grade.get("by")))
        except ValueError:
            problems.append("grade.by: the day the grade is due, YYYY-MM-DD")
        if by and by <= today:
            problems.append("grade.by: a day after today")
        elif by and g == "price_realised" and by < today + timedelta(weeks=grades.WINDOW_WEEKS):
            problems.append(f"grade.by: at least {grades.WINDOW_WEEKS} weeks from today, since a price realised "
                            f"grade compares {grades.WINDOW_WEEKS} weeks after the change with "
                            f"{grades.WINDOW_WEEKS} weeks before")
        elif by and by > today + timedelta(days=366):
            problems.append("grade.by: within a year")
        clean_grade = {"kind": g, "on": on, "by": by.isoformat() if by else None}

    rows = move.get("rests_on")
    clean_rows = []
    if not isinstance(rows, list) or not rows:
        problems.append("rests_on: at least one row of his own files the call rests on")
    elif len(rows) > MAX_ROWS:
        problems.append(f"rests_on: at most {MAX_ROWS} rows")
    else:
        for i, r in enumerate(rows, 1):
            if not isinstance(r, dict):
                problems.append(f"rests_on[{i}]: {{file, lines, says}}")
                continue
            problems += [f"rests_on[{i}]: unknown key {k!r}" for k in r if k not in ROW_FIELDS]
            f, says, lines = _text(r.get("file")), _text(r.get("says")), r.get("lines")
            if not f:
                problems.append(f"rests_on[{i}].file: which file")
            if not says:
                problems.append(f"rests_on[{i}].says: what the row says")
            if lines is not None and not (isinstance(lines, list) and lines
                                          and all(isinstance(n, int) and not isinstance(n, bool) and n > 0
                                                  for n in lines)):
                problems.append(f"rests_on[{i}].lines: a list of line numbers")
            clean_rows.append({"file": f, "says": says, **({"lines": lines} if lines else {})})
    if problems:
        raise MoveError(problems)
    return {"kind": kind, "move": text, "expected_usd": round(money["expected_usd"], 2),
            "low_usd": round(money["low_usd"], 2), "high_usd": round(money["high_usd"], 2), "per": per,
            "grade": clean_grade, "rests_on": clean_rows}


def read_move(path, today: date | None = None) -> dict:
    try:
        with open(path, encoding="utf-8") as fh:
            raw = json.load(fh)
    except FileNotFoundError:
        raise MoveError([f"{path}: no such file"]) from None
    except json.JSONDecodeError as err:
        raise MoveError([f"{path}: not JSON (line {err.lineno}: {err.msg})"]) from None
    return check(raw, today)


def fingerprint(client_id: str, move: dict) -> str:
    """The call's dedupe_key: the same file for the same client is the same call."""
    body = json.dumps({"client": str(client_id), "move": move}, sort_keys=True, separators=(",", ":"))
    return KIND_PREFIX + hashlib.sha256(body.encode()).hexdigest()[:32]


def channel_for(client: dict) -> str:
    return CHANNEL_ANY if selfserve.by_hand(client) else channels.channels_for(client.get("platform"))[0]


def directive_row(client: dict, move: dict) -> dict:
    """The call as a directives row, a draft until it is sealed."""
    return {
        "client_id": client["id"],
        "channel": channel_for(client),
        "module": MODULE[move["kind"]],
        "kind": KIND_PREFIX + move["kind"],
        "action_text": move["move"],
        "expected_impact_usd": move["expected_usd"],
        "status": "draft",
        "mandate": "explicit",
        "dedupe_key": fingerprint(client["id"], move),
        "evidence": {
            "referee": 1,
            "move_kind": move["kind"],
            "per": move["per"],
            # the sealed band (replay._promise_band reads these two)
            "delta_p5": move["low_usd"],
            "delta_p95": move["high_usd"],
            "grade": move["grade"],
            "rests_on": move["rests_on"],
        },
    }


def _dollars(v: float) -> str:
    return f"${v:,.0f}" if float(v).is_integer() or abs(v) >= 100 else f"${v:,.2f}"


def _range(move: dict) -> str:
    lo, hi = move["low_usd"], move["high_usd"]
    span = _dollars(lo) if lo == hi else f"{_dollars(lo)} to {_dollars(hi)}"
    return f"{span} a month" if move["per"] == "month" else f"{span}, once"


def call_email(client: dict, move: dict, short: str | None, first: bool,
               portal_url: str = PORTAL_URL) -> tuple[str, list[dict]]:
    """The call as the owner reads it: the move, the dollars and their range,
    how and when it is graded, what it rests on, its seal. (subject, blocks)"""
    g = move["grade"]
    by = date.fromisoformat(g["by"])
    expected = _dollars(move["expected_usd"]) + (" a month" if move["per"] == "month" else ", once")
    rows = [f"{r['file']}" + (f", line{'s' if len(r['lines']) > 1 else ''} "
                              f"{', '.join(str(n) for n in r['lines'])}" if r.get("lines") else "")
            + f": {r['says']}" for r in move["rests_on"]]
    blocks = [
        {"p": "Here is a call on your business, written down with its expected dollars before you make the move, "
              "and sealed."},
        {"p": f"The move: {move['move']}"},
        {"p": f"Expected: {expected}, in a range of {_range(move)}."},
        {"p": f"How it is graded: {grades.label(g['kind'])}, on {g['on']}. "
              + (f"It compares {grades.WINDOW}. " if g["kind"] == "price_realised" else "")
              + f"The grade is due by {nopad(by):%B %-d, %Y}, and it stays on your Record whether the call lands or "
                f"misses."},
        {"p": "What it rests on, from your own files:"},
        {"ol": rows},
        {"p": (f"Its seal is {short}. " if short else "")
              + f"The call is on your Record at {portal_url.replace('https://', '').replace('www.', '')}: "
                f"anyone holding your Record can check it against the seal."},
    ]
    if first:
        blocks.append({"p": selfserve.first_call_line()})
    blocks += [
        {"p": "The move is yours to make, or to leave. Hubricon changes nothing in your accounts."},
        {"p": "Reply to this email and it reaches me."},
    ]
    subject = f"Your sealed call: {expected} expected"
    return subject, blocks


def _fresh(db, client: dict) -> dict:
    try:
        rows = db.table("clients").select("*").eq("id", client["id"]).execute().data
        if rows:
            return {**client, **rows[0]}
    except Exception:
        pass
    return client


def _no(status: str, detail: str, **extra) -> dict:
    return {"status": status, "delivered": False, "charged": False, "detail": detail, **extra}


def _emailed(db, client_id: str, directive_id: str) -> bool:
    try:
        return bool(db.table("client_emails").select("id").eq("client_id", client_id).eq("kind", EMAIL_KIND)
                    .eq("ref_id", str(directive_id)).limit(1).execute().data)
    except Exception:
        return False


def deliver(db, client: dict, move: dict, *, dry: bool = False, charge: bool = True, stripe=None,
            now: datetime | None = None) -> dict:
    """Write, seal, email and mark delivered one checked call (check), then go
    live a waiting card client. Returns {status, delivered, charged, detail,
    ...}: delivered, already_delivered or dry; or a refusal that sends and
    charges nothing: not_agreed, past_deadline, no_email, no_stripe, cannot_send,
    not_written, not_sealed, not_sent."""
    from . import billing, cli, seal
    from .notify import email_configured
    now = now or _now()
    row = _fresh(db, client)
    name = row.get("company_name") or row.get("contact_email") or str(row.get("id"))
    stage = lifecycle.stage(row, None, now)
    if not lifecycle.may_send(stage, "moves"):
        return _no("not_agreed", f"{name} is {stage}: a call goes only to a client who said yes (a card saved, or "
                                 f"a retainer). Nothing was written.")
    waiting = golive.is_waiting(row)
    if waiting and golive.overdue(row, now):
        return _no("past_deadline", f"{name}'s {golive.DEADLINE_DAYS} days after checkout ended on "
                                    f"{nopad(golive.deadline(row)):%b %-d}: the welcome email says nothing is then charged, "
                                    f"and the operator's pass marks it expired. Nothing was written.")
    if not row.get("contact_email"):
        return _no("no_email", f"{name} has no email on file to deliver a call to. Nothing was written.")

    key = fingerprint(row["id"], move)
    found = (db.table("directives").select("*").eq("client_id", row["id"]).eq("dedupe_key", key)
             .execute().data) or []
    d = found[0] if found else directive_row(row, move)
    first = waiting and selfserve.is_self_serve(row)
    if dry:
        subject, blocks = call_email(row, move, None, first)
        return {"status": "dry", "delivered": False, "charged": False, "subject": subject, "blocks": blocks,
                "directive_id": d.get("id"),
                "detail": (f"{name}: the call checks out" + (" (already written; a run resumes it)" if found else "")
                           + f". It would be sealed on the Record, emailed to {row['contact_email']} and marked "
                             f"delivered" + (f", and go-live would charge ${golive.FEE_USD:,.0f}" if first else "")
                           + ". Nothing was written.")}
    if first and charge and not (billing.stripe_configured() and os.environ.get(golive.PRICE_ENV)):
        return _no("no_stripe", f"{name} is waiting for its first sealed call, and go-live charges the card the "
                                f"moment this one is delivered: set STRIPE_SECRET_KEY and {golive.PRICE_ENV}, then "
                                f"run this again. Nothing was written.")
    if not email_configured():
        return _no("cannot_send", "RESEND_API_KEY is not set: a call that cannot be emailed is not delivered. "
                                  "Nothing was written.")

    if not found:
        try:
            d = (db.table("directives").insert(d).execute().data or [d])[0]
        except Exception as err:
            hint = (f" Apply supabase/migrations/{grades.MIGRATION}: directives.channel does not admit "
                    f"'{CHANNEL_ANY}' yet." if "channel" in str(err) else "")
            return _no("not_written", f"The call could not be written on {name}'s Record ({err}).{hint} Nothing "
                                      f"was sealed or sent.")
    if d.get("status") == "draft":
        issued = {"status": "issued", "issued_at": now.isoformat()}
        db.table("directives").update(issued).eq("id", d["id"]).execute()
        d = {**d, **issued}

    sealed = seal.seal_called(db, row["id"], [d], sealed_at=now)
    if sealed["status"] not in (seal.SEALED, seal.ALREADY):
        if not d.get("notified_at"):
            db.table("directives").update({"status": "draft"}).eq("id", d["id"]).execute()
        return _no("not_sealed", f"The call could not be sealed on {name}'s Record ({sealed['status']}: "
                                 f"{sealed.get('reason')}). It is back to a draft nobody sees; nothing was sent or "
                                 f"charged. Fix that and run this again.", directive_id=d["id"])
    short = (sealed.get("short") or {}).get(d["id"])

    status = "already_delivered" if d.get("notified_at") else "delivered"
    delivered_at = d.get("notified_at")
    if not delivered_at:
        subject, blocks = call_email(row, move, short, first)
        sent = cli._send_client_email(db, row, EMAIL_KIND, d["id"], subject, blocks, True, footer="")
        if not (sent or _emailed(db, row["id"], d["id"])):
            return _no("not_sent", f"The email to {row['contact_email']} did not go out. The call is sealed on the "
                                   f"Record ({short}) and not delivered, so nothing was charged. Run this again.",
                       directive_id=d["id"], leaf=short)
        delivered_at = now.isoformat()
        db.table("directives").update({"notified_at": delivered_at}).eq("id", d["id"]).execute()
        from . import outbound
        outbound.log_event(db, DELIVERED_EVENT, note=str(d["id"]), client_id=row["id"],
                           payload={"leaf": short, "delivered_at": delivered_at, "kind": move["kind"],
                                    "grade": move["grade"]["kind"]})

    out = {"status": status, "delivered": True, "charged": False, "directive_id": d["id"], "leaf": short,
           "delivered_at": delivered_at,
           "detail": (f"{name}: call {short} " + ("was delivered before" if status == "already_delivered" else
                                                  f"sealed, emailed to {row['contact_email']} and marked delivered")
                      + ".")}
    if waiting and charge:
        res = golive.go_live(db, _fresh(db, row), via="call", stripe=stripe, now=now)
        out["golive"] = res
        out["charged"] = bool(res.get("charged"))
        out["detail"] += " " + res["detail"]
    return out
