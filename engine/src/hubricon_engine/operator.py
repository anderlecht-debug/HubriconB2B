"""The operator: one pass, scheduled hourly, over what the offer charges and owes.

GitHub runs the schedule late, sometimes by hours, so nothing here is ever
promised to a client as "within the hour".

  1. Months     — each month after the first is charged once it is proven,
                  and never once it is decided unproven (golive.py).
  2. Billing    — a card whose last charge failed, named for a person to call,
                  and the closing letter and export for a client who left.
  3. Clocks     — export and data requests built and emailed on their clocks.
  4. Promises   — anything the machine cannot keep right now.
  5. Digest     — what only a human can do, and what went wrong, emailed to
                  the founder daily.

The Amazon and Shopify era's steps (cold outbound, bookings, nudges, the
first read and its Profit Brief) left on 2026-12-19, and the old plans'
billing (the retainer's month gate, its exit refunds, recovery invoicing) and
public results on 2026-12-20 (docs/history/DECISIONS.md).
Everything is idempotent, so a pass that finds nothing does nothing.
"""

from .dates import nopad
import os
import sys
from datetime import date, datetime, timedelta, timezone

from . import db as dbmod
from . import events, onboarding
from .notify import email_configured, send_email

PORTAL_URL = os.environ.get("INTAKE_BASE_URL", "https://www.hubricon.com") + "/portal"  # mirrors cli.PORTAL_URL


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso() -> str:
    return _now().isoformat()


def _parse_ts(s: str | None) -> datetime | None:
    if not s:
        return None
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00"))
    except ValueError:
        return None


class Pass:
    def __init__(self, db, send: bool, dry: bool):
        self.db = db
        self.send = send and not dry
        self.dry = dry
        self.notes: list[str] = []
        self.human: list[str] = []      # things only the founder can do
        self.warnings: list[str] = []

    def say(self, line: str) -> None:
        print(line)
        self.notes.append(line)

    # -- 1. months: the card plan's month charges (golive.py) ---------------
    def golive(self) -> None:
        """The card plan charges the first $1,000 at signing, keeps it, and makes
        no subscription (golive.py). Each pass, for every card client on the plan
        (golive.WAITING):

          - every month after the first whose calls have proven $1,000 on the
            client's own files is charged $1,000 on the saved card, once
            (golive.go_live, golive.settle_month), and the client told once;
          - a month not proven by day golive.MONTH_DECIDED_DAY after it began
            is marked free, and the client told once; a month still open waits;
          - a decline is told to the client once, and tried again each day for
            golive.RETRY_DAYS, then the plan ends with nothing more charged.

        A cancelled client is never asked: nothing is charged after a cancel,
        and nothing is refunded. A dry pass asks Stripe nothing and writes
        nothing, and says what it would do."""
        from . import billing, golive, selfserve
        try:
            rows = (self.db.table("clients").select("*").eq("status", golive.WAITING)
                    .eq("plan", selfserve.PLAN).execute().data) or []
        except Exception as err:
            self.warnings.append(f"month charges: the card clients on the plan could not be read ({err})")
            return
        now = _now()
        for c in rows:
            company = c.get("company_name") or c["contact_email"]
            if c.get("stripe_subscription_id"):
                # A card subscription from before 12 Dec 2026 on a row still marked pending: a missed
                # webhook. go_live asks Stripe and brings the row in step; it makes nothing.
                if not self.dry and billing.stripe_configured():
                    self._golive_said(golive.go_live(self.db, c, via="operator", now=now))
                continue
            self._tell_settled_months(c)
            tried = golive.declines(self.db, c["id"])
            if tried:
                self._tell_declined(c, golive.retry_until(self.db, c["id"], now))
                if now >= tried[0] + timedelta(days=golive.RETRY_DAYS):
                    self._golive_said(golive.expire(self.db, c, reason="declined", dry=self.dry, now=now))
                    continue
                if tried[-1].date() == now.date():
                    continue            # declined today: the next try is tomorrow's
            if not self.dry and not billing.stripe_configured():
                due = golive.go_live(self.db, c, dry=True, via="operator", now=now)
                if any(m["status"] == "dry" for m in due.get("months") or []):
                    self.warnings.append(f"{company}: a month is ready to decide, but month charges wait for a pass "
                                         f"with STRIPE_SECRET_KEY. Nothing was charged.")
                continue
            res = golive.go_live(self.db, c, dry=self.dry, via="operator", now=now)
            months = res.get("months") or []
            if not months and res["status"] not in ("open", "already_live"):
                self._golive_said(res)
            for m in months:
                if m["status"] == "open":
                    continue
                if self.dry:
                    self.say(f"[dry] {m['detail']}")
                    continue
                self._golive_said(m)
                if m["status"] == "declined":
                    self._tell_declined(c, golive.retry_until(self.db, c["id"], now))
            if not self.dry:
                self._tell_settled_months(c)

    def _tell_settled_months(self, c: dict) -> None:
        """The one letter for each decided month (once per client and month, whoever decided it): charged, or
        free. Read from the record, so a letter that failed to send goes on the next pass."""
        from . import cli, golive, selfserve
        if self.dry:
            return
        try:
            done = golive.settled_months(self.db, c["id"])
        except Exception:
            return
        for k, p in sorted(done.items()):
            try:
                start, end = date.fromisoformat(p["start"][:10]), date.fromisoformat(p["end"][:10])
            except (KeyError, TypeError, ValueError):
                continue
            proven = float(p.get("proven_usd") or 0)
            if p["outcome"] == "charged":
                kind, subject = selfserve.MONTH_CHARGED_KIND, selfserve.month_charged_subject(k)
                blocks = selfserve.month_charged_blocks(k, start, end, proven, float(p.get("amount_usd") or 0))
            else:
                kind, subject = selfserve.MONTH_FREE_KIND, selfserve.month_free_subject(k)
                blocks = selfserve.month_free_blocks(k, start, end, proven)
            sent = cli._send_client_email(self.db, c, kind, f"{c['id']}:{k}", subject, blocks, self.send, footer="")
            if sent:
                self.say(f"{c.get('company_name') or c['contact_email']}: told month {k} is {p['outcome']}.")

    def _tell_declined(self, c: dict, until) -> None:
        """The one letter after a declined month's charge (once per client)."""
        from . import cli, selfserve
        if self.dry:
            return
        sent = cli._send_client_email(self.db, c, selfserve.DECLINED_KIND, str(c["id"]), selfserve.DECLINED_SUBJECT,
                                      selfserve.declined_blocks(until), self.send, footer="")
        if sent:
            self.say(f"{c.get('company_name') or c['contact_email']}: told a month's charge was declined.")

    def _golive_said(self, res: dict) -> None:
        """A month charge's result into the digest: a Stripe or proof failure,
        or a decline, is a warning for Hagen, everything else a note."""
        if res["status"] in ("stripe_error", "record_unreadable", "declined", "no_card", "no_price"):
            self.warnings.append(res["detail"])
        else:
            self.say(res["detail"])

    # -- 2. billing ----------------------------------------------------------
    EXIT_LETTER = "exit_true_up"      # its client_emails kind (named before the card plan): one per client, ever

    def billing(self) -> None:
        """Two things the card plan owes outside a month's charge (golive).

        A card whose last charge failed: Stripe retries it and writes to the
        cardholder itself, so no letter goes from here; the digest names the
        client so a person can call. And a client who left (cancelled online, or
        declined out): one true letter with the full export (_card_exit)."""
        from . import cli
        clients = self.db.table("clients").select("*").eq("status", "past_due").execute().data
        for c in clients:
            if onboarding.is_internal(c["contact_email"], c.get("contact_name")):
                continue
            self.say(f"{c['company_name'] or c['contact_email']}: the last charge failed. Stripe is retrying the "
                     f"card; no letter goes from here.")
        try:
            leaving = (self.db.table("clients").select("*").eq("status", "churned")
                       .is_("exit_trued_up_at", "null").execute().data)
        except Exception as err:
            self.warnings.append(f"The leavers could not be read ({str(err)[:80]}); no exit letter went this pass.")
            return
        for c in leaving:
            if c.get("stripe_customer_id") and not onboarding.is_internal(c["contact_email"], c.get("contact_name")):
                try:
                    self._card_exit(c, cli)
                except Exception as err:
                    self.warnings.append(f"{c['company_name'] or c['contact_email']}: the exit letter failed: {err}")

    def _card_exit(self, c: dict, cli) -> None:
        """The plan's ending (selfserve.py). A month was charged only once proven,
        so nothing is judged, voided or refunded and Stripe is never called: the
        one thing owed is a true letter with the full export. The row is stamped
        only once that letter has gone, because this pass finds its leavers by
        the missing stamp and a stamped row is never tried again."""
        from . import golive, selfserve
        company = c.get("company_name") or c["contact_email"]
        # Go-live never came because the card was declined every day: the short
        # letter that says so, with the standing export offer (golive.py).
        declined_days = golive.RETRY_DAYS if golive.declined_out(self.db, c["id"]) else None
        if self.dry:
            subject = selfserve.DECLINED_OUT_SUBJECT if declined_days else selfserve.EXIT_SUBJECT
            self.say(f"[dry] {company}: the plan ended. Nothing is voided or refunded; the exit letter "
                     f"“{subject}” would go" + ("." if declined_days else " with the full export."))
            return
        if not self._exit_letter_sent(c):
            if not (self.send and email_configured() and c.get("contact_email")):
                self.say(f"{company}: the exit letter waits for a pass that can send email.")
                return
            if declined_days:
                subject, blocks = selfserve.exit_letter(None, charged=False, declined_days=declined_days)
            else:
                subject, blocks = selfserve.exit_letter(self._exit_export(c, cli),
                                                        charged=golive.was_charged(self.db, c["id"], c))
            sent = cli._send_client_email(self.db, c, self.EXIT_LETTER, str(c["id"]), subject, blocks, True)
            if not (sent or self._exit_letter_sent(c)):
                self.warnings.append(f"{company}: the exit letter did not send; the next pass tries again.")
                return
            self.say(f"{company}: exit letter sent: “{subject}”.")
        self.db.table("clients").update({"exit_trued_up_at": _iso(), "exit_refund_usd": 0}).eq("id", c["id"]).execute()
        try:
            self.db.table("data_requests").update({"closed_at": _iso(), "outcome": selfserve.EXIT_OUTCOME}) \
                .eq("client_id", c["id"]).eq("kind", "exit").is_("closed_at", "null").execute()
        except Exception:
            pass        # no clock table: nothing to close

    def _exit_letter_sent(self, c: dict) -> bool:
        try:
            return bool(self.db.table("client_emails").select("id").eq("client_id", c["id"])
                        .eq("kind", self.EXIT_LETTER).eq("ref_id", str(c["id"])).limit(1).execute().data)
        except Exception:
            return False

    def _exit_export(self, c: dict, cli) -> dict | None:
        """The exit letter's export: stored privately with a seven-day link, or,
        when storage is not there, an export request opened so the letter can
        say it is on its way within one working day (and the digest says who
        has to send it)."""
        from . import storage
        company = c.get("company_name") or c["contact_email"]
        try:
            pub = storage.publish_export(self.db, c["id"], f"exit-{_now().date().isoformat()}",
                                         cli.build_export(self.db, c["id"]), cli.export_filename(c))
            return {"url": pub["url"], "expires_at": pub["expires_at"]}
        except Exception as err:
            self.warnings.append(f"{company}: the export for the exit letter could not be stored ({str(err)[:80]}); "
                                 f"an export request is opened instead.")
        return {"pending": True} if self._open_export_request(c, "Opened with the exit letter") else None

    def _open_export_request(self, c: dict, note: str) -> bool:
        """An open 'access' request for this client, opened if there is none,
        due one working day out (the same rule as public.next_working_day)."""
        try:
            if (self.db.table("data_requests").select("id").eq("client_id", c["id"]).eq("kind", "access")
                    .is_("closed_at", "null").limit(1).execute().data):
                return True
            now = _now()
            due = now + timedelta(days={4: 3, 5: 2, 6: 2}.get(now.weekday(), 1))
            self.db.table("data_requests").insert({
                "client_id": c["id"], "requester_email": c.get("contact_email"), "kind": "access", "note": note,
                "due_at": due.isoformat()}).execute()
            return True
        except Exception as err:
            self.warnings.append(f"{c.get('company_name') or c['contact_email']}: no export request could be "
                                 f"opened ({str(err)[:80]}).")
            return False

    # -- 3. clocks -----------------------------------------------------------

    def data_requests(self) -> None:
        """Legal clocks, surfaced before they run out, and two the machine keeps itself.

        privacy.html gives a number of days for each of these. Nothing counted
        them, so the only alarm was the requester following up.

        An export request (terms §11: delivered within one working day) is
        fulfilled here: the zip is built, stored in the private 'exports'
        bucket, and a seven-day link goes to the client's own contact email,
        never anyone else's. If any step fails the request stays open and the
        founder is told to run `hubricon export`."""
        from . import cli
        try:
            rows = (self.db.table("data_requests").select("*").is_("closed_at", "null")
                    .order("due_at").execute().data)
        except Exception:
            return      # table not migrated yet
        now = _now()
        for r in rows:
            if r.get("kind") == "access":
                try:
                    if self._fulfil_export(r, cli):
                        continue
                except Exception as err:
                    self.warnings.append(f"export request {r['id'][:8]} failed: {err}")
            left = (datetime.fromisoformat(str(r["due_at"])) - now).days
            who = r.get("requester_email") or "—"
            if left < 0:
                self.warnings.append(f"OVERDUE by {abs(left)}d: {r['kind']} request from {who} "
                                     f"({r['id'][:8]}). The privacy policy gives a deadline; this is past it.")
            elif r.get("opened_at") and (now - datetime.fromisoformat(str(r["opened_at"]))).total_seconds() < 86400:
                # A request is named the day it is opened, not only in the two days
                # before its clock runs out. An export the machine could not send
                # is the founder's to run.
                self.human.append(f"New {r['kind']} request from {who} — due in {left}d ({r['id'][:8]})."
                                  + (" Run: hubricon export <client>" if r["kind"] == "access" else ""))
            elif left <= 2:
                self.human.append(f"{r['kind']} request from {who} is due in {left}d ({r['id'][:8]}).")

    def _client_row(self, client_id) -> dict | None:
        if not client_id:
            return None
        rows = self.db.table("clients").select("*").eq("id", client_id).execute().data
        return rows[0] if rows else None

    def _export_emailed(self, c: dict, r: dict) -> bool:
        try:
            return bool(self.db.table("client_emails").select("id").eq("client_id", c["id"])
                        .eq("kind", "export_ready").eq("ref_id", str(r["id"])).limit(1).execute().data)
        except Exception:
            return False

    def _fulfil_export(self, r: dict, cli) -> bool:
        """terms §11, kept by the machine: build the client's zip, store it in the
        private bucket, email a seven-day link to their contact email, close the
        request. True when the request needs nothing more from the founder this
        pass; False leaves it to the digest's instruction (no client on it, no
        email key, storage not there, the email refused)."""
        from . import storage
        c = self._client_row(r.get("client_id"))
        if not c or not c.get("contact_email"):
            return False
        company = c.get("company_name") or c["contact_email"]
        if self.dry:
            self.say(f"[dry] {company}: would build the export, store it privately and email a "
                     f"{storage.EXPORT_LINK_DAYS}-day link to {c['contact_email']}.")
            return True
        if not self._export_emailed(c, r):
            if not (self.send and email_configured()):
                return False
            try:
                blob = cli.build_export(self.db, c["id"])
                pub = storage.publish_export(self.db, c["id"], str(r["id"]), blob, cli.export_filename(c))
            except Exception as err:
                self.warnings.append(f"{company}: the export could not be stored ({str(err)[:80]}), so the request "
                                     f"waits for `hubricon export` by hand.")
                return False
            sent = cli._send_client_email(self.db, c, "export_ready", str(r["id"]), "Your proof export",
                                          self._export_letter(c, pub), True)
            if not sent and not self._export_emailed(c, r):
                self.warnings.append(f"{company}: the export is stored but its email did not go; the next pass "
                                     f"tries again.")
                return False
            self.say(f"{company}: export emailed to {c['contact_email']} ({len(blob) / 1_000_000:.1f} MB, link "
                     f"good to {nopad(pub['expires_at']):%b %-d}).")
        self.db.table("data_requests").update({
            "closed_at": _iso(),
            "outcome": f"emailed a {storage.EXPORT_LINK_DAYS}-day download link to {c['contact_email']}"}) \
            .eq("id", r["id"]).execute()
        return True

    @staticmethod
    def _export_letter(c: dict, pub: dict) -> list[dict]:
        company = c.get("company_name") or "your brand"
        return [
            {"p": f"Here is everything we hold on {company}, as you asked: the exports you sent, every table we "
                  f"computed from them, your whole proof, and the seal file with the verifier that lets "
                  f"anyone check it."},
            {"button": "Download your export", "url": pub["url"]},
            {"p": f"The link works for seven days, until {nopad(pub['expires_at']):%B %-d}, and anyone holding it can "
                  f"download the file, so forward it with care. MANIFEST.txt in the zip lists every file, and "
                  f"HOW-TO-VERIFY.txt says how to check your proof yourself."},
            {"p": "When the link runs out, ask again any day, in Hubricon or by replying here, and a fresh one is "
                  "made. It is always free."},
        ]


    def promises(self) -> None:
        """Every promise the machine cannot currently keep, in the daily digest.

        A missing secret makes a promise fail quietly — the client simply does
        not get the thing the site says they get. This is the line that stops
        that being discovered by the client."""
        from . import cli
        try:
            rows = cli.promise_rows(self.db)
        except Exception as err:
            self.warnings.append(f"promise check failed: {err}")
            return
        for promise, where, ok, detail in rows:
            if not ok:
                self.warnings.append(f"PROMISE NOT KEPT — {promise} ({where}): {detail}")

    # -- digest ---------------------------------------------------------------
    def digest_text(self) -> str:
        lines = ["Hubricon operator digest", ""]
        if self.human:
            lines += ["Only you can do these:"] + [f"  - {h}" for h in self.human] + [""]
        if self.warnings:
            lines += ["Warnings:"] + [f"  - {w}" for w in self.warnings] + [""]
        if self.notes:
            lines += ["This pass:"] + [f"  {n}" for n in self.notes] + [""]
        if len(lines) == 2:
            lines += ["Nothing needed you this pass.", ""]
        lines.append("— Hubricon operator (automated; reply to reach a human)")
        return "\n".join(lines)


def run(send: bool = False, dry: bool = False, digest: bool = False) -> str:
    db = dbmod.connect()
    p = Pass(db, send=send, dry=dry)
    for step in (p.golive, p.billing, p.data_requests, p.promises):
        try:
            step()
        except Exception as err:  # keep going; the digest carries the failure
            p.warnings.append(f"{step.__name__} crashed: {err}")
            print(f"  {step.__name__} CRASHED: {err}", file=sys.stderr)
    text = p.digest_text()
    print("\n" + text)
    if not dry:
        events.log_event(db, "operator_pass", payload={
            "notes": p.notes[:50], "warnings": p.warnings[:50], "human": p.human[:50], "digest": digest})
    founder = os.environ.get("FOUNDER_EMAIL")
    if digest and send and not dry:
        if not founder or not email_configured():
            print("\nDigest not emailed: set FOUNDER_EMAIL and RESEND_API_KEY.")
        elif send_email(founder, "Hubricon operator digest", text):
            print(f"\nDigest emailed to {founder}.")
        else:
            print(f"\nDigest NOT emailed to {founder} — see the error above.")
    return text
