"""Issuing directives, and the veto window that makes issuing them honest.

terms.html §6 promises: "Every planned correction is stated in your brief with
its expected dollar impact BEFORE it goes live, and you may veto any of them by
reply." Nothing kept that promise. Drafts were invisible (RLS hides
status='draft'), promoting them was a manual `--issue` flag the sweep never
set, and no notification was ever sent — so a client had to happen to open the
desk to find a decision waiting.

The rule this module exists to enforce is in `issue_drafts` step 5: if the
notification did not actually go out, `veto_closes_at` stays NULL and the
directive can never auto-approve. Silence from someone who was never told is
not consent, and a veto window nobody was told about is worse than no window.

Since 2026-09-25 each promise is also sealed (seal.py) between the status flip
and the email, and the email prints each move's short seal: "written down
before it goes live" became something the client can check, not take on trust.
"""

from datetime import datetime, timedelta, timezone

from . import channels, lifecycle, selfserve

VETO_HOURS = 72             # closes before the next weekly sweep, and always
                            # leaves a full working day plus the weekend
EXPLICIT_LAPSE_DAYS = 21    # an explicit-mandate directive nobody answered
MAX_ISSUED_PER_SWEEP = 5    # the offer is "your effort is zero"; a wall of
                            # twelve decisions is not zero effort


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.isoformat()


# terms.html §6 states the defaults every client starts from. A stored mandate
# overrides them; nothing here invents an authority the client did not give.
DEFAULT_MANDATE = {
    "pricing": {"standing": True, "bound": 0.05,
                "bound_note": "price steps up to 5% per SKU per cycle"},
    "advertising": {"standing": True, "bound": None,
                    "bound_note": "negative matches, campaign trims and branded tests"},
    "inventory": {"standing": False, "bound": None, "bound_note": "purchase orders need a yes"},
    "margin": {"standing": False, "bound": None, "bound_note": "listing changes need a yes"},
    "recovery": {"standing": False, "bound": None,
                 "bound_note": "filing a case in your account needs a yes"},
    "general": {"standing": False, "bound": None, "bound_note": ""},
}


def load_mandate(db, client_id: str) -> dict:
    """What this client actually authorised, per module.

    Falls back to the published defaults so a client who has not had the
    kickoff conversation yet is governed by exactly what the Terms say — never
    by something more permissive."""
    out = {k: {**v, "veto_hours": VETO_HOURS} for k, v in DEFAULT_MANDATE.items()}
    try:
        rows = db.table("mandates").select("*").eq("client_id", client_id).execute().data
    except Exception:
        return out      # table not migrated yet: the Terms' defaults stand
    for r in rows:
        out[r["module"]] = {
            "standing": bool(r["standing"]),
            "bound": float(r["bound"]) if r.get("bound") is not None else None,
            "bound_note": r.get("bound_note") or "",
            "veto_hours": int(r.get("veto_hours") or VETO_HOURS),
        }
    return out


def close_veto_windows(db, client: dict, channel: str, dry: bool = False) -> dict:
    """Run at the TOP of a sweep, before drafting.

    A standing-mandate directive whose window closed is approved — that is what
    the mandate means. An explicit one is never auto-approved; after
    EXPLICIT_LAPSE_DAYS it lapses, because no answer is neither a yes nor a no
    and pretending otherwise in either direction misrepresents the client.
    """
    now = _now()
    out = {"auto_approved": 0, "lapsed": 0}
    # Silence is a yes only inside Managed Profit's standing mandate, which holds
    # only where its terms do (selfserve.plan_of). For anyone else a move notified
    # as "standing" is read as what it is for them: waiting for a yes.
    holds = selfserve.managed_plan(db, client)

    ready = (db.table("directives")
             .select("id, action_text, mandate, veto_closes_at, notified_at, issued_at")
             .eq("client_id", client["id"]).eq("channel", channel).eq("status", "issued")
             .execute().data)
    for d in ready:
        mandate = d.get("mandate") if holds or d.get("mandate") != "standing" else "explicit"
        # notified_at is the proof we told them. Without it the window is void.
        if mandate == "standing" and d.get("notified_at") and d.get("veto_closes_at") \
                and datetime.fromisoformat(str(d["veto_closes_at"])) <= now:
            if not dry:
                db.table("directives").update({
                    "status": "approved",
                    "auto_approved_at": _iso(now),
                    "responded_at": _iso(now),
                }).eq("id", d["id"]).execute()
            out["auto_approved"] += 1
            continue
        if mandate == "explicit" and d.get("issued_at") \
                and datetime.fromisoformat(str(d["issued_at"])) <= now - timedelta(days=EXPLICIT_LAPSE_DAYS):
            if not dry:
                db.table("directives").update({
                    "status": "lapsed",
                    "measurement_notes": "No answer within "
                                         f"{EXPLICIT_LAPSE_DAYS} days. Silence is not consent, so this was "
                                         "never executed.",
                }).eq("id", d["id"]).execute()
            out["lapsed"] += 1
    return out


# How soon a kind can bank, as a weight on its expected dollars for a client's
# FIRST sweep: the thirty days where churn is highest and doubt loudest, when
# one measured dollar buys months of patience. Measured from daily spend
# inside a fortnight, 1.0; from the next monthly export, 0.5; on Amazon's
# clock, 0.4; per absent month, 0.3; never banked, 0. Later sweeps rank by
# dollars as before. A kind missing from this table is a test failure.
FIRST_WIN_WEIGHT = {
    "ad_bleed_terms": 1.0, "campaign_trim": 1.0, "spend_step": 1.0, "budget_reallocation": 1.0, "branded_pause": 1.0,
    "price_step": 0.5, "markdown": 0.5, "negative_margin_sku": 0.5, "fee_anomaly": 0.5, "referral_anomaly": 0.5,
    "low_inventory_fee": 0.5, "aged_surcharge": 0.5, "peak_storage_premium": 0.5,
    "recovery_filing": 0.4,
    "sku_exit": 0.3,
    "inventory_reorder": 0.0, "expedite_air": 0.0, "budget_order_set": 0.0, "liquidation": 0.0,
    "price_experiment": 0.0, "ad_switchback": 0.0, "cannibalisation_watch": 0.0,
    "conversion_watch": 0.0, "traffic_watch": 0.0, "buybox_watch": 0.0, "settlement_step": 0.0,
    "cpc_drift": 0.0, "conversion_drift": 0.0,
}


def first_win_weight(kind: str | None) -> float:
    return float(FIRST_WIN_WEIGHT.get(kind or "", 0.0))


def is_first_sweep(db, client_id: str) -> bool:
    """No directive has been measured yet: the client has seen nothing come true."""
    done = db.table("directives").select("id").eq("client_id", client_id).eq("status", "done").execute().data
    return not done


def issue_drafts(db, client: dict, channel: str, portal_url: str,
                 send: bool = False, dry: bool = False, limit: int = MAX_ISSUED_PER_SWEEP) -> dict:
    """Promote the highest-value drafts, tell the client, then open the window.

    Order matters: the email goes out BEFORE veto_closes_at is set, and the
    window is only opened for the directives the email actually reached.

    And before any of it, the stage (lifecycle.py): a move notice goes only to
    a client who has said yes. Anyone else's drafts stay drafts, unsealed and
    unsent, so a prospect who sent files and then said no on the call is never
    told a move "goes live unless you say no" under a mandate they never gave."""
    from .notify import directive_email_body, email_configured, send_email

    drafts = (db.table("directives").select("*")
              .eq("client_id", client["id"]).eq("channel", channel).eq("status", "draft")
              .execute().data)
    row = _fresh(db, client)
    stage = lifecycle.stage(row, None)
    if not lifecycle.may_send(stage, "moves"):
        return {"issued": 0, "notified": False, "held": len(drafts), "ranking": None, "order": [],
                "gated": stage}
    mandate = load_mandate(db, client["id"])
    # A standing mandate is Managed Profit's (terms §6), and holds only where its
    # terms do (selfserve.plan_of). The card plan, and a row whose plan is unknown
    # (a 'retainer' default made since 28 November 2026), have none: Hubricon makes
    # no move for them, so nothing is standing. Every move waits for the owner to
    # make it, no window ever opens on silence, and the notice says so.
    card = not selfserve.is_managed(row)
    if card:
        mandate = selfserve.no_standing(mandate)
    # A directive drafted as "standing" is only standing if THIS client's
    # mandate says that module is. Downgrading here means a client who narrowed
    # their mandate on the kickoff call is never auto-approved into something
    # they pulled back.
    for d in drafts:
        if d.get("mandate") == "standing" and not mandate.get(d.get("module"), {}).get("standing"):
            d["mandate"] = "explicit"
    # Expected dollars first, so a promise with a number beats one without; the
    # drafting score (carried in evidence since 2026-09-23) breaks ties, which is
    # what lets an information purchase — a price experiment, a switchback —
    # reach the client at all rather than sorting last forever behind zero.
    first_sweep = is_first_sweep(db, client["id"])
    if first_sweep:
        # the first issue leads with what can be SEEN to work soonest
        drafts.sort(key=lambda d: (float(d.get("expected_impact_usd") or 0) * first_win_weight(d.get("kind")),
                                   float(d.get("expected_impact_usd") or 0),
                                   float((d.get("evidence") or {}).get("score") or 0)), reverse=True)
    else:
        drafts.sort(key=lambda d: (float(d.get("expected_impact_usd") or 0),
                                   float((d.get("evidence") or {}).get("score") or 0)), reverse=True)
    chosen = drafts[:limit]
    out = {"issued": 0, "notified": False, "held": max(0, len(drafts) - len(chosen)),
           "ranking": "first_win" if first_sweep else "expected_dollars",
           "order": [d.get("id") for d in chosen]}
    if not chosen:
        return out

    now = _now()
    ids = [d["id"] for d in chosen]
    if dry:
        out["issued"] = len(ids)
        return out

    db.table("directives").update({"status": "issued", "issued_at": _iso(now)}).in_("id", ids).execute()
    downgraded = [d["id"] for d in chosen if d["mandate"] == "explicit"]
    if downgraded:
        db.table("directives").update({"mandate": "explicit"}).in_("id", downgraded).execute()
    out["issued"] = len(ids)

    # The Seal (seal.py): each promise, exactly as just issued, is fingerprinted
    # and chained onto the client's Record now, BEFORE the email that states it,
    # so the client's own inbox timestamps what was called. A seal that cannot
    # be written is a named status here and the email goes out without seals:
    # the notice is never held for its receipt.
    sealed = _seal_promises(db, client, chosen, now)
    out["seal"] = sealed["status"]
    if sealed.get("reason"):
        out["seal_reason"] = sealed["reason"]

    # The window is the client's own, not a constant.
    window_hours = min((mandate.get(d.get("module"), {}).get("veto_hours") or VETO_HOURS)
                       for d in chosen)
    notified = False
    if send and email_configured() and client.get("contact_email"):
        closes = now + timedelta(hours=window_hours)
        text, html = directive_email_body(client, chosen, closes, portal_url,
                                          record_line=_record_line(db, client),
                                          seals=sealed.get("short") or {}, card=card)
        store = channels.store_name(client.get("platform"), channel)
        notified = send_email(
            client["contact_email"],
            # a client on both stores gets a notice per store each Monday; the
            # subject says which (channels.store_name), a one-store client's
            # reads as it always has
            selfserve.moves_subject(chosen, store) if card else veto_subject(chosen, closes, store=store),
            text, html=html,
        )
    out["notified"] = notified

    if notified:
        # The window only exists for people who were actually told.
        db.table("directives").update({
            "notified_at": _iso(now),
            "veto_closes_at": _iso(now + timedelta(hours=window_hours)),
        }).in_("id", ids).execute()
    else:
        # Issued and visible in the desk, but nothing will ever auto-approve.
        db.table("directives").update({"veto_closes_at": None}).in_("id", ids).execute()
    return out


def _fresh(db, client: dict) -> dict:
    """The client's row as it is now, for the move gate's stage and plan: a
    caller may hold a partial or stale row (a sweep loads its roster before a
    `hubricon declined`). Booked and called both hold moves, so the call time
    is never needed."""
    row = client
    try:
        fresh = db.table("clients").select("*").eq("id", client["id"]).execute().data
        if fresh:
            row = {**client, **fresh[0]}
    except Exception:
        pass        # the row we were handed is the best there is
    return row


def _seal_promises(db, client: dict, chosen: list[dict], now: datetime) -> dict:
    """The promises as issued — status, issue time and (possibly narrowed)
    mandate as just written — sealed before the notice. seal.seal_called names
    every failure it expects; this catches the ones it does not, because the
    notice matters more than its receipt."""
    try:
        from . import seal
        issued = [{**d, "status": "issued", "issued_at": _iso(now)} for d in chosen]
        return seal.seal_called(db, client["id"], issued, sealed_at=now)
    except Exception as err:
        return {"status": "failed", "reason": f"{type(err).__name__}: {err}", "short": {}}


def _record_line(db, client: dict) -> str | None:
    """The Profit Record footer for the veto email. Never blocks the notice:
    the window only opens for people who were told, so a footer failure must
    not turn into a missed email. It carries the same proven-since-day-one
    figure as every other client email (value.record_footer)."""
    try:
        from . import value
        return value.record_footer(db, client)
    except Exception:
        return None


def veto_subject(chosen: list[dict], closes, store: str | None = None) -> str:
    """The subject is the picture of the fortnight: how many moves, when they go
    live, and what they are expected to earn. Explicit-mandate moves never go
    live on their own, so a batch of only those says what it waits for.

    `store` ('Amazon' or 'Shopify') names the store for a client who sells on
    both (channels.store_name); None leaves the subject as it always was."""
    n = len(chosen)
    moves = f"move{'s' if n != 1 else ''}"
    total = sum(float(d.get("expected_impact_usd") or 0) for d in chosen)
    money = f" — ${total:,.0f} expected" if total > 0 else ""
    if all(d.get("mandate") != "standing" for d in chosen):
        return f"{n} {store + ' ' if store else ''}{moves} waiting for your yes{money}"
    when = closes.strftime("%A") if hasattr(closes, "strftime") else str(closes)
    place = f"your {channels.PLACE.get(store.lower(), 'account')}" if store else "your account"
    return f"{n} {moves} in {place} go live {when} unless you say no{money}"


EXECUTION_SLA_DAYS = 7      # welcome.html: "Weeks 1–2 — first moves go live"; terms §3: inside fourteen days. We hold ourselves to seven.


def overdue_executions(db, client: dict, channel: str, today=None) -> list[dict]:
    """Approved, past the Week-1 SLA, and still not recorded as executed.

    The client was told this would go live in their first week. Nothing tracked
    whether it did, so the only way a slip surfaced was the client noticing.

    Only on Managed Profit (selfserve.plan_of). On the card plan, or with the plan
    unknown, the owner makes every move and says yes when they have, so an
    approved move is already made and nobody at Hubricon has anything to execute."""
    from datetime import date as _date
    if not selfserve.managed_plan(db, client):
        return []
    today = today or _date.today()
    rows = (db.table("directives")
            .select("id, action_text, responded_at, auto_approved_at, executed_at, expected_impact_usd")
            .eq("client_id", client["id"]).eq("channel", channel).eq("status", "approved")
            .execute().data)
    late = []
    for d in rows:
        if d.get("executed_at"):
            continue
        stamp = d.get("responded_at") or d.get("auto_approved_at")
        if not stamp:
            continue
        age = (today - _date.fromisoformat(str(stamp)[:10])).days
        if age >= EXECUTION_SLA_DAYS:
            late.append({**d, "days": age})
    return sorted(late, key=lambda d: -d["days"])
