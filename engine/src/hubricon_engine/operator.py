"""The operator: one pass, scheduled hourly, over what the offer charges and owes.

GitHub runs the schedule late, sometimes by hours, so nothing here is ever
promised to a client as "within the hour".

  1. Months     — each month after the first is charged once it is proven,
                  and never once it is decided unproven (golive.py).
  2. Billing    — payments that came back, exits, and the true-ups they owe.
  3. Proof      — every verified dollar becomes a result row; consented rows
                  go public.
  4. Clocks     — export and data requests built and emailed on their clocks.
  5. Promises   — anything the machine cannot keep right now.
  6. Digest     — what only a human can do, and what went wrong, emailed to
                  the founder daily.

The Amazon and Shopify era's steps (cold outbound, bookings, nudges, the
first read and its Profit Brief) left on 2026-12-19 (docs/history/DECISIONS.md).
Everything is idempotent, so a pass that finds nothing does nothing.
"""

from .dates import nopad
import os
import sys
from datetime import date, datetime, timedelta, timezone

from . import db as dbmod
from . import events, onboarding, proof, referral, speed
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
        """A month charge's result into the digest: a Stripe or Record failure,
        or a decline, is a warning for Hagen, everything else a note."""
        if res["status"] in ("stripe_error", "record_unreadable", "declined", "no_card", "no_price"):
            self.warnings.append(res["detail"])
        else:
            self.say(res["detail"])

    # -- 2. billing ----------------------------------------------------------
    def billing(self) -> None:
        """The guarantee, month by month (billing.py, docs/history/HUBRICON_SPEC.md "The mechanics").

        When the free months end the subscription starts, trialed to the end of
        the first billed month, so every invoice Stripe raises bills a month that
        has happened. Each one is held at draft and judged against that month's
        own number once the sweep has measured it: above the fee it is sent, at
        or below it is voided unsent and the month is free."""
        from . import billing, cli, selfserve, value

        if not self._guarantee_schema_ready():
            return
        price_id = os.environ.get("STRIPE_PRICE_ID")
        # past_due too: a failed ACH payment on a month that did not clear is
        # exactly the invoice the gate must void.
        clients = self.db.table("clients").select("*").in_("status", ["pending", "active", "past_due"]).execute().data
        for c in clients:
            if onboarding.is_internal(c["contact_email"], c.get("contact_name")):
                continue
            company = c["company_name"] or c["contact_email"]
            # The smaller door: no retainer, a share of what Amazon paid back,
            # invoiced at month end. Never enters the retainer machinery.
            if (c.get("plan") or "retainer") == "recovery":
                self._recovery_billing(c, cli, billing, value)
                continue
            # The card plan (selfserve.py): Stripe charges the card each month
            # whatever the month measured. No free month to end, no invoice held
            # at draft, no gate, nothing voided or refunded, and none of the
            # guarantee's letters, which would each say something untrue here.
            if selfserve.is_self_serve(c):
                continue
            if c.get("stripe_subscription_id"):
                try:
                    self._month_gate(c, cli, billing)
                except Exception as err:
                    self.warnings.append(f"{company}: the month gate failed: {err}")
                continue
            due, why, first = billing.due_to_start(c)
            if not due:
                continue
            fee = float(c.get("monthly_fee_usd") or 6000.0)
            if self.dry:
                self.say(f"[dry] {company}: {why}; would start billing in arrears from {billing.month_label(first)}")
                continue
            if not (price_id and billing.stripe_configured()):
                self.warnings.append(
                    f"{company}: the free months are over but billing did not start: set STRIPE_SECRET_KEY and "
                    f"STRIPE_PRICE_ID. Nothing is lost: every month is still measured, and the next pass starts it.")
                continue
            try:
                sub = billing.start_billing(c, price_id, first)
            except Exception as err:
                self.warnings.append(f"{company}: the free months are over but Stripe refused the subscription: {err}")
                continue
            self.db.table("clients").update({
                "stripe_subscription_id": sub["id"],
                "stripe_customer_id": sub.get("customer") or c.get("stripe_customer_id"),
                "status": "active", "billing_decided_at": _iso(), "billing_decision": "started",
            }).eq("id", c["id"]).execute()
            cli._send_client_email(self.db, c, "billing_started", sub["id"],
                                   "Your Proving Month is over. From here, a month is billed only if it clears "
                                   f"${fee:,.0f}",
                                   billing.started_email_blocks(first, fee, PORTAL_URL), self.send)
            self.say(f"{company}: billing started in arrears; the first invoice judges {billing.month_label(first)}.")

        # After every gate decision of this pass, so an invoice the gate has just
        # voided or refunded is never chased for payment.
        for c in clients:
            if c.get("status") != "past_due" or onboarding.is_internal(c["contact_email"], c.get("contact_name")):
                continue
            if selfserve.is_self_serve(c):
                # A declined card, not a returned bank debit: the letter below
                # speaks of ACH and a bank account. Stripe retries the card and
                # writes to the cardholder itself; the digest names the client.
                self.say(f"{c['company_name'] or c['contact_email']}: card plan, last charge failed. Stripe is "
                         f"retrying the card; no letter goes from here.")
                continue
            try:
                self._payment_returned(c, cli, billing)
            except Exception as err:
                self.warnings.append(f"{c['company_name'] or c['contact_email']}: the returned-payment letter "
                                     f"failed: {err}")

        # terms §5: the day Managed Profit ends, the Record is checked once more.
        leaving = (self.db.table("clients").select("*").eq("status", "churned")
                   .is_("exit_trued_up_at", "null").execute().data)
        for c in leaving:
            if c.get("stripe_customer_id") and not onboarding.is_internal(c["contact_email"], c.get("contact_name")):
                try:
                    self._exit_true_up(c, cli, billing)
                except Exception as err:
                    self.warnings.append(f"{c['company_name'] or c['contact_email']}: the exit true-up failed: {err}")

    def _guarantee_schema_ready(self) -> bool:
        """The refund and the exit true-up write the columns of migration
        20260925000001 (its late_teardown_month_at column is unused since the
        Teardown was retired on 2026-09-30). Without them a refund could be
        made in Stripe and not recorded, then made again once Stripe's
        idempotency key expired, so the whole pass waits, loudly, rather than
        half-run. Nobody is billed early; somebody may be billed late."""
        try:
            self.db.table("invoices").select("refunded_usd").limit(1).execute()
            self.db.table("clients").select("exit_trued_up_at, exit_refund_usd, late_teardown_month_at") \
                .limit(1).execute()
            return True
        except Exception as err:
            self.warnings.append(f"Billing paused: apply supabase/migrations/20260925000001_guarantee_stack.sql "
                                 f"({str(err)[:100]}). Nothing is billed, sent, voided or refunded until it is.")
            return False

    def _payment_returned(self, c: dict, cli, billing) -> None:
        """terms §4, the scary moment said plainly: a client whose ACH payment came
        back hears it from us, once per attempt, with the link to pay and what
        happens at fourteen days. Whatever Stripe's own email says, it does not
        say that, and a client who hears nothing first learns of it from a pause."""
        company = c["company_name"] or c["contact_email"]
        for inv in cli._fetch_invoices(self.db, c["id"]):
            if not billing.payment_returned(inv):
                continue
            label = f"invoice {inv.get('number') or str(inv.get('stripe_invoice_id'))[:12]}"
            if self.dry:
                self.say(f"[dry] {company}: the ACH payment on {label} came back; would write to say so")
                continue
            ref = f"{inv.get('stripe_invoice_id')}#{billing.payment_attempts(inv)}"
            if cli._send_client_email(self.db, c, "billing_payment_returned", ref,
                                      billing.payment_returned_subject(inv),
                                      billing.payment_returned_email_blocks(inv, PORTAL_URL), self.send):
                self.human.append(f"{company}: the ACH payment on {label} came back; they have the link to pay "
                                  f"again and the fourteen-day line from terms §4.")

    def _record_months(self, c: dict) -> list[dict]:
        return self.db.table("record_months").select("*").eq("client_id", c["id"]).execute().data

    def _month_gate(self, c: dict, cli, billing) -> None:
        """Every invoice nobody has judged, oldest first, against the month it bills.

        The month is measured before the invoice is decided, always: an invoice
        whose month the sweep has not measured yet waits, held. Then it is sent if
        the month cleared the fee and voided if it did not. An open invoice for a
        month that did not clear is voided, a paid one refunded. The client hears
        either way, in one short letter."""
        from . import monthly
        company = c["company_name"] or c["contact_email"]
        invoices = cli._fetch_invoices(self.db, c["id"])
        pending = billing.unjudged_invoices(invoices, c)
        months = monthly.billing_months(c, date.today())
        rows = None
        # A billed month that a dispute has since taken to the fee or under it is
        # judged again: voided if unpaid, refunded if paid. One still above it stands.
        billed = [i for i in invoices if i.get("gate_decision") == "covered" and i.get("gate_month_index") is not None
                  and i.get("status") in ("open", "paid")]
        if billed:
            rows = self._record_months(c)
            by_index = {m["index"]: m for m in months}
            for inv in billed:
                m = by_index.get(int(inv["gate_month_index"]))
                if m and not billing.month_verdict(rows, m, c)["clears"]:
                    inv["gate_decision"] = None
                    pending.append(inv)
        if not pending:
            return
        rows = rows if rows is not None else self._record_months(c)
        for inv in pending:
            label = f"invoice {inv.get('number') or str(inv.get('stripe_invoice_id'))[:12]}"
            held = inv.get("status") == "draft"
            month = billing.invoice_month(inv, months)
            if month is None:
                v = {"month": None, "fee": float(c.get("monthly_fee_usd") or 6000.0), "total": 0.0,
                     "measured": True, "free": False, "clears": False}
            else:
                v = billing.month_verdict(rows, month, c)
                if not v["free"] and not v["measured"]:
                    continue        # the month is not measured yet; the invoice waits for it
            when = billing.month_label(month) if month else "no month"
            if self.dry:
                self.say(f"[dry] {company}: {label} bills {when}: ${v['total']:,.0f} against ${v['fee']:,.0f} — "
                         f"{'would send it' if v['clears'] else 'would void it, the month is free'}")
                continue
            decided = {"gate_decided_at": _iso(), "gate_value": round(v["total"], 2), "gate_fees": round(v["fee"], 2),
                       "gate_month_index": month["index"] if month else None}
            if v["clears"]:
                patch = {"gate_decision": "covered", **decided}
                if held:
                    if not billing.stripe_configured():
                        self.warnings.append(f"{company}: {label} cleared and is held, and cannot be sent: "
                                             f"STRIPE_SECRET_KEY missing. Nobody is billed until it is.")
                        continue
                    try:
                        sent = billing.release_invoice(inv, verdict=v, portal_url=PORTAL_URL)
                    except Exception as err:
                        self.warnings.append(f"{company}: {label} cleared but Stripe would not send it: {err}")
                        continue
                    if (sent or {}).get("undressed"):
                        self.warnings.append(f"{company}: {label} went out without the month's number on its face "
                                             f"(Stripe refused the memo and fields: {sent['undressed']}); the "
                                             f"letter carries it.")
                    inv["status"] = "open"
                    patch.update({"status": "open", "issued_at": _iso(),
                                  "hosted_invoice_url": (sent or {}).get("hosted_invoice_url") or inv.get("hosted_invoice_url"),
                                  "number": (sent or {}).get("number") or inv.get("number")})
                self.db.table("invoices").update(patch).eq("id", inv["id"]).execute()
                first_clear = not any(i.get("gate_decision") == "covered" for i in invoices if i is not inv)
                cli._send_client_email(self.db, c, "month_cleared", str(inv.get("stripe_invoice_id")),
                                       f"{when}: ${v['total']:,.0f} on your Record against the ${v['fee']:,.0f} fee",
                                       billing.cleared_month_email_blocks(v, PORTAL_URL), self.send)
                if first_clear:
                    # The brand that sent them earns its month at their first standing invoice,
                    # and the stated price of the free month is asked for once, now (terms §9).
                    # proof.py publishes "a month cleared the fee" from this, with consent.
                    self.db.table("clients").update({"billing_decision": "cleared"}).eq("id", c["id"]).execute()
                    self._credit_referrer(c)
                    for kind in ("testimonial", "anonymised_results"):
                        try:
                            self.db.table("consents").upsert(
                                {"client_id": c["id"], "kind": kind}, on_conflict="client_id,kind").execute()
                        except Exception:
                            pass
                inv["gate_decision"] = "covered"
                self.say(f"{company}: {label} — {when} cleared at ${v['total']:,.0f}" + ("; sent." if held else "."))
                continue
            if not billing.stripe_configured():
                self.warnings.append(f"{company}: {label} bills {when}, which did not clear (${v['total']:,.0f} against "
                                     f"${v['fee']:,.0f}), and cannot be voided: STRIPE_SECRET_KEY missing.")
                continue
            try:
                how, refunded = billing.waive_invoice(inv, c)
            except Exception as err:
                self.warnings.append(f"{company}: {label} should be voided but Stripe refused: {err}")
                continue
            if how == "voided":
                inv["status"] = "void"
            else:
                inv["refunded_usd"] = float(inv.get("refunded_usd") or 0) + refunded
            self.db.table("invoices").update({
                "gate_decision": "waived", "gate_note": how, **decided,
                **({"status": "void", "voided_at": _iso()} if how == "voided"
                   else {"refunded_usd": round(inv["refunded_usd"], 2)}),
            }).eq("id", inv["id"]).execute()
            if month is not None:
                cli._send_client_email(self.db, c, "month_unbilled", str(inv.get("stripe_invoice_id")),
                                       f"{when}: ${v['total']:,.0f} on your Record, under the ${v['fee']:,.0f} fee. "
                                       f"No invoice",
                                       billing.unbilled_email_blocks(v, how, PORTAL_URL), self.send)
            self.human.append(f"{company}: {when} measured ${v['total']:,.0f} against the ${v['fee']:,.0f} fee, so "
                              f"{label} was {how}. Worth a look at what the month needed.")
            self.say(f"{company}: {label} {how} — {when} did not clear.")

    EXIT_LETTER = "exit_true_up"      # its client_emails kind: one per client, ever

    def _self_serve_exit(self, c: dict, cli, billing) -> None:
        """The card plan's ending (selfserve.py). Stripe charged the card each
        month whatever the month measured, so nothing is judged, voided or
        refunded and Stripe is never called: the one thing owed is a true
        letter with the full export. The row is stamped only once that letter
        has gone, because the billing pass finds its leavers by the missing
        stamp and a stamped row is never tried again."""
        from . import golive, selfserve
        company = c.get("company_name") or c["contact_email"]
        # Go-live never came because the card was declined every day: the
        # short letter that says so, with the standing export offer (golive.py).
        declined_days = golive.RETRY_DAYS if golive.declined_out(self.db, c["id"]) else None
        short = declined_days
        if self.dry:
            subject = selfserve.DECLINED_OUT_SUBJECT if declined_days else selfserve.EXIT_SUBJECT
            self.say(f"[dry] {company}: the card plan ended. Nothing is voided or refunded; the exit letter "
                     f"“{subject}” would go" + ("." if short else " with the full export."))
            return
        if not self._exit_letter_sent(c):
            if not (self.send and email_configured() and c.get("contact_email")):
                self.say(f"{company}: the exit letter waits for a pass that can send email.")
                return
            if short:
                subject, blocks = billing.self_serve_exit_letter(None, (None, []), charged=False,
                                                                 declined_days=declined_days)
            else:
                try:
                    rows = self._record_months(c)
                except Exception:
                    rows = []
                directives = self.db.table("directives").select("*").eq("client_id", c["id"]).execute().data
                subject, blocks = billing.self_serve_exit_letter(self._exit_export(c, cli),
                                                                 billing.watch_lines(rows, directives),
                                                                 charged=golive.was_charged(self.db, c["id"], c))
            sent = cli._send_client_email(self.db, c, self.EXIT_LETTER, str(c["id"]), subject, blocks, True)
            if not (sent or self._exit_letter_sent(c)):
                self.warnings.append(f"{company}: the exit letter did not send; the next pass tries again.")
                return
            self.say(f"{company}: exit letter sent — “{subject}”.")
        if not c.get("exit_trued_up_at"):
            self.db.table("clients").update({"exit_trued_up_at": _iso(), "exit_refund_usd": 0}) \
                .eq("id", c["id"]).execute()
        self._close_exit_clock(c, selfserve.EXIT_OUTCOME)

    def _exit_true_up(self, c: dict, cli, billing) -> None:
        """terms §5: when Managed Profit ends, every billed month is checked once
        more against its own number after disputes, and the client hears once.

        Two halves, each done once. The money: a held draft is for the month in
        progress and is voided unsent; an invoice for a month that no longer
        clears is voided if unpaid and refunded if paid; exit_trued_up_at marks
        it, and a partial failure leaves the marker unset for the next pass to
        finish. Then the exit letter, to every client who said yes and left,
        billed or not (`billing.exit_letter`), logged in client_emails so it is
        never sent twice; a pass that cannot send it leaves it, with the exit
        clock (`hubricon cancel`) open, for the next. Both done, the clock closes.

        The card plan has no month to judge and takes its own, shorter road
        (`_self_serve_exit`): from here, so the billing pass, the exit clock and
        `hubricon cancel`'s preview all reach it."""
        from . import monthly, selfserve
        if selfserve.is_self_serve(c):
            self._self_serve_exit(c, cli, billing)
            return
        company = c.get("company_name") or c["contact_email"]
        invoices = cli._fetch_invoices(self.db, c["id"])
        try:
            rows = self._record_months(c)
        except Exception:
            # Without the measured months no invoice can be judged, and an unjudged
            # invoice would be refunded. Only a client with nothing to judge goes on.
            if any(not billing._is_recovery(i) and i.get("status") in ("draft",) + billing.BILLED_STATUSES
                   for i in invoices):
                raise
            rows = []
        months = monthly.billing_months(c, date.today())
        if not c.get("exit_trued_up_at"):
            drafts = [i for i in invoices if i.get("status") == "draft" and not billing._is_recovery(i)]
            t = billing.exit_true_up(rows, months, invoices, c)
            if self.dry:
                self.say(f"[dry] {company}: exit true-up — {len(t['judged'])} billed month(s); "
                         f"would void {len(drafts) + len(t['voids'])} and refund ${t['refunded']:,.2f}")
                f = billing.facts_from_true_up(t, c)
                self.say(f"[dry] {company}: the exit letter would go to {c.get('contact_email')}: "
                         f"“{billing.exit_subject(f)}”")
                return
            if (drafts or t["voids"] or t["refunds"]) and not billing.stripe_configured():
                self.warnings.append(f"{company} has left and is owed a true-up (${t['gap']:,.0f} on months that "
                                     f"did not clear) that cannot run: STRIPE_SECRET_KEY missing. The exit letter "
                                     f"waits for it.")
                return
            try:
                for inv in drafts + t["voids"]:
                    billing.waive_invoice(inv, c)
                    self.db.table("invoices").update({
                        "status": "void", "voided_at": _iso(), "gate_decision": "waived", "gate_decided_at": _iso(),
                        "gate_note": billing.EXIT_UNSENT_NOTE if inv.get("status") == "draft"
                        else billing.EXIT_VOID_NOTE}).eq("id", inv["id"]).execute()
                for inv, amount in t["refunds"]:
                    billing.refund_invoice(inv, amount, "exit")
                    self.db.table("invoices").update({
                        "refunded_usd": round(float(inv.get("refunded_usd") or 0) + amount, 2)}).eq("id", inv["id"]).execute()
            except Exception as err:
                self.warnings.append(f"{company}: the exit true-up stopped part-way ({err}); the next pass finishes it.")
                return
            stamp = _iso()
            self.db.table("clients").update({"exit_trued_up_at": stamp, "exit_refund_usd": t["refunded"]}) \
                .eq("id", c["id"]).execute()
            c = {**c, "exit_trued_up_at": stamp, "exit_refund_usd": t["refunded"]}
            if t["gap"] > 0:
                self.human.append(f"{company} left with ${t['gap']:,.0f} billed on months that do not clear: voided "
                                  f"${t['voided']:,.0f}, refunded ${t['refunded']:,.2f}.")
            self.say(f"{company}: exit true-up done — billed ${t['billed']:,.0f}, refunded ${t['refunded']:,.2f}.")
            invoices = cli._fetch_invoices(self.db, c["id"])
        elif self.dry:
            if not self._exit_letter_sent(c):
                self.say(f"[dry] {company}: trued up {str(c['exit_trued_up_at'])[:10]}; the exit letter would go to "
                         f"{c.get('contact_email')}.")
            return
        if self._exit_letter(c, cli, billing, rows, months, invoices):
            self._close_exit_clock(c, f"trued up {str(c['exit_trued_up_at'])[:10]}, refunded "
                                      f"${float(c.get('exit_refund_usd') or 0):,.2f}; exit letter sent")

    @staticmethod
    def _day(v) -> date | None:
        ts = _parse_ts(str(v)) if v else None
        return ts.date() if ts else None

    def _exit_letter_sent(self, c: dict) -> bool:
        try:
            return bool(self.db.table("client_emails").select("id").eq("client_id", c["id"])
                        .eq("kind", self.EXIT_LETTER).eq("ref_id", str(c["id"])).limit(1).execute().data)
        except Exception:
            return False

    def _exit_clock_row(self, c: dict) -> dict | None:
        try:
            rows = (self.db.table("data_requests").select("*").eq("client_id", c["id"]).eq("kind", "exit")
                    .is_("closed_at", "null").order("opened_at").execute().data)
        except Exception:
            return None
        return rows[0] if rows else None

    def _close_exit_clock(self, c: dict, outcome: str) -> None:
        try:
            self.db.table("data_requests").update({"closed_at": _iso(), "outcome": outcome}) \
                .eq("client_id", c["id"]).eq("kind", "exit").is_("closed_at", "null").execute()
        except Exception:
            pass        # no clock (migration 20261001000005 not applied): nothing to close

    def _exit_letter(self, c: dict, cli, billing, rows, months, invoices) -> bool:
        """Send the exit letter once. True when it has gone, on this pass or an earlier one."""
        company = c.get("company_name") or c["contact_email"]
        if self._exit_letter_sent(c):
            return True
        if not (self.send and email_configured() and c.get("contact_email")):
            self.say(f"{company}: the exit letter waits for a pass that can send email.")
            return False
        clock = self._exit_clock_row(c) or {}
        left_on = self._day(clock.get("opened_at")) or self._day(c.get("exit_trued_up_at")) or date.today()
        f = billing.exit_facts(rows, months, invoices, c)
        directives = self.db.table("directives").select("*").eq("client_id", c["id"]).execute().data
        subject, blocks = billing.exit_letter(
            f, left_on, self._exit_export(c, cli), billing.watch_lines(rows, directives),
            issued_on=self._day(c.get("exit_trued_up_at")) if f["refunded"] else None,
            refund_due=self._day(clock.get("due_at")), plan=c.get("plan"))
        sent = cli._send_client_email(self.db, c, self.EXIT_LETTER, str(c["id"]), subject, blocks, True)
        if sent or self._exit_letter_sent(c):
            self.say(f"{company}: exit letter sent — “{subject}”.")
            return True
        self.warnings.append(f"{company}: the exit letter did not send; the next pass tries again.")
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

    def _recovery_billing(self, c: dict, cli, billing, value) -> None:
        """The recovery-only plan: at month end, one invoice for the share of
        what Amazon actually paid on our claims, and nothing else. Also the way
        back up: when the ledger identifies more than the fee beyond
        reimbursements, the digest says to offer the retainer."""
        company = c["company_name"] or c["contact_email"]
        claims = cli._fetch_claims(self.db, c["id"])
        due = billing.recovery_due(claims, date.today(), share=c.get("recovery_share"))
        try:
            directives = self.db.table("directives").select("*").eq("client_id", c["id"]).execute().data
            ledger = value.compute(c, directives, claims, cli._fetch_invoices(self.db, c["id"]))
            beyond = float((ledger.get("identified_parts") or {}).get("directives") or 0)
            if beyond >= float(c.get("monthly_fee_usd") or value.DEFAULT_MONTHLY_FEE_USD):
                self.human.append(f"{company} is on recovery-only and the ledger identifies ${beyond:,.0f} beyond "
                                  f"reimbursements — offer the retainer.")
        except Exception:
            pass
        if not due:
            return
        if due.get("deferred"):
            self.say(f"{company}: {due['deferred']}.")
            return
        if self.dry:
            self.say(f"[dry] {company}: would invoice ${due['amount']:,.2f} ({due['share'] * 100:.0f}% of "
                     f"${due['recovered']:,.2f} recovered, {due['period_start']}–{due['period_end']})")
            return
        if not billing.stripe_configured():
            self.warnings.append(f"{company}: ${due['amount']:,.2f} of recovery share is due and cannot be invoiced: "
                                 "STRIPE_SECRET_KEY missing. Nothing is lost — the next pass invoices it.")
            return
        try:
            inv = billing.invoice_recovery_share(c, due)
        except Exception as err:
            self.warnings.append(f"{company}: recovery invoice failed: {err}")
            return
        row = self.db.table("recovery_invoices").insert({
            "client_id": c["id"], "period_start": due["period_start"].isoformat(),
            "period_end": due["period_end"].isoformat(), "recovered_usd": due["recovered"],
            "share": due["share"], "amount_usd": due["amount"], "n_claims": due["n_claims"],
            "stripe_invoice_id": inv.get("id"), "hosted_invoice_url": inv.get("hosted_invoice_url"),
        }).execute().data[0]
        self.db.table("recovery_claims").update({"recovery_invoice_id": row["id"]}) \
            .in_("id", [k["id"] for k in due["claims"]]).execute()
        patch = {}
        if not c.get("stripe_customer_id") and inv.get("customer"):
            patch["stripe_customer_id"] = inv["customer"]
        if not c.get("retainer_started_at"):
            patch.update({"retainer_started_at": _iso(), "retainer_source": "first_invoice"})
        if patch:
            self.db.table("clients").update(patch).eq("id", c["id"]).execute()
        cli._send_client_email(self.db, c, "recovery_invoice", str(inv.get("id")),
                               "What Amazon paid back, and our share",
                               billing.recovery_email_blocks(due, inv.get("hosted_invoice_url"), PORTAL_URL), self.send)
        events.log_event(self.db, "recovery_invoiced", client_id=c["id"],
                           payload={"amount_usd": due["amount"], "recovered_usd": due["recovered"],
                                    "n_claims": due["n_claims"], "invoice": inv.get("id")})
        self.say(f"{company}: invoiced ${due['amount']:,.2f} — {due['share'] * 100:.0f}% of ${due['recovered']:,.2f} "
                 f"Amazon paid on {due['n_claims']} claim(s).")

    def _credit_referrer(self, c: dict) -> None:
        from . import cli
        company = c.get("company_name") or c["contact_email"]
        try:
            credit = referral.credit_referrer(self.db, c)
        except Exception as err:
            self.warnings.append(f"Referral credit for {company} failed: {err}")
            return
        if not credit:
            return
        if credit.get("partner_id"):
            self.human.append(f"{company} came through a partner ({credit['partner_id'][:8]}) and has "
                              "cleared the gate — pay the partner per the terms you agreed.")
            return
        r = credit["referrer"]
        cli._send_client_email(self.db, r, "referral_credit", c["id"], "Your referral month",
                               credit["blocks"], self.send)
        self.say(f"{r.get('company_name') or r['contact_email']} earned a referral month for {company}: "
                 f"{credit['how']}.")

    # -- 3. proof ------------------------------------------------------------
    def proof(self) -> None:
        """Every verified dollar becomes a result row; consented rows go public.

        Runs after billing so a gate that cleared this pass is a card this pass.
        Keys off value_total and roi_multiple — never the gate's own bar, which
        counts identified-but-unbanked value and is the right bar for an
        invoice and the wrong one for a claim made to a stranger."""
        from . import cli, value
        clients = self.db.table("clients").select("*").in_("status", ["pending", "active"]).execute().data
        for c in clients:
            if onboarding.is_internal(c["contact_email"], c.get("contact_name")):
                continue
            company = c["company_name"] or c["contact_email"]
            directives = self.db.table("directives").select("*").eq("client_id", c["id"]).execute().data
            claims = cli._fetch_claims(self.db, c["id"])
            if not directives and not claims:
                continue
            ledger = value.compute(c, directives, claims, cli._fetch_invoices(self.db, c["id"]))
            if float(ledger.get("value_total") or 0) > 0 and not self.dry:
                speed.set_once(self.db, c, "first_value_at")
            rows = proof.detect(c, ledger, directives, claims)
            if not rows:
                continue
            if self.dry:
                self.say(f"[dry] would record {len(rows)} result(s) for {company}")
                continue
            n = proof.record(self.db, rows)
            if n:
                self.say(f"Recorded {n} result(s) for {company}.")
                if not c.get("industry"):
                    self.human.append(f"{company} has a verified result and no industry word, so it cannot be "
                                      f"published: `hubricon proof set {c['contact_email']} --industry <word>`.")
        if not self.dry:
            published = proof.publish(self.db)
            if published:
                self.say(f"Published {published} consented result(s); the campaign copy follows next pass.")

    def data_requests(self) -> None:
        """Legal clocks, surfaced before they run out, and two the machine keeps itself.

        privacy.html gives a number of days for each of these. Nothing counted
        them, so the only alarm was the requester following up.

        An export request (terms §11: delivered within one working day) is
        fulfilled here: the zip is built, stored in the private 'exports'
        bucket, and a seven-day link goes to the client's own contact email,
        never anyone else's. If any step fails the request stays open and the
        founder is told to run `hubricon export`. An exit (terms §5: a refund
        owed is issued within seven days of the client's email) is the clock
        `hubricon cancel` starts: named here while it runs, closed once the
        true-up is done and the exit letter has gone."""
        from . import billing, cli
        try:
            rows = (self.db.table("data_requests").select("*").is_("closed_at", "null")
                    .order("due_at").execute().data)
        except Exception:
            return      # table not migrated yet
        now = _now()
        for r in rows:
            if r.get("kind") == "exit":
                try:
                    self._exit_clock(r, now, cli, billing)
                except Exception as err:
                    self.warnings.append(f"exit clock {r['id'][:8]} failed: {err}")
                continue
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
            sent = cli._send_client_email(self.db, c, "export_ready", str(r["id"]), "Your Profit Record export",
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
                  f"computed from them, your whole Profit Record, and the seal file with the verifier that lets "
                  f"anyone check it."},
            {"button": "Download your export", "url": pub["url"]},
            {"p": f"The link works for seven days, until {nopad(pub['expires_at']):%B %-d}, and anyone holding it can "
                  f"download the file, so forward it with care. MANIFEST.txt in the zip lists every file, and "
                  f"HOW-TO-VERIFY.txt says how to check your Record yourself."},
            {"p": "When the link runs out, ask again any day, in Hubricon or by replying here, and a fresh one is "
                  "made. It is always free."},
        ]

    def _exit_clock(self, r: dict, now: datetime, cli, billing) -> None:
        """One open exit (terms §5). A client never billed has no Stripe step, so
        the true-up and the exit letter run from here; a billed client's money
        is the billing pass's (it ran earlier this pass, and warned if it could
        not), and a letter that could not go then goes from here. While the
        clock runs the digest names it, with the refund it owes."""
        c = self._client_row(r.get("client_id"))
        if c is None:
            self.warnings.append(f"An exit clock ({r['id'][:8]}) names no client on file; close it with "
                                 f"`hubricon request close {r['id'][:8]} --outcome …`.")
            return
        if onboarding.is_internal(c["contact_email"], c.get("contact_name")):
            return
        company = c.get("company_name") or c["contact_email"]
        from . import selfserve
        if selfserve.is_self_serve(c):
            # The card plan owes no true-up and no refund from this code, so the
            # clock has only the letter to wait for (the billing pass sends it,
            # and stamps the row once it has gone).
            if c.get("exit_trued_up_at"):
                self._close_exit_clock(c, selfserve.EXIT_OUTCOME)
            else:
                self.say(f"{company} left the card plan: nothing to void or refund; the exit letter goes on a "
                         f"pass that can send email.")
            return
        if not c.get("exit_trued_up_at") and c.get("stripe_customer_id"):
            pass        # the billing pass owns a billed client's money
        elif c.get("exit_trued_up_at") and self._exit_letter_sent(c):
            self._close_exit_clock(c, f"trued up {str(c['exit_trued_up_at'])[:10]}; exit letter sent")
            return
        else:
            self._exit_true_up(c, cli, billing)
            c = self._client_row(c["id"]) or c
            if c.get("exit_trued_up_at") and self._exit_letter_sent(c):
                return          # closed by _exit_true_up
        due = datetime.fromisoformat(str(r["due_at"]).replace("Z", "+00:00"))
        opened = self._day(r.get("opened_at"))
        who = f"{company} left" + (f" on {nopad(opened):%b %-d}" if opened else "")
        if c.get("exit_trued_up_at"):
            # The money is done, so the terms' clock is kept; only the letter is still to go.
            (self.warnings.append if due < now else self.say)(
                f"{who}: trued up {str(c['exit_trued_up_at'])[:10]}, and the exit letter has not gone yet.")
            return
        owed = billing.exit_refund_owed(self._record_months(c), cli._fetch_invoices(self.db, c["id"]), c)
        what = f"${owed:,.2f} to refund" if owed else "the true-up"
        if due < now:
            self.warnings.append(f"OVERDUE by {(now - due).days}d: {who}; {what} was due by {nopad(due):%b %-d}. Terms §5: "
                                 f"a refund is issued within seven days of their email.")
        else:
            self.say(f"{who}: {what} due by {nopad(due):%b %-d} ({(due - now).days}d left).")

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
    for step in (p.golive, p.billing, p.proof, p.data_requests, p.promises):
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
